/* ic-library.js - datasheet-checked DIP pinouts + functional models.
   Logic values: 0, 1, 2 (=X undefined). Only ICs listed here are implemented;
   everything else in your spec is NOT yet supported (no guessed pinouts). */
(function (root) {
  const X = 2;
  const NOT = a => (a === X ? X : 1 - a);
  const AND = (...v) => (v.includes(0) ? 0 : v.includes(X) ? X : 1);
  const OR = (...v) => (v.includes(1) ? 1 : v.includes(X) ? X : 0);
  const XOR = (a, b) => (a === X || b === X ? X : a ^ b);
  const OPS = {
    and: AND, or: OR, nand: (...v) => NOT(AND(...v)), nor: (...v) => NOT(OR(...v)),
    xor: XOR, xnor: (a, b) => NOT(XOR(a, b)), not: a => NOT(a)
  };

  // groups: [[inputPins], outputPin]; pin names generated as 1A,1B,1Y...
  function gateIC(id, desc, op, groups, extra) {
    const names = { 7: 'GND', 14: 'VCC' }, dir = { 7: 'gnd', 14: 'vcc' };
    groups.forEach(([ins, out], i) => {
      ins.forEach((p, j) => { names[p] = (i + 1) + 'ABCDEFGH'[j]; dir[p] = 'in'; });
      names[out] = (i + 1) + 'Y'; dir[out] = 'out';
    });
    for (let p = 1; p <= 14; p++) if (!dir[p]) { names[p] = 'NC'; dir[p] = 'nc'; }
    return Object.assign({
      id, desc, cat: 'Logic Gates', pinCount: 14, vcc: 14, gnd: 7, names, dir,
      verified: true, kind: 'comb', groups, op,
      eval(read) {
        const o = {};
        groups.forEach(([ins, out]) => { o[out] = OPS[op](...ins.map(read)); });
        return o;
      }
    }, extra);
  }

  const num = (...b) => (b.includes(X) ? null : b.reduce((s, x, i) => s + (x << i), 0)); // b[0] = LSB
  const pk = (arr, outs) => { const names = {}, dir = {};
    arr.forEach((nm, i) => { names[i + 1] = nm; dir[i + 1] = nm === 'VCC' ? 'vcc' : nm === 'GND' ? 'gnd' : nm === 'NC' ? 'nc' : outs.includes(nm) ? 'out' : 'in'; });
    return { names, dir }; };
  const quad = [[[1, 2], 3], [[4, 5], 6], [[9, 10], 8], [[12, 13], 11]];
  const quadNOR = [[[2, 3], 1], [[5, 6], 4], [[8, 9], 10], [[11, 12], 13]];
  const triple = [[[1, 2, 13], 12], [[3, 4, 5], 6], [[9, 10, 11], 8]];

  const LIB = [
    gateIC('7400', 'Quad 2-input NAND', 'nand', quad),
    gateIC('7402', 'Quad 2-input NOR', 'nor', quadNOR),
    gateIC('7404', 'Hex inverter', 'not',
      [[[1], 2], [[3], 4], [[5], 6], [[9], 8], [[11], 10], [[13], 12]]),
    gateIC('7408', 'Quad 2-input AND', 'and', quad),
    gateIC('7410', 'Triple 3-input NAND', 'nand', triple),
    gateIC('7427', 'Triple 3-input NOR', 'nor', triple),
    gateIC('7432', 'Quad 2-input OR', 'or', quad),
    gateIC('7486', 'Quad 2-input XOR', 'xor', quad),
    gateIC('7420', 'Dual 4-input NAND', 'nand', [[[1, 2, 4, 5], 6], [[9, 10, 12, 13], 8]]),
    gateIC('7430', '8-input NAND', 'nand', [[[1, 2, 3, 4, 5, 6, 11, 12], 8]]),
    {
      id: '7474', note: 'Rising edge of CLK loads D into Q. CLR/PRE are active-low and asynchronous. Q is undefined until cleared or preset.', desc: 'Dual D flip-flop, +edge, async preset/clear (active low)',
      cat: 'Sequential', pinCount: 14, vcc: 14, gnd: 7, verified: true, kind: 'seq',
      names: { 1: '1CLR', 2: '1D', 3: '1CLK', 4: '1PRE', 5: '1Q', 6: '1QN', 7: 'GND',
               8: '2QN', 9: '2Q', 10: '2PRE', 11: '2CLK', 12: '2D', 13: '2CLR', 14: 'VCC' },
      dir: { 1: 'in', 2: 'in', 3: 'in', 4: 'in', 5: 'out', 6: 'out', 7: 'gnd',
             8: 'out', 9: 'out', 10: 'in', 11: 'in', 12: 'in', 13: 'in', 14: 'vcc' },
      ffs: [{ clr: 1, d: 2, clk: 3, pre: 4, q: 5, qn: 6 }, { clr: 13, d: 12, clk: 11, pre: 10, q: 9, qn: 8 }],
      init(z) { return { q: z ? [0, 0] : [X, X], last: [X, X] }; },
      // async part + held state -> outputs
      eval(read, st) {
        const o = {};
        this.ffs.forEach((f, i) => {
          const c = read(f.clr), p = read(f.pre);
          if (c === 0 && p === 0) { o[f.q] = 1; o[f.qn] = 1; }          // invalid: both low
          else if (c === 0) st.q[i] = 0;
          else if (p === 0) st.q[i] = 1;
          if (!(c === 0 && p === 0)) { o[f.q] = st.q[i]; o[f.qn] = NOT(st.q[i]); }
        });
        return o;
      },
      // called once per step with pre-edge values; all FFs sample simultaneously
      clock(read, st) {
        const next = st.q.slice(); let fired = false;
        this.ffs.forEach((f, i) => {
          const clk = read(f.clk);
          if (st.last[i] === 0 && clk === 1 && read(f.clr) === 1 && read(f.pre) === 1) { next[i] = read(f.d); fired = true; }
          st.last[i] = clk;
        });
        st.q = next; return fired;
      }
    }
  ,
    Object.assign({ id: '74153', desc: 'Dual 4-to-1 multiplexer (common selects A,B; strobes active low)', cat: 'Combinational',
      pinCount: 16, vcc: 16, gnd: 8, verified: true, kind: 'func',
      note: 'Select = 2B + A (A is LSB). Y = C[select] when strobe G is LOW; Y = 0 when G is HIGH.',
      eval(read) { const s = num(read(14), read(2));
        const m = (g, ins) => { const v = ins.map(read); if (g === 1) return 0; if (g === 2) return X;
          return s !== null ? v[s] : (v.every(x => x === v[0]) ? v[0] : X); };
        return { 7: m(read(1), [6, 5, 4, 3]), 9: m(read(15), [10, 11, 12, 13]) }; } },
      pk(['1G', 'B', '1C3', '1C2', '1C1', '1C0', '1Y', 'GND', '2Y', '2C0', '2C1', '2C2', '2C3', 'A', '2G', 'VCC'], ['1Y', '2Y'])),
    Object.assign({ id: '74151', desc: '8-to-1 multiplexer (strobe active low, Y and W outputs)', cat: 'Combinational',
      pinCount: 16, vcc: 16, gnd: 8, verified: true, kind: 'func',
      note: 'Select = 4C + 2B + A (A is LSB). Y = D[select] when strobe G is LOW (Y=0 when HIGH). W = NOT Y.',
      eval(read) { const s = num(read(11), read(10), read(9)), g = read(7), v = [4, 3, 2, 1, 15, 14, 13, 12].map(read);
        const y = g === 1 ? 0 : g === 2 ? X : s !== null ? v[s] : (v.every(x => x === v[0]) ? v[0] : X);
        return { 5: y, 6: NOT(y) }; } },
      pk(['D3', 'D2', 'D1', 'D0', 'Y', 'W', 'G', 'GND', 'C', 'B', 'A', 'D7', 'D6', 'D5', 'D4', 'VCC'], ['Y', 'W'])),
    Object.assign({ id: '74138', desc: '3-to-8 line decoder/demultiplexer (outputs active low)', cat: 'Combinational',
      pinCount: 16, vcc: 16, gnd: 8, verified: true, kind: 'func',
      note: 'Enabled when G1=HIGH and G2A=G2B=LOW. Address = 4C + 2B + A (A is LSB); the addressed output goes LOW, all others HIGH. Disabled: all outputs HIGH.',
      eval(read) { const s = num(read(1), read(2), read(3)), en = AND(read(6), NOT(read(4)), NOT(read(5))), o = {};
        [15, 14, 13, 12, 11, 10, 9, 7].forEach((p, i) => { o[p] = en === 0 ? 1 : (en === 2 || s === null) ? X : (i === s ? 0 : 1); });
        return o; } },
      pk(['A', 'B', 'C', "G2A'", "G2B'", 'G1', 'Y7', 'GND', 'Y6', 'Y5', 'Y4', 'Y3', 'Y2', 'Y1', 'Y0', 'VCC'], ['Y0', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7'])),
    Object.assign({ id: '7490', desc: 'Decade (BCD) counter: divide-by-2 and divide-by-5, falling-edge clocks', cat: 'Sequential',
      pinCount: 14, vcc: 5, gnd: 10, verified: true, kind: 'seq',
      note: 'CKA clocks QA (/2). CKB clocks QB,QC,QD (/5). For BCD count wire QA to CKB and clock CKA. R0(1)&R0(2) HIGH resets to 0; R9(1)&R9(2) HIGH sets 9 (R9 wins). Counts on HIGH-to-LOW transitions. Undefined until reset.',
      init(z) { return { q: z ? [0, 0, 0, 0] : [X, X, X, X], last: [X, X] }; },
      eval(read, st) { const r9 = AND(read(6), read(7)), r0 = AND(read(2), read(3));
        if (r9 === 1) { st.q = [1, 0, 0, 1]; st.rs = true; } else if (r0 === 1 && r9 === 0) { st.q = [0, 0, 0, 0]; st.rs = true; }
        return { 12: st.q[0], 9: st.q[1], 8: st.q[2], 11: st.q[3] }; },
      clock(read, st) { const held = st.rs || AND(read(6), read(7)) === 1 || AND(read(2), read(3)) === 1, ca = read(14), cb = read(1);
        const q = st.q.slice(); let fired = false;
        if (!held) {
          if (st.last[0] === 1 && ca === 0) { q[0] = NOT(q[0]); fired = true; }
          if (st.last[1] === 1 && cb === 0) { fired = true; const v = num(q[1], q[2], q[3]), nv = v === null ? null : (v === 4 ? 0 : v + 1);
            [1, 2, 3].forEach((k, i) => { q[k] = nv === null ? X : (nv >> i) & 1; }); } }
        st.last = [ca, cb]; st.q = q; st.rs = false; return fired; } },
      pk(['CKB', 'R0(1)', 'R0(2)', 'NC', 'VCC', 'R9(1)', 'R9(2)', 'QC', 'QB', 'GND', 'QD', 'QA', 'NC', 'CKA'], ['QA', 'QB', 'QC', 'QD'])),
    Object.assign({ id: '74191', desc: '4-bit synchronous up/down binary counter, async parallel load', cat: 'Sequential',
      pinCount: 16, vcc: 16, gnd: 8, verified: true, kind: 'seq',
      note: "Counts on rising CLK when CTEN' is LOW. D/U' LOW = up, HIGH = down. LOAD' LOW loads A-D asynchronously. MAX/MIN is HIGH at 15 (up) or 0 (down). RCO' is LOW when MAX/MIN is HIGH, CTEN' LOW and CLK LOW. Undefined until loaded.",
      init(z) { return { q: z ? 0 : null, last: X }; },
      eval(read, st) { if (read(11) === 0) st.q = num(read(15), read(1), read(10), read(9));
        const q = st.q, du = read(5), mm = (q === null || du === X) ? X : (du === 0 ? +(q === 15) : +(q === 0));
        const b = k => q === null ? X : (q >> k) & 1;
        return { 3: b(0), 2: b(1), 6: b(2), 7: b(3), 12: mm, 13: NOT(AND(mm, NOT(read(4)), NOT(read(14)))) }; },
      clock(read, st) { const clk = read(14); let fired = false;
        if (st.last === 0 && clk === 1 && read(11) === 1 && read(4) === 0) { fired = true; const du = read(5);
          st.q = (st.q === null || du === X) ? null : (du === 0 ? (st.q + 1) & 15 : (st.q + 15) & 15); }
        st.last = clk; return fired; } },
      pk(['B', 'QB', 'QA', "CTEN'", "D/U'", 'QC', 'QD', 'GND', 'D', 'C', "LOAD'", 'MAX/MIN', "RCO'", 'CLK', 'A', 'VCC'], ['QA', 'QB', 'QC', 'QD', 'MAX/MIN', "RCO'"])),
    gateIC('74266', 'Quad 2-input XNOR (open-collector, modelled as normal output)', 'xnor',
      [[[1, 2], 3], [[5, 6], 4], [[8, 9], 10], [[12, 13], 11]], { verified: false,
        note: 'PINOUT NOT VERIFIED against a datasheet - check before use. Real part has open-collector outputs needing pull-ups; this model drives 0/1 directly.' })
  ,
    Object.assign({ id: '7447', desc: 'BCD to 7-segment decoder/driver (active-low outputs)', cat: 'Display',
      pinCount: 16, vcc: 16, gnd: 8, verified: true, kind: 'func',
      note: "Outputs are active LOW (LOW = segment lit): drive a common-anode display. LT' LOW lights all segments, BI' LOW blanks, RBI' LOW with input 0 blanks. Pin 4 is used as BI' input only; the RBO output is not modelled. Inputs 10-15 show the 7447 special shapes.",
      eval(read) { const v = num(read(7), read(1), read(2), read(6)), lt = read(3), bi = read(4), rbi = read(5), o = {};
        const pins = { a: 13, b: 12, c: 11, d: 10, e: 9, f: 15, g: 14 };
        Object.keys(pins).forEach(sg => { let r;
          if (bi === 0) r = 1; else if (bi === X || lt === X) r = X; else if (lt === 0) r = 0; else if (v === null) r = X;
          else if (v === 0 && rbi === 0) r = 1; else if (v === 0 && rbi === X) r = X; else r = SEG47[v].includes(sg) ? 0 : 1;
          o[pins[sg]] = r; });
        return o; } },
      pk(['B', 'C', "LT'", "BI'", "RBI'", 'D', 'A', 'GND', 'e', 'd', 'c', 'b', 'a', 'g', 'f', 'VCC'], ['a', 'b', 'c', 'd', 'e', 'f', 'g'])),
    Object.assign({ id: '7483', desc: '4-bit binary full adder with fast carry', cat: 'Arithmetic',
      pinCount: 16, vcc: 5, gnd: 12, verified: true, kind: 'func',
      note: 'S = A + B + C0 (4-bit). C4 is the carry out. A1/B1/S1 are the LSBs.',
      eval(read) { const A = [11, 8, 3, 1].map(read), B = [9, 7, 4, 16].map(read), S = [10, 6, 2, 15], o = {}; let c = read(13);
        for (let i = 0; i < 4; i++) { const x = XOR(A[i], B[i]); o[S[i]] = XOR(x, c); c = OR(AND(A[i], B[i]), AND(c, x)); }
        o[14] = c; return o; } },
      pk(['A4', 'S3', 'A3', 'B3', 'VCC', 'S2', 'B2', 'A2', 'B1', 'S1', 'A1', 'GND', 'C0', 'C4', 'S4', 'B4'], ['S1', 'S2', 'S3', 'S4', 'C4'])),
    Object.assign({ id: '7485', desc: '4-bit magnitude comparator with cascade inputs', cat: 'Arithmetic',
      pinCount: 16, vcc: 16, gnd: 8, verified: true, kind: 'func',
      note: 'Compares A3..A0 with B3..B0. When A = B the outputs follow the cascade inputs (tie AeqB HIGH and AltB, AgtB LOW for a single comparator).',
      eval(read) { const a = [10, 12, 13, 15].map(read), b = [9, 11, 14, 1].map(read); let r = 'eq';
        for (let i = 3; i >= 0; i--) { if (a[i] === X || b[i] === X) { r = 'x'; break; } if (a[i] !== b[i]) { r = a[i] > b[i] ? 'gt' : 'lt'; break; } }
        if (r === 'x') return { 5: X, 6: X, 7: X }; if (r === 'gt') return { 5: 1, 6: 0, 7: 0 }; if (r === 'lt') return { 5: 0, 6: 0, 7: 1 };
        const lt = read(2), eq = read(3), gt = read(4);
        if (eq === 1) return { 5: 0, 6: 1, 7: 0 }; if (eq === X) return { 5: X, 6: X, 7: X };
        return { 5: NOT(lt), 6: 0, 7: NOT(gt) }; } },
      pk(['B3', 'AltB', 'AeqB', 'AgtB', 'OAgtB', 'OAeqB', 'OAltB', 'GND', 'B0', 'A0', 'B1', 'A1', 'A2', 'B2', 'A3', 'VCC'], ['OAgtB', 'OAeqB', 'OAltB'])),
    Object.assign({ id: '74161', desc: '4-bit synchronous binary counter, async clear, sync load', cat: 'Sequential',
      pinCount: 16, vcc: 16, gnd: 8, verified: true, kind: 'seq',
      note: "Rising CLK edge: LOAD' LOW loads A-D, otherwise counts when ENP and ENT are HIGH. CLR' LOW clears asynchronously. RCO = ENT and count 15. Undefined until cleared or loaded.",
      init(z) { return { q: z ? 0 : null, last: X }; },
      eval(read, st) { if (read(1) === 0) st.q = 0; const q = st.q, b = k => (q === null ? X : (q >> k) & 1);
        return { 14: b(0), 13: b(1), 12: b(2), 11: b(3), 15: q === null ? X : AND(read(10), +(q === 15)) }; },
      clock(read, st) { const clk = read(2); let fired = false;
        if (st.last === 0 && clk === 1) { fired = true; const clr = read(1), ld = read(9);
          if (clr === X) st.q = null;
          else if (clr === 1) { if (ld === 0) st.q = num(read(3), read(4), read(5), read(6));
            else if (ld === 1) { const en = AND(read(7), read(10)); if (en === 1) st.q = st.q === null ? null : (st.q + 1) & 15; else if (en === X) st.q = null; }
            else st.q = null; } }
        st.last = clk; return fired; } },
      pk(["CLR'", 'CLK', 'A', 'B', 'C', 'D', 'ENP', 'GND', "LOAD'", 'ENT', 'QD', 'QC', 'QB', 'QA', 'RCO', 'VCC'], ['QD', 'QC', 'QB', 'QA', 'RCO'])),
    Object.assign({ id: '74193', desc: '4-bit synchronous up/down counter (dual clock), async clear and load', cat: 'Sequential',
      pinCount: 16, vcc: 16, gnd: 8, verified: true, kind: 'seq',
      note: "Count up on a rising edge of UP while DOWN is HIGH; down on a rising edge of DOWN while UP is HIGH. CLR HIGH clears; LOAD' LOW loads A-D (both asynchronous). CO' is LOW at 15 while UP is LOW, BO' LOW at 0 while DOWN is LOW. Undefined until cleared or loaded.",
      init(z) { return { q: z ? 0 : null, lu: X, ld: X }; },
      eval(read, st) { if (read(14) === 1) st.q = 0; else if (read(11) === 0) st.q = num(read(15), read(1), read(10), read(9));
        const q = st.q, b = k => (q === null ? X : (q >> k) & 1);
        return { 3: b(0), 2: b(1), 6: b(2), 7: b(3), 12: q === null ? X : (q === 15 && read(5) === 0 ? 0 : 1), 13: q === null ? X : (q === 0 && read(4) === 0 ? 0 : 1) }; },
      clock(read, st) { const up = read(5), dn = read(4); let fired = false;
        if (read(14) === 0 && read(11) === 1) {
          if (st.lu === 0 && up === 1 && dn === 1) { st.q = st.q === null ? null : (st.q + 1) & 15; fired = true; }
          if (st.ld === 0 && dn === 1 && up === 1) { st.q = st.q === null ? null : (st.q + 15) & 15; fired = true; } }
        st.lu = up; st.ld = dn; return fired; } },
      pk(['B', 'QB', 'QA', 'DOWN', 'UP', 'QC', 'QD', 'GND', 'D', 'C', "LOAD'", "CO'", "BO'", 'CLR', 'A', 'VCC'], ['QA', 'QB', 'QC', 'QD', "CO'", "BO'"])),
    Object.assign({ id: '74164', desc: '8-bit serial-in, parallel-out shift register', cat: 'Sequential',
      pinCount: 14, vcc: 14, gnd: 7, verified: true, kind: 'seq',
      note: "On each rising CLK edge the data A AND B enters QA and every bit moves one place toward QH. CLR' LOW clears asynchronously. Undefined until cleared (or shifted full).",
      init(z) { return { q: Array(8).fill(z ? 0 : X), last: X }; },
      eval(read, st) { if (read(9) === 0) st.q = Array(8).fill(0); const q = st.q; return { 3: q[0], 4: q[1], 5: q[2], 6: q[3], 10: q[4], 11: q[5], 12: q[6], 13: q[7] }; },
      clock(read, st) { const clk = read(8); let fired = false;
        if (st.last === 0 && clk === 1) { fired = true; const c = read(9);
          if (c === 1) st.q = [AND(read(1), read(2)), ...st.q.slice(0, 7)]; else if (c === X) st.q = Array(8).fill(X); }
        st.last = clk; return fired; } },
      pk(['A', 'B', 'QA', 'QB', 'QC', 'QD', 'GND', 'CLK', "CLR'", 'QE', 'QF', 'QG', 'QH', 'VCC'], ['QA', 'QB', 'QC', 'QD', 'QE', 'QF', 'QG', 'QH'])),
    Object.assign({ id: '7476', desc: 'Dual JK flip-flop, falling-edge, async preset/clear (modelled as 74LS76)', cat: 'Sequential',
      pinCount: 16, vcc: 5, gnd: 13, verified: true, kind: 'seq',
      note: "Modelled as the negative-edge-triggered 74LS76: on a HIGH-to-LOW CLK edge J,K = 00 holds, 10 sets, 01 resets, 11 toggles. PRE' and CLR' are active-low and asynchronous. The original 7476 is pulse-triggered, so behaviour can differ if J or K change while CLK is HIGH. Q undefined until cleared or preset.",
      ffs: [{ clk: 1, pre: 2, clr: 3, j: 4, k: 16, q: 15, qn: 14 }, { clk: 6, pre: 7, clr: 8, j: 9, k: 12, q: 11, qn: 10 }],
      init(z) { return { q: z ? [0, 0] : [X, X], last: [X, X] }; },
      eval(read, st) { const o = {}; asyncFF(this.ffs, read, st, o); return o; },
      clock(read, st) { const next = st.q.slice(); let fired = false;
        this.ffs.forEach((f, i) => { const clk = read(f.clk);
          if (st.last[i] === 1 && clk === 0 && read(f.clr) === 1 && read(f.pre) === 1) { fired = true;
            const j = read(f.j), k = read(f.k), q = st.q[i];
            next[i] = j === 0 && k === 0 ? q : j === 1 && k === 0 ? 1 : j === 0 && k === 1 ? 0 : j === 1 && k === 1 ? NOT(q) : X; }
          st.last[i] = clk; });
        st.q = next; return fired; } },
      pk(['1CLK', '1PRE', '1CLR', '1J', 'VCC', '2CLK', '2PRE', '2CLR', '2J', '2QN', '2Q', '2K', 'GND', '1QN', '1Q', '1K'], ['1Q', '1QN', '2Q', '2QN'])),
    Object.assign({ id: '7493', desc: '4-bit binary ripple counter (divide-by-2 and divide-by-8), falling-edge clocks', cat: 'Sequential',
      pinCount: 14, vcc: 5, gnd: 10, verified: true, kind: 'seq',
      note: 'CKA clocks QA (/2). CKB clocks QB,QC,QD (/8). For a mod-16 counter wire QA to CKB and clock CKA. R0(1) and R0(2) both HIGH reset to 0. Counts on HIGH-to-LOW edges. Undefined until reset.',
      init(z) { return { q: z ? [0, 0, 0, 0] : [X, X, X, X], last: [X, X], rs: false }; },
      eval(read, st) { if (AND(read(2), read(3)) === 1) { st.q = [0, 0, 0, 0]; st.rs = true; } return { 12: st.q[0], 9: st.q[1], 8: st.q[2], 11: st.q[3] }; },
      clock(read, st) { const held = st.rs || AND(read(2), read(3)) === 1, ca = read(14), cb = read(1), q = st.q.slice(); let fired = false;
        if (!held) {
          if (st.last[0] === 1 && ca === 0) { q[0] = NOT(q[0]); fired = true; }
          if (st.last[1] === 1 && cb === 0) { fired = true; const v = num(q[1], q[2], q[3]), nv = v === null ? null : (v + 1) & 7;
            [1, 2, 3].forEach((k, i) => { q[k] = nv === null ? X : (nv >> i) & 1; }); } }
        st.last = [ca, cb]; st.q = q; st.rs = false; return fired; } },
      pk(['CKB', 'R0(1)', 'R0(2)', 'NC', 'VCC', 'NC', 'NC', 'QC', 'QB', 'GND', 'QD', 'QA', 'NC', 'CKA'], ['QA', 'QB', 'QC', 'QD']))
  ];

  const SEG47 = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'cdefg', 'abc', 'abcdefg', 'abcfg', 'deg', 'cdg', 'bfg', 'adfg', 'defg', ''];
  const asyncFF = (ffs, read, st, o) => ffs.forEach((f, i) => { const c = read(f.clr), p = read(f.pre);
    if (c === 0 && p === 0) { o[f.q] = 1; o[f.qn] = 1; return; }
    if (c === 0) st.q[i] = 0; else if (p === 0) st.q[i] = 1;
    o[f.q] = st.q[i]; o[f.qn] = NOT(st.q[i]); });
  const tt = (d, ins, fixed, outs) => { const rows = [];
    for (let m = 0; m < (1 << ins.length); m++) { const v = Object.assign({}, fixed); ins.forEach((p, i) => { v[p] = (m >> (ins.length - 1 - i)) & 1; });
      const o = d.eval(p => v[p], d.init ? d.init() : {}); rows.push([...ins.map(p => v[p]), ...outs.map(p => o[p])]); } return rows; };
  const count = (n, bits) => Array.from({ length: n }, (_, i) => [i, ...bits.map(b => (i >> b) & 1)]);
  const TABLES = {
    '74138': d => ({ head: ['C', 'B', 'A', 'Y0', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Y7'], rows: tt(d, [3, 2, 1], { 6: 1, 4: 0, 5: 0 }, [15, 14, 13, 12, 11, 10, 9, 7]), note: 'Shown for G1=1, G2A=G2B=0. If disabled, all outputs are 1.' }),
    '7447': d => ({ head: ['D', 'C', 'B', 'A', 'a', 'b', 'c', 'd', 'e', 'f', 'g'], rows: tt(d, [6, 2, 1, 7], { 3: 1, 4: 1, 5: 1 }, [13, 12, 11, 10, 9, 15, 14]), note: 'For LT=BI=RBI=HIGH. LOW = segment lit.' }),
    '74153': () => ({ head: ['G', 'B', 'A', 'Y'], rows: [[1, 'x', 'x', 0], [0, 0, 0, 'C0'], [0, 0, 1, 'C1'], [0, 1, 0, 'C2'], [0, 1, 1, 'C3']] }),
    '74151': () => ({ head: ['G', 'C', 'B', 'A', 'Y', 'W'], rows: [[1, 'x', 'x', 'x', 0, 1], ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => [0, (i >> 2) & 1, (i >> 1) & 1, i & 1, 'D' + i, "D" + i + "'"])] }),
    '7483': () => ({ head: ['C0', 'A4..A1', 'B4..B1', 'C4', 'S4..S1'], rows: [[0, '0101', '0011', 0, '1000'], [0, '1111', '0001', 1, '0000'], [1, '0111', '0111', 0, '1111'], [1, '1111', '1111', 1, '1111']], note: 'Examples: 5+3=8, 15+1=16 (carry), 7+7+1=15, 15+15+1=31.' }),
    '7485': () => ({ head: ['A vs B', 'AltB,AeqB,AgtB', 'OAgtB', 'OAeqB', 'OAltB'], rows: [['A>B', 'x', 1, 0, 0], ['A<B', 'x', 0, 0, 1], ['A=B', '0,1,0', 0, 1, 0], ['A=B', '0,0,1', 1, 0, 0], ['A=B', '1,0,0', 0, 0, 1], ['A=B', '0,0,0', 1, 0, 1]] }),
    '7474': () => ({ head: ['PRE', 'CLR', 'CLK', 'D', 'Q'], rows: [[0, 1, 'x', 'x', 1], [1, 0, 'x', 'x', 0], [1, 1, '↑', 0, 0], [1, 1, '↑', 1, 1], [1, 1, 'else', 'x', 'hold']], note: 'PRE and CLR are active low.' }),
    '7476': () => ({ head: ['PRE', 'CLR', 'CLK', 'J', 'K', 'Q'], rows: [[0, 1, 'x', 'x', 'x', 1], [1, 0, 'x', 'x', 'x', 0], [1, 1, '↓', 0, 0, 'hold'], [1, 1, '↓', 1, 0, 1], [1, 1, '↓', 0, 1, 0], [1, 1, '↓', 1, 1, 'toggle']], note: 'PRE and CLR are active low.' }),
    '7490': () => ({ head: ['Count', 'QD', 'QC', 'QB', 'QA'], rows: count(10, [3, 2, 1, 0]), note: 'BCD count with QA wired to CKB. R9 HIGH sets 9, R0 HIGH clears.' }),
    '7493': () => ({ head: ['Count', 'QD', 'QC', 'QB', 'QA'], rows: count(16, [3, 2, 1, 0]), note: 'Binary count with QA wired to CKB.' }),
    '74161': () => ({ head: ['CLR', 'LOAD', 'ENP·ENT', 'CLK', 'Action'], rows: [[0, 'x', 'x', 'x', 'Clear (async)'], [1, 0, 'x', '↑', 'Load A-D'], [1, 1, '1·1', '↑', 'Count up'], [1, 1, 'other', '↑', 'Hold']], note: 'CLR and LOAD are active low.' }),
    '74191': () => ({ head: ['LOAD', 'CTEN', 'D/U', 'CLK', 'Action'], rows: [[0, 'x', 'x', 'x', 'Load (async)'], [1, 0, 0, '↑', 'Count up'], [1, 0, 1, '↑', 'Count down'], [1, 1, 'x', 'x', 'Hold']], note: 'LOAD and CTEN are active low.' }),
    '74193': () => ({ head: ['CLR', 'LOAD', 'UP', 'DOWN', 'Action'], rows: [[1, 'x', 'x', 'x', 'Clear (async)'], [0, 0, 'x', 'x', 'Load (async)'], [0, 1, '↑', 1, 'Count up'], [0, 1, 1, '↑', 'Count down']], note: 'LOAD is active low, CLR active high.' }),
    '74164': () => ({ head: ['CLR', 'CLK', 'A·B', 'Action'], rows: [[0, 'x', 'x', 'Clear'], [1, '↑', 0, 'Shift in 0'], [1, '↑', 1, 'Shift in 1']], note: 'CLR is active low.' })
  };
  LIB.forEach(d => { if (TABLES[d.id]) d.table = TABLES[d.id]; });
  root.ICLib = { X, NOT, AND, OR, XOR, LIB, get: id => LIB.find(i => i.id === id) };
  if (typeof module !== 'undefined') module.exports = root.ICLib;
})(typeof window !== 'undefined' ? window : globalThis);
