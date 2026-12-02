// Model audit: renders close-ups of every character (both armies) and key animation poses into
// tests/shots/gallery-*.png.   Run: node tests/gallery.js
const { launch, sleep } = require('./harness');
const fs = require('fs'), path = require('path');
(async () => {
  const shots = path.join(__dirname, 'shots'); fs.mkdirSync(shots, { recursive: true });
  const { browser, page, log } = await launch({ w: 1280, h: 720 });
  await sleep(1500); await page.click('#btn-start'); await sleep(1500);
  const sheet = async (file, spec) => {
    const url = await page.evaluate(async (spec) => {
      const g = window.game, T = THREE;
      g.renderEvery = 100000; document.getElementById('hud').classList.add('hidden');
      const cols = spec.cols, tw = 300, th = 330, rows = Math.ceil(spec.tiles.length / cols);
      const cv = document.createElement('canvas'); cv.width = cols * tw; cv.height = rows * th; const ctx = cv.getContext('2d');
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
      if (spec.fen) g.loadFen(spec.fen);
      g.S.reset();
      for (let i = 0; i < spec.tiles.length; i++) {
        const t = spec.tiles[i], rig = g.pieces.rigAt(t.sq[0], t.sq[1]);
        if (!rig) continue;
        rig.reset(); Object.assign(rig.act, t.act || {}); Object.assign(rig.loco, t.loco || {});
        if (t.yaw !== undefined) rig.root.rotation.y = t.yaw;
        g.pieces.update(0, 3 + i);
        const p = rig.root.position, s = t.side || (p.z > 0 ? -1 : 1), d = t.dist || 1.7, hgt = t.h || 0.45;
        g.cam.setShot((dt, out) => { out.target.set(p.x, hgt, p.z); out.pos.set(p.x + d * 0.62, hgt + d * 0.35, p.z + s * d); out.fov = 40; return out; }, 0.0001, 'focus');
        g.cam.update(0.1, 0); g.cam.update(0.1, 0);
        g.renderer.render(g.scene, g.camera);
        const W = g.renderer.domElement.width, H = g.renderer.domElement.height, cw = H * 0.82 * tw / th, ch = H * 0.82;
        ctx.drawImage(g.renderer.domElement, (W - cw) / 2, (H - ch) / 2, cw, ch, (i % cols) * tw, Math.floor(i / cols) * th, tw, th);
        ctx.fillStyle = '#f6d98a'; ctx.font = '16px Georgia'; ctx.fillText(t.label, (i % cols) * tw + 8, Math.floor(i / cols) * th + 20);
      }
      return cv.toDataURL('image/png');
    }, spec);
    fs.writeFileSync(path.join(shots, file), Buffer.from(url.split(',')[1], 'base64'));
  };
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  // spread-out position so neighbours don't block the close-ups
  const OPEN = 'r1b1k1n1/8/1p1q4/8/8/1P1Q4/8/R1B1K1N1 w - - 0 1';
  const sq = s => [8 - +s[1], 'abcdefgh'.indexOf(s[0])];
  const names = { k: 'Maharaja', q: 'Maharani', r: 'Ratha', b: 'Gaja', n: 'Ashwarohi', p: 'Padati' };
  const idle = [];
  [['e1', 'k', 0.55, 1.8], ['d3', 'q', 0.5, 1.6], ['a1', 'r', 0.4, 2.0], ['c1', 'b', 0.5, 2.1], ['g1', 'n', 0.45, 1.9], ['b3', 'p', 0.4, 1.4]].forEach(([s, k, h, d]) => idle.push({ sq: sq(s), label: 'White ' + names[k], h, dist: d }));
  [['e8', 'k', 0.55, 1.8], ['d6', 'q', 0.5, 1.6], ['a8', 'r', 0.4, 2.0], ['c8', 'b', 0.5, 2.1], ['g8', 'n', 0.45, 1.9], ['b6', 'p', 0.4, 1.4]].forEach(([s, k, h, d]) => idle.push({ sq: sq(s), label: 'Black ' + names[k], h, dist: d }));
  await sheet('gallery-idle.png', { fen: OPEN, cols: 6, tiles: idle });
  // side profiles in motion / combat poses
  const side = Math.PI / 2;
  const poses = [
    { sq: sq('b3'), label: 'Padati march', loco: { amp: 1, phase: 1.2 }, yaw: side, h: 0.4, dist: 1.5 },
    { sq: sq('b3'), label: 'Padati thrust', act: { windup: 1, strike: 1 }, yaw: side, h: 0.4, dist: 1.5 },
    { sq: sq('g1'), label: 'Ashwarohi gallop', loco: { amp: 1, phase: 2.0 }, yaw: side, h: 0.45, dist: 2.0 },
    { sq: sq('g1'), label: 'Ashwarohi rear', act: { rear: 1 }, yaw: side, h: 0.5, dist: 2.0 },
    { sq: sq('c1'), label: 'Gaja walk', loco: { amp: 1, phase: 1.0 }, yaw: side, h: 0.5, dist: 2.3 },
    { sq: sq('c1'), label: 'Gaja trumpet', act: { windup: 1 }, yaw: side, h: 0.55, dist: 2.3 },
    { sq: sq('a1'), label: 'Ratha charge', loco: { amp: 1, phase: 1.5, dist: 0.7 }, yaw: side, h: 0.4, dist: 2.2 },
    { sq: sq('a1'), label: 'Ratha draw bow', act: { windup: 1 }, yaw: side, h: 0.45, dist: 2.0 },
    { sq: sq('d3'), label: 'Maharani sweep', act: { windup: 1, strike: 0.5 }, yaw: side, h: 0.5, dist: 1.6 },
    { sq: sq('e1'), label: 'Maharaja cleave', act: { windup: 1 }, yaw: side, h: 0.55, dist: 1.9 },
    { sq: sq('e8'), label: 'Maharaja fallen', act: { defeat: 1 }, yaw: side, h: 0.3, dist: 1.9 },
    { sq: sq('c8'), label: 'Gaja defeated', act: { defeat: 1 }, yaw: side, h: 0.4, dist: 2.3 }
  ];
  await sheet('gallery-poses.png', { fen: OPEN, cols: 6, tiles: poses });
  fs.writeFileSync(path.join(__dirname, 'gallery.txt'), 'errors: ' + JSON.stringify(log.errors));
  await browser.close();
})().catch(e => { fs.writeFileSync(path.join(__dirname, 'gallery.txt'), 'CRASH ' + e.stack); process.exit(1); });
