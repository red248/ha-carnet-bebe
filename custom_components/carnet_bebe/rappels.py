"""Rappels de produits : lecture des fiches RappelConso et comparaison avec les marques suivies.

Fonctions pures, sans réseau (testées seules). Les fiches viennent du jeu de données public
« RappelConso V2 » (data.economie.gouv.fr, licence ouverte Etalab) ; leurs textes sont en minuscules.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta
import re
from typing import Any
import unicodedata

import voluptuous as vol

DATASET_URL = (
    "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/"
    "rappelconso-v2-gtin-espaces/exports/json"
)
SOURCE_NAME = "RappelConso"

# Statut d'une fiche pour la famille
ST_NEW = "nouveau"
ST_NOT_OURS = "pas_chez_nous"
ST_OURS = "je_l_ai"
ST_DONE = "regle"
STATUSES = (ST_NEW, ST_NOT_OURS, ST_OURS, ST_DONE)

# Ce qui relie la fiche à la famille, du plus sûr au moins sûr
LEVEL_LOT = "lot"  # code-barres identique et lot (ou date) concerné
LEVEL_REF = "reference"  # code-barres ou modèle identique, lot à vérifier
LEVEL_BRAND = "marque"  # seulement la marque
LEVELS = (LEVEL_LOT, LEVEL_REF, LEVEL_BRAND)

LOT_MATCH = "concerne"
LOT_OTHER = "non_concerne"
LOT_UNKNOWN = "inconnu"

SCOPE_ALL = "tout"
SCOPE_BABY = "bebe"

# Champs demandés pour la veille (de quoi comparer et lister) puis pour une fiche retenue
LIGHT_FIELDS = (
    "numero_fiche",
    "numero_version",
    "date_publication",
    "categorie_produit",
    "sous_categorie_produit",
    "marque_produit",
    "libelle",
    "modeles_ou_references",
    "identification_produits",
    "risques_encourus",
    "conduites_a_tenir_par_le_consommateur",
    "liens_vers_les_images",
    "lien_vers_la_fiche_rappel",
)
FULL_FIELDS = (
    *LIGHT_FIELDS,
    "motif_rappel",
    "description_complementaire_risque",
    "preconisations_sanitaires",
    "numero_contact",
    "modalites_de_compensation",
    "date_de_fin_de_la_procedure_de_rappel",
    "informations_complementaires_publiques",
    "informations_complementaires",
    "conditionnements",
    "distributeurs",
    "zone_geographique_de_vente",
    "lien_vers_affichette_pdf",
    "date_debut_commercialisation",
    "date_date_fin_commercialisation",
)
# Longueur gardée pour les textes longs (le stockage reste léger)
MAX_TEXT = 900

FOOD = "alimentation"
BABY_CATEGORY = "bebes-enfants (hors alimentaire)"
BABY_SUBCATEGORIES = ("aliments pour bebes", "articles pour enfants et puericulture")

_B = r"(?<![a-z0-9])"
_E = r"(?![a-z0-9])"
# Mots qui désignent sans ambiguïté un produit pour bébé
BABY_WORDS = re.compile(
    _B + r"(bebes?|baby|babies|nourrissons?|naissance|infantiles?|puericulture|biberons?|tetines?"
    r"|sucettes?|couches?[- ]culottes?|lingettes? (?:pour )?bebe|liniment|poussettes?|landaus?"
    r"|cosy|siege[- ]?(?:auto|coque)|sieges[- ]auto|rehausseurs?|porte[- ]bebe|babyphones?"
    r"|ecoute[- ]bebe|berceaux?|lits? (?:bebe|parapluie|pliant|de voyage)|parcs? (?:pour )?bebe"
    r"|chaises? hautes?|transats?|tapis d'eveil|doudous?|hochets?|dentition|gigoteuses?"
    r"|turbulettes?|tours? de lit|tables? a langer|matelas a langer"
    r"|(?:1er|1|2e|2eme|3e|3eme|premier|deuxieme|troisieme) age|lait de croissance"
    r"|\d+\s*-\s*\d+\s*mois|des (?:la naissance|\d+\s*mois)|0\s*-\s*\d+\s*(?:mois|ans))" + _E
)
# Mots plus larges, acceptés pour les marques suivies « rayon bébé »
CHILD_WORDS = re.compile(
    _B + r"(enfants?|kids?|junior|couches?|lingettes?|croissance|change|tout-petits?|toddler)" + _E
)

# Aliments : tout rappel est urgent, sauf ceux qui ne touchent ni la santé ni la sécurité
FOOD_NOT_URGENT = ("modifications organoleptiques", "anomalie d'etiquetage", "presence ogm")
# Autres produits : urgent si le danger est immédiat
ACUTE_RISKS = (
    "blessure",
    "incendie",
    "arret respiratoire",
    "etouffement",
    "intoxication",
    "choc electrique",
    "electrocution",
    "dommages internes",
    "brulure",
    "suffocation",
    "strangulation",
    "noyade",
    "chute",
    "coupure",
    "microbiolog",
    "contaminants biologiques",
    "dommage a la vue",
    "listeria",
    "salmonell",
    "escherichia",
)

ALL_LOTS = re.compile(r"tous (?:les )?lots|toutes les dates|ensemble des lots|toute la production")
SEE_ELSEWHERE = re.compile(
    r"voir (?:la |les )?(?:liste|fiche|photo|annexe|piece)|piece jointe|en annexe|cf\.? "
)
NO_LOT = re.compile(r"^(?:non concerne|sans objet|n/?a|aucun|neant|[-/.]+)$")
UNSURE_LOTS = re.compile(
    _B + r"(a|au|entre|jusqu'?a?|commencant|compris|debutant|terminant|serie|xx+)" + _E + r"|\*"
)


# Textes ---------------------------------------------------------------------
def fold(value: Any) -> str:
    """Minuscules sans accents ni signes (« Britax Römer® » → « britax romer »)."""
    text = unicodedata.normalize("NFKD", str(value or ""))
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = text.lower().replace("œ", "oe").replace("æ", "ae").replace("ß", "ss")
    text = re.sub("[\u2019`\u00b4]", "'", text).replace("®", " ").replace("™", " ")
    return re.sub(r"\s+", " ", text).strip()


def _term_re(term: str) -> re.Pattern[str]:
    """Un nom cherché en mots entiers ; espaces, tirets et apostrophes interchangeables."""
    words = [re.escape(w) for w in re.split(r"[\s\-'.]+", fold(term)) if w]
    return re.compile(_B + r"[\s\-'.]*".join(words) + _E)


def term_in(term: str, text: str) -> bool:
    """Le nom apparaît en mots entiers dans le texte (déjà replié par fold)."""
    return bool(_term_re(term).search(text))


def _text(rec: dict, *keys: str) -> str:
    parts = []
    for key in keys:
        value = rec.get(key)
        if isinstance(value, list):
            value = " ¤ ".join(str(v) for v in value)
        parts.append(fold(value))
    return " | ".join(parts)


def split_list(value: Any) -> list[str]:
    """Champ « a|b|c » de RappelConso (ou liste) → liste propre."""
    if not value:
        return []
    items = value if isinstance(value, list) else re.split(r"[|¤]", str(value))
    return [s.strip() for s in items if s and s.strip()]


def first_sentence(text: str | None, limit: int = 170) -> str:
    """Début lisible d'un texte long (pour une notification)."""
    text = re.sub(r"\s*¤\s*", " ", str(text or "")).strip()
    if not text:
        return ""
    match = re.match(r"(.+?[.!?])(\s|$)", text)
    if match and len(match.group(1)) <= limit:
        text = match.group(1)
    elif len(text) > limit:
        text = text[: limit - 1].rsplit(" ", 1)[0] + "…"
    return text[0].upper() + text[1:]


def nice(text: str | None) -> str:
    """Première lettre en majuscule (les fiches sont en minuscules)."""
    text = re.sub(r"\s*¤\s*", " · ", str(text or "")).strip()
    return text[:1].upper() + text[1:]


def brand_title(text: str | None) -> str:
    """« britax römer » → « Britax Römer »."""
    return " ".join(w[:1].upper() + w[1:] for w in str(text or "").split())


def parse_date(value: Any) -> date | None:
    """Date ISO (« 2027-05-30 » ou horodatage) ; None si illisible."""
    if not value:
        return None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


# Fiches -----------------------------------------------------------------------
def gtin_key(value: Any) -> str:
    """Code-barres comparable (chiffres seuls, sans zéros en tête : EAN-13 = UPC-A = GTIN-14)."""
    return re.sub(r"\D", "", str(value or "")).lstrip("0")


def parse_identifications(value: Any) -> list[dict[str, Any]]:
    """« GTIN$lot$type de date$date$date de fin » (un par produit) → dictionnaires."""
    if not value:
        return []
    raws = value if isinstance(value, list) else [value]
    out = []
    for raw in raws:
        parts = [*str(raw).split("$"), "", "", "", ""][:5]
        out.append(
            {
                "gtins": [gtin_key(g) for g in re.findall(r"\d{8,14}", parts[0])],
                "lot": parts[1].strip(),
                "type_date": parts[2].strip(),
                "date": parse_date(parts[3].strip()),
                "date_fin": parse_date(parts[4].strip()),
            }
        )
    return out


def record_key(rec: dict) -> str:
    """Identifiant stable d'une fiche (son numéro)."""
    return str(rec.get("numero_fiche") or rec.get("rappel_guid") or rec.get("id") or "")


def trim_record(rec: dict) -> dict[str, Any]:
    """Fiche gardée dans le carnet : champs utiles, textes longs raccourcis."""
    out: dict[str, Any] = {}
    for key in FULL_FIELDS:
        value = rec.get(key)
        if isinstance(value, str) and len(value) > MAX_TEXT:
            value = value[: MAX_TEXT - 1].rstrip() + "…"
        if isinstance(value, list):
            value = [v[:MAX_TEXT] if isinstance(v, str) else v for v in value[:40]]
        if value not in (None, "", []):
            out[key] = value
    return out


def images(rec: dict, limit: int = 4) -> list[str]:
    """Liens des photos (seulement ceux du site officiel)."""
    return [u for u in split_list(rec.get("liens_vers_les_images")) if u.startswith("https://")][
        :limit
    ]


def is_food(rec: dict) -> bool:
    """Rappel alimentaire."""
    return fold(rec.get("categorie_produit")) == FOOD


def is_baby(rec: dict, *, strict: bool = False) -> bool:
    """La fiche concerne un produit pour bébé.

    strict : rayon bébé ou mot sans ambiguïté (liste « cette semaine »). Sinon on accepte aussi
    jouets et mots plus larges (marques suivies seulement pour leur rayon bébé).
    """
    if fold(rec.get("sous_categorie_produit")) in BABY_SUBCATEGORIES:
        return True
    text = _text(rec, "libelle", "modeles_ou_references", "marque_produit")
    if BABY_WORDS.search(text):
        return True
    if strict:
        return False
    if fold(rec.get("categorie_produit")) == BABY_CATEGORY:
        return True
    return bool(CHILD_WORDS.search(text))


def is_urgent(rec: dict) -> bool:
    """Rappel urgent : aliment touchant la santé, ou danger immédiat (blessure, étouffement…)."""
    risks = [fold(r) for r in split_list(rec.get("risques_encourus"))]
    if is_food(rec):
        if not risks:
            return "ne plus consommer" in fold(rec.get("conduites_a_tenir_par_le_consommateur"))
        return any(not r.startswith(FOOD_NOT_URGENT) for r in risks)
    return any(a in r for r in risks for a in ACUTE_RISKS)


# Marques et produits suivis --------------------------------------------------------
def brand_terms(brand: dict) -> list[str]:
    """Noms cherchés pour une marque (son nom puis ses autres noms)."""
    out: list[str] = []
    for term in [brand.get("name"), *(brand.get("terms") or [])]:
        folded = fold(term)
        if len(folded) >= 2 and folded not in out:
            out.append(folded)
    return out


def _distinctive(term: str) -> bool:
    """Assez long pour être cherché dans le libellé (« joie », « mam » : marque seulement)."""
    return " " in term or len(term) >= 6


def brand_hits(rec: dict, brand: dict) -> bool:
    """La marque apparaît dans la fiche : champ marque, ou libellé et références pour un nom distinctif."""
    brand_field = _text(rec, "marque_produit")
    text = _text(rec, "libelle", "modeles_ou_references")
    for term in brand_terms(brand):
        pattern = _term_re(term)
        if pattern.search(brand_field) or (_distinctive(term) and pattern.search(text)):
            return True
    return False


def _lot_forms(value: str) -> set[str]:
    """Écritures d'un lot : telle quelle, et sans le « L » ou « LOT » imprimé devant (« L60870295M » = « 60870295M »)."""
    forms = {value}
    stripped = re.sub(r"^(?:lot|l)(?=\d)", "", value)
    if len(stripped) >= 3:
        forms.add(stripped)
    return forms


def _lot_candidates(field: str) -> set[str]:
    tokens = [
        re.sub(r"[^a-z0-9]", "", t) for t in re.findall(r"[a-z0-9]+(?:[-/.][a-z0-9]+)*", field)
    ]
    tokens = [t for t in tokens if t]
    # « 26 341 » = « 26341 »
    joined = set(tokens) | {tokens[i] + tokens[i + 1] for i in range(len(tokens) - 1)}
    return {form for token in joined for form in _lot_forms(token)}


def _user_dates(lots: list[dict]) -> list[date]:
    return [d for d in (parse_date(lot.get("date")) for lot in lots) if d]


def _month_end(d: date) -> bool:
    return (d + timedelta(days=1)).month != d.month


def _same_month(mine: date, listed: date) -> bool:
    """Même mois, quand la fiche donne la date au mois près (dernier jour du mois, ex. boîte « 03.2028 »)."""
    return (mine.year, mine.month) == (listed.year, listed.month) and _month_end(listed)


def _date_status(ident: dict, lots: list[dict]) -> str:
    start, end = ident["date"], ident["date_fin"]
    mine = _user_dates(lots)
    if start is None or not mine:
        return LOT_UNKNOWN
    for d in mine:
        if d == start or (end is not None and start <= d <= end):
            return LOT_MATCH
        if _same_month(d, start) or (end is not None and _same_month(d, end)):
            return LOT_MATCH
    return LOT_OTHER


def lot_status(ident: dict, lots: list[dict]) -> str:
    """Les lots notés par la famille sont-ils dans cette ligne de la fiche ?"""
    field = fold(ident["lot"])
    dated = ident["date"] is not None
    if NO_LOT.match(field):
        field = ""
    if ALL_LOTS.search(field) or not field:
        # Aucun lot précisé = toute la référence ; « tous les lots … avec cette DDM » :
        # c'est alors la date qui décide.
        return _date_status(ident, lots) if dated else LOT_MATCH
    if SEE_ELSEWHERE.search(field):
        return LOT_UNKNOWN
    mine = [re.sub(r"[^a-z0-9]", "", fold(lot.get("lot"))) for lot in lots]
    mine = [m for m in mine if m]
    if not mine:
        return LOT_UNKNOWN
    candidates = _lot_candidates(field)
    if any(_lot_forms(m) & candidates for m in mine):
        return LOT_MATCH
    if UNSURE_LOTS.search(field):
        # plages, numéros de série « commençant par »… : impossible de trancher
        return LOT_UNKNOWN
    return LOT_OTHER


def _merge_lot(statuses: list[str]) -> str:
    if LOT_MATCH in statuses:
        return LOT_MATCH
    if LOT_UNKNOWN in statuses or not statuses:
        return LOT_UNKNOWN
    return LOT_OTHER


def product_hit(
    rec: dict, idents: list[dict], product: dict, brand: dict | None
) -> dict[str, Any] | None:
    """Un produit noté par la famille est-il visé ? (code-barres, puis modèle)."""
    lots = product.get("lots") or []
    key = gtin_key(product.get("gtin"))
    if len(key) >= 7:
        statuses = [lot_status(i, lots) for i in idents if key in i["gtins"]]
        if statuses:
            return {"id": product["id"], "par": "gtin", "lot": _merge_lot(statuses)}
        # code-barres cité ailleurs dans la fiche (références, « code rappel »…)
        anywhere = re.findall(
            r"\d{8,14}", _text(rec, "identification_produits", "modeles_ou_references")
        )
        if key in {gtin_key(n) for n in anywhere}:
            return {"id": product["id"], "par": "gtin", "lot": LOT_UNKNOWN}
    models = [m for m in (product.get("models") or []) if len(fold(m)) >= 2]
    if models and (brand is None or brand_hits(rec, brand)):
        text = _text(rec, "libelle", "modeles_ou_references", "identification_produits")
        if any(_term_re(m).search(text) for m in models):
            return {"id": product["id"], "par": "modele", "lot": LOT_UNKNOWN}
    return None


def evaluate(rec: dict, brands: list[dict], products: list[dict]) -> dict[str, Any] | None:
    """Ce qui relie une fiche à la famille, ou None si elle ne la concerne pas."""
    baby = is_baby(rec)
    by_id = {b["id"]: b for b in brands}
    brand_ids = [
        b["id"]
        for b in brands
        if brand_hits(rec, b) and (b.get("scope", SCOPE_ALL) != SCOPE_BABY or baby)
    ]
    idents = parse_identifications(rec.get("identification_produits"))
    hits = [
        h
        for p in products
        if (h := product_hit(rec, idents, p, by_id.get(p.get("brand_id")))) is not None
    ]
    if not brand_ids and not hits:
        return None
    by_gtin = [h for h in hits if h["par"] == "gtin"]
    if any(h["lot"] == LOT_MATCH for h in by_gtin):
        level, lot = LEVEL_LOT, LOT_MATCH
    elif hits:
        level = LEVEL_REF
        lot = _merge_lot([h["lot"] for h in by_gtin]) if by_gtin else None
    else:
        level, lot = LEVEL_BRAND, None
    for h in hits:
        product = next((p for p in products if p["id"] == h["id"]), None)
        if product and product.get("brand_id") in by_id and product["brand_id"] not in brand_ids:
            brand_ids.append(product["brand_id"])
    urgent = is_urgent(rec)
    return {
        "marques": brand_ids,
        "produits": [h["id"] for h in hits],
        "par": sorted({h["par"] for h in hits}),
        "niveau": level,
        "lot": lot,
        "urgent": urgent,
        "critique": level == LEVEL_LOT and urgent,
        "bebe": baby,
    }


def in_bilan_window(rec: dict, today: date, food_days: int = 365) -> bool:
    """Bilan à l'ajout d'une marque : aliments de l'année, matériel sans limite (occasion, prêt)."""
    published = parse_date(rec.get("date_publication"))
    if published is None:
        return False
    if is_food(rec):
        return (today - published).days <= food_days
    return True


# Requêtes ---------------------------------------------------------------------------
_SAFE_TERM = re.compile(r"[^0-9a-zA-ZÀ-ÿ'&+\- ]")


def where_since(day: date) -> str:
    """Fiches publiées (ou mises à jour) depuis un jour donné."""
    return f"date_publication >= date'{day.isoformat()}'"


def where_terms(terms: list[str]) -> str:
    """Recherche large côté serveur (approximative) ; le tri fin se fait ensuite ici."""
    clauses = []
    for term in terms:
        clean = _SAFE_TERM.sub(" ", term).strip()
        if len(clean) < 2:
            continue
        for field in ("marque_produit", "libelle", "modeles_ou_references"):
            clauses.append(f'search({field}, "{clean}")')
    return " or ".join(clauses)


def where_gtin(gtin: str) -> str:
    """Fiches citant un code-barres."""
    digits = re.sub(r"\D", "", gtin)
    return f'search(identification_produits, "{digits}")'


def where_numbers(numbers: list[str]) -> str:
    """Fiches par numéro."""
    quoted = ", ".join('"' + re.sub(r'["\\]', "", n) + '"' for n in numbers)
    return f"numero_fiche in ({quoted})"


# Validation des marques et produits saisis -----------------------------------------
NAME = vol.All(str, vol.Strip, vol.Length(min=2, max=60))
TERM = vol.All(str, vol.Strip, vol.Length(min=2, max=60))

BRAND_SCHEMA = vol.Schema(
    {
        vol.Optional("id"): vol.Any(None, str),
        vol.Required("name"): NAME,
        vol.Optional("terms", default=list): vol.All([TERM], vol.Length(max=10)),
        vol.Optional("scope", default=SCOPE_ALL): vol.In((SCOPE_ALL, SCOPE_BABY)),
        vol.Optional("category"): vol.Any(None, vol.All(str, vol.Length(max=30))),
    }
)
LOT_SCHEMA = vol.Schema(
    {
        vol.Optional("lot"): vol.Any(None, vol.All(str, vol.Strip, vol.Length(max=60))),
        vol.Optional("date"): vol.Any(None, "", vol.All(str, vol.Match(r"^\d{4}-\d{2}-\d{2}$"))),
    }
)
PRODUCT_SCHEMA = vol.Schema(
    {
        vol.Optional("id"): vol.Any(None, str),
        vol.Required("name"): NAME,
        vol.Optional("brand_id"): vol.Any(None, str),
        vol.Optional("gtin"): vol.Any(
            None,
            "",
            vol.All(str, vol.Strip, vol.Match(r"^\d{8,14}$", msg="code-barres : 8 à 14 chiffres")),
        ),
        vol.Optional("models", default=list): vol.All([TERM], vol.Length(max=10)),
        vol.Optional("lots", default=list): vol.All([LOT_SCHEMA], vol.Length(max=12)),
        vol.Optional("note"): vol.Any(None, vol.All(str, vol.Strip, vol.Length(max=300))),
    }
)
