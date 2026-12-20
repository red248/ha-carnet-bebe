"""Génère translations/fr.json et en.json (mêmes clés, deux langues)."""

import json
from pathlib import Path

OUT = Path(__file__).parent.parent / "custom_components/carnet_bebe/translations"


def t(fr, en):
    return {"fr": fr, "en": en}


ENTRY = {
    "config_entry_id": t(
        ("Bébé", "Utile seulement si plusieurs bébés sont suivis."),
        ("Baby", "Only needed when several babies are tracked."),
    )
}
HEURE = {"heure": t(("Heure", "Par défaut : maintenant."), ("Time", "Defaults to now."))}
NOTE = {"note": t(("Note", ""), ("Note", ""))}

SERVICES = {
    "ajouter_biberon": (
        t("Ajouter un biberon", "Add a bottle"),
        t(
            "Note un biberon. Sans « bu » ni « reste », il reste à compléter (une notification peut le demander).",
            "Logs a bottle. Without “drunk” or “left”, it stays to be completed (a notification can ask for it).",
        ),
        {
            **ENTRY,
            **HEURE,
            **NOTE,
            "reglage": t(
                (
                    "Réglage",
                    "Quantité choisie sur la machine (g ou ml d'eau, voir les réglages du carnet). Le volume réel est calculé avec le coefficient. Par défaut : celle du dernier biberon.",
                ),
                (
                    "Setting",
                    "Amount set on the machine (g or ml of water, see the log settings). The real volume uses the factor. Defaults to the last bottle.",
                ),
            ),
            "prepare": t(
                ("Préparé", "Volume réel dans le biberon, s'il est connu (remplace le calcul)."),
                ("Prepared", "Real volume in the bottle, when known (overrides the calculation)."),
            ),
            "bu": t(("Bu", "Quantité réellement bue."), ("Drunk", "Amount actually drunk.")),
            "reste": t(
                ("Reste", "Quantité restée dans le biberon (bu = volume réel − reste)."),  # noqa: RUF001
                ("Left", "Amount left in the bottle (drunk = real volume − left)."),  # noqa: RUF001
            ),
            "lait": t(
                ("Lait", "Par défaut le premier lait des réglages."),
                ("Milk", "Defaults to the first milk in the settings."),
            ),
            "lieu": t(("Lieu", "Maison, nounou…"), ("Place", "Home, nanny…")),
        },
    ),
    "completer_biberon": (
        t("Compléter un biberon", "Complete a bottle"),
        t(
            "Indique ce que le bébé a bu (dernier biberon à compléter par défaut). Sans quantité : tout a été bu.",
            "Sets what the baby drank (last bottle to complete by default). Without an amount: all of it.",
        ),
        {
            **ENTRY,
            "id": t(
                ("Identifiant", "Vide = dernier biberon à compléter."),
                ("ID", "Empty = last bottle to complete."),
            ),
            "reglage": t(
                ("Réglage", "Quantité choisie sur la machine, si elle n'est pas encore connue."),
                ("Setting", "Amount set on the machine, when not known yet."),
            ),
            "prepare": t(
                ("Préparé", "Volume réel dans le biberon, s'il est connu (remplace le calcul)."),
                ("Prepared", "Real volume in the bottle, when known (overrides the calculation)."),
            ),
            "bu": t(("Bu", "Quantité bue."), ("Drunk", "Amount drunk.")),
            "reste": t(
                ("Reste", "Quantité restée dans le biberon."),
                ("Left", "Amount left in the bottle."),
            ),
        },
    ),
    "convertir_biberons": (
        t("Convertir les anciens biberons", "Convert old bottles"),
        t(
            "Une seule fois, après la mise à jour 0.5.0 : les biberons notés avant (préparé = réglage de la machine) passent au volume réel. Le réglage est gardé, le volume devient réglage × coefficient et le reste noté est conservé. Les biberons déjà convertis sont ignorés.",  # noqa: RUF001
            "Once, after updating to 0.5.0: bottles logged before (prepared = machine setting) switch to the real volume. The setting is kept, the volume becomes setting × factor and the recorded leftover is kept. Bottles already converted are skipped.",  # noqa: RUF001
        ),
        {
            **ENTRY,
            "coefficient": t(
                ("Coefficient", "Volume réel ÷ réglage. Par défaut, celui des réglages du carnet."),
                ("Factor", "Real volume ÷ setting. Defaults to the log settings."),
            ),
        },
    ),
    "ajouter_repas": (
        t("Ajouter un repas", "Add a meal"),
        t(
            "Note un repas de diversification (un ou plusieurs aliments).",
            "Logs a solid-food meal (one or more foods).",
        ),
        {
            **ENTRY,
            **HEURE,
            **NOTE,
            "aliments": t(
                ("Aliments", "Identifiants ou noms (« carotte », « Œuf »)."),
                ("Foods", "IDs or names (“carotte”, “Œuf”)."),
            ),
            "quantite": t(("Quantité", ""), ("Quantity", "")),
            "unite": t(("Unité", ""), ("Unit", "")),
            "gout": t(("Accueil", "A-t-il aimé ?"), ("Liking", "Did the baby like it?")),
            "forme": t(
                ("Forme", "Pour un fruit : compote, écrasé ou en morceaux."),
                ("Form", "For a fruit: purée, mashed or pieces."),
            ),
            "meme_pot": t(
                (
                    "Même pot",
                    "Les aliments sont dans le même pot (ex. pomme de terre + carotte) : une seule quantité.",
                ),
                ("Same jar", "The foods are in the same jar (e.g. potato + carrot): one quantity."),
            ),
            "lieu": t(("Lieu", ""), ("Place", "")),
            "moment": t(
                ("Moment", "Matin, midi, goûter ou soir (heure fixe : 8 h, 12 h, 16 h, 19 h)."),
                ("Meal", "Morning, lunch, snack or dinner (fixed time: 8, 12, 16, 19 h)."),
            ),
        },
    ),
    "ajouter_reaction": (
        t("Noter une réaction", "Log a reaction"),
        t(
            "Note une réaction (allergie ou intolérance suspectée).",
            "Logs a reaction (suspected allergy or intolerance).",
        ),
        {
            **ENTRY,
            **HEURE,
            **NOTE,
            "aliments": t(("Aliments suspectés", ""), ("Suspected foods", "")),
            "symptomes": t(("Symptômes", ""), ("Symptoms", "")),
            "gravite": t(("Gravité", ""), ("Severity", "")),
            "delai": t(
                ("Délai après le repas", "En minutes."), ("Delay after the meal", "In minutes.")
            ),
            "traitement": t(("Traitement donné", ""), ("Treatment given", "")),
        },
    ),
    "ajouter_couche": (
        t("Ajouter une couche", "Add a diaper"),
        t("Note un change.", "Logs a diaper change."),
        {
            **ENTRY,
            **HEURE,
            **NOTE,
            "type": t(("Type", ""), ("Type", "")),
            "aspect": t(("Aspect des selles", ""), ("Stool", "")),
        },
    ),
    "ajouter_soin": (
        t("Ajouter un soin", "Add care"),
        t("Vitamine D, médicament, vaccin…", "Vitamin D, medicine, vaccine…"),
        {
            **ENTRY,
            **HEURE,
            **NOTE,
            "type": t(("Type", ""), ("Type", "")),
            "nom": t(("Nom", "Nom du médicament."), ("Name", "Medicine name.")),
            "dose": t(("Dose", ""), ("Dose", "")),
        },
    ),
    "ajouter_mesure": (
        t("Ajouter une mesure", "Add a measurement"),
        t("Poids, taille et/ou périmètre crânien.", "Weight, length and/or head circumference."),
        {
            **ENTRY,
            **HEURE,
            **NOTE,
            "poids": t(("Poids", ""), ("Weight", "")),
            "taille": t(("Taille", ""), ("Length", "")),
            "perimetre_cranien": t(("Périmètre crânien", ""), ("Head circumference", "")),
        },
    ),
    "ajouter_temperature": (
        t("Ajouter une température", "Add a temperature"),
        t("Note une prise de température.", "Logs a temperature."),
        {
            **ENTRY,
            **HEURE,
            **NOTE,
            "temperature": t(("Température", ""), ("Temperature", "")),
        },
    ),
    "ajouter_note": (
        t("Ajouter une note", "Add a note"),
        t("Note libre ou grande première (jalon).", "Free note or milestone."),
        {
            **ENTRY,
            **HEURE,
            "texte": t(("Texte", ""), ("Text", "")),
            "jalon": t(
                ("Grande première", "Première dent, premiers pas…"),
                ("Milestone", "First tooth, first steps…"),
            ),
        },
    ),
    "sommeil": (
        t("Sommeil", "Sleep"),
        t(
            "Début ou fin d'un sommeil (basculer : l'un ou l'autre selon l'état).",
            "Starts or ends a sleep (toggle: one or the other).",
        ),
        {
            **ENTRY,
            **HEURE,
            "action": t(("Action", ""), ("Action", "")),
        },
    ),
    "supprimer_entree": (
        t("Supprimer une entrée", "Delete an entry"),
        t("Supprime une entrée du carnet.", "Deletes an entry."),
        {
            **ENTRY,
            "id": t(("Identifiant", ""), ("ID", "")),
        },
    ),
    "verifier_rappels": (
        t("Vérifier les rappels", "Check recalls"),
        t(
            "Interroge RappelConso tout de suite et prévient si un produit d'une marque suivie est rappelé.",
            "Queries RappelConso now and alerts if a product of a followed brand is recalled.",
        ),
        {**ENTRY},
    ),
    "resume": (
        t("Résumé", "Summary"),
        t(
            "Renvoie une synthèse et les entrées d'une période (24 h par défaut).",
            "Returns a summary and the entries of a period (24 h by default).",
        ),
        {
            **ENTRY,
            "debut": t(("Début", ""), ("Start", "")),
            "fin": t(("Fin", ""), ("End", "")),
        },
    ),
}

SELECTORS = {
    "sex": {"boy": t("Garçon", "Boy"), "girl": t("Fille", "Girl")},
    "unit": {
        "cuilleres": t("cuillères", "spoons"),
        "g": t("g", "g"),
        "ml": t("ml", "ml"),
        "pot": t("pot", "jar"),
    },
    "meal_slot": {
        "matin": t("Matin", "Morning"),
        "midi": t("Midi", "Lunch"),
        "gouter": t("Goûter", "Snack"),
        "soir": t("Soir", "Dinner"),
    },
    "food_form": {
        "compote": t("Compote", "Purée"),
        "ecrase": t("Écrasé", "Mashed"),
        "morceaux": t("Morceaux", "Pieces"),
    },
    "acceptance": {
        "aime": t("Aimé", "Liked"),
        "neutre": t("Mitigé", "So-so"),
        "refuse": t("Refusé", "Refused"),
    },
    "symptom": {
        "rougeurs_bouche": t("Rougeurs autour de la bouche", "Redness around the mouth"),
        "plaques_urticaire": t("Plaques / urticaire", "Hives"),
        "eczema": t("Eczéma qui s'aggrave", "Worsening eczema"),
        "gonflement": t("Gonflement (lèvres, yeux, visage)", "Swelling (lips, eyes, face)"),
        "vomissements": t("Vomissements", "Vomiting"),
        "diarrhee": t("Diarrhée", "Diarrhoea"),
        "sang_selles": t("Sang dans les selles", "Blood in stool"),
        "douleurs_pleurs": t("Douleurs, pleurs inhabituels", "Pain, unusual crying"),
        "toux_sifflement": t("Toux, sifflement", "Cough, wheezing"),
        "difficulte_respirer": t("Difficulté à respirer", "Difficulty breathing"),
        "somnolence_paleur": t("Somnolence, pâleur, malaise", "Drowsiness, paleness, faint"),
        "autre": t("Autre", "Other"),
    },
    "severity": {
        "legere": t("Légère", "Mild"),
        "moderee": t("Modérée", "Moderate"),
        "severe": t("Sévère", "Severe"),
    },
    "diaper": {
        "pipi": t("Pipi", "Wet"),
        "selles": t("Selles", "Dirty"),
        "mixte": t("Pipi + selles", "Both"),
    },
    "stool": {
        "liquide": t("Liquide", "Liquid"),
        "mou": t("Mou", "Soft"),
        "normal": t("Normal", "Normal"),
        "dur": t("Dur", "Hard"),
    },
    "care": {
        "vitamine_d": t("Vitamine D", "Vitamin D"),
        "medicament": t("Médicament", "Medicine"),
        "vaccin": t("Vaccin", "Vaccine"),
        "autre": t("Autre", "Other"),
    },
    "sleep_action": {
        "basculer": t("Basculer", "Toggle"),
        "debut": t("Début", "Start"),
        "fin": t("Fin", "End"),
    },
}

ENTITIES = {
    "sensor": {
        "dernier_biberon": t("Dernier biberon", "Last bottle"),
        "lait_aujourd_hui": t("Lait bu aujourd'hui", "Milk today"),
        "biberons_aujourd_hui": t("Biberons aujourd'hui", "Bottles today"),
        "lait_24h": t("Lait bu sur 24 h", "Milk last 24 h"),
        "prochain_biberon": t("Prochain biberon (estimation)", "Next bottle (estimate)"),
        "dernier_repas": t("Dernier repas", "Last meal"),
        "aliments_en_observation": t("Aliments en observation", "Foods under observation"),
        "aliments_introduits": t("Aliments introduits", "Foods introduced"),
        "allergenes_a_redonner": t("Allergènes à redonner", "Allergens to give again"),
        "derniere_couche": t("Dernière couche", "Last diaper"),
        "couches_aujourd_hui": t("Couches aujourd'hui", "Diapers today"),
        "sommeil_aujourd_hui": t("Sommeil aujourd'hui", "Sleep today"),
        "poids": t("Poids", "Weight"),
        "age": t("Âge", "Age"),
        "rappels_a_verifier": t("Rappels à vérifier", "Recalls to check"),
        "veille_rappels": t("Veille rappels", "Recall watch"),
    },
    "binary_sensor": {
        "biberon_a_completer": t("Biberon à compléter", "Bottle to complete"),
        "observation_en_cours": t("Observation en cours", "Observation in progress"),
        "dort": t("Dort", "Sleeping"),
        "vitamine_d_donnee": t("Vitamine D donnée", "Vitamin D given"),
        "rappel_produit": t("Rappel de produit", "Product recall"),
    },
    "calendar": {"journal": t("Journal", "Log")},
}


def build(lang):
    L = lambda x: x[lang]  # noqa: E731
    services = {}
    for name, (title, desc, fields) in SERVICES.items():
        services[name] = {
            "name": L(title),
            "description": L(desc),
            "fields": {f: {"name": L(v)[0], "description": L(v)[1]} for f, v in fields.items()},
        }
    baby = {
        "name": L(t("Prénom", "First name")),
        "birth_date": L(t("Date de naissance", "Date of birth")),
        "sex": L(t("Sexe (pour les courbes de croissance OMS)", "Sex (for the WHO growth charts)")),
    }
    return {
        "title": L(t("Carnet de bébé", "Baby log")),
        "config": {
            "step": {
                "user": {
                    "title": L(t("Nouveau carnet", "New baby log")),
                    "description": L(
                        t(
                            "Tout reste dans Home Assistant : rien n'est envoyé dans le cloud.",
                            "Everything stays in Home Assistant: nothing goes to the cloud.",
                        )
                    ),
                    "data": {
                        **baby,
                        "resume": L(t("Reprendre des données existantes", "Resume existing data")),
                    },
                    "data_description": {
                        "resume": L(
                            t(
                                "Un carnet supprimé laisse ses données sur le disque : choisissez-le pour le retrouver.",
                                "A removed log keeps its data on disk: pick it to get it back.",
                            )
                        )
                    },
                },
                "reconfigure": {"title": L(t("Modifier le bébé", "Edit baby")), "data": baby},
            },
            "error": {
                "invalid_date": L(t("Date invalide.", "Invalid date.")),
                "future_date": L(
                    t(
                        "La date de naissance est dans le futur.",
                        "The date of birth is in the future.",
                    )
                ),
            },
            "abort": {
                "already_configured": L(t("Ce carnet existe déjà.", "This log already exists.")),
                "reconfigure_successful": L(t("Modifié.", "Updated.")),
            },
        },
        "options": {
            "step": {
                "init": {
                    "title": L(t("Notifications et détection", "Notifications and detection")),
                    "data": {
                        "notify_services": L(t("Téléphones à notifier", "Phones to notify")),
                        "notify_delay": L(
                            t(
                                "Délai avant « combien a-t-il bu ? »",
                                "Delay before “how much did they drink?”",
                            )
                        ),
                        "vitamin_d_time": L(t("Rappel de vitamine D à", "Vitamin D reminder at")),
                        "machine_sensor": L(
                            t("Puissance de la machine à biberons", "Bottle maker power")
                        ),
                        "machine_threshold": L(t("Seuil de préparation", "Preparation threshold")),
                        "machine_interval": L(
                            t(
                                "Écart minimal entre deux biberons",
                                "Minimum gap between two bottles",
                            )
                        ),
                        "machine_max_heat": L(
                            t(
                                "Chauffe maximale d'un biberon",
                                "Maximum heating time for a bottle",
                            )
                        ),
                    },
                    "data_description": {
                        "notify_services": L(
                            t(
                                "Services notify de l'app mobile. Les deux parents reçoivent la question ; la réponse de l'un efface la notification chez l'autre.",
                                "Mobile app notify services. Both parents get the question; one answer clears it for the other.",
                            )
                        ),
                        "notify_delay": L(
                            t(
                                "Temps laissé pour boire après la préparation (0 = tout de suite).",
                                "Time left to drink after preparation (0 = right away).",
                            )
                        ),
                        "vitamin_d_time": L(
                            t(
                                "Vide = pas de rappel. Le rappel n'est envoyé que si la vitamine D n'est pas encore notée.",
                                "Empty = no reminder. Only sent when vitamin D isn't logged yet.",
                            )
                        ),
                        "machine_sensor": L(
                            t(
                                "Optionnel. Un biberon « à compléter » est créé quand la puissance passe au-dessus du seuil.",
                                "Optional. A bottle “to complete” is created when power goes above the threshold.",
                            )
                        ),
                        "machine_threshold": L(
                            t(
                                "Passage de ≤ seuil à > seuil, jamais au retour d'une indisponibilité.",
                                "Crossing from ≤ threshold to > threshold, never when coming back from unavailable.",
                            )
                        ),
                        "machine_interval": L(
                            t(
                                "Une chauffe moins de X min après un biberon déjà noté est ignorée.",
                                "Heating less than X min after a logged bottle is ignored.",
                            )
                        ),
                        "machine_max_heat": L(
                            t(
                                "Plus longtemps au-dessus du seuil, ce n'est pas un biberon (nettoyage, réservoir remis en place…) : la détection est retirée, sauf si un réglage a déjà été choisi. 0 = jamais.",
                                "Above the threshold for longer, it is not a bottle (cleaning, tank put back…): the detection is removed unless a setting was already chosen. 0 = never.",
                            )
                        ),
                    },
                }
            }
        },
        "selector": {
            k: {"options": {o: L(v) for o, v in opts.items()}} for k, opts in SELECTORS.items()
        },
        "entity": {
            platform: {key: {"name": L(v)} for key, v in items.items()}
            for platform, items in ENTITIES.items()
        },
        "services": services,
        "exceptions": {
            "no_entry": {"message": L(t("Aucun carnet de bébé chargé.", "No baby log loaded."))},
            "several_entries": {
                "message": L(
                    t(
                        "Plusieurs bébés : précisez config_entry_id.",
                        "Several babies: set config_entry_id.",
                    )
                )
            },
            "no_bottle": {"message": L(t("Aucun biberon à compléter.", "No bottle to complete."))},
            "no_amount": {
                "message": L(
                    t(
                        "Quantité préparée inconnue : indiquez « prepare » ou « bu ».",
                        "Prepared amount unknown: give “prepare” or “bu”.",
                    )
                )
            },
            "not_sleeping": {"message": L(t("Aucun sommeil en cours.", "No sleep in progress."))},
            "no_entry_id": {"message": L(t("Entrée introuvable.", "Entry not found."))},
            "invalid": {"message": L(t("Donnée refusée : {error}", "Rejected: {error}"))},
        },
    }


for lang in ("fr", "en"):
    (OUT / f"{lang}.json").write_text(
        json.dumps(build(lang), ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
print("ok")
