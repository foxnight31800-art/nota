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
const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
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

export function detectKey(notes) {
  const h = new Array(12).fill(0);
  for (const n of notes) h[n.pitch % 12] += Math.min(n.dur, 2) * (0.3 + n.amp);
  if (notes.length > 3) {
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
    return { pitch: n.pitch, start: s, end: e, amp: n.amp };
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
