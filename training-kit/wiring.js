/* wiring.js - pin geometry, wire paths, validation, net lookup. */
(function (root) {
  const Wiring = {
    center(key, board, zoom) {
      const e = board.querySelector('.pin[data-key="' + key + '"]'); if (!e) return null;
      const r = e.getBoundingClientRect(), b = board.getBoundingClientRect();
      return { x: (r.left + r.width / 2 - b.left) / zoom, y: (r.top + r.height / 2 - b.top) / zoom };
    },
    // which way a wire leaves a pin: -1 = left, +1 = right
    dir(key, board) {
      const e = board.querySelector('.pin[data-key="' + key + '"]'); if (!e) return 1; const part = e.closest('.part');
      if (part && part.classList.contains('ic')) { const r = e.getBoundingClientRect(), pr = part.getBoundingClientRect();
        return r.left + r.width / 2 < pr.left + pr.width / 2 ? -1 : 1; }
      return (e.closest('.led') || e.closest('.seg')) ? -1 : 1;
    },
    // right-angled route as a list of points; lane spreads parallel wires apart
    route(a, b, da, db, lane, off = 0) {
      let axis = 'x';
      const S = 14, p1 = { x: a.x + da * S, y: a.y }, p4 = { x: b.x + db * S, y: b.y }; let mid;
      if (da === db) { const mx = (da > 0 ? Math.max(p1.x, p4.x) + 10 + lane : Math.min(p1.x, p4.x) - 10 - lane) + off;
        mid = [{ x: mx, y: p1.y }, { x: mx, y: p4.y }]; }
      else if (da * (p4.x - p1.x) > 0) { const mx = (p1.x + p4.x) / 2 + lane + off; mid = [{ x: mx, y: p1.y }, { x: mx, y: p4.y }]; }
      else { const my = (p1.y + p4.y) / 2 + lane + off; axis = 'y'; mid = [{ x: p1.x, y: my }, { x: p4.x, y: my }]; }
      const pts = [a, p1, ...mid, p4, b], out = [];
      pts.forEach(q => { const l = out[out.length - 1]; if (!l || Math.abs(l.x - q.x) > .1 || Math.abs(l.y - q.y) > .1) out.push(q); });
      out.axis = axis; return out;
    },
    // SVG path through points with rounded corners
    path(pts, r = 7) {
      let d = `M${pts[0].x},${pts[0].y}`;
      for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], a = pts[i - 1], b = pts[i + 1];
        const l1 = Math.hypot(p.x - a.x, p.y - a.y), l2 = Math.hypot(b.x - p.x, b.y - p.y), rr = Math.min(r, l1 / 2, l2 / 2);
        if (rr < .5) { d += ` L${p.x},${p.y}`; continue; }
        d += ` L${p.x - (p.x - a.x) / l1 * rr},${p.y - (p.y - a.y) / l1 * rr} Q${p.x},${p.y} ${p.x + (b.x - p.x) / l2 * rr},${p.y + (b.y - p.y) / l2 * rr}`; }
      const e = pts[pts.length - 1]; return d + ` L${e.x},${e.y}`;
    },
    validate(C, a, b) {
      if (a === b) return 'Cannot connect a pin to itself.';
      if (C.wires.some(w => (w[0] === a && w[1] === b) || (w[0] === b && w[1] === a))) return 'That wire already exists.';
      return null;
    },
    // all pin keys electrically connected to `key`
    net(C, key) {
      const seen = new Set([key]), q = [key];
      while (q.length) { const k = q.pop();
        C.wires.forEach(([a, b]) => { const o = a === k ? b : b === k ? a : null; if (o && !seen.has(o)) { seen.add(o); q.push(o); } }); }
      return seen;
    }
  };
  root.Wiring = Wiring;
})(window);
