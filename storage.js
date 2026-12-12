/* storage.js - localStorage save/load, JSON import/export and circuit validation. */
(function (root) {
  const K = 'trainerkit.circuit.v1';
  const Store = {
    save(C) { try { localStorage.setItem(K, JSON.stringify(C)); return true; } catch (e) { return false; } },
    load() { try { const s = localStorage.getItem(K); return s ? Store.check(JSON.parse(s)) : null; } catch (e) { return null; } },
    exportJSON(C) { const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(C, null, 2)], { type: 'application/json' }));
      a.download = 'circuit.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); },
    importFile(file, cb) { const r = new FileReader();
      r.onerror = () => cb('The file could not be read.');
      r.onload = () => { try { cb(null, Store.check(JSON.parse(r.result))); } catch (e) { cb(e.message); } }; r.readAsText(file); },
    // Validates a circuit object. Throws for unusable files; silently repairs small problems and reports c._dropped (number of invalid wires removed).
    check(c) {
      if (!c || typeof c !== 'object' || Array.isArray(c)) throw new Error('Invalid circuit file.');
      ['ics', 'sources', 'leds', 'wires'].forEach(k => { if (!Array.isArray(c[k])) throw new Error('Invalid circuit file: missing ' + k); });
      c.displays = Array.isArray(c.displays) ? c.displays : []; c.probes = Array.isArray(c.probes) ? c.probes : [];
      const ids = new Map(), parts = [...c.ics, ...c.sources, ...c.leds, ...c.displays];
      parts.forEach(o => { if (!o || typeof o.id !== 'string' || !o.id || o.id.includes('.')) throw new Error('Invalid circuit file: a part has no valid id.');
        if (ids.has(o.id)) throw new Error('Invalid circuit file: duplicate part id ' + o.id);
        ids.set(o.id, o); o.x = Number.isFinite(o.x) ? o.x : 0; o.y = Number.isFinite(o.y) ? o.y : 0; });
      c.ics.forEach(i => { if (!ICLib.get(i.type)) throw new Error('Unknown IC type: ' + i.type); });
      c.sources.forEach(s => { if (!['SW', 'CLK', 'VCC', 'GND'].includes(s.kind)) throw new Error('Unknown source type: ' + s.kind); });
      const pinOk = k => { if (typeof k !== 'string') return false; const [id, pin] = k.split('.'), o = ids.get(id); if (!o || pin === undefined) return false;
        if (o.type) { const n = +pin, d = ICLib.get(o.type); return Number.isInteger(n) && n >= 1 && n <= d.pinCount; }
        if (c.sources.includes(o)) return pin === 'OUT'; if (c.leds.includes(o)) return pin === 'IN'; return /^[a-g]$/.test(pin); };
      const before = c.wires.length;
      c.wires = c.wires.filter(w => Array.isArray(w) && w.length >= 2 && pinOk(w[0]) && pinOk(w[1]) && w[0] !== w[1]);
      c._dropped = before - c.wires.length;
      c.probes = c.probes.filter(p => p && pinOk(p.key));
      c.power = c.power !== false; c.powerUp = c.powerUp === 'undefined' ? 'undefined' : 'zero'; return c;
    }
  };
  root.Store = Store; if (typeof module !== 'undefined') module.exports = Store;
})(typeof window !== 'undefined' ? window : globalThis);
