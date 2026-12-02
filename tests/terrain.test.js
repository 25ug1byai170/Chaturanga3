// Terrain system tests (no browser needed: three.js runs headless for data structures).
// Run: node tests/terrain.test.js
global.window = global;
window.THREE = require('../vendor/three.min.js');
require('../js/Core.js');
['TerrainRegistry', 'PieceTerrainCompatibility', 'TerrainTransformation', 'BattlefieldDamageManager', 'TerrainEffects', 'TerrainManager']
  .forEach(m => require('../js/terrain/' + m + '.js'));
const { ChessEngine } = require('../js/ChessEngine.js');
const Reg = window.TerrainRegistry, Compat = window.PieceTerrainCompatibility, T = window.THREE;

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); } };
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const sqIdx = s => (8 - +s[1]) * 8 + 'abcdefgh'.indexOf(s[0]);
const ctr = s => ({ x: 'abcdefgh'.indexOf(s[0]) - 3.5, z: (8 - +s[1]) - 3.5 });

// fake rig whose position the test drives like an animation would
const rig = (type, side, s) => { const c = ctr(s); return { type, side, root: { position: new T.Vector3(c.x, 0, c.z), visible: true, parent: {}, scale: new T.Vector3(1, 1, 1) } }; };
function animate(tm, r, toSq, steps) {
  const a = r.root.position.clone(), c = ctr(toSq);
  for (let k = 1; k <= steps; k++) { r.root.position.set(a.x + (c.x - a.x) * k / steps, 0, a.z + (c.z - a.z) * k / steps); tm.update(0.05, k * 0.05); }
}
const settle = (tm, sec) => { for (let k = 0; k < (sec || 3) / 0.05; k++) tm.update(0.05, k * 0.05); };
const S = (tm, s) => tm.trans.sq[sqIdx(s)];
const play = (e, m, p) => e.move([8 - +m[1], 'abcdefgh'.indexOf(m[0])], [8 - +m[3], 'abcdefgh'.indexOf(m[2])], p);

console.log('TerrainRegistry');
t('14 terrain types, all used on the board, all fields present', () => {
  ok(Reg.TYPES.length === 14);
  const used = new Set(Reg.GRID.flat()); ok(used.size === 14, 'used ' + used.size);
  Reg.TYPES.forEach(x => ['name', 'region', 'kind', 'c1', 'c2', 'veg', 'ambient', 'desc'].forEach(k => ok(x[k] !== undefined, x.key + '.' + k)));
  ok(Reg.GRID.length === 8 && Reg.GRID.every(r => r.length === 8));
});
t('geography: Himalaya in the north, Ganga flows to the delta', () => {
  ok(['himalaya', 'glacier'].includes(Reg.get(Reg.baseAt(0, 0)).key));
  ok(Reg.get(Reg.baseAt(6, 4)).key === 'ganga' && Reg.get(Reg.baseAt(7, 6)).key === 'sundarbans');
});

console.log('PieceTerrainCompatibility');
t('every piece x terrain profile is well-formed and in range', () => {
  for (const p of Object.keys(Compat.PIECES)) for (const x of Reg.TYPES) {
    const pr = Compat.profile(p, x.id);
    ['imprint', 'dust', 'splash', 'mud', 'snow', 'slip', 'footing', 'flatten', 'grow', 'visual'].forEach(k => ok(pr[k] >= 0 && pr[k] <= 1, p + '/' + x.key + '.' + k + '=' + pr[k]));
    ok(typeof pr.note === 'string' && pr.note.length > 5);
  }
});
t('character-specific interactions', () => {
  const P = (p, k) => Compat.profile(p, Reg.byKey(k).id);
  ok(P('bishop', 'sundarbans').mud > 0.9 && P('bishop', 'sundarbans').effect === 'mud', 'Gaja sinks in marsh mud');
  ok(P('bishop', 'ganga').effect === 'splash' && P('bishop', 'ganga').splash > P('pawn', 'ganga').splash, 'Gaja makes bigger splashes');
  ok(P('bishop', 'ghats').grow === 1, 'forest thickens round the Gaja');
  ok(P('bishop', 'thar').imprint > P('pawn', 'thar').imprint, 'deeper prints for heavier units');
  ok(P('knight', 'thar').effect === 'dust' && P('knight', 'thar').dust > 0.8, 'Ashwarohi raises desert dust');
  ok(P('knight', 'glacier').footing < 0.5 && P('knight', 'sundarbans').footing < 0.6, 'poor footing on ice and marsh');
  ok(P('rook', 'deccan').effect === 'debris' && P('rook', 'deccan').footing < 1, 'Ratha jolts over rock');
  ok(P('pawn', 'himalaya').effect === 'snow', 'Padati compresses snow');
  ok(P('king', 'gangetic').royal && P('queen', 'thar').royal && !P('rook', 'thar').royal, 'royal treatment only for Maharaja/Maharani');
});

console.log('TerrainManager: synchronisation');
const scene = new T.Scene();
const tm = new window.TerrainManager(scene);
const base0 = tm.trans.sq.map(s => s.base).join();
t('reset with starting position: occupied squares adapted, empty ones pure base', () => {
  const e = new ChessEngine(); tm.reset(e.getBoard());
  ok(tm.verify(e.getBoard()) && tm.trans.settled());
  ok(S(tm, 'e2').cur.type === 'pawn' && S(tm, 'e2').blend === 1 && S(tm, 'e1').cur.type === 'king');
  ok(!S(tm, 'e4').cur && S(tm, 'e4').blend === 0);
  const st = tm.tState.image.data; ok(st[sqIdx('e2') * 4 + 1] === 1 && st[sqIdx('e4') * 4 + 1] === 0, 'texels match');
});
t('idle frames do no per-square work', () => {
  settle(tm, 1); const r0 = tm.refreshCount; tm.update(0.05, 9); tm.update(0.05, 9.05); ok(tm.refreshCount === r0, 'refreshed ' + (tm.refreshCount - r0));
});
t('normal move: departure reverts, arrival transforms, trail on the crossed square', () => {
  const e = new ChessEngine(); tm.reset(e.getBoard());
  const info = play(e, 'e2e4'); tm.beginMove(info);
  const r = rig('pawn', 'white', 'e2'); tm.watchMove(r, info.from, info.to);
  animate(tm, r, 'e4', 20);
  ok(S(tm, 'e3').trail.amt > 0.8 && S(tm, 'e3').trail.type === 'pawn', 'trail on e3');
  ok(S(tm, 'e2').target === null, 'e2 reverting');
  ok(S(tm, 'e4').target && S(tm, 'e4').target.type === 'pawn', 'e4 transforming');
  tm.endMove(e.getBoard()); settle(tm, 3);
  ok(!S(tm, 'e2').cur && S(tm, 'e2').blend === 0, 'e2 fully back to base');
  ok(S(tm, 'e4').cur.type === 'pawn' && S(tm, 'e4').blend === 1);
  ok(Math.abs(S(tm, 'e4').cur.dir - Math.PI) < 1e-6, 'heading north');
  ok(tm.verify(e.getBoard()) && tm.trans.settled());
});
t('only affected squares update during a move', () => {
  const e = new ChessEngine(); tm.reset(e.getBoard()); settle(tm, 0.2);
  const info = play(e, 'g1f3'); tm.beginMove(info);
  const r = rig('knight', 'white', 'g1'); tm.watchMove(r, info.from, info.to);
  const touched = new Set(); const orig = tm.refreshSquare.bind(tm);
  tm.refreshSquare = i => { touched.add(i); orig(i); };
  animate(tm, r, 'f3', 20); tm.endMove(e.getBoard()); settle(tm, 3);
  tm.refreshSquare = orig;
  ok(touched.size <= 4, 'touched ' + [...touched]);
});
t('capture: defender adaptation removed, damage left, victor adapts the square', () => {
  const e = new ChessEngine(); ['e2e4', 'd7d5'].forEach(m => play(e, m)); tm.reset(e.getBoard());
  const info = play(e, 'e4d5'); tm.beginMove(info);
  const att = rig('pawn', 'white', 'e4'), def = rig('pawn', 'black', 'd5');
  tm.watchMove(att, info.from, info.to); tm.watchDefeat(def, info.captured.square, 'pawn');
  // attacker charges and stops short (combat), defender still standing
  const d5 = ctr('d5'); att.root.position.set(d5.x + 0.6, 0, d5.z + 0.6); settle(tm, 0.5);
  ok(S(tm, 'd5').target.side === 'black', 'defender still holds the square during the duel');
  def.root.visible = false; settle(tm, 0.2);                        // defeated unit dissolves
  ok(S(tm, 'd5').target === null, 'defender adaptation reverting');
  ok(tm.damage.value[sqIdx('d5')] > 0.5, 'battle damage recorded');
  animate(tm, att, 'd5', 6); tm.endMove(e.getBoard()); settle(tm, 4);
  ok(S(tm, 'd5').cur.side === 'white' && S(tm, 'd5').blend === 1, 'victor adapts the square');
  ok(!S(tm, 'e4').cur, 'attacker origin reverted');
  ok(tm.dmgShow[sqIdx('d5')] > 0.5 && tm.tState.image.data[sqIdx('d5') * 4 + 3] > 120, 'scorch visible');
  ok(tm.verify(e.getBoard()));
});
t('identity change always passes through zero (no lingering defeated adaptation)', () => {
  const tt = new window.TerrainTransformation(Array(64).fill(0), () => -1, () => ({ x: 0, z: 0 }));
  tt.setTarget(0, { type: 'pawn', side: 'black' }, 'instant');
  tt.setTarget(0, { type: 'queen', side: 'white' }, 'normal');
  let sawZero = false, mixed = false;
  for (let k = 0; k < 80; k++) { tt.step(0.05); const s = tt.sq[0]; if (s.blend === 0) sawZero = true; if (s.cur && s.cur.type === 'queen' && !sawZero) mixed = true; }
  ok(sawZero && !mixed && tt.sq[0].cur.type === 'queen' && tt.sq[0].blend === 1);
});
t('damage fades over later moves and undo restores it exactly', () => {
  const d = new window.BattlefieldDamageManager(64);
  d.beginMove(); d.addCapture(5, 'bishop'); const v = d.value[5];
  d.beginMove(); ok(d.value[5] < v); d.beginMove();
  d.undo(); d.undo(); ok(d.value[5] === v); d.undo(); ok(d.value[5] === 0);
  for (let k = 0; k < 20; k++) d.beginMove(); d.addCapture(1, 'pawn'); for (let k = 0; k < 20; k++) d.beginMove(); ok(d.value[1] === 0, 'fully healed');
});
t('undo: terrain and damage return to the previous position', () => {
  const e = new ChessEngine(); ['e2e4', 'd7d5'].forEach(m => play(e, m)); tm.reset(e.getBoard());
  const info = play(e, 'e4d5'); tm.beginMove(info); tm.damage.addCapture(sqIdx('d5'), 'pawn'); tm.endMove(e.getBoard()); settle(tm, 3);
  e.undo(); tm.undo(e.getBoard()); settle(tm, 2);
  ok(S(tm, 'd5').cur.side === 'black' && S(tm, 'e4').cur.side === 'white' && tm.damage.value[sqIdx('d5')] === 0 && tm.dmgShow[sqIdx('d5')] === 0);
  ok(tm.verify(e.getBoard()) && tm.trans.settled());
});
t('promotion: pawn adaptation replaced by the new piece', () => {
  const e = new ChessEngine('7k/P6p/8/8/8/8/8/K7 w - - 0 1'); tm.reset(e.getBoard());
  const info = play(e, 'a7a8', 'queen'); tm.beginMove(info);
  const r = rig('pawn', 'white', 'a7'); tm.watchMove(r, info.from, info.to); animate(tm, r, 'a8', 10);
  tm.setOccupant(info.to, 'queen', 'white'); tm.endMove(e.getBoard()); settle(tm, 4);
  ok(S(tm, 'a8').cur.type === 'queen' && S(tm, 'a8').blend === 1 && !S(tm, 'a7').cur);
  ok(tm.tAux.image.data[sqIdx('a8') * 4 + 3] === 255, 'royal flag set for Maharani');
});
t('castling: king and rook squares both transform', () => {
  const e = new ChessEngine('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'); tm.reset(e.getBoard());
  const info = play(e, 'e1g1'); tm.beginMove(info);
  const k = rig('king', 'white', 'e1'), rk = rig('rook', 'white', 'h1');
  tm.watchMove(k, info.from, info.to); tm.watchMove(rk, info.castle.rookFrom, info.castle.rookTo);
  for (let s = 1; s <= 20; s++) { const a = ctr('e1'), b = ctr('g1'), c = ctr('h1'), d = ctr('f1'); k.root.position.set(a.x + (b.x - a.x) * s / 20, 0, a.z); rk.root.position.set(c.x + (d.x - c.x) * s / 20, 0, c.z); tm.update(0.05, s); }
  tm.endMove(e.getBoard()); settle(tm, 3);
  ok(S(tm, 'g1').cur.type === 'king' && S(tm, 'f1').cur.type === 'rook' && !S(tm, 'e1').cur && !S(tm, 'h1').cur);
});
t('safety net: if an animation never reaches its square, endMove still synchronises', () => {
  const e = new ChessEngine(); tm.reset(e.getBoard());
  const info = play(e, 'b1c3'); tm.beginMove(info); tm.watchMove(rig('knight', 'white', 'b1'), info.from, info.to);
  tm.endMove(e.getBoard()); settle(tm, 3);
  ok(S(tm, 'c3').cur.type === 'knight' && !S(tm, 'b1').cur && tm.verify(e.getBoard()));
});
t('full random game: terrain matches the engine after every move, base never changes', () => {
  const e = new ChessEngine(); tm.reset(e.getBoard());
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 0; n < 120 && !e.gameOver; n++) {
    const moves = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) e.getLegalMoves(r, c).forEach(m => moves.push([[r, c], m]));
    const [from, m] = moves[Math.floor(rnd() * moves.length)];
    const info = e.move(from, m.to, m.promotion ? 'queen' : undefined); tm.beginMove(info);
    if (info.captured) tm.damage.addCapture(info.captured.square[0] * 8 + info.captured.square[1], info.piece.type);
    tm.endMove(e.getBoard()); settle(tm, 0.3);
    ok(tm.verify(e.getBoard()), 'desync after move ' + n);
    if (rnd() < 0.15 && e.history.length) { e.undo(); tm.undo(e.getBoard()); ok(tm.verify(e.getBoard()), 'desync after undo'); }
  }
  settle(tm, 3); ok(tm.trans.settled());
  ok(tm.trans.sq.map(s => s.base).join() === base0, 'base terrain changed');
  for (let i = 0; i < 64; i++) ok(tm.tState.image.data[i * 4] === tm.baseIds[i], 'base texel');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
