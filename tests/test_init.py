"""Chargement, capteurs, actions, API websocket."""

from __future__ import annotations

import asyncio
from datetime import timedelta

from freezegun.api import FrozenDateTimeFactory
import pytest
import voluptuous as vol

from custom_components.carnet_bebe.const import DOMAIN, EVENT_ENTRY
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.util import dt as dt_util


async def test_setup_and_unload(hass: HomeAssistant, setup_entry, hass_storage) -> None:
    """Le carnet se charge, crée ses entités et enregistre le panneau."""
    assert setup_entry.state is ConfigEntryState.LOADED
    assert setup_entry.mock_register.call_count == 1
    kwargs = setup_entry.mock_register.call_args.kwargs
    assert kwargs["frontend_url_path"] == "carnet-bebe"
    assert kwargs["sidebar_title"] == "Léo"
    assert kwargs["require_admin"] is False
    assert hass.states.get("sensor.leo_lait_bu_aujourd_hui").state == "0"
    assert hass.states.get("binary_sensor.leo_biberon_a_completer").state == "off"
    assert hass.states.get("calendar.leo_journal") is not None
    assert hass.states.get("sensor.leo_aliments_en_observation").state == "aucun"
    assert await hass.config_entries.async_unload(setup_entry.entry_id)
    assert setup_entry.state is ConfigEntryState.NOT_LOADED


async def test_services_flow(hass: HomeAssistant, setup_entry, hass_storage) -> None:
    """Biberon à compléter puis complété, repas, réaction, résumé."""
    events = []
    hass.bus.async_listen(EVENT_ENTRY, events.append)
    res = await hass.services.async_call(
        DOMAIN, "ajouter_biberon", {"prepare": 210}, blocking=True, return_response=True
    )
    await hass.async_block_till_done()
    assert hass.states.get("binary_sensor.leo_biberon_a_completer").state == "on"
    await hass.services.async_call(DOMAIN, "completer_biberon", {"reste": 40}, blocking=True)
    await hass.async_block_till_done()
    assert hass.states.get("sensor.leo_lait_bu_aujourd_hui").state == "170"
    assert hass.states.get("binary_sensor.leo_biberon_a_completer").state == "off"
    assert events[0].data["id"] == res["id"]
    assert [e.data["action"] for e in events] == ["add", "update"]

    await hass.services.async_call(
        DOMAIN, "ajouter_repas", {"aliments": ["Carotte"], "gout": "aime"}, blocking=True
    )
    await hass.async_block_till_done()
    assert hass.states.get("sensor.leo_aliments_en_observation").state == "Carotte"
    assert hass.states.get("binary_sensor.leo_observation_en_cours").state == "on"
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(
            DOMAIN, "ajouter_repas", {"aliments": ["pierre philosophale"]}, blocking=True
        )
    await hass.services.async_call(
        DOMAIN,
        "ajouter_reaction",
        {"aliments": ["carotte"], "symptomes": ["rougeurs_bouche"], "gravite": "legere"},
        blocking=True,
    )
    await hass.services.async_call(DOMAIN, "ajouter_soin", {"type": "vitamine_d"}, blocking=True)
    await hass.services.async_call(
        DOMAIN, "ajouter_mesure", {"poids": 6.9, "taille": 64}, blocking=True
    )
    await hass.services.async_call(DOMAIN, "ajouter_couche", {"type": "mixte"}, blocking=True)
    await hass.services.async_call(DOMAIN, "sommeil", {}, blocking=True)
    await hass.async_block_till_done()
    assert hass.states.get("binary_sensor.leo_dort").state == "on"
    await hass.services.async_call(DOMAIN, "sommeil", {}, blocking=True)
    await hass.async_block_till_done()
    assert hass.states.get("binary_sensor.leo_dort").state == "off"
    assert hass.states.get("binary_sensor.leo_vitamine_d_donnee").state == "on"
    assert hass.states.get("sensor.leo_poids").state == "6.9"
    assert hass.states.get("sensor.leo_couches_aujourd_hui").state == "1"
    summary = await hass.services.async_call(
        DOMAIN, "resume", {}, blocking=True, return_response=True
    )
    assert summary["bebe"] == "Léo"
    assert summary["aliments"]["Carotte"]["statut"] == "reaction"
    assert len(summary["entrees"]) == 7  # le sommeil démarré puis fini = 1 entrée

    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(DOMAIN, "supprimer_entree", {"id": "nope"}, blocking=True)
    await hass.services.async_call(DOMAIN, "supprimer_entree", {"id": res["id"]}, blocking=True)
    await hass.async_block_till_done()
    assert hass.states.get("sensor.leo_biberons_aujourd_hui").state == "0"


async def test_storage_persists(
    hass: HomeAssistant, setup_entry, hass_storage, freezer: FrozenDateTimeFactory
) -> None:
    """Les données sont écrites dans .storage."""
    await hass.services.async_call(
        DOMAIN, "ajouter_biberon", {"prepare": 150, "bu": 150}, blocking=True
    )
    freezer.tick(timedelta(seconds=5))
    await hass.async_block_till_done()
    from pytest_homeassistant_custom_component.common import async_fire_time_changed

    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    data = hass_storage["carnet_bebe.abc123"]["data"]
    assert data["entries"][0]["prepared"] == 150


async def test_websocket(hass: HomeAssistant, setup_entry, hass_ws_client) -> None:
    """Le panneau lit, écrit et suit les changements."""
    client = await hass_ws_client(hass)
    receive = client.receive_json

    async def _receive():
        msg = await asyncio.wait_for(receive(), 3)
        print("<<", str(msg)[:160])
        return msg

    client.receive_json = _receive
    eid = setup_entry.entry_id
    await client.send_json_auto_id({"type": "carnet_bebe/babies"})
    msg = await client.receive_json()
    assert msg["result"][0]["name"] == "Léo"

    await client.send_json_auto_id({"type": "carnet_bebe/subscribe", "entry_id": eid})
    sub = await client.receive_json()
    assert sub["success"]

    await client.send_json_auto_id(
        {
            "type": "carnet_bebe/entry/save",
            "entry_id": eid,
            "entry": {"type": "biberon", "prepared": 210, "consumed": 200},
        }
    )
    event = await client.receive_json()
    assert event["event"]["action"] == "add"
    saved = await client.receive_json()
    assert saved["success"], saved
    entry_id = saved["result"]["id"]
    assert saved["result"]["by_name"]

    await client.send_json_auto_id(
        {
            "type": "carnet_bebe/entry/save",
            "entry_id": eid,
            "entry": {"id": entry_id, "consumed": 210},
        }
    )
    await client.receive_json()
    updated = await client.receive_json()
    assert updated["result"]["consumed"] == 210

    await client.send_json_auto_id(
        {"type": "carnet_bebe/entry/save", "entry_id": eid, "entry": {"type": "repas", "items": []}}
    )
    bad = await client.receive_json()
    assert not bad["success"]
    assert bad["error"]["code"] == "invalid"

    await client.send_json_auto_id({"type": "carnet_bebe/data", "entry_id": eid})
    data = await client.receive_json()
    result = data["result"]
    assert result["summary"]["bottles"]["today_consumed"] == 210
    assert "carotte" in result["catalog"]
    assert len(result["curves"]["weight"]) == 49
    assert result["entries"][0]["id"] == entry_id

    await client.send_json_auto_id(
        {
            "type": "carnet_bebe/food/save",
            "entry_id": eid,
            "food": {"name": "Purée maison", "cat": "legume", "allergens": ["lait"]},
        }
    )
    await client.receive_json()
    food = await client.receive_json()
    assert food["result"]["id"] == "perso_puree_maison"
    await client.send_json_auto_id(
        {
            "type": "carnet_bebe/food/override",
            "entry_id": eid,
            "food": "kiwi",
            "status": "eviter",
            "note": "avis allergo",
        }
    )
    await client.receive_json()
    assert (await client.receive_json())["success"]
    await client.send_json_auto_id(
        {
            "type": "carnet_bebe/settings",
            "entry_id": eid,
            "settings": {"bottle_ml": 240, "observation_days": 4},
        }
    )
    await client.receive_json()
    settings = await client.receive_json()
    assert settings["result"]["bottle_ml"] == 240

    await client.send_json_auto_id({"type": "carnet_bebe/export", "entry_id": eid})
    export = (await client.receive_json())["result"]
    assert export["format"] == "carnet_bebe"
    assert export["overrides"]["kiwi"]["status"] == "eviter"

    await client.send_json_auto_id(
        {"type": "carnet_bebe/entry/delete", "entry_id": eid, "item_id": entry_id}
    )
    await client.receive_json()
    assert (await client.receive_json())["success"]

    # réimport : l'entrée supprimée revient, rien n'est dupliqué
    await client.send_json_auto_id({"type": "carnet_bebe/import", "entry_id": eid, "data": export})
    await client.receive_json()
    imported = await client.receive_json()
    assert imported["result"]["added"] == 1

    await client.send_json_auto_id(
        {
            "type": "carnet_bebe/entries",
            "entry_id": eid,
            "start": (dt_util.now() - timedelta(days=1)).isoformat(),
            "types": ["biberon"],
        }
    )
    rows = await client.receive_json()
    assert rows["result"]["total"] == 1


async def test_calendar(hass: HomeAssistant, setup_entry, hass_client) -> None:
    """Le journal est lisible dans l'agenda."""
    await hass.services.async_call(DOMAIN, "ajouter_repas", {"aliments": ["oeuf"]}, blocking=True)
    await hass.services.async_call(
        DOMAIN, "ajouter_biberon", {"prepare": 210, "bu": 180}, blocking=True
    )
    await hass.async_block_till_done()
    client = await hass_client()
    start = (dt_util.now() - timedelta(hours=2)).isoformat()
    end = (dt_util.now() + timedelta(hours=2)).isoformat()
    resp = await client.get(
        "/api/calendars/calendar.leo_journal", params={"start": start, "end": end}
    )
    events = await resp.json()
    titles = sorted(e["summary"] for e in events)
    assert titles == ["🍼 Biberon 180/210 ml", "🥄 Œuf (cuit dur) ★"]


async def test_meal_slot(hass: HomeAssistant, setup_entry) -> None:
    """Repas par moment de la journée : heure nominale du jour, moment gardé."""
    res = await hass.services.async_call(
        DOMAIN,
        "ajouter_repas",
        {"aliments": ["pomme"], "moment": "soir"},
        blocking=True,
        return_response=True,
    )
    entry = setup_entry.runtime_data.store.entries[res["id"]]
    local = dt_util.as_local(dt_util.parse_datetime(entry["ts"]))
    assert (entry["slot"], local.hour, local.minute) == ("soir", 19, 0)
    assert local.date() == dt_util.now().date()
    store = setup_entry.runtime_data.store
    assert store.settings["meal_slots"] == ["midi", "soir"]
    store.save_settings({"meal_slots": ["matin", "midi", "soir"]})
    assert store.settings["meal_slots"] == ["matin", "midi", "soir"]
    with pytest.raises(vol.Invalid):
        store.save_settings({"meal_slots": []})
