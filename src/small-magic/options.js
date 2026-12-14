import { getLanguage, setLanguage, onLanguageChange, t } from './i18n.js';
import { PRESETS, DEFAULT_PRESET, sanitizeGraphics, saveGraphics, presetName } from './graphics.js';
import './options.css';
export function createPlayerOptions(initial, apply) {
  let config = sanitizeGraphics(initial);
  const root = document.createElement('div'); root.id = 'player-options';
  root.innerHTML = `<div class="player-tools"><button id="language-switch" type="button" data-no-translate></button><button id="graphics-open" type="button" aria-expanded="false" aria-controls="graphics-panel">Graphics</button></div>
    <section id="graphics-panel" role="dialog" aria-labelledby="graphics-title" hidden>
      <div class="graphics-heading"><h2 id="graphics-title">Graphics settings</h2><button id="graphics-close" type="button">Close</button></div>
      <label>Preset<select id="graphics-preset"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="custom" disabled>Custom</option></select></label>
      <div class="fixed-setting"><span>Render scale</span><strong>100% (fixed)</strong></div>
      <div class="fixed-setting"><span>Frame-rate limit</span><strong>60 FPS (fixed)</strong></div>
      <p>Fixed native resolution. No adaptive resolution. Settings apply immediately and are saved.</p>
      <label>Grass density<span><input id="graphics-grass" type="range" min="0" max="100" step="5"><output for="graphics-grass"></output></span></label>
      <label>Flower density<span><input id="graphics-flowers" type="range" min="0" max="100" step="5"><output for="graphics-flowers"></output></span></label>
      <label>Shadow resolution<select id="graphics-shadows"><option value="0">Off</option><option value="512">512</option><option value="1024">1024</option><option value="2048">2048</option><option value="4096">4096</option></select></label>
      <label>Antialiasing<select id="graphics-samples"><option value="0">Off</option><option value="2">2× MSAA</option><option value="4">4× MSAA</option></select></label>
      <label>Sun rays<input id="graphics-rays" type="checkbox"></label>
      <label>Bloom<input id="graphics-bloom" type="checkbox"></label>
      <p>Lower visual detail may help your device approach 60 FPS; performance depends on hardware.</p>
      <button id="graphics-reset" type="button">Reset graphics</button>
    </section>`;
  document.body.append(root);
  // Toolbar interactions belong to the UI, including while the game is waiting for its first tap.
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'keydown', 'keyup', 'wheel']) root.addEventListener(type, (e) => e.stopPropagation());
  const panel = root.querySelector('#graphics-panel'), open = root.querySelector('#graphics-open'), language = root.querySelector('#language-switch');
  const draw = () => {
    root.querySelector('#graphics-preset').value = presetName(config);
    for (const key of Object.keys(config)) {
      const control = root.querySelector(`#graphics-${key}`);
      if (control.type === 'checkbox') control.checked = config[key]; else control.value = config[key];
      const output = root.querySelector(`output[for="graphics-${key}"]`); if (output) output.textContent = `${config[key]}%`;
    }
  };
  const commit = () => { config = sanitizeGraphics(config); saveGraphics(config); apply(config); draw(); };
  const lang = () => { language.textContent = getLanguage() === 'zh' ? 'English' : '中文'; language.setAttribute('aria-label', t(getLanguage() === 'zh' ? 'Switch to English' : 'Switch to Chinese')); };
  language.addEventListener('click', () => setLanguage(getLanguage() === 'zh' ? 'en' : 'zh'));
  onLanguageChange(lang); lang();
  const api = { onOpen: null };
  const close = () => { panel.hidden = true; open.setAttribute('aria-expanded', 'false'); open.focus(); };
  open.addEventListener('click', () => { if (!panel.hidden) return close(); api.onOpen?.(); panel.hidden = false; open.setAttribute('aria-expanded', 'true'); root.querySelector('#graphics-close').focus(); });
  root.querySelector('#graphics-close').addEventListener('click', close);
  root.addEventListener('keydown', (e) => { if (e.code === 'Escape') { e.preventDefault(); close(); } });
  root.querySelector('#graphics-preset').addEventListener('change', (e) => { if (PRESETS[e.target.value]) { config = { ...PRESETS[e.target.value] }; commit(); } });
  for (const key of Object.keys(config)) root.querySelector(`#graphics-${key}`).addEventListener('input', (e) => { config[key] = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value); commit(); });
  root.querySelector('#graphics-reset').addEventListener('click', () => { config = { ...PRESETS[DEFAULT_PRESET] }; commit(); });
  draw(); return api;
}
