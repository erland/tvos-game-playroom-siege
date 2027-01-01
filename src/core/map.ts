import { CFG } from './config';
import type { Base, Fort, Obstacle, Vec, WallSlot } from './types';

export const tileCenter = (col: number, row: number): Vec => ({
  x: (col + 0.5) * CFG.tile,
  y: (row + 0.5) * CFG.tile,
});

const mirrorCol = (col: number) => CFG.cols - 1 - col;

/** Fortets förbestämda murplatser: kanten på en 5x5-ruta runt flaggan. */
function fort(player: number, mirrored: boolean): Fort {
  const flagCol = 3;
  const flagRow = 8;
  const built = new Set([
    '1,6', '1,7', '1,8', '1,9', '1,10', // bakre sidan
    '2,6', '3,6', '2,10', '3,10',
    '5,8',
  ]);
  const slots: WallSlot[] = [];
  for (let row = flagRow - 2; row <= flagRow + 2; row++) {
    for (let col = flagCol - 2; col <= flagCol + 2; col++) {
      const edge = Math.abs(row - flagRow) === 2 || Math.abs(col - flagCol) === 2;
      if (!edge) continue;
      slots.push({
        col: mirrored ? mirrorCol(col) : col,
        row,
        hp: built.has(`${col},${row}`) ? CFG.wallHp : 0,
      });
    }
  }
  const side = (col: number) => (mirrored ? mirrorCol(col) : col);
  return {
    home: player,
    owner: player,
    flag: tileCenter(side(flagCol), flagRow),
    spawn: tileCenter(side(flagCol - 1), flagRow),
    slots,
    captureBy: null,
    capture: 0,
  };
}

/** Banan "Barnrummet", spegelvänd så att båda sidor har samma läge. */
export function playroom(): { forts: Fort[]; bases: Base[]; obstacles: Obstacle[] } {
  const base = (kind: Base['kind'], row: number): Base => ({
    kind, col: 15, row, owner: null, captureBy: null, capture: 0, blockTimer: 0,
  });
  const half: Obstacle[] = [
    { col: 9, row: 3, w: 1, h: 3, kind: 'books' },
    { col: 9, row: 12, w: 1, h: 3, kind: 'books' },
    { col: 11, row: 8, w: 2, h: 1, kind: 'crayons' },
  ];
  return {
    forts: [fort(0, false), fort(1, true)],
    bases: [base('shoebox', 2), base('pillows', 8), base('dollhouse', 14)],
    obstacles: half.flatMap((o) => [o, { ...o, col: CFG.cols - o.col - o.w }]),
  };
}
