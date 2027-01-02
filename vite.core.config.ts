import { defineConfig } from 'vite';

// Bygger spellogiken till en enda fil som tvOS-appen läser in i JavaScriptCore.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'tvos/PlayroomSiege',
    emptyOutDir: false,
    minify: false,
    lib: { entry: 'src/core/bridge.ts', formats: ['iife'], name: 'SiegeCore', fileName: () => 'core.js' },
  },
});
