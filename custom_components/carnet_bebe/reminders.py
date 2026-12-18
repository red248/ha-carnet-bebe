"""Notifications actionnables : « combien a-t-il bu ? » et rappel de vitamine D."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, time, timedelta
import logging
import re
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later, async_track_time_change
from homeassistant.util import dt as dt_util

from .const import (
    CARE_VITAMIN_D,
    CONF_NOTIFY,
    CONF_NOTIFY_DELAY,
    CONF_VITD_TIME,
    DEFAULT_NOTIFY_DELAY,
    PANEL_URL,
    T_BOTTLE,
    T_CARE,
)
from .store import CarnetStore

_LOGGER = logging.getLogger(__name__)

ACTION_EVENT = "mobile_app_notification_action"
PREFIX = "CARNET"
RESCHEDULE_WINDOW = timedelta(hours=3)


def in_quiet_hours(now: time, start: str | None, end: str | None) -> bool:
    """Vrai si l'heure est dans la plage de nuit (qui peut passer minuit)."""
    if not start or not end:
        return False
    a = time.fromisoformat(start)
    b = time.fromisoformat(end)
    if a == b:
        return False
    if a < b:
        return a <= now < b
    return now >= a or now < b


DRUNK_WORDS = r"\b(bu|bus|drunk|drank)\b"


def parse_leftover(text: str | None, prepared: int | None) -> int | None:
    """Quantité bue (ml) d'après une réponse libre, quand le biberon préparé est connu.

    La question porte sur ce qui reste : « 40 » ou « reste 40 » = il reste 40 ml ;
    « bu 120 » = 120 ml bus ; « tout » = tout bu ; « moitié » = la moitié.
    """
    if not text or not prepared:
        return None
    lowered = text.lower()
    if re.search(r"\b(tout|all)\b", lowered):
        return prepared
    if re.search(r"moiti|half", lowered):
        return round(prepared / 2)
    match = re.search(r"\d+", lowered)
    if not match:
        return None
    value = int(match.group())
    if re.search(DRUNK_WORDS, lowered):
        return value
    return max(prepared - value, 0)


def parse_dose_reply(
    text: str | None, volume: Callable[[int], int | None]
) -> tuple[int | None, int | None, int | None]:
    """(réglage, volume réel en ml, ml bus) pour un biberon détecté sans quantité.

    « 150 » = réglage 150, tout bu ; « 150 30 » ou « 150 reste 30 » = il reste 30 ml ;
    « 150 bu 120 » = 120 ml bus.
    """
    numbers = [int(n) for n in re.findall(r"\d+", text or "")]
    if not numbers:
        return None, None, None
    dose = numbers[0]
    prepared = volume(dose)
    if prepared is None:
        return None, None, None
    if len(numbers) == 1:
        return dose, prepared, prepared
    if re.search(DRUNK_WORDS, (text or "").lower()):
        return dose, prepared, numbers[1]
    return dose, prepared, max(prepared - numbers[1], 0)


class Reminders:
    """Envoie les notifications et applique les réponses."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, store: CarnetStore) -> None:
        """Lit les options."""
        self.hass = hass
        self.entry = entry
        self.store = store
        self.targets: list[str] = [
            t.removeprefix("notify.") for t in entry.options.get(CONF_NOTIFY, []) if t
        ]
        self.delay = timedelta(
            minutes=float(entry.options.get(CONF_NOTIFY_DELAY, DEFAULT_NOTIFY_DELAY))
        )
        self.vitd_time: str | None = entry.options.get(CONF_VITD_TIME) or None
        self._timers: dict[str, Any] = {}
        self._unsubs: list = []

    @property
    def _fr(self) -> bool:
        return (self.hass.config.language or "fr").startswith("fr")

    @callback
    def async_start(self) -> None:
        """Abonnements (seulement si des téléphones sont choisis)."""
        if not self.targets:
            return
        self._unsubs.append(self.store.async_add_listener(self._on_store))
        self._unsubs.append(self.hass.bus.async_listen(ACTION_EVENT, self._on_action))
        if self.vitd_time:
            hour, minute, *_ = (int(x) for x in self.vitd_time.split(":"))
            self._unsubs.append(
                async_track_time_change(
                    self.hass, self._vitamin_d_check, hour=hour, minute=minute, second=0
                )
            )
        now = dt_util.utcnow()
        for e in self.store.entries.values():
            if self._wants_prompt(e):
                age = now - datetime.fromisoformat(e["ts"])
                if age <= RESCHEDULE_WINDOW:
                    self._schedule(e["id"], max(self.delay - age, timedelta(seconds=60)))

    @callback
    def async_stop(self) -> None:
        """Annule minuteries et abonnements."""
        for cancel in self._timers.values():
            cancel()
        self._timers.clear()
        while self._unsubs:
            self._unsubs.pop()()

    @staticmethod
    def _wants_prompt(e: dict) -> bool:
        return (
            e["type"] == T_BOTTLE
            and e.get("consumed") is None
            and not e.get("notified")
            and not e.get("unknown")
        )

    @callback
    def _schedule(self, entry_id: str, delay: timedelta) -> None:
        if entry_id in self._timers:
            self._timers.pop(entry_id)()

        @callback
        def _fire(_now: datetime) -> None:
            self._timers.pop(entry_id, None)
            self.hass.async_create_task(self._send_bottle_prompt(entry_id))

        self._timers[entry_id] = async_call_later(self.hass, delay, _fire)

    @callback
    def _on_store(self, action: str, item: dict | None) -> None:
        if not item or "type" not in item:
            return
        if item["type"] == T_BOTTLE:
            if action == "add" and self._wants_prompt(item):
                self._schedule(item["id"], self.delay)
            elif action == "delete" or item.get("consumed") is not None or item.get("unknown"):
                if item["id"] in self._timers:
                    self._timers.pop(item["id"])()
                if item.get("notified"):
                    self.hass.async_create_task(self._clear(self._bottle_tag(item["id"])))
        elif item["type"] == T_CARE and item.get("kind") == CARE_VITAMIN_D and action == "add":
            self.hass.async_create_task(self._clear(self._vitd_tag))

    def _bottle_tag(self, entry_id: str) -> str:
        return f"carnet_bebe_{entry_id}"

    @property
    def _vitd_tag(self) -> str:
        return f"carnet_bebe_vitd_{self.entry.entry_id}"

    def _action(self, target: str, choice: str) -> str:
        return f"{PREFIX}|{self.entry.entry_id}|{target}|{choice}"

    async def _notify(self, payload: dict[str, Any]) -> None:
        for target in self.targets:
            if not self.hass.services.has_service("notify", target):
                _LOGGER.warning("Service notify.%s introuvable", target)
                continue
            try:
                await self.hass.services.async_call("notify", target, payload, blocking=True)
            except Exception:
                _LOGGER.exception("Échec de la notification via notify.%s", target)

    async def _clear(self, tag: str) -> None:
        await self._notify({"message": "clear_notification", "data": {"tag": tag}})

    async def _send_bottle_prompt(self, entry_id: str) -> None:
        bottle = self.store.entries.get(entry_id)
        if bottle is None or not self._wants_prompt(bottle):
            return
        settings = self.store.settings
        if in_quiet_hours(
            dt_util.now().time(), settings.get("quiet_start"), settings.get("quiet_end")
        ):
            # La nuit, pas de question : le biberon reste « à compléter » dans le carnet.
            self.store.set_internal(entry_id, "notified", True)
            _LOGGER.debug("Biberon %s : nuit, pas de notification", entry_id)
            return
        name = self.entry.title
        when = dt_util.as_local(datetime.fromisoformat(bottle["ts"])).strftime("%H:%M")
        if not bottle.get("prepared"):
            await self._send_unknown_prompt(entry_id, name, when)
            return
        prepared = int(bottle["prepared"])
        dose = bottle.get("dose")
        unit = settings.get("dose_unit") or "g"
        if self._fr:
            title = f"🍼 Combien {name} a bu ?"
            made = f"{dose} {unit} (≈ {prepared} ml)" if dose else f"{prepared} ml"
            message = f"Biberon de {made} préparé à {when}. Il en reste combien ?"
            labels = (f"Tout bu ({prepared} ml)", "Il reste ~30 ml", "La moitié", "Il en reste…")
            button, placeholder = "Valider", "ml qui restent, ex. 40"
        else:
            title = f"🍼 How much did {name} drink?"
            made = f"{dose} {unit} (≈ {prepared} ml)" if dose else f"{prepared} ml"
            message = f"{made} bottle prepared at {when}. How much is left?"
            labels = (f"All gone ({prepared} ml)", "~30 ml left", "Half", "Left…")
            button, placeholder = "OK", "ml left, e.g. 40"
        actions = [
            {"action": self._action(entry_id, "all"), "title": labels[0]},
            {"action": self._action(entry_id, "l30"), "title": labels[1]},
            {"action": self._action(entry_id, "half"), "title": labels[2]},
            {
                "action": self._action(entry_id, "txt"),
                "title": labels[3],
                "behavior": "textInput",
                "textInputButtonTitle": button,
                "textInputPlaceholder": placeholder,
            },
        ]
        self.store.set_internal(entry_id, "notified", True)
        await self._notify(
            {
                "title": title,
                "message": message,
                "data": {
                    "tag": self._bottle_tag(entry_id),
                    "group": "carnet_bebe",
                    "url": f"/{PANEL_URL}",
                    "clickAction": f"/{PANEL_URL}",
                    "actions": actions,
                },
            }
        )

    async def _send_unknown_prompt(self, entry_id: str, name: str, when: str) -> None:
        """Biberon détecté sans quantité : réponse libre « réglage reste », ou « Pas un biberon »."""
        unit = self.store.settings.get("dose_unit") or "g"
        if self._fr:
            title = f"🍼 Biberon de {when}"
            message = f"Quel réglage, et combien il en reste ? (pour {name})"
            reply, button, placeholder = (
                "Répondre",
                "Valider",
                f"150 30 = 150 {unit}, reste 30 ml ; 150 = tout bu",
            )
            open_label = "Ouvrir le carnet"
            not_bottle = "Pas un biberon"
        else:
            title = f"🍼 Bottle at {when}"
            message = f"Which setting, and how much is left? (for {name})"
            reply, button, placeholder = (
                "Reply",
                "OK",
                f"150 30 = 150 {unit}, 30 ml left; 150 = all gone",
            )
            open_label = "Open the log"
            not_bottle = "Not a bottle"
        self.store.set_internal(entry_id, "notified", True)
        await self._notify(
            {
                "title": title,
                "message": message,
                "data": {
                    "tag": self._bottle_tag(entry_id),
                    "group": "carnet_bebe",
                    "url": f"/{PANEL_URL}",
                    "clickAction": f"/{PANEL_URL}",
                    "actions": [
                        {
                            "action": self._action(entry_id, "txt"),
                            "title": reply,
                            "behavior": "textInput",
                            "textInputButtonTitle": button,
                            "textInputPlaceholder": placeholder,
                        },
                        # Chauffe sans biberon (nettoyage, réservoir remis…) : la détection est supprimée.
                        {
                            "action": self._action(entry_id, "nob"),
                            "title": not_bottle,
                            "destructive": True,
                        },
                        {"action": "URI", "title": open_label, "uri": f"/{PANEL_URL}"},
                    ],
                },
            }
        )

    @callback
    def _vitamin_d_check(self, _now: datetime) -> None:
        if not self.store.settings.get("vitamin_d"):
            return
        summary = self.entry.runtime_data.coordinator.data or {}
        if (summary.get("care") or {}).get("vitamin_d_today"):
            return
        name = self.entry.title
        if self._fr:
            title, message, done = (
                "💊 Vitamine D",
                f"Pas encore notée aujourd'hui pour {name}.",
                "C'est fait",
            )
        else:
            title, message, done = "💊 Vitamin D", f"Not logged today for {name}.", "Done"
        self.hass.async_create_task(
            self._notify(
                {
                    "title": title,
                    "message": message,
                    "data": {
                        "tag": self._vitd_tag,
                        "group": "carnet_bebe",
                        "url": f"/{PANEL_URL}",
                        "clickAction": f"/{PANEL_URL}",
                        "actions": [{"action": self._action("vitd", "done"), "title": done}],
                    },
                }
            )
        )

    async def _on_action(self, event: Event) -> None:
        action = event.data.get("action") or ""
        parts = action.split("|")
        if len(parts) != 4 or parts[0] != PREFIX or parts[1] != self.entry.entry_id:
            return
        target, choice = parts[2], parts[3]
        user = None
        if event.context.user_id:
            user = await self.hass.auth.async_get_user(event.context.user_id)
        if target == "vitd":
            self.store.add_entry(T_CARE, {"kind": CARE_VITAMIN_D}, user)
            return
        bottle = self.store.entries.get(target)
        if bottle is None or bottle.get("consumed") is not None or bottle.get("unknown"):
            self.hass.async_create_task(self._clear(self._bottle_tag(target)))
            return
        prepared = bottle.get("prepared") or None
        if choice == "nob":
            # « Pas un biberon » : seulement si personne n'a choisi de réglage entre-temps.
            if prepared is None and not bottle.get("dose"):
                self.store.delete_entry(target)
            else:
                self.hass.async_create_task(self._clear(self._bottle_tag(target)))
            return
        update: dict[str, Any] | None = None
        if prepared:
            consumed = {
                "all": prepared,
                "l30": max(prepared - 30, 0),
                "half": round(prepared / 2),
            }.get(choice)
            if choice == "txt":
                consumed = parse_leftover(event.data.get("reply_text"), prepared)
            if consumed is not None:
                update = {"consumed": consumed}
        elif choice == "txt":
            dose, prepared, consumed = parse_dose_reply(
                event.data.get("reply_text"), self.store.volume
            )
            if consumed is not None:
                update = {"dose": dose, "prepared": prepared, "consumed": consumed}
        if update is None:
            _LOGGER.info("Réponse non comprise : %s", event.data.get("reply_text"))
            return
        self.store.update_entry(target, update, user)
