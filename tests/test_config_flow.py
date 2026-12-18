"""Configuration."""

from __future__ import annotations

import json
from pathlib import Path

from custom_components.carnet_bebe.const import (
    CONF_BIRTH_DATE,
    CONF_MACHINE_SENSOR,
    CONF_NOTIFY,
    CONF_SEX,
    CONF_STORAGE_ID,
    DOMAIN,
)
from homeassistant import config_entries
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType


async def test_user_flow(hass: HomeAssistant) -> None:
    """Création d'un carnet."""
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"name": "Léo ", CONF_BIRTH_DATE: "2099-01-01", CONF_SEX: "boy"}
    )
    assert result["errors"] == {CONF_BIRTH_DATE: "future_date"}
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"name": "Léo ", CONF_BIRTH_DATE: "2026-07-06", CONF_SEX: "boy"}
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["title"] == "Léo"
    assert len(result["data"][CONF_STORAGE_ID]) == 32


async def test_resume_orphan(hass: HomeAssistant, tmp_path) -> None:
    """Des données restées sur le disque peuvent être reprises."""

    def _write() -> None:
        storage = Path(hass.config.config_dir, ".storage")
        storage.mkdir(parents=True, exist_ok=True)
        (storage / "carnet_bebe.ancien").write_text(
            json.dumps(
                {
                    "version": 1,
                    "key": "carnet_bebe.ancien",
                    "data": {"entries": [{"id": "x", "ts": "2026-11-01T10:00:00+00:00"}]},
                }
            )
        )

    await hass.async_add_executor_job(_write)
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    schema_keys = [str(k) for k in result["data_schema"].schema]
    assert "resume" in schema_keys
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {"name": "Léo", CONF_BIRTH_DATE: "2026-07-06", CONF_SEX: "boy", "resume": "ancien"},
    )
    assert result["data"][CONF_STORAGE_ID] == "ancien"


async def test_options_and_reconfigure(hass: HomeAssistant, setup_entry) -> None:
    """Options (admin) et correction du bébé."""
    hass.services.async_register("notify", "mobile_app_papa", lambda call: None)
    result = await hass.config_entries.options.async_init(setup_entry.entry_id)
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {
            CONF_NOTIFY: ["mobile_app_papa"],
            "notify_delay": 15,
            CONF_MACHINE_SENSOR: "sensor.prise",
            "machine_threshold": 180,
            "machine_interval": 45,
            "machine_max_heat": 3,
        },
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    assert setup_entry.options[CONF_NOTIFY] == ["mobile_app_papa"]
    assert setup_entry.runtime_data.machine.sensor == "sensor.prise"
    assert setup_entry.runtime_data.machine.max_heat.total_seconds() == 180

    result = await setup_entry.start_reconfigure_flow(hass)
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"], {"name": "Léonard", CONF_BIRTH_DATE: "2026-07-07", CONF_SEX: "boy"}
    )
    assert result["reason"] == "reconfigure_successful"
    await hass.async_block_till_done()
    assert setup_entry.title == "Léonard"
    assert setup_entry.data[CONF_BIRTH_DATE] == "2026-07-07"
