"""Configuration du Carnet de bébé."""

from __future__ import annotations

from datetime import date
import json
from pathlib import Path
from typing import Any
from uuid import uuid4

import voluptuous as vol

from homeassistant.components.sensor import SensorDeviceClass
from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlowWithReload,
)
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import selector
from homeassistant.util import dt as dt_util

from .const import (
    CONF_BIRTH_DATE,
    CONF_MACHINE_INTERVAL,
    CONF_MACHINE_MAX_HEAT,
    CONF_MACHINE_SENSOR,
    CONF_MACHINE_THRESHOLD,
    CONF_NOTIFY,
    CONF_NOTIFY_DELAY,
    CONF_RESUME,
    CONF_SEX,
    CONF_STORAGE_ID,
    CONF_VITD_TIME,
    DEFAULT_MACHINE_INTERVAL,
    DEFAULT_MACHINE_MAX_HEAT,
    DEFAULT_MACHINE_THRESHOLD,
    DEFAULT_NOTIFY_DELAY,
    DOMAIN,
    SEX_BOY,
    SEX_GIRL,
    STORAGE_PREFIX,
)

NEW = "new"


def _orphans(config_dir: str, used: set[str]) -> dict[str, str]:
    """Carnets présents sur le disque mais sans entrée (intégration retirée puis rajoutée)."""
    out: dict[str, str] = {}
    for path in sorted(Path(config_dir, ".storage").glob(f"{STORAGE_PREFIX}.*")):
        storage_id = path.name.removeprefix(f"{STORAGE_PREFIX}.")
        if storage_id in used or "." in storage_id:
            continue
        try:
            entries = json.loads(path.read_text(encoding="utf-8"))["data"].get("entries", [])
        except (OSError, ValueError, KeyError):
            continue
        last = max((e.get("ts", "") for e in entries), default="")[:10]
        out[storage_id] = f"{len(entries)} entrées, dernière le {last or '—'}"
    return out


def _baby_schema(defaults: dict[str, Any]) -> dict:
    return {
        vol.Required("name", default=defaults.get("name", "")): selector.TextSelector(),
        vol.Required(
            CONF_BIRTH_DATE, default=defaults.get(CONF_BIRTH_DATE, "")
        ): selector.DateSelector(),
        vol.Required(CONF_SEX, default=defaults.get(CONF_SEX, SEX_BOY)): selector.SelectSelector(
            selector.SelectSelectorConfig(
                options=[SEX_BOY, SEX_GIRL],
                translation_key="sex",
                mode=selector.SelectSelectorMode.LIST,
            )
        ),
    }


def _check_birth(value: str) -> str | None:
    try:
        born = date.fromisoformat(value)
    except ValueError:
        return "invalid_date"
    if born > dt_util.now().date():
        return "future_date"
    return None


class CarnetConfigFlow(ConfigFlow, domain=DOMAIN):
    """Ajout d'un bébé."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Prénom, date de naissance, sexe (et reprise d'anciennes données)."""
        used = {e.data.get(CONF_STORAGE_ID) for e in self._async_current_entries()}
        orphans = await self.hass.async_add_executor_job(
            _orphans, self.hass.config.config_dir, used
        )
        errors: dict[str, str] = {}
        if user_input is not None:
            error = _check_birth(user_input[CONF_BIRTH_DATE])
            if error:
                errors[CONF_BIRTH_DATE] = error
            else:
                resume = user_input.get(CONF_RESUME, NEW)
                storage_id = resume if resume in orphans else uuid4().hex
                await self.async_set_unique_id(storage_id)
                self._abort_if_unique_id_configured()
                return self.async_create_entry(
                    title=user_input["name"].strip(),
                    data={
                        CONF_STORAGE_ID: storage_id,
                        CONF_BIRTH_DATE: user_input[CONF_BIRTH_DATE],
                        CONF_SEX: user_input[CONF_SEX],
                    },
                )
        schema = _baby_schema(user_input or {})
        if orphans:
            schema[vol.Required(CONF_RESUME, default=NEW)] = selector.SelectSelector(
                selector.SelectSelectorConfig(
                    options=[selector.SelectOptionDict(value=NEW, label="—")]
                    + [selector.SelectOptionDict(value=k, label=v) for k, v in orphans.items()],
                    mode=selector.SelectSelectorMode.LIST,
                )
            )
        return self.async_show_form(step_id="user", data_schema=vol.Schema(schema), errors=errors)

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Corriger le prénom, la date de naissance ou le sexe."""
        entry = self._get_reconfigure_entry()
        errors: dict[str, str] = {}
        if user_input is not None:
            error = _check_birth(user_input[CONF_BIRTH_DATE])
            if error:
                errors[CONF_BIRTH_DATE] = error
            else:
                return self.async_update_reload_and_abort(
                    entry,
                    title=user_input["name"].strip(),
                    data_updates={
                        CONF_BIRTH_DATE: user_input[CONF_BIRTH_DATE],
                        CONF_SEX: user_input[CONF_SEX],
                    },
                )
        defaults = {"name": entry.title, **entry.data}
        return self.async_show_form(
            step_id="reconfigure", data_schema=vol.Schema(_baby_schema(defaults)), errors=errors
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> CarnetOptionsFlow:
        """Options : notifications et détection automatique."""
        return CarnetOptionsFlow()


def _notify_targets(hass: HomeAssistant, current: list[str]) -> list[str]:
    services = sorted(hass.services.async_services_for_domain("notify"))
    phones = [s for s in services if s.startswith("mobile_app_")]
    return sorted({*phones, *current})


class CarnetOptionsFlow(OptionsFlowWithReload):
    """Réglages réservés aux administrateurs."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Un seul écran."""
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        opts = self.config_entry.options
        schema = {
            vol.Optional(CONF_NOTIFY, default=opts.get(CONF_NOTIFY, [])): selector.SelectSelector(
                selector.SelectSelectorConfig(
                    options=_notify_targets(self.hass, opts.get(CONF_NOTIFY, [])),
                    multiple=True,
                    custom_value=True,
                    mode=selector.SelectSelectorMode.DROPDOWN,
                )
            ),
            vol.Required(
                CONF_NOTIFY_DELAY, default=opts.get(CONF_NOTIFY_DELAY, DEFAULT_NOTIFY_DELAY)
            ): selector.NumberSelector(
                selector.NumberSelectorConfig(min=0, max=180, step=1, unit_of_measurement="min")
            ),
            vol.Optional(
                CONF_VITD_TIME, description={"suggested_value": opts.get(CONF_VITD_TIME)}
            ): selector.TimeSelector(),
            vol.Optional(
                CONF_MACHINE_SENSOR, description={"suggested_value": opts.get(CONF_MACHINE_SENSOR)}
            ): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="sensor", device_class=SensorDeviceClass.POWER)
            ),
            vol.Required(
                CONF_MACHINE_THRESHOLD,
                default=opts.get(CONF_MACHINE_THRESHOLD, DEFAULT_MACHINE_THRESHOLD),
            ): selector.NumberSelector(
                selector.NumberSelectorConfig(min=5, max=3000, step=1, unit_of_measurement="W")
            ),
            vol.Required(
                CONF_MACHINE_INTERVAL,
                default=opts.get(CONF_MACHINE_INTERVAL, DEFAULT_MACHINE_INTERVAL),
            ): selector.NumberSelector(
                selector.NumberSelectorConfig(min=5, max=240, step=5, unit_of_measurement="min")
            ),
            vol.Required(
                CONF_MACHINE_MAX_HEAT,
                default=opts.get(CONF_MACHINE_MAX_HEAT, DEFAULT_MACHINE_MAX_HEAT),
            ): selector.NumberSelector(
                selector.NumberSelectorConfig(min=0, max=30, step=0.5, unit_of_measurement="min")
            ),
        }
        return self.async_show_form(step_id="init", data_schema=vol.Schema(schema))
