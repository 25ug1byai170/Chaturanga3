// Renders Character Inspector contact sheets: views (both houses) and animation poses.
// Run: node tests/inspect-shots.js [char]   -> tests/shots/inspect-<char>-views.png, -poses.png, -closeups.png
const { launch, sleep } = require('./harness');
const fs = require('fs'), path = require('path');
const ch = process.argv[2] || 'king';
(async () => {
  const shots = path.join(__dirname, 'shots'); fs.mkdirSync(shots, { recursive: true });
  const out = []; const say = s => { out.push(s); fs.writeFileSync(path.join(__dirname, 'inspect-shots.txt'), out.join('\n')); };
  const { browser, page, log } = await launch({ w: 1100, h: 900 });
  const url = 'file:///' + path.join(__dirname, '../inspect.html').replace(/\\/g, '/') + `?char=${ch}&team=white&view=q1`;
  try {
    await page.goto(url, { waitUntil: 'load' }); await sleep(2500);
    await page.evaluate(() => { document.getElementById('panel').style.display = 'none'; document.getElementById('info').style.display = 'none'; document.getElementById('anim').style.display = 'none'; });
    say('stats: ' + JSON.stringify(await page.evaluate(() => window.inspector.stats)));
    const sheet = async (file, tiles, cols) => {
      const data = await page.evaluate(async (tiles, cols) => {
        const I = window.inspector, tw = 360, th = 420, rows = Math.ceil(tiles.length / cols);
        const c = document.createElement('canvas'); c.width = cols * tw; c.height = rows * th; const g = c.getContext('2d');
        for (let i = 0; i < tiles.length; i++) {
          const t = tiles[i];
          if (t.team && t.team !== I.team) I.load(I.type, t.team);
          I.pose(t.act || {}, t.loco || {});
          I.setView(t.view, true); I.yaw = t.yaw || 0;
          for (let k = 0; k < 3; k++) { const v = I.viewPose(); I.camPos.copy(v.pos); I.camTgt.copy(v.tgt); I.camera.position.copy(v.pos); I.camera.lookAt(v.tgt); I.camera.fov = v.fov; I.camera.updateProjectionMatrix(); I.rigs.forEach(r => r.update(0, 2 + i)); I.renderer.render(I.scene, I.camera); }
          const src = I.renderer.domElement, W = src.width, H = src.height, cw = H * tw / th;
          g.drawImage(src, (W - cw) / 2, 0, cw, H, (i % cols) * tw, Math.floor(i / cols) * th, tw, th);
          g.fillStyle = '#f6d98a'; g.font = '16px Georgia'; g.fillText(t.label, (i % cols) * tw + 8, Math.floor(i / cols) * th + 20);
        }
        return c.toDataURL('image/png');
      }, tiles, cols);
      fs.writeFileSync(path.join(shots, file), Buffer.from(data.split(',')[1], 'base64'));
      say('wrote ' + file);
    };
    const V = (view, team, label) => ({ view, team, label });
    await sheet(`inspect-${ch}-views.png`, [
      V('front', 'white', 'Front (Suryavanshi)'), V('q1', 'white', '3/4 front'), V('left', 'white', 'Left'), V('rear', 'white', 'Rear'), V('right', 'white', 'Right'),
      V('front', 'black', 'Front (Chandravanshi)'), V('q1', 'black', '3/4 front'), V('left', 'black', 'Left'), V('rear', 'black', 'Rear'), V('q2', 'black', '3/4 rear')
    ], 5);
    await sheet(`inspect-${ch}-closeups.png`, [
      V('face', 'white', 'Face'), { view: 'face', team: 'white', yaw: 0.9, label: 'Face, 3/4' }, V('armour', 'white', 'Armour'), V('sword', 'white', 'Sword + scabbard'), V('hands', 'white', 'Hands'),
      V('face', 'black', 'Face'), { view: 'face', team: 'black', yaw: -0.9, label: 'Face, 3/4' }, V('armour', 'black', 'Armour'), V('sword', 'black', 'Sword + scabbard'), { view: 'armour', team: 'black', yaw: 2.6, label: 'Back plate, cape' }
    ], 5);
    const P = (label, act, loco, view) => ({ view: view || 'q1', team: 'white', label, act, loco });
    if (ch === 'queen') await sheet(`inspect-${ch}-poses.png`, [
      P('Idle', {}), P('Royal stance', { royal: 1 }), P('Walk (contact)', {}, { amp: 0.8, phase: 1.57 }, 'left'), P('Walk (passing)', {}, { amp: 0.8, phase: 0 }, 'left'), P('Draw: reach', { draw: 0.3 }),
      P('Sword + shield ready', { draw: 1 }), P('Defensive stance', { guard: 1 }), P('Attack: coil', { windup: 1 }, {}, 'front'), P('Attack: whirl (mid-spin)', { windup: 1, strike: 0.7, spin: 0.45 }, {}, 'front'), P('Attack: sweep', { windup: 1, strike: 1 }, {}, 'front'),
      P('Block', { guard: 1, hit: 0.4 }), P('Impact reaction', { hit: 1 }), P('Defeat: kneel, sword falls', { defeat: 0.6 }), P('Defeat: bows, hand on heart', { defeat: 1 }), P('Victory', { victory: 1 }, {}, 'front')
    ], 5);
    else await sheet(`inspect-${ch}-poses.png`, [
      P('Idle', {}), P('Royal stance', { royal: 1 }), P('Walk (contact)', {}, { amp: 0.8, phase: 1.57 }, 'left'), P('Walk (passing)', {}, { amp: 0.8, phase: 0 }, 'left'), P('Draw: reach', { draw: 0.3 }),
      P('Sword ready', { draw: 1 }), P('Defensive stance', { guard: 1 }), P('Attack: windup', { windup: 1 }, {}, 'right'), P('Attack: strike', { windup: 1, strike: 1 }, {}, 'right'), P('Block', { guard: 1, hit: 0.4 }),
      P('Impact reaction', { hit: 1 }), P('Check warning', { alert: 1, hit: 0.2 }), P('Defeat: kneel', { defeat: 0.6 }), P('Defeat: sword laid down', { defeat: 1 }), P('Victory', { victory: 1 }, {}, 'front')
    ], 5);
  } catch (e) { say('EXCEPTION ' + e.stack); }
  say('errors: ' + JSON.stringify(log.errors.slice(0, 8)));
  await browser.close();
})();
