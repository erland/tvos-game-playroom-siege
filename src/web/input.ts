import { NO_INPUT, type Input } from '../core/types';

const DEADZONE = 0.22;

export const gamepads = (): Gamepad[] =>
  Array.from(navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected);

const down = (pad: Gamepad, i: number) => !!pad.buttons[i]?.pressed;

export function padInput(pad: Gamepad): Input {
  let x = pad.axes[0] ?? 0;
  let y = pad.axes[1] ?? 0;
  if (Math.hypot(x, y) < DEADZONE) { x = 0; y = 0; }
  if (down(pad, 14)) x = -1;
  if (down(pad, 15)) x = 1;
  if (down(pad, 12)) y = -1;
  if (down(pad, 13)) y = 1;
  return {
    moveX: x,
    moveY: y,
    fire: down(pad, 0) || down(pad, 7),
    build: down(pad, 1) || down(pad, 2),
  };
}

/** Knapptryck för menyer: bara övergången från släppt till nedtryckt. */
export function createMenuReader() {
  let held = new Set<string>();
  return () => {
    const now = new Set<string>();
    for (const pad of gamepads()) {
      const i = padInput(pad);
      if (i.moveY < -0.5 || i.moveX < -0.5) now.add('prev');
      if (i.moveY > 0.5 || i.moveX > 0.5) now.add('next');
      if (down(pad, 0)) now.add('select');
      if (down(pad, 9)) now.add('start');
    }
    const pressed = new Set([...now].filter((k) => !held.has(k)));
    held = now;
    return pressed;
  };
}

const keys = new Set<string>();
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

export function keyboardInput(): Input {
  const axis = (neg: string[], pos: string[]) =>
    (pos.some((k) => keys.has(k)) ? 1 : 0) - (neg.some((k) => keys.has(k)) ? 1 : 0);
  return {
    moveX: axis(['ArrowLeft', 'KeyA'], ['ArrowRight', 'KeyD']),
    moveY: axis(['ArrowUp', 'KeyW'], ['ArrowDown', 'KeyS']),
    fire: keys.has('Space'),
    build: keys.has('KeyB') || keys.has('KeyE'),
  };
}

export function createTouch() {
  const state: Input = { ...NO_INPUT };
  const zone = document.getElementById('stick-zone')!;
  const stick = document.getElementById('stick')!;
  const knob = document.getElementById('knob')!;
  let finger: number | null = null;
  let originX = 0;
  let originY = 0;

  const release = () => {
    finger = null;
    state.moveX = state.moveY = 0;
    stick.hidden = true;
  };
  zone.addEventListener('pointerdown', (e) => {
    if (finger !== null) return;
    finger = e.pointerId;
    originX = e.clientX;
    originY = e.clientY;
    zone.setPointerCapture(e.pointerId);
    stick.style.left = `${originX}px`;
    stick.style.top = `${originY}px`;
    knob.style.transform = '';
    stick.hidden = false;
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== finger) return;
    let x = (e.clientX - originX) / 55;
    let y = (e.clientY - originY) / 55;
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    state.moveX = x;
    state.moveY = y;
    knob.style.transform = `translate(${x * 45}px, ${y * 45}px)`;
  });
  zone.addEventListener('pointerup', release);
  zone.addEventListener('pointercancel', release);

  const releasers = [release];
  const button = (id: string, key: 'fire' | 'build') => {
    const el = document.getElementById(id)!;
    // Ett snabbt tryck ska räknas även om det börjar och slutar mellan två steg.
    let tapped = false;
    const set = (on: boolean) => {
      state[key] = on;
      if (on) tapped = true;
      el.classList.toggle('down', on);
    };
    el.addEventListener('pointerdown', (e) => { el.setPointerCapture(e.pointerId); set(true); });
    el.addEventListener('pointerup', () => set(false));
    el.addEventListener('pointercancel', () => set(false));
    releasers.push(() => { set(false); tapped = false; });
    return () => {
      const value = state[key] || tapped;
      tapped = false;
      return value;
    };
  };
  const readFire = button('btn-fire', 'fire');
  const readBuild = button('btn-build', 'build');

  return {
    read: (): Input => ({ moveX: state.moveX, moveY: state.moveY, fire: readFire(), build: readBuild() }),
    reset: () => releasers.forEach((r) => r()),
  };
}
