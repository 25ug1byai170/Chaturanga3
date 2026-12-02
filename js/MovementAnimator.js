// ===== MovementAnimator: character-specific travel animation =====
// Pure visualisation. It receives world positions, never touches chess state.
// Locomotion phase is driven by DISTANCE TRAVELLED so feet / hooves / wheels never slide.
(function (root) {
  'use strict';
  const T = root.THREE;
  const { Ease, clamp, lerp, angDiff } = root.Core;

  // speed: world units / s at cruise. stride: gait phase per unit distance. step: phase between footfalls.
  // amp: pose amplitude at cruise. Different per character so each reads at a glance.
  const GAIT = {
    pawn: { speed: 2.3, stride: 7.4, step: Math.PI, amp: 1.0, sfx: 'step', dust: 0.35 },       // brisk marching soldier
    king: { speed: 1.7, stride: 8.2, step: Math.PI, amp: 0.8, sfx: 'step', dust: 0.4 },        // slow, dignified stride
    queen: { speed: 2.2, stride: 7.2, step: Math.PI, amp: 0.8, sfx: 'step', dust: 0.3 },       // flowing, even pace
    knight: { speed: 5.6, stride: 4.2, step: Math.PI / 2, amp: 1.0, sfx: 'hoof', dust: 0.7 },  // full gallop
    bishop: { speed: 1.7, stride: 5.6, step: Math.PI, amp: 1.0, sfx: 'stomp', dust: 1.0 },     // heavy elephant tread
    rook: { speed: 4.6, stride: 4.0, step: Math.PI / 2, amp: 1.0, sfx: 'hoof', dust: 0.9 }     // horses at the gallop, wheels turning
  };

  class MovementAnimator {
    // ctx: { S: Scheduler, audio, fx: Effects, cam: CameraManager }
    constructor(ctx) { this.c = ctx; }

    yawTo(dx, dz) { return Math.atan2(dx, dz); }

    // turn a rig on the spot
    async turn(rig, yaw, dur) {
      const y0 = rig.root.rotation.y, d = angDiff(y0, yaw);
      if (Math.abs(d) < 0.02) return;
      const a0 = rig.loco.amp;
      await this.c.S.tween(dur || 0.25, k => { rig.root.rotation.y = y0 + d * k; rig.loco.phase += 0.2 * Math.abs(d) * 0.1; rig.loco.amp = Math.max(a0, 0.2 * Math.sin(k * Math.PI)); }, { ease: Ease.inOut });
      rig.loco.amp = a0;
    }

    // Move `rig` along a straight line a -> b with its own gait. opts: {speedMul, leap, noTurn, onStep}
    async travel(rig, a, b, opts) {
      opts = opts || {};
      const g = GAIT[rig.type], S = this.c.S, audio = this.c.audio, fx = this.c.fx, cam = this.c.cam;
      const dx = b.x - a.x, dz = b.z - a.z, dist = Math.hypot(dx, dz);
      if (dist < 0.001) return;
      const yaw = this.yawTo(dx, dz);
      if (!opts.noTurn) await this.turn(rig, yaw, rig.type === 'bishop' ? 0.45 : 0.25);
      const speed = g.speed * (opts.speedMul || 1);
      const dur = clamp(dist / speed * (opts.leap ? 0.95 : 1.15), 0.35, 1.2 + dist * 0.22);   // long marches speed up the cadence instead of dragging
      const dir = new T.Vector3(dx / dist, 0, dz / dist);
      let prev = 0, stepAcc = 0, wheelAcc = 0, side = 0;
      // trumpet as the elephant sets off on a long march
      if (rig.type === 'bishop' && dist > 1.6 && !opts.quiet) audio.play('trumpet');
      if (rig.type === 'knight' && !opts.quiet) audio.play('neigh');
      rig.loco.amp = 0.001;
      const leapH = opts.leap ? clamp(dist * 0.38, 0.55, 1.0) : 0;
      await S.tween(dur, (k, dt) => {
        const dd = (k - prev) * dist; prev = k;
        rig.root.position.set(a.x + dx * k, (opts.baseY || 0) + (leapH ? Math.sin(Math.PI * k) * leapH : 0), a.z + dz * k);
        const profile = 0.5 + 0.5 * Math.sin(Math.PI * clamp(k, 0, 1));                    // 0 -> 1 -> 0 speed envelope
        const cruise = clamp(profile * 1.6, 0.25, 1);
        rig.loco.amp = g.amp * cruise; rig.loco.phase += dd * g.stride; rig.loco.dist += dd;
        stepAcc += dd * g.stride; wheelAcc += dd;
        while (stepAcc >= g.step) {
          stepAcc -= g.step; side = -side || 1;
          if (!opts.quiet) {
            audio.play(g.sfx, { gain: rig.type === 'king' ? 0.9 : 1 });
            const fx0 = rig.root.position.x - dir.x * 0.15, fz0 = rig.root.position.z - dir.z * 0.15;
            // terrain-aware footfall (sand, splash, mud, snow, ice, rock chips...), generic dust as fallback
            if (this.c.terrain) this.c.terrain.footfall(rig, fx0, fz0, g.dust);
            else fx.dustPuff(fx0, fz0, Math.round(3 * g.dust) + 1, g.dust, null);
            if (rig.type === 'bishop') cam.kick(0.07);
          }
        }
        if (rig.type === 'rook' && !opts.quiet) while (wheelAcc >= 0.55) { wheelAcc -= 0.55; audio.play('wheel'); }
        if (opts.onProgress) opts.onProgress(k);
      }, { ease: Ease.inOutSine });
      rig.root.position.set(b.x, opts.baseY || 0, b.z);
      if (opts.noSettle) return;                       // caller takes over the pose (combat strike)
      // settle: ease the gait out
      const a0 = rig.loco.amp;
      await S.tween(0.22, k => { rig.loco.amp = a0 * (1 - k); rig.loco.phase += 0.02 * (1 - k); }, { ease: Ease.out });
      rig.loco.amp = 0;
    }

    // A standard (non-capturing) move.
    async move(rig, a, b, knightLeap) {
      await this.travel(rig, a, b, { leap: knightLeap });
      await this.faceHome(rig);
    }

    async faceHome(rig) { await this.turn(rig, rig.baseYaw, 0.3); }
  }

  MovementAnimator.GAIT = GAIT;
  root.MovementAnimator = MovementAnimator;
})(window);
