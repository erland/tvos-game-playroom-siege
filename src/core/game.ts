import { CFG, HEIGHT, WIDTH } from './config';
import { playroom, tileCenter } from './map';
import { random } from './rng';
import {
  NO_INPUT, type Base, type Fort, type GameEventType, type GameState, type Input,
  type Shot, type Vec, type Vehicle, type WallSlot,
} from './types';

export function createGame(seed = 1): GameState {
  const map = playroom();
  const state: GameState = {
    ...map,
    vehicles: map.forts.map((f, id) => ({
      id, x: f.spawn.x, y: f.spawn.y, angle: id === 0 ? 0 : Math.PI,
      blocks: 0, battery: CFG.batteryMax, hits: 0, respawnIn: 0,
      invulnerable: 0, cooldown: 0, buildHeld: false, moving: false,
    })),
    shots: [],
    pickups: [],
    timeLeft: CFG.matchSeconds,
    blockTimer: 0,
    batteryTimer: CFG.batterySpawnSeconds,
    seed,
    over: false,
    winner: null,
    events: [],
  };
  for (let i = 0; i < 5; i++) spawnPair(state, 'block');
  return state;
}

export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

export const alive = (v: Vehicle) => v.respawnIn <= 0;

export const baseCenter = (b: Base): Vec => ({
  x: (b.col + 1) * CFG.tile,
  y: (b.row + 1) * CFG.tile,
});

/** Möbler och läger: fasta för alla. */
export function isFurniture(state: GameState, col: number, row: number): boolean {
  if (col < 0 || row < 0 || col >= CFG.cols || row >= CFG.rows) return true;
  const inside = (c: number, r: number, w: number, h: number) =>
    col >= c && col < c + w && row >= r && row < r + h;
  return state.obstacles.some((o) => inside(o.col, o.row, o.w, o.h))
    || state.bases.some((b) => inside(b.col, b.row, 2, 2));
}

export function wallAt(state: GameState, col: number, row: number): { fort: Fort; slot: WallSlot } | null {
  for (const fort of state.forts) {
    for (const slot of fort.slots) {
      if (slot.hp > 0 && slot.col === col && slot.row === row) return { fort, slot };
    }
  }
  return null;
}

/** Murar stoppar alla, även ägaren. Den som byggt in sig får skjuta sig ut. */
export function isSolid(state: GameState, col: number, row: number): boolean {
  return isFurniture(state, col, row) || wallAt(state, col, row) !== null;
}

export function overlapsTile(v: Vec, col: number, row: number): boolean {
  const t = CFG.tile;
  const nx = Math.min((col + 1) * t, Math.max(col * t, v.x));
  const ny = Math.min((row + 1) * t, Math.max(row * t, v.y));
  return Math.hypot(v.x - nx, v.y - ny) < CFG.vehicleRadius;
}

export function score(state: GameState, player: number): number {
  const forts = state.forts.filter((f) => f.owner === player && f.home !== player).length;
  const bases = state.bases.filter((b) => b.owner === player).length;
  return forts * CFG.pointsPerFort + bases * CFG.pointsPerBase;
}

export function step(state: GameState, inputs: Input[], dt: number): void {
  state.events = [];
  if (state.over) return;

  state.timeLeft = Math.max(0, state.timeLeft - dt);
  for (const v of state.vehicles) stepVehicle(state, v, inputs[v.id] ?? NO_INPUT, dt);
  separateVehicles(state);
  state.shots = state.shots.filter((s) => stepShot(state, s, dt));
  collectPickups(state);
  spawnPickups(state, dt);
  stepCaptures(state, dt);
  checkEnd(state);
}

function emit(state: GameState, type: GameEventType, at: Vec, player: number) {
  state.events.push({ type, x: at.x, y: at.y, player });
}

function stepVehicle(state: GameState, v: Vehicle, input: Input, dt: number) {
  const buildPressed = input.build && !v.buildHeld;
  v.buildHeld = input.build;

  if (!alive(v)) {
    v.respawnIn -= dt;
    if (v.respawnIn <= 0) respawn(state, v);
    return;
  }
  v.invulnerable = Math.max(0, v.invulnerable - dt);
  v.cooldown = Math.max(0, v.cooldown - dt);

  let mx = input.moveX;
  let my = input.moveY;
  const length = Math.hypot(mx, my);
  if (length > 1) { mx /= length; my /= length; }
  v.moving = length > 0.15;
  if (v.moving) {
    v.angle = Math.atan2(my, mx);
    let speed = CFG.speed * (1 - (1 - CFG.fullLoadFactor) * (v.blocks / CFG.maxBlocks));
    if (v.battery <= 0) speed *= CFG.emptyBatteryFactor;
    moveVehicle(state, v, mx * speed * dt, my * speed * dt);
    v.battery = Math.max(0, v.battery - CFG.batteryDrainPerSecond * dt);
  }

  const atHome = state.forts.some((f) => f.owner === v.id && distance(v, f.flag) < CFG.tile * 2);
  if (atHome) v.battery = Math.min(CFG.batteryMax, v.battery + CFG.batteryHomeChargePerSecond * dt);

  if (input.fire && v.cooldown <= 0) fire(state, v);
  if (buildPressed) build(state, v);
}

function moveVehicle(state: GameState, v: Vehicle, dx: number, dy: number) {
  v.x += dx;
  pushOut(state, v);
  v.y += dy;
  pushOut(state, v);
}

/** Knuffar ut vagnen ur fasta rutor (cirkel mot rektangel). */
function pushOut(state: GameState, v: Vehicle) {
  const r = CFG.vehicleRadius;
  const t = CFG.tile;
  v.x = Math.min(WIDTH - r, Math.max(r, v.x));
  v.y = Math.min(HEIGHT - r, Math.max(r, v.y));
  for (let row = Math.floor((v.y - r) / t); row <= Math.floor((v.y + r) / t); row++) {
    for (let col = Math.floor((v.x - r) / t); col <= Math.floor((v.x + r) / t); col++) {
      if (!isSolid(state, col, row)) continue;
      const nx = Math.min((col + 1) * t, Math.max(col * t, v.x));
      const ny = Math.min((row + 1) * t, Math.max(row * t, v.y));
      const d = Math.hypot(v.x - nx, v.y - ny);
      if (d >= r) continue;
      if (d > 0) {
        v.x = nx + ((v.x - nx) / d) * r;
        v.y = ny + ((v.y - ny) / d) * r;
      } else {
        // Mitt inne i rutan: backa ut genom närmaste sida.
        const exits = [
          { d: v.x - col * t, x: col * t - r, y: v.y },
          { d: (col + 1) * t - v.x, x: (col + 1) * t + r, y: v.y },
          { d: v.y - row * t, x: v.x, y: row * t - r },
          { d: (row + 1) * t - v.y, x: v.x, y: (row + 1) * t + r },
        ].sort((a, b) => a.d - b.d);
        v.x = exits[0].x;
        v.y = exits[0].y;
      }
    }
  }
}

function separateVehicles(state: GameState) {
  const [a, b] = state.vehicles;
  if (!alive(a) || !alive(b)) return;
  const d = distance(a, b);
  const min = CFG.vehicleRadius * 2;
  if (d >= min || d === 0) return;
  const push = (min - d) / 2;
  const ux = (b.x - a.x) / d;
  const uy = (b.y - a.y) / d;
  moveVehicle(state, a, -ux * push, -uy * push);
  moveVehicle(state, b, ux * push, uy * push);
}

/** Vinkeln mot närmaste mål i siktkonen, annars rakt fram. */
export function aimAngle(state: GameState, v: Vehicle): number {
  const targets: { at: Vec; weight: number }[] = [];
  for (const other of state.vehicles) {
    if (other.id !== v.id && alive(other)) targets.push({ at: other, weight: 0.5 });
  }
  for (const f of state.forts) {
    if (f.owner === v.id) continue;
    for (const s of f.slots) if (s.hp > 0) targets.push({ at: tileCenter(s.col, s.row), weight: 1 });
  }
  let best = v.angle;
  let bestCost = Infinity;
  for (const { at, weight } of targets) {
    const d = distance(v, at);
    if (d > CFG.aimAssistRange) continue;
    const angle = Math.atan2(at.y - v.y, at.x - v.x);
    const off = Math.abs(Math.atan2(Math.sin(angle - v.angle), Math.cos(angle - v.angle)));
    if (off > CFG.aimAssistAngle) continue;
    const cost = d * weight * (1 + off);
    if (cost < bestCost) { bestCost = cost; best = angle; }
  }
  return best;
}

function fire(state: GameState, v: Vehicle) {
  v.cooldown = CFG.fireCooldown;
  const angle = aimAngle(state, v);
  state.shots.push({
    owner: v.id,
    x: v.x,
    y: v.y,
    vx: Math.cos(angle) * CFG.shotSpeed,
    vy: Math.sin(angle) * CFG.shotSpeed,
    life: CFG.shotLifetime,
    bounces: CFG.shotBounces,
  });
  emit(state, 'shot', v, v.id);
}

/** Returnerar false när skottet ska tas bort. */
function stepShot(state: GameState, shot: Shot, dt: number): boolean {
  shot.life -= dt;
  if (shot.life <= 0) return false;
  // Små delsteg så att skott inte hoppar över en ruta.
  const parts = Math.max(1, Math.ceil((CFG.shotSpeed * dt) / (CFG.tile / 4)));
  for (let i = 0; i < parts; i++) {
    const px = shot.x;
    const py = shot.y;
    shot.x += (shot.vx * dt) / parts;
    shot.y += (shot.vy * dt) / parts;

    for (const v of state.vehicles) {
      if (v.id === shot.owner || !alive(v)) continue;
      if (distance(shot, v) < CFG.vehicleRadius + CFG.shotRadius) {
        hitVehicle(state, v, shot.owner);
        return false;
      }
    }

    const col = Math.floor(shot.x / CFG.tile);
    const row = Math.floor(shot.y / CFG.tile);
    const wall = wallAt(state, col, row);
    if (wall) {
      wall.slot.hp -= 1;
      emit(state, wall.slot.hp === 0 ? 'wallBreak' : 'wallHit', tileCenter(col, row), shot.owner);
      return false;
    }
    if (isFurniture(state, col, row)) {
      if (shot.bounces <= 0) return false;
      shot.bounces -= 1;
      if (Math.floor(px / CFG.tile) !== col) shot.vx = -shot.vx;
      if (Math.floor(py / CFG.tile) !== row) shot.vy = -shot.vy;
      shot.x = px;
      shot.y = py;
      emit(state, 'bounce', shot, shot.owner);
    }
  }
  return true;
}

function hitVehicle(state: GameState, v: Vehicle, by: number) {
  if (v.invulnerable > 0) return;
  v.hits += 1;
  if (v.hits < CFG.hitsToBreak) {
    emit(state, 'hit', v, by);
    return;
  }
  // Lasten sprids på golvet så att motståndaren kan plocka den.
  for (let i = 0; i < v.blocks; i++) {
    const a = (i / v.blocks) * Math.PI * 2;
    const x = v.x + Math.cos(a) * 45;
    const y = v.y + Math.sin(a) * 45;
    const free = !isFurniture(state, Math.floor(x / CFG.tile), Math.floor(y / CFG.tile));
    state.pickups.push({ kind: 'block', x: free ? x : v.x, y: free ? y : v.y });
  }
  v.blocks = 0;
  v.respawnIn = CFG.respawnSeconds;
  emit(state, 'broken', v, v.id);
}

function respawn(state: GameState, v: Vehicle) {
  const fort = state.forts.find((f) => f.home === v.id)!;
  v.x = fort.spawn.x;
  v.y = fort.spawn.y;
  v.respawnIn = 0;
  v.hits = 0;
  v.battery = CFG.batteryMax;
  v.invulnerable = CFG.invulnerableSeconds;
  emit(state, 'respawn', v, v.id);
}

/** Murplatsen som byggknappen skulle påverka just nu. */
export function buildTarget(state: GameState, v: Vehicle): WallSlot | null {
  let best: WallSlot | null = null;
  let bestCost = Infinity;
  for (const fort of state.forts) {
    if (fort.owner !== v.id) continue;
    for (const slot of fort.slots) {
      if (slot.hp >= CFG.wallHp) continue;
      const at = tileCenter(slot.col, slot.row);
      // Bygg aldrig en mur ovanpå en vagn.
      const blocked = slot.hp === 0
        && state.vehicles.some((o) => alive(o) && overlapsTile(o, slot.col, slot.row));
      if (blocked) continue;
      const d = distance(v, at);
      if (d >= CFG.buildReach) continue;
      // Vid lika avstånd vinner platsen som vagnen är vänd mot.
      const facing = ((at.x - v.x) * Math.cos(v.angle) + (at.y - v.y) * Math.sin(v.angle)) / (d || 1);
      const cost = d - facing * 20;
      if (cost < bestCost) { bestCost = cost; best = slot; }
    }
  }
  return best;
}

function build(state: GameState, v: Vehicle) {
  if (v.blocks < CFG.wallCost) return;
  const slot = buildTarget(state, v);
  if (!slot) return;
  v.blocks -= CFG.wallCost;
  slot.hp = CFG.wallHp;
  emit(state, 'build', tileCenter(slot.col, slot.row), v.id);
}

function collectPickups(state: GameState) {
  state.pickups = state.pickups.filter((p) => {
    for (const v of state.vehicles) {
      if (!alive(v) || distance(v, p) > CFG.vehicleRadius + 16) continue;
      if (p.kind === 'block') {
        if (v.blocks >= CFG.maxBlocks) continue;
        v.blocks += 1;
        emit(state, 'pickup', p, v.id);
      } else {
        if (v.battery > CFG.batteryMax - 5) continue;
        v.battery = CFG.batteryMax;
        emit(state, 'charge', p, v.id);
      }
      return false;
    }
    return true;
  });
}

function isFreeSpot(state: GameState, col: number, row: number): boolean {
  if (isFurniture(state, col, row)) return false;
  const inFort = state.forts.some((f) => {
    const fc = Math.floor(f.flag.x / CFG.tile);
    const fr = Math.floor(f.flag.y / CFG.tile);
    return Math.abs(col - fc) <= 2 && Math.abs(row - fr) <= 2;
  });
  if (inFort) return false;
  const at = tileCenter(col, row);
  return !state.pickups.some((p) => distance(p, at) < CFG.tile / 2);
}

/** Lägger ut två saker spegelvänt så att ingen sida gynnas. */
function spawnPair(state: GameState, kind: 'block' | 'battery') {
  for (let attempt = 0; attempt < 20; attempt++) {
    const col = 1 + Math.floor(random(state) * (CFG.cols / 2 - 1));
    const row = 2 + Math.floor(random(state) * (CFG.rows - 3));
    const mirrored = CFG.cols - 1 - col;
    if (!isFreeSpot(state, col, row) || !isFreeSpot(state, mirrored, row)) continue;
    state.pickups.push({ kind, ...tileCenter(col, row) }, { kind, ...tileCenter(mirrored, row) });
    return;
  }
}

function spawnPickups(state: GameState, dt: number) {
  const count = (kind: string) => state.pickups.filter((p) => p.kind === kind).length;

  state.blockTimer -= dt;
  if (state.blockTimer <= 0) {
    state.blockTimer = CFG.blockSpawnSeconds;
    if (count('block') < CFG.maxFloorBlocks) spawnPair(state, 'block');
  }

  state.batteryTimer -= dt;
  if (state.batteryTimer <= 0) {
    state.batteryTimer = CFG.batterySpawnSeconds;
    if (count('battery') < CFG.maxFloorBatteries) spawnPair(state, 'battery');
  }

  // Erövrade läger ger klossar.
  for (const base of state.bases) {
    if (base.owner === null) continue;
    base.blockTimer -= dt;
    if (base.blockTimer > 0) continue;
    base.blockTimer = CFG.baseBlockSeconds;
    const center = baseCenter(base);
    const near = state.pickups.filter((p) => distance(p, center) < CFG.tile * 2.5).length;
    if (near >= 3) continue;
    const a = random(state) * Math.PI * 2;
    state.pickups.push({
      kind: 'block',
      x: center.x + Math.cos(a) * CFG.tile * 1.6,
      y: center.y + Math.sin(a) * CFG.tile * 1.6,
    });
  }
}

/**
 * En erövring går framåt när exakt en utmanare är på plats och ägaren inte
 * försvarar. Lämnar utmanaren platsen sjunker mätaren igen.
 */
function advanceCapture(
  target: { captureBy: number | null; capture: number },
  owner: number | null,
  present: number[],
  dt: number,
): number | null {
  const rate = dt / CFG.captureSeconds;
  if (present.length === 1 && present[0] !== owner) {
    const who = present[0];
    if (target.captureBy !== who) { target.captureBy = who; target.capture = 0; }
    target.capture += rate;
    if (target.capture >= 1 - 1e-9) {
      target.capture = 0;
      target.captureBy = null;
      return who;
    }
  } else if (present.length < 2) {
    target.capture = Math.max(0, target.capture - rate * 2);
    if (target.capture === 0) target.captureBy = null;
  }
  return null;
}

function stepCaptures(state: GameState, dt: number) {
  const within = (at: Vec, radius: number) =>
    state.vehicles.filter((v) => alive(v) && distance(v, at) <= radius).map((v) => v.id);

  for (const fort of state.forts) {
    const taker = advanceCapture(fort, fort.owner, within(fort.flag, CFG.flagCaptureRadius), dt);
    if (taker === null) continue;
    fort.owner = taker;
    emit(state, 'capture', fort.flag, taker);
  }
  for (const base of state.bases) {
    const center = baseCenter(base);
    const taker = advanceCapture(base, base.owner, within(center, CFG.baseCaptureRadius), dt);
    if (taker === null) continue;
    base.owner = taker;
    base.blockTimer = 1;
    emit(state, 'capture', center, taker);
  }
}

function checkEnd(state: GameState) {
  const owners = new Set(state.forts.map((f) => f.owner));
  if (owners.size === 1) {
    state.winner = state.forts[0].owner;
  } else if (state.timeLeft <= 0) {
    const a = score(state, 0);
    const b = score(state, 1);
    state.winner = a === b ? null : a > b ? 0 : 1;
  } else {
    return;
  }
  state.over = true;
  emit(state, 'end', { x: WIDTH / 2, y: HEIGHT / 2 }, state.winner ?? -1);
}
