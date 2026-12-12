/* components.js - DOM builders for ICs and trainer parts. Pin buttons carry data-key. */
(function (root) {
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  const pin = (key, label, cls, title) => { const b = el('button', 'pin ' + cls, label); b.dataset.key = key; b.title = title || key; return b; };
  const base = (o, cls, title) => { const d = el('div', 'part ' + cls); d.dataset.id = o.id;
    d.style.left = o.x + 'px'; d.style.top = o.y + 'px'; d.append(el('div', 'ptitle', title)); return d; };
  const Comp = {
    title(o) { if (o.type) { const d = ICLib.get(o.type); return d.id + (d.verified ? '' : ' (UNVERIFIED)') + ' · ' + (o.label || o.id); } return o.label || o.id; },
    ic(ic, def) {
      const d = base(ic, 'ic', Comp.title(ic)); if (ic.rot) d.style.transform = 'rotate(180deg)';
      const body = el('div', 'dip'), L = el('div', 'col l'), R = el('div', 'col r'), n = def.pinCount;
      for (let a = 1; a <= n / 2; a++) { const b = n + 1 - a;
        const l = el('div', 'row'), r = el('div', 'row');
        l.append(pin(ic.id + '.' + a, a, 'p-' + def.dir[a], a + ': ' + def.names[a]), el('span', 'nm', def.names[a]));
        r.append(el('span', 'nm', def.names[b]), pin(ic.id + '.' + b, b, 'p-' + def.dir[b], b + ': ' + def.names[b]));
        L.append(l); R.append(r); }
      body.append(L, R); d.append(body); return d;
    },
    source(s) {
      const d = base(s, 'src', Comp.title(s));
      if (s.kind === 'SW') { const b = el('button', 'tg', s.value ? 'HIGH' : 'LOW'); b.dataset.act = 'toggle'; d.append(b); }
      if (s.kind === 'CLK') {
        const p = el('button', '', 'Pulse'); p.dataset.act = 'pulse';
        const a = el('button', '', s.auto ? 'Auto 1Hz: on' : 'Auto 1Hz: off'); a.dataset.act = 'auto'; d.append(p, a); }
      d.append(pin(s.id + '.OUT', s.kind === 'VCC' ? '+5V' : s.kind === 'GND' ? 'GND' : 'OUT', 'p-out')); return d;
    },
    display(d) {
      const p = base(d, 'seg', Comp.title(d)), row = el('div', 'segrow'), pins = el('div', 'segpins'), g = el('div', 'sevenseg');
      'abcdefg'.split('').forEach(s => { const r = el('div', 'row'); r.append(pin(d.id + '.' + s, s, 'p-in', 'segment ' + s)); pins.append(r);
        const e = el('div', 'sg ' + s); e.dataset.seg = d.id + '.' + s; g.append(e); });
      row.append(pins, g); const b = el('button', '', d.ca ? 'Common anode' : 'Common cathode'); b.dataset.act = 'ca'; p.append(row, b); return p;
    },
    led(l) {
      const d = base(l, 'led', Comp.title(l)); const lamp = el('div', 'lamp'); lamp.dataset.led = l.id;
      d.append(lamp, pin(l.id + '.IN', 'IN', 'p-in')); return d;
    }
  };
  root.Comp = Comp;
})(window);
