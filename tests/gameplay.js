// Full in-browser gameplay audit. Drives the real GameManager (3D animations included) and checks after
// every move that the visible board equals the engine position, the engine equals chess.js, and no
// animation ever needed the safety rebuild. Run: node tests/gameplay.js   (results -> tests/gameplay.txt)
const { launch, sleep } = require('./harness');
const fs = require('fs'), path = require('path');
const only = process.argv[2] || '';
// FROM=<section text> skips every section before the first header containing that text
let active = !process.env.FROM;

(async () => {
  const lines = []; const say = s => { lines.push(s); fs.writeFileSync(path.join(__dirname, 'gameplay.txt'), lines.join('\n')); };
  const { browser, page, log } = await launch();
  const shots = path.join(__dirname, 'shots'); fs.mkdirSync(shots, { recursive: true });
  await sleep(1500);
  await page.click('#btn-start'); await sleep(1500);
  await page.evaluate(() => { window.game.S.speed = 3; window.game.renderEvery = 20; });
  const snap = async (file) => { await page.evaluate(() => { window.game.renderer.render(window.game.scene, window.game.camera); }); await page.screenshot({ path: path.join(shots, file) }); };

  // helpers injected into the page
  await page.evaluate(() => {
    const F = 'abcdefgh';
    const sq = s => [8 - +s[1], F.indexOf(s[0])];
    window.T_ = {
      sq,
      async play(m, promo) {
        const g = window.game; const t0 = performance.now();
        const from = sq(m.slice(0, 2)), to = sq(m.slice(2, 4));
        const before = g.engine.fen;
        const ref = new Chess(before);
        const refMove = ref.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: promo ? { queen: 'q', rook: 'r', bishop: 'b', knight: 'n' }[promo] : undefined });
        const info = await g.tryMove(from, to, promo);
        const ok = { move: m, legal: !!refMove, applied: !!info, ms: Math.round(performance.now() - t0) };
        ok.engineMatchesRef = refMove ? g.engine.fen === ref.fen() : g.engine.fen === before;
        ok.visualMatches = g.pieces.verify(g.engine.getBoard());
        ok.terrainSynced = g.terrain.verify(g.engine.getBoard());
        ok.state = g.state; ok.status = g.engine.status(); ok.san = info && info.san;
        ok.cam = g.cam.mode;
        return ok;
      }
    };
  });

  let fails = 0, total = 0;
  const sec = t => { if (process.env.FROM && t.includes(process.env.FROM)) active = true; say(t); };
  const check = (name, r, extra) => {
    total++;
    const good = r.legal === r.applied && r.engineMatchesRef && r.visualMatches && r.terrainSynced && (extra === undefined || extra);
    if (!good) fails++;
    say(`${good ? 'ok  ' : 'FAIL'} ${name.padEnd(44)} ${r.move} ${r.san || ''} [${r.status}] ${r.ms}ms${good ? '' : ' ' + JSON.stringify(r)}`);
  };
  const mismatchWarns = () => log.warns.filter(w => /mismatch|watchdog/.test(w)).length + log.errors.filter(e => /animation failed/.test(e)).length;
  const run = async (name, fen, moves, test) => {
    if (!active || (only && !name.includes(only))) return;
    const w0 = mismatchWarns();
    await page.evaluate(f => window.game.loadFen(f), fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    let last;
    for (const m of moves) {
      const [mv, promo] = m.split(':');
      last = await page.evaluate((a, b) => window.T_.play(a, b), mv, promo);
      const anim = mismatchWarns() === w0;
      check(name, last, anim);
    }
    if (test) { const v = await page.evaluate(test); total++; if (!v.ok) fails++; say(`${v.ok ? 'ok  ' : 'FAIL'} ${name.padEnd(44)} -> ${v.msg}`); }
    return last;
  };

  // ---------- every piece type moves ----------
  sec('== movement: every piece type, both armies ==');
  await run('opening moves of all 6 types', null, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'd1e2', 'f8e7', 'h1g1', 'h8g8', 'e1d1', 'e8f8', 'a2a4', 'd8e8', 'a1a3', 'a7a5']);
  await snap('10-after-moves.png');

  // ---------- capture matrix: 6 attackers x 5 defenders, white and black ----------
  sec('== captures: every attacker vs every defender ==');
  const ATT = { P: ['d4', 'e5'], N: ['d4', 'f5'], B: ['d4', 'g7'], R: ['d4', 'd7'], Q: ['d4', 'd7'], K: ['d4', 'e5'] };
  const DEF = ['p', 'n', 'b', 'r', 'q'];
  const N = { P: 'Padati', N: 'Ashwarohi', B: 'Gaja', R: 'Ratha', Q: 'Maharani', K: 'Maharaja' };
  const buildFen = (a, d, from, to) => {
    const b = Array.from({ length: 8 }, () => Array(8).fill(''));
    const put = (s, p) => { b[8 - +s[1]]['abcdefgh'.indexOf(s[0])] = p; };
    put('a8', 'k'); if (a !== 'K') put('h1', 'K');
    put(from, a); put(to, d);
    return b.map(r => { let o = '', e = 0; r.forEach(c => { if (!c) e++; else { if (e) o += e; e = 0; o += c; } }); return o + (e || ''); }).join('/') + ' w - - 0 1';
  };
  const mirror = fen => { const [p] = fen.split(' '); return p.split('/').reverse().map(r => r.replace(/[a-z]/gi, c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('/') + ' b - - 0 1'; };
  const flipSq = s => s[0] + (9 - +s[1]);
  for (const a of Object.keys(ATT)) for (const d of DEF) {
    const [f, t] = ATT[a], fen = buildFen(a, d, f, t);
    await run(`white ${N[a]} takes ${d}`, fen, [f + t]);
    if (a === 'N' && d === 'b') await snap('11-after-capture.png');
    await run(`black ${N[a]} takes ${d.toUpperCase()}`, mirror(fen), [flipSq(f) + flipSq(t)]);
  }

  // ---------- special rules ----------
  sec('== castling ==');
  await run('white O-O and black O-O-O', 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', ['e1g1', 'e8c8'], () => {
    const b = window.game.engine.getBoard(); const ok = b[7][6].type === 'king' && b[7][5].type === 'rook' && b[0][2].type === 'king' && b[0][3].type === 'rook';
    return { ok, msg: 'kings and rooks on g1/f1, c8/d8' };
  });
  await run('white O-O-O and black O-O', 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', ['e1c1', 'e8g8']);
  await run('castling through check is refused', '4k3/8/8/8/8/8/6p1/R3K2R w KQ - 0 1', ['e1g1']);

  sec('== en passant ==');
  await run('white en passant', null, ['e2e4', 'a7a6', 'e4e5', 'd7d5', 'e5d6'], () => {
    const g = window.game; return { ok: !g.engine.pieceAt(3, 3) && g.engine.pieceAt(2, 3).type === 'pawn' && !g.pieces.rigAt(3, 3), msg: 'd5 pawn removed (engine and 3D)' };
  });
  await run('black en passant', null, ['a2a3', 'e7e5', 'a3a4', 'e5e4', 'd2d4', 'e4d3']);

  sec('== promotion ==');
  for (const p of ['queen', 'rook', 'bishop', 'knight']) await run('white promotes to ' + p, '7k/P7/8/8/8/8/8/K7 w - - 0 1', ['a7a8:' + p], () => ({ ok: true, msg: 'ok' }));
  await run('black capture-promotion to knight', '7k/8/8/8/8/8/6p1/K4R2 b - - 0 1', ['g2f1:knight']);
  await run('black promotes to queen', '1k6/8/8/8/8/8/1K4p1/8 b - - 0 1', ['g2g1:queen']);
  await run('promotion giving check', '7k/P7/8/8/8/8/8/K7 w - - 0 1', ['a7a8:rook'], () => ({ ok: window.game.engine.status() === 'check', msg: 'a8=R+ reported as check' }));
  // UI path: click squares, pick a candidate from the royal selection
  // a black pawn stays on the board so the knight promotion is not an insufficient-material draw
  if (active && (!only || 'promotion ui'.includes(only))) {
    await page.evaluate(() => window.game.loadFen('7k/P6p/8/8/8/8/8/K7 w - - 0 1'));
    const st = await page.evaluate(async () => { const g = window.game; g.clickSquare([1, 0]); g.clickSquare([0, 0]); return { state: g.state, cands: g.candidates && g.candidates.length, labels: document.querySelectorAll('.plabel').length }; });
    await sleep(1500); await snap('12-promotion-choice.png');
    const esc = await page.evaluate(() => { const g = window.game; g.cancelPromotion(); return { state: g.state, fen: g.engine.fen }; });
    await page.evaluate(() => { const g = window.game; g.clickSquare([1, 0]); g.clickSquare([0, 0]); });
    await page.evaluate(() => { document.querySelectorAll('.plabel')[3].click(); });
    await page.waitForFunction(() => window.game.state === 'idle', { timeout: 60000 });
    const after = await page.evaluate(() => ({ p: window.game.engine.pieceAt(0, 0), v: window.game.pieces.verify(window.game.engine.getBoard()) }));
    const ok = st.state === 'promoting' && st.cands === 4 && st.labels === 4 && esc.state === 'idle' && esc.fen.startsWith('7k/P6p') && after.p.type === 'knight' && after.v;
    total++; if (!ok) fails++; say(`${ok ? 'ok  ' : 'FAIL'} promotion UI: select, cancel, reselect, pick Ashwarohi ${JSON.stringify({ st, esc: esc.state, after })}`);
  }

  sec('== check / checkmate / stalemate / draw ==');
  await run('check', null, ['e2e4', 'f7f6', 'd1h5'], () => ({ ok: window.game.engine.status() === 'check' && window.game.state === 'idle', msg: 'status check, game continues' }));
  await run("fool's mate", null, ['f2f3', 'e7e5', 'g2g4', 'd8h4'], () => ({ ok: window.game.engine.status() === 'checkmate' && window.game.state === 'over', msg: 'checkmate -> game over' }));
  if (active && (!only || "fool's mate".includes(only))) {
    await page.waitForFunction(() => !document.getElementById('over').classList.contains('hidden'), { timeout: 20000 }).catch(() => {});
    await snap('13-checkmate.png');
    const over = await page.evaluate(() => ({ shown: !document.getElementById('over').classList.contains('hidden'), title: document.getElementById('over-title').textContent }));
    total++; if (!over.shown) fails++; say(`${over.shown ? 'ok  ' : 'FAIL'} victory screen shown: ${over.title}`);
    const blocked = await page.evaluate(async () => { const r = await window.game.tryMove([6, 0], [5, 0]); return r === null; });
    total++; if (!blocked) fails++; say(`${blocked ? 'ok  ' : 'FAIL'} no moves accepted after checkmate`);
  }
  await run('stalemate', '7k/8/5Q2/6K1/8/8/8/8 w - - 0 1', ['f6f7'], () => ({ ok: window.game.engine.status() === 'stalemate' && window.game.state === 'over', msg: 'stalemate -> game over' }));
  await run('threefold repetition draw', null, ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'], () => ({ ok: window.game.engine.status() === 'draw', msg: window.game.engine.drawReason() }));
  await run('insufficient material after capture', '8/8/4k3/8/8/3K4/4n3/8 w - - 0 1', ['d3e2'], () => ({ ok: window.game.engine.status() === 'draw', msg: window.game.engine.drawReason() }));

  sec('== input locking, illegal moves, undo ==');
  if (active && (!only || 'locking'.includes(only))) {
    await page.evaluate(() => window.game.loadFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'));
    const lock = await page.evaluate(async () => {
      const g = window.game; const p = g.tryMove([6, 4], [4, 4]);
      const during = { state: g.state, second: await g.tryMove([1, 4], [3, 4]), clickBefore: g.engine.fen };
      g.clickSquare([1, 3]); g.clickSquare([3, 3]);
      during.clickAfter = g.engine.fen; await p;
      return { during, moves: g.engine.history.length };
    });
    const ok = lock.during.state === 'animating' && lock.during.second === null && lock.during.clickBefore === lock.during.clickAfter && lock.moves === 1;
    total++; if (!ok) fails++; say(`${ok ? 'ok  ' : 'FAIL'} input blocked during animation ${JSON.stringify(lock)}`);
    const illegal = await page.evaluate(async () => { const g = window.game; const f = g.engine.fen; const r1 = await g.tryMove([1, 4], [4, 4]); const r2 = await g.tryMove([6, 0], [5, 0]); return { ok: r1 === null && r2 === null && g.engine.fen === f && g.pieces.verify(g.engine.getBoard()) }; });
    total++; if (!illegal.ok) fails++; say(`${illegal.ok ? 'ok  ' : 'FAIL'} illegal / wrong-side moves rejected without visual change`);
    const undo = await page.evaluate(async () => {
      const g = window.game; await g.tryMove([1, 3], [3, 3]); await g.tryMove([4, 4], [3, 3]);
      const capsBefore = g.engine.captured.white.length; g.undo();
      return { ok: capsBefore === 1 && g.engine.captured.white.length === 0 && g.engine.pieceAt(3, 3).color === 'black' && g.pieces.verify(g.engine.getBoard()) && g.engine.turn === 'white' };
    });
    total++; if (!undo.ok) fails++; say(`${undo.ok ? 'ok  ' : 'FAIL'} undo restores captured piece in engine and 3D`);
  }

  sec('== randomized games (every legal move animated) ==');
  if (active && (!only || 'random'.includes(only))) {
    const games = process.env.GAME ? [+process.env.GAME - 1] : [0, 1];
    for (const gi of games) {
      await page.evaluate(() => window.game.loadFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'));
      let seed = 7 + gi * 101; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      let bad = 0, n = 0, caps = 0;
      for (let i = 0; i < 60; i++) {
        const mv = await page.evaluate(r => { const c = new Chess(window.game.engine.fen); const ms = c.moves({ verbose: true }); if (!ms.length || c.game_over()) return null; ms.sort((a, b) => (b.captured ? 1 : 0) - (a.captured ? 1 : 0)); const pick = r < 0.45 && ms[0].captured ? ms[0] : ms[Math.floor(r * ms.length)]; return pick.from + pick.to + (pick.promotion ? ':' + { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[pick.promotion] : ''); }, rnd());
        if (!mv) break;
        const w0 = mismatchWarns();
        const [m, pr] = mv.split(':');
        const fenBefore = await page.evaluate(() => window.game.engine.fen);
        if (process.env.VERBOSE) say(`     g${gi + 1} #${i + 1} ${mv}  ${fenBefore}`);
        const r = await Promise.race([
          page.evaluate((a, b) => window.T_.play(a, b), m, pr),
          sleep(120000).then(() => ({ move: m, timeout: true, fen: fenBefore }))
        ]);
        if (r.timeout) {
          const st = await page.evaluate(() => ({ state: window.game.state, tasks: window.game.S.tasks.length, cam: window.game.cam.mode, fen: window.game.engine.fen }));
          say('FAIL random move TIMED OUT ' + JSON.stringify({ r, st })); bad++; break;
        }
        n++; if (r.san && r.san.includes('x')) caps++;
        if (!(r.applied && r.engineMatchesRef && r.visualMatches && r.terrainSynced) || mismatchWarns() !== w0) { bad++; say('FAIL random move ' + JSON.stringify(r)); }
        if (r.state === 'over') break;
      }
      total++; if (bad) fails++; say(`${bad ? 'FAIL' : 'ok  '} random game ${gi + 1}: ${n} moves, ${caps} captures, ${bad} problems`);
    }
  }

  say(`\n${total - fails} passed, ${fails} failed`);
  say('page errors: ' + JSON.stringify(log.errors.slice(0, 10)));
  say('warnings: ' + JSON.stringify(log.warns.slice(0, 10)));
  await browser.close();
})().catch(e => { fs.appendFileSync(path.join(__dirname, 'gameplay.txt'), '\nHARNESS CRASH ' + e.stack); process.exit(1); });
