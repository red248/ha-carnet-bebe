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
