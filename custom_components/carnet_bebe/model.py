"""Calculs du Carnet de bébé (fonctions pures, sans Home Assistant)."""

from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta, tzinfo
import itertools
import statistics
from typing import Any

from . import growth
from .const import (
    CARE_MEDICINE,
    CARE_VITAMIN_D,
    FS_AVOID,
    FS_INTRODUCED,
    FS_NEVER,
    FS_OBSERVATION,
    FS_REACTION,
    FS_TOLERATED,
    T_BOTTLE,
    T_CARE,
    T_DIAPER,
    T_MEAL,
    T_MEASURE,
    T_REACTION,
    T_SLEEP,
)

SERIES_DAYS = 30
# Un sommeil « en cours » plus vieux que ça est considéré comme oublié.
SLEEP_STALE = timedelta(hours=16)
INTERVAL_MIN = timedelta(minutes=30)
INTERVAL_MAX = timedelta(hours=8)


def parse_ts(value: str | None) -> datetime | None:
    """Lit un horodatage ISO 8601 (toujours avec fuseau dans le stockage)."""
    if not value:
        return None
    return datetime.fromisoformat(value)


def iso(value: datetime | None) -> str | None:
    """Horodatage ISO 8601 ou None."""
    return value.isoformat() if value else None


def age(birth: date, today: date) -> dict[str, Any]:
    """Âge en jours, semaines et mois calendaires."""
    days = (today - birth).days
    months = (today.year - birth.year) * 12 + today.month - birth.month
    if today.day < birth.day:
        months -= 1
    months = max(months, 0)
    # jour du dernier « mois-anniversaire »
    y, m = divmod(birth.month - 1 + months, 12)
    anchor_year, anchor_month = birth.year + y, m + 1
    day = min(birth.day, _days_in_month(anchor_year, anchor_month))
    rem = (today - date(anchor_year, anchor_month, day)).days
    return {
        "days": days,
        "weeks": days // 7,
        "months": months,
        "rem_days": rem,
        "months_float": round(days / growth.DAYS_PER_MONTH, 2),
    }


def _days_in_month(year: int, month: int) -> int:
    nxt = date(year + (month == 12), month % 12 + 1, 1)
    return (nxt - timedelta(days=1)).day


def _by_type(entries: list[dict], kind: str) -> list[dict]:
    return [e for e in entries if e["type"] == kind]


def _local_day(ts: datetime, tz: tzinfo) -> date:
    return ts.astimezone(tz).date()


def _sorted(entries: list[dict]) -> list[dict]:
    return sorted(entries, key=lambda e: e["ts"])


def bottle_stats(entries: list[dict], now: datetime, tz: tzinfo) -> dict[str, Any]:
    """Synthèse des biberons."""
    bottles = _sorted(_by_type(entries, T_BOTTLE))
    today = now.astimezone(tz).date()
    out: dict[str, Any] = {
        "today_count": 0,
        "today_consumed": 0,
        "today_prepared": 0,
        "today_times": [],
        "days_7": [],
        "complete_days_7": 0,
        "pending": [],
        "last24": 0,
        "last": None,
        "median_interval_min": None,
        "next_estimate": None,
        "avg_day_7": None,
        "avg_bottle_7": None,
    }
    past = [b for b in bottles if parse_ts(b["ts"]) <= now + timedelta(minutes=5)]
    for b in past:
        ts = parse_ts(b["ts"])
        consumed = b.get("consumed")
        if _local_day(ts, tz) == today:
            out["today_count"] += 1
            out["today_consumed"] += consumed or 0
            out["today_prepared"] += b.get("prepared") or 0
        if now - ts <= timedelta(hours=24):
            out["last24"] += consumed or 0
        if consumed is None and not b.get("unknown") and now - ts <= timedelta(hours=24):
            out["pending"].append(b["id"])
    if past:
        out["last"] = past[-1]
    week = [b for b in past if now - parse_ts(b["ts"]) <= timedelta(days=7)]
    times = [parse_ts(b["ts"]) for b in week]
    gaps = [
        (b - a) for a, b in itertools.pairwise(times) if INTERVAL_MIN <= (b - a) <= INTERVAL_MAX
    ]
    if gaps:
        median = statistics.median(g.total_seconds() for g in gaps)
        out["median_interval_min"] = round(median / 60)
        last_ts = parse_ts(past[-1]["ts"])
        if now - last_ts <= timedelta(hours=12):
            out["next_estimate"] = iso(last_ts + timedelta(seconds=median))
    # Moyennes sur les 7 derniers jours : un jour ne compte que si tous ses biberons sont remplis
    # (un biberon sans quantité bue fausserait la moyenne vers le bas).
    last_days = {today - timedelta(days=i) for i in range(1, 8)}
    per_day: dict[date, int] = defaultdict(int)
    incomplete: set[date] = set()
    known = []
    for b in past:
        d = _local_day(parse_ts(b["ts"]), tz)
        if d not in last_days:
            continue
        if b.get("consumed") is None:
            incomplete.add(d)
            continue
        per_day[d] += b["consumed"]
        known.append(b["consumed"])
    complete = {d: ml for d, ml in per_day.items() if d not in incomplete}
    out["complete_days_7"] = len(complete)
    if complete:
        out["avg_day_7"] = round(sum(complete.values()) / len(complete))
    if known:
        out["avg_bottle_7"] = round(sum(known) / len(known))
    # Nombre et heures des biberons par jour, aujourd'hui d'abord puis les 6 jours précédents.
    times_by_day: dict[date, list[str]] = defaultdict(list)
    for b in past:
        local = parse_ts(b["ts"]).astimezone(tz)
        times_by_day[local.date()].append(local.strftime("%H:%M"))
    out["today_times"] = times_by_day.get(today, [])
    out["days_7"] = [
        {"date": day.isoformat(), "nb": len(hours), "heures": hours}
        for day in (today - timedelta(days=i) for i in range(7))
        for hours in [times_by_day.get(day, [])]
    ]
    return out


def daily_series(
    entries: list[dict], now: datetime, tz: tzinfo, days: int = SERIES_DAYS
) -> list[dict]:
    """Totaux par jour (le plus ancien d'abord), aujourd'hui compris."""
    today = now.astimezone(tz).date()
    start = today - timedelta(days=days - 1)
    rows = {
        start + timedelta(days=i): {
            "date": (start + timedelta(days=i)).isoformat(),
            "consumed": 0,
            "prepared": 0,
            "leftover": 0,
            "bottles": 0,
            "pending": 0,
            "meals": 0,
            "diapers": 0,
            "sleep_min": 0,
        }
        for i in range(days)
    }
    for e in entries:
        ts = parse_ts(e["ts"])
        d = _local_day(ts, tz)
        row = rows.get(d)
        if e["type"] == T_SLEEP:
            _add_sleep(rows, ts, parse_ts(e.get("end")), now, tz)
            continue
        if row is None:
            continue
        if e["type"] == T_BOTTLE:
            row["bottles"] += 1
            row["prepared"] += e.get("prepared") or 0
            if e.get("consumed") is None:
                row["pending"] += 1
            else:
                row["consumed"] += e["consumed"]
                row["leftover"] += max((e.get("prepared") or 0) - e["consumed"], 0)
        elif e["type"] == T_MEAL:
            row["meals"] += 1
        elif e["type"] == T_DIAPER:
            row["diapers"] += 1
    return list(rows.values())


def _add_sleep(
    rows: dict[date, dict],
    start: datetime,
    end: datetime | None,
    now: datetime,
    tz: tzinfo,
) -> None:
    """Répartit une période de sommeil sur les jours qu'elle couvre."""
    if end is None:
        if now - start > SLEEP_STALE:
            return
        end = now
    if end <= start:
        return
    cursor = start.astimezone(tz)
    end = end.astimezone(tz)
    while cursor < end:
        midnight = datetime.combine(
            cursor.date() + timedelta(days=1), datetime.min.time(), tzinfo=tz
        )
        chunk_end = min(end, midnight)
        row = rows.get(cursor.date())
        if row is not None:
            row["sleep_min"] += round((chunk_end - cursor).total_seconds() / 60)
        cursor = chunk_end


def food_stats(
    entries: list[dict],
    catalog: dict[str, dict],
    overrides: dict[str, dict],
    settings: dict[str, Any],
    now: datetime,
) -> dict[str, dict]:
    """Statut de chaque aliment du catalogue (et de ceux trouvés dans le journal)."""
    obs = timedelta(days=settings.get("observation_days", 3))
    needed = max(1, int(settings.get("tolerance_exposures", 3)))
    stats: dict[str, dict] = {}

    def slot(fid: str) -> dict:
        return stats.setdefault(
            fid,
            {
                "status": FS_NEVER,
                "exposures": 0,
                "first": None,
                "last": None,
                "obs_until": None,
                "reactions": [],
                "likes": 0,
                "neutral": 0,
                "dislikes": 0,
            },
        )

    for fid in catalog:
        slot(fid)
    for meal in _sorted(_by_type(entries, T_MEAL)):
        ts = parse_ts(meal["ts"])
        if ts > now + timedelta(minutes=5):
            continue
        seen = set()
        for item in meal.get("items", []):
            fid = item.get("food")
            if not fid or fid in seen:
                continue
            seen.add(fid)
            s = slot(fid)
            s["exposures"] += 1
            s["first"] = s["first"] or meal["ts"]
            s["last"] = meal["ts"]
            accept = item.get("accept")
            if accept == "aime":
                s["likes"] += 1
            elif accept == "neutre":
                s["neutral"] += 1
            elif accept == "refuse":
                s["dislikes"] += 1
    for reaction in _sorted(_by_type(entries, T_REACTION)):
        for fid in reaction.get("foods", []):
            slot(fid)["reactions"].append(
                {
                    "id": reaction["id"],
                    "ts": reaction["ts"],
                    "severity": reaction.get("severity"),
                }
            )
    for fid, s in stats.items():
        override = (overrides.get(fid) or {}).get("status")
        if s["first"]:
            s["obs_until"] = iso(parse_ts(s["first"]) + obs)
        if override in (FS_AVOID, FS_TOLERATED):
            s["status"] = override
        elif s["reactions"]:
            s["status"] = FS_REACTION
        elif s["exposures"] == 0:
            s["status"] = FS_NEVER
        elif now < parse_ts(s["obs_until"]):
            s["status"] = FS_OBSERVATION
        elif s["exposures"] >= needed:
            s["status"] = FS_TOLERATED
        else:
            s["status"] = FS_INTRODUCED
        s["override"] = override
    return stats


def observation(foods: dict[str, dict]) -> dict[str, Any]:
    """Aliments nouveaux encore en observation."""
    current = [fid for fid, s in foods.items() if s["status"] == FS_OBSERVATION]
    current.sort(key=lambda fid: foods[fid]["first"])
    until = max((foods[fid]["obs_until"] for fid in current), default=None)
    return {"foods": current, "until": until}


_ALLERGEN_RANK = (FS_AVOID, FS_REACTION, FS_OBSERVATION, FS_TOLERATED, FS_INTRODUCED)


def allergen_stats(
    foods: dict[str, dict],
    catalog: dict[str, dict],
    allergens: list[str],
    settings: dict[str, Any],
    now: datetime,
    tz: tzinfo,
) -> dict[str, dict]:
    """Statut de chaque allergène majeur, à partir des aliments qui le contiennent."""
    remind = int(settings.get("allergen_reminder_days", 7) or 0)
    today = now.astimezone(tz).date()
    out: dict[str, dict] = {}
    for key in allergens:
        members = [fid for fid, f in catalog.items() if key in f.get("allergens", [])]
        statuses = {foods[fid]["status"] for fid in members if fid in foods}
        status = next((s for s in _ALLERGEN_RANK if s in statuses), FS_NEVER)
        lasts = [foods[fid]["last"] for fid in members if foods.get(fid, {}).get("last")]
        last = max(lasts, key=parse_ts) if lasts else None
        days_since = (today - _local_day(parse_ts(last), tz)).days if last else None
        due = bool(
            remind
            and status in (FS_TOLERATED, FS_INTRODUCED)
            and days_since is not None
            and days_since >= remind
        )
        out[key] = {
            "status": status,
            "foods": members,
            "tested": [fid for fid in members if foods.get(fid, {}).get("exposures")],
            "last": last,
            "days_since": days_since,
            "due": due,
        }
    return out


def growth_stats(entries: list[dict], birth: date, sex: str, tz: tzinfo) -> list[dict]:
    """Mesures avec score z et percentile OMS."""
    out = []
    for e in _sorted(_by_type(entries, T_MEASURE)):
        ts = parse_ts(e["ts"])
        months = (_local_day(ts, tz) - birth).days / growth.DAYS_PER_MONTH
        row = {"id": e["id"], "ts": e["ts"], "months": round(months, 2)}
        for measure in growth.MEASURES:
            value = e.get(measure)
            if value is None:
                continue
            z = growth.z_score(sex, measure, months, value)
            row[measure] = value
            row[f"{measure}_z"] = round(z, 2) if z is not None else None
            row[f"{measure}_p"] = growth.percentile(z)
        out.append(row)
    return out


def care_stats(entries: list[dict], now: datetime, tz: tzinfo) -> dict[str, Any]:
    """Vitamine D (jours donnés) et médicaments (dernière prise)."""
    today = now.astimezone(tz).date()
    vit_days: set[str] = set()
    medicines: dict[str, dict] = {}
    for e in _sorted(_by_type(entries, T_CARE)):
        ts = parse_ts(e["ts"])
        if ts > now + timedelta(minutes=5):
            continue
        if e.get("kind") == CARE_VITAMIN_D:
            vit_days.add(_local_day(ts, tz).isoformat())
        elif e.get("kind") == CARE_MEDICINE and e.get("name"):
            key = e["name"].strip().lower()
            m = medicines.setdefault(
                key, {"name": e["name"].strip(), "last": None, "dose": None, "count_24h": 0}
            )
            m["last"] = e["ts"]
            m["dose"] = e.get("dose")
            if now - ts <= timedelta(hours=24):
                m["count_24h"] += 1
    recent = sorted(d for d in vit_days if (today - date.fromisoformat(d)).days < 14)
    return {
        "vitamin_d_today": today.isoformat() in vit_days,
        "vitamin_d_days": recent,
        "medicines": sorted(medicines.values(), key=lambda m: m["last"] or "", reverse=True),
    }


def diaper_stats(entries: list[dict], now: datetime, tz: tzinfo) -> dict[str, Any]:
    """Couches du jour et dernière couche."""
    today = now.astimezone(tz).date()
    diapers = [
        e
        for e in _sorted(_by_type(entries, T_DIAPER))
        if parse_ts(e["ts"]) <= now + timedelta(minutes=5)
    ]
    todays = [d for d in diapers if _local_day(parse_ts(d["ts"]), tz) == today]
    return {
        "today": len(todays),
        "today_pee": sum(1 for d in todays if d.get("kind") in ("pipi", "mixte")),
        "today_poo": sum(1 for d in todays if d.get("kind") in ("selles", "mixte")),
        "last": diapers[-1] if diapers else None,
        "last_poo": next(
            (d for d in reversed(diapers) if d.get("kind") in ("selles", "mixte")), None
        ),
    }


def sleep_stats(entries: list[dict], now: datetime) -> dict[str, Any]:
    """Sommeil en cours et dernier sommeil terminé."""
    sleeps = _sorted(_by_type(entries, T_SLEEP))
    current = next(
        (
            s
            for s in reversed(sleeps)
            if not s.get("end") and timedelta(0) <= now - parse_ts(s["ts"]) <= SLEEP_STALE
        ),
        None,
    )
    finished = [s for s in sleeps if s.get("end")]
    return {"current": current, "last": finished[-1] if finished else None}


def summary(
    entries: list[dict],
    catalog: dict[str, dict],
    overrides: dict[str, dict],
    settings: dict[str, Any],
    allergens: list[str],
    birth: date,
    sex: str,
    now: datetime,
    tz: tzinfo,
) -> dict[str, Any]:
    """Toute la synthèse dont ont besoin le panneau et les entités."""
    foods = food_stats(entries, catalog, overrides, settings, now)
    today = now.astimezone(tz).date()
    meals = [
        e
        for e in _sorted(_by_type(entries, T_MEAL))
        if parse_ts(e["ts"]) <= now + timedelta(minutes=5)
    ]
    series = daily_series(entries, now, tz)
    return {
        "now": iso(now),
        "today": today.isoformat(),
        "age": age(birth, today),
        "bottles": bottle_stats(entries, now, tz),
        "series": series,
        "today_sleep_min": series[-1]["sleep_min"],
        "today_meals": series[-1]["meals"],
        "last_meal": meals[-1] if meals else None,
        "new_today": [
            fid
            for fid, s in foods.items()
            if s["first"] and _local_day(parse_ts(s["first"]), tz) == today
        ],
        "foods": foods,
        "observation": observation(foods),
        "allergens": allergen_stats(foods, catalog, allergens, settings, now, tz),
        "growth": growth_stats(entries, birth, sex, tz),
        "care": care_stats(entries, now, tz),
        "diapers": diaper_stats(entries, now, tz),
        "sleep": sleep_stats(entries, now),
        "counts": {
            "tested": sum(1 for s in foods.values() if s["exposures"]),
            "introduced": sum(
                1
                for s in foods.values()
                if s["status"] in (FS_OBSERVATION, FS_INTRODUCED, FS_TOLERATED)
            ),
            "reactions": len(_by_type(entries, T_REACTION)),
        },
    }
