// Théorie musicale : instruments, tonalité, tempo, quantification
export const TPQ = 24; // ticks par noire

export const NOTE_FR = ['Do', 'Do♯', 'Ré', 'Ré♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
export const NOTE_EN = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const noteName = (m, fr = true, oct = true) =>
  (fr ? NOTE_FR : NOTE_EN)[((m % 12) + 12) % 12] + (oct ? Math.floor(m / 12) - 1 : '');

const G = { sign: 'G', line: 2 }, F = { sign: 'F', line: 4 }, C3 = { sign: 'C', line: 3 };
const G8 = { sign: 'G', line: 2, oct: -1 }, F8 = { sign: 'F', line: 4, oct: -1 };

// transpose = demi-tons (écrit - réel) ; keyShift = décalage d'armure en quintes
export const INSTRUMENTS = [
  { id: 'piano', name: 'Piano', group: 'Claviers', clefs: [G, F], transpose: 0, keyShift: 0, range: [21, 108], mono: false, timbre: 'piano', program: 0 },
  { id: 'organ', name: 'Orgue / Synthé', group: 'Claviers', clefs: [G, F], transpose: 0, keyShift: 0, range: [24, 103], mono: false, timbre: 'organ', program: 19 },
  { id: 'guitar', name: 'Guitare', group: 'Cordes pincées', clefs: [G8], transpose: 12, keyShift: 0, range: [40, 88], mono: false, timbre: 'pluck', program: 24, xt: { d: 0, c: 0, o: -1 } },
  { id: 'bass', name: 'Basse électrique', group: 'Cordes pincées', clefs: [F8], transpose: 12, keyShift: 0, range: [28, 67], mono: true, timbre: 'pluck', program: 33, xt: { d: 0, c: 0, o: -1 } },
  { id: 'ukulele', name: 'Ukulélé', group: 'Cordes pincées', clefs: [G], transpose: 0, keyShift: 0, range: [60, 81], mono: false, timbre: 'pluck', program: 24 },
  { id: 'violin', name: 'Violon', group: 'Cordes frottées', clefs: [G], transpose: 0, keyShift: 0, range: [55, 100], mono: true, timbre: 'string', program: 40 },
  { id: 'viola', name: 'Alto', group: 'Cordes frottées', clefs: [C3], transpose: 0, keyShift: 0, range: [48, 88], mono: true, timbre: 'string', program: 41 },
  { id: 'cello', name: 'Violoncelle', group: 'Cordes frottées', clefs: [F], transpose: 0, keyShift: 0, range: [36, 76], mono: true, timbre: 'string', program: 42 },
  { id: 'contrabass', name: 'Contrebasse', group: 'Cordes frottées', clefs: [F8], transpose: 12, keyShift: 0, range: [28, 67], mono: true, timbre: 'string', program: 43, xt: { d: 0, c: 0, o: -1 } },
  { id: 'flute', name: 'Flûte traversière', group: 'Bois', clefs: [G], transpose: 0, keyShift: 0, range: [60, 96], mono: true, timbre: 'flute', program: 73 },
  { id: 'recorder', name: 'Flûte à bec', group: 'Bois', clefs: [G], transpose: -12, keyShift: 0, range: [72, 98], mono: true, timbre: 'flute', program: 74, xt: { d: 0, c: 0, o: 1 } },
  { id: 'oboe', name: 'Hautbois', group: 'Bois', clefs: [G], transpose: 0, keyShift: 0, range: [58, 91], mono: true, timbre: 'reed', program: 68 },
  { id: 'clarinet', name: 'Clarinette en Si♭', group: 'Bois', clefs: [G], transpose: 2, keyShift: 2, range: [50, 91], mono: true, timbre: 'reed', program: 71, xt: { d: -1, c: -2, o: 0 } },
  { id: 'altosax', name: 'Saxophone alto (Mi♭)', group: 'Bois', clefs: [G], transpose: 9, keyShift: 3, range: [49, 81], mono: true, timbre: 'reed', program: 65, xt: { d: -5, c: -9, o: 0 } },
  { id: 'tenorsax', name: 'Saxophone ténor (Si♭)', group: 'Bois', clefs: [G], transpose: 14, keyShift: 2, range: [44, 76], mono: true, timbre: 'reed', program: 66, xt: { d: -1, c: -2, o: -1 } },
  { id: 'trumpet', name: 'Trompette en Si♭', group: 'Cuivres', clefs: [G], transpose: 2, keyShift: 2, range: [52, 82], mono: true, timbre: 'brass', program: 56, xt: { d: -1, c: -2, o: 0 } },
  { id: 'horn', name: 'Cor en Fa', group: 'Cuivres', clefs: [G], transpose: 7, keyShift: 1, range: [35, 77], mono: true, timbre: 'brass', program: 60, xt: { d: -4, c: -7, o: 0 } },
  { id: 'trombone', name: 'Trombone', group: 'Cuivres', clefs: [F], transpose: 0, keyShift: 0, range: [40, 72], mono: true, timbre: 'brass', program: 57 },
  { id: 'voice', name: 'Voix (clé de sol)', group: 'Voix', clefs: [G], transpose: 0, keyShift: 0, range: [53, 84], mono: true, timbre: 'voice', program: 52 },
  { id: 'voicelow', name: 'Voix grave (clé de fa)', group: 'Voix', clefs: [F], transpose: 0, keyShift: 0, range: [40, 67], mono: true, timbre: 'voice', program: 52 },
];
export const getInst = (id) => INSTRUMENTS.find((i) => i.id === id) || INSTRUMENTS[0];

// ---------- Tonalité (Krumhansl-Kessler) ----------
// profils de Temperley (2007) : les plus fiables sur nos tests (Medellin : 4/4 versions correctes)
const MAJ = [0.748, 0.06, 0.488, 0.082, 0.67, 0.46, 0.096, 0.715, 0.104, 0.366, 0.057, 0.4];
const MIN = [0.712, 0.084, 0.474, 0.618, 0.049, 0.46, 0.105, 0.747, 0.404, 0.067, 0.133, 0.33];
const MAJ_FIFTHS = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 1: -5, 5: -1, 10: -2, 3: -3, 8: -4 };
export const KEY_NAMES_FR = ['Do', 'Ré♭', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
export const KEY_NAMES_MIN_FR = ['Do', 'Do♯', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'Si♭', 'Si'];

export function keyInfo(tonic, minor) {
  const relMaj = minor ? (tonic + 3) % 12 : tonic;
  return {
    tonic, minor, fifths: MAJ_FIFTHS[relMaj],
    name: (minor ? KEY_NAMES_MIN_FR[tonic] : KEY_NAMES_FR[tonic]) + (minor ? ' mineur' : ' majeur'),
  };
}

function corr(a, b) {
  const ma = a.reduce((s, v) => s + v, 0) / 12, mb = b.reduce((s, v) => s + v, 0) / 12;
  let n = 0, da = 0, db = 0;
  for (let i = 0; i < 12; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return da && db ? n / Math.sqrt(da * db) : 0;
}

export function detectKey(notes, opt = {}) {
  const h = new Array(12).fill(0);
  for (const n of notes) h[n.pitch % 12] += 1;
  if (opt.bass === true && notes.length > 3) {
    // la basse du début et de la fin renforce la tonique
    const tot = h.reduce((a, v) => a + v, 0), end = Math.max(...notes.map((n) => n.start));
    const low = (arr) => arr.reduce((m, n) => (n.pitch < m.pitch ? n : m), arr[0]);
    const first = low(notes.filter((n) => n.start < notes[0].start + 0.15));
    const last = low(notes.filter((n) => n.start > end - 1.5));
    h[last.pitch % 12] += tot * 0.12; h[first.pitch % 12] += tot * 0.06;
  }
  let best = { s: -2, t: 0, m: false };
  for (let t = 0; t < 12; t++) {
    const rot = h.map((_, i) => h[(i + t) % 12]);
    const sM = corr(rot, MAJ), sm = corr(rot, MIN);
    if (sM > best.s) best = { s: sM, t, m: false };
    if (sm > best.s) best = { s: sm, t, m: true };
  }
  return keyInfo(best.t, best.m);
}

export const normFifths = (f) => { while (f > 6) f -= 12; while (f < -6) f += 12; return f; };

const SHARP = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
const FLAT = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];
export function spell(midi, fifths) {
  const [step, alter] = (fifths < 0 ? FLAT : SHARP)[midi % 12];
  return { step, alter, octave: Math.floor(midi / 12) - 1 };
}

// ---------- Tempo ----------
const FPS = 100;
function onsetEnvelope(notes) {
  const T = notes.reduce((m, n) => Math.max(m, n.start), 0) + 2;
  const env = new Float32Array(Math.ceil(T * FPS) + 4);
  const k = [0.25, 0.6, 1, 0.6, 0.25];
  for (const n of notes) {
    const i = Math.round(n.start * FPS), w = 0.4 + n.amp;
    for (let j = -2; j <= 2; j++) if (i + j >= 0 && i + j < env.length) env[i + j] += w * k[j + 2];
  }
  return env;
}
function bestPhase(env, lag) {
  let best = 0, bs = -1;
  const L = Math.max(1, Math.round(lag));
  for (let p = 0; p < L; p++) {
    let s = 0;
    for (let x = p; x < env.length; x += lag) s += env[Math.round(x)] || 0;
    if (s > bs) { bs = s; best = p; }
  }
  return best / FPS;
}
export function estimateTempo(notes, fixedBpm) {
  if (notes.length < 4) return { bpm: fixedBpm || 100, phase: notes[0]?.start || 0 };
  const env = onsetEnvelope(notes);
  if (fixedBpm) return { bpm: fixedBpm, phase: bestPhase(env, (60 * FPS) / fixedBpm) };
  const ac = (lag) => { let s = 0; for (let i = 0; i + lag < env.length; i++) s += env[i] * env[i + lag]; return s; };
  let bestLag = 50, bs = -1;
  const sc = [];
  for (let lag = 25; lag <= 130; lag++) {
    const bpm = (60 * FPS) / lag;
    const w = Math.exp(-0.5 * (Math.log2(bpm / 112) / 0.85) ** 2);
    const s = (ac(lag) + 0.5 * ac(lag * 2) + 0.25 * ac(Math.round(lag / 2))) * w;
    sc[lag] = s;
    if (s > bs) { bs = s; bestLag = lag; }
  }
  let lag = bestLag;
  const a = sc[lag - 1], b = sc[lag], c = sc[lag + 1];
  if (a != null && c != null) { const d = a - 2 * b + c; if (d) lag += (0.5 * (a - c)) / d; }
  let bpm = (60 * FPS) / lag;
  bpm = Math.round(bpm * 2) / 2;
  return { bpm, phase: bestPhase(env, (60 * FPS) / bpm) };
}

// ---------- Mono (mélodie) ----------
export function toMono(notes) {
  const s = [...notes].sort((a, b) => a.start - b.start || b.pitch - a.pitch);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    // attaques quasi simultanées : la plus aiguë parmi les notes assez fortes (ligne mélodique)
    let j = i, maxA = 0;
    while (j < s.length && s[j].start - s[i].start < 0.045) { maxA = Math.max(maxA, s[j].amp); j++; }
    const grp = s.slice(i, j).filter((x) => x.amp >= 0.5 * maxA);
    const n = { ...grp.reduce((h, x) => (x.pitch > h.pitch ? x : h), grp[0]) };
    i = j - 1;
    const prev = out[out.length - 1];
    if (prev && prev.start + prev.dur > n.start + 0.03) {
      const inside = n.start + n.dur <= prev.start + prev.dur + 0.08;
      if (n.pitch < prev.pitch - 7 || (n.pitch < prev.pitch && n.amp < 0.6 * prev.amp && inside)) continue; // accompagnement
      prev.dur = n.start - prev.start;
      if (prev.dur < 0.04) out.pop();
    }
    const last = out[out.length - 1];
    if (last && last.pitch === n.pitch && n.start < last.start + last.dur - 0.02) {
      last.dur = Math.max(last.dur, n.start + n.dur - last.start); last.amp = Math.max(last.amp, n.amp); continue;
    }
    out.push(n);
  }
  return out;
}

// ---------- Quantification ----------
export function quantize(notes, { bpm, phase, grid, shiftBeats = 0 }) {
  const spb = 60 / bpm, step = TPQ / grid;
  const first = notes.length ? Math.min(...notes.map((n) => n.start)) : 0;
  let origin = phase;
  while (origin > first + 0.12 * spb) origin -= spb;
  while (origin + spb <= first - 0.12 * spb) origin += spb;
  const shift = Math.round(shiftBeats * TPQ);
  const toTick = (t) => Math.round(((t - origin) / spb) * TPQ / step) * step + shift;
  let q = notes.map((n) => {
    const s = Math.max(0, toTick(n.start));
    let e = toTick(n.start + n.dur);
    if (e <= s) e = s + step;
    return { pitch: n.pitch, start: s, end: e, amp: n.amp, hand: n.hand };
  });
  q.sort((a, b) => a.pitch - b.pitch || a.start - b.start);
  const out = [];
  for (const n of q) {
    const p = out[out.length - 1];
    if (p && p.pitch === n.pitch && n.start < p.end) {
      if (n.start === p.start) { p.end = Math.max(p.end, n.end); continue; }
      p.end = n.start;
    }
    out.push(n);
  }
  out.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  // nettoyage : fins qui débordent légèrement sur l'attaque suivante (résonance) → coupées net
  const starts = [...new Set(out.map((n) => n.start))].sort((a, b) => a - b);
  const tol = Math.max(step, TPQ / 4);
  for (const n of out) {
    let lo = 0, hi = starts.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (starts[m] <= n.start) lo = m + 1; else hi = m; }
    const nx = starts[lo];
    if (nx != null && n.end > nx && n.end - nx <= tol) n.end = nx;
  }
  return { notes: out, origin, shift, spb };
}

export const fmtTime = (s) => {
  s = Math.max(0, s || 0);
  return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
};

// ---------- Nettoyage spécialisé par instrument ----------
// Supprime les harmoniques prises pour des notes (octave, quinte+octave, double octave)
export function removeGhosts(notes, strength = 1, keepRepeats = false, O = {}) {
  const on = (k) => O[k] !== false;
  let s = [...notes].sort((a, b) => a.start - b.start);
  // 1) « doum doum doum » : une même touche redétectée pendant qu'elle sonne encore, sans vraie nouvelle attaque → une seule note
  const lastP = {}, keep = [];
  for (const n of s) {
    const p = lastP[n.pitch];
    if (p) {
      const gap = n.start - (p.start + p.dur), weakAttack = (n.on ?? 0) < 0.55 || n.amp < p.amp * 0.85;
      if (on('rep') && !keepRepeats && gap < 0.12 && weakAttack) { p.dur = Math.max(p.dur, n.start + n.dur - p.start); p.amp = Math.max(p.amp, n.amp); continue; }
    }
    lastP[n.pitch] = n; keep.push(n);
  }
  s = keep;
  // 2) touches voisines (±1/±2 demi-tons) apparues en même temps qu'une note bien plus forte → bavure de la vraie note
  const near = new Set();
  for (let i = 0; i < s.length; i++) for (let j = i + 1; j < s.length && s[j].start - s[i].start < 0.07; j++) {
    const a = s[i], b = s[j], d = Math.abs(a.pitch - b.pitch);
    if (!on('nb') || d === 0 || d > 2) continue;
    const [weak, strong] = a.amp * Math.sqrt(a.dur) < b.amp * Math.sqrt(b.dur) ? [a, b] : [b, a];
    if (weak.amp < strong.amp * 0.75 * strength || weak.dur < strong.dur * 0.5) near.add(weak);
  }
  s = s.filter((n) => !near.has(n));
  const drop = new Set();
  for (let i = 0; i < s.length; i++) {
    const n = s[i];
    for (let j = i - 1; j >= 0 && n.start - s[j].start < 0.07; j--) check(n, s[j]);
    for (let j = i + 1; j < s.length && s[j].start - n.start < 0.07; j++) check(n, s[j]);
  }
  function check(n, m) {
    const d = n.pitch - m.pitch;
    if (on('oct') && (d === 12 || d === 19 || d === 24 || d === 28) && m.amp > n.amp * (1.25 / strength) && n.amp < 0.5) drop.add(n);
    // sous-harmoniques fantômes dans les graves (résonance de la pédale, caisse du piano)
    if (on('sub') && (d === -12 || d === -19 || d === -24) && n.pitch < 60 && m.amp > n.amp * (1.5 / strength) && n.amp < 0.4) drop.add(n);
  }
  // graves : ré-attaques parasites de la même note (< 250 ms, plus faibles) → fusion
  const lastLow = {};
  for (const n of s) {
    if (!on('bass') || drop.has(n) || n.pitch >= 55) continue;
    const p = lastLow[n.pitch];
    if (p && n.start - p.start < 0.25 && n.amp < p.amp * 1.1) { p.dur = Math.max(p.dur, n.start + n.dur - p.start); drop.add(n); continue; }
    lastLow[n.pitch] = n;
  }
  // notes isolées très faibles et très courtes = bruit (seuil plus strict dans les graves, où le bruit s'accumule)
  return s.filter((n) => !drop.has(n) && !(on('weak') && n.amp < 0.2 * strength && n.dur < 0.09) && !(on('weak') && n.pitch < 48 && n.amp < 0.26 * strength && n.dur < 0.15));
}

// Profils de détection par famille d'instrument
export const PROFILES = {
  keys: { ghost: 1, minMs: 50 },
  pluck: { ghost: 1, minMs: 50 },
  bowed: { ghost: 1.3, minMs: 90 },
  wind: { ghost: 1.3, minMs: 90 },
  voice: { ghost: 1.4, minMs: 110 },
};
export const familyOf = (inst) => ({ piano: 'keys', organ: 'keys', guitar: 'pluck', bass: 'pluck', ukulele: 'pluck', violin: 'bowed', viola: 'bowed', cello: 'bowed', contrabass: 'bowed', voice: 'voice', voicelow: 'voice' }[inst.id] || 'wind');

// Détection automatique de l'instrument (heuristique : polyphonie, tessiture, extinction du son)
export function detectInstrument(notes) {
  if (notes.length < 6) return { id: 'piano', conf: 0 };
  const s = [...notes].sort((a, b) => a.start - b.start);
  let clusters = 0, poly = 0;
  for (let i = 0; i < s.length;) { let j = i + 1; while (j < s.length && s[j].start - s[i].start < 0.05) j++; clusters++; if (j - i > 1) poly++; i = j; }
  let overl = 0; for (let i = 1; i < s.length; i++) if (s[i - 1].start + s[i - 1].dur > s[i].start + 0.08) overl++;
  const polyR = (poly + overl / 2) / clusters;
  const ps = s.map((n) => n.pitch).sort((a, b) => a - b), med = ps[ps.length >> 1];
  const lo = ps[Math.floor(ps.length * 0.05)], hi = ps[Math.floor(ps.length * 0.95)];
  const decs = s.filter((n) => n.dur > 0.25).map((n) => n.decay ?? 1).sort((a, b) => a - b);
  const decay = decs.length ? decs[decs.length >> 1] : 0.5; // < 0.55 → son qui s'éteint (percussif)
  const perc = decay < 0.55;
  let id, conf;
  if (polyR > 0.3) { id = perc && lo >= 40 && hi - lo <= 30 ? 'guitar' : 'piano'; conf = Math.min(1, polyR * 1.5); }
  else if (perc) { id = med < 45 ? 'bass' : hi - lo > 30 ? 'piano' : 'guitar'; conf = 0.5; }
  else if (med < 50) { id = 'cello'; conf = 0.45; }
  else if (med > 74) { id = 'flute'; conf = 0.5; }
  else { id = med < 58 ? 'voicelow' : 'voice'; conf = 0.55; }
  return { id, conf, polyR, decay, med };
}

// ---------- Attribution main gauche / main droite ----------
// Pour chaque accord : on teste toutes les coupures possibles et on garde la plus jouable
// (écart max d'une main ≈ 10e, continuité avec la position précédente, notes encore tenues).
export function assignHands(notes, split = 60) {
  const s = [...notes].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  let cL = Math.min(split - 7, 52), cR = Math.max(split + 7, 67);
  const held = [];
  for (let i = 0; i < s.length;) {
    let j = i + 1; while (j < s.length && s[j].start - s[i].start < 0.045) j++;
    const grp = s.slice(i, j).sort((a, b) => a.pitch - b.pitch), t = s[i].start;
    for (let h = held.length - 1; h >= 0; h--) if (held[h].start + held[h].dur <= t + 0.03) held.splice(h, 1);
    const hL = held.filter((n) => n.hand === 'L').map((n) => n.pitch), hR = held.filter((n) => n.hand === 'R').map((n) => n.pitch);
    let best = null;
    for (let k = 0; k <= grp.length; k++) {
      const L = grp.slice(0, k).map((n) => n.pitch).concat(hL), R = grp.slice(k).map((n) => n.pitch).concat(hR);
      const span = (a) => (a.length ? Math.max(...a) - Math.min(...a) : 0), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
      let c = 0;
      c += Math.max(0, span(L) - 14) * 12 + Math.max(0, span(R) - 14) * 12;     // main trop écartée
      c += Math.max(0, L.length - 5) * 30 + Math.max(0, R.length - 5) * 30;      // plus de 5 doigts
      if (L.length && R.length && Math.max(...L) > Math.min(...R) + 2) c += 25;  // croisement de mains
      if (k) c += Math.abs(mean(grp.slice(0, k).map((n) => n.pitch)) - cL) * 0.6;
      if (k < grp.length) c += Math.abs(mean(grp.slice(k).map((n) => n.pitch)) - cR) * 0.6;
      if (k && grp[k - 1].pitch >= split + 12) c += 8; if (k < grp.length && grp[k].pitch < split - 12) c += 8; // très loin de la zone habituelle
      if (!best || c < best.c) best = { c, k };
    }
    grp.forEach((n, x) => { n.hand = x < best.k ? 'L' : 'R'; held.push(n); });
    for (const hd of ['L', 'R']) {
      const g2 = grp.filter((n) => n.hand === hd);
      if (g2.length > 4) g2.sort((a, b) => a.amp - b.amp).slice(0, g2.length - 4).forEach((n) => { n.drop = true; });
    }
    const Ls = grp.slice(0, best.k), Rs = grp.slice(best.k);
    if (Ls.length) cL = cL * 0.6 + (Ls.reduce((a, n) => a + n.pitch, 0) / Ls.length) * 0.4;
    if (Rs.length) cR = cR * 0.6 + (Rs.reduce((a, n) => a + n.pitch, 0) / Rs.length) * 0.4;
    if (cR - cL < 7) { const m = (cR + cL) / 2; cL = m - 4; cR = m + 4; }
    i = j;
  }
  return notes.filter((n) => !n.drop);
}
