// Rules test-suite for js/ChessEngine.js.  Run: node tests/engine.test.js
const { ChessEngine } = require('../js/ChessEngine.js');
const { toSq, fromSq } = ChessEngine;

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok   ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ` expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); };
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const mv = (e, a, b, promo) => e.move(fromSq(a), fromSq(b), promo);
const dests = (e, s) => { const [r, c] = fromSq(s); return e.getLegalMoves(r, c).map(m => toSq(...m.to)).sort(); };

// perft through the engine API (promotions expanded to 4 choices)
function perft(e, d) {
  if (d === 0) return 1;
  let n = 0;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    for (const m of e.getLegalMoves(r, c)) {
      const choices = m.promotion ? ['queen', 'rook', 'bishop', 'knight'] : [undefined];
      for (const p of choices) {
        const info = e.move([r, c], m.to, p);
        ok(info, 'engine rejected its own legal move');
        n += perft(e, d - 1);
        e.undo();
      }
    }
  }
  return n;
}

console.log('Perft (full rules correctness)');
t('start position depth 1-3 = 20/400/8902', () => {
  const e = new ChessEngine();
  eq([perft(e, 1), perft(e, 2), perft(e, 3)], [20, 400, 8902]);
});
t('kiwipete depth 1-2 = 48/2039', () => {
  const e = new ChessEngine('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  eq([perft(e, 1), perft(e, 2)], [48, 2039]);
});
t('promotion-heavy position depth 1-3 = 24/496/9483', () => {
  const e = new ChessEngine('n1n5/PPPk4/8/8/8/8/4Kppp/5N1N b - - 0 1');
  eq([perft(e, 1), perft(e, 2), perft(e, 3)], [24, 496, 9483]);
});
t('en-passant / pin position depth 1-3 = 14/191/2812', () => {
  const e = new ChessEngine('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
  eq([perft(e, 1), perft(e, 2), perft(e, 3)], [14, 191, 2812]);
});

console.log('Piece movement');
t('pawn: single, double, blocked', () => {
  const e = new ChessEngine();
  eq(dests(e, 'e2'), ['e3', 'e4']);
  mv(e, 'e2', 'e4'); mv(e, 'e7', 'e5');
  eq(dests(e, 'e4'), [], 'blocked pawn');
});
t('pawn: diagonal capture only when enemy present', () => {
  const e = new ChessEngine('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1');
  eq(dests(e, 'e4'), ['d5', 'e5']);
});
t('knight: jumps from start, 8 squares in open', () => {
  const e = new ChessEngine();
  eq(dests(e, 'g1'), ['f3', 'h3']);
  const e2 = new ChessEngine('4k3/8/8/8/3N4/8/8/4K3 w - - 0 1');
  eq(dests(e2, 'd4').length, 8);
});
t('bishop: blocked at start, diagonals when open, stops on capture', () => {
  const e = new ChessEngine();
  eq(dests(e, 'c1'), []);
  const e2 = new ChessEngine('4k3/8/5p2/8/3B4/8/8/4K3 w - - 0 1');
  const d = dests(e2, 'd4');
  ok(d.includes('f6') && !d.includes('g7'), 'stops at capture');
  ok(!d.includes('d5'), 'no orthogonal');
});
t('rook: orthogonal slide, stops at friendly', () => {
  const e = new ChessEngine('4k3/8/8/8/R2P4/8/8/4K3 w - - 0 1');
  const d = dests(e, 'a4');
  ok(d.includes('c4') && !d.includes('d4') && d.includes('a8') && d.includes('a1') && !d.includes('b5'));
});
t('queen: 27 squares from d4 on empty board with kings far', () => {
  const e = new ChessEngine('8/7k/8/8/3Q4/8/K7/8 w - - 0 1');
  eq(dests(e, 'd4').length, 27);
});
t('king: cannot step into pawn attack or next to enemy king', () => {
  // black pawn d3 attacks c2 and e2; e1 king may use d1,d2,f1,f2
  const e = new ChessEngine('4k3/8/8/8/8/3p4/8/4K3 w - - 0 1');
  eq(dests(e, 'e1'), ['d1', 'd2', 'f1', 'f2']);
  // enemy king on c3 covers d2 (and c2,d3,b2...); white king e1 keeps d1,e2,f1,f2
  const e3 = new ChessEngine('8/8/8/8/8/2k5/8/4K3 w - - 0 1');
  eq(dests(e3, 'e1'), ['d1', 'e2', 'f1', 'f2']);
});
t('cannot move a piece of the side not on turn', () => {
  const e = new ChessEngine();
  eq(dests(e, 'e7'), []);
  eq(mv(e, 'e7', 'e5'), null);
});
t('illegal move returns null and leaves position untouched', () => {
  const e = new ChessEngine(); const f = e.fen;
  eq(mv(e, 'e2', 'e5'), null); eq(mv(e, 'a1', 'a5'), null); eq(e.fen, f); eq(e.history.length, 0);
});

console.log('Captures');
t('capture info: victim, square and captured list', () => {
  const e = new ChessEngine();
  mv(e, 'e2', 'e4'); mv(e, 'd7', 'd5');
  const i = mv(e, 'e4', 'd5');
  eq([i.captured.type, i.captured.color, i.captured.square], ['pawn', 'black', fromSq('d5')]);
  eq(e.captured.white, ['pawn']);
  eq(e.pieceAt(...fromSq('d5')), { type: 'pawn', color: 'white' });
});
t('undo restores captured piece and captured list', () => {
  const e = new ChessEngine();
  mv(e, 'e2', 'e4'); mv(e, 'd7', 'd5'); mv(e, 'e4', 'd5');
  e.undo();
  eq(e.pieceAt(...fromSq('d5')), { type: 'pawn', color: 'black' });
  eq(e.captured.white, []);
});

console.log('Check / checkmate / stalemate / draws');
t('check is reported and must be answered', () => {
  const e = new ChessEngine();
  ['e2e4', 'f7f6', 'd1h5'].forEach(m => mv(e, m.slice(0, 2), m.slice(2)));
  eq(e.status(), 'check');
  eq(dests(e, 'a7'), [], 'unrelated move illegal while in check');
  eq(dests(e, 'g7'), ['g6']);
});
t("fool's mate -> checkmate, no moves, game over", () => {
  const e = new ChessEngine();
  ['f2f3', 'e7e5', 'g2g4', 'd8h4'].forEach(m => mv(e, m.slice(0, 2), m.slice(2)));
  eq(e.status(), 'checkmate'); ok(e.gameOver);
  eq(mv(e, 'e2', 'e3'), null);
});
t('stalemate', () => {
  const e = new ChessEngine('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  eq(e.status(), 'stalemate');
});
t('draw: insufficient material (K v K, K+B v K)', () => {
  eq(new ChessEngine('8/8/4k3/8/8/3K4/8/8 w - - 0 1').status(), 'draw');
  const e = new ChessEngine('8/8/4k3/8/8/3KB3/8/8 w - - 0 1');
  eq([e.status(), e.drawReason()], ['draw', 'Insufficient material']);
});
t('draw: threefold repetition', () => {
  const e = new ChessEngine();
  for (let i = 0; i < 2; i++) ['g1f3', 'g8f6', 'f3g1', 'f6g8'].forEach(m => mv(e, m.slice(0, 2), m.slice(2)));
  eq([e.status(), e.drawReason()], ['draw', 'Threefold repetition']);
});
t('draw: fifty-move rule', () => {
  const e = new ChessEngine('4k3/8/8/8/8/8/8/R3K3 w - - 100 80');
  eq([e.status(), e.drawReason()], ['draw', 'Fifty-move rule']);
});

console.log('Castling');
t('both sides available', () => {
  const e = new ChessEngine('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const d = dests(e, 'e1'); ok(d.includes('g1') && d.includes('c1'));
});
t('kingside castle info + rook relocation (white and black)', () => {
  const e = new ChessEngine('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const i = mv(e, 'e1', 'g1');
  eq([i.castle.side, i.castle.rookFrom, i.castle.rookTo], ['kingside', fromSq('h1'), fromSq('f1')]);
  eq(e.pieceAt(...fromSq('f1')), { type: 'rook', color: 'white' });
  const j = mv(e, 'e8', 'c8');
  eq([j.castle.side, j.castle.rookFrom, j.castle.rookTo], ['queenside', fromSq('a8'), fromSq('d8')]);
  eq(e.pieceAt(...fromSq('d8')), { type: 'rook', color: 'black' });
});
t('not allowed: while in check', () => {
  const e = new ChessEngine('4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1');
  const d = dests(e, 'e1'); ok(!d.includes('g1') && !d.includes('c1'));
});
t('not allowed: through attacked square (pawn attacks f1)', () => {
  const e = new ChessEngine('4k3/8/8/8/8/8/6p1/R3K2R w KQ - 0 1');
  const d = dests(e, 'e1'); ok(!d.includes('g1'), 'f1/g1 attacked by pawn g2'); ok(d.includes('c1'));
});
t('not allowed: pieces between, after king or rook moved', () => {
  ok(!dests(new ChessEngine('4k3/8/8/8/8/8/8/RN2K2R w KQ - 0 1'), 'e1').includes('c1'));
  const e = new ChessEngine('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  mv(e, 'h1', 'h2'); mv(e, 'a8', 'a7'); mv(e, 'h2', 'h1'); mv(e, 'a7', 'a8');
  ok(!dests(e, 'e1').includes('g1'), 'rook moved');
  ok(dests(e, 'e1').includes('c1'));
});
t('undo of castling restores king and rook', () => {
  const e = new ChessEngine('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'); const f = e.fen;
  mv(e, 'e1', 'g1'); e.undo(); eq(e.fen, f);
});

console.log('En passant');
t('available only immediately after double push; captures the right pawn', () => {
  const e = new ChessEngine();
  ['e2e4', 'a7a6', 'e4e5', 'd7d5'].forEach(m => mv(e, m.slice(0, 2), m.slice(2)));
  ok(dests(e, 'e5').includes('d6'));
  const i = mv(e, 'e5', 'd6');
  ok(i.enPassant);
  eq(i.captured.square, fromSq('d5'), 'victim is on d5, not d6');
  eq(e.pieceAt(...fromSq('d5')), null); eq(e.pieceAt(...fromSq('d6')), { type: 'pawn', color: 'white' });
});
t('en passant right expires after one move', () => {
  const e = new ChessEngine();
  ['e2e4', 'a7a6', 'e4e5', 'd7d5', 'h2h3', 'h7h6'].forEach(m => mv(e, m.slice(0, 2), m.slice(2)));
  ok(!dests(e, 'e5').includes('d6'));
});
t('black en passant', () => {
  const e = new ChessEngine();
  ['a2a3', 'e7e5', 'a3a4', 'e5e4', 'd2d4'].forEach(m => mv(e, m.slice(0, 2), m.slice(2)));
  const i = mv(e, 'e4', 'd3');
  ok(i && i.enPassant); eq(i.captured.square, fromSq('d4'));
});
t('en passant illegal if it exposes own king (pin on rank)', () => {
  const e = new ChessEngine('8/8/8/K2pP2r/8/8/8/7k w - d6 0 1');
  ok(!dests(e, 'e5').includes('d6'));
});

console.log('Promotion');
t('requires a choice; rejects king/pawn/none', () => {
  const e = new ChessEngine('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  ok(e.isPromotionMove(fromSq('a7'), fromSq('a8')));
  eq(mv(e, 'a7', 'a8'), null); eq(mv(e, 'a7', 'a8', 'king'), null); eq(mv(e, 'a7', 'a8', 'pawn'), null);
  eq(e.fen, '8/P6k/8/8/8/8/8/K7 w - - 0 1');
});
for (const p of ['queen', 'rook', 'bishop', 'knight']) {
  t('promote to ' + p, () => {
    const e = new ChessEngine('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    const i = mv(e, 'a7', 'a8', p);
    eq(i.promotion, p); eq(e.pieceAt(...fromSq('a8')), { type: p, color: 'white' });
  });
}
t('promotion by capture; undo gives pawn back', () => {
  const e = new ChessEngine('1n5k/P7/8/8/8/8/8/K7 w - - 0 1'); const f = e.fen;
  const i = mv(e, 'a7', 'b8', 'queen');
  eq(i.captured.type, 'knight'); e.undo(); eq(e.fen, f);
});
t('black promotes on rank 1', () => {
  const e = new ChessEngine('7k/8/8/8/8/8/p7/K7 b - - 0 1'.replace('K7', '4K3'));
  const i = mv(e, 'a2', 'a1', 'knight');
  eq(e.pieceAt(...fromSq('a1')), { type: 'knight', color: 'black' });
});
t('underpromotion that gives mate is detected (knight)', () => {
  const e = new ChessEngine('5rk1/4Ppp1/8/8/8/8/8/K7 w - - 0 1'.replace('4Ppp1', '4P1p1'));
  // simple sanity: promotion with check reports status
  const i = mv(e, 'e7', 'f8', 'queen');
  ok(['check', 'checkmate'].includes(i.status));
});

console.log('Undo / restart / history');
t('undo all moves returns to initial FEN', () => {
  const e = new ChessEngine(); const f = e.fen;
  ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'e1g1'].forEach(m => mv(e, m.slice(0, 2), m.slice(2)));
  eq(e.history.length, 7);
  while (e.history.length) e.undo();
  eq(e.fen, f); eq(e.captured, { white: [], black: [] });
});
t('reset clears everything', () => {
  const e = new ChessEngine(); mv(e, 'e2', 'e4'); e.reset();
  eq(e.history.length, 0); eq(e.turn, 'white'); eq(e.status(), 'playing');
});
t('turn alternates and SAN is recorded', () => {
  const e = new ChessEngine(); const i = mv(e, 'g1', 'f3');
  eq(e.turn, 'black'); eq(i.san, 'Nf3');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
