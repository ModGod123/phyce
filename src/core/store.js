// Saves go to files through Electron, or to localStorage when the game runs in a browser during development.
const d = globalThis.desktop;
const clean = (v) => (v === undefined ? null : v);
export const store = {
  async get(key) { try { return d ? clean(await d.get(key)) : JSON.parse(localStorage.getItem('phyce:' + key)); } catch (e) { console.warn('Could not read', key, e); return null; } },
  async set(key, value) { try { d ? await d.set(key, value) : localStorage.setItem('phyce:' + key, JSON.stringify(value)); return true; } catch (e) { console.warn('Could not save', key, e); return false; } },
  async del(key) { try { d ? await d.del(key) : localStorage.removeItem('phyce:' + key); return true; } catch (e) { console.warn('Could not delete', key, e); return false; } },
};
// Imported songs are too big for JSON, so they live in IndexedDB.
const db = () => new Promise((ok, no) => { const r = indexedDB.open('phyce-music', 1); r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, fn) => { const b = await db(); return new Promise((ok, no) => { const t = b.transaction('songs', mode), q = fn(t.objectStore('songs')); t.oncomplete = () => { b.close(); ok(q.result); }; t.onerror = t.onabort = () => { b.close(); no(t.error); }; }); };
export const songs = { all: () => tx('readonly', (s) => s.getAll()), put: (x) => tx('readwrite', (s) => s.put(x)), del: (id) => tx('readwrite', (s) => s.delete(id)) };
