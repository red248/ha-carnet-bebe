/* Carnet de bébé — cœur : constantes, outils, accès aux données. */

const CB_VERSION = "0.1.0";

const TYPES = {
  biberon: { emoji: "🍼", color: "#4f8ef7", label: "Biberon" },
  repas: { emoji: "🥄", color: "#f59e0b", label: "Repas" },
  couche: { emoji: "💧", color: "#14b8a6", label: "Couche" },
  sommeil: { emoji: "😴", color: "#8b5cf6", label: "Sommeil" },
  soin: { emoji: "💊", color: "#10b981", label: "Soin" },
  reaction: { emoji: "⚠️", color: "#ef4444", label: "Réaction" },
  mesure: { emoji: "📏", color: "#ec4899", label: "Mesure" },
  temperature: { emoji: "🌡️", color: "#f97316", label: "Température" },
  note: { emoji: "📝", color: "#64748b", label: "Note" },
};

const STATUS = {
  jamais: { label: "Jamais goûté", short: "À découvrir", color: "#9ca3af" },
  observation: { label: "En observation", short: "Observation", color: "#f59e0b" },
  introduit: { label: "Introduit", short: "Introduit", color: "#84cc16" },
  tolere: { label: "Bien toléré", short: "Toléré", color: "#22c55e" },
  reaction: { label: "Réaction notée", short: "Réaction", color: "#ef4444" },
  eviter: { label: "À éviter", short: "À éviter", color: "#9f1239" },
};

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
const UNITS = { cuilleres: "c.", g: "g", ml: "ml", pot: "pot" };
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
      if (e.consumed === null || e.consumed === undefined) return `Biberon ${e.prepared ?? "?"} ml · à compléter`;
      if (e.prepared && e.prepared !== e.consumed) return `Biberon ${e.consumed} ml bus sur ${e.prepared}`;
      return `Biberon ${e.consumed} ml`;
    }
    case "repas":
      return (e.items || []).map((i) => `${foodEmoji(data, i.food)} ${foodName(data, i.food)}`).join(", ");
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
    if (e.milk) parts.push(e.milk);
    if (e.place) parts.push(e.place);
    if (e.auto) parts.push("détecté");
  }
  if (e.type === "repas") {
    const first = (data.summary.foods && e.items) || [];
    const news = first.filter((i) => data.summary.foods[i.food]?.first === e.ts).map((i) => foodName(data, i.food));
    if (news.length) parts.push(`★ nouveau : ${news.join(", ")}`);
    const accepts = (e.items || []).filter((i) => i.accept).map((i) => ACCEPT[i.accept].emoji);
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
    --cb-bg: var(--primary-background-color, #f4f5f9);
    --cb-card: var(--card-background-color, var(--ha-card-background, #fff));
    --cb-text: var(--primary-text-color, #1c1c1e);
    --cb-muted: var(--secondary-text-color, #6b7280);
    --cb-line: var(--divider-color, rgba(127,127,127,.18));
    --cb-accent: var(--primary-color, #4f8ef7);
    --cb-radius: 18px;
    --cb-chip: color-mix(in srgb, var(--cb-text) 7%, transparent);
    font-family: var(--ha-font-family-body, var(--paper-font-body1_-_font-family, -apple-system, system-ui, "Segoe UI", Roboto, sans-serif));
    color: var(--cb-text);
    -webkit-tap-highlight-color: transparent;
  }
  * { box-sizing: border-box; }
  button { font: inherit; color: inherit; cursor: pointer; border: 0; background: none; padding: 0; }
  input, textarea, select { font: inherit; color: var(--cb-text); }
  .muted { color: var(--cb-muted); }
  .small { font-size: 13px; }
  .tiny { font-size: 12px; }
  .row { display: flex; align-items: center; gap: 8px; }
  .grow { flex: 1; min-width: 0; }
  .wrap { flex-wrap: wrap; }
  .card {
    background: var(--cb-card);
    border-radius: var(--cb-radius);
    padding: 16px;
    box-shadow: var(--ha-card-box-shadow, 0 1px 2px rgba(0,0,0,.05));
    border: 1px solid var(--ha-card-border-color, var(--cb-line));
  }
  .card h3 { margin: 0 0 10px; font-size: 15px; font-weight: 650; display: flex; align-items: center; gap: 8px; }
  .card h3 .right { margin-left: auto; font-weight: 500; }
  .chip {
    display: inline-flex; align-items: center; gap: 6px;
    min-height: 36px; padding: 6px 12px; border-radius: 999px;
    background: var(--cb-chip); font-size: 14px; white-space: nowrap;
    border: 1.5px solid transparent;
  }
  .chip.on { background: var(--chip-color, var(--cb-accent)); color: #fff; }
  .chip.outline { background: transparent; border-color: var(--cb-line); }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    min-height: 44px; padding: 10px 18px; border-radius: 14px;
    background: var(--cb-chip); font-weight: 600; font-size: 15px;
  }
  .btn.primary { background: var(--cb-accent); color: #fff; }
  .btn.danger { color: #dc2626; }
  .btn.block { width: 100%; }
  .badge {
    display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px;
    border-radius: 999px; font-size: 12px; font-weight: 600;
    background: var(--b-bg, var(--cb-chip)); color: var(--b-fg, var(--cb-text));
  }
  .dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; flex: none; }
  .who {
    width: 24px; height: 24px; border-radius: 50%; display: inline-grid; place-items: center;
    font-size: 10px; font-weight: 700; background: var(--cb-chip); color: var(--cb-muted); flex: none;
  }
  .empty { text-align: center; padding: 24px 12px; color: var(--cb-muted); font-size: 14px; }
  .alert {
    border-radius: 14px; padding: 12px 14px; font-size: 14px; line-height: 1.4;
    background: var(--a-bg, ${tint("#f59e0b", 16)}); border: 1px solid var(--a-line, ${tint("#f59e0b", 40)});
  }
  .alert.red { --a-bg: ${tint("#ef4444", 14)}; --a-line: ${tint("#ef4444", 45)}; }
  .alert.blue { --a-bg: ${tint("#4f8ef7", 12)}; --a-line: ${tint("#4f8ef7", 40)}; }
  .alert.green { --a-bg: ${tint("#22c55e", 12)}; --a-line: ${tint("#22c55e", 40)}; }
  .alert b { font-weight: 650; }
  .list-item {
    display: flex; align-items: center; gap: 12px; padding: 10px 2px; width: 100%; text-align: left;
    border-bottom: 1px solid var(--cb-line);
  }
  .list-item:last-child { border-bottom: 0; }
  .ico {
    width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; font-size: 19px; flex: none;
    background: var(--i-bg, var(--cb-chip));
  }
  .t { font-size: 15px; line-height: 1.25; }
  .s { font-size: 13px; color: var(--cb-muted); line-height: 1.3; margin-top: 2px; }
  .ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .time { font-variant-numeric: tabular-nums; color: var(--cb-muted); font-size: 13px; flex: none; }
`;
