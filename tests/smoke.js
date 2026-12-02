// Smoke test: page loads, menu renders, game starts, no console errors. Screenshots into tests/shots.
const { launch, sleep } = require('./harness');
const fs = require('fs'), path = require('path');
(async () => {
  const shots = path.join(__dirname, 'shots'); fs.mkdirSync(shots, { recursive: true });
  const out = [];
  const { browser, page, log } = await launch();
  try {
    await sleep(2500);
    await page.screenshot({ path: path.join(shots, '01-menu.png') });
    out.push('webgl: ' + await page.evaluate(() => !!window.game && !!window.game.renderer.getContext()));
    await page.click('#btn-start');
    await sleep(6000);
    await page.screenshot({ path: path.join(shots, '02-start.png') });
    out.push('state: ' + await page.evaluate(() => window.game.state));
    out.push('rigs: ' + await page.evaluate(() => window.game.pieces.rigs.size));
    out.push('drawcalls: ' + await page.evaluate(() => window.game.renderer.info.render.calls) + ' tris: ' + await page.evaluate(() => window.game.renderer.info.render.triangles));
  } catch (e) { out.push('EXCEPTION ' + e.message); }
  out.push('ERRORS: ' + JSON.stringify(log.errors, null, 1));
  out.push('WARNS: ' + JSON.stringify(log.warns.slice(0, 5)));
  fs.writeFileSync(path.join(__dirname, 'out.txt'), out.join('\n'));
  await browser.close();
})();
