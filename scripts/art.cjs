// Sparar grafiken i src/web/art.ts som PNG (2x) för tvOS.
const fs = require('fs');
const { chromium } = require('playwright');

(async () => {
  const { build } = await import('vite');
  const result = await build({
    configFile: false,
    logLevel: 'warn',
    build: { write: false, minify: false, lib: { entry: 'src/web/art.ts', formats: ['iife'], name: 'Art' } },
  });
  const code = [result].flat()[0].output[0].code;

  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addScriptTag({ content: code });
  const images = await page.evaluate(() => Object.entries(window.Art.SPRITES)
    .map(([name, s]) => [name, window.Art.renderSprite(s, 2).toDataURL('image/png')]));
  const dir = 'tvos/PlayroomSiege/Art';
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, url] of images) fs.writeFileSync(`${dir}/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));
  await browser.close();
  console.log(`${images.length} bilder`);
})();
