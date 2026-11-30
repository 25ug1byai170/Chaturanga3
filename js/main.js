// ===== MAIN GAME CONTROLLER =====
// TERRAIN WAR: Chess Realms

class ChaturangaGame {
  constructor() {
    this.engine      = new ChessEngine();
    this.renderer    = null;
    this.animManager = null;
    this.isAnimating = false;
    this.soundEnabled = true;
    this.moveHistorySnapshot = []; // for undo (board snapshots)

    // UI elements
    this.moveLogEl         = document.getElementById('move-log');
    this.turnTextEl        = document.getElementById('turn-text');
    this.turnSubtitleEl    = document.getElementById('turn-subtitle');
    this.checkIndicatorEl  = document.getElementById('check-indicator');
    this.gameOverEl        = document.getElementById('game-over');
    this.winnerTextEl      = document.getElementById('winner-text');
    this.winnerSubtextEl   = document.getElementById('winner-subtext');
    this.promotionDialogEl = document.getElementById('promotion-dialog');
    this.capWhiteEl        = document.getElementById('cap-white-display');
    this.capBlackEl        = document.getElementById('cap-black-display');
  }

  async init() {
    this.showLoading(0,  'Awakening the ancient battlefield...');  await this.delay(300);
    this.showLoading(20, 'Carving the sacred board...');           await this.delay(200);

    const canvas = document.getElementById('chaturanga-canvas');
    this.renderer = new ChaturangaRenderer(canvas);
    this.renderer.init();

    this.showLoading(45, 'Summoning warriors from the ages...');   await this.delay(200);
    window.battleScenes = new BattleScenes();

    this.showLoading(60, 'Arranging the army formations...');      await this.delay(150);
    this.renderer.placePieces(this.engine.board);

    this.showLoading(75, 'Lighting the war torches...');           await this.delay(200);
    this.animManager = new AnimationManager(this.renderer);

    this.showLoading(90, 'The great war is about to begin...');    await this.delay(300);
    this.renderer.startRenderLoop();
    this.setupClickHandler();
    this.setupCameraButtons();
    this.setupPromotionDialog();
    this.setupActionButtons();

    this.showLoading(100, 'Let the battle commence!');             await this.delay(600);

    document.getElementById('loading-screen').style.display = 'none';
    const gc = document.getElementById('game-container');
    gc.style.display   = 'block';
    gc.style.opacity   = '0';
    gc.style.transition = 'opacity 1s ease';
    setTimeout(() => { gc.style.opacity = '1'; }, 50);

    this.renderer.setCameraView('white');
    document.getElementById('btn-white')?.classList.add('active');
    this.updateUI();
  }

  showLoading(pct, text) {
    const bar = document.getElementById('loading-bar');
    const el  = document.getElementById('loading-text');
    if (bar) bar.style.width = pct + '%';
    if (el)  el.textContent  = text;
  }

  delay(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ===== CLICK HANDLER =====
  setupClickHandler() {
    const canvas = document.getElementById('chaturanga-canvas');
    let mouseDownPos = { x: 0, y: 0 };
    canvas.addEventListener('mousedown', e => { mouseDownPos = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('click', e => {
      const dx = Math.abs(e.clientX - mouseDownPos.x);
      const dy = Math.abs(e.clientY - mouseDownPos.y);
      if (dx > 5 || dy > 5) return;
      if (this.isAnimating) return;
      if (this.engine.gameState === 'checkmate' || this.engine.gameState === 'stalemate') return;
      if (this.engine.promotionPending) return;
      const sq = this.renderer.getClickedSquare(e.clientX, e.clientY);
      if (!sq) {
        this.renderer.clearHighlights();
        this.engine.selectedSquare = null;
        this.engine.validMoves = [];
        return;
      }
      this.handleSquareClick(sq.row, sq.col);
    });
  }

  handleSquareClick(row, col) {
    const engine   = this.engine;
    const renderer = this.renderer;
    const result   = engine.selectSquare(row, col);

    if (result.type === 'selected') {
      renderer.clearHighlights();
      renderer.highlightSquare(row, col, 'selected');
      result.validMoves.forEach(([mr, mc]) => {
        const tgt = engine.board[mr][mc];
        renderer.highlightSquare(mr, mc, tgt ? 'capture' : 'valid');
      });
      const p = engine.board[row][col];
      if (p) {
        const pn = PIECE_NAMES[p.type];
        this.turnSubtitleEl.textContent = (pn.sa||pn.en) + ' — ' + pn.desc;
      }

    } else if (result.type === 'moved') {
      const info = result.moveInfo;
      renderer.clearHighlights();
      renderer.highlightLastMove(info.from, info.to);
      this.isAnimating = true;

      const done = () => { this.isAnimating = false; this.afterMove(info); };

      if (info.captured) {
        this.animManager.queueCapture(info, done);
      } else {
        this.animManager.queueMove(info, done);
      }

    } else if (result.type === 'deselected') {
      renderer.clearHighlights();
    }
  }

  afterMove(info) {
    if (info.promotion && this.engine.promotionPending) {
      this.showPromotionDialog();
      return;
    }
    this.updateUI();
    this.addToLog(info);
    this.checkGameState();
  }

  // ===== GAME STATE =====
  checkGameState() {
    const engine = this.engine;
    const state  = engine.gameState;
    this.checkIndicatorEl.style.display = 'none';

    if (state === 'check') {
      this.checkIndicatorEl.style.display = 'block';
      const kp = engine.getKingPosition(engine.currentPlayer);
      if (kp) {
        this.renderer.highlightCheck(kp[0], kp[1]);
        const km = this.renderer.getPieceMesh(kp[0], kp[1]);
        if (km) this.animManager.animateCheck(km);
      }
    }

    if (state === 'checkmate') {
      const isWhiteNext = engine.currentPlayer === 'white';
      const winner = isWhiteNext ? 'DARK REALM' : 'LIGHT REALM';
      const loser  = isWhiteNext ? 'White King' : 'Black King';
      this.winnerTextEl.textContent    = winner + ' WINS!';
      this.winnerSubtextEl.textContent = loser + ' has fallen. The realm is conquered.';
      setTimeout(() => { this.gameOverEl.style.display = 'flex'; }, 1200);
      const winColor = isWhiteNext ? 'black' : 'white';
      const wkp = engine.getKingPosition(winColor);
      if (wkp) {
        const km = this.renderer.getPieceMesh(wkp[0], wkp[1]);
        if (km) this.animManager.animateVictory(km);
      }
    }

    if (state === 'stalemate') {
      this.winnerTextEl.textContent    = 'STALEMATE!';
      this.winnerSubtextEl.textContent = 'An honorable draw. Both realms stand.';
      setTimeout(() => { this.gameOverEl.style.display = 'flex'; }, 1000);
    }
  }

  // ===== UI =====
  updateUI() {
    const engine = this.engine;
    const names  = { white: 'WHITE', black: 'BLACK' };
    this.turnTextEl.textContent     = names[engine.currentPlayer] + '\'s Turn';
    this.turnSubtitleEl.textContent = 'Choose your warrior';
    const syms = {
      white: { pawn:'♙',knight:'♘',bishop:'♗',rook:'♖',queen:'♕',king:'♔' },
      black: { pawn:'♟',knight:'♞',bishop:'♝',rook:'♜',queen:'♛',king:'♚' }
    };
    this.capWhiteEl.textContent = engine.capturedPieces.white.map(t=>syms.black[t]||'').join(' ')||'—';
    this.capBlackEl.textContent = engine.capturedPieces.black.map(t=>syms.white[t]||'').join(' ')||'—';
  }

  addToLog(info) {
    if (!info || !info.piece) return;
    const pn   = PIECE_NAMES[info.piece.type];
    if (!pn) return;
    const side  = info.piece.color === 'white' ? 'White' : 'Black';
    const files = ['a','b','c','d','e','f','g','h'];
    const from  = files[info.from[1]] + (8-info.from[0]);
    const to    = files[info.to[1]]   + (8-info.to[0]);
    let text = side + ' ' + pn.en + ' ' + from + '→' + to;
    let cls  = 'log-entry';
    if (info.captured) {
      const terrain = window.TERRAIN_DEFS[info.piece.type];
      text += ' ✖' + PIECE_NAMES[info.captured.type].en;
      if (terrain) text += ' ' + terrain.icon;
      cls  += ' log-capture';
    }
    if (info.type==='castle-kingside')  text += ' (0-0)';
    if (info.type==='castle-queenside') text += ' (0-0-0)';
    if (info.promotion)                 text += ' ⬆';
    const gs = this.engine.gameState;
    if (gs==='check')     { text += ' ⚠';  cls += ' log-check'; }
    if (gs==='checkmate') { text += ' ✖✖'; cls += ' log-check'; }
    const entry = document.createElement('div');
    entry.className   = cls;
    entry.textContent = text;
    this.moveLogEl.appendChild(entry);
    this.moveLogEl.scrollTop = this.moveLogEl.scrollHeight;
  }

  // ===== PROMOTION =====
  showPromotionDialog() { this.promotionDialogEl.style.display = 'flex'; }

  setupPromotionDialog() {
    document.querySelectorAll('.promo-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const newType  = btn.dataset.piece;
        this.promotionDialogEl.style.display = 'none';
        const lastMove = this.engine.moveHistory[this.engine.moveHistory.length-1];
        this.engine.promotePawn(newType);
        if (lastMove) {
          const [row,col] = lastMove.to;
          const color = lastMove.piece.color;
          this.renderer.removePieceMesh(row,col);
          this.renderer.addPieceMesh(newType,color,row,col);
          this.animManager.spawnDustParticles(this.renderer.boardToWorld(row,col));
        }
        this.updateUI();
        if (lastMove) this.addToLog(lastMove);
        this.checkGameState();
      });
    });
  }

  // ===== CAMERA BUTTONS =====
  setupCameraButtons() {
    const map = {'btn-top':'top','btn-white':'white','btn-black':'black','btn-cinematic':'cinematic'};
    Object.entries(map).forEach(([id,view]) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cam-btn').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');
        this.renderer.setCameraView(view);
      });
    });
    document.getElementById('btn-white')?.classList.add('active');
  }

  // ===== ACTION BUTTONS: Undo, Restart, Sound =====
  setupActionButtons() {
    document.getElementById('btn-undo')?.addEventListener('click', () => this.undoMove());
    document.getElementById('btn-restart')?.addEventListener('click', () => this.resetGame());
    document.getElementById('btn-sound')?.addEventListener('click', () => this.toggleSound());
  }

  undoMove() {
    if (this.isAnimating) return;
    const history = this.engine.moveHistory;
    if (history.length === 0) return;

    // Undo last move from engine history
    const lastMove = history[history.length - 1];

    // Rebuild the board from scratch by replaying all moves except the last
    const prevMoves = history.slice(0, -1);
    this.engine.reset();
    this.renderer.clearAllTerrain();

    // Re-execute moves silently (no animation)
    prevMoves.forEach(m => {
      this.engine.executeMove(m.from[0],m.from[1],m.to[0],m.to[1]);
      if (m.promotion) {
        // Guess queen if we don't have promotion type stored; check piece on board
        const boardPiece = this.engine.board[m.to[0]][m.to[1]];
        if (this.engine.promotionPending) {
          // determine what it was promoted to — stored as the piece type at destination
          // After undo rewind, engine may have promotionPending; just promote to queen as fallback
          this.engine.promotePawn(boardPiece ? boardPiece.type : 'queen');
        }
      }
    });

    this.renderer.placePieces(this.engine.board);
    this.renderer.clearHighlights();

    // Remove last move log entry
    const entries = this.moveLogEl.querySelectorAll('.log-entry');
    if (entries.length > 0) entries[entries.length-1].remove();

    this.checkIndicatorEl.style.display = 'none';
    this.updateUI();
    this.checkGameState();
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    const btn = document.getElementById('btn-sound');
    if (btn) btn.textContent = (this.soundEnabled ? '🔊' : '🔇') + ' Sound';
  }

  // ===== RESET =====
  resetGame() {
    if (this.isAnimating) return;
    this.engine.reset();
    this.renderer.placePieces(this.engine.board);
    this.renderer.clearHighlights();
    this.renderer.clearAllTerrain();
    this.moveLogEl.innerHTML       = '';
    this.gameOverEl.style.display  = 'none';
    this.checkIndicatorEl.style.display = 'none';
    this.isAnimating               = false;
    this.updateUI();
    this.renderer.setCameraView('white');
    document.querySelectorAll('.cam-btn').forEach(b=>b.classList.remove('active'));
    document.getElementById('btn-white')?.classList.add('active');
    const legendEl = document.getElementById('terrain-info-display');
    if (legendEl) {
      legendEl.textContent = 'Capture to reveal terrain';
      legendEl.style.color = 'rgba(212,175,55,0.5)';
    }
  }

  goToMenu() {
    this.resetGame();
    document.getElementById('game-container').style.display = 'none';
    document.getElementById('start-screen').style.display   = 'flex';
  }
}

// ===== BOOT =====
window.addEventListener('DOMContentLoaded', () => {
  // Start screen → loading → game
  const playBtn = document.getElementById('play-btn');
  playBtn?.addEventListener('click', async () => {
    document.getElementById('start-screen').style.display   = 'none';
    document.getElementById('loading-screen').style.display = 'flex';

    const game = new ChaturangaGame();
    window.chaturanga = game;
    await game.init();
  });
});
