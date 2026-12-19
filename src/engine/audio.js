// Décodage audio (mono, fréquence choisie) avec correction d'accordage par rééchantillonnage
export async function decodeAudio(arrayBuffer, sr = 44100, rate = 1) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  const buf = await new Promise((res, rej) => ctx.decodeAudioData(arrayBuffer.slice(0), res, rej));
  ctx.close?.();
  const len = Math.max(1, Math.ceil((buf.duration * sr) / rate));
  const off = new OfflineAudioContext(1, len, sr);
  const src = off.createBufferSource();
  src.buffer = buf; src.playbackRate.value = rate; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  let pk = 0; for (let i = 0; i < pcm.length; i++) { const a = Math.abs(pcm[i]); if (a > pk) pk = a; }
  if (pk > 1e-4) { const g = 0.95 / pk; for (let i = 0; i < pcm.length; i++) pcm[i] *= g; }
  return { pcm, duration: buf.duration };
}
