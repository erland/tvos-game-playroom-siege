// Skapar WAV-filer för tvOS ur samma tabell som webbens ljud.
import { mkdirSync, writeFileSync } from 'node:fs';
import { SOUNDS } from '../src/web/sounds.ts';

const RATE = 22050;
const dir = 'tvos/PlayroomSiege/Sounds';
mkdirSync(dir, { recursive: true });

const wave = {
  sine: (p) => Math.sin(p * Math.PI * 2),
  square: (p) => (p % 1 < 0.5 ? 1 : -1),
  triangle: (p) => 1 - 4 * Math.abs((p % 1) - 0.5),
  sawtooth: (p) => 2 * (p % 1) - 1,
};

for (const [name, [from, to, seconds, type]] of Object.entries(SOUNDS)) {
  const n = Math.round(RATE * seconds);
  const buffer = Buffer.alloc(44 + n * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + n * 2, 4);
  buffer.write('WAVEfmt ', 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(RATE, 24);
  buffer.writeUInt32LE(RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(n * 2, 40);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    phase += (from * (to / from) ** t) / RATE;
    const level = 0.35 * (0.001 / 0.08) ** t;
    buffer.writeInt16LE(Math.round(wave[type](phase) * level * 32767), 44 + i * 2);
  }
  writeFileSync(`${dir}/${name}.wav`, buffer);
}
