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
