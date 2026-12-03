/* Panneau latéral « bébé » et carte Lovelace. */

const TABS = [
  ["accueil", "🏠", "Aujourd'hui"],
  ["biberons", "🍼", "Biberons"],
  ["aliments", "🥕", "Diversif."],
  ["sante", "📈", "Santé"],
  ["journal", "📖", "Journal"],
];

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
  async drink(ctx, id, how) {
    const b = ctx.client.data.byId.get(id);
    if (!b) return;
    const prepared = b.prepared || 0;
    const consumed = { all: prepared, l30: Math.max(prepared - 30, 0), half: Math.round(prepared / 2) }[how];
    await ctx.client.saveEntry({ id, consumed });
    toast(`🍼 ${consumed} ml bus`, { label: "Annuler", run: () => ctx.client.saveEntry({ id, consumed: null }) });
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

class ChooserSheet {
  constructor(ctx) {
    this.ctx = ctx;
  }
  title() {
    return "<span>+</span>Noter autre chose";
  }
  body() {
    const items = [
      ["mesure", "📏", "Mesure", "poids, taille, périmètre crânien"],
      ["note", "📝", "Note", "ce qui s'est passé"],
      ["jalon", "⭐", "Grande première", "sourire, dent, retournement…"],
      ["temperature", "🌡️", "Température", ""],
      ["reaction", "⚠️", "Réaction", "allergie ou intolérance suspectée"],
      ["settings", "⚙️", "Réglages", "quantités, laits, lieux, observation…"],
    ];
    return items
      .map(
        ([k, e, t, s]) => `<button class="list-item" data-act="pick-type" data-v="${k}">
        <span class="ico" style="--i-bg:${tint((TYPES[k] || TYPES.note).color, 16)}">${e}</span>
        <span class="grow"><div class="t">${t}</div>${s ? `<div class="s">${s}</div>` : ""}</span><span class="muted">›</span></button>`,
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
    };
    if (!TABS.some(([k]) => k === this.st.tab)) this.st.tab = "accueil";
    this.older = [];
    this.noMore = false;
    this.healthExtra = null;
  }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (this._menu) this._menu.hass = hass;
    if (this.client) this.client.hass = hass;
    if (first) this._init();
  }

  get hass() {
    return this._hass;
  }

  set narrow(value) {
    this._narrow = value;
    if (this._menu) this._menu.narrow = value;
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
  }

  disconnectedCallback() {
    clearInterval(this._tick);
    if (this._off) {
      this._off();
      this._off = null;
    }
  }

  async _init() {
    const params = new URLSearchParams(location.search);
    if (params.get("tab") && TABS.some(([k]) => k === params.get("tab"))) this.st.tab = params.get("tab");
    this.shadowRoot.innerHTML = `<style>${PANEL_CSS}</style>
      <div class="top"><span class="menu"></span><button class="icon-btn back" data-act="back" aria-label="Retour" hidden>‹</button><span class="title"></span>
        <button class="icon-btn" data-act="settings" aria-label="Réglages">⚙️</button></div>
      <main></main>
      <nav class="tabs"><div class="in">${TABS.map(
        ([k, e, label]) => `<button data-act="tab" data-v="${k}"><span class="e">${e}</span>${label}</button>`,
      ).join("")}</div></nav>`;
    this.$main = this.shadowRoot.querySelector("main");
    // Retour à la page d'avant (ex. mobile-glass en mode kiosque, où la barre latérale est masquée)
    if (history.length > 1) this.shadowRoot.querySelector(".back").hidden = false;
    this.$title = this.shadowRoot.querySelector(".title");
    if (customElements.get("ha-menu-button")) {
      this._menu = document.createElement("ha-menu-button");
      this._menu.hass = this._hass;
      this._menu.narrow = this._narrow;
      this.shadowRoot.querySelector(".menu").appendChild(this._menu);
    }
    this.shadowRoot.addEventListener("click", (ev) => this._click(ev));
    this.shadowRoot.addEventListener("input", (ev) => this._input(ev));
    this.$main.innerHTML = `<div class="empty">Chargement…</div>`;
    let babies = [];
    try {
      babies = await CarnetClient.babies(this._hass);
    } catch (err) {
      this.$main.innerHTML = `<div class="error">Le carnet ne répond pas (${esc(err.message || err)}).</div>`;
      return;
    }
    if (!babies.length) {
      this.$main.innerHTML = `<div class="error">Aucun bébé configuré.<br><br>Ajoutez-le dans Paramètres → Appareils et services → Ajouter une intégration → « Carnet de bébé ».</div>`;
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
        this.$main.innerHTML = `<div class="error">Chargement impossible : ${esc(this.client.error?.message || "erreur")}</div>`;
        return;
      }
      if (change) {
        this.healthExtra = null;
        if (this.older.length) this._refreshOlder();
        const me = this._hass.user?.name;
        if (change.by && change.by !== me && ["add", "update"].includes(change.action)) {
          const entry = data.byId.get(change.id);
          if (entry) toast(`${change.by} : ${TYPES[entry.type]?.emoji || ""} ${entryTitle(data, entry)}`);
        }
      }
      this.render();
    });
  }

  _softRender() {
    const active = this.shadowRoot.activeElement;
    if (active && ["INPUT", "TEXTAREA"].includes(active.tagName)) return;
    if (this.data) this.render();
  }

  render() {
    const d = this.data;
    if (!d) return;
    const tab = this.st.tab;
    const active = this.shadowRoot.activeElement;
    const focus = active?.dataset?.f ? { f: active.dataset.f, pos: active.selectionStart } : null;
    const switcher =
      this.babies.length > 1
        ? `<select data-f="baby" style="font:inherit;font-weight:700;border:0;background:none;color:inherit">${this.babies
            .map((b) => `<option value="${b.entry_id}" ${b.entry_id === this.client.entryId ? "selected" : ""}>${esc(b.name)}</option>`)
            .join("")}</select>`
        : esc(d.baby.name);
    this.$title.innerHTML = `${switcher}<span class="age">${fmt.age(d.summary.age)}</span>`;
    this.shadowRoot.querySelectorAll("nav.tabs button").forEach((b) => b.classList.toggle("on", b.dataset.v === tab));
    if (tab === "sante" && !this.healthExtra) this._loadHealth();
    if (this.st.foodFilter === null) this.st.foodFilter = d.summary.counts.tested ? "tested" : "all";
    const view = { accueil: viewToday, biberons: viewBottles, aliments: viewFoods, sante: viewHealth, journal: viewJournal }[tab];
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
    const res = await this.client.entries({ start: this._olderStart.toISOString(), end: new Date(new Date(this.data.entries_since).getTime() - 1000).toISOString() });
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
    if (!el || !this.data && el.dataset.act !== "tab") return;
    const act = el.dataset.act;
    const v = el.dataset.v;
    const ctx = this.ctx;
    try {
      switch (act) {
        case "back":
          history.back();
          break;
        case "tab":
          this.st.tab = v;
          store("tab", v);
          if (el.dataset.type !== undefined) this.st.journalType = el.dataset.type;
          this.render();
          this.$main.scrollIntoView?.({ block: "start" });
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
        case "drink":
          await quick.drink(ctx, el.dataset.id, v);
          break;
        case "vitd":
          await quick.vitaminD(ctx);
          break;
        case "give-allergen":
          quick.giveAllergen(ctx, v);
          break;
        case "settings":
          if (this.data) CarnetSheet.open(new SettingsForm(ctx));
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

/* Carte compacte pour les dashboards : custom:carnet-bebe-card */
const CARD_CSS = `
  ${BASE_CSS}
  ha-card, .fallback { display: block; padding: 14px; overflow: hidden; }
  .head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
  .head .n { font-size: 17px; font-weight: 700; }
  .head .a { font-size: 13px; color: var(--cb-muted); }
  .head .open { margin-left: auto; color: var(--cb-accent); font-weight: 650; font-size: 14px; padding: 6px 2px; }
  .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .stat { background: var(--cb-chip); border-radius: 12px; padding: 8px 10px; text-align: left; width: 100%; }
  .stat .k { font-size: 11.5px; color: var(--cb-muted); font-weight: 600; }
  .stat .v { font-size: 17px; font-weight: 750; font-variant-numeric: tabular-nums; }
  .stat .d { font-size: 11.5px; color: var(--cb-muted); }
  .q { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 8px; }
  .q button { min-height: 40px; border-radius: 10px; background: var(--cb-card); font-weight: 700; font-size: 13px; border: 1px solid ${tint(TYPES.biberon.color, 35)}; }
  .acts { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 10px; }
  .acts button { min-height: 52px; border-radius: 14px; background: var(--a-bg); display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 12px; font-weight: 650; gap: 2px; }
  .acts button .e { font-size: 22px; line-height: 1; }
  .acts button.live { background: ${TYPES.sommeil.color}; color: #fff; }
  .line { margin-top: 10px; font-size: 13px; }
`;

class CarnetBebeCard extends HTMLElement {
  static getStubConfig() {
    return {};
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  setConfig(config) {
    this.config = { show_actions: true, ...(config || {}) };
    if (this._hass && this.client) this.render();
  }

  getCardSize() {
    return 4;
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

  connectedCallback() {
    if (this.client && !this._off) this._off = this.client.on(() => this.render());
    clearInterval(this._tick);
    this._tick = setInterval(() => this.render(), 30000);
  }

  disconnectedCallback() {
    clearInterval(this._tick);
    if (this._off) {
      this._off();
      this._off = null;
    }
  }

  async _init() {
    const Card = customElements.get("ha-card") ? "ha-card" : "div";
    this.shadowRoot.innerHTML = `<style>${CARD_CSS}</style><${Card} class="${Card === "div" ? "fallback card" : ""}"><div class="c"><div class="empty">Chargement…</div></div></${Card}>`;
    this.$c = this.shadowRoot.querySelector(".c");
    this.shadowRoot.addEventListener("click", (ev) => this._click(ev));
    try {
      const babies = await CarnetClient.babies(this._hass);
      const entryId = this.config?.entry_id || babies[0]?.entry_id;
      if (!entryId) {
        this.$c.innerHTML = `<div class="empty">Aucun bébé configuré.</div>`;
        return;
      }
      this.client = CarnetClient.get(this._hass, entryId);
      if (this.isConnected) this._off = this.client.on(() => this.render());
    } catch (err) {
      this.$c.innerHTML = `<div class="empty">Carnet indisponible.</div>`;
    }
  }

  render() {
    const d = this.client?.data;
    if (!d || !this.$c) return;
    const s = d.summary;
    const b = s.bottles;
    const last = b.last;
    const sleeping = s.sleep.current;
    const pending = b.pending.map((id) => d.byId.get(id)).filter(Boolean)[0];
    const obs = s.observation.foods;
    const due = Object.entries(s.allergens).filter(([, a]) => a.due);
    const acts = [
      ["biberon", "🍼", "Biberon"],
      ["repas", "🥄", "Repas"],
      ["couche", "💧", "Couche"],
      ["sommeil", sleeping ? "☀️" : "😴", sleeping ? fmt.dur((Date.now() - new Date(sleeping.ts)) / MIN) : "Dodo"],
    ];
    this.$c.innerHTML = `
      <div class="head"><span class="n">${esc(d.baby.name)}</span><span class="a">${fmt.age(s.age)}</span>
        <button class="open" data-act="open">Ouvrir ›</button></div>
      ${
        pending
          ? `<div class="alert blue" style="margin-bottom:10px"><b>🍼 ${fmt.time(pending.ts)} · ${pending.prepared} ml</b> : combien ${esc(d.baby.name)} a bu ?
          <div class="q"><button data-act="drink" data-id="${pending.id}" data-v="all">Tout</button><button data-act="drink" data-id="${pending.id}" data-v="l30">−30</button>
          <button data-act="drink" data-id="${pending.id}" data-v="half">½</button><button data-act="edit" data-id="${pending.id}">…</button></div></div>`
          : ""
      }
      <div class="stats">
        <div class="stat"><div class="k">Dernier biberon</div><div class="v">${last ? fmt.ago(last.ts).replace("il y a ", "") : "—"}</div><div class="d">${last ? `${fmt.time(last.ts)} · ${last.consumed ?? "?"} ml` : ""}</div></div>
        <div class="stat"><div class="k">Aujourd'hui</div><div class="v">${b.today_consumed} ml</div><div class="d">${b.today_count} biberon${b.today_count > 1 ? "s" : ""}</div></div>
        <div class="stat"><div class="k">Prochain</div><div class="v">${b.next_estimate ? fmt.time(b.next_estimate) : "—"}</div><div class="d">estimation</div></div>
      </div>
      ${obs.length ? `<div class="line">🔍 <b>${obs.map((id) => esc(foodName(d, id))).join(", ")}</b> en observation jusqu'à ${fmt.weekday(s.observation.until)}</div>` : ""}
      ${due.length ? `<div class="line">🔁 À redonner : ${due.map(([k, a]) => `${d.allergens[k].emoji} ${a.days_since} j`).join(" · ")}</div>` : ""}
      ${d.settings.vitamin_d && !s.care.vitamin_d_today && new Date().getHours() >= 12 ? `<div class="line">💊 Vitamine D pas encore notée · <button style="color:var(--cb-accent);font-weight:650" data-act="vitd">Donnée ✓</button></div>` : ""}
      ${
        this.config.show_actions
          ? `<div class="acts">${acts
              .map(([t, e, l]) => `<button class="${t === "sommeil" && sleeping ? "live" : ""}" style="--a-bg:${tint(TYPES[t].color, 13)}" data-act="new" data-v="${t}"><span class="e">${e}</span>${l}</button>`)
              .join("")}</div>`
          : ""
      }`;
  }

  async _click(ev) {
    const el = ev.target.closest("[data-act]");
    if (!el || !this.client?.data) return;
    ev.stopPropagation();
    const ctx = this.ctx;
    const v = el.dataset.v;
    try {
      switch (el.dataset.act) {
        case "open":
          navigate("/carnet-bebe");
          break;
        case "drink":
          await quick.drink(ctx, el.dataset.id, v);
          break;
        case "edit": {
          const entry = this.client.data.byId.get(el.dataset.id);
          if (entry) openEntry(ctx, entry);
          break;
        }
        case "vitd":
          await quick.vitaminD(ctx);
          break;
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
    description: "Dernier biberon, lait du jour, observation en cours et saisie rapide.",
    preview: false,
  });
}
