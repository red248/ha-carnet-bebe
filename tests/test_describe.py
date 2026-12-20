"""Textes du calendrier et du journal de bord."""

from __future__ import annotations

from custom_components.carnet_bebe.const import DOMAIN, EVENT_ENTRY
from custom_components.carnet_bebe.describe import describe
from custom_components.carnet_bebe.foods import default_foods
from custom_components.carnet_bebe.logbook import async_describe_events
from homeassistant.components.logbook import LOGBOOK_ENTRY_MESSAGE, LOGBOOK_ENTRY_NAME
from homeassistant.core import Event, HomeAssistant

CAT = default_foods()


def title(entry: dict, first=frozenset()) -> str:
    return describe({"id": "e1", **entry}, CAT, set(first))[0]


def test_titles() -> None:
    """Un titre lisible par type."""
    assert (
        title({"type": "biberon", "prepared": 210, "consumed": None})
        == "🍼 Biberon 210 ml (à compléter)"
    )
    assert title({"type": "biberon", "prepared": 180, "consumed": 180}) == "🍼 Biberon 180 ml"
    assert (
        title({"type": "biberon", "dose": 150, "prepared": 170, "consumed": 160})
        == "🍼 Biberon 150 g · 160 ml bus sur 170"
    )
    assert (
        title({"type": "biberon", "dose": 150, "prepared": 170, "consumed": None, "unknown": True})
        == "🍼 Biberon 150 g · (quantité bue inconnue)"
    )
    assert title({"type": "repas", "items": [{"food": "kiwi"}]}, {("e1", "kiwi")}) == "🥄 Kiwi ★"
    pot = [
        {"food": "pomme_de_terre", "jar": 1},
        {"food": "carotte", "jar": 1},
        {"food": "pomme", "form": "morceaux"},
    ]
    assert title({"type": "repas", "items": pot}) == "🥄 Pomme de terre + Carotte, Pomme"
    assert (
        title({"type": "reaction", "severity": "moderee", "foods": ["oeuf"]})
        == "⚠️ Réaction modérée (Œuf (cuit dur))"
    )
    assert title({"type": "couche", "kind": "mixte"}) == "💩 Pipi + selles"
    assert title({"type": "sommeil"}) == "😴 Sommeil"
    assert title({"type": "mesure", "weight": 6.95, "head": 41.8}) == "📏 6,95 kg · PC 41,8 cm"
    assert title({"type": "soin", "kind": "vitamine_d"}) == "💊 Vitamine D"
    assert (
        title({"type": "soin", "kind": "medicament", "name": "Doliprane", "dose": "6 kg"})
        == "💊 Doliprane (6 kg)"
    )
    assert title({"type": "soin", "kind": "vaccin"}) == "💊 Vaccin"
    assert title({"type": "temperature", "temp": 38.2}) == "🌡️ 38,2 °C"
    assert title({"type": "note", "note": "Première dent", "milestone": True}) == "⭐ Première dent"
    assert title({"type": "note"}) == "📝 Note"
    desc = describe(
        {"id": "x", "type": "reaction", "symptoms": ["eczema"], "treatment": "rien", "note": "n"},
        CAT,
        set(),
    )[1]
    assert desc == "eczema\nrien\nn"


async def test_logbook(hass: HomeAssistant, setup_entry) -> None:
    """Une ligne de journal de bord par entrée."""
    described = {}
    async_describe_events(hass, lambda domain, event, fn: described.setdefault(event, fn))
    fn = described[EVENT_ENTRY]
    event = Event(
        EVENT_ENTRY,
        {
            "config_entry_id": setup_entry.entry_id,
            "baby": "Léo",
            "action": "update",
            "type": "biberon",
            "entry": {
                "id": "a",
                "type": "biberon",
                "dose": 180,
                "prepared": 205,
                "consumed": 150,
                "by_name": "Papa",
            },
        },
    )
    line = fn(event)
    assert line[LOGBOOK_ENTRY_NAME] == "Léo"
    assert line[LOGBOOK_ENTRY_MESSAGE] == "modifié · 🍼 Biberon 180 g · 150 ml bus sur 205 — Papa"
    assert DOMAIN == "carnet_bebe"
