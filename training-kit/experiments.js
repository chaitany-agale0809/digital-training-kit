/* experiments.js - guided experiments: ready-made circuits with steps and expected results (no DOM). */
(function (root) {
  function B() {
    const c = { power: true, powerUp: 'zero', ics: [], sources: [], leds: [], displays: [], wires: [], probes: [] }; let n = 0; const nid = p => p + (++n);
    const src = (kind, label, x, y, value) => { const id = nid(kind.toLowerCase()); c.sources.push({ id, kind, value: value || 0, x, y, label }); return id + '.OUT'; };
    const b = { c, V: src('VCC', 'VCC', 20, 20), G: src('GND', 'GND', 20, 100),
      ic: (type, x, y, label) => { const id = nid('u'); c.ics.push({ id, type, x, y, rot: 0, label }); return id; },
      sw: (label, y, v) => src('SW', label, 20, y, v), clk: (label, y) => src('CLK', label, 20, y),
      led: (label, x, y) => { const id = nid('led'); c.leds.push({ id, x, y, label }); return id + '.IN'; },
      seg: (label, x, y) => { const id = nid('seg'); c.displays.push({ id, x, y, ca: true, label }); return id; },
      w: (a, d) => c.wires.push([a, d]),
      pw(u) { const d = ICLib.get(c.ics.find(i => i.id === u).type); b.w(b.V, u + '.' + d.vcc); b.w(b.G, u + '.' + d.gnd); },
      finish() { c.ics.forEach(ic => { const d = ICLib.get(ic.type);
        for (let p = 1; p <= d.pinCount; p++) { const k = ic.id + '.' + p;
          if (d.dir[p] === 'in' && !c.wires.some(w => w[0] === k || w[1] === k)) b.w(b.G, k); } }); return c; } };
    return b;
  }
  const E = [], ORDER = ['Basics', 'Arithmetic', 'Multiplexer & decoder', 'Code converters', 'Flip-flops & registers', 'Counters', 'Your circuits'];
  const add = (id, title, goal, steps, expect, fn) => E.push({ id, title, goal, steps, expect, build() { const b = B(); fn(b); return b.finish(); } });
  const bitLeds = (b, u, pins, names, x) => names.forEach((nm, i) => b.w(u + '.' + pins[i], b.led(nm, x, 40 + i * 80)));

  add('gates', 'Basic logic gates', 'See AND, OR, NAND, NOR and XOR respond to the same two inputs (7408, 7432, 7400, 7402, 7486).',
    ['Flip switches A and B through all four combinations.', 'Compare the five LEDs with the truth tables (select an IC to see its table).'],
    'A B: 00→AND0 OR0 NAND1 NOR1 XOR0 · 01→0 1 1 0 1 · 10→0 1 1 0 1 · 11→1 1 0 0 0',
    b => { const A = b.sw('A', 200), Bb = b.sw('B', 290);
      [['7408', 230, 40, 'AND', 1, 2, 3], ['7432', 450, 40, 'OR', 1, 2, 3], ['7400', 670, 40, 'NAND', 1, 2, 3], ['7402', 230, 300, 'NOR', 2, 3, 1], ['7486', 450, 300, 'XOR', 1, 2, 3]]
        .forEach(([t, x, y, nm, i1, i2, o], k) => { const u = b.ic(t, x, y, 'U' + (k + 1)); b.pw(u); b.w(A, u + '.' + i1); b.w(Bb, u + '.' + i2); b.w(u + '.' + o, b.led(nm, 900, 40 + k * 80)); }); });

  add('half-adder', 'Half adder (7486 + 7408)', 'Add two 1-bit numbers: SUM = A XOR B and CARRY = A AND B.',
    ['Set A and B to each combination.', 'Read the number formed by CARRY (left) and SUM (right).'],
    'A B → CARRY SUM: 0 0 → 0 0 · 0 1 → 0 1 · 1 0 → 0 1 · 1 1 → 1 0',
    b => { const A = b.sw('A', 200), Bb = b.sw('B', 290), x = b.ic('7486', 260, 60, 'XOR'), a = b.ic('7408', 260, 320, 'AND'); b.pw(x); b.pw(a);
      b.w(A, x + '.1'); b.w(Bb, x + '.2'); b.w(A, a + '.1'); b.w(Bb, a + '.2'); b.w(x + '.3', b.led('SUM', 900, 100)); b.w(a + '.3', b.led('CARRY', 900, 200)); });

  add('full-adder', 'Full adder (2×7486, 2×7408, 7432)', 'Add A + B + Cin. SUM = A⊕B⊕Cin, COUT = AB + Cin(A⊕B).',
    ['Try all 8 combinations of A, B and Cin.', 'Check that COUT SUM equals the binary count of the HIGH inputs.'],
    'A B Cin → COUT SUM: 000→00 · 001→01 · 010→01 · 011→10 · 100→01 · 101→10 · 110→10 · 111→11',
    b => { const A = b.sw('A', 180), Bb = b.sw('B', 270), Ci = b.sw('Cin', 360), x = b.ic('7486', 240, 40, 'XOR'), a = b.ic('7408', 240, 300, 'AND'), o = b.ic('7432', 520, 300, 'OR');
      [x, a, o].forEach(u => b.pw(u));
      b.w(A, x + '.1'); b.w(Bb, x + '.2'); b.w(x + '.3', x + '.4'); b.w(Ci, x + '.5');
      b.w(A, a + '.1'); b.w(Bb, a + '.2'); b.w(x + '.3', a + '.4'); b.w(Ci, a + '.5');
      b.w(a + '.3', o + '.1'); b.w(a + '.6', o + '.2'); b.w(x + '.6', b.led('SUM', 900, 100)); b.w(o + '.3', b.led('COUT', 900, 200)); });

  add('mux4', '4-to-1 multiplexer (74153)', 'A multiplexer routes one of four data inputs to the output, chosen by two select lines.',
    ['Set D0..D3 to different values (for example 1,0,1,0).', 'Change S1 S0 from 00 to 11 and watch Y follow D0..D3.'],
    'S1 S0 = 00 → Y=D0 · 01 → Y=D1 · 10 → Y=D2 · 11 → Y=D3 (strobe tied LOW = enabled)',
    b => { const u = b.ic('74153', 330, 60, 'MUX'); b.pw(u);
      b.w(b.sw('S0', 190), u + '.14'); b.w(b.sw('S1', 270), u + '.2');
      [6, 5, 4, 3].forEach((p, i) => b.w(b.sw('D' + i, 350 + i * 80, i % 2 ? 0 : 1), u + '.' + p));
      b.w(u + '.7', b.led('Y', 900, 100)); });

  add('decoder', '3-to-8 decoder / demultiplexer (74138)', 'The 74138 pulls exactly one of eight outputs LOW, selected by A, B, C.',
    ['Change the address switches A, B, C.', 'The LED that is OFF is the selected output (outputs are active low).'],
    'Address CBA = n → output Yn is LOW (its LED off), all others HIGH. G1 is tied HIGH, G2A/G2B LOW (enabled).',
    b => { const u = b.ic('74138', 330, 60, 'DEC'); b.pw(u);
      b.w(b.sw('A', 190), u + '.1'); b.w(b.sw('B', 270), u + '.2'); b.w(b.sw('C', 350), u + '.3'); b.w(b.V, u + '.6');
      bitLeds(b, u, [15, 14, 13, 12, 11, 10, 9, 7], ['Y0', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7'], 900); });

  add('sr-latch', 'SR latch from NAND gates (7400)', 'Two cross-coupled NAND gates store one bit. S and R are active low.',
    ['Both inputs start HIGH: Q is undefined.', 'Set S LOW then HIGH: Q becomes 1 and stays. Set R LOW then HIGH: Q becomes 0.', 'Never hold S and R LOW together (forbidden state).'],
    'S=0,R=1 → Q=1 · S=1,R=0 → Q=0 · S=1,R=1 → hold',
    b => { const u = b.ic('7400', 330, 60, 'NAND'); b.pw(u);
      b.w(b.sw('S', 190, 1), u + '.1'); b.w(b.sw('R', 270, 1), u + '.4'); b.w(u + '.3', u + '.5'); b.w(u + '.6', u + '.2');
      b.w(u + '.3', b.led('Q', 900, 100)); b.w(u + '.6', b.led('QN', 900, 200)); });

  add('d-ff', 'D flip-flop (7474)', 'Q copies D on the rising edge of the clock and then holds it.',
    ['Set D HIGH and press Pulse on CLK: Q goes HIGH.', 'Set D LOW: Q does not change until the next clock pulse.', 'Pulse CLR LOW/HIGH to clear.'],
    'D=1 + clock rising edge → Q=1 · D=0 + edge → Q=0 · between edges Q holds',
    b => { const u = b.ic('7474', 330, 60, 'DFF'); b.pw(u);
      b.w(b.sw('D', 190), u + '.2'); b.w(b.clk('CLK', 270), u + '.3'); b.w(b.sw('CLR', 400, 1), u + '.1'); b.w(b.sw('PRE', 480, 1), u + '.4');
      b.w(b.V, u + '.10'); b.w(b.V, u + '.13'); b.w(u + '.5', b.led('Q', 900, 100)); b.w(u + '.6', b.led('QN', 900, 200)); });

  add('jk-ff', 'JK flip-flop (7476)', 'JK = 00 hold, 10 set, 01 reset, 11 toggle on each falling clock edge.',
    ['Set J and K, then press Pulse on CLK (the flip-flop reacts when CLK falls).', 'With J=K=1 every pulse toggles Q.'],
    'J K: 00 → hold · 10 → Q=1 · 01 → Q=0 · 11 → toggle',
    b => { const u = b.ic('7476', 330, 60, 'JKFF'); b.pw(u);
      b.w(b.sw('J', 190), u + '.4'); b.w(b.sw('K', 270), u + '.16'); b.w(b.clk('CLK', 350), u + '.1'); b.w(b.sw('PRE', 430, 1), u + '.2'); b.w(b.sw('CLR', 510, 1), u + '.3');
      b.w(b.V, u + '.7'); b.w(b.V, u + '.8'); b.w(u + '.15', b.led('Q', 900, 100)); b.w(u + '.14', b.led('QN', 900, 200)); });

  add('mod10', 'Mod-10 (decade) counter (7490)', 'Count 0 to 9 in BCD. QA is wired to CKB so the two sections form a decade counter.',
    ['Press Pulse on CLK (or Auto on the clock part) and watch QD QC QB QA count.', 'R0/R9 are grounded so the counter simply counts.'],
    'Count 0..9 as QD QC QB QA: 0000, 0001, 0010, … 1001, then back to 0000',
    b => { const u = b.ic('7490', 330, 60, 'CNT'); b.pw(u); b.w(b.clk('CLK', 190), u + '.14'); b.w(u + '.12', u + '.1');
      bitLeds(b, u, [12, 9, 8, 11], ['QA', 'QB', 'QC', 'QD'], 900); });

  add('mod10-seg', 'Decade counter with 7-segment display (7490 + 7447)', 'Show the BCD count as a decimal digit.',
    ['Press Pulse on CLK repeatedly.', 'The display shows 0 to 9. (Segments are driven active-low into a common-anode display.)'],
    'Display counts 0 1 2 3 4 5 6 7 8 9 and wraps to 0',
    b => { const u = b.ic('7490', 260, 60, 'CNT'), d = b.ic('7447', 520, 60, 'DEC'); b.pw(u); b.pw(d); b.w(b.clk('CLK', 190), u + '.14'); b.w(u + '.12', u + '.1');
      b.w(u + '.12', d + '.7'); b.w(u + '.9', d + '.1'); b.w(u + '.8', d + '.2'); b.w(u + '.11', d + '.6');
      [3, 4, 5].forEach(p => b.w(b.V, d + '.' + p));
      const s = b.seg('DISP', 900, 60); [['a', 13], ['b', 12], ['c', 11], ['d', 10], ['e', 9], ['f', 15], ['g', 14]].forEach(([sg, p]) => b.w(d + '.' + p, s + '.' + sg));
      bitLeds(b, u, [12, 9, 8, 11], ['QA', 'QB', 'QC', 'QD'], 1100); });

  add('mod16', 'Mod-16 (binary) counter (7493)', 'Count 0 to 15 in binary with a 4-bit ripple counter.',
    ['Pulse the clock and watch the four LEDs count in binary.', 'QD is the MSB, QA the LSB.'],
    'Binary count 0000 … 1111 then wraps to 0000',
    b => { const u = b.ic('7493', 330, 60, 'CNT'); b.pw(u); b.w(b.clk('CLK', 190), u + '.14'); b.w(u + '.12', u + '.1');
      bitLeds(b, u, [12, 9, 8, 11], ['QA', 'QB', 'QC', 'QD'], 900); });

  add('shift', '8-bit shift register (74164)', 'Serial data enters at A and moves one LED to the right on every clock pulse.',
    ['Set DATA HIGH and press Pulse: Q0 lights.', 'Set DATA LOW and pulse again: the 1 moves to Q1.', 'Press CLR LOW/HIGH to clear.'],
    'Each rising clock edge: Q0 ← DATA, Q1 ← Q0, … Q7 ← Q6',
    b => { const u = b.ic('74164', 330, 60, 'SR'); b.pw(u); const d = b.sw('DATA', 190); b.w(d, u + '.1'); b.w(d, u + '.2');
      b.w(b.clk('CLK', 270), u + '.8'); b.w(b.sw('CLR', 350, 1), u + '.9');
      bitLeds(b, u, [3, 4, 5, 6, 10, 11, 12, 13], ['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7'], 900); });

const MY = {"fa138":{"power":true,"powerUp":"zero","ics":[{"id":"u1","type":"74138","x":495,"y":235},{"id":"u8","type":"7420","x":763,"y":140}],"sources":[{"id":"sw2","kind":"SW","value":0,"x":20,"y":180,"auto":false},{"id":"sw3","kind":"SW","value":0,"x":31,"y":271.9999694824219,"auto":false},{"id":"sw4","kind":"SW","value":0,"x":33,"y":374.9999694824219,"auto":false},{"id":"vcc5","kind":"VCC","value":0,"x":558,"y":48.99993896484375,"auto":false},{"id":"gnd6","kind":"GND","value":0,"x":15.00006103515625,"y":682,"auto":false},{"id":"vcc7","kind":"VCC","value":0,"x":405,"y":736,"auto":false},{"id":"gnd10","kind":"GND","value":0,"x":607.0000610351562,"y":701,"auto":false}],"leds":[{"id":"led11","x":1120.0001220703125,"y":510},{"id":"led12","x":973.000244140625,"y":503.99998474121094}],"wires":[["sw2.OUT","u1.1"],["sw3.OUT","u1.2"],["sw4.OUT","u1.3"],["vcc5.OUT","u1.16"],["vcc7.OUT","u1.6"],["u1.4","u1.5"],["u1.4","gnd6.OUT"],["u8.14","vcc5.OUT"],["u1.8","gnd10.OUT"],["u8.7","gnd10.OUT"],["u1.14","u8.1"],["u1.13","u8.2"],["u1.11","u8.4"],["u1.7","u8.5"],["u8.6","led12.IN"],["u8.13","u1.12"],["u8.12","u1.10"],["u8.10","u1.9"],["u8.9","u1.7"],["u8.8","led11.IN"]]},"mod35":{"power":true,"powerUp":"zero","ics":[{"id":"u2","type":"7490","x":165.60000610351562,"y":133.5999755859375},{"id":"u11","type":"7490","x":289.79998779296875,"y":382.3999786376953},{"id":"u21","type":"7408","x":1022,"y":556.1999816894531}],"sources":[{"id":"vcc7","kind":"VCC","value":0,"x":23.199981689453125,"y":129.20001220703125,"auto":false},{"id":"clk8","kind":"CLK","value":0,"x":25.599945068359375,"y":44.00000762939453,"auto":false},{"id":"gnd9","kind":"GND","value":0,"x":16.800018310546875,"y":241.20004272460938,"auto":false},{"id":"gnd10","kind":"GND","value":0,"x":23.199981689453125,"y":299.20005798339844,"auto":false},{"id":"gnd17","kind":"GND","value":0,"x":281.79998779296875,"y":693.9999389648438,"auto":false},{"id":"gnd18","kind":"GND","value":0,"x":878.7999267578125,"y":725.2000122070312,"auto":false},{"id":"vcc19","kind":"VCC","value":0,"x":69.79995727539062,"y":591.1998901367188,"auto":false},{"id":"vcc22","kind":"VCC","value":0,"x":1219.9999694824219,"y":672,"auto":false}],"leds":[{"id":"led3","x":908.0000610351562,"y":23.600006103515625},{"id":"led4","x":796.0000610351562,"y":30.400001525878906},{"id":"led5","x":686.39990234375,"y":22},{"id":"led6","x":580.7999267578125,"y":19.999977111816406},{"id":"led13","x":576.7999877929688,"y":165.19998168945312},{"id":"led14","x":696.0000610351562,"y":168.79998779296875},{"id":"led15","x":810.4000244140625,"y":161.2000274658203},{"id":"led16","x":907.2000732421875,"y":159.20001220703125}],"wires":[["led5.IN","u2.8"],["u2.9","led4.IN"],["u2.11","led6.IN"],["u2.12","led3.IN"],["u2.10","gnd10.OUT"],["u2.14","clk8.OUT"],["u2.5","vcc7.OUT"],["u2.6","u2.7"],["u2.2","u2.3"],["u2.1","u2.12"],["u2.7","gnd9.OUT"],["u11.11","led13.IN"],["u11.12","led16.IN"],["u11.9","led15.IN"],["u11.8","led14.IN"],["u11.6","u11.7"],["u11.6","gnd17.OUT"],["u11.2","u11.3"],["u2.11","u11.14"],["u11.12","u11.1"],["u11.5","vcc19.OUT"],["u11.10","gnd17.OUT"],["u2.2","u11.2"],["vcc22.OUT","u21.14"],["gnd18.OUT","u21.7"],["u2.12","u21.1"],["u21.2","u2.8"],["u11.9","u21.4"],["u11.12","u21.5"],["u21.3","u21.9"],["u21.6","u21.10"],["u21.8","u11.3"]]},"rshift":{"power":true,"powerUp":"zero","ics":[{"id":"u101","type":"7474","x":585,"y":270},{"id":"u102","type":"7474","x":180,"y":262}],"sources":[{"id":"vcc107","kind":"VCC","value":0,"x":449,"y":199,"auto":false},{"id":"gnd108","kind":"GND","value":0,"x":436,"y":538,"auto":false},{"id":"vcc110","kind":"VCC","value":0,"x":775,"y":341,"auto":false},{"id":"vcc111","kind":"VCC","value":0,"x":54.000030517578125,"y":295.0000305175781,"auto":false},{"id":"clk112","kind":"CLK","value":0,"x":401,"y":673,"auto":true},{"id":"sw113","kind":"SW","value":1,"x":57,"y":541.9999694824219,"auto":false}],"leds":[{"id":"led103","x":736,"y":47},{"id":"led104","x":500,"y":66},{"id":"led105","x":309,"y":56.00001525878906},{"id":"led106","x":87,"y":65}],"wires":[["u102.14","vcc107.OUT"],["u101.14","vcc107.OUT"],["u102.7","gnd108.OUT"],["u101.7","gnd108.OUT"],["u102.3","u102.11"],["u101.3","u101.11"],["u102.1","u102.13"],["u102.4","u102.10"],["u101.1","u101.13"],["u101.4","u101.10"],["vcc109.OUT","vcc110.OUT"],["u101.10","vcc110.OUT"],["u101.13","vcc110.OUT"],["vcc111.OUT","u102.4"],["vcc111.OUT","u102.1"],["clk112.OUT","u101.3"],["clk112.OUT","u102.3"],["led106.IN","u102.5"],["led105.IN","u102.9"],["led104.IN","u101.5"],["led103.IN","u101.9"],["sw113.OUT","u102.2"],["led106.IN","u102.12"],["led105.IN","u101.2"],["led104.IN","u101.12"]]},"updown":{"power":true,"powerUp":"zero","ics":[{"id":"u105","type":"74191","x":407.99993896484375,"y":222.00003051757812}],"sources":[{"id":"vcc106","kind":"VCC","value":0,"x":537,"y":128.99996948242188,"auto":false},{"id":"gnd107","kind":"GND","value":0,"x":373,"y":490,"auto":false},{"id":"clk108","kind":"CLK","value":1,"x":420,"y":41,"auto":false},{"id":"sw109","kind":"SW","value":1,"x":20,"y":670,"auto":false},{"id":"gnd110","kind":"GND","value":0,"x":19,"y":471,"auto":false},{"id":"gnd101","kind":"GND","value":0,"x":888,"y":358.9999694824219}],"leds":[{"id":"led101","x":325,"y":131},{"id":"led102","x":220,"y":144.00009155273438},{"id":"led103","x":114,"y":131},{"id":"led104","x":9,"y":127.99996948242188}],"wires":[["u105.8","gnd107.OUT"],["u105.16","vcc106.OUT"],["u105.7","led104.IN"],["u105.6","led103.IN"],["u105.2","led102.IN"],["u105.3","led101.IN"],["clk108.OUT","u105.14"],["u105.5","sw109.OUT"],["u105.4","gnd110.OUT"],["u105.11","vcc106.OUT"],["u105.15","u105.1"],["u105.15","gnd101.OUT"],["gnd101.OUT","u105.10"],["u105.9","gnd101.OUT"]]}};

  // ---------- your own circuits (kept exactly as you built them; labels added, stray wires removed)
  function mine(id, title, goal, steps, expect, labels, tweak) {
    E.push({ id, title, cat: 'Your circuits', goal, steps, expect, build() {
      const c = JSON.parse(JSON.stringify(MY[id])); c.displays = []; c.probes = [];
      const all = [...c.ics, ...c.sources, ...c.leds]; all.forEach(o => { if (labels[o.id]) o.label = labels[o.id]; if (o.type && o.rot === undefined) o.rot = 0; });
      const ids = new Set(all.map(o => o.id)); c.wires = c.wires.filter(w => w.slice(0, 2).every(k => ids.has(k.split('.')[0])));
      c.sources.forEach(s => { s.auto = false; });
      const g = c.sources.find(s => s.kind === 'GND'); // unused gate inputs would float (undefined): tie them LOW
      if (g) c.ics.forEach(ic => { const d = ICLib.get(ic.type); for (let p = 1; p <= d.pinCount; p++) { const k = ic.id + '.' + p;
        if (d.dir[p] === 'in' && !c.wires.some(w => w[0] === k || w[1] === k)) c.wires.push([g.id + '.OUT', k]); } });
      if (tweak) tweak(c); return c; } });
  }
  mine('fa138', 'Full adder with 74138 + 7420 (yours)', 'A 3-to-8 decoder gives the minterms; two 4-input NAND gates OR them: SUM = Σm(1,2,4,7), CARRY = Σm(3,5,6,7).',
    ['Set A, B and Cin through all 8 combinations.', 'Compare SUM and CARRY with the full-adder truth table.'],
    'A B Cin → CARRY SUM: 000→00 · 001→01 · 010→01 · 011→10 · 100→01 · 101→10 · 110→10 · 111→11',
    { sw2: 'A', sw3: 'B', sw4: 'Cin', led12: 'SUM', led11: 'CARRY' });
  mine('mod35', 'Mod-35 counter, two 7490 + 7408 (yours)', 'Ones counter (decade) cascaded into a tens counter. When the count reaches 35 (tens = 3, ones = 5) the AND gates reset both counters.',
    ['Pulse the clock (or press Auto on the clock part).', 'Watch the ones LEDs (top row) and tens LEDs (second row); the count runs 00 to 34 and then returns to 00.'],
    'Counts 00, 01, … 09, 10, … 34, then 00 (35 states). Unused 7408 gate inputs are tied LOW.',
    { clk8: 'CLK', led3: 'ONES_QA', led4: 'ONES_QB', led5: 'ONES_QC', led6: 'ONES_QD', led16: 'TENS_QA', led15: 'TENS_QB', led14: 'TENS_QC', led13: 'TENS_QD' });
  mine('rshift', 'Right shift register, 4 × D flip-flop 7474 (yours)', 'Serial data enters at the left (Q3) and moves one place to the right on every clock pulse.',
    ['Set DATA HIGH and pulse the clock: Q3 lights.', 'Set DATA LOW and keep pulsing: the 1 walks to Q2, Q1, Q0 and falls off the end.'],
    'Each rising edge: Q3 ← DATA, Q2 ← Q3, Q1 ← Q2, Q0 ← Q1',
    { sw113: 'DATA', clk112: 'CLK', led106: 'Q3', led105: 'Q2', led104: 'Q1', led103: 'Q0' });
  mine('updown', 'Up/down counter with 74191 (yours)', 'A 4-bit synchronous counter that counts up or down on the rising clock edge. The DOWN switch drives D/U\'.',
    ['Leave DOWN LOW and pulse the clock: the count goes up.', 'Set DOWN HIGH: the count goes down, and wraps from 0 to 15.'],
    'DOWN=0: 0,1,2,…,15,0 · DOWN=1: …,2,1,0,15,14',
    { clk108: 'CLK', sw109: 'DOWN', led101: 'QA', led102: 'QB', led103: 'QC', led104: 'QD' }, c => { c.sources.forEach(s => { if (s.kind === 'CLK') s.value = 0; if (s.kind === 'SW') s.value = 0; }); });

  // ---------- more built-in experiments
  const YP = [15, 14, 13, 12, 11, 10, 9, 7]; // 74138 outputs Y0..Y7
  const nand4 = (b, u, n, g, ys) => { const pins = g === 1 ? [1, 2, 4, 5] : [9, 10, 12, 13]; ys.forEach((y, i) => b.w(u + '.' + YP[y], n + '.' + pins[i])); return n + '.' + (g === 1 ? 6 : 8); };
  add('fsub138', 'Full subtractor with 74138 + 7420', 'DIFF = A - B - Bin: DIFF = Σm(1,2,4,7), BORROW = Σm(1,2,3,7) using a decoder and NAND gates.',
    ['Set A (minuend), B and Bin (borrow in) through all 8 combinations.', 'Check DIFF and BORROW against the subtractor truth table.'],
    'A B Bin → BORROW DIFF: 000→00 · 001→11 · 010→11 · 011→10 · 100→01 · 101→00 · 110→00 · 111→11',
    b => { const u = b.ic('74138', 330, 60, 'DEC'), n = b.ic('7420', 620, 60, 'NAND'); b.pw(u); b.pw(n);
      b.w(b.sw('Bin', 190), u + '.1'); b.w(b.sw('B', 270), u + '.2'); b.w(b.sw('A', 350), u + '.3'); b.w(b.V, u + '.6');
      b.w(nand4(b, u, n, 1, [1, 2, 4, 7]), b.led('DIFF', 900, 100)); b.w(nand4(b, u, n, 2, [1, 2, 3, 7]), b.led('BORROW', 900, 200)); });
  add('bin2gray', '3-bit binary to Gray code (74138 + 7420)', 'G2 = B2, G1 = B2⊕B1, G0 = B1⊕B0, built from decoder minterms and NAND gates.',
    ['Count B2 B1 B0 from 000 to 111.', 'Only one bit of the Gray output changes between neighbouring numbers.'],
    'B2B1B0 → G2G1G0: 000→000 · 001→001 · 010→011 · 011→010 · 100→110 · 101→111 · 110→101 · 111→100',
    b => { const u = b.ic('74138', 300, 60, 'DEC'), n1 = b.ic('7420', 580, 60, 'NAND1'), n2 = b.ic('7420', 580, 330, 'NAND2'); [u, n1, n2].forEach(x => b.pw(x));
      b.w(b.sw('B0', 190), u + '.1'); b.w(b.sw('B1', 270), u + '.2'); b.w(b.sw('B2', 350), u + '.3'); b.w(b.V, u + '.6');
      b.w(nand4(b, u, n1, 1, [4, 5, 6, 7]), b.led('G2', 900, 100)); b.w(nand4(b, u, n1, 2, [2, 3, 4, 5]), b.led('G1', 900, 200)); b.w(nand4(b, u, n2, 1, [1, 2, 5, 6]), b.led('G0', 900, 300)); });
  add('gray2bin', '3-bit Gray code to binary (74138 + 7420)', 'B2 = G2, B1 = G2⊕G1, B0 = G2⊕G1⊕G0.',
    ['Set the Gray code G2 G1 G0.', 'Read the binary number on the B LEDs.'],
    'G2G1G0 → B2B1B0: 000→000 · 001→001 · 011→010 · 010→011 · 110→100 · 111→101 · 101→110 · 100→111',
    b => { const u = b.ic('74138', 300, 60, 'DEC'), n = b.ic('7420', 580, 60, 'NAND'); [u, n].forEach(x => b.pw(x));
      const g0 = b.sw('G0', 190), g1 = b.sw('G1', 270), g2 = b.sw('G2', 350); b.w(g0, u + '.1'); b.w(g1, u + '.2'); b.w(g2, u + '.3'); b.w(b.V, u + '.6');
      b.w(g2, b.led('B2', 900, 100)); b.w(nand4(b, u, n, 1, [2, 3, 4, 5]), b.led('B1', 900, 200)); b.w(nand4(b, u, n, 2, [1, 2, 4, 7]), b.led('B0', 900, 300)); });
  add('mux-adder', 'Full adder using a 74153 multiplexer', 'Use A and B as the select lines of a 4-to-1 mux and feed Cin or Cin\' to the data inputs.',
    ['Try all 8 combinations of A, B and Cin.', 'SUM uses data Cin, Cin\', Cin\', Cin; CARRY uses 0, Cin, Cin, 1.'],
    'Same as a full adder: A+B+Cin = CARRY SUM',
    b => { const m = b.ic('74153', 330, 60, 'MUX'), i = b.ic('7404', 620, 60, 'INV'); b.pw(m); b.pw(i);
      const A = b.sw('A', 190), Bb = b.sw('B', 270), Ci = b.sw('Cin', 350); b.w(A, m + '.2'); b.w(Bb, m + '.14'); b.w(Ci, i + '.1');
      b.w(Ci, m + '.6'); b.w(i + '.2', m + '.5'); b.w(i + '.2', m + '.4'); b.w(Ci, m + '.3');
      b.w(b.G, m + '.10'); b.w(Ci, m + '.11'); b.w(Ci, m + '.12'); b.w(b.V, m + '.13');
      b.w(m + '.7', b.led('SUM', 900, 100)); b.w(m + '.9', b.led('CARRY', 900, 200)); });
  add('lshift', 'Left shift register, 4 × D flip-flop (2 × 7474)', 'Serial data enters at the right (Q0) and moves one place to the left on every clock pulse.',
    ['Set DATA HIGH and pulse the clock: Q0 lights.', 'Set DATA LOW and keep pulsing: the 1 moves to Q1, Q2, Q3 (leftwards) and falls off.'],
    'Each rising edge: Q0 ← DATA, Q1 ← Q0, Q2 ← Q1, Q3 ← Q2',
    b => { const u1 = b.ic('7474', 330, 60, 'FF01'), u2 = b.ic('7474', 330, 330, 'FF23'); const clk = b.clk('CLK', 270);
      [u1, u2].forEach(u => { b.pw(u); [1, 4, 10, 13].forEach(p => b.w(b.V, u + '.' + p)); b.w(clk, u + '.3'); b.w(clk, u + '.11'); });
      b.w(b.sw('DATA', 190), u1 + '.2'); b.w(u1 + '.5', u1 + '.12'); b.w(u1 + '.9', u2 + '.2'); b.w(u2 + '.5', u2 + '.12');
      b.w(u2 + '.9', b.led('Q3', 600, 200)); b.w(u2 + '.5', b.led('Q2', 720, 200)); b.w(u1 + '.9', b.led('Q1', 840, 200)); b.w(u1 + '.5', b.led('Q0', 960, 200)); });
  add('mod6', 'Mod-6 counter with one 7490 (mod-N by reset)', 'A mod-N counter resets itself at N. At count 6 (QC=QB=1) the two R0 inputs go HIGH and clear the counter.',
    ['Pulse the clock and watch the count.', 'It runs 0,1,2,3,4,5 and returns to 0. The AND for the reset is the pair of R0 inputs.'],
    'Counts 0 1 2 3 4 5, then 0 (6 states)',
    b => { const u = b.ic('7490', 330, 60, 'CNT'); b.pw(u); b.w(b.clk('CLK', 190), u + '.14'); b.w(u + '.12', u + '.1'); b.w(u + '.9', u + '.2'); b.w(u + '.8', u + '.3');
      bitLeds(b, u, [12, 9, 8, 11], ['QA', 'QB', 'QC', 'QD'], 900); });
  add('mod7', 'Mod-7 counter with 7490 + 7408', 'Count 7 = QC·QB·QA, so an AND gate on QA·QB feeds R0(1) and QC feeds R0(2).',
    ['Pulse the clock.', 'The count runs 0 to 6 and returns to 0.'],
    'Counts 0 1 2 3 4 5 6, then 0 (7 states)',
    b => { const u = b.ic('7490', 300, 60, 'CNT'), a = b.ic('7408', 580, 60, 'AND'); b.pw(u); b.pw(a); b.w(b.clk('CLK', 190), u + '.14'); b.w(u + '.12', u + '.1');
      b.w(u + '.12', a + '.1'); b.w(u + '.9', a + '.2'); b.w(a + '.3', u + '.2'); b.w(u + '.8', u + '.3'); bitLeds(b, u, [12, 9, 8, 11], ['QA', 'QB', 'QC', 'QD'], 900); });
  add('mod60', 'Mod-60 counter with two-digit display (2 × 7490 + 2 × 7447)', 'Mod-M×N by cascading: a decade counter (ones) clocks a mod-6 counter (tens). The tens counter resets at 6, giving 00 to 59.',
    ['Pulse the clock.', 'The displays count 00 … 59 and return to 00 (like a seconds counter).'],
    'Counts 00 … 09, 10 … 59, then 00 (60 states)',
    b => { const u1 = b.ic('7490', 230, 40, 'CNT1'), u2 = b.ic('7490', 230, 330, 'CNT2'), d1 = b.ic('7447', 500, 40, 'DEC1'), d2 = b.ic('7447', 500, 330, 'DEC2'); [u1, u2, d1, d2].forEach(x => b.pw(x));
      b.w(b.clk('CLK', 190), u1 + '.14'); b.w(u1 + '.12', u1 + '.1'); b.w(u1 + '.11', u2 + '.14'); b.w(u2 + '.12', u2 + '.1'); b.w(u2 + '.9', u2 + '.2'); b.w(u2 + '.8', u2 + '.3');
      [[u1, d1, 'ONES', 40], [u2, d2, 'TENS', 330]].forEach(([u, d, nm, y]) => { b.w(u + '.12', d + '.7'); b.w(u + '.9', d + '.1'); b.w(u + '.8', d + '.2'); b.w(u + '.11', d + '.6'); [3, 4, 5].forEach(p => b.w(b.V, d + '.' + p));
        const s = b.seg(nm, 900, y); [['a', 13], ['b', 12], ['c', 11], ['d', 10], ['e', 9], ['f', 15], ['g', 14]].forEach(([sg, p]) => b.w(d + '.' + p, s + '.' + sg)); }); });

  const CATS = { gates: 'Basics', 'half-adder': 'Basics', 'full-adder': 'Arithmetic', fsub138: 'Arithmetic', 'mux-adder': 'Multiplexer & decoder', mux4: 'Multiplexer & decoder', decoder: 'Multiplexer & decoder',
    bin2gray: 'Code converters', gray2bin: 'Code converters', 'sr-latch': 'Flip-flops & registers', 'd-ff': 'Flip-flops & registers', 'jk-ff': 'Flip-flops & registers', shift: 'Flip-flops & registers', lshift: 'Flip-flops & registers',
    mod10: 'Counters', 'mod10-seg': 'Counters', mod16: 'Counters', mod6: 'Counters', mod7: 'Counters', mod60: 'Counters' };
  E.forEach(e => { if (!e.cat) e.cat = CATS[e.id] || 'Other'; });
  E.sort((a, b) => ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat));
  E.ORDER = ORDER;

  root.Experiments = E;
  if (typeof module !== 'undefined') module.exports = E;
})(typeof window !== 'undefined' ? window : globalThis);
