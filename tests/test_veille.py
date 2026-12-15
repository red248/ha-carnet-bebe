"""Veille des rappels : bilan à l'ajout, alertes, alerte critique, nuit, réponses, erreurs."""

from __future__ import annotations

from datetime import timedelta
import re
from urllib.parse import parse_qs

import pytest
from pytest_homeassistant_custom_component.test_util.aiohttp import AiohttpClientMockResponse

from custom_components.carnet_bebe import rappels as rc
from custom_components.carnet_bebe.const import CONF_NOTIFY
from homeassistant.core import Context, HomeAssistant, ServiceCall
from homeassistant.util import dt as dt_util


def _day(days_ago: int) -> str:
    return (dt_util.utcnow() - timedelta(days=days_ago)).replace(microsecond=0).isoformat()


def make_records() -> dict[str, dict]:
    """Fiches inspirées de vraies fiches RappelConso."""
    return {
        "seat": {
            "numero_fiche": "2024-03-0001",
            "numero_version": 1,
            "date_publication": "2024-03-22T10:00:00+00:00",
            "categorie_produit": "bébés-enfants (hors alimentaire)",
            "sous_categorie_produit": "articles pour enfants et puériculture",
            "marque_produit": "cybex",
            "libelle": "siège auto cloud t i-size",
            "identification_produits": ["$numéro de série commençant par 123$non concerné$$"],
            "risques_encourus": "blessures",
            "conduites_a_tenir_par_le_consommateur": "ne plus utiliser le produit|contacter le service consommateur",
            "motif_rappel": "la boucle du harnais peut s'ouvrir. risque de blessure.",
            "lien_vers_la_fiche_rappel": "https://rappel.conso.gouv.fr/fiche-rappel/1/interne",
        },
        "milk": {
            "numero_fiche": "2026-12-0100",
            "numero_version": 1,
            "date_publication": _day(0),
            "categorie_produit": "alimentation",
            "sous_categorie_produit": "aliments pour bébés",
            "marque_produit": "guigoz",
            "libelle": "guigoz optipro 1er âge 800g",
            "identification_produits": [
                "7613287000001$26245pc$date de durabilité minimale$2027-05-30$"
            ],
            "risques_encourus": "listeria monocytogenes (agent responsable de la listériose)",
            "conduites_a_tenir_par_le_consommateur": "ne plus consommer|rapporter le produit au point de vente",
            "motif_rappel": "présence de listeria monocytogenes. analyses en cours.",
            "liens_vers_les_images": "https://rappel.conso.gouv.fr/image/a.jpg|https://rappel.conso.gouv.fr/image/b.jpg",
            "lien_vers_la_fiche_rappel": "https://rappel.conso.gouv.fr/fiche-rappel/2/interne",
        },
        "seeds": {
            "numero_fiche": "2026-12-0101",
            "numero_version": 1,
            "date_publication": _day(1),
            "categorie_produit": "alimentation",
            "sous_categorie_produit": "noix et graines",
            "marque_produit": "alnatura",
            "libelle": "mélange graine salade bio 100g",
            "identification_produits": [
                "4104420000001$l123$date de durabilité minimale$2027-01-01$"
            ],
            "risques_encourus": "salmonella spp (agent responsable de la salmonellose)",
            "conduites_a_tenir_par_le_consommateur": "ne plus consommer",
        },
        "rattle": {
            "numero_fiche": "2026-12-0102",
            "numero_version": 1,
            "date_publication": _day(2),
            "categorie_produit": "bébés-enfants (hors alimentaire)",
            "sous_categorie_produit": "jouets",
            "marque_produit": "aiviai",
            "libelle": "hochet bébé et de dentition",
            "identification_produits": ["$tous les lots$non concerné$$"],
            "risques_encourus": "étouffement",
        },
        "gun": {
            "numero_fiche": "2026-12-0103",
            "numero_version": 1,
            "date_publication": _day(2),
            "categorie_produit": "bébés-enfants (hors alimentaire)",
            "sous_categorie_produit": "jouets",
            "marque_produit": "sans marque",
            "libelle": "pistolet à eau",
            "risques_encourus": "blessures",
        },
    }


class FakeRappelConso:
    """Petit serveur RappelConso : comprend les filtres utilisés par la veille."""

    def __init__(self) -> None:
        self.records: list[dict] = []
        self.calls: list[str] = []
        self.fail = False

    def _keep(self, rec: dict, where: str) -> bool:
        if m := re.search(r"numero_fiche in \((.*)\)", where):
            return rec["numero_fiche"] in re.findall(r'"([^"]+)"', m.group(1))
        if m := re.search(r"date_publication >= date'([\d-]+)'", where):
            return rec["date_publication"][:10] >= m.group(1)
        terms = re.findall(r'search\(\w+, "([^"]+)"\)', where)
        text = rc.fold(" ".join(str(rec.get(k) or "") for k in rc.LIGHT_FIELDS))
        return any(rc.fold(t) in text for t in terms)

    async def __call__(self, method, url, data):
        query = parse_qs(url.query_string)
        where = query["where"][0]
        self.calls.append(where)
        if self.fail:
            return AiohttpClientMockResponse(method, url, status=503, text="indisponible")
        fields = query["select"][0].split(",")
        rows = [
            {k: v for k, v in rec.items() if k in fields}
            for rec in self.records
            if self._keep(rec, where)
        ]
        rows.sort(key=lambda r: r["date_publication"], reverse=True)
        return AiohttpClientMockResponse(method, url, json=rows)


@pytest.fixture
def entry_options() -> dict:
    """Deux parents à prévenir."""
    return {CONF_NOTIFY: ["notify.papa", "notify.maman"]}


@pytest.fixture
def server(aioclient_mock) -> FakeRappelConso:
    """RappelConso simulé."""
    fake = FakeRappelConso()
    aioclient_mock.get(rc.DATASET_URL, side_effect=fake)
    return fake


@pytest.fixture
def sent(hass: HomeAssistant) -> list[ServiceCall]:
    """Notifications envoyées (les deux téléphones)."""
    calls: list[ServiceCall] = []

    async def capture(call: ServiceCall) -> None:
        calls.append(call)

    hass.services.async_register("notify", "papa", capture)
    hass.services.async_register("notify", "maman", capture)
    return calls


def _alerts(calls: list[ServiceCall]) -> list[ServiceCall]:
    return [c for c in calls if c.data.get("message") != "clear_notification"]


def _daytime(entry) -> None:
    """Pas de plage de nuit : les alertes normales partent tout de suite, quelle que soit l'heure du test."""
    entry.runtime_data.store.save_settings({"quiet_start": "", "quiet_end": ""})


async def _ws(client, msg_type: str, entry_id: str, **payload):
    await client.send_json_auto_id(
        {"type": f"carnet_bebe/{msg_type}", "entry_id": entry_id, **payload}
    )
    return await client.receive_json()


async def test_bilan_then_alert_then_answer(
    hass: HomeAssistant, setup_entry, server, sent, hass_ws_client
) -> None:
    """Bilan silencieux à l'ajout, alerte pour un nouveau rappel, « Pas chez nous » efface tout."""
    _daytime(setup_entry)
    records = make_records()
    server.records = [records["seat"], records["rattle"], records["gun"]]
    client = await hass_ws_client(hass)
    entry_id = setup_entry.entry_id

    res = await _ws(client, "rappels/marque", entry_id, marque={"name": "Cybex"})
    assert res["success"], res
    assert res["result"]["bilan"] == {"ok": True, "trouvees": 1, "nouvelles": 1}
    await hass.async_block_till_done()
    assert _alerts(sent) == []  # le bilan ne notifie pas
    assert hass.states.get("binary_sensor.leo_rappel_de_produit").state == "off"
    res = await _ws(client, "rappels/marque", entry_id, marque={"name": "cybex"})
    assert not res["success"] and "déjà suivie" in res["error"]["message"]

    res = await _ws(client, "rappels/marque", entry_id, marque={"name": "Guigoz"})
    assert res["result"]["bilan"]["trouvees"] == 0

    server.records.append(records["milk"])
    runtime = setup_entry.runtime_data
    result = await runtime.veille.async_check()
    await hass.async_block_till_done()
    assert result["ok"] and result["nouvelles"] == 1
    alerts = _alerts(sent)
    assert len(alerts) == 2  # papa et maman
    data = alerts[0].data
    assert data["title"] == "⚠️ Rappel Guigoz"
    assert (
        "Une de vos marques" in data["message"]
        and "Que faire : ne plus consommer" in data["message"]
    )
    assert data["data"]["image"] == "https://rappel.conso.gouv.fr/image/a.jpg"
    assert data["data"]["url"] == "/carnet-bebe?tab=rappels"
    assert "push" not in data["data"]  # pas critique : pas de code-barres noté
    assert [a["title"] for a in data["data"]["actions"]] == [
        "Pas chez nous",
        "Je l'ai",
        "Fiche officielle",
    ]
    assert hass.states.get("binary_sensor.leo_rappel_de_produit").state == "on"
    assert hass.states.get("sensor.leo_rappels_a_verifier").state == "1"
    assert hass.states.get("sensor.leo_veille_rappels").state not in ("unknown", "unavailable")

    # la liste « cette semaine » garde le hochet, pas le pistolet à eau ni ce qui nous concerne
    res = await _ws(client, "data", entry_id)
    week = [w["libelle"] for w in res["result"]["rappels"]["semaine"]]
    assert week == ["Hochet bébé et de dentition"]

    # une deuxième vérification ne renotifie pas
    await runtime.veille.async_check()
    await hass.async_block_till_done()
    assert len(_alerts(sent)) == 2

    action = data["data"]["actions"][0]["action"]
    hass.bus.async_fire(
        "mobile_app_notification_action", {"action": action}, context=Context(user_id=None)
    )
    await hass.async_block_till_done()
    fiche = runtime.store.rappels["fiches"]["2026-12-0100"]
    assert fiche["statut"] == rc.ST_NOT_OURS
    clears = [c for c in sent if c.data.get("message") == "clear_notification"]
    assert len(clears) == 2
    assert hass.states.get("binary_sensor.leo_rappel_de_produit").state == "off"

    # le bilan (Cybex) reste à trier dans le panneau, sans allumer les entités
    res = await _ws(client, "data", entry_id)
    fiches = {f["numero"]: f for f in res["result"]["rappels"]["fiches"]}
    assert fiches["2024-03-0001"]["bilan"] is True
    assert hass.states.get("sensor.leo_rappels_a_verifier").attributes["bilan_a_trier"] == 1
    res = await _ws(
        client, "rappels/statut", entry_id, fiches=["2024-03-0001"], statut="pas_chez_nous"
    )
    assert res["result"] == {"modifiees": 1}


async def test_critical_only_for_exact_lot(
    hass: HomeAssistant, setup_entry, server, sent, hass_ws_client
) -> None:
    """Code-barres + lot identiques sur un rappel urgent : alerte critique ; sinon normale."""
    _daytime(setup_entry)
    records = make_records()
    client = await hass_ws_client(hass)
    entry_id = setup_entry.entry_id
    res = await _ws(client, "rappels/marque", entry_id, marque={"name": "Guigoz"})
    brand_id = res["result"]["marque"]["id"]
    res = await _ws(
        client,
        "rappels/produit",
        entry_id,
        produit={
            "name": "Optipro 1er âge",
            "brand_id": brand_id,
            "gtin": "7613287000001",
            "lots": [{"lot": "26245 PC", "date": "2027-05-30"}, {"lot": "", "date": ""}],
        },
    )
    assert res["success"], res
    assert res["result"]["produit"]["lots"] == [{"lot": "26245 PC", "date": "2027-05-30"}]
    assert res["result"]["bilan"]["ok"]

    server.records = [records["milk"]]
    await setup_entry.runtime_data.veille.async_check()
    await hass.async_block_till_done()
    alerts = _alerts(sent)
    assert len(alerts) == 2
    data = alerts[0].data
    assert data["title"] == "🚨 Rappel urgent : Optipro 1er âge"
    assert data["message"].startswith("Votre lot est concerné.")
    assert data["data"]["push"]["sound"]["critical"] == 1
    assert data["data"]["push"]["interruption-level"] == "critical"
    assert data["data"]["channel"] == "alarm_stream"

    # « Je l'ai » depuis la notification : reste ouvert jusqu'à « Réglé »
    hass.bus.async_fire(
        "mobile_app_notification_action", {"action": data["data"]["actions"][1]["action"]}
    )
    await hass.async_block_till_done()
    state = hass.states.get("binary_sensor.leo_rappel_de_produit")
    assert state.state == "on" and state.attributes["en_cours"] == 1 and state.attributes["urgent"]
    res = await _ws(client, "rappels/statut", entry_id, fiches=["2026-12-0100"], statut="regle")
    await hass.async_block_till_done()
    assert hass.states.get("binary_sensor.leo_rappel_de_produit").state == "off"


async def test_not_urgent_or_other_lot_is_normal(
    hass: HomeAssistant, setup_entry, server, sent, hass_ws_client
) -> None:
    """Lot non concerné ou rappel sans danger : alerte normale, jamais critique."""
    _daytime(setup_entry)
    records = make_records()
    client = await hass_ws_client(hass)
    entry_id = setup_entry.entry_id
    res = await _ws(client, "rappels/marque", entry_id, marque={"name": "Guigoz"})
    brand_id = res["result"]["marque"]["id"]
    await _ws(
        client,
        "rappels/produit",
        entry_id,
        produit={
            "name": "Optipro",
            "brand_id": brand_id,
            "gtin": "7613287000001",
            "lots": [{"lot": "99999"}],
        },
    )
    server.records = [records["milk"]]
    await setup_entry.runtime_data.veille.async_check()
    await hass.async_block_till_done()
    data = _alerts(sent)[0].data
    assert "push" not in data["data"]
    assert "pas les lots notés" in data["message"]


async def test_scope_baby_ignores_adult_recalls(
    hass: HomeAssistant, setup_entry, server, sent, hass_ws_client
) -> None:
    """Alnatura « rayon bébé » : le mélange de graines ne déclenche rien."""
    records = make_records()
    client = await hass_ws_client(hass)
    await _ws(
        client, "rappels/marque", setup_entry.entry_id, marque={"name": "Alnatura", "scope": "bebe"}
    )
    server.records = [records["seeds"]]
    await setup_entry.runtime_data.veille.async_check()
    await hass.async_block_till_done()
    assert _alerts(sent) == []
    assert setup_entry.runtime_data.store.rappels["fiches"] == {}


async def test_night_defers_normal_alerts(
    hass: HomeAssistant, setup_entry, server, sent, hass_ws_client
) -> None:
    """La nuit, une alerte non critique attend la fin de la plage de nuit."""
    records = make_records()
    client = await hass_ws_client(hass)
    entry_id = setup_entry.entry_id
    runtime = setup_entry.runtime_data
    await _ws(client, "rappels/marque", entry_id, marque={"name": "Guigoz"})
    runtime.store.save_settings({"quiet_start": "00:00", "quiet_end": "23:59"})
    server.records = [records["milk"]]
    await runtime.veille.async_check()
    await hass.async_block_till_done()
    assert _alerts(sent) == []
    assert runtime.store.rappels["fiches"]["2026-12-0100"]["a_notifier"] is True
    runtime.store.save_settings({"quiet_start": "", "quiet_end": ""})
    await runtime.veille._send_pending()
    await hass.async_block_till_done()
    assert len(_alerts(sent)) == 2
    assert runtime.store.rappels["fiches"]["2026-12-0100"]["a_notifier"] is False


async def test_errors_and_retry(
    hass: HomeAssistant, setup_entry, server, sent, hass_ws_client
) -> None:
    """RappelConso injoignable : marque gardée, erreur visible, bilan refait ensuite."""
    records = make_records()
    server.records = [records["seat"]]
    server.fail = True
    client = await hass_ws_client(hass)
    entry_id = setup_entry.entry_id
    res = await _ws(client, "rappels/marque", entry_id, marque={"name": "Cybex"})
    assert res["success"] and res["result"]["bilan"]["ok"] is False
    runtime = setup_entry.runtime_data
    assert runtime.store.rappels["marques"][0]["bilan_ok"] is None
    result = await runtime.veille.async_check()
    assert result["ok"] is False and "503" in result["erreur"]
    await hass.async_block_till_done()
    attrs = hass.states.get("sensor.leo_veille_rappels").attributes
    assert "503" in attrs["derniere_erreur"]

    server.fail = False
    result = await runtime.veille.async_check()
    await hass.async_block_till_done()
    assert result["ok"]
    assert runtime.store.rappels["marques"][0]["bilan_ok"]
    assert "2024-03-0001" in runtime.store.rappels["fiches"]
    assert _alerts(sent) == []  # rappel ancien : bilan, pas d'alerte


async def test_brand_and_product_management(
    hass: HomeAssistant, setup_entry, server, sent, hass_ws_client
) -> None:
    """Modifier, retirer ; un produit invalide est refusé ; le service vérifie tout de suite."""
    records = make_records()
    server.records = [records["seat"]]
    client = await hass_ws_client(hass)
    entry_id = setup_entry.entry_id
    res = await _ws(client, "rappels/marque", entry_id, marque={"name": "Cybex"})
    brand = res["result"]["marque"]
    res = await _ws(
        client,
        "rappels/produit",
        entry_id,
        produit={"name": "Cloud T", "brand_id": brand["id"], "models": ["cloud t"]},
    )
    product = res["result"]["produit"]
    store = setup_entry.runtime_data.store
    assert store.rappels["fiches"]["2024-03-0001"]["match"]["niveau"] == rc.LEVEL_REF
    res = await _ws(client, "rappels/produit", entry_id, produit={"name": "X", "gtin": "12ab"})
    assert not res["success"]
    res = await _ws(client, "rappels/produit/delete", entry_id, item_id=product["id"])
    assert store.rappels["fiches"]["2024-03-0001"]["match"]["niveau"] == rc.LEVEL_BRAND
    res = await _ws(client, "rappels/marque/delete", entry_id, item_id=brand["id"])
    assert res["success"]
    assert store.rappels["fiches"] == {}  # fiche non triée d'une marque qu'on ne suit plus
    res = await hass.services.async_call(
        "carnet_bebe", "verifier_rappels", {}, blocking=True, return_response=True
    )
    assert res["ok"] and res["marques"] == 0


async def test_product_info_from_scan(
    hass: HomeAssistant, setup_entry, server, aioclient_mock, hass_ws_client
) -> None:
    """Code-barres scanné : nom (Open Food Facts), marque suivie reconnue, rappels connus de ce code."""
    records = make_records()
    server.records = [records["milk"]]
    aioclient_mock.get(
        "https://world.openfoodfacts.org/api/v2/product/7613287000001.json",
        json={
            "status": 1,
            "product": {
                "product_name_fr": "Optipro 1er âge",
                "brands": "Nestlé, Guigoz",
                "quantity": "800 g",
                "image_front_small_url": "https://images.openfoodfacts.org/images/x.jpg",
            },
        },
    )
    for base in (
        "https://world.openfoodfacts.org",
        "https://world.openbeautyfacts.org",
        "https://world.openproductsfacts.org",
    ):
        aioclient_mock.get(
            f"{base}/api/v2/product/3000000000038.json", status=404, json={"status": 0}
        )
    client = await hass_ws_client(hass)
    entry_id = setup_entry.entry_id
    res = await _ws(client, "rappels/marque", entry_id, marque={"name": "Guigoz"})
    brand_id = res["result"]["marque"]["id"]

    res = await _ws(client, "rappels/produit_info", entry_id, gtin="7613287000001")
    info = res["result"]
    assert info["found"] and info["name"] == "Optipro 1er âge" and info["quantity"] == "800 g"
    assert info["brand_id"] == brand_id and "brand_suggestion" not in info
    assert info["source"] == "Open Food Facts"
    assert [x["numero"] for x in info["rappels"]] == ["2026-12-0100"]

    res = await _ws(client, "rappels/produit_info", entry_id, gtin="3000000000038")
    info = res["result"]
    assert info["found"] is False and info["rappels"] == [] and info["brand_id"] is None

    res = await _ws(client, "rappels/produit_info", entry_id, gtin="12ab")
    assert not res["success"]


async def test_sorted_recall_reopens_only_for_our_lot(
    hass: HomeAssistant, setup_entry, server, sent, hass_ws_client
) -> None:
    """Fiche « pas chez nous » : un code-barres noté ne la rouvre pas, le lot concerné oui."""
    records = make_records()
    server.records = [records["milk"]]
    client = await hass_ws_client(hass)
    entry_id = setup_entry.entry_id
    res = await _ws(client, "rappels/marque", entry_id, marque={"name": "Guigoz"})
    brand_id = res["result"]["marque"]["id"]
    store = setup_entry.runtime_data.store
    assert "2026-12-0100" in store.rappels["fiches"]
    await _ws(client, "rappels/statut", entry_id, fiches=["2026-12-0100"], statut="pas_chez_nous")
    res = await _ws(
        client,
        "rappels/produit",
        entry_id,
        produit={
            "name": "Optipro",
            "brand_id": brand_id,
            "gtin": "7613287000001",
            "lots": [{"lot": "99999"}],
        },
    )
    fiche = store.rappels["fiches"]["2026-12-0100"]
    assert fiche["match"]["niveau"] == rc.LEVEL_REF and fiche["statut"] == rc.ST_NOT_OURS
    product_id = res["result"]["produit"]["id"]
    await _ws(
        client,
        "rappels/produit",
        entry_id,
        produit={
            "id": product_id,
            "name": "Optipro",
            "brand_id": brand_id,
            "gtin": "7613287000001",
            "lots": [{"lot": "L26245PC"}],
        },
    )
    fiche = store.rappels["fiches"]["2026-12-0100"]
    assert (
        fiche["match"]["niveau"] == rc.LEVEL_LOT
        and fiche["statut"] == rc.ST_NEW
        and fiche["rouverte"]
    )
