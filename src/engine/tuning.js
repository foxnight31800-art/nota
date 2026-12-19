// Détection de l'accordage de l'instrument (écart en cents par rapport au La 440)
// Un piano désaccordé d'un quart de ton fait hésiter l'IA entre deux touches voisines : on corrige avant l'analyse.
export function estimateTuning(pcm, sr) {
  const N = 8192, hop = 4096, re = new Float64Array(N), im = new Float64Array(N), win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const LOG = 13, rev = new Uint16Array(N);
  for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < LOG; b++) r |= ((i >> b) & 1) << (LOG - 1 - b); rev[i] = r; }
  const lo = Math.ceil((150 * N) / sr), hi = Math.floor((1500 * N) / sr), mag = new Float64Array(hi + 2);
  let sx = 0, sy = 0, cnt = 0;
  const maxFrames = Math.min(Math.floor((pcm.length - N) / hop), Math.floor((90 * sr) / hop));
  for (let f = 0; f < maxFrames; f++) {
    const o = f * hop;
    for (let i = 0; i < N; i++) { re[rev[i]] = pcm[o + i] * win[i]; im[rev[i]] = 0; }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, ang = (-2 * Math.PI) / size;
      for (let s = 0; s < N; s += size) for (let j = 0; j < half; j++) {
        const c = Math.cos(ang * j), si = Math.sin(ang * j), a = s + j, b = a + half;
        const tr = re[b] * c - im[b] * si, ti = re[b] * si + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    let top = [];
    for (let k = lo - 1; k <= hi + 1; k++) mag[k - lo + 1 < 0 ? 0 : k] = Math.log(Math.hypot(re[k], im[k]) + 1e-9);
    for (let k = lo; k <= hi; k++) if (mag[k] > mag[k - 1] && mag[k] > mag[k + 1]) top.push(k);
    top.sort((a, b) => mag[b] - mag[a]); top = top.slice(0, 6);
    for (const k of top) {
      const a = mag[k - 1], b = mag[k], c = mag[k + 1], p = (0.5 * (a - c)) / (a - 2 * b + c || 1);
      const fq = ((k + p) * sr) / N, m = 69 + 12 * Math.log2(fq / 440), dev = (m - Math.round(m)) * 2 * Math.PI;
      sx += Math.cos(dev); sy += Math.sin(dev); cnt++;
    }
  }
  if (cnt < 50) return 0;
  let cents = (Math.atan2(sy, sx) / (2 * Math.PI)) * 100;
  if (cents > 35) cents -= 100; // un piano se désaccorde presque toujours vers le bas
  return Math.round(cents);
}
