/* Vues du panneau. Chaque fonction reçoit le panneau (p) et renvoie du HTML. */

const PANEL_CSS = `
  ${BASE_CSS}
  :host { display: block; min-height: 100vh; min-height: 100dvh; background: var(--cb-bg); }
  .top {
    position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 6px;
    padding: calc(6px + env(safe-area-inset-top)) 8px 6px; min-height: 56px;
    background: var(--app-header-background-color, var(--cb-bg)); color: var(--app-header-text-color, var(--cb-text));
    border-bottom: 1px solid var(--cb-line);
  }
  .top .title { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 8px; font-size: 20px; font-weight: 700; }
  .top .age { font-size: 14px; font-weight: 500; opacity: .7; }
  .icon-btn { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; font-size: 20px; color: inherit; }
  .icon-btn.back { font-size: 34px; line-height: 1; padding-bottom: 4px; width: 36px; }
  .icon-btn[hidden] { display: none; }
  main { padding: 14px 14px calc(96px + env(safe-area-inset-bottom)); max-width: 1180px; margin: 0 auto; }
  .grid { display: grid; gap: 14px; }
  .grid > * { min-width: 0; }
  @media (min-width: 900px) {
    .grid.two { grid-template-columns: 1fr 1fr; align-items: start; }
    .span2 { grid-column: 1 / -1; }
  }
  nav.tabs {
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 6; display: flex; justify-content: center;
    background: var(--cb-card); border-top: 1px solid var(--cb-line);
    padding: 4px 4px calc(4px + env(safe-area-inset-bottom));
  }
  nav.tabs .in { display: flex; width: 100%; max-width: 640px; }
  nav.tabs button { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 2px; border-radius: 12px; font-size: 11px; font-weight: 600; color: var(--cb-muted); }
  nav.tabs button .e { font-size: 21px; filter: grayscale(1); opacity: .7; }
  nav.tabs button.on { color: var(--cb-accent); }
  nav.tabs button.on .e { filter: none; opacity: 1; }
  .actions { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
  @media (min-width: 900px) { .actions { grid-template-columns: repeat(8, 1fr); } }
  .action {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
    min-height: 78px; border-radius: 18px; background: var(--a-bg); font-size: 13px; font-weight: 650;
    border: 1px solid color-mix(in srgb, var(--a-c) 25%, transparent);
  }
  .action .e { font-size: 28px; line-height: 1; }
  .action.live { background: var(--a-c); color: #fff; }
  .tiles { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
  @media (min-width: 600px) { .tiles { grid-template-columns: repeat(3, 1fr); } }
  .tile { background: var(--cb-chip); border-radius: 14px; padding: 10px 12px; min-height: 64px; text-align: left; width: 100%; }
  .tile .k { font-size: 12px; color: var(--cb-muted); font-weight: 600; }
  .tile .v { font-size: 20px; font-weight: 750; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .tile .v small { font-size: 13px; font-weight: 600; color: var(--cb-muted); }
  .tile .d { font-size: 12px; color: var(--cb-muted); margin-top: 2px; }
  .pending { display: grid; gap: 10px; }
  .pending .q { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 10px; }
  .pending .q button { min-height: 44px; border-radius: 12px; background: var(--cb-card); font-weight: 700; font-size: 14px; border: 1px solid ${tint(TYPES.biberon.color, 35)}; }
  .progress { height: 6px; border-radius: 3px; background: var(--cb-chip); overflow: hidden; margin-top: 8px; }
  .progress > div { height: 100%; background: #f59e0b; border-radius: 3px; }
  .seg { display: flex; background: var(--cb-chip); border-radius: 12px; padding: 3px; gap: 3px; }
  .seg button { flex: 1; min-height: 36px; border-radius: 10px; font-weight: 600; font-size: 13px; padding: 0 10px; }
  .seg button.on { background: var(--cb-card); box-shadow: 0 1px 3px rgba(0,0,0,.15); }
  .allergens { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
  @media (min-width: 560px) { .allergens { grid-template-columns: repeat(3, 1fr); } }
  @media (min-width: 900px) { .allergens { grid-template-columns: repeat(4, 1fr); } }
  .al { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 12px; background: var(--cb-chip); text-align: left; width: 100%; border: 1.5px solid transparent; }
  .al.due { border-color: #f59e0b; }
  .al.on { border-color: var(--cb-accent); }
  .al .e { font-size: 20px; }
  .al .n { font-size: 13px; font-weight: 650; line-height: 1.2; }
  .al .st { font-size: 11.5px; line-height: 1.2; margin-top: 1px; }
  .food { display: flex; align-items: center; gap: 10px; padding: 9px 2px; border-bottom: 1px solid var(--cb-line); width: 100%; text-align: left; }
  .food:last-child { border-bottom: 0; }
  .food .e { font-size: 22px; width: 30px; text-align: center; flex: none; }
  .dots { display: inline-flex; gap: 3px; }
  .dots i { width: 7px; height: 7px; border-radius: 50%; background: var(--cb-line); display: block; }
  .dots i.f { background: var(--dc, #22c55e); }
  .search { width: 100%; min-height: 44px; padding: 10px 14px; border-radius: 12px; border: 1px solid var(--cb-line); background: var(--cb-card); font-size: 16px; outline: none; }
  .day-head { position: sticky; top: 56px; z-index: 2; background: var(--cb-bg); padding: 10px 2px 6px; font-weight: 700; font-size: 14px; display: flex; gap: 8px; }
  .day-head .muted { font-weight: 500; }
  .more { display: block; width: 100%; padding: 12px; text-align: center; color: var(--cb-accent); font-weight: 650; }
  .scroll-x { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
  .scroll-x::-webkit-scrollbar { display: none; }
  .vitd { display: flex; gap: 6px; flex-wrap: wrap; }
  .vitd span { width: 30px; height: 30px; border-radius: 9px; display: grid; place-items: center; font-size: 11px; font-weight: 700; background: var(--cb-chip); color: var(--cb-muted); }
  .vitd span.ok { background: ${TYPES.soin.color}; color: #fff; }
  .error { padding: 40px 20px; text-align: center; }
`;

function iconBox(type, emoji) {
  const t = TYPES[type] || TYPES.note;
  return `<span class="ico" style="--i-bg:${tint(t.color, 16)}">${emoji || t.emoji}</span>`;
}

function entryRow(data, e, { showDay = false } = {}) {
  const detail = entryDetail(data, e);
  const who = e.updated_by || e.by_name;
  return `<button class="list-item" data-act="edit" data-id="${esc(e.id)}">
    ${iconBox(e.type, e.type === "note" && e.milestone ? "⭐" : e.type === "couche" ? DIAPER_EMOJI[e.kind] : null)}
    <span class="grow"><div class="t ellipsis">${esc(entryTitle(data, e))}</div>${detail ? `<div class="s ellipsis">${esc(detail)}</div>` : ""}</span>
    <span class="time">${showDay ? `${fmt.dateShort(e.ts)} ` : ""}${fmt.time(e.ts)}</span>
    ${who ? `<span class="who" title="${esc(who)}">${esc(initials(who))}</span>` : ""}
  </button>`;
}

function observationBanner(p) {
  const d = p.data;
  const obs = d.summary.observation;
  const days = d.settings.observation_days;
  if (!obs.foods.length) {
    const tried = d.summary.counts.tested;
    if (!tried || !days) return "";
    return `<div class="alert green">✅ Aucun aliment en observation : un nouvel aliment peut être proposé.</div>`;
  }
  const items = obs.foods
    .map((id) => {
      const st = d.summary.foods[id];
      const start = new Date(st.first).getTime();
      const end = new Date(st.obs_until).getTime();
      const pct = Math.min(100, Math.max(0, ((Date.now() - start) / (end - start)) * 100));
      return `<div style="margin-top:8px"><b>${esc(foodEmoji(d, id))} ${esc(foodName(d, id))}</b>
        <span class="muted small">· introduit ${fmt.day(st.first).toLowerCase()} à ${fmt.time(st.first)} · ${st.exposures} prise(s)</span>
        <div class="progress"><div style="width:${pct}%"></div></div></div>`;
    })
    .join("");
  return `<div class="alert">🔍 <b>En observation</b> jusqu'à ${fmt.weekday(obs.until)}. Surveillez la peau, les selles, le comportement ; évitez un autre nouvel aliment d'ici là.${items}</div>`;
}

function allergenDue(p) {
  const d = p.data;
  const due = Object.entries(d.summary.allergens).filter(([, a]) => a.due);
  if (!due.length) return "";
  return `<div class="card"><h3>🔁 Allergènes à redonner</h3>
    <div class="small muted" style="margin:-4px 0 10px">Déjà introduits, pas redonnés depuis ${d.settings.allergen_reminder_days} jours ou plus.</div>
    <div class="chips">${due
      .map(
        ([key, a]) =>
          `<button class="chip" data-act="give-allergen" data-v="${key}">${d.allergens[key].emoji} ${esc(d.allergens[key].name.split(" (")[0])} · <b>${a.days_since} j</b></button>`,
      )
      .join("")}</div></div>`;
}

function pendingCard(p) {
  const d = p.data;
  const ids = d.summary.bottles.pending;
  if (!ids.length) return "";
  return `<div class="pending">${ids
    .map((id) => d.byId.get(id))
    .filter(Boolean)
    .map(
      (b) => `<div class="alert blue"><b>🍼 Biberon de ${fmt.time(b.ts)}</b> (${b.prepared} ml${b.auto ? ", détecté" : ""}) : combien ${esc(d.baby.name)} a bu ?
        <div class="q">
          <button data-act="drink" data-id="${b.id}" data-v="all">Tout</button>
          <button data-act="drink" data-id="${b.id}" data-v="l30">Reste 30</button>
          <button data-act="drink" data-id="${b.id}" data-v="half">½</button>
          <button data-act="edit" data-id="${b.id}">Autre…</button>
        </div></div>`,
    )
    .join("")}</div>`;
}

function viewToday(p) {
  const d = p.data;
  const s = d.summary;
  const b = s.bottles;
  const sleeping = s.sleep.current;
  const actions = [
    ["biberon", "🍼", "Biberon"],
    ["repas", "🥄", "Repas"],
    ["couche", "💧", "Couche"],
    ["sommeil", sleeping ? "☀️" : "😴", sleeping ? "Réveil" : "Dodo"],
    ["soin", "💊", "Soin"],
    ["temperature", "🌡️", "Temp."],
    ["reaction", "⚠️", "Réaction"],
    ["plus", "➕", "Plus"],
  ];
  const actionHtml = actions
    .map(([type, emoji, label]) => {
      const c = (TYPES[type] || TYPES.note).color;
      const live = type === "sommeil" && sleeping;
      return `<button class="action ${live ? "live" : ""}" style="--a-c:${c};--a-bg:${tint(c, 13)}" data-act="new" data-v="${type}">
        <span class="e">${emoji}</span>${live ? `Réveil · ${fmt.dur((Date.now() - new Date(sleeping.ts)) / MIN)}` : label}</button>`;
    })
    .join("");
  const last = b.last;
  const todays = d.entries.filter((e) => dayKey(e.ts) === dayKey(new Date()) || (e.type === "sommeil" && (!e.end || dayKey(e.end) === dayKey(new Date()))));
  const vit = d.settings.vitamin_d;
  const tiles = [
    `<button class="tile" data-act="tab" data-v="biberons"><div class="k">🍼 Dernier biberon</div>
      <div class="v">${last ? fmt.ago(last.ts).replace("il y a ", "") : "—"}</div>
      <div class="d">${last ? `${fmt.time(last.ts)} · ${last.consumed ?? "?"}/${last.prepared ?? "?"} ml` : "aucun"}</div></button>`,
    `<button class="tile" data-act="tab" data-v="biberons"><div class="k">🥛 Lait aujourd'hui</div>
      <div class="v">${b.today_consumed} <small>ml</small></div>
      <div class="d">${b.today_count} biberon${b.today_count > 1 ? "s" : ""}${b.pending.length ? ` · ${b.pending.length} à compléter` : ""}</div></button>`,
    `<div class="tile"><div class="k">⏱️ Prochain (estimé)</div>
      <div class="v">${b.next_estimate ? fmt.time(b.next_estimate) : "—"}</div>
      <div class="d">${b.median_interval_min ? `toutes les ${fmt.dur(b.median_interval_min)} env.` : "pas assez de données"}</div></div>`,
    `<button class="tile" data-act="tab" data-v="journal" data-type="couche"><div class="k">💧 Couches</div>
      <div class="v">${s.diapers.today}</div>
      <div class="d">${s.diapers.today_poo} selles${s.diapers.last_poo ? ` · dernières ${fmt.ago(s.diapers.last_poo.ts)}` : ""}</div></button>`,
    `<div class="tile"><div class="k">😴 Sommeil</div>
      <div class="v">${fmt.dur(s.today_sleep_min)}</div>
      <div class="d">${sleeping ? `dort depuis ${fmt.time(sleeping.ts)}` : s.sleep.last ? `réveillé ${fmt.ago(s.sleep.last.end)}` : "aujourd'hui"}</div></div>`,
    `<button class="tile" data-act="tab" data-v="aliments"><div class="k">🥄 Repas</div>
      <div class="v">${s.today_meals}</div>
      <div class="d">${s.new_today.length ? `★ ${s.new_today.map((id) => esc(foodName(d, id))).join(", ")}` : s.last_meal ? `dernier ${fmt.ago(s.last_meal.ts)}` : "pas encore"}</div></button>`,
  ].join("");
  const vitCard =
    vit && !s.care.vitamin_d_today
      ? `<div class="alert green row"><span class="grow">💊 <b>Vitamine D</b> pas encore notée aujourd'hui.</span><button class="btn" style="min-height:38px;padding:6px 14px" data-act="vitd">Donnée ✓</button></div>`
      : "";
  return `<div class="grid two">
    <div class="grid">
      <div class="actions">${actionHtml}</div>
      ${pendingCard(p)}
      ${vitCard}
      <div class="card"><h3>Aujourd'hui <span class="right muted small">${vit && s.care.vitamin_d_today ? "Vitamine D ✓" : ""}</span></h3><div class="tiles">${tiles}</div></div>
      ${observationBanner(p)}
      ${allergenDue(p)}
    </div>
    <div class="card"><h3>Journée <span class="right"><button class="small" style="color:var(--cb-accent);font-weight:650" data-act="tab" data-v="journal">Tout le journal ›</button></span></h3>
      ${dayStrip(todays)}
      <div style="margin-top:6px">${
        todays.length ? todays.map((e) => entryRow(d, e)).join("") : `<div class="empty">Rien de noté aujourd'hui pour l'instant.</div>`
      }</div></div>
  </div>`;
}

function viewBottles(p) {
  const d = p.data;
  const s = d.summary;
  const n = p.st.bottleDays;
  const series = s.series.slice(-n);
  const past = series.slice(0, -1).filter((r) => r.bottles);
  const avgDay = past.length ? Math.round(past.reduce((a, r) => a + r.consumed, 0) / past.length) : null;
  const avgCount = past.length ? past.reduce((a, r) => a + r.bottles, 0) / past.length : null;
  const known = d.entries.filter((e) => e.type === "biberon" && e.consumed !== null && Date.now() - new Date(e.ts) < n * DAY);
  const avgBottle = known.length ? Math.round(known.reduce((a, e) => a + e.consumed, 0) / known.length) : null;
  const left = known.length ? Math.round(known.reduce((a, e) => a + Math.max(0, (e.prepared || e.consumed) - e.consumed), 0) / known.length) : null;
  const bottles = d.entries.filter((e) => e.type === "biberon").slice(0, 40);
  const groups = groupByDay(bottles);
  return `<div class="grid two">
    <div class="grid">
      <div class="card">
        <h3>🍼 Lait bu par jour</h3>
        <div class="seg" style="margin-bottom:12px">${[7, 14, 30]
          .map((k) => `<button class="${n === k ? "on" : ""}" data-act="bottle-days" data-v="${k}">${k} jours</button>`)
          .join("")}</div>
        ${bottleBars(series)}
        <div class="tiny muted row wrap" style="margin-top:4px;gap:14px">
          <span><span class="dot" style="background:${TYPES.biberon.color}"></span> bu</span>
          <span><span class="dot" style="background:${tint(TYPES.biberon.color, 28)}"></span> resté dans le biberon</span>
          <span>– – moyenne</span></div>
      </div>
      <div class="card"><div class="tiles">
        <div class="tile"><div class="k">Moyenne / jour</div><div class="v">${avgDay ?? "—"} <small>ml</small></div><div class="d">${n} derniers jours</div></div>
        <div class="tile"><div class="k">Moyenne / biberon</div><div class="v">${avgBottle ?? "—"} <small>ml</small></div><div class="d">${left !== null ? `reste ${left} ml en moyenne` : ""}</div></div>
        <div class="tile"><div class="k">Biberons / jour</div><div class="v">${avgCount !== null ? fmt.num(avgCount) : "—"}</div><div class="d">${s.bottles.median_interval_min ? `toutes les ${fmt.dur(s.bottles.median_interval_min)}` : ""}</div></div>
        <div class="tile"><div class="k">Sur 24 h glissantes</div><div class="v">${s.bottles.last24} <small>ml</small></div><div class="d">${avgDay ? `${Math.round((s.bottles.last24 / avgDay) * 100)} % de la moyenne` : ""}</div></div>
      </div></div>
      <div class="card"><h3>🕒 Rythme · 7 jours</h3>${rhythmChart(d.entries)}
        <div class="tiny muted row wrap" style="margin-top:4px;gap:14px">
          <span><span class="dot" style="background:${TYPES.biberon.color}"></span> biberon</span>
          <span><span class="dot" style="background:${TYPES.repas.color};border-radius:2px"></span> repas</span>
          <span><span class="dot" style="background:${tint(TYPES.sommeil.color, 30)}"></span> sommeil</span></div></div>
    </div>
    <div class="card"><h3>Derniers biberons <span class="right"><button class="btn primary" style="min-height:36px;padding:6px 12px" data-act="new" data-v="biberon">+ Biberon</button></span></h3>
      ${groups.length ? groups.map(([day, list]) => `<div class="day-head">${fmt.day(day)}<span class="muted">· ${list.reduce((a, e) => a + (e.consumed || 0), 0)} ml</span></div>${list.map((e) => entryRow(d, e)).join("")}`).join("") : `<div class="empty">Aucun biberon noté.</div>`}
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
    <span class="badge" style="--b-bg:${tint(meta.color, 18)};--b-fg:${meta.color}">${meta.short}</span>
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
  return `<div class="grid two">
    <div class="grid">
      <div class="actions" style="grid-template-columns:repeat(3,1fr)">
        <button class="action" style="--a-c:${TYPES.repas.color};--a-bg:${tint(TYPES.repas.color, 13)}" data-act="new" data-v="repas"><span class="e">🥄</span>Repas</button>
        <button class="action" style="--a-c:${TYPES.reaction.color};--a-bg:${tint(TYPES.reaction.color, 13)}" data-act="new" data-v="reaction"><span class="e">⚠️</span>Réaction</button>
        <button class="action" style="--a-c:#64748b;--a-bg:${tint("#64748b", 13)}" data-act="report"><span class="e">📄</span>Rapport</button>
      </div>
      ${observationBanner(p)}
      <div class="card"><h3>🧪 Allergènes majeurs <span class="right muted small">${Object.values(s.allergens).filter((a) => a.status !== "jamais").length}/14 testés</span></h3>
        <div class="allergens">${allergens}</div>
        <div class="hint tiny muted" style="margin-top:10px">Statut d'après les aliments qui contiennent l'allergène. Toucher pour filtrer la liste.</div></div>
      <div class="card"><div class="tiles">
        <div class="tile"><div class="k">Aliments goûtés</div><div class="v">${s.counts.tested}</div><div class="d">${firstMeal ? `depuis le ${fmt.dateShort(firstMeal.ts)}` : "pas encore commencé"}</div></div>
        <div class="tile"><div class="k">Bien tolérés</div><div class="v">${Object.values(s.foods).filter((f) => f.status === "tolere").length}</div><div class="d">≥ ${d.settings.tolerance_exposures} prises sans réaction</div></div>
        <div class="tile"><div class="k">Réactions</div><div class="v">${s.counts.reactions}</div><div class="d">${counts.reaction} aliment(s) concerné(s)</div></div>
      </div></div>
    </div>
    <div class="card">
      <div class="row" style="margin-bottom:10px"><input class="search grow" type="search" data-f="food-search" placeholder="Rechercher un aliment" value="${esc(p.st.foodSearch)}">
        <button class="btn" data-act="food-add" title="Ajouter un aliment">+</button></div>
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
  const names = { weight: "Poids", length: "Taille", head: "Périmètre crânien" };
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
  return `<div class="grid two">
    <div class="card span2-no">
      <h3>📈 Croissance <span class="right"><button class="btn primary" style="min-height:36px;padding:6px 12px" data-act="new" data-v="mesure">+ Mesure</button></span></h3>
      <div class="seg" style="margin-bottom:10px">${Object.entries(names)
        .map(([k, label]) => `<button class="${m === k ? "on" : ""}" data-act="growth" data-v="${k}">${k === "head" ? "Crâne" : label}</button>`)
        .join("")}</div>
      ${growthChart(d.curves, points, m, s.age.months_float)}
      <div style="margin-top:10px" class="small">${
        last
          ? `Dernière mesure : <b>${fmt.num(last[m], 3)} ${units[m]}</b> le ${fmt.date(last.ts)} · <b>${last[`${m}_p`] !== null ? `${fmt.num(last[`${m}_p`], 0)}ᵉ percentile` : "hors courbe"}</b> (OMS, ${d.baby.sex === "girl" ? "fille" : "garçon"})`
          : `<span class="muted">Aucune mesure : notez celles du carnet de santé (poids, taille, périmètre crânien) pour voir la courbe.</span>`
      }</div>
      ${points.length > 1 ? `<div style="margin-top:6px">${points
        .slice(-4)
        .reverse()
        .map((g) => `<button class="list-item" data-act="edit" data-id="${g.id}"><span class="grow small">${fmt.date(g.ts)}</span><b>${fmt.num(g[m], 3)} ${units[m]}</b><span class="muted small">P${fmt.num(g[`${m}_p`], 0)}</span></button>`)
        .join("")}</div>` : ""}
    </div>
    <div class="grid">
      ${d.settings.vitamin_d ? `<div class="card"><h3>💊 Vitamine D · 14 jours <span class="right">${s.care.vitamin_d_today ? `<span class="badge" style="--b-bg:${tint(TYPES.soin.color, 20)}">✓ aujourd'hui</span>` : `<button class="btn" style="min-height:34px;padding:4px 12px" data-act="vitd">Donnée ✓</button>`}</span></h3><div class="vitd">${vit}</div></div>` : ""}
      <div class="card"><h3>💊 Médicaments <span class="right"><button class="btn" style="min-height:34px;padding:4px 12px" data-act="new" data-v="soin">+ Soin</button></span></h3>
        ${
          s.care.medicines.length
            ? s.care.medicines
                .map(
                  (m) => `<div class="list-item"><span class="ico" style="--i-bg:${tint(TYPES.soin.color, 16)}">💊</span>
                <span class="grow"><div class="t">${esc(m.name)}</div><div class="s">dernière prise ${fmt.ago(m.last)} (${fmt.time(m.last)})${m.dose ? ` · ${esc(m.dose)}` : ""} · ${m.count_24h}× sur 24 h</div></span>
                <button class="btn" style="min-height:36px;padding:4px 12px" data-act="medicine" data-v="${esc(m.name)}">+ Prise</button></div>`,
                )
                .join("")
            : `<div class="empty">Aucun médicament noté.</div>`
        }</div>
      <div class="card"><h3>🌡️ Températures <span class="right"><button class="btn" style="min-height:34px;padding:4px 12px" data-act="new" data-v="temperature">+</button></span></h3>
        ${temps.length ? temps.map((e) => entryRow(d, e, { showDay: true })).join("") : `<div class="empty">Aucune prise de température.</div>`}</div>
      <div class="card"><h3>⚠️ Réactions <span class="right muted small">${reactions.length}</span></h3>
        ${reactions.length ? reactions.map((e) => entryRow(d, e, { showDay: true })).join("") : `<div class="empty">Aucune réaction notée.</div>`}</div>
      <div class="card"><h3>⭐ Grandes premières <span class="right"><button class="btn" style="min-height:34px;padding:4px 12px" data-act="new" data-v="note" data-milestone="1">+</button></span></h3>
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
    .map(([k, t]) => `<button class="chip ${type === k ? "on" : ""}" style="--chip-color:${t.color}" data-act="journal-type" data-v="${k}">${t.emoji} ${t.label}</button>`)
    .join("");
  return `<div class="grid">
    <div class="scroll-x"><button class="chip ${!type ? "on" : ""}" data-act="journal-type" data-v="">Tout</button>${filters}</div>
    <div class="card">
      ${groups.length ? groups.map(([day, list]) => `<div class="day-head">${fmt.day(day)}<span class="muted">· ${list.length}</span></div>${list.map((e) => entryRow(d, e)).join("")}`).join("") : `<div class="empty">Rien à afficher.</div>`}
      ${p.noMore ? `<div class="empty small">Début du carnet.</div>` : `<button class="more" data-act="older">Charger les 30 jours précédents</button>`}
    </div>
    <div class="card"><h3>📦 Données</h3>
      <div class="hint small muted" style="margin-bottom:10px">Tout est stocké dans Home Assistant (et donc dans ses sauvegardes). Rien ne part dans le cloud.</div>
      <div class="chips">
        <button class="chip" data-act="export-csv">⬇️ Tableau CSV</button>
        <button class="chip" data-act="export-json">⬇️ Sauvegarde JSON</button>
        ${d.user.is_admin ? `<button class="chip" data-act="import">⬆️ Importer une sauvegarde</button>` : ""}
        <button class="chip" data-act="report">📄 Rapport pour le médecin</button>
      </div></div>
  </div>`;
}
