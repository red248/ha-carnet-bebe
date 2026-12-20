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
