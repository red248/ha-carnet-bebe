"""Stockage local du Carnet de bébé (fichier .storage, inclus dans les sauvegardes HA)."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta
import logging
import math
from typing import Any
from uuid import uuid4

import voluptuous as vol

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util, slugify

from .const import (
    ACCEPTANCE,
    CARE_KINDS,
    DEFAULT_SETTINGS,
    DIAPER_KINDS,
    DOSE_UNITS,
    ENTRY_TYPES,
    FOOD_FORMS,
    FOOD_OVERRIDES,
    FOOD_UNITS,
    MEAL_SLOTS,
    SEVERITIES,
    STOOL_ASPECTS,
    STOOL_FLAGS,
    STORAGE_PREFIX,
    STORAGE_VERSION,
    SYMPTOMS,
    T_BOTTLE,
    T_CARE,
    T_DIAPER,
    T_MEAL,
    T_MEASURE,
    T_NOTE,
    T_REACTION,
    T_SLEEP,
    T_TEMP,
)
from .foods import ALLERGENS, CATEGORIES, default_foods

_LOGGER = logging.getLogger(__name__)

SAVE_DELAY = 2

Listener = Callable[[str, dict | None], None]


def normalize_ts(value: Any) -> str:
    """Horodatage ISO en UTC ; une heure sans fuseau est prise en heure locale."""
    if isinstance(value, datetime):
        parsed = value
    else:
        parsed = dt_util.parse_datetime(str(value))
        if parsed is None:
            raise vol.Invalid(f"horodatage invalide : {value}")
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=dt_util.get_default_time_zone())
    return dt_util.as_utc(parsed).replace(microsecond=0).isoformat()


def _opt_text(max_len: int = 500) -> Any:
    return vol.Any(None, vol.All(str, vol.Strip, vol.Length(max=max_len)))


def _opt_number(minimum: float, maximum: float, kind: type = float) -> Any:
    return vol.Any(None, vol.All(vol.Coerce(kind), vol.Range(min=minimum, max=maximum)))


TS = vol.All(vol.NotIn(["", None]), normalize_ts)

FIELDS: dict[str, dict] = {
    T_BOTTLE: {
        # dose = réglage de la machine (g ou ml d'eau) ; prepared / consumed = ml réels dans le biberon
        vol.Optional("dose"): _opt_number(0, 1000, int),
        vol.Optional("prepared"): _opt_number(0, 1000, int),
        vol.Optional("consumed"): _opt_number(0, 1000, int),
        vol.Optional("unknown"): bool,  # « Je ne sais plus » : ne plus demander la quantité
        vol.Optional("milk"): _opt_text(60),
        vol.Optional("place"): _opt_text(60),
        vol.Optional("auto"): bool,
        vol.Optional("notified"): bool,
    },
    T_MEAL: {
        vol.Optional("items"): vol.All(
            [
                {
                    vol.Required("food"): vol.All(str, vol.Length(min=1, max=80)),
                    vol.Optional("qty"): _opt_number(0, 5000),
                    vol.Optional("unit"): vol.Any(None, vol.In(FOOD_UNITS)),
                    vol.Optional("accept"): vol.Any(None, vol.In(ACCEPTANCE)),
                    vol.Optional("form"): vol.Any(None, vol.In(FOOD_FORMS)),
                    # Aliments d'un même pot (ex. pomme de terre + carotte) : même numéro, une quantité
                    vol.Optional("jar"): _opt_number(1, 30, int),
                }
            ],
            vol.Length(min=1, max=30),
        ),
        vol.Optional("place"): _opt_text(60),
        vol.Optional("slot"): vol.Any(None, vol.In(MEAL_SLOTS)),
    },
    T_REACTION: {
        vol.Optional("foods"): vol.All([vol.All(str, vol.Length(max=80))], vol.Length(max=30)),
        vol.Optional("symptoms"): [vol.In(SYMPTOMS)],
        vol.Optional("severity"): vol.Any(None, vol.In(SEVERITIES)),
        vol.Optional("onset"): _opt_number(0, 10080, int),
        vol.Optional("treatment"): _opt_text(200),
    },
    T_DIAPER: {
        vol.Optional("kind"): vol.In(DIAPER_KINDS),
        vol.Optional("aspect"): vol.Any(None, vol.In(STOOL_ASPECTS)),
        vol.Optional("flags"): [vol.In(STOOL_FLAGS)],
    },
    T_SLEEP: {vol.Optional("end"): vol.Any(None, TS)},
    T_MEASURE: {
        vol.Optional("weight"): _opt_number(0.5, 40),
        vol.Optional("length"): _opt_number(30, 130),
        vol.Optional("head"): _opt_number(25, 60),
    },
    T_CARE: {
        vol.Optional("kind"): vol.In(CARE_KINDS),
        vol.Optional("name"): _opt_text(80),
        vol.Optional("dose"): _opt_text(80),
    },
    T_TEMP: {vol.Optional("temp"): _opt_number(30, 45)},
    T_NOTE: {vol.Optional("milestone"): bool},
}
REQUIRED: dict[str, tuple[str, ...]] = {
    T_MEAL: ("items",),
    T_DIAPER: ("kind",),
    T_CARE: ("kind",),
    T_TEMP: ("temp",),
}
COMMON = {
    vol.Optional("ts"): TS,
    vol.Optional("note"): _opt_text(1000),
}

FOOD_SCHEMA = vol.Schema(
    {
        vol.Optional("id"): vol.Any(None, str),
        vol.Required("name"): vol.All(str, vol.Strip, vol.Length(min=1, max=60)),
        vol.Optional("cat", default="autre"): vol.In(list(CATEGORIES)),
        vol.Optional("emoji", default="🍽️"): vol.All(str, vol.Length(max=8)),
        vol.Optional("allergens", default=list): [vol.In(list(ALLERGENS))],
    }
)

SETTINGS_SCHEMA = vol.Schema(
    {
        vol.Optional("bottle_ml"): vol.All(vol.Coerce(int), vol.Range(min=10, max=500)),
        vol.Optional("bottle_follow_last"): bool,
        vol.Optional("bottle_presets"): vol.All(
            [vol.All(vol.Coerce(int), vol.Range(min=10, max=500))], vol.Length(max=10)
        ),
        vol.Optional("dose_unit"): vol.In(DOSE_UNITS),
        vol.Optional("volume_factor"): vol.All(vol.Coerce(float), vol.Range(min=0.5, max=2)),
        vol.Optional("milks"): vol.All(
            [vol.All(str, vol.Strip, vol.Length(min=1, max=40))], vol.Length(max=10)
        ),
        vol.Optional("places"): vol.All(
            [vol.All(str, vol.Strip, vol.Length(min=1, max=40))], vol.Length(max=10)
        ),
        vol.Optional("observation_days"): vol.All(vol.Coerce(int), vol.Range(min=0, max=14)),
        vol.Optional("tolerance_exposures"): vol.All(vol.Coerce(int), vol.Range(min=1, max=10)),
        vol.Optional("allergen_reminder_days"): vol.All(vol.Coerce(int), vol.Range(min=0, max=60)),
        vol.Optional("vitamin_d"): bool,
        vol.Optional("meal_slots"): vol.All([vol.In(MEAL_SLOTS)], vol.Length(min=1), vol.Unique()),
        vol.Optional("quiet_start"): vol.Any(None, "", vol.Match(r"^([01]\d|2[0-3]):[0-5]\d$")),
        vol.Optional("quiet_end"): vol.Any(None, "", vol.Match(r"^([01]\d|2[0-3]):[0-5]\d$")),
        vol.Optional("home_path"): vol.All(
            str, vol.Strip, vol.Match(r"^/[^\s]*$"), vol.Length(max=120)
        ),
        vol.Optional("medicines"): vol.All(
            [vol.All(str, vol.Strip, vol.Length(min=1, max=60))], vol.Length(max=20)
        ),
    }
)


def empty_rappels() -> dict[str, Any]:
    """Veille des rappels vide : marques et produits suivis, fiches retenues, état."""
    return {"marques": [], "produits": [], "fiches": {}, "semaine": [], "etat": {}}


def bottle_volume(dose: float | None, factor: float) -> int | None:
    """Volume réel (ml) d'un biberon d'après le réglage de la machine, arrondi à 5 ml."""
    if dose is None:
        return None
    return int(math.floor(dose * factor / 5 + 0.5) * 5)


def validate_entry(kind: str, data: dict, *, partial: bool = False) -> dict:
    """Valide les champs d'une entrée d'un type donné."""
    if kind not in ENTRY_TYPES:
        raise vol.Invalid(f"type inconnu : {kind}")
    cleaned = vol.Schema({**COMMON, **FIELDS[kind]})(data)
    if not partial:
        missing = [f for f in REQUIRED.get(kind, ()) if cleaned.get(f) in (None, [], "")]
        if missing:
            raise vol.Invalid(f"champ requis manquant : {', '.join(missing)}")
        if kind == T_MEASURE and not any(
            cleaned.get(f) is not None for f in ("weight", "length", "head")
        ):
            raise vol.Invalid("au moins une mesure est requise")
    if kind == T_DIAPER and cleaned.get("kind") == "pipi":
        cleaned["aspect"] = None
        cleaned["flags"] = []
    if (
        kind == T_SLEEP
        and cleaned.get("end")
        and cleaned.get("ts")
        and cleaned["end"] < cleaned["ts"]
    ):
        raise vol.Invalid("la fin du sommeil est avant son début")
    return cleaned


class CarnetStore:
    """Journal et réglages d'un bébé."""

    def __init__(self, hass: HomeAssistant, storage_id: str) -> None:
        """Prépare le stockage (rien n'est lu avant async_load)."""
        self.hass = hass
        self.storage_id = storage_id
        self._store: Store[dict[str, Any]] = Store(
            hass,
            STORAGE_VERSION,
            f"{STORAGE_PREFIX}.{storage_id}",
            private=True,
            atomic_writes=True,
        )
        self.entries: dict[str, dict] = {}
        self.custom_foods: dict[str, dict] = {}
        self.overrides: dict[str, dict] = {}
        self.settings: dict[str, Any] = dict(DEFAULT_SETTINGS)
        self.rappels: dict[str, Any] = empty_rappels()
        self.revision = 0
        self._listeners: list[Listener] = []

    async def async_load(self) -> None:
        """Lit le fichier de stockage."""
        data = await self._store.async_load() or {}
        self.entries = {e["id"]: e for e in data.get("entries", [])}
        self.custom_foods = data.get("custom_foods", {})
        self.overrides = data.get("overrides", {})
        self.settings = {**DEFAULT_SETTINGS, **data.get("settings", {})}
        self.rappels = {**empty_rappels(), **data.get("rappels", {})}

    async def async_flush(self) -> None:
        """Écrit tout de suite (au déchargement)."""
        await self._store.async_save(self._data())

    async def async_remove(self) -> None:
        """Supprime le fichier (non utilisé : les données sont conservées)."""
        await self._store.async_remove()

    @callback
    def _data(self) -> dict[str, Any]:
        return {
            "entries": sorted(self.entries.values(), key=lambda e: e["ts"]),
            "custom_foods": self.custom_foods,
            "overrides": self.overrides,
            "settings": self.settings,
            "rappels": self.rappels,
        }

    @callback
    def async_add_listener(self, listener: Listener) -> Callable[[], None]:
        """Abonne une fonction aux changements (action, entrée)."""
        self._listeners.append(listener)

        @callback
        def remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return remove

    @callback
    def _changed(self, action: str, entry: dict | None = None) -> None:
        self.revision += 1
        self._store.async_delay_save(self._data, SAVE_DELAY)
        for listener in list(self._listeners):
            try:
                listener(action, entry)
            except Exception:
                _LOGGER.exception("Erreur dans un abonné du carnet")

    @callback
    def rappels_changed(self) -> None:
        """La veille des rappels a changé (marques, fiches, état) : sauvegarde et rafraîchit."""
        self._changed("rappels")

    # Catalogue -----------------------------------------------------------
    @callback
    def catalog(self) -> dict[str, dict]:
        """Aliments par défaut + aliments ajoutés, avec les notes et statuts forcés."""
        foods = default_foods()
        for fid, food in self.custom_foods.items():
            foods[fid] = {**food, "id": fid, "custom": True, "order": 1000 + food.get("order", 0)}
        for fid, override in self.overrides.items():
            if fid in foods:
                foods[fid] = {
                    **foods[fid],
                    "override": override.get("status"),
                    "food_note": override.get("note"),
                }
        return foods

    @callback
    def resolve_food(self, value: str) -> str | None:
        """Identifiant d'aliment à partir d'un identifiant ou d'un nom."""
        foods = self.catalog()
        if value in foods:
            return value
        wanted = slugify(value)
        for fid, food in foods.items():
            if slugify(food["name"]) == wanted or slugify(food.get("name_en", "")) == wanted:
                return fid
        for fid, food in foods.items():
            if wanted and wanted in slugify(food["name"]):
                return fid
        return None

    @callback
    def save_food(self, data: dict) -> dict:
        """Ajoute ou modifie un aliment personnel."""
        food = FOOD_SCHEMA(data)
        fid = food.pop("id", None)
        if fid and fid not in self.custom_foods:
            raise vol.Invalid("seuls les aliments ajoutés peuvent être modifiés")
        if not fid:
            base = f"perso_{slugify(food['name']) or 'aliment'}"
            fid, n = base, 2
            while fid in self.custom_foods or fid in default_foods():
                fid, n = f"{base}_{n}", n + 1
            food["order"] = len(self.custom_foods)
        else:
            food["order"] = self.custom_foods[fid].get("order", 0)
        self.custom_foods[fid] = food
        self._changed("food", {"id": fid, **food})
        return {"id": fid, **food}

    @callback
    def delete_food(self, fid: str) -> None:
        """Supprime un aliment personnel (refusé s'il est déjà dans le journal)."""
        if fid not in self.custom_foods:
            raise vol.Invalid("aliment inconnu")
        for e in self.entries.values():
            if any(i.get("food") == fid for i in e.get("items", [])) or fid in e.get("foods", []):
                raise vol.Invalid("aliment utilisé dans le journal")
        del self.custom_foods[fid]
        self.overrides.pop(fid, None)
        self._changed("food", {"id": fid})

    @callback
    def set_override(self, fid: str, status: str | None, note: str | None) -> None:
        """Force un statut (toléré / à éviter) ou ajoute une note sur un aliment."""
        if fid not in self.catalog():
            raise vol.Invalid("aliment inconnu")
        if status not in (None, *FOOD_OVERRIDES):
            raise vol.Invalid("statut invalide")
        note = (note or "").strip()[:500] or None
        if status is None and note is None:
            self.overrides.pop(fid, None)
        else:
            self.overrides[fid] = {"status": status, "note": note}
        self._changed("food", {"id": fid})

    # Réglages ------------------------------------------------------------
    @callback
    def save_settings(self, data: dict) -> dict:
        """Met à jour les réglages partagés (modifiables par tous les parents)."""
        self.settings = {**self.settings, **SETTINGS_SCHEMA(data)}
        self._changed("settings")
        return self.settings

    # Journal ---------------------------------------------------------------
    @callback
    def add_entry(self, kind: str, data: dict, user: Any = None) -> dict:
        """Ajoute une entrée au journal."""
        cleaned = validate_entry(kind, data)
        now = dt_util.utcnow().replace(microsecond=0).isoformat()
        entry = {
            "id": uuid4().hex[:12],
            "type": kind,
            "ts": cleaned.pop("ts", None) or now,
            **cleaned,
            "by": getattr(user, "id", None),
            "by_name": getattr(user, "name", None),
            "created": now,
            "updated": now,
        }
        if kind == T_MEAL:
            entry["items"] = self._known_items(entry["items"])
        if kind == T_REACTION:
            entry["foods"] = [f for f in entry.get("foods", []) if f in self.catalog()]
        self.entries[entry["id"]] = entry
        self._changed("add", entry)
        return entry

    @callback
    def update_entry(self, entry_id: str, data: dict, user: Any = None) -> dict:
        """Modifie une entrée existante (le type ne change pas)."""
        current = self.entries.get(entry_id)
        if current is None:
            raise vol.Invalid("entrée introuvable")
        data = {
            k: v
            for k, v in data.items()
            if k not in ("id", "type", "by", "by_name", "created", "updated")
        }
        cleaned = validate_entry(current["type"], data, partial=True)
        merged = {**current, **cleaned}
        validate_entry(
            current["type"], {k: v for k, v in merged.items() if k in {*_keys(current["type"])}}
        )
        if current["type"] == T_MEAL and "items" in cleaned:
            merged["items"] = self._known_items(merged["items"])
        merged["updated"] = dt_util.utcnow().replace(microsecond=0).isoformat()
        merged["updated_by"] = getattr(user, "name", None)
        self.entries[entry_id] = merged
        self._changed("update", merged)
        return merged

    @callback
    def set_internal(self, entry_id: str, key: str, value: Any) -> None:
        """Champ technique (ex. notification envoyée) : enregistré sans prévenir les abonnés."""
        if entry_id in self.entries:
            self.entries[entry_id][key] = value
            self._store.async_delay_save(self._data, SAVE_DELAY)

    @callback
    def delete_entry(self, entry_id: str) -> dict:
        """Supprime une entrée."""
        entry = self.entries.pop(entry_id, None)
        if entry is None:
            raise vol.Invalid("entrée introuvable")
        self._changed("delete", entry)
        return entry

    def _known_items(self, items: list[dict]) -> list[dict]:
        out = []
        for item in items:
            fid = self.resolve_food(item["food"])
            if fid is None:
                raise vol.Invalid(f"aliment inconnu : {item['food']}")
            out.append({**item, "food": fid})
        return out

    @callback
    def sorted_entries(self) -> list[dict]:
        """Entrées de la plus récente à la plus ancienne."""
        return sorted(self.entries.values(), key=lambda e: e["ts"], reverse=True)

    @callback
    def entries_between(
        self, start: datetime | None, end: datetime | None, kinds: list[str] | None = None
    ) -> list[dict]:
        """Entrées d'une période (bornes incluses), plus récentes d'abord."""
        out = []
        for e in self.sorted_entries():
            ts = datetime.fromisoformat(e["ts"])
            if start and ts < start:
                continue
            if end and ts > end:
                continue
            if kinds and e["type"] not in kinds:
                continue
            out.append(e)
        return out

    @callback
    def volume(self, dose: float | None) -> int | None:
        """Volume réel (ml) pour un réglage de la machine, avec le coefficient des réglages."""
        return bottle_volume(dose, float(self.settings.get("volume_factor") or 1))

    @callback
    def default_dose(self) -> int | None:
        """Réglage proposé : celui du dernier biberon (48 h) ou le réglage habituel."""
        if self.settings.get("bottle_follow_last", True):
            now = dt_util.utcnow()
            for e in self.sorted_entries():
                if e["type"] != T_BOTTLE or not e.get("dose"):
                    continue
                age = now - datetime.fromisoformat(e["ts"])
                if age < timedelta(0):
                    continue
                if age <= timedelta(hours=48):
                    return int(e["dose"])
                break
        return self.settings.get("bottle_ml")

    @callback
    def last_pending_bottle(self, max_age: timedelta = timedelta(hours=24)) -> dict | None:
        """Dernier biberon dont la quantité bue n'est pas encore saisie."""
        now = dt_util.utcnow()
        for e in self.sorted_entries():
            if e["type"] != T_BOTTLE or e.get("consumed") is not None or e.get("unknown"):
                continue
            if now - datetime.fromisoformat(e["ts"]) <= max_age:
                return e
        return None

    @callback
    def convert_bottles(self, factor: float | None = None) -> int:
        """Passe les biberons notés avant la 0.5.0 au volume réel.

        Avant, « préparé » était le réglage de la machine et « bu » = réglage - reste lu sur le
        biberon. Le réglage devient « dose », le préparé devient le volume réel (dose x coefficient)
        et le bu = volume réel - même reste. Les biberons déjà convertis (avec « dose ») sont ignorés.
        """
        factor = float(factor or self.settings.get("volume_factor") or 1)
        count = 0
        for e in self.entries.values():
            if e["type"] != T_BOTTLE or "dose" in e or not e.get("prepared"):
                continue
            old = int(e["prepared"])
            new = bottle_volume(old, factor)
            e["dose"] = old
            e["prepared"] = new
            if e.get("consumed") is not None:
                left = max(old - int(e["consumed"]), 0)
                e["consumed"] = max(new - left, 0)
            count += 1
        if count:
            self._changed("import")
        return count

    @callback
    def export(self) -> dict[str, Any]:
        """Toutes les données (sauvegarde ou import ailleurs)."""
        return {"format": "carnet_bebe", "version": STORAGE_VERSION, **self._data()}

    @callback
    def import_data(self, data: dict[str, Any]) -> int:
        """Fusionne un export : ajoute les entrées absentes, garde l'existant."""
        if data.get("format") != "carnet_bebe":
            raise vol.Invalid("ce fichier n'est pas un export du carnet")
        added = 0
        for fid, food in (data.get("custom_foods") or {}).items():
            if fid not in self.custom_foods:
                self.custom_foods[fid] = {
                    **FOOD_SCHEMA({k: v for k, v in food.items() if k != "order"}),
                    "order": food.get("order", 0),
                }
                self.custom_foods[fid].pop("id", None)
        for fid, override in (data.get("overrides") or {}).items():
            self.overrides.setdefault(fid, override)
        for raw in data.get("entries") or []:
            if raw.get("id") in self.entries:
                continue
            kind = raw.get("type")
            fields = {k: v for k, v in raw.items() if k in _keys(kind)}
            cleaned = validate_entry(kind, fields)
            entry = {
                **{k: raw.get(k) for k in ("id", "by", "by_name", "created", "updated")},
                "type": kind,
                **cleaned,
            }
            entry["id"] = entry["id"] or uuid4().hex[:12]
            self.entries[entry["id"]] = entry
            added += 1
        self._changed("import")
        return added


def _keys(kind: str) -> set[str]:
    return {"ts", "note", *(str(k) for k in FIELDS.get(kind, {}))}
