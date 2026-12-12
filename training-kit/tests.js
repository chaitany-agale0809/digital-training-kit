/* tests.js - run in browser (tests.html) or `node tests.js` */
const R = typeof require !== 'undefined' && typeof window === 'undefined';
if (R) { require('./ic-library.js'); require('./simulator.js'); require('./experiments.js'); require('./storage.js'); }
const { LIB, X } = ICLib; let pass = 0, fail = 0; const log = [];
const t = (n, c) => { c ? pass++ : (fail++, log.push('FAIL: ' + n)); };
const ref = { and: (a, b = 1, c = 1) => a & b & c, or: (a, b = 0) => a | b, xor: (a, b) => a ^ b };
const fn = { xnor: v => +!(v[0] ^ v[1]), nand: (v) => +!v.every(Boolean), nor: v => +!v.some(Boolean), and: v => +v.every(Boolean),
  or: v => +v.some(Boolean), xor: v => v[0] ^ v[1], not: v => +!v[0] };

function build(d, wiresIn) {
  const sources = [{ id: 'vcc', kind: 'VCC' }, { id: 'gnd', kind: 'GND' }];
  const wires = [['vcc.OUT', 'u1.' + d.vcc], ['gnd.OUT', 'u1.' + d.gnd]], leds = [];
  return { power: true, ics: [{ id: 'u1', type: d.id }], sources, leds, wires };
}
// every gate IC, every group, every input combination, via switches and LED
LIB.filter(d => d.kind === 'comb').forEach(d => d.groups.forEach(([ins, out], gi) => {
  const c = build(d);
  ins.forEach((p, i) => { c.sources.push({ id: 'sw' + i, kind: 'SW', value: 0 }); c.wires.push(['sw' + i + '.OUT', 'u1.' + p]); });
  c.leds.push({ id: 'led' }); c.wires.push(['u1.' + out, 'led.IN']);
  const s = new Simulator(c);
  for (let m = 0; m < (1 << ins.length); m++) {
    const v = ins.map((_, i) => (m >> i) & 1); let r;
    v.forEach((x, i) => { r = s.setSource('sw' + i, x); });
    r = s.step();
    t(`${d.id} g${gi + 1} ${v}`, r.leds.led === fn[d.op](v) && !r.errors.length);
  }
}));
// pinout sanity: every IC has VCC/GND on declared pins, names for all pins
LIB.forEach(d => { t(d.id + ' vcc', d.dir[d.vcc] === 'vcc' && d.names[d.vcc] === 'VCC');
  t(d.id + ' gnd', d.dir[d.gnd] === 'gnd'); for (let p = 1; p <= d.pinCount; p++) t(d.id + ' pin' + p, !!d.names[p]); });

// power errors
{ const d = LIB[3], c = build(d); c.wires = [['gnd.OUT', 'u1.7']];
  c.sources.push({ id: 'a', kind: 'SW', value: 1 }, { id: 'b', kind: 'SW', value: 1 });
  c.wires.push(['a.OUT', 'u1.1'], ['b.OUT', 'u1.2'], ['u1.3', 'led.IN']); c.leds.push({ id: 'led' });
  let r = new Simulator(c).step(); t('no VCC -> output undefined', r.leds.led === X && r.warnings.some(w => /VCC pin/.test(w)));
  const c2 = build(d); c2.power = false; c2.wires.push(['u1.3', 'led.IN']); c2.leds.push({ id: 'led' });
  r = new Simulator(c2).step(); t('power off -> undefined', r.leds.led === X && !r.powered.u1); }
// short circuit, contention, floating, oscillation
{ const c = build(LIB[0]); c.wires.push(['vcc.OUT', 'gnd.OUT']); t('VCC-GND short', new Simulator(c).step().errors.some(e => /Short/.test(e))); }
{ const c = build(LIB[0]); c.sources.push({ id: 'a', kind: 'SW', value: 1 }); c.wires.push(['a.OUT', 'u1.3'], ['gnd.OUT', 'u1.3']);
  t('multiple drivers: switch vs gate output', new Simulator(c).step().errors.some(e => /contention/.test(e))); }
{ const c = build(LIB[0]); t('floating inputs flagged', new Simulator(c).step().warnings.some(w => /Floating/.test(w))); }
{ const c = build(LIB[0]); c.sources.push({ id: 'en', kind: 'SW', value: 0 }); c.wires.push(['en.OUT', 'u1.1'], ['u1.3', 'u1.2']);
  const s = new Simulator(c); let r = s.step(); t('NAND feedback with enable low is stable (Y=1)', !r.errors.length && s.out['u1.3'] === 1);
  r = s.setSource('en', 1); t('NAND self-feedback oscillation detected', r.errors.some(e => /Oscillation/.test(e))); }
// 7474: undefined until preset/clear, edge triggering, D hold, preset/clear priority
{ const d = LIB.find(x => x.id === '7474'), c = build(d);
  c.sources.push({ id: 'd', kind: 'SW', value: 0 }, { id: 'clk', kind: 'CLK', value: 0 }, { id: 'clr', kind: 'SW', value: 1 }, { id: 'pre', kind: 'SW', value: 1 });
  c.leds.push({ id: 'q' }, { id: 'qn' });
  c.wires.push(['d.OUT', 'u1.2'], ['clk.OUT', 'u1.3'], ['clr.OUT', 'u1.1'], ['pre.OUT', 'u1.4'], ['u1.5', 'q.IN'], ['u1.6', 'qn.IN']);
  const s = new Simulator(c); let r = s.step(); t('7474 Q undefined at power-up', r.leds.q === X);
  s.setSource('clr', 0); r = s.setSource('clr', 1); t('7474 async clear', r.leds.q === 0 && r.leds.qn === 1);
  s.setSource('d', 1); r = s.step(); t('7474 D change alone does not change Q', r.leds.q === 0);
  r = s.pulse('clk'); t('7474 rising edge loads D=1', r.leds.q === 1 && r.leds.qn === 0);
  s.setSource('d', 0); r = s.step(); t('7474 holds Q', r.leds.q === 1);
  r = s.pulse('clk'); t('7474 loads D=0', r.leds.q === 0);
  s.setSource('pre', 0); r = s.setSource('pre', 1); t('7474 async preset', r.leds.q === 1); }
// toggle (T) wiring: QN->D gives divide-by-2
{ const d = LIB.find(x => x.id === '7474'), c = build(d);
  c.sources.push({ id: 'clk', kind: 'CLK', value: 0 }, { id: 'clr', kind: 'SW', value: 1 }, { id: 'pre', kind: 'SW', value: 1 });
  c.leds.push({ id: 'q' }); c.wires.push(['u1.6', 'u1.2'], ['clk.OUT', 'u1.3'], ['clr.OUT', 'u1.1'], ['pre.OUT', 'u1.4'], ['u1.5', 'q.IN']);
  const s = new Simulator(c); s.setSource('clr', 0); s.setSource('clr', 1);
  const seq = []; for (let i = 0; i < 4; i++) seq.push(s.pulse('clk').leds.q); t('7474 toggles /2: ' + seq, seq.join() === '1,0,1,0'); }

// ---- rig helper for multi-pin ICs
function rig(type, ins, outs) { const d = ICLib.get(type);
  const c = { power: true, ics: [{ id: 'u1', type }], sources: [{ id: 'vcc', kind: 'VCC' }, { id: 'gnd', kind: 'GND' }], leds: [],
    wires: [['vcc.OUT', 'u1.' + d.vcc], ['gnd.OUT', 'u1.' + d.gnd]] };
  ins.forEach(p => { c.sources.push({ id: 'i' + p, kind: 'SW', value: 0 }); c.wires.push(['i' + p + '.OUT', 'u1.' + p]); });
  outs.forEach(p => { c.leds.push({ id: 'o' + p }); c.wires.push(['u1.' + p, 'o' + p + '.IN']); });
  const s = new Simulator(c); s.in = (p, v) => s.setSource('i' + p, v); s.rd = () => { const r = s.step(); return outs.map(p => r.leds['o' + p]); };
  s.val = () => s.rd().reduce((a, x, i) => a + (x << i), 0); return s; }
function exhaustive(name, type, ins, outs, model) { const s = rig(type, ins, outs); let ok = true;
  for (let m = 0; m < (1 << ins.length) && ok; m++) { const v = {}; ins.forEach((p, i) => { v[p] = (m >> i) & 1; s.in(p, v[p]); });
    const got = s.rd(), exp = model(v); if (got.join() !== exp.join()) { ok = false; log.push(`${name} mismatch inputs ${JSON.stringify(v)} got ${got} exp ${exp}`); } }
  t(name + ' exhaustive', ok); }
exhaustive('74153', '74153', [1, 2, 3, 4, 5, 6, 10, 11, 12, 13, 14, 15], [7, 9], v => { const s = v[2] * 2 + v[14];
  return [v[1] ? 0 : v[[6, 5, 4, 3][s]], v[15] ? 0 : v[[10, 11, 12, 13][s]]]; });
exhaustive('74151', '74151', [1, 2, 3, 4, 7, 9, 10, 11, 12, 13, 14, 15], [5, 6], v => { const s = v[9] * 4 + v[10] * 2 + v[11];
  const y = v[7] ? 0 : v[[4, 3, 2, 1, 15, 14, 13, 12][s]]; return [y, 1 - y]; });
exhaustive('74138', '74138', [1, 2, 3, 4, 5, 6], [15, 14, 13, 12, 11, 10, 9, 7], v => { const s = v[1] + 2 * v[2] + 4 * v[3], en = v[6] && !v[4] && !v[5];
  return [0, 1, 2, 3, 4, 5, 6, 7].map(i => (en && i === s ? 0 : 1)); });
{ const s = rig('74138', [1, 2, 3, 4, 5, 6], [15]); s.c.power = false; t('74138 power off -> undefined', s.rd()[0] === X); }
// 7490 BCD: QA wired to CKB
{ const s = rig('7490', [14, 2, 3, 6, 7], [12, 9, 8, 11]); s.c.wires.push(['u1.12', 'u1.1']);
  t('7490 undefined before reset', s.rd().every(x => x === X));
  s.in(2, 1); s.in(3, 1); t('7490 reset to 0', s.val() === 0); s.in(2, 0); s.in(3, 0);
  const seq = []; for (let i = 0; i < 11; i++) { s.pulse('i14'); seq.push(s.val()); }
  t('7490 BCD sequence 1..9,0,1: ' + seq, seq.join() === '1,2,3,4,5,6,7,8,9,0,1');
  s.in(6, 1); s.in(7, 1); t('7490 set to 9', s.val() === 9); s.in(6, 0); s.in(7, 0);
  s.in(2, 1); s.in(3, 1); s.pulse('i14'); t('7490 reset holds against clock', s.val() === 0); }
// 74191 up/down with load
{ const s = rig('74191', [15, 1, 10, 9, 4, 5, 11, 14], [3, 2, 6, 7, 12, 13]); const V = () => s.rd().slice(0, 4).reduce((a, x, i) => a + (x << i), 0);
  s.in(11, 1); s.in(4, 0); t('74191 undefined before load', s.rd()[0] === X);
  s.in(15, 1); s.in(10, 1); s.in(11, 0); s.in(11, 1); t('74191 async load 5', V() === 5);   // A=1,C=1 -> 0101
  s.pulse('i14'); s.pulse('i14'); t('74191 counts up to 7', V() === 7);
  s.in(5, 1); s.pulse('i14'); t('74191 counts down to 6', V() === 6);
  s.in(4, 1); s.pulse('i14'); t('74191 CTEN high inhibits', V() === 6); s.in(4, 0);
  s.in(5, 1); for (let i = 0; i < 6; i++) s.pulse('i14'); t('74191 at 0, MAX/MIN=1', V() === 0 && s.rd()[4] === 1);
  s.pulse('i14'); t('74191 wraps 0->15 going down', V() === 15 && s.rd()[4] === 0);
  s.in(5, 0); s.pulse('i14'); t('74191 wraps 15->0 going up', V() === 0); }

// 7490 mod-5 via 7408 feedback: reset at 5 makes QA fall; that edge on CKB must be ignored (regression)
{ const c = { power: true, powerUp: 'zero', ics: [{ id: 'u1', type: '7490' }, { id: 'u2', type: '7408' }],
    sources: [{ id: 'vcc', kind: 'VCC' }, { id: 'gnd', kind: 'GND' }, { id: 'clk', kind: 'CLK', value: 0 }], leds: [],
    wires: [['vcc.OUT', 'u1.5'], ['gnd.OUT', 'u1.10'], ['vcc.OUT', 'u2.14'], ['gnd.OUT', 'u2.7'], ['gnd.OUT', 'u1.6'], ['gnd.OUT', 'u1.7'],
      ['clk.OUT', 'u1.14'], ['u1.12', 'u1.1'], ['u1.12', 'u2.1'], ['u1.8', 'u2.2'], ['u2.3', 'u1.2'], ['u2.3', 'u1.3']] };
  const s = new Simulator(c), seq = []; for (let i = 0; i < 12; i++) { s.pulse('clk'); const o = s.out; seq.push(o['u1.12'] + 2 * o['u1.9'] + 4 * o['u1.8'] + 8 * o['u1.11']); }
  t('7490 reset-by-gate (mod-5) clean: ' + seq, seq.join() === '1,2,3,4,0,1,2,3,4,0,1,2'); }

// ---- new ICs
exhaustive('7483', '7483', [11, 8, 3, 1, 9, 7, 4, 16, 13], [10, 6, 2, 15, 14], v => { const r = (v[11] + 2 * v[8] + 4 * v[3] + 8 * v[1]) + (v[9] + 2 * v[7] + 4 * v[4] + 8 * v[16]) + v[13];
  return [r & 1, (r >> 1) & 1, (r >> 2) & 1, (r >> 3) & 1, (r >> 4) & 1]; });
exhaustive('7485', '7485', [10, 12, 13, 15, 9, 11, 14, 1, 2, 3, 4], [5, 6, 7], v => { const a = v[10] + 2 * v[12] + 4 * v[13] + 8 * v[15], b = v[9] + 2 * v[11] + 4 * v[14] + 8 * v[1];
  if (a > b) return [1, 0, 0]; if (a < b) return [0, 0, 1]; return v[3] ? [0, 1, 0] : [1 - v[2], 0, 1 - v[4]]; });
{ const P = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg', 'deg', 'cdg', 'bfg', 'adfg', 'defg', ''];
  exhaustive('7447', '7447', [7, 1, 2, 6, 3, 4, 5], [13, 12, 11, 10, 9, 15, 14], v => { const val = v[7] + 2 * v[1] + 4 * v[2] + 8 * v[6];
    if (!v[4]) return [1, 1, 1, 1, 1, 1, 1]; if (!v[3]) return [0, 0, 0, 0, 0, 0, 0]; if (!v[5] && val === 0) return [1, 1, 1, 1, 1, 1, 1];
    return 'abcdefg'.split('').map(sg => (P[val].includes(sg) ? 0 : 1)); });
  // 7447 datasheet spot checks: 0 lights a-f, 7 = abc, 9 = abcfg
  const s = rig('7447', [7, 1, 2, 6, 3, 4, 5], [13, 12, 11, 10, 9, 15, 14]); [3, 4, 5].forEach(p => s.in(p, 1));
  t('7447 shows 0 as abcdef', s.rd().join() === '0,0,0,0,0,0,1'); s.in(7, 1); s.in(1, 0); s.in(2, 0); s.in(6, 1); t('7447 shows 9 as abcfg', s.rd().join() === '0,0,0,1,1,0,0'); }
{ const s = rig('74161', [1, 2, 3, 4, 5, 6, 7, 9, 10], [14, 13, 12, 11, 15]); const V = () => { const r = s.rd(); return r[0] + 2 * r[1] + 4 * r[2] + 8 * r[3]; };
  s.in(1, 1); s.in(9, 1); t('74161 undefined before clear', s.rd()[0] === X); s.in(1, 0); s.in(1, 1); t('74161 async clear', V() === 0);
  s.in(7, 1); s.in(10, 1); const seq = []; for (let i = 0; i < 5; i++) { s.pulse('i2'); seq.push(V()); } t('74161 counts: ' + seq, seq.join() === '1,2,3,4,5');
  s.in(7, 0); s.pulse('i2'); t('74161 ENP low holds', V() === 5); s.in(7, 1);
  s.in(3, 1); s.in(5, 1); s.in(9, 0); t('74161 load is synchronous (no change before clock)', V() === 5); s.pulse('i2'); t('74161 sync load 5', V() === 5);
  s.in(3, 0); s.in(5, 0); s.in(4, 1); s.in(5, 1); s.in(6, 1); s.pulse('i2'); t('74161 sync load 14', V() === 14); s.in(9, 1);
  s.pulse('i2'); t('74161 counts to 15 and RCO=1', V() === 15 && s.rd()[4] === 1); s.pulse('i2'); t('74161 wraps to 0', V() === 0 && s.rd()[4] === 0); }
{ const s = rig('74193', [14, 11, 5, 4, 15, 1, 10, 9], [3, 2, 6, 7, 12, 13]); const V = () => { const r = s.rd(); return r[0] + 2 * r[1] + 4 * r[2] + 8 * r[3]; };
  const up = () => { s.in(5, 0); s.in(5, 1); }, dn = () => { s.in(4, 0); s.in(4, 1); };
  s.in(11, 1); s.in(5, 1); s.in(4, 1); s.in(14, 1); s.in(14, 0); t('74193 clear', V() === 0);
  up(); up(); up(); t('74193 up to 3', V() === 3); dn(); t('74193 down to 2', V() === 2); dn(); dn(); dn(); t('74193 wraps down to 15', V() === 15);
  up(); t('74193 wraps up to 0', V() === 0); s.in(4, 0); t('74193 BO low at 0 while DOWN low', s.rd()[5] === 0); s.in(4, 1);
  s.in(15, 1); s.in(10, 1); s.in(11, 0); s.in(11, 1); t('74193 async load 5', V() === 5); }
{ const s = rig('74164', [1, 2, 8, 9], [3, 4, 5, 6, 10, 11, 12, 13]); s.in(9, 0); s.in(9, 1);
  s.in(1, 1); s.in(2, 1); s.pulse('i8'); s.in(1, 0); s.pulse('i8'); s.in(1, 1); s.pulse('i8');
  t('74164 shifts 1,0,1', s.rd().join() === '1,0,1,0,0,0,0,0'); s.in(2, 0); s.pulse('i8'); t('74164 A AND B', s.rd().join() === '0,1,0,1,0,0,0,0'); }
{ const s = rig('7476', [1, 2, 3, 4, 16], [15, 14]); s.in(2, 1); s.in(3, 0); s.in(3, 1); t('7476 clear', s.rd().join() === '0,1');
  s.in(4, 1); s.in(16, 1); s.pulse('i1'); t('7476 toggles to 1', s.rd()[0] === 1); s.pulse('i1'); t('7476 toggles to 0', s.rd()[0] === 0);
  s.in(16, 0); s.pulse('i1'); t('7476 J=1,K=0 sets', s.rd()[0] === 1); s.in(4, 0); s.pulse('i1'); t('7476 J=0,K=0 holds', s.rd()[0] === 1);
  s.in(16, 1); s.pulse('i1'); t('7476 J=0,K=1 resets', s.rd()[0] === 0); s.in(2, 0); t('7476 async preset', s.rd()[0] === 1); }
{ const s = rig('7493', [14, 2, 3], [12, 9, 8, 11]); s.c.wires.push(['u1.12', 'u1.1']); s.in(2, 1); s.in(3, 1); s.in(2, 0); s.in(3, 0);
  const seq = []; for (let i = 0; i < 17; i++) { s.pulse('i14'); seq.push(s.val()); } t('7493 counts 1..15,0,1: ' + seq, seq.join() === '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,0,1'); }
// ---- guided experiments
function ex(id) { const e = Experiments.find(x => x.id === id), c = e.build(), s = new Simulator(c);
  const S = l => c.sources.find(x => x.label === l).id, L = l => c.leds.find(x => x.label === l).id;
  return { c, s, set: (l, v) => s.setSource(S(l), v), pulse: l => s.pulse(S(l)), led: l => s.step().leds[L(l)], leds: ls => { const r = s.step(); return ls.map(l => r.leds[L(l)]); } }; }
Experiments.forEach(e => { const r = new Simulator(e.build()).step(); t('experiment ' + e.id + ' builds clean (' + r.errors.concat(r.warnings).join('; ') + ')', !r.errors.length && !r.warnings.length); });
{ const x = ex('gates'); let ok = true; for (let m = 0; m < 4; m++) { const a = m & 1, b = m >> 1; x.set('A', a); x.set('B', b);
    if (x.leds(['AND', 'OR', 'NAND', 'NOR', 'XOR']).join() !== [a & b, a | b, +!(a & b), +!(a | b), a ^ b].join()) ok = false; } t('exp gates', ok); }
{ const x = ex('half-adder'); let ok = true; for (let m = 0; m < 4; m++) { const a = m & 1, b = m >> 1; x.set('A', a); x.set('B', b); if (x.leds(['SUM', 'CARRY']).join() !== [a ^ b, a & b].join()) ok = false; } t('exp half-adder', ok); }
{ const x = ex('full-adder'); let ok = true; for (let m = 0; m < 8; m++) { const a = m & 1, b = (m >> 1) & 1, c = m >> 2; x.set('A', a); x.set('B', b); x.set('Cin', c);
    if (x.leds(['SUM', 'COUT']).join() !== [(a + b + c) & 1, (a + b + c) >> 1].join()) ok = false; } t('exp full-adder', ok); }
{ const x = ex('mux4'); let ok = true; const d = [1, 0, 1, 0]; d.forEach((v, i) => x.set('D' + i, v)); for (let m = 0; m < 4; m++) { x.set('S0', m & 1); x.set('S1', m >> 1); if (x.led('Y') !== d[m]) ok = false; } t('exp mux4', ok); }
{ const x = ex('decoder'); let ok = true; for (let m = 0; m < 8; m++) { x.set('A', m & 1); x.set('B', (m >> 1) & 1); x.set('C', m >> 2);
    if (x.leds([0, 1, 2, 3, 4, 5, 6, 7].map(i => 'Y' + i)).join() !== [0, 1, 2, 3, 4, 5, 6, 7].map(i => (i === m ? 0 : 1)).join()) ok = false; } t('exp decoder', ok); }
{ const x = ex('sr-latch'); t('exp sr-latch undefined at start', x.led('Q') === X); x.set('S', 0); t('exp sr set', x.leds(['Q', 'QN']).join() === '1,0'); x.set('S', 1); t('exp sr hold', x.leds(['Q', 'QN']).join() === '1,0');
  x.set('R', 0); t('exp sr reset', x.leds(['Q', 'QN']).join() === '0,1'); x.set('R', 1); t('exp sr hold 0', x.led('Q') === 0); }
{ const x = ex('d-ff'); x.set('D', 1); t('exp d-ff holds until edge', x.led('Q') === 0); x.pulse('CLK'); t('exp d-ff loads 1', x.led('Q') === 1); x.set('D', 0); t('exp d-ff holds 1', x.led('Q') === 1); x.pulse('CLK'); t('exp d-ff loads 0', x.led('Q') === 0); }
{ const x = ex('jk-ff'); x.set('J', 1); x.set('K', 1); const q = []; for (let i = 0; i < 3; i++) { x.pulse('CLK'); q.push(x.led('Q')); } t('exp jk toggles ' + q, q.join() === '1,0,1'); }
{ const x = ex('mod10'); const seq = []; for (let i = 0; i < 12; i++) { x.pulse('CLK'); const r = x.leds(['QA', 'QB', 'QC', 'QD']); seq.push(r[0] + 2 * r[1] + 4 * r[2] + 8 * r[3]); } t('exp mod10 ' + seq, seq.join() === '1,2,3,4,5,6,7,8,9,0,1,2'); }
{ const x = ex('mod16'); const seq = []; for (let i = 0; i < 17; i++) { x.pulse('CLK'); const r = x.leds(['QA', 'QB', 'QC', 'QD']); seq.push(r[0] + 2 * r[1] + 4 * r[2] + 8 * r[3]); } t('exp mod16 ' + seq, seq.join() === '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,0,1'); }
{ const x = ex('shift'); x.set('DATA', 1); x.pulse('CLK'); x.set('DATA', 0); x.pulse('CLK'); x.set('DATA', 1); x.pulse('CLK'); t('exp shift', x.leds(['Q0', 'Q1', 'Q2', 'Q3']).join() === '1,0,1,0'); }
{ const x = ex('mod10-seg'), P = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg'], id = x.c.displays[0].id; let ok = true;
  const lit = () => { const g = x.s.step().segs[id]; return 'abcdefg'.split('').filter(sg => g[sg] === 0).join(''); };
  if (lit() !== P[0]) ok = false; for (let i = 1; i <= 10; i++) { x.pulse('CLK'); if (lit() !== P[i % 10]) { ok = false; log.push('seg digit ' + i % 10 + ' got ' + lit()); } } t('exp mod10-seg display shows 0..9', ok); }

// ---- your circuits + new experiments
{ const x = ex('fa138'); let ok = true; for (let m = 0; m < 8; m++) { const a = m & 1, b = (m >> 1) & 1, c = m >> 2; x.set('A', a); x.set('B', b); x.set('Cin', c);
    if (x.leds(['SUM', 'CARRY']).join() !== [(a + b + c) & 1, (a + b + c) >> 1].join()) ok = false; } t('exp fa138 (your file)', ok); }
{ const x = ex('mod35'), val = () => { const r = x.leds(['ONES_QA', 'ONES_QB', 'ONES_QC', 'ONES_QD', 'TENS_QA', 'TENS_QB', 'TENS_QC', 'TENS_QD']); return (r[0] + 2 * r[1] + 4 * r[2] + 8 * r[3]) + 10 * (r[4] + 2 * r[5] + 4 * r[6] + 8 * r[7]); };
  const seq = []; for (let i = 0; i < 37; i++) { x.pulse('CLK'); seq.push(val()); }
  const want = Array.from({ length: 37 }, (_, i) => (i + 1) % 35); t('exp mod35 (your file) counts 0..34 and wraps', seq.join() === want.join()); }
{ const x = ex('rshift'); x.set('DATA', 1); x.pulse('CLK'); t('exp rshift Q3 loads', x.leds(['Q3', 'Q2', 'Q1', 'Q0']).join() === '1,0,0,0'); x.set('DATA', 0);
  x.pulse('CLK'); t('exp rshift moves right', x.leds(['Q3', 'Q2', 'Q1', 'Q0']).join() === '0,1,0,0'); x.pulse('CLK'); x.pulse('CLK'); t('exp rshift reaches Q0', x.leds(['Q3', 'Q2', 'Q1', 'Q0']).join() === '0,0,0,1'); x.pulse('CLK'); t('exp rshift falls off', x.leds(['Q3', 'Q2', 'Q1', 'Q0']).join() === '0,0,0,0'); }
{ const x = ex('updown'), V = () => { const r = x.leds(['QA', 'QB', 'QC', 'QD']); return r[0] + 2 * r[1] + 4 * r[2] + 8 * r[3]; };
  t('exp updown starts at 0', V() === 0); x.pulse('CLK'); x.pulse('CLK'); x.pulse('CLK'); t('exp updown counts up to 3', V() === 3); x.set('DOWN', 1); x.pulse('CLK'); t('exp updown down to 2', V() === 2);
  x.pulse('CLK'); x.pulse('CLK'); x.pulse('CLK'); t('exp updown wraps 0->15', V() === 15); x.set('DOWN', 0); x.pulse('CLK'); t('exp updown wraps 15->0', V() === 0); }
{ const x = ex('fsub138'); let ok = true; for (let m = 0; m < 8; m++) { const a = (m >> 2) & 1, b = (m >> 1) & 1, bin = m & 1, d = a - b - bin; x.set('A', a); x.set('B', b); x.set('Bin', bin);
    if (x.leds(['DIFF', 'BORROW']).join() !== [d & 1, d < 0 ? 1 : 0].join()) ok = false; } t('exp fsub138', ok); }
{ let ok = true; const x = ex('bin2gray'); for (let n = 0; n < 8; n++) { x.set('B0', n & 1); x.set('B1', (n >> 1) & 1); x.set('B2', n >> 2); const g = n ^ (n >> 1);
    if (x.leds(['G0', 'G1', 'G2']).join() !== [g & 1, (g >> 1) & 1, g >> 2].join()) ok = false; } t('exp bin2gray', ok);
  ok = true; const y = ex('gray2bin'); for (let g = 0; g < 8; g++) { y.set('G0', g & 1); y.set('G1', (g >> 1) & 1); y.set('G2', g >> 2); let b = g; b ^= b >> 1; b ^= b >> 2;
    if (y.leds(['B0', 'B1', 'B2']).join() !== [b & 1, (b >> 1) & 1, b >> 2].join()) ok = false; } t('exp gray2bin', ok); }
{ const x = ex('mux-adder'); let ok = true; for (let m = 0; m < 8; m++) { const a = m & 1, b = (m >> 1) & 1, c = m >> 2; x.set('A', a); x.set('B', b); x.set('Cin', c);
    if (x.leds(['SUM', 'CARRY']).join() !== [(a + b + c) & 1, (a + b + c) >> 1].join()) ok = false; } t('exp mux-adder', ok); }
{ const x = ex('lshift'); x.set('DATA', 1); x.pulse('CLK'); t('exp lshift Q0', x.leds(['Q3', 'Q2', 'Q1', 'Q0']).join() === '0,0,0,1'); x.set('DATA', 0); x.pulse('CLK'); t('exp lshift moves left', x.leds(['Q3', 'Q2', 'Q1', 'Q0']).join() === '0,0,1,0');
  x.pulse('CLK'); x.pulse('CLK'); t('exp lshift reaches Q3', x.leds(['Q3', 'Q2', 'Q1', 'Q0']).join() === '1,0,0,0'); }
for (const [id, N] of [['mod6', 6], ['mod7', 7]]) { const x = ex(id), seq = []; for (let i = 0; i < 2 * N + 1; i++) { x.pulse('CLK'); const r = x.leds(['QA', 'QB', 'QC', 'QD']); seq.push(r[0] + 2 * r[1] + 4 * r[2] + 8 * r[3]); }
  t('exp ' + id + ' wraps at ' + N + ': ' + seq, seq.join() === Array.from({ length: 2 * N + 1 }, (_, i) => (i + 1) % N).join()); }
{ const x = ex('mod60'), P = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg'], [d1, d2] = x.c.displays.map(d => d.id); let ok = true;
  const lit = id => { const g = x.s.step().segs[id]; return 'abcdefg'.split('').filter(sg => g[sg] === 0).join(''); };
  for (let i = 1; i <= 61; i++) { x.pulse('CLK'); const n = i % 60; if (lit(d1) !== P[n % 10] || lit(d2) !== P[Math.floor(n / 10)]) { ok = false; log.push('mod60 wrong at ' + i); break; } } t('exp mod60 counts 00..59', ok); }
t('experiments are grouped (' + Experiments.length + ')', Experiments.every(e => Experiments.ORDER.includes(e.cat)));

// ---- circuit file validation (Store.check)
{ const good = () => ({ power: true, ics: [{ id: 'u1', type: '7408', x: 10, y: 10 }], sources: [{ id: 'sw1', kind: 'SW', value: 0, x: 0, y: 0 }], leds: [{ id: 'l1', x: 5, y: 5 }], wires: [['sw1.OUT', 'u1.1'], ['u1.3', 'l1.IN']] });
  const c = Store.check(good()); t('Store.check accepts a valid file', c.wires.length === 2 && c._dropped === 0 && Array.isArray(c.displays) && c.powerUp === 'zero');
  const bad = good(); bad.wires.push(['sw1.OUT', 'u9.1'], ['u1.99', 'l1.IN'], ['sw1.IN', 'u1.2'], ['u1.1', 'u1.1'], 'junk', ['sw1.OUT']); const d = Store.check(bad);
  t('Store.check drops wires to missing parts/pins (' + d._dropped + ')', d.wires.length === 2 && d._dropped === 6);
  let thrown = 0; const th = f => { try { Store.check(f()); } catch (e) { thrown++; } };
  th(() => ({ ...good(), ics: [{ id: 'u1', type: '9999' }] })); th(() => ({ ...good(), leds: [{ id: 'sw1' }] })); th(() => null); th(() => ({ ics: [] }));
  th(() => ({ ...good(), sources: [{ id: 's', kind: 'BOMB' }] })); t('Store.check rejects unusable files (' + thrown + '/5)', thrown === 5);
  const nx = good(); nx.ics[0].x = 'abc'; t('Store.check repairs bad coordinates', Store.check(nx).ics[0].x === 0); }

const msg = `${pass} passed, ${fail} failed` + (log.length ? '\n' + log.join('\n') : '');
if (R) { console.log(msg); process.exit(fail ? 1 : 0); } else document.getElementById('out').textContent = msg;
