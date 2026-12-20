/* Carnet de bébé — fichier généré par scripts/build_frontend.py depuis frontend-src/. */

/* ===== core.js ===== */
/* Carnet de bébé — cœur : constantes, outils, accès aux données. */

const CB_VERSION = "0.9.0";

/* Couleurs : biberons rose, repas orange, couches turquoise, sommeil violet, soins vert… */
const TYPES = {
  biberon: { emoji: "🍼", icon: "mdi:baby-bottle-outline", color: "#f48fb1", label: "Biberon" },
  repas: { emoji: "🥄", icon: "mdi:silverware-spoon", color: "#ffb74d", label: "Repas" },
  couche: { emoji: "💧", icon: "mdi:human-baby-changing-table", color: "#4dd0e1", label: "Couche" },
  sommeil: { emoji: "😴", icon: "mdi:sleep", color: "#b39ddb", label: "Sommeil" },
  soin: { emoji: "💊", icon: "mdi:pill", color: "#81c784", label: "Soin" },
  reaction: { emoji: "⚠️", icon: "mdi:alert-outline", color: "#ff8a65", label: "Réaction" },
  mesure: { emoji: "📏", icon: "mdi:ruler", color: "#ce93d8", label: "Mesure" },
  temperature: { emoji: "🌡️", icon: "mdi:thermometer", color: "#ffab91", label: "Température" },
  note: { emoji: "📝", icon: "mdi:note-text-outline", color: "#b0bec5", label: "Note" },
};

const STATUS = {
  jamais: { label: "Jamais goûté", short: "À découvrir", color: "#9fb0d0" },
  observation: { label: "En observation", short: "Observation", color: "#ffca28" },
  introduit: { label: "Introduit", short: "Introduit", color: "#aed581" },
  tolere: { label: "Bien toléré", short: "Toléré", color: "#66bb6a" },
  reaction: { label: "Réaction notée", short: "Réaction", color: "#ff7043" },
  eviter: { label: "À éviter", short: "À éviter", color: "#e57373" },
};

/* Icône Home Assistant (mdi) et bulle ronde. */
function icon(name, color = "currentColor", size = 22) {
  return `<ha-icon icon="${name}" style="--mdc-icon-size:${size}px;color:${color};display:inline-flex"></ha-icon>`;
}

function bubble(name, color, size = 44, iconSize = 24) {
  return `<span class="bubble" style="width:${size}px;height:${size}px">${icon(name, color, iconSize)}</span>`;
}

function typeIcon(e) {
  if (e.type === "note" && e.milestone) return "mdi:star-outline";
  if (e.type === "couche") return { pipi: "mdi:water-outline", selles: "mdi:emoticon-poop", mixte: "mdi:emoticon-poop" }[e.kind] || TYPES.couche.icon;
  if (e.type === "soin" && e.kind === "vitamine_d") return "mdi:white-balance-sunny";
  if (e.type === "soin" && e.kind === "vaccin") return "mdi:needle";
  return (TYPES[e.type] || TYPES.note).icon;
}

const SYMPTOMS = {
  rougeurs_bouche: "Rougeurs autour de la bouche",
  plaques_urticaire: "Plaques / urticaire",
  eczema: "Eczéma qui s'aggrave",
  gonflement: "Gonflement lèvres / yeux / visage",
  vomissements: "Vomissements",
  diarrhee: "Diarrhée",
  sang_selles: "Sang dans les selles",
  douleurs_pleurs: "Douleurs, pleurs inhabituels",
  toux_sifflement: "Toux, sifflement",
  difficulte_respirer: "Gêne pour respirer",
  somnolence_paleur: "Somnolence, pâleur, malaise",
  autre: "Autre",
};
const SEVERITY = { legere: "Légère", moderee: "Modérée", severe: "Sévère" };
const DIAPER = { pipi: "Pipi", selles: "Selles", mixte: "Pipi + selles" };
const DIAPER_EMOJI = { pipi: "💧", selles: "💩", mixte: "💩" };
const STOOL = { liquide: "Liquide", mou: "Mou", normal: "Normal", dur: "Dur" };
const STOOL_FLAGS = { sang: "Sang", glaires: "Glaires", couleur: "Couleur inhabituelle" };
const CARE = { vitamine_d: "Vitamine D", medicament: "Médicament", vaccin: "Vaccin", autre: "Autre" };
const ACCEPT = {
  aime: { emoji: "😋", label: "Aimé" },
  neutre: { emoji: "😐", label: "Mitigé" },
  refuse: { emoji: "🙅", label: "Refusé" },
};
/* Repas : moment de la journée (heure nominale fixe, comme côté serveur). */
const MEAL_SLOTS = {
  matin: { label: "Matin", hour: 8, icon: "mdi:weather-sunset-up", today: "ce matin", yesterday: "hier matin" },
  midi: { label: "Midi", hour: 12, icon: "mdi:white-balance-sunny", today: "ce midi", yesterday: "hier midi" },
  gouter: { label: "Goûter", hour: 16, icon: "mdi:cookie-outline", today: "au goûter", yesterday: "hier au goûter" },
  soir: { label: "Soir", hour: 19, icon: "mdi:weather-night", today: "ce soir", yesterday: "hier soir" },
};

/* Moment d'un repas : champ « slot », ou déduit d'une heure nominale pile (8 h, 12 h, 16 h, 19 h). */
function mealSlot(e) {
  if (e.slot && MEAL_SLOTS[e.slot]) return e.slot;
  const d = new Date(e.ts);
  if (d.getMinutes() !== 0) return null;
  return Object.keys(MEAL_SLOTS).find((k) => MEAL_SLOTS[k].hour === d.getHours()) || null;
}

/* Heure affichée d'une entrée : le moment pour un repas, rien pour une mesure (seul le jour compte). */
function entryTime(e) {
  if (e.type === "repas" && mealSlot(e)) return MEAL_SLOTS[mealSlot(e)].label;
  if (e.type === "mesure") return "";
  return fmt.time(e.ts);
}

/* Biberons : le réglage de la machine (« dose », en g ou en ml d'eau) donne un volume réel plus grand
   une fois la poudre ajoutée. Même calcul que le serveur : dose × coefficient, arrondi à 5 ml. */
function bottleVolume(settings, dose) {
  if (dose === null || dose === undefined || dose === "") return null;
  const factor = Number(settings.volume_factor) || 1;
  return Math.floor((Number(dose) * factor) / 5 + 0.5) * 5;
}

function doseUnit(settings) {
  return settings.dose_unit || "g";
}

/* « 150 g · 170 ml », ou « 170 ml » pour un biberon saisi directement en ml. */
function bottleAmount(settings, e) {
  if (!e.prepared) return "";
  return e.dose ? `${e.dose} ${doseUnit(settings)} · ${e.prepared} ml` : `${e.prepared} ml`;
}

/* Restes proposés après un biberon (ml), selon les graduations. */
const LEFTOVERS = [10, 20, 30, 40, 50, 60, 80, 100];

/* Quantités en pots : fractions plutôt que décimales. */
const POT_STEPS = [0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1, 1.5, 2];
const FRACTIONS = [
  [0.25, "¼"],
  [1 / 3, "⅓"],
  [0.5, "½"],
  [2 / 3, "⅔"],
  [0.75, "¾"],
];

function fmtPot(qty) {
  const n = Number(qty) || 0;
  const whole = Math.floor(n + 0.01);
  const rest = n - whole;
  const frac = FRACTIONS.find(([v]) => Math.abs(v - rest) < 0.02);
  if (frac) return whole ? `${whole}${frac[1]}` : frac[1];
  if (Math.abs(rest) < 0.02) return String(whole);
  return fmt.num(n, 2);
}

const UNITS = { cuilleres: "c.", g: "g", ml: "ml", pot: "pot" };
const FOOD_FORMS = { compote: "Compote", ecrase: "Écrasé", morceaux: "Morceaux" };

/* Aliments d'un repas regroupés par pot (même numéro « jar », à la suite). */
function mealGroups(items) {
  const groups = [];
  for (const item of items || []) {
    const last = groups[groups.length - 1];
    if (item.jar && last && last[0].jar === item.jar) last.push(item);
    else groups.push([item]);
  }
  return groups;
}
const UNIT_NAMES = { cuilleres: "cuillères", g: "grammes", ml: "ml", pot: "pot(s)" };

const MIN = 60000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fold(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae");
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function dayKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

const fmt = {
  time(value) {
    const d = new Date(value);
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  },
  day(value, withYear = false) {
    const d = new Date(value);
    const today = startOfDay(new Date());
    const diff = Math.round((today - startOfDay(d)) / DAY);
    if (diff === 0) return "Aujourd'hui";
    if (diff === 1) return "Hier";
    if (diff === -1) return "Demain";
    const opts = { weekday: "long", day: "numeric", month: "short" };
    if (withYear || d.getFullYear() !== today.getFullYear()) opts.year = "numeric";
    const s = d.toLocaleDateString("fr-FR", opts);
    return s.charAt(0).toUpperCase() + s.slice(1);
  },
  date(value) {
    return new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  },
  dateShort(value) {
    return new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  },
  weekday(value) {
    const d = new Date(value);
    const diff = Math.round((startOfDay(d) - startOfDay(new Date())) / DAY);
    if (diff === 0) return `aujourd'hui à ${fmt.time(d)}`;
    if (diff === 1) return `demain à ${fmt.time(d)}`;
    return `${d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" })} à ${fmt.time(d)}`;
  },
  dur(minutes) {
    const m = Math.max(0, Math.round(minutes));
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h} h ${pad(r)}` : `${h} h`;
  },
  /* « ce midi », « hier soir », « mardi 2 déc. midi » pour un repas ; sinon « hier à 14:32 ». */
  when(value, slot = null) {
    const d = new Date(value);
    const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / DAY);
    const sl = slot && MEAL_SLOTS[slot];
    if (sl && diff === 0) return sl.today;
    if (sl && diff === 1) return sl.yesterday;
    if (sl) return `${fmt.day(d).toLowerCase()} ${sl.label.toLowerCase()}`;
    return `${fmt.day(d).toLowerCase()} à ${fmt.time(d)}`;
  },
  ago(value, now = Date.now()) {
    const ms = now - new Date(value).getTime();
    if (ms < MIN) return "à l'instant";
    if (ms < DAY) return `il y a ${fmt.dur(ms / MIN)}`;
    const days = Math.floor(ms / DAY);
    return days === 1 ? "hier" : `il y a ${days} j`;
  },
  num(value, digits = 1) {
    if (value === null || value === undefined || value === "") return "—";
    return Number(value).toLocaleString("fr-FR", { maximumFractionDigits: digits });
  },
  ml(value) {
    return value === null || value === undefined ? "—" : `${Math.round(value)} ml`;
  },
  age(age) {
    if (!age) return "";
    if (age.months < 1) return `${age.weeks} sem. ${age.days % 7} j`;
    return age.rem_days ? `${age.months} mois ${age.rem_days} j` : `${age.months} mois`;
  },
};

function toLocalInput(value) {
  const d = value ? new Date(value) : new Date();
  return `${dayKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(value) {
  if (!value) return new Date().toISOString();
  return new Date(value).toISOString();
}

function initials(name) {
  return String(name || "?")
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function tint(color, pct = 14) {
  return `color-mix(in srgb, ${color} ${pct}%, transparent)`;
}

/* Accès aux données : un client partagé par carnet (panneau + cartes). */
class CarnetClient {
  static _clients = new Map();

  static get(hass, entryId) {
    let client = CarnetClient._clients.get(entryId);
    if (!client) {
      client = new CarnetClient(hass, entryId);
      CarnetClient._clients.set(entryId, client);
    }
    client.hass = hass;
    return client;
  }

  static async babies(hass) {
    if (!CarnetClient._babies) CarnetClient._babies = hass.callWS({ type: "carnet_bebe/babies" });
    try {
      return await CarnetClient._babies;
    } catch (err) {
      CarnetClient._babies = null;
      throw err;
    }
  }

  constructor(hass, entryId) {
    this.hass = hass;
    this.entryId = entryId;
    this.data = null;
    this.error = null;
    this._listeners = new Set();
    this._unsub = null;
    this._loading = null;
    this._reloadTimer = null;
    this.older = [];
  }

  ws(type, payload = {}) {
    return this.hass.callWS({ type: `carnet_bebe/${type}`, entry_id: this.entryId, ...payload });
  }

  on(listener) {
    this._listeners.add(listener);
    this._subscribe();
    if (this.data) listener(this.data, null);
    else this.load();
    return () => {
      this._listeners.delete(listener);
      if (!this._listeners.size) this._unsubscribe();
    };
  }

  _emit(change) {
    for (const listener of this._listeners) {
      try {
        listener(this.data, change);
      } catch (err) {
        console.error("carnet-bebe", err);
      }
    }
  }

  async load() {
    if (this._loading) return this._loading;
    this._loading = (async () => {
      try {
        this.data = await this.ws("data", { days: 45 });
        this._index();
        this.error = null;
      } catch (err) {
        this.error = err;
        console.error("carnet-bebe: chargement impossible", err);
      } finally {
        this._loading = null;
      }
      this._emit(null);
      return this.data;
    })();
    return this._loading;
  }

  _index() {
    const d = this.data;
    d.byId = new Map(d.entries.map((e) => [e.id, e]));
    d.foodList = Object.values(d.catalog).sort((a, b) => a.order - b.order);
  }

  async _subscribe() {
    if (this._unsub || this._subscribing) return;
    this._subscribing = true;
    try {
      this._unsub = await this.hass.connection.subscribeMessage(
        (ev) => {
          if (this.data && ev.revision === this.data.revision) return;
          clearTimeout(this._reloadTimer);
          this._reloadTimer = setTimeout(async () => {
            await this.load();
            this._emit(ev);
          }, 250);
        },
        { type: "carnet_bebe/subscribe", entry_id: this.entryId },
      );
    } catch (err) {
      console.error("carnet-bebe: abonnement impossible", err);
    } finally {
      this._subscribing = false;
    }
  }

  _unsubscribe() {
    if (this._unsub) {
      this._unsub();
      this._unsub = null;
    }
  }

  async _mutate(promise) {
    const result = await promise;
    await this.load();
    return result;
  }

  saveEntry(entry) {
    return this._mutate(this.ws("entry/save", { entry }));
  }

  deleteEntry(id) {
    return this._mutate(this.ws("entry/delete", { item_id: id }));
  }

  saveFood(food) {
    return this._mutate(this.ws("food/save", { food }));
  }

  deleteFood(id) {
    return this._mutate(this.ws("food/delete", { food: id }));
  }

  override(food, status, note) {
    return this._mutate(this.ws("food/override", { food, status, note }));
  }

  saveSettings(settings) {
    return this._mutate(this.ws("settings", { settings }));
  }

  entries(params) {
    return this.ws("entries", params);
  }

  exportData() {
    return this.ws("export");
  }

  importData(data) {
    return this._mutate(this.ws("import", { data }));
  }

  /* Veille des rappels */
  saveBrand(marque) {
    return this._mutate(this.ws("rappels/marque", { marque }));
  }

  deleteBrand(id) {
    return this._mutate(this.ws("rappels/marque/delete", { item_id: id }));
  }

  saveProduct(produit) {
    return this._mutate(this.ws("rappels/produit", { produit }));
  }

  deleteProduct(id) {
    return this._mutate(this.ws("rappels/produit/delete", { item_id: id }));
  }

  recallStatus(fiches, statut) {
    return this._mutate(this.ws("rappels/statut", { fiches, statut }));
  }

  recallCheck() {
    return this._mutate(this.ws("rappels/verifier"));
  }

  productInfo(gtin) {
    return this.ws("rappels/produit_info", { gtin });
  }
}

/* Petites aides de lecture des données. */
function foodName(data, id) {
  return data.catalog[id]?.name || id;
}

function foodEmoji(data, id) {
  return data.catalog[id]?.emoji || "🍽️";
}

function entryTitle(data, e) {
  switch (e.type) {
    case "biberon": {
      const pending = e.consumed === null || e.consumed === undefined;
      const dose = e.dose ? `${e.dose} ${doseUnit(data.settings)} · ` : "";
      if (pending && e.unknown) return `Biberon ${dose}quantité bue inconnue`;
      if (!e.prepared && pending) return "Biberon · quantité à indiquer";
      if (pending) return `Biberon ${dose}${e.prepared} ml · à compléter`;
      if (e.prepared && e.prepared !== e.consumed) return `Biberon ${e.consumed} ml bus sur ${e.prepared}`;
      return `Biberon ${e.consumed} ml`;
    }
    case "repas":
      // « 🥔 Pomme de terre + 🥕 Carotte · ½ pot », « 🍎 Pomme · morceaux »
      return mealGroups(e.items)
        .map((g) => {
          const names = g.map((i) => `${foodEmoji(data, i.food)} ${foodName(data, i.food)}`).join(" + ");
          const head = g[0];
          const extra = [
            head.form && FOOD_FORMS[head.form] ? FOOD_FORMS[head.form].toLowerCase() : "",
            head.unit === "pot" && head.qty ? `${fmtPot(head.qty)} pot` : "",
          ].filter(Boolean);
          return extra.length ? `${names} · ${extra.join(" · ")}` : names;
        })
        .join(", ");
    case "reaction":
      return `Réaction ${SEVERITY[e.severity] ? SEVERITY[e.severity].toLowerCase() : ""}${
        e.foods?.length ? ` · ${e.foods.map((f) => foodName(data, f)).join(", ")}` : ""
      }`;
    case "couche":
      return DIAPER[e.kind] || "Couche";
    case "sommeil":
      if (!e.end) return "Sommeil en cours";
      return `Sommeil · ${fmt.dur((new Date(e.end) - new Date(e.ts)) / MIN)}`;
    case "soin":
      if (e.kind === "vitamine_d") return "Vitamine D";
      return `${e.name || CARE[e.kind] || "Soin"}${e.dose ? ` · ${e.dose}` : ""}`;
    case "mesure":
      return [
        e.weight ? `${fmt.num(e.weight, 3)} kg` : "",
        e.length ? `${fmt.num(e.length)} cm` : "",
        e.head ? `PC ${fmt.num(e.head)} cm` : "",
      ]
        .filter(Boolean)
        .join(" · ");
    case "temperature":
      return `${fmt.num(e.temp)} °C${e.temp >= 38 ? " · fièvre" : ""}`;
    case "note":
      return e.note || (e.milestone ? "Grande première" : "Note");
    default:
      return e.type;
  }
}

function entryDetail(data, e) {
  const parts = [];
  if (e.type === "biberon") {
    if (e.dose && e.consumed !== null && e.consumed !== undefined) parts.push(`réglage ${e.dose} ${doseUnit(data.settings)}`);
    if (e.milk) parts.push(e.milk);
    if (e.place) parts.push(e.place);
    if (e.auto) parts.push("détecté");
  }
  if (e.type === "repas") {
    const first = (data.summary.foods && e.items) || [];
    const news = first.filter((i) => data.summary.foods[i.food]?.first === e.ts).map((i) => foodName(data, i.food));
    if (news.length) parts.push(`★ nouveau : ${news.join(", ")}`);
    const accepts = mealGroups(e.items)
      .map((g) => g[0])
      .filter((i) => i.accept && ACCEPT[i.accept])
      .map((i) => ACCEPT[i.accept].emoji);
    if (accepts.length) parts.push(accepts.join(""));
  }
  if (e.type === "reaction" && e.symptoms?.length) parts.push(e.symptoms.map((s) => SYMPTOMS[s] || s).join(", "));
  if (e.type === "couche" && e.aspect && e.kind !== "pipi") parts.push(STOOL[e.aspect]);
  if (e.type === "couche" && e.flags?.length) parts.push(e.flags.map((f) => STOOL_FLAGS[f]).join(", "));
  if (e.type === "sommeil" && e.end) parts.push(`${fmt.time(e.ts)} → ${fmt.time(e.end)}`);
  if (e.note && e.type !== "note") parts.push(e.note);
  return parts.join(" · ");
}

/* Feuille de style commune (panneau, carte, fenêtres). */
const BASE_CSS = `
  :host {
    /* Verre : cartes en dégradé bleu, bord blanc à 9 %, reflet en haut, flou. */
    --g-card: linear-gradient(160deg, rgba(58,86,140,.55) 0%, rgba(18,28,58,.78) 100%);
    --g-shadow: 0 12px 28px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.10);
    --g-border: 1px solid rgba(255,255,255,.09);
    --g-inner: rgba(8,14,30,.38);
    --g-bubble: rgba(8,14,30,.5);
    --cb-bg: #0f1d3d;
    --cb-card: rgba(255,255,255,.10);
    --cb-text: #ffffff;
    --cb-muted: rgba(255,255,255,.68);
    --cb-line: rgba(255,255,255,.10);
    --cb-accent: #64b5f6;
    --cb-chip: rgba(255,255,255,.08);
    --cb-radius: 28px;
    font-family: var(--ha-font-family-body, Roboto, -apple-system, system-ui, "Segoe UI", sans-serif);
    color: var(--cb-text);
    color-scheme: dark;
    -webkit-tap-highlight-color: transparent;
  }
  * { box-sizing: border-box; }
  button { font: inherit; color: inherit; cursor: pointer; border: 0; background: none; padding: 0; }
  button:focus-visible { outline: 2px solid var(--cb-accent); outline-offset: 2px; }
  input, textarea, select { font: inherit; color: var(--cb-text); }
  .muted { color: var(--cb-muted); }
  .small { font-size: 13px; }
  .tiny { font-size: 12px; }
  .row { display: flex; align-items: center; gap: 8px; }
  .grow { flex: 1; min-width: 0; }
  .wrap { flex-wrap: wrap; }
  .card {
    background: var(--g-card); border: var(--g-border); box-shadow: var(--g-shadow);
    border-radius: var(--cb-radius); padding: 16px;
    backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
  }
  .card h3 { margin: 0 0 12px; font-size: 17px; font-weight: 700; display: flex; align-items: center; gap: 12px; }
  .card h3 .right { margin-left: auto; font-weight: 600; font-size: 13px; }
  .sub { font-size: 13px; font-weight: 700; letter-spacing: .3px; color: rgba(255,255,255,.72); text-transform: uppercase; margin: 4px 0 10px; }
  .bubble {
    display: inline-grid; place-items: center; flex: none; border-radius: 50%;
    background: var(--g-bubble); border: 1px solid rgba(255,255,255,.10);
  }
  .pill {
    display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; white-space: nowrap;
    background: rgba(8,14,30,.5); border: 1px solid rgba(255,255,255,.12); font-size: 14px; font-weight: 700;
  }
  .chip {
    display: inline-flex; align-items: center; gap: 6px;
    min-height: 38px; padding: 6px 14px; border-radius: 999px;
    background: rgba(8,14,30,.42); border: 1px solid rgba(255,255,255,.12); font-size: 14px; font-weight: 600; white-space: nowrap;
  }
  .chip.on { background: var(--chip-color, var(--cb-accent)); border-color: transparent; color: #0b1530; }
  .chip.outline { background: transparent; border: 1px dashed rgba(255,255,255,.25); }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    min-height: 46px; padding: 10px 18px; border-radius: 16px;
    background: rgba(255,255,255,.10); border: 1px solid rgba(255,255,255,.12); font-weight: 700; font-size: 15px;
  }
  .btn.primary { background: linear-gradient(160deg, #5aa9f5, #3d7fd6); border-color: rgba(255,255,255,.18); color: #fff; box-shadow: 0 6px 18px rgba(66,133,244,.35); }
  .btn.danger { color: #ff8a80; }
  .btn.block { width: 100%; }
  .badge {
    display: inline-flex; align-items: center; gap: 4px; padding: 3px 9px;
    border-radius: 999px; font-size: 12px; font-weight: 700;
    background: var(--b-bg, rgba(255,255,255,.10)); color: var(--b-fg, var(--cb-text));
  }
  .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; flex: none; }
  .who {
    width: 26px; height: 26px; border-radius: 50%; display: inline-grid; place-items: center;
    font-size: 10px; font-weight: 800; background: rgba(8,14,30,.5); border: 1px solid rgba(255,255,255,.12); color: var(--cb-muted); flex: none;
  }
  .empty { text-align: center; padding: 22px 12px; color: var(--cb-muted); font-size: 14px; }
  .alert {
    border-radius: 18px; padding: 12px 14px; font-size: 14px; line-height: 1.45;
    background: var(--a-bg, rgba(255,202,40,.12)); border: 1px solid var(--a-line, rgba(255,202,40,.40));
  }
  .alert.red { --a-bg: rgba(255,112,67,.14); --a-line: rgba(255,112,67,.50); }
  .alert.blue { --a-bg: rgba(100,170,255,.14); --a-line: rgba(100,170,255,.45); }
  .alert.green { --a-bg: rgba(102,187,106,.13); --a-line: rgba(102,187,106,.42); }
  .alert b { font-weight: 700; }
  .list-item {
    display: flex; align-items: center; gap: 12px; padding: 10px 2px; width: 100%; text-align: left;
    border-bottom: 1px solid var(--cb-line);
  }
  .list-item:last-child { border-bottom: 0; }
  .t { font-size: 15px; font-weight: 600; line-height: 1.25; }
  .s { font-size: 13px; color: var(--cb-muted); line-height: 1.3; margin-top: 2px; }
  .ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .time { font-variant-numeric: tabular-nums; color: var(--cb-muted); font-size: 13px; flex: none; }
`;

/* ===== sheet.js ===== */
/* Fenêtres (feuilles) et messages, posés sur <body> pour échapper aux conteneurs de HA. */

const SHEET_CSS = `
  ${BASE_CSS}
  .backdrop {
    position: fixed; inset: 0; background: rgba(2,6,18,.55); z-index: 1000;
    opacity: 0; transition: opacity .18s ease; backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px);
  }
  .sheet {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 1001;
    max-height: 92vh; max-height: 92dvh; display: flex; flex-direction: column;
    background: linear-gradient(170deg, #22386a 0%, #14244a 40%, #0c1630 100%); color: #fff;
    border: 1px solid rgba(255,255,255,.10); border-bottom: 0; border-radius: 28px 28px 0 0;
    box-shadow: 0 -10px 40px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.12);
    transform: translateY(100%); transition: transform .22s cubic-bezier(.2,.8,.2,1);
  }
  .open .backdrop { opacity: 1; }
  .open .sheet { transform: none; }
  @media (min-width: 700px) {
    .sheet {
      left: 50%; right: auto; bottom: auto; top: 50%; width: min(600px, 94vw); max-height: 88vh;
      border-radius: 28px; border-bottom: 1px solid rgba(255,255,255,.10); transform: translate(-50%, -46%); opacity: 0;
      transition: transform .2s ease, opacity .2s ease;
    }
    .open .sheet { transform: translate(-50%, -50%); opacity: 1; }
  }
  .head { position: relative; display: flex; align-items: center; gap: 10px; padding: 16px 16px 12px; border-bottom: 1px solid rgba(255,255,255,.08); }
  .head .grip { position: absolute; top: 7px; left: 50%; width: 40px; height: 5px; margin-left: -20px; border-radius: 3px; background: rgba(255,255,255,.22); }
  .head h2 { margin: 0; font-size: 19px; font-weight: 800; flex: 1; display: flex; align-items: center; gap: 12px; }
  .x { width: 38px; height: 38px; border-radius: 50%; background: rgba(8,14,30,.5); border: 1px solid rgba(255,255,255,.12); font-size: 17px; display: grid; place-items: center; }
  .body { overflow-y: auto; overscroll-behavior: contain; padding: 16px 16px 22px; -webkit-overflow-scrolling: touch; }
  .foot {
    display: flex; gap: 10px; padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
    border-top: 1px solid rgba(255,255,255,.08); background: rgba(8,14,30,.35);
  }
  .foot .btn { flex: 1; }
  .foot .btn.danger { flex: 0 0 auto; }
  .btn.danger-solid { background: linear-gradient(160deg, #ef5350, #c62828); border-color: rgba(255,255,255,.18); color: #fff; }
  .field { margin-bottom: 18px; }
  .field > label, .label { display: block; font-size: 12.5px; font-weight: 700; color: rgba(255,255,255,.72); margin: 0 0 8px; text-transform: uppercase; letter-spacing: .5px; }
  .input, input[type=text], input[type=number], input[type=datetime-local], input[type=date], input[type=search], textarea, select {
    width: 100%; min-height: 46px; padding: 10px 12px; border-radius: 14px; font-size: 16px; color: #fff;
    border: 1px solid rgba(255,255,255,.14); background: rgba(8,14,30,.5); outline: none;
  }
  input::placeholder, textarea::placeholder { color: rgba(255,255,255,.4); }
  input:focus, textarea:focus { border-color: rgba(100,170,255,.7); box-shadow: 0 0 0 3px rgba(100,170,255,.18); }
  textarea { min-height: 70px; resize: vertical; }
  .stepper { display: flex; align-items: center; gap: 8px; }
  .stepper button { width: 50px; height: 50px; border-radius: 16px; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.12); font-size: 22px; font-weight: 700; flex: none; }
  .stepper input { text-align: center; font-size: 22px; font-weight: 800; font-variant-numeric: tabular-nums; }
  .stepper .unit { color: var(--cb-muted); font-weight: 700; flex: none; }
  .seg { display: flex; background: rgba(8,14,30,.45); border: 1px solid rgba(255,255,255,.10); border-radius: 16px; padding: 4px; gap: 4px; }
  .seg button { flex: 1; min-height: 40px; border-radius: 12px; font-weight: 700; font-size: 14px; color: var(--cb-muted); }
  .seg button.on { background: rgba(100,170,255,.22); color: #fff; box-shadow: inset 0 0 0 1px rgba(100,170,255,.45); }
  .seg-days { position: relative; }
  .seg-days button { display: inline-flex; align-items: center; justify-content: center; gap: 4px; padding: 0 4px; font-size: 13.5px; white-space: nowrap; min-width: 0; }
  .seg-days .seg-other { position: relative; flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 4px;
    min-height: 40px; border-radius: 12px; font-weight: 700; font-size: 13.5px; color: var(--cb-muted); white-space: nowrap; overflow: hidden; }
  .seg-days .seg-other.on { background: rgba(100,170,255,.22); color: #fff; box-shadow: inset 0 0 0 1px rgba(100,170,255,.45); }
  /* vrai champ date, transparent, posé sur la case : le toucher de l'utilisateur ouvre le calendrier d'iOS */
  .seg-days .date-native { position: absolute; inset: 0; width: 100%; height: 100%; min-height: 0; margin: 0; padding: 0; border: 0;
    opacity: 0.011; font-size: 16px; background: transparent; color: transparent; -webkit-appearance: none; appearance: none; cursor: pointer; z-index: 1; }
  .sel { display: grid; gap: 10px; margin-bottom: 14px; }
  .sel-item { background: rgba(8,14,30,.4); border-radius: 18px; padding: 10px 12px; border: 1px solid rgba(255,255,255,.10); }
  .sel-item .top { display: flex; align-items: center; gap: 8px; }
  .sel-item .name { flex: 1; font-weight: 700; }
  .sel-item .ctrl { display: flex; align-items: center; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
  .sel-item .top + .top { margin-top: 6px; }
  .sel-item .plus { width: 14px; text-align: center; font-weight: 800; opacity: .6; }
  .sel-item .pot-label { font-size: 12px; font-weight: 700; color: #ffcc80; margin: 0 0 6px; }
  .sel-item .pot-links { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 8px; font-size: 13.5px; font-weight: 700; }
  .sel-item .pot-links button { color: #90caf9; padding: 4px 0; text-align: left; }
  .mini { min-width: 38px; height: 38px; border-radius: 12px; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.10); font-weight: 800; padding: 0 8px; }
  .mini.on { background: rgba(100,170,255,.35); border-color: rgba(100,170,255,.6); }
  .qty { min-width: 44px; text-align: center; font-weight: 800; font-variant-numeric: tabular-nums; }
  .cat { margin-top: 8px; }
  .cat-head { display: flex; align-items: center; gap: 8px; width: 100%; padding: 10px 2px; font-weight: 700; border-bottom: 1px solid rgba(255,255,255,.08); }
  .cat-head .n { margin-left: auto; font-weight: 600; font-size: 13px; color: var(--cb-muted); }
  .cat-body { padding: 10px 0 4px; }
  .food-chip { --chip-color: #90caf9; }
  .food-chip .dot { width: 8px; height: 8px; }
  .hint { font-size: 13px; color: var(--cb-muted); margin-top: 6px; line-height: 1.4; }
  .kv { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; font-size: 14px; }
  .kv dt { color: var(--cb-muted); }
  .kv dd { margin: 0; font-weight: 700; }
  .stack { display: grid; gap: 12px; }
  .switch { display: flex; align-items: center; gap: 12px; min-height: 44px; }
  .switch input { width: 22px; height: 22px; accent-color: #64b5f6; }
`;

class CarnetSheet extends HTMLElement {
  static open(form) {
    const el = document.createElement("carnet-bebe-sheet");
    document.body.appendChild(el);
    el.show(form);
    return el;
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._onKey = (ev) => {
      if (ev.key === "Escape") this.close();
    };
  }

  show(form) {
    this.form = form;
    form.sheet = this;
    this.shadowRoot.innerHTML = `
      <style>${SHEET_CSS}</style>
      <div class="wrapper">
        <div class="backdrop" data-act="close"></div>
        <div class="sheet" role="dialog" aria-modal="true">
          <div class="head"><span class="grip"></span><h2></h2><button class="x" data-act="close" aria-label="Fermer">✕</button></div>
          <div class="body"></div>
          <div class="foot"></div>
        </div>
      </div>`;
    const root = this.shadowRoot;
    root.addEventListener("click", (ev) => this._click(ev));
    root.addEventListener("input", (ev) => this._input(ev));
    root.addEventListener("change", (ev) => this._input(ev, true));
    document.addEventListener("keydown", this._onKey);
    this.render();
    requestAnimationFrame(() => requestAnimationFrame(() => root.querySelector(".wrapper").classList.add("open")));
  }

  render() {
    const root = this.shadowRoot;
    const body = root.querySelector(".body");
    const scroll = body.scrollTop;
    root.querySelector("h2").innerHTML = this.form.title();
    body.innerHTML = this.form.body();
    root.querySelector(".foot").innerHTML = this.form.footer();
    root.querySelector(".foot").style.display = this.form.footer() ? "" : "none";
    body.scrollTop = scroll;
    if (this.form.afterRender) this.form.afterRender(root);
  }

  renderPart(name) {
    const el = this.shadowRoot.querySelector(`[data-part="${name}"]`);
    if (el && this.form.part) el.innerHTML = this.form.part(name);
    else this.render();
  }

  async _click(ev) {
    const el = ev.target.closest("[data-act]");
    if (!el || !this.shadowRoot.contains(el)) return;
    const act = el.dataset.act;
    if (act === "close") {
      this.close();
      return;
    }
    if (act === "save") {
      await this._run(() => this.form.save());
      return;
    }
    if (act === "delete") {
      await this._run(() => this.form.remove());
      return;
    }
    const result = await this.form.handle(act, el, ev);
    if (result === true) this.render();
    else if (typeof result === "string") this.renderPart(result);
  }

  _input(ev, committed = false) {
    const el = ev.target;
    if (!el.dataset || !el.dataset.f) return;
    const value = el.type === "checkbox" ? el.checked : el.value;
    const result = this.form.input(el.dataset.f, value, el, committed);
    if (result === true) this.render();
    else if (typeof result === "string") this.renderPart(result);
  }

  async _run(fn) {
    if (this._busy) return;
    this._busy = true;
    const buttons = this.shadowRoot.querySelectorAll(".foot .btn");
    buttons.forEach((b) => (b.disabled = true));
    try {
      const done = await fn();
      if (done !== false) this.close();
    } catch (err) {
      toast(`Erreur : ${err.message || err}`);
      console.error(err);
    } finally {
      this._busy = false;
      buttons.forEach((b) => (b.disabled = false));
    }
  }

  close() {
    document.removeEventListener("keydown", this._onKey);
    const wrapper = this.shadowRoot.querySelector(".wrapper");
    if (!wrapper) {
      this.remove();
      return;
    }
    wrapper.classList.remove("open");
    setTimeout(() => this.remove(), 230);
    if (this.form?.onClose) this.form.onClose();
  }
}

if (!customElements.get("carnet-bebe-sheet")) customElements.define("carnet-bebe-sheet", CarnetSheet);

/* Message bref en bas de l'écran, avec une action facultative (« Annuler »). */
let toastHost;
function toast(message, action) {
  if (!toastHost || !toastHost.isConnected) {
    toastHost = document.createElement("div");
    toastHost.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:1100;pointer-events:none;";
    toastHost.attachShadow({ mode: "open" }).innerHTML = `<style>
      .t { margin: 0 auto calc(88px + env(safe-area-inset-bottom)); width: fit-content; max-width: calc(100vw - 32px);
        display: flex; align-items: center; gap: 14px; padding: 12px 16px; border-radius: 14px;
        background: linear-gradient(160deg, rgba(40,62,110,.96), rgba(12,20,44,.98)); color: #fff; border: 1px solid rgba(255,255,255,.12); font: 15px/1.3 -apple-system, system-ui, Roboto, sans-serif;
        box-shadow: 0 6px 24px rgba(0,0,0,.3); pointer-events: auto; animation: in .2s ease; }
      button { font: inherit; font-weight: 700; color: #90caf9; background: none; border: 0; padding: 4px; cursor: pointer; }
      @keyframes in { from { transform: translateY(20px); opacity: 0; } }
    </style><div class="slot"></div>`;
    document.body.appendChild(toastHost);
  }
  const slot = toastHost.shadowRoot.querySelector(".slot");
  slot.innerHTML = `<div class="t"><span>${esc(message)}</span>${action ? `<button>${esc(action.label)}</button>` : ""}</div>`;
  if (action) {
    slot.querySelector("button").onclick = () => {
      slot.innerHTML = "";
      action.run();
    };
  }
  clearTimeout(toastHost._timer);
  toastHost._timer = setTimeout(() => (slot.innerHTML = ""), action ? 6000 : 3000);
}

/* Champs réutilisés par les formulaires. */
const ui = {
  time(value, label = "Heure", field = "ts") {
    return `<div class="field"><label>${label}</label>
      <input type="datetime-local" data-f="${field}" value="${esc(toLocalInput(value))}">
      <div class="chips" style="margin-top:8px">
        <button class="chip" data-act="shift" data-field="${field}" data-v="0">Maintenant</button>
        <button class="chip" data-act="shift" data-field="${field}" data-v="-15">−15 min</button>
        <button class="chip" data-act="shift" data-field="${field}" data-v="-30">−30 min</button>
        <button class="chip" data-act="shift" data-field="${field}" data-v="-60">−1 h</button>
      </div></div>`;
  },
  /* Jour sans heure : Aujourd'hui / Hier / avant-hier / Autre. « Autre » est un vrai champ date transparent posé
     sur le bouton (iOS n'ouvre pas le calendrier par programme). Géré par BaseForm (act « day », champ date). */
  days(day, min) {
    const now = new Date();
    const days = [0, 1, 2].map((i) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
    const labels = ["Aujourd'hui", "Hier", fmt.dateShort(`${days[2]}T12:00:00`)];
    const other = !days.includes(day);
    return `<div class="seg seg-days">${days
      .map((k, i) => `<button class="${day === k ? "on" : ""}" data-act="day" data-v="${k}">${labels[i]}</button>`)
      .join("")}<span class="seg-other ${other ? "on" : ""}">${icon("mdi:calendar-month-outline", other ? "#fff" : "#90caf9", 17)} ${
      other ? fmt.dateShort(`${day}T12:00:00`) : "Autre"
    }
        <input type="date" class="date-native" data-f="day" data-act="date-native" value="${day}" max="${days[0]}" min="${esc(min || "")}" aria-label="Autre date"></span></div>`;
  },
  stepper(field, value, unit, step = 10) {
    return `<div class="stepper">
      <button data-act="step" data-field="${field}" data-v="${-step}" aria-label="moins">−</button>
      <input type="number" inputmode="numeric" data-f="${field}" value="${value ?? ""}">
      <span class="unit">${unit}</span>
      <button data-act="step" data-field="${field}" data-v="${step}" aria-label="plus">+</button></div>`;
  },
  chips(field, options, selected, { multi = false, color } = {}) {
    return `<div class="chips">${Object.entries(options)
      .map(([key, label]) => {
        const on = multi ? (selected || []).includes(key) : selected === key;
        return `<button class="chip ${on ? "on" : ""}" ${color ? `style="--chip-color:${color}"` : ""}
          data-act="${multi ? "toggle" : "pick"}" data-field="${field}" data-v="${esc(key)}">${esc(label)}</button>`;
      })
      .join("")}</div>`;
  },
  note(value, label = "Note") {
    return `<div class="field"><label>${label}</label><textarea data-f="note" placeholder="Facultatif">${esc(value || "")}</textarea></div>`;
  },
  foot(isEdit, label = "Enregistrer", confirming = false) {
    if (confirming) {
      return `<button class="btn" data-act="cancel-delete">Annuler</button>
        <button class="btn danger-solid" data-act="delete">Confirmer la suppression</button>`;
    }
    return `${isEdit ? `<button class="btn danger" data-act="delete">Supprimer</button>` : ""}
      <button class="btn primary" data-act="save">${label}</button>`;
  },
};

function num(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = parseFloat(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/* ===== charts.js ===== */
/* Graphiques SVG (sans bibliothèque). */

const CHART_TEXT = "fill:var(--cb-muted);font-size:10px;font-family:inherit";

/* Barres empilées par jour : bu (plein), reste (clair), à compléter (gris). */
function bottleBars(series, { height = 190 } = {}) {
  const n = series.length;
  const W = 340;
  const H = height;
  const top = 18;
  const bottom = 22;
  const left = 6;
  const right = 6;
  const max = Math.max(200, ...series.map((r) => r.consumed + (r.leftover || 0)));
  const scale = (v) => ((H - top - bottom) * v) / max;
  const bw = (W - left - right) / n;
  const gap = Math.min(6, bw * 0.25);
  const past = series.slice(0, -1).filter((r) => r.bottles && !r.pending);
  const avg = past.length ? past.reduce((a, r) => a + r.consumed, 0) / past.length : null;
  let bars = "";
  series.forEach((r, i) => {
    const x = left + i * bw + gap / 2;
    const w = bw - gap;
    const base = H - bottom;
    const c = scale(r.consumed);
    const leftover = scale(r.leftover || 0);
    const d = new Date(`${r.date}T12:00:00`);
    const isToday = i === n - 1;
    bars += `<rect x="${x}" y="${base - c - leftover}" width="${w}" height="${leftover}" rx="3" fill="${tint(TYPES.biberon.color, 28)}"/>`;
    bars += `<rect x="${x}" y="${base - c}" width="${w}" height="${c}" rx="3" fill="${TYPES.biberon.color}" ${isToday ? 'fill-opacity=".65"' : ""}/>`;
    if (r.pending) {
      // biberons non remplis : barre en pointillés jusqu'au total connu + « ? »
      bars += `<rect x="${x + 1}" y="${base - Math.max(c + leftover, 18)}" width="${w - 2}" height="${Math.max(c + leftover, 18)}" rx="3" fill="none" stroke="${TYPES.biberon.color}" stroke-opacity=".6" stroke-dasharray="3 3"/>`;
    }
    if (n <= 14 && (r.consumed || r.pending)) {
      const label = `${r.consumed || ""}${r.pending ? `${r.consumed ? " " : ""}?` : ""}`;
      bars += `<text x="${x + w / 2}" y="${base - Math.max(c + leftover, r.pending ? 18 : 0) - 4}" text-anchor="middle" style="${CHART_TEXT};font-weight:600">${label}</text>`;
    }
    const every = n > 14 ? 5 : 1;
    if ((n - 1 - i) % every === 0) {
      const label = n > 14 ? `${d.getDate()}` : d.toLocaleDateString("fr-FR", { weekday: "narrow" }) + d.getDate();
      bars += `<text x="${x + w / 2}" y="${H - 6}" text-anchor="middle" style="${CHART_TEXT}${isToday ? ";font-weight:700" : ""}">${label}</text>`;
    }
  });
  const avgLine =
    avg !== null
      ? `<line x1="${left}" x2="${W - right}" y1="${H - bottom - scale(avg)}" y2="${H - bottom - scale(avg)}" stroke="var(--cb-text)" stroke-opacity=".45" stroke-dasharray="4 4"/>`
      : "";
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Lait bu par jour">${bars}${avgLine}</svg>`;
}

/* Rythme : une ligne par jour, de minuit à minuit. */
function rhythmChart(entries, days = 7) {
  const W = 340;
  const rowH = 26;
  const left = 34;
  const right = 6;
  const top = 16;
  const H = top + days * rowH + 4;
  const today = startOfDay(new Date());
  const x = (date, day) => left + ((date - day) / DAY) * (W - left - right);
  let out = "";
  for (let h = 0; h <= 24; h += 6) {
    const xx = left + (h / 24) * (W - left - right);
    out += `<line x1="${xx}" x2="${xx}" y1="${top - 4}" y2="${H}" stroke="var(--cb-line)"/>`;
    out += `<text x="${xx}" y="${top - 6}" text-anchor="middle" style="${CHART_TEXT}">${h}h</text>`;
  }
  for (let i = 0; i < days; i++) {
    const day = new Date(today.getTime() - i * DAY);
    const next = new Date(day.getTime() + DAY);
    const y = top + i * rowH + rowH / 2;
    out += `<text x="0" y="${y + 3}" style="${CHART_TEXT}">${day.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</text>`;
    for (const e of entries) {
      const t = new Date(e.ts);
      if (e.type === "sommeil") {
        const end = e.end ? new Date(e.end) : new Date();
        const a = Math.max(t, day);
        const b = Math.min(end, next);
        if (b > a) {
          out += `<rect x="${x(a, day)}" y="${y - 9}" width="${Math.max(2, x(b, day) - x(a, day))}" height="18" rx="4" fill="${tint(TYPES.sommeil.color, 30)}"/>`;
        }
        continue;
      }
      if (t < day || t >= next) continue;
      if (e.type === "biberon") {
        const r = 3 + Math.min(6, ((e.consumed ?? e.prepared ?? 120) / 240) * 5);
        out += `<circle cx="${x(t, day)}" cy="${y}" r="${r}" fill="${TYPES.biberon.color}" ${e.consumed === null ? 'fill-opacity=".35"' : ""}/>`;
      } else if (e.type === "repas") {
        out += `<rect x="${x(t, day) - 3.5}" y="${y - 3.5}" width="7" height="7" transform="rotate(45 ${x(t, day)} ${y})" fill="${TYPES.repas.color}"/>`;
      } else if (e.type === "reaction") {
        out += `<text x="${x(t, day)}" y="${y + 4}" text-anchor="middle" style="font-size:11px">⚠️</text>`;
      }
    }
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Rythme des 7 derniers jours">${out}</svg>`;
}

/* Bande de la journée en cours (0 h → 24 h). */
function dayStrip(entries) {
  const W = 340;
  const H = 34;
  const day = startOfDay(new Date());
  const x = (t) => (Math.min(Math.max(t - day, 0), DAY) / DAY) * W;
  let out = `<rect x="0" y="12" width="${W}" height="10" rx="5" fill="var(--cb-chip)"/>`;
  out += `<rect x="0" y="12" width="${x(Date.now())}" height="10" rx="5" fill="${tint("#94a3b8", 30)}"/>`;
  for (const e of entries) {
    const t = new Date(e.ts).getTime();
    if (e.type === "sommeil") {
      const end = e.end ? new Date(e.end).getTime() : Date.now();
      if (end < day.getTime()) continue;
      out += `<rect x="${x(t)}" y="12" width="${Math.max(3, x(end) - x(t))}" height="10" rx="5" fill="${TYPES.sommeil.color}" fill-opacity=".55"/>`;
      continue;
    }
    if (t < day.getTime()) continue;
    const meta = TYPES[e.type];
    out += `<circle cx="${x(t)}" cy="17" r="${e.type === "biberon" ? 7 : 5}" fill="${meta.color}" stroke="#14244a" stroke-width="2"/>`;
  }
  for (const h of [6, 12, 18]) out += `<text x="${(h / 24) * W}" y="${H}" text-anchor="middle" style="${CHART_TEXT}">${h}h</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Journée">${out}</svg>`;
}

/* Courbe de croissance avec les bandes OMS. */
function growthChart(curves, points, measure, ageMonths) {
  const W = 340;
  const H = 230;
  const L = 34;
  const R = 8;
  const T = 10;
  const B = 24;
  const lastPoint = points.length ? points[points.length - 1].months : 0;
  const xmax = Math.min(24, Math.max(6, Math.ceil(Math.max(ageMonths, lastPoint) + 2)));
  const ref = curves[measure].filter((p) => p.m <= xmax);
  const values = points.map((p) => p[measure]);
  const lo = Math.min(...ref.map((p) => p.p3), ...values);
  const hi = Math.max(...ref.map((p) => p.p97), ...values);
  const raw = (hi - lo) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const ystep = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw);
  const ymin = Math.floor(lo / ystep) * ystep;
  const ymax = Math.ceil(hi / ystep) * ystep;
  const X = (m) => L + (m / xmax) * (W - L - R);
  const Y = (v) => T + (1 - (v - ymin) / (ymax - ymin)) * (H - T - B);
  const band = (lo, hi) =>
    ref.map((p, i) => `${i ? "L" : "M"}${X(p.m).toFixed(1)},${Y(p[hi]).toFixed(1)}`).join("") +
    ref
      .slice()
      .reverse()
      .map((p) => `L${X(p.m).toFixed(1)},${Y(p[lo]).toFixed(1)}`)
      .join("") +
    "Z";
  const line = (key) => ref.map((p, i) => `${i ? "L" : "M"}${X(p.m).toFixed(1)},${Y(p[key]).toFixed(1)}`).join("");
  const color = TYPES.mesure.color;
  let out = "";
  for (let v = ymin; v <= ymax + 1e-9; v += ystep) {
    out += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--cb-line)"/>`;
    out += `<text x="${L - 4}" y="${Y(v) + 3}" text-anchor="end" style="${CHART_TEXT}">${fmt.num(v, 1)}</text>`;
  }
  const xstep = xmax > 12 ? 3 : xmax > 8 ? 2 : 1;
  for (let m = 0; m < xmax - xstep / 2; m += xstep) {
    out += `<text x="${X(m)}" y="${H - 8}" text-anchor="middle" style="${CHART_TEXT}">${m}</text>`;
  }
  out += `<text x="${W - R}" y="${H - 8}" text-anchor="end" style="${CHART_TEXT}">mois</text>`;
  out += `<path d="${band("p3", "p97")}" fill="${tint(color, 10)}"/>`;
  out += `<path d="${band("p15", "p85")}" fill="${tint(color, 16)}"/>`;
  out += `<path d="${line("p50")}" fill="none" stroke="${color}" stroke-opacity=".5" stroke-dasharray="4 3"/>`;
  out += `<line x1="${X(ageMonths)}" x2="${X(ageMonths)}" y1="${T}" y2="${H - B}" stroke="var(--cb-text)" stroke-opacity=".25"/>`;
  if (points.length) {
    out += `<path d="${points.map((p, i) => `${i ? "L" : "M"}${X(p.months).toFixed(1)},${Y(p[measure]).toFixed(1)}`).join("")}" fill="none" stroke="${color}" stroke-width="2.5"/>`;
    out += points.map((p) => `<circle cx="${X(p.months)}" cy="${Y(p[measure])}" r="4.5" fill="${color}" stroke="#14244a" stroke-width="2"/>`).join("");
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Courbe de croissance">${out}</svg>
    <div class="tiny muted" style="display:flex;gap:14px;flex-wrap:wrap;margin-top:4px">
      <span><span class="dot" style="background:${tint(color, 16)}"></span> P15–P85</span>
      <span><span class="dot" style="background:${tint(color, 10)}"></span> P3–P97</span>
      <span>– – médiane OMS</span></div>`;
}

/* ===== forms.js ===== */
/* Formulaires de saisie. */

class BaseForm {
  constructor(ctx, entry = null, defaults = {}) {
    this.ctx = ctx;
    this.entry = entry;
    this.isEdit = Boolean(entry && entry.id);
    this.s = { ts: new Date().toISOString(), note: "", ...defaults, ...(entry || {}) };
  }

  get data() {
    return this.ctx.client.data;
  }

  get settings() {
    return this.data.settings;
  }

  emoji() {
    return TYPES[this.type]?.emoji || "";
  }

  title() {
    const t = TYPES[this.type];
    return `${bubble(t.icon, t.color, 38, 21)}${this.isEdit ? "Modifier · " : ""}${t.label}`;
  }

  footer() {
    return ui.foot(this.isEdit, "Enregistrer", this.confirmDelete);
  }

  handle(act, el) {
    if (act === "cancel-delete") {
      this.confirmDelete = false;
      return true;
    }
    const field = el.dataset.field;
    const v = el.dataset.v;
    if (act === "day") {
      this.day = v;
      return true;
    }
    if (act === "date-native") {
      // Sur iPhone, le toucher sur le champ date (transparent) ouvre lui-même le calendrier.
      // Sur ordinateur, un clic sur un champ date ne l'ouvre pas : on le demande.
      if (!matchMedia("(pointer: coarse)").matches) {
        try {
          el.showPicker();
        } catch (err) {
          /* navigateur sans showPicker : le champ reste utilisable au clavier */
        }
      }
      return false;
    }
    if (act === "shift") {
      const minutes = Number(v);
      this.s[field] = new Date(minutes === 0 ? Date.now() : new Date(this.s[field] || Date.now()).getTime() + minutes * MIN).toISOString();
      if (minutes === 0) this.s[field] = new Date().toISOString();
      return true;
    }
    if (act === "step") {
      const current = num(this.s[field]) ?? 0;
      this.s[field] = Math.max(0, Math.round((current + Number(v)) * 10) / 10);
      this.changed?.(field);
      return true;
    }
    if (act === "pick") {
      this.s[field] = this.s[field] === v && this.unpickable?.includes(field) ? null : v;
      this.changed?.(field);
      return true;
    }
    if (act === "toggle") {
      const list = new Set(this.s[field] || []);
      list.has(v) ? list.delete(v) : list.add(v);
      this.s[field] = [...list];
      this.changed?.(field);
      return true;
    }
    return this.act ? this.act(act, el) : false;
  }

  input(field, value, el, committed) {
    if (el.type === "datetime-local") {
      if (value) this.s[field] = fromLocalInput(value);
      return committed && this.rerenderOnTime ? true : false;
    }
    if (field === "day") {
      // Choix du jour (ui.days). iOS n'envoie pas toujours « change » : on prend aussi « input ».
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "") || value === this.day) return false;
      this.day = value;
      return true;
    }
    if (el.type === "number") {
      this.s[field] = value === "" ? null : num(value);
      this.changed?.(field);
      return committed && this.rerenderOnNumber ? true : false;
    }
    this.s[field] = value;
    return this.onInput ? this.onInput(field, value, committed) : false;
  }

  payload() {
    return {};
  }

  async save() {
    const body = { ...this.payload(), ts: this.s.ts, note: (this.s.note || "").trim() || null };
    if (this.isEdit) body.id = this.entry.id;
    else body.type = this.type;
    const saved = await this.ctx.client.saveEntry(body);
    toast(this.isEdit ? "Modifié" : `${TYPES[this.type].emoji} ${TYPES[this.type].label} noté`);
    this.afterSave?.(saved);
    return true;
  }

  async remove() {
    if (!this.confirmDelete) {
      // 1er appui : le bouton devient « Confirmer la suppression » (pas de confirm(), bloqué par certaines apps)
      this.confirmDelete = true;
      this.sheet.render();
      return false;
    }
    const copy = { ...this.entry };
    await this.ctx.client.deleteEntry(this.entry.id);
    toast("Entrée supprimée", {
      label: "Annuler",
      run: () => {
        const { id, by, by_name, created, updated, updated_by, notified, ...rest } = copy;
        this.ctx.client.saveEntry(rest);
      },
    });
    return true;
  }
}

/* Réglage proposé : celui du dernier biberon des 48 h (réglable) ou le réglage habituel. */
function defaultBottle(data) {
  const st = data.settings;
  if (st.bottle_follow_last !== false) {
    const last = data.entries.find((e) => e.type === "biberon" && e.dose && new Date(e.ts) <= new Date());
    if (last && Date.now() - new Date(last.ts) <= 48 * HOUR) return last.dose;
  }
  return st.bottle_ml;
}

/* 🍼 Biberon : réglage de la machine (volume réel calculé), puis ce qui reste dans le biberon (ml). */
class BottleForm extends BaseForm {
  type = "biberon";
  rerenderOnNumber = true;
  constructor(ctx, entry, defaults = {}) {
    const st = ctx.client.data.settings;
    super(ctx, entry, {
      dose: entry ? null : defaultBottle(ctx.client.data),
      milk: (st.milks || [])[0] || null,
      place: (st.places || [])[0] || null,
      ...defaults,
    });
    this.load(entry);
    this.unpickable = ["milk", "place"];
  }

  /* Reste d'un biberon existant ; « Plus tard » s'il attend encore. */
  load(entry) {
    // Biberon saisi directement en ml (sans réglage) : volume gardé tant qu'aucun réglage n'est choisi.
    this.fixedMl = entry && entry.prepared && !entry.dose ? entry.prepared : null;
    const done = Boolean(entry) && entry.consumed !== null && entry.consumed !== undefined;
    this.later = Boolean(entry && entry.id) && !done;
    this.s.left = done && entry.prepared ? Math.max(entry.prepared - entry.consumed, 0) : 0;
  }

  get volume() {
    const dose = num(this.s.dose);
    return dose === null ? this.fixedMl : bottleVolume(this.settings, dose);
  }

  body() {
    const s = this.s;
    const st = this.settings;
    const unit = doseUnit(st);
    const presets = Object.fromEntries((st.bottle_presets || []).map((p) => [String(p), `${p} ${unit}`]));
    const dose = num(s.dose);
    const volume = this.volume;
    const left = num(s.left) ?? 0;
    const opt = (list) => Object.fromEntries((list || []).map((x) => [x, x]));
    const pending = this.isEdit
      ? []
      : this.data.summary.bottles.pending.map((id) => this.data.byId.get(id)).filter(Boolean);
    const hint = pending
      .map(
        (b) => `<div class="alert blue row" style="margin-bottom:14px"><span class="grow">🍼 Le biberon de <b>${fmt.time(b.ts)}</b>${
          b.prepared ? ` (${esc(bottleAmount(st, b))})` : ""
        } attend ${b.prepared ? "ce qu'il reste" : "son réglage"}.</span>
          <button class="btn" style="min-height:38px;padding:6px 12px" data-act="use-pending" data-id="${b.id}">Le compléter</button></div>`,
      )
      .join("");
    const rests = [0, ...LEFTOVERS].filter((r) => r === 0 || volume === null || r < volume);
    const volumeHint =
      volume === null
        ? "Choisissez le réglage."
        : dose === null
          ? `<b>${volume} ml</b> dans le biberon (volume saisi en ml).`
          : `≈ <b>${volume} ml</b> dans le biberon (réglage × ${fmt.num(st.volume_factor || 1, 2)}).`;
    let drunk = "";
    if (volume !== null) {
      drunk = left > volume ? "⚠️ Plus que le biberon ?" : left ? `Bu : <b>${volume - left} ml</b> sur ${volume} ml.` : `Bu : <b>${volume} ml</b>, biberon fini.`;
    }
    return `
      ${hint}
      ${ui.time(s.ts)}
      <div class="field"><label>Réglage de la machine</label>
        ${ui.chips("dose_preset", presets, dose === null ? "" : String(dose), { color: TYPES.biberon.color })}
        <div style="margin-top:8px">${ui.stepper("dose", s.dose, unit, 10)}</div>
        <div class="hint">${volumeHint}</div>
      </div>
      <div class="field"><label>Il en reste</label>
        <div class="chips" style="margin-bottom:10px">
          ${rests
            .map(
              (r) =>
                `<button class="chip ${!this.later && left === r ? "on" : ""}" style="--chip-color:${TYPES.biberon.color}" data-act="left" data-v="${r}">${r ? `${r} ml` : "Tout bu"}</button>`,
            )
            .join("")}
          <button class="chip ${this.later ? "on" : ""}" style="--chip-color:#64748b" data-act="left" data-v="later">Plus tard</button>
        </div>
        ${
          this.later
            ? `<div class="hint">Le biberon restera « à compléter » : il suffira d'appuyer sur ce qui reste depuis l'accueil${
                this.data.features.notify ? " ou de répondre à la notification" : ""
              }.</div>`
            : `${ui.stepper("left", s.left, "ml", 5)}<div class="hint">${drunk}</div>`
        }
      </div>
      ${(st.milks || []).length > 1 ? `<div class="field"><label>Lait</label>${ui.chips("milk", opt(st.milks), s.milk)}</div>` : ""}
      ${(st.places || []).length > 1 ? `<div class="field"><label>Lieu</label>${ui.chips("place", opt(st.places), s.place)}</div>` : ""}
      ${ui.note(s.note)}`;
  }

  act(act, el) {
    const v = el.dataset.v;
    if (act === "use-pending") {
      const entry = this.data.byId.get(el.dataset.id);
      if (!entry) return false;
      this.entry = entry;
      this.isEdit = true;
      this.s = { ...entry, note: entry.note || "", dose: entry.dose ?? (entry.prepared ? null : defaultBottle(this.data)) };
      this.load(entry);
      // Compléter = dire ce qui reste (tout bu par défaut).
      this.later = false;
      this.s.left = 0;
      return true;
    }
    if (act === "left") {
      this.later = v === "later";
      if (!this.later) this.s.left = Number(v);
      return true;
    }
    return false;
  }

  handle(act, el) {
    if (act === "pick" && el.dataset.field === "dose_preset") {
      this.s.dose = Number(el.dataset.v);
      return true;
    }
    return super.handle(act, el);
  }

  payload() {
    const dose = num(this.s.dose);
    const prepared = this.volume;
    if (!prepared) throw new Error("réglage de la machine manquant");
    const left = num(this.s.left) ?? 0;
    return {
      dose: dose === null ? null : Math.round(dose),
      prepared: Math.round(prepared),
      consumed: this.later ? null : Math.max(Math.round(prepared - left), 0),
      unknown: false,
      milk: this.s.milk || null,
      place: this.s.place || null,
    };
  }
}

/* Sélecteur d'aliments partagé (repas, réaction). */
class FoodPicker {
  constructor(form, { selected, onToggle, compact = false }) {
    this.form = form;
    this.selected = selected;
    this.onToggle = onToggle;
    this.compact = compact;
    this.search = "";
    this.open = new Set();
  }

  get data() {
    return this.form.data;
  }

  chip(food) {
    const stat = this.data.summary.foods[food.id] || { status: "jamais" };
    const on = this.selected().includes(food.id);
    const color = STATUS[stat.status]?.color || "#9ca3af";
    return `<button class="chip food-chip ${on ? "on" : ""}" data-act="food" data-v="${esc(food.id)}">
      <span>${esc(food.emoji)}</span>${esc(food.name)}${on ? "" : `<span class="dot" style="background:${color}"></span>`}</button>`;
  }

  recent() {
    const seen = [];
    const meals = this.data.entries.filter((e) => e.type === "repas");
    for (const meal of meals) {
      for (const item of meal.items || []) {
        if (!seen.includes(item.food) && this.data.catalog[item.food]) seen.push(item.food);
      }
      if (seen.length >= 12) break;
    }
    return seen;
  }

  ideas() {
    return this.data.foodList
      .filter((f) => ["legume", "fruit"].includes(f.cat) && !f.allergens.length)
      .filter((f) => (this.data.summary.foods[f.id]?.status || "jamais") === "jamais")
      .slice(0, 10)
      .map((f) => f.id);
  }

  html() {
    return `<div class="field"><label>Ajouter un aliment</label>
      <input type="text" data-f="food_search" placeholder="Rechercher (carotte, œuf, arachide…)" value="${esc(this.search)}" autocomplete="off">
      <div data-part="picker" style="margin-top:12px">${this.results()}</div></div>`;
  }

  results() {
    const data = this.data;
    const q = fold(this.search.trim());
    if (q) {
      const hits = data.foodList.filter((f) => fold(f.name).includes(q) || fold(f.name_en || "").includes(q)).slice(0, 40);
      const exact = hits.some((f) => fold(f.name) === q);
      return `<div class="chips">${hits.map((f) => this.chip(f)).join("")}</div>
        ${exact ? "" : `<button class="chip outline" style="margin-top:10px" data-act="food-new">+ Créer « ${esc(this.search.trim())} »</button>`}`;
    }
    const block = (title, ids) =>
      ids.length
        ? `<div class="label" style="margin-top:4px">${title}</div><div class="chips" style="margin-bottom:14px">${ids
            .map((id) => this.chip(data.catalog[id]))
            .join("")}</div>`
        : "";
    const cats = Object.entries(data.categories)
      .map(([key, cat]) => {
        const foods = data.foodList.filter((f) => f.cat === key);
        if (!foods.length) return "";
        const tried = foods.filter((f) => data.summary.foods[f.id]?.exposures).length;
        const isOpen = this.open.has(key);
        return `<div class="cat"><button class="cat-head" data-act="cat" data-v="${key}">
            <span>${cat.emoji}</span>${esc(cat.name)}<span class="n">${tried}/${foods.length} ${isOpen ? "▾" : "▸"}</span></button>
          ${isOpen ? `<div class="cat-body chips">${foods.map((f) => this.chip(f)).join("")}</div>` : ""}</div>`;
      })
      .join("");
    return `${block("Récents", this.recent())}${this.compact ? "" : block("Idées · jamais goûtés", this.ideas())}${cats}`;
  }

  handle(act, el) {
    if (act === "food") {
      this.onToggle(el.dataset.v);
      return true;
    }
    if (act === "cat") {
      const key = el.dataset.v;
      this.open.has(key) ? this.open.delete(key) : this.open.add(key);
      return "picker";
    }
    if (act === "food-new") {
      const name = this.search.trim();
      CarnetSheet.open(
        new FoodForm(this.form.ctx, null, { name }, async (food) => {
          this.search = "";
          this.onToggle(food.id);
          this.form.sheet?.render();
        }),
      );
      return false;
    }
    return null;
  }
}

/* 🥄 Repas */
class MealForm extends BaseForm {
  type = "repas";
  constructor(ctx, entry, defaults = {}) {
    super(ctx, entry, { items: [], place: null, ...defaults });
    // Aliments d'un même pot : « withPrev » = rattaché à l'aliment du dessus (numéro « jar » partagé).
    this.s.items = (this.s.items || []).map((i, idx, all) => ({
      ...i,
      form: i.form ?? (!this.isEdit && this.isFruit(i.food) ? "compote" : null),
      withPrev: Boolean(i.jar && idx > 0 && all[idx - 1].jar === i.jar),
    }));
    // Un moment (midi par défaut) ou une heure précise (« heure »), et un jour (aujourd'hui par défaut).
    this.slot = entry ? mealSlot(entry) || "heure" : defaults.slot || "midi";
    const at = new Date(entry ? entry.ts : Date.now());
    this.time = `${pad(at.getHours())}:${pad(at.getMinutes())}`;
    this.day = dayKey(at);
    this.unpickable = ["place"];
    this.picker = new FoodPicker(this, {
      selected: () => this.s.items.map((i) => i.food),
      onToggle: (id) => {
        const idx = this.s.items.findIndex((i) => i.food === id);
        if (idx >= 0) this.removeAt(idx);
        else this.s.items.push({ food: id, qty: 1, unit: "cuilleres", accept: null, form: this.isFruit(id) ? "compote" : null, withPrev: false });
        this.picker.search = "";
      },
    });
  }

  isFruit(id) {
    return this.data.catalog[id]?.cat === "fruit";
  }

  /* Index des aliments regroupés par pot : [tête, rattachés…]. */
  groups() {
    const out = [];
    this.s.items.forEach((item, idx) => {
      if (item.withPrev && out.length) out[out.length - 1].push(idx);
      else out.push([idx]);
    });
    return out;
  }

  groupOf(idx) {
    return this.groups().find((g) => g.includes(idx));
  }

  /* Retire un aliment ; si c'était la tête d'un pot, le suivant reprend la quantité du pot. */
  removeAt(idx) {
    const item = this.s.items[idx];
    const next = this.s.items[idx + 1];
    if (!item.withPrev && next && next.withPrev) {
      Object.assign(next, { withPrev: false, qty: item.qty, unit: item.unit, accept: item.accept, form: item.form ?? next.form });
    }
    this.s.items.splice(idx, 1);
  }

  isNew(id) {
    const stat = this.data.summary.foods[id];
    if (!stat || !stat.first) return true;
    if (this.isEdit) return stat.first === this.entry.ts;
    return false;
  }

  warnings() {
    const data = this.data;
    const out = [];
    const ids = this.s.items.map((i) => i.food);
    const news = ids.filter((id) => this.isNew(id));
    const bad = ids.filter((id) => ["reaction", "eviter"].includes(data.summary.foods[id]?.status));
    for (const id of bad) {
      const st = data.summary.foods[id].status;
      out.push(`<div class="alert red">⚠️ <b>${esc(foodName(data, id))}</b> : ${st === "eviter" ? "marqué « à éviter »" : "une réaction a déjà été notée"}.</div>`);
    }
    if (news.length > 1) {
      out.push(`<div class="alert">🔍 <b>${news.length} nouveaux aliments</b> dans le même repas (${news
        .map((id) => esc(foodName(data, id)))
        .join(", ")}) : en cas de réaction, impossible de savoir lequel.</div>`);
    }
    const obs = data.summary.observation;
    const others = (obs.foods || []).filter((id) => !ids.includes(id));
    if (news.length && others.length && !this.isEdit) {
      out.push(`<div class="alert">🔍 <b>${others.map((id) => esc(foodName(data, id))).join(", ")}</b> encore en observation jusqu'à ${fmt.weekday(
        obs.until,
      )}. Introduire un autre nouvel aliment maintenant brouille les pistes.</div>`);
    }
    for (const id of news) {
      const allergens = data.catalog[id]?.allergens || [];
      if (allergens.length) {
        out.push(`<div class="alert blue">🧪 <b>${esc(foodName(data, id))}</b> contient un allergène majeur (${allergens
          .map((a) => esc(data.allergens[a]?.name || a))
          .join(", ")}). Le carnet le suivra ${this.settings.observation_days} jours.</div>`);
      }
    }
    return out.join("");
  }

  foodRow(idx, attached) {
    const data = this.data;
    const item = this.s.items[idx];
    const food = data.catalog[item.food] || { name: item.food, emoji: "🍽️" };
    const stat = data.summary.foods[item.food] || { status: "jamais", exposures: 0 };
    const st = STATUS[stat.status];
    const fresh = this.isNew(item.food);
    return `<div class="top">${attached ? `<span class="plus">+</span>` : ""}<span style="font-size:22px">${esc(food.emoji)}</span>
      <span class="name">${esc(food.name)}</span>
      ${fresh ? `<span class="badge" style="--b-bg:${tint("#f59e0b", 22)}">★ Nouveau</span>` : `<span class="badge" style="--b-bg:${tint(st.color, 20)}">${st.short} · ${stat.exposures}×</span>`}
      <button class="mini" data-act="rm" data-v="${idx}" aria-label="Retirer">✕</button></div>`;
  }

  /* Un bloc par pot : ses aliments, puis une seule quantité, un seul accueil, la forme s'il y a un fruit. */
  groupHtml(group, g, groups) {
    const data = this.data;
    const h = group[0];
    const head = this.s.items[h];
    const pot = group.length > 1;
    const name = (idx) => foodName(data, this.s.items[idx].food);
    const qty =
      head.unit === "pot"
        ? ""
        : `<button class="mini" data-act="qty" data-v="${h}" data-d="-1">−</button>
            <span class="qty">${head.qty ?? "–"}</span>
            <button class="mini" data-act="qty" data-v="${h}" data-d="1">+</button>`;
    const links = [];
    if (g > 0) links.push(`<button data-act="jar" data-v="${h}">🫙 Même pot que ${esc(groups[g - 1].map(name).join(" + "))}</button>`);
    for (const idx of group.slice(1)) links.push(`<button data-act="unjar" data-v="${idx}">Séparer ${esc(name(idx))}</button>`);
    return `<div class="sel-item">
      ${pot ? `<div class="pot-label">🫙 Même pot</div>` : ""}
      ${group.map((idx, k) => this.foodRow(idx, k > 0)).join("")}
      <div class="ctrl">
        ${qty}
        ${Object.entries(UNITS)
          .map(([k, label]) => `<button class="mini ${head.unit === k ? "on" : ""}" data-act="unit" data-v="${h}" data-u="${k}">${label}</button>`)
          .join("")}
        <span class="grow"></span>
        ${Object.entries(ACCEPT)
          .map(([k, a]) => `<button class="mini ${head.accept === k ? "on" : ""}" title="${a.label}" data-act="accept" data-v="${h}" data-a="${k}">${a.emoji}</button>`)
          .join("")}
      </div>
      ${
        head.unit === "pot"
          ? `<div class="chips fracs" style="margin-top:8px">${POT_STEPS.map(
              (q) =>
                `<button class="chip ${Math.abs((head.qty || 0) - q) < 0.01 ? "on" : ""}" style="--chip-color:#ffb74d" data-act="pot" data-v="${h}" data-q="${q}" aria-label="${fmtPot(q)} pot">${fmtPot(q)}</button>`,
            ).join("")}</div>`
          : ""
      }
      ${
        group.some((idx) => this.isFruit(this.s.items[idx].food))
          ? `<div class="chips forms" style="margin-top:8px">${Object.entries(FOOD_FORMS)
              .map(([k, label]) => `<button class="chip ${head.form === k ? "on" : ""}" style="--chip-color:#e57373" data-act="form" data-v="${h}" data-k="${k}">${label}</button>`)
              .join("")}</div>`
          : ""
      }
      ${links.length ? `<div class="links pot-links">${links.join("")}</div>` : ""}
    </div>`;
  }

  body() {
    const groups = this.groups();
    const items = groups.map((group, g) => this.groupHtml(group, g, groups)).join("");
    const opt = Object.fromEntries((this.settings.places || []).map((x) => [x, x]));
    return `
      ${this.whenHtml()}
      ${items ? `<div class="label">Au menu</div><div class="sel">${items}</div>` : `<div class="alert blue" style="margin-bottom:14px">Choisissez un ou plusieurs aliments ci-dessous.</div>`}
      <div class="stack" style="margin-bottom:14px">${this.warnings()}</div>
      ${this.picker.html()}
      ${(this.settings.places || []).length > 1 ? `<div class="field"><label>Lieu</label>${ui.chips("place", opt, this.s.place)}</div>` : ""}
      ${ui.note(this.s.note)}`;
  }

  part(name) {
    return name === "picker" ? this.picker.results() : "";
  }

  act(act, el) {
    if (act === "slot") {
      this.slot = el.dataset.v;
      return true;
    }
    const picked = this.picker.handle(act, el);
    if (picked !== null) return picked;
    const idx = Number(el.dataset.v);
    const item = this.s.items[idx];
    if (!item) return false;
    if (act === "rm") this.removeAt(idx);
    if (act === "jar") {
      // Ce pot rejoint celui du dessus : il prend sa quantité, son accueil (et sa forme s'il n'en a pas).
      item.withPrev = true;
      const group = this.groupOf(idx);
      const head = this.s.items[group[0]];
      if (!head.form) head.form = group.map((i) => this.s.items[i].form).find(Boolean) || null;
    }
    if (act === "unjar") {
      const group = this.groupOf(idx);
      const head = this.s.items[group[0]];
      Object.assign(item, { withPrev: false, qty: head.qty, unit: head.unit, accept: head.accept, form: this.isFruit(item.food) ? head.form : null });
      // Sorti du pot : placé juste après les aliments qui y restent.
      const last = group[group.length - 1];
      this.s.items.splice(idx, 1);
      this.s.items.splice(last, 0, item);
    }
    if (act === "pot") item.qty = Math.round(Number(el.dataset.q) * 1000) / 1000;
    if (act === "qty") {
      const step = item.unit === "g" || item.unit === "ml" ? 10 : item.unit === "pot" ? 0.5 : 1;
      item.qty = Math.max(0, Math.round(((item.qty || 0) + Number(el.dataset.d) * step) * 10) / 10);
    }
    if (act === "unit") {
      item.unit = el.dataset.u;
      item.qty = { g: 20, ml: 20, pot: 0.5 }[item.unit] || 1;
    }
    if (act === "accept") item.accept = item.accept === el.dataset.a ? null : el.dataset.a;
    if (act === "form") item.form = el.dataset.k;
    return true;
  }

  onInput(field, value, committed) {
    if (field === "food_search") {
      this.picker.search = value;
      return "picker";
    }
    if (field === "meal_time" && /^\d{2}:\d{2}$/.test(value || "")) this.time = value;
    return false;
  }

  whenHtml() {
    const enabled = this.settings.meal_slots || ["midi", "soir"];
    const slots = Object.keys(MEAL_SLOTS).filter((k) => enabled.includes(k) || k === this.slot);
    const free = this.slot === "heure";
    return `<div class="field"><label>Repas</label>
        <div class="seg">${slots
          .map((k) => `<button class="${this.slot === k ? "on" : ""}" data-act="slot" data-v="${k}">${icon(MEAL_SLOTS[k].icon, this.slot === k ? "#ffb74d" : "currentColor", 18)} ${MEAL_SLOTS[k].label}</button>`)
          .join("")}<button class="${free ? "on" : ""}" data-act="slot" data-v="heure">${icon("mdi:clock-outline", free ? "#ffb74d" : "currentColor", 18)} Heure</button></div>
        ${free ? `<div class="row" style="margin-top:10px"><span class="muted">à</span><input type="time" data-f="meal_time" value="${esc(this.time)}" style="flex:1" aria-label="Heure du repas"></div>` : ""}
        <div style="margin-top:10px">${ui.days(this.day, this.data.baby.birth_date)}</div>
        </div>`;
  }

  async save() {
    const time = this.slot === "heure" ? this.time : `${pad(MEAL_SLOTS[this.slot].hour)}:00`;
    this.s.ts = new Date(`${this.day}T${time}:00`).toISOString();
    return super.save();
  }

  payload() {
    if (!this.s.items.length) throw new Error("choisissez au moins un aliment");
    // Un pot = une seule quantité, un seul accueil et une seule forme, recopiés sur chacun de ses aliments.
    const items = [];
    let jar = 0;
    for (const group of this.groups()) {
      const head = this.s.items[group[0]];
      const pot = group.length > 1;
      if (pot) jar += 1;
      const fruit = group.some((idx) => this.isFruit(this.s.items[idx].food));
      for (const idx of group) {
        items.push({
          food: this.s.items[idx].food,
          qty: head.qty,
          unit: head.unit,
          accept: head.accept,
          form: fruit ? head.form || null : null,
          jar: pot ? jar : null,
        });
      }
    }
    return { items, place: this.s.place || null, slot: this.slot === "heure" ? null : this.slot };
  }
}

/* ⚠️ Réaction */
class ReactionForm extends BaseForm {
  type = "reaction";
  constructor(ctx, entry, defaults = {}) {
    super(ctx, entry, { foods: [], symptoms: [], severity: null, onset: null, treatment: "", ...defaults });
    this.unpickable = ["severity"];
    this.onsetEdited = this.isEdit;
    this.showPicker = false;
    if (!this.isEdit && !this.s.foods.length) {
      this.s.foods = this.suspects()
        .filter((s) => s.fresh)
        .map((s) => s.id);
    }
    this.autoOnset();
    this.picker = new FoodPicker(this, {
      compact: true,
      selected: () => this.s.foods,
      onToggle: (id) => {
        const set = new Set(this.s.foods);
        set.has(id) ? set.delete(id) : set.add(id);
        this.s.foods = [...set];
        this.picker.search = "";
        this.autoOnset();
      },
    });
  }

  suspects() {
    const at = new Date(this.s.ts).getTime();
    const out = new Map();
    for (const meal of this.data.entries) {
      if (meal.type !== "repas") continue;
      const t = new Date(meal.ts).getTime();
      // un repas noté « midi » (12 h) a pu être pris un peu avant : marge d'une heure
      const margin = mealSlot(meal) ? HOUR : 0;
      if (t > at + margin || at - t > 48 * HOUR) continue;
      for (const item of meal.items || []) {
        if (out.has(item.food)) continue;
        const stat = this.data.summary.foods[item.food];
        const fresh = stat?.first && at - new Date(stat.first).getTime() <= 72 * HOUR;
        out.set(item.food, { id: item.food, when: meal.ts, fresh });
      }
    }
    return [...out.values()];
  }

  autoOnset() {
    if (this.onsetEdited) return;
    const at = new Date(this.s.ts).getTime();
    const meals = this.data.entries.filter(
      (e) => e.type === "repas" && new Date(e.ts).getTime() <= at && (e.items || []).some((i) => this.s.foods.includes(i.food)),
    );
    const last = meals[0];
    this.s.onset = last && at - new Date(last.ts).getTime() <= 48 * HOUR ? Math.round((at - new Date(last.ts).getTime()) / MIN) : null;
  }

  changed(field) {
    if (field === "onset") this.onsetEdited = true;
  }

  input(field, value, el, committed) {
    const r = super.input(field, value, el, committed);
    if (field === "ts") {
      this.autoOnset();
      return committed ? true : r;
    }
    return r;
  }

  urgent() {
    const urgent = this.data.choices.symptoms_urgent;
    return this.s.severity === "severe" || (this.s.symptoms || []).some((s) => urgent.includes(s));
  }

  body() {
    const data = this.data;
    const suspects = this.suspects();
    const chosen = this.s.foods;
    const extra = chosen.filter((id) => !suspects.some((s) => s.id === id));
    const suspectChips = suspects
      .map((s) => {
        const on = chosen.includes(s.id);
        return `<button class="chip ${on ? "on" : ""}" style="--chip-color:${TYPES.reaction.color}" data-act="food" data-v="${esc(s.id)}">
          ${esc(foodEmoji(data, s.id))} ${esc(foodName(data, s.id))}${s.fresh ? " ★" : ""}<span class="tiny" style="opacity:.75">${fmt.ago(s.when, new Date(this.s.ts).getTime())}</span></button>`;
      })
      .concat(
        extra.map(
          (id) => `<button class="chip on" style="--chip-color:${TYPES.reaction.color}" data-act="food" data-v="${esc(id)}">${esc(foodEmoji(data, id))} ${esc(foodName(data, id))}</button>`,
        ),
      )
      .join("");
    return `
      ${this.urgent() ? `<div class="alert red" style="margin-bottom:16px"><b>Signes possibles de réaction grave</b> (gonflement, gêne respiratoire, malaise) : <b>appelez le 15</b> (ou le 112) sans attendre.</div>` : ""}
      ${ui.time(this.s.ts)}
      <div class="field"><label>Aliments suspectés</label>
        ${suspects.length || extra.length ? `<div class="chips">${suspectChips}</div><div class="hint">Repas des 48 dernières heures. ★ = introduit depuis moins de 3 jours.</div>` : `<div class="hint">Aucun repas noté dans les 48 h précédentes.</div>`}
        <button class="chip outline" style="margin-top:10px" data-act="more-foods">${this.showPicker ? "Masquer la liste" : "+ Autre aliment"}</button>
      </div>
      ${this.showPicker ? this.picker.html() : ""}
      <div class="field"><label>Symptômes</label>${ui.chips("symptoms", SYMPTOMS, this.s.symptoms, { multi: true, color: TYPES.reaction.color })}</div>
      <div class="field"><label>Gravité</label>${ui.chips("severity", SEVERITY, this.s.severity, { color: TYPES.reaction.color })}</div>
      <div class="field"><label>Délai après le repas</label>
        ${ui.stepper("onset", this.s.onset, "min", 5)}
        <div class="hint">${this.s.onset !== null && this.s.onset !== undefined ? `Soit ${fmt.dur(this.s.onset)} après le repas.` : "Inconnu."}${this.onsetEdited ? "" : " Calculé depuis le dernier repas avec ces aliments."}</div></div>
      <div class="field"><label>Traitement donné</label><input type="text" data-f="treatment" value="${esc(this.s.treatment || "")}" placeholder="Antihistaminique, rien…"></div>
      ${ui.note(this.s.note, "Observations")}
      <div class="hint">Une photo de la peau peut aider l'allergologue : prenez-la avec l'appareil photo du téléphone.</div>`;
  }

  part(name) {
    return name === "picker" ? this.picker.results() : "";
  }

  act(act, el) {
    if (act === "more-foods") {
      this.showPicker = !this.showPicker;
      return true;
    }
    const picked = this.picker.handle(act, el);
    return picked === null ? false : picked;
  }

  onInput(field, value) {
    if (field === "food_search") {
      this.picker.search = value;
      return "picker";
    }
    return false;
  }

  payload() {
    return {
      foods: this.s.foods,
      symptoms: this.s.symptoms,
      severity: this.s.severity || null,
      onset: this.s.onset === null || this.s.onset === undefined ? null : Math.round(this.s.onset),
      treatment: (this.s.treatment || "").trim() || null,
    };
  }
}

/* 💧 Couche */
class DiaperForm extends BaseForm {
  type = "couche";
  constructor(ctx, entry, defaults = {}) {
    super(ctx, entry, { kind: "pipi", aspect: null, flags: [], ...defaults });
    this.unpickable = ["aspect"];
  }

  body() {
    const poo = this.s.kind !== "pipi";
    return `
      <div class="field"><label>Type</label>${ui.chips("kind", Object.fromEntries(Object.entries(DIAPER).map(([k, v]) => [k, `${DIAPER_EMOJI[k]} ${v}`])), this.s.kind, { color: TYPES.couche.color })}</div>
      ${poo ? `<div class="field"><label>Selles</label>${ui.chips("aspect", STOOL, this.s.aspect, { color: "#a16207" })}</div>
        <div class="field"><label>À signaler</label>${ui.chips("flags", STOOL_FLAGS, this.s.flags, { multi: true, color: TYPES.reaction.color })}
        ${(this.s.flags || []).includes("sang") ? `<div class="alert red" style="margin-top:10px">Du sang dans les selles est à signaler au médecin, surtout pendant la diversification.</div>` : ""}</div>` : ""}
      ${ui.time(this.s.ts)}
      ${ui.note(this.s.note)}`;
  }

  payload() {
    const poo = this.s.kind !== "pipi";
    return { kind: this.s.kind, aspect: poo ? this.s.aspect : null, flags: poo ? this.s.flags || [] : [] };
  }
}

/* 😴 Sommeil */
class SleepForm extends BaseForm {
  type = "sommeil";
  constructor(ctx, entry, defaults = {}) {
    super(ctx, entry, { end: null, ...defaults });
    this.running = !this.s.end;
  }

  body() {
    return `
      ${ui.time(this.s.ts, "Endormi à")}
      <div class="field"><label>Réveil</label>
        <div class="seg" style="margin-bottom:10px">
          <button class="${this.running ? "on" : ""}" data-act="running" data-v="1">Dort encore</button>
          <button class="${this.running ? "" : "on"}" data-act="running" data-v="0">Réveillé</button>
        </div>
        ${this.running ? "" : `<input type="datetime-local" data-f="end" value="${esc(toLocalInput(this.s.end || new Date()))}">`}
        ${!this.running && this.s.end ? `<div class="hint">Durée : ${fmt.dur((new Date(this.s.end) - new Date(this.s.ts)) / MIN)}</div>` : ""}
      </div>
      ${ui.note(this.s.note)}`;
  }

  act(act, el) {
    if (act === "running") {
      this.running = el.dataset.v === "1";
      if (!this.running && !this.s.end) this.s.end = new Date().toISOString();
      return true;
    }
    return false;
  }

  payload() {
    if (!this.running && new Date(this.s.end) < new Date(this.s.ts)) throw new Error("le réveil est avant l'endormissement");
    return { end: this.running ? null : this.s.end };
  }
}

/* 💊 Soin */
class CareForm extends BaseForm {
  type = "soin";
  constructor(ctx, entry, defaults = {}) {
    super(ctx, entry, { kind: "vitamine_d", name: "", dose: "", ...defaults });
  }

  names() {
    const set = new Set(this.settings.medicines || []);
    for (const m of this.data.summary.care.medicines) set.add(m.name);
    return [...set];
  }

  body() {
    const med = this.s.kind === "medicament";
    const names = this.names();
    const known = this.data.summary.care.medicines.find((m) => fold(m.name) === fold(this.s.name || ""));
    return `
      <div class="field"><label>Type</label>${ui.chips("kind", CARE, this.s.kind, { color: TYPES.soin.color })}</div>
      ${
        this.s.kind !== "vitamine_d"
          ? `<div class="field"><label>${med ? "Médicament" : "Nom"}</label>
          <input type="text" data-f="name" value="${esc(this.s.name || "")}" placeholder="${med ? "Doliprane 2,4 %…" : ""}">
          ${names.length && med ? `<div class="chips" style="margin-top:8px">${names.map((n) => `<button class="chip" data-act="name" data-v="${esc(n)}">${esc(n)}</button>`).join("")}</div>` : ""}
          ${known && med ? `<div class="alert blue" style="margin-top:10px">Dernière prise : <b>${fmt.ago(known.last)}</b> (${fmt.time(known.last)})${known.dose ? `, ${esc(known.dose)}` : ""} · ${known.count_24h} prise(s) sur 24 h.</div>` : ""}
        </div>
        <div class="field"><label>Dose</label><input type="text" data-f="dose" value="${esc(this.s.dose || "")}" placeholder="Ex. 1 dose-poids 6 kg"></div>`
          : ""
      }
      ${ui.time(this.s.ts)}
      ${ui.note(this.s.note)}`;
  }

  act(act, el) {
    if (act === "name") {
      this.s.name = el.dataset.v;
      const known = this.data.summary.care.medicines.find((m) => m.name === el.dataset.v);
      if (known?.dose && !this.s.dose) this.s.dose = known.dose;
      return true;
    }
    return false;
  }

  onInput(field, value, committed) {
    return field === "name" && committed;
  }

  payload() {
    if (this.s.kind === "medicament" && !(this.s.name || "").trim()) throw new Error("nom du médicament manquant");
    return {
      kind: this.s.kind,
      name: this.s.kind === "vitamine_d" ? null : (this.s.name || "").trim() || null,
      dose: this.s.kind === "vitamine_d" ? null : (this.s.dose || "").trim() || null,
    };
  }
}

/* 📏 Mesure */
class MeasureForm extends BaseForm {
  type = "mesure";
  constructor(ctx, entry, defaults = {}) {
    super(ctx, entry, { weight: null, length: null, head: null, ...defaults });
    // Pas d'heure à choisir : seul le jour compte pour les courbes.
    this.day = dayKey(this.s.ts);
    this.origDay = this.isEdit ? this.day : null;
  }

  async save() {
    // Jour inchangé en modification : on garde l'heure d'origine. Sinon aujourd'hui = maintenant
    // (une heure future serait ignorée jusqu'à ce qu'elle passe), un autre jour = midi.
    if (this.day !== this.origDay) {
      this.s.ts = this.day === dayKey(new Date()) ? new Date().toISOString() : new Date(`${this.day}T12:00:00`).toISOString();
    }
    return super.save();
  }

  last(key) {
    const rows = this.data.summary.growth.filter((g) => g[key]);
    return rows[rows.length - 1];
  }

  field(key, label, unit, step) {
    const prev = this.last(key);
    return `<div class="field"><label>${label}</label>
      <div class="stepper"><input type="number" inputmode="decimal" step="${step}" data-f="${key}" value="${this.s[key] ?? ""}" placeholder="—"><span class="unit">${unit}</span></div>
      ${prev ? `<div class="hint">Dernière mesure : ${fmt.num(prev[key], 3)} ${unit} le ${fmt.dateShort(prev.ts)} (P${fmt.num(prev[`${key}_p`], 0)} OMS)</div>` : ""}</div>`;
  }

  body() {
    return `
      ${this.field("weight", "Poids", "kg", "0.01")}
      ${this.field("length", "Taille", "cm", "0.1")}
      ${this.field("head", "Périmètre crânien", "cm", "0.1")}
      <div class="field"><label>Jour</label>${ui.days(this.day, this.data.baby.birth_date)}</div>
      ${ui.note(this.s.note)}`;
  }

  payload() {
    const out = { weight: num(this.s.weight), length: num(this.s.length), head: num(this.s.head) };
    if (out.weight === null && out.length === null && out.head === null) throw new Error("au moins une mesure");
    if (out.weight !== null && out.weight > 40) out.weight = out.weight / 1000; // saisi en grammes
    return out;
  }
}

/* 🌡️ Température */
class TempForm extends BaseForm {
  type = "temperature";
  rerenderOnNumber = true;
  constructor(ctx, entry, defaults = {}) {
    super(ctx, entry, { temp: 37.0, ...defaults });
  }

  body() {
    const t = num(this.s.temp);
    return `
      <div class="field"><label>Température</label>
        <div class="stepper">
          <button data-act="step" data-field="temp" data-v="-0.1">−</button>
          <input type="number" inputmode="decimal" step="0.1" data-f="temp" value="${t ?? ""}">
          <span class="unit">°C</span>
          <button data-act="step" data-field="temp" data-v="0.1">+</button></div>
        ${t >= 38 ? `<div class="alert red" style="margin-top:10px">Fièvre (≥ 38 °C).${this.data.summary.age.months < 3 ? " Avant 3 mois, toute fièvre doit faire consulter rapidement." : ""}</div>` : ""}
      </div>
      ${ui.time(this.s.ts)}
      ${ui.note(this.s.note)}`;
  }

  payload() {
    const t = num(this.s.temp);
    if (t === null) throw new Error("température manquante");
    return { temp: Math.round(t * 10) / 10 };
  }
}

/* 📝 Note */
class NoteForm extends BaseForm {
  type = "note";
  constructor(ctx, entry, defaults = {}) {
    super(ctx, entry, { milestone: false, ...defaults });
  }

  body() {
    return `
      <div class="field"><label>Note</label><textarea data-f="note" style="min-height:110px" placeholder="Ce qui s'est passé…">${esc(this.s.note || "")}</textarea></div>
      <label class="switch"><input type="checkbox" data-f="milestone" ${this.s.milestone ? "checked" : ""}> ⭐ Grande première (dent, sourire, retournement…)</label>
      ${ui.time(this.s.ts)}`;
  }

  async save() {
    if (!(this.s.note || "").trim()) throw new Error("note vide");
    return super.save();
  }

  payload() {
    return { milestone: Boolean(this.s.milestone) };
  }
}

/* Aliment personnel */
class FoodForm {
  constructor(ctx, food, defaults = {}, onSaved = null) {
    this.ctx = ctx;
    this.food = food;
    this.isEdit = Boolean(food);
    this.s = { name: "", cat: "autre", emoji: "🍽️", allergens: [], ...defaults, ...(food || {}) };
    this.onSaved = onSaved;
  }

  get data() {
    return this.ctx.client.data;
  }

  title() {
    return `<span>${esc(this.s.emoji)}</span>${this.isEdit ? "Modifier l'aliment" : "Nouvel aliment"}`;
  }

  body() {
    const cats = Object.fromEntries(Object.entries(this.data.categories).map(([k, c]) => [k, `${c.emoji} ${c.name}`]));
    const allergens = Object.fromEntries(Object.entries(this.data.allergens).map(([k, a]) => [k, `${a.emoji} ${a.name}`]));
    return `
      <div class="field"><label>Nom</label><input type="text" data-f="name" value="${esc(this.s.name)}" placeholder="Purée maison, compote pomme-poire…"></div>
      <div class="field"><label>Emoji</label><input type="text" data-f="emoji" value="${esc(this.s.emoji)}" style="width:90px;text-align:center;font-size:22px"></div>
      <div class="field"><label>Catégorie</label>${ui.chips("cat", cats, this.s.cat)}</div>
      <div class="field"><label>Allergènes contenus</label>${ui.chips("allergens", allergens, this.s.allergens, { multi: true, color: TYPES.reaction.color })}
        <div class="hint">Important : c'est ce qui relie l'aliment au suivi des allergènes.</div></div>`;
  }

  footer() {
    return ui.foot(this.isEdit, "Enregistrer", this.confirmDelete);
  }

  handle(act, el) {
    const v = el.dataset.v;
    if (act === "cancel-delete") {
      this.confirmDelete = false;
      return true;
    }
    if (act === "pick") this.s.cat = v;
    if (act === "toggle") {
      const set = new Set(this.s.allergens);
      set.has(v) ? set.delete(v) : set.add(v);
      this.s.allergens = [...set];
    }
    return true;
  }

  input(field, value) {
    this.s[field] = value;
    return false;
  }

  async save() {
    if (!this.s.name.trim()) throw new Error("nom manquant");
    const saved = await this.ctx.client.saveFood({
      id: this.isEdit ? this.food.id : null,
      name: this.s.name.trim(),
      cat: this.s.cat,
      emoji: (this.s.emoji || "🍽️").trim() || "🍽️",
      allergens: this.s.allergens,
    });
    toast("Aliment enregistré");
    if (this.onSaved) await this.onSaved(saved);
    return true;
  }

  async remove() {
    if (!this.confirmDelete) {
      this.confirmDelete = true;
      this.sheet.render();
      return false;
    }
    await this.ctx.client.deleteFood(this.food.id);
    toast("Aliment supprimé");
    return true;
  }
}

/* Réglages partagés */
class SettingsForm {
  constructor(ctx) {
    this.ctx = ctx;
    const st = ctx.client.data.settings;
    this.s = {
      ...st,
      bottle_presets: (st.bottle_presets || []).join(", "),
      milks: (st.milks || []).join(", "),
      places: (st.places || []).join(", "),
      medicines: (st.medicines || []).join(", "),
      meal_slots: [...(st.meal_slots || ["midi", "soir"])],
      dose_unit: st.dose_unit || "g",
      volume_factor: st.volume_factor ?? 1,
    };
  }

  get data() {
    return this.ctx.client.data;
  }

  title() {
    return `${bubble("mdi:cog-outline", "#90caf9", 38, 21)}Réglages`;
  }

  body() {
    const s = this.s;
    const f = this.data.features;
    const list = (key, label, hint) =>
      `<div class="field"><label>${label}</label><input type="text" data-f="${key}" value="${esc(s[key])}"><div class="hint">${hint}</div></div>`;
    const numf = (key, label, unit, hint = "") =>
      `<div class="field"><label>${label}</label><div class="stepper"><input type="number" inputmode="numeric" data-f="${key}" value="${s[key]}"><span class="unit">${unit}</span></div>${hint ? `<div class="hint">${hint}</div>` : ""}</div>`;
    return `
      <div class="label">Biberons</div>
      <label class="switch"><input type="checkbox" data-f="bottle_follow_last" ${s.bottle_follow_last !== false ? "checked" : ""}> Proposer le réglage du dernier biberon</label>
      <div class="hint" style="margin:-4px 0 14px">Utile quand les quantités changent (bébé malade, il grandit…). Vaut aussi pour les biberons détectés.</div>
      <div class="field"><label>Unité du réglage de la machine</label>${ui.chips("dose_unit", { g: "g", ml: "ml d'eau" }, s.dose_unit, { color: TYPES.biberon.color })}</div>
      ${numf("bottle_ml", "Réglage habituel", esc(s.dose_unit), "Utilisé quand aucun biberon n'a été noté depuis 48 h (ou si l'option ci-dessus est désactivée).")}
      ${list("bottle_presets", "Réglages proposés", "Séparés par des virgules (ex. 60, 90, 120, 150).")}
      <div class="field"><label>Volume réel du biberon</label>
        <div class="stepper"><input type="number" inputmode="decimal" step="0.01" min="0.5" max="2" data-f="volume_factor" value="${esc(s.volume_factor)}"><span class="unit">× réglage</span></div>
        <div class="hint">La poudre ajoute du volume. Avec ce coefficient : ${[60, 150, 210]
          .map((d) => `${d} ${esc(s.dose_unit)} → ${bottleVolume({ volume_factor: num(s.volume_factor) || 1 }, d)} ml`)
          .join(" · ")} (arrondi à 5 ml). Mettez 1 si la machine indique déjà le volume final.</div></div>
      ${list("milks", "Laits", "Le premier est choisi par défaut.")}
      ${list("places", "Lieux", "Ex. Maison, Nounou, Crèche, Mamie.")}
      <div class="label" style="margin-top:22px">Diversification</div>
      <div class="field"><label>Repas proposés</label>${ui.chips(
        "meal_slots",
        Object.fromEntries(Object.entries(MEAL_SLOTS).map(([k, v]) => [k, v.label])),
        s.meal_slots,
        { multi: true, color: "#ffb74d" },
      )}<div class="hint">Le formulaire Repas propose ces moments au lieu d'une heure (heure enregistrée : 8 h, 12 h, 16 h ou 19 h).</div></div>
      ${numf("observation_days", "Observation d'un nouvel aliment", "jours", "Durée pendant laquelle on évite d'introduire un autre aliment.")}
      ${numf("tolerance_exposures", "« Bien toléré » après", "fois", "Nombre de prises sans réaction.")}
      ${numf("allergen_reminder_days", "Rappeler un allergène après", "jours", "Un allergène déjà introduit est signalé s'il n'a pas été redonné depuis ce délai (0 = jamais). Suivez la fréquence conseillée par votre allergologue.")}
      <div class="label" style="margin-top:22px">Navigation</div>
      <div class="field"><label>Bouton 🏠 (en bas à gauche)</label><input type="text" data-f="home_path" value="${esc(s.home_path || "/")}" placeholder="/mon-dashboard/accueil">
        <div class="hint">Page ouverte par le bouton maison, par exemple /mon-dashboard/accueil. « / » = le dashboard par défaut.</div></div>
      <div class="field"><label>Pas de notification la nuit</label>
        <div class="row"><span class="muted">de</span><input type="time" data-f="quiet_start" value="${esc(s.quiet_start || "")}" style="flex:1">
          <span class="muted">à</span><input type="time" data-f="quiet_end" value="${esc(s.quiet_end || "")}" style="flex:1"></div>
        <div class="hint">La question « combien a-t-il bu ? » n'est pas envoyée dans cette plage : le biberon reste à compléter dans le carnet. Laisser vide pour toujours notifier.</div></div>
      <div class="label" style="margin-top:22px">Santé</div>
      <label class="switch"><input type="checkbox" data-f="vitamin_d" ${s.vitamin_d ? "checked" : ""}> Suivre la vitamine D quotidienne</label>
      ${list("medicines", "Médicaments habituels", "Proposés en raccourci (ex. Doliprane 2,4 %).")}
      <div class="alert blue" style="margin-top:18px">
        Notifications « combien a-t-il bu ? » : <b>${f.notify ? "activées" : "désactivées"}</b> ·
        détection de la machine : <b>${f.machine ? "activée" : "désactivée"}</b>.<br>
        <span class="small">Ces deux options se règlent dans Paramètres → Appareils et services → Carnet de bébé → Configurer (administrateur).</span>
      </div>`;
  }

  footer() {
    return ui.foot(false);
  }

  handle(act, el) {
    if (act === "pick" && el.dataset.field === "dose_unit") {
      this.s.dose_unit = el.dataset.v;
      return true;
    }
    if (act === "toggle" && el.dataset.field === "meal_slots") {
      const set = new Set(this.s.meal_slots);
      set.has(el.dataset.v) ? set.delete(el.dataset.v) : set.add(el.dataset.v);
      if (!set.size) {
        toast("Gardez au moins un repas");
        return false;
      }
      this.s.meal_slots = Object.keys(MEAL_SLOTS).filter((k) => set.has(k));
      return true;
    }
    return false;
  }

  input(field, value, el, committed) {
    this.s[field] = value;
    // L'aperçu des volumes suit le coefficient (une fois la saisie validée, pour garder le clavier).
    return Boolean(committed) && field === "volume_factor";
  }

  async save() {
    const split = (v) =>
      String(v || "")
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);
    const s = this.s;
    await this.ctx.client.saveSettings({
      bottle_ml: Number(s.bottle_ml),
      bottle_follow_last: s.bottle_follow_last !== false,
      bottle_presets: split(s.bottle_presets).map(Number).filter((n) => n > 0),
      dose_unit: s.dose_unit,
      volume_factor: num(s.volume_factor) || 1,
      milks: split(s.milks),
      places: split(s.places),
      observation_days: Number(s.observation_days),
      tolerance_exposures: Number(s.tolerance_exposures),
      allergen_reminder_days: Number(s.allergen_reminder_days),
      vitamin_d: Boolean(s.vitamin_d),
      home_path: (s.home_path || "/").trim() || "/",
      meal_slots: s.meal_slots,
      quiet_start: (s.quiet_start || "").slice(0, 5) || null,
      quiet_end: (s.quiet_end || "").slice(0, 5) || null,
      medicines: split(s.medicines),
    });
    toast("Réglages enregistrés");
    return true;
  }
}

const FORMS = {
  biberon: BottleForm,
  repas: MealForm,
  reaction: ReactionForm,
  couche: DiaperForm,
  sommeil: SleepForm,
  soin: CareForm,
  mesure: MeasureForm,
  temperature: TempForm,
  note: NoteForm,
};

function openEntry(ctx, entryOrType, defaults = {}) {
  const entry = typeof entryOrType === "string" ? null : entryOrType;
  const type = entry ? entry.type : entryOrType;
  const Form = FORMS[type];
  if (!Form) return null;
  return CarnetSheet.open(new Form(ctx, entry, defaults));
}

/* ===== views.js ===== */
/* Vues du panneau, au style « verre » (fond bleu nuit, cartes translucides). Chaque fonction reçoit le panneau (p) et renvoie du HTML. */

const PANEL_CSS = `
  ${BASE_CSS}
  :host { display: block; min-height: 100vh; min-height: 100dvh; background: #0a1328; position: relative; }
  .page-bg { position: fixed; inset: 0; z-index: 0; pointer-events: none;
    background: radial-gradient(130% 70% at 50% 0%, var(--cv-page-top, #2b4f8f) 0%, var(--cv-page-mid, #16294f) 45%, var(--cv-page-bottom, #0a1328) 100%); }
  main { position: relative; z-index: 1; }
  main { padding: calc(8px + env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) calc(92px + max(8px, var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))) max(8px, env(safe-area-inset-left)); max-width: 1180px; margin: 0 auto; }
  .grid { display: grid; gap: 12px; }
  .grid > * { min-width: 0; }
  @media (min-width: 900px) {
    .grid.two { grid-template-columns: 1fr 1fr; align-items: start; }
  }

  /* En-tête : bulle d'icône, titre, pastille à droite */
  .hero { display: flex; align-items: center; gap: 14px; padding: 12px 14px; margin-bottom: 12px; }
  .hero .date { font-size: 12px; font-weight: 700; letter-spacing: .8px; text-transform: uppercase; color: rgba(255,255,255,.62);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hero .name { font-size: 23px; font-weight: 800; line-height: 1.15; }
  .hero select { font: inherit; font-weight: 800; font-size: 23px; border: 0; background: none; color: inherit; padding: 0; }
  .round { width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; flex: none;
    background: rgba(8,14,30,.45); border: 1px solid rgba(255,255,255,.10); }

  /* Barre flottante, aux mesures d'un pied de vue Lovelace (sticky à 24 px du bas,
     + max(8 px, zone sûre de l'iPhone), largeur 520 px max, 8 px des bords ; carte descendue de 26 px). */
  nav.dock { position: fixed; left: 0; right: 0; z-index: 6; pointer-events: none;
    bottom: calc(24px + max(8px, var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))));
    padding: 0 max(8px, env(safe-area-inset-right, 0px)) 0 max(8px, env(safe-area-inset-left, 0px)); }
  nav.dock .in { pointer-events: auto; max-width: 520px; margin: 0 auto; transform: translateY(26px);
    display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); align-items: center; padding: 8px 6px; border-radius: 34px;
    background: rgba(10,16,34,.82); border: 1px solid rgba(255,255,255,.10);
    box-shadow: 0 14px 34px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.08);
    backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); }
  nav.dock button { justify-self: center; width: 100%; max-width: 50px; aspect-ratio: 1; border-radius: 50%; display: grid; place-items: center;
    border: 1px solid transparent; color: #f2f5ff; position: relative; }
  nav.dock button.badge-on::after { content: ""; position: absolute; top: 6px; right: 6px; width: 10px; height: 10px; border-radius: 50%;
    background: var(--dot, #ffca28); box-shadow: 0 0 0 2px rgba(10,16,34,.9), 0 0 8px var(--dot, #ffca28); }
  nav.dock button.on { background: radial-gradient(circle at 50% 35%, rgba(66,133,244,.45), rgba(20,40,80,.9));
    border-color: rgba(100,170,255,.55); box-shadow: 0 0 18px rgba(66,165,245,.55); color: #64b5f6; }

  /* Boutons d'action */
  .actions { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  @media (min-width: 900px) { .actions { grid-template-columns: repeat(8, 1fr); } }
  .action { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; height: 84px;
    border-radius: 22px; background: var(--g-card); border: var(--g-border);
    box-shadow: 0 10px 24px rgba(0,0,0,.30), inset 0 1px 0 rgba(255,255,255,.10); font-size: 13.5px; font-weight: 700; }
  .action.live { background: linear-gradient(160deg, rgba(179,157,219,.60), rgba(56,36,104,.88)); border-color: rgba(179,157,219,.55); }

  /* Biberons : quantité puis quantité bue */
  .bib { display: grid; gap: 10px; }
  .bib-item { background: var(--g-inner); border: 1px solid rgba(255,255,255,.08); border-radius: 22px; padding: 12px; }
  .bib-head { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
  .bib-head .t { font-size: 16px; font-weight: 700; }
  .bib .sub { margin: 2px 2px 8px; font-size: 12px; }
  .qty { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  @media (min-width: 560px) { .qty { grid-template-columns: repeat(5, 1fr); } }
  .qty button { height: 56px; border-radius: 16px; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.12);
    font-size: 19px; font-weight: 800; font-variant-numeric: tabular-nums;
    display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1.1; }
  .qty button small { font-size: 12px; font-weight: 600; opacity: .65; margin-left: 2px; }
  .qty button .ml { font-size: 11.5px; font-weight: 600; opacity: .6; margin-top: 2px; }
  .qty button.sugg { border-color: rgba(244,143,177,.8); background: rgba(244,143,177,.14); }
  .drink { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .drink .all { grid-column: 1 / -1; height: 54px; border-radius: 16px; font-size: 17px; font-weight: 800; color: #3a1020;
    background: linear-gradient(160deg, #f8bbd0, #f48fb1); box-shadow: 0 8px 20px rgba(244,143,177,.28); }
  .drink button:not(.all) { height: 48px; border-radius: 14px; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.12); font-weight: 800; font-size: 17px; font-variant-numeric: tabular-nums; }
  .drink button small { font-size: 12px; font-weight: 600; opacity: .65; margin-left: 2px; }
  .other { display: flex; gap: 8px; margin-top: 8px; }
  .other input { flex: 1; min-width: 0; height: 48px; border-radius: 14px; border: 1px solid rgba(255,255,255,.18); background: rgba(8,14,30,.55);
    color: #fff; font-size: 20px; font-weight: 800; text-align: center; outline: none; }
  .other button { height: 48px; padding: 0 18px; border-radius: 14px; font-weight: 800; background: linear-gradient(160deg, #5aa9f5, #3d7fd6); }
  .links { display: flex; flex-wrap: wrap; gap: 6px 18px; margin-top: 10px; font-size: 13.5px; font-weight: 700; }
  .links button { color: #90caf9; padding: 4px 0; }

  /* Tuiles : bulle d'icône, libellé, valeur */
  .tiles { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  @media (min-width: 600px) { .tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  .tile { display: flex; align-items: center; gap: 10px; min-height: 62px; padding: 10px 12px; text-align: left; width: 100%;
    background: var(--g-inner); border: 1px solid rgba(255,255,255,.08); border-radius: 18px; }
  .tile .k { font-size: 12.5px; color: var(--cb-muted); font-weight: 600; line-height: 1.2; }
  .tile .v { font-size: 17px; font-weight: 800; font-variant-numeric: tabular-nums; line-height: 1.25; }
  .tile .v small { font-size: 12px; font-weight: 600; color: var(--cb-muted); }
  .tile .d { font-size: 12px; color: var(--cb-muted); line-height: 1.25; }

  .progress { height: 6px; border-radius: 3px; background: rgba(255,255,255,.10); overflow: hidden; margin-top: 8px; }
  .progress > div { height: 100%; background: #ffca28; border-radius: 3px; box-shadow: 0 0 8px rgba(255,202,40,.6); }
  .seg { display: flex; background: rgba(8,14,30,.45); border: 1px solid rgba(255,255,255,.10); border-radius: 16px; padding: 4px; gap: 4px; }
  .seg button { flex: 1; min-height: 38px; border-radius: 12px; font-weight: 700; font-size: 13.5px; padding: 0 10px; color: var(--cb-muted); }
  .seg button.on { background: rgba(100,170,255,.22); color: #fff; box-shadow: inset 0 0 0 1px rgba(100,170,255,.45); }
  .allergens { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  @media (min-width: 560px) { .allergens { grid-template-columns: repeat(3, 1fr); } }
  @media (min-width: 900px) { .allergens { grid-template-columns: repeat(4, 1fr); } }
  .al { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 16px; background: var(--g-inner);
    text-align: left; width: 100%; border: 1px solid rgba(255,255,255,.08); }
  .al.due { border-color: rgba(255,202,40,.7); }
  .al.on { border-color: var(--cb-accent); box-shadow: 0 0 12px rgba(100,170,255,.35); }
  .al .e { font-size: 20px; }
  .al .n { font-size: 13px; font-weight: 700; line-height: 1.2; }
  .al .st { font-size: 11.5px; line-height: 1.2; margin-top: 1px; }
  .food { display: flex; align-items: center; gap: 10px; padding: 9px 2px; border-bottom: 1px solid var(--cb-line); width: 100%; text-align: left; }
  .food:last-child { border-bottom: 0; }
  .food .e { font-size: 22px; width: 32px; text-align: center; flex: none; }
  .dots { display: inline-flex; gap: 3px; }
  .dots i { width: 7px; height: 7px; border-radius: 50%; background: rgba(255,255,255,.16); display: block; }
  .dots i.f { background: var(--dc, #66bb6a); }
  .search { width: 100%; min-height: 46px; padding: 10px 14px; border-radius: 16px; border: 1px solid rgba(255,255,255,.14);
    background: rgba(8,14,30,.5); color: #fff; font-size: 16px; outline: none; }
  .search::placeholder { color: rgba(255,255,255,.45); }
  .day-head { padding: 14px 2px 4px; font-weight: 700; font-size: 12.5px; letter-spacing: .5px; text-transform: uppercase;
    color: rgba(255,255,255,.72); display: flex; gap: 8px; }
  .day-head .muted { font-weight: 600; text-transform: none; letter-spacing: 0; }
  .more { display: block; width: 100%; padding: 12px; text-align: center; color: #90caf9; font-weight: 700; }
  .scroll-x { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
  .scroll-x::-webkit-scrollbar { display: none; }
  .vitd { display: flex; gap: 6px; flex-wrap: wrap; }
  .vitd span { width: 30px; height: 30px; border-radius: 10px; display: grid; place-items: center; font-size: 11px; font-weight: 800;
    background: rgba(8,14,30,.45); color: var(--cb-muted); }
  .vitd span.ok { background: rgba(129,199,132,.85); color: #0b2410; }
  .error { padding: 40px 20px; text-align: center; }
  .legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 6px; font-size: 12px; color: var(--cb-muted); }
`;

function head(iconName, color, title, right = "") {
  return `<h3>${bubble(iconName, color, 40, 22)}<span>${title}</span>${right ? `<span class="right">${right}</span>` : ""}</h3>`;
}

function entryRow(data, e, { showDay = false } = {}) {
  const detail = entryDetail(data, e);
  const who = e.updated_by || e.by_name;
  const color = e.type === "note" && e.milestone ? "#ffd54f" : (TYPES[e.type] || TYPES.note).color;
  return `<button class="list-item" data-act="edit" data-id="${esc(e.id)}">
    ${bubble(typeIcon(e), color, 40, 21)}
    <span class="grow"><div class="t ellipsis">${esc(entryTitle(data, e))}</div>${detail ? `<div class="s ellipsis">${esc(detail)}</div>` : ""}</span>
    <span class="time">${showDay ? `${fmt.dateShort(e.ts)} ` : ""}${entryTime(e)}</span>
    ${who ? `<span class="who" title="${esc(who)}">${esc(initials(who))}</span>` : ""}
  </button>`;
}

function observationBanner(p) {
  const d = p.data;
  const obs = d.summary.observation;
  const days = d.settings.observation_days;
  if (!obs.foods.length) {
    if (!d.summary.counts.tested || !days) return "";
    return `<div class="alert green row">${icon("mdi:check-circle-outline", "#81c784", 22)}<span>Aucun aliment en observation : un nouvel aliment peut être proposé.</span></div>`;
  }
  const items = obs.foods
    .map((id) => {
      const st = d.summary.foods[id];
      const start = new Date(st.first).getTime();
      const end = new Date(st.obs_until).getTime();
      const pct = Math.min(100, Math.max(0, ((Date.now() - start) / (end - start)) * 100));
      return `<div style="margin-top:10px"><b>${esc(foodEmoji(d, id))} ${esc(foodName(d, id))}</b>
        <span class="muted small">· introduit ${fmt.when(st.first, mealSlot({ ts: st.first }))} · ${st.exposures} prise(s)</span>
        <div class="progress"><div style="width:${pct}%"></div></div></div>`;
    })
    .join("");
  return `<div class="alert"><div class="row" style="align-items:flex-start">${icon("mdi:eye-outline", "#ffca28", 22)}
    <span><b>En observation</b> jusqu'à ${fmt.weekday(obs.until)}. Surveillez la peau, les selles, le comportement ; évitez un autre nouvel aliment d'ici là.</span></div>${items}</div>`;
}

function allergenDue(p) {
  const d = p.data;
  const due = Object.entries(d.summary.allergens).filter(([, a]) => a.due);
  if (!due.length) return "";
  return `<div class="card">${head("mdi:repeat", "#ffca28", "Allergènes à redonner")}
    <div class="small muted" style="margin:-4px 0 10px">Déjà introduits, pas redonnés depuis ${d.settings.allergen_reminder_days} jours ou plus.</div>
    <div class="chips">${due
      .map(
        ([key, a]) =>
          `<button class="chip" data-act="give-allergen" data-v="${key}">${d.allergens[key].emoji} ${esc(d.allergens[key].name.split(" (")[0])} · <b>${a.days_since} j</b></button>`,
      )
      .join("")}</div></div>`;
}

/* Bloc biberon : 1) quantité préparée (la BabyBrezza ne donne que l'heure), 2) quantité bue. */
/* Réglages de la machine proposés, avec le volume réel du biberon en dessous. */
function qtyGrid(d, act, id = "") {
  const sugg = defaultBottle(d);
  const unit = doseUnit(d.settings);
  return `<div class="qty">${(d.settings.bottle_presets || [])
    .map(
      (dose) =>
        `<button class="${dose === sugg ? "sugg" : ""}" data-act="${act}" data-id="${id}" data-v="${dose}"><span>${dose}<small>${unit}</small></span><span class="ml">${bottleVolume(d.settings, dose)} ml</span></button>`,
    )
    .join("")}</div>`;
}

function bottleBlock(p) {
  const d = p.data;
  const b = d.summary.bottles;
  const allPending = b.pending.map((id) => d.byId.get(id)).filter(Boolean).reverse();
  // Les 2 plus récents d'abord ; une nuit non remplie ne doit pas encombrer l'écran.
  const hidden = p.st.allPending ? 0 : Math.max(0, allPending.length - 2);
  const pending = hidden ? allPending.slice(0, 2) : allPending;
  const items = pending.map((e) => {
    const label = fmt.day(e.ts);
    const of = label === "Aujourd'hui" ? "de " : label === "Hier" ? "d'hier, " : `du ${label.toLowerCase()}, `;
    const when = `${of}${fmt.time(e.ts)}${e.auto ? " · détecté" : ""}`;
    const skip = `<button data-act="skip" data-id="${e.id}">Je ne sais plus</button>`;
    // Chauffe sans biberon (nettoyage, réservoir remis…) : la détection peut être supprimée.
    const notBottle = e.auto ? `<button data-act="not-bottle" data-id="${e.id}" style="color:#ef9a9a">Pas un biberon</button>` : "";
    if (!e.prepared || p.st.fixQty === e.id) {
      return `<div class="bib-item">
        <div class="bib-head">${bubble(TYPES.biberon.icon, TYPES.biberon.color, 38, 21)}
          <span class="grow"><div class="t">Biberon ${when}</div><div class="s">${e.prepared ? `Corriger le réglage (${esc(bottleAmount(d.settings, e))})` : "Quel réglage sur la machine ?"}</div></span></div>
        ${qtyGrid(d, "set-qty", e.id)}
        <div class="links"><button data-act="edit" data-id="${e.id}">Modifier l'heure, le lieu…</button>${e.prepared ? `<button data-act="fix-qty" data-id="">Annuler</button>` : skip + notBottle}</div>
      </div>`;
    }
    const prepared = e.prepared;
    const rests = LEFTOVERS.filter((r) => r < prepared);
    return `<div class="bib-item">
      <div class="bib-head">${bubble(TYPES.biberon.icon, TYPES.biberon.color, 38, 21)}
        <span class="grow"><div class="t">Biberon ${when}</div><div class="s">Il en reste combien ?</div></span>
        <button class="pill" data-act="fix-qty" data-id="${e.id}" title="Changer le réglage">${esc(bottleAmount(d.settings, e))} ${icon("mdi:pencil", "#90caf9", 15)}</button></div>
      <div class="drink">
        <button class="all" data-act="drink" data-id="${e.id}" data-v="0">Tout bu · ${prepared} ml</button>
        ${rests.map((r) => `<button data-act="drink" data-id="${e.id}" data-v="${r}" aria-label="Il reste ${r} ml">${r}<small>ml</small></button>`).join("")}
      </div>
      ${
        p.st.other === e.id
          ? `<div class="other"><input type="number" inputmode="numeric" data-f="other-ml" placeholder="ml qui restent" min="0" max="${prepared}"><button data-act="drink-val" data-id="${e.id}">OK</button></div>`
          : ""
      }
      <div class="links"><button data-act="other" data-id="${e.id}">${p.st.other === e.id ? "Fermer" : "Autre reste"}</button><button data-act="edit" data-id="${e.id}">Modifier</button>${skip}</div>
    </div>`;
  });
  if (hidden) {
    items.unshift(`<div class="links" style="margin:0 4px"><button data-act="all-pending">+ ${hidden} biberon${hidden > 1 ? "s" : ""} plus ancien${hidden > 1 ? "s" : ""} à compléter</button></div>`);
  } else if (p.st.allPending && allPending.length > 2) {
    items.unshift(`<div class="links" style="margin:0 4px"><button data-act="all-pending">Masquer les plus anciens</button></div>`);
  }
  // Un nouveau biberon doit toujours pouvoir être noté, même si d'autres attendent leur quantité.
  const before = `<button data-act="new" data-v="biberon">Biberon d'avant, ailleurs…</button>`;
  let fresh;
  if (!pending.length || p.st.newBottle) {
    fresh = `<div class="bib-item"><div class="sub">Nouveau biberon · réglage de la machine</div>${qtyGrid(d, "new-qty")}
      <div class="links">${before}${pending.length ? `<button data-act="new-bottle">Fermer</button>` : ""}</div></div>`;
  } else {
    fresh = `<div class="links" style="margin:2px 4px 0"><button data-act="new-bottle">+ Nouveau biberon</button>${before}</div>`;
  }
  const last = b.last;
  const lastText = last
    ? `Dernier ${fmt.ago(last.ts)}${last.consumed !== null && last.consumed !== undefined ? ` · ${last.consumed} ml bus` : ""}${b.next_estimate ? ` · prochain vers ${fmt.time(b.next_estimate)}` : ""}`
    : "Aucun biberon noté pour l'instant.";
  return `<div class="card">
    ${head(TYPES.biberon.icon, TYPES.biberon.color, "Biberons", `<button class="pill" data-act="tab" data-v="biberons" title="Aujourd'hui">${b.today_consumed} ml · ${b.today_count}×</button>`)}
    <div class="small muted" style="margin:-4px 2px 12px">${lastText}</div>
    <div class="bib">${items.join("")}${fresh}</div>
  </div>`;
}

function viewToday(p) {
  const d = p.data;
  const s = d.summary;
  const sleeping = s.sleep.current;
  const actions = [
    ["repas", TYPES.repas.icon, "Repas"],
    ["couche", TYPES.couche.icon, "Couche"],
    ["sommeil", sleeping ? "mdi:weather-sunny" : TYPES.sommeil.icon, sleeping ? `Réveil · ${fmt.dur((Date.now() - new Date(sleeping.ts)) / MIN)}` : "Dodo"],
    ["soin", TYPES.soin.icon, "Soin"],
    ["temperature", TYPES.temperature.icon, "Temp."],
    ["reaction", TYPES.reaction.icon, "Réaction"],
    ["mesure", TYPES.mesure.icon, "Mesure"],
    ["plus", "mdi:dots-horizontal", "Plus"],
  ];
  const actionHtml = actions
    .map(([type, ic, label]) => {
      const c = (TYPES[type] || { color: "#90caf9" }).color;
      const live = type === "sommeil" && sleeping;
      return `<button class="action ${live ? "live" : ""}" data-act="new" data-v="${type}">${icon(ic, live ? "#fff" : c, 28)}<span>${label}</span></button>`;
    })
    .join("");
  const todays = d.entries.filter(
    (e) => dayKey(e.ts) === dayKey(new Date()) || (e.type === "sommeil" && (!e.end || dayKey(e.end) === dayKey(new Date()))),
  );
  const vit = d.settings.vitamin_d;
  const tile = (ic, color, k, v, sub, act = "") =>
    `<${act ? "button" : "div"} class="tile" ${act}>${bubble(ic, color, 36, 19)}<span class="grow"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="d ellipsis">${sub}</div>` : ""}</span></${act ? "button" : "div"}>`;
  const tiles = [
    tile(TYPES.couche.icon, TYPES.couche.color, "Couches", `${s.diapers.today}`, `${s.diapers.today_poo} selles${s.diapers.last_poo ? ` · ${fmt.ago(s.diapers.last_poo.ts)}` : ""}`, 'data-act="tab" data-v="journal" data-type="couche"'),
    tile(TYPES.sommeil.icon, TYPES.sommeil.color, "Sommeil", fmt.dur(s.today_sleep_min), sleeping ? `dort depuis ${fmt.time(sleeping.ts)}` : s.sleep.last ? `réveillé ${fmt.ago(s.sleep.last.end)}` : ""),
    tile(TYPES.repas.icon, TYPES.repas.color, "Repas", `${s.today_meals}`, s.new_today.length ? `★ ${s.new_today.map((id) => esc(foodName(d, id))).join(", ")}` : s.last_meal ? `dernier ${fmt.ago(s.last_meal.ts)}` : "pas encore", 'data-act="tab" data-v="aliments"'),
  ];
  tiles.push(recallTile(p, tile));
  if (vit) {
    tiles.push(
      s.care.vitamin_d_today
        ? tile("mdi:white-balance-sunny", TYPES.soin.color, "Vitamine D", "Donnée ✓", "")
        : tile("mdi:white-balance-sunny", "#ffca28", "Vitamine D", "À donner", "toucher quand c'est fait", 'data-act="vitd"'),
    );
  }
  return `<div class="grid two">
    <div class="grid">
      ${recallBanner(p)}
      ${bottleBlock(p)}
      <div class="actions">${actionHtml}</div>
      ${observationBanner(p)}
      ${allergenDue(p)}
    </div>
    <div class="grid">
      <div class="card">${head("mdi:calendar-today", "#90caf9", "Aujourd'hui")}<div class="tiles">${tiles.join("")}</div></div>
      <div class="card">${head("mdi:timeline-clock-outline", "#90caf9", "Journée", `<button class="pill" data-act="tab" data-v="journal">Journal ›</button>`)}
        ${dayStrip(todays)}
        <div style="margin-top:6px">${todays.length ? todays.map((e) => entryRow(d, e)).join("") : `<div class="empty">Rien de noté aujourd'hui pour l'instant.</div>`}</div>
      </div>
    </div>
  </div>`;
}

function groupByDay(entries) {
  const groups = new Map();
  for (const e of entries) {
    const key = dayKey(e.ts);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  return [...groups.entries()].map(([k, list]) => [new Date(`${k}T12:00:00`), list]);
}

function viewBottles(p) {
  const d = p.data;
  const s = d.summary;
  const n = p.st.bottleDays;
  const series = s.series.slice(-n);
  const past = series.slice(0, -1).filter((r) => r.bottles);
  // un jour avec des biberons non remplis ne compte pas dans la moyenne de lait (sinon elle chute)
  const complete = past.filter((r) => !r.pending);
  const avgDay = complete.length ? Math.round(complete.reduce((a, r) => a + r.consumed, 0) / complete.length) : null;
  const avgCount = past.length ? past.reduce((a, r) => a + r.bottles, 0) / past.length : null;
  const known = d.entries.filter((e) => e.type === "biberon" && e.consumed !== null && e.consumed !== undefined && Date.now() - new Date(e.ts) < n * DAY);
  const avgBottle = known.length ? Math.round(known.reduce((a, e) => a + e.consumed, 0) / known.length) : null;
  const left = known.length ? Math.round(known.reduce((a, e) => a + Math.max(0, (e.prepared || e.consumed) - e.consumed), 0) / known.length) : null;
  const groups = groupByDay(d.entries.filter((e) => e.type === "biberon").slice(0, 40));
  const stat = (ic, k, v, sub) =>
    `<div class="tile">${bubble(ic, TYPES.biberon.color, 36, 19)}<span class="grow"><div class="k">${k}</div><div class="v">${v}</div>${sub ? `<div class="d">${sub}</div>` : ""}</span></div>`;
  return `<div class="grid two">
    <div class="grid">
      <div class="card">
        ${head("mdi:chart-bar", TYPES.biberon.color, "Lait bu par jour")}
        <div class="seg" style="margin-bottom:12px">${[7, 14, 30]
          .map((k) => `<button class="${n === k ? "on" : ""}" data-act="bottle-days" data-v="${k}">${k} jours</button>`)
          .join("")}</div>
        ${bottleBars(series)}
        <div class="legend"><span><span class="dot" style="background:${TYPES.biberon.color}"></span> bu</span>
          <span><span class="dot" style="background:${tint(TYPES.biberon.color, 30)}"></span> resté dans le biberon</span><span>– – moyenne</span>
          ${series.some((r) => r.pending) ? `<span>? = biberons non remplis</span>` : ""}</div>
      </div>
      <div class="card"><div class="tiles">
        ${stat("mdi:cup-water", "Moyenne / jour", `${avgDay ?? "—"} <small>ml</small>`, complete.length ? `${complete.length} jour${complete.length > 1 ? "s" : ""} complet${complete.length > 1 ? "s" : ""}` : "aucun jour complet")}
        ${stat(TYPES.biberon.icon, "Moyenne / biberon", `${avgBottle ?? "—"} <small>ml</small>`, left !== null ? `reste ${left} ml en moyenne` : "")}
        ${stat("mdi:counter", "Biberons / jour", avgCount !== null ? fmt.num(avgCount) : "—", s.bottles.median_interval_min ? `toutes les ${fmt.dur(s.bottles.median_interval_min)}` : "")}
        ${stat("mdi:clock-outline", "Sur 24 h", `${s.bottles.last24} <small>ml</small>`, avgDay ? `${Math.round((s.bottles.last24 / avgDay) * 100)} % de la moyenne` : "")}
      </div></div>
      <div class="card">${head("mdi:timeline-clock-outline", "#90caf9", "Rythme · 7 jours")}${rhythmChart(d.entries)}
        <div class="legend"><span><span class="dot" style="background:${TYPES.biberon.color}"></span> biberon</span>
          <span><span class="dot" style="background:${TYPES.repas.color};border-radius:2px"></span> repas</span>
          <span><span class="dot" style="background:${tint(TYPES.sommeil.color, 40)}"></span> sommeil</span></div></div>
    </div>
    <div class="card">${head(TYPES.biberon.icon, TYPES.biberon.color, "Derniers biberons", `<button class="pill" data-act="new" data-v="biberon">+ Biberon</button>`)}
      ${
        groups.length
          ? groups
              .map(([day, list]) => `<div class="day-head">${fmt.day(day)}<span class="muted">· ${list.reduce((a, e) => a + (e.consumed || 0), 0)} ml</span></div>${list.map((e) => entryRow(d, e)).join("")}`)
              .join("")
          : `<div class="empty">Aucun biberon noté.</div>`
      }
    </div>
  </div>`;
}

const FOOD_FILTERS = {
  all: "Tous",
  tested: "Testés",
  observation: "Observation",
  reaction: "Réactions",
  jamais: "À découvrir",
};

function foodMatches(p, food) {
  const st = p.data.summary.foods[food.id] || { status: "jamais" };
  const f = p.st.foodFilter;
  if (p.st.allergen && !food.allergens.includes(p.st.allergen)) return false;
  if (f === "tested" && !st.exposures) return false;
  if (f === "observation" && st.status !== "observation") return false;
  if (f === "reaction" && !["reaction", "eviter"].includes(st.status)) return false;
  if (f === "jamais" && st.status !== "jamais") return false;
  const q = fold(p.st.foodSearch.trim());
  if (q && !fold(food.name).includes(q)) return false;
  return true;
}

function foodRow(p, food) {
  const d = p.data;
  const st = d.summary.foods[food.id] || { status: "jamais", exposures: 0 };
  const meta = STATUS[st.status];
  const need = d.settings.tolerance_exposures;
  const dots = Array.from({ length: need }, (_, i) => `<i class="${i < st.exposures ? "f" : ""}"></i>`).join("");
  const mood = st.likes || st.dislikes || st.neutral ? (st.likes >= st.dislikes ? (st.likes >= st.neutral ? "😋" : "😐") : "🙅") : "";
  const allergens = food.allergens.map((a) => d.allergens[a]?.emoji || "").join("");
  return `<button class="food" data-act="food" data-v="${esc(food.id)}">
    <span class="e">${esc(food.emoji)}</span>
    <span class="grow"><div class="t ellipsis">${esc(food.name)} ${allergens ? `<span class="tiny" title="allergène">${allergens}</span>` : ""}</div>
      <div class="s">${st.exposures ? `${st.exposures}× · dernière ${fmt.ago(st.last)}` : "jamais goûté"}${st.override ? " · statut forcé" : ""}</div></span>
    ${st.exposures ? `<span class="dots" style="--dc:${meta.color}">${dots}</span>` : ""}
    ${mood ? `<span>${mood}</span>` : ""}
    <span class="badge" style="--b-bg:${tint(meta.color, 20)};--b-fg:${meta.color}">${meta.short}</span>
  </button>`;
}

function viewFoods(p) {
  const d = p.data;
  const s = d.summary;
  const counts = { all: d.foodList.length, tested: 0, observation: 0, reaction: 0, jamais: 0 };
  for (const f of d.foodList) {
    const st = s.foods[f.id]?.status || "jamais";
    if (s.foods[f.id]?.exposures) counts.tested++;
    if (st === "observation") counts.observation++;
    if (st === "reaction" || st === "eviter") counts.reaction++;
    if (st === "jamais") counts.jamais++;
  }
  const allergens = Object.entries(s.allergens)
    .map(([key, a]) => {
      const meta = STATUS[a.status];
      const info = d.allergens[key];
      const sub = a.status === "jamais" ? "jamais testé" : `${meta.short}${a.days_since !== null ? ` · il y a ${a.days_since} j` : ""}`;
      return `<button class="al ${a.due ? "due" : ""} ${p.st.allergen === key ? "on" : ""}" data-act="allergen" data-v="${key}">
        <span class="e">${info.emoji}</span><span class="grow"><div class="n">${esc(info.name.split(" (")[0])}</div>
        <div class="st" style="color:${a.status === "jamais" ? "var(--cb-muted)" : meta.color}">${sub}${a.due ? " · à redonner" : ""}</div></span></button>`;
    })
    .join("");
  const list = Object.entries(d.categories)
    .map(([key, cat]) => {
      const foods = d.foodList.filter((f) => f.cat === key && foodMatches(p, f));
      if (!foods.length) return "";
      return `<div class="day-head">${cat.emoji} ${esc(cat.name)} <span class="muted">· ${foods.length}</span></div>${foods.map((f) => foodRow(p, f)).join("")}`;
    })
    .join("");
  const firstMeal = d.entries.filter((e) => e.type === "repas").slice(-1)[0];
  const stat = (ic, color, k, v, sub) =>
    `<div class="tile">${bubble(ic, color, 36, 19)}<span class="grow"><div class="k">${k}</div><div class="v">${v}</div><div class="d">${sub}</div></span></div>`;
  return `<div class="grid two">
    <div class="grid">
      <div class="actions" style="grid-template-columns:repeat(3,1fr)">
        <button class="action" data-act="new" data-v="repas">${icon(TYPES.repas.icon, TYPES.repas.color, 28)}<span>Repas</span></button>
        <button class="action" data-act="new" data-v="reaction">${icon(TYPES.reaction.icon, TYPES.reaction.color, 28)}<span>Réaction</span></button>
        <button class="action" data-act="report">${icon("mdi:file-document-outline", "#90caf9", 28)}<span>Rapport</span></button>
      </div>
      ${observationBanner(p)}
      <div class="card">${head("mdi:shield-alert-outline", "#ffca28", "Allergènes majeurs", `${Object.values(s.allergens).filter((a) => a.status !== "jamais").length}/14 testés`)}
        <div class="allergens">${allergens}</div>
        <div class="tiny muted" style="margin-top:10px">Statut d'après les aliments qui contiennent l'allergène. Toucher pour filtrer la liste.</div></div>
      <div class="card"><div class="tiles">
        ${stat("mdi:food-apple-outline", TYPES.repas.color, "Aliments goûtés", s.counts.tested, firstMeal ? `depuis le ${fmt.dateShort(firstMeal.ts)}` : "pas encore commencé")}
        ${stat("mdi:check-decagram-outline", "#66bb6a", "Bien tolérés", Object.values(s.foods).filter((f) => f.status === "tolere").length, `≥ ${d.settings.tolerance_exposures} prises sans réaction`)}
        ${stat(TYPES.reaction.icon, TYPES.reaction.color, "Réactions", s.counts.reactions, `${counts.reaction} aliment(s) concerné(s)`)}
      </div></div>
    </div>
    <div class="card">
      <div class="row" style="margin-bottom:10px"><input class="search grow" type="search" data-f="food-search" placeholder="Rechercher un aliment" value="${esc(p.st.foodSearch)}">
        <button class="round" data-act="food-add" title="Ajouter un aliment">${icon("mdi:plus", "#fff", 22)}</button></div>
      <div class="scroll-x" style="margin-bottom:6px">${Object.entries(FOOD_FILTERS)
        .map(([k, label]) => `<button class="chip ${p.st.foodFilter === k ? "on" : ""}" data-act="food-filter" data-v="${k}">${label} <span style="opacity:.7">${counts[k]}</span></button>`)
        .join("")}${p.st.allergen ? `<button class="chip on" style="--chip-color:${TYPES.reaction.color}" data-act="allergen" data-v="${p.st.allergen}">${d.allergens[p.st.allergen].emoji} ✕</button>` : ""}</div>
      <div data-part="foods">${list || `<div class="empty">Aucun aliment ne correspond.</div>`}</div>
    </div>
  </div>`;
}

function viewHealth(p) {
  const d = p.data;
  const s = d.summary;
  const m = p.st.growth;
  const points = s.growth.filter((g) => g[m]);
  const last = points[points.length - 1];
  const units = { weight: "kg", length: "cm", head: "cm" };
  const names = { weight: "Poids", length: "Taille", head: "Crâne" };
  const extra = p.healthExtra || [];
  const temps = extra.filter((e) => e.type === "temperature").slice(0, 6);
  const reactions = extra.filter((e) => e.type === "reaction");
  const milestones = extra.filter((e) => e.type === "note" && e.milestone);
  const today = startOfDay(new Date());
  const vitDays = new Set(s.care.vitamin_d_days);
  const vit = Array.from({ length: 14 }, (_, i) => {
    const day = new Date(today.getTime() - (13 - i) * DAY);
    return `<span class="${vitDays.has(dayKey(day)) ? "ok" : ""}" title="${fmt.dateShort(day)}">${day.getDate()}</span>`;
  }).join("");
  const plus = (type, extraAttr = "") => `<button class="pill" data-act="new" data-v="${type}" ${extraAttr}>+ Ajouter</button>`;
  return `<div class="grid two">
    <div class="card">
      ${head("mdi:chart-bell-curve-cumulative", TYPES.mesure.color, "Croissance", plus("mesure"))}
      <div class="seg" style="margin-bottom:10px">${Object.entries(names)
        .map(([k, label]) => `<button class="${m === k ? "on" : ""}" data-act="growth" data-v="${k}">${label}</button>`)
        .join("")}</div>
      ${growthChart(d.curves, points, m, s.age.months_float)}
      <div style="margin-top:10px" class="small">${
        last
          ? `Dernière mesure : <b>${fmt.num(last[m], 3)} ${units[m]}</b> le ${fmt.date(last.ts)} · <b>${last[`${m}_p`] !== null ? `${fmt.num(last[`${m}_p`], 0)}ᵉ percentile` : "hors courbe"}</b> (OMS, ${d.baby.sex === "girl" ? "fille" : "garçon"})`
          : `<span class="muted">Aucune mesure : notez celles du carnet de santé (poids, taille, périmètre crânien) pour voir la courbe.</span>`
      }</div>
      ${
        points.length > 1
          ? `<div style="margin-top:6px">${points
              .slice(-4)
              .reverse()
              .map((g) => `<button class="list-item" data-act="edit" data-id="${g.id}"><span class="grow small">${fmt.date(g.ts)}</span><b>${fmt.num(g[m], 3)} ${units[m]}</b><span class="muted small">P${fmt.num(g[`${m}_p`], 0)}</span></button>`)
              .join("")}</div>`
          : ""
      }
    </div>
    <div class="grid">
      ${
        d.settings.vitamin_d
          ? `<div class="card">${head("mdi:white-balance-sunny", "#ffca28", "Vitamine D · 14 jours", s.care.vitamin_d_today ? `<span class="badge" style="--b-bg:${tint(TYPES.soin.color, 25)}">✓ aujourd'hui</span>` : `<button class="pill" data-act="vitd">Donnée ✓</button>`)}<div class="vitd">${vit}</div></div>`
          : ""
      }
      <div class="card">${head(TYPES.soin.icon, TYPES.soin.color, "Médicaments", plus("soin"))}
        ${
          s.care.medicines.length
            ? s.care.medicines
                .map(
                  (med) => `<div class="list-item">${bubble(TYPES.soin.icon, TYPES.soin.color, 40, 21)}
                <span class="grow"><div class="t">${esc(med.name)}</div><div class="s">dernière prise ${fmt.ago(med.last)} (${fmt.time(med.last)})${med.dose ? ` · ${esc(med.dose)}` : ""} · ${med.count_24h}× sur 24 h</div></span>
                <button class="pill" data-act="medicine" data-v="${esc(med.name)}">+ Prise</button></div>`,
                )
                .join("")
            : `<div class="empty">Aucun médicament noté.</div>`
        }</div>
      <div class="card">${head(TYPES.temperature.icon, TYPES.temperature.color, "Températures", plus("temperature"))}
        ${temps.length ? temps.map((e) => entryRow(d, e, { showDay: true })).join("") : `<div class="empty">Aucune prise de température.</div>`}</div>
      <div class="card">${head(TYPES.reaction.icon, TYPES.reaction.color, "Réactions", `${reactions.length}`)}
        ${reactions.length ? reactions.map((e) => entryRow(d, e, { showDay: true })).join("") : `<div class="empty">Aucune réaction notée.</div>`}</div>
      <div class="card">${head("mdi:star-outline", "#ffd54f", "Grandes premières", plus("note", 'data-milestone="1"'))}
        ${milestones.length ? milestones.map((e) => entryRow(d, e, { showDay: true })).join("") : `<div class="empty">Premier sourire, première dent… à noter ici.</div>`}</div>
    </div>
  </div>`;
}

function viewJournal(p) {
  const d = p.data;
  const type = p.st.journalType;
  const all = [...d.entries, ...p.older].filter((e) => !type || e.type === type);
  const groups = groupByDay(all);
  const filters = Object.entries(TYPES)
    .map(([k, t]) => `<button class="chip ${type === k ? "on" : ""}" style="--chip-color:${t.color}" data-act="journal-type" data-v="${k}">${icon(t.icon, type === k ? "#0b1530" : t.color, 17)} ${t.label}</button>`)
    .join("");
  return `<div class="grid">
    <div class="scroll-x"><button class="chip ${!type ? "on" : ""}" data-act="journal-type" data-v="">Tout</button>${filters}</div>
    <div class="card">
      ${groups.length ? groups.map(([day, list]) => `<div class="day-head">${fmt.day(day)}<span class="muted">· ${list.length}</span></div>${list.map((e) => entryRow(d, e)).join("")}`).join("") : `<div class="empty">Rien à afficher.</div>`}
      ${p.noMore ? `<div class="empty small">Début du carnet.</div>` : `<button class="more" data-act="older">Charger les 30 jours précédents</button>`}
    </div>
    <div class="card">${head("mdi:database-outline", "#90caf9", "Données")}
      <div class="small muted" style="margin-bottom:10px">Tout est stocké dans Home Assistant (et donc dans ses sauvegardes). Rien ne part dans le cloud.</div>
      <div class="chips">
        <button class="chip" data-act="export-csv">${icon("mdi:table-arrow-down", "#90caf9", 18)} Tableau CSV</button>
        <button class="chip" data-act="export-json">${icon("mdi:content-save-outline", "#90caf9", 18)} Sauvegarde JSON</button>
        ${d.user.is_admin ? `<button class="chip" data-act="import">${icon("mdi:upload-outline", "#90caf9", 18)} Importer</button>` : ""}
        <button class="chip" data-act="report">${icon("mdi:file-document-outline", "#90caf9", 18)} Rapport pour le médecin</button>
      </div></div>
  </div>`;
}

/* ===== report.js ===== */
/* Fiche aliment, rapport pour le médecin, exports. */

class FoodDetail {
  constructor(ctx, foodId) {
    this.ctx = ctx;
    this.id = foodId;
    const override = this.data.catalog[foodId]?.food_note;
    this.note = override || "";
  }

  get data() {
    return this.ctx.client.data;
  }

  title() {
    const f = this.data.catalog[this.id];
    return `<span>${esc(f?.emoji || "🍽️")}</span>${esc(f?.name || this.id)}`;
  }

  explain(st) {
    const d = this.data;
    switch (st.status) {
      case "jamais":
        return "Pas encore goûté.";
      case "observation":
        return `Introduit ${fmt.when(st.first, mealSlot({ ts: st.first }))}. Observation jusqu'à ${fmt.weekday(st.obs_until)}.`;
      case "introduit":
        return `Introduit sans réaction. « Bien toléré » après ${d.settings.tolerance_exposures} prises (${st.exposures} pour l'instant).`;
      case "tolere":
        return st.override ? "Marqué « toléré » à la main (par exemple après avis médical)." : `${st.exposures} prises sans réaction.`;
      case "reaction":
        return `${st.reactions.length} réaction(s) notée(s). À voir avec le médecin avant de le redonner.`;
      case "eviter":
        return "Marqué « à éviter » (sur avis médical par exemple).";
      default:
        return "";
    }
  }

  body() {
    const d = this.data;
    const food = d.catalog[this.id] || { allergens: [] };
    const st = d.summary.foods[this.id] || { status: "jamais", exposures: 0, reactions: [], likes: 0, neutral: 0, dislikes: 0 };
    const meta = STATUS[st.status];
    const meals = d.entries.filter((e) => e.type === "repas" && (e.items || []).some((i) => i.food === this.id));
    const reactions = d.entries.filter((e) => e.type === "reaction" && (e.foods || []).includes(this.id));
    const override = d.catalog[this.id]?.override || null;
    return `
      <div class="alert" style="--a-bg:${tint(meta.color, 14)};--a-line:${tint(meta.color, 45)};margin-bottom:16px">
        <b style="color:${meta.color}">${meta.label}</b><br>${esc(this.explain(st))}</div>
      <dl class="kv" style="margin:0 0 16px">
        <dt>Prises</dt><dd>${st.exposures}</dd>
        <dt>Première fois</dt><dd>${st.first ? fmt.when(st.first, mealSlot({ ts: st.first })) : "—"}</dd>
        <dt>Dernière fois</dt><dd>${st.last ? `${fmt.ago(st.last)}` : "—"}</dd>
        <dt>Accueil</dt><dd>😋 ${st.likes} · 😐 ${st.neutral} · 🙅 ${st.dislikes}</dd>
        <dt>Allergènes</dt><dd>${food.allergens.length ? food.allergens.map((a) => `${d.allergens[a].emoji} ${esc(d.allergens[a].name)}`).join(", ") : "aucun allergène majeur"}</dd>
      </dl>
      <div class="chips" style="margin-bottom:18px">
        <button class="btn primary" data-act="give">🥄 Noter un repas avec</button>
        <button class="btn" data-act="react">⚠️ Réaction</button>
      </div>
      ${reactions.length ? `<div class="label">Réactions</div>${reactions.map((e) => entryRow(d, e, { showDay: true })).join("")}` : ""}
      <div class="label" style="margin-top:14px">Historique récent</div>
      ${meals.length ? meals.slice(0, 15).map((e) => entryRow(d, e, { showDay: true })).join("") : `<div class="hint">Aucun repas sur les 45 derniers jours.</div>`}
      <div class="field" style="margin-top:20px"><label>Statut</label>
        <div class="seg">
          <button class="${!override ? "on" : ""}" data-act="override" data-v="">Automatique</button>
          <button class="${override === "tolere" ? "on" : ""}" data-act="override" data-v="tolere">Toléré ✓</button>
          <button class="${override === "eviter" ? "on" : ""}" data-act="override" data-v="eviter">À éviter</button>
        </div>
        <div class="hint">À forcer après un avis médical (test chez l'allergologue, éviction…).</div></div>
      <div class="field"><label>Note sur l'aliment</label>
        <textarea data-f="note" placeholder="Ex. mixé avec du lait, à redonner cuit…">${esc(this.note)}</textarea>
        <button class="chip" style="margin-top:8px" data-act="save-note">Enregistrer la note</button></div>
      ${food.custom ? `<button class="chip outline" data-act="edit-food">✏️ Modifier cet aliment</button>` : ""}`;
  }

  footer() {
    return "";
  }

  input(field, value) {
    this.note = value;
    return false;
  }

  async handle(act, el) {
    const d = this.data;
    const override = d.catalog[this.id]?.override || null;
    if (act === "give") {
      this.sheet.close();
      openEntry(this.ctx, "repas", { items: [{ food: this.id, qty: 1, unit: "cuilleres", accept: null }] });
      return false;
    }
    if (act === "react") {
      this.sheet.close();
      openEntry(this.ctx, "reaction", { foods: [this.id] });
      return false;
    }
    if (act === "override") {
      await this.ctx.client.override(this.id, el.dataset.v || null, this.note || null);
      toast("Statut mis à jour");
      return true;
    }
    if (act === "save-note") {
      await this.ctx.client.override(this.id, override, this.note || null);
      toast("Note enregistrée");
      return true;
    }
    if (act === "edit") {
      const entry = d.byId.get(el.dataset.id);
      if (entry) openEntry(this.ctx, entry);
      return false;
    }
    if (act === "edit-food") {
      this.sheet.close();
      CarnetSheet.open(new FoodForm(this.ctx, { ...d.catalog[this.id] }));
      return false;
    }
    return false;
  }
}

/* Rapport (allergologue, pédiatre). */
async function buildReport(client) {
  const d = client.data;
  const all = (await client.entries({ limit: 20000 })).entries;
  const s = d.summary;
  const born = new Date(`${d.baby.birth_date}T12:00:00`);
  const foods = Object.entries(s.foods)
    .filter(([, st]) => st.exposures || st.reactions.length || st.override)
    .sort((a, b) => (a[1].first || "9").localeCompare(b[1].first || "9"));
  const reactions = all.filter((e) => e.type === "reaction").reverse();
  const meals = all.filter((e) => e.type === "repas");
  const firstMeal = meals[meals.length - 1];
  const acc = (st) => [st.likes ? `😋${st.likes}` : "", st.neutral ? `😐${st.neutral}` : "", st.dislikes ? `🙅${st.dislikes}` : ""].filter(Boolean).join(" ");
  const row = (cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
  const head = (cells) => `<tr>${cells.map((c) => `<th>${c}</th>`).join("")}</tr>`;
  const growth = s.growth.slice(-6);
  const avoid = foods.filter(([, st]) => st.status === "eviter" || st.status === "reaction");
  const html = `
    <header>
      <h1>Carnet de ${esc(d.baby.name)}</h1>
      <p>${d.baby.sex === "girl" ? "Née" : "Né"} le ${fmt.date(born)} · ${fmt.age(s.age)} · document du ${fmt.date(new Date())}</p>
    </header>
    <section><h2>Diversification</h2>
      <p>${firstMeal ? `Commencée le <b>${fmt.date(firstMeal.ts)}</b>` : "Pas encore commencée"} · <b>${s.counts.tested}</b> aliment(s) goûté(s) · ${s.counts.reactions} réaction(s) notée(s).
      Règle suivie : un nouvel aliment à la fois, observation de ${d.settings.observation_days} jours.</p>
      ${
        avoid.length
          ? `<p class="warn"><b>À éviter / réaction :</b> ${avoid
              .map(([id, st]) => `${esc(foodName(d, id))} (${STATUS[st.status].short.toLowerCase()}${d.catalog[id]?.food_note ? ` : ${esc(d.catalog[id].food_note)}` : ""})`)
              .join(" ; ")}</p>`
          : ""
      }
    </section>
    <section><h2>Allergènes majeurs</h2>
      <table>${head(["Allergène", "Statut", "Aliments testés", "Dernière fois"])}
      ${Object.entries(s.allergens)
        .map(([k, a]) =>
          row([
            `${d.allergens[k].emoji} ${esc(d.allergens[k].name)}`,
            a.status === "jamais" ? "<span class='muted'>non testé</span>" : STATUS[a.status].short,
            a.tested.map((id) => esc(foodName(d, id))).join(", ") || "—",
            a.last ? fmt.date(a.last) : "—",
          ]),
        )
        .join("")}</table></section>
    <section><h2>Aliments introduits (${foods.length})</h2>
      <table>${head(["Aliment", "1ʳᵉ fois", "Prises", "Dernière", "Statut", "Accueil"])}
      ${foods
        .map(([id, st]) =>
          row([
            `${esc(foodEmoji(d, id))} ${esc(foodName(d, id))}${(d.catalog[id]?.allergens || []).length ? ` <small>(${d.catalog[id].allergens.map((a) => esc(d.allergens[a].name.split(" (")[0])).join(", ")})</small>` : ""}`,
            st.first ? fmt.date(st.first) : "—",
            st.exposures,
            st.last ? fmt.date(st.last) : "—",
            STATUS[st.status].short,
            acc(st),
          ]),
        )
        .join("")}</table></section>
    <section><h2>Réactions (${reactions.length})</h2>
      ${
        reactions.length
          ? `<table>${head(["Date", "Aliments suspectés", "Symptômes", "Gravité", "Délai", "Traitement / notes"])}
        ${reactions
          .map((e) =>
            row([
              `${fmt.date(e.ts)} ${fmt.time(e.ts)}`,
              (e.foods || []).map((f) => esc(foodName(d, f))).join(", ") || "—",
              (e.symptoms || []).map((x) => esc(SYMPTOMS[x] || x)).join(", ") || "—",
              SEVERITY[e.severity] || "—",
              e.onset !== null && e.onset !== undefined ? fmt.dur(e.onset) : "—",
              [e.treatment, e.note].filter(Boolean).map(esc).join(" · ") || "—",
            ]),
          )
          .join("")}</table>`
          : "<p>Aucune réaction notée.</p>"
      }</section>
    ${
      growth.length
        ? `<section><h2>Croissance (OMS)</h2><table>${head(["Date", "Poids", "Taille", "Périmètre crânien"])}
      ${growth
        .map((g) =>
          row([
            fmt.date(g.ts),
            g.weight ? `${fmt.num(g.weight, 3)} kg <small>P${fmt.num(g.weight_p, 0)}</small>` : "—",
            g.length ? `${fmt.num(g.length)} cm <small>P${fmt.num(g.length_p, 0)}</small>` : "—",
            g.head ? `${fmt.num(g.head)} cm <small>P${fmt.num(g.head_p, 0)}</small>` : "—",
          ]),
        )
        .join("")}</table></section>`
        : ""
    }
    <section><h2>Lait (7 derniers jours)</h2>
      <p>Moyenne : <b>${s.bottles.avg_day_7 ?? "—"} ml/jour</b>, ${s.bottles.avg_bottle_7 ?? "—"} ml par biberon${s.bottles.median_interval_min ? `, toutes les ${fmt.dur(s.bottles.median_interval_min)} environ` : ""}.</p></section>
    <footer>Informations saisies par les parents dans le Carnet de bébé (Home Assistant).</footer>`;
  const text = html
    .replace(/<\/(tr|p|h1|h2|header|section)>/g, "\n")
    .replace(/<\/t[dh]>/g, " | ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n\s+/g, "\n")
    .trim();
  return { html, text };
}

const REPORT_CSS = `
  body { font: 13px/1.45 -apple-system, system-ui, Roboto, sans-serif; color: #111; margin: 24px; }
  h1 { font-size: 22px; margin: 0; } header p { margin: 4px 0 16px; color: #555; }
  h2 { font-size: 15px; margin: 20px 0 8px; border-bottom: 2px solid #eee; padding-bottom: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { text-align: left; padding: 5px 6px; border-bottom: 1px solid #e5e5e5; vertical-align: top; }
  th { background: #f6f6f6; font-weight: 650; }
  small, .muted { color: #777; }
  .warn { background: #fef2f2; border: 1px solid #fecaca; padding: 8px 10px; border-radius: 6px; }
  footer { margin-top: 24px; color: #888; font-size: 11px; }
  @media print { body { margin: 0; } section { break-inside: avoid; } }
`;

const REPORT_CSS_SCOPED = `
  .report h1 { font-size: 20px; margin: 10px 0 0; } .report header p { margin: 4px 0 12px; color: #555; }
  .report h2 { font-size: 14px; margin: 18px 0 8px; border-bottom: 2px solid #eee; padding-bottom: 4px; }
  .report table { width: 100%; border-collapse: collapse; font-size: 12px; display: block; overflow-x: auto; }
  .report th, .report td { text-align: left; padding: 5px 6px; border-bottom: 1px solid #e5e5e5; vertical-align: top; }
  .report th { background: #f6f6f6; font-weight: 650; white-space: nowrap; }
  .report small, .report .muted { color: #777; }
  .report .warn { background: #fef2f2; border: 1px solid #fecaca; padding: 8px 10px; border-radius: 6px; }
  .report footer { margin: 18px 0 8px; color: #888; font-size: 11px; }
`;

class ReportSheet {
  constructor(ctx) {
    this.ctx = ctx;
    this.report = null;
    buildReport(ctx.client).then((r) => {
      this.report = r;
      this.sheet?.render();
    });
  }

  title() {
    return `${bubble("mdi:file-document-outline", "#90caf9", 38, 21)}Rapport pour le médecin`;
  }

  body() {
    if (!this.report) return `<div class="empty">Préparation…</div>`;
    return `<div class="hint" style="margin-bottom:12px">Résumé de la diversification, des allergènes, des réactions et de la croissance, à montrer au pédiatre ou à l'allergologue.</div>
      <div class="report" style="background:#fff;color:#111;border-radius:12px;padding:4px 12px;border:1px solid var(--cb-line);font-size:13px;line-height:1.45">
        <style>${REPORT_CSS_SCOPED}</style>${this.report.html}</div>`;
  }

  footer() {
    if (!this.report) return "";
    const share = navigator.share ? `<button class="btn" data-act="share">Partager</button>` : "";
    return `<button class="btn" data-act="copy">Copier</button>${share}<button class="btn primary" data-act="print">Imprimer / PDF</button>`;
  }

  input() {
    return false;
  }

  async handle(act) {
    const { html, text } = this.report;
    const doc = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Carnet de ${esc(this.ctx.client.data.baby.name)}</title><style>${REPORT_CSS}</style></head><body>${html}</body></html>`;
    if (act === "copy") {
      await navigator.clipboard.writeText(text);
      toast("Rapport copié");
    }
    if (act === "share") {
      try {
        const file = new File([doc], `carnet-${dayKey(new Date())}.html`, { type: "text/html" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: "Carnet de bébé" });
        else await navigator.share({ title: "Carnet de bébé", text });
      } catch (err) {
        if (err.name !== "AbortError") toast("Partage impossible");
      }
    }
    if (act === "print") {
      const frame = document.createElement("iframe");
      frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
      document.body.appendChild(frame);
      frame.contentDocument.open();
      frame.contentDocument.write(doc);
      frame.contentDocument.close();
      setTimeout(() => {
        try {
          frame.contentWindow.focus();
          frame.contentWindow.print();
        } catch (err) {
          downloadFile(`carnet-${dayKey(new Date())}.html`, doc, "text/html");
        }
        setTimeout(() => frame.remove(), 60000);
      }, 250);
    }
    return false;
  }
}

async function downloadFile(name, content, mime) {
  // Sur téléphone, la feuille « Partager » d'iOS (Enregistrer dans Fichiers, Mail…) : un téléchargement
  // peut être ignoré par l'app Home Assistant. Sur ordinateur, téléchargement classique.
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare) {
    const file = new File([content], name, { type: mime });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }
  }
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 2000);
}

async function exportCsv(client) {
  const d = client.data;
  const all = (await client.entries({ limit: 20000 })).entries;
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    ["Date", "Heure", "Type", "Résumé", "Détails", `Réglage (${doseUnit(d.settings)})`, "Préparé (ml)", "Bu (ml)", "Par", "Note"].map(cell).join(";"),
  ];
  for (const e of all) {
    lines.push(
      [
        dayKey(e.ts),
        entryTime(e),
        TYPES[e.type]?.label || e.type,
        entryTitle(d, e),
        entryDetail(d, e),
        e.type === "biberon" ? (e.dose ?? "") : "",
        e.type === "biberon" ? e.prepared : "",
        e.type === "biberon" ? e.consumed : "",
        e.updated_by || e.by_name || "",
        e.note || "",
      ]
        .map(cell)
        .join(";"),
    );
  }
  await downloadFile(`carnet-${fold(d.baby.name)}-${dayKey(new Date())}.csv`, `﻿${lines.join("\r\n")}`, "text/csv");
}

async function exportJson(client) {
  const data = await client.exportData();
  await downloadFile(`carnet-${fold(client.data.baby.name)}-${dayKey(new Date())}.json`, JSON.stringify(data, null, 1), "application/json");
}

function importJson(client) {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = "application/json,.json";
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const result = await client.importData(data);
      toast(`${result.added} entrée(s) ajoutée(s)`);
    } catch (err) {
      toast(`Import impossible : ${err.message || err}`);
    }
  };
  input.click();
}

/* ===== barcode.js ===== */
/* Lecture d'un code-barres (EAN-13, UPC-A, EAN-8) sur une photo, sans bibliothèque ni service extérieur.
   Principe : lignes de balayage horizontales puis verticales, seuil local, largeurs des barres comparées aux motifs
   EAN (comme ZXing), somme de contrôle vérifiée, vote entre les lignes. */

const EAN_L = [
  [3, 2, 1, 1],
  [2, 2, 2, 1],
  [2, 1, 2, 2],
  [1, 4, 1, 1],
  [1, 1, 3, 2],
  [1, 2, 3, 1],
  [1, 1, 1, 4],
  [1, 3, 1, 2],
  [1, 2, 1, 3],
  [3, 1, 1, 2],
];
const EAN_G = EAN_L.map((p) => [...p].reverse());
/* Parité des 6 chiffres de gauche (L = 0, G = 1) → premier chiffre de l'EAN-13 */
const EAN_FIRST = ["000000", "001011", "001101", "001110", "010011", "011001", "011100", "010101", "010110", "011010"];
const MAX_DIGIT_VARIANCE = 0.48; // écart moyen toléré par module (ZXing)
const MAX_RUN_VARIANCE = 0.7; // écart toléré sur une barre

function eanChecksumOk(digits) {
  const d = digits.split("").map(Number);
  const check = d.pop();
  const sum = d.reverse().reduce((acc, n, i) => acc + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/* Écart entre des largeurs mesurées et un motif (en modules), ou Infinity si trop différent. */
function patternVariance(widths, pattern) {
  const total = widths.reduce((a, b) => a + b, 0);
  const modules = pattern.reduce((a, b) => a + b, 0);
  if (total < modules) return Infinity;
  const unit = total / modules;
  let variance = 0;
  for (let i = 0; i < widths.length; i++) {
    const v = Math.abs(widths[i] - pattern[i] * unit) / unit;
    if (v > MAX_RUN_VARIANCE * (pattern[i] > 1 ? 1.6 : 1)) return Infinity;
    variance += v;
  }
  return variance / widths.length;
}

function bestDigit(widths, tables) {
  let best = null;
  tables.forEach((table, parity) => {
    table.forEach((pattern, digit) => {
      const v = patternVariance(widths, pattern);
      if (v < MAX_DIGIT_VARIANCE && (!best || v < best.v)) best = { digit, parity, v };
    });
  });
  return best;
}

function guardOk(widths, unit) {
  return widths.every((w) => w > unit * 0.35 && w < unit * 2.1);
}

/* runs : largeurs alternées en commençant par une barre (sombre) à l'indice 0. */
function decodeEan13At(runs, i) {
  if (i + 59 > runs.length) return null;
  const seg = runs.slice(i, i + 59);
  const unit = seg.reduce((a, b) => a + b, 0) / 95;
  if (!guardOk(seg.slice(0, 3), unit) || !guardOk(seg.slice(27, 32), unit) || !guardOk(seg.slice(56, 59), unit)) return null;
  // marge claire avant et après (au moins 3 modules : on tolère une photo serrée)
  if (i > 0 && runs[i - 1] < unit * 3) return null;
  if (i + 59 < runs.length && runs[i + 59] < unit * 3) return null;
  let parity = "";
  let digits = "";
  for (let k = 0; k < 6; k++) {
    const d = bestDigit(seg.slice(3 + k * 4, 7 + k * 4), [EAN_L, EAN_G]);
    if (!d) return null;
    digits += d.digit;
    parity += d.parity;
  }
  for (let k = 0; k < 6; k++) {
    const d = bestDigit(seg.slice(32 + k * 4, 36 + k * 4), [EAN_L]);
    if (!d) return null;
    digits += d.digit;
  }
  const first = EAN_FIRST.indexOf(parity);
  if (first < 0) return null;
  const code = `${first}${digits}`;
  return eanChecksumOk(code) ? code : null;
}

function decodeEan8At(runs, i) {
  if (i + 43 > runs.length) return null;
  const seg = runs.slice(i, i + 43);
  const unit = seg.reduce((a, b) => a + b, 0) / 67;
  if (!guardOk(seg.slice(0, 3), unit) || !guardOk(seg.slice(19, 24), unit) || !guardOk(seg.slice(40, 43), unit)) return null;
  if (i > 0 && runs[i - 1] < unit * 3) return null;
  if (i + 43 < runs.length && runs[i + 43] < unit * 3) return null;
  let digits = "";
  for (let k = 0; k < 4; k++) {
    const d = bestDigit(seg.slice(3 + k * 4, 7 + k * 4), [EAN_L]);
    if (!d) return null;
    digits += d.digit;
  }
  for (let k = 0; k < 4; k++) {
    const d = bestDigit(seg.slice(24 + k * 4, 28 + k * 4), [EAN_L]);
    if (!d) return null;
    digits += d.digit;
  }
  return eanChecksumOk(digits) ? digits : null;
}

/* Ligne de luminance → largeurs alternées (claire d'abord) avec un seuil local (moyenne glissante).
   Plusieurs réglages sont essayés : seuil fin (barres fines un peu floues) ou prudent (grain de la photo). */
function lineRuns(line, offsetFrac, smooth) {
  const n = line.length;
  let src = line;
  if (smooth) {
    src = new Float32Array(n);
    for (let i = 0; i < n; i++) src[i] = (line[Math.max(0, i - 1)] + 2 * line[i] + line[Math.min(n - 1, i + 1)]) / 4;
  }
  let lo = 255;
  let hi = 0;
  for (let i = 0; i < n; i++) {
    if (src[i] < lo) lo = src[i];
    if (src[i] > hi) hi = src[i];
  }
  const offset = Math.max(0.5, (hi - lo) * offsetFrac);
  const win = Math.max(15, Math.round(n / 12));
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + src[i];
  const runs = [];
  let prev = -1;
  let start = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - win);
    const b = Math.min(n, i + win + 1);
    const dark = src[i] < (prefix[b] - prefix[a]) / (b - a) - offset ? 1 : 0;
    if (i === 0) {
      if (dark) runs.push(0); // toujours commencer par une zone claire (éventuellement vide)
    } else if (dark !== prev) {
      runs.push(i - start);
      start = i;
    }
    prev = dark;
  }
  runs.push(n - start);
  return runs; // indices pairs = clair, impairs = sombre
}

const LINE_SETTINGS = [
  [0.005, false],
  [0.04, false],
  [0.02, true],
];

function decodeRuns(runs, votes) {
  for (const seq of [runs, [...runs].reverse()]) {
    const darkParity = seq === runs ? 1 : runs.length % 2;
    for (let i = darkParity; i < seq.length; i += 2) {
      const code = decodeEan13At(seq, i) || decodeEan8At(seq, i);
      if (code) {
        votes.set(code, (votes.get(code) || 0) + 1);
        i += 40;
      }
    }
  }
}

function decodeLine(line, votes) {
  for (const [offset, smooth] of LINE_SETTINGS) decodeRuns(lineRuns(line, offset, smooth), votes);
}

/* Lignes de balayage dans 12 directions (tous les 15°), chaque échantillon moyenné avec son voisin parallèle. */
function scanLuminance(lum, w, h, votes, lines = 60) {
  const cx = w / 2;
  const cy = h / 2;
  const half = Math.hypot(w, h) / 2;
  for (let step = 0; step < 12; step++) {
    const ang = (step * Math.PI) / 12;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const px = Math.round(-dy);
    const py = Math.round(dx);
    for (let k = 1; k < lines; k++) {
      const off = ((k / lines) * 2 - 1) * half * 0.9;
      const ox = cx - dy * off;
      const oy = cy + dx * off;
      const samples = [];
      for (let t = -half; t <= half; t += 1) {
        const x = Math.round(ox + dx * t);
        const y = Math.round(oy + dy * t);
        if (x < 0 || y < 0 || x >= w || y >= h) {
          if (samples.length) break;
          continue;
        }
        const x2 = Math.min(w - 1, Math.max(0, x + px));
        const y2 = Math.min(h - 1, Math.max(0, y + py));
        samples.push((lum[y * w + x] + lum[y2 * w + x2]) / 2);
      }
      if (samples.length > 120) decodeLine(samples, votes);
    }
  }
}

function luminance(source, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const w = Math.max(1, Math.round(source.width * scale));
  const h = Math.max(1, Math.round(source.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0, j = 0; j < lum.length; i += 4, j++) lum[j] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  return { lum, w, h, full: scale === 1 };
}

/* Image (ImageBitmap, HTMLImageElement ou canvas) → code lu, ou null. Deuxième passe en plus grand si besoin. */
function decodeBarcodeImage(source) {
  for (const maxSide of [1600, 3200]) {
    const { lum, w, h, full } = luminance(source, maxSide);
    const votes = new Map();
    scanLuminance(lum, w, h, votes);
    let best = null;
    for (const [code, n] of votes) if (!best || n > best.n) best = { code, n };
    if (best) return best.code;
    if (full) break; // l'image n'est pas plus grande : inutile de recommencer
  }
  return null;
}

/* Fichier (photo de l'appareil) → code lu, ou null. */
async function decodeBarcodeFile(file) {
  if (!file) return null;
  let source;
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (err) {
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(e);
      };
      img.src = url;
    });
  }
  return decodeBarcodeImage(source);
}

/* ===== rappels.js ===== */
/* Onglet « Rappels » : veille RappelConso des marques et produits de bébé (fiches, marques, produits). */

const RECALL_LEVELS = {
  lot: { label: "Votre lot est concerné", short: "Votre lot", color: "#ff6e6e", icon: "mdi:alert-octagon-outline" },
  reference: { label: "Votre référence est concernée", short: "Votre référence", color: "#ffb74d", icon: "mdi:barcode" },
  marque: { label: "Une de vos marques", short: "Votre marque", color: "#90caf9", icon: "mdi:tag-outline" },
};
const RECALL_STATUS = {
  nouveau: { label: "À vérifier", color: "#ffca28" },
  je_l_ai: { label: "Chez nous", color: "#ff8a65" },
  pas_chez_nous: { label: "Pas chez nous", color: "#81c784" },
  regle: { label: "Réglé", color: "#81c784" },
};
const RECALL_DATES = { "date limite de consommation": "DLC", "date de durabilité minimale": "DDM" };

const RECALL_CSS = `
  .rc-card { background: var(--g-inner); border: 1px solid rgba(255,255,255,.09); border-radius: 22px; padding: 12px; }
  .rc-card + .rc-card { margin-top: 10px; }
  .rc-card.crit { border-color: rgba(255,110,110,.85); box-shadow: 0 0 0 1px rgba(255,110,110,.35), 0 0 22px rgba(255,82,82,.25); }
  .rc-card.ours { border-color: rgba(255,138,101,.6); }
  .rc-top { display: flex; gap: 12px; align-items: flex-start; width: 100%; text-align: left; }
  .rc-img, .rc-thumb { position: relative; flex: none; display: grid; place-items: center; overflow: hidden;
    width: 64px; height: 64px; border-radius: 14px; background: rgba(255,255,255,.06); }
  .rc-thumb { width: 44px; height: 44px; border-radius: 12px; }
  .rc-img img, .rc-thumb img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; background: #fff; }
  .rc-brand { font-size: 12.5px; font-weight: 700; color: var(--cb-muted); letter-spacing: .2px; }
  .rc-title { font-size: 15.5px; font-weight: 700; line-height: 1.25; margin-top: 2px; }
  .rc-badges { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
  .rc-text { font-size: 13.5px; line-height: 1.4; margin-top: 10px; color: rgba(255,255,255,.88); }
  .rc-text b { color: #fff; }
  .rc-ids { font-size: 12.5px; color: var(--cb-muted); margin-top: 8px; line-height: 1.45; font-variant-numeric: tabular-nums; }
  .rc-acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
  .rc-acts .btn { min-height: 42px; padding: 8px 14px; font-size: 14px; }
  .rc-acts .btn.no { background: rgba(129,199,132,.16); border-color: rgba(129,199,132,.45); }
  .rc-acts .btn.yes { background: rgba(255,138,101,.18); border-color: rgba(255,138,101,.55); }
  .rc-acts a { color: #90caf9; font-weight: 700; font-size: 13.5px; text-decoration: none; margin-left: auto; padding: 6px 2px; }
  .rc-more { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--cb-line); display: grid; gap: 8px; font-size: 13.5px; line-height: 1.45; }
  .rc-more .k { color: var(--cb-muted); font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .4px; }
  .rc-row { display: flex; align-items: center; gap: 12px; padding: 9px 2px; border-bottom: 1px solid var(--cb-line); width: 100%; text-align: left; color: inherit; text-decoration: none; }
  .rc-row:last-child { border-bottom: 0; }
  .rc-status { display: flex; align-items: center; gap: 12px; }
  .rc-status .big { font-size: 16px; font-weight: 800; }
  .rc-banner { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; }
  .rc-empty-ok { display: flex; align-items: center; gap: 12px; padding: 6px 2px; }
  .rc-sources { font-size: 12px; color: var(--cb-muted); line-height: 1.5; }
  .photo-btn { position: relative; overflow: hidden; cursor: pointer; }
  .photo-native { position: absolute; inset: 0; width: 100%; height: 100%; min-height: 0; margin: 0; padding: 0; border: 0;
    opacity: 0.011; font-size: 16px; cursor: pointer; z-index: 1; }
  .rc-scan-row { display: grid; grid-template-columns: 1fr auto; gap: 8px; margin-top: 12px; }
  .rc-scan-row .btn { width: 100%; }
  .rc-sources a { color: #90caf9; }
`;

/* Formulaires (marque, produit) : petits compléments au style des fenêtres */
const RECALL_SHEET_CSS = `<style>
  .lot-row { display: grid; grid-template-columns: 1fr 150px 42px; gap: 8px; margin-bottom: 8px; align-items: center; }
  .lot-row .mini { height: 46px; }
  .sugg { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .gtin-row { display: flex; gap: 8px; }
  .gtin-row input { flex: 1; font-variant-numeric: tabular-nums; letter-spacing: .5px; }
  .gtin-row .chip { flex: none; min-height: 46px; }
  .ok { color: #81c784; } .warn { color: #ffca28; }
  .photo-btn { position: relative; overflow: hidden; cursor: pointer; }
  .photo-native { position: absolute; inset: 0; width: 100%; height: 100%; min-height: 0; margin: 0; padding: 0; border: 0;
    opacity: 0.011; font-size: 16px; cursor: pointer; z-index: 1; }
  .scan-card { display: flex; gap: 12px; align-items: center; padding: 10px 12px; border-radius: 16px; margin-bottom: 14px;
    background: rgba(8,14,30,.45); border: 1px solid rgba(255,255,255,.12); }
  .scan-card img { width: 56px; height: 56px; border-radius: 12px; object-fit: cover; background: #fff; flex: none; }
  .scan-card .t { font-weight: 700; }
  .known { margin-bottom: 14px; }
  .known a { color: #90caf9; }
</style>`;

function safeUrl(url) {
  const u = String(url || "");
  return /^https:\/\/([a-z0-9-]+\.)*gouv\.fr\//i.test(u) ? u : null;
}

function capFirst(text) {
  const s = String(text || "").replace(/\s*¤\s*/g, " · ").trim();
  return s ? s[0].toUpperCase() + s.slice(1) : "";
}

function titleCase(text) {
  return String(text || "")
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
}

function splitPipes(value) {
  return String(value || "")
    .split(/[|¤]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/* Chiffre de contrôle d'un code-barres EAN-8, UPC-A, EAN-13, GTIN-14. */
function gtinValid(code) {
  const d = String(code || "").replace(/\D/g, "");
  if (![8, 12, 13, 14].includes(d.length)) return false;
  const digits = d.split("").map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((acc, n, i) => acc + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/* Photo du produit posée sur une icône : si elle ne charge pas (site en maintenance…), l'icône reste. */
function recallPic(url, cls = "rc-img", size = 28) {
  const src = safeUrl(url);
  return `<span class="${cls}">${icon("mdi:package-variant", "#90caf9", size)}${
    src ? `<img data-rc-pic src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""
  }</span>`;
}

function needsFamily(f) {
  return f.statut === "je_l_ai" || (f.statut === "nouveau" && !f.bilan);
}

function recallRank(f) {
  const m = f.match || {};
  const level = m.critique ? 0 : { lot: 1, reference: 2, marque: 3 }[m.niveau] ?? 3;
  return (f.statut === "je_l_ai" ? 0 : 10) + level - (m.urgent ? 0.5 : 0);
}

function sortRecalls(list) {
  return [...list].sort(
    (a, b) => recallRank(a) - recallRank(b) || String(b.rec.date_publication || "").localeCompare(String(a.rec.date_publication || "")),
  );
}

function recallBrand(r, f) {
  const names = (f.match.marques || []).map((id) => r.marques.find((b) => b.id === id)?.name).filter(Boolean);
  return names.length ? names.join(", ") : titleCase(f.rec.marque_produit || "");
}

function recallProducts(r, f) {
  return (f.match.produits || []).map((id) => r.produits.find((p) => p.id === id)?.name).filter(Boolean);
}

function recallImages(rec) {
  return splitPipes(rec.liens_vers_les_images).map(safeUrl).filter(Boolean);
}

/* « Code-barres 3350033877672 · lot 26245pc · DLC 30 mai 2027 », une ligne par produit visé. */
function recallIdents(rec, limit = 3) {
  const raw = Array.isArray(rec.identification_produits) ? rec.identification_produits : rec.identification_produits ? [rec.identification_produits] : [];
  const lines = raw.map((s) => {
    const [gtin, lot, type, d1, d2] = `${s}$$$$`.split("$");
    const parts = [];
    if (gtin.trim()) parts.push(`Code-barres ${gtin.trim()}`);
    if (lot.trim()) parts.push(/^tous/i.test(lot.trim()) ? capFirst(lot.trim()) : `lot ${lot.trim()}`);
    const kind = RECALL_DATES[type.trim()];
    if (kind && d1) parts.push(`${kind} ${d2 ? `du ${fmt.date(d1)} au ${fmt.date(d2)}` : fmt.date(d1)}`);
    return parts.join(" · ");
  });
  const shown = lines.filter(Boolean).slice(0, limit);
  const more = lines.filter(Boolean).length - shown.length;
  return shown.map(esc).join("<br>") + (more > 0 ? `<br>+ ${more} autre${more > 1 ? "s" : ""} (voir la fiche)` : "");
}

function recallBadges(f) {
  const m = f.match || {};
  const lv = RECALL_LEVELS[m.niveau] || RECALL_LEVELS.marque;
  const badges = [];
  if (m.critique) badges.push(`<span class="badge" style="--b-bg:rgba(255,82,82,.85);--b-fg:#fff">🚨 Urgent · votre lot</span>`);
  else badges.push(`<span class="badge" style="--b-bg:${tint(lv.color, 26)}">${icon(lv.icon, lv.color, 14)} ${esc(lv.short)}</span>`);
  if (m.urgent && !m.critique) badges.push(`<span class="badge" style="--b-bg:rgba(255,112,67,.22)">Danger pour la santé</span>`);
  if (m.niveau === "reference" && m.lot === "non_concerne") badges.push(`<span class="badge" style="--b-bg:rgba(129,199,132,.2)">Vos lots notés : pas dans la liste</span>`);
  if (f.bilan && f.statut === "nouveau") badges.push(`<span class="badge">Bilan</span>`);
  if (f.statut !== "nouveau") {
    const st = RECALL_STATUS[f.statut];
    badges.push(`<span class="badge" style="--b-bg:${tint(st.color, 24)}">${esc(st.label)}${f.decide_par ? ` · ${esc(f.decide_par)}` : ""}</span>`);
  }
  if (f.rouverte) badges.push(`<span class="badge" style="--b-bg:rgba(255,202,40,.22)">Rouverte : votre lot y est</span>`);
  return badges.join("");
}

function recallCard(p, f, { compact = false } = {}) {
  const r = p.data.rappels;
  const rec = f.rec;
  const m = f.match || {};
  const open = p.st.rcOpen === f.numero;
  const img = recallImages(rec)[0];
  const products = recallProducts(r, f);
  const published = rec.date_publication ? fmt.dateShort(rec.date_publication) : "";
  const todo = splitPipes(rec.conduites_a_tenir_par_le_consommateur).map((s) => s.toLowerCase());
  const motif = capFirst(rec.motif_rappel);
  const link = safeUrl(rec.lien_vers_la_fiche_rappel);
  const pdf = safeUrl(rec.lien_vers_affichette_pdf);
  const st = f.statut;
  const acts =
    st === "nouveau"
      ? `<button class="btn no" data-act="rc-status" data-v="pas_chez_nous" data-id="${esc(f.numero)}">Pas chez nous</button>
         <button class="btn yes" data-act="rc-status" data-v="je_l_ai" data-id="${esc(f.numero)}">Je l'ai</button>`
      : st === "je_l_ai"
        ? `<button class="btn primary" data-act="rc-status" data-v="regle" data-id="${esc(f.numero)}">Réglé ✓</button>
           <button class="btn no" data-act="rc-status" data-v="pas_chez_nous" data-id="${esc(f.numero)}">Finalement non</button>`
        : `<button class="btn" data-act="rc-status" data-v="nouveau" data-id="${esc(f.numero)}">Remettre à vérifier</button>`;
  const more = [];
  if (st === "je_l_ai" || open) {
    if (rec.modalites_de_compensation) more.push(`<div><div class="k">Compensation</div>${esc(capFirst(rec.modalites_de_compensation))}</div>`);
    if (rec.numero_contact) {
      const tel = String(rec.numero_contact).replace(/[^\d+]/g, "");
      more.push(`<div><div class="k">Service consommateur</div><a href="tel:${esc(tel)}" style="color:#90caf9">${esc(rec.numero_contact)}</a></div>`);
    }
    if (rec.date_de_fin_de_la_procedure_de_rappel) more.push(`<div><div class="k">Rappel jusqu'au</div>${esc(fmt.date(rec.date_de_fin_de_la_procedure_de_rappel))}</div>`);
  }
  if (open) {
    if (rec.description_complementaire_risque) more.push(`<div><div class="k">Risque</div>${esc(capFirst(rec.description_complementaire_risque))}</div>`);
    if (rec.preconisations_sanitaires) more.push(`<div><div class="k">Santé</div>${esc(capFirst(rec.preconisations_sanitaires))}</div>`);
    if (rec.informations_complementaires_publiques) more.push(`<div><div class="k">Informations</div>${esc(capFirst(rec.informations_complementaires_publiques))}</div>`);
    if (rec.modeles_ou_references) more.push(`<div><div class="k">Modèles, références</div>${esc(capFirst(rec.modeles_ou_references))}</div>`);
    if (rec.distributeurs) more.push(`<div><div class="k">Vendu chez</div>${esc(capFirst(rec.distributeurs))}</div>`);
    const sold = [rec.date_debut_commercialisation, rec.date_date_fin_commercialisation].filter(Boolean);
    if (sold.length === 2) more.push(`<div><div class="k">Vendu</div>du ${esc(fmt.date(sold[0]))} au ${esc(fmt.date(sold[1]))}</div>`);
  }
  return `<div class="rc-card ${m.critique ? "crit" : ""} ${st === "je_l_ai" ? "ours" : ""}">
    <button class="rc-top" data-act="rc-open" data-id="${esc(f.numero)}" aria-expanded="${open}">
      ${recallPic(img)}
      <span class="grow">
        <div class="rc-brand">${esc(recallBrand(r, f))}${published ? ` · ${esc(published)}` : ""}</div>
        <div class="rc-title">${esc(capFirst(rec.libelle))}</div>
        ${products.length ? `<div class="small muted" style="margin-top:2px">Votre produit : ${esc(products.join(", "))}</div>` : ""}
        <div class="rc-badges">${recallBadges(f)}</div>
      </span>
      <span class="muted" style="font-size:18px">${open ? "▴" : "▾"}</span>
    </button>
    ${!compact || open ? `${motif ? `<div class="rc-text">${esc(motif)}</div>` : ""}
    ${todo.length ? `<div class="rc-text"><b>Que faire :</b> ${esc(todo.join(" · "))}</div>` : ""}
    <div class="rc-ids">${recallIdents(rec, open ? 40 : 3)}</div>` : ""}
    ${more.length ? `<div class="rc-more">${more.join("")}</div>` : ""}
    <div class="rc-acts">${acts}
      ${link ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">Fiche officielle ↗</a>` : ""}
      ${open && pdf ? `<a href="${esc(pdf)}" target="_blank" rel="noopener noreferrer" style="margin-left:0">Affichette ↗</a>` : ""}
    </div>
  </div>`;
}

function recallAgo(iso) {
  return iso ? fmt.ago(iso) : "jamais";
}

function viewRecalls(p) {
  const d = p.data;
  const r = d.rappels;
  if (!r) return `<div class="card empty">Veille des rappels indisponible.</div>`;
  const etat = r.etat || {};
  const open = sortRecalls(r.fiches.filter(needsFamily));
  const bilan = sortRecalls(r.fiches.filter((f) => f.statut === "nouveau" && f.bilan));
  const done = r.fiches.filter((f) => f.statut === "pas_chez_nous" || f.statut === "regle");
  const brands = r.marques;
  const failing = etat.last_error && (!etat.last_ok || String(etat.last_error_at || "") > String(etat.last_ok));
  const checking = p.st.rcChecking || etat.en_cours;
  const urgent = open.some((f) => f.match.urgent);
  const shieldColor = open.length ? (urgent ? "#ff6e6e" : "#ffca28") : "#81c784";

  const status = !brands.length && !r.produits.length
    ? `<div class="card">${head("mdi:shield-search", "#90caf9", "Veille des rappels")}
        <div class="rc-text" style="margin-top:0">Notez les marques que vous utilisez pour bébé (lait, petits pots, couches, soins, siège auto, poussette…).
        Le carnet vérifie les rappels officiels plusieurs fois par jour et vous prévient si l'une d'elles est concernée.</div>
        <div class="rc-scan-row">
          <button class="btn primary" data-act="rc-brand">${icon("mdi:plus", "#fff", 20)} Ajouter une marque</button>
          ${photoButton("scan-product", "Produit", "btn")}
        </div>
      </div>`
    : `<div class="card"><div class="rc-status">
        ${bubble(open.length ? "mdi:shield-alert" : "mdi:shield-check", shieldColor, 48, 26)}
        <span class="grow"><div class="big">${open.length ? `${open.length} rappel${open.length > 1 ? "s" : ""} vous concerne${open.length > 1 ? "nt" : ""} peut-être` : "Rien à signaler"}</div>
          <div class="small muted">${brands.length} marque${brands.length > 1 ? "s" : ""}${r.produits.length ? ` · ${r.produits.length} produit${r.produits.length > 1 ? "s" : ""}` : ""} · vérifié ${esc(recallAgo(etat.last_ok))}</div></span>
        <button class="pill" data-act="rc-check" ${checking ? "disabled" : ""}>${checking ? "Vérification…" : `${icon("mdi:refresh", "#90caf9", 17)} Vérifier`}</button>
      </div>
      ${failing ? `<div class="alert red" style="margin-top:12px">${esc(etat.last_error)} (${esc(recallAgo(etat.last_error_at))}). Nouvel essai automatique dans 2 h.</div>` : ""}
      ${r.notifications ? "" : `<div class="hint small muted" style="margin-top:10px">Pas encore d'alerte sur les téléphones : un administrateur peut les choisir dans les options de l'intégration « Carnet de bébé ».</div>`}
      <div class="rc-scan-row">${photoButton("scan-product", "Scanner un produit", "btn")}</div>
    </div>`;

  const openHtml = open.length
    ? `<div class="card">${head("mdi:shield-alert", shieldColor, "À vérifier", `${open.length}`)}${open.map((f) => recallCard(p, f)).join("")}</div>`
    : "";

  const bilanHtml = bilan.length
    ? `<div class="card">${head("mdi:history", "#90caf9", "Rappels passés de vos marques", `${bilan.length}`)}
        <div class="small muted" style="margin-bottom:10px">À trier une fois : aliments rappelés cette année, matériel depuis 2021 (occasion, prêt…).
        Seuls la référence, le lot et les dates de la fiche officielle font foi.</div>
        ${(p.st.rcBilan ? bilan : bilan.slice(0, 3)).map((f) => recallCard(p, f, { compact: true })).join("")}
        <div class="chips" style="margin-top:12px">
          ${bilan.length > 3 ? `<button class="chip" data-act="rc-bilan">${p.st.rcBilan ? "Réduire" : `Voir les ${bilan.length}`}</button>` : ""}
          <button class="chip" data-act="rc-bulk">${icon("mdi:check-all", "#81c784", 18)} Tout marquer « pas chez nous »</button>
        </div></div>`
    : "";

  const catIcon = (b) => (r.categories[b.category] || r.categories.autre || { icon: "mdi:tag-outline" }).icon;
  const brandRows = brands
    .map((b) => {
      const products = r.produits.filter((x) => x.brand_id === b.id);
      const known = b.bilan_ok ? (b.bilan_n ? `${b.bilan_n} rappel${b.bilan_n > 1 ? "s" : ""} connu${b.bilan_n > 1 ? "s" : ""}` : "aucun rappel connu") : "bilan à faire";
      const sub = [b.scope === "bebe" ? "rayon bébé seulement" : "tous ses rappels", known];
      const prods = products
        .map((x) => `${esc(x.name)}${x.gtin ? "" : x.models?.length ? "" : ` <span class="warn">(code-barres à ajouter)</span>`}`)
        .join(", ");
      return `<button class="list-item" data-act="rc-brand" data-id="${esc(b.id)}">
        ${bubble(catIcon(b), "#90caf9", 40, 21)}
        <span class="grow"><div class="t">${esc(b.name)}</div><div class="s">${esc(sub.join(" · "))}</div>${prods ? `<div class="s">${prods}</div>` : ""}</span>
        <span class="muted">›</span></button>`;
    })
    .join("");
  const orphans = r.produits.filter((x) => !x.brand_id || !brands.some((b) => b.id === x.brand_id));
  const orphanRows = orphans
    .map(
      (x) => `<button class="list-item" data-act="rc-product" data-id="${esc(x.id)}">${bubble("mdi:barcode", "#90caf9", 40, 21)}
        <span class="grow"><div class="t">${esc(x.name)}</div><div class="s">${esc(x.gtin || "sans code-barres")}</div></span><span class="muted">›</span></button>`,
    )
    .join("");
  const brandsHtml = brands.length || orphans.length
    ? `<div class="card">${head("mdi:tag-multiple-outline", "#90caf9", "Vos marques", `${photoButton("scan-product", "Produit", "pill")} <button class="pill" data-act="rc-brand">+ Marque</button>`)}
        ${brandRows}${orphanRows}
        <div class="small muted" style="margin-top:10px">Un produit avec son code-barres et son lot permet l'alerte urgente (qui sonne même en silencieux) si ce lot précis est rappelé.</div>
      </div>`
    : "";

  const week = r.semaine || [];
  const weekHtml = `<div class="card">${head("mdi:calendar-week", "#90caf9", "Cette semaine en France", `<span class="muted small">rayon bébé</span>`)}
    ${
      week.length
        ? week
            .map((w) => {
              const link = safeUrl(w.lien);
              const inner = `${recallPic(w.image, "rc-thumb", 22)}
                <span class="grow"><div class="t ellipsis">${esc(w.libelle)}</div><div class="s ellipsis">${esc(w.marque || "Sans marque")} · ${esc(fmt.dateShort(w.date))}${w.urgent ? ` · <span style="color:#ff8a80">danger</span>` : ""}</div></span>
                ${link ? `<span class="muted">↗</span>` : ""}`;
              return link ? `<a class="rc-row" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : `<div class="rc-row">${inner}</div>`;
            })
            .join("")
        : `<div class="empty">${etat.last_ok ? "Aucun rappel bébé cette semaine." : "La liste apparaît après la première vérification."}</div>`
    }</div>`;

  const doneHtml = done.length
    ? `<div class="card">${head("mdi:check-circle-outline", "#81c784", "Déjà vérifiés", `<button class="pill" data-act="rc-done">${p.st.rcDone ? "Masquer" : `Afficher (${done.length})`}</button>`)}
        ${p.st.rcDone ? sortRecalls(done).map((f) => recallCard(p, f, { compact: true })).join("") : ""}</div>`
    : "";

  const about = `<div class="card rc-sources">Source : <a href="https://rappel.conso.gouv.fr" target="_blank" rel="noopener noreferrer">RappelConso</a>, le site officiel des rappels
    (données publiques, vérifiées toutes les 2 h). Une marque concernée ne veut pas dire que votre produit l'est : seuls la référence, le lot et les dates de la fiche officielle font foi.
    Rien d'autre que les noms de marques et les codes-barres cherchés ne quitte Home Assistant.</div>`;

  return `<div class="grid two">
    <div class="grid">${status}${openHtml}${
      brands.length && !open.length
        ? `<div class="card rc-empty-ok">${bubble("mdi:shield-check", "#81c784", 40, 22)}<span class="grow small">Aucun rappel en cours pour vos marques. Vous serez prévenus dès qu'une fiche les concerne.</span></div>`
        : ""
    }${bilanHtml}</div>
    <div class="grid">${brandsHtml}${weekHtml}${doneHtml}${about}</div>
  </div>`;
}

/* Bandeau et tuile de l'onglet « Aujourd'hui ». */
function recallBanner(p) {
  const r = p.data.rappels;
  if (!r) return "";
  const open = sortRecalls(r.fiches.filter(needsFamily));
  if (!open.length) return "";
  const top = open[0];
  const urgent = open.some((f) => f.match.urgent);
  const label = open.length > 1 ? `${open.length} rappels de produits` : top.statut === "je_l_ai" ? "Rappel en cours" : "Rappel de produit";
  return `<button class="alert ${urgent ? "red" : ""} rc-banner" data-act="tab" data-v="rappels">
    ${icon(urgent ? "mdi:shield-alert" : "mdi:shield-alert-outline", urgent ? "#ff8a80" : "#ffca28", 24)}
    <span class="grow"><b>${esc(label)}</b> · ${esc(recallBrand(r, top))} — ${esc(capFirst(top.rec.libelle))}</span><span>›</span></button>`;
}

function recallTile(p, tile) {
  const r = p.data.rappels;
  if (!r) return "";
  const open = r.fiches.filter(needsFamily);
  const followed = r.marques.length + r.produits.length;
  if (!followed) return tile("mdi:shield-search", "#90caf9", "Rappels", "Veille", "ajouter vos marques", 'data-act="tab" data-v="rappels"');
  if (open.length) {
    const urgent = open.some((f) => f.match.urgent);
    return tile("mdi:shield-alert", urgent ? "#ff6e6e" : "#ffca28", "Rappels", `${open.length} à vérifier`, esc(recallBrand(r, sortRecalls(open)[0])), 'data-act="tab" data-v="rappels"');
  }
  return tile("mdi:shield-check", "#81c784", "Rappels", "Aucun", `${r.marques.length} marque${r.marques.length > 1 ? "s" : ""} suivie${r.marques.length > 1 ? "s" : ""}`, 'data-act="tab" data-v="rappels"');
}

/* Gestes de l'onglet (renvoie true si l'action est traitée). */
async function recallAct(p, act, el) {
  const ctx = p.ctx;
  const r = p.data?.rappels;
  const id = el.dataset.id;
  switch (act) {
    case "rc-open":
      p.st.rcOpen = p.st.rcOpen === id ? null : id;
      p.render();
      return true;
    case "rc-status": {
      const before = r.fiches.find((f) => f.numero === id)?.statut || "nouveau";
      const status = el.dataset.v;
      await ctx.client.recallStatus([id], status);
      if (p.st.rcOpen === id) p.st.rcOpen = null;
      const msg = { pas_chez_nous: "Noté : pas chez vous", je_l_ai: "Noté : suivez « Que faire » puis marquez « Réglé »", regle: "Rappel réglé ✓", nouveau: "Remis à vérifier" }[status];
      toast(msg, { label: "Annuler", run: () => ctx.client.recallStatus([id], before) });
      return true;
    }
    case "rc-bulk": {
      const ids = r.fiches.filter((f) => f.statut === "nouveau" && f.bilan).map((f) => f.numero);
      if (!ids.length) return true;
      await ctx.client.recallStatus(ids, "pas_chez_nous");
      toast(`${ids.length} rappel${ids.length > 1 ? "s" : ""} marqué${ids.length > 1 ? "s" : ""} « pas chez nous »`, {
        label: "Annuler",
        run: () => ctx.client.recallStatus(ids, "nouveau"),
      });
      return true;
    }
    case "rc-bilan":
      p.st.rcBilan = !p.st.rcBilan;
      p.render();
      return true;
    case "rc-done":
      p.st.rcDone = !p.st.rcDone;
      p.render();
      return true;
    case "rc-check": {
      p.st.rcChecking = true;
      p.render();
      try {
        const res = await ctx.client.recallCheck();
        if (!res.ok) toast(`Vérification impossible : ${res.erreur}`);
        else toast(res.nouvelles ? `${res.nouvelles} nouveau${res.nouvelles > 1 ? "x" : ""} rappel${res.nouvelles > 1 ? "s" : ""} pour vos marques` : "Vérifié : rien de nouveau ✓");
      } finally {
        p.st.rcChecking = false;
        p.render();
      }
      return true;
    }
    case "rc-brand":
      CarnetSheet.open(new BrandSheet(ctx, id ? r.marques.find((b) => b.id === id) : null));
      return true;
    case "rc-product":
      CarnetSheet.open(new ProductSheet(ctx, id ? r.produits.find((x) => x.id === id) : null));
      return true;
    default:
      return false;
  }
}

/* Photo du code-barres : un vrai champ fichier transparent posé sur le bouton (iOS n'ouvre pas l'appareil photo
   par programme), décodé ensuite dans la page (barcode.js). Le scanner natif de l'app n'est pas utilisé : il renvoie
   son résultat à la dernière vue web ouverte de l'app, pas forcément à celle du carnet. */
function photoButton(field, label, cls = "chip") {
  return `<span class="${cls} photo-btn">${icon("mdi:barcode-scan", "#90caf9", 18)} ${esc(label)}<input type="file" accept="image/*" capture="environment" data-f="${field}" class="photo-native" aria-label="${esc(label)}"></span>`;
}

function openProductFromPhoto(ctx, file) {
  const form = new ProductSheet(ctx, null);
  CarnetSheet.open(form);
  form.scanPhoto(file);
}

class BrandSheet {
  constructor(ctx, brand) {
    this.ctx = ctx;
    this.brand = brand || null;
    this.isEdit = Boolean(brand);
    this.s = {
      name: brand?.name || "",
      scope: brand?.scope || "tout",
      terms: (brand?.terms || []).join(", "),
      category: brand?.category || null,
    };
  }

  get r() {
    return this.ctx.client.data.rappels;
  }

  title() {
    return `${icon(this.isEdit ? "mdi:tag-outline" : "mdi:shield-plus-outline", "#90caf9", 24)}${this.isEdit ? esc(this.brand.name) : "Suivre une marque"}`;
  }

  part(name) {
    if (name !== "sugg") return "";
    if (this.isEdit) return "";
    const q = fold(this.s.name.trim());
    if (q.length < 1) return `<div class="hint">Tapez le nom : Guigoz, Pampers, Cybex… Toute marque peut être suivie, même absente des suggestions.</div>`;
    const followed = new Set(this.r.marques.map((b) => fold(b.name)));
    const list = this.r.catalogue
      .filter((c) => !followed.has(fold(c.name)) && (fold(c.name).includes(q) || c.terms.some((t) => fold(t).includes(q))))
      .slice(0, 8);
    if (!list.length) return `<div class="hint">« ${esc(this.s.name.trim())} » n'est pas dans les suggestions : elle sera suivie telle quelle.</div>`;
    return `<div class="sugg">${list
      .map((c) => `<button class="chip ${fold(c.name) === q ? "on" : ""}" data-act="pick-brand" data-v="${esc(c.name)}">${icon((this.r.categories[c.category] || {}).icon || "mdi:tag-outline", fold(c.name) === q ? "#0b1530" : "#90caf9", 17)} ${esc(c.name)}</button>`)
      .join("")}</div>`;
  }

  body() {
    const products = this.isEdit ? this.r.produits.filter((x) => x.brand_id === this.brand.id) : [];
    const b = this.brand;
    return `${RECALL_SHEET_CSS}
      <div class="field"><label>Marque</label>
        <input type="text" data-f="name" value="${esc(this.s.name)}" placeholder="Nom de la marque" autocomplete="off" autocapitalize="words">
        <div data-part="sugg">${this.part("sugg")}</div></div>
      <div class="field"><label>Rappels à surveiller</label>
        <div class="seg">
          <button class="${this.s.scope === "tout" ? "on" : ""}" data-act="scope" data-v="tout">Tous ses rappels</button>
          <button class="${this.s.scope === "bebe" ? "on" : ""}" data-act="scope" data-v="bebe">Rayon bébé seulement</button>
        </div>
        <div class="hint">« Rayon bébé » pour une marque qui vend aussi pour les adultes (Alnatura, Weleda…) : ses autres rappels sont ignorés.</div></div>
      <div class="field"><label>Autres noms (facultatif)</label>
        <input type="text" data-f="terms" value="${esc(this.s.terms)}" placeholder="ex. Blédine, Blédîner" autocomplete="off">
        <div class="hint">Gamme ou ancien nom sous lequel la marque peut apparaître dans les fiches, séparés par des virgules.</div></div>
      ${
        this.isEdit
          ? `<div class="field"><label>Produits</label>
              ${products
                .map(
                  (x) => `<button class="list-item" data-act="edit-product" data-id="${esc(x.id)}">${bubble("mdi:barcode", "#90caf9", 36, 19)}
                  <span class="grow"><div class="t">${esc(x.name)}</div><div class="s">${esc([x.gtin ? `code-barres ${x.gtin}` : "", (x.models || []).join(", "), x.lots?.length ? `${x.lots.length} lot${x.lots.length > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ") || "à compléter")}</div></span><span class="muted">›</span></button>`,
                )
                .join("")}
              <button class="chip" data-act="add-product" style="margin-top:8px">${icon("mdi:plus", "#90caf9", 17)} Ajouter un produit</button>
              <div class="hint">Facultatif. Avec le code-barres et le lot, l'alerte devient précise (et urgente si votre lot exact est rappelé). Pour le matériel, le nom du modèle suffit (ex. Cloud T).</div></div>
             <div class="hint">${b.bilan_ok ? `Bilan du ${esc(fmt.date(b.bilan_ok))} : ${b.bilan_n ? `${b.bilan_n} rappel${b.bilan_n > 1 ? "s" : ""}` : "aucun rappel"} (aliments sur un an, matériel depuis 2021).` : "Bilan pas encore fait (RappelConso injoignable) : il sera refait à la prochaine vérification."}${b.added_by ? ` Ajoutée par ${esc(b.added_by)}.` : ""}</div>`
          : ""
      }`;
  }

  footer() {
    return ui.foot(this.isEdit, this.isEdit ? "Enregistrer" : "Suivre", this.confirmDelete).replace(">Supprimer<", ">Ne plus suivre<");
  }

  handle(act, el) {
    const v = el.dataset.v;
    if (act === "cancel-delete") {
      this.confirmDelete = false;
      return true;
    }
    if (act === "scope") {
      this.s.scope = v;
      return true;
    }
    if (act === "pick-brand") {
      const c = this.r.catalogue.find((x) => x.name === v);
      if (c) Object.assign(this.s, { name: c.name, scope: c.scope, terms: c.terms.join(", "), category: c.category });
      return true;
    }
    if (act === "add-product" || act === "edit-product") {
      const product = act === "edit-product" ? this.r.produits.find((x) => x.id === el.dataset.id) : null;
      this.sheet.close();
      CarnetSheet.open(new ProductSheet(this.ctx, product, { brand_id: this.brand.id }));
      return false;
    }
    return false;
  }

  input(field, value) {
    this.s[field] = value;
    if (field === "name") {
      const c = this.r.catalogue.find((x) => fold(x.name) === fold(value.trim()));
      this.s.category = c ? c.category : this.isEdit ? this.s.category : null;
      return "sugg";
    }
    return false;
  }

  async save() {
    const name = this.s.name.trim();
    if (name.length < 2) throw new Error("nom de la marque manquant");
    const terms = this.s.terms
      .split(/[,;]/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    const res = await this.ctx.client.saveBrand({ id: this.brand?.id || null, name, scope: this.s.scope, terms, category: this.s.category });
    const b = res.bilan;
    if (!b) toast(`${name} : enregistrée`);
    else if (!b.ok) toast(`${name} suivie · bilan impossible pour l'instant, refait à la prochaine vérification`);
    else if (!b.trouvees) toast(`${name} suivie · aucun rappel connu ✓`);
    else toast(`${name} suivie · ${b.trouvees} rappel${b.trouvees > 1 ? "s" : ""} passé${b.trouvees > 1 ? "s" : ""} à trier`);
    return true;
  }

  async remove() {
    if (!this.confirmDelete) {
      this.confirmDelete = true;
      this.sheet.render();
      return false;
    }
    await this.ctx.client.deleteBrand(this.brand.id);
    toast(`${this.brand.name} n'est plus suivie`);
    return true;
  }
}

class ProductSheet {
  constructor(ctx, product, defaults = {}) {
    this.ctx = ctx;
    this.product = product || null;
    this.isEdit = Boolean(product);
    const base = product || {};
    this.s = {
      name: base.name || "",
      brand_id: base.brand_id ?? defaults.brand_id ?? null,
      gtin: base.gtin || "",
      models: (base.models || []).join(", "),
      lots: (base.lots || []).map((l) => ({ lot: l.lot || "", date: l.date || "" })),
      scan: null, // lecture | illisible | recherche | trouve | inconnu | hors_ligne
      info: null,
      newBrand: null,
      followNew: true,
    };
    if (!this.s.lots.length) this.s.lots.push({ lot: "", date: "" });
  }

  get r() {
    return this.ctx.client.data.rappels;
  }

  title() {
    return `${icon("mdi:barcode", "#90caf9", 24)}${this.isEdit ? esc(this.product.name) : "Nouveau produit"}`;
  }

  rerender() {
    if (this.sheet) this.sheet.render();
  }

  /* Photo prise → code-barres → nom, marque et rappels connus. */
  async scanPhoto(file) {
    if (!file) return;
    this.s.scan = "lecture";
    this.rerender();
    let code = null;
    try {
      code = await decodeBarcodeFile(file);
    } catch (err) {
      console.error("carnet-bebe: photo illisible", err);
    }
    if (!code) {
      this.s.scan = "illisible";
      this.rerender();
      return;
    }
    this.s.gtin = code;
    this.s.scan = "recherche";
    this.rerender();
    try {
      const info = await this.ctx.client.productInfo(code);
      this.s.info = info;
      if (info.found) {
        if (!this.s.name.trim()) this.s.name = [info.name, info.quantity].filter(Boolean).join(" ").slice(0, 60);
      }
      if (info.brand_id && !this.s.brand_id) this.s.brand_id = info.brand_id;
      this.s.newBrand = !this.s.brand_id && info.brand_suggestion ? info.brand_suggestion : null;
      this.s.scan = info.found ? "trouve" : "inconnu";
    } catch (err) {
      console.error("carnet-bebe: recherche du produit", err);
      this.s.scan = "hors_ligne";
    }
    this.rerender();
  }

  scanBlock() {
    const st = this.s.scan;
    const info = this.s.info;
    if (!st) return "";
    if (st === "lecture") return `<div class="scan-card">${icon("mdi:timer-sand", "#90caf9", 24)}<span class="grow">Lecture du code-barres…</span></div>`;
    if (st === "illisible") {
      return `<div class="alert" style="margin-bottom:14px">Code-barres illisible sur la photo. Reprenez-la <b>de plus près</b>, bien nette, le code à plat et entier dans l'image, ou tapez les chiffres.</div>`;
    }
    if (st === "recherche") return `<div class="scan-card">${icon("mdi:magnify", "#90caf9", 24)}<span class="grow">Code lu : <b>${esc(this.s.gtin)}</b> · recherche du produit…</span></div>`;
    const img = info?.image && /^https:\/\/images\.open[a-z]+facts\.org\//.test(info.image) ? info.image : null;
    let card = "";
    if (st === "trouve") {
      card = `<div class="scan-card">${img ? `<img src="${esc(img)}" alt="" referrerpolicy="no-referrer">` : icon("mdi:package-variant", "#90caf9", 28)}
        <span class="grow"><div class="t">${esc(info.name)}</div><div class="s">${esc([(info.brands || []).join(", "), info.quantity].filter(Boolean).join(" · "))}</div>
        <div class="s">Code ${esc(this.s.gtin)} · ${esc(info.source)}</div></span></div>`;
    } else if (st === "inconnu") {
      card = `<div class="scan-card">${icon("mdi:check", "#81c784", 24)}<span class="grow">Code lu : <b>${esc(this.s.gtin)}</b>. Produit inconnu des bases ouvertes : donnez-lui un nom.</span></div>`;
    } else if (st === "hors_ligne") {
      card = `<div class="scan-card">${icon("mdi:check", "#81c784", 24)}<span class="grow">Code lu : <b>${esc(this.s.gtin)}</b>. Recherche du nom impossible pour l'instant : donnez-lui un nom.</span></div>`;
    }
    let known = "";
    if (info && Array.isArray(info.rappels)) {
      if (info.rappels.length) {
        known = `<div class="alert red known"><b>${info.rappels.length} rappel${info.rappels.length > 1 ? "s" : ""} connu${info.rappels.length > 1 ? "s" : ""} pour ce code-barres</b> : ${info.rappels
          .map((x) => {
            const link = safeUrl(x.lien);
            const label = `${esc(capFirst(x.libelle))} (${esc(fmt.date(x.date))})`;
            return link ? `<a href="${esc(link)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
          })
          .join(", ")}. Vérifiez le lot et la date sur la fiche officielle ; ils apparaîtront dans l'onglet Rappels une fois le produit enregistré.</div>`;
      } else if (!info.rappels_erreur) {
        known = `<div class="alert green known">Aucun rappel connu pour ce code-barres ✓</div>`;
      }
    }
    return card + known;
  }

  part(name) {
    if (name !== "gtin") return "";
    const g = this.s.gtin;
    if (!g) return `<div class="hint">Photographiez le code-barres, ou tapez les chiffres écrits dessous (souvent 13).</div>`;
    return gtinValid(g)
      ? `<div class="hint ok">✓ Code-barres valide</div>`
      : `<div class="hint warn">Vérifiez les chiffres : ${g.length} chiffre${g.length > 1 ? "s" : ""}, contrôle incorrect ou incomplet.</div>`;
  }

  body() {
    const brands = Object.fromEntries(this.r.marques.map((b) => [b.id, b.name]));
    return `${RECALL_SHEET_CSS}
      ${this.scanBlock()}
      <div class="field"><label>Code-barres</label>
        <div class="gtin-row"><input type="text" inputmode="numeric" data-f="gtin" value="${esc(this.s.gtin)}" placeholder="3 041091 439994" autocomplete="off">
        ${photoButton("photo", "Photo")}</div>
        <div data-part="gtin">${this.part("gtin")}</div></div>
      <div class="field"><label>Nom</label><input type="text" data-f="name" value="${esc(this.s.name)}" placeholder="ex. Optipro 1er âge 800 g" autocomplete="off"></div>
      <div class="field"><label>Marque</label>
        ${this.r.marques.length ? ui.chips("brand_id", brands, this.s.brand_id) : ""}
        ${
          this.s.newBrand && !this.s.brand_id
            ? `<label class="switch" style="margin-top:8px"><input type="checkbox" data-f="followNew" ${this.s.followNew ? "checked" : ""}> Suivre aussi la marque « ${esc(this.s.newBrand)} »</label>`
            : !this.r.marques.length
              ? `<div class="hint">Aucune marque suivie : le produit sera retrouvé par son code-barres.</div>`
              : ""
        }</div>
      <div class="field"><label>Modèle (matériel, facultatif)</label>
        <input type="text" data-f="models" value="${esc(this.s.models)}" placeholder="ex. Cloud T, Balios S" autocomplete="off">
        <div class="hint">Pour un siège auto, une poussette… sans code-barres : le nom exact du modèle, cherché dans les fiches de la marque.</div></div>
      <div class="field"><label>Lots en votre possession</label>
        ${this.s.lots
          .map(
            (l, i) => `<div class="lot-row">
              <input type="text" data-f="lot:${i}" value="${esc(l.lot)}" placeholder="Lot (ex. 26245PC)" autocomplete="off" autocapitalize="characters">
              <input type="date" data-f="date:${i}" value="${esc(l.date)}" aria-label="Date (DDM ou DLC)">
              <button class="mini" data-act="lot-del" data-v="${i}" aria-label="Retirer">✕</button></div>`,
          )
          .join("")}
        <button class="chip" data-act="lot-add">${icon("mdi:plus", "#90caf9", 17)} Autre lot</button>
        <div class="hint">Le lot et la date (DDM ou DLC) sont imprimés sur la boîte, souvent au fond ou sur le dessus (ex. « 03.2028 » puis « 6065080623 23:44 » : le lot est le long numéro, pas l'heure). Une date au mois près : prenez le dernier jour du mois. Avec le code-barres, ils permettent l'alerte urgente si votre lot exact est rappelé. À mettre à jour quand vous ouvrez une nouvelle boîte.</div></div>`;
  }

  footer() {
    return ui.foot(this.isEdit, "Enregistrer", this.confirmDelete);
  }

  async handle(act, el) {
    const v = el.dataset.v;
    if (act === "cancel-delete") {
      this.confirmDelete = false;
      return true;
    }
    if (act === "pick") {
      this.s.brand_id = this.s.brand_id === v ? null : v;
      return true;
    }
    if (act === "lot-add") {
      this.s.lots.push({ lot: "", date: "" });
      return true;
    }
    if (act === "lot-del") {
      this.s.lots.splice(Number(v), 1);
      if (!this.s.lots.length) this.s.lots.push({ lot: "", date: "" });
      return true;
    }
    return false;
  }

  input(field, value, el, committed) {
    if (field === "photo") {
      // champ fichier : seulement à la validation (« change »), puis vidé pour pouvoir reprendre la même photo
      if (!committed) return false;
      const file = el.files && el.files[0];
      el.value = "";
      this.scanPhoto(file);
      return false;
    }
    if (field === "followNew") {
      this.s.followNew = Boolean(value);
      return false;
    }
    if (field.startsWith("lot:")) {
      this.s.lots[Number(field.slice(4))].lot = value;
      return false;
    }
    if (field.startsWith("date:")) {
      this.s.lots[Number(field.slice(5))].date = value;
      return false;
    }
    if (field === "gtin") {
      this.s.gtin = String(value).replace(/\D/g, "");
      return "gtin";
    }
    this.s[field] = value;
    return false;
  }

  async save() {
    const name = this.s.name.trim();
    if (name.length < 2) throw new Error("nom du produit manquant");
    if (this.s.gtin && !/^\d{8,14}$/.test(this.s.gtin)) throw new Error("code-barres : 8 à 14 chiffres");
    const models = this.s.models
      .split(/[,;]/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    let brandId = this.s.brand_id || null;
    let followed = null;
    if (!brandId && this.s.newBrand && this.s.followNew) {
      const res = await this.ctx.client.saveBrand({ name: this.s.newBrand, scope: "tout", terms: [] });
      brandId = res.marque.id;
      followed = this.s.newBrand;
    }
    const res = await this.ctx.client.saveProduct({
      id: this.product?.id || null,
      name,
      brand_id: brandId,
      gtin: this.s.gtin || null,
      models,
      lots: this.s.lots.filter((l) => l.lot.trim() || l.date).map((l) => ({ lot: l.lot.trim() || null, date: l.date || null })),
    });
    const b = res.bilan;
    const also = followed ? ` · marque ${followed} suivie` : "";
    if (b && b.ok && b.trouvees) toast(`${name} : ${b.trouvees} rappel${b.trouvees > 1 ? "s" : ""} connu${b.trouvees > 1 ? "s" : ""} pour ce code-barres, à vérifier${also}`);
    else if (b && !b.ok) toast(`${name} enregistré · recherche du code-barres refaite à la prochaine vérification${also}`);
    else toast(`${name} enregistré${also}`);
    return true;
  }

  async remove() {
    if (!this.confirmDelete) {
      this.confirmDelete = true;
      this.sheet.render();
      return false;
    }
    await this.ctx.client.deleteProduct(this.product.id);
    toast(`${this.product.name} retiré`);
    return true;
  }
}

/* ===== panel.js ===== */
/* Panneau latéral « bébé » et carte Lovelace. */

const TABS = [
  ["accueil", "mdi:baby-face-outline", "Aujourd'hui"],
  ["biberons", "mdi:baby-bottle-outline", "Biberons"],
  ["aliments", "mdi:food-apple-outline", "Diversification"],
  ["sante", "mdi:chart-bell-curve-cumulative", "Santé"],
  ["journal", "mdi:notebook-outline", "Journal"],
  ["rappels", "mdi:shield-check-outline", "Rappels"],
];
const ALL_TABS = TABS;

function navigate(path) {
  history.pushState(null, "", path);
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
}

function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(`carnet-bebe:${key}`);
    localStorage.setItem(`carnet-bebe:${key}`, value);
  } catch (err) {
    return null;
  }
  return value;
}

/* Actions communes au panneau et à la carte. */
const quick = {
  /* Ce qui reste dans le biberon (ml, lu sur les graduations) : bu = volume réel − reste. */
  async drink(ctx, id, left) {
    const b = ctx.client.data.byId.get(id);
    if (!b || !b.prepared || left === null || Number.isNaN(left)) return;
    const consumed = Math.max(b.prepared - left, 0);
    await ctx.client.saveEntry({ id, consumed, unknown: false });
    toast(`🍼 ${consumed} ml bus${left > 0 ? ` (reste ${left} ml)` : ""}`, {
      label: "Annuler",
      run: () => ctx.client.saveEntry({ id, consumed: null }),
    });
  },
  /* Réglage de la machine choisi : le volume réel est calculé avec le coefficient des réglages. */
  async setQty(ctx, id, dose) {
    const d = ctx.client.data;
    const b = d.byId.get(id);
    if (!b) return;
    const before = { dose: b.dose ?? null, prepared: b.prepared ?? null };
    const prepared = bottleVolume(d.settings, dose);
    await ctx.client.saveEntry({ id, dose, prepared });
    toast(`🍼 Biberon de ${dose} ${doseUnit(d.settings)} (${prepared} ml)`, {
      label: "Annuler",
      run: () => ctx.client.saveEntry({ id, ...before }),
    });
  },
  async newBottle(ctx, dose) {
    const d = ctx.client.data;
    // Un biberon détecté il y a moins d'1 h sans quantité : c'est celui-là qu'on prépare.
    const detected = d.summary.bottles.pending
      .map((id) => d.byId.get(id))
      .find((e) => e && !e.prepared && Date.now() - new Date(e.ts) < HOUR);
    if (detected) return quick.setQty(ctx, detected.id, dose);
    const prepared = bottleVolume(d.settings, dose);
    const entry = await ctx.client.saveEntry({
      type: "biberon",
      ts: new Date().toISOString(),
      dose,
      prepared,
      consumed: null,
      milk: (d.settings.milks || [])[0] || null,
      place: (d.settings.places || [])[0] || null,
    });
    toast(`🍼 Biberon de ${dose} ${doseUnit(d.settings)} (${prepared} ml) noté`, {
      label: "Annuler",
      run: () => ctx.client.deleteEntry(entry.id),
    });
    return entry;
  },
  /* « Je ne sais plus » : le biberon reste compté mais ne demande plus sa quantité. */
  async skip(ctx, id) {
    await ctx.client.saveEntry({ id, unknown: true });
    toast("🍼 Biberon gardé sans quantité", { label: "Annuler", run: () => ctx.client.saveEntry({ id, unknown: false }) });
  },
  /* « Pas un biberon » : la machine a chauffé sans biberon (nettoyage…), la détection est supprimée. */
  async notBottle(ctx, id) {
    const b = ctx.client.data.byId.get(id);
    if (!b) return;
    const { id: _id, by, by_name, created, updated, updated_by, notified, ...rest } = b;
    await ctx.client.deleteEntry(id);
    toast("🍼 Détection supprimée", { label: "Annuler", run: () => ctx.client.saveEntry(rest) });
  },
  async sleep(ctx) {
    const current = ctx.client.data.summary.sleep.current;
    if (current) {
      await ctx.client.saveEntry({ id: current.id, end: new Date().toISOString() });
      toast(`☀️ Réveil noté · ${fmt.dur((Date.now() - new Date(current.ts)) / MIN)} de sommeil`, {
        label: "Annuler",
        run: () => ctx.client.saveEntry({ id: current.id, end: null }),
      });
    } else {
      const entry = await ctx.client.saveEntry({ type: "sommeil", ts: new Date().toISOString() });
      toast("😴 Dodo noté", { label: "Annuler", run: () => ctx.client.deleteEntry(entry.id) });
    }
  },
  async vitaminD(ctx) {
    const entry = await ctx.client.saveEntry({ type: "soin", kind: "vitamine_d", ts: new Date().toISOString() });
    toast("💊 Vitamine D notée", { label: "Annuler", run: () => ctx.client.deleteEntry(entry.id) });
  },
  giveAllergen(ctx, key) {
    const d = ctx.client.data;
    const foods = d.foodList
      .filter((f) => f.allergens.includes(key) && ["tolere", "introduit"].includes(d.summary.foods[f.id]?.status))
      .sort((a, b) => (d.summary.foods[b.id].last || "").localeCompare(d.summary.foods[a.id].last || ""));
    const food = foods[0];
    openEntry(ctx, "repas", food ? { items: [{ food: food.id, qty: 1, unit: "cuilleres", accept: null }] } : {});
  },
};

/* Gestes du bloc biberon, partagés par le panneau et la carte (host = élément qui a .st, .data, .ctx). */
async function bottleAct(host, act, el) {
  const id = el.dataset.id;
  const v = el.dataset.v;
  switch (act) {
    case "new-qty":
      host.st.newBottle = false;
      await quick.newBottle(host.ctx, Number(v));
      return true;
    case "set-qty":
      host.st.fixQty = null;
      await quick.setQty(host.ctx, id, Number(v));
      return true;
    case "fix-qty":
      host.st.fixQty = id || null;
      host.render();
      return true;
    case "drink":
      host.st.other = null;
      await quick.drink(host.ctx, id, Number(v));
      return true;
    case "skip":
      host.st.other = null;
      host.st.fixQty = null;
      await quick.skip(host.ctx, id);
      return true;
    case "not-bottle":
      host.st.other = null;
      host.st.fixQty = null;
      await quick.notBottle(host.ctx, id);
      return true;
    case "other":
      host.st.other = host.st.other === id ? null : id;
      host.render();
      if (host.st.other) host.shadowRoot.querySelector('[data-f="other-ml"]')?.focus();
      return true;
    case "drink-val": {
      const input = host.shadowRoot.querySelector('[data-f="other-ml"]');
      const val = parseInt(input?.value, 10);
      if (Number.isNaN(val) || val < 0) {
        toast("Indiquez ce qui reste dans le biberon, en ml");
        return true;
      }
      host.st.other = null;
      await quick.drink(host.ctx, id, val);
      return true;
    }
    case "new-bottle":
      host.st.newBottle = !host.st.newBottle;
      host.render();
      return true;
    case "all-pending":
      host.st.allPending = !host.st.allPending;
      host.render();
      return true;
    default:
      return false;
  }
}

class ChooserSheet {
  constructor(ctx) {
    this.ctx = ctx;
  }
  title() {
    return `${icon("mdi:dots-horizontal", "#90caf9", 24)}Noter autre chose`;
  }
  body() {
    const items = [
      ["note", "mdi:note-text-outline", TYPES.note.color, "Note", "ce qui s'est passé"],
      ["jalon", "mdi:star-outline", "#ffd54f", "Grande première", "sourire, dent, retournement…"],
      ["biberon", TYPES.biberon.icon, TYPES.biberon.color, "Biberon détaillé", "heure passée, chez la nounou, note"],
      ["settings", "mdi:cog-outline", "#90caf9", "Réglages", "quantités, laits, lieux, observation, bouton 🏠"],
    ];
    return items
      .map(
        ([k, ic, c, t, s]) => `<button class="list-item" data-act="pick-type" data-v="${k}">
        ${bubble(ic, c, 40, 21)}<span class="grow"><div class="t">${t}</div><div class="s">${s}</div></span><span class="muted">›</span></button>`,
      )
      .join("");
  }
  footer() {
    return "";
  }
  input() {
    return false;
  }
  handle(act, el) {
    if (act !== "pick-type") return false;
    const v = el.dataset.v;
    this.sheet.close();
    if (v === "settings") CarnetSheet.open(new SettingsForm(this.ctx));
    else if (v === "jalon") openEntry(this.ctx, "note", { milestone: true });
    else openEntry(this.ctx, v);
    return false;
  }
}

class CarnetBebePanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.st = {
      tab: store("tab") || "accueil",
      bottleDays: 7,
      foodFilter: null,
      foodSearch: "",
      allergen: null,
      growth: "weight",
      journalType: "",
      fixQty: null,
      other: null,
      newBottle: false,
      allPending: false,
      rcOpen: null,
      rcDone: false,
      rcBilan: false,
      rcChecking: false,
    };
    if (!ALL_TABS.some(([k]) => k === this.st.tab)) this.st.tab = "accueil";
    this._onLocation = () => this._tabFromUrl(true);
    this.older = [];
    this.noMore = false;
    this.healthExtra = null;
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (this.client) this.client.hass = hass;
    if (first) this._init();
  }

  get hass() {
    return this._hass;
  }

  set narrow(value) {
    this._narrow = value;
  }

  set panel(value) {
    this._panel = value;
  }

  set route(value) {
    this._route = value;
  }

  get ctx() {
    return { client: this.client, hass: this._hass, panel: this };
  }

  get data() {
    return this.client?.data;
  }

  connectedCallback() {
    if (this.client && !this._off) this._listen();
    clearInterval(this._tick);
    this._tick = setInterval(() => this._softRender(), 30000);
    window.addEventListener("location-changed", this._onLocation);
    this._tabFromUrl(true);
  }

  /* ?tab=rappels (notification) : ouvre l'onglet demandé, même si le panneau était déjà chargé. */
  _tabFromUrl(render = false) {
    const tab = new URLSearchParams(location.search).get("tab");
    if (!tab || !ALL_TABS.some(([k]) => k === tab) || tab === this.st.tab) return;
    this.st.tab = tab;
    if (render && this.data) this.render();
  }

  disconnectedCallback() {
    window.removeEventListener("location-changed", this._onLocation);
    clearInterval(this._tick);
    if (this._off) {
      this._off();
      this._off = null;
    }
  }

  async _init() {
    this._tabFromUrl();
    this.shadowRoot.innerHTML = `<style>${PANEL_CSS}${RECALL_CSS}</style><div class="page-bg"></div>
      <main><div class="hero-slot"></div><div class="view"><div class="empty">Chargement…</div></div></main>
      <nav class="dock"><div class="in">
        <button data-act="home" aria-label="Retour au dashboard">${icon("mdi:home", "currentColor", 26)}</button>
        ${TABS.map(([k, ic, label]) => `<button data-act="tab" data-v="${k}" aria-label="${label}" title="${label}">${icon(ic, "currentColor", 26)}</button>`).join("")}
      </div></nav>`;
    this.$main = this.shadowRoot.querySelector(".view");
    this.$hero = this.shadowRoot.querySelector(".hero-slot");
    this.shadowRoot.addEventListener("click", (ev) => this._click(ev));
    this.shadowRoot.addEventListener("input", (ev) => this._input(ev));
    // photo d'un code-barres (bouton « Scanner un produit ») : ouvre la fiche produit qui la décode
    this.shadowRoot.addEventListener("change", (ev) => {
      const el = ev.target;
      if (el?.dataset?.f !== "scan-product" || !this.client) return;
      const file = el.files && el.files[0];
      el.value = "";
      if (file) openProductFromPhoto(this.ctx, file);
    });
    // photo de rappel introuvable : on la retire, l'icône dessous reste visible
    this.shadowRoot.addEventListener("error", (ev) => ev.target?.matches?.("img[data-rc-pic]") && ev.target.remove(), true);
    this.shadowRoot.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && ev.target.dataset?.f === "other-ml") {
        this.shadowRoot.querySelector('[data-act="drink-val"]')?.click();
      }
    });
    let babies = [];
    try {
      babies = await CarnetClient.babies(this._hass);
    } catch (err) {
      this.$main.innerHTML = `<div class="card error">Le carnet ne répond pas (${esc(err.message || err)}).</div>`;
      return;
    }
    if (!babies.length) {
      this.$main.innerHTML = `<div class="card error">Aucun bébé configuré.<br><br>Ajoutez-le dans Paramètres → Appareils et services → Ajouter une intégration → « Carnet de bébé ».</div>`;
      return;
    }
    this.babies = babies;
    const saved = store("entry");
    const entryId = babies.some((b) => b.entry_id === saved) ? saved : babies[0].entry_id;
    this.client = CarnetClient.get(this._hass, entryId);
    this._listen();
  }

  _listen() {
    this._off = this.client.on((data, change) => {
      if (!data) {
        this.$main.innerHTML = `<div class="card error">Chargement impossible : ${esc(this.client.error?.message || "erreur")}</div>`;
        return;
      }
      if (change) {
        this.healthExtra = null;
        if (this.older.length) this._refreshOlder();
        const me = this._hass.user?.name;
        if (change.by && change.by !== me && ["add", "update"].includes(change.action)) {
          const entry = data.byId.get(change.id);
          if (entry) toast(`${change.by} : ${entryTitle(data, entry)}`);
        }
      }
      this.render();
    });
  }

  _softRender() {
    const active = this.shadowRoot.activeElement;
    if (active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)) return;
    if (this.data) this.render();
  }

  hero() {
    const d = this.data;
    const tab = ALL_TABS.find(([k]) => k === this.st.tab);
    const date = new Date().toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
    const name =
      this.babies.length > 1
        ? `<select data-f="baby">${this.babies
            .map((b) => `<option value="${b.entry_id}" ${b.entry_id === this.client.entryId ? "selected" : ""}>${esc(b.name)}</option>`)
            .join("")}</select>`
        : esc(d.baby.name);
    return `<div class="card hero">
      ${bubble(tab[1], TYPES.biberon.color, 48, 26)}
      <span class="grow"><div class="date">${esc(date)}</div><div class="name">${name}</div></span>
      <span class="pill">${icon("mdi:cake-variant-outline", "#ffb74d", 17)}${fmt.age(d.summary.age)}</span>
      <button class="round" data-act="settings" aria-label="Réglages">${icon("mdi:cog-outline", "#cfd8ff", 22)}</button>
    </div>`;
  }

  render() {
    const d = this.data;
    if (!d) return;
    const tab = this.st.tab;
    const active = this.shadowRoot.activeElement;
    const focus = active?.dataset?.f ? { f: active.dataset.f, pos: active.selectionStart } : null;
    if (this.st.foodFilter === null) this.st.foodFilter = d.summary.counts.tested ? "tested" : "all";
    this.shadowRoot.querySelectorAll('nav.dock [data-act="tab"]').forEach((b) => b.classList.toggle("on", b.dataset.v === tab));
    // pastille sur l'onglet Rappels quand un rappel attend les parents (rouge si urgent)
    const rc = d.rappels ? d.rappels.fiches.filter(needsFamily) : [];
    const dot = this.shadowRoot.querySelector('nav.dock [data-v="rappels"]');
    if (dot) {
      dot.classList.toggle("badge-on", rc.length > 0);
      dot.style.setProperty("--dot", rc.some((f) => f.match.urgent) ? "#ff5252" : "#ffca28");
    }
    if (tab === "sante" && !this.healthExtra) this._loadHealth();
    const view = { accueil: viewToday, biberons: viewBottles, aliments: viewFoods, sante: viewHealth, journal: viewJournal, rappels: viewRecalls }[tab];
    this.$hero.innerHTML = this.hero();
    this.$main.innerHTML = view(this);
    if (focus) {
      const el = this.shadowRoot.querySelector(`[data-f="${focus.f}"]`);
      if (el) {
        el.focus();
        try {
          el.setSelectionRange(focus.pos, focus.pos);
        } catch (err) {
          /* champ sans curseur */
        }
      }
    }
  }

  async _loadHealth() {
    this.healthExtra = [];
    try {
      const res = await this.client.entries({ types: ["temperature", "reaction", "note"], limit: 500 });
      this.healthExtra = res.entries;
      if (this.st.tab === "sante") this.render();
    } catch (err) {
      console.error(err);
    }
  }

  async _loadOlder() {
    const oldest = this.older.length ? this.older[this.older.length - 1].ts : this.data.entries_since;
    const end = new Date(new Date(oldest).getTime() - 1000);
    const start = new Date(end.getTime() - 30 * DAY);
    const res = await this.client.entries({ start: start.toISOString(), end: end.toISOString() });
    this.older.push(...res.entries);
    this._olderStart = start;
    if (start < new Date(`${this.data.baby.birth_date}T00:00:00`)) this.noMore = true;
    this.render();
  }

  async _refreshOlder() {
    if (!this._olderStart) return;
    const res = await this.client.entries({
      start: this._olderStart.toISOString(),
      end: new Date(new Date(this.data.entries_since).getTime() - 1000).toISOString(),
    });
    this.older = res.entries;
    this.render();
  }

  _findEntry(id) {
    return this.data.byId.get(id) || this.older.find((e) => e.id === id) || (this.healthExtra || []).find((e) => e.id === id);
  }

  _input(ev) {
    const el = ev.target;
    const f = el.dataset?.f;
    if (f === "food-search") {
      this.st.foodSearch = el.value;
      const part = this.shadowRoot.querySelector('[data-part="foods"]');
      if (part) {
        const tmp = document.createElement("div");
        tmp.innerHTML = viewFoods(this);
        part.innerHTML = tmp.querySelector('[data-part="foods"]').innerHTML;
      }
    }
    if (f === "baby") {
      store("entry", el.value);
      if (this._off) this._off();
      this.client = CarnetClient.get(this._hass, el.value);
      this.older = [];
      this.healthExtra = null;
      this._listen();
    }
  }

  async _click(ev) {
    const el = ev.target.closest("[data-act]");
    if (!el) return;
    const act = el.dataset.act;
    const v = el.dataset.v;
    if (act === "home") {
      navigate(this.data?.settings?.home_path || "/");
      return;
    }
    if (!this.data && act !== "tab") return;
    const ctx = this.ctx;
    try {
      if (await bottleAct(this, act, el)) return;
      if (await recallAct(this, act, el)) return;
      switch (act) {
        case "tab":
          this.st.tab = v;
          if (TABS.some(([k]) => k === v)) store("tab", v);
          if (el.dataset.type !== undefined) this.st.journalType = el.dataset.type;
          this.render();
          window.scrollTo?.(0, 0);
          break;
        case "new":
          if (v === "sommeil") await quick.sleep(ctx);
          else if (v === "plus") CarnetSheet.open(new ChooserSheet(ctx));
          else openEntry(ctx, v, el.dataset.milestone ? { milestone: true } : {});
          break;
        case "edit": {
          const entry = this._findEntry(el.dataset.id);
          if (entry) openEntry(ctx, entry);
          break;
        }
        case "vitd":
          await quick.vitaminD(ctx);
          break;
        case "give-allergen":
          quick.giveAllergen(ctx, v);
          break;
        case "settings":
          CarnetSheet.open(new SettingsForm(ctx));
          break;
        case "bottle-days":
          this.st.bottleDays = Number(v);
          this.render();
          break;
        case "food-filter":
          this.st.foodFilter = v;
          this.render();
          break;
        case "allergen":
          this.st.allergen = this.st.allergen === v ? null : v;
          if (this.st.allergen) this.st.foodFilter = "all";
          this.render();
          break;
        case "food":
          CarnetSheet.open(new FoodDetail(ctx, v));
          break;
        case "food-add":
          CarnetSheet.open(new FoodForm(ctx, null, { name: this.st.foodSearch.trim() }));
          break;
        case "growth":
          this.st.growth = v;
          this.render();
          break;
        case "journal-type":
          this.st.journalType = v;
          this.render();
          break;
        case "older":
          await this._loadOlder();
          break;
        case "report":
          CarnetSheet.open(new ReportSheet(ctx));
          break;
        case "export-csv":
          await exportCsv(this.client);
          break;
        case "export-json":
          await exportJson(this.client);
          break;
        case "import":
          importJson(this.client);
          break;
        case "medicine":
          openEntry(ctx, "soin", { kind: "medicament", name: v });
          break;
        default:
          break;
      }
    } catch (err) {
      toast(`Erreur : ${err.message || err}`);
      console.error(err);
    }
  }
}

if (!customElements.get("carnet-bebe-panel")) customElements.define("carnet-bebe-panel", CarnetBebePanel);

/* Carte pour les dashboards : custom:carnet-bebe-card (même bloc biberon que le panneau). */
const CARD_CSS = `
  ${PANEL_CSS}
  :host { display: block; min-height: 0; background: none; }
  .wrap { display: grid; gap: 10px; }
  .card-head { display: flex; align-items: center; gap: 10px; }
  .card-head .n { font-size: 17px; font-weight: 800; }
  .card-head .a { font-size: 13px; color: var(--cb-muted); }
  .card-head .open { margin-left: auto; }
  .mini-acts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .mini-acts .action { height: 64px; border-radius: 18px; font-size: 12px; }
  .line { font-size: 13px; color: var(--cb-muted); padding: 0 4px; }
`;

class CarnetBebeCard extends HTMLElement {
  static getStubConfig() {
    return {};
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.st = { fixQty: null, other: null, newBottle: false, allPending: false };
  }

  setConfig(config) {
    this.config = { show_actions: true, ...(config || {}) };
    if (this._hass && this.client) this.render();
  }

  getCardSize() {
    return 5;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: "auto" };
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (this.client) this.client.hass = hass;
    if (first) this._init();
  }

  get ctx() {
    return { client: this.client, hass: this._hass };
  }

  get data() {
    return this.client?.data;
  }

  connectedCallback() {
    if (this.client && !this._off) this._off = this.client.on(() => this.render());
    clearInterval(this._tick);
    this._tick = setInterval(() => {
      const active = this.shadowRoot.activeElement;
      if (!active || active.tagName !== "INPUT") this.render();
    }, 30000);
  }

  disconnectedCallback() {
    clearInterval(this._tick);
    if (this._off) {
      this._off();
      this._off = null;
    }
  }

  async _init() {
    this.shadowRoot.innerHTML = `<style>${CARD_CSS}</style><div class="c"><div class="card empty">Chargement…</div></div>`;
    this.$c = this.shadowRoot.querySelector(".c");
    this.shadowRoot.addEventListener("click", (ev) => this._click(ev));
    try {
      const babies = await CarnetClient.babies(this._hass);
      const entryId = this.config?.entry_id || babies[0]?.entry_id;
      if (!entryId) {
        this.$c.innerHTML = `<div class="card empty">Aucun bébé configuré.</div>`;
        return;
      }
      this.client = CarnetClient.get(this._hass, entryId);
      if (this.isConnected) this._off = this.client.on(() => this.render());
    } catch (err) {
      this.$c.innerHTML = `<div class="card empty">Carnet indisponible.</div>`;
    }
  }

  render() {
    const d = this.data;
    if (!d || !this.$c) return;
    const s = d.summary;
    const sleeping = s.sleep.current;
    const obs = s.observation.foods;
    const acts = [
      ["repas", TYPES.repas.icon, "Repas"],
      ["couche", TYPES.couche.icon, "Couche"],
      ["sommeil", sleeping ? "mdi:weather-sunny" : TYPES.sommeil.icon, sleeping ? fmt.dur((Date.now() - new Date(sleeping.ts)) / MIN) : "Dodo"],
      ["open", "mdi:arrow-right", "Carnet"],
    ];
    this.$c.innerHTML = `<div class="wrap">
      ${bottleBlock(this).replace(
        '<div class="card">',
        `<div class="card"><div class="card-head" style="margin-bottom:10px"><span class="n">${esc(d.baby.name)}</span><span class="a">${fmt.age(s.age)}</span></div>`,
      )}
      ${obs.length ? `<div class="line">${icon("mdi:eye-outline", "#ffca28", 16)} <b>${obs.map((id) => esc(foodName(d, id))).join(", ")}</b> en observation jusqu'à ${fmt.weekday(s.observation.until)}</div>` : ""}
      ${
        this.config.show_actions
          ? `<div class="mini-acts">${acts
              .map(([t, ic, l]) => {
                const live = t === "sommeil" && sleeping;
                const color = (TYPES[t] || { color: "#90caf9" }).color;
                return `<button class="action ${live ? "live" : ""}" data-act="${t === "open" ? "open" : "new"}" data-v="${t}">${icon(ic, live ? "#fff" : color, 24)}<span>${l}</span></button>`;
              })
              .join("")}</div>`
          : ""
      }
    </div>`;
  }

  async _click(ev) {
    const el = ev.target.closest("[data-act]");
    if (!el || !this.client?.data) return;
    ev.stopPropagation();
    const ctx = this.ctx;
    const v = el.dataset.v;
    try {
      if (await bottleAct(this, el.dataset.act, el)) return;
      switch (el.dataset.act) {
        case "open":
        case "tab":
          navigate("/carnet-bebe");
          break;
        case "edit": {
          const entry = this.client.data.byId.get(el.dataset.id);
          if (entry) openEntry(ctx, entry);
          break;
        }
        case "new":
          if (v === "sommeil") await quick.sleep(ctx);
          else openEntry(ctx, v);
          break;
        default:
          break;
      }
    } catch (err) {
      toast(`Erreur : ${err.message || err}`);
    }
  }
}

if (!customElements.get("carnet-bebe-card")) {
  customElements.define("carnet-bebe-card", CarnetBebeCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: "carnet-bebe-card",
    name: "Carnet de bébé",
    description: "Biberon en deux appuis (quantité puis quantité bue), observation en cours et saisie rapide.",
    preview: false,
  });
}
