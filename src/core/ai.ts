import { CFG } from './config';
import { alive, baseCenter, buildTarget, distance, isFurniture, overlapsTile, wallAt } from './game';
import { tileCenter } from './map';
import { random } from './rng';
import { NO_INPUT, type GameState, type Input, type Vec, type Vehicle } from './types';

export type Difficulty = 'easy' | 'normal';

const LEVELS = {
  /** throttle: hur hårt datorn gasar. fireChance: hur villigt den skjuter. */
  easy: { throttle: 0.6, fireChance: 0.25, think: 0.6, attackAt: 200 },
  normal: { throttle: 0.9, fireChance: 0.8, think: 0.3, attackAt: 90 },
};

interface Goal { at: Vec; reach: number; build?: boolean }

export interface Bot {
  player: number;
  difficulty: Difficulty;
  seed: number;
  clock: number;
  elapsed: number;
  goal: Goal | null;
  path: Vec[];
  fire: boolean;
}

export function createBot(player: number, difficulty: Difficulty, seed = 7): Bot {
  return { player, difficulty, seed, clock: player * 0.15, elapsed: 0, goal: null, path: [], fire: false };
}

export function botInput(state: GameState, bot: Bot, dt: number): Input {
  const me = state.vehicles[bot.player];
  if (!alive(me)) { bot.goal = null; bot.path = []; return NO_INPUT; }
  const level = LEVELS[bot.difficulty];
  bot.elapsed += dt;
  bot.clock -= dt;
  if (bot.clock <= 0) {
    bot.clock = level.think;
    bot.goal = chooseGoal(state, bot, me);
    bot.path = findPath(state, me, bot.goal.at);
    bot.fire = random(bot) < level.fireChance;
  }
  const goal = bot.goal;
  if (!goal) return NO_INPUT;

  while (bot.path.length && distance(me, bot.path[0]) < 14) bot.path.shift();
  let next = bot.path[0] ?? goal.at;
  const arrived = distance(me, goal.at) <= goal.reach;

  let fire = false;
  // En mur i vägen skjuts sönder, även en egen.
  const col = Math.floor(next.x / CFG.tile);
  const row = Math.floor(next.y / CFG.tile);
  const wall = wallAt(state, col, row);
  const blocked = wall !== null && distance(me, next) < CFG.tile * 1.8;

  const enemy = state.vehicles.find((v) => v.id !== me.id && alive(v) && distance(me, v) < 360);

  let moveX = 0;
  let moveY = 0;
  if (blocked || !arrived) {
    const d = distance(me, next) || 1;
    // Vänd mot muren utan att köra in i den.
    const gas = blocked && d < CFG.tile * 1.2 ? 0.2 : level.throttle;
    moveX = ((next.x - me.x) / d) * gas;
    moveY = ((next.y - me.y) / d) * gas;
  }
  if (blocked) {
    fire = true;
  } else if (enemy && bot.fire) {
    const d = distance(me, enemy);
    // Stanna till och sikta när målet står stilla nära vagnen.
    if (arrived) {
      moveX = ((enemy.x - me.x) / d) * 0.2;
      moveY = ((enemy.y - me.y) / d) * 0.2;
    }
    const toEnemy = Math.atan2(enemy.y - me.y, enemy.x - me.x);
    fire = Math.cos(toEnemy - me.angle) > 0.9 && !ownWallBetween(state, me, enemy);
  }

  const build = !!goal.build && me.blocks >= CFG.wallCost && buildTarget(state, me) !== null
    && !me.buildHeld;
  return { moveX, moveY, fire, build };
}

function chooseGoal(state: GameState, bot: Bot, me: Vehicle): Goal {
  const nearest = <T extends Vec>(items: T[]) =>
    items.slice().sort((a, b) => distance(me, a) - distance(me, b))[0];

  const home = state.forts.find((f) => f.home === me.id)!;

  // Försvara flaggan när den håller på att erövras.
  if (home.capture > 0.1) return { at: home.flag, reach: 30 };

  if (me.battery < 15) {
    const battery = nearest(state.pickups.filter((p) => p.kind === 'battery'));
    return battery ? { at: battery, reach: 4 } : { at: home.flag, reach: 30 };
  }

  const gaps = home.owner === me.id ? home.slots.filter((s) => s.hp === 0 && !overlapsTile(me, s.col, s.row))
    : [];
  if (gaps.length > 2 && me.blocks >= 4) {
    const spots = gaps.map((s) => ({ ...tileCenter(s.col, s.row), s }));
    const spot = nearest(spots);
    return { at: spot, reach: CFG.buildReach - 20, build: true };
  }

  const blocks = state.pickups.filter((p) => p.kind === 'block');
  if (me.blocks < 4 && blocks.length && distance(me, nearest(blocks)) < 600) {
    return { at: nearest(blocks), reach: 4 };
  }

  const base = nearest(
    state.bases.filter((b) => b.owner !== me.id).map((b) => ({ ...baseCenter(b), b })),
  );
  const enemyFort = state.forts.find((f) => f.owner !== me.id);
  if (enemyFort && (!base || bot.elapsed > LEVELS[bot.difficulty].attackAt)) {
    return { at: enemyFort.flag, reach: 20 };
  }
  if (base) return { at: base, reach: CFG.baseCaptureRadius - 25 };
  return { at: home.flag, reach: 30 };
}

/** Så att datorn inte skjuter sönder sitt eget fort i onödan. */
function ownWallBetween(state: GameState, me: Vehicle, to: Vec): boolean {
  const steps = Math.ceil(distance(me, to) / (CFG.tile / 4));
  for (let i = 1; i <= steps; i++) {
    const x = me.x + ((to.x - me.x) * i) / steps;
    const y = me.y + ((to.y - me.y) * i) / steps;
    if (wallAt(state, Math.floor(x / CFG.tile), Math.floor(y / CFG.tile))?.fort.owner === me.id) return true;
  }
  return false;
}

/**
 * Kortaste vägen på rutnätet. Murar kostar extra (de kan skjutas sönder), helst
 * inte de egna. Möbler och läger går inte att passera.
 */
export function findPath(state: GameState, me: Vehicle, to: Vec): Vec[] {
  const { cols, rows, tile } = CFG;
  const index = (c: number, r: number) => r * cols + c;
  const start = index(Math.floor(me.x / tile), Math.floor(me.y / tile));
  const goalCol = Math.floor(to.x / tile);
  const goalRow = Math.floor(to.y / tile);

  const cost = new Array<number>(cols * rows).fill(Infinity);
  const from = new Array<number>(cols * rows).fill(-1);
  const open = [start];
  cost[start] = 0;
  let best = start;
  let bestH = Infinity;

  while (open.length) {
    let pick = 0;
    for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[pick]]) pick = i;
    const current = open.splice(pick, 1)[0];
    const c = current % cols;
    const r = Math.floor(current / cols);
    const h = Math.abs(c - goalCol) + Math.abs(r - goalRow);
    if (h < bestH) { bestH = h; best = current; }
    if (h === 0) break;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      if (isFurniture(state, nc, nr)) continue;
      const wall = wallAt(state, nc, nr);
      const step = wall ? 1 + wall.slot.hp * (wall.fort.owner === me.id ? 6 : 3) : 1;
      const n = index(nc, nr);
      if (cost[current] + step >= cost[n]) continue;
      cost[n] = cost[current] + step;
      from[n] = current;
      if (!open.includes(n)) open.push(n);
    }
  }

  const path: Vec[] = [];
  for (let n = best; n !== start && n >= 0; n = from[n]) {
    path.unshift(tileCenter(n % cols, Math.floor(n / cols)));
  }
  if (bestH === 0) path.push(to);
  return path;
}
