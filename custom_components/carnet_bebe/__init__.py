"""Carnet de bébé : biberons, diversification, allergies, santé — tout reste dans Home Assistant."""

from __future__ import annotations

from dataclasses import dataclass, field
import hashlib
import logging
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import (
    CONF_STORAGE_ID,
    DOMAIN,
    EVENT_ENTRY,
    FRONTEND_FILE,
    PANEL_COMPONENT,
    PANEL_URL,
    STATIC_URL,
)
from .coordinator import CarnetCoordinator
from .machine import MachineWatcher
from .reminders import Reminders
from .services import async_setup_services
from .store import CarnetStore
from .veille import Veille
from .websocket import async_setup_websocket

_LOGGER = logging.getLogger(__name__)

PLATFORMS = [Platform.BINARY_SENSOR, Platform.CALENDAR, Platform.SENSOR]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
FRONTEND_DIR = Path(__file__).parent / "frontend"


@dataclass
class CarnetRuntime:
    """Objets vivants d'un carnet."""

    store: CarnetStore
    coordinator: CarnetCoordinator
    reminders: Reminders | None = None
    machine: MachineWatcher | None = None
    veille: Veille | None = None
    unsubs: list = field(default_factory=list)


type CarnetConfigEntry = ConfigEntry[CarnetRuntime]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Enregistre ce qui est commun à tous les carnets (fichiers, services, API)."""
    version = await hass.async_add_executor_job(_file_hash, FRONTEND_DIR / FRONTEND_FILE)
    await hass.http.async_register_static_paths(
        [StaticPathConfig(STATIC_URL, str(FRONTEND_DIR), cache_headers=True)]
    )
    module_url = f"{STATIC_URL}/{FRONTEND_FILE}?v={version}"
    hass.data[DOMAIN] = {"module_url": module_url, "panel": False, "babies": {}}
    # La carte Lovelace (custom:carnet-bebe-card) est dans le même fichier.
    frontend.add_extra_js_url(hass, module_url)
    async_setup_services(hass)
    async_setup_websocket(hass)
    return True


def _file_hash(path: Path) -> str:
    return hashlib.sha1(path.read_bytes()).hexdigest()[:10]


async def async_setup_entry(hass: HomeAssistant, entry: CarnetConfigEntry) -> bool:
    """Charge un carnet."""
    store = CarnetStore(hass, entry.data[CONF_STORAGE_ID])
    await store.async_load()
    coordinator = CarnetCoordinator(hass, entry, store)
    await coordinator.async_config_entry_first_refresh()
    coordinator.async_start()
    runtime = CarnetRuntime(store=store, coordinator=coordinator)
    entry.runtime_data = runtime

    @callback
    def _fire(action: str, item: dict | None) -> None:
        if action not in ("add", "update", "delete") or item is None:
            return
        hass.bus.async_fire(
            EVENT_ENTRY,
            {
                "config_entry_id": entry.entry_id,
                "baby": entry.title,
                "action": action,
                "id": item["id"],
                "type": item["type"],
                "entry": item,
            },
        )

    runtime.unsubs.append(store.async_add_listener(_fire))
    runtime.reminders = Reminders(hass, entry, store)
    runtime.reminders.async_start()
    runtime.machine = MachineWatcher(hass, entry, store)
    runtime.machine.async_start()
    runtime.veille = Veille(hass, entry, store)
    runtime.veille.async_start()

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    hass.data[DOMAIN]["babies"][entry.entry_id] = entry.title
    _async_update_panel(hass)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: CarnetConfigEntry) -> bool:
    """Décharge un carnet (les données restent sur le disque)."""
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if not unloaded:
        return False
    runtime = entry.runtime_data
    runtime.coordinator.async_stop()
    if runtime.reminders:
        runtime.reminders.async_stop()
    if runtime.machine:
        runtime.machine.async_stop()
    if runtime.veille:
        runtime.veille.async_stop()
    while runtime.unsubs:
        runtime.unsubs.pop()()
    await runtime.store.async_flush()
    hass.data[DOMAIN]["babies"].pop(entry.entry_id, None)
    _async_update_panel(hass)
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Suppression de l'intégration : le journal est volontairement conservé."""
    _LOGGER.warning(
        "Carnet « %s » retiré. Ses données sont conservées dans "
        ".storage/carnet_bebe.%s et pourront être reprises en le rajoutant",
        entry.title,
        entry.data.get(CONF_STORAGE_ID),
    )


@callback
def _async_update_panel(hass: HomeAssistant) -> None:
    """Un seul panneau « bébé » dans la barre latérale, nommé d'après le bébé."""
    data = hass.data[DOMAIN]
    names = list(data["babies"].values())
    if data["panel"]:
        frontend.async_remove_panel(hass, PANEL_URL, warn_if_unknown=False)
        data["panel"] = False
    if not names:
        return
    title = names[0] if len(names) == 1 else "Carnet de bébé"
    hass.async_create_task(
        panel_custom.async_register_panel(
            hass,
            frontend_url_path=PANEL_URL,
            webcomponent_name=PANEL_COMPONENT,
            sidebar_title=title,
            sidebar_icon="mdi:baby-face-outline",
            module_url=data["module_url"],
            embed_iframe=False,
            require_admin=False,
            config={},
        ),
        eager_start=True,
    )
    data["panel"] = True
