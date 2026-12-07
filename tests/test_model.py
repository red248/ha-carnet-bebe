"""Calculs purs."""

from __future__ import annotations

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from custom_components.carnet_bebe import growth, model
from custom_components.carnet_bebe.foods import ALLERGENS, default_foods

TZ = ZoneInfo("Europe/Paris")
NOW = datetime(2026, 12, 3, 15, 0, tzinfo=TZ)
SETTINGS = {"observation_days": 3, "tolerance_exposures": 3, "allergen_reminder_days": 7}


def ts(day: int, hour: int, minute: int = 0) -> str:
    return datetime(2026, 12, day, hour, minute, tzinfo=TZ).isoformat()


def bottle(i, when, prepared=210, consumed=180):
    return {
        "id": f"b{i}",
        "type": "biberon",
        "ts": when,
        "prepared": prepared,
        "consumed": consumed,
    }


def meal(i, when, *foods, accept=None):
    return {
        "id": f"m{i}",
        "type": "repas",
        "ts": when,
        "items": [{"food": f, "accept": accept} for f in foods],
    }


def test_age():
    a = model.age(date(2026, 7, 6), date(2026, 12, 3))
    assert a["months"] == 4
    assert a["rem_days"] == 27
    assert a["days"] == 150
    # fin de mois : né le 31
    a = model.age(date(2026, 1, 31), date(2026, 3, 1))
    assert (a["months"], a["rem_days"]) == (1, 1)


def test_bottle_stats():
    entries = [
        bottle(1, ts(3, 1)),
        bottle(2, ts(3, 5)),
        bottle(3, ts(3, 9), consumed=150),
        bottle(4, ts(3, 13), consumed=None),
        bottle(5, ts(2, 21)),
    ]
    s = model.bottle_stats(entries, NOW, TZ)
    assert s["today_count"] == 4
    assert s["today_consumed"] == 180 + 180 + 150
    assert s["today_prepared"] == 840
    assert s["pending"] == ["b4"]
    assert s["last"]["id"] == "b4"
    assert s["median_interval_min"] == 240
    assert s["next_estimate"] == datetime(2026, 12, 3, 17, 0, tzinfo=TZ).isoformat()
    assert s["avg_day_7"] == 180
    assert s["last24"] == 180 * 3 + 150


def test_food_status_and_observation():
    catalog = default_foods()
    entries = [
        meal(1, ts(1, 12), "carotte", accept="aime"),
        meal(2, ts(2, 12), "carotte", "courgette"),
        meal(3, ts(2, 18), "carotte"),
        meal(4, ts(3, 12), "oeuf"),
        {
            "id": "r1",
            "type": "reaction",
            "ts": ts(2, 19),
            "foods": ["courgette"],
            "severity": "legere",
        },
    ]
    foods = model.food_stats(entries, catalog, {}, SETTINGS, NOW)
    assert foods["carotte"]["exposures"] == 3
    # carotte : première fois le 1er à midi, observation jusqu'au 4 à midi
    assert foods["carotte"]["status"] == "observation"
    assert foods["courgette"]["status"] == "reaction"
    assert foods["oeuf"]["status"] == "observation"
    assert foods["pomme"]["status"] == "jamais"
    assert foods["carotte"]["likes"] == 1
    later = NOW + timedelta(days=4)
    foods = model.food_stats(entries, catalog, {}, SETTINGS, later)
    assert foods["carotte"]["status"] == "tolere"
    assert foods["oeuf"]["status"] == "introduit"
    obs = model.observation(model.food_stats(entries, catalog, {}, SETTINGS, NOW))
    assert obs["foods"] == ["carotte", "oeuf"]
    assert obs["until"] == datetime(2026, 12, 6, 12, 0, tzinfo=TZ).isoformat()
    # statut forcé
    foods = model.food_stats(entries, catalog, {"courgette": {"status": "tolere"}}, SETTINGS, later)
    assert foods["courgette"]["status"] == "tolere"


def test_allergens_due():
    catalog = default_foods()
    entries = [meal(1, ts(1, 12), "oeuf"), meal(2, ts(1, 18), "yaourt")]
    later = NOW + timedelta(days=10)
    foods = model.food_stats(entries, catalog, {}, SETTINGS, later)
    allergens = model.allergen_stats(foods, catalog, list(ALLERGENS), SETTINGS, later, TZ)
    assert allergens["oeuf"]["status"] == "introduit"
    assert allergens["oeuf"]["due"] is True
    assert allergens["oeuf"]["days_since"] == 12
    assert allergens["arachide"]["status"] == "jamais"
    assert allergens["arachide"]["due"] is False
    assert allergens["lait"]["tested"] == ["yaourt"]


def test_series_and_sleep_across_midnight():
    entries = [
        {"id": "s1", "type": "sommeil", "ts": ts(2, 20), "end": ts(3, 7)},
        {"id": "s2", "type": "sommeil", "ts": ts(3, 13), "end": None},
        {"id": "c1", "type": "couche", "ts": ts(3, 8), "kind": "pipi"},
        bottle(1, ts(3, 8)),
    ]
    series = model.daily_series(entries, NOW, TZ, days=2)
    assert [r["date"] for r in series] == ["2026-12-02", "2026-12-03"]
    assert series[0]["sleep_min"] == 240
    assert series[1]["sleep_min"] == 7 * 60 + 120
    assert series[1]["diapers"] == 1
    assert series[1]["consumed"] == 180
    sleep = model.sleep_stats(entries, NOW)
    assert sleep["current"]["id"] == "s2"


def test_growth_percentiles():
    # médiane OMS garçon à 4 mois = 7,0023 kg -> 50e percentile
    z = growth.z_score("boy", "weight", 4, 7.0023)
    assert abs(z) < 1e-6
    assert growth.percentile(z) == 50.0
    # P97 à 0 mois (table CDC : 97,7e percentile = 4,419 kg pour z = 2)
    assert abs(growth.value_at("boy", "weight", 0, 2.0) - 4.4194) < 0.01
    assert growth.z_score("boy", "weight", 30, 12) is None
    rows = model.growth_stats(
        [{"id": "g", "type": "mesure", "ts": ts(3, 10), "weight": 6.9, "length": 64}],
        date(2026, 7, 6),
        "boy",
        TZ,
    )
    assert rows[0]["weight_p"] is not None
    assert 0 < rows[0]["length_p"] < 100
    curves = growth.curves("girl")
    assert len(curves["head"]) == 49


def test_care_stats():
    entries = [
        {"id": "v", "type": "soin", "ts": ts(3, 9), "kind": "vitamine_d"},
        {"id": "d1", "type": "soin", "ts": ts(3, 2), "kind": "medicament", "name": "Doliprane"},
        {"id": "d2", "type": "soin", "ts": ts(3, 9), "kind": "medicament", "name": "doliprane "},
    ]
    care = model.care_stats(entries, NOW, TZ)
    assert care["vitamin_d_today"] is True
    assert care["medicines"][0]["count_24h"] == 2


def test_summary_runs():
    s = model.summary(
        [bottle(1, ts(3, 8)), meal(1, ts(3, 12), "carotte")],
        default_foods(),
        {},
        SETTINGS,
        list(ALLERGENS),
        date(2026, 7, 6),
        "boy",
        NOW,
        TZ,
    )
    assert s["new_today"] == ["carotte"]
    assert s["counts"]["introduced"] == 1
    assert s["counts"]["tested"] == 1
    assert s["today_meals"] == 1


def test_average_ignores_incomplete_days():
    """Un jour avec un biberon sans quantité bue ne compte pas dans la moyenne par jour."""
    entries = [
        bottle(1, ts(1, 8), consumed=200),
        bottle(2, ts(1, 14), consumed=200),
        bottle(3, ts(2, 8), consumed=None),  # 2 déc. incomplet
        bottle(4, ts(2, 14), consumed=150),
        bottle(5, ts(3, 9), consumed=180),
    ]
    s = model.bottle_stats(entries, NOW, TZ)
    assert s["avg_day_7"] == 400  # seul le 1er déc. est complet
    assert s["complete_days_7"] == 1
    assert s["avg_bottle_7"] == round((200 + 200 + 150) / 3)
    assert s["today_times"] == ["09:00"]


def test_days_7_history():
    """Nombre et heures par jour, aujourd'hui d'abord, jours vides compris."""
    entries = [
        bottle(1, ts(1, 8), consumed=200),
        bottle(2, ts(1, 14, 30), consumed=None),
        bottle(3, ts(3, 9)),
        bottle(4, ts(3, 23)),  # dans le futur : ignoré
    ]
    days = model.bottle_stats(entries, NOW, TZ)["days_7"]
    assert len(days) == 7
    assert days[0] == {"date": "2026-12-03", "nb": 1, "heures": ["09:00"]}
    assert days[1] == {"date": "2026-12-02", "nb": 0, "heures": []}
    assert days[2] == {"date": "2026-12-01", "nb": 2, "heures": ["08:00", "14:30"]}
    assert days[6]["date"] == "2026-11-27"
