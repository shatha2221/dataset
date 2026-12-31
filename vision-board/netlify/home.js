/* Lets the board run on any web host. It answers the same calls the page makes on claude.ai (db, assets, downloads),
   but keeps everything in this browser's IndexedDB. window.BOARD_START, if present, is the board a new visitor sees first. */
(() => {
if (window.claude?.use) return;
const docs = new Map(), urls = new Map(), subs = []; let idb;
const done = r => new Promise((y, n) => { r.onsuccess = () => y(r.result); r.onerror = () => n(r.error) });
const write = f => new Promise((y, n) => { const t = idb.transaction(['docs', 'photos'], 'readwrite'); f(t.objectStore('docs'), t.objectStore('photos')); t.oncomplete = y; t.onerror = t.onabort = () => n(t.error || new Error('storage')) });
const tell = () => subs.forEach(f => f());
const open = (async () => {
  const r = indexedDB.open('vision-board', 1); r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('photos') }; idb = await done(r);
  const t = idb.transaction(['docs', 'photos']), all = s => Promise.all([done(t.objectStore(s).getAllKeys()), done(t.objectStore(s).getAll())]);
  const [[k, v], [pk, pv]] = await Promise.all([all('docs'), all('photos')]);
  k.forEach((x, i) => docs.set(x, v[i])); pk.forEach((x, i) => urls.set(x, URL.createObjectURL(new Blob([pv[i].data], { type: pv[i].type }))));
  if (!docs.has('local/started')) { const s = { 'local/started': { at: Date.now() }, ...(window.BOARD_START || {}) }; await write(d => Object.entries(s).forEach(([a, b]) => d.put(b, a))); Object.entries(s).forEach(([a, b]) => docs.set(a, b)) }
})();
const watch = f => { subs.push(f); setTimeout(f) };
const db = {
  doc: k => ({ async set(v) { await write(d => d.put(v, k)); docs.set(k, v); tell() }, async delete() { await write(d => d.delete(k)); docs.delete(k); tell() }, onSnapshot(f) { watch(() => f({ exists: docs.has(k), data: () => docs.get(k) })) } }),
  collection: n => ({ onSnapshot(f) { watch(() => f({ metadata: { fromCache: false }, docs: [...docs].filter(([k]) => k.startsWith(n + '/')).map(([k, v]) => ({ id: k.slice(n.length + 1), data: () => v })) })) } }) };
const assets = { async upload(b) { const id = crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2), data = await b.arrayBuffer(); await write((_, p) => p.put({ data, type: b.type }, id)); navigator.storage?.persist?.().catch(() => { }); return { id } } };
const downloads = { async save({ filename, data }) { const a = document.createElement('a'), u = URL.createObjectURL(data); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000) } };
window.claude = { url: id => urls.get(id) || '', async use(n) { if (n === 'downloads') return downloads; try { await open } catch (e) { console.warn('This browser is not letting the board save', e); return null } return { db, assets }[n] || null } };
})();
