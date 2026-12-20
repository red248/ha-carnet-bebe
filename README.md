# Carnet de bébé — Home Assistant

*[English below](#english)*

Un carnet de suivi de bébé **dans Home Assistant** : biberons, diversification alimentaire et allergies,
couches, sommeil, croissance, soins. Sans abonnement, sans compte, sans cloud : tout est stocké dans
Home Assistant (et donc dans ses sauvegardes). Les deux parents le partagent en temps réel depuis l'app
Home Assistant.

> ⚠️ Ce carnet aide à noter et à retrouver l'information. Ce n'est pas un dispositif médical et il ne
> remplace pas l'avis du pédiatre ou de l'allergologue.

## Ce qu'il fait

**Biberons**
- en deux appuis : le **réglage de la machine** (boutons 60 → 300 g, ou ml d'eau), puis **ce qui reste dans le biberon** en ml
  (« Tout bu », 10 → 100 ml, ou la valeur exacte), tout de suite ou plus tard ; « Je ne sais plus » pour un biberon oublié ;
- **volume réel** : la poudre ajoute du volume (150 g donnent environ 170 ml). Le carnet calcule le volume avec un coefficient
  réglable (1,14 par défaut, arrondi à 5 ml) ; tout ce qui est bu est compté en ml réels ;
- détection automatique d'une machine (BabyBrezza…) par sa consommation électrique (optionnel) : seule l'heure est notée, le réglage se choisit ensuite ;
  une chauffe trop longue pour un biberon (nettoyage, réservoir remis en place : plus de 2 min 30 au-dessus du seuil, réglable)
  est écartée toute seule, et une autre fausse détection se supprime d'un appui sur « Pas un biberon », à l'accueil ou dans la notification ;
- notification actionnable sur les téléphones des parents si le biberon n'est pas rempli au bout d'1 h (réglable) : « Tout bu », « Il reste ~30 ml »,
  « La moitié » ou réponse libre en ml restants (« 150 30 » = réglage 150, reste 30 ml, pour un biberon détecté) ;
  la réponse de l'un efface la notification chez l'autre ; **pas de notification la nuit** (21:00 → 07:30, réglable) ;
- lait du jour, sur 24 h glissantes, moyennes (sur les jours complets), intervalle habituel et prochain biberon estimé ;
- graphiques : lait bu par jour (7/14/30 jours, « ? » pour les jours aux biberons non remplis) et rythme de la semaine.

**Diversification et allergies**
- catalogue d'environ 90 aliments + vos aliments perso, rattachés aux **14 allergènes majeurs** (UE) ;
- repas notés par moment (Midi par défaut, Soir ; Matin et Goûter activables) ou à une heure précise, et par jour ;
- petits pots à plusieurs aliments (« Même pot » : une seule quantité, chaque aliment compte comme goûté) ;
- forme des fruits : compote, écrasé ou morceaux ; quantités en pots par fractions (¼ ⅓ ½ ⅔ ¾…) ;
- statut de chaque aliment : à découvrir, en observation, introduit, bien toléré, réaction, à éviter ;
- **fenêtre d'observation** après un nouvel aliment (3 jours par défaut) et alertes à la saisie :
  deux nouveaux aliments dans le même repas, un autre aliment encore en observation, un allergène majeur,
  un aliment qui a déjà donné une réaction ;
- réactions : symptômes, gravité, délai après le repas (calculé), traitement ; aliments suspects proposés
  d'après les repas des 48 dernières heures ; bandeau « appelez le 15 » pour les signes graves ;
- allergènes déjà introduits **à redonner** régulièrement (délai réglable) ;
- accueil (aimé / mitigé / refusé), quantités, notes par aliment, statut forçable après avis médical ;
- **rapport pour le médecin** (allergènes, aliments, réactions, croissance), à imprimer ou partager.

**Santé et quotidien**
- courbes de croissance **OMS** 0-24 mois (poids, taille, périmètre crânien) avec percentiles ;
- vitamine D quotidienne (rappel optionnel), médicaments (dernière prise, nombre sur 24 h), température ;
- couches (pipi / selles, aspect, sang ou glaires à signaler), sommeil en un appui, grandes premières ;
- journal complet, modifiable, avec qui a noté quoi ; export CSV et sauvegarde JSON (import possible).

**Rappels de produits (RappelConso)**
- vous notez les **marques** que vous utilisez (lait, petits pots, couches, soins, siège auto, poussette…) ; environ
  130 marques bébé sont proposées à la saisie, toute autre marque peut être tapée ;
- le carnet lit les **rappels officiels** ([RappelConso](https://rappel.conso.gouv.fr), données publiques) toutes les 2 h
  et prévient les deux parents sur leur téléphone quand un rappel touche une de leurs marques : photo, motif,
  « que faire », boutons **« Pas chez nous »** / **« Je l'ai »** (la réponse de l'un efface l'alerte chez l'autre) ;
- marque « rayon bébé seulement » pour celles qui vendent aussi pour les adultes (Alnatura, Weleda…) ;
- **produits** facultatifs : code-barres (**photo** prise avec le téléphone, décodée dans la page : EAN-13, UPC-A, EAN-8 ;
  nom et marque retrouvés dans Open Food Facts, Open Beauty Facts ou Open Products Facts, rappels connus affichés
  aussitôt), lots et dates (DDM, DLC), ou nom du modèle pour le matériel ; si le **code-barres et le lot** correspondent exactement à un rappel urgent (aliment touchant
  la santé, risque de blessure, d'étouffement…), l'alerte est **critique** et sonne même en silencieux ;
- **bilan** à l'ajout d'une marque : rappels des aliments de l'année et du matériel depuis 2021 (occasion, prêt), à trier une fois ;
- liste des rappels **rayon bébé de la semaine** en France ; pas d'alerte non urgente la nuit (elle part le matin) ;
- onglet **Rappels** dans la barre flottante du panneau (pastille quand un rappel attend), tuile et bandeau sur « Aujourd'hui ».

**Intégration à Home Assistant**
- un **panneau** dans la barre latérale (au nom du bébé), pensé pour le téléphone et aussi pour les écrans muraux,
  avec une barre flottante et un bouton 🏠 vers le dashboard de votre choix ;
- une **carte** pour les dashboards : `type: custom:carnet-bebe-card` ;
- des **entités** pour vos automatisations et dashboards (voir plus bas) ;
- un **calendrier** avec tout le journal et des lignes lisibles dans le **journal de bord** ;
- des **actions** (`carnet_bebe.ajouter_biberon`, `ajouter_repas`, `sommeil`, `resume`, `verifier_rappels`…) ;
- l'événement `carnet_bebe_entree` à chaque ajout, modification ou suppression.

## Installation

1. HACS → ⋮ → Dépôts personnalisés → `https://github.com/red248/ha-carnet-bebe`, catégorie *Intégration*.
2. Installer « Carnet de bébé », redémarrer Home Assistant.
3. Paramètres → Appareils et services → Ajouter une intégration → **Carnet de bébé** : prénom, date de
   naissance, sexe (pour les courbes OMS).
4. Optionnel (bouton **Configurer**, administrateur) : téléphones à notifier, délai de la question
   « combien a-t-il bu ? », rappel de vitamine D, capteur de puissance de la machine à biberons.

Les réglages du quotidien (réglages proposés et unité de la machine, coefficient du volume réel, laits, lieux,
repas proposés, durée d'observation, rappel des allergènes, nuit sans notification, page du bouton 🏠…) se font
dans le panneau (⚙️), par n'importe quel parent.

**Mise à jour depuis une version antérieure à 0.5.0** : avant, « préparé » était le réglage de la machine.
Pour passer les biberons déjà notés au volume réel, lancez une fois l'action `carnet_bebe.convertir_biberons`
(administrateur) : le réglage est gardé, le volume devient réglage × coefficient et le reste noté est conservé.

## Entités (exemple pour un bébé nommé « Léo »)

| Entité | Contenu |
|---|---|
| `sensor.leo_dernier_biberon` | heure du dernier biberon (attributs : préparé, bu, à compléter) |
| `sensor.leo_lait_bu_aujourd_hui` / `sensor.leo_biberons_aujourd_hui` | totaux du jour (heures des biberons en attribut `heures` ; nombre et heures des 7 derniers jours en attribut `historique_7j`) |
| `sensor.leo_lait_bu_sur_24_h` | lait sur 24 h glissantes, moyennes 7 jours |
| `sensor.leo_prochain_biberon_estimation` | heure estimée du prochain biberon |
| `sensor.leo_dernier_repas`, `sensor.leo_aliments_en_observation`, `sensor.leo_aliments_introduits` | diversification |
| `sensor.leo_allergenes_a_redonner` | nombre d'allergènes à redonner (et lesquels) |
| `sensor.leo_derniere_couche`, `sensor.leo_couches_aujourd_hui`, `sensor.leo_sommeil_aujourd_hui` | quotidien |
| `sensor.leo_poids`, `sensor.leo_age` | croissance (percentile OMS en attribut) |
| `binary_sensor.leo_biberon_a_completer`, `binary_sensor.leo_observation_en_cours`, `binary_sensor.leo_dort`, `binary_sensor.leo_vitamine_d_donnee` | états |
| `binary_sensor.leo_rappel_de_produit` | un rappel attend les parents (à vérifier, ou « je l'ai » pas encore réglé) |
| `sensor.leo_rappels_a_verifier` | nombre de rappels en attente (fiches en attribut) |
| `sensor.leo_veille_rappels` | dernière vérification réussie (diagnostic, dernière erreur en attribut) |
| `calendar.leo_journal` | tout le journal dans l'agenda |

## Exemples d'actions

```yaml
# Bouton Zigbee près de la machine : un biberon préparé (réglage 150), à compléter plus tard
action: carnet_bebe.ajouter_biberon
data:
  reglage: 150

# « Il reste 40 ml » sur le dernier biberon à compléter
action: carnet_bebe.completer_biberon
data:
  reste: 40

# Repas noté depuis une automatisation ou Assist (moment : matin, midi, gouter, soir)
action: carnet_bebe.ajouter_repas
data:
  aliments: ["carotte"]
  moment: midi

# Vérifier les rappels tout de suite (sinon : toutes les 2 h)
action: carnet_bebe.verifier_rappels
response_variable: rappels

# Synthèse (pour un résumé du soir, un assistant…)
action: carnet_bebe.resume
response_variable: carnet
```

## Données et vie privée

Tout est enregistré dans `.storage/carnet_bebe.<identifiant>` (fichier privé de Home Assistant), donc inclus
dans les sauvegardes. Le journal n'est envoyé nulle part. Retirer l'intégration **ne supprime pas** les données :
en la rajoutant, le formulaire propose de reprendre le carnet existant.

Seule la veille des rappels sort sur Internet, et seulement si au moins une marque ou un produit est suivi :
toutes les 2 h, elle télécharge les fiches récentes du jeu de données public RappelConso
(`data.economie.gouv.fr`) et les compare dans Home Assistant. Le nom d'une marque ou un code-barres n'est envoyé
qu'au moment de son ajout, pour le bilan. Les photos des produits rappelés sont affichées depuis
`rappel.conso.gouv.fr`. Un code-barres photographié est décodé dans le navigateur (la photo ne quitte pas le téléphone) ;
le code seul est ensuite envoyé aux bases ouvertes Open Food Facts, Open Beauty Facts et Open Products Facts pour
retrouver le nom du produit, et à RappelConso pour les rappels connus.

## Développement

```bash
uv venv --python 3.14 .venv && uv pip install -r requirements_test.txt
ruff check . && ruff format --check . && pytest --cov
python scripts/build_frontend.py   # assemble frontend-src/*.js → custom_components/carnet_bebe/frontend/carnet-bebe.js
```

Les courbes OMS viennent des fichiers « WHO Child Growth Standards » publiés par le CDC
(`scripts/gen_growth_data.py`).

---

## English

A baby log **inside Home Assistant**: bottles (prepared vs. actually drunk), solid-food introduction with the
14 major allergens, observation window and reaction log, diapers, sleep, WHO growth charts, vitamin D,
medicines, temperature, milestones. No subscription, no cloud: data lives in Home Assistant and its backups.
Both parents share it live from the Home Assistant app.

It adds a sidebar panel, a dashboard card (`custom:carnet-bebe-card`), sensors, a calendar, logbook entries,
actions and an optional actionable notification (“How much did they drink?”) and bottle-maker detection
from a power sensor. A **product recall watch** checks the official French recall database (RappelConso, open
data) every 2 hours and alerts both parents when one of their brands is recalled; an exact barcode + lot match
on an urgent recall triggers a critical notification. The user interface is in French for now; translations of the configuration, entities
and actions are available in English.

Not a medical device — always follow your paediatrician's advice.
