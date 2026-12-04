"""Détection des biberons préparés par une machine (BabyBrezza…) via sa consommation."""

from __future__ import annotations

from datetime import datetime, timedelta
import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.util import dt as dt_util

from .const import (
    CONF_MACHINE_INTERVAL,
    CONF_MACHINE_SENSOR,
    CONF_MACHINE_THRESHOLD,
    DEFAULT_MACHINE_INTERVAL,
    DEFAULT_MACHINE_THRESHOLD,
    T_BOTTLE,
)
from .store import CarnetStore

_LOGGER = logging.getLogger(__name__)


def _number(state: str | None) -> float | None:
    if state in (None, STATE_UNAVAILABLE, STATE_UNKNOWN):
        return None
    try:
        return float(state)
    except ValueError:
        return None


class MachineWatcher:
    """Ajoute un biberon (heure seulement) quand la puissance dépasse le seuil."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, store: CarnetStore) -> None:
        """Lit les options de détection."""
        self.hass = hass
        self.store = store
        self.sensor: str | None = entry.options.get(CONF_MACHINE_SENSOR) or None
        self.threshold = float(entry.options.get(CONF_MACHINE_THRESHOLD, DEFAULT_MACHINE_THRESHOLD))
        self.interval = timedelta(
            minutes=float(entry.options.get(CONF_MACHINE_INTERVAL, DEFAULT_MACHINE_INTERVAL))
        )
        self._unsub = None

    @callback
    def async_start(self) -> None:
        """Commence à surveiller le capteur (s'il est configuré)."""
        if not self.sensor:
            return
        self._unsub = async_track_state_change_event(self.hass, [self.sensor], self._on_change)

    @callback
    def async_stop(self) -> None:
        """Arrête la surveillance."""
        if self._unsub:
            self._unsub()
            self._unsub = None

    @callback
    def _on_change(self, event: Event[EventStateChangedData]) -> None:
        old = event.data["old_state"]
        new = event.data["new_state"]
        before = _number(old.state if old else None)
        after = _number(new.state if new else None)
        # Comme un déclencheur numeric_state : passage de ≤ seuil à > seuil, jamais
        # au retour d'une indisponibilité (redémarrage, prise qui décroche).
        if before is None or after is None:
            return
        if not (before <= self.threshold < after):
            return
        self.async_detected(dt_util.utcnow())

    @callback
    def async_detected(self, now: datetime) -> dict | None:
        """Crée le biberon, sauf si un biberon a déjà été noté peu avant."""
        for e in self.store.entries.values():
            if e["type"] != T_BOTTLE:
                continue
            delta = now - datetime.fromisoformat(e["ts"])
            if -timedelta(minutes=5) <= delta < self.interval:
                _LOGGER.debug("Chauffe ignorée : biberon %s noté il y a %s", e["id"], delta)
                return None
        settings = self.store.settings
        milks = settings.get("milks") or [None]
        places = settings.get("places") or [None]
        return self.store.add_entry(
            T_BOTTLE,
            {
                "ts": now,
                "prepared": None,  # la quantité est choisie ensuite dans le carnet
                "consumed": None,
                "milk": milks[0],
                "place": places[0],
                "auto": True,
            },
        )
