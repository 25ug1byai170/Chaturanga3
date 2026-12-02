// ===== ChessEngine =====
// The ONLY source of truth for chess rules. Wraps chess.js (vendor/chess.js).
// Nothing in the visual layer may modify the position; it only reads the MoveInfo
// objects returned by move()/undo().
//
// Coordinates: [row, col] with row 0 = rank 8 (black back rank), col 0 = file a.

(function (root) {
  'use strict';

  const FILES = 'abcdefgh';
  const TYPE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  const CODE = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
  const COLOR = { w: 'white', b: 'black' };

  const toSq = (r, c) => FILES[c] + (8 - r);
  const fromSq = (s) => [8 - parseInt(s[1], 10), FILES.indexOf(s[0])];

  class ChessEngine {
    constructor(fen) {
      const Chess = root.Chess || (typeof require !== 'undefined' ? require('../vendor/chess.js').Chess : null);
      if (!Chess) throw new Error('chess.js not loaded');
      this._Chess = Chess;
      this.reset(fen);
    }

    reset(fen) {
      this.game = fen ? new this._Chess(fen) : new this._Chess();
      this.infos = [];                       // MoveInfo for every played move
      this.captured = { white: [], black: [] }; // pieces captured BY that colour
    }

    // ----- position queries -----
    get turn() { return COLOR[this.game.turn()]; }
    get fen() { return this.game.fen(); }

    pieceAt(r, c) {
      const p = this.game.get(toSq(r, c));
      return p ? { type: TYPE[p.type], color: COLOR[p.color] } : null;
    }

    // 8x8 snapshot: board[row][col] -> {type,color} | null
    getBoard() {
      return this.game.board().map(row => row.map(p => p ? { type: TYPE[p.type], color: COLOR[p.color] } : null));
    }

    kingSquare(color) {
      const b = this.game.board();
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (p && p.type === 'k' && COLOR[p.color] === color) return [r, c];
      }
      return null;
    }

    // Legal destinations for the piece on (r,c). Promotions are collapsed to one entry.
    // Each entry: { to:[r,c], capture:bool, enPassant:bool, castle:'kingside'|'queenside'|null, promotion:bool }
    getLegalMoves(r, c) {
      const p = this.pieceAt(r, c);
      if (!p || p.color !== this.turn) return [];
      const seen = new Map();
      for (const m of this.game.moves({ square: toSq(r, c), verbose: true })) {
        if (seen.has(m.to)) continue;
        seen.set(m.to, {
          to: fromSq(m.to),
          capture: m.flags.includes('c') || m.flags.includes('e'),
          enPassant: m.flags.includes('e'),
          castle: m.flags.includes('k') ? 'kingside' : m.flags.includes('q') ? 'queenside' : null,
          promotion: m.flags.includes('p')
        });
      }
      return [...seen.values()];
    }

    isPromotionMove(from, to) {
      const m = this.getLegalMoves(from[0], from[1]).find(x => x.to[0] === to[0] && x.to[1] === to[1]);
      return !!(m && m.promotion);
    }

    // Execute a move. Returns MoveInfo or null when illegal (position untouched).
    // `promotion` is required (queen|rook|bishop|knight) for promoting moves.
    move(from, to, promotion) {
      const legal = this.getLegalMoves(from[0], from[1]).find(x => x.to[0] === to[0] && x.to[1] === to[1]);
      if (!legal) return null;
      if (legal.promotion && !CODE[promotion || '']) return null;
      if (legal.promotion && promotion === 'king') return null;
      if (legal.promotion && promotion === 'pawn') return null;

      const mover = this.pieceAt(from[0], from[1]);
      const prev = this.game.get(toSq(to[0], to[1]));
      const res = this.game.move({ from: toSq(from[0], from[1]), to: toSq(to[0], to[1]), promotion: legal.promotion ? CODE[promotion] : undefined });
      if (!res) return null;

      let captured = null;
      if (res.captured) {
        const capRow = legal.enPassant ? from[0] : to[0];
        captured = { type: TYPE[res.captured], color: mover.color === 'white' ? 'black' : 'white', square: [capRow, to[1]] };
        this.captured[mover.color].push(captured.type);
      }
      let castle = null;
      if (legal.castle) {
        const rank = from[0];
        castle = legal.castle === 'kingside'
          ? { side: 'kingside', rookFrom: [rank, 7], rookTo: [rank, 5] }
          : { side: 'queenside', rookFrom: [rank, 0], rookTo: [rank, 3] };
      }
      const info = {
        index: this.infos.length,
        from: [from[0], from[1]], to: [to[0], to[1]],
        piece: mover,                       // piece that moved (a pawn when promoting)
        captured, enPassant: legal.enPassant, castle,
        promotion: legal.promotion ? promotion : null,
        san: res.san,
        status: this.status(),
        drawReason: this.drawReason()
      };
      this.infos.push(info);
      return info;
    }

    // Undo last move. Returns the undone MoveInfo (or null).
    undo() {
      if (!this.infos.length) return null;
      const info = this.infos.pop();
      this.game.undo();
      if (info.captured) this.captured[info.piece.color].pop();
      return info;
    }

    // 'playing' | 'check' | 'checkmate' | 'stalemate' | 'draw'
    status() {
      const g = this.game;
      if (g.in_checkmate()) return 'checkmate';
      if (g.in_stalemate()) return 'stalemate';
      if (g.in_draw() || g.insufficient_material() || g.in_threefold_repetition()) return 'draw';
      if (g.in_check()) return 'check';
      return 'playing';
    }

    drawReason() {
      const g = this.game;
      if (g.in_checkmate() || g.in_stalemate()) return null;
      if (g.insufficient_material()) return 'Insufficient material';
      if (g.in_threefold_repetition()) return 'Threefold repetition';
      if (g.in_draw()) return 'Fifty-move rule';
      return null;
    }

    get gameOver() { return ['checkmate', 'stalemate', 'draw'].includes(this.status()); }
    get history() { return this.infos.slice(); }
  }

  ChessEngine.toSq = toSq;
  ChessEngine.fromSq = fromSq;

  if (typeof module !== 'undefined' && module.exports) module.exports = { ChessEngine };
  root.ChessEngine = ChessEngine;
})(typeof window !== 'undefined' ? window : globalThis);
