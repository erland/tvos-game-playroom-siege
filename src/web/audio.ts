import type { GameEventType } from '../core/types';

/** Enkla syntetiska ljud så att inga ljudfiler behövs. */
const SOUNDS: Partial<Record<GameEventType, [number, number, number, OscillatorType]>> = {
  // [starttonhöjd, sluttonhöjd, sekunder, vågform]
  shot: [420, 180, 0.08, 'square'],
  bounce: [300, 500, 0.06, 'sine'],
  hit: [180, 90, 0.15, 'triangle'],
  wallHit: [140, 110, 0.07, 'square'],
  wallBreak: [220, 50, 0.3, 'sawtooth'],
  broken: [500, 60, 0.5, 'sawtooth'],
  respawn: [200, 700, 0.35, 'triangle'],
  pickup: [660, 990, 0.08, 'sine'],
  charge: [300, 900, 0.25, 'sine'],
  build: [260, 520, 0.18, 'triangle'],
  capture: [523, 1046, 0.5, 'triangle'],
  end: [392, 784, 0.9, 'triangle'],
};

let context: AudioContext | null = null;

/** Safari kräver att ljudet väcks av en tryckning. */
export function unlockAudio() {
  context ??= new AudioContext();
  void context.resume();
}

export function play(type: GameEventType) {
  const sound = SOUNDS[type];
  if (!sound || !context || context.state !== 'running') return;
  const [from, to, seconds, wave] = sound;
  const now = context.currentTime;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(to, now + seconds);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
  osc.connect(gain).connect(context.destination);
  osc.start(now);
  osc.stop(now + seconds);
}
