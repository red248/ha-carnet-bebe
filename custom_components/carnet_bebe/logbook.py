"""Journal de bord de Home Assistant : une ligne lisible pour chaque entrée du carnet."""

from __future__ import annotations

from collections.abc import Callable

from homeassistant.components.logbook import LOGBOOK_ENTRY_MESSAGE, LOGBOOK_ENTRY_NAME
from homeassistant.core import Event, HomeAssistant, callback

from .const import DOMAIN, EVENT_ENTRY
from .describe import describe
from .foods import default_foods

VERBS = {"add": "", "update": "modifié · ", "delete": "supprimé · "}


@callback
def async_describe_events(
    hass: HomeAssistant,
    async_describe_event: Callable[[str, str, Callable[[Event], dict[str, str]]], None],
) -> None:
    """Décrit l'événement carnet_bebe_entree."""

    @callback
    def _describe(event: Event) -> dict[str, str]:
        data = event.data
        entry = hass.config_entries.async_get_entry(data.get("config_entry_id", ""))
        catalog = default_foods()
        unit = "g"
        if entry is not None and getattr(entry, "runtime_data", None):
            catalog = entry.runtime_data.store.catalog()
            unit = entry.runtime_data.store.settings.get("dose_unit") or "g"
        title, _ = describe(
            data.get("entry") or {"type": data.get("type"), "id": ""}, catalog, set(), unit
        )
        by = (data.get("entry") or {}).get("updated_by") or (data.get("entry") or {}).get("by_name")
        message = VERBS.get(data.get("action"), "") + title
        if by:
            message += f" — {by}"
        return {LOGBOOK_ENTRY_NAME: data.get("baby", "Bébé"), LOGBOOK_ENTRY_MESSAGE: message}

    async_describe_event(DOMAIN, EVENT_ENTRY, _describe)
