/* Lecture d'un code-barres (EAN-13, UPC-A, EAN-8) sur une photo, sans bibliothèque ni service extérieur.
   Principe : lignes de balayage horizontales puis verticales, seuil local, largeurs des barres comparées aux motifs
   EAN (comme ZXing), somme de contrôle vérifiée, vote entre les lignes. */

const EAN_L = [
  [3, 2, 1, 1],
  [2, 2, 2, 1],
  [2, 1, 2, 2],
  [1, 4, 1, 1],
  [1, 1, 3, 2],
  [1, 2, 3, 1],
  [1, 1, 1, 4],
  [1, 3, 1, 2],
  [1, 2, 1, 3],
  [3, 1, 1, 2],
];
const EAN_G = EAN_L.map((p) => [...p].reverse());
/* Parité des 6 chiffres de gauche (L = 0, G = 1) → premier chiffre de l'EAN-13 */
const EAN_FIRST = ["000000", "001011", "001101", "001110", "010011", "011001", "011100", "010101", "010110", "011010"];
const MAX_DIGIT_VARIANCE = 0.48; // écart moyen toléré par module (ZXing)
const MAX_RUN_VARIANCE = 0.7; // écart toléré sur une barre

function eanChecksumOk(digits) {
  const d = digits.split("").map(Number);
  const check = d.pop();
  const sum = d.reverse().reduce((acc, n, i) => acc + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/* Écart entre des largeurs mesurées et un motif (en modules), ou Infinity si trop différent. */
function patternVariance(widths, pattern) {
  const total = widths.reduce((a, b) => a + b, 0);
  const modules = pattern.reduce((a, b) => a + b, 0);
  if (total < modules) return Infinity;
  const unit = total / modules;
  let variance = 0;
  for (let i = 0; i < widths.length; i++) {
    const v = Math.abs(widths[i] - pattern[i] * unit) / unit;
    if (v > MAX_RUN_VARIANCE * (pattern[i] > 1 ? 1.6 : 1)) return Infinity;
    variance += v;
  }
  return variance / widths.length;
}

function bestDigit(widths, tables) {
  let best = null;
  tables.forEach((table, parity) => {
    table.forEach((pattern, digit) => {
      const v = patternVariance(widths, pattern);
      if (v < MAX_DIGIT_VARIANCE && (!best || v < best.v)) best = { digit, parity, v };
    });
  });
  return best;
}

function guardOk(widths, unit) {
  return widths.every((w) => w > unit * 0.35 && w < unit * 2.1);
}

/* runs : largeurs alternées en commençant par une barre (sombre) à l'indice 0. */
function decodeEan13At(runs, i) {
  if (i + 59 > runs.length) return null;
  const seg = runs.slice(i, i + 59);
  const unit = seg.reduce((a, b) => a + b, 0) / 95;
  if (!guardOk(seg.slice(0, 3), unit) || !guardOk(seg.slice(27, 32), unit) || !guardOk(seg.slice(56, 59), unit)) return null;
  // marge claire avant et après (au moins 3 modules : on tolère une photo serrée)
  if (i > 0 && runs[i - 1] < unit * 3) return null;
  if (i + 59 < runs.length && runs[i + 59] < unit * 3) return null;
  let parity = "";
  let digits = "";
  for (let k = 0; k < 6; k++) {
    const d = bestDigit(seg.slice(3 + k * 4, 7 + k * 4), [EAN_L, EAN_G]);
    if (!d) return null;
    digits += d.digit;
    parity += d.parity;
  }
  for (let k = 0; k < 6; k++) {
    const d = bestDigit(seg.slice(32 + k * 4, 36 + k * 4), [EAN_L]);
    if (!d) return null;
    digits += d.digit;
  }
  const first = EAN_FIRST.indexOf(parity);
  if (first < 0) return null;
  const code = `${first}${digits}`;
  return eanChecksumOk(code) ? code : null;
}

function decodeEan8At(runs, i) {
  if (i + 43 > runs.length) return null;
  const seg = runs.slice(i, i + 43);
  const unit = seg.reduce((a, b) => a + b, 0) / 67;
  if (!guardOk(seg.slice(0, 3), unit) || !guardOk(seg.slice(19, 24), unit) || !guardOk(seg.slice(40, 43), unit)) return null;
  if (i > 0 && runs[i - 1] < unit * 3) return null;
  if (i + 43 < runs.length && runs[i + 43] < unit * 3) return null;
  let digits = "";
  for (let k = 0; k < 4; k++) {
    const d = bestDigit(seg.slice(3 + k * 4, 7 + k * 4), [EAN_L]);
    if (!d) return null;
    digits += d.digit;
  }
  for (let k = 0; k < 4; k++) {
    const d = bestDigit(seg.slice(24 + k * 4, 28 + k * 4), [EAN_L]);
    if (!d) return null;
    digits += d.digit;
  }
  return eanChecksumOk(digits) ? digits : null;
}

/* Ligne de luminance → largeurs alternées (claire d'abord) avec un seuil local (moyenne glissante).
   Plusieurs réglages sont essayés : seuil fin (barres fines un peu floues) ou prudent (grain de la photo). */
function lineRuns(line, offsetFrac, smooth) {
  const n = line.length;
  let src = line;
  if (smooth) {
    src = new Float32Array(n);
    for (let i = 0; i < n; i++) src[i] = (line[Math.max(0, i - 1)] + 2 * line[i] + line[Math.min(n - 1, i + 1)]) / 4;
  }
  let lo = 255;
  let hi = 0;
  for (let i = 0; i < n; i++) {
    if (src[i] < lo) lo = src[i];
    if (src[i] > hi) hi = src[i];
  }
  const offset = Math.max(0.5, (hi - lo) * offsetFrac);
  const win = Math.max(15, Math.round(n / 12));
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + src[i];
  const runs = [];
  let prev = -1;
  let start = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - win);
    const b = Math.min(n, i + win + 1);
    const dark = src[i] < (prefix[b] - prefix[a]) / (b - a) - offset ? 1 : 0;
    if (i === 0) {
      if (dark) runs.push(0); // toujours commencer par une zone claire (éventuellement vide)
    } else if (dark !== prev) {
      runs.push(i - start);
      start = i;
    }
    prev = dark;
  }
  runs.push(n - start);
  return runs; // indices pairs = clair, impairs = sombre
}

const LINE_SETTINGS = [
  [0.005, false],
  [0.04, false],
  [0.02, true],
];

function decodeRuns(runs, votes) {
  for (const seq of [runs, [...runs].reverse()]) {
    const darkParity = seq === runs ? 1 : runs.length % 2;
    for (let i = darkParity; i < seq.length; i += 2) {
      const code = decodeEan13At(seq, i) || decodeEan8At(seq, i);
      if (code) {
        votes.set(code, (votes.get(code) || 0) + 1);
        i += 40;
      }
    }
  }
}

function decodeLine(line, votes) {
  for (const [offset, smooth] of LINE_SETTINGS) decodeRuns(lineRuns(line, offset, smooth), votes);
}

/* Lignes de balayage dans 12 directions (tous les 15°), chaque échantillon moyenné avec son voisin parallèle. */
function scanLuminance(lum, w, h, votes, lines = 60) {
  const cx = w / 2;
  const cy = h / 2;
  const half = Math.hypot(w, h) / 2;
  for (let step = 0; step < 12; step++) {
    const ang = (step * Math.PI) / 12;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    const px = Math.round(-dy);
    const py = Math.round(dx);
    for (let k = 1; k < lines; k++) {
      const off = ((k / lines) * 2 - 1) * half * 0.9;
      const ox = cx - dy * off;
      const oy = cy + dx * off;
      const samples = [];
      for (let t = -half; t <= half; t += 1) {
        const x = Math.round(ox + dx * t);
        const y = Math.round(oy + dy * t);
        if (x < 0 || y < 0 || x >= w || y >= h) {
          if (samples.length) break;
          continue;
        }
        const x2 = Math.min(w - 1, Math.max(0, x + px));
        const y2 = Math.min(h - 1, Math.max(0, y + py));
        samples.push((lum[y * w + x] + lum[y2 * w + x2]) / 2);
      }
      if (samples.length > 120) decodeLine(samples, votes);
    }
  }
}

function luminance(source, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  const w = Math.max(1, Math.round(source.width * scale));
  const h = Math.max(1, Math.round(source.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0, j = 0; j < lum.length; i += 4, j++) lum[j] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  return { lum, w, h, full: scale === 1 };
}

/* Image (ImageBitmap, HTMLImageElement ou canvas) → code lu, ou null. Deuxième passe en plus grand si besoin. */
function decodeBarcodeImage(source) {
  for (const maxSide of [1600, 3200]) {
    const { lum, w, h, full } = luminance(source, maxSide);
    const votes = new Map();
    scanLuminance(lum, w, h, votes);
    let best = null;
    for (const [code, n] of votes) if (!best || n > best.n) best = { code, n };
    if (best) return best.code;
    if (full) break; // l'image n'est pas plus grande : inutile de recommencer
  }
  return null;
}

/* Fichier (photo de l'appareil) → code lu, ou null. */
async function decodeBarcodeFile(file) {
  if (!file) return null;
  let source;
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (err) {
    source = await new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(e);
      };
      img.src = url;
    });
  }
  return decodeBarcodeImage(source);
}
