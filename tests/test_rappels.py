"""Lecture des fiches RappelConso et comparaison avec les marques et produits suivis (sans réseau)."""

from __future__ import annotations

from datetime import date

from custom_components.carnet_bebe import rappels as rc

FOOD = {
    "numero_fiche": "2026-12-0100",
    "numero_version": 1,
    "date_publication": "2026-12-14T09:00:00+00:00",
    "categorie_produit": "alimentation",
    "sous_categorie_produit": "aliments pour bébés",
    "marque_produit": "guigoz",
    "libelle": "guigoz optipro 1er âge 800g",
    "identification_produits": [
        "7613287000001$26245pc 800g$date de durabilité minimale$2027-05-30$",
        "7613287000018$tous les lots de cette référence avec cette ddm$date de durabilité minimale$2027-01-01$2027-03-31",
    ],
    "risques_encourus": "listeria monocytogenes (agent responsable de la listériose)",
    "conduites_a_tenir_par_le_consommateur": "ne plus consommer|rapporter le produit au point de vente",
}


def brand(name: str, scope: str = rc.SCOPE_ALL, terms: list | None = None, bid: str = "b1") -> dict:
    return {"id": bid, "name": name, "scope": scope, "terms": terms or []}


def product(**kwargs) -> dict:
    return {
        "id": "p1",
        "name": "Optipro 1er âge",
        "brand_id": "b1",
        "models": [],
        "lots": [],
        **kwargs,
    }


def test_fold_and_terms() -> None:
    """Accents, majuscules et signes n'empêchent pas de reconnaître une marque."""
    assert rc.fold("Britax Römer® l\u2019œuf") == "britax romer l'oeuf"
    rec = {"marque_produit": "britax römer", "libelle": "siège-coque baby-safe pro"}
    assert rc.brand_hits(rec, brand("Britax Römer"))
    assert rc.brand_hits({"marque_produit": "good goût"}, brand("Good Gout"))
    assert rc.brand_hits(
        {"marque_produit": "x", "libelle": "lait les petits-culottés"}, brand("Les Petits Culottés")
    )
    # recherche serveur approximative : « cybel » n'est pas « cybex »
    assert not rc.brand_hits(
        {"marque_produit": "cybel", "libelle": "trousse cybel"}, brand("Cybex")
    )
    # un nom court n'est cherché que dans le champ marque
    assert not rc.brand_hits(
        {"marque_produit": "lu", "libelle": "biscuits joie de vivre"}, brand("Joie")
    )
    assert rc.brand_hits({"marque_produit": "joie", "libelle": "poussette"}, brand("Joie"))
    # mots entiers seulement
    assert not rc.brand_hits({"marque_produit": "mustelamix"}, brand("Mustela"))


def test_parse_identifications() -> None:
    """« GTIN$lot$type de date$date$date de fin »."""
    idents = rc.parse_identifications(FOOD["identification_produits"])
    assert idents[0]["gtins"] == ["7613287000001"]
    assert idents[0]["lot"] == "26245pc 800g"
    assert idents[0]["date"] == date(2027, 5, 30)
    assert idents[1]["date_fin"] == date(2027, 3, 31)
    # code-barres avec zéro en tête (UPC) et absence de code-barres
    assert rc.parse_identifications(["0752084310079$vol.i$non concerné$$"])[0]["gtins"] == [
        "752084310079"
    ]
    assert rc.parse_identifications("$tous les lots$non concerné$$")[0]["gtins"] == []


def test_lot_status() -> None:
    """Lot exact, lot écrit avec des espaces, tous les lots, date, liste en pièce jointe, plage."""
    ident = rc.parse_identifications(FOOD["identification_produits"])
    assert rc.lot_status(ident[0], [{"lot": "26245PC"}]) == rc.LOT_MATCH
    assert rc.lot_status(ident[0], [{"lot": "26246PC"}]) == rc.LOT_OTHER
    assert rc.lot_status(ident[0], []) == rc.LOT_UNKNOWN
    # « tous les lots … avec cette DDM » : la date décide
    assert rc.lot_status(ident[1], [{"lot": "X1", "date": "2027-02-10"}]) == rc.LOT_MATCH
    assert rc.lot_status(ident[1], [{"lot": "X1", "date": "2027-06-10"}]) == rc.LOT_OTHER
    assert rc.lot_status(ident[1], [{"lot": "X1"}]) == rc.LOT_UNKNOWN
    spaced = rc.parse_identifications(
        ["3564706800489$26 341$date limite de consommation$2026-12-20$"]
    )[0]
    assert rc.lot_status(spaced, [{"lot": "26341"}]) == rc.LOT_MATCH
    assert rc.lot_status(spaced, [{"lot": "2634"}]) == rc.LOT_OTHER
    every = rc.parse_identifications(["3616957993349$tous les lots$non concerné$$"])[0]
    assert rc.lot_status(every, []) == rc.LOT_MATCH
    no_lot = rc.parse_identifications(["7350080240531$$non concerné$$"])[0]
    assert rc.lot_status(no_lot, [{"lot": "A1"}]) == rc.LOT_MATCH
    attached = rc.parse_identifications(
        ["3384349163006$voir liste des produits en pièce jointe$non concerné$$"]
    )[0]
    assert rc.lot_status(attached, [{"lot": "A1"}]) == rc.LOT_UNKNOWN
    ranged = rc.parse_identifications(["3384349163006$lots 1200 à 1290$non concerné$$"])[0]
    assert rc.lot_status(ranged, [{"lot": "1250"}]) == rc.LOT_UNKNOWN
    listed = rc.parse_identifications(["10177206$box: 750929, 761573, 768317$non concerné$$"])[0]
    assert rc.lot_status(listed, [{"lot": "761573"}]) == rc.LOT_MATCH
    assert rc.lot_status(listed, [{"lot": "761574"}]) == rc.LOT_OTHER


def test_urgency() -> None:
    """Aliments : urgent sauf goût ou étiquette ; autres produits : danger immédiat seulement."""
    assert rc.is_urgent(FOOD)
    assert rc.is_urgent({**FOOD, "risques_encourus": "autre risque"})  # céréulide (2026)
    assert not rc.is_urgent({**FOOD, "risques_encourus": "modifications organoleptiques"})
    gear = {"categorie_produit": "bébés-enfants (hors alimentaire)"}
    assert rc.is_urgent({**gear, "risques_encourus": "blessures"})
    assert rc.is_urgent({**gear, "risques_encourus": "étouffement|risque chimique"})
    assert not rc.is_urgent({**gear, "risques_encourus": "autre risque"})
    assert not rc.is_urgent({**gear, "risques_encourus": "risque chimique"})


def test_is_baby() -> None:
    """Rayon bébé, mots sans ambiguïté, jouets (larges) ; un mélange de graines n'en est pas."""
    assert rc.is_baby(FOOD, strict=True)
    seeds = {
        "categorie_produit": "alimentation",
        "sous_categorie_produit": "noix et graines",
        "libelle": "mélange graine salade bio",
    }
    assert not rc.is_baby(seeds)
    plush = {
        "categorie_produit": "bébés-enfants (hors alimentaire)",
        "sous_categorie_produit": "jouets",
        "libelle": "peluche ours musti",
    }
    assert rc.is_baby(plush)
    assert not rc.is_baby(plush, strict=True)
    rattle = {**plush, "libelle": "hochet bébé et de dentition"}
    assert rc.is_baby(rattle, strict=True)
    assert rc.is_baby({"libelle": "lait 2e âge 6-12 mois"}, strict=True)
    assert not rc.is_baby({"libelle": "comté affiné 18 mois"}, strict=True)


def test_evaluate_levels() -> None:
    """Marque seule, référence, lot ; critique = lot exact et rappel urgent."""
    brands = [brand("Guigoz")]
    match = rc.evaluate(FOOD, brands, [])
    assert match["niveau"] == rc.LEVEL_BRAND and match["marques"] == ["b1"]
    assert match["urgent"] and not match["critique"]

    match = rc.evaluate(FOOD, brands, [product(gtin="7613287000001")])
    assert match["niveau"] == rc.LEVEL_REF and match["lot"] == rc.LOT_UNKNOWN

    match = rc.evaluate(FOOD, brands, [product(gtin="7613287000001", lots=[{"lot": "26246pc"}])])
    assert match["niveau"] == rc.LEVEL_REF and match["lot"] == rc.LOT_OTHER

    match = rc.evaluate(FOOD, brands, [product(gtin="7613287000001", lots=[{"lot": "26245 PC"}])])
    assert match["niveau"] == rc.LEVEL_LOT and match["critique"]

    calm = {**FOOD, "risques_encourus": "modifications organoleptiques"}
    match = rc.evaluate(calm, brands, [product(gtin="7613287000001", lots=[{"lot": "26245PC"}])])
    assert match["niveau"] == rc.LEVEL_LOT and not match["critique"]

    # produit retrouvé par son code-barres même sans marque suivie
    match = rc.evaluate(
        FOOD, [], [product(brand_id=None, gtin="7613287000001", lots=[{"lot": "26245pc"}])]
    )
    assert match["niveau"] == rc.LEVEL_LOT and match["marques"] == []

    assert rc.evaluate(FOOD, [brand("Blédina")], []) is None


def test_scope_and_models() -> None:
    """Marque « rayon bébé » : les rappels adultes sont ignorés ; un modèle exige la marque."""
    seeds = {
        "categorie_produit": "alimentation",
        "sous_categorie_produit": "noix et graines",
        "marque_produit": "alnatura",
        "libelle": "mélange graine salade bio 100g",
        "risques_encourus": "salmonella spp",
    }
    assert rc.evaluate(seeds, [brand("Alnatura", rc.SCOPE_BABY)], []) is None
    assert rc.evaluate(seeds, [brand("Alnatura")], [])["niveau"] == rc.LEVEL_BRAND
    pot = {
        **seeds,
        "sous_categorie_produit": "aliments pour bébés",
        "libelle": "pot carotte dès 4 mois",
    }
    assert rc.evaluate(pot, [brand("Alnatura", rc.SCOPE_BABY)], []) is not None

    seat = {
        "categorie_produit": "bébés-enfants (hors alimentaire)",
        "sous_categorie_produit": "articles pour enfants et puériculture",
        "marque_produit": "cybex",
        "libelle": "siège auto cloud t i-size",
        "risques_encourus": "blessures",
    }
    cloud_t = product(name="Cloud T", models=["Cloud T"])
    match = rc.evaluate(seat, [brand("Cybex")], [cloud_t])
    assert match["niveau"] == rc.LEVEL_REF and match["par"] == ["modele"] and not match["critique"]
    other = {**seat, "libelle": "siège auto cloud g i-size"}
    assert rc.evaluate(other, [brand("Cybex")], [cloud_t])["niveau"] == rc.LEVEL_BRAND
    elsewhere = {**seat, "marque_produit": "autre", "libelle": "housse cloud t"}
    assert rc.evaluate(elsewhere, [brand("Cybex")], [cloud_t]) is None


def test_bilan_window_and_texts() -> None:
    """Bilan : aliments de l'année, matériel sans limite ; textes lisibles."""
    today = date(2026, 12, 15)
    assert rc.in_bilan_window(FOOD, today)
    assert not rc.in_bilan_window({**FOOD, "date_publication": "2025-11-01T00:00:00+00:00"}, today)
    gear = {
        "categorie_produit": "bébés-enfants (hors alimentaire)",
        "date_publication": "2023-01-01",
    }
    assert rc.in_bilan_window(gear, today)
    assert rc.first_sentence("présence de listeria. analyses en cours.") == "Présence de listeria."
    assert rc.brand_title("britax römer") == "Britax Römer"
    assert rc.split_list("ne plus consommer|rapporter le produit") == [
        "ne plus consommer",
        "rapporter le produit",
    ]
    assert rc.images(
        {"liens_vers_les_images": "https://a/1.jpg|http://b/2.jpg|https://c/3.jpg"}
    ) == [
        "https://a/1.jpg",
        "https://c/3.jpg",
    ]
    assert rc.where_numbers(['2026-1"0']) == 'numero_fiche in ("2026-10")'
    assert 'search(marque_produit, "good goût")' in rc.where_terms(["good goût"])
    # guillemets et parenthèses retirés : la requête reste une simple recherche
    injected = rc.where_terms(['x"); drop'])
    assert '");' not in injected and injected.startswith('search(marque_produit, "x')


def test_real_guigoz_lots() -> None:
    """Cas réels (photos d'Émilien) : lot imprimé avec « L », date au mois près, lots listés d'une fiche."""
    can = rc.parse_identifications(
        [
            "8445290000842$5141080621 / 5185080625 / 5288080621 / 5334080621 / 5342080662"
            "$date de durabilité minimale$2027-05-31$2027-12-31"
        ]
    )[0]
    assert rc.lot_status(can, [{"lot": "6065080623", "date": "2028-03-31"}]) == rc.LOT_OTHER
    assert rc.lot_status(can, [{"lot": "5288080621"}]) == rc.LOT_MATCH
    liquid = rc.parse_identifications(
        ["8445291179585$53180295m$date de durabilité minimale$2026-11-30$"]
    )[0]
    assert rc.lot_status(liquid, [{"lot": "L53180295M"}]) == rc.LOT_MATCH
    assert rc.lot_status(liquid, [{"lot": "LOT 53180295M"}]) == rc.LOT_MATCH
    assert rc.lot_status(liquid, [{"lot": "L60870295M"}]) == rc.LOT_OTHER
    # « tous les lots » avec une DDM au mois : la date du 1er ou du dernier jour du mois suffit
    month = rc.parse_identifications(
        ["123$tous les lots avec cette ddm$date de durabilité minimale$2028-03-31$"]
    )[0]
    assert rc.lot_status(month, [{"date": "2028-03-01"}]) == rc.LOT_MATCH
    assert rc.lot_status(month, [{"date": "2028-03-31"}]) == rc.LOT_MATCH
    assert rc.lot_status(month, [{"date": "2028-04-30"}]) == rc.LOT_OTHER
    exact = rc.parse_identifications(["123$$date limite de consommation$2026-12-20$"])[0]
    assert rc.lot_status(exact, [{"date": "2026-12-19"}]) == rc.LOT_OTHER
    assert (
        rc.lot_status(exact, [{"date": "2026-12-01"}]) == rc.LOT_OTHER
    )  # date exacte : pas au mois près
