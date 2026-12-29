/* The board's contents: saving, undo, photos, words, the drawer and the controls. Drawing the room is scene.js. */
{
const L10 = window.Lang, t = L10.t, $ = i => document.getElementById(i), W3 = window.Room, G = W3.GEO, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
let meta = { wood: 'oak', wall: 'cream', ivy: 'full', light: 'day', view: 'board' };
const items = new Map(), tray = new Map(); let sel = null, ready = false, clean0 = true, booted = false;

/* ---------- ready photographs: name, width/height ---------- */
const PIC = { sea: ['بحر الغروب', .8], lake: ['جبال وبحيرة', 1.25], fly: ['فوق الغيوم', .8], moon: ['صحراء وهلال', .8], cat: ['قطة', 1], coffee: ['قهوة', 1], books: ['كتب وشمعة', .8], vase: ['ركن هادئ', .8], mug: ['كوب الصباح', 1.25], curtain: ['شمس وستارة', .8], disco: ['كرة ديسكو', 1] };
const imgs = new Map(), local = new Map();
const keyOf = i => i.t === 'photo' ? i.asset ? 'a:' + i.asset : 'p:' + i.pic : null;
function pic(o) { /* resolves once; repaint whoever waits for it */
  const key = o.asset ? 'a:' + o.asset : 'p:' + o.pic; if (imgs.has(key)) return imgs.get(key); if (!o.asset && !PIC[o.pic]) return null;
  const q = { im: null }, src = o.asset ? local.get(o.asset) || '/_blob/' + encodeURIComponent(o.asset) : 'room/p-' + o.pic + '.jpg', load = s => new Promise((y, n) => { const m = new Image(); m.onload = () => y(m); m.onerror = n; m.src = s }); imgs.set(key, q);
  q.p = (async () => { let m = await load(src); try { const c = document.createElement('canvas').getContext('2d'); c.drawImage(m, 0, 0, 1, 1); c.getImageData(0, 0, 1, 1) } catch { m = await load(URL.createObjectURL(await (await fetch(src)).blob())) } q.im = m; items.forEach(i => { if (keyOf(i) === key) paint(i) }); shown.forEach((v, k) => { if (k === key) shown.delete(k) }); sides() })().catch(() => { q.bad = true }); return q;
}

/* ---------- paper ---------- */
const COL = { white: '#fdf9f0', cream: '#f6ead3', blush: '#f3d3cc', beige: '#e3cdb0', sage: '#d5d9bd', kraft: '#c99f6f' }, CN = { white: 'أبيض', cream: 'كريمي', blush: 'وردي', beige: 'بيج', sage: 'زيتوني فاتح', kraft: 'كرافت' };
/* font, weight, line height, pad x, pad y, default colour, ink, name */
const SY = {
  hand: ['Caveat,"Aref Ruqaa",cursive', 700, 1.18, .55, .5, 'cream', '#3b2b26', 'ملاحظة بخط اليد'],
  strip: ['"Special Elite",Amiri,monospace', 400, 1.3, .55, .32, 'white', '#33291f', 'شريط آلة كاتبة'],
  card: ['"Cormorant Garamond",Amiri,serif', 600, 1.2, .85, .8, 'white', '#46321f', 'بطاقة أنيقة'],
  script: ['"Pinyon Script","Aref Ruqaa",cursive', 400, 1.25, .8, .5, 'blush', '#5c2b29', 'خط مزخرف'],
  tag: ['"Special Elite",Amiri,serif', 400, 1.25, .5, .5, 'kraft', '#3f2a18', 'بطاقة معلقة'],
  torn: ['"Cormorant Garamond",Amiri,serif', 600, 1.2, .7, .55, 'beige', '#3d2a1b', 'ورقة مقطوعة'],
  big: ['"Cormorant Garamond",Amiri,serif', 600, 1.05, .35, .2, 'blush', '#8c4f4a', 'رقم كبير'] };
const mc = document.createElement('canvas').getContext('2d');
function nat(i) { const s = SY[i.s] || SY.card; mc.font = `${s[1]} 100px ${s[0]}`; const L = String(i.text || ' ').split('\n'), tw = Math.max(60, ...L.map(l => mc.measureText(l || ' ').width)); let w = tw + s[3] * 200, h = L.length * s[2] * 100 + s[4] * 200; if (i.s === 'hand') { w = Math.max(w, h * .95); h = Math.max(h, w * .7) } if (i.s === 'tag') h += 110; else if (i.pin === 'pin') h += 34; return { w, h, L, s } }
const RT = { orig: 0, sq: 1, tall: .72, wide: 1.4 };
function size(i) {
  if (i.t === 'sticker') return { w: i.w, h: i.k.startsWith('butter') ? i.w * .8 : i.w }; if (i.t === 'text') { const n = nat(i); return { w: i.w, h: n.h * i.w / n.w } }
  const r = clamp(RT[i.crop] || i.ar || .8, .25, 4); if (i.f === 'pola') { const m = i.w * .065; return { w: i.w, h: (i.w - 2 * m) / r + m + i.w * .23, m, r } } const m = i.f === 'none' ? 0 : i.w * .045; return { w: i.w, h: (i.w - 2 * m) / r + 2 * m, m, r } }
const rnd = s => { let a = s | 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } };
const seed = t => { let h = 9; for (const c of String(t)) h = Math.imul(h, 33) + c.charCodeAt(0) | 0; return h };
const fibre = (x, w, h, a = .55) => { const p = W3.paper(); if (!p) return; x.save(); x.globalCompositeOperation = 'multiply'; x.globalAlpha = a; x.drawImage(p, 0, 0, Math.min(1024, w * 1.4), Math.min(1024, h * 1.4), 0, 0, w, h); x.restore() };
function rough(x, w, h, m, r) { /* a hand-torn outline */
  const P = [], go = (ax, ay, bx, by) => { const L = Math.hypot(bx - ax, by - ay), n = Math.max(6, L / (m * .55) | 0); let v = 0; for (let k = 0; k < n; k++) { v = v * .55 + (r() - .5) * m * .9; const t = k / n, nx = (by - ay) / L, ny = -(bx - ax) / L; P.push([ax + (bx - ax) * t + nx * v, ay + (by - ay) * t + ny * v]) } };
  go(m, m, w - m, m); go(w - m, m, w - m, h - m); go(w - m, h - m, m, h - m); go(m, h - m, m, m); x.beginPath(); P.forEach((p, k) => k ? x.lineTo(...p) : x.moveTo(...p)); x.closePath() }
function sheet(i, px) { /* -> {canvas,w,h,alpha,gloss} */
  const z = size(i), k = Math.min((px || 1024) / Math.max(z.w, z.h), px ? 9 : 3.4), c = document.createElement('canvas'); c.width = Math.max(2, z.w * k | 0); c.height = Math.max(2, z.h * k | 0); const x = c.getContext('2d'), w = c.width, h = c.height, out = { canvas: c, w: z.w, h: z.h };
  if (i.t === 'text') {
    const n = nat(i), f = w / n.w, s = n.s, col = COL[i.c] || COL[s[5]], r = rnd(seed(i.text) + n.L.length); x.fillStyle = col; const drop0 = i.pin === 'pin' && i.s !== 'tag' ? 34 * f : 0; let y0 = s[4] * 100 * f + drop0;
    if (i.s === 'torn' || i.s === 'script') { out.alpha = 1; const m = Math.max(3, h * (i.s === 'torn' ? .035 : .02)); x.save(); rough(x, w, h, m, r); x.fillStyle = '#fffaf0'; x.fill(); x.clip(); x.fillStyle = col; x.save(); rough(x, w, h, m * 1.75, rnd(seed(i.text) + 3)); x.fill(); x.restore(); fibre(x, w, h, .7); x.restore() }
    else if (i.s === 'tag') { out.alpha = 1; const q = 46 * f, R0 = 17 * f; x.beginPath(); x.moveTo(q * 1.4, 0); x.lineTo(w - q * 1.4, 0); x.lineTo(w, q); x.lineTo(w, h); x.lineTo(0, h); x.lineTo(0, q); x.closePath(); x.moveTo(w / 2 + R0, 62 * f); x.arc(w / 2, 62 * f, R0, 0, 7, true); x.fill('evenodd'); x.globalCompositeOperation = 'source-atop'; fibre(x, w, h, .9); x.globalCompositeOperation = 'source-over'; x.strokeStyle = '#7d5a39'; x.lineWidth = 7 * f; x.beginPath(); x.arc(w / 2, 62 * f, R0 + 7 * f, 0, 7); x.stroke(); y0 += 110 * f }
    else { x.fillRect(0, 0, w, h); fibre(x, w, h) }
    if (i.s === 'hand') { x.fillStyle = '#a7bccb66'; const st = s[2] * 100 * f; for (let y = (h + drop0) / 2 - (n.L.length % 2 ? 0 : st / 2) - Math.ceil(h / 2 / st) * st + st * .42; y < h; y += st) x.fillRect(0, y, w, Math.max(1, 2 * f)); x.fillStyle = '#d98f8a77'; x.fillRect(w - 34 * f, 0, Math.max(1, 2.5 * f), h) }
    if (i.s === 'card') { x.strokeStyle = '#c29a62'; x.lineWidth = Math.max(1, 2.6 * f); const b = 26 * f; x.strokeRect(b, b, w - 2 * b, h - 2 * b); x.lineWidth = Math.max(.7, 1.1 * f); x.strokeRect(b * 1.4, b * 1.4, w - 2.8 * b, h - 2.8 * b) }
    x.font = `${s[1]} ${100 * f}px ${s[0]}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = s[6]; const lh = s[2] * 100 * f, base = i.s === 'hand' ? (h + drop0) / 2 - (n.L.length - 1) * lh / 2 : y0 + lh / 2;
    n.L.forEach((l, j) => { x.save(); x.translate(w / 2 + (i.s === 'hand' ? (r() - .5) * 12 * f : 0), base + j * lh); if (i.s === 'hand') x.rotate((r() - .5) * .03); x.direction = /[\u0600-\u06ff]/.test(l) ? 'rtl' : 'ltr'; x.globalAlpha = .93; x.fillText(l, 0, 0); if (i.s === 'strip') { x.globalAlpha = .25; x.fillText(l, f * 1.6, f) } x.restore() }); return out }
  /* a photograph */
  out.gloss = 1; x.fillStyle = '#fdf8ef'; x.fillRect(0, 0, w, h); fibre(x, w, h, .35); const m = z.m * k, W = w - 2 * m, H = W / z.r, im = pic(i)?.im; x.save(); x.beginPath(); x.rect(m, m, W, H); x.clip();
  if (im) { const s = Math.max(W / im.naturalWidth, H / im.naturalHeight), a = im.naturalWidth * s, b = im.naturalHeight * s; x.imageSmoothingQuality = 'high'; x.drawImage(im, m + (W - a) / 2, m + (H - b) / 2, a, b) } else { x.fillStyle = '#e7d3c4'; x.fillRect(m, m, W, H) } x.restore();
  x.strokeStyle = '#4a2c1826'; x.lineWidth = Math.max(1, w * .003); if (m) x.strokeRect(m, m, W, H); if (i.f === 'pola' && i.cap) { x.fillStyle = '#4b3a34'; x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = w * .125; x.font = `700 ${fs}px Caveat,"Aref Ruqaa",cursive`; const tw = x.measureText(i.cap).width; if (tw > W) { fs *= W / tw; x.font = `700 ${fs}px Caveat,"Aref Ruqaa",cursive` } x.fillText(i.cap, w / 2, m + H + (h - m - H) / 2) } return out }

const paint = i => { if (booted) { const g = W3.live.get(i.id)?.free; W3.paint(i, i.t === 'sticker' ? size(i) : sheet(i)); if (g) W3.live.get(i.id).free = g; listSoon() } };
const place = i => W3.place(i), drop = id => { W3.drop(id); items.delete(id); if (sel === id) pick(null); listSoon() };

/* ---------- saving ---------- */
let db = null, assets = null, dl = null; const pend = new Map(), busy = new Set(), timers = new Map(), tries = new Map();
let said = ''; const state = (m, warn) => { said = m; if (warn && clean0 && booted) toast(m); $('state').textContent = t(m); $('state').classList.toggle('warn', !!warn) };
const clean = i => JSON.parse(JSON.stringify(i));
async function flush(key) { /* one write at a time per document, always the latest value */
  if (busy.has(key) || !pend.has(key)) return; busy.add(key); const v = pend.get(key); pend.delete(key);
  try { const d = db.doc(key); v === null ? await d.delete() : await d.set(v); tries.delete(key) }
  catch (e) { if (!pend.has(key)) pend.set(key, v); const n = (tries.get(key) || 0) + 1; tries.set(key, n); state('لم يُحفظ آخر تعديل', 1); busy.delete(key); if (n < 6) setTimeout(() => flush(key), 2000 * n); return }
  busy.delete(key); if (pend.has(key)) flush(key); else if (!pend.size && !busy.size) state('محفوظة') }
function save(key, v) { if (!db) return; pend.set(key, v); tries.delete(key); state('جاري الحفظ'); clearTimeout(timers.get(key)); timers.set(key, setTimeout(() => flush(key), 350)) }
const put = i => save('items/' + i.id, clean(i)); addEventListener('pagehide', () => pend.forEach((_, k) => flush(k)));

/* ---------- undo: lists of {id,a,b} ---------- */
const past = [], next = [];
function commit(ch) { ch = ch.filter(c => JSON.stringify(c.a) !== JSON.stringify(c.b)); if (!ch.length) return; past.push(ch); if (past.length > 80) past.shift(); next.length = 0; ch.forEach(c => c.tray ? save('tray/' + c.id, c.b) : c.b ? put(c.b) : save('items/' + c.id, null)); hist(); sides() }
function apply(ch, k) { ch.forEach(c => { const v = c[k]; if (c.tray) { v ? tray.set(c.id, v) : tray.delete(c.id); save('tray/' + c.id, v) } else if (v) { items.set(c.id, clean(v)); paint(items.get(c.id)); put(v); W3.swing(c.id, 1.6) } else { drop(c.id); save('items/' + c.id, null) } }); hist(); sides(); if (sel) pick(sel) }
const hist = () => { $('undo').disabled = !past.length; $('redo').disabled = !next.length };
const undo = () => { const c = past.pop(); if (c) { next.push(c); apply(c, 'a') } }, redo = () => { const c = next.pop(); if (c) { past.push(c); apply(c, 'b') } };
const edit = (i, f) => { const a = clean(i); f(i); paint(i); commit([{ id: i.id, a, b: clean(i) }]); if (sel === i.id) tools() };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8), topZ = () => Math.max(0, ...[...items.values()].map(i => i.z || 0)) + 1;
/* the emptiest place on the cork for something of this size */
function spot(o) { const z = size(o), w = z.w / G.sw, h = z.h / G.sh, L = [...items.values()].map(j => { const q = size(j); return { x: j.x, y: j.y, w: q.w / G.sw, h: q.h / G.sh } }); let best = null, bs = 1e9; const x0 = (G.l + 70) / G.sw + w / 2, x1 = (G.l + G.w - 70) / G.sw - w / 2, y0 = (G.t + 85) / G.sh + h / 2, y1 = (G.t + G.h - 65) / G.sh - h / 2; for (let a = 0; a <= 12; a++) for (let b = 0; b <= 8; b++) { const x = x0 < x1 ? x0 + (x1 - x0) * a / 12 : .486, y = y0 < y1 ? y0 + (y1 - y0) * b / 8 : .51; let s = Math.hypot(x - .486, y - .5) * .03; L.forEach(q => { const u = Math.min(x + w / 2, q.x + q.w / 2) - Math.max(x - w / 2, q.x - q.w / 2), v = Math.min(y + h / 2, q.y + q.h / 2) - Math.max(y - h / 2, q.y - q.h / 2); if (u > 0 && v > 0) s += u * v * 10 }); if (s < bs) { bs = s; best = { x, y } } } return best }
function add(o) { const i = { id: uid(), r: (Math.random() - .5) * .08, z: topZ(), ...spot(o), ...o }; items.set(i.id, i); paint(i); commit([{ id: i.id, a: null, b: clean(i) }]); pick(i.id); W3.land(i, 1); return i }

/* ---------- photos ---------- */
async function shrink(f) { const u = URL.createObjectURL(f); try { const im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, im.naturalWidth * k | 0); c.height = Math.max(1, im.naturalHeight * k | 0); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .88)); if (!b) throw 0; return { b, ar: c.width / c.height } } finally { URL.revokeObjectURL(u) } }
let target = null;
async function photos(files, into) {
  files = [...files].filter(f => !f.type || f.type.startsWith('image/')); if (!files.length) return; if (!ready) return toast('اللوحة لم تفتح بعد'); setClean(false); let bad = 0, why = ''; const ch = [];
  for (let n = 0; n < files.length; n++) { toast(L10.cur === 'en' ? `Adding photo ${n + 1} of ${files.length}` : `جاري إضافة الصور ${n + 1} من ${files.length}`, 1); try { const { b, ar } = await shrink(files[n]); const id = assets ? (await assets.upload(b)).id : 'local-' + uid(); local.set(id, URL.createObjectURL(b)); ch.push(keep(id, ar)); const j = into && n === 0 && items.get(into.id); if (j) { const a = clean(j); j.asset = id; delete j.pic; j.ar = ar; paint(j); ch.push({ id: j.id, a, b: clean(j) }) } } catch (e) { bad++; why = e?.message || '' } }
  commit(ch); toast(bad ? (L10.cur === 'en' ? `${bad} photo${bad > 1 ? 's' : ''} not added` : `لم تُضف ${bad === 1 ? 'صورة واحدة' : bad + ' صور'}`) + (why ? ': ' + why : '') : into ? 'تغيرت الصورة' : 'صورك في الدرج، اسحب واحدة وعلّقها'); if (!into && ch.length) { page = 0; setOpen(true); sides() } }
const ask = t => { target = t || null; const f = $(t ? 'file1' : 'file'); f.value = ''; f.click() }; for (const f of ['file', 'file1']) $(f).onchange = e => photos(e.target.files, target);
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', e => { e.preventDefault(); photos(e.dataTransfer.files) });

/* ---------- the drawer: every photograph that is not on the board ---------- */
let opened = false, page = 0, mixN = 1; const shown = new Map(), PER = 12;
function keep(asset, ar) { const id = 't-' + uid(), v = { asset, ar, at: Date.now() + tray.size / 1000 }; tray.set(id, v); return { tray: 1, id, a: null, b: v } }
const wait = () => { const on = new Set([...items.values()].map(keyOf)); return [...[...tray].filter(([, v]) => v.asset).sort((a, b) => b[1].at - a[1].at).map(([, v]) => ({ key: 'a:' + v.asset, o: { asset: v.asset, ar: v.ar }, name: 'صورتي' })), ...Object.keys(PIC).filter(k => !tray.get('p-' + k)?.hide).map(k => ({ key: 'p:' + k, o: { pic: k, ar: PIC[k][1] }, name: PIC[k][0] }))].filter(v => !on.has(v.key)) };
const fresh = o => ({ t: 'photo', ...o, w: o.ar > 1.1 ? 340 : 270, f: 'print', crop: 'orig', pin: 'clip' }); let now = [];
function sides() {
  if (!booted) return; const L = wait(), n = Math.max(1, Math.ceil(L.length / PER)); page = Math.min(page, n - 1); now = L.slice(page * PER, page * PER + PER); const have = new Set(now.map(v => v.key));
  [...W3.trayM.keys()].forEach(k => { if (!have.has(k)) { W3.trayDrop(k); shown.delete(k) } });
  const cols = Math.min(6, Math.max(3, Math.ceil(now.length / 2))), rows = Math.max(1, Math.ceil(now.length / cols));
  now.forEach((v, k) => { const r = rnd(seed(v.key) + mixN * 77), c = k % cols, q = k / cols | 0, inRow = Math.min(cols, now.length - q * cols), w = v.o.ar > 1.1 ? 285 : v.o.ar > .95 ? 245 : 225, to = { x: ((c + .5) / inRow - .5) * 2.62 + (r() - .5) * .14, z: rows > 1 ? (q ? -.41 : -1.07) + (r() - .5) * .1 : -.72, r: (r() - .5) * .75, n: k }; const o = { ...fresh(v.o), w }, nw = !shown.has(v.key); pic(v.o); if (nw && W3.trayM.has(v.key)) W3.trayDrop(v.key); shown.set(v.key, 1); W3.trayPut(v.key, nw ? sheet(o, 460) : size(o), to, nw && opened) });
  $('dn').textContent = t(now.length ? 'اسحب صورة إلى اللوحة' : 'الدرج فارغ، أضف صورك'); $('pg').hidden = !opened || n < 2; $('pp').disabled = !page; $('pn').disabled = page >= n - 1; listSoon() }
function setOpen(on) { if (on === opened || !ready) return; if (on) { setClean(false); close(); pick(null); zoom = 1 } opened = on; $('hintB').hidden = true; W3.setOpen(on); $('dbar').hidden = !on; $('bPhoto').setAttribute('aria-expanded', on); $('bPhoto').lastChild.textContent = t(on ? 'إغلاق' : 'الدرج'); sides(); frameView() }
function back(i, a = clean(i)) { const ch = [{ id: i.id, a, b: null }], known = i.asset ? [...tray.values()].some(v => v.asset === i.asset) : !tray.get('p-' + i.pic)?.hide; if (!known) { if (i.asset) ch.push(keep(i.asset, i.ar)); else { ch.push({ tray: 1, id: 'p-' + i.pic, a: tray.get('p-' + i.pic), b: null }); tray.delete('p-' + i.pic) } } W3.leave(i.id, 'drawer'); drop(i.id); commit(ch) }

/* ---------- views ---------- */
let zoom = 1; function frameView() {
  const w = innerWidth, h = innerHeight, tall = w / h < 1, top = clean0 ? 0 : $('head').offsetHeight, bot = clean0 ? 0 : $('foot').offsetHeight, use = (h - top - bot) / w; let v;
  const only = meta.view === 'board'; W3.bare(only && !opened); if (opened) v = { cx: 0, cy: tall && use > 1.3 ? -.72 : -.9, w: 3.7, h: 4.0, pit: .1 }; else if (clean0 && only) v = { cx: .03, cy: .05, w: 3.62, h: 2.36, pit: 0 }; else if (clean0) v = tall ? { cx: 0, cy: -.22, w: 3.72, h: 3, pit: .02 } : { cx: 0, cy: -.2, w: 3.9, h: 3, pit: .02 }; else v = { cx: 0, cy: .06, w: 3.68, h: 2.5, pit: .01 };
  W3.setView({ ...v, top, bot }); W3.aim.zoom = zoom; pan(0, 0) }
const pan = (x, y) => { const a = W3.aim, m = Math.max(0, zoom - 1) * .95; a.px = clamp(a.px + x, -1.5 * Math.min(1, m), 1.5 * Math.min(1, m)); a.py = clamp(a.py + y, -1.1 * Math.min(1, m), 1.1 * Math.min(1, m)) };
/* zoom towards a point on the screen, so what is under the finger stays there */
const zoomAt = (z, x, y) => { z = clamp(z, 1, 5); const b = W3.toBoard(x, y), a = W3.aim, k = 1 - zoom / z; zoom = z < 1.03 ? 1 : z; a.zoom = zoom; b ? pan((b.X - W3.view.cx - a.px) * k, (b.Y - W3.view.cy - a.py) * k) : pan(0, 0) };
const setZoom = z => { zoom = clamp(z, 1, 5); if (zoom < 1.04) zoom = 1; frameView() };
function setClean(on) { if (on === clean0) return; if (on) { pick(null); close(); setOpen(false); $('hintB').hidden = true } clean0 = on; document.body.classList.toggle('clean', on); if (!on) { W3.aim.yaw = W3.aim.pit = 0; $('hintA').hidden = true; if (!seen) { seen = true; $('hintB').hidden = items.size > 0; setTimeout(() => $('hintB').hidden = true, 7000) } } frameView() }
let seen = false, tap0 = null; const twice = e => { const t = e.timeStamp, o = tap0; tap0 = { t, x: e.clientX, y: e.clientY }; if (o && t - o.t < 380 && Math.hypot(o.x - e.clientX, o.y - e.clientY) < 44) { tap0 = null; return true } return false };

/* ---------- selection and gestures ---------- */
const I = { ok: '<path d="m4 12 5 5L18 6"/>', back: '<path d="M3 12h16v7H3zM11 3v6M8 6l3 3 3-3M8 15h6"/>', swap: '<path d="M4 8h13l-3-3M18 14H5l3 3"/>', frame: '<rect x="4" y="3" width="14" height="16"/><path d="M7 6h8v8H7z"/>', edit: '<path d="M4 18l1-4L15 4l3 3L8 17z"/>', up: '<path d="M11 18V5M6 10l5-5 5 5"/>', down: '<path d="M11 4v13M6 12l5 5 5-5"/>', str: '<path d="M4 17h14M6 13V5h10v8z"/>', dup: '<rect x="3" y="7" width="11" height="12"/><path d="M8 7V3h11v12h-5"/>', del: '<path d="M4 6h14M8 6V3h6v3M6 6l1 13h8l1-13"/>' };
function tools() { const i = items.get(sel), box = $('tools'); $('main').hidden = !!i; box.hidden = !i; if (!i) return; const a = [['ok', 'تم']]; if (i.t === 'photo') a.push(['back', 'للدرج'], ['swap', 'تبديل'], ['frame', 'الشكل']); if (i.t === 'text') a.push(['edit', 'تعديل']); a.push(['up', 'للأمام'], ['down', 'للخلف'], ['str', 'تعديل الميل'], ['dup', 'نسخ'], ['del', 'حذف']); box.innerHTML = a.map(([k, l]) => `<button data-a="${k}"${k === 'del' ? ' class="bad"' : ''}><svg class="i" viewBox="0 0 22 22">${I[k]}</svg>${t(l)}</button>`).join('') }
function pick(id) { if (id !== sel) close(); sel = items.has(id) ? id : null; W3.select(sel); $('grip').hidden = !sel; tools(); if (!clean0) frameView(); listSoon() }
function act(k) {
  const i = items.get(sel); if (!i) return; if (k === 'ok') return pick(null); if (k === 'swap') return ask(i); if (k === 'frame') { frameUI(); return open('sFrame') } if (k === 'edit') return textUI(i); if (k === 'back') return back(i);
  if (k === 'up') { edit(i, i => i.z = topZ()); W3.swing(i.id, 1.4) } if (k === 'down') { edit(i, i => i.z = Math.min(...[...items.values()].map(j => j.z || 0)) - 1); W3.swing(i.id, 1.4) } if (k === 'str') edit(i, i => i.r = 0); if (k === 'dup') { const { id, z, x, y, ...o } = clean(i); add({ ...o, x: clamp(x + .04, .06, .92), y: clamp(y + .04, .14, .86) }) }
  if (k === 'del') { const a = clean(i), ch = [{ id: a.id, a, b: null }], used = i.t !== 'photo' || [...items.values()].some(j => j !== i && keyOf(j) === keyOf(i)); if (!used && i.asset) tray.forEach((v, id) => { if (v.asset === i.asset) { ch.push({ tray: 1, id, a: v, b: null }); tray.delete(id) } }); if (!used && i.pic) { const b = { hide: true }; tray.set('p-' + i.pic, b); ch.push({ tray: 1, id: 'p-' + i.pic, a: null, b }) } W3.leave(i.id, 'fall'); drop(i.id); commit(ch); toast('حُذف، ويمكن إرجاعه بزر التراجع') } }
$('tools').onclick = e => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a) };
const cvs = $('room'), pt = new Map(); let g = null; const lim = w => clamp(w, 45, 1100), snap = r => { r = Math.atan2(Math.sin(r), Math.cos(r)); return Math.abs(r) < .035 ? 0 : r };
const mid = () => { const p = [...pt.values()]; return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), a: Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x) } };
cvs.addEventListener('pointerdown', e => {
  if (!ready || e.button) return; try { cvs.setPointerCapture(e.pointerId) } catch { } pt.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pt.size > 2) return;
  if (pt.size === 2) { const i = g?.id && items.get(g.id); if (i && g.kind === 'item') { if (!g.moved) pick(i.id); g.moved = true; g.two = { m: mid(), w: i.w, r: i.r || 0 }; W3.lift(i.id, 1) } else g = { kind: 'pinch', m: mid(), z: zoom, moved: true }; return }
  const h = W3.pick(e.clientX, e.clientY), q = g = { kind: 'look', h, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: e.timeStamp, vx: 0 }; if (!clean0) { if (h?.kind === 'item') { const i = items.get(h.id), b = W3.toBoard(e.clientX, e.clientY); q.kind = 'item'; q.id = i.id; q.a = clean(i); const c = W3.corner(i.id).c; q.dx = e.clientX - c.x; q.dy = e.clientY - c.y } else if (h?.kind === 'tray') { q.kind = 'tray'; q.key = h.key; W3.over(h.key) } } });
cvs.addEventListener('pointermove', e => {
  if (!g) { if (e.pointerType === 'mouse' && e.timeStamp - (cvs.t || 0) > 60) { cvs.t = e.timeStamp; const h = W3.pick(e.clientX, e.clientY); cvs.style.cursor = !h ? 'default' : h.kind === 'item' || h.kind === 'tray' ? clean0 ? 'default' : 'grab' : 'pointer'; W3.over(h?.key) } return }
  if (!pt.has(e.pointerId)) return; pt.set(e.pointerId, { x: e.clientX, y: e.clientY }); const q = g;
  if (q.kind === 'pinch') { if (pt.size < 2) return; const m = mid(); zoomAt(q.z * m.d / q.m.d, m.x, m.y); const k = W3.upp(); pan(-(m.x - (q.px ?? m.x)) * k, (m.y - (q.py ?? m.y)) * k); q.px = m.x; q.py = m.y; return }
  if (q.two && pt.size > 1) { const i = items.get(q.id), m = mid(); i.w = lim(q.two.w * m.d / q.two.m.d); i.r = snap(q.two.r + m.a - q.two.m.a); live(i); const b = W3.toBoard(m.x, m.y), s = q.two.b ||= { x: i.x - b.x, y: i.y - b.y }; i.x = clamp(b.x + s.x, .04, .94); i.y = clamp(b.y + s.y, .12, .9); place(i); return }
  const dx = e.clientX - q.x, dy = e.clientY - q.y; if (!q.moved && Math.hypot(dx, dy) < 8) return; const sx = e.clientX - q.lx, sy = e.clientY - q.ly; q.lx = e.clientX; q.ly = e.clientY; q.vx = q.vx * .7 + sx * .3;
  if (q.kind === 'tray' && !q.moved) { const v = now.find(v => v.key === q.key); if (!v) return; const i = { id: uid(), r: 0, z: topZ(), x: .5, y: .9, ...fresh(v.o) }; items.set(i.id, i); q.id = i.id; q.a = null; paint(i); const l = W3.live.get(i.id); if (l.fix) l.fix.visible = false; W3.held(q.key, true); q.dx = 0; q.dy = 0; W3.carry(i.id, e.clientX, e.clientY); l.root.position.set(l.free.x, l.free.y, l.free.z); l.fz = l.free.z; document.body.classList.add('drag') }
  if (q.kind === 'item' && !q.moved) { pick(q.id); document.body.classList.add('drag') } q.moved = true;
  if (q.id) { q.b = W3.carry(q.id, e.clientX, e.clientY, q.dx, q.dy); W3.swing(q.id, sx * .045) } else if (zoom > 1.02) { const k = W3.upp(); pan(-sx * k, sy * k) } else { const a = W3.aim; a.yaw = clamp(a.yaw - sx / innerWidth * 1.1, -.42, .42); a.pit = clamp(a.pit + sy / innerHeight * .7, -.1, .26); if (Math.abs(q.vx) > 9) W3.gust(Math.abs(q.vx) * .004) } });
const live = i => W3.paint(i, i.t === 'sticker' ? size(i) : sheet(i, 420)); /* quick redraw while the fingers are down */
const up = e => {
  if (!pt.delete(e.pointerId) || !g) return; const q = g; if (pt.size) { if (q.two) { q.two = null; const i = items.get(q.id), c = W3.corner(q.id).c, p = [...pt.values()][0]; q.dx = p.x - c.x; q.dy = p.y - c.y; q.lx = p.x; q.ly = p.y } return } g = null; document.body.classList.remove('drag'); W3.over(null); const ok = e.type === 'pointerup';
  if (q.kind === 'pinch') return;
  if (!q.moved) { if (!ok) return; const h = q.h; if (q.kind === 'item') { pick(q.id); W3.swing(q.id, 2.2); if (twice(e)) { const i = items.get(q.id); i.t === 'text' ? textUI(i) : i.t === 'photo' && act('frame') } return } if (q.kind === 'tray') return hang(q.key);
    if (twice(e)) { if (!clean0 && opened) return setOpen(false); return setClean(!clean0) } if (h?.kind === 'item') W3.swing(h.id, 2.6); else if (h?.kind === 'drawer') { setTimeout(() => { if (tap0) opened ? setOpen(false) : setOpen(true) }, 60) } else if (h?.kind === 'lamp') { meta.light = W3.isNight() ? 'day' : 'night'; W3.setNight(meta.light === 'night'); save('meta/board', { ...meta }) } else if (h?.kind === 'ivy') { W3.gust(.5); for (let n = 0; n < 3; n++) W3.leafFall(h.X + (Math.random() - .5) * .3, h.Y) } else if (h) W3.poke(h.kind); else if (!clean0) { pick(null) } return }
  const i = q.id && items.get(q.id); if (!i) return; const b = q.b, out = b && (b.Y < -1.3 && (opened || meta.view !== 'board') || opened && W3.toTray(e.clientX, e.clientY)?.in);
  if (!ok) { if (q.a) { items.set(i.id, q.a); paint(q.a); W3.settle(i.id) } else { drop(i.id); W3.held(q.key, false) } return }
  if (q.kind === 'tray') { if (out || !b) { W3.leave(i.id, 'drawer'); drop(i.id); W3.held(q.key, false); return } put1(i, b, q); W3.settle(i.id); W3.land(i, q.vx || 1); commit([{ id: i.id, a: null, b: clean(i) }]); return pick(null) }
  if (out && i.t === 'photo') { W3.live.get(i.id).free = null; return back(i, q.a) } if (b) put1(i, b, q); W3.settle(i.id); paint(i); W3.swing(i.id, q.vx * .1 || 1.5); commit([{ id: i.id, a: q.a, b: clean(i) }]); pick(i.id) };
const put1 = (i, b) => { i.x = clamp(b.x, .05, .93); i.y = clamp(b.y, .13, .89) };
cvs.addEventListener('pointerup', up); cvs.addEventListener('pointercancel', up); cvs.addEventListener('contextmenu', e => e.preventDefault());
cvs.addEventListener('wheel', e => { e.preventDefault(); if (!ready) return; if (sel && e.shiftKey) return; zoomAt(zoom * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0014)), e.clientX, e.clientY) }, { passive: false });
function hang(key) { const v = now.find(v => v.key === key); if (!v) return; const i = { id: uid(), r: (Math.random() - .5) * .1, z: topZ(), ...fresh(v.o) }; Object.assign(i, spot(i)); items.set(i.id, i); paint(i); W3.land(i, 1); commit([{ id: i.id, a: null, b: clean(i) }]) }
/* the corner handle: size and tilt */
let gr = null; $('grip').addEventListener('pointerdown', e => { const i = items.get(sel); if (!i) return; e.preventDefault(); $('grip').setPointerCapture(e.pointerId); const c = W3.corner(sel).c; gr = { c, d: Math.hypot(e.clientX - c.x, e.clientY - c.y), an: Math.atan2(e.clientY - c.y, e.clientX - c.x), a: clean(i) } });
$('grip').addEventListener('pointermove', e => { const i = items.get(sel); if (!gr || !i) return; const { c, a } = gr; i.w = lim(a.w * Math.max(12, Math.hypot(e.clientX - c.x, e.clientY - c.y)) / gr.d); i.r = snap((a.r || 0) + Math.atan2(e.clientY - c.y, e.clientX - c.x) - gr.an); live(i) });
const gu = () => { const i = items.get(sel); if (gr && i) { paint(i); W3.swing(i.id, 1.2); commit([{ id: i.id, a: gr.a, b: clean(i) }]) } gr = null }; $('grip').addEventListener('pointerup', gu); $('grip').addEventListener('pointercancel', gu);
addEventListener('keydown', e => {
  if (/TEXTAREA|INPUT/.test(e.target.tagName)) { if (e.key === 'Escape') close(); return } const k = e.code, m = e.ctrlKey || e.metaKey; if (!ready) return; if (m && k === 'KeyZ') { e.preventDefault(); e.shiftKey ? redo() : undo(); return } if (m && k === 'KeyY') { e.preventDefault(); return redo() }
  if (e.target === cvs && (k === 'Enter' || k === 'Space')) { e.preventDefault(); return setClean(!clean0) } if (k === 'Escape') { if (cur) close(); else if (sel) pick(null); else if (opened) setOpen(false); else setClean(true); return }
  const i = items.get(sel); if (!i) return; const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k], s = e.shiftKey ? .03 : .008; if (d) { e.preventDefault(); edit(i, i => { i.x = clamp(i.x + d[0] * s, .05, .93); i.y = clamp(i.y + d[1] * s, .13, .89) }) } else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); act('del') } else if (e.key === '+' || e.key === '=' || e.key === '-') edit(i, i => i.w = lim(i.w * (e.key === '-' ? .92 : 1.08))); else if (e.key === '[' || e.key === ']') edit(i, i => i.r = snap((i.r || 0) + (e.key === ']' ? .06 : -.06))) });
/* the same things as buttons, for the keyboard and screen readers */
let ls = 0; const nameOf = i => i.t === 'text' ? i.text : i.t === 'sticker' ? t(W3.ORN[i.k]?.[0] || 'زينة') : i.cap || t((i.pic && PIC[i.pic]?.[0]) || 'صورتي');
function listSoon() { cancelAnimationFrame(ls); ls = requestAnimationFrame(() => { const f = document.activeElement?.dataset?.id, L = $('list'); L.textContent = ''; if (clean0 && !opened) { L.hidden = false } const b = (id, name, fn) => { const e = document.createElement('button'); e.dataset.id = id; e.textContent = name; e.onclick = fn; L.append(e); if (f === id) e.focus({ preventScroll: true }) };[...items.values()].forEach(i => b(i.id, t('على اللوحة: ') + nameOf(i), () => { setClean(false); setOpen(false); pick(i.id) })); if (opened) now.forEach(v => b(v.key, t('في الدرج: ') + t(v.name), () => hang(v.key))) }) }

/* ---------- sheets ---------- */
let cur = null; const open = id => { setClean(false); setOpen(false); if (cur && cur !== id) $(cur).hidden = true; cur = id; $('hintB').hidden = true; $(id).hidden = false; frameView() };
function close() { if (cur) $(cur).hidden = true; const c = cur; cur = null; ed = null; if (c) frameView() } document.querySelectorAll('[data-close]').forEach(b => b.onclick = close);
const opts = (box, rows, get, set) => { box.innerHTML = rows.map(([k, head, o]) => `<h3>${t(head)}</h3><div class="chips pick">${Object.entries(o).map(([v, l]) => `<button data-k="${k}" data-v="${v}" aria-pressed="${get(k) === v}">${t(l)}</button>`).join('')}</div>`).join(''); box.onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; set(b.dataset.k, b.dataset.v); b.parentNode.querySelectorAll('button').forEach(c => c.setAttribute('aria-pressed', c === b)) } };
function frameUI() { const i = items.get(sel); $('cap').value = i.cap || ''; opts($('fOpt'), [['f', 'الورقة', { print: 'حواف بيضاء', pola: 'بولارويد', none: 'بدون حواف' }], ['crop', 'القص', { orig: 'كما هي', sq: 'مربع', tall: 'طولي', wide: 'عرضي' }], ['pin', 'التثبيت', { clip: 'مشبك', pin: 'دبوس', four: 'أربعة دبابيس', tape: 'شريط لاصق', none: 'بدون' }]], k => i[k], (k, v) => { const i = items.get(sel); if (i) edit(i, i => i[k] = v) }) }
$('cap').onchange = e => { const i = items.get(sel); if (i) edit(i, i => { i.cap = e.target.value.trim(); if (i.cap) i.f = 'pola' }); if (i) frameUI() };
const look = () => { if (!booted) return; W3.wood(meta.wood); W3.wall(meta.wall); W3.setNight(meta.light === 'night'); if (look.ivy !== meta.ivy) { look.ivy = meta.ivy; W3.buildIvy(meta.ivy) } }; look.ivy = 'full';
function boardUI() { opts($('bOpt'), [['view', 'العرض', { board: 'اللوحة فقط', room: 'الغرفة كاملة' }], ['lang', 'اللغة', { ar: 'العربية', en: 'English' }], ['light', 'الوقت', { day: 'عصر ذهبي', night: 'مساء هادئ' }], ['wood', 'إطار اللوحة', { oak: 'بلوط', walnut: 'جوز غامق', white: 'أبيض' }], ['ivy', 'ورق الشجر', { full: 'كثيف', light: 'خفيف', none: 'بدون' }], ['wall', 'الجدار', { cream: 'كريمي', pink: 'وردي', sage: 'زيتوني فاتح', sky: 'أزرق هادئ' }]], k => k === 'lang' ? L10.cur : meta[k], (k, v) => { if (k === 'lang') return chooseLang(v); meta[k] = v; save('meta/board', { ...meta }); if (k === 'view') { zoom = 1; frameView() } look() }) }
$('stk').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { close(); add({ t: 'sticker', k: b.dataset.k, w: b.dataset.k.startsWith('bow') ? 170 : 145 }) } };
let ed = null, ts = 'hand', tc = 'cream'; const YEAR = String(new Date().getFullYear() + (new Date().getMonth() > 9 ? 1 : 0)), AR = ['أحلامي تتحقق', 'خطوة كل يوم', 'أثق بنفسي', 'هذه سنتي', 'أستحق الأجمل'], EN = ['Dream big', 'One day\nor day one', 'Trust the timing', 'Do it for your\nfuture self', 'Lucky me']; let PH = [];
const words = () => { PH = [...(L10.cur === 'en' ? [...EN, ...AR] : [...AR, ...EN]), YEAR]; $('phr').innerHTML = PH.map((p, n) => `<button data-n="${n}" dir="auto">${p.replace('\n', ' ')}</button>`).join(''); $('tCol').querySelectorAll('button').forEach(b => { b.title = t(CN[b.dataset.c]); b.setAttribute('aria-label', b.title) }); $('tSty').querySelectorAll('button').forEach(b => b.setAttribute('aria-label', t(SY[b.dataset.s][7]))) };
$('phr').onclick = e => { const b = e.target.closest('button'); if (b) { $('tVal').value = PH[b.dataset.n]; previews() } };
$('tCol').innerHTML = Object.keys(COL).map(k => `<button data-c="${k}" aria-label="${CN[k]}" title="${CN[k]}" style="background:${COL[k]}"></button>`).join(''); $('tSty').innerHTML = Object.keys(SY).map(k => `<button data-s="${k}" aria-label="${SY[k][7]}"><span></span></button>`).join('');
words(); const widthFor = i => clamp(nat(i).w * (i.s === 'big' ? 1.05 : i.s === 'script' ? .85 : .7), 170, 860);
function previews() { const text = $('tVal').value.trim() || t('أحلامي'); $('tSty').querySelectorAll('button').forEach(b => { const s = b.dataset.s, c = sheet({ t: 'text', text, s, c: s === ts ? tc : SY[s][5], w: 240 }, 260).canvas, k = Math.min(118 / c.width, 62 / c.height); c.style.width = c.width * k + 'px'; b.firstChild.replaceChildren(c); b.setAttribute('aria-pressed', s === ts) }); $('tCol').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === tc)); $('tOk').disabled = !$('tVal').value.trim() }
$('tVal').oninput = previews; $('tSty').onclick = e => { const b = e.target.closest('button'); if (b) { ts = b.dataset.s; tc = SY[ts][5]; previews() } }; $('tCol').onclick = e => { const b = e.target.closest('button'); if (b) { tc = b.dataset.c; previews() } };
function textUI(i) { if (i) pick(i.id); open('sText'); ed = i?.id || null; $('tVal').value = i?.text || ''; if (i) { ts = SY[i.s] ? i.s : 'card'; tc = COL[i.c] ? i.c : SY[ts][5] } $('tOk').textContent = t(i ? 'حفظ التعديل' : 'تعليق على اللوحة'); previews(); $('tVal').focus({ preventScroll: true }) }
$('tOk').onclick = () => { const text = $('tVal').value.trim(), i = ed && items.get(ed); if (!text) return; if (i) edit(i, i => { const k = i.w / nat(i).w, same = i.s === ts; i.text = text; i.s = ts; i.c = tc; i.w = lim(same ? k * nat(i).w : widthFor(i)) }); else { const o = { t: 'text', text, s: ts, c: tc, pin: { strip: 'tape', torn: 'tape', big: 'four' }[ts] || 'pin' }; o.w = widthFor(o); close(); add(o) } close(); $('tVal').value = ''; $('tVal').blur() };

/* ---------- buttons ---------- */
let tt; function toast(m, stay) { const e = $('toast'); e.textContent = t(m); e.hidden = false; clearTimeout(tt); if (!stay) tt = setTimeout(() => e.hidden = true, 3200) }
$('bSave').onclick = async () => { toast('جاري تجهيز الصورة', 1); try { pick(null); const b = await W3.snapshot(2000, 1400); await dl.save({ filename: 'vision-board.jpg', data: b }); toast('الصورة جاهزة') } catch (e) { toast(e?.code === 'declined' ? 'أُلغي الحفظ' : e?.code === 'host_unavailable' ? 'التطبيق لا يدعم الحفظ هنا، جرّب من المتصفح' : 'تعذر حفظ الصورة، حاول مرة ثانية') } };
$('bPhoto').onclick = () => setOpen(!opened); $('bAdd').onclick = $('plus').onclick = () => ask(); $('bText').onclick = () => cur === 'sText' ? close() : textUI(); $('bBoard').onclick = () => { if (cur === 'sBoard') return close(); boardUI(); open('sBoard') };
$('bStick').onclick = () => { if (cur === 'sStick') return close(); if (!$('stk').children.length) { const im = W3.thumbs(); $('stk').innerHTML = Object.keys(W3.ORN).map(k => `<button data-k="${k}"><img alt="" src="${im[k]}"><span>${t(W3.ORN[k][0])}</span></button>`).join('') } open('sStick') };
$('shuf').onclick = () => { mixN++; W3.gust(.4); sides() }; $('pn').onclick = () => { page++; sides() }; $('pp').onclick = () => { page--; sides() }; $('shut').onclick = () => setOpen(false);
$('clear').onclick = () => { const ch = [...items.values()].map(i => ({ id: i.id, a: clean(i), b: null })); if (!ch.length) return toast('اللوحة فارغة'); const have = new Set([...tray.values()].map(v => v.asset)); ch.slice().forEach(({ a }) => { if (a.asset && !have.has(a.asset)) { have.add(a.asset); ch.push(keep(a.asset, a.ar)) } }); W3.gust(1.2); close(); ch.forEach(c => { if (!c.tray) { W3.leave(c.id, c.a.t === 'photo' ? 'drawer' : 'fall'); drop(c.id) } }); commit(ch); toast('رجعت الصور للدرج، وزر التراجع يعيد كل شيء') };
$('undo').onclick = undo; $('redo').onclick = redo; $('zin').onclick = () => setZoom(zoom * 1.5); $('zout').onclick = () => setZoom(zoom / 1.5); $('hide').onclick = () => { if (meta.view !== 'board') { meta.view = 'board'; save('meta/board', { ...meta }) } setClean(true) }; addEventListener('resize', () => booted && frameView()); new ResizeObserver(() => booted && !clean0 && frameView()).observe($('foot'));
W3.onFrame(() => { if (!sel || clean0) return; const c = W3.corner(sel); if (c) $('grip').style.transform = `translate(${c.br.x - 22}px,${c.br.y - 22}px)` });

/* switching language changes the controls only: what is written on the board stays as it is */
function setLang(l) {
  L10.set(l); if (said) $('state').textContent = t(said); $('toast').hidden = true; $('bPhoto').lastChild.textContent = t(opened ? 'إغلاق' : 'الدرج'); words(); tools(); $('stk').querySelectorAll('button').forEach(b => { b.lastChild.textContent = t(W3.ORN[b.dataset.k][0]) });
  if (cur === 'sBoard') boardUI(); if (cur === 'sFrame') frameUI(); if (cur === 'sText') { $('tOk').textContent = t(ed ? 'حفظ التعديل' : 'تعليق على اللوحة'); previews() } if (booted) { sides(); frameView() } listSoon() }
const chooseLang = l => { meta.lang = l; save('meta/board', { ...meta }); setLang(l) }; $('lang').onclick = () => chooseLang(L10.cur === 'ar' ? 'en' : 'ar');

/* ---------- start ---------- */
const fail = m => { $('lt').textContent = t(m); $('load').classList.add('bad') }; let dataIn = false; const maybe = () => { if (dataIn && booted && !ready) { ready = true; items.forEach(paint); sides(); look(); frameView(); if (!pend.size) state(db ? 'محفوظة' : 'للتجربة فقط، لن تُحفظ', !db); W3.ready(true); $('load').classList.add('gone'); setTimeout(() => { $('load').hidden = true; $('hintA').hidden = !clean0 }, 1300); setTimeout(() => $('hintA').hidden = true, 7500) } }, go = () => { dataIn = true; maybe() };
hist(); const faces = Object.values(SY).map(s => [document.fonts.load(`${s[1]} 40px ${s[0]}`, 'Ab1'), document.fonts.load(`${s[1]} 40px ${s[0]}`, 'أحلام')]).flat();
Promise.all([W3.init(cvs, 'room/', p => { $('bar').style.width = 25 + p * 65 + '%' }), Promise.race([Promise.allSettled(faces), new Promise(r => setTimeout(r, 4000))])]).then(() => { booted = true; $('bar').style.width = '100%'; frameView(); maybe(); if (!dataIn) $('lt').textContent = t('جاري فتح لوحتك') }, e => { console.error(e); fail('ما قدر الجهاز يفتح الغرفة ثلاثية الأبعاد. حدّث المتصفح أو جرّب جهازًا آخر، لوحتك محفوظة.') });
Promise.allSettled(faces).then(() => { items.forEach(i => i.t !== 'sticker' && paint(i)) });
const sorted = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]])), C = window.claude;
if (!C?.use) go(); else {
  const slow = setTimeout(() => { if (!dataIn) $('lt').textContent = t('الاتصال بطيء، ما زالت لوحتك تفتح') }, 10000), bad = () => { clearTimeout(slow); if (!ready) fail('تعذر فتح اللوحة المحفوظة، أعد فتح الصفحة'); else state('انقطع الحفظ، أعد فتح الصفحة', 1) };
  C.use('downloads').then(d => { dl = d; $('bSave').hidden = !d }).catch(() => { }); const as = C.use('assets').then(a => { assets = a }).catch(() => { });
  C.use('db').then(async d => { await as; if (!d) { clearTimeout(slow); return go() } db = d; if (!assets) { $('bAdd').hidden = true; $('plus').hidden = true } const mine = k => pend.has(k) || busy.has(k);
    db.doc('meta/board').onSnapshot(s => { if (s.exists && !mine('meta/board')) { meta = { ...meta, ...s.data() }; if (meta.lang && meta.lang !== L10.cur) setLang(meta.lang); look(); if (ready) frameView() } }, () => { });
    db.collection('tray').onSnapshot(s => { const on = new Set(); s.docs.forEach(q => { on.add(q.id); if (!mine('tray/' + q.id)) tray.set(q.id, clean(q.data())) }); if (!s.metadata?.fromCache) [...tray.keys()].forEach(id => { if (!on.has(id) && !mine('tray/' + id)) tray.delete(id) }); if (ready) sides() }, () => { });
    db.collection('items').onSnapshot(s => { const on = new Set(); s.docs.forEach(q => { const id = q.id; on.add(id); if (mine('items/' + id) || g?.id === id) return; const v = { ...clean(q.data()), id }, o = items.get(id); if (o && sorted(o) === sorted(v)) return; items.set(id, v); if (ready) paint(v) }); if (!s.metadata?.fromCache) { [...items.keys()].forEach(id => { if (!on.has(id) && !mine('items/' + id) && g?.id !== id) drop(id) }); clearTimeout(slow); if (!dataIn) go() } if (ready) sides() }, bad) }).catch(bad) }
/* an unfinished phrase survives a page update */
C?.hot?.snapshot?.(() => ({ t: cur === 'sText' && !ed ? $('tVal').value : '', ts, tc })); C?.hot?.ready?.(d => { if (d?.t && SY[d.ts]) { const w = setInterval(() => { if (!ready) return; clearInterval(w); ts = d.ts; tc = d.tc; open('sText'); $('tVal').value = d.t; previews() }, 200) } });
window.boardDebug = { items, tray, now: () => now, W3 };
}
