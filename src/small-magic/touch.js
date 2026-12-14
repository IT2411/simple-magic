// Touch feeds the same frame state as the controller, without pointer lock or fake mouse events.
import './touch.css';

export function createTouchControls(input, { state, start, pause, reset, select, cancel, wake }) {
  const forced = new URLSearchParams(location.search).has('touch');
  if (!forced && !navigator.maxTouchPoints && !matchMedia('(pointer: coarse)').matches) return null;
  document.body.classList.add('touch');
  const root = document.createElement('div');
  root.id = 'touch-controls';
  root.setAttribute('aria-label', 'Touch game controls');
  root.innerHTML = `<div class="touch-top"><button data-action="pause">Pause</button><button data-action="reset">Reset</button><button data-action="cancel">Cancel cut</button></div>
    <div id="touch-stick" aria-label="Move joystick"><i></i><span>MOVE</span></div>
    <div class="touch-actions"><button data-hold="dash">Dash / sprint</button><button data-hold="jump">Jump</button><button data-hold="cast" class="touch-cast">Cast<br><small>hold to charge</small></button></div>
    <div class="touch-spells"><button data-action="prev" aria-label="Previous spell">◀</button><span>Swipe the world to aim</span><button data-action="next" aria-label="Next spell">▶</button></div>`;
  document.body.append(root);
  const stick = root.querySelector('#touch-stick'), knob = stick.querySelector('i');
  const held = new Map(), edges = new Set();
  let movement = { x: 0, y: 0 }, look = { x: 0, y: 0 }, moving = null, looking = null, active = false;
  const available = () => { const s = state(); return s.begun && !s.paused && !s.menu; };
  const release = (id) => {
    const name = held.get(id);
    held.delete(id);
    if (name && ![...held.values()].includes(name)) root.querySelector(`[data-hold="${name}"]`).classList.remove('held');
    if (moving === id) { moving = null; movement = { x: 0, y: 0 }; knob.style.transform = ''; }
    if (looking?.id === id) looking = null;
  };
  const clear = () => { for (const id of held.keys()) release(id); if (moving !== null) release(moving); looking = null; look = { x: 0, y: 0 }; edges.clear(); };
  const capture = (e) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); wake?.(); };
  const moveStick = (e) => {
    const box = stick.getBoundingClientRect(), radius = box.width * 0.36;
    let x = (e.clientX - box.left - box.width / 2) / radius, y = (e.clientY - box.top - box.height / 2) / radius;
    const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }
    movement = { x, y: -y }; knob.style.transform = `translate(${x * radius}px, ${y * radius}px)`;
  };
  stick.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && !forced || !available() || moving !== null) return; capture(e); moving = e.pointerId; moveStick(e); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === moving) { e.preventDefault(); moveStick(e); } });
  for (const button of root.querySelectorAll('[data-hold]')) {
    button.addEventListener('pointerdown', (e) => {
      if (!available()) return;
      capture(e); const name = button.dataset.hold;
      if (![...held.values()].includes(name)) edges.add(name);
      held.set(e.pointerId, name); button.classList.add('held');
    });
  }
  for (const button of root.querySelectorAll('[data-action]')) button.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); });
  root.addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    e.stopPropagation(); wake?.();
    if (action === 'pause') pause();
    else if (available()) { if (action === 'reset') reset(); else if (action === 'cancel') cancel(); else select(action === 'next' ? 1 : -1); }
  });
  // The world remains a swipe surface so menus and buttons can still receive ordinary taps.
  input.el.style.touchAction = 'none';
  input.el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch' || !available() || looking) return;
    capture(e); looking = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  input.el.addEventListener('pointermove', (e) => {
    if (looking?.id !== e.pointerId) return;
    look.x += e.clientX - looking.x; look.y += e.clientY - looking.y;
    looking.x = e.clientX; looking.y = e.clientY; e.preventDefault();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(event, (e) => release(e.pointerId));
  addEventListener('blur', clear);
  addEventListener('resize', clear);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  // A real tap starts/resumes the sandbox and unlocks audio, without asking for mouse lock.
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    active = true; wake?.();
    const s = state();
    if (!s.begun && !s.menu) { start(); e.preventDefault(); }
    else if (s.paused && !s.menu && !root.contains(e.target)) { pause(); e.preventDefault(); }
  });
  input.touch = {
    apply(s) {
      if (!available() || !active && !forced) return;
      const has = (name) => [...held.values()].includes(name);
      s.move.x += movement.x; s.move.y += movement.y;
      const len = Math.hypot(s.move.x, s.move.y); if (len > 1) { s.move.x /= len; s.move.y /= len; }
      s.look.x += look.x * input.sensitivity; s.look.y += look.y * input.sensitivity;
      s.cast = has('cast'); s.jump ||= edges.has('jump'); s.jumpHeld ||= has('jump');
      s.dash ||= edges.has('dash'); s.sprint ||= has('dash'); s.device = 'touch';
      s.any ||= held.size > 0 || moving !== null || looking !== null;
      look = { x: 0, y: 0 }; edges.clear();
    }, clear,
  };
  // UI watches the paused clock as well; held inputs are cleared whenever a panel takes over.
  const sync = () => {
    const s = state(), enabled = available();
    root.hidden = !s.begun || s.menu;
    root.classList.toggle('paused', s.paused);
    const pauseButton = root.querySelector('[data-action="pause"]');
    if (pauseButton.dataset.paused !== String(s.paused)) {
      pauseButton.textContent = s.paused ? 'Resume' : 'Pause'; pauseButton.dataset.paused = String(s.paused);
    }
    if (!enabled) clear();
    requestAnimationFrame(sync);
  };
  sync();
  return input.touch;
}
