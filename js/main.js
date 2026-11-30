// ===== MAIN GAME CONTROLLER =====
// Ties together: Engine, Renderer, Animations, Battle Scenes, UI

class ChaturangaGame {
  constructor() {
    this.engine    = new ChessEngine();
    this.renderer  = null;
    this.animManager = null;
    this.isAnimating = false;
    this.currentCameraMode = 'white';

    // UI elements
    this.moveLogEl        = document.getElementById('move-log');
    this.turnTextEl       = document.getElementById('turn-text');
    this.turnSubtitleEl   = document.getElementById('turn-subtitle');
    this.checkIndicatorEl = document.getElementById('check-indicator');
    this.gameOverEl       = document.getElementById('game-over');
    this.winnerTextEl     = document.getElementById('winner-text');
    this.winnerSubtextEl  = document.getElementById('winner-subtext');
    this.promotionDialogEl = document.getElementById('promotion-dialog');
    this.capWhiteEl       = document.getElementById('cap-white-display');
    this.capBlackEl       = document.getElementById('cap-black-display');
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

    this.showLoading(100, 'Let the battle commence!');             await this.delay(600);

    document.getElementById('loading-screen').style.display = 'none';
    const gameContainer = document.getElementById('game-container');
    gameContainer.style.display = 'block';
    gameContainer.style.opacity = '0';
    gameContainer.style.transition = 'opacity 1s ease';
    setTimeout(() => { gameContainer.style.opacity = '1'; }, 50);

    this.renderer.setCameraView('white');
    this.updateUI();
  }

  showLoading(pct, text) {
    const bar    = document.getElementById('loading-bar');
    const textEl = document.getElementById('loading-text');
    if (bar)    bar.style.width  = pct + '%';
    if (textEl) textEl.textContent = text;
  }

  delay(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ===== CLICK HANDLER =====
  // Guard against drag-orbits firing as clicks by tracking mouse movement
  setupClickHandler() {
    const canvas = document.getElementById('chaturanga-canvas');
    let mouseDownPos = { x: 0, y: 0 };

    canvas.addEventListener('mousedown', (e) => {
      mouseDownPos = { x: e.clientX, y: e.clientY };
    });

    canvas.addEventListener('click', (e) => {
      // If the mouse moved more than 5px during mousedown→click, it was a drag, not a click
      const dx = Math.abs(e.clientX - mouseDownPos.x);
      const dy = Math.abs(e.clientY - mouseDownPos.y);
      if (dx > 5 || dy > 5) return;

      if (this.isAnimating) return;
      if (this.engine.gameState === 'checkmate' || this.engine.gameState === 'stalemate') return;
      if (this.engine.promotionPending) return;

      const sq = this.renderer.getClickedSquare(e.clientX, e.clientY);
      if (!sq) {
        // Clicked empty space — deselect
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

    const result = engine.selectSquare(row, col);

    if (result.type === 'selected') {
      renderer.clearHighlights();
      renderer.highlightSquare(row, col, 'selected');

      result.validMoves.forEach(([mr, mc]) => {
        const target = engine.board[mr][mc];
        renderer.highlightSquare(mr, mc, target ? 'capture' : 'valid');
      });

      const pieceInfo = engine.board[row][col];
      if (pieceInfo) {
        const pname = PIECE_NAMES[pieceInfo.type];
        this.turnSubtitleEl.textContent = `${pname.en} (${pname.sa}) selected`;
      }

    } else if (result.type === 'moved') {
      const info = result.moveInfo;
      renderer.clearHighlights();
      renderer.highlightLastMove(info.from, info.to);
      this.isAnimating = true;

      const done = () => {
        this.isAnimating = false;
        this.afterMove(info);
      };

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
      return; // updateUI + checkGameState called after promotion choice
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
      const kingPos = engine.getKingPosition(engine.currentPlayer);
      if (kingPos) {
        this.renderer.highlightCheck(kingPos[0], kingPos[1]);
        const km = this.renderer.getPieceMesh(kingPos[0], kingPos[1]);
        if (km) this.animManager.animateCheck(km);
      }
    }

    if (state === 'checkmate') {
      const isWhiteNext = engine.currentPlayer === 'white';
      const winner = isWhiteNext ? 'KALI SENA' : 'SHUKLA SENA';
      const loser  = isWhiteNext ? 'SHUKLA RAJA' : 'KALI RAJA';
      this.winnerTextEl.textContent    = `${winner} WINS!`;
      this.winnerSubtextEl.textContent = `${loser} has fallen. The battle is over.`;
      setTimeout(() => { this.gameOverEl.style.display = 'flex'; }, 1000);

      // Animate the winner's king
      const winColor  = isWhiteNext ? 'black' : 'white';
      const winKingPos = engine.getKingPosition(winColor);
      if (winKingPos) {
        const km = this.renderer.getPieceMesh(winKingPos[0], winKingPos[1]);
        if (km) this.animManager.animateVictory(km);
      }
    }

    if (state === 'stalemate') {
      this.winnerTextEl.textContent    = 'STALEMATE!';
      this.winnerSubtextEl.textContent = 'An honorable draw. Both armies rest.';
      setTimeout(() => { this.gameOverEl.style.display = 'flex'; }, 1000);
    }
  }

  // ===== UI =====
  updateUI() {
    const engine = this.engine;
    const names  = { white: 'SHUKLA SENA', black: 'KALI SENA' };
    this.turnTextEl.textContent     = `${names[engine.currentPlayer]}'s Turn`;
    this.turnSubtitleEl.textContent = 'Choose your warrior';

    const syms = {
      white: { pawn:'♙', knight:'♘', bishop:'♗', rook:'♖', queen:'♕', king:'♔' },
      black: { pawn:'♟', knight:'♞', bishop:'♝', rook:'♜', queen:'♛', king:'♚' }
    };
    this.capWhiteEl.textContent = engine.capturedPieces.white.map(t => syms.black[t]||'').join(' ') || '—';
    this.capBlackEl.textContent = engine.capturedPieces.black.map(t => syms.white[t]||'').join(' ') || '—';
  }

  addToLog(info) {
    if (!info || !info.piece) return;
    const pname = PIECE_NAMES[info.piece.type];
    if (!pname) return;

    const side  = info.piece.color === 'white' ? 'Shukla' : 'Kali';
    const files = ['a','b','c','d','e','f','g','h'];
    const from  = files[info.from[1]] + (8 - info.from[0]);
    const to    = files[info.to[1]]   + (8 - info.to[0]);

    let text = `${side} ${pname.en} ${from}→${to}`;
    let cls  = 'log-entry';

    if (info.captured) {
      text += ` ✖${PIECE_NAMES[info.captured.type].en}`;
      cls  += ' log-capture';
    }
    if (info.type === 'castle-kingside')  text += ' (0-0)';
    if (info.type === 'castle-queenside') text += ' (0-0-0)';
    if (info.promotion)                   text += ' ↑';

    const gs = this.engine.gameState;
    if (gs === 'check')     { text += ' ⚠';  cls += ' log-check'; }
    if (gs === 'checkmate') { text += ' ✖✖'; cls += ' log-check'; }

    const entry = document.createElement('div');
    entry.className   = cls;
    entry.textContent = text;
    this.moveLogEl.appendChild(entry);
    this.moveLogEl.scrollTop = this.moveLogEl.scrollHeight;
  }

  showPromotionDialog() {
    this.promotionDialogEl.style.display = 'flex';
  }

  setupPromotionDialog() {
    document.querySelectorAll('.promo-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const newType  = btn.dataset.piece;
        this.promotionDialogEl.style.display = 'none';

        // Capture lastMove BEFORE promotePawn clears promotionPending
        const lastMove = this.engine.moveHistory[this.engine.moveHistory.length - 1];
        this.engine.promotePawn(newType);

        // Replace pawn mesh with promoted piece mesh
        if (lastMove) {
          const [row, col] = lastMove.to;
          const color = lastMove.piece.color;
          this.renderer.removePieceMesh(row, col);
          this.renderer.addPieceMesh(newType, color, row, col);
          this.animManager.spawnDustParticles(this.renderer.boardToWorld(row, col));
        }

        this.updateUI();
        if (lastMove) this.addToLog(lastMove);
        this.checkGameState();
      });
    });
  }

  setupCameraButtons() {
    const map = { 'btn-top':'top', 'btn-white':'white', 'btn-black':'black', 'btn-cinematic':'cinematic' };
    Object.entries(map).forEach(([id, view]) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('click', () => {
        document.querySelectorAll('.cam-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.renderer.setCameraView(view);
        this.currentCameraMode = view;
      });
    });
    document.getElementById('btn-white')?.classList.add('active');
  }

  resetGame() {
    this.engine.reset();
    this.renderer.placePieces(this.engine.board);
    this.renderer.clearHighlights();
    this.moveLogEl.innerHTML       = '';
    this.gameOverEl.style.display  = 'none';
    this.checkIndicatorEl.style.display = 'none';
    this.isAnimating               = false;
    this.updateUI();
    this.renderer.setCameraView('white');
    document.querySelectorAll('.cam-btn').forEach(b => b.classList.remove('active'));
    document.getElementById('btn-white')?.classList.add('active');
  }
}

// ===== BOOT =====
window.addEventListener('DOMContentLoaded', async () => {
  const game = new ChaturangaGame();
  window.chaturanga = game;
  await game.init();
});
