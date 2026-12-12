// UI smoke test. Needs `npm i jsdom` (dev only); run: node scripts/ui-smoke.js
// Edit `dir` below if the project is not at that path.
const {JSDOM}=require('jsdom'); const fs=require('fs'); const dir=require('path').join(__dirname,'..')+'/';
const html=fs.readFileSync(dir+'index.html','utf8').replace(/<script src="([^"]+)"><\/script>/g,(m,f)=>`<script>${fs.readFileSync(dir+f,'utf8')}</script>`);
const errs=[]; const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'http://localhost/',
 beforeParse(w){ w.HTMLDialogElement.prototype.showModal=function(){this.open=true}; w.HTMLDialogElement.prototype.close=function(){this.open=false}; w.prompt=()=>'MYLED';
  w.HTMLCanvasElement.prototype.getContext=()=>null; w.addEventListener('error',e=>errs.push('ERR '+e.message)); w.requestAnimationFrame=f=>{f();return 1}; }});
const w=dom.window,d=w.document,$=id=>d.getElementById(id),R=document=>0; const click=e=>e.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const inp=(id,v)=>{const e=$(id);e.value=v;e.dispatchEvent(new w.Event('input',{bubbles:true}));e.dispatchEvent(new w.Event('change',{bubbles:true}));};
const rs=()=>w.document.documentElement.style, ok=(n,c)=>console.log((c?'PASS ':'FAIL ')+n);
ok('no script errors on load',!errs.length); if(errs.length)console.log(errs);
ok('no external requests (fonts) in index.html',!/https?:\/\//.test(fs.readFileSync(dir+'index.html','utf8')));
// experiments all load and render
let bad=0; w.Experiments.forEach(e=>{ try{ w.eval(`loadExp('${e.id}')`); if(!d.querySelectorAll('#parts .part').length) bad++; }catch(x){bad++;console.log(e.id,x.message)} }); ok('all '+w.Experiments.length+' experiments load',!bad);
// appearance: tokens
click($('openAppearance')); ok('appearance dialog opens',$('appearanceDialog').open);
inp('apAccent','#ff0000'); ok('accent token set',rs().getPropertyValue('--accent')==='#ff0000');
inp('apIc','#fafafa'); ok('IC fill token + auto text contrast',rs().getPropertyValue('--ic-fill')==='#fafafa' && rs().getPropertyValue('--ic-text')==='#0f1a26');
inp('apWireMode','single'); ok('wire mode attribute',d.documentElement.dataset.wiremode==='single');
inp('apPalette','neon'); ok('wire palette attribute',d.documentElement.dataset.wirepalette==='neon');
inp('apWidth','5'); inp('apRadius','2'); ok('width/radius tokens',rs().getPropertyValue('--wire-width')==='5px' && rs().getPropertyValue('--wire-radius')==='2');
inp('apPattern','dots'); ok('pattern token',/radial/.test(rs().getPropertyValue('--board-pattern')));
inp('apPreset','blueprint'); ok('preset applies',rs().getPropertyValue('--board-bg')==='#0a3c6e');
inp('apPreset','paper'); ok('light preset sets theme + clears colours',d.documentElement.dataset.theme==='light' && rs().getPropertyValue('--board-bg')==='');
w.eval("loadExp('half-adder')"); const stroke=d.querySelector('#wires path.wc'); ok('wires redraw after appearance change',!!stroke);
const saved=JSON.parse(w.localStorage.getItem('digitalTrainerAppearanceV2')); ok('appearance persisted',saved.theme==='light'&&saved.pattern==='dots');
click($('apReset')); ok('reset restores dark theme and clears overrides',d.documentElement.dataset.theme==='dark'&&rs().getPropertyValue('--accent')==='');
// theme button sync
click($('bTheme')); ok('theme button flips theme',d.documentElement.dataset.theme==='light'); click($('bTheme'));
// view toggles
click($('uiGridToggle')); ok('grid toggle hides grid',$('board').classList.contains('ui-grid-hidden')); click($('uiGridToggle'));
click($('uiFocusToggle')); ok('focus mode',d.body.classList.contains('ui-focus-mode')); click($('uiFocusToggle'));
// monitor + dashboard + learning
w.eval("loadExp('mod10-seg')"); click($('uiMonitorToggle')); ok('monitor opens with pin rows',d.querySelectorAll('#uiPinReadings tr').length>10);
const clk=[...d.querySelectorAll('[data-act="pulse"]')][0]; click(clk); click(clk);
const rows=[...d.querySelectorAll('#uiPinReadings .ui-pin-value')].map(e=>e.textContent).join(''); ok('monitor updates after clock pulses ('+rows+')',rows.length>10);
click($('openDashboard')); ok('dashboard shows counts + health',/\d/.test($('uiStatParts').textContent)&&$('uiHealth').children.length>0);
click($('openLearning')); ok('learning mode lists every experiment',d.querySelectorAll('#uiLessonGrid article').length===w.Experiments.length);
const cb=d.querySelector('[data-done]'); cb.checked=true; cb.dispatchEvent(new w.Event('change',{bubbles:true})); ok('lesson progress saved',/1 of/.test($('uiProgress').textContent));
w.eval("loadExp('half-adder')"); click(d.querySelector('[data-load-example="mod6"]')); ok('lesson button loads that circuit and closes the dialog',w.eval('C.ics[0].type')==='7490'&&!$('uiLearning').open);
// auto clock keeps counter state (no rebuild)
w.eval("loadExp('mod10')"); const pulse=d.querySelector('[data-act="pulse"]'); click(pulse); click(pulse); click(pulse);
const rd=()=>w.eval("(()=>{const i=C.ics[0].id,o=TrainerApp.sim.out;return o[i+'.12']+','+o[i+'.9']})()"); const before=rd(); click(d.querySelector('[data-act="auto"]')); const after=rd();
ok('toggling Auto does not reset the counter ('+before+' -> '+after+')',before===after&&before==='1,1'); click(d.querySelector('[data-act="auto"]'));
// import of broken file reports dropped wires
const c=JSON.parse(JSON.stringify(w.eval('C'))); c.wires.push(['zz.1','u2.1']); w.eval(`load(Store.check(${JSON.stringify(c)}))`); ok('invalid wire reported on load',/invalid wire/.test($('status').textContent));
console.log('errors:',errs.length?errs:'none');
