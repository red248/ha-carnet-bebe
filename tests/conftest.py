"""Fixtures communes."""

from __future__ import annotations

from unittest.mock import patch

import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.carnet_bebe.const import (
    CONF_BIRTH_DATE,
    CONF_SEX,
    CONF_STORAGE_ID,
    DOMAIN,
)


@pytest.fixture(autouse=True)
def auto_enable_custom_integrations(enable_custom_integrations):
    """Autorise les intégrations personnalisées."""
    return


@pytest.fixture
def entry_options() -> dict:
    """Options de l'entrée (surchargées par certains tests)."""
    return {}


@pytest.fixture
def config_entry(entry_options) -> MockConfigEntry:
    """Un bébé fictif."""
    return MockConfigEntry(
        domain=DOMAIN,
        title="Léo",
        data={CONF_STORAGE_ID: "abc123", CONF_BIRTH_DATE: "2026-07-06", CONF_SEX: "boy"},
        options=entry_options,
        unique_id="abc123",
    )


@pytest.fixture
async def setup_entry(hass, config_entry, hass_storage):
    """Charge l'intégration avec ses dépendances (http, frontend)."""
    await hass.config.async_set_time_zone("Europe/Paris")
    hass.config.language = "fr"
    config_entry.add_to_hass(hass)
    with patch("homeassistant.components.panel_custom.async_register_panel") as register:
        assert await hass.config_entries.async_setup(config_entry.entry_id)
        await hass.async_block_till_done()
    config_entry.mock_register = register
    return config_entry
