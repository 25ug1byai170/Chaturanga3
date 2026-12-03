// ===== GameManager: turn flow, input, animation orchestration, special events =====
// Rule: the ChessEngine commits the move FIRST and decides the outcome. Animation only visualises that
// result. After every animation (or on any failure/timeout) the visual board is verified against the
// engine position and rebuilt if different, so visuals can never diverge from the real game.
(function (root) {
  'use strict';
  const T = root.THREE;
  const { Ease, Scheduler, clamp } = root.Core;
  const NAME = root.UIManager.NAME, ARMY = root.UIManager.ARMY;

  class GameManager {
    constructor() {
      this.canvas = document.getElementById('stage');
      this.state = 'menu';           // menu | idle | animating | promoting | over
      this.selected = null; this.legal = []; this.hover = null; this.followTurn = false;
      this.lastMove = null; this.clock = new T.Clock(); this.time = 0; this.runId = 0;
      this.initGL();
      root.PieceFactory.Options.pedestal = false;            // on the battlefield the characters stand on the terrain itself
      root.PieceFactory.Options.shadowMin = 0.018;           // parts under ~4 cm (beads, rivets, eyes) skip the shadow pass
      this.S = new Scheduler();
      this.engine = new root.ChessEngine();
      this.audio = new root.AudioManager();
      this.cam = new root.CameraManager(this.camera, this.canvas);
      this.env = new root.Environment(this.scene, this.renderer);
      this.board = new root.BoardManager(this.scene); this.board.mergeStatic();
      this.pieces = new root.PieceManager(this.scene, this.board);
      this.fx = new root.Effects(this.scene);
      this.terrain = new root.TerrainManager(this.scene);    // dynamic two-layer terrain (visual only)
      this.board.drape(this.terrain);                        // square highlights and picking follow the 3D blocks
      const ctx = { S: this.S, audio: this.audio, fx: this.fx, cam: this.cam, scene: this.scene, terrain: this.terrain };
      this.move = ctx.move = new root.MovementAnimator(ctx);
      this.combat = new root.CombatManager(ctx);
      this.ui = new root.UIManager(this);
      this.pieces.rebuild(this.engine.getBoard());
      this.terrain.reset(this.engine.getBoard());
      this.bindInput();
      window.addEventListener('resize', () => this.resize());
      this.resize();
      this.cam.setShot((dt, out) => { // menu: slow orbit over the arena
        const a = this.time * 0.06; out.pos.set(Math.sin(a) * 15, 5.5, Math.cos(a) * 15); out.target.set(0, 0.6, 0); out.fov = 40; return out;
      }, 0.01, 'strategic');
      this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
    }

    initGL() {
      const r = this.renderer = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 0.85;
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
      this.scene = new T.Scene();
      this.camera = new T.PerspectiveCamera(38, 1, 0.1, 700);
    }
    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    }

    // ---------------- main loop ----------------
    loop() {
      requestAnimationFrame(this.loop);
      const dt = Math.min(this.clock.getDelta(), 0.1); this.time += dt;
      try {
        this.S.update(dt);
        const sdt = dt * this.S.scale;
        this.pieces.update(sdt, this.time);
        this.candidates && this.updateCandidates(dt);
        this.board.update(dt, this.time);
        this.env.update(dt, this.time);
        this.env.fx.update(dt, this.camera, this.renderer.domElement.height);
        this.fx.update(sdt, this.camera, this.renderer.domElement.height);
        this.terrain.update(sdt, this.time, this.camera, this.renderer.domElement.height);
        this.cam.update(dt, this.time);
        if (this.cam.mode !== this._lastMode) { this._lastMode = this.cam.mode; this.ui.setCamMode(this.cam.mode); }
        if (this.ui.labels.length) this.ui.positionLabels((p, dy) => this.project(p, dy));
        this.frame = (this.frame || 0) + 1;
        // renderEvery > 1 is only set by the automated test-suite (software GL is slow); logic still runs every frame
        if (!this.renderEvery || this.frame % this.renderEvery === 0) this.renderer.render(this.scene, this.camera);
      } catch (e) { console.error('frame error', e); }
    }
    project(p, dy) {
      const v = new T.Vector3(p.x, p.y + (dy || 0), p.z).project(this.camera);
      return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, visible: v.z < 1 };
    }

    // ---------------- lifecycle ----------------
    startGame() {
      this.audio.unlock(); this.audio.play('flourish');
      this.ui.showHUD(); this.restart(true);
    }
    // Set up an arbitrary position (used by the automated test-suite; also handy for debugging).
    loadFen(fen) { this.restart(false, fen); return this.engine.fen; }
    restart(intro, fen) {
      if (this.state === 'animating') return;
      this.hidePromotion(); document.getElementById('over').classList.add('hidden');
      this.S.reset(); this.fx.clear(); this.engine.reset(fen); this.pieces.rebuild(this.engine.getBoard());
      this.terrain.reset(this.engine.getBoard());
      this.selected = null; this.legal = []; this.lastMove = null; this.state = 'idle'; this.cam.lock = false;
      this.ui.renderHistory([]); this.ui.renderFallen(this.engine.captured); this.ui.setTurn(this.engine.turn, this.engine.status()); this.ui.setBusy(false);
      this.board.setIndicators({});
      this.cam.lock = false; this.cam.mode = 'strategic';
      if (intro) {  // opening fly-over: from just above the heads of the Suryavanshi rear ranks, looking past their spears, rising to the strategic view
        this.cam.preset('white');
        this.cam.setShot((dt, out) => { this.cam.strategicPose(out); return out; }, 0.001, 'strategic');
        const from = { p: new T.Vector3(-5, 1.9, 11.3), t: new T.Vector3(0, 0.6, 2) };
        this.cam.cur.pos.copy(from.p); this.cam.cur.target.copy(from.t); this.cam.cur.fov = 46;
        this.cam.toStrategic(3.2);
        this.cam.from.pos.copy(from.p); this.cam.from.target.copy(from.t); this.cam.from.fov = 46;
      } else { this.cam.preset('white'); this.cam.toStrategic(1.2); }
      this.ui.setActiveCam('white');
    }
    toMenu() {
      if (this.state === 'animating') return;
      this.hidePromotion(); this.state = 'menu'; this.ui.showMenu();
      this.cam.setShot((dt, out) => { const a = this.time * 0.06; out.pos.set(Math.sin(a) * 15, 5.5, Math.cos(a) * 15); out.target.set(0, 0.6, 0); out.fov = 40; return out; }, 1.5, 'strategic');
    }
    cameraBrowse() { if (this.state === 'over' || this.state === 'idle') { this.cam.toStrategic(1.0); if (this.state === 'over') this.state = 'over-view'; } }
    skip() { if (this.state === 'animating') this.S.base = 6; }

    // ---------------- input ----------------
    bindInput() {
      const cv = this.canvas; let down = null;
      cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; this.audio.unlock(); });
      cv.addEventListener('pointerup', e => {
        if (!down) return; const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null;
        if (this.state === 'animating') { this.skip(); return; }
        if (moved > 6) return;
        this.onClick(e.clientX, e.clientY);
      });
      cv.addEventListener('pointermove', e => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; this.onHover(e.clientX, e.clientY); });
      window.addEventListener('keydown', e => {
        if (e.code === 'Space') { e.preventDefault(); this.skip(); }
        else if (e.key === 'Escape') { if (this.state === 'promoting') this.cancelPromotion(); else this.deselect(); }
        else if (e.key === 'u' || e.key === 'U') this.undo();
        else if (e.key === 'm' || e.key === 'M') { this.audio.unlock(); this.audio.toggleMute(); this.ui.syncAudio(); }
        else if (this.state === 'promoting') { const m = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' }[e.key.toLowerCase()]; if (m) this.choosePromotion(m); }
      });
    }
    ndc(x, y) { return new T.Vector2(x / window.innerWidth * 2 - 1, -(y / window.innerHeight) * 2 + 1); }
    squareAt(x, y) {
      const n = this.ndc(x, y);
      this.board.ray.setFromCamera(n, this.camera);
      const rig = this.pieces.pick(this.board.ray);
      if (rig && rig.sq) return rig.sq.slice();
      return this.board.pickSquare(n, this.camera);
    }
    onHover(x, y) {
      if (this.state === 'promoting') { this.hoverCandidate(x, y); return; }
      if (this.state !== 'idle') return;
      const sq = this.squareAt(x, y);
      const same = (!sq && !this.hover) || (sq && this.hover && sq[0] === this.hover[0] && sq[1] === this.hover[1]);
      if (same) return; this.hover = sq; this.refreshIndicators();
      if (sq) this.ui.setTerrainInfo(this.terrain.describe(sq[0], sq[1]));
      const rig = sq && this.pieces.rigAt(sq[0], sq[1]);
      this.canvas.style.cursor = sq && (rig && rig.side === this.engine.turn || this.legal.some(m => m.to[0] === sq[0] && m.to[1] === sq[1])) ? 'pointer' : 'default';
    }
    onClick(x, y) {
      if (this.state === 'promoting') { const c = this.candidateAt(x, y); if (c) this.choosePromotion(c.type); else this.cancelPromotion(); return; }
      if (this.state !== 'idle') return;
      const sq = this.squareAt(x, y);
      if (!sq) { this.deselect(); return; }
      this.clickSquare(sq);
    }
    clickSquare(sq) {
      const [r, c] = sq; const p = this.engine.pieceAt(r, c);
      if (p && p.color === this.engine.turn) {
        if (this.selected && this.selected[0] === r && this.selected[1] === c) { this.deselect(); return; }
        this.selected = [r, c]; this.legal = this.engine.getLegalMoves(r, c);
        this.audio.play('select'); this.refreshIndicators(); return;
      }
      if (this.selected && this.legal.some(m => m.to[0] === r && m.to[1] === c)) { this.tryMove(this.selected, [r, c]); return; }
      this.deselect();
    }
    deselect() { this.selected = null; this.legal = []; this.refreshIndicators(); }

    refreshIndicators() {
      const st = this.engine.status();
      this.board.setIndicators({
        last: this.lastMove ? [this.lastMove.from, this.lastMove.to] : null,
        check: st === 'check' ? this.engine.kingSquare(this.engine.turn) : null,
        mate: st === 'checkmate' ? this.engine.kingSquare(this.engine.turn) : null,
        selected: this.selected, legal: this.legal, hover: this.state === 'idle' ? this.hover : null
      });
    }

    // ---------------- making a move ----------------
    // Used by both mouse input and automated tests. Resolves when the animation and all visuals have settled.
    tryMove(from, to, promotion) {
      if (this.state !== 'idle') return Promise.resolve(null);
      if (this.engine.isPromotionMove(from, to) && !promotion) { this.beginPromotion(from, to); return Promise.resolve(null); }
      return this.commit(from, to, promotion);
    }

    async commit(from, to, promotion) {
      const info = this.engine.move(from, to, promotion);
      if (!info) { this.deselect(); return null; }               // engine rejected: nothing changes
      this.selected = null; this.legal = []; this.hover = null; this.lastMove = info;
      this.state = 'animating'; this.ui.setBusy(true); this.board.setIndicators({ last: [info.from, info.to] });
      this.hidePromotion();
      this.terrain.beginMove(info);                               // snapshot battlefield damage for undo
      const id = ++this.runId;
      let timedOut = false;
      const watchdog = new Promise(res => setTimeout(() => { timedOut = true; res(); }, 45000));
      try { await Promise.race([this.performMove(info), watchdog]); }
      catch (e) { console.error('animation failed, restoring board from engine:', e); }
      if (timedOut) console.warn('animation watchdog fired');
      if (id !== this.runId) return info;
      this.finish(info);
      return info;
    }

    // Visual only. Throws are caught by commit(); the engine state is already final.
    async performMove(info) {
      const { from, to, captured, castle, promotion } = info;
      const P = this.pieces, B = this.board, cam = this.cam, S = this.S;
      const rig = P.detach(from[0], from[1]);
      if (!rig) throw new Error('no rig on origin square');
      const a = rig.root.position.clone(), b = B.squareCenter(to[0], to[1]); b.y = 0;
      this.terrain.watchMove(rig, from, to);       // departure reverts / arrival transforms as the rig travels
      if (castle) {
        const rook = P.detach(castle.rookFrom[0], castle.rookFrom[1]);
        this.terrain.watchMove(rook, castle.rookFrom, castle.rookTo);
        const ra = rook.root.position.clone(), rb = B.squareCenter(castle.rookTo[0], castle.rookTo[1]); rb.y = 0;
        cam.trackPair(rig, rook, a.clone().add(rb).multiplyScalar(0.5));
        const G = root.MovementAnimator.GAIT;
        const kd = a.distanceTo(b), rd = ra.distanceTo(rb);
        const rookMul = (rd / G.rook.speed) / (kd / G.king.speed);
        this.audio.play('drum', { gain: 0.7 });
        await Promise.all([
          this.move.move(rig, a, b, false),
          this.move.travel(rook, ra, rb, { speedMul: rookMul }).then(() => this.move.faceHome(rook))
        ]);
        P.attach(rook, castle.rookTo[0], castle.rookTo[1]);
      } else if (captured) {
        const def = P.detach(captured.square[0], captured.square[1]);
        if (!def) throw new Error('no defender rig');
        this.terrain.watchDefeat(def, captured.square, rig.type);   // defender's adaptation reverts when it is removed
        await this.combat.run(rig, def, b);
        P.remove(def);
      } else {
        cam.track(rig, a, b, rig.type);
        await this.move.move(rig, a, b, rig.type === 'knight');
      }
      P.attach(rig, to[0], to[1]);
      this.audio.play('place');
      if (promotion) await this.promoteVisual(rig, promotion, to);
      cam.toStrategic(1.0);
      await S.wait(0.5);
    }

    async promoteVisual(rig, type, to) {
      const P = this.pieces, S = this.S, p = this.board.squareCenter(to[0], to[1]);
      this.cam.focus(new T.Vector3(p.x, 0, p.z), 4.2, 1.3, 0.8);
      await S.wait(0.5);
      this.audio.play('promote'); this.fx.column(p.x, p.z, 0xffd36a, 1.6); this.fx.ring(p.x, p.z); this.fx.petals(p.x, p.z, 30);
      await S.tween(0.35, k => rig.root.scale.setScalar(1 - k * 0.999), { ease: Ease.in });
      P.remove(rig);
      const nr = P.place(type, rig.side, to[0], to[1]); nr.root.scale.setScalar(0.001);
      this.terrain.setOccupant(to, type, rig.side);
      this.fx.sparks(p.x, 0.6, p.z, 40, true); this.audio.play('flourish');
      await S.tween(0.7, k => nr.root.scale.setScalar(Math.max(0.001, k)), { ease: Ease.outBack });
      nr.root.scale.setScalar(1);
      await S.tween(0.5, k => nr.act.victory = Math.sin(k * Math.PI), { ease: Ease.linear });
      await S.wait(0.3);
    }

    // After the animation: reconcile visuals with the engine, update UI, play special events.
    finish(info) {
      this.S.reset(); this.fx.dust.clear();
      const b = this.engine.getBoard();
      if (!this.pieces.verify(b)) { console.warn('visual board mismatch, rebuilding from engine'); this.pieces.rebuild(b); }
      this.pieces.settle();
      this.terrain.endMove(b);                     // re-derive every square's active layer from the engine position
      this.ui.setBusy(false);
      const st = this.engine.status();
      this.ui.renderHistory(this.engine.history); this.ui.renderFallen(this.engine.captured); this.ui.setTurn(this.engine.turn, st);
      this.cam.toStrategic(0.8);
      if (this.followTurn && st !== 'checkmate') this.cam.faceSide(this.engine.turn);
      this.state = 'idle'; this.refreshIndicators();
      if (st === 'check') this.checkEvent();
      else if (st === 'checkmate') this.checkmateEvent(info);
      else if (st === 'stalemate') this.drawEvent('Stalemate', 'The ' + ARMY[this.engine.turn].name + ' ruler has no legal move, yet is not in check.');
      else if (st === 'draw') this.drawEvent('Draw', this.engine.drawReason() || 'Draw');
    }

    // ---------------- special events ----------------
    checkEvent() {
      const k = this.engine.kingSquare(this.engine.turn), rig = this.pieces.rigAt(k[0], k[1]);
      this.audio.play('check'); this.ui.toast('Check!');
      if (rig) {   // threatened Maharaja flinches and raises his guard
        // check warning: the Maharaja starts, looks to the threat and reaches for his sword
        this.S.tween(1.6, t => { rig.act.alert = Math.sin(t * Math.PI); rig.act.hit = Math.sin(Math.min(1, t * 4) * Math.PI) * 0.35; }, { ease: Ease.linear }).then(() => { rig.act.hit = 0; rig.act.alert = 0; });
        const p = this.board.squareCenter(k[0], k[1]); this.fx.ring(p.x, p.z, 0xff4030); this.cam.kick(0.12);
      }
    }
    checkmateEvent(info) {
      this.state = 'over'; this.ui.setBusy(true); document.getElementById('skip').classList.add('hidden');
      const loser = this.engine.turn, winner = loser === 'white' ? 'black' : 'white';
      const k = this.engine.kingSquare(loser), wk = this.engine.kingSquare(winner);
      const rig = this.pieces.rigAt(k[0], k[1]), wrig = this.pieces.rigAt(wk[0], wk[1]);
      const p = this.board.squareCenter(k[0], k[1]);
      this.audio.play('checkmate'); this.ui.toast('Checkmate', '');
      this.cam.lock = true; this.cam.orbitAround(new T.Vector3(p.x, 0, p.z), 4.6, 2.3);   // high enough to clear neighbouring pieces
      this.fx.ring(p.x, p.z, 0xff4030); this.cam.kick(0.5);
      const S = this.S;
      (async () => {
        await S.wait(0.8);
        // defeated Maharaja kneels and lays down his sword (non-graphic surrender)
        if (rig) { this.audio.play('fall'); await S.tween(2.6, t => { rig.act.defeat = t; rig.defeatSide = 1; }, { ease: Ease.inOut }); this.fx.dustPuff(p.x, p.z, 16, 1.6); }
        if (wrig) { this.audio.play('victory'); this.fx.petals(wrig.root.position.x, wrig.root.position.z, 30); S.tween(0.9, t => wrig.act.victory = t, { ease: Ease.out }); }
        await S.wait(1.6);
        this.ui.setBusy(false); this.ui.setTurn(loser, 'checkmate');
        const w = ARMY[winner];
        this.ui.showOver('victory', 'Victory', w.name + ' (' + (winner === 'white' ? 'White' : 'Black') + ')',
          'The Maharaja of the ' + ARMY[loser].name + ' has fallen after ' + Math.ceil(this.engine.history.length / 2) + ' moves. The field belongs to the ' + w.name + '.');
        this.refreshIndicators();
      })();
    }
    drawEvent(title, reason) {
      this.state = 'over'; this.audio.play('gong'); this.ui.toast(title, 'info');
      setTimeout(() => { if (this.state === 'over') this.ui.showOver('draw', title, 'The armies withdraw', reason + '. Neither Maharaja is defeated.'); }, 1500);
    }

    // ---------------- undo ----------------
    undo() {
      if (this.state !== 'idle' && this.state !== 'over' && this.state !== 'over-view') return;
      if (!this.engine.history.length) return;
      document.getElementById('over').classList.add('hidden');
      this.S.reset(); this.fx.clear(); this.cam.lock = false;
      this.engine.undo();
      this.pieces.rebuild(this.engine.getBoard());
      this.terrain.undo(this.engine.getBoard());   // restore previous battlefield damage, fade terrain back
      const h = this.engine.history; this.lastMove = h.length ? h[h.length - 1] : null;
      this.selected = null; this.legal = []; this.state = 'idle'; this.ui.setBusy(false);
      this.ui.renderHistory(h); this.ui.renderFallen(this.engine.captured); this.ui.setTurn(this.engine.turn, this.engine.status());
      this.cam.toStrategic(0.8); this.audio.play('place'); this.refreshIndicators();
    }

    // ---------------- pawn promotion: royal selection ----------------
    beginPromotion(from, to) {
      // clear the selection so that, after a cancel, clicking the pawn selects it again instead of toggling it off
      this.state = 'promoting'; this.promo = { from, to }; this.selected = null; this.legal = []; this.refreshIndicators();
      const color = this.engine.turn, p = this.board.squareCenter(to[0], to[1]);
      const types = [['queen', 'q'], ['rook', 'r'], ['bishop', 'b'], ['knight', 'n']];
      const dirz = color === 'white' ? 1 : -1;       // candidates float on the player's side of the promotion square
      this.candidates = types.map(([type, key], i) => {
        const rig = root.PieceFactory.create(type, color); rig.grounded = false;   // floats above the board
        const x = clamp(p.x + (i - 1.5) * 1.5, -3.2, 3.2);
        rig.root.position.set(x, 2.2, p.z + dirz * 1.2); rig.root.scale.setScalar(0.001);
        rig.baseX = x; rig.type2 = type; this.scene.add(rig.root);
        const halo = new T.Mesh(new T.RingGeometry(0.4, 0.55, 32), new T.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.7, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false }));
        halo.rotation.x = -Math.PI / 2; halo.position.y = 0.02; rig.root.add(halo); rig.halo = halo;
        rig.t0 = this.time + i * 0.08;
        return { type, key, rig };
      });
      this.cam.setShot((dt, out) => { out.target.set(p.x * 0.5, 1.5, p.z + dirz * 1.0); out.pos.set(p.x * 0.4, 3.9, p.z + dirz * 8.2); out.fov = 40; return out; }, 1.0, 'focus');
      this.audio.play('flourish');
      this.ui.showPromotion(this.candidates.map(c => ({ type: c.type, key: c.key, name: NAME[c.type], title: { queen: 'Warrior Queen', rook: 'War Chariot', bishop: 'War Elephant', knight: 'Cavalry' }[c.type], rig: c.rig })), t => this.choosePromotion(t));
    }
    updateCandidates(dt) {
      this.candidates.forEach((c, i) => {
        const r = c.rig, k = clamp((this.time - r.t0) / 0.6, 0, 1), s = Ease.outBack(k) * (r.hot ? 0.95 : 0.8);
        r.root.scale.setScalar(Math.max(0.001, s));
        r.root.position.y = 2.1 + Math.sin(this.time * 1.6 + i) * 0.08; r.root.rotation.y += dt * (r.hot ? 1.8 : 0.6);
        r.root.position.x = r.baseX; r.halo.rotation.z += dt;
        r.update(dt, this.time);
      });
    }
    candidateAt(x, y) {
      if (!this.candidates) return null;
      this.board.ray.setFromCamera(this.ndc(x, y), this.camera);
      const boxes = this.candidates.map(c => c.rig.hitbox);
      const hit = this.board.ray.intersectObjects(boxes, false)[0];
      return hit ? this.candidates.find(c => c.rig === hit.object.userData.rig) : null;
    }
    hoverCandidate(x, y) { const c = this.candidateAt(x, y); this.candidates && this.candidates.forEach(k => k.rig.hot = k === c); this.canvas.style.cursor = c ? 'pointer' : 'default'; }
    choosePromotion(type) {
      if (this.state !== 'promoting' || !this.promo) return;
      const { from, to } = this.promo; this.promo = null;
      this.audio.play('select'); this.clearCandidates();
      this.state = 'idle'; this.commit(from, to, type);
    }
    cancelPromotion() { if (this.state !== 'promoting') return; this.promo = null; this.clearCandidates(); this.state = 'idle'; this.cam.toStrategic(0.8); this.refreshIndicators(); }
    clearCandidates() { if (this.candidates) this.candidates.forEach(c => this.scene.remove(c.rig.root)); this.candidates = null; this.ui.hidePromotion(); }
    hidePromotion() { this.clearCandidates(); }
  }

  window.addEventListener('DOMContentLoaded', () => { root.game = new GameManager(); root.chaturanga = root.game; });
})(window);
