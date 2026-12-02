// In-browser terrain check: shader compiles, board renders, terrain stays synchronised through
// move / capture / undo / promotion with the real animations. Run: node tests/terrain-browser.js
const { launch, sleep } = require('./harness');
const fs = require('fs'), path = require('path');
(async () => {
  const out = []; const say = s => { out.push(s); fs.writeFileSync(path.join(__dirname, 'terrain-browser.txt'), out.join('\n')); };
  const shots = path.join(__dirname, 'shots'); fs.mkdirSync(shots, { recursive: true });
  const { browser, page, log } = await launch();
  const snap = async (file) => { await page.evaluate(() => window.game.renderer.render(window.game.scene, window.game.camera)); await page.screenshot({ path: path.join(shots, file) }); };
  try {
    await sleep(1500); await page.click('#btn-start'); await sleep(4000);
    await page.evaluate(() => { window.game.S.speed = 3; window.game.renderEvery = 20; });
    const prog = await page.evaluate(() => {
      const g = window.game; g.renderer.render(g.scene, g.camera);
      const gl = g.renderer.getContext(); const progs = g.renderer.info.programs || [];
      return { programs: progs.length, calls: g.renderer.info.render.calls, glError: gl.getError() };
    });
    say('render: ' + JSON.stringify(prog));
    await snap('20-terrain-board.png');
    // close-up over the white ranks (river, marsh, coast, forest)
    await page.evaluate(() => { const g = window.game; g.cam.setShot((dt, o) => { o.pos.set(1.5, 3.2, 7.4); o.target.set(0.5, 0, 2.6); o.fov = 40; return o; }, 0.001, 'focus'); g.cam.update(0.1, 0); });
    await snap('21-terrain-closeup.png');
    const res = await page.evaluate(async () => {
      const g = window.game, TM = g.terrain, S = (r, c) => TM.trans.sq[r * 8 + c];
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const r = {};
      g.loadFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
      const base0 = TM.trans.sq.map(s => s.base).join();
      await g.tryMove([6, 4], [4, 4]); r.moveSync = TM.verify(g.engine.getBoard()); await wait(2500);
      r.move = !S(6, 4).cur && S(4, 4).cur.type === 'pawn' && S(4, 4).blend === 1;
      await g.tryMove([1, 3], [3, 3]); await g.tryMove([4, 4], [3, 3]); r.captureSync = TM.verify(g.engine.getBoard()); await wait(2500);
      r.capture = S(3, 3).cur.side === 'white' && S(3, 3).blend === 1 && TM.damage.value[27] > 0.5 && !S(4, 4).cur;
      g.undo(); await wait(1500);
      r.undo = S(3, 3).cur.side === 'black' && TM.damage.value[27] === 0 && S(4, 4).cur.side === 'white' && TM.verify(g.engine.getBoard());
      await g.tryMove([4, 4], [3, 3]);                     // capture again for the screenshot
      r.base = TM.trans.sq.map(s => s.base).join() === base0;
      return r;
    });
    say('sequence: ' + JSON.stringify(res));
    await page.evaluate(() => { const g = window.game; g.cam.setShot((dt, o) => { o.pos.set(-0.6, 2.2, 3.2); o.target.set(-0.5, 0, -0.3); o.fov = 40; return o; }, 0.001, 'focus'); g.cam.update(0.1, 0); });
    await sleep(2500); await snap('22-terrain-after-capture.png');
    const promo = await page.evaluate(async () => {
      const g = window.game, TM = g.terrain; g.loadFen('7k/P6p/8/8/8/8/8/K7 w - - 0 1');
      await g.tryMove([1, 0], [0, 0], 'queen'); await new Promise(r => setTimeout(r, 2500));
      const s = TM.trans.sq[0]; return { ok: s.cur.type === 'queen' && s.blend === 1 && !TM.trans.sq[8].cur && TM.verify(g.engine.getBoard()) };
    });
    say('promotion: ' + JSON.stringify(promo));
    const hover = await page.evaluate(() => { const g = window.game; g.ui.setTerrainInfo(g.terrain.describe(6, 4)); return document.getElementById('terrain-info').textContent; });
    say('tooltip: ' + hover);
  } catch (e) { say('EXCEPTION ' + e.stack); }
  say('errors: ' + JSON.stringify(log.errors.slice(0, 8)));
  say('warnings: ' + JSON.stringify(log.warns.filter(w => !/GPU stall|ReadPixels/.test(w)).slice(0, 8)));
  await browser.close();
})();
