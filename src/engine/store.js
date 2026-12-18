// Bibliothèque locale (IndexedDB) : métadonnées + données lourdes séparées
let dbp;
const db = () => dbp ||= new Promise((res, rej) => {
  const r = indexedDB.open('nota', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('meta', { keyPath: 'id' }); r.result.createObjectStore('data', { keyPath: 'id' }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const tx = async (store, mode, fn) => {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode), s = t.objectStore(store), r = fn(s);
    t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error);
  });
};
export const listProjects = async () => ((await tx('meta', 'readonly', (s) => s.getAll())) || []).sort((a, b) => b.updated - a.updated);
export const getMeta = (id) => tx('meta', 'readonly', (s) => s.get(id));
export const getData = (id) => tx('data', 'readonly', (s) => s.get(id));
export const saveMeta = (m) => tx('meta', 'readwrite', (s) => s.put({ ...m, updated: Date.now() }));
export const saveData = (d) => tx('data', 'readwrite', (s) => s.put(d));
export const deleteProject = async (id) => { await tx('meta', 'readwrite', (s) => s.delete(id)); await tx('data', 'readwrite', (s) => s.delete(id)); };
