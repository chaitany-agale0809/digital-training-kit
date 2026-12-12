/* app.js - UI controller. Circuit state lives in C; Simulator recomputes nets on every change. */
const $ = id => document.getElementById(id), board = $('board'), partsEl = $('parts'), svg = $('wires');
let trace = null, traceMode = false, samples = [];
let C = fresh(), sim, hist = [], redoS = [], sel = null, selWire = null, start = null, zoom = 1, n = 0, timer = null, res = null;
function fresh() { return { power: true, powerUp: 'zero', displays: [], probes: [], ics: [], sources: [], leds: [], wires: [] }; }
const snap = () => { hist.push(JSON.stringify(C)); if (hist.length > 100) hist.shift(); redoS = []; };
const PFX = { SW: 'SW', CLK: 'CLK', VCC: 'VCC', GND: 'GND' };
const allObjs = () => [...C.ics, ...C.sources, ...C.leds, ...C.displays];
const pfxOf = o => o.type ? 'U' : o.kind ? PFX[o.kind] : o.ca !== undefined ? 'DISP' : 'LED';
function nextLabel(p) { const used = new Set(allObjs().map(o => (o.label || '').toLowerCase())); let n = 1; while (used.has((p + n).toLowerCase())) n++; return p + n; }
function ensureLabels() { allObjs().filter(o => !o.label).forEach(o => { o.label = nextLabel(pfxOf(o)); }); }
function rename(id) {
  const o = objOf(id); if (!o) { say('Select a part first, then rename it.', 'warn'); return; }
  const cur = o.label || o.id, v = (prompt('Rename ' + cur + ' to:', cur) || '').trim(); if (!v || v === cur) return;
  if (v.length > 14) { say('Name too long (max 14 characters).', 'err'); return; }
  if (allObjs().some(x => x !== o && (x.label || x.id).toLowerCase() === v.toLowerCase())) { say('That name is already used.', 'err'); return; }
  snap(); o.label = v; const t = document.querySelector(`.part[data-id="${id}"] .ptitle`); if (t) t.textContent = Comp.title(o); info(); showTrace();
}
const objOf = id => allObjs().find(o => o.id === id);
const say = (m, c) => { $('status').insertAdjacentHTML('afterbegin', `<div class="${c || ''}">${m}</div>`); };

function rebuild() { // topology changed: new simulator (flip-flop state resets to undefined)
  trace = null; C.probes = (C.probes || []).filter(p => objOf(p.key.split('.')[0])); sim = new Simulator(C); sim.onStep = onStep; $('bPower').textContent = C.power ? '⏻ Power ON' : '⏻ Power OFF'; $('bPower').classList.toggle('on', C.power); $('powerup').value = C.powerUp || 'undefined'; partsEl.innerHTML = '';
  C.ics.forEach(i => partsEl.append(Comp.ic(i, ICLib.get(i.type))));
  C.sources.forEach(s => partsEl.append(Comp.source(s))); C.leds.forEach(l => partsEl.append(Comp.led(l)));
  C.displays.forEach(d => partsEl.append(Comp.display(d)));
  if (sel && !objOf(sel)) sel = null; run(); info();
}
function run(fn) { res = fn ? fn() : sim.step(); paint(); }
function netVal(key) { // value of the net containing key (first defined driver)
  let v = 2;
  Wiring.net(C, key).forEach(k => { const [id] = k.split('.'), s = C.sources.find(s => s.id === id);
    const x = s ? (s.kind === 'VCC' ? (C.power ? 1 : 2) : s.kind === 'GND' ? 0 : s.value ? 1 : 0) : sim.out[k];
    if (x !== undefined && x !== 2 && v === 2) v = x; });
  return v;
}
const cls = v => 'v' + (v === 2 ? 'x' : v);
function paint() {
  document.querySelectorAll('.pin').forEach(p => { p.classList.remove('v0', 'v1', 'vx'); if (C.wires.some(w => w.includes(p.dataset.key))) p.classList.add(cls(netVal(p.dataset.key))); });
  document.querySelectorAll('.lamp').forEach(l => { l.className = 'lamp ' + (res.leds[l.dataset.led] === undefined ? '' : cls(res.leds[l.dataset.led])); });
  document.querySelectorAll('.sg').forEach(e => { const [id, sg] = e.dataset.seg.split('.'), d = C.displays.find(x => x.id === id), v = res.segs[id][sg];
    e.className = 'sg ' + sg + (v === 2 ? ' x' : (d.ca ? v === 0 : v === 1) ? ' on' : ''); });
  document.querySelectorAll('[data-act="ca"]').forEach(b => { const d = C.displays.find(x => x.id === b.closest('.part').dataset.id); b.textContent = d.ca ? 'Common anode' : 'Common cathode'; });
  document.querySelectorAll('.tg').forEach(b => { const s = objOf(b.closest('.part').dataset.id); b.textContent = s.value ? 'HIGH' : 'LOW'; b.classList.toggle('v1', !!s.value); });
  document.querySelectorAll('.part').forEach(p => p.classList.toggle('sel', p.dataset.id === sel));
  document.querySelectorAll('.pin').forEach(p => { p.classList.toggle('start', p.dataset.key === start); p.classList.toggle('tr', !!trace && trace.has(p.dataset.key)); });
  drawWires();
  $('sbCounts').textContent = `${C.ics.length} ICs · ${C.sources.length + C.leds.length} trainer parts · ${C.wires.length} wires`;
  $('sbState').innerHTML = res.errors.length ? `<span class="bad">${res.errors.length} error(s)</span>` : res.warnings.length ? `<span class="warn">${new Set(res.warnings).size} warning(s)</span>` : '<span class="ok">Circuit OK</span>';
  $('pwrPill').textContent = C.power ? 'Power ON · 5.0 V' : 'Power OFF · 0 V'; $('pwrPill').className = 'pill ' + (C.power ? 'ok' : 'off');
  const st = $('status'); st.innerHTML = '';
  res.errors.forEach(e => say('✖ ' + e, 'err')); [...new Set(res.warnings)].forEach(w => say('⚠ ' + w, 'warn'));
  if (!res.errors.length && !res.warnings.length) say('✔ No wiring problems detected', 'ok');
  showTrace();
}

function label(key) { const [id, pin] = key.split('.'), ic = C.ics.find(i => i.id === id), s = C.sources.find(x => x.id === id);
  if (ic) { const d = ICLib.get(ic.type); return `${ic.label || id} (${ic.type}) pin ${pin} ${d.names[pin]}` + (d.dir[pin] === 'out' ? ' ◄ driver' : ''); }
  if (s) return `${s.label || id} ${s.kind}` + (s.kind === 'SW' || s.kind === 'CLK' || s.kind === 'VCC' || s.kind === 'GND' ? ' ◄ source' : '');
  const l = C.leds.find(x => x.id === id); return (l && l.label || id) + ' LED input'; }
function showTrace() { const el = $('traceInfo');
  if (!trace) { el.textContent = 'Press 🔍 Trace, then click a pin or wire to highlight everything connected to it. Clicking a wire also traces its net.'; return; }
  const k = [...trace][0], val = ['LOW', 'HIGH', 'UNDEFINED'][netVal(k)];
  el.innerHTML = `<b>Net of ${trace.size} pins · ${val}</b><ul>${[...trace].map(x => `<li>${label(x)}</li>`).join('')}</ul>`; }
const PALETTES = {
  vivid: ['#ff5d5d', '#4fd36b', '#ffb02e', '#5b8cff', '#e86bff', '#2fd3e0', '#ffe14d', '#c98a52', '#b6f060', '#ff8f6b'],
  pastel: ['#ff9aa2', '#b5ead7', '#ffdac1', '#a0c4ff', '#e2b6ff', '#9ee7ef', '#fdfd96', '#d4a373', '#caffbf', '#ffb4a2'],
  classic: ['#e63946', '#f4a261', '#e9c46a', '#2a9d8f', '#457b9d', '#9b5de5', '#f15bb5', '#ffffff', '#8d6e63', '#00bbf9'],
  neon: ['#39ff14', '#ff073a', '#0ff0fc', '#fffc00', '#ff6ec7', '#fe9a00', '#7df9ff', '#bf00ff', '#ccff00', '#ff3131'],
  mono: ['#e0e0e0', '#bdbdbd', '#9e9e9e', '#eeeeee', '#cfd8dc', '#b0bec5', '#90a4ae', '#f5f5f5', '#a1887f', '#78909c']
};
const rootEl = document.documentElement, palette = () => PALETTES[rootEl.dataset.wirepalette] || PALETTES.vivid;
const cssNum = (n, d) => parseFloat(getComputedStyle(rootEl).getPropertyValue(n)) || d;
function geom(w, i) { const a = Wiring.center(w[0], board, zoom), b = Wiring.center(w[1], board, zoom); if (!a || !b) return null;
  return Wiring.route(a, b, Wiring.dir(w[0], board), Wiring.dir(w[1], board), ((i % 7) - 3) * 5, w[2] || 0); }
function drawWires() {
  svg.innerHTML = '';
  const mk = (d, c) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', d); e.setAttribute('class', c); return e; };
  const pal = palette(), rad = cssNum('--wire-radius', 7);
  C.wires.forEach((w, i) => { const pts = geom(w, i); if (!pts) return; const d = Wiring.path(pts, rad);
    const main = mk(d, 'wc ' + cls(netVal(w[0])) + (i === selWire ? ' sel' : '') + (trace ? (trace.has(w[0]) ? ' tr' : ' dim') : '')); main.style.stroke = pal[i % pal.length];
    main.onpointerdown = e => { e.stopPropagation(); e.preventDefault(); selWire = i; sel = null; trace = Wiring.net(C, w[0]); // drag = re-route the middle segment
      const before = JSON.stringify(C), ax = pts.axis, sx = e.clientX, sy = e.clientY, o0 = w[2] || 0; let moved = false;
      const mv = ev => { const dd = (ax === 'x' ? ev.clientX - sx : ev.clientY - sy) / zoom; if (moved || Math.abs(dd) > 3) { moved = true; w[2] = Math.round(o0 + dd); drawWires(); } };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (moved) { hist.push(before); redoS = []; } };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); paint(); };
    svg.append(mk(d, 'wo' + (trace && !trace.has(w[0]) ? ' dim' : '')), main); });
}
function ttHTML(d) {
  let t = null;
  if (d.groups) { const [ins, out] = d.groups[0];
    if (ins.length <= 3) { const rows = []; for (let m = 0; m < (1 << ins.length); m++) { const v = ins.map((_, i) => (m >> i) & 1); rows.push([...v, d.eval(p => v[ins.indexOf(p)])[out]]); }
      t = { head: [...ins.map((_, i) => 'ABC'[i]), 'Y'], rows, note: 'Truth table of gate 1.' }; }
    else t = { head: [], rows: [], note: 'Y = NAND of all 8 inputs (LOW only when every input is HIGH).' }; }
  else if (d.table) t = d.table(d);
  if (!t) return '';
  return (t.rows.length ? `<table><tr>${t.head.map(h => `<th>${h}</th>`).join('')}</tr>${t.rows.map(r => `<tr>${r.map(x => `<td>${x === 2 ? 'X' : x}</td>`).join('')}</tr>`).join('')}</table>` : '') + (t.note ? `<p class="hint">${t.note}</p>` : '');
}
function info() {
  const o = sel && C.ics.find(i => i.id === sel); if (!o) { $('info').innerHTML = 'Select an IC to see its pinout and truth table.'; return; }
  const d = ICLib.get(o.type);
  let h = `<b>${o.label || o.id}</b> (${d.id}) – ${d.desc}<br>${d.verified ? 'Pinout: checked against my datasheet knowledge — verify before real hardware.' : '<b>UNVERIFIED pinout</b>'}<br><button id="bBig">⤢ Large pin diagram</button><table><tr><th>Pin</th><th>Name</th><th>Type</th></tr>`;
  for (let p = 1; p <= d.pinCount; p++) h += `<tr><td>${p}</td><td>${d.names[p]}</td><td>${d.dir[p]}</td></tr>`;
  h += '</table>' + ttHTML(d) + (d.note ? `<p class="hint">${d.note}</p>` : '');
  $('info').innerHTML = h; $('bBig').onclick = () => icView(d.id);
}
// ---- adding / editing
function add(kind, type) {
  snap(); const nid = k => k.toLowerCase() + (++n), x = 60 + (n % 6) * 40, y = 40 + (n % 6) * 30; let id;
  if (kind === 'IC') { id = 'u' + (++n); C.ics.push({ id, type, x: 260 + x, y, rot: 0 }); }
  else if (kind === 'LED') { id = nid('led'); C.leds.push({ id, x: 900, y }); }
  else if (kind === 'SEG') { id = nid('seg'); C.displays.push({ id, x: 900, y, ca: true }); }
  else if (kind === 'SWBANK' || kind === 'LEDBANK') { for (let i = 0; i < 16; i++) { const col = Math.floor(i / 8), row = i % 8;
      if (kind === 'SWBANK') { id = nid('sw'); C.sources.push({ id, kind: 'SW', value: 0, x: 8 + col * 80, y: 130 + row * 84 }); }
      else { id = nid('led'); C.leds.push({ id, x: 880 + col * 80, y: 36 + row * 84 }); } } }
  else { id = nid(kind); C.sources.push({ id, kind, value: 0, x: 20, y: 40 + (n % 10) * 70 }); }
  ensureLabels(); sel = id; rebuild();
}
function removeSel() {
  if (selWire !== null) { snap(); C.wires.splice(selWire, 1); selWire = null; rebuild(); return; }
  if (!sel) return; snap(); const id = sel;
  C.ics = C.ics.filter(o => o.id !== id); C.sources = C.sources.filter(o => o.id !== id); C.leds = C.leds.filter(o => o.id !== id); C.displays = C.displays.filter(o => o.id !== id);
  C.wires = C.wires.filter(w => !w.some(k => k.startsWith(id + '.'))); sel = null; rebuild();
}
function pinClick(key) {
  if (traceMode) { trace = Wiring.net(C, key); selWire = null; paint(); return; }
  selWire = null;
  if (!start) { start = key; paint(); return; }
  if (start === key) { start = null; paint(); return; }
  const err = Wiring.validate(C, start, key); if (err) { say(err, 'err'); start = null; paint(); return; }
  snap(); C.wires.push([start, key]); start = null; rebuild();
}
function act(a, id) {
  if (a === 'ca') { const d = C.displays.find(x => x.id === id); d.ca = !d.ca; paint(); return; }
  const s = C.sources.find(x => x.id === id);
  if (a === 'toggle') run(() => sim.setSource(id, s.value ? 0 : 1));
  if (a === 'pulse') run(() => sim.pulse(id));
  if (a === 'auto') { s.auto = !s.auto; clearInterval(timer);
    if (C.sources.some(x => x.auto)) timer = setInterval(() => C.sources.filter(x => x.auto).forEach(x => run(() => sim.setSource(x.id, x.value ? 0 : 1))), 500);
    document.querySelectorAll('[data-act="auto"]').forEach(b => { const p = objOf(b.closest('.part').dataset.id); b.textContent = p && p.auto ? 'Auto 1Hz: on' : 'Auto 1Hz: off'; }); }
}
partsEl.addEventListener('click', e => {
  const p = e.target.closest('.pin'); if (p) return e.shiftKey ? addProbe(p.dataset.key) : pinClick(p.dataset.key);
  const a = e.target.closest('[data-act]'); if (a) return act(a.dataset.act, a.closest('.part').dataset.id);
});
board.addEventListener('click', e => { if (e.target === board || e.target === partsEl) { sel = null; selWire = null; start = null; trace = null; paint(); info(); } });
// dragging
partsEl.addEventListener('pointerdown', e => {
  const part = e.target.closest('.part'); if (!part || e.target.closest('button')) return;
  sel = part.dataset.id; selWire = null; paint(); info();
  const o = objOf(sel), sx = e.clientX, sy = e.clientY, ox = o.x, oy = o.y, before = JSON.stringify(C); let moved = false;
  const mv = ev => { o.x = Math.max(0, ox + (ev.clientX - sx) / zoom); o.y = Math.max(0, oy + (ev.clientY - sy) / zoom);
    part.style.left = o.x + 'px'; part.style.top = o.y + 'px'; moved = true; drawWires(); };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); if (moved) { hist.push(before); redoS = []; } };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});
const help = $('help');
$('bHelp').onclick = () => help.showModal(); $('helpClose').onclick = () => help.close();
help.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => { help.close(); loadExp(b.dataset.ex); });
try { if (!localStorage.getItem('trainerkit.seen')) { localStorage.setItem('trainerkit.seen', '1'); setTimeout(() => help.showModal(), 300); } } catch (e) { }
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || document.querySelector('dialog[open]')) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? $('bRedo') : $('bUndo')).click(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); $('bRedo').click(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); $('bSave').click(); }
  if (e.key === '?') $('bHelp').click();
  if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey) rotate();
  if (e.key === 'F2') { e.preventDefault(); rename(sel); } if (e.key === 'Delete' || e.key === 'Backspace') { if (e.target.tagName !== 'INPUT') removeSel(); } if (e.key === 'Escape') { start = null; trace = null; paint(); } });
// toolbar
const load = c => { const dropped = c._dropped; delete c._dropped; C = c; C.displays = C.displays || []; C.probes = C.probes || []; samples = []; sel = selWire = start = null; n = 100; ensureLabels(); clearInterval(timer); C.sources.forEach(s => s.auto = false); rebuild(); if (dropped) say(dropped + ' invalid wire(s) were removed from the file.', 'warn'); };
$('bNew').onclick = () => { snap(); load(fresh()); };
$('bSave').onclick = () => say(Store.save(C) ? 'Saved to this browser.' : 'Save failed (storage unavailable).', Store.save(C) ? 'ok' : 'err');
$('bLoad').onclick = () => { const c = Store.load(); if (c) { snap(); load(c); } else say('Nothing saved yet.', 'warn'); };
$('bExport').onclick = () => Store.exportJSON(C);
$('bImport').onclick = () => $('file').click();
$('file').onchange = e => Store.importFile(e.target.files[0], (err, c) => { if (err) say('Import failed: ' + err, 'err'); else { snap(); load(c); } e.target.value = ''; });
$('bUndo').onclick = () => { if (!hist.length) return; redoS.push(JSON.stringify(C)); load(JSON.parse(hist.pop())); };
$('bRedo').onclick = () => { if (!redoS.length) return; hist.push(JSON.stringify(C)); load(JSON.parse(redoS.pop())); };
$('bDel').onclick = removeSel;
$('bDup').onclick = () => { const o = sel && C.ics.find(i => i.id === sel); if (!o) return say('Select an IC to duplicate.', 'warn');
  snap(); const id = 'u' + (++n); C.ics.push({ id, type: o.type, x: o.x + 40, y: o.y + 40 }); ensureLabels(); sel = id; rebuild(); };
$('bPower').onclick = e => { C.power = !C.power; rebuild(); };
const setZoom = z => { zoom = Math.min(2, Math.max(.4, z)); board.style.transform = `scale(${zoom})`; drawWires(); $('zoomLbl').textContent = Math.round(zoom * 100) + '%'; };
$('bZin').onclick = () => setZoom(zoom + .1); $('bZout').onclick = () => setZoom(zoom - .1);
$('powerup').onchange = e => { C.powerUp = e.target.value; rebuild(); };
$('bRename').onclick = () => rename(sel);
partsEl.addEventListener('dblclick', e => { const p = e.target.closest('.part'); if (p && !e.target.closest('button')) rename(p.dataset.id); });
$('bTrace').onclick = e => { traceMode = !traceMode; e.currentTarget.classList.toggle('on', traceMode); if (!traceMode) trace = null; start = null; paint();
  if (traceMode) say('Trace ON: click a pin or wire. Turn Trace off to draw new wires.', 'warn'); };
$('bTheme').onclick = () => { const h = document.documentElement; h.dataset.theme = h.dataset.theme === 'dark' ? 'light' : 'dark'; };
document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => add(b.dataset.add));
// library: category chips, search (id, description or pin name), mini DIP icons
let libCat = 'All';
const mini = d => { const n = d.pinCount / 2; let t = '';
  for (let i = 0; i < n; i++) { const y = 4 + i * (20 / (n - 1)); t += `<line x1="0" x2="6" y1="${y}" y2="${y}"/><line x1="28" x2="34" y1="${y}" y2="${y}"/>`; }
  return `<svg class="mini" viewBox="0 0 34 28" width="34" height="28"><rect x="6" y="1" width="22" height="26" rx="2"/><circle cx="17" cy="2" r="3"/>${t}</svg>`; };
function lib() {
  const q = $('search').value.toLowerCase(), all = ICLib.LIB, cats = ['All', ...new Set(all.map(d => d.cat))];
  $('chips').innerHTML = cats.map(c => `<button class="chip${c === libCat ? ' on' : ''}" data-cat="${c}">${c === 'Logic Gates' ? 'Gates' : c}</button>`).join('');
  const list = all.filter(d => (libCat === 'All' || d.cat === libCat) && (d.id + ' ' + d.desc + ' ' + d.cat + ' ' + Object.values(d.names).join(' ')).toLowerCase().includes(q));
  $('lib').innerHTML = `<div class="hint">${list.length} of ${all.length} ICs</div>` + (list.map(d =>
    `<div class="lib-item" data-ic="${d.id}">${mini(d)}<div><b>${d.id}</b> <span class="tag">${d.pinCount}-pin</span>`
    + `<span class="tag ${d.verified ? 'ok' : 'bad'}">${d.verified ? 'checked' : 'UNVERIFIED'}</span><small>${d.desc}</small></div></div>`).join('')
    || '<p class="hint">No IC matches.</p>')
    + '<p class="hint">Other ICs (74147, 7483, 7447 …) are not implemented yet.</p>';
  document.querySelectorAll('[data-ic]').forEach(e => e.onclick = () => add('IC', e.dataset.ic));
  document.querySelectorAll('[data-cat]').forEach(e => e.onclick = () => { libCat = e.dataset.cat; lib(); });
}
$('search').oninput = lib; lib();
// (examples replaced by guided experiments below)
function loadExp(id) { const e = Experiments.find(x => x.id === id); if (!e) return; snap(); load(e.build()); say('Loaded experiment: ' + e.title, 'ok'); }
function showExp(id) { const e = Experiments.find(x => x.id === id);
  $('expBody').innerHTML = `<h4>${e.title}</h4><p>${e.goal}</p><ol>${e.steps.map(x => `<li>${x}</li>`).join('')}</ol><p class="hint"><b>Expected:</b> ${e.expect}</p><button class="on" id="expLoad">Load this circuit</button>`;
  $('expLoad').onclick = () => { $('expdlg').close(); loadExp(id); };
  document.querySelectorAll('#expList button').forEach(b => b.classList.toggle('on', b.dataset.e === id)); }
$('expList').innerHTML = Experiments.map(e => `<button data-e="${e.id}">${e.title}</button>`).join('');
$('expList').onclick = ev => { const b = ev.target.closest('[data-e]'); if (b) showExp(b.dataset.e); };
$('bExp').onclick = () => $('expdlg').showModal(); $('expClose').onclick = () => $('expdlg').close(); $('icClose').onclick = () => $('icdlg').close();
// rotate
function rotate() { const o = sel && C.ics.find(i => i.id === sel); if (!o) { say('Select an IC to rotate (R).', 'warn'); return; }
  snap(); o.rot = o.rot === 180 ? 0 : 180; const el = document.querySelector(`.part[data-id="${o.id}"]`); if (el) el.style.transform = o.rot ? 'rotate(180deg)' : ''; drawWires(); }
$('bRotate').onclick = rotate;
// logic analyzer
function shortName(key) { const [id, pin] = key.split('.'), ic = C.ics.find(i => i.id === id), o = allObjs().find(x => x.id === id);
  return ic ? (ic.label || id) + '.' + ICLib.get(ic.type).names[pin] : (o && o.label) || id; }
function isDriver(k) { const [id, pin] = k.split('.'), ic = C.ics.find(i => i.id === id); return ic ? ICLib.get(ic.type).dir[pin] === 'out' : C.sources.some(s => s.id === id); }
function addProbe(key) { if (C.probes.length >= 8) { say('Maximum 8 probes.', 'warn'); return; }
  if (C.probes.some(p => Wiring.net(C, p.key).has(key))) { say('That net is already probed.', 'warn'); return; }
  C.probes.push({ key }); samples = []; $('analyzer').hidden = false; run(); drawAnalyzer(); }
function onStep(r) { sample(); if (window.UIHook) window.UIHook(C, r, sim); }
function sample() { samples.push(C.probes.map(p => netVal(p.key))); if (samples.length > 400) samples.shift(); drawAnalyzer(); }
function drawAnalyzer() {
  const box = $('analyzer'); if (box.hidden) return; const P = C.probes, cv = $('wave'), W = Math.max(320, box.clientWidth - 16), rowH = 30, H = Math.max(50, P.length * rowH + 12);
  $('probeChips').innerHTML = P.map((p, i) => `<button class="chip" data-rp="${i}" title="Remove probe">${shortName(p.key)} ✕</button>`).join('') || '<span class="hint">Shift+click a pin, or trace a net and press “+ Probe”.</span>';
  document.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => { const k = +b.dataset.rp; C.probes.splice(k, 1); samples = samples.map(r => r.filter((_, j) => j !== k)); drawAnalyzer(); });
  cv.width = W; cv.height = H; const g = cv.getContext('2d'); if (!g) return; const cs = getComputedStyle(document.documentElement), col = k => cs.getPropertyValue(k).trim();
  const L = 130, N = Math.min(samples.length, 160), st = (W - L - 8) / Math.max(N, 40), S = samples.slice(-N); g.font = '12px sans-serif'; g.textBaseline = 'middle';
  P.forEach((p, r) => { const top = r * rowH + 6, hi = top + 4, lo = top + rowH - 8;
    g.fillStyle = col('--tx'); g.textAlign = 'left'; g.fillText(shortName(p.key), 4, top + rowH / 2 - 3);
    g.strokeStyle = col('--ln'); g.lineWidth = 1; g.beginPath(); g.moveTo(L, top + rowH - 2); g.lineTo(W - 4, top + rowH - 2); g.stroke();
    let prev = null; S.forEach((row, i) => { const v = row[r], x = L + i * st, y = v === 1 ? hi : v === 0 ? lo : (hi + lo) / 2;
      g.strokeStyle = v === 1 || v === 0 ? col('--hi') : col('--x'); g.lineWidth = 2; g.setLineDash(v === 1 || v === 0 ? [] : [3, 3]); g.beginPath();
      if (prev !== null && prev !== y) { g.moveTo(x, prev); g.lineTo(x, y); } else g.moveTo(x, y); g.lineTo(x + st, y); g.stroke(); prev = y; }); g.setLineDash([]); });
}
$('bAnalyzer').onclick = () => { $('analyzer').hidden = !$('analyzer').hidden; drawAnalyzer(); };
$('bClearWave').onclick = () => { samples = []; drawAnalyzer(); };
$('bAddProbe').onclick = () => { if (!trace) { say('Trace a net first: press 🔍 Trace, then click a pin.', 'warn'); return; } addProbe([...trace].find(isDriver) || [...trace][0]); };
// large IC view
function icView(id) { const d = ICLib.get(id), n = d.pinCount, h = n / 2, H = 40 + h * 34, col = { in: '#8ea3b6', out: '#27c27a', vcc: '#ff7b72', gnd: '#5b8cff', nc: '#555' };
  let s = `<svg viewBox="0 0 420 ${H}" width="100%" style="max-width:420px;color:var(--tx)"><rect x="140" y="10" width="140" height="${H - 20}" rx="6" fill="#20262d" stroke="#6d7d8a" stroke-width="2"/><path d="M190 10 a20 20 0 0 0 40 0" fill="none" stroke="#6d7d8a" stroke-width="2"/><text x="210" y="${H / 2}" text-anchor="middle" fill="#cfd8de" font-size="16" font-weight="700">${d.id}</text>`;
  for (let i = 1; i <= h; i++) { const y = 30 + (i - 1) * 34, j = n + 1 - i;
    s += `<rect x="116" y="${y - 9}" width="24" height="18" rx="2" fill="${col[d.dir[i]]}"/><text x="128" y="${y + 4}" text-anchor="middle" font-size="11" fill="#111">${i}</text><text x="108" y="${y + 4}" text-anchor="end" font-size="12" fill="currentColor">${d.names[i]}</text>`
      + `<rect x="280" y="${y - 9}" width="24" height="18" rx="2" fill="${col[d.dir[j]]}"/><text x="292" y="${y + 4}" text-anchor="middle" font-size="11" fill="#111">${j}</text><text x="312" y="${y + 4}" font-size="12" fill="currentColor">${d.names[j]}</text>`; }
  $('icTitle').textContent = d.id + ' – ' + d.desc;
  $('icBody').innerHTML = s + '</svg><p class="hint">Colours: green output · grey input · red VCC · blue GND · dark NC. ' + (d.verified ? 'Pinout checked against my datasheet knowledge — verify before wiring real hardware.' : '<b>UNVERIFIED pinout.</b>') + '</p>' + ttHTML(d) + (d.note ? `<p class="hint">${d.note}</p>` : '');
  $('icdlg').showModal(); }
// PNG export (draws the DOM parts and wires onto a canvas)
function exportPNG() {
  const br = board.getBoundingClientRect(), S = 2; let x0 = 1e9, y0 = 1e9, x1 = 0, y1 = 0;
  const R = e => { const r = e.getBoundingClientRect(); return { x: (r.left - br.left) / zoom, y: (r.top - br.top) / zoom, w: r.width / zoom, h: r.height / zoom }; };
  document.querySelectorAll('.part').forEach(p => { const r = R(p); x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); });
  if (!x1) { say('Nothing to export yet.', 'warn'); return; }
  x0 = Math.max(0, x0 - 30); y0 = Math.max(0, y0 - 30); x1 += 30; y1 += 30;
  const cv = document.createElement('canvas'); cv.width = (x1 - x0) * S; cv.height = (y1 - y0) * S; const g = cv.getContext('2d'); g.scale(S, S); g.translate(-x0, -y0);
  g.fillStyle = getComputedStyle(board).backgroundColor; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  document.querySelectorAll('#parts .part, #parts .part *').forEach(e => { const cs = getComputedStyle(e), r = R(e), bg = cs.backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') { g.fillStyle = bg; g.beginPath(); const rad = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.h / 2, r.w / 2);
      if (g.roundRect) g.roundRect(r.x, r.y, r.w, r.h, rad); else g.rect(r.x, r.y, r.w, r.h); g.fill(); }
    if (e.classList.contains('pin') && (e.classList.contains('v1') || e.classList.contains('vx'))) { g.strokeStyle = e.classList.contains('v1') ? '#27c27a' : '#e0a030'; g.lineWidth = 2; g.strokeRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2); }
    const own = [...e.childNodes].filter(c => c.nodeType === 3).map(c => c.textContent.trim()).join(' ');
    if (own) { const mid = cs.textAlign === 'center' || e.tagName === 'BUTTON'; g.fillStyle = cs.color; g.font = `${cs.fontWeight} ${parseFloat(cs.fontSize)}px sans-serif`; g.textBaseline = 'middle';
      g.textAlign = mid ? 'center' : cs.textAlign === 'right' ? 'right' : 'left'; g.fillText(own, mid ? r.x + r.w / 2 : cs.textAlign === 'right' ? r.x + r.w : r.x, r.y + r.h / 2); } });
  g.lineCap = 'round'; g.lineJoin = 'round';
  const pal = palette(), rad = cssNum('--wire-radius', 7), ww = cssNum('--wire-width', 3.5), mode = rootEl.dataset.wiremode, cs0 = getComputedStyle(rootEl), tok = n => cs0.getPropertyValue(n).trim();
  C.wires.forEach((w, i) => { const pts = geom(w, i); if (!pts) return; const p = new Path2D(Wiring.path(pts, rad)), v = netVal(w[0]);
    g.strokeStyle = '#0a0f12'; g.lineWidth = ww + 3.5; g.stroke(p);
    g.strokeStyle = mode === 'single' ? tok('--wire-color') : mode === 'logic' ? tok(v === 1 ? '--logic-high' : v === 0 ? '--logic-low' : '--logic-undefined') : pal[i % pal.length]; g.lineWidth = ww; g.stroke(p); });
  cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'circuit.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); });
}
$('bPng').onclick = exportPNG;
addEventListener('appearance-change', () => { if (res) { drawWires(); drawAnalyzer(); } });
window.TrainerApp = { get circuit() { return C; }, get result() { return res; }, get sim() { return sim; }, netVal };
ensureLabels(); rebuild();
