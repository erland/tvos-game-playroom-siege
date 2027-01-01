export interface Vec { x: number; y: number }

export interface Input {
  /** -1..1 */
  moveX: number;
  moveY: number;
  fire: boolean;
  build: boolean;
}

export const NO_INPUT: Input = { moveX: 0, moveY: 0, fire: false, build: false };

export interface Vehicle {
  id: number;
  x: number;
  y: number;
  angle: number;
  blocks: number;
  battery: number;
  hits: number;
  /** > 0 medan vagnen är i bitar. */
  respawnIn: number;
  invulnerable: number;
  cooldown: number;
  buildHeld: boolean;
  moving: boolean;
}

export interface WallSlot {
  col: number;
  row: number;
  /** 0 = tom plats. */
  hp: number;
}

export interface Fort {
  /** Spelaren som fortet tillhörde från start. */
  home: number;
  owner: number;
  flag: Vec;
  spawn: Vec;
  slots: WallSlot[];
  captureBy: number | null;
  capture: number;
}

export type BaseKind = 'shoebox' | 'pillows' | 'dollhouse';

export interface Base {
  kind: BaseKind;
  col: number;
  row: number;
  owner: number | null;
  captureBy: number | null;
  capture: number;
  blockTimer: number;
}

export interface Obstacle { col: number; row: number; w: number; h: number; kind: 'books' | 'crayons' }

export interface Shot {
  owner: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  bounces: number;
}

export interface Pickup { kind: 'block' | 'battery'; x: number; y: number }

export type GameEventType =
  | 'shot' | 'bounce' | 'hit' | 'wallHit' | 'wallBreak' | 'broken' | 'respawn'
  | 'pickup' | 'charge' | 'build' | 'capture' | 'end';

export interface GameEvent { type: GameEventType; x: number; y: number; player: number }

export interface GameState {
  vehicles: Vehicle[];
  forts: Fort[];
  bases: Base[];
  obstacles: Obstacle[];
  shots: Shot[];
  pickups: Pickup[];
  timeLeft: number;
  blockTimer: number;
  batteryTimer: number;
  seed: number;
  over: boolean;
  /** null = oavgjort (bara meningsfullt när over är true). */
  winner: number | null;
  /** Händelser från senaste steget, för ljud och effekter. */
  events: GameEvent[];
}
