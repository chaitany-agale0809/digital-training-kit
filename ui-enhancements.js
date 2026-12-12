/* ui-enhancements.js - dashboard, learning mode, live pin monitor and view toggles.
   Reads the running app through window.TrainerApp (set by app.js) and is refreshed through window.UIHook (called after every simulator step). */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), board = $('board'), app = () => window.TrainerApp;
  const openDlg = id => { const d = $(id); if (d && !d.open) d.showModal(); }, closeDlg = id => { const d = $(id); if (d && d.open) d.close(); };
  const monitorOpen = () => $('uiMonitor').classList.contains('is-open'), dashOpen = () => $('uiDashboard').open;
  const fmt = v => (v === 0 ? '0' : v === 1 ? '1' : 'X'), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let raf = 0;
  function counts() { const A = app(); if (!A) return null; const c = A.circuit;
    return { parts: c.ics.length + c.sources.length + c.leds.length + c.displays.length, wires: c.wires.length, outputs: c.leds.length + c.displays.length, power: c.power ? 'ON · 5.0 V' : 'OFF' }; }
  function pins() {
    const A = app(), sel = $('uiMonitorIC'), table = $('uiPinReadings'); if (!A) return;
    const ics = A.circuit.ics, prior = sel.value;
    sel.innerHTML = ics.map(i => `<option value="${esc(i.id)}">${esc(i.label || i.id)} · ${esc(i.type)}</option>`).join(''); if (ics.some(i => i.id === prior)) sel.value = prior;
    const ic = ics.find(i => i.id === sel.value) || ics[0];
    if (!ic) { table.innerHTML = '<p class="ui-monitor-foot">Place an IC to inspect its pins.</p>'; return; }
    const d = ICLib.get(ic.type); let rows = '';
    for (let p = 1; p <= d.pinCount; p++) { const v = d.dir[p] === 'nc' ? 2 : A.netVal(ic.id + '.' + p), c = v === 1 ? 'v1' : v === 0 ? 'v0' : 'vx';
      rows += `<tr><td>${p}</td><td>${esc(d.names[p] || 'NC')}</td><td class="ui-pin-value ${c}">${fmt(v)}</td></tr>`; }
    table.innerHTML = `<table class="ui-pin-table"><thead><tr><th>PIN</th><th>SIGNAL</th><th>STATE</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  function monitor() { const k = counts(), A = app(); if (!k) return; $('uiMonParts').textContent = k.parts; $('uiMonWires').textContent = k.wires; $('uiMonPower').textContent = A.circuit.power ? 'ON' : 'OFF';
    const e = A.result.errors.length, w = new Set(A.result.warnings).size;
    $('uiMonitorMessage').textContent = e ? `${e} circuit error(s) detected` : w ? `${w} warning(s): see the Status panel` : 'Simulation updated · no reported wiring problems'; pins(); }
  function dash() { const k = counts(), A = app(); if (!k) return;
    [['uiStatParts', k.parts], ['uiStatWires', k.wires], ['uiStatOutputs', k.outputs], ['uiStatPower', k.power]].forEach(([id, v]) => { $(id).textContent = v; });
    const r = A.result, ws = [...new Set(r.warnings)], items = [...r.errors.map(t => `<li class="bad">✖ ${esc(t)}</li>`), ...ws.slice(0, 6).map(t => `<li class="warn">⚠ ${esc(t)}</li>`)];
    if (ws.length > 6) items.push(`<li class="warn">… and ${ws.length - 6} more warning(s)</li>`);
    $('uiHealth').innerHTML = items.join('') || '<li class="good">✔ No wiring problems detected</li>'; }
  const refresh = () => { raf = 0; if (monitorOpen()) monitor(); if (dashOpen()) dash(); };
  window.UIHook = () => { if (!raf && (monitorOpen() || dashOpen())) raf = requestAnimationFrame(refresh); };
  // ---- learning mode: one card per guided experiment, with saved progress
  const LKEY = 'trainerkit.lessons'; let done = {}; try { done = JSON.parse(localStorage.getItem(LKEY) || '{}'); } catch (e) { }
  function learning() {
    const E = window.Experiments || [], box = $('uiLessonGrid'); if (!box) return; const n = E.filter(e => done[e.id]).length;
    $('uiProgress').textContent = `${n} of ${E.length} experiments completed`; $('uiProgressBar').style.width = E.length ? (100 * n / E.length) + '%' : '0';
    box.innerHTML = (E.ORDER || []).map(cat => { const L = E.filter(e => e.cat === cat); if (!L.length) return '';
      return `<h3 class="ui-lesson-cat">${esc(cat)}</h3><div class="ui-learning-grid">${L.map(e => `<article class="ui-lesson"><h3>${esc(e.title)}</h3><p>${esc(e.goal)}</p>`
        + `<ol>${e.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol><p class="ui-expect"><b>Expected:</b> ${esc(e.expect)}</p>`
        + `<div class="ui-lesson-actions"><button data-load-example="${esc(e.id)}">Load circuit</button><label class="ui-done"><input type="checkbox" data-done="${esc(e.id)}"${done[e.id] ? ' checked' : ''}> Done</label></div></article>`).join('')}</div>`; }).join('');
  }
  $('uiLessonGrid')?.addEventListener('click', e => { const b = e.target.closest('[data-load-example]'); if (!b) return; window.loadExp && window.loadExp(b.dataset.loadExample); closeDlg('uiLearning'); });
  $('uiLessonGrid')?.addEventListener('change', e => { const c = e.target.closest('[data-done]'); if (!c) return; done[c.dataset.done] = c.checked; if (!c.checked) delete done[c.dataset.done];
    try { localStorage.setItem(LKEY, JSON.stringify(done)); } catch (x) { } learning(); });
  $('openLearning')?.addEventListener('click', () => { learning(); openDlg('uiLearning'); });
  $('openDashboard')?.addEventListener('click', () => { dash(); openDlg('uiDashboard'); });
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeDlg(b.dataset.close)));
  const click = (id, target, close) => $(id)?.addEventListener('click', () => { $(target)?.click(); if (close) closeDlg(close); });
  click('uiDashNew', 'bNew', 'uiDashboard'); click('uiDashSave', 'bSave'); click('uiDashExperiments', 'bExp', 'uiDashboard'); click('uiDashAnalyzer', 'bAnalyzer', 'uiDashboard');
  // ---- view toggles (remembered)
  const VKEY = 'trainerkit.view'; let view = { grid: true, focus: false, motion: true }; try { Object.assign(view, JSON.parse(localStorage.getItem(VKEY) || '{}')); } catch (e) { }
  function applyView() { board.classList.toggle('ui-grid-hidden', !view.grid); document.body.classList.toggle('ui-focus-mode', view.focus); document.body.classList.toggle('ui-no-motion', !view.motion);
    $('uiGridToggle')?.classList.toggle('on', view.grid); $('uiFocusToggle')?.classList.toggle('on', view.focus); $('uiMotionToggle')?.classList.toggle('on', view.motion);
    $('uiMonitorToggle')?.classList.toggle('on', monitorOpen()); try { localStorage.setItem(VKEY, JSON.stringify(view)); } catch (e) { } }
  $('uiGridToggle')?.addEventListener('click', () => { view.grid = !view.grid; applyView(); });
  $('uiFocusToggle')?.addEventListener('click', () => { view.focus = !view.focus; applyView(); });
  $('uiMotionToggle')?.addEventListener('click', () => { view.motion = !view.motion; applyView(); });
  $('uiMonitorToggle')?.addEventListener('click', () => { $('uiMonitor').classList.toggle('is-open'); applyView(); if (monitorOpen()) monitor(); });
  $('uiMonitorClose')?.addEventListener('click', () => { $('uiMonitor').classList.remove('is-open'); applyView(); });
  $('uiMonitorIC')?.addEventListener('change', pins);
  applyView();
})();
