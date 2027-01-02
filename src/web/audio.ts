import type { GameEventType } from '../core/types';
import { SOUNDS, VOLUME } from './sounds';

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
  gain.gain.setValueAtTime(VOLUME, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
  osc.connect(gain).connect(context.destination);
  osc.start(now);
  osc.stop(now + seconds);
}
