// Calculs lourds hors du fil d'affichage : l'interface reste fluide pendant l'analyse
import { runModel } from './transcribe.js';
import { loadPiano, transcribePiano } from './transkun.js';
self.onmessage = async (e) => {
  const { type, pcm, base } = e.data;
  globalThis.__BASE = base;
  const prog = (p, stage) => self.postMessage({ progress: p, stage });
  try {
    if (type === 'bp') {
      prog(0.02, 'model');
      const raw = await runModel(pcm, (p) => prog(p, 'notes'));
      self.postMessage({ done: raw }, [raw.frames.buffer, raw.onsets.buffer]);
    } else {
      const m = await loadPiano((p) => prog(p * 0.1, 'model'));
      const notes = await transcribePiano(pcm, m, (p) => prog(0.1 + 0.9 * p, 'notes'));
      self.postMessage({ done: notes });
    }
  } catch (err) { self.postMessage({ error: String(err?.message || err) }); }
};
