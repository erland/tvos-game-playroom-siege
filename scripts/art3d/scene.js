// 3D-modellerna bakom grafiken. Körs i en huvudlös webbläsare av scripts/art3d.cjs
// och renderas till bilder. En enhet = en ruta (60 bildpunkter i spelet).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** Hur snett uppifrån vi tittar. Marken behåller spelets rutnät. */
const TILT = 0.42;
const TILE = 60;
const SCALE = 2;
const COLORS = ['#e8482f', '#2f86ea'];
const DARK = ['#8f2417', '#17467f'];

let seed = 5;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
const environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const mat = (color, rough = 0.35, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (p, w, h, d, material, x, y, z, r = 0.06) =>
  add(p, new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), material, x, y, z);
const cyl = (p, r, h, material, x, y, z, r2 = r) => add(p, new THREE.CylinderGeometry(r2, r, h, 32), material, x, y, z);
const group = (p, x = 0, y = 0, z = 0, ry = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  p.add(g);
  return g;
};

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
function texture(w, h, draw) {
  const t = new THREE.CanvasTexture(canvas(w, h, draw));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Samma rumsljus och månljus för alla bilder, så att de hör ihop. */
function lit(shadowSize, mapSize) {
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.environmentIntensity = 0.28;
  scene.add(new THREE.HemisphereLight('#9fb4ff', '#3a2a20', 1.15));
  const moon = new THREE.DirectionalLight('#dbe4ff', 2.3);
  moon.position.set(-5, 8, -4);
  moon.castShadow = true;
  moon.shadow.mapSize.set(mapSize, mapSize);
  Object.assign(moon.shadow.camera, { left: -shadowSize, right: shadowSize, top: shadowSize, bottom: -shadowSize });
  moon.shadow.radius = 5;
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.02;
  scene.add(moon);
  const fill = new THREE.DirectionalLight('#ffc27a', 0.7);
  fill.position.set(6, 4, 5);
  scene.add(fill);
  return scene;
}

function camera(wide, high, cx, cz) {
  const cam = new THREE.OrthographicCamera(-wide / 2, wide / 2, (high / 2) * Math.cos(TILT), (-high / 2) * Math.cos(TILT), 0.1, 100);
  cam.position.set(cx, 30 * Math.cos(TILT), cz + 30 * Math.sin(TILT));
  cam.lookAt(cx, 0, cz);
  return cam;
}

/** En genomskinlig bild med markpunkten i mitten. size anges i spelets bildpunkter. */
function sprite(size, build, shadow = true) {
  const scene = lit(size / TILE, 1024);
  if (shadow) {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.38 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
  }
  build(scene);
  renderer.setSize(size * SCALE, size * SCALE);
  renderer.render(scene, camera(size / TILE, size / TILE, 0, 0));
  return canvas(size * SCALE, size * SCALE, (g) => g.drawImage(renderer.domElement, 0, 0));
}

// ---- Modeller ----

function brick(p, x, y, z, color, s = 0.94, h = 0.32, studs = [0, 1, 2, 3]) {
  const m = mat(color, 0.28);
  box(p, s, h, s, m, x, y + h / 2, z, 0.07);
  const light = mat(new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.3), 0.22);
  for (const i of studs) {
    const dx = (i % 2 ? 0.23 : -0.23) * s;
    const dz = (i > 1 ? 0.23 : -0.23) * s;
    cyl(p, s * 0.16, s * 0.13, m, x + dx, y + h + s * 0.06, z + dz, s * 0.15);
    cyl(p, s * 0.115, 0.012, light, x + dx, y + h + s * 0.128, z + dz);
  }
}

function wall(p, player, hp) {
  const color = COLORS[player];
  brick(p, 0, 0, 0, DARK[player], 0.96, 0.3, []);
  if (hp === 3) brick(p, 0, 0.3, 0, color);
  else if (hp === 2) {
    brick(group(p, 0.02, 0, -0.02, 0.13), 0, 0.3, 0, color, 0.9, 0.3, [0, 1, 2]);
    brick(group(p, 0.3, 0, 0.36, 0.7), 0, 0.3, 0, color, 0.22, 0.14, []);
  } else {
    const a = group(p, -0.18, 0, -0.14, -0.25);
    brick(a, 0, 0.28, 0, color, 0.52, 0.24, [1, 2]);
    a.rotation.z = 0.12;
    brick(group(p, 0.24, 0, 0.2, 0.6), 0, 0.3, 0, color, 0.36, 0.18, [0]);
    brick(group(p, -0.22, 0, 0.28, 1.1), 0, 0.3, 0, color, 0.22, 0.14, []);
    brick(group(p, 0.3, 0, -0.28, 0.3), 0, 0.3, 0, color, 0.18, 0.1, []);
  }
}

/** Vagnen pekar åt +x. phase 0..3 vrider nyckel och hjul. */
function cart(p, player, angle, phase) {
  const g = group(p, 0, 0, 0, -angle);
  g.scale.setScalar(1.08);
  const paint = mat(COLORS[player], 0.18, { metalness: 0.22 });
  const tire = mat('#1d1b22', 0.75);
  const hub = mat('#eef0f8', 0.2, { metalness: 0.85 });
  const spin = (phase / 4) * (Math.PI / 2);
  for (const x of [-0.27, 0.27]) for (const z of [-0.33, 0.33]) {
    add(g, new THREE.TorusGeometry(0.125, 0.082, 16, 32), tire, x, 0.21, z);
    const wheel = group(g, x, 0.21, z + Math.sign(z) * 0.05);
    wheel.rotation.z = -spin;
    box(wheel, 0.17, 0.045, 0.04, hub, 0, 0, 0, 0.01);
    box(wheel, 0.045, 0.17, 0.04, hub, 0, 0, 0, 0.01);
    for (let i = 0; i < 4; i++) {
      const a = spin + (i * Math.PI) / 2;
      box(g, 0.07, 0.05, 0.17, mat('#46414f', 0.8), x + Math.cos(a) * 0.19, 0.21 + Math.sin(a) * 0.19, z, 0.015);
    }
  }
  box(g, 0.9, 0.22, 0.5, paint, 0, 0.34, 0, 0.1);
  box(g, 0.48, 0.07, 0.54, mat('#fff1c9', 0.3), -0.08, 0.46, 0, 0.03);
  add(g, new THREE.SphereGeometry(0.23, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), paint, -0.08, 0.47, 0);
  const barrel = cyl(g, 0.082, 0.46, mat(DARK[player], 0.25, { metalness: 0.4 }), 0.3, 0.57, 0);
  barrel.rotation.z = -Math.PI / 2;
  add(g, new THREE.TorusGeometry(0.083, 0.035, 12, 24), hub, 0.54, 0.57, 0).rotation.y = Math.PI / 2;
  for (const z of [-0.14, 0.14]) {
    add(g, new THREE.SphereGeometry(0.095, 20, 14), mat('#ffffff', 0.15), 0.39, 0.47, z);
    add(g, new THREE.SphereGeometry(0.048, 16, 10), mat('#15131c', 0.1), 0.455, 0.515, z);
  }
  const brass = mat('#e3b94f', 0.22, { metalness: 1 });
  cyl(g, 0.038, 0.2, brass, -0.51, 0.38, 0).rotation.z = Math.PI / 2;
  const key = group(g, -0.65, 0.38, 0);
  key.rotation.x = (phase / 4) * Math.PI;
  for (const z of [-0.12, 0.12]) add(key, new THREE.TorusGeometry(0.095, 0.036, 12, 28), brass, 0, 0, z).rotation.x = Math.PI / 2;
}

function flag(p, player, frame) {
  cyl(p, 0.3, 0.12, mat('#b98248', 0.6), 0, 0.06, 0);
  cyl(p, 0.055, 1.15, mat('#d3a066', 0.55), 0, 0.62, 0);
  add(p, new THREE.SphereGeometry(0.11, 24, 16), mat('#ffd166', 0.25, { metalness: 0.7 }), 0, 1.24, 0);
  const cloth = new THREE.PlaneGeometry(0.82, 0.52, 24, 8);
  const pos = cloth.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + 0.41;
    pos.setZ(i, Math.sin(x * 8 - (frame / 6) * Math.PI * 2) * 0.13 * x);
    pos.setY(i, pos.getY(i) - x * x * 0.1);
  }
  cloth.computeVertexNormals();
  add(p, cloth, mat(COLORS[player], 0.8, { side: THREE.DoubleSide }), 0.46, 0.9, 0).rotation.x = -0.6;
}

function shoebox(p) {
  const card = mat('#dca765', 0.85);
  box(p, 1.75, 0.08, 1.6, mat('#a8763f', 0.9), 0, 0.04, 0);
  for (const [w, d, x, z] of [[1.8, 0.1, 0, -0.8], [1.8, 0.1, 0, 0.8], [0.1, 1.6, -0.88, 0], [0.1, 1.6, 0.88, 0]]) {
    box(p, w, 0.55, d, card, x, 0.3, z, 0.03);
  }
  const lid = group(p, 0.1, 0.66, 0.1, -0.18);
  box(lid, 1.9, 0.09, 0.62, mat('#f0c27e', 0.8), 0, 0, 0, 0.03);
  box(lid, 0.6, 0.012, 0.3, mat('#fff6e0', 0.7), 0, 0.052, 0, 0.004);
}

function pillows(p) {
  ['#ff9fb6', '#93d8fa', '#bdf2c9', '#ffe89a'].forEach((c, i) => {
    const g = group(p, (i % 2) * 0.88 - 0.44, 0, Math.floor(i / 2) * 0.88 - 0.44, (rnd() - 0.5) * 0.35);
    box(g, 0.86, 0.4, 0.86, mat(c, 0.95), 0, 0.22, 0, 0.19);
    add(g, new THREE.SphereGeometry(0.065, 12, 8), mat('#fff', 0.6), 0, 0.43, 0);
  });
}

/** Öppet dockskåp utan tak, så att rummen syns uppifrån. */
function dollhouse(p) {
  const wallPaint = mat('#ff9fc0', 0.5);
  const trim = mat('#fff4e6', 0.6);
  box(p, 1.8, 0.1, 1.7, mat('#e8b878', 0.7), 0, 0.05, 0, 0.03);
  for (const [w, d, x, z] of [[1.82, 0.1, 0, -0.84], [0.1, 1.7, -0.86, 0], [0.1, 1.7, 0.86, 0], [0.62, 0.1, -0.6, 0.82], [0.62, 0.1, 0.6, 0.82]]) {
    box(p, w, 0.5, d, wallPaint, x, 0.34, z, 0.025);
    box(p, w + 0.02, 0.05, d + 0.02, trim, x, 0.61, z, 0.015);
  }
  box(p, 0.07, 0.34, 0.95, wallPaint, 0.06, 0.26, -0.34, 0.02);
  // Säng, matta, bord och badkar.
  box(p, 0.46, 0.14, 0.7, mat('#8fd0f0', 0.8), -0.52, 0.18, -0.38, 0.05);
  box(p, 0.34, 0.08, 0.18, trim, -0.52, 0.29, -0.62, 0.04);
  cyl(p, 0.4, 0.02, mat('#8a63c4', 0.95), -0.28, 0.11, 0.38);
  cyl(p, 0.2, 0.07, mat('#b9473a', 0.5), -0.28, 0.3, 0.38);
  cyl(p, 0.035, 0.2, trim, -0.28, 0.18, 0.38);
  box(p, 0.5, 0.2, 0.34, mat('#ffffff', 0.2), 0.48, 0.2, -0.56, 0.12);
  box(p, 0.36, 0.02, 0.22, mat('#6fd3ff', 0.1), 0.48, 0.305, -0.56, 0.008);
  box(p, 0.48, 0.24, 0.3, mat('#4fbd5a', 0.85), 0.46, 0.22, 0.42, 0.08);
}

/** Tre rutor på höjden. */
function books(p) {
  for (const [w, d, color, y, ry] of [[0.98, 2.9, '#8a63c4', 0, 0.015], [0.9, 2.45, '#2fa48e', 0.2, -0.06], [0.8, 1.9, '#d8594a', 0.4, 0.07]]) {
    const g = group(p, 0, y, 0, ry);
    box(g, w, 0.05, d, mat(color, 0.5), 0, 0.025, 0, 0.02);
    box(g, w - 0.08, 0.12, d - 0.07, mat('#fff5dc', 0.8), 0.04, 0.11, 0, 0.02);
    box(g, w, 0.05, d, mat(color, 0.5), 0, 0.195, 0, 0.02);
    box(g, 0.08, 0.22, d, mat(color, 0.5), -w / 2 + 0.04, 0.11, 0, 0.03);
    box(g, w * 0.5, 0.012, 0.09, mat('#ffd76a', 0.3, { metalness: 0.8 }), 0, 0.222, -d * 0.28, 0.004);
  }
}

/** Två rutor på bredden. */
function crayons(p) {
  ['#ffc93c', '#4fbd5a', '#f2688a'].forEach((c, i) => {
    const g = group(p, 0, 0.16, (i - 1) * 0.31);
    const m = mat(c, 0.45);
    cyl(g, 0.15, 1.5, m, -0.12, 0, 0).rotation.z = Math.PI / 2;
    cyl(g, 0.15, 0.3, m, 0.78, 0, 0, 0.03).rotation.z = -Math.PI / 2;
    cyl(g, 0.154, 0.7, mat('#fff3d4', 0.8), -0.15, 0, 0).rotation.z = Math.PI / 2;
    cyl(g, 0.157, 0.08, m, -0.4, 0, 0).rotation.z = Math.PI / 2;
  });
}

function battery(p) {
  const g = group(p, 0, 0.17, 0, 0.5);
  cyl(g, 0.17, 0.5, mat('#37c97e', 0.25, { metalness: 0.4, emissive: '#0d5a34' }), 0, 0, 0).rotation.z = Math.PI / 2;
  cyl(g, 0.175, 0.1, mat('#ffe066', 0.3), -0.1, 0, 0).rotation.z = Math.PI / 2;
  cyl(g, 0.07, 0.09, mat('#eee', 0.2, { metalness: 1 }), 0.29, 0, 0).rotation.z = Math.PI / 2;
}

function cork(p, player) {
  const g = group(p, 0, 0.45, 0);
  g.rotation.z = -Math.PI / 2;
  cyl(g, 0.105, 0.3, mat('#d99a55', 0.9), 0, 0, 0, 0.15);
  cyl(g, 0.14, 0.08, mat(COLORS[player], 0.35), 0, 0.02, 0, 0.146);
}

// ---- Golvet ----

function background() {
  const W = 32;
  const H = 18;
  const scene = lit(20, 2048);
  const wood = texture(3072, 1728, (g, w, h) => {
    const plank = h / 18;
    for (let row = 0; row < 18; row++) {
      for (let x = -rnd() * 400; x < w;) {
        const len = 360 + rnd() * 400;
        const l = 40 + rnd() * 9;
        g.fillStyle = `hsl(${27 + rnd() * 6} 50% ${l}%)`;
        g.fillRect(x, row * plank, len, plank);
        for (let i = 0; i < 14; i++) {
          g.strokeStyle = `hsla(22 55% ${l - 13}% / ${0.1 + rnd() * 0.2})`;
          g.lineWidth = 1 + rnd() * 2.5;
          const y = row * plank + rnd() * plank;
          g.beginPath();
          g.moveTo(x, y);
          g.bezierCurveTo(x + len * 0.3, y + rnd() * 12 - 6, x + len * 0.6, y + rnd() * 12 - 6, x + len, y);
          g.stroke();
        }
        g.fillStyle = 'rgba(50,25,8,.45)';
        g.fillRect(x, row * plank, 3, plank);
        x += len;
      }
      g.fillStyle = 'rgba(50,25,8,.4)';
      g.fillRect(0, row * plank, w, 2);
    }
  });
  const floor = add(scene, new THREE.PlaneGeometry(36, 22), mat('#ffffff', 0.6, { map: wood }), W / 2, 0, H / 2);
  floor.rotation.x = -Math.PI / 2;
  const rug = texture(1100, 1600, (g, w, h) => {
    g.fillStyle = '#6a59b8';
    g.beginPath();
    g.roundRect(0, 0, w, h, 90);
    g.fill();
    g.strokeStyle = '#ffd56e';
    g.lineWidth = 24;
    g.strokeRect(70, 70, w - 140, h - 140);
    g.strokeStyle = '#a6ddf5';
    g.lineWidth = 10;
    g.strokeRect(112, 112, w - 224, h - 224);
    // Stjärnor i mattan.
    g.fillStyle = 'rgba(255,233,160,.4)';
    for (let i = 0; i < 22; i++) {
      const x = 170 + rnd() * (w - 340);
      const y = 170 + rnd() * (h - 340);
      const r = 14 + rnd() * 22;
      g.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI) / 5;
        const d = k % 2 ? r * 0.45 : r;
        g.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d);
      }
      g.fill();
    }
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 60000; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.1)';
      g.fillRect(rnd() * w, rnd() * h, 2, 5);
    }
  });
  const mesh = add(scene, new THREE.PlaneGeometry(11, 16), mat('#ffffff', 0.95, { map: rug, transparent: true }), W / 2, 0.015, H / 2);
  mesh.rotation.x = -Math.PI / 2;
  // En varm nattlampa vid varje fort.
  for (const x of [2, W - 2]) {
    const lamp = new THREE.PointLight('#ffb45e', 26, 11, 1.6);
    lamp.position.set(x, 2.6, 7.6);
    scene.add(lamp);
  }
  renderer.setSize(W * TILE * SCALE, H * TILE * SCALE);
  renderer.render(scene, camera(W, H, W / 2, H / 2));
  return canvas(W * TILE * SCALE, H * TILE * SCALE, (g, w, h) => {
    g.drawImage(renderer.domElement, 0, 0);
    g.scale(SCALE, SCALE);
    // Natten: golvet blir mörkare och blåare, utom där nattlamporna lyser.
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = '#9597cc';
    g.fillRect(0, 0, 1920, 1080);
    g.globalCompositeOperation = 'screen';
    for (const x of [200, 1720]) {
      const warm = g.createRadialGradient(x, 500, 0, x, 500, 420);
      warm.addColorStop(0, 'rgba(255,165,80,.34)');
      warm.addColorStop(1, 'rgba(255,165,80,0)');
      g.fillStyle = warm;
      g.fillRect(0, 0, 1920, 1080);
    }
    g.restore();
    // Månljus genom fönstret.
    g.save();
    g.globalCompositeOperation = 'screen';
    g.filter = 'blur(24px)';
    g.fillStyle = 'rgba(120,155,255,.17)';
    g.translate(880, 150);
    g.transform(1, 0, -0.45, 1, 0, 0);
    for (const [x, y] of [[0, 0], [280, 0], [0, 370], [280, 370]]) g.fillRect(x, y, 245, 335);
    g.restore();
    const v = g.createRadialGradient(960, 540, 480, 960, 540, 1180);
    v.addColorStop(0, 'rgba(20,14,60,0)');
    v.addColorStop(1, 'rgba(20,14,60,.38)');
    g.fillStyle = v;
    g.fillRect(0, 0, 1920, 1080);
  });
}

// ---- Platta effekter ----

function glow(inner) {
  return canvas(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, inner);
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
}

/** Strålkastarens ljuskägla, pekar åt höger med start i vänsterkanten. */
const beam = () => canvas(256, 192, (g) => {
  g.filter = 'blur(12px)';
  const fade = g.createLinearGradient(0, 0, 256, 0);
  fade.addColorStop(0, 'rgba(255,225,170,.5)');
  fade.addColorStop(1, 'rgba(255,225,170,0)');
  g.fillStyle = fade;
  g.beginPath();
  g.moveTo(8, 86);
  g.lineTo(236, 22);
  g.lineTo(236, 170);
  g.lineTo(8, 106);
  g.fill();
});

const slot = (player) => canvas(128, 128, (g) => {
  g.strokeStyle = ['rgba(255,150,130,.45)', 'rgba(140,195,255,.45)'][player];
  g.lineWidth = 5;
  g.setLineDash([14, 14]);
  g.beginPath();
  g.roundRect(22, 22, 84, 84, 16);
  g.stroke();
});

const DIRECTIONS = 32;
const PHASES = 4;
const CART_FRAME = 112;

/** Alla riktningar och faser i en bild: 16 kolumner, 8 rader. */
function cartSheet(player) {
  const size = CART_FRAME * SCALE;
  const sheet = canvas(16 * size, ((DIRECTIONS * PHASES) / 16) * size, () => {});
  const g = sheet.getContext('2d');
  for (let phase = 0; phase < PHASES; phase++) {
    for (let d = 0; d < DIRECTIONS; d++) {
      const i = phase * DIRECTIONS + d;
      const frame = sprite(CART_FRAME, (s) => cart(s, player, (d / DIRECTIONS) * Math.PI * 2, phase));
      g.drawImage(frame, (i % 16) * size, Math.floor(i / 16) * size);
    }
  }
  return sheet;
}

window.render = () => {
  const images = {
    base_shoebox: sprite(192, shoebox),
    base_pillows: sprite(192, pillows),
    base_dollhouse: sprite(192, dollhouse),
    books: sprite(256, books),
    crayons: sprite(192, crayons),
    battery: sprite(64, battery),
    glow_warm: glow('rgba(255,190,100,.75)'),
    glow_green: glow('rgba(110,255,180,.7)'),
    beam: beam(),
  };
  ['#ffc843', '#25b687', '#f58f3d', '#a678ec'].forEach((c, i) => {
    images[`block_${i}`] = sprite(64, (s) => brick(group(s, 0, 0, 0, 0.4 * i - 0.5), 0, 0, 0, c, 0.44, 0.22));
  });
  for (const p of [0, 1]) {
    images[`slot_${p}`] = slot(p);
    images[`cork_${p}`] = sprite(64, (s) => cork(s, p), false);
    images[`chip_${p}`] = sprite(40, (s) => brick(s, 0, 0, 0, COLORS[p], 0.28, 0.14, [0, 3]), false);
    for (const hp of [1, 2, 3]) images[`wall_${p}_${hp}`] = sprite(112, (s) => wall(s, p, hp));
    for (let f = 0; f < 6; f++) images[`flag_${p}_${f}`] = sprite(176, (s) => flag(s, p, f));
    images[`carts_${p}`] = cartSheet(p);
  }
  const out = Object.fromEntries(Object.entries(images).map(([k, c]) => [`${k}.webp`, c.toDataURL('image/webp', 0.92)]));
  out['background.webp'] = background().toDataURL('image/webp', 0.86);
  return out;
};
