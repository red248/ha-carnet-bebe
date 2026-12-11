"""Calendrier en lecture seule : tout le journal du bébé dans l'agenda de Home Assistant."""

from __future__ import annotations

from datetime import datetime, timedelta

from homeassistant.components.calendar import CalendarEntity, CalendarEvent
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.util import dt as dt_util

from . import CarnetConfigEntry
from .const import T_MEAL, T_SLEEP
from .describe import describe
from .entity import CarnetEntity
from .model import parse_ts

POINT = timedelta(minutes=5)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: CarnetConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Ajoute le calendrier."""
    async_add_entities([CarnetCalendar(entry.runtime_data.coordinator, "journal")])


class CarnetCalendar(CarnetEntity, CalendarEntity):
    """Journal du bébé sous forme d'agenda."""

    def _to_event(self, entry: dict, first_ids: set) -> CalendarEvent:
        start = parse_ts(entry["ts"])
        if entry["type"] == T_SLEEP:
            end = parse_ts(entry.get("end")) or max(dt_util.utcnow(), start + POINT)
        else:
            end = start + POINT
        store = self.coordinator.store
        title, desc = describe(
            entry, store.catalog(), first_ids, store.settings.get("dose_unit") or "g"
        )
        return CalendarEvent(
            start=dt_util.as_local(start),
            end=dt_util.as_local(max(end, start + timedelta(minutes=1))),
            summary=title,
            description=desc or None,
            uid=entry["id"],
        )

    def _first_ids(self) -> set[tuple[str, str]]:
        """(id de repas, aliment) des premières fois."""
        out = set()
        seen: set[str] = set()
        for e in sorted(self.coordinator.store.entries.values(), key=lambda e: e["ts"]):
            if e["type"] != T_MEAL:
                continue
            for item in e.get("items", []):
                if item["food"] not in seen:
                    seen.add(item["food"])
                    out.add((e["id"], item["food"]))
        return out

    @property
    def event(self) -> CalendarEvent | None:
        """Sommeil en cours (le journal ne contient pas d'événements à venir)."""
        current = self.coordinator.data["sleep"]["current"]
        return self._to_event(current, set()) if current else None

    async def async_get_events(
        self, hass: HomeAssistant, start_date: datetime, end_date: datetime
    ) -> list[CalendarEvent]:
        """Entrées de la période demandée."""
        first = self._first_ids()
        rows = self.coordinator.store.entries_between(start_date - timedelta(hours=16), end_date)
        events = [self._to_event(e, first) for e in reversed(rows)]
        return [ev for ev in events if ev.end > start_date and ev.start < end_date]
