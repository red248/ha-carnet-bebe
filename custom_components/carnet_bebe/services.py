"""Actions (services) du carnet, pour les automatisations, les scripts et Assist."""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import (
    HomeAssistant,
    ServiceCall,
    ServiceResponse,
    SupportsResponse,
    callback,
)
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.service import async_register_admin_service
from homeassistant.util import dt as dt_util

from .const import (
    ACCEPTANCE,
    CARE_KINDS,
    DIAPER_KINDS,
    DOMAIN,
    FOOD_FORMS,
    FOOD_UNITS,
    MEAL_SLOT_HOURS,
    MEAL_SLOTS,
    SEVERITIES,
    STOOL_ASPECTS,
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
from .model import parse_ts

ATTR_ENTRY = "config_entry_id"
BASE = {
    vol.Optional(ATTR_ENTRY): cv.string,
    vol.Optional("heure"): cv.datetime,
    vol.Optional("note"): cv.string,
}


def _runtime(hass: HomeAssistant, call: ServiceCall):
    wanted = call.data.get(ATTR_ENTRY)
    entries = [
        e
        for e in hass.config_entries.async_entries(DOMAIN)
        if e.state is ConfigEntryState.LOADED and (not wanted or e.entry_id == wanted)
    ]
    if not entries:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="no_entry")
    if len(entries) > 1:
        raise ServiceValidationError(translation_domain=DOMAIN, translation_key="several_entries")
    return entries[0].runtime_data


async def _user(hass: HomeAssistant, call: ServiceCall):
    if call.context.user_id:
        return await hass.auth.async_get_user(call.context.user_id)
    return None


def _common(call: ServiceCall) -> dict[str, Any]:
    out: dict[str, Any] = {}
    if call.data.get("heure"):
        out["ts"] = call.data["heure"]
    if call.data.get("note"):
        out["note"] = call.data["note"]
    return out


async def _add(hass: HomeAssistant, call: ServiceCall, kind: str, data: dict) -> ServiceResponse:
    runtime = _runtime(hass, call)
    try:
        entry = runtime.store.add_entry(kind, {**_common(call), **data}, await _user(hass, call))
    except vol.Invalid as err:
        raise ServiceValidationError(
            translation_domain=DOMAIN,
            translation_key="invalid",
            translation_placeholders={"error": str(err)},
        ) from err
    return {"id": entry["id"]}


@callback
def async_setup_services(hass: HomeAssistant) -> None:
    """Enregistre les actions."""

    async def ajouter_biberon(call: ServiceCall) -> ServiceResponse:
        store = _runtime(hass, call).store
        settings = store.settings
        dose = call.data.get("reglage")
        if dose is None and "prepare" not in call.data:
            dose = store.default_dose()
        prepared = call.data.get("prepare", store.volume(dose))
        consumed = call.data.get("bu")
        if consumed is None and "reste" in call.data and prepared is not None:
            consumed = max(prepared - call.data["reste"], 0)
        data = {
            "dose": dose,
            "prepared": prepared,
            "consumed": consumed,
            "milk": call.data.get("lait") or (settings.get("milks") or [None])[0],
            "place": call.data.get("lieu") or (settings.get("places") or [None])[0],
        }
        return await _add(hass, call, T_BOTTLE, data)

    async def completer_biberon(call: ServiceCall) -> ServiceResponse:
        runtime = _runtime(hass, call)
        store = runtime.store
        bottle = (
            store.entries.get(call.data["id"])
            if call.data.get("id")
            else store.last_pending_bottle()
        )
        if bottle is None or bottle["type"] != T_BOTTLE:
            raise ServiceValidationError(translation_domain=DOMAIN, translation_key="no_bottle")
        dose = call.data.get("reglage", bottle.get("dose"))
        if "prepare" in call.data:
            prepared = call.data["prepare"]
        elif "reglage" in call.data:
            prepared = store.volume(dose)
        else:
            prepared = bottle.get("prepared")
        if "bu" in call.data:
            consumed = call.data["bu"]
        elif prepared is None:
            raise ServiceValidationError(translation_domain=DOMAIN, translation_key="no_amount")
        elif "reste" in call.data:
            consumed = max(prepared - call.data["reste"], 0)
        else:
            consumed = prepared
        store.update_entry(
            bottle["id"],
            {"dose": dose, "prepared": prepared, "consumed": consumed, "unknown": False},
            await _user(hass, call),
        )
        return {"id": bottle["id"], "reglage": dose, "prepare": prepared, "bu": consumed}

    async def verifier_rappels(call: ServiceCall) -> ServiceResponse:
        runtime = _runtime(hass, call)
        result = await runtime.veille.async_check()
        return {**result, **runtime.coordinator.compute()["rappels"]}

    async def convertir_biberons(call: ServiceCall) -> ServiceResponse:
        store = _runtime(hass, call).store
        return {"convertis": store.convert_bottles(call.data.get("coefficient"))}

    async def ajouter_repas(call: ServiceCall) -> ServiceResponse:
        foods = call.data["aliments"]
        jar = 1 if call.data.get("meme_pot") and len(foods) > 1 else None
        items = [
            {
                "food": food,
                "qty": call.data.get("quantite"),
                "unit": call.data.get("unite"),
                "accept": call.data.get("gout"),
                "form": call.data.get("forme"),
                "jar": jar,
            }
            for food in foods
        ]
        data = {"items": items, "place": call.data.get("lieu")}
        if slot := call.data.get("moment"):
            # moment de la journée : le jour de « heure » (ou aujourd'hui) à l'heure nominale
            day = dt_util.as_local(call.data.get("heure") or dt_util.now())
            data["slot"] = slot
            data["ts"] = day.replace(hour=MEAL_SLOT_HOURS[slot], minute=0, second=0, microsecond=0)
        return await _add(hass, call, T_MEAL, data)

    async def ajouter_reaction(call: ServiceCall) -> ServiceResponse:
        store = _runtime(hass, call).store
        foods = [store.resolve_food(f) for f in call.data.get("aliments", [])]
        return await _add(
            hass,
            call,
            T_REACTION,
            {
                "foods": [f for f in foods if f],
                "symptoms": call.data.get("symptomes", []),
                "severity": call.data.get("gravite"),
                "onset": call.data.get("delai"),
                "treatment": call.data.get("traitement"),
            },
        )

    async def ajouter_couche(call: ServiceCall) -> ServiceResponse:
        return await _add(
            hass, call, T_DIAPER, {"kind": call.data["type"], "aspect": call.data.get("aspect")}
        )

    async def ajouter_soin(call: ServiceCall) -> ServiceResponse:
        return await _add(
            hass,
            call,
            T_CARE,
            {
                "kind": call.data["type"],
                "name": call.data.get("nom"),
                "dose": call.data.get("dose"),
            },
        )

    async def ajouter_mesure(call: ServiceCall) -> ServiceResponse:
        return await _add(
            hass,
            call,
            T_MEASURE,
            {
                "weight": call.data.get("poids"),
                "length": call.data.get("taille"),
                "head": call.data.get("perimetre_cranien"),
            },
        )

    async def ajouter_temperature(call: ServiceCall) -> ServiceResponse:
        return await _add(hass, call, T_TEMP, {"temp": call.data["temperature"]})

    async def ajouter_note(call: ServiceCall) -> ServiceResponse:
        runtime = _runtime(hass, call)
        data = {
            **_common(call),
            "note": call.data["texte"],
            "milestone": call.data.get("jalon", False),
        }
        entry = runtime.store.add_entry(T_NOTE, data, await _user(hass, call))
        return {"id": entry["id"]}

    async def sommeil(call: ServiceCall) -> ServiceResponse:
        runtime = _runtime(hass, call)
        store = runtime.store
        when = call.data.get("heure") or dt_util.now()
        current = (runtime.coordinator.compute().get("sleep") or {}).get("current")
        action = call.data.get("action", "basculer")
        if action == "basculer":
            action = "fin" if current else "debut"
        user = await _user(hass, call)
        if action == "fin":
            if current is None:
                raise ServiceValidationError(
                    translation_domain=DOMAIN, translation_key="not_sleeping"
                )
            entry = store.update_entry(current["id"], {"end": when}, user)
        else:
            if current is not None:
                store.update_entry(current["id"], {"end": when}, user)
            entry = store.add_entry(T_SLEEP, {"ts": when}, user)
        return {"id": entry["id"], "action": action}

    async def supprimer_entree(call: ServiceCall) -> ServiceResponse:
        runtime = _runtime(hass, call)
        try:
            runtime.store.delete_entry(call.data["id"])
        except vol.Invalid as err:
            raise ServiceValidationError(
                translation_domain=DOMAIN, translation_key="no_entry_id"
            ) from err
        return None

    async def resume(call: ServiceCall) -> ServiceResponse:
        runtime = _runtime(hass, call)
        end = call.data.get("fin") or dt_util.now()
        start = call.data.get("debut") or (end - timedelta(days=1))
        if isinstance(start, datetime) and start.tzinfo is None:
            start = start.replace(tzinfo=dt_util.get_default_time_zone())
        if isinstance(end, datetime) and end.tzinfo is None:
            end = end.replace(tzinfo=dt_util.get_default_time_zone())
        summary = runtime.coordinator.compute()
        catalog = runtime.store.catalog()
        entries = runtime.store.entries_between(start, end)
        foods = {
            catalog[fid]["name"]: {
                "statut": s["status"],
                "expositions": s["exposures"],
                "premiere_fois": s["first"],
                "derniere_fois": s["last"],
                "reactions": len(s["reactions"]),
            }
            for fid, s in summary["foods"].items()
            if s["exposures"] or s["reactions"] or s.get("override")
        }
        return {
            "bebe": runtime.coordinator.baby_name,
            "age": summary["age"],
            "periode": {"debut": start.isoformat(), "fin": end.isoformat()},
            "biberons": {
                k: summary["bottles"][k]
                for k in (
                    "today_count",
                    "today_consumed",
                    "last24",
                    "median_interval_min",
                    "avg_day_7",
                    "avg_bottle_7",
                )
            },
            "en_observation": [catalog[f]["name"] for f in summary["observation"]["foods"]],
            "observation_jusqu_au": summary["observation"]["until"],
            "allergenes": {
                k: {"statut": v["status"], "jours_depuis": v["days_since"], "a_redonner": v["due"]}
                for k, v in summary["allergens"].items()
            },
            "aliments": foods,
            "croissance": summary["growth"][-5:],
            "rappels": summary["rappels"],
            "entrees": sorted(entries, key=lambda e: parse_ts(e["ts"])),
        }

    opt_resp = SupportsResponse.OPTIONAL
    ml = vol.All(vol.Coerce(int), vol.Range(min=0, max=1000))
    hass.services.async_register(
        DOMAIN,
        "ajouter_biberon",
        ajouter_biberon,
        schema=vol.Schema(
            {
                **BASE,
                vol.Optional("reglage"): ml,
                vol.Optional("prepare"): ml,
                vol.Exclusive("bu", "quantite"): ml,
                vol.Exclusive("reste", "quantite"): ml,
                vol.Optional("lait"): cv.string,
                vol.Optional("lieu"): cv.string,
            }
        ),
        supports_response=opt_resp,
    )
    hass.services.async_register(
        DOMAIN,
        "completer_biberon",
        completer_biberon,
        schema=vol.Schema(
            {
                vol.Optional(ATTR_ENTRY): cv.string,
                vol.Optional("id"): cv.string,
                vol.Optional("reglage"): ml,
                vol.Optional("prepare"): ml,
                vol.Exclusive("bu", "quantite"): ml,
                vol.Exclusive("reste", "quantite"): ml,
            }
        ),
        supports_response=opt_resp,
    )
    hass.services.async_register(
        DOMAIN,
        "verifier_rappels",
        verifier_rappels,
        schema=vol.Schema({vol.Optional(ATTR_ENTRY): cv.string}),
        supports_response=opt_resp,
    )
    async_register_admin_service(
        hass,
        DOMAIN,
        "convertir_biberons",
        convertir_biberons,
        schema=vol.Schema(
            {
                vol.Optional(ATTR_ENTRY): cv.string,
                vol.Optional("coefficient"): vol.All(vol.Coerce(float), vol.Range(min=0.5, max=2)),
            }
        ),
        supports_response=opt_resp,
    )
    hass.services.async_register(
        DOMAIN,
        "ajouter_repas",
        ajouter_repas,
        schema=vol.Schema(
            {
                **BASE,
                vol.Required("aliments"): vol.All(cv.ensure_list, [cv.string], vol.Length(min=1)),
                vol.Optional("quantite"): vol.Coerce(float),
                vol.Optional("unite"): vol.In(FOOD_UNITS),
                vol.Optional("gout"): vol.In(ACCEPTANCE),
                vol.Optional("forme"): vol.In(FOOD_FORMS),
                vol.Optional("meme_pot", default=False): cv.boolean,
                vol.Optional("lieu"): cv.string,
                vol.Optional("moment"): vol.In(MEAL_SLOTS),
            }
        ),
        supports_response=opt_resp,
    )
    hass.services.async_register(
        DOMAIN,
        "ajouter_reaction",
        ajouter_reaction,
        schema=vol.Schema(
            {
                **BASE,
                vol.Optional("aliments", default=list): vol.All(cv.ensure_list, [cv.string]),
                vol.Optional("symptomes", default=list): vol.All(
                    cv.ensure_list, [vol.In(SYMPTOMS)]
                ),
                vol.Optional("gravite"): vol.In(SEVERITIES),
                vol.Optional("delai"): vol.All(vol.Coerce(int), vol.Range(min=0, max=10080)),
                vol.Optional("traitement"): cv.string,
            }
        ),
        supports_response=opt_resp,
    )
    hass.services.async_register(
        DOMAIN,
        "ajouter_couche",
        ajouter_couche,
        schema=vol.Schema(
            {
                **BASE,
                vol.Required("type"): vol.In(DIAPER_KINDS),
                vol.Optional("aspect"): vol.In(STOOL_ASPECTS),
            }
        ),
        supports_response=opt_resp,
    )
    hass.services.async_register(
        DOMAIN,
        "ajouter_soin",
        ajouter_soin,
        schema=vol.Schema(
            {
                **BASE,
                vol.Required("type"): vol.In(CARE_KINDS),
                vol.Optional("nom"): cv.string,
                vol.Optional("dose"): cv.string,
            }
        ),
        supports_response=opt_resp,
    )
    hass.services.async_register(
        DOMAIN,
        "ajouter_mesure",
        ajouter_mesure,
        schema=vol.Schema(
            {
                **BASE,
                vol.Optional("poids"): vol.Coerce(float),
                vol.Optional("taille"): vol.Coerce(float),
                vol.Optional("perimetre_cranien"): vol.Coerce(float),
            }
        ),
        supports_response=opt_resp,
    )
    hass.services.async_register(
        DOMAIN,
        "ajouter_temperature",
        ajouter_temperature,
        schema=vol.Schema({**BASE, vol.Required("temperature"): vol.Coerce(float)}),
        supports_response=opt_resp,
    )
    hass.services.async_register(
        DOMAIN,
        "ajouter_note",
        ajouter_note,
        schema=vol.Schema(
            {
                vol.Optional(ATTR_ENTRY): cv.string,
                vol.Optional("heure"): cv.datetime,
                vol.Required("texte"): cv.string,
                vol.Optional("jalon", default=False): cv.boolean,
            }
        ),
        supports_response=opt_resp,
    )
    hass.services.async_register(
        DOMAIN,
        "sommeil",
        sommeil,
        schema=vol.Schema(
            {
                vol.Optional(ATTR_ENTRY): cv.string,
                vol.Optional("heure"): cv.datetime,
                vol.Optional("action", default="basculer"): vol.In(["debut", "fin", "basculer"]),
            }
        ),
        supports_response=opt_resp,
    )
    hass.services.async_register(
        DOMAIN,
        "supprimer_entree",
        supprimer_entree,
        schema=vol.Schema({vol.Optional(ATTR_ENTRY): cv.string, vol.Required("id"): cv.string}),
    )
    hass.services.async_register(
        DOMAIN,
        "resume",
        resume,
        schema=vol.Schema(
            {
                vol.Optional(ATTR_ENTRY): cv.string,
                vol.Optional("debut"): cv.datetime,
                vol.Optional("fin"): cv.datetime,
            }
        ),
        supports_response=SupportsResponse.ONLY,
    )
