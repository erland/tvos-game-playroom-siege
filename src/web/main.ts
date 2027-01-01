import './style.css';
import { botInput, createBot, type Bot, type Difficulty } from '../core/ai';
import { createGame, score, step } from '../core/game';
import { NO_INPUT, type GameState, type Input } from '../core/types';
import { play, unlockAudio } from './audio';
import { createMenuReader, createTouch, gamepads, keyboardInput, padInput } from './input';
import { createRenderer } from './render';
import { S } from './strings';

type Mode = { players: 1; difficulty: Difficulty } | { players: 2; pads: [number, number] };
type Screen = 'menu' | 'playing' | 'paused' | 'end';

const STEP = 1 / 60;
const $ = (id: string) => document.getElementById(id)!;
const renderer = createRenderer($('game') as HTMLCanvasElement);
const touch = createTouch();
const readMenu = createMenuReader();

let screen: Screen = 'menu';
let mode: Mode = { players: 1, difficulty: 'easy' };
// Bakom menyn spelar datorn mot sig själv.
let state: GameState = createGame(Date.now() | 0);
let bots: Bot[] = [createBot(0, 'normal', 1), createBot(1, 'normal', 2)];
let usingTouch = matchMedia('(pointer: coarse)').matches;
let accumulator = 0;
let last = performance.now();

addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (e.pointerType === 'touch') { usingTouch = true; syncControls(); }
});
addEventListener('keydown', (e) => {
  unlockAudio();
  if (e.code !== 'Escape') return;
  if (screen === 'playing') pause();
  else if (screen === 'paused') resume();
});
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('gamepadconnected', () => { if (screen === 'menu') showMenu(); });
addEventListener('gamepaddisconnected', () => { if (screen === 'menu') showMenu(); });
$('btn-pause').addEventListener('click', () => pause());

function syncControls() {
  const inMatch = screen === 'playing';
  const show = inMatch && mode.players === 1 && usingTouch;
  if ($('touch').hidden === show) { $('touch').hidden = !show; touch.reset(); }
  $('btn-pause').hidden = !inMatch;
}

interface Choice { label: string; action: () => void; disabled?: boolean }

function panel(title: string, lines: string[], choices: Choice[], tag: 'h1' | 'h2' = 'h2') {
  const overlay = $('overlay');
  const previous = [...overlay.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
  const box = document.createElement('div');
  box.className = 'panel';
  const heading = document.createElement(tag);
  heading.textContent = title;
  box.append(heading);
  for (const c of choices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = c.label;
    button.disabled = !!c.disabled;
    button.addEventListener('click', () => { unlockAudio(); c.action(); });
    box.append(button);
  }
  lines.forEach((line, i) => {
    const p = document.createElement('p');
    p.textContent = line;
    if (i > 0) p.className = 'small';
    box.append(p);
  });
  overlay.replaceChildren(box);
  overlay.hidden = false;
  const buttons = [...box.querySelectorAll('button')];
  const focus = buttons[previous] && !buttons[previous].disabled ? buttons[previous] : buttons.find((b) => !b.disabled);
  focus?.focus();
}

function showMenu() {
  screen = 'menu';
  const pads = gamepads();
  const two = pads.length >= 2;
  panel(S.title, [S.howTo, S.tagline, `${S.pads(pads.length)}. ${two ? '' : S.wakePads}`, S.keys], [
    { label: `${S.onePlayer}: ${S.easy}`, action: () => start({ players: 1, difficulty: 'easy' }) },
    { label: `${S.onePlayer}: ${S.normal}`, action: () => start({ players: 1, difficulty: 'normal' }) },
    {
      label: two ? S.twoPlayers : S.needTwoPads,
      disabled: !two,
      action: () => {
        const now = gamepads();
        if (now.length >= 2) start({ players: 2, pads: [now[0].index, now[1].index] });
        else showMenu();
      },
    },
  ], 'h1');
  syncControls();
}

function start(next: Mode) {
  mode = next;
  const seed = Date.now() | 0;
  state = createGame(seed);
  bots = next.players === 1 ? [createBot(1, next.difficulty, seed)] : [];
  renderer.clear();
  resume();
}

function resume() {
  if (mode.players === 2) {
    const present = gamepads().map((p) => p.index);
    if (!mode.pads.every((i) => present.includes(i))) {
      // En ny kontroll får ett nytt nummer, så dela ut dem på nytt.
      if (present.length < 2) return pause(S.padLost, true);
      mode.pads = [present[0], present[1]];
    }
  }
  screen = 'playing';
  accumulator = 0;
  $('overlay').hidden = true;
  (document.activeElement as HTMLElement | null)?.blur();
  syncControls();
}

function pause(reason?: string, force = false) {
  if (screen !== 'playing' && !force) return;
  screen = 'paused';
  panel(S.paused, reason ? [reason] : [], [
    { label: S.resume, action: resume },
    { label: S.quit, action: quit },
  ]);
  syncControls();
}

function quit() {
  state = createGame(Date.now() | 0);
  bots = [createBot(0, 'normal', 1), createBot(1, 'normal', 2)];
  mode = { players: 1, difficulty: 'easy' };
  renderer.clear();
  showMenu();
}

function showEnd() {
  screen = 'end';
  const w = state.winner;
  const title = w === null ? S.draw
    : mode.players === 2 ? S.wins(S.names[w]) : w === 0 ? S.youWin : S.youLose;
  const again = mode;
  panel(title, [S.result(score(state, 0), score(state, 1))], [
    { label: S.again, action: () => start(again) },
    { label: S.quit, action: quit },
  ]);
  syncControls();
}

function humanInput(player: number): Input {
  const pads = gamepads();
  if (mode.players === 2) {
    const pad = pads.find((p) => p.index === (mode as { pads: number[] }).pads[player]);
    return pad ? padInput(pad) : NO_INPUT;
  }
  // Ensam: tangentbord, touch och valfri handkontroll styr samma vagn.
  const sources = [keyboardInput(), ...pads.map(padInput)];
  if (pads.some((p) => p.buttons.some((b) => b.pressed)) && usingTouch) {
    usingTouch = false;
    syncControls();
  }
  if (usingTouch) sources.push(touch.read());
  return sources.reduce((a, b) => ({
    moveX: Math.abs(b.moveX) > Math.abs(a.moveX) ? b.moveX : a.moveX,
    moveY: Math.abs(b.moveY) > Math.abs(a.moveY) ? b.moveY : a.moveY,
    fire: a.fire || b.fire,
    build: a.build || b.build,
  }), NO_INPUT);
}

function menuControls() {
  const pressed = readMenu();
  if (screen === 'playing') {
    if (pressed.has('start')) pause();
    return;
  }
  if (screen === 'paused' && pressed.has('start')) return resume();
  const buttons = [...$('overlay').querySelectorAll('button')].filter((b) => !b.disabled);
  const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
  const move = pressed.has('next') ? 1 : pressed.has('prev') ? -1 : 0;
  if (move) buttons[(index + move + buttons.length) % buttons.length]?.focus();
  if (pressed.has('select')) buttons[index]?.click();
}

let padCount = 0;

function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  // Alla webbläsare skickar inte anslutningshändelser pålitligt.
  const count = gamepads().length;
  if (count !== padCount) {
    padCount = count;
    if (screen === 'menu') showMenu();
  }
  if (screen === 'playing' && mode.players === 2) {
    const present = gamepads().map((p) => p.index);
    if (!mode.pads.every((i) => present.includes(i))) pause(S.padLost);
  }
  menuControls();

  if (screen === 'playing' || screen === 'menu') {
    accumulator += dt;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const inputs: Input[] = [NO_INPUT, NO_INPUT];
      for (const bot of bots) inputs[bot.player] = botInput(state, bot, STEP);
      if (screen === 'playing') {
        if (mode.players === 1) inputs[0] = humanInput(0);
        else inputs.splice(0, 2, humanInput(0), humanInput(1));
      }
      step(state, inputs, STEP);
      renderer.effects(state.events);
      if (screen === 'playing') state.events.forEach((e) => play(e.type));
      if (state.over) {
        if (screen === 'playing') showEnd();
        else {
          state = createGame(now | 0);
          bots = [createBot(0, 'normal', 1), createBot(1, 'normal', 2)];
        }
        break;
      }
    }
  }

  const humans = screen === 'menu' ? [] : mode.players === 2 ? [0, 1] : [0];
  const labels = mode.players === 1 && screen !== 'menu' ? [S.names[0], S.computer] : S.names;
  renderer.draw(state, humans, labels, now / 1000, screen === 'paused' ? 0 : dt);
  requestAnimationFrame(frame);
}

showMenu();
requestAnimationFrame(frame);
