// Skärmdumpar och röktest i iPad-storlek. Kör `npm run preview` först.
const { chromium } = require('playwright');
const out = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  // Låtsashandkontroller för att kunna testa tvåspelarläget.
  await page.addInitScript(() => {
    window.__pads = [];
    navigator.getGamepads = () => window.__pads;
  });
  await page.goto('http://localhost:4173/');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/menu.png` });
  const two = () => page.locator('.panel button').nth(2);
  console.log('2p disabled, 0 pads:', await two().isDisabled());
  const addPads = (n) => page.evaluate((n) => {
    window.__pads = Array.from({ length: n }, (_, index) => ({
      index, connected: true, axes: [0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
    }));
  }, n);
  await addPads(1);
  await page.waitForTimeout(200);
  console.log('2p disabled, 1 pad:', await two().isDisabled());
  await addPads(2);
  await page.waitForTimeout(200);
  console.log('2p disabled, 2 pads:', await two().isDisabled());
  await two().click();
  await page.evaluate(() => { window.__pads[0].axes = [1, 0]; window.__pads[1].axes = [-1, 0]; });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/two.png` });
  await addPads(1);
  await page.waitForTimeout(300);
  console.log('after unplug:', await page.locator('.panel').innerText());
  await page.getByRole('button', { name: 'Till menyn' }).click();
  await addPads(0);
  await page.waitForTimeout(200);
  await page.locator('.panel button').nth(0).tap();
  console.log('touch controls visible:', await page.locator('#btn-fire').isVisible());
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/solo.png` });
  console.log('errors:', errors);
  await browser.close();
})();
