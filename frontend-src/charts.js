/* Graphiques SVG (sans bibliothèque). */

const CHART_TEXT = "fill:var(--cb-muted);font-size:10px;font-family:inherit";

/* Barres empilées par jour : bu (plein), reste (clair), à compléter (gris). */
function bottleBars(series, { height = 190 } = {}) {
  const n = series.length;
  const W = 340;
  const H = height;
  const top = 18;
  const bottom = 22;
  const left = 6;
  const right = 6;
  const max = Math.max(200, ...series.map((r) => r.consumed + (r.leftover || 0)));
  const scale = (v) => ((H - top - bottom) * v) / max;
  const bw = (W - left - right) / n;
  const gap = Math.min(6, bw * 0.25);
  const past = series.slice(0, -1).filter((r) => r.bottles && !r.pending);
  const avg = past.length ? past.reduce((a, r) => a + r.consumed, 0) / past.length : null;
  let bars = "";
  series.forEach((r, i) => {
    const x = left + i * bw + gap / 2;
    const w = bw - gap;
    const base = H - bottom;
    const c = scale(r.consumed);
    const leftover = scale(r.leftover || 0);
    const d = new Date(`${r.date}T12:00:00`);
    const isToday = i === n - 1;
    bars += `<rect x="${x}" y="${base - c - leftover}" width="${w}" height="${leftover}" rx="3" fill="${tint(TYPES.biberon.color, 28)}"/>`;
    bars += `<rect x="${x}" y="${base - c}" width="${w}" height="${c}" rx="3" fill="${TYPES.biberon.color}" ${isToday ? 'fill-opacity=".65"' : ""}/>`;
    if (r.pending) {
      // biberons non remplis : barre en pointillés jusqu'au total connu + « ? »
      bars += `<rect x="${x + 1}" y="${base - Math.max(c + leftover, 18)}" width="${w - 2}" height="${Math.max(c + leftover, 18)}" rx="3" fill="none" stroke="${TYPES.biberon.color}" stroke-opacity=".6" stroke-dasharray="3 3"/>`;
    }
    if (n <= 14 && (r.consumed || r.pending)) {
      const label = `${r.consumed || ""}${r.pending ? `${r.consumed ? " " : ""}?` : ""}`;
      bars += `<text x="${x + w / 2}" y="${base - Math.max(c + leftover, r.pending ? 18 : 0) - 4}" text-anchor="middle" style="${CHART_TEXT};font-weight:600">${label}</text>`;
    }
    const every = n > 14 ? 5 : 1;
    if ((n - 1 - i) % every === 0) {
      const label = n > 14 ? `${d.getDate()}` : d.toLocaleDateString("fr-FR", { weekday: "narrow" }) + d.getDate();
      bars += `<text x="${x + w / 2}" y="${H - 6}" text-anchor="middle" style="${CHART_TEXT}${isToday ? ";font-weight:700" : ""}">${label}</text>`;
    }
  });
  const avgLine =
    avg !== null
      ? `<line x1="${left}" x2="${W - right}" y1="${H - bottom - scale(avg)}" y2="${H - bottom - scale(avg)}" stroke="var(--cb-text)" stroke-opacity=".45" stroke-dasharray="4 4"/>`
      : "";
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Lait bu par jour">${bars}${avgLine}</svg>`;
}

/* Rythme : une ligne par jour, de minuit à minuit. */
function rhythmChart(entries, days = 7) {
  const W = 340;
  const rowH = 26;
  const left = 34;
  const right = 6;
  const top = 16;
  const H = top + days * rowH + 4;
  const today = startOfDay(new Date());
  const x = (date, day) => left + ((date - day) / DAY) * (W - left - right);
  let out = "";
  for (let h = 0; h <= 24; h += 6) {
    const xx = left + (h / 24) * (W - left - right);
    out += `<line x1="${xx}" x2="${xx}" y1="${top - 4}" y2="${H}" stroke="var(--cb-line)"/>`;
    out += `<text x="${xx}" y="${top - 6}" text-anchor="middle" style="${CHART_TEXT}">${h}h</text>`;
  }
  for (let i = 0; i < days; i++) {
    const day = new Date(today.getTime() - i * DAY);
    const next = new Date(day.getTime() + DAY);
    const y = top + i * rowH + rowH / 2;
    out += `<text x="0" y="${y + 3}" style="${CHART_TEXT}">${day.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "")}</text>`;
    for (const e of entries) {
      const t = new Date(e.ts);
      if (e.type === "sommeil") {
        const end = e.end ? new Date(e.end) : new Date();
        const a = Math.max(t, day);
        const b = Math.min(end, next);
        if (b > a) {
          out += `<rect x="${x(a, day)}" y="${y - 9}" width="${Math.max(2, x(b, day) - x(a, day))}" height="18" rx="4" fill="${tint(TYPES.sommeil.color, 30)}"/>`;
        }
        continue;
      }
      if (t < day || t >= next) continue;
      if (e.type === "biberon") {
        const r = 3 + Math.min(6, ((e.consumed ?? e.prepared ?? 120) / 240) * 5);
        out += `<circle cx="${x(t, day)}" cy="${y}" r="${r}" fill="${TYPES.biberon.color}" ${e.consumed === null ? 'fill-opacity=".35"' : ""}/>`;
      } else if (e.type === "repas") {
        out += `<rect x="${x(t, day) - 3.5}" y="${y - 3.5}" width="7" height="7" transform="rotate(45 ${x(t, day)} ${y})" fill="${TYPES.repas.color}"/>`;
      } else if (e.type === "reaction") {
        out += `<text x="${x(t, day)}" y="${y + 4}" text-anchor="middle" style="font-size:11px">⚠️</text>`;
      }
    }
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Rythme des 7 derniers jours">${out}</svg>`;
}

/* Bande de la journée en cours (0 h → 24 h). */
function dayStrip(entries) {
  const W = 340;
  const H = 34;
  const day = startOfDay(new Date());
  const x = (t) => (Math.min(Math.max(t - day, 0), DAY) / DAY) * W;
  let out = `<rect x="0" y="12" width="${W}" height="10" rx="5" fill="var(--cb-chip)"/>`;
  out += `<rect x="0" y="12" width="${x(Date.now())}" height="10" rx="5" fill="${tint("#94a3b8", 30)}"/>`;
  for (const e of entries) {
    const t = new Date(e.ts).getTime();
    if (e.type === "sommeil") {
      const end = e.end ? new Date(e.end).getTime() : Date.now();
      if (end < day.getTime()) continue;
      out += `<rect x="${x(t)}" y="12" width="${Math.max(3, x(end) - x(t))}" height="10" rx="5" fill="${TYPES.sommeil.color}" fill-opacity=".55"/>`;
      continue;
    }
    if (t < day.getTime()) continue;
    const meta = TYPES[e.type];
    out += `<circle cx="${x(t)}" cy="17" r="${e.type === "biberon" ? 7 : 5}" fill="${meta.color}" stroke="#14244a" stroke-width="2"/>`;
  }
  for (const h of [6, 12, 18]) out += `<text x="${(h / 24) * W}" y="${H}" text-anchor="middle" style="${CHART_TEXT}">${h}h</text>`;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Journée">${out}</svg>`;
}

/* Courbe de croissance avec les bandes OMS. */
function growthChart(curves, points, measure, ageMonths) {
  const W = 340;
  const H = 230;
  const L = 34;
  const R = 8;
  const T = 10;
  const B = 24;
  const lastPoint = points.length ? points[points.length - 1].months : 0;
  const xmax = Math.min(24, Math.max(6, Math.ceil(Math.max(ageMonths, lastPoint) + 2)));
  const ref = curves[measure].filter((p) => p.m <= xmax);
  const values = points.map((p) => p[measure]);
  const lo = Math.min(...ref.map((p) => p.p3), ...values);
  const hi = Math.max(...ref.map((p) => p.p97), ...values);
  const raw = (hi - lo) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const ystep = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw);
  const ymin = Math.floor(lo / ystep) * ystep;
  const ymax = Math.ceil(hi / ystep) * ystep;
  const X = (m) => L + (m / xmax) * (W - L - R);
  const Y = (v) => T + (1 - (v - ymin) / (ymax - ymin)) * (H - T - B);
  const band = (lo, hi) =>
    ref.map((p, i) => `${i ? "L" : "M"}${X(p.m).toFixed(1)},${Y(p[hi]).toFixed(1)}`).join("") +
    ref
      .slice()
      .reverse()
      .map((p) => `L${X(p.m).toFixed(1)},${Y(p[lo]).toFixed(1)}`)
      .join("") +
    "Z";
  const line = (key) => ref.map((p, i) => `${i ? "L" : "M"}${X(p.m).toFixed(1)},${Y(p[key]).toFixed(1)}`).join("");
  const color = TYPES.mesure.color;
  let out = "";
  for (let v = ymin; v <= ymax + 1e-9; v += ystep) {
    out += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--cb-line)"/>`;
    out += `<text x="${L - 4}" y="${Y(v) + 3}" text-anchor="end" style="${CHART_TEXT}">${fmt.num(v, 1)}</text>`;
  }
  const xstep = xmax > 12 ? 3 : xmax > 8 ? 2 : 1;
  for (let m = 0; m < xmax - xstep / 2; m += xstep) {
    out += `<text x="${X(m)}" y="${H - 8}" text-anchor="middle" style="${CHART_TEXT}">${m}</text>`;
  }
  out += `<text x="${W - R}" y="${H - 8}" text-anchor="end" style="${CHART_TEXT}">mois</text>`;
  out += `<path d="${band("p3", "p97")}" fill="${tint(color, 10)}"/>`;
  out += `<path d="${band("p15", "p85")}" fill="${tint(color, 16)}"/>`;
  out += `<path d="${line("p50")}" fill="none" stroke="${color}" stroke-opacity=".5" stroke-dasharray="4 3"/>`;
  out += `<line x1="${X(ageMonths)}" x2="${X(ageMonths)}" y1="${T}" y2="${H - B}" stroke="var(--cb-text)" stroke-opacity=".25"/>`;
  if (points.length) {
    out += `<path d="${points.map((p, i) => `${i ? "L" : "M"}${X(p.months).toFixed(1)},${Y(p[measure]).toFixed(1)}`).join("")}" fill="none" stroke="${color}" stroke-width="2.5"/>`;
    out += points.map((p) => `<circle cx="${X(p.months)}" cy="${Y(p[measure])}" r="4.5" fill="${color}" stroke="#14244a" stroke-width="2"/>`).join("");
  }
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Courbe de croissance">${out}</svg>
    <div class="tiny muted" style="display:flex;gap:14px;flex-wrap:wrap;margin-top:4px">
      <span><span class="dot" style="background:${tint(color, 16)}"></span> P15–P85</span>
      <span><span class="dot" style="background:${tint(color, 10)}"></span> P3–P97</span>
      <span>– – médiane OMS</span></div>`;
}
