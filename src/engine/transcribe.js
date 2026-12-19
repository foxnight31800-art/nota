// Décodage audio + réseau neuronal Basic Pitch (Spotify) + extraction de notes optimisée
import * as tf from '@tensorflow/tfjs';
import { BasicPitch } from '@spotify/basic-pitch';
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm';

export const SR = 22050;
const HOP = 256, NB = 88, FPS = SR / HOP;
const ANNOT_N_FRAMES = Math.floor(SR / HOP) * 2;
const AUDIO_N_SAMPLES = SR * 2 - HOP;
const WINDOW_OFFSET = (HOP / SR) * (ANNOT_N_FRAMES - AUDIO_N_SAMPLES / HOP) + 0.0018;
const frameToTime = (f) => (f * HOP) / SR - WINDOW_OFFSET * Math.floor(f / ANNOT_N_FRAMES);

let model = null, handlerRef = null;
const BASE = () => globalThis.__BASE || document.baseURI;
export let backendName = '';
export async function getModel() {
  if (model) return model;
  setWasmPaths(new URL('tfjs/', BASE()).href);
  const base = new URL('model/', BASE()).href;
  const handler = handlerRef = { load: async () => {
    const [mj, wj] = await Promise.all([fetch(base + 'model.json').then((r) => r.json()), fetch(base + 'weights.json').then((r) => r.json())]);
    const bin = Uint8Array.from(atob(wj.b64), (c) => c.charCodeAt(0));
    return { modelTopology: mj.modelTopology, weightSpecs: mj.weightsManifest[0].weights, weightData: bin.buffer, format: mj.format, generatedBy: mj.generatedBy, convertedBy: mj.convertedBy };
  } };
  // WASM (processeur, fiable sur tous les téléphones), sinon CPU
  for (const be of ['wasm', 'cpu']) {
    try {
      if (!(await tf.setBackend(be))) continue;
      await tf.ready();
      const m = new BasicPitch(tf.loadGraphModel(handler));
      await m.model;
      await m.evaluateModel(new Float32Array(SR), () => {}, () => {}); // test réel (shaders compilés)
      model = m; backendName = be;
      return model;
    } catch (e) { console.warn('backend', be, 'KO', e); }
  }
  throw new Error('moteur IA indisponible sur cet appareil');
}

export async function decodeAudio(arrayBuffer, sr = SR, rate = 1) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  const buf = await new Promise((res, rej) => ctx.decodeAudioData(arrayBuffer.slice(0), res, rej));
  ctx.close?.();
  const len = Math.max(1, Math.ceil((buf.duration * sr) / rate));
  const off = new OfflineAudioContext(1, len, sr);
  const src = off.createBufferSource();
  src.buffer = buf; src.playbackRate.value = rate; src.connect(off.destination); src.start();
  const r = await off.startRendering();
  const pcm = r.getChannelData(0);
  let pk = 0;
  for (let i = 0; i < pcm.length; i++) { const a = Math.abs(pcm[i]); if (a > pk) pk = a; }
  if (pk > 1e-4) { const g = 0.95 / pk; for (let i = 0; i < pcm.length; i++) pcm[i] *= g; }
  return { pcm, duration: buf.duration };
}

export async function runModel(pcm, onProgress) {
  try { return await runOnce(pcm, onProgress); }
  catch (e) { // repli sur le CPU si le moteur échoue en cours de route
    console.warn(e); model = null; await tf.setBackend('cpu'); await tf.ready();
    model = new BasicPitch(tf.loadGraphModel(handlerRef)); await model.model; backendName = 'cpu';
    return runOnce(pcm, onProgress);
  }
}
async function runOnce(pcm, onProgress) {
  const m = await getModel();
  const fr = [], on = [];
  await m.evaluateModel(pcm, (f, o) => { for (const r of f) fr.push(r); for (const r of o) on.push(r); }, (p) => onProgress?.(p));
  const n = fr.length;
  const frames = new Float32Array(n * NB), onsets = new Float32Array(n * NB);
  for (let i = 0; i < n; i++) { frames.set(fr[i], i * NB); onsets.set(on[i], i * NB); }
  return { nFrames: n, frames, onsets };
}

// Portage fidèle mais optimisé de outputToNotesPoly (O(n log n) au lieu de O(n²))
export function extractNotes(raw, s) {
  const { nFrames: n, frames: F, onsets: O } = raw;
  // sensibilité auto : un enregistrement au micro donne des probabilités plus faibles → seuils adaptés
  if (raw._p == null) {
    const smp = []; for (let i = 0; i < F.length; i += 7) smp.push(F[i]);
    smp.sort((a, b) => a - b); raw._p = smp[Math.floor(smp.length * 0.999)] || 1;
  }
  const scale = s.autoSens === false ? 1 : Math.min(1.3, Math.max(1, 0.6 / raw._p));
  raw._scale = scale;
  const fth0 = s.frameThresh / scale, oth0 = s.onsetThresh / scale, tol = 11;
  const tb = s.trebleBoost ?? 0.75; // multiplicateur des seuils dans l'aigu
  const regF = new Float32Array(NB).map((_, c) => (c + 21 >= 84 ? tb * 0.9 : c + 21 >= 72 ? tb : c + 21 >= 66 ? (1 + tb) / 2 : 1));
  const fth = fth0, oth = oth0;
  const minLen = Math.max(1, Math.round((s.minMs / 1000) * FPS));
  // onsets inférés
  const diff = new Float32Array(n * NB);
  let oMax = 0, dMax = 0;
  for (let r = 0; r < n; r++) for (let c = 0; c < NB; c++) {
    const i = r * NB + c;
    if (O[i] > oMax) oMax = O[i];
    if (r < 2) continue;
    const v = Math.max(Math.min(F[i] - F[i - NB], F[i] - F[i - 2 * NB]), 0);
    diff[i] = v; if (v > dMax) dMax = v;
  }
  const on = new Float32Array(n * NB);
  for (let i = 0; i < on.length; i++) on[i] = Math.max(O[i], dMax ? (oMax * diff[i]) / dMax : 0);
  // pics locaux > seuil
  const starts = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < NB; c++) {
    const v = on[r * NB + c];
    if (v <= oth * regF[c]) continue;
    if (r > 0 && !(v > on[(r - 1) * NB + c])) continue;
    if (r < n - 1 && !(v > on[(r + 1) * NB + c])) continue;
    starts.push(r * NB + c);
  }
  starts.reverse();
  const rem = F.slice();
  const zero = (r, c) => { const b = r * NB; rem[b + c] = 0; if (c < NB - 1) rem[b + c + 1] = 0; if (c > 0) rem[b + c - 1] = 0; };
  const ampOf = (a, b, c) => { let s2 = 0; for (let r = a; r < b; r++) s2 += F[r * NB + c]; return s2 / Math.max(1, b - a); };
  const decayOf = (a, b, c) => { const k = Math.min(3, Math.floor((b - a) / 3)) || 1; return ampOf(b - k, b, c) / Math.max(1e-3, ampOf(a, a + k, c)); };
  const riseOf = (r, c) => { let mx = 0, mn = 1; for (let k = r; k < Math.min(n, r + 4); k++) mx = Math.max(mx, F[k * NB + c]); for (let k = Math.max(0, r - 5); k < r; k++) mn = Math.min(mn, F[k * NB + c]); return r ? mx - mn : mx; };
  const ev = [];
  for (const idx of starts) {
    const r0 = Math.floor(idx / NB), c = idx % NB;
    if (r0 >= n - 1) continue;
    let i = r0 + 1, k = 0;
    while (i < n - 1 && k < tol) { if (rem[i * NB + c] < fth * regF[c]) k++; else k = 0; i++; }
    i -= k;
    if (i - r0 <= minLen) continue;
    for (let j = r0; j < i; j++) zero(j, c);
    ev.push({ s: r0, e: i, c, a: ampOf(r0, i, c), d: decayOf(r0, i, c), o: O[r0 * NB + c], ri: riseOf(r0, c) });
  }
  if (s.melodia) {
    const cand = [];
    for (let i = 0; i < rem.length; i++) if (rem[i] > fth) cand.push(i);
    cand.sort((a, b) => rem[b] - rem[a]);
    for (const idx of cand) {
      if (!(rem[idx] > fth)) continue;
      const iMid = Math.floor(idx / NB), c = idx % NB;
      rem[idx] = 0;
      let i = iMid + 1, k = 0;
      while (i < n - 1 && k < tol) { if (rem[i * NB + c] < fth) k++; else k = 0; zero(i, c); i++; }
      const iEnd = i - 1 - k;
      i = iMid - 1; k = 0;
      while (i > 0 && k < tol) { if (rem[i * NB + c] < fth) k++; else k = 0; zero(i, c); i--; }
      const iStart = i + 1 + k;
      if (iEnd - iStart <= minLen) continue;
      ev.push({ s: iStart, e: iEnd, c, a: ampOf(iStart, iEnd, c), d: decayOf(iStart, iEnd, c), o: 0, ri: riseOf(iStart, c) });
    }
  }
  const out = [];
  for (const e of ev) {
    const pitch = e.c + 21;
    if (pitch < s.minPitch || pitch > s.maxPitch) continue;
    const t0 = frameToTime(e.s), t1 = frameToTime(e.e);
    out.push({ pitch, start: Math.max(0, t0), dur: Math.max(0.03, t1 - t0), amp: e.a, decay: e.d, on: e.o, rise: e.ri });
  }
  out.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  // ré-attaques parasites de la même touche (pédale, résonance) < 140 ms → fusion
  const last = {}, res = [];
  for (const n of out) {
    const p = last[n.pitch];
    if (p && n.start - p.start < 0.14) { p.dur = Math.max(p.dur, n.start + n.dur - p.start); p.amp = Math.max(p.amp, n.amp); continue; }
    last[n.pitch] = n; res.push(n);
  }
  return res;
}
