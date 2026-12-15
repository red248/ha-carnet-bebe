"""Coordinateur : recalcule la synthèse à chaque changement et toutes les 5 minutes."""

from __future__ import annotations

from datetime import date, timedelta
import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.event import async_track_time_change
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator
from homeassistant.util import dt as dt_util

from . import model
from .const import CONF_BIRTH_DATE, CONF_SEX, DOMAIN, SEX_BOY
from .foods import ALLERGENS
from .store import CarnetStore
from .veille import summary as veille_summary

_LOGGER = logging.getLogger(__name__)


class CarnetCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Synthèse d'un carnet (partagée par les entités et le panneau)."""

    config_entry: ConfigEntry

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, store: CarnetStore) -> None:
        """Prépare le coordinateur."""
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=f"{DOMAIN}_{entry.entry_id}",
            update_interval=timedelta(minutes=5),
            always_update=False,
        )
        self.store = store
        self._unsubs: list = []

    @property
    def baby_name(self) -> str:
        """Prénom du bébé."""
        return self.config_entry.title

    @property
    def birth(self) -> date:
        """Date de naissance."""
        return date.fromisoformat(self.config_entry.data[CONF_BIRTH_DATE])

    @property
    def sex(self) -> str:
        """Sexe (pour les courbes OMS)."""
        return self.config_entry.data.get(CONF_SEX, SEX_BOY)

    @callback
    def compute(self) -> dict[str, Any]:
        """Calcule la synthèse maintenant."""
        data = model.summary(
            list(self.store.entries.values()),
            self.store.catalog(),
            self.store.overrides,
            self.store.settings,
            list(ALLERGENS),
            self.birth,
            self.sex,
            dt_util.now(),
            dt_util.get_default_time_zone(),
        )
        data["rappels"] = veille_summary(self.store.rappels)
        return data

    async def _async_update_data(self) -> dict[str, Any]:
        return self.compute()

    @callback
    def async_start(self) -> None:
        """Suit le stockage et minuit."""

        @callback
        def _changed(_action: str, _entry: dict | None) -> None:
            self.async_set_updated_data(self.compute())

        @callback
        def _midnight(_now) -> None:
            self.async_set_updated_data(self.compute())

        self._unsubs.append(self.store.async_add_listener(_changed))
        self._unsubs.append(
            async_track_time_change(self.hass, _midnight, hour=0, minute=0, second=2)
        )

    @callback
    def async_stop(self) -> None:
        """Arrête les abonnements."""
        while self._unsubs:
            self._unsubs.pop()()
