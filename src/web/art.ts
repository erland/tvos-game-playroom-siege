/**
 * All grafik på ett ställe. Webben ritar den direkt och `npm run build:art`
 * sparar samma bilder som PNG för tvOS.
 */
import { CFG, HEIGHT, WIDTH } from '../core/config';
import { playroom } from '../core/map';
import type { Obstacle } from '../core/types';

export const COLORS = ['#e85d4a', '#3f8fe0'];
const DARK = ['#a83a2c', '#27609e'];
export const BLOCK_COLORS = ['#ffd166', '#06a77d', '#f4a259', '#b388eb'];
const T = CFG.tile;

type Ctx = CanvasRenderingContext2D;

/** draw ritar med origo i bildens mitt. */
export interface Sprite { w: number; h: number; draw: (ctx: Ctx) => void }

function round(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function circle(ctx: Ctx, x: number, y: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function brick(ctx: Ctx, x: number, y: number, w: number, color: string) {
  round(ctx, x, y, w, w, 5, color);
  for (const dx of [0.3, 0.7]) for (const dy of [0.3, 0.7]) {
    circle(ctx, x + w * dx, y + w * dy, w * 0.13, 'rgba(255,255,255,.35)');
  }
}

function obstacle(ctx: Ctx, o: Obstacle) {
  const x = o.col * T;
  const y = o.row * T;
  const w = o.w * T;
  const h = o.h * T;
  round(ctx, x + 6, y + 8, w, h, 8, 'rgba(0,0,0,.2)');
  const colors = o.kind === 'books' ? ['#7b5ea7', '#3d8b7d', '#c8553d'] : ['#f2c14e', '#5fad56', '#e8738a'];
  const vertical = h > w;
  const size = (vertical ? h : w) / 3;
  colors.forEach((c, i) => {
    if (vertical) round(ctx, x + 2, y + i * size + 2, w - 4, size - 4, 6, c);
    else round(ctx, x + i * size + 2, y + 2, size - 4, h - 4, 14, c);
  });
}

/** Golv, matta och möbler: allt som aldrig ändras. */
function background(ctx: Ctx) {
  ctx.translate(-WIDTH / 2, -HEIGHT / 2);
  ctx.fillStyle = '#c99b6d';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = 'rgba(90,50,20,.18)';
  for (let y = 0; y < HEIGHT; y += 90) {
    ctx.fillRect(0, y, WIDTH, 2);
    for (let x = (y / 90) % 2 ? 140 : 380; x < WIDTH; x += 480) ctx.fillRect(x, y, 2, 90);
  }
  round(ctx, WIDTH / 2 - 330, 60, 660, HEIGHT - 120, 60, 'rgba(110,80,170,.28)');
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(WIDTH / 2 - 305, 85, 610, HEIGHT - 170, 45);
  ctx.stroke();
  playroom().obstacles.forEach((o) => obstacle(ctx, o));
}

function base(kind: 'shoebox' | 'pillows' | 'dollhouse'): Sprite {
  const s = T * 2 - 8;
  return {
    w: s + 24,
    h: s + 24,
    draw(ctx) {
      const left = -s / 2;
      const top = -s / 2;
      round(ctx, left + 6, top + 8, s, s, 12, 'rgba(0,0,0,.2)');
      if (kind === 'shoebox') {
        round(ctx, left, top, s, s, 8, '#b98b52');
        round(ctx, left + 10, top + 10, s - 20, s - 20, 4, '#8e6636');
        round(ctx, left - 2, -12, s + 4, 24, 4, '#d5a868');
      } else if (kind === 'pillows') {
        for (const [dx, dy, c] of [[0, 0, '#f7b2bd'], [1, 0, '#a9def9'], [0, 1, '#d0f4de'], [1, 1, '#fcf6bd']] as const) {
          round(ctx, left + (dx * s) / 2 + 2, top + (dy * s) / 2 + 2, s / 2 - 4, s / 2 - 4, 22, c);
        }
      } else {
        round(ctx, left, top + 30, s, s - 30, 6, '#f6dfeb');
        ctx.beginPath();
        ctx.moveTo(left - 4, top + 36);
        ctx.lineTo(0, top - 4);
        ctx.lineTo(left + s + 4, top + 36);
        ctx.fillStyle = '#c8553d';
        ctx.fill();
        round(ctx, -14, top + s - 40, 28, 40, 6, '#7b5ea7');
        round(ctx, left + 12, top + 50, 22, 22, 3, '#a9def9');
        round(ctx, left + s - 34, top + 50, 22, 22, 3, '#a9def9');
      }
    },
  };
}

function wall(player: number, hp: number): Sprite {
  return {
    w: T + 6,
    h: T + 10,
    draw(ctx) {
      const x = -T / 2;
      const y = -T / 2;
      round(ctx, x + 5, y + 7, T - 4, T - 4, 7, 'rgba(0,0,0,.22)');
      brick(ctx, x + 2, y + 2, T - 4, hp === CFG.wallHp ? COLORS[player] : DARK[player]);
      // Sprickor visar hur mycket muren tål.
      ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.lineWidth = 3;
      for (let i = 0; i < CFG.wallHp - hp; i++) {
        ctx.beginPath();
        ctx.moveTo(x + 14 + i * 24, y + 4);
        ctx.lineTo(x + 26 + i * 12, y + 28);
        ctx.lineTo(x + 12 + i * 22, y + 56);
        ctx.stroke();
      }
    },
  };
}

const slot = (player: number): Sprite => ({
  w: T,
  h: T,
  draw(ctx) {
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = `${COLORS[player]}99`;
    ctx.lineWidth = 3;
    ctx.strokeRect(-T / 2 + 8, -T / 2 + 8, T - 16, T - 16);
  },
});

const flag = (player: number): Sprite => ({
  w: 90,
  h: 100,
  draw(ctx) {
    ctx.fillStyle = '#5b3a1e';
    ctx.fillRect(-3, -40, 6, 52);
    ctx.beginPath();
    ctx.moveTo(3, -40);
    ctx.lineTo(38, -28);
    ctx.lineTo(3, -14);
    ctx.fillStyle = COLORS[player];
    ctx.fill();
    circle(ctx, 0, -40, 5, '#ffd166');
  },
});

/** Vagnen sedd uppifrån, vänd åt höger. */
const cart = (player: number): Sprite => ({
  w: 68,
  h: 56,
  draw(ctx) {
    round(ctx, -22, -25, 44, 12, 5, '#333');
    round(ctx, -22, 13, 44, 12, 5, '#333');
    round(ctx, -22, -17, 44, 34, 10, COLORS[player]);
    round(ctx, 2, -6, 30, 12, 4, DARK[player]); // kanonen
    circle(ctx, -3, 0, 11, '#ffd166');
  },
});

const block = (color: string): Sprite => ({
  w: 34,
  h: 36,
  draw(ctx) {
    circle(ctx, 3, 5, 13, 'rgba(0,0,0,.15)');
    brick(ctx, -12, -12, 24, color);
  },
});

const shot = (player: number): Sprite => ({
  w: 24,
  h: 24,
  draw(ctx) {
    circle(ctx, 0, 0, CFG.shotRadius + 2, '#fff');
    circle(ctx, 0, 0, CFG.shotRadius, COLORS[player]);
  },
});

export const SPRITES: Record<string, Sprite> = {
  background: { w: WIDTH, h: HEIGHT, draw: background },
  base_shoebox: base('shoebox'),
  base_pillows: base('pillows'),
  base_dollhouse: base('dollhouse'),
  key: { w: 10, h: 22, draw: (ctx) => round(ctx, -5, -11, 10, 22, 4, '#d9d9d9') },
  battery: {
    w: 28,
    h: 46,
    draw(ctx) {
      round(ctx, -12, -18, 24, 36, 5, '#3bb273');
      round(ctx, -5, -23, 10, 6, 2, '#ddd');
      ctx.fillStyle = '#fff';
      ctx.fillRect(-7, -1.5, 14, 4);
      ctx.fillRect(-2, -6.5, 4, 14);
    },
  },
  ...Object.fromEntries(BLOCK_COLORS.map((c, i) => [`block_${i}`, block(c)])),
  ...Object.fromEntries([0, 1].flatMap((p) => [
    [`slot_${p}`, slot(p)],
    [`flag_${p}`, flag(p)],
    [`cart_${p}`, cart(p)],
    [`shot_${p}`, shot(p)],
    ...[1, 2, 3].map((hp) => [`wall_${p}_${hp}`, wall(p, hp)]),
  ])),
};

export function renderSprite(sprite: Sprite, scale: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(sprite.w * scale);
  canvas.height = Math.ceil(sprite.h * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(scale, scale);
  sprite.draw(ctx);
  return canvas;
}
