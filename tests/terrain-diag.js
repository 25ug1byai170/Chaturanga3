// Diagnostic: after a capture, report damage values (CPU and texel) and photograph the square from above.
const { launch, sleep } = require('./harness');
const fs = require('fs'), path = require('path');
(async () => {
  const out = []; const say = s => { out.push(s); fs.writeFileSync(path.join(__dirname, 'terrain-diag.txt'), out.join('\n')); };
  const { browser, page, log } = await launch();
  try {
    await sleep(1500); await page.click('#btn-start'); await sleep(3000);
    await page.evaluate(() => { window.game.S.speed = 3; window.game.renderEvery = 20; });
    const r = await page.evaluate(async () => {
      const g = window.game, TM = g.terrain;
      await g.tryMove([6, 4], [4, 4]); await g.tryMove([1, 3], [3, 3]); await g.tryMove([4, 4], [3, 3]);
      const i = 27; return { value: TM.damage.value[i], shown: TM.dmgShow[i], texel: TM.tState.image.data[i * 4 + 3], trailE4: TM.trans.sq[36].trail.amt, curD5: TM.trans.sq[i].cur };
    });
    say('after capture: ' + JSON.stringify(r));
    await sleep(4000);                          // let the golden dissolve particles fade so the ground is visible
    await page.evaluate(() => { const g = window.game; g.cam.setShot((dt, o) => { o.pos.set(-0.5, 2.6, 0.9); o.target.set(-0.5, 0, -0.4); o.fov = 40; return o; }, 0.001, 'focus'); g.cam.update(0.1, 0); g.renderer.render(g.scene, g.camera); });
    await page.screenshot({ path: path.join(__dirname, 'shots', '23-terrain-damage.png') });
  } catch (e) { say('EXCEPTION ' + e.stack); }
  say('errors: ' + JSON.stringify(log.errors.slice(0, 5)));
  await browser.close();
})();
