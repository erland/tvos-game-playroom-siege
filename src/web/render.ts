import { CFG, HEIGHT, WIDTH } from '../core/config';
import { alive, baseCenter, buildTarget, score } from '../core/game';
import { tileCenter } from '../core/map';
import type { Base, GameEvent, GameState, Vehicle } from '../core/types';

const COLORS = ['#e85d4a', '#3f8fe0'];
const DARK = ['#a83a2c', '#27609e'];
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
  const brick = (x: number, y: number, w: number, color: string) => {
    round(x, y, w, w, 5, color);
    for (const dx of [0.3, 0.7]) for (const dy of [0.3, 0.7]) {
      circle(x + w * dx, y + w * dy, w * 0.13, 'rgba(255,255,255,.35)');
    }
  };

  function floor() {
    ctx.fillStyle = '#c99b6d';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = 'rgba(90,50,20,.18)';
    for (let y = 0; y < HEIGHT; y += 90) {
      ctx.fillRect(0, y, WIDTH, 2);
      for (let x = (y / 90) % 2 ? 140 : 380; x < WIDTH; x += 480) ctx.fillRect(x, y, 2, 90);
    }
    round(WIDTH / 2 - 330, 60, 660, HEIGHT - 120, 60, 'rgba(110,80,170,.28)');
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(WIDTH / 2 - 305, 85, 610, HEIGHT - 170, 45);
    ctx.stroke();
  }

  function furniture(state: GameState) {
    for (const o of state.obstacles) {
      const x = o.col * T;
      const y = o.row * T;
      const w = o.w * T;
      const h = o.h * T;
      round(x + 6, y + 8, w, h, 8, 'rgba(0,0,0,.2)');
      const colors = o.kind === 'books' ? ['#7b5ea7', '#3d8b7d', '#c8553d'] : ['#f2c14e', '#5fad56', '#e8738a'];
      const vertical = h > w;
      const size = (vertical ? h : w) / 3;
      colors.forEach((c, i) => {
        if (vertical) round(x + 2, y + i * size + 2, w - 4, size - 4, 6, c);
        else round(x + i * size + 2, y + 2, size - 4, h - 4, 14, c);
      });
    }
  }

  function base(b: Base) {
    const { x, y } = baseCenter(b);
    ctx.setLineDash([14, 12]);
    ring(x, y, CFG.baseCaptureRadius, 1, b.owner === null ? 'rgba(255,255,255,.3)' : COLORS[b.owner], 4);
    ctx.setLineDash([]);
    const s = T * 2 - 8;
    const left = x - s / 2;
    const top = y - s / 2;
    round(left + 6, top + 8, s, s, 12, 'rgba(0,0,0,.2)');
    if (b.kind === 'shoebox') {
      round(left, top, s, s, 8, '#b98b52');
      round(left + 10, top + 10, s - 20, s - 20, 4, '#8e6636');
      round(left - 2, y - 12, s + 4, 24, 4, '#d5a868');
    } else if (b.kind === 'pillows') {
      for (const [dx, dy, c] of [[0, 0, '#f7b2bd'], [1, 0, '#a9def9'], [0, 1, '#d0f4de'], [1, 1, '#fcf6bd']] as const) {
        round(left + dx * s / 2 + 2, top + dy * s / 2 + 2, s / 2 - 4, s / 2 - 4, 22, c);
      }
    } else {
      round(left, top + 30, s, s - 30, 6, '#f6dfeb');
      ctx.beginPath();
      ctx.moveTo(left - 4, top + 36);
      ctx.lineTo(x, top - 4);
      ctx.lineTo(left + s + 4, top + 36);
      ctx.fillStyle = '#c8553d';
      ctx.fill();
      round(x - 14, top + s - 40, 28, 40, 6, '#7b5ea7');
      round(left + 12, top + 50, 22, 22, 3, '#a9def9');
      round(left + s - 34, top + 50, 22, 22, 3, '#a9def9');
    }
    if (b.owner !== null) flag(x, y - s / 2 + 8, COLORS[b.owner], 0.6);
    if (b.captureBy !== null) ring(x, y, s / 2 + 14, b.capture, COLORS[b.captureBy], 10);
  }

  function flag(x: number, y: number, color: string, size = 1) {
    ctx.fillStyle = '#5b3a1e';
    ctx.fillRect(x - 3 * size, y - 40 * size, 6 * size, 52 * size);
    ctx.beginPath();
    ctx.moveTo(x + 3 * size, y - 40 * size);
    ctx.lineTo(x + 38 * size, y - 28 * size);
    ctx.lineTo(x + 3 * size, y - 14 * size);
    ctx.fillStyle = color;
    ctx.fill();
    circle(x, y - 40 * size, 5 * size, '#ffd166');
  }

  function forts(state: GameState) {
    for (const f of state.forts) {
      circle(f.flag.x, f.flag.y, CFG.flagCaptureRadius, `${COLORS[f.owner]}44`);
      for (const s of f.slots) {
        const x = s.col * T;
        const y = s.row * T;
        if (s.hp === 0) {
          ctx.setLineDash([8, 8]);
          ctx.strokeStyle = `${COLORS[f.owner]}99`;
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 8, y + 8, T - 16, T - 16);
          ctx.setLineDash([]);
          continue;
        }
        round(x + 5, y + 7, T - 4, T - 4, 7, 'rgba(0,0,0,.22)');
        brick(x + 2, y + 2, T - 4, s.hp === CFG.wallHp ? COLORS[f.owner] : DARK[f.owner]);
        // Sprickor visar hur mycket muren tål.
        ctx.strokeStyle = 'rgba(0,0,0,.6)';
        ctx.lineWidth = 3;
        for (let i = 0; i < CFG.wallHp - s.hp; i++) {
          ctx.beginPath();
          ctx.moveTo(x + 14 + i * 24, y + 4);
          ctx.lineTo(x + 26 + i * 12, y + 28);
          ctx.lineTo(x + 12 + i * 22, y + 56);
          ctx.stroke();
        }
      }
      flag(f.flag.x, f.flag.y, COLORS[f.owner]);
      if (f.captureBy !== null) ring(f.flag.x, f.flag.y, CFG.flagCaptureRadius, f.capture, COLORS[f.captureBy], 12);
    }
  }

  function pickups(state: GameState, time: number) {
    for (const p of state.pickups) {
      if (p.kind === 'block') {
        const hue = ['#ffd166', '#06a77d', '#f4a259', '#b388eb'][Math.abs(Math.round(p.x + p.y)) % 4];
        circle(p.x + 3, p.y + 5, 13, 'rgba(0,0,0,.15)');
        brick(p.x - 12, p.y - 12, 24, hue);
      } else {
        const bob = Math.sin(time * 4) * 3;
        round(p.x - 12, p.y - 18 + bob, 24, 36, 5, '#3bb273');
        round(p.x - 5, p.y - 23 + bob, 10, 6, 2, '#ddd');
        ctx.fillStyle = '#fff';
        ctx.font = '900 24px system-ui';
        ctx.fillText('+', p.x, p.y + 2 + bob);
      }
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
    round(-22, -25, 44, 12, 5, '#333');
    round(-22, 13, 44, 12, 5, '#333');
    round(-22, -17, 44, 34, 10, COLORS[v.id]);
    round(2, -6, 30, 12, 4, DARK[v.id]); // kanonen
    circle(-3, 0, 11, '#ffd166');
    // Uppdragningsnyckeln snurrar när vagnen rullar.
    ctx.translate(-26, 0);
    const turn = v.moving ? Math.abs(Math.cos(time * 12)) : 1;
    round(-10, -11 * turn, 10, 22 * turn, 4, '#d9d9d9');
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

    floor();
    state.bases.forEach(base);
    furniture(state);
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
    for (const s of state.shots) {
      circle(s.x, s.y, CFG.shotRadius + 2, '#fff');
      circle(s.x, s.y, CFG.shotRadius, COLORS[s.owner]);
    }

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
