"""Capteurs binaires du carnet."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
    BinarySensorEntityDescription,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import CarnetConfigEntry
from .entity import CarnetEntity


@dataclass(frozen=True, kw_only=True)
class CarnetBinaryDescription(BinarySensorEntityDescription):
    """Description d'un capteur binaire calculé."""

    is_on_fn: Callable[[dict], bool]
    attrs_fn: Callable[[dict], dict[str, Any]] | None = None


BINARY_SENSORS: tuple[CarnetBinaryDescription, ...] = (
    CarnetBinaryDescription(
        key="biberon_a_completer",
        is_on_fn=lambda s: bool(s["bottles"]["pending"]),
        attrs_fn=lambda s: {"ids": s["bottles"]["pending"]},
    ),
    CarnetBinaryDescription(
        key="observation_en_cours",
        is_on_fn=lambda s: bool(s["observation"]["foods"]),
        attrs_fn=lambda s: {"jusqu_au": s["observation"]["until"]},
    ),
    CarnetBinaryDescription(
        key="dort",
        is_on_fn=lambda s: s["sleep"]["current"] is not None,
        attrs_fn=lambda s: {"depuis": (s["sleep"]["current"] or {}).get("ts")},
    ),
    CarnetBinaryDescription(
        key="vitamine_d_donnee",
        is_on_fn=lambda s: s["care"]["vitamin_d_today"],
    ),
    CarnetBinaryDescription(
        key="rappel_produit",
        device_class=BinarySensorDeviceClass.PROBLEM,
        is_on_fn=lambda s: bool(s["rappels"]["a_verifier"] or s["rappels"]["en_cours"]),
        attrs_fn=lambda s: {
            "a_verifier": s["rappels"]["a_verifier"],
            "en_cours": s["rappels"]["en_cours"],
            "urgent": s["rappels"]["urgent"],
        },
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: CarnetConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Ajoute les capteurs binaires."""
    coordinator = entry.runtime_data.coordinator
    async_add_entities(CarnetBinarySensor(coordinator, d) for d in BINARY_SENSORS)


class CarnetBinarySensor(CarnetEntity, BinarySensorEntity):
    """Capteur binaire calculé."""

    entity_description: CarnetBinaryDescription

    def __init__(self, coordinator, description: CarnetBinaryDescription) -> None:
        """Initialise."""
        super().__init__(coordinator, description.key)
        self.entity_description = description

    @property
    def is_on(self) -> bool:
        """État."""
        return self.entity_description.is_on_fn(self.coordinator.data)

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        """Attributs."""
        if self.entity_description.attrs_fn is None:
            return None
        return self.entity_description.attrs_fn(self.coordinator.data)
