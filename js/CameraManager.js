// ===== CameraManager =====
// Three deliberate camera modes, all blended from the CURRENT camera pose so every cut is a smooth move:
//   A. Strategic  - elevated board view, user orbit / zoom / presets
//   B. Tracking   - low-angle follow shot of the moving piece (side, chase or hero-front, per piece type)
//   C. Combat     - ground-level two-shot of attacker vs defender, with dolly-in, impact shake, aftermath hero shot
// Shot selection is deterministic (piece type + travel direction); nothing is random.
(function (root) {
  'use strict';
  const T = root.THREE;
  const { Ease, clamp, lerp, damp } = root.Core;

  const pose = () => ({ pos: new T.Vector3(), target: new T.Vector3(), fov: 40 });
  const copyPose = (a, b) => { a.pos.copy(b.pos); a.target.copy(b.target); a.fov = b.fov; };

  // how each piece type is covered while travelling: [side distance, height, lead, fov, style]
  const TRACK = {
    pawn: { d: 2.6, h: 0.75, fov: 38, style: 'side', dolly: 0.6 },
    knight: { d: 3.4, h: 0.7, fov: 36, style: 'side', dolly: 0.9 },
    bishop: { d: 4.0, h: 0.8, fov: 40, style: 'front', dolly: 0.8 },
    rook: { d: 3.8, h: 0.65, fov: 34, style: 'chase', dolly: 1.1 },
    queen: { d: 3.2, h: 0.85, fov: 36, style: 'side', dolly: 0.7 },
    king: { d: 3.4, h: 0.7, fov: 34, style: 'front', dolly: 0.6 }
  };

  class CameraManager {
    constructor(camera, canvas) {
      this.camera = camera; this.canvas = canvas;
      this.orbit = { theta: 0, phi: 1.0, radius: 15.5, target: new T.Vector3(0, 0, 0) };   // theta 0 => camera on +z (white side)
      this.orbitGoal = { theta: 0, phi: 1.0, radius: 15.5 };
      this.cur = pose(); this.from = pose(); this.blend = { t: 1, dur: 0.001 };
      this.shot = null; this.mode = 'strategic'; this.cinematic = true; this.shake = 0; this.shakeT = 0; this.userDrag = false;
      this.tracking = null;
      this.lock = false;
      this._tmp = pose(); this.initStrategic();
      this.setupInput();
      copyPose(this.cur, this.strategicPose());
      this.shot = () => this.strategicPose();
    }

    // ---------- strategic ----------
    strategicPose(out) {
      out = out || this._tmp; const o = this.orbit;
      const sp = Math.sin(o.phi), cp = Math.cos(o.phi);
      out.pos.set(o.target.x + o.radius * sp * Math.sin(o.theta), o.target.y + o.radius * cp, o.target.z + o.radius * sp * Math.cos(o.theta));
      out.target.copy(o.target); out.fov = 38; return out;
    }
    initStrategic() { this.orbit.theta = this.orbitGoal.theta; }
    viewSide() { const p = this.strategicPose(pose()); return p.pos.clone().sub(this.orbit.target).setY(0); }
    // presets
    preset(name) {
      const P = { white: { theta: 0, phi: 0.95, radius: 15.5 }, black: { theta: Math.PI, phi: 0.95, radius: 15.5 }, top: { theta: 0, phi: 0.14, radius: 17 }, side: { theta: Math.PI / 2, phi: 0.95, radius: 15.5 } }[name];
      if (P) Object.assign(this.orbitGoal, P);
    }
    // turn-follow: orbit around to the side to move
    faceSide(color) { this.orbitGoal.theta = color === 'white' ? 0 : Math.PI; this.orbitGoal.phi = 0.95; this.orbitGoal.radius = 15.5; }

    setupInput() {
      const cv = this.canvas; let down = false, lx = 0, ly = 0, moved = 0;
      cv.addEventListener('pointerdown', e => { if (e.button === 2 || e.button === 0) { down = true; lx = e.clientX; ly = e.clientY; moved = 0; } });
      window.addEventListener('pointerup', () => { down = false; this.userDrag = false; });
      window.addEventListener('pointermove', e => {
        if (!down || this.mode !== 'strategic' || this.lock) return;
        const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
        if (moved > 6) {
          this.userDrag = true;
          this.orbitGoal.theta -= dx * 0.006; this.orbitGoal.phi = clamp(this.orbitGoal.phi - dy * 0.005, 0.12, 1.38);
        }
      });
      cv.addEventListener('wheel', e => { if (this.mode !== 'strategic' || this.lock) return; e.preventDefault(); this.orbitGoal.radius = clamp(this.orbitGoal.radius * (1 + e.deltaY * 0.0012), 7, 24); }, { passive: false });
      cv.addEventListener('contextmenu', e => e.preventDefault());
    }

    // ---------- shot control ----------
    // Begin a transition to a new shot function. fn(dt, out) fills pose `out`.
    setShot(fn, blendSec, mode) {
      copyPose(this.from, this.cur);
      this.shot = fn; this.blend = { t: 0, dur: Math.max(0.001, blendSec) }; if (mode) this.mode = mode;
    }
    toStrategic(blendSec) {
      this.mode = 'strategic';
      this.setShot((dt, out) => this.strategicPose(out), blendSec === undefined ? 1.1 : blendSec, 'strategic');
    }

    // B. low-angle tracking of a rig travelling from `a` to `b` (world Vector3). `rig.root` gives live position.
    track(rig, a, b, type) {
      if (!this.cinematic) return;
      const cfg = TRACK[type] || TRACK.pawn;
      const dir = new T.Vector3().subVectors(b, a).setY(0); const len = Math.max(dir.length(), 0.001); dir.normalize();
      let side = new T.Vector3(-dir.z, 0, dir.x);
      // camera side: whichever faces the strategic viewpoint, so the shot never enters the scenery
      const camSide = this.viewSide();
      if (side.dot(camSide) < 0) side.negate();
      const live = new T.Vector3(), prevTarget = new T.Vector3().copy(a), camPos = new T.Vector3();
      let t = 0; const dur = Math.max(0.6, len * 0.25 + 0.4); let init = false;
      this.tracking = { rig };
      this.setShot((dt, out) => {
        t += dt; live.copy(rig.root.position);
        const k = clamp(t / (dur + 0.4), 0, 1), e = Ease.inOutSine(k);
        const d = cfg.d - cfg.dolly * e;                            // dynamic dolly-in
        const lead = dir.clone().multiplyScalar(0.5 * Math.min(1, len / 3));
        const tgt = live.clone().add(new T.Vector3(0, cfg.h * 0.55, 0)).add(lead);
        let desired;
        if (cfg.style === 'side') desired = tgt.clone().addScaledVector(side, d).add(new T.Vector3(0, -0.15 + cfg.h * 0.25, 0)).addScaledVector(dir, -0.5 + e * 0.8);
        else if (cfg.style === 'chase') desired = tgt.clone().addScaledVector(dir, -d * 0.72).addScaledVector(side, d * 0.45).add(new T.Vector3(0, cfg.h * 0.55, 0));
        else desired = tgt.clone().addScaledVector(dir, d * 0.85).addScaledVector(side, d * 0.5).add(new T.Vector3(0, cfg.h * 0.4, 0));   // hero front 3/4
        desired.y = Math.max(desired.y, 0.35);
        if (!init) { camPos.copy(desired); prevTarget.copy(tgt); init = true; }
        camPos.x = damp(camPos.x, desired.x, 5, dt); camPos.y = damp(camPos.y, desired.y, 5, dt); camPos.z = damp(camPos.z, desired.z, 5, dt);
        prevTarget.x = damp(prevTarget.x, tgt.x, 8, dt); prevTarget.y = damp(prevTarget.y, tgt.y, 8, dt); prevTarget.z = damp(prevTarget.z, tgt.z, 8, dt);
        out.pos.copy(camPos); out.target.copy(prevTarget); out.fov = cfg.fov; return out;
      }, 0.75, 'tracking');
    }

    // wide shot for castling: frames both moving pieces
    trackPair(rigA, rigB, mid) {
      if (!this.cinematic) return;
      const side = new T.Vector3(0, 0, mid.z >= 0 ? 1 : -1);
      side.set(0, 0, this.viewSide().z >= 0 ? 1 : -1);
      this.setShot((dt, out) => {
        const m = rigA.root.position.clone().add(rigB.root.position).multiplyScalar(0.5);
        out.target.set(m.x, 0.6, m.z); out.pos.set(m.x + 1.4, 1.5, m.z + side.z * 5.2); out.fov = 40; return out;
      }, 0.8, 'tracking');
    }

    // C. combat two-shot. ctx = { A: rig, D: rig, size: scale of framing }
    combat(ctx) {
      const A = ctx.A, D = ctx.D; const size = ctx.size || 1;
      const axis = new T.Vector3(); const mid = new T.Vector3(); const side = new T.Vector3();
      const camSide = this.viewSide();
      const phase = ctx.phase = { v: 'charge', t: 0 };
      if (!this.cinematic) return phase;            // cinematic camera off: combat plays in the strategic view
      // choose side once so the shot is stable
      axis.subVectors(D.root.position, A.root.position).setY(0).normalize(); side.set(-axis.z, 0, axis.x);
      if (side.dot(camSide) < 0) side.negate();
      const cam = new T.Vector3(), tgt = new T.Vector3(); let init = false;
      this.setShot((dt, out) => {
        phase.t += dt;
        mid.addVectors(A.root.position, D.root.position).multiplyScalar(0.5);
        const gap = A.root.position.distanceTo(D.root.position);
        let desired, look, fov;
        if (phase.v === 'charge') {           // 3/4 behind-and-beside attacker, low and wide
          desired = mid.clone().addScaledVector(side, 2.7 * size).addScaledVector(axis, -1.8 * size); desired.y = 0.55;
          look = mid.clone(); look.y = 0.5; fov = 34;
        } else if (phase.v === 'clash') {     // classic ground-level profile two-shot, slow dolly-in
          const d = (2.5 - clamp(phase.t * 0.18, 0, 0.5)) * size + gap * 0.25;
          desired = mid.clone().addScaledVector(side, d).addScaledVector(axis, -0.35 * size); desired.y = 0.42 + 0.1 * size;
          look = mid.clone(); look.y = 0.52 * size; fov = 30;
        } else {                               // aftermath: low hero angle on the victor
          const w = A.root.position;
          desired = w.clone().addScaledVector(side, 1.8 * size).addScaledVector(axis, 1.1 * size); desired.y = 0.3;
          look = w.clone(); look.y = 0.62 * size; fov = 32;
        }
        if (!init) { cam.copy(desired); tgt.copy(look); init = true; }
        const lam = phase.v === 'clash' ? 7 : 4.5;
        cam.x = damp(cam.x, desired.x, lam, dt); cam.y = damp(cam.y, desired.y, lam, dt); cam.z = damp(cam.z, desired.z, lam, dt);
        tgt.x = damp(tgt.x, look.x, 9, dt); tgt.y = damp(tgt.y, look.y, 9, dt); tgt.z = damp(tgt.z, look.z, 9, dt);
        out.pos.copy(cam); out.target.copy(tgt); out.fov = fov; return out;
      }, 0.9, 'combat');
      return phase;
    }
    // promotion / hero close-up on a square
    focus(point, dist, height, blend) {
      const side = new T.Vector3(0, 0, point.z >= 0 ? 1 : -1);
      this.setShot((dt, out) => { out.target.set(point.x, height * 0.7, point.z); out.pos.set(point.x + dist * 0.35, height + 0.5, point.z + side.z * dist); out.fov = 36; return out; }, blend || 1.0, 'focus');
    }
    // checkmate: slow orbit around the fallen king
    orbitAround(point, radius, height) {
      let a = Math.atan2(this.camera.position.x - point.x, this.camera.position.z - point.z);
      this.setShot((dt, out) => { a += dt * 0.28; out.pos.set(point.x + Math.sin(a) * radius, height, point.z + Math.cos(a) * radius); out.target.set(point.x, 0.55, point.z); out.fov = 34; return out; }, 1.2, 'focus');
    }

    kick(amount) { this.shake = Math.max(this.shake, amount); }

    // The massed ranks stand behind each back rank (Environment: |z| >= 7.3, |x| <= ~9.6, spears ~1.3 high).
    // Cinematic shots (tracking, combat, focus) are held in front of the first row so close-ups near the board
    // edge never sit inside the soldiers. The limit relaxes smoothly with height and with distance to the side,
    // so the clamped position stays continuous. The user-driven strategic orbit is not clamped.
    keepOut(p) {
      const lim = 6.7 + Math.max(0, p.y - 2.0) * 4 + Math.max(0, Math.abs(p.x) - 10.5) * 6;
      if (Math.abs(p.z) > lim) p.z = Math.sign(p.z) * lim;
    }

    update(dt, t) {
      // damp orbit goal -> orbit (always, so strategic pose stays valid)
      const o = this.orbit, g = this.orbitGoal;
      const dth = root.Core.angDiff(o.theta, g.theta);
      o.theta += dth * (1 - Math.exp(-6 * dt)); o.phi = damp(o.phi, g.phi, 6, dt); o.radius = damp(o.radius, g.radius, 6, dt);
      // evaluate current shot
      const want = this.shot(dt, this._tmp);
      if (this.mode !== 'strategic') this.keepOut(want.pos);       // cinematic shots stay in front of the ranks
      this.blend.t = Math.min(1, this.blend.t + dt / this.blend.dur);
      const k = Ease.inOutSine(this.blend.t);
      this.cur.pos.lerpVectors(this.from.pos, want.pos, k);
      this.cur.target.lerpVectors(this.from.target, want.target, k);
      this.cur.fov = lerp(this.from.fov, want.fov, k);
      this.camera.position.copy(this.cur.pos);
      if (this.shake > 0.0005) {
        this.shakeT += dt * 60; const s = this.shake;
        this.camera.position.x += Math.sin(this.shakeT * 1.7) * s * 0.12; this.camera.position.y += Math.sin(this.shakeT * 2.3) * s * 0.1; this.camera.position.z += Math.cos(this.shakeT * 1.3) * s * 0.12;
        this.shake *= Math.exp(-6 * dt);
      }
      this.camera.lookAt(this.cur.target);
      if (Math.abs(this.camera.fov - this.cur.fov) > 0.01) { this.camera.fov = this.cur.fov; this.camera.updateProjectionMatrix(); }
    }
  }

  root.CameraManager = CameraManager;
})(window);
