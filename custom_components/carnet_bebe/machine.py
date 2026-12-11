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

STARTUP_GRACE = timedelta(minutes=3)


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
        self._ready_at = dt_util.utcnow()

    @callback
    def async_start(self) -> None:
        """Commence à surveiller le capteur (s'il est configuré)."""
        if not self.sensor:
            return
        self._ready_at = dt_util.utcnow() + STARTUP_GRACE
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
        now = dt_util.utcnow()
        # Juste après un démarrage, une moyenne « sur 1 minute » ne contient qu'une ou deux mesures :
        # une impulsion de maintien au chaud la fait passer au-dessus du seuil (faux biberon du 05/12).
        if now < self._ready_at:
            _LOGGER.debug("Passage du seuil ignoré : démarrage il y a moins de %s", STARTUP_GRACE)
            return
        self.async_detected(now)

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
                "dose": None,  # le réglage est choisi ensuite dans le carnet
                "prepared": None,
                "consumed": None,
                "milk": milks[0],
                "place": places[0],
                "auto": True,
            },
        )
