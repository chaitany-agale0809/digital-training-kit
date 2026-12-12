/* simulator.js - net-based logic simulator.
   circuit = { power:true, ics:[{id,type}], sources:[{id,kind:'SW'|'CLK'|'VCC'|'GND',value}],
               leds:[{id}], wires:[[pinA,pinB]] }
   Pin keys: IC "u1.14" (physical pin number), source "sw1.OUT", LED "led1.IN". */
(function (root) {
  const { X, LIB } = root.ICLib || require('./ic-library.js');
  const def = t => LIB.find(i => i.id === t);

  class Simulator {
    constructor(c) {
      this.c = c; this.state = {}; this.out = {};
      c.ics.forEach(ic => { const d = def(ic.type); this.state[ic.id] = d.init ? d.init(c.powerUp === 'zero') : {}; });
    }
    _nets() {
      const par = {}, f = a => (par[a] === undefined ? (par[a] = a) : par[a] === a ? a : (par[a] = f(par[a])));
      this.c.wires.forEach(([a, b]) => { par[f(a)] = f(b); });
      return f;
    }
    step() {
      const c = this.c, find = this._nets(), errors = [], warnings = [];
      const nm = o => o.label || o.id, lab = pin => { const [id, p] = pin.split('.'), o = [...c.ics, ...c.sources, ...c.leds, ...(c.displays || [])].find(x => x.id === id); return (o && o.label || id) + '.' + p; };
      const key = p => find(p);
      const drivers = {}; // net -> [{pin, kind}]
      const add = (pin, kind) => (drivers[key(pin)] = drivers[key(pin)] || []).push({ pin, kind });
      c.sources.forEach(s => add(s.id + '.OUT', s.kind === 'VCC' || s.kind === 'GND' ? 'supply' : 'signal'));
      c.ics.forEach(ic => { const d = def(ic.type);
        for (let p = 1; p <= d.pinCount; p++) if (d.dir[p] === 'out') add(ic.id + '.' + p, 'ic'); });

      const srcVal = s => s.kind === 'VCC' ? (c.power ? 1 : X) : s.kind === 'GND' ? 0 : (s.value ? 1 : 0);
      const netOf = {}; // pin -> net helper
      const supplyNet = kind => { const set = new Set();
        c.sources.filter(s => s.kind === kind).forEach(s => set.add(key(s.id + '.OUT'))); return set; };
      const vccNets = supplyNet('VCC'), gndNets = supplyNet('GND');
      vccNets.forEach(n => { if (gndNets.has(n)) errors.push('Short circuit: VCC connected to GND'); });

      const powered = {};
      c.ics.forEach(ic => { const d = def(ic.type);
        const v = vccNets.has(key(ic.id + '.' + d.vcc)), g = gndNets.has(key(ic.id + '.' + d.gnd));
        powered[ic.id] = c.power && v && g;
        if (!v) warnings.push(`${nm(ic)} (${ic.type}): VCC pin ${d.vcc} not connected to VCC`);
        if (!g) warnings.push(`${nm(ic)} (${ic.type}): GND pin ${d.gnd} not connected to GND`);
        if (v && g && !c.power) warnings.push('Power is OFF'); });

      // net value from drivers
      const netValue = (net, report) => {
        const ds = drivers[net] || [];
        if (!ds.length) return X;
        const vals = ds.map(dr => {
          const [id] = dr.pin.split('.');
          const s = c.sources.find(s => s.id === id);
          return s ? srcVal(s) : (this.out[dr.pin] === undefined ? X : this.out[dr.pin]);
        });
        const sig = ds.filter(d => d.kind !== 'supply');
        if (sig.length > 1 && report) {
          if (new Set(vals).size > 1) errors.push('Output contention (multiple drivers): ' + ds.map(d => lab(d.pin)).join(', '));
          else warnings.push('Multiple drivers on one net: ' + ds.map(d => lab(d.pin)).join(', '));
        }
        return new Set(vals).size === 1 ? vals[0] : X;
      };
      const readFor = ic => p => {
        const pin = ic.id + '.' + p, v = netValue(key(pin), false);
        return v;
      };
      const settle = () => {
        for (let it = 0; it < 100; it++) {
          let changed = false;
          c.ics.forEach(ic => { const d = def(ic.type);
            const o = powered[ic.id] ? d.eval(readFor(ic), this.state[ic.id]) : {};
            for (let p = 1; p <= d.pinCount; p++) if (d.dir[p] === 'out') {
              const k = ic.id + '.' + p, nv = powered[ic.id] ? (o[p] === undefined ? X : o[p]) : X;
              if (this.out[k] !== nv) { this.out[k] = nv; changed = true; } } });
          if (!changed) return true;
        }
        return false;
      };
      let ok = settle(), fired = true, rounds = 0;
      while (fired && ok && rounds++ < 20) { fired = false;
        c.ics.forEach(ic => { const d = def(ic.type); if (d.clock && powered[ic.id] && d.clock(readFor(ic), this.state[ic.id])) fired = true; });
        ok = settle() && ok; }
      if (fired) ok = false;
      if (!ok) errors.push('Oscillation: circuit did not settle (unstable feedback loop)');

      c.ics.forEach(ic => { const d = def(ic.type);
        if (d.kind === 'seq' && powered[ic.id] && Object.keys(this.out).some(k => k.startsWith(ic.id + '.') && this.out[k] === X))
          warnings.push(`${nm(ic)} (${ic.type}): outputs undefined - reset, preset or load it first (or set Power-up: all 0)`); });
      // floating inputs (only pins that are wired or on powered ICs)
      c.ics.forEach(ic => { const d = def(ic.type);
        for (let p = 1; p <= d.pinCount; p++) if (d.dir[p] === 'in' && !(drivers[key(ic.id + '.' + p)] || []).length && powered[ic.id])
          warnings.push(`Floating input: ${nm(ic)} pin ${p} (${d.names[p]})`); });
      Object.keys(drivers).forEach(n => netValue(n, true));

      const leds = {};
      c.leds.forEach(l => { leds[l.id] = netValue(key(l.id + '.IN'), false); });
      const segs = {};
      (c.displays || []).forEach(d => { segs[d.id] = {}; 'abcdefg'.split('').forEach(sg => { segs[d.id][sg] = netValue(key(d.id + '.' + sg), false); }); });
      const result = { leds, segs, errors, warnings, powered, ok };
      if (this.onStep) this.onStep(result);
      return result;
    }
    setSource(id, value) { this.c.sources.find(s => s.id === id).value = value; return this.step(); }
    pulse(id) { this.setSource(id, 1); return this.setSource(id, 0); }
  }
  root.Simulator = Simulator;
  if (typeof module !== 'undefined') module.exports = Simulator;
})(typeof window !== 'undefined' ? window : globalThis);
