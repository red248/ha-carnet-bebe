"""Rejoue de vraies chauffes de BabyBrezza : nettoyage écarté, vrais biberons gardés."""

from __future__ import annotations

from datetime import timedelta
import json
from pathlib import Path

from freezegun.api import FrozenDateTimeFactory
import pytest
from pytest_homeassistant_custom_component.common import async_fire_time_changed

from custom_components.carnet_bebe.const import CONF_MACHINE_SENSOR, CONF_MACHINE_THRESHOLD
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

SENSOR = "sensor.babybrezza_moyenne_1_min"
DATA = json.loads((Path(__file__).parent / "chauffes_babybrezza.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize(
    "entry_options", [{CONF_MACHINE_SENSOR: SENSOR, CONF_MACHINE_THRESHOLD: 180}]
)
@pytest.mark.parametrize("cas", ["nettoyage", "reservoir", "biberon"])
async def test_replay(
    hass: HomeAssistant, setup_entry, freezer: FrozenDateTimeFactory, cas: str
) -> None:
    """Chaque relevé réel donne le bon nombre de biberons détectés."""
    start = dt_util.now().replace(hour=12, minute=0, second=0, microsecond=0) + timedelta(days=1)
    for offset, value in DATA[cas]["serie"]:
        freezer.move_to(start + timedelta(seconds=offset))
        async_fire_time_changed(hass)
        hass.states.async_set(SENSOR, str(value))
        await hass.async_block_till_done()
    freezer.tick(timedelta(minutes=10))
    async_fire_time_changed(hass)
    await hass.async_block_till_done()
    found = [e for e in setup_entry.runtime_data.store.entries.values() if e["type"] == "biberon"]
    assert len(found) == DATA[cas]["attendu"], DATA[cas]["note"]
