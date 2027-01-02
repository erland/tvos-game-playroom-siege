import { describe, expect, it } from 'vitest';
import { botInput, createBot } from '../src/core/ai';
import { CFG, HEIGHT, WIDTH } from '../src/core/config';
import { createGame, score, step } from '../src/core/game';
import { tileCenter } from '../src/core/map';
import { NO_INPUT, type GameState, type Input } from '../src/core/types';

const DT = 1 / 60;
const run = (s: GameState, seconds: number, inputs: Input[] = []) => {
  for (let t = 0; t < seconds - DT / 2; t += DT) step(s, inputs, DT);
};
const quiet = () => {
  const s = createGame(1);
  s.pickups = [];
  s.blockTimer = s.batteryTimer = 1e9;
  return s;
};
const place = (s: GameState, player: number, x: number, y: number) => {
  Object.assign(s.vehicles[player], { x, y });
};

describe('vagnen', () => {
  it('bär högst 8 klossar och blir långsammare med last', () => {
    const s = quiet();
    const v = s.vehicles[0];
    place(s, 0, 400, 400);
    for (let i = 0; i < 12; i++) s.pickups.push({ kind: 'block', x: 400, y: 400 });
    step(s, [], DT);
    expect(v.blocks).toBe(CFG.maxBlocks);
    s.pickups = [];
    const x = v.x;
    run(s, 0.5, [{ ...NO_INPUT, moveX: 1 }]);
    expect(v.x - x).toBeCloseTo(CFG.speed * CFG.fullLoadFactor * 0.5, 0);
  });

  it('går i bitar efter tre träffar och byggs ihop hemma efter 3 sekunder', () => {
    const s = quiet();
    place(s, 0, 400, 100);
    place(s, 1, 600, 100);
    run(s, 1.4, [{ ...NO_INPUT, fire: true }]);
    expect(s.vehicles[1].respawnIn).toBeGreaterThan(0);
    run(s, CFG.respawnSeconds);
    expect(s.vehicles[1].respawnIn).toBe(0);
    expect(s.vehicles[1].x).toBe(s.forts[1].spawn.x);
  });

  it('kryper fram när batteriet är slut', () => {
    const s = quiet();
    place(s, 0, 400, 100);
    s.vehicles[0].battery = 0;
    run(s, 1, [{ ...NO_INPUT, moveX: 1 }]);
    expect(s.vehicles[0].x - 400).toBeCloseTo(CFG.speed * CFG.emptyBatteryFactor, 0);
  });
});

describe('forten', () => {
  it('stoppar även ägarens vagn', () => {
    const s = quiet();
    place(s, 0, tileCenter(4, 8).x, tileCenter(4, 8).y);
    run(s, 1, [{ ...NO_INPUT, moveX: 1 }]);
    expect(s.vehicles[0].x).toBeCloseTo(5 * CFG.tile - CFG.vehicleRadius, 0);
  });

  it('går att skjuta sönder av ägaren, så att man kan ta sig ut', () => {
    const s = quiet();
    const wall = s.forts[0].slots.find((w) => w.col === 5 && w.row === 8)!;
    place(s, 0, tileCenter(4, 8).x, tileCenter(4, 8).y);
    run(s, 1.4, [{ ...NO_INPUT, fire: true }]);
    expect(wall.hp).toBe(0);
  });

  it('byggs aldrig ovanpå den egna vagnen', () => {
    const s = quiet();
    const gap = s.forts[0].slots.find((w) => w.col === 5 && w.row === 7)!;
    s.vehicles[0].blocks = 8;
    place(s, 0, tileCenter(5, 7).x, tileCenter(5, 7).y);
    step(s, [{ ...NO_INPUT, build: true }], DT);
    expect(gap.hp).toBe(0);
  });

  it('en mur kostar 2 klossar och tål tre träffar', () => {
    const s = quiet();
    const gap = s.forts[0].slots.find((w) => w.col === 5 && w.row === 7)!;
    s.vehicles[0].blocks = 3;
    place(s, 0, tileCenter(4, 7).x, tileCenter(4, 7).y);
    step(s, [{ ...NO_INPUT, build: true }], DT);
    expect(gap.hp).toBe(CFG.wallHp);
    expect(s.vehicles[0].blocks).toBe(1);

    place(s, 1, tileCenter(8, 7).x, tileCenter(8, 7).y);
    s.vehicles[1].angle = Math.PI;
    run(s, 1.4, [NO_INPUT, { ...NO_INPUT, fire: true }]);
    expect(gap.hp).toBe(0);
  });

  it('flaggan byter färg efter 5 sekunder och matchen är vunnen', () => {
    const s = quiet();
    place(s, 0, s.forts[1].flag.x, s.forts[1].flag.y);
    place(s, 1, 400, 100);
    run(s, CFG.captureSeconds - 0.1);
    expect(s.over).toBe(false);
    run(s, 0.2);
    expect(s.forts[1].owner).toBe(0);
    expect(s.over).toBe(true);
    expect(s.winner).toBe(0);
  });

  it('ett neutralt läger ger poäng och klossar', () => {
    const s = quiet();
    const b = s.bases[0];
    place(s, 0, (b.col + 1) * CFG.tile, (b.row + 2) * CFG.tile + 30);
    run(s, CFG.captureSeconds + 0.1);
    expect(b.owner).toBe(0);
    expect(score(s, 0)).toBe(CFG.pointsPerBase);
    run(s, 2);
    expect(s.pickups.length + s.vehicles[0].blocks).toBeGreaterThan(0);
  });
});

describe('datorn', () => {
  it('spelar en hel match utan att fastna och når sina mål', () => {
    for (const seed of [1, 2, 3]) {
      const s = createGame(seed);
      const bots = [createBot(0, 'easy', seed), createBot(1, 'normal', seed + 1)];
      let captures = 0;
      let built = 0;
      while (!s.over) {
        step(s, bots.map((b) => botInput(s, b, DT)), DT);
        captures += s.events.filter((e) => e.type === 'capture').length;
        built += s.events.filter((e) => e.type === 'build').length;
        for (const v of s.vehicles) {
          expect(v.x >= 0 && v.x <= WIDTH && v.y >= 0 && v.y <= HEIGHT).toBe(true);
        }
      }
      console.log({ seed, seconds: Math.round(CFG.matchSeconds - s.timeLeft), winner: s.winner, captures, built });
      expect(captures).toBeGreaterThan(0);
    }
  }, 60000);
});
