"""Capteurs du carnet (pour les dashboards et les automatisations)."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import EntityCategory, UnitOfMass, UnitOfTime, UnitOfVolume
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.util import dt as dt_util

from . import CarnetConfigEntry
from .entity import CarnetEntity
from .model import parse_ts

Summary = dict[str, Any]


@dataclass(frozen=True, kw_only=True)
class CarnetSensorDescription(SensorEntityDescription):
    """Description d'un capteur calculé depuis la synthèse."""

    value_fn: Callable[[Summary, dict], Any]
    attrs_fn: Callable[[Summary, dict], dict[str, Any]] | None = None
    daily: bool = False


def _ts(value: str | None) -> datetime | None:
    return parse_ts(value)


def _names(catalog: dict, ids: list[str]) -> list[str]:
    return [catalog.get(i, {}).get("name", i) for i in ids]


def _bottle_attrs(s: Summary, _c: dict) -> dict[str, Any]:
    last = s["bottles"]["last"] or {}
    prepared, consumed = last.get("prepared"), last.get("consumed")
    return {
        "reglage": last.get("dose"),
        "prepare_ml": prepared,
        "bu_ml": consumed,
        "reste_ml": max(prepared - consumed, 0) if prepared and consumed is not None else None,
        "a_completer": consumed is None and bool(last) and not last.get("unknown"),
        "lieu": last.get("place"),
        "id": last.get("id"),
    }


def _observation_state(s: Summary, c: dict) -> str:
    names = _names(c, s["observation"]["foods"])
    return ", ".join(names)[:250] if names else "aucun"


def _age_state(s: Summary, _c: dict) -> str:
    a = s["age"]
    if a["months"] == 0:
        return f"{a['weeks']} sem. {a['days'] % 7} j"
    return f"{a['months']} mois {a['rem_days']} j"


def _last_weight(s: Summary) -> dict:
    return next((g for g in reversed(s["growth"]) if g.get("weight")), {})


SENSORS: tuple[CarnetSensorDescription, ...] = (
    CarnetSensorDescription(
        key="dernier_biberon",
        device_class=SensorDeviceClass.TIMESTAMP,
        value_fn=lambda s, c: _ts((s["bottles"]["last"] or {}).get("ts")),
        attrs_fn=_bottle_attrs,
    ),
    CarnetSensorDescription(
        key="lait_aujourd_hui",
        device_class=SensorDeviceClass.VOLUME,
        native_unit_of_measurement=UnitOfVolume.MILLILITERS,
        state_class=SensorStateClass.TOTAL,
        daily=True,
        value_fn=lambda s, c: s["bottles"]["today_consumed"],
        attrs_fn=lambda s, c: {
            "prepare_ml": s["bottles"]["today_prepared"],
            "a_completer": len(s["bottles"]["pending"]),
        },
    ),
    CarnetSensorDescription(
        key="biberons_aujourd_hui",
        state_class=SensorStateClass.TOTAL,
        daily=True,
        value_fn=lambda s, c: s["bottles"]["today_count"],
        attrs_fn=lambda s, c: {
            "heures": s["bottles"]["today_times"],
            "a_completer": len(s["bottles"]["pending"]),
            "historique_7j": s["bottles"]["days_7"],
        },
    ),
    CarnetSensorDescription(
        key="lait_24h",
        native_unit_of_measurement=UnitOfVolume.MILLILITERS,
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda s, c: s["bottles"]["last24"],
        attrs_fn=lambda s, c: {
            "moyenne_par_jour_7j": s["bottles"]["avg_day_7"],
            "moyenne_par_biberon_7j": s["bottles"]["avg_bottle_7"],
            "intervalle_median_min": s["bottles"]["median_interval_min"],
        },
    ),
    CarnetSensorDescription(
        key="prochain_biberon",
        device_class=SensorDeviceClass.TIMESTAMP,
        value_fn=lambda s, c: _ts(s["bottles"]["next_estimate"]),
    ),
    CarnetSensorDescription(
        key="dernier_repas",
        device_class=SensorDeviceClass.TIMESTAMP,
        value_fn=lambda s, c: _ts((s["last_meal"] or {}).get("ts")),
        attrs_fn=lambda s, c: {
            "aliments": _names(c, [i["food"] for i in (s["last_meal"] or {}).get("items", [])]),
            "repas_aujourd_hui": s["today_meals"],
            "nouveaux_aujourd_hui": _names(c, s["new_today"]),
        },
    ),
    CarnetSensorDescription(
        key="aliments_en_observation",
        value_fn=_observation_state,
        attrs_fn=lambda s, c: {
            "aliments": _names(c, s["observation"]["foods"]),
            "jusqu_au": s["observation"]["until"],
        },
    ),
    CarnetSensorDescription(
        key="aliments_introduits",
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda s, c: s["counts"]["tested"],
        attrs_fn=lambda s, c: {
            "toleres": _names(c, [f for f, v in s["foods"].items() if v["status"] == "tolere"]),
            "reactions": _names(c, [f for f, v in s["foods"].items() if v["status"] == "reaction"]),
            "a_eviter": _names(c, [f for f, v in s["foods"].items() if v["status"] == "eviter"]),
        },
    ),
    CarnetSensorDescription(
        key="allergenes_a_redonner",
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda s, c: sum(1 for a in s["allergens"].values() if a["due"]),
        attrs_fn=lambda s, c: {
            "allergenes": {k: a["days_since"] for k, a in s["allergens"].items() if a["due"]},
            "testes": [k for k, a in s["allergens"].items() if a["status"] != "jamais"],
        },
    ),
    CarnetSensorDescription(
        key="derniere_couche",
        device_class=SensorDeviceClass.TIMESTAMP,
        value_fn=lambda s, c: _ts((s["diapers"]["last"] or {}).get("ts")),
        attrs_fn=lambda s, c: {
            "type": (s["diapers"]["last"] or {}).get("kind"),
            "dernieres_selles": (s["diapers"]["last_poo"] or {}).get("ts"),
        },
    ),
    CarnetSensorDescription(
        key="couches_aujourd_hui",
        state_class=SensorStateClass.TOTAL,
        daily=True,
        value_fn=lambda s, c: s["diapers"]["today"],
        attrs_fn=lambda s, c: {
            "pipi": s["diapers"]["today_pee"],
            "selles": s["diapers"]["today_poo"],
        },
    ),
    CarnetSensorDescription(
        key="sommeil_aujourd_hui",
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.MINUTES,
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda s, c: s["today_sleep_min"],
    ),
    CarnetSensorDescription(
        key="poids",
        device_class=SensorDeviceClass.WEIGHT,
        native_unit_of_measurement=UnitOfMass.KILOGRAMS,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=2,
        value_fn=lambda s, c: _last_weight(s).get("weight"),
        attrs_fn=lambda s, c: {
            "date": _last_weight(s).get("ts"),
            "percentile_oms": _last_weight(s).get("weight_p"),
        },
    ),
    CarnetSensorDescription(
        key="rappels_a_verifier",
        state_class=SensorStateClass.MEASUREMENT,
        value_fn=lambda s, c: s["rappels"]["a_verifier"] + s["rappels"]["en_cours"],
        attrs_fn=lambda s, c: {
            "a_verifier": s["rappels"]["a_verifier"],
            "en_cours": s["rappels"]["en_cours"],
            "urgent": s["rappels"]["urgent"],
            "bilan_a_trier": s["rappels"]["bilan_a_trier"],
            "fiches": s["rappels"]["fiches"],
        },
    ),
    CarnetSensorDescription(
        key="veille_rappels",
        device_class=SensorDeviceClass.TIMESTAMP,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda s, c: _ts(s["rappels"]["derniere_verification"]),
        attrs_fn=lambda s, c: {
            "marques_suivies": s["rappels"]["marques"],
            "produits_suivis": s["rappels"]["produits"],
            "derniere_erreur": s["rappels"]["derniere_erreur"],
            "erreur_le": s["rappels"]["erreur_le"],
        },
    ),
    CarnetSensorDescription(
        key="age",
        value_fn=_age_state,
        attrs_fn=lambda s, c: {
            "jours": s["age"]["days"],
            "semaines": s["age"]["weeks"],
            "mois": s["age"]["months"],
        },
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: CarnetConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Ajoute les capteurs."""
    coordinator = entry.runtime_data.coordinator
    async_add_entities(CarnetSensor(coordinator, d) for d in SENSORS)


class CarnetSensor(CarnetEntity, SensorEntity):
    """Capteur calculé."""

    entity_description: CarnetSensorDescription
    # L'historique est recalculé depuis le carnet : inutile de le copier dans la base de HA.
    _unrecorded_attributes = frozenset({"historique_7j", "fiches"})

    def __init__(self, coordinator, description: CarnetSensorDescription) -> None:
        """Initialise."""
        super().__init__(coordinator, description.key)
        self.entity_description = description

    @property
    def _catalog(self) -> dict:
        return self.coordinator.store.catalog()

    @property
    def native_value(self) -> Any:
        """Valeur."""
        return self.entity_description.value_fn(self.coordinator.data, self._catalog)

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        """Attributs."""
        if self.entity_description.attrs_fn is None:
            return None
        return self.entity_description.attrs_fn(self.coordinator.data, self._catalog)

    @property
    def last_reset(self) -> datetime | None:
        """Minuit pour les totaux du jour."""
        if not self.entity_description.daily:
            return None
        return dt_util.start_of_local_day()
