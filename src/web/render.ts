import { CFG, HEIGHT, WIDTH } from '../core/config';
import { alive, baseCenter, buildTarget, score } from '../core/game';
import { tileCenter } from '../core/map';
import { COLORS, renderSprite, SPRITES } from './art';
import type { Base, GameEvent, GameState, Vehicle } from '../core/types';

const T = CFG.tile;

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; color: string; size: number; spin: number; shape: 'rect' | 'feather';
}

export function createRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  let particles: Particle[] = [];
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    scale = Math.min(canvas.width / WIDTH, canvas.height / HEIGHT);
    offsetX = (canvas.width - WIDTH * scale) / 2;
    offsetY = (canvas.height - HEIGHT * scale) / 2;
  };
  addEventListener('resize', resize);
  resize();

  const burst = (x: number, y: number, n: number, colors: string[], shape: Particle['shape'] = 'rect') => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * 240;
      particles.push({
        x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 80,
        life: 0.6 + Math.random() * 0.6, color: colors[i % colors.length],
        size: 6 + Math.random() * 8, spin: Math.random() * 10, shape,
      });
    }
  };

  const effects = (events: GameEvent[]) => {
    const confetti = ['#ffd166', '#06d6a0', '#ef476f', '#4cc9f0'];
    for (const e of events) {
      if (e.type === 'wallBreak') burst(e.x, e.y, 16, ['#f4a259', '#ffd166', '#e85d4a', '#06a77d']);
      else if (e.type === 'wallHit') burst(e.x, e.y, 4, ['#f4a259', '#ffd166']);
      else if (e.type === 'hit') burst(e.x, e.y, 6, confetti);
      else if (e.type === 'broken') {
        burst(e.x, e.y, 30, confetti);
        burst(e.x, e.y, 10, ['#fff', '#eee3ff'], 'feather');
      } else if (e.type === 'capture' || e.type === 'end') burst(e.x, e.y, 60, confetti);
      else if (e.type === 'build') burst(e.x, e.y, 8, [COLORS[e.player], '#fff']);
    }
  };

  const round = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const circle = (x: number, y: number, r: number, fill: string) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const ring = (x: number, y: number, r: number, part: number, color: string, width = 8) => {
    ctx.beginPath();
    ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const images = new Map(Object.entries(SPRITES).map(([name, s]) => [name, renderSprite(s, 2)]));
  const sprite = (name: string, x: number, y: number) => {
    const { w, h } = SPRITES[name];
    ctx.drawImage(images.get(name)!, x - w / 2, y - h / 2, w, h);
  };

  function base(b: Base) {
    const { x, y } = baseCenter(b);
    ctx.setLineDash([14, 12]);
    ring(x, y, CFG.baseCaptureRadius, 1, b.owner === null ? 'rgba(255,255,255,.3)' : COLORS[b.owner], 4);
    ctx.setLineDash([]);
    sprite(`base_${b.kind}`, x, y);
    const half = T - 4;
    if (b.owner !== null) {
      ctx.save();
      ctx.translate(x, y - half + 8);
      ctx.scale(0.6, 0.6);
      sprite(`flag_${b.owner}`, 0, 0);
      ctx.restore();
    }
    if (b.captureBy !== null) ring(x, y, half + 14, b.capture, COLORS[b.captureBy], 10);
  }

  function forts(state: GameState) {
    for (const f of state.forts) {
      circle(f.flag.x, f.flag.y, CFG.flagCaptureRadius, `${COLORS[f.owner]}44`);
      for (const s of f.slots) {
        const at = tileCenter(s.col, s.row);
        sprite(s.hp === 0 ? `slot_${f.owner}` : `wall_${f.owner}_${s.hp}`, at.x, at.y);
      }
      sprite(`flag_${f.owner}`, f.flag.x, f.flag.y);
      if (f.captureBy !== null) ring(f.flag.x, f.flag.y, CFG.flagCaptureRadius, f.capture, COLORS[f.captureBy], 12);
    }
  }

  function pickups(state: GameState, time: number) {
    for (const p of state.pickups) {
      if (p.kind === 'block') sprite(`block_${Math.abs(Math.round(p.x + p.y)) % 4}`, p.x, p.y);
      else sprite('battery', p.x, p.y + Math.sin(time * 4) * 3);
    }
  }

  function vehicle(v: Vehicle, time: number) {
    if (!alive(v)) return;
    ctx.save();
    ctx.translate(v.x, v.y);
    circle(3, 6, CFG.vehicleRadius + 2, 'rgba(0,0,0,.22)');
    if (v.invulnerable > 0) ctx.globalAlpha = 0.5 + 0.4 * Math.sin(time * 20);
    ctx.save();
    ctx.rotate(v.angle);
    sprite(`cart_${v.id}`, 0, 0);
    // Uppdragningsnyckeln snurrar när vagnen rullar.
    ctx.translate(-31, 0);
    if (v.moving) ctx.scale(1, Math.abs(Math.cos(time * 12)));
    sprite('key', 0, 0);
    ctx.restore();

    for (let i = 0; i < v.blocks; i++) {
      round(-31 + i * 8, -40, 7, 7, 2, '#ffd166');
    }
    for (let i = 0; i < CFG.hitsToBreak - v.hits; i++) circle(-12 + i * 12, 34, 4, '#fff');
    if (v.battery < 35) {
      round(-22, 42, 44, 7, 3, 'rgba(0,0,0,.5)');
      round(-22, 42, 44 * (v.battery / CFG.batteryMax), 7, 3, v.battery < 15 ? '#ef476f' : '#ffd166');
    }
    ctx.restore();
  }

  function hud(state: GameState, labels: string[]) {
    const t = Math.ceil(state.timeLeft);
    round(WIDTH / 2 - 80, 8, 160, 54, 16, 'rgba(0,0,0,.5)');
    ctx.fillStyle = t <= 30 ? '#ffd166' : '#fff';
    ctx.font = '900 38px system-ui';
    ctx.fillText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, WIDTH / 2, 37);

    state.vehicles.forEach((v, i) => {
      const x = i === 0 ? 16 : WIDTH - 416;
      round(x, 8, 400, 100, 18, 'rgba(0,0,0,.5)');
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS[i];
      ctx.font = '900 30px system-ui';
      ctx.fillText(`${labels[i]}  ${score(state, i)} p`, x + 20, 36);
      ctx.fillStyle = '#fff';
      ctx.font = '700 24px system-ui';
      ctx.fillText(`Klossar ${v.blocks}/${CFG.maxBlocks}`, x + 20, 80);
      round(x + 220, 68, 160, 22, 8, 'rgba(255,255,255,.2)');
      round(x + 220, 68, 160 * (v.battery / CFG.batteryMax), 22, 8, v.battery < 20 ? '#ef476f' : '#3bb273');
      ctx.textAlign = 'center';
    });
  }

  function draw(state: GameState, humans: number[], labels: string[], time: number, dt: number) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1c1830';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, WIDTH, HEIGHT);
    ctx.clip();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    sprite('background', WIDTH / 2, HEIGHT / 2);
    state.bases.forEach(base);
    forts(state);

    // Visa var byggknappen skulle sätta en mur.
    for (const id of humans) {
      const v = state.vehicles[id];
      if (!alive(v) || v.blocks < CFG.wallCost) continue;
      const slot = buildTarget(state, v);
      if (!slot) continue;
      const at = tileCenter(slot.col, slot.row);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 5;
      ctx.strokeRect(at.x - T / 2 + 3, at.y - T / 2 + 3, T - 6, T - 6);
    }

    pickups(state, time);
    for (const v of state.vehicles) vehicle(v, time);
    for (const s of state.shots) sprite(`shot_${s.owner}`, s.x, s.y);

    for (const p of particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.shape === 'feather' ? 60 : 420) * dt;
      p.vx *= 1 - dt;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin * p.life);
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      const h = p.shape === 'feather' ? p.size / 3 : p.size;
      round(-p.size / 2, -h / 2, p.shape === 'feather' ? p.size * 2 : p.size, h, h / 3, p.color);
      ctx.restore();
    }
    particles = particles.filter((p) => p.life > 0);

    hud(state, labels);
    ctx.restore();
  }

  return { draw, effects, resize, clear: () => { particles = []; } };
}
