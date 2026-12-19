// Analyse piano hors du fil d'affichage : l'interface reste fluide
import { loadPiano, transcribePiano } from './transkun.js';
self.onmessage = async (e) => {
  const { pcm, base } = e.data;
  globalThis.__BASE = base;
  const prog = (p, stage) => self.postMessage({ progress: p, stage });
  try {
    const m = await loadPiano((p) => prog(p * 0.1, 'model'));
    const notes = await transcribePiano(pcm, m, (p) => prog(0.1 + 0.9 * p, 'notes'));
    self.postMessage({ done: notes });
  } catch (err) { self.postMessage({ error: String(err?.message || err) }); }
};
