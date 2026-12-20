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
