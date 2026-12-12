/* appearance.js - the Customize window. Only overrides design tokens (CSS variables) defined in ui-enhancements.css;
   a colour left at its default is removed from <html>, so the dark/light theme keeps control of it. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), root = document.documentElement, KEY = 'digitalTrainerAppearanceV2';
  const COLORS = { accent: ['--accent', 'apAccent'], accent2: ['--accent-secondary', 'apAccent2'], high: ['--logic-high', 'apHigh'], low: ['--logic-low', 'apLow'],
    undef: ['--logic-undefined', 'apUndefined'], bg: ['--app-bg', 'apBg'], panel: ['--panel-bg', 'apPanel'], board: ['--board-bg', 'apBoard'],
    ic: ['--ic-fill', 'apIc'], icBorder: ['--ic-border', 'apIcBorder'], wire: ['--wire-color', 'apWire'], led: ['--led-color', 'apLed'] };
  const G1 = 'linear-gradient(var(--grid-line) 1px,transparent 1px),linear-gradient(90deg,var(--grid-line) 1px,transparent 1px)';
  const PATTERNS = { grid: [G1, '24px'], cross: [G1, '12px'], dots: ['radial-gradient(var(--grid-line) 1.4px,transparent 1.7px)', '20px'], plain: ['none', '24px'] };
  const base = () => ({ colors: {}, theme: '', pattern: 'grid', wireMode: 'palette', palette: 'vivid', width: 3.5, radius: 7, font: '', density: 'normal', shape: 'normal', logo: '', image: '' });
  const PRESETS = {
    lab: {},
    blueprint: { colors: { bg: '#0b2a4a', panel: '#0f3a63', board: '#0a3c6e', ic: '#0a2342', icBorder: '#9bd1ff', wire: '#ffffff', accent: '#4da3ff', accent2: '#9bd1ff' }, pattern: 'grid', wireMode: 'single' },
    pcb: { colors: { bg: '#0c1a15', panel: '#12261f', board: '#1b4d3e', ic: '#20262d', icBorder: '#6d7d8a', accent: '#27c27a', accent2: '#9fd8c0' }, pattern: 'dots', palette: 'classic' },
    paper: { theme: 'light', pattern: 'dots', palette: 'classic' },
    contrast: { colors: { bg: '#000000', panel: '#0b0b0b', board: '#000000', ic: '#1a1a1a', icBorder: '#ffffff', accent: '#ffd400', accent2: '#00e5ff', high: '#00ff66', low: '#ff3355', undef: '#ffe600', wire: '#ffffff' }, pattern: 'plain', wireMode: 'logic', width: 4.5 }
  };
  let S = base(); try { S = Object.assign(base(), JSON.parse(localStorage.getItem(KEY) || '{}')); S.colors = S.colors || {}; } catch (e) { }
  const lum = h => { h = (h || '').trim().replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); if (!/^[0-9a-f]{6}$/i.test(h)) return 0;
    const n = parseInt(h, 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const msg = t => { if ($('apMsg')) $('apMsg').textContent = t || ''; };
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); msg(''); } catch (e) { msg('Browser storage is full: the logo/image works for this session but will not be remembered. Try a smaller image.'); } }
  function apply(persist = true) {
    const st = root.style;
    Object.values(COLORS).forEach(([v], i) => { const k = Object.keys(COLORS)[i]; S.colors[k] ? st.setProperty(v, S.colors[k]) : st.removeProperty(v); });
    const [pat, size] = PATTERNS[S.pattern] || PATTERNS.grid; st.setProperty('--board-pattern', pat); st.setProperty('--grid-size', size);
    S.image ? st.setProperty('--board-image', `url(${JSON.stringify(S.image)})`) : st.removeProperty('--board-image');
    root.dataset.wiremode = S.wireMode; root.dataset.wirepalette = S.palette;
    st.setProperty('--wire-width', S.width + 'px'); st.setProperty('--wire-radius', S.radius);
    S.font ? st.setProperty('--ui-font', S.font) : st.removeProperty('--ui-font');
    if (S.theme && root.dataset.theme !== S.theme) root.dataset.theme = S.theme;
    document.body.classList.toggle('compact-ui', S.density === 'compact'); document.body.classList.toggle('round-ui', S.shape === 'round');
    st.setProperty('--ic-text', lum(getComputedStyle(root).getPropertyValue('--ic-fill')) > .55 ? '#0f1a26' : '#eef3f7');
    const logo = document.querySelector('.brandbox .logo');
    if (logo) { logo.textContent = ''; if (S.logo) { const i = document.createElement('img'); i.alt = 'Logo'; i.src = S.logo; i.style.cssText = 'width:30px;height:30px;object-fit:contain'; logo.append(i); } else logo.textContent = '▦'; }
    if (persist) save(); sync(); window.dispatchEvent(new CustomEvent('appearance-change'));
  }
  function sync() {
    const cs = getComputedStyle(root);
    Object.entries(COLORS).forEach(([k, [v, id]]) => { const el = $(id); if (el) { const c = (S.colors[k] || cs.getPropertyValue(v)).trim(); if (/^#[0-9a-f]{6}$/i.test(c)) el.value = c; } });
    [['apPattern', S.pattern], ['apWireMode', S.wireMode], ['apPalette', S.palette], ['apFont', S.font], ['apDensity', S.density], ['apShape', S.shape], ['apTheme', root.dataset.theme || 'dark']]
      .forEach(([id, v]) => { if ($(id)) $(id).value = v; });
    if ($('apWidth')) { $('apWidth').value = S.width; $('apWidthV').textContent = S.width + ' px'; }
    if ($('apRadius')) { $('apRadius').value = S.radius; $('apRadiusV').textContent = S.radius + ' px'; }
  }
  function fit(file, max, type) { // downscale so the data URL stays small enough for localStorage
    return new Promise((res, rej) => { const r = new FileReader(); r.onerror = () => rej(new Error('read')); r.onload = () => { const im = new Image(); im.onerror = () => rej(new Error('image'));
      im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL(type, .82)); }; im.src = r.result; }; r.readAsDataURL(file); });
  }
  const onFile = (id, key, max, type) => $(id) && $(id).addEventListener('change', e => { const f = e.target.files[0]; if (!f) return;
    if (!f.type.startsWith('image/') || f.size > 8e6) { msg('Choose an image smaller than 8 MB.'); return; }
    fit(f, max, type).then(u => { S[key] = u; apply(); }).catch(() => msg('That image could not be read.')); });
  Object.entries(COLORS).forEach(([k, [, id]]) => $(id) && $(id).addEventListener('input', e => { S.colors[k] = e.target.value; apply(); }));
  [['apPattern', 'pattern'], ['apWireMode', 'wireMode'], ['apPalette', 'palette'], ['apFont', 'font'], ['apDensity', 'density'], ['apShape', 'shape']]
    .forEach(([id, k]) => $(id) && $(id).addEventListener('change', e => { S[k] = e.target.value; apply(); }));
  $('apTheme')?.addEventListener('change', e => { S.theme = e.target.value; root.dataset.theme = S.theme; apply(); });
  $('apWidth')?.addEventListener('input', e => { S.width = +e.target.value; apply(); });
  $('apRadius')?.addEventListener('input', e => { S.radius = +e.target.value; apply(); });
  $('apPreset')?.addEventListener('change', e => { const p = PRESETS[e.target.value]; if (!p) return; const keep = { logo: S.logo, image: S.image, font: S.font, density: S.density, shape: S.shape };
    S = Object.assign(base(), keep, p); S.colors = Object.assign({}, p.colors || {}); apply(); });
  $('apClearImage')?.addEventListener('click', () => { S.image = ''; apply(); });
  $('apReset')?.addEventListener('click', () => { S = base(); S.theme = 'dark'; root.dataset.theme = 'dark'; ['apLogo', 'apImage'].forEach(i => { if ($(i)) $(i).value = ''; }); apply(); });
  onFile('apLogo', 'logo', 256, 'image/png'); onFile('apImage', 'image', 1600, 'image/jpeg');
  $('openAppearance')?.addEventListener('click', () => { sync(); $('appearanceDialog').showModal(); });
  [$('apClose'), $('apDone')].forEach(b => b && b.addEventListener('click', () => $('appearanceDialog').close()));
  // keep the dialog and storage in step when the toolbar Theme button flips light/dark
  new MutationObserver(() => { if (S.theme !== root.dataset.theme) { S.theme = root.dataset.theme; save(); } sync(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  apply(false);
})();
