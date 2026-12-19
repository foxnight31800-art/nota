// Moteur "Haute précision piano" : Transkun (Yan & Duan, MIT) exporté en ONNX, décodage semi-CRF en JS.
// Tout tourne sur l'appareil : FFT + mel en JS, réseau en ONNX (WASM), Viterbi en JS.
export const TK = { fs: 44100, hop: 1024, win: 4096, nMel: 229, nWin: 6, seg: 16, step: 12, maxLenSec: 6 };
const PITCHES = [-64, -67, ...Array.from({ length: 88 }, (_, i) => 21 + i)];

// ---- FFT réelle radix-2 (4096) ----
const N = TK.win, LOG = 12;
const rev = new Uint16Array(N); for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < LOG; b++) r |= ((i >> b) & 1) << (LOG - 1 - b); rev[i] = r; }
const cosT = new Float64Array(N / 2), sinT = new Float64Array(N / 2);
for (let i = 0; i < N / 2; i++) { cosT[i] = Math.cos((2 * Math.PI * i) / N); sinT[i] = -Math.sin((2 * Math.PI * i) / N); }
const re = new Float64Array(N), im = new Float64Array(N);
function powerSpectrum(x, out) { // x: Float64Array(N) → out: Float32Array(N/2+1) = |rfft(x, ortho)|²
  for (let i = 0; i < N; i++) { re[rev[i]] = x[i]; im[rev[i]] = 0; }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1, st = N / size;
    for (let s = 0; s < N; s += size) for (let j = 0; j < half; j++) {
      const k = j * st, a = s + j, b = a + half;
      const tr = re[b] * cosT[k] - im[b] * sinT[k], ti = re[b] * sinT[k] + im[b] * cosT[k];
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
  }
  for (let i = 0; i <= N / 2; i++) out[i] = (re[i] * re[i] + im[i] * im[i]) / N;
}

// banc mel creux
function sparseMel(mel) { // mel: Float32Array(2049*229) ligne=fréquence
  const F = N / 2 + 1, bands = [];
  for (let m = 0; m < TK.nMel; m++) {
    let lo = -1, hi = -1;
    for (let f = 0; f < F; f++) if (mel[f * TK.nMel + m] > 0) { if (lo < 0) lo = f; hi = f; }
    const w = new Float32Array(Math.max(0, hi - lo + 1));
    for (let f = lo; f <= hi && lo >= 0; f++) w[f - lo] = mel[f * TK.nMel + m];
    bands.push({ lo, w });
  }
  return bands;
}

export function features(x, wins, bands) { // x: segment PCM 44.1k → Float32Array(T*229*6)
  const { hop, win, nMel, nWin } = TK;
  const T = Math.ceil(x.length / hop) + 1, lPad = win / 2;
  let sum = 0, sq = 0; const cnt = T * win;
  const get = (i) => (i >= 0 && i < x.length ? x[i] : 0);
  for (let t = 0; t < T; t++) for (let j = 0; j < win; j++) { const v = get(t * hop - lPad + j); sum += v; sq += v * v; }
  const mean = sum / cnt, std = Math.sqrt(Math.max(0, (sq - cnt * mean * mean) / (cnt - 1))) + 1e-8;
  const feat = new Float32Array(T * nMel * nWin), buf = new Float64Array(win), ps = new Float32Array(win / 2 + 1);
  const eps = 1e-5, le = Math.log(eps);
  for (let t = 0; t < T; t++) {
    for (let w = 0; w < nWin; w++) {
      const W = wins.subarray(w * win, (w + 1) * win);
      for (let j = 0; j < win; j++) buf[j] = ((get(t * hop - lPad + j) - mean) / std) * W[j];
      powerSpectrum(buf, ps);
      for (let m = 0; m < nMel; m++) {
        const { lo, w: bw } = bands[m]; let s = 0;
        for (let k = 0; k < bw.length; k++) s += ps[lo + k] * bw[k];
        feat[(t * nMel + m) * nWin + w] = (Math.log(s + eps) - le) / -le;
      }
    }
  }
  return { feat, T };
}

// Viterbi semi-CRF (backward), score[e,b] = S[b][e]*(e-b) pour e>b, diag sur e==b
function viterbi(S, diag, T, maxLen) { // S: Float32Array(T*T) = q·k (ligne=fin e, colonne=début b)
  const V = new Float64Array(T), ptr = new Int32Array(T);
  V[T - 1] = diag[T - 1] > 0 ? diag[T - 1] : 0;
  for (let b = T - 2; b >= 0; b--) {
    let best = V[b + 1], sel = -1;
    const eMax = Math.min(T - 1, b + maxLen);
    for (let e = b + 1; e <= eMax; e++) { const v = V[e] + S[e * T + b] * (e - b); if (v > best) { best = v; sel = e; } }
    ptr[b] = sel; V[b] = best + (diag[b] > 0 ? diag[b] : 0);
  }
  const out = []; let j = 0;
  while (j < T - 1) { if (diag[j] > 0) out.push([j, j]); const e = ptr[j]; if (e < 0) j++; else { out.push([j, e]); j = e; } }
  if (diag[T - 1] > 0) out.push([T - 1, T - 1]);
  return out;
}

// pcm: Float32Array mono 44.1 kHz ; ort: module onnxruntime-web ; sessions déjà créées
export async function transcribePiano(pcm, { ort, net, score, wins, mel }, onProgress) {
  const { fs, hop, seg, step } = TK, bands = sparseMel(mel);
  const pad = (seg - step) * fs, segN = seg * fs, stepN = Math.ceil((step * fs) / hop) * hop;
  const total = pcm.length + 2 * pad, x = new Float32Array(total); x.set(pcm, pad);
  const notes = [], nSeg = Math.max(1, Math.ceil((total - segN) / stepN) + 1);
  const maxLen = Math.round((TK.maxLenSec * fs) / hop);
  for (let si = 0; si < nSeg; si++) {
    const s0 = si * stepN, chunk = x.subarray(s0, Math.min(total, s0 + segN));
    const { feat, T } = features(chunk, wins, bands);
    onProgress?.((si + 0.1) / nSeg);
    const out = await net.run({ feat: new ort.Tensor('float32', feat, [1, T, TK.nMel, TK.nWin]) });
    onProgress?.((si + 0.6) / nSeg);
    const q = out.q.data, k = out.k.data, dg = out.diag.data, P = PITCHES.length, D = q.length / (P * T);
    const t0 = (s0 - pad) / fs, cLo = si === 0 ? -1e9 : t0 + (seg - step) / 2, cHi = si === nSeg - 1 ? 1e9 : t0 + (seg + step) / 2;
    for (let p0 = 0; p0 < P; p0 += 10) {
      const pc = Math.min(10, P - p0);
      const sq = new ort.Tensor('float32', q.subarray(p0 * T * D, (p0 + pc) * T * D), [pc, T, D]);
      const sk = new ort.Tensor('float32', k.subarray(p0 * T * D, (p0 + pc) * T * D), [pc, T, D]);
      const S = (await score.run({ q: sq, k: sk })).s.data;
      for (let pi = 0; pi < pc; pi++) {
        const pitch = PITCHES[p0 + pi]; if (pitch < 0) continue;
        const Sp = S.subarray(pi * T * T, (pi + 1) * T * T), d = dg.subarray((p0 + pi) * T, (p0 + pi + 1) * T);
        for (const [b, e] of viterbi(Sp, d, T, maxLen)) {
          const st = t0 + (b * hop) / fs;
          if (st < cLo || st >= cHi || st < 0) continue;
          notes.push({ pitch, start: st, dur: Math.max(0.04, ((e - b) * hop) / fs), amp: 0.7, decay: 0.5 });
        }
      }
    }
    onProgress?.((si + 1) / nSeg);
  }
  notes.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  return notes;
}

// ---- chargement local (hors ligne) du modèle, une seule fois ----
let ctxP = null;
const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
export function loadPiano(onProgress) {
  return (ctxP ||= (async () => {
    const ort = await import('onnxruntime-web/wasm');
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
    const base = new URL('tk/', globalThis.__BASE || document.baseURI).href;
    const meta = await (await fetch(base + 'meta.json')).json();
    const parts = [];
    for (let i = 0; i < meta.parts; i++) { parts.push(b64((await (await fetch(base + `net${i}.json`)).json()).b64)); onProgress?.((i + 1) / (meta.parts + 1)); }
    const size = parts.reduce((s, p) => s + p.length, 0), model = new Uint8Array(size);
    let o = 0; for (const p of parts) { model.set(p, o); o += p.length; }
    const opt = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
    const net = await ort.InferenceSession.create(model, opt);
    const score = await ort.InferenceSession.create(b64(meta.score), opt);
    const f32 = (s) => { const u = b64(s); return new Float32Array(u.buffer, u.byteOffset, u.byteLength / 4); };
    onProgress?.(1);
    return { ort, net, score, wins: f32(meta.wins), mel: f32(meta.mel) };
  })().catch((e) => { ctxP = null; throw e; }));
}
