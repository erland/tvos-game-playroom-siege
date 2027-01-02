import { expect, it } from 'vitest';
import '../src/core/bridge';

it('bryggan för tvOS kör en match och lämnar ut läget', () => {
  const siege = (globalThis as any).Siege;
  siege.newGame(3, 1);
  for (let i = 0; i < 600; i++) siege.tick([1, 0, 0, 0], 1 / 60);
  const s = JSON.parse(siege.snapshot());
  expect(s.vehicles).toHaveLength(2);
  expect(s.timeLeft).toBeCloseTo(350, 0);
  expect(s.score).toHaveLength(2);
});
