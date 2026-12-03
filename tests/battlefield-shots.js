// Battlefield look check: 3D terrain blocks, characters standing on the ground (no pedestals), the battlefield
// setting, and a move caught mid-stride. Run: node tests/battlefield-shots.js  (writes tests/shots/3x-*.png)
const { launch, sleep } = require('./harness');
const fs = require('fs'), path = require('path');
(async () => {
  const out = []; const say = s => { out.push(s); fs.writeFileSync(path.join(__dirname, 'battlefield-shots.txt'), out.join('\n')); };
  const shots = path.join(__dirname, 'shots'); fs.mkdirSync(shots, { recursive: true });
  const { browser, page, log } = await launch();
  const shot = async (file, pos, target, fov) => {
    await page.evaluate((p, t, f) => { const g = window.game; g.cam.setShot((dt, o) => { o.pos.set(p[0], p[1], p[2]); o.target.set(t[0], t[1], t[2]); o.fov = f; return o; }, 0.001, 'focus'); g.cam.update(0.1, g.time); g.renderer.render(g.scene, g.camera); }, pos, target, fov || 40);
    await page.screenshot({ path: path.join(shots, file) });
  };
  try {
    await sleep(1500); await page.click('#btn-start'); await sleep(4000);
    const info = await page.evaluate(() => {
      const g = window.game, rr = g.pieces.rigs, r = rr && rr.values ? Array.from(rr.values()) : (rr || []);
      const peds = r.filter(x => x.ped).length;
      const feet = r.map(x => +(x.gy || 0).toFixed(3));
      return { rigs: r.length, pedestals: peds, groundMin: Math.min(...feet), groundMax: Math.max(...feet), calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles };
    });
    say('scene: ' + JSON.stringify(info));
    await shot('30-battlefield-strategic.png', [0, 8.4, 13.2], [0, 0, 0], 38);
    await shot('31-battlefield-low.png', [3.2, 0.9, 6.6], [0, 0.4, 1.0], 36);
    await shot('32-battlefield-black.png', [-2.5, 2.4, -9.5], [0, 0.3, -1.5], 40);
    await shot('33-battlefield-wide.png', [14, 5.5, 10], [0, 0, 0], 40);
    // a move caught mid-stride: the Ashwarohi gallops g1 -> f3 over the blocks
    await page.evaluate(() => { const g = window.game; g.S.speed = 1; window.__mv = g.tryMove([7, 6], [5, 5]); });
    // wait until the knight is in the air / mid-gallop (between its start and target squares)
    for (let i = 0; i < 200; i++) {
      const z = await page.evaluate(() => { const g = window.game, r = g.pieces.group.children.concat(g.scene.children).map(o => o.userData.rig).filter(Boolean).find(x => x.type === 'knight' && x.side === 'white' && x.root.position.x > 1.0 && x.root.position.x < 3.0); return r ? r.root.position.z : 9; });
      if (z < 2.9 && z > 2.0) break; await sleep(60);
    }
    await page.evaluate(() => { const g = window.game; g.S.speed = 0.0001; g.cam.setShot((dt, o) => { o.pos.set(4.2, 0.75, 1.2); o.target.set(2.0, 0.35, 2.6); o.fov = 38; return o; }, 0.001, 'focus'); g.cam.update(0.1, g.time); g.renderer.render(g.scene, g.camera); });
    await page.screenshot({ path: path.join(shots, '34-move-midstride.png') });
    await page.evaluate(() => { window.game.S.speed = 3; });
    await page.evaluate(() => window.__mv);
    await sleep(1500);
    const after = await page.evaluate(() => { const g = window.game; return { sync: g.terrain.verify(g.engine.getBoard()), knightOnF3: !!(g.engine.getBoard()[5][5] && g.engine.getBoard()[5][5].type === 'knight') }; });
    say('after move: ' + JSON.stringify(after));
  } catch (e) { say('EXCEPTION ' + e.stack); }
  say('errors: ' + JSON.stringify(log.errors.slice(0, 8)));
  say('warnings: ' + JSON.stringify(log.warns.filter(w => !/GPU stall|ReadPixels/.test(w)).slice(0, 8)));
  await browser.close();
})();
