"""Veille des rappels de produits : RappelConso toutes les 2 h, alertes aux parents pour leurs marques."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
import logging
from typing import Any
from uuid import uuid4

import aiohttp
import voluptuous as vol

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.event import (
    async_call_later,
    async_track_point_in_time,
    async_track_time_interval,
)
from homeassistant.util import dt as dt_util

from . import rappels as rc
from .const import CONF_NOTIFY, PANEL_URL, VERSION
from .marques import CATEGORIES as BRAND_CATEGORIES, catalog
from .reminders import ACTION_EVENT, in_quiet_hours
from .store import CarnetStore

_LOGGER = logging.getLogger(__name__)

CHECK_EVERY = timedelta(hours=2)
FIRST_CHECK = timedelta(minutes=2)
WINDOW_DAYS = 8  # lu à chaque vérification (la liste « cette semaine » en sort aussi)
OVERLAP_DAYS = 2  # recouvrement avec la vérification réussie précédente
MAX_WINDOW_DAYS = 30
WEEK_DAYS = 7
MAX_FICHES = 300
MAX_BRANDS = 80
MAX_PRODUCTS = 120
TIMEOUT = aiohttp.ClientTimeout(total=45)
ACTION_PREFIX = "CARNETR"
USER_AGENT = f"ha-carnet-bebe/{VERSION} (+https://github.com/red248/ha-carnet-bebe)"
LEVEL_RANK = {rc.LEVEL_BRAND: 0, rc.LEVEL_REF: 1, rc.LEVEL_LOT: 2}
# Bases ouvertes interrogées pour nommer un produit scanné (alimentaire, cosmétiques, autres)
OPEN_FACTS = (
    ("https://world.openfoodfacts.org", "Open Food Facts"),
    ("https://world.openbeautyfacts.org", "Open Beauty Facts"),
    ("https://world.openproductsfacts.org", "Open Products Facts"),
)
OPEN_FACTS_FIELDS = "product_name,product_name_fr,generic_name_fr,generic_name,brands,quantity,image_front_small_url"
OPEN_FACTS_TIMEOUT = aiohttp.ClientTimeout(total=8)


class RappelConsoError(Exception):
    """RappelConso injoignable ou réponse illisible."""


def _now_iso() -> str:
    return dt_util.utcnow().replace(microsecond=0).isoformat()


def _published(fiche: dict) -> str:
    return str(fiche["rec"].get("date_publication") or "")


def _needs_family(fiche: dict) -> bool:
    """Fiche qui attend les parents (hors bilan) : à vérifier, ou « je l'ai » pas encore réglé."""
    return fiche["statut"] == rc.ST_OURS or (
        fiche["statut"] == rc.ST_NEW and not fiche.get("bilan")
    )


def summary(data: dict) -> dict[str, Any]:
    """Synthèse pour les entités et le résumé (pas de détails longs)."""
    fiches = sorted(data.get("fiches", {}).values(), key=_published, reverse=True)
    waiting = [f for f in fiches if f["statut"] == rc.ST_NEW and not f.get("bilan")]
    ours = [f for f in fiches if f["statut"] == rc.ST_OURS]
    etat = data.get("etat", {})
    brands = {b["id"]: b["name"] for b in data.get("marques", [])}

    def brief(f: dict) -> dict[str, Any]:
        rec, match = f["rec"], f["match"]
        names = [brands[b] for b in match.get("marques", []) if b in brands]
        return {
            "numero": f["numero"],
            "marque": ", ".join(names) or rc.brand_title(rec.get("marque_produit")),
            "produit": rc.nice(rec.get("libelle")),
            "statut": f["statut"],
            "niveau": match.get("niveau"),
            "urgent": bool(match.get("urgent")),
            "critique": bool(match.get("critique")),
            "publie": rec.get("date_publication"),
            "lien": rec.get("lien_vers_la_fiche_rappel"),
        }

    return {
        "a_verifier": len(waiting),
        "en_cours": len(ours),
        "bilan_a_trier": sum(1 for f in fiches if f["statut"] == rc.ST_NEW and f.get("bilan")),
        "urgent": any(f["match"].get("urgent") for f in waiting + ours),
        "fiches": [brief(f) for f in waiting + ours][:10],
        "derniere_verification": etat.get("last_ok"),
        "derniere_erreur": etat.get("last_error"),
        "erreur_le": etat.get("last_error_at"),
        "marques": len(data.get("marques", [])),
        "produits": len(data.get("produits", [])),
    }


class Veille:
    """Vérifie les rappels, garde les fiches qui concernent la famille et prévient les parents."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, store: CarnetStore) -> None:
        """Lit les téléphones à prévenir (les mêmes que pour les biberons)."""
        self.hass = hass
        self.entry = entry
        self.store = store
        self.targets: list[str] = [
            t.removeprefix("notify.") for t in entry.options.get(CONF_NOTIFY, []) if t
        ]
        self.checking = False
        self._lock = asyncio.Lock()
        self._unsubs: list = []
        self._pending_unsub = None

    @property
    def data(self) -> dict[str, Any]:
        """Données de la veille (dans le stockage du carnet)."""
        return self.store.rappels

    @property
    def active(self) -> bool:
        """La veille ne tourne que si au moins une marque ou un produit est suivi."""
        return bool(self.data["marques"] or self.data["produits"])

    # Cycle de vie ------------------------------------------------------------------
    @callback
    def async_start(self) -> None:
        """Vérification 2 min après le démarrage puis toutes les 2 h."""
        self._unsubs.append(
            async_track_time_interval(
                self.hass, self._tick, CHECK_EVERY, name="carnet_bebe veille rappels"
            )
        )
        self._unsubs.append(async_call_later(self.hass, FIRST_CHECK, self._tick))
        if self.targets:
            self._unsubs.append(self.hass.bus.async_listen(ACTION_EVENT, self._on_action))
        if any(f.get("a_notifier") for f in self.data["fiches"].values()):
            self._schedule_pending()

    @callback
    def async_stop(self) -> None:
        """Arrête minuteries et abonnements."""
        while self._unsubs:
            self._unsubs.pop()()
        if self._pending_unsub:
            self._pending_unsub()
            self._pending_unsub = None

    @callback
    def _tick(self, _now: datetime | None = None) -> None:
        if not self.active:
            return
        self.hass.async_create_background_task(
            self.async_check(), f"carnet_bebe_rappels_{self.entry.entry_id}"
        )

    # Accès à RappelConso ---------------------------------------------------------------
    async def _fetch(
        self, where: str, fields: tuple[str, ...], limit: int = 2000
    ) -> list[dict[str, Any]]:
        params = {
            "where": where,
            "select": ",".join(fields),
            "order_by": "date_publication desc",
            "limit": str(limit),
        }
        session = async_get_clientsession(self.hass)
        try:
            async with session.get(
                rc.DATASET_URL, params=params, timeout=TIMEOUT, headers={"User-Agent": USER_AGENT}
            ) as resp:
                if resp.status != 200:
                    raise RappelConsoError(f"{rc.SOURCE_NAME} a répondu {resp.status}")
                data = await resp.json(content_type=None)
        except (aiohttp.ClientError, TimeoutError, ValueError) as err:
            raise RappelConsoError(
                f"{rc.SOURCE_NAME} injoignable ({err.__class__.__name__})"
            ) from err
        if not isinstance(data, list):
            raise RappelConsoError(f"réponse inattendue de {rc.SOURCE_NAME}")
        return [r for r in data if isinstance(r, dict) and rc.record_key(r)]

    # Vérifications ----------------------------------------------------------------------
    async def async_check(self) -> dict[str, Any]:
        """Vérification régulière : nouvelles fiches, liste de la semaine, bilans en attente."""
        async with self._lock:
            self.checking = True
            now = dt_util.utcnow()
            etat = self.data["etat"]
            etat["last_check"] = now.replace(microsecond=0).isoformat()
            try:
                result = await self._check(now)
            except RappelConsoError as err:
                etat["last_error"] = str(err)[:200]
                etat["last_error_at"] = etat["last_check"]
                _LOGGER.warning("Veille des rappels : %s", err)
                result = {"ok": False, "erreur": etat["last_error"]}
            else:
                etat["last_ok"] = etat["last_check"]
                etat["last_error"] = None
            finally:
                self.checking = False
            self.store.rappels_changed()
        if result["ok"]:
            # bilans restés en attente (RappelConso injoignable au moment de l'ajout)
            for brand in [b for b in self.data["marques"] if not b.get("bilan_ok")]:
                try:
                    await self.async_bilan(brand_id=brand["id"])
                except RappelConsoError:
                    break
        return result

    async def _check(self, now: datetime) -> dict[str, Any]:
        since = (now - timedelta(days=WINDOW_DAYS)).date()
        last_ok = rc.parse_date(self.data["etat"].get("last_ok"))
        if last_ok:
            since = min(since, last_ok - timedelta(days=OVERLAP_DAYS))
        since = max(since, (now - timedelta(days=MAX_WINDOW_DAYS)).date())
        records = await self._fetch(rc.where_since(since), rc.LIGHT_FIELDS, limit=5000)
        brands, products = self.data["marques"], self.data["produits"]
        found = []
        for rec in records:
            match = rc.evaluate(rec, brands, products)
            if match is None:
                continue
            known = self.data["fiches"].get(rc.record_key(rec))
            if known is None or _version(rec) > _version(known["rec"]):
                found.append((rec, match))
        _added, to_notify = await self._store_records(found, bilan=False)
        week_start = now - timedelta(days=WEEK_DAYS)
        week = []
        for rec in records:
            published = dt_util.parse_datetime(str(rec.get("date_publication") or ""))
            if (
                published
                and published >= week_start
                and rc.is_baby(rec, strict=True)
                and rc.record_key(rec) not in self.data["fiches"]
            ):
                week.append(self._light(rec))
        self.data["semaine"] = week[:40]
        await self._announce(to_notify)
        return {"ok": True, "lues": len(records), "nouvelles": len(to_notify)}

    async def async_bilan(
        self, *, brand_id: str | None = None, product_id: str | None = None
    ) -> dict[str, Any]:
        """Rappels passés d'une marque ou d'un produit qu'on vient d'ajouter (sans notification)."""
        async with self._lock:
            brands, products = self.data["marques"], self.data["produits"]
            brand = next((b for b in brands if b["id"] == brand_id), None) if brand_id else None
            product = (
                next((p for p in products if p["id"] == product_id), None) if product_id else None
            )
            wheres = []
            if brand:
                wheres.append(rc.where_terms(rc.brand_terms(brand)))
            if product and product.get("gtin"):
                wheres.append(rc.where_gtin(product["gtin"]))
            where = " or ".join(f"({w})" for w in wheres if w)
            if not where:
                return {"ok": True, "trouvees": 0, "nouvelles": 0}
            records = await self._fetch(where, rc.LIGHT_FIELDS, limit=3000)
            today = dt_util.utcnow().date()
            found, total = [], 0
            for rec in records:
                match = rc.evaluate(rec, brands, products)
                if match is None or not rc.in_bilan_window(rec, today):
                    continue
                if not (
                    (brand and brand["id"] in match["marques"])
                    or (product and product["id"] in match["produits"])
                ):
                    continue
                total += 1
                if rc.record_key(rec) not in self.data["fiches"]:
                    found.append((rec, match))
            new, _announce = await self._store_records(found, bilan=True)
            stamp = _now_iso()
            if brand:
                brand["bilan_ok"] = stamp
                brand["bilan_n"] = total
            if product:
                product["bilan_ok"] = stamp
            self.store.rappels_changed()
            return {"ok": True, "trouvees": total, "nouvelles": len(new)}

    async def _store_records(
        self, found: list[tuple[dict, dict]], *, bilan: bool
    ) -> tuple[list[dict], list[dict]]:
        """Garde les fiches retenues (complètes) ; renvoie (ajoutées, à annoncer)."""
        if not found:
            return [], []
        keys = [rc.record_key(rec) for rec, _ in found]
        full: dict[str, dict] = {}
        for i in range(0, len(keys), 40):
            chunk = keys[i : i + 40]
            for rec in await self._fetch(rc.where_numbers(chunk), rc.FULL_FIELDS, limit=100):
                full[rc.record_key(rec)] = rec
        brands, products = self.data["marques"], self.data["produits"]
        stamp = _now_iso()
        added, announce = [], []
        for light, first_match in found:
            key = rc.record_key(light)
            rec = full.get(key, light)
            match = rc.evaluate(rec, brands, products) or first_match
            known = self.data["fiches"].get(key)
            if known is None:
                fiche = {
                    "numero": key,
                    "rec": rc.trim_record(rec),
                    "match": match,
                    "statut": rc.ST_NEW,
                    "bilan": bilan,
                    "vu": stamp,
                    "notifie": None,
                    "a_notifier": False,
                }
                self.data["fiches"][key] = fiche
                added.append(fiche)
                if not bilan:
                    announce.append(fiche)
                continue
            before = known["match"].get("niveau")
            known.update(rec=rc.trim_record(rec), match=match, maj=stamp)
            if (
                match["niveau"] == rc.LEVEL_LOT
                and before != rc.LEVEL_LOT
                and known["statut"] in (rc.ST_NEW, rc.ST_NOT_OURS)
            ):
                # mise à jour de la fiche qui vise maintenant de plus près la famille
                known["statut"] = rc.ST_NEW
                if not bilan:
                    announce.append(known)
        self._prune()
        return added, announce

    @staticmethod
    def _light(rec: dict) -> dict[str, Any]:
        return {
            "numero": rc.record_key(rec),
            "date": rec.get("date_publication"),
            "marque": rc.brand_title(rec.get("marque_produit")),
            "libelle": rc.nice(rec.get("libelle")),
            "sous_categorie": rec.get("sous_categorie_produit"),
            "risques": rec.get("risques_encourus"),
            "urgent": rc.is_urgent(rec),
            "image": next(iter(rc.images(rec, 1)), None),
            "lien": rec.get("lien_vers_la_fiche_rappel"),
        }

    @callback
    def _prune(self) -> None:
        fiches = self.data["fiches"]
        if len(fiches) <= MAX_FICHES:
            return
        closed = sorted(
            (f for f in fiches.values() if f["statut"] in (rc.ST_NOT_OURS, rc.ST_DONE)),
            key=_published,
        )
        for fiche in closed[: len(fiches) - MAX_FICHES]:
            fiches.pop(fiche["numero"], None)

    @callback
    def _reevaluate(self) -> None:
        """Après un changement de marque ou de produit : relit les fiches gardées."""
        brands, products = self.data["marques"], self.data["produits"]
        for key, fiche in list(self.data["fiches"].items()):
            match = rc.evaluate(fiche["rec"], brands, products)
            if match is None:
                if fiche["statut"] == rc.ST_NEW:
                    self.data["fiches"].pop(key)
                else:
                    fiche["match"] = {**fiche["match"], "orpheline": True}
                continue
            before = fiche["match"].get("niveau")
            fiche["match"] = match
            if (
                match["niveau"] == rc.LEVEL_LOT
                and before != rc.LEVEL_LOT
                and fiche["statut"] == rc.ST_NOT_OURS
            ):
                fiche["statut"] = rc.ST_NEW
                fiche["rouverte"] = True

    # Marques, produits, statuts -----------------------------------------------------
    @callback
    def save_brand(self, data: dict, user: Any = None) -> dict[str, Any]:
        """Ajoute ou modifie une marque suivie."""
        brand = rc.BRAND_SCHEMA(data)
        bid = brand.pop("id", None)
        brands = self.data["marques"]
        current = next((b for b in brands if b["id"] == bid), None) if bid else None
        if bid and current is None:
            raise vol.Invalid("marque inconnue")
        if any(rc.fold(b["name"]) == rc.fold(brand["name"]) and b["id"] != bid for b in brands):
            raise vol.Invalid(f"{brand['name']} est déjà suivie")
        brand["terms"] = [t for t in brand["terms"] if rc.fold(t) != rc.fold(brand["name"])]
        if current is not None:
            changed = (
                rc.brand_terms(current) != rc.brand_terms({**current, **brand})
                or current.get("scope") != brand["scope"]
            )
            current.update(brand)
            if changed:
                current["bilan_ok"] = None
            saved = current
        else:
            if len(brands) >= MAX_BRANDS:
                raise vol.Invalid("trop de marques suivies")
            saved = {
                "id": uuid4().hex[:10],
                **brand,
                "added": _now_iso(),
                "added_by": getattr(user, "name", None),
                "bilan_ok": None,
            }
            brands.append(saved)
        self._reevaluate()
        self.store.rappels_changed()
        return saved

    @callback
    def delete_brand(self, brand_id: str) -> None:
        """Ne plus suivre une marque (ses produits avec)."""
        before = len(self.data["marques"])
        self.data["marques"] = [b for b in self.data["marques"] if b["id"] != brand_id]
        if len(self.data["marques"]) == before:
            raise vol.Invalid("marque inconnue")
        self.data["produits"] = [p for p in self.data["produits"] if p.get("brand_id") != brand_id]
        self._reevaluate()
        self.store.rappels_changed()

    @callback
    def save_product(self, data: dict, user: Any = None) -> dict[str, Any]:
        """Ajoute ou modifie un produit (code-barres, modèle, lots)."""
        product = rc.PRODUCT_SCHEMA(data)
        pid = product.pop("id", None)
        products = self.data["produits"]
        current = next((p for p in products if p["id"] == pid), None) if pid else None
        if pid and current is None:
            raise vol.Invalid("produit inconnu")
        if product.get("brand_id") and not any(
            b["id"] == product["brand_id"] for b in self.data["marques"]
        ):
            raise vol.Invalid("marque inconnue")
        product["gtin"] = (product.get("gtin") or "").strip() or None
        product["lots"] = [
            {"lot": (lot.get("lot") or "").strip() or None, "date": lot.get("date") or None}
            for lot in product["lots"]
            if (lot.get("lot") or "").strip() or lot.get("date")
        ]
        if current is not None:
            if current.get("gtin") != product["gtin"]:
                current["bilan_ok"] = None
            current.update(product)
            saved = current
        else:
            if len(products) >= MAX_PRODUCTS:
                raise vol.Invalid("trop de produits")
            saved = {
                "id": uuid4().hex[:10],
                **product,
                "added": _now_iso(),
                "added_by": getattr(user, "name", None),
                "bilan_ok": None,
            }
            products.append(saved)
        self._reevaluate()
        self.store.rappels_changed()
        return saved

    @callback
    def delete_product(self, product_id: str) -> None:
        """Retire un produit."""
        before = len(self.data["produits"])
        self.data["produits"] = [p for p in self.data["produits"] if p["id"] != product_id]
        if len(self.data["produits"]) == before:
            raise vol.Invalid("produit inconnu")
        self._reevaluate()
        self.store.rappels_changed()

    @callback
    def set_status(self, numbers: list[str], status: str, user: Any = None) -> int:
        """« Pas chez nous », « Je l'ai », « Réglé » (ou retour à vérifier)."""
        if status not in rc.STATUSES:
            raise vol.Invalid("statut inconnu")
        count = 0
        for number in numbers:
            fiche = self.data["fiches"].get(number)
            if fiche is None:
                continue
            fiche.update(
                statut=status,
                decide_par=getattr(user, "name", None),
                decide_le=_now_iso(),
                a_notifier=False,
            )
            fiche.pop("rouverte", None)
            count += 1
            if status != rc.ST_NEW and fiche.get("notifie") and self.targets:
                self.hass.async_create_task(self._clear(self._tag(number)))
        if not count:
            raise vol.Invalid("fiche introuvable")
        self.store.rappels_changed()
        return count

    @callback
    def panel_data(self) -> dict[str, Any]:
        """Tout ce que l'onglet Rappels affiche."""
        data = self.data
        return {
            "marques": data["marques"],
            "produits": data["produits"],
            "fiches": sorted(data["fiches"].values(), key=_published, reverse=True),
            "semaine": data["semaine"],
            "etat": {**data["etat"], "en_cours": self.checking},
            "catalogue": catalog(),
            "categories": {k: {"name": v[0], "icon": v[1]} for k, v in BRAND_CATEGORIES.items()},
            "notifications": bool(self.targets),
            "source": rc.SOURCE_NAME,
        }

    # Produit scanné -------------------------------------------------------------------
    def match_brand(self, names: list[str]) -> str | None:
        """Marque suivie correspondant à une des marques d'une base produit (« Guigoz, Nestlé »)."""
        for name in names:
            folded = rc.fold(name)
            for brand in self.data["marques"]:
                if any(t == folded or rc.term_in(t, folded) for t in rc.brand_terms(brand)):
                    return brand["id"]
        return None

    async def async_product_info(self, gtin: str) -> dict[str, Any]:
        """Nom et marque d'un code-barres (bases Open Facts) et rappels connus pour ce code exact."""
        session = async_get_clientsession(self.hass)
        info: dict[str, Any] = {"gtin": gtin, "found": False}
        for base, source in OPEN_FACTS:
            try:
                async with session.get(
                    f"{base}/api/v2/product/{gtin}.json",
                    params={"fields": OPEN_FACTS_FIELDS},
                    timeout=OPEN_FACTS_TIMEOUT,
                    headers={"User-Agent": USER_AGENT},
                ) as resp:
                    if resp.status != 200:
                        continue
                    data = await resp.json(content_type=None)
            except (aiohttp.ClientError, TimeoutError, ValueError):
                continue
            product = (data or {}).get("product") or {}
            name = next(
                (
                    str(product.get(k)).strip()
                    for k in ("product_name_fr", "product_name", "generic_name_fr", "generic_name")
                    if str(product.get(k) or "").strip()
                ),
                None,
            )
            if (data or {}).get("status") != 1 or not name:
                continue
            brands = [b.strip() for b in str(product.get("brands") or "").split(",") if b.strip()]
            image = str(product.get("image_front_small_url") or "")
            info.update(
                found=True,
                name=name[:80],
                brands=brands[:5],
                quantity=(str(product.get("quantity") or "").strip() or None),
                image=image if image.startswith("https://images.open") else None,
                source=source,
            )
            break
        # marque suivie : d'après les marques de la base, sinon d'après le nom (« Blédina » sans marque renseignée)
        info["brand_id"] = self.match_brand(info.get("brands") or []) or (
            self.match_brand([info["name"]]) if info.get("name") else None
        )
        if not info["brand_id"] and info.get("brands"):
            info["brand_suggestion"] = rc.brand_title(info["brands"][0])[:60]
        try:
            records = await self._fetch(rc.where_gtin(gtin), rc.LIGHT_FIELDS, limit=200)
        except RappelConsoError as err:
            info["rappels_erreur"] = str(err)
            records = []
        key = rc.gtin_key(gtin)
        info["rappels"] = [
            {
                "numero": rc.record_key(rec),
                "date": rec.get("date_publication"),
                "libelle": rc.nice(rec.get("libelle")),
                "marque": rc.brand_title(rec.get("marque_produit")),
                "lien": rec.get("lien_vers_la_fiche_rappel"),
            }
            for rec in records
            if any(
                key in i["gtins"]
                for i in rc.parse_identifications(rec.get("identification_produits"))
            )
        ][:10]
        return info

    # Notifications ----------------------------------------------------------------------
    def _tag(self, number: str) -> str:
        return f"carnet_bebe_rappel_{self.entry.entry_id[:8]}_{number}"

    def _action(self, number: str, choice: str) -> str:
        return f"{ACTION_PREFIX}|{self.entry.entry_id}|{number}|{choice}"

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

    async def _announce(self, fiches: list[dict]) -> None:
        if not fiches or not self.targets:
            return
        settings = self.store.settings
        quiet = in_quiet_hours(
            dt_util.now().time(), settings.get("quiet_start"), settings.get("quiet_end")
        )
        for fiche in fiches:
            if fiche["match"].get("critique") or not quiet:
                await self._send(fiche)
            else:
                fiche["a_notifier"] = True
        if any(f.get("a_notifier") for f in self.data["fiches"].values()):
            self._schedule_pending()

    @callback
    def _schedule_pending(self) -> None:
        """Les alertes non urgentes de la nuit partent à la fin de la plage de nuit."""
        if self._pending_unsub:
            self._pending_unsub()
            self._pending_unsub = None
        settings = self.store.settings
        now = dt_util.now()
        when = now + timedelta(minutes=1)
        end = settings.get("quiet_end")
        if end and in_quiet_hours(now.time(), settings.get("quiet_start"), end):
            hour, minute = (int(x) for x in end.split(":")[:2])
            when = now.replace(hour=hour, minute=minute, second=5, microsecond=0)
            if when <= now:
                when += timedelta(days=1)
        self._pending_unsub = async_track_point_in_time(self.hass, self._pending_due, when)

    @callback
    def _pending_due(self, _now: datetime) -> None:
        self._pending_unsub = None
        self.hass.async_create_task(self._send_pending())

    async def _send_pending(self) -> None:
        settings = self.store.settings
        if in_quiet_hours(
            dt_util.now().time(), settings.get("quiet_start"), settings.get("quiet_end")
        ):
            self._schedule_pending()
            return
        for fiche in [f for f in self.data["fiches"].values() if f.get("a_notifier")]:
            fiche["a_notifier"] = False
            if fiche["statut"] == rc.ST_NEW:
                await self._send(fiche)
        self.store.rappels_changed()

    def _names(self, fiche: dict) -> tuple[str, str]:
        """(marque, produit) tels que la famille les a notés."""
        match, rec = fiche["match"], fiche["rec"]
        brands = {b["id"]: b["name"] for b in self.data["marques"]}
        products = {p["id"]: p["name"] for p in self.data["produits"]}
        brand = ", ".join(brands[b] for b in match.get("marques", []) if b in brands)
        product = ", ".join(products[p] for p in match.get("produits", []) if p in products)
        return brand or rc.brand_title(rec.get("marque_produit")), product

    def message(self, fiche: dict) -> tuple[str, str]:
        """Titre et texte de l'alerte (en français, ou en anglais si HA l'est)."""
        rec, match = fiche["rec"], fiche["match"]
        brand, product = self._names(fiche)
        fr = (self.hass.config.language or "fr").startswith("fr")
        label = rc.nice(rec.get("libelle")) or brand
        motif = rc.first_sentence(rec.get("motif_rappel"))
        todo = [s.lower() for s in rc.split_list(rec.get("conduites_a_tenir_par_le_consommateur"))]
        level, lot = match.get("niveau"), match.get("lot")
        if fr:
            if match.get("critique"):
                title, lead = f"🚨 Rappel urgent : {product or brand}", "Votre lot est concerné."
            elif level == rc.LEVEL_LOT:
                title, lead = f"⚠️ Rappel : {product or brand}", "Votre lot est concerné."
            elif level == rc.LEVEL_REF:
                title = f"⚠️ Rappel : {product or brand}"
                lead = (
                    "Votre référence est rappelée, mais pas les lots notés : vérifiez les autres."
                    if lot == rc.LOT_OTHER
                    else "Votre référence est concernée : vérifiez le lot."
                )
            else:
                title, lead = f"⚠️ Rappel {brand}", "Une de vos marques : l'avez-vous ?"
            what = f"Que faire : {', '.join(todo[:2])}." if todo else ""
        else:
            if match.get("critique"):
                title, lead = f"🚨 Urgent recall: {product or brand}", "Your lot is affected."
            elif level == rc.LEVEL_LOT:
                title, lead = f"⚠️ Recall: {product or brand}", "Your lot is affected."
            elif level == rc.LEVEL_REF:
                title = f"⚠️ Recall: {product or brand}"
                lead = (
                    "Your product is recalled, but not the lots you noted: check the others."
                    if lot == rc.LOT_OTHER
                    else "Your product is affected: check the lot."
                )
            else:
                title, lead = f"⚠️ {brand} recall", "One of your brands: do you have it?"
            what = f"What to do: {', '.join(todo[:2])}." if todo else ""
        body = " ".join(p for p in (lead, f"{label}.", motif, what) if p)
        return title, body[:400]

    async def _send(self, fiche: dict) -> None:
        rec, match = fiche["rec"], fiche["match"]
        fr = (self.hass.config.language or "fr").startswith("fr")
        title, body = self.message(fiche)
        number = fiche["numero"]
        actions: list[dict[str, Any]] = [
            {"action": self._action(number, "non"), "title": "Pas chez nous" if fr else "Not ours"},
            {"action": self._action(number, "oui"), "title": "Je l'ai" if fr else "We have it"},
        ]
        link = rec.get("lien_vers_la_fiche_rappel")
        if link:
            actions.append(
                {
                    "action": "URI",
                    "title": "Fiche officielle" if fr else "Official notice",
                    "uri": link,
                }
            )
        data: dict[str, Any] = {
            "tag": self._tag(number),
            "group": "carnet_bebe_rappels",
            "url": f"/{PANEL_URL}?tab=rappels",
            "clickAction": f"/{PANEL_URL}?tab=rappels",
            "actions": actions,
        }
        pictures = rc.images(rec, 1)
        if pictures:
            data["image"] = pictures[0]
        if match.get("critique"):
            # iPhone : alerte critique (sonne même en silencieux) ; Android : canal alarme
            data["push"] = {
                "sound": {"name": "default", "critical": 1, "volume": 1.0},
                "interruption-level": "critical",
            }
            data.update(ttl=0, priority="high", channel="alarm_stream")
        fiche["notifie"] = _now_iso()
        fiche["critique_envoyee"] = bool(match.get("critique"))
        await self._notify({"title": title, "message": body, "data": data})

    async def _on_action(self, event: Event) -> None:
        parts = (event.data.get("action") or "").split("|")
        if len(parts) != 4 or parts[0] != ACTION_PREFIX or parts[1] != self.entry.entry_id:
            return
        number, choice = parts[2], parts[3]
        status = {"non": rc.ST_NOT_OURS, "oui": rc.ST_OURS}.get(choice)
        if status is None or number not in self.data["fiches"]:
            return
        user = None
        if event.context.user_id:
            user = await self.hass.auth.async_get_user(event.context.user_id)
        self.set_status([number], status, user)


def _version(rec: dict) -> int:
    try:
        return int(rec.get("numero_version") or 1)
    except (TypeError, ValueError):
        return 1
