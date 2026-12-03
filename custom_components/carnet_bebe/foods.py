"""Catalogue d'aliments par défaut et allergènes majeurs (règlement UE 1169/2011)."""

from __future__ import annotations

# clé -> (nom français, nom anglais, emoji)
ALLERGENS: dict[str, tuple[str, str, str]] = {
    "lait": ("Lait (protéines de lait de vache)", "Milk", "🥛"),
    "oeuf": ("Œuf", "Egg", "🥚"),
    "arachide": ("Arachide (cacahuète)", "Peanut", "🥜"),
    "fruits_a_coque": ("Fruits à coque", "Tree nuts", "🌰"),
    "gluten": ("Gluten (blé, seigle, orge, avoine)", "Gluten", "🌾"),
    "poisson": ("Poisson", "Fish", "🐟"),
    "crustaces": ("Crustacés", "Crustaceans", "🦐"),
    "mollusques": ("Mollusques", "Molluscs", "🦪"),
    "soja": ("Soja", "Soy", "🫘"),
    "sesame": ("Sésame", "Sesame", "⚪"),
    "celeri": ("Céleri", "Celery", "🥬"),
    "moutarde": ("Moutarde", "Mustard", "🟡"),
    "lupin": ("Lupin", "Lupin", "🌼"),
    "sulfites": ("Sulfites", "Sulphites", "🧪"),
}

# clé -> (nom français, nom anglais, emoji) ; l'ordre est celui de l'affichage
CATEGORIES: dict[str, tuple[str, str, str]] = {
    "legume": ("Légumes", "Vegetables", "🥕"),
    "fruit": ("Fruits", "Fruits", "🍎"),
    "feculent": ("Féculents et céréales", "Starches & grains", "🍚"),
    "legumineuse": ("Légumineuses", "Legumes", "🫘"),
    "proteine": ("Viandes, poissons, œufs", "Meat, fish, eggs", "🍗"),
    "laitier": ("Produits laitiers", "Dairy", "🧀"),
    "allergene": ("Fruits à coque et graines", "Nuts & seeds", "🥜"),
    "gras": ("Matières grasses", "Fats", "🫒"),
    "aromate": ("Herbes et épices", "Herbs & spices", "🌿"),
    "autre": ("Autres", "Other", "🍽️"),
}

# (id, nom FR, nom EN, catégorie, emoji, allergènes)
_FOODS: tuple[tuple[str, str, str, str, str, tuple[str, ...]], ...] = (
    # Légumes
    ("carotte", "Carotte", "Carrot", "legume", "🥕", ()),
    ("courgette", "Courgette", "Zucchini", "legume", "🥒", ()),
    ("haricot_vert", "Haricots verts", "Green beans", "legume", "🫛", ()),
    ("potiron", "Potiron / potimarron", "Pumpkin", "legume", "🎃", ()),
    ("butternut", "Butternut", "Butternut squash", "legume", "🎃", ()),
    ("patate_douce", "Patate douce", "Sweet potato", "legume", "🍠", ()),
    ("pomme_de_terre", "Pomme de terre", "Potato", "legume", "🥔", ()),
    ("panais", "Panais", "Parsnip", "legume", "🥕", ()),
    ("brocoli", "Brocoli", "Broccoli", "legume", "🥦", ()),
    ("chou_fleur", "Chou-fleur", "Cauliflower", "legume", "🥦", ()),
    ("petits_pois", "Petits pois", "Peas", "legume", "🫛", ()),
    ("epinard", "Épinards", "Spinach", "legume", "🥬", ()),
    ("poireau", "Poireau (blanc)", "Leek", "legume", "🥬", ()),
    ("artichaut", "Artichaut", "Artichoke", "legume", "🌿", ()),
    ("betterave", "Betterave", "Beetroot", "legume", "🟣", ()),
    ("fenouil", "Fenouil", "Fennel", "legume", "🌿", ()),
    ("navet", "Navet", "Turnip", "legume", "⚪", ()),
    ("celeri", "Céleri (rave ou branche)", "Celery", "legume", "🥬", ("celeri",)),
    ("tomate", "Tomate", "Tomato", "legume", "🍅", ()),
    ("aubergine", "Aubergine", "Aubergine", "legume", "🍆", ()),
    ("poivron", "Poivron", "Bell pepper", "legume", "🫑", ()),
    ("avocat", "Avocat", "Avocado", "legume", "🥑", ()),
    ("concombre", "Concombre", "Cucumber", "legume", "🥒", ()),
    ("champignon", "Champignons", "Mushrooms", "legume", "🍄", ()),
    # Fruits
    ("pomme", "Pomme", "Apple", "fruit", "🍎", ()),
    ("poire", "Poire", "Pear", "fruit", "🍐", ()),
    ("banane", "Banane", "Banana", "fruit", "🍌", ()),
    ("peche", "Pêche", "Peach", "fruit", "🍑", ()),
    ("abricot", "Abricot", "Apricot", "fruit", "🍑", ()),
    ("prune", "Prune", "Plum", "fruit", "🟣", ()),
    ("mangue", "Mangue", "Mango", "fruit", "🥭", ()),
    ("kiwi", "Kiwi", "Kiwi", "fruit", "🥝", ()),
    ("fraise", "Fraise", "Strawberry", "fruit", "🍓", ()),
    ("framboise", "Framboise", "Raspberry", "fruit", "🍓", ()),
    ("myrtille", "Myrtille", "Blueberry", "fruit", "🫐", ()),
    ("melon", "Melon", "Melon", "fruit", "🍈", ()),
    ("pasteque", "Pastèque", "Watermelon", "fruit", "🍉", ()),
    ("cerise", "Cerise", "Cherry", "fruit", "🍒", ()),
    ("ananas", "Ananas", "Pineapple", "fruit", "🍍", ()),
    ("orange", "Orange / clémentine", "Orange", "fruit", "🍊", ()),
    ("raisin", "Raisin", "Grapes", "fruit", "🍇", ()),
    ("coing", "Coing", "Quince", "fruit", "🍐", ()),
    # Féculents et céréales
    ("riz", "Riz", "Rice", "feculent", "🍚", ()),
    ("semoule", "Semoule de blé", "Wheat semolina", "feculent", "🌾", ("gluten",)),
    ("pates", "Pâtes (blé)", "Pasta (wheat)", "feculent", "🍝", ("gluten",)),
    ("pain", "Pain", "Bread", "feculent", "🍞", ("gluten",)),
    ("avoine", "Flocons d'avoine", "Oats", "feculent", "🥣", ("gluten",)),
    ("quinoa", "Quinoa", "Quinoa", "feculent", "🌾", ()),
    ("polenta", "Polenta (maïs)", "Polenta (corn)", "feculent", "🌽", ()),
    ("sarrasin", "Sarrasin", "Buckwheat", "feculent", "🌾", ()),
    ("millet", "Millet", "Millet", "feculent", "🌾", ()),
    # Légumineuses
    ("lentilles_corail", "Lentilles corail", "Red lentils", "legumineuse", "🫘", ()),
    ("lentilles_vertes", "Lentilles vertes", "Green lentils", "legumineuse", "🫘", ()),
    ("pois_chiches", "Pois chiches", "Chickpeas", "legumineuse", "🫘", ()),
    ("haricots_blancs", "Haricots blancs / rouges", "Beans", "legumineuse", "🫘", ()),
    ("tofu", "Tofu", "Tofu", "legumineuse", "⬜", ("soja",)),
    # Viandes, poissons, œufs
    ("poulet", "Poulet", "Chicken", "proteine", "🍗", ()),
    ("dinde", "Dinde", "Turkey", "proteine", "🍗", ()),
    ("boeuf", "Bœuf", "Beef", "proteine", "🥩", ()),
    ("veau", "Veau", "Veal", "proteine", "🥩", ()),
    ("agneau", "Agneau", "Lamb", "proteine", "🥩", ()),
    ("porc", "Porc", "Pork", "proteine", "🥩", ()),
    ("jambon", "Jambon blanc", "Ham", "proteine", "🥓", ()),
    (
        "poisson_blanc",
        "Poisson blanc (cabillaud, colin…)",
        "White fish",
        "proteine",
        "🐟",
        ("poisson",),
    ),
    ("saumon", "Saumon", "Salmon", "proteine", "🐟", ("poisson",)),
    ("sardine", "Sardine / maquereau", "Sardine / mackerel", "proteine", "🐟", ("poisson",)),
    ("crevette", "Crevettes", "Shrimp", "proteine", "🦐", ("crustaces",)),
    ("moules", "Moules", "Mussels", "proteine", "🦪", ("mollusques",)),
    ("oeuf", "Œuf (cuit dur)", "Egg (hard-boiled)", "proteine", "🥚", ("oeuf",)),
    # Produits laitiers
    ("yaourt", "Yaourt", "Yoghurt", "laitier", "🥛", ("lait",)),
    ("fromage_blanc", "Fromage blanc / petit-suisse", "Fromage frais", "laitier", "🥛", ("lait",)),
    ("fromage", "Fromage", "Cheese", "laitier", "🧀", ("lait",)),
    ("beurre", "Beurre", "Butter", "laitier", "🧈", ("lait",)),
    ("creme", "Crème fraîche", "Cream", "laitier", "🥛", ("lait",)),
    (
        "lait_vache",
        "Lait de vache (en cuisine)",
        "Cow's milk (cooking)",
        "laitier",
        "🥛",
        ("lait",),
    ),
    # Fruits à coque et graines
    (
        "arachide",
        "Arachide (beurre de cacahuète)",
        "Peanut (butter)",
        "allergene",
        "🥜",
        ("arachide",),
    ),
    ("amande", "Amande (poudre, purée)", "Almond", "allergene", "🌰", ("fruits_a_coque",)),
    ("noisette", "Noisette", "Hazelnut", "allergene", "🌰", ("fruits_a_coque",)),
    ("noix", "Noix", "Walnut", "allergene", "🌰", ("fruits_a_coque",)),
    ("cajou", "Noix de cajou", "Cashew", "allergene", "🌰", ("fruits_a_coque",)),
    ("pistache", "Pistache", "Pistachio", "allergene", "🌰", ("fruits_a_coque",)),
    ("sesame", "Sésame (tahini)", "Sesame (tahini)", "allergene", "⚪", ("sesame",)),
    ("moutarde", "Moutarde", "Mustard", "allergene", "🟡", ("moutarde",)),
    ("lupin", "Lupin", "Lupin", "allergene", "🌼", ("lupin",)),
    # Matières grasses
    ("huile_colza", "Huile de colza", "Rapeseed oil", "gras", "🫗", ()),
    ("huile_olive", "Huile d'olive", "Olive oil", "gras", "🫒", ()),
    # Herbes et épices
    ("oignon", "Oignon / échalote", "Onion", "aromate", "🧅", ()),
    ("ail", "Ail", "Garlic", "aromate", "🧄", ()),
    ("persil", "Persil / ciboulette", "Parsley / chives", "aromate", "🌿", ()),
    ("basilic", "Basilic / menthe", "Basil / mint", "aromate", "🌿", ()),
    ("cannelle", "Cannelle / vanille", "Cinnamon / vanilla", "aromate", "🟤", ()),
    ("cumin", "Cumin / curcuma", "Cumin / turmeric", "aromate", "🟠", ()),
)


def default_foods() -> dict[str, dict]:
    """Catalogue par défaut indexé par identifiant."""
    return {
        fid: {
            "id": fid,
            "name": fr,
            "name_en": en,
            "cat": cat,
            "emoji": emoji,
            "allergens": list(allergens),
            "custom": False,
            "order": i,
        }
        for i, (fid, fr, en, cat, emoji, allergens) in enumerate(_FOODS)
    }
