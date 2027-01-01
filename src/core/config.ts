/** Alla startvärden samlade, justera efter speltester. */
export const CFG = {
  tile: 60,
  cols: 32,
  rows: 18,

  matchSeconds: 360,

  vehicleRadius: 22,
  speed: 210,
  /** Fartfaktor med full last. */
  fullLoadFactor: 0.7,
  /** Fartfaktor med tomt batteri. */
  emptyBatteryFactor: 0.35,
  maxBlocks: 8,
  hitsToBreak: 3,
  respawnSeconds: 3,
  invulnerableSeconds: 1.5,

  batteryMax: 100,
  batteryDrainPerSecond: 1.4,
  batteryHomeChargePerSecond: 25,

  fireCooldown: 0.45,
  shotSpeed: 620,
  shotLifetime: 1.1,
  shotBounces: 2,
  shotRadius: 8,
  /** Siktehjälp: halv konvinkel i radianer och räckvidd. */
  aimAssistAngle: 0.35,
  aimAssistRange: 520,

  wallCost: 2,
  wallHp: 3,
  buildReach: 100,

  captureSeconds: 5,
  flagCaptureRadius: 48,
  baseCaptureRadius: 115,
  pointsPerFort: 3,
  pointsPerBase: 1,

  maxFloorBlocks: 16,
  blockSpawnSeconds: 1.6,
  baseBlockSeconds: 6,
  maxFloorBatteries: 2,
  batterySpawnSeconds: 12,
};

export const WIDTH = CFG.cols * CFG.tile;
export const HEIGHT = CFG.rows * CFG.tile;
