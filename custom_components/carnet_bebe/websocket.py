"""API websocket utilisée par le panneau et la carte."""

from __future__ import annotations

import asyncio
from datetime import timedelta
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant, callback
from homeassistant.util import dt as dt_util

from . import growth
from .const import (
    ACCEPTANCE,
    CARE_KINDS,
    CONF_BIRTH_DATE,
    CONF_MACHINE_SENSOR,
    CONF_NOTIFY,
    CONF_SEX,
    DIAPER_KINDS,
    DOMAIN,
    ENTRY_TYPES,
    SEVERITIES,
    STOOL_ASPECTS,
    STOOL_FLAGS,
    SYMPTOMS,
    SYMPTOMS_URGENT,
)
from .foods import ALLERGENS, CATEGORIES
from .rappels import STATUSES as RECALL_STATUSES
from .store import normalize_ts
from .veille import RappelConsoError

DEFAULT_DAYS = 45


@callback
def async_setup_websocket(hass: HomeAssistant) -> None:
    """Enregistre les commandes."""
    for command in (
        ws_babies,
        ws_data,
        ws_entries,
        ws_subscribe,
        ws_entry_save,
        ws_entry_delete,
        ws_food_save,
        ws_food_delete,
        ws_food_override,
        ws_settings,
        ws_export,
        ws_import,
        ws_brand_save,
        ws_brand_delete,
        ws_product_save,
        ws_product_delete,
        ws_recall_status,
        ws_recall_check,
        ws_product_info,
    ):
        websocket_api.async_register_command(hass, command)


def _runtime(hass: HomeAssistant, entry_id: str):
    entry = hass.config_entries.async_get_entry(entry_id)
    if entry is None or entry.domain != DOMAIN or entry.state is not ConfigEntryState.LOADED:
        raise vol.Invalid("carnet introuvable")
    return entry, entry.runtime_data


def _guard(func):
    """Transforme les erreurs de validation en réponse d'erreur websocket."""

    async def wrapper(hass, connection, msg):
        try:
            await func(hass, connection, msg)
        except vol.Invalid as err:
            connection.send_error(msg["id"], "invalid", str(err))

    wrapper.__name__ = func.__name__
    return wrapper


ENTRY_ID = vol.Required("entry_id")


@websocket_api.websocket_command({vol.Required("type"): "carnet_bebe/babies"})
@callback
def ws_babies(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    """Liste des carnets chargés."""
    connection.send_result(
        msg["id"],
        [
            {
                "entry_id": e.entry_id,
                "name": e.title,
                "birth_date": e.data[CONF_BIRTH_DATE],
                "sex": e.data.get(CONF_SEX),
            }
            for e in hass.config_entries.async_loaded_entries(DOMAIN)
        ],
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "carnet_bebe/data",
        ENTRY_ID: str,
        vol.Optional("days", default=DEFAULT_DAYS): vol.All(int, vol.Range(min=1, max=3650)),
    }
)
@websocket_api.async_response
@_guard
async def ws_data(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Tout ce qu'il faut pour afficher le carnet."""
    entry, runtime = _runtime(hass, msg["entry_id"])
    store = runtime.store
    coordinator = runtime.coordinator
    since = dt_util.utcnow() - timedelta(days=msg["days"])
    user = connection.user
    connection.send_result(
        msg["id"],
        {
            "baby": {
                "entry_id": entry.entry_id,
                "name": entry.title,
                "birth_date": entry.data[CONF_BIRTH_DATE],
                "sex": entry.data.get(CONF_SEX),
            },
            "revision": store.revision,
            "settings": store.settings,
            "catalog": store.catalog(),
            "categories": {
                k: {"name": v[0], "name_en": v[1], "emoji": v[2]} for k, v in CATEGORIES.items()
            },
            "allergens": {
                k: {"name": v[0], "name_en": v[1], "emoji": v[2]} for k, v in ALLERGENS.items()
            },
            "choices": {
                "types": list(ENTRY_TYPES),
                "symptoms": list(SYMPTOMS),
                "symptoms_urgent": list(SYMPTOMS_URGENT),
                "severities": list(SEVERITIES),
                "diaper_kinds": list(DIAPER_KINDS),
                "stool_aspects": list(STOOL_ASPECTS),
                "stool_flags": list(STOOL_FLAGS),
                "care_kinds": list(CARE_KINDS),
                "acceptance": list(ACCEPTANCE),
            },
            "summary": coordinator.compute(),
            "curves": growth.curves(coordinator.sex),
            "entries": store.entries_between(since, None),
            "entries_since": since.isoformat(),
            "features": {
                "notify": bool(entry.options.get(CONF_NOTIFY)),
                "machine": bool(entry.options.get(CONF_MACHINE_SENSOR)),
            },
            "rappels": runtime.veille.panel_data() if runtime.veille else None,
            "user": {"id": user.id, "name": user.name, "is_admin": user.is_admin},
        },
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "carnet_bebe/entries",
        ENTRY_ID: str,
        vol.Optional("start"): str,
        vol.Optional("end"): str,
        vol.Optional("types"): [vol.In(ENTRY_TYPES)],
        vol.Optional("limit", default=2000): vol.All(int, vol.Range(min=1, max=20000)),
    }
)
@websocket_api.async_response
@_guard
async def ws_entries(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Entrées d'une période (journal, rapport)."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    start = dt_util.parse_datetime(normalize_ts(msg["start"])) if msg.get("start") else None
    end = dt_util.parse_datetime(normalize_ts(msg["end"])) if msg.get("end") else None
    rows = runtime.store.entries_between(start, end, msg.get("types"))
    connection.send_result(msg["id"], {"entries": rows[: msg["limit"]], "total": len(rows)})


@websocket_api.websocket_command({vol.Required("type"): "carnet_bebe/subscribe", ENTRY_ID: str})
@websocket_api.async_response
@_guard
async def ws_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Prévient le panneau à chaque changement (pour que les deux parents restent à jour)."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    store = runtime.store

    @callback
    def _changed(action: str, item: dict | None) -> None:
        connection.send_message(
            websocket_api.event_message(
                msg["id"],
                {
                    "revision": store.revision,
                    "action": action,
                    "id": (item or {}).get("id"),
                    "by": (item or {}).get("updated_by") or (item or {}).get("by_name"),
                },
            )
        )

    connection.subscriptions[msg["id"]] = store.async_add_listener(_changed)
    connection.send_result(msg["id"], {"revision": store.revision})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "carnet_bebe/entry/save",
        ENTRY_ID: str,
        vol.Required("entry"): dict,
    }
)
@websocket_api.async_response
@_guard
async def ws_entry_save(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Ajoute (sans id) ou modifie (avec id) une entrée."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    data = dict(msg["entry"])
    entry_id = data.pop("id", None)
    kind = data.pop("type", None)
    if entry_id:
        saved = runtime.store.update_entry(entry_id, data, connection.user)
    else:
        saved = runtime.store.add_entry(kind, data, connection.user)
    connection.send_result(msg["id"], saved)


@websocket_api.websocket_command(
    {vol.Required("type"): "carnet_bebe/entry/delete", ENTRY_ID: str, vol.Required("item_id"): str}
)
@websocket_api.async_response
@_guard
async def ws_entry_delete(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Supprime une entrée (le panneau propose « Annuler » en la recréant)."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    connection.send_result(msg["id"], runtime.store.delete_entry(msg["item_id"]))


@websocket_api.websocket_command(
    {vol.Required("type"): "carnet_bebe/food/save", ENTRY_ID: str, vol.Required("food"): dict}
)
@websocket_api.async_response
@_guard
async def ws_food_save(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Ajoute ou modifie un aliment personnel."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    connection.send_result(msg["id"], runtime.store.save_food(msg["food"]))


@websocket_api.websocket_command(
    {vol.Required("type"): "carnet_bebe/food/delete", ENTRY_ID: str, vol.Required("food"): str}
)
@websocket_api.async_response
@_guard
async def ws_food_delete(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Supprime un aliment personnel inutilisé."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    runtime.store.delete_food(msg["food"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "carnet_bebe/food/override",
        ENTRY_ID: str,
        vol.Required("food"): str,
        vol.Optional("status"): vol.Any(None, str),
        vol.Optional("note"): vol.Any(None, str),
    }
)
@websocket_api.async_response
@_guard
async def ws_food_override(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Statut forcé (toléré / à éviter) et note sur un aliment."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    runtime.store.set_override(msg["food"], msg.get("status"), msg.get("note"))
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {vol.Required("type"): "carnet_bebe/settings", ENTRY_ID: str, vol.Required("settings"): dict}
)
@websocket_api.async_response
@_guard
async def ws_settings(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Réglages partagés du carnet."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    connection.send_result(msg["id"], runtime.store.save_settings(msg["settings"]))


@websocket_api.websocket_command({vol.Required("type"): "carnet_bebe/export", ENTRY_ID: str})
@websocket_api.async_response
@_guard
async def ws_export(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Export complet (JSON)."""
    entry, runtime = _runtime(hass, msg["entry_id"])
    connection.send_result(
        msg["id"],
        {
            **runtime.store.export(),
            "baby": {
                "name": entry.title,
                "birth_date": entry.data[CONF_BIRTH_DATE],
                "sex": entry.data.get(CONF_SEX),
            },
            "exported": dt_util.utcnow().isoformat(),
        },
    )


@websocket_api.websocket_command(
    {vol.Required("type"): "carnet_bebe/import", ENTRY_ID: str, vol.Required("data"): dict}
)
@websocket_api.require_admin
@websocket_api.async_response
@_guard
async def ws_import(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Fusionne un export (administrateurs seulement)."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    added: Any = runtime.store.import_data(msg["data"])
    connection.send_result(msg["id"], {"added": added})


# Veille des rappels ------------------------------------------------------------------
BILAN_TIMEOUT = 40


async def _bilan(veille, **target) -> dict:
    """Bilan juste après un ajout ; en cas d'échec, il sera refait à la prochaine vérification."""
    try:
        async with asyncio.timeout(BILAN_TIMEOUT):
            return await veille.async_bilan(**target)
    except (RappelConsoError, TimeoutError) as err:
        return {"ok": False, "erreur": str(err) or "délai dépassé"}


@websocket_api.websocket_command(
    {
        vol.Required("type"): "carnet_bebe/rappels/marque",
        ENTRY_ID: str,
        vol.Required("marque"): dict,
    }
)
@websocket_api.async_response
@_guard
async def ws_brand_save(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Suit une marque (ou la modifie), puis fait le bilan de ses rappels passés."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    veille = runtime.veille
    brand = veille.save_brand(msg["marque"], connection.user)
    bilan = None if brand.get("bilan_ok") else await _bilan(veille, brand_id=brand["id"])
    connection.send_result(msg["id"], {"marque": brand, "bilan": bilan})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "carnet_bebe/rappels/marque/delete",
        ENTRY_ID: str,
        vol.Required("item_id"): str,
    }
)
@websocket_api.async_response
@_guard
async def ws_brand_delete(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Ne plus suivre une marque."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    runtime.veille.delete_brand(msg["item_id"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "carnet_bebe/rappels/produit",
        ENTRY_ID: str,
        vol.Required("produit"): dict,
    }
)
@websocket_api.async_response
@_guard
async def ws_product_save(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Ajoute ou modifie un produit ; un nouveau code-barres est cherché dans tout l'historique."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    veille = runtime.veille
    product = veille.save_product(msg["produit"], connection.user)
    bilan = None
    if product.get("gtin") and not product.get("bilan_ok"):
        bilan = await _bilan(veille, product_id=product["id"])
    connection.send_result(msg["id"], {"produit": product, "bilan": bilan})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "carnet_bebe/rappels/produit/delete",
        ENTRY_ID: str,
        vol.Required("item_id"): str,
    }
)
@websocket_api.async_response
@_guard
async def ws_product_delete(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Retire un produit."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    runtime.veille.delete_product(msg["item_id"])
    connection.send_result(msg["id"])


@websocket_api.websocket_command(
    {
        vol.Required("type"): "carnet_bebe/rappels/statut",
        ENTRY_ID: str,
        vol.Required("fiches"): vol.All([str], vol.Length(min=1, max=300)),
        vol.Required("statut"): vol.In(RECALL_STATUSES),
    }
)
@websocket_api.async_response
@_guard
async def ws_recall_status(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """« Pas chez nous », « Je l'ai », « Réglé »."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    count = runtime.veille.set_status(msg["fiches"], msg["statut"], connection.user)
    connection.send_result(msg["id"], {"modifiees": count})


@websocket_api.websocket_command(
    {vol.Required("type"): "carnet_bebe/rappels/verifier", ENTRY_ID: str}
)
@websocket_api.async_response
@_guard
async def ws_recall_check(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Vérifie tout de suite."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    connection.send_result(msg["id"], await runtime.veille.async_check())


@websocket_api.websocket_command(
    {
        vol.Required("type"): "carnet_bebe/rappels/produit_info",
        ENTRY_ID: str,
        vol.Required("gtin"): vol.All(str, vol.Match(r"^\d{8,14}$")),
    }
)
@websocket_api.async_response
@_guard
async def ws_product_info(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict
) -> None:
    """Code-barres scanné : nom du produit, marque suivie correspondante, rappels connus."""
    _entry, runtime = _runtime(hass, msg["entry_id"])
    connection.send_result(msg["id"], await runtime.veille.async_product_info(msg["gtin"]))
