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
