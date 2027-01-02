import type { GameEventType } from '../core/types';

export const VOLUME = 0.08;

/** [starttonhöjd, sluttonhöjd, sekunder, vågform]. Även underlag för tvOS-ljuden. */
export const SOUNDS: Partial<Record<GameEventType, [number, number, number, 'sine' | 'square' | 'triangle' | 'sawtooth']>> = {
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
