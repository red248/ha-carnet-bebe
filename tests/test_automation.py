"""Détection par la machine et notifications actionnables."""

from __future__ import annotations

from datetime import timedelta

from freezegun.api import FrozenDateTimeFactory
import pytest
from pytest_homeassistant_custom_component.common import async_fire_time_changed, async_mock_service

from custom_components.carnet_bebe.const import (
    CONF_MACHINE_MAX_HEAT,
    CONF_MACHINE_SENSOR,
    CONF_MACHINE_THRESHOLD,
    CONF_NOTIFY,
    CONF_NOTIFY_DELAY,
    CONF_VITD_TIME,
    DOMAIN,
)
from custom_components.carnet_bebe.reminders import parse_dose_reply, parse_leftover
from custom_components.carnet_bebe.store import bottle_volume
from homeassistant.core import Context, HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.util import dt as dt_util

SENSOR = "sensor.prise_babybrezza_puissance"


def bottles(entry):
    return [e for e in entry.runtime_data.store.entries.values() if e["type"] == "biberon"]


@pytest.mark.parametrize(
    "entry_options", [{CONF_MACHINE_SENSOR: SENSOR, CONF_MACHINE_THRESHOLD: 180}]
)
async def test_machine_detection(
    hass: HomeAssistant, setup_entry, freezer: FrozenDateTimeFactory
) -> None:
    """Un passage au-dessus du seuil = un biberon, pas deux en 45 min, rien au retour d'indisponibilité."""
    # juste après le démarrage : ignoré (moyenne « 1 min » calculée sur une ou deux mesures)
    hass.states.async_set(SENSOR, "100")
    hass.states.async_set(SENSOR, "300")
    await hass.async_block_till_done()
    assert bottles(setup_entry) == []
    freezer.tick(timedelta(minutes=4))
    hass.states.async_set(SENSOR, "unavailable")
    hass.states.async_set(SENSOR, "250")
    await hass.async_block_till_done()
    assert bottles(setup_entry) == []
    hass.states.async_set(SENSOR, "120")
    hass.states.async_set(SENSOR, "260")
    await hass.async_block_till_done()
    found = bottles(setup_entry)
    assert len(found) == 1
    assert found[0]["auto"] is True
    assert found[0]["prepared"] is None  # seule l'heure est enregistrée
    assert found[0]["consumed"] is None
    freezer.tick(timedelta(minutes=10))
    hass.states.async_set(SENSOR, "100")
    hass.states.async_set(SENSOR, "270")
    await hass.async_block_till_done()
    assert len(bottles(setup_entry)) == 1
    freezer.tick(timedelta(minutes=50))
    hass.states.async_set(SENSOR, "100")
    hass.states.async_set(SENSOR, "270")
    await hass.async_block_till_done()
    assert len(bottles(setup_entry)) == 2


@pytest.mark.parametrize(
    "entry_options", [{CONF_MACHINE_SENSOR: SENSOR, CONF_MACHINE_THRESHOLD: 180}]
)
async def test_long_heat_not_a_bottle(
    hass: HomeAssistant, setup_entry, freezer: FrozenDateTimeFactory
) -> None:
    """Plus de 2 min 30 au-dessus du seuil : nettoyage ou réservoir remis, la détection est retirée."""
    store = setup_entry.runtime_data.store
    freezer.move_to(dt_util.now().replace(hour=12, minute=0) + timedelta(days=1))

    async def heat(minutes: float) -> str:
        hass.states.async_set(SENSOR, "100")
        hass.states.async_set(SENSOR, "275")
        await hass.async_block_till_done()
        entry_id = max(bottles(setup_entry), key=lambda e: e["ts"])["id"]
        for _ in range(int(minutes * 2)):
            freezer.tick(timedelta(seconds=30))
            async_fire_time_changed(hass)
            await hass.async_block_till_done()
        hass.states.async_set(SENSOR, "120")
        await hass.async_block_till_done()
        return entry_id

    # nettoyage : 3 min 30 de chauffe → retiré
    cleaning = await heat(3.5)
    assert cleaning not in store.entries
    # un vrai biberon juste après n'est pas bloqué par l'écart de 45 min
    freezer.tick(timedelta(minutes=5))
    bottle = await heat(1)
    assert bottle in store.entries
    freezer.tick(timedelta(minutes=10))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert bottle in store.entries
    # chauffe longue, mais réglage déjà choisi pendant la chauffe → gardé
    freezer.tick(timedelta(hours=1))
    hass.states.async_set(SENSOR, "100")
    hass.states.async_set(SENSOR, "280")
    await hass.async_block_till_done()
    chosen = max(bottles(setup_entry), key=lambda e: e["ts"])["id"]
    store.update_entry(chosen, {"dose": 150, "prepared": 170})
    freezer.tick(timedelta(minutes=4))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert chosen in store.entries


@pytest.mark.parametrize(
    "entry_options",
    [{CONF_MACHINE_SENSOR: SENSOR, CONF_MACHINE_THRESHOLD: 180, CONF_MACHINE_MAX_HEAT: 0}],
)
async def test_long_heat_filter_off(
    hass: HomeAssistant, setup_entry, freezer: FrozenDateTimeFactory
) -> None:
    """Tri désactivé (0) : une chauffe longue reste un biberon détecté."""
    freezer.move_to(dt_util.now().replace(hour=12, minute=0) + timedelta(days=1))
    hass.states.async_set(SENSOR, "100")
    hass.states.async_set(SENSOR, "275")
    await hass.async_block_till_done()
    freezer.tick(timedelta(minutes=5))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert len(bottles(setup_entry)) == 1


@pytest.mark.parametrize(
    "entry_options",
    [{CONF_NOTIFY: ["notify.mobile_app_papa", "mobile_app_maman"], CONF_NOTIFY_DELAY: 20}],
)
async def test_bottle_prompt(
    hass: HomeAssistant, setup_entry, freezer: FrozenDateTimeFactory
) -> None:
    """Question envoyée aux deux téléphones, réponse appliquée, notification effacée partout."""
    freezer.move_to(dt_util.now().replace(hour=12, minute=0) + timedelta(days=1))
    papa = async_mock_service(hass, "notify", "mobile_app_papa")
    maman = async_mock_service(hass, "notify", "mobile_app_maman")
    res = await hass.services.async_call(
        DOMAIN, "ajouter_biberon", {"reglage": 150}, blocking=True, return_response=True
    )
    freezer.tick(timedelta(minutes=19))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert papa == []
    freezer.tick(timedelta(minutes=2))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert len(papa) == 1 and len(maman) == 1
    data = papa[0].data
    assert data["title"] == "🍼 Combien Léo a bu ?"
    assert data["message"].startswith("Biberon de 150 g (≈ 170 ml) préparé à ")
    actions = data["data"]["actions"]
    assert actions[0]["title"] == "Tout bu (170 ml)"
    assert actions[0]["action"] == f"CARNET|{setup_entry.entry_id}|{res['id']}|all"
    assert actions[3]["behavior"] == "textInput"
    assert setup_entry.runtime_data.store.entries[res["id"]]["notified"] is True

    hass.bus.async_fire(
        "mobile_app_notification_action",
        {"action": actions[3]["action"], "reply_text": "il reste 40"},
        context=Context(user_id=None),
    )
    await hass.async_block_till_done()
    # la réponse libre donne ce qui reste dans le biberon : 170 - 40
    assert setup_entry.runtime_data.store.entries[res["id"]]["consumed"] == 130
    assert papa[-1].data["message"] == "clear_notification"
    assert maman[-1].data["data"]["tag"] == f"carnet_bebe_{res['id']}"


@pytest.mark.parametrize(
    "entry_options",
    [{CONF_NOTIFY: ["mobile_app_papa"], CONF_NOTIFY_DELAY: 20}],
)
async def test_completed_before_prompt(
    hass: HomeAssistant, setup_entry, freezer: FrozenDateTimeFactory
) -> None:
    """Biberon complété dans le panneau avant le délai : pas de question."""
    freezer.move_to(dt_util.now().replace(hour=12, minute=0) + timedelta(days=1))
    papa = async_mock_service(hass, "notify", "mobile_app_papa")
    res = await hass.services.async_call(
        DOMAIN, "ajouter_biberon", {"prepare": 180}, blocking=True, return_response=True
    )
    await hass.services.async_call(DOMAIN, "completer_biberon", {"id": res["id"]}, blocking=True)
    freezer.tick(timedelta(minutes=30))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert papa == []


@pytest.mark.parametrize(
    "entry_options",
    [{CONF_NOTIFY: ["mobile_app_papa"], CONF_VITD_TIME: "19:00:00"}],
)
async def test_vitamin_d_reminder(
    hass: HomeAssistant, setup_entry, freezer: FrozenDateTimeFactory
) -> None:
    """Rappel le soir si pas noté, et le bouton « C'est fait » l'enregistre."""
    papa = async_mock_service(hass, "notify", "mobile_app_papa")
    target = dt_util.now().replace(hour=19, minute=0, second=0, microsecond=0)
    if target <= dt_util.now():
        target += timedelta(days=1)
    # HA décale chaque minuterie de quelques centaines de ms
    target += timedelta(seconds=1)
    freezer.move_to(target)
    async_fire_time_changed(hass, target)
    await hass.async_block_till_done()
    assert len(papa) == 1
    action = papa[0].data["data"]["actions"][0]["action"]
    hass.bus.async_fire("mobile_app_notification_action", {"action": action})
    await hass.async_block_till_done()
    summary = setup_entry.runtime_data.coordinator.compute()
    assert summary["care"]["vitamin_d_today"] is True
    assert papa[-1].data["message"] == "clear_notification"


def test_parse_reply() -> None:
    """Réponses libres : on répond par ce qui reste dans le biberon."""
    assert parse_leftover("40", 210) == 170
    assert parse_leftover("reste 40 ml", 210) == 170
    assert parse_leftover("bu 150", 210) == 150
    assert parse_leftover("Tout", 210) == 210
    assert parse_leftover("la moitié", 210) == 105
    assert parse_leftover("bof", 210) is None
    assert parse_leftover("", 210) is None
    vol = lambda dose: bottle_volume(dose, 1.14)  # noqa: E731
    assert parse_dose_reply("150 30", vol) == (150, 170, 140)
    assert parse_dose_reply("150", vol) == (150, 170, 170)
    assert parse_dose_reply("150 reste 30", vol) == (150, 170, 140)
    assert parse_dose_reply("150 bu 120", vol) == (150, 170, 120)
    assert parse_dose_reply("bof", vol) == (None, None, None)


def test_bottle_volume() -> None:
    """Réglage de la machine -> volume réel, arrondi à 5 ml (exemples d'Émilien : 60, 150, 210)."""
    doses = [60, 90, 120, 150, 180, 210, 240, 270, 300]
    assert [bottle_volume(d, 1.14) for d in doses] == [70, 105, 135, 170, 205, 240, 275, 310, 340]
    assert bottle_volume(150, 1) == 150
    assert bottle_volume(None, 1.14) is None


@pytest.mark.parametrize(
    "entry_options",
    [{CONF_NOTIFY: ["mobile_app_papa"], CONF_MACHINE_SENSOR: SENSOR}],
)
async def test_default_delay_and_manual_completion(
    hass: HomeAssistant, setup_entry, hass_ws_client, freezer: FrozenDateTimeFactory
) -> None:
    """Délai par défaut d'1 h ; un parent qui complète avant n'a pas de notification."""
    papa = async_mock_service(hass, "notify", "mobile_app_papa")
    client = await hass_ws_client(hass)
    freezer.move_to(
        dt_util.now().replace(hour=12, minute=0) + timedelta(days=1)
    )  # en journée, après le démarrage
    hass.states.async_set(SENSOR, "100")
    hass.states.async_set(SENSOR, "250")
    hass.states.async_set(SENSOR, "100")  # fin de la chauffe
    await hass.async_block_till_done()
    bottle = bottles(setup_entry)[0]
    freezer.tick(timedelta(minutes=40))
    await client.send_json_auto_id(
        {
            "type": "carnet_bebe/entry/save",
            "entry_id": setup_entry.entry_id,
            "entry": {"id": bottle["id"], "consumed": 180},
        }
    )
    assert (await client.receive_json())["success"]
    freezer.tick(timedelta(minutes=30))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert papa == []
    # un biberon non complété, lui, déclenche la question au bout d'1 h (pas avant)
    freezer.tick(timedelta(minutes=50))
    hass.states.async_set(SENSOR, "100")
    hass.states.async_set(SENSOR, "250")
    hass.states.async_set(SENSOR, "100")  # fin de la chauffe
    await hass.async_block_till_done()
    freezer.tick(timedelta(minutes=59))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert papa == []
    freezer.tick(timedelta(minutes=2))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert len(papa) == 1


@pytest.mark.parametrize("entry_options", [{CONF_MACHINE_SENSOR: SENSOR}])
async def test_detected_bottle_time_only(
    hass: HomeAssistant, setup_entry, freezer: FrozenDateTimeFactory
) -> None:
    """Le biberon détecté n'a que l'heure ; la quantité se donne ensuite (action ou panneau)."""
    await hass.services.async_call(
        DOMAIN, "ajouter_biberon", {"prepare": 90, "bu": 80}, blocking=True
    )
    freezer.tick(timedelta(hours=2))
    freezer.move_to(
        dt_util.now().replace(hour=12, minute=0) + timedelta(days=1)
    )  # en journée, après le démarrage
    hass.states.async_set(SENSOR, "100")
    hass.states.async_set(SENSOR, "250")
    hass.states.async_set(SENSOR, "100")  # fin de la chauffe
    await hass.async_block_till_done()
    detected = next(b for b in bottles(setup_entry) if b.get("auto"))
    assert detected["prepared"] is None
    assert hass.states.get("binary_sensor.leo_biberon_a_completer").state == "on"
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(DOMAIN, "completer_biberon", {}, blocking=True)
    await hass.services.async_call(
        DOMAIN, "completer_biberon", {"reglage": 150, "reste": 20}, blocking=True
    )
    done = setup_entry.runtime_data.store.entries[detected["id"]]
    assert (done["dose"], done["prepared"], done["consumed"]) == (150, 170, 150)
    # le réglage proposé dans le formulaire suit toujours le dernier biberon
    assert setup_entry.runtime_data.store.default_dose() == 150
    setup_entry.runtime_data.store.save_settings({"bottle_follow_last": False, "bottle_ml": 120})
    assert setup_entry.runtime_data.store.default_dose() == 120


@pytest.mark.parametrize(
    "entry_options",
    [{CONF_NOTIFY: ["mobile_app_papa"], CONF_MACHINE_SENSOR: SENSOR}],
)
async def test_prompt_without_amount(
    hass: HomeAssistant, setup_entry, freezer: FrozenDateTimeFactory
) -> None:
    """Biberon détecté non complété au bout d'1 h : préparé et bu en une seule réponse."""
    papa = async_mock_service(hass, "notify", "mobile_app_papa")
    freezer.move_to(
        dt_util.now().replace(hour=12, minute=0) + timedelta(days=1)
    )  # en journée, après le démarrage
    hass.states.async_set(SENSOR, "100")
    hass.states.async_set(SENSOR, "250")
    hass.states.async_set(SENSOR, "100")  # fin de la chauffe
    await hass.async_block_till_done()
    bottle = bottles(setup_entry)[0]
    freezer.tick(timedelta(minutes=61))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert len(papa) == 1
    data = papa[0].data
    assert data["message"] == "Quel réglage, et combien il en reste ? (pour Léo)"
    actions = data["data"]["actions"]
    assert actions[0]["behavior"] == "textInput"
    assert actions[1]["title"] == "Pas un biberon" and actions[1]["destructive"] is True
    assert actions[2] == {"action": "URI", "title": "Ouvrir le carnet", "uri": "/carnet-bebe"}
    hass.bus.async_fire(
        "mobile_app_notification_action", {"action": actions[0]["action"], "reply_text": "150 30"}
    )
    await hass.async_block_till_done()
    done = setup_entry.runtime_data.store.entries[bottle["id"]]
    assert (done["dose"], done["prepared"], done["consumed"]) == (150, 170, 140)
    assert papa[-1].data["message"] == "clear_notification"


@pytest.mark.parametrize(
    "entry_options",
    [{CONF_NOTIFY: ["mobile_app_papa"], CONF_MACHINE_SENSOR: SENSOR}],
)
async def test_not_a_bottle(
    hass: HomeAssistant, setup_entry, freezer: FrozenDateTimeFactory
) -> None:
    """« Pas un biberon » (nettoyage…) supprime la détection, jamais un biberon déjà réglé."""
    papa = async_mock_service(hass, "notify", "mobile_app_papa")
    store = setup_entry.runtime_data.store
    freezer.move_to(
        dt_util.now().replace(hour=12, minute=0) + timedelta(days=1)
    )  # en journée, après le démarrage
    hass.states.async_set(SENSOR, "100")
    hass.states.async_set(SENSOR, "250")
    hass.states.async_set(SENSOR, "100")  # fin de la chauffe
    await hass.async_block_till_done()
    first = bottles(setup_entry)[0]
    freezer.tick(timedelta(minutes=61))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    action = papa[0].data["data"]["actions"][1]["action"]
    assert action.endswith(f"|{first['id']}|nob")
    hass.bus.async_fire("mobile_app_notification_action", {"action": action})
    await hass.async_block_till_done()
    assert first["id"] not in store.entries
    assert papa[-1].data["message"] == "clear_notification"
    assert hass.states.get("binary_sensor.leo_biberon_a_completer").state == "off"
    # une détection dont le réglage a été choisi entre-temps n'est pas supprimée
    freezer.tick(timedelta(hours=2))
    hass.states.async_set(SENSOR, "100")
    hass.states.async_set(SENSOR, "250")
    hass.states.async_set(SENSOR, "100")  # fin de la chauffe
    await hass.async_block_till_done()
    second = bottles(setup_entry)[0]
    freezer.tick(timedelta(minutes=61))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    action = papa[-1].data["data"]["actions"][1]["action"]
    store.update_entry(second["id"], {"dose": 150, "prepared": 170})
    hass.bus.async_fire("mobile_app_notification_action", {"action": action})
    await hass.async_block_till_done()
    assert store.entries[second["id"]]["dose"] == 150


@pytest.mark.parametrize(
    "entry_options",
    [{CONF_NOTIFY: ["mobile_app_papa"], CONF_NOTIFY_DELAY: 60}],
)
async def test_no_prompt_at_night(
    hass: HomeAssistant, setup_entry, freezer: FrozenDateTimeFactory
) -> None:
    """Biberon de 3 h du matin non rempli : pas de notification à 4 h, il reste à compléter."""
    papa = async_mock_service(hass, "notify", "mobile_app_papa")
    night = (dt_util.now() + timedelta(days=1)).replace(hour=3, minute=0, second=0, microsecond=0)
    freezer.move_to(night)
    res = await hass.services.async_call(
        DOMAIN, "ajouter_biberon", {"prepare": 150}, blocking=True, return_response=True
    )
    freezer.tick(timedelta(minutes=61))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    assert papa == []
    entry = setup_entry.runtime_data.store.entries[res["id"]]
    assert entry["consumed"] is None and entry["notified"] is True
    assert hass.states.get("binary_sensor.leo_biberon_a_completer").state == "on"


def test_in_quiet_hours() -> None:
    """Plage de nuit qui passe minuit, plage de jour, désactivée."""
    from datetime import time

    from custom_components.carnet_bebe.reminders import in_quiet_hours

    assert in_quiet_hours(time(23, 0), "21:00", "07:30")
    assert in_quiet_hours(time(3, 0), "21:00", "07:30")
    assert not in_quiet_hours(time(7, 30), "21:00", "07:30")
    assert not in_quiet_hours(time(12, 0), "21:00", "07:30")
    assert in_quiet_hours(time(13, 0), "12:00", "14:00")
    assert not in_quiet_hours(time(3, 0), None, None)
    assert not in_quiet_hours(time(3, 0), "", "")
