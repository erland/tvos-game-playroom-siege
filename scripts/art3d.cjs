// Renderar modellerna i scripts/art3d/scene.js till bilder i assets/art3d/.
const fs = require('fs');
const { chromium } = require('playwright');

(async () => {
  const { build } = await import('vite');
  const result = await build({
    configFile: false,
    logLevel: 'error',
    define: { 'process.env.NODE_ENV': '"production"' },
    build: { write: false, lib: { entry: 'scripts/art3d/scene.js', formats: ['iife'], name: 'Art' } },
  });
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log(e.message));
  await page.addScriptTag({ content: [result].flat()[0].output[0].code });
  const images = await page.evaluate(() => window.render());
  fs.rmSync('assets/art3d', { recursive: true, force: true });
  fs.mkdirSync('assets/art3d', { recursive: true });
  for (const [name, url] of Object.entries(images)) {
    fs.writeFileSync(`assets/art3d/${name}`, Buffer.from(url.split(',')[1], 'base64'));
  }
  await browser.close();
  console.log(`${Object.keys(images).length} bilder`);
})();
