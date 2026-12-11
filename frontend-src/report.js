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
