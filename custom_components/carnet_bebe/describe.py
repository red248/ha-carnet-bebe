"""Textes courts décrivant une entrée (calendrier, journal de bord)."""

from __future__ import annotations

from .const import (
    CARE_VITAMIN_D,
    T_BOTTLE,
    T_CARE,
    T_DIAPER,
    T_MEAL,
    T_MEASURE,
    T_NOTE,
    T_REACTION,
    T_SLEEP,
    T_TEMP,
)


def _num(value: float | None, unit: str) -> str:
    if value is None:
        return ""
    text = f"{value:g}".replace(".", ",")
    return f"{text} {unit}"


def describe(
    entry: dict, catalog: dict, first_ids: set[str], dose_unit: str = "g"
) -> tuple[str, str]:
    """Titre et description d'une entrée (en français)."""
    kind = entry["type"]
    note = entry.get("note") or ""
    names = lambda ids: ", ".join(catalog.get(i, {}).get("name", i) for i in ids)  # noqa: E731
    if kind == T_BOTTLE:
        prepared, consumed = entry.get("prepared"), entry.get("consumed")
        dose = f"{entry['dose']} {dose_unit} · " if entry.get("dose") else ""
        if consumed is None and entry.get("unknown"):
            title = f"🍼 Biberon {dose}(quantité bue inconnue)"
        elif consumed is None and not prepared:
            title = "🍼 Biberon (quantité à indiquer)"
        elif consumed is None:
            title = f"🍼 Biberon {dose}{prepared} ml (à compléter)"
        elif prepared and prepared != consumed:
            title = f"🍼 Biberon {dose}{consumed} ml bus sur {prepared}"
        else:
            title = f"🍼 Biberon {dose}{consumed} ml"
        extra = " · ".join(x for x in (entry.get("milk"), entry.get("place")) if x)
        return title, "\n".join(x for x in (extra, note) if x)
    if kind == T_MEAL:
        items = entry.get("items", [])
        ids = [i["food"] for i in items]
        new = [i for i in ids if (entry["id"], i) in first_ids]
        # Aliments d'un même pot (numéro « jar ») : « Pomme de terre + Carotte »
        groups: list[list[str]] = []
        for i, item in enumerate(items):
            if item.get("jar") and i and items[i - 1].get("jar") == item["jar"]:
                groups[-1].append(item["food"])
            else:
                groups.append([item["food"]])
        title = "🥄 " + ", ".join(" + ".join(names([f]) for f in g) for g in groups)
        if new:
            title += " ★"
        desc = f"Nouveau : {names(new)}" if new else ""
        return title, "\n".join(x for x in (desc, note) if x)
    if kind == T_REACTION:
        sev = {"legere": "légère", "moderee": "modérée", "severe": "sévère"}.get(
            entry.get("severity") or "", ""
        )
        title = f"⚠️ Réaction {sev}".strip()
        if entry.get("foods"):
            title += f" ({names(entry['foods'])})"
        symptoms = ", ".join(s.replace("_", " ") for s in entry.get("symptoms", []))
        return title, "\n".join(x for x in (symptoms, entry.get("treatment") or "", note) if x)
    if kind == T_DIAPER:
        label = {"pipi": "💧 Pipi", "selles": "💩 Selles", "mixte": "💩 Pipi + selles"}.get(
            entry.get("kind"), "Couche"
        )
        return label, "\n".join(x for x in (entry.get("aspect") or "", note) if x)
    if kind == T_SLEEP:
        return "😴 Sommeil", note
    if kind == T_MEASURE:
        parts = [
            _num(entry.get("weight"), "kg"),
            _num(entry.get("length"), "cm"),
            ("PC " + _num(entry.get("head"), "cm")) if entry.get("head") else "",
        ]
        return "📏 " + " · ".join(p for p in parts if p), note
    if kind == T_CARE:
        if entry.get("kind") == CARE_VITAMIN_D:
            return "💊 Vitamine D", note
        label = entry.get("name") or {"vaccin": "Vaccin"}.get(entry.get("kind"), "Soin")
        return f"💊 {label}" + (f" ({entry['dose']})" if entry.get("dose") else ""), note
    if kind == T_TEMP:
        return f"🌡️ {_num(entry.get('temp'), '°C')}", note
    if kind == T_NOTE:
        return ("⭐ " if entry.get("milestone") else "📝 ") + (note[:60] or "Note"), note
    return kind, note
