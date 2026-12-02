// Audit of the ORIGINAL hand-written engine (legacy/chess-engine.old.js) against chess.js.
// Run: node tests/audit-old.js
global.window = {};
const fs = require('fs');
const path = require('path');
const { Chess } = require('../vendor/chess.js');
eval(fs.readFileSync(path.join(__dirname, '../legacy/chess-engine.old.js'), 'utf8'));
const E = window.ChessEngine;

const FILES = 'abcdefgh';
const sq = (r, c) => FILES[c] + (8 - r);

function load(fen) {
  const e = new E();
  const [pos, turn, castle, ep] = fen.split(' ');
  e.board = Array.from({ length: 8 }, () => Array(8).fill(null));
  pos.split('/').forEach((row, r) => {
    let c = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { c += +ch; continue; }
      const map = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
      const color = ch === ch.toUpperCase() ? 'white' : 'black';
      const type = map[ch.toLowerCase()];
      const home = color === 'white' ? 6 : 1;
      let moved = !(type === 'pawn' && r === home);
      if (type === 'king' || type === 'rook') {
        const rank = color === 'white' ? 7 : 0;
        const k = color === 'white' ? 'K' : 'k';
        moved = !(r === rank && ((type === 'king' && c === 4 && (castle.includes(k.toUpperCase()) || castle.includes(k.toLowerCase())) ) ||
          (type === 'rook' && ((c === 7 && castle.includes(color === 'white' ? 'K' : 'k')) || (c === 0 && castle.includes(color === 'white' ? 'Q' : 'q'))))));
      }
      e.board[r][c++] = { type, color, moved };
    }
  });
  e.currentPlayer = turn === 'w' ? 'white' : 'black';
  e.enPassantSquare = ep === '-' ? null : [8 - +ep[1], FILES.indexOf(ep[0])];
  return e;
}

function oldMoves(e) {
  const out = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = e.board[r][c];
    if (p && p.color === e.currentPlayer) for (const m of e.getLegalMoves(r, c)) out.push(sq(r, c) + sq(m[0], m[1]));
  }
  return out.sort();
}
function refMoves(fen) {
  const g = new Chess(fen);
  const out = new Set();
  g.moves({ verbose: true }).forEach(m => out.add(m.from + m.to));
  return [...out].sort();
}

const positions = {
  'start': 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -',
  'king walks into pawn attack': '4k3/8/8/8/8/3p4/8/4K3 w - -',
  'pawn push is not an attack (castle through empty sq)': '4k3/8/8/8/8/8/4p3/R3K2R w KQ -',
  'castling through pawn-attacked square': '4k3/8/8/8/8/8/5p2/R3K2R w KQ -',
  'en passant': 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6',
  'kiwipete': 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -',
};

let failures = 0;
for (const [name, fen] of Object.entries(positions)) {
  try {
    const e = load(fen);
    const a = oldMoves(e), b = refMoves(fen);
    const extra = a.filter(m => !b.includes(m)), missing = b.filter(m => !a.includes(m));
    const ok = !extra.length && !missing.length;
    if (!ok) failures++;
    console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : `\n     illegal-but-allowed: [${extra}]\n     legal-but-missing:   [${missing}]`));
  } catch (err) {
    failures++;
    console.log('CRASH ' + name + ' -> ' + err.constructor.name + ': ' + err.message);
  }
}
console.log(`\nOld engine: ${failures} of ${Object.keys(positions).length} audit positions wrong.`);
