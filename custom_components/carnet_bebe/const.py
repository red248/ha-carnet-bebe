"""Constantes du Carnet de bébé."""

from __future__ import annotations

from typing import Final

DOMAIN: Final = "carnet_bebe"
VERSION: Final = "0.9.0"

STORAGE_VERSION: Final = 1
STORAGE_PREFIX: Final = DOMAIN  # fichier .storage/carnet_bebe.<storage_id>

PANEL_URL: Final = "carnet-bebe"
PANEL_COMPONENT: Final = "carnet-bebe-panel"
STATIC_URL: Final = "/carnet_bebe_static"
FRONTEND_FILE: Final = "carnet-bebe.js"

EVENT_ENTRY: Final = "carnet_bebe_entree"
SIGNAL_UPDATED: Final = "carnet_bebe_updated_{}"

# Données de l'entrée de configuration
CONF_STORAGE_ID: Final = "storage_id"
CONF_BIRTH_DATE: Final = "birth_date"
CONF_SEX: Final = "sex"
CONF_RESUME: Final = "resume"

SEX_BOY: Final = "boy"
SEX_GIRL: Final = "girl"

# Options (réglages réservés aux administrateurs : notifications, détection)
CONF_NOTIFY: Final = "notify_services"
CONF_NOTIFY_DELAY: Final = "notify_delay"
CONF_MACHINE_SENSOR: Final = "machine_sensor"
CONF_MACHINE_THRESHOLD: Final = "machine_threshold"
CONF_MACHINE_INTERVAL: Final = "machine_interval"
CONF_MACHINE_MAX_HEAT: Final = "machine_max_heat"
CONF_VITD_TIME: Final = "vitamin_d_time"

DEFAULT_NOTIFY_DELAY: Final = 60
DEFAULT_MACHINE_THRESHOLD: Final = 180
DEFAULT_MACHINE_INTERVAL: Final = 45
# Une chauffe plus longue n'est pas un biberon (nettoyage, réservoir remis en place…), en minutes
# au-dessus du seuil. Relevés du 18/12 : biberons ~1 min, réservoir rempli puis biberon ~2 min,
# nettoyage ~3 min 20.
DEFAULT_MACHINE_MAX_HEAT: Final = 2.5

# Types d'entrées du journal
T_BOTTLE: Final = "biberon"
T_MEAL: Final = "repas"
T_REACTION: Final = "reaction"
T_DIAPER: Final = "couche"
T_SLEEP: Final = "sommeil"
T_MEASURE: Final = "mesure"
T_CARE: Final = "soin"
T_TEMP: Final = "temperature"
T_NOTE: Final = "note"
ENTRY_TYPES: Final = (
    T_BOTTLE,
    T_MEAL,
    T_REACTION,
    T_DIAPER,
    T_SLEEP,
    T_MEASURE,
    T_CARE,
    T_TEMP,
    T_NOTE,
)

CARE_VITAMIN_D: Final = "vitamine_d"
CARE_MEDICINE: Final = "medicament"
CARE_OTHER: Final = "autre"
CARE_KINDS: Final = (CARE_VITAMIN_D, CARE_MEDICINE, "vaccin", CARE_OTHER)

DIAPER_KINDS: Final = ("pipi", "selles", "mixte")
STOOL_ASPECTS: Final = ("liquide", "mou", "normal", "dur")
STOOL_FLAGS: Final = ("sang", "glaires", "couleur")

SEVERITIES: Final = ("legere", "moderee", "severe")
SYMPTOMS: Final = (
    "rougeurs_bouche",
    "plaques_urticaire",
    "eczema",
    "gonflement",
    "vomissements",
    "diarrhee",
    "sang_selles",
    "douleurs_pleurs",
    "toux_sifflement",
    "difficulte_respirer",
    "somnolence_paleur",
    "autre",
)
# Symptômes qui doivent faire appeler le 15 : le panneau affiche un bandeau.
SYMPTOMS_URGENT: Final = ("gonflement", "difficulte_respirer", "somnolence_paleur")

ACCEPTANCE: Final = ("aime", "neutre", "refuse")

# Repas : moment de la journée plutôt qu'une heure (heure nominale, heure locale)
MEAL_SLOTS: Final = ("matin", "midi", "gouter", "soir")
MEAL_SLOT_HOURS: Final = {"matin": 8, "midi": 12, "gouter": 16, "soir": 19}
FOOD_UNITS: Final = ("cuilleres", "g", "ml", "pot")
# Forme d'un fruit (ou d'un pot qui en contient) : compote, écrasé, en morceaux
FOOD_FORMS: Final = ("compote", "ecrase", "morceaux")

# Biberons : le réglage de la machine (« dose », en g ou en ml d'eau) donne un volume réel plus grand
# une fois la poudre ajoutée (volume = dose x coefficient, arrondi à 5 ml).
DOSE_UNITS: Final = ("g", "ml")

# Statuts d'aliment calculés (et forçables à la main pour eviter / tolere)
FS_NEVER: Final = "jamais"
FS_OBSERVATION: Final = "observation"
FS_INTRODUCED: Final = "introduit"
FS_TOLERATED: Final = "tolere"
FS_REACTION: Final = "reaction"
FS_AVOID: Final = "eviter"
FOOD_OVERRIDES: Final = (FS_TOLERATED, FS_AVOID)

DEFAULT_SETTINGS: Final = {
    "bottle_ml": 150,  # réglage habituel de la machine (dans l'unité dose_unit)
    "bottle_follow_last": True,
    "bottle_presets": [60, 90, 120, 150, 180, 210, 240, 270, 300],
    "dose_unit": "g",
    "volume_factor": 1.14,
    "milks": ["Lait infantile", "Eau"],
    "places": ["Maison", "Nounou", "Ailleurs"],
    "observation_days": 3,
    "tolerance_exposures": 3,
    "allergen_reminder_days": 7,
    "vitamin_d": True,
    "home_path": "/",
    "meal_slots": ["midi", "soir"],
    "quiet_start": "21:00",
    "quiet_end": "07:30",
    "medicines": [],
}
