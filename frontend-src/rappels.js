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
