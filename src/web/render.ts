import { CFG, HEIGHT, WIDTH } from '../core/config';
import { alive, baseCenter, buildTarget, score } from '../core/game';
import { tileCenter } from '../core/map';
import type { GameEvent, GameState, Vehicle } from '../core/types';
import { image } from './assets';

const COLORS = ['#ff6a52', '#4da3ff'];
const CONFETTI = ['#ffd166', '#06d6a0', '#ef476f', '#4cc9f0', '#ffffff'];
const T = CFG.tile;
const CART_FRAME = 112;
const DIRECTIONS = 32;

interface Particle {
  x: number; y: number; vx: number; vy: number; life: number; age: number;
  kind: 'chip' | 'confetti' | 'feather' | 'dust' | 'flash' | 'wave';
  color: string; size: number; spin: number;
}

interface Motion { x: number; y: number; travelled: number; recoil: number; hurt: number; dust: number }

const motion = (): Motion => ({ x: 0, y: 0, travelled: 0, recoil: 0, hurt: 0, dust: 0 });

/** Överskjutande studs för saker som poppar upp. */
const pop = (t: number) => (t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2);

export function createRenderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  let particles: Particle[] = [];
  let carts = [motion(), motion()];
  /** Murar som just träffats eller byggts, per ruta. */
  const shaking = new Map<string, number>();
  const building = new Map<string, number>();
  let quake = 0;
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

  function burst(kind: Particle['kind'], x: number, y: number, count: number, colors: string[]) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * (kind === 'confetti' ? 340 : 230);
      particles.push({
        kind, x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed * 0.7 - 130,
        life: 0.6 + Math.random() * 0.7, age: 0, color: colors[i % colors.length],
        size: 7 + Math.random() * 8, spin: (Math.random() - 0.5) * 16,
      });
    }
  }
  const puff = (kind: 'flash' | 'wave' | 'dust', x: number, y: number, size: number, life: number, color = '#fff') =>
    particles.push({ kind, x, y, vx: 0, vy: 0, life, age: 0, size, spin: 0, color });

  const tileKey = (x: number, y: number) => `${Math.floor(x / T)},${Math.floor(y / T)}`;

  function effects(events: GameEvent[]) {
    for (const e of events) {
      const chips = (n: number, player: number) => burst('chip', e.x, e.y, n, [`chip_${player}`]);
      if (e.type === 'shot') {
        carts[e.player].recoil = 1;
        puff('flash', e.x, e.y - 16, 70, 0.14);
      } else if (e.type === 'wallHit' || e.type === 'wallBreak') {
        shaking.set(tileKey(e.x, e.y), 1);
        // Bitarna har murens färg, alltså motsatt skyttens.
        chips(e.type === 'wallBreak' ? 14 : 3, 1 - e.player);
        puff('dust', e.x, e.y, 46, 0.5);
        if (e.type === 'wallBreak') quake = Math.max(quake, 0.7);
      } else if (e.type === 'hit') {
        const near = carts.reduce((a, b) => (Math.hypot(a.x - e.x, a.y - e.y) < Math.hypot(b.x - e.x, b.y - e.y) ? a : b));
        near.hurt = 1;
        burst('confetti', e.x, e.y, 10, CONFETTI);
        puff('flash', e.x, e.y, 90, 0.18);
      } else if (e.type === 'broken') {
        burst('confetti', e.x, e.y, 34, CONFETTI);
        burst('chip', e.x, e.y, 8, [`chip_${e.player}`]);
        burst('feather', e.x, e.y, 12, ['#ffffff', '#eee3ff']);
        puff('flash', e.x, e.y, 180, 0.3);
        quake = 1;
      } else if (e.type === 'build') {
        building.set(tileKey(e.x, e.y), 0);
        puff('wave', e.x, e.y, 60, 0.35, COLORS[e.player]);
      } else if (e.type === 'respawn') {
        puff('wave', e.x, e.y, 80, 0.5, COLORS[e.player]);
      } else if (e.type === 'bounce') {
        puff('dust', e.x, e.y, 24, 0.3);
      } else if (e.type === 'capture' || e.type === 'end') {
        burst('confetti', e.x, e.y, 80, CONFETTI);
        puff('wave', e.x, e.y, 220, 0.8, COLORS[e.player] ?? '#fff');
        quake = Math.max(quake, 0.5);
      }
    }
  }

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
    ctx.lineCap = 'round';
    ctx.stroke();
  };
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  /** Ritar en bild med mitten i (x, y). Bilderna är sparade i dubbel upplösning. */
  function sprite(name: string, x: number, y: number, size = 1, angle = 0) {
    const img = image(name);
    if (!img) return;
    const w = (img.naturalWidth / 2) * size;
    const h = (img.naturalHeight / 2) * size;
    if (!angle) return ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  /** Ljus som läggs till det som redan ritats. */
  function light(name: string, x: number, y: number, w: number, h: number, alpha = 1) {
    const img = image(name);
    if (!img) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, x - w / 2, y - h / 2, w, h);
    ctx.restore();
  }

  function headlight(v: Vehicle) {
    const img = image('beam');
    if (!img || !alive(v)) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = v.battery > 0 ? 0.55 : 0.15;
    ctx.translate(v.x, v.y);
    ctx.rotate(v.angle);
    ctx.drawImage(img, 20, -75, 200, 150);
    ctx.restore();
  }

  function cart(v: Vehicle, time: number) {
    if (!alive(v)) return;
    const m = carts[v.id];
    const sheet = image(`carts_${v.id}`);
    const turn = Math.PI * 2;
    const direction = ((Math.round((v.angle / turn) * DIRECTIONS) % DIRECTIONS) + DIRECTIONS) % DIRECTIONS;
    const index = (Math.floor(m.travelled / 7) % 4) * DIRECTIONS + direction;
    const back = m.recoil * 7;
    const x = v.x - Math.cos(v.angle) * back + Math.sin(time * 70) * m.hurt * 4;
    const y = v.y - Math.sin(v.angle) * back - (v.moving ? Math.abs(Math.sin(m.travelled / 9)) * 2.5 : 0);
    ctx.save();
    if (v.invulnerable > 0) ctx.globalAlpha = 0.55 + 0.4 * Math.sin(time * 18);
    const size = CART_FRAME * 2;
    if (sheet) {
      ctx.drawImage(sheet, (index % 16) * size, Math.floor(index / 16) * size, size, size,
        x - CART_FRAME / 2, y - CART_FRAME / 2, CART_FRAME, CART_FRAME);
    }
    ctx.restore();
  }

  /** Last, liv och batteri ovanpå allt annat så att det alltid går att läsa. */
  function badges(v: Vehicle) {
    if (!alive(v)) return;
    for (let i = 0; i < v.blocks; i++) {
      sprite(`block_${i % 4}`, v.x - (v.blocks - 1) * 5 + i * 10, v.y - 44, 0.42);
    }
    for (let i = 0; i < CFG.hitsToBreak; i++) {
      circle(v.x - 12 + i * 12, v.y + 38, 4.5, i < CFG.hitsToBreak - v.hits ? '#fff' : 'rgba(0,0,0,.4)');
    }
    if (v.battery < 35) {
      box(v.x - 22, v.y + 47, 44, 7, 3, 'rgba(0,0,0,.55)');
      box(v.x - 22, v.y + 47, 44 * (v.battery / CFG.batteryMax), 7, 3, v.battery < 15 ? '#ef476f' : '#ffd166');
    }
  }

  function captureRing(x: number, y: number, r: number, part: number, player: number, time: number) {
    ring(x, y, r, 1, 'rgba(0,0,0,.35)', 14);
    ring(x, y, r, part, COLORS[player], 10 + Math.sin(time * 14) * 2);
  }

  function world(state: GameState, humans: number[], time: number) {
    const bg = image('background');
    if (bg) ctx.drawImage(bg, 0, 0, WIDTH, HEIGHT);

    // Det som ligger platt på golvet.
    for (const b of state.bases) {
      const { x, y } = baseCenter(b);
      ctx.setLineDash([14, 16]);
      ctx.lineDashOffset = -time * 14;
      ring(x, y, CFG.baseCaptureRadius, 1, b.owner === null ? 'rgba(255,255,255,.28)' : COLORS[b.owner], 4);
      ctx.setLineDash([]);
    }
    for (const f of state.forts) {
      light('glow_warm', f.flag.x, f.flag.y, 150, 150, 0.3);
      ring(f.flag.x, f.flag.y, CFG.flagCaptureRadius, 1, `${COLORS[f.owner]}66`, 5);
      for (const s of f.slots) {
        if (s.hp > 0) continue;
        const at = tileCenter(s.col, s.row);
        sprite(`slot_${f.owner}`, at.x, at.y);
      }
    }
    for (const v of state.vehicles) headlight(v);

    // Det som står upp ritas bakifrån och fram, så att närmare saker täcker.
    const standing: { y: number; x?: number; draw: () => void }[] = [];
    for (const o of state.obstacles) {
      const x = (o.col + o.w / 2) * T;
      const y = (o.row + o.h / 2) * T;
      standing.push({ y: o.row * T + 1, draw: () => sprite(o.kind, x, y) });
    }
    for (const b of state.bases) {
      const { x, y } = baseCenter(b);
      standing.push({
        y: y - T / 2,
        draw: () => {
          sprite(`base_${b.kind}`, x, y);
          if (b.owner !== null) sprite(`flag_${b.owner}_${Math.floor(time * 8) % 6}`, x + 30, y - 30, 0.7);
        },
      });
    }
    for (const f of state.forts) {
      for (const s of f.slots) {
        if (s.hp === 0) continue;
        const at = tileCenter(s.col, s.row);
        const key = `${s.col},${s.row}`;
        const shake = shaking.get(key) ?? 0;
        const built = building.get(key);
        standing.push({
          y: at.y,
          x: at.x,
          draw: () => sprite(`wall_${f.owner}_${s.hp}`, at.x + Math.sin(time * 60) * shake * 5, at.y,
            built === undefined ? 1 : 0.4 + 0.6 * pop(built)),
        });
      }
      standing.push({
        y: f.flag.y,
        draw: () => sprite(`flag_${f.owner}_${Math.floor(time * 8) % 6}`, f.flag.x, f.flag.y),
      });
    }
    for (const v of state.vehicles) standing.push({ y: v.y, draw: () => cart(v, time) });
    for (const p of state.pickups) {
      standing.push({
        y: p.y,
        draw: () => {
          if (p.kind === 'block') {
            sprite(`block_${(Math.floor(p.x / T) + Math.floor(p.y / T)) % 4}`, p.x, p.y);
            const twinkle = Math.sin(time * 3 + p.x) - 0.9;
            if (twinkle > 0) light('glow_warm', p.x - 6, p.y - 10, 30, 30, twinkle * 9);
          } else {
            light('glow_green', p.x, p.y, 80, 80, 0.35 + 0.2 * Math.sin(time * 4));
            sprite('battery', p.x, p.y - 3 + Math.sin(time * 4) * 3);
          }
        },
      });
    }
    // Vid samma höjd ritas vänster först: skuggorna faller åt höger och ska hamna
    // under grannen, inte ovanpå.
    standing.sort((a, b) => a.y - b.y || (a.x ?? 0) - (b.x ?? 0)).forEach((item) => item.draw());

    for (const s of state.shots) {
      const angle = Math.atan2(s.vy, s.vx);
      for (let i = 4; i > 0; i--) {
        circle(s.x - Math.cos(angle) * i * 12, s.y - 16 - Math.sin(angle) * i * 12, 8 - i * 1.4, `rgba(255,238,200,${0.5 - i * 0.1})`);
      }
      light('glow_warm', s.x, s.y - 16, 54, 54, 0.6);
      sprite(`cork_${s.owner}`, s.x, s.y, 1.25, angle);
    }

    // Visa var byggknappen skulle sätta en mur.
    for (const id of humans) {
      const v = state.vehicles[id];
      if (!alive(v) || v.blocks < CFG.wallCost) continue;
      const slot = buildTarget(state, v);
      if (!slot) continue;
      const at = tileCenter(slot.col, slot.row);
      const grow = Math.sin(time * 7) * 3;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(at.x - T / 2 + 3 - grow, at.y - T / 2 + 3 - grow, T - 6 + grow * 2, T - 6 + grow * 2, 14);
      ctx.stroke();
    }

    for (const b of state.bases) {
      const { x, y } = baseCenter(b);
      if (b.captureBy !== null) captureRing(x, y, 78, b.capture, b.captureBy, time);
    }
    for (const f of state.forts) {
      if (f.captureBy !== null) captureRing(f.flag.x, f.flag.y, CFG.flagCaptureRadius, f.capture, f.captureBy, time);
    }
    for (const v of state.vehicles) badges(v);
  }

  function animate(state: GameState, dt: number) {
    for (const v of state.vehicles) {
      const m = carts[v.id];
      const moved = Math.hypot(v.x - m.x, v.y - m.y);
      // Stora hopp är återuppbyggnad hemma, inte körning.
      if (moved < 40) m.travelled += moved;
      m.x = v.x;
      m.y = v.y;
      m.recoil = Math.max(0, m.recoil - dt * 7);
      m.hurt = v.hits > 0 && alive(v) ? Math.max(0, m.hurt - dt * 3) : 0;
      m.dust -= dt;
      if (alive(v) && v.moving && moved > 0.5 && m.dust <= 0) {
        m.dust = 0.07;
        puff('dust', v.x - Math.cos(v.angle) * 30, v.y - Math.sin(v.angle) * 30 + 6, 20, 0.45);
      }
    }
    for (const [key, t] of shaking) {
      if (t - dt * 4 <= 0) shaking.delete(key); else shaking.set(key, t - dt * 4);
    }
    for (const [key, t] of building) {
      if (t + dt * 3.5 >= 1) building.delete(key); else building.set(key, t + dt * 3.5);
    }
    quake = Math.max(0, quake - dt * 3);
  }

  function drawParticles(dt: number) {
    for (const p of particles) {
      p.age += dt;
      const left = Math.max(0, 1 - p.age / p.life);
      const falls = p.kind === 'chip' || p.kind === 'confetti' || p.kind === 'feather';
      if (falls) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.kind === 'feather' ? 90 : 520) * dt;
        p.vx *= 1 - dt * (p.kind === 'feather' ? 2.5 : 1);
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, left * 2.5);
      if (p.kind === 'dust') {
        ctx.globalAlpha = left * 0.35;
        circle(p.x, p.y - p.age * 14, p.size * (0.3 + p.age / p.life * 0.5), '#f3e2c8');
      } else if (p.kind === 'flash') {
        light('glow_warm', p.x, p.y, p.size * (1 + p.age), p.size * (1 + p.age), left);
      } else if (p.kind === 'wave') {
        ring(p.x, p.y, p.size * (0.25 + (p.age / p.life)), 1, p.color, 10 * left);
      } else if (p.kind === 'chip') {
        sprite(p.color, p.x, p.y, 0.5 + p.size / 16, p.spin * p.age);
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin * p.age * (p.kind === 'feather' ? 0.25 : 1));
        const flat = p.kind === 'confetti' ? Math.abs(Math.cos(p.age * 12 + p.spin)) : 0.35;
        box(-p.size / 2, (-p.size * flat) / 2, p.kind === 'feather' ? p.size * 2.2 : p.size, p.size * flat, p.size * flat / 2, p.color);
      }
      ctx.restore();
    }
    particles = particles.filter((p) => p.age < p.life);
  }

  function panel(x: number, y: number, w: number, h: number) {
    const fill = ctx.createLinearGradient(0, y, 0, y + h);
    fill.addColorStop(0, 'rgba(62,50,120,.92)');
    fill.addColorStop(1, 'rgba(30,23,66,.92)');
    box(x, y, w, h, 22, fill);
    ctx.strokeStyle = 'rgba(255,255,255,.22)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function hud(state: GameState, labels: string[]) {
    const t = Math.ceil(state.timeLeft);
    panel(WIDTH / 2 - 86, 10, 172, 60);
    ctx.fillStyle = t <= 30 ? '#ffd166' : '#fff';
    ctx.font = '900 40px ui-rounded, system-ui';
    ctx.fillText(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, WIDTH / 2, 42);

    state.vehicles.forEach((v, i) => {
      const x = i === 0 ? 16 : WIDTH - 416;
      panel(x, 10, 400, 106);
      ctx.textAlign = 'left';
      ctx.fillStyle = COLORS[i];
      ctx.font = '900 32px ui-rounded, system-ui';
      ctx.fillText(labels[i], x + 22, 42);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`★ ${score(state, i)}`, x + 378, 42);
      for (let b = 0; b < CFG.maxBlocks; b++) {
        ctx.globalAlpha = b < v.blocks ? 1 : 0.18;
        sprite(`block_${b % 4}`, x + 32 + b * 24, 86, 0.8);
      }
      ctx.globalAlpha = 1;
      box(x + 238, 74, 140, 22, 11, 'rgba(0,0,0,.45)');
      if (v.battery > 0) {
        box(x + 238, 74, Math.max(22, 140 * (v.battery / CFG.batteryMax)), 22, 11, v.battery < 20 ? '#ef476f' : '#43d488');
      }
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

    animate(state, dt);
    ctx.save();
    ctx.translate(Math.sin(time * 53) * quake * 7, Math.cos(time * 61) * quake * 7);
    world(state, humans, time);
    drawParticles(dt);
    ctx.restore();
    hud(state, labels);
    ctx.restore();
  }

  function clear() {
    particles = [];
    carts = [motion(), motion()];
    shaking.clear();
    building.clear();
    quake = 0;
  }

  return { draw, effects, resize, clear };
}
