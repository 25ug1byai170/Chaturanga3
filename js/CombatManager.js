// ===== CombatManager: reusable, data-driven capture choreography =====
// One sequence runs every capture:
//   run-up (tracking cam) -> combat cam + defender reaction -> charge -> [parry] -> strike/impact
//   -> hit-stop -> knock-back -> defeat clip -> victory clip -> defeated piece dissolves -> attacker takes the square.
// Character differences come from two small tables (ATTACK per attacker type, DEFEND per defender type)
// and a handful of pair flavours (parry, dodge, volley, counter-shot). Stylised and non-graphic:
// defeated pieces topple and dissolve into golden dust and marigold petals.
(function (root) {
  'use strict';
  const T = root.THREE;
  const { Ease, clamp, lerp } = root.Core;

  const HUMANOID = new Set(['pawn', 'queen', 'king']);
  // timings in seconds; power drives knock-back, shake and hit-stop
  const ATTACK = {
    pawn: { windup: 0.35, strike: 0.16, power: 1.0, lunge: 0.28, swing: 'swish', size: 1.0 },       // spear thrust
    knight: { windup: 0.4, strike: 0.2, power: 3.0, lunge: 0.2, swing: 'swish', size: 1.25 },       // couched-lance charge
    bishop: { windup: 0.7, strike: 0.3, power: 6.0, lunge: 0.38, swing: 'trumpet', size: 1.5 },     // tusk-and-trunk smash
    rook: { windup: 0.5, strike: 0.2, power: 5.0, lunge: 0.4, swing: 'arrow', size: 1.5 },          // arrow volley then ram
    queen: { windup: 0.45, strike: 0.38, power: 2.0, lunge: 0.2, swing: 'swish', size: 1.0 },       // whirling sword sweep
    king: { windup: 0.6, strike: 0.24, power: 3.5, lunge: 0.3, swing: 'swish', size: 1.1 }          // overhead royal cleave
  };
  const DEFEAT_TIME = { pawn: 0.95, queen: 1.0, king: 1.2, knight: 1.2, bishop: 1.7, rook: 1.2 };

  class CombatManager {
    constructor(ctx) { this.c = ctx; }

    // ---------- helpers ----------
    flavour(att, def) {
      return {
        parry: HUMANOID.has(att.type) && HUMANOID.has(def.type),          // swordplay: first blow is blocked
        dodge: def.type === 'bishop' && att.type !== 'bishop',               // elephant swats, attacker sidesteps
        volley: att.type === 'rook',                                         // archer looses an arrow before the ram
        counter: def.type === 'rook',                                        // defending archer shoots back
        locking: att.type === 'bishop' && (def.type === 'bishop' || def.type === 'knight')
      };
    }
    point(rig, y) { const p = rig.root.position; return new T.Vector3(p.x, (y === undefined ? 0.5 : y) + root.Ground.at(p.x, p.z), p.z); }

    shootArrow(from, to, rig) {
      const g = new T.Group(); const P = rig.P;
      const shaft = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.6, 5), P.wood); shaft.rotation.x = Math.PI / 2; g.add(shaft);
      const tip = new T.Mesh(new T.ConeGeometry(0.022, 0.09, 5), P.steel); tip.rotation.x = Math.PI / 2; tip.position.z = 0.33; g.add(tip);
      const fl = new T.Mesh(new T.BoxGeometry(0.06, 0.003, 0.1), P.cloth2); fl.position.z = -0.27; g.add(fl);
      g.position.copy(from); g.lookAt(to); this.c.scene.add(g);
      this.c.audio.play('arrow');
      const dist = from.distanceTo(to), dur = clamp(dist / 14, 0.12, 0.4);
      return this.c.S.tween(dur, k => { g.position.lerpVectors(from, to, k); g.position.y += Math.sin(k * Math.PI) * 0.06; }, { ease: Ease.linear }).then(() => { this.c.scene.remove(g); });
    }

    // ---------- defender's preparation ----------
    defendPrep(def, att, dir) {
      const { S, audio } = this.c;
      switch (def.type) {
        case 'pawn': case 'queen': case 'king': return S.tween(0.25, k => def.act.guard = k, { ease: Ease.out });
        case 'knight': audio.play('neigh'); return S.tween(0.5, k => def.act.rear = k * 0.85, { ease: Ease.out });
        case 'bishop': audio.play('trumpet'); return S.tween(0.45, k => def.act.windup = k, { ease: Ease.out });
        case 'rook': audio.play('neigh'); return S.tween(0.5, k => { def.act.rear = k * 0.7; def.act.windup = k; }, { ease: Ease.out });
      }
      return Promise.resolve();
    }

    // ---------- the capture ----------
    // att, def: rigs. destWorld: final square centre of the attacker (Vector3).
    async run(att, def, destWorld) {
      const { S, audio, fx, cam, move } = this.c;
      const style = ATTACK[att.type], fl = this.flavour(att, def);
      const A = att.root.position.clone(), D = def.root.position.clone();
      const dir = new T.Vector3().subVectors(D, A).setY(0).normalize();
      const dist = A.distanceTo(D);
      const gap = Math.min(att.info.radius + def.info.radius + 0.1, dist * 0.82);
      const E = D.clone().addScaledVector(dir, -gap); E.y = 0;
      const approach = A.distanceTo(E), runUp = Math.min(approach, 1.9);
      const P1 = E.clone().addScaledVector(dir, -runUp);
      const size = Math.max(style.size, 1);
      const camSide = cam.viewSide();
      // topple direction: towards the camera side so the fall is visible
      const wl = new T.Vector3(-Math.cos(Math.atan2(-dir.x, -dir.z)), 0, Math.sin(Math.atan2(-dir.x, -dir.z)));
      def.defeatSide = wl.dot(camSide) >= 0 ? 1 : -1;

      // 1. run-up: low tracking shot, normal gait (long captures only)
      if (approach > runUp + 0.01) {
        cam.track(att, A, P1, att.type);
        await move.travel(att, A, P1, {});
      }
      // 2. cut to the ground-level combat shot; defender reacts while the attacker charges
      const phase = cam.combat({ A: att, D: def, size });
      const defReady = move.turn(def, Math.atan2(-dir.x, -dir.z), 0.35).then(() => this.defendPrep(def, att, dir));
      audio.play('drum', { gain: 0.8 });
      const windup = S.tween(Math.max(style.windup, 0.35), k => att.act.windup = k, { ease: Ease.out });
      // a rook (chariot) looses an arrow part-way through its charge
      let volley = Promise.resolve();
      if (fl.volley) {
        volley = S.after(Math.max(0.25, runUp / 4.6 * 0.5), async () => {
          att.act.strike = 1; await S.wait(0.05); att.act.strike = 0;
          await this.shootArrow(att.root.position.clone().add(new T.Vector3(0, 0.6 + (att.gy || 0), 0)).addScaledVector(dir, 0.3), this.point(def, 0.55), att);
          audio.play('shield', { gain: 0.8 }); fx.sparks(def.root.position.x, 0.55 + root.Ground.at(def.root.position.x, def.root.position.z), def.root.position.z, 8, false); cam.kick(0.15);
          await S.tween(0.12, k => def.act.hit = Math.sin(k * Math.PI) * 0.7);
        });
      }
      // defender archer shoots back at an incoming attacker (arrow glances off armour)
      let counter = Promise.resolve();
      if (fl.counter) {
        counter = S.after(0.35, async () => {
          def.act.strike = 1; await S.wait(0.05); def.act.strike = 0;
          await this.shootArrow(def.root.position.clone().add(new T.Vector3(0, 0.6 + (def.gy || 0), 0)).addScaledVector(dir, -0.3), this.point(att, 0.6), def);
          audio.play('clash', { gain: 0.6 }); fx.sparks(att.root.position.x, 0.6 + root.Ground.at(att.root.position.x, att.root.position.z), att.root.position.z, 10, false); cam.kick(0.1);
        });
      }
      const charge = move.travel(att, P1, E, { speedMul: 1.45, noSettle: true });
      await Promise.all([defReady, charge, windup, volley, counter]);

      // 3. clash
      phase.v = 'clash'; phase.t = 0;
      const amp0 = att.loco.amp; S.tween(0.2, k => att.loco.amp = amp0 * (1 - k), { ease: Ease.out });
      if (fl.dodge) await this.dodge(att, def, dir);
      if (fl.parry) { await this.strikeBlow(att, def, dir, E, { parried: true }); await S.wait(0.15); await this.rewind(att, style); }
      await this.strikeBlow(att, def, dir, E, { parried: false });

      // 4. defeat sequence
      phase.v = 'after'; phase.t = 0;
      const kb = clamp(0.1 + style.power * 0.075 - def.info.mass * 0.045, 0, 0.55);
      const dPos0 = def.root.position.clone();
      const defeatDur = DEFEAT_TIME[def.type] || 1;
      const rear0 = def.act.rear, wind0 = def.act.windup, guard0 = def.act.guard;
      audio.play(def.type === 'knight' ? 'neigh' : def.type === 'bishop' ? 'trumpet' : 'fall', { gain: 1 });
      const knock = S.tween(0.5, k => { def.root.position.set(dPos0.x + dir.x * kb * k, 0, dPos0.z + dir.z * kb * k); }, { ease: Ease.out });
      const hit = S.tween(0.18, k => def.act.hit = Math.sin(k * Math.PI * 0.5 + 0.0) * 1, { ease: Ease.out });
      const attRecover = S.tween(0.6, k => { att.act.strike = 1 - k; att.act.windup = 1 - k; att.lunge = style.lunge * (1 - k); }, { ease: Ease.inOut });
      await hit;
      const fall = S.tween(defeatDur, k => {
        def.act.defeat = k; def.act.hit = 1 - k * 0.6; def.act.rear = rear0 * (1 - Math.min(1, k * 2.5)); def.act.windup = wind0 * (1 - Math.min(1, k * 2));
        def.act.guard = guard0 * (1 - Math.min(1, k * 3));
      }, { ease: k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2 });
      S.after(defeatDur * 0.62, () => { audio.play('fall', { gain: def.info.mass > 3 ? 1.2 : 0.8 }); fx.dustPuff(def.root.position.x, def.root.position.z, 14, def.info.mass > 3 ? 2 : 1.2, null); cam.kick(def.info.mass > 3 ? 0.35 : 0.15); });
      await Promise.all([knock, attRecover]);
      // victory pose for the winner during the fall
      const vic = this.victory(att);
      await Promise.all([fall, vic]);
      await S.wait(0.35);
      // 5. defeated piece dissolves in golden dust
      fx.dissolve(def.root.position.x, def.root.position.z, def.info.height * 0.8);
      audio.play('promote', {});
      await S.tween(0.5, k => { const s = 1 - Ease.in(k); def.root.scale.setScalar(Math.max(0.001, s)); }, { ease: Ease.linear });
      def.root.visible = false;

      // 6. attacker steps onto the square, camera returns to the board
      cam.toStrategic(1.1);
      const r0 = att.act.rear, v0 = att.act.victory;
      const fade = S.tween(0.5, k => { att.act.victory = v0 * (1 - k); att.act.rear = r0 * (1 - k); }, { ease: Ease.inOut });
      const dest = new T.Vector3(destWorld.x, 0, destWorld.z);
      const cur = att.root.position;
      const adv = cur.distanceTo(dest) > 0.05 ? move.travel(att, cur.clone(), dest, { speedMul: 0.8, quiet: false }) : Promise.resolve();
      await Promise.all([fade, adv, S.wait(0.9)]);
      att.root.position.set(dest.x, 0, dest.z);
      await move.faceHome(att);
    }

    async dodge(att, def, dir) {
      const { S, audio } = this.c, side = new T.Vector3(-dir.z, 0, dir.x);
      const sgn = def.defeatSide >= 0 ? 1 : -1; const base = att.root.position.clone();
      const swat = S.tween(0.7, k => def.act.swat = k, { ease: Ease.linear }); audio.play('swish', { dur: 0.35 });
      await S.tween(0.5, k => { const o = Math.sin(k * Math.PI); att.root.position.set(base.x + side.x * sgn * 0.4 * o, 0.12 * o, base.z + side.z * sgn * 0.4 * o); att.act.guard = o * 0.6; }, { ease: Ease.inOutSine });
      att.root.position.copy(base); att.act.guard = 0;
      await swat; def.act.swat = 0;
    }

    async rewind(att, style) {
      await this.c.S.tween(0.3, k => { att.act.strike = 1 - k * 0.9; att.lunge = style.lunge * (1 - k); }, { ease: Ease.out });
    }

    // One blow: strike clip, then impact at the end of the swing. parried -> metal clash, no damage.
    async strikeBlow(att, def, dir, E, o) {
      const { S, audio, fx, cam } = this.c, style = ATTACK[att.type];
      audio.play(style.swing === 'arrow' ? 'wheel' : style.swing, { dur: 0.25 });
      if (att.type === 'queen') S.tween(style.strike, k => att.act.spin = k, { ease: Ease.inOut }).then(() => att.act.spin = 0);
      const reach = o.parried ? style.lunge * 0.7 : style.lunge;
      await S.tween(style.strike, k => { att.act.strike = k; att.act.windup = 1; att.lunge = reach * k; }, { ease: Ease.in3 });
      const cx = (att.root.position.x + def.root.position.x) / 2, cz = (att.root.position.z + def.root.position.z) / 2, cy = 0.55 + root.Ground.at(cx, cz);
      if (o.parried) {
        audio.play(def.type === 'pawn' ? 'shield' : 'clash', { gain: 1 }); fx.sparks(cx, cy, cz, 26, true); cam.kick(0.3); S.slowmo(0.2, 0.09);
        await S.tween(0.18, k => def.act.hit = Math.sin(k * Math.PI) * 0.35);
      } else {
        const big = style.power >= 3;
        audio.play('impact', { gain: 0.6 + style.power * 0.1 }); if (def.type === 'pawn' || def.type === 'queen') audio.play('shield', { gain: 0.6 });
        fx.sparks(cx, cy, cz, big ? 34 : 22, big); fx.dustPuff(cx, cz, 10, 1.2, dir); fx.ring(cx, cz, 0xfff0b0);
        if (this.c.terrain) this.c.terrain.impact(cx, cz, style.power);   // splash / mud / snow / rock chips by terrain
        cam.kick(0.25 + style.power * 0.07); S.slowmo(0.12, 0.12 + style.power * 0.02);
        if (att.type === 'king') audio.play('drum', { gain: 1 });
      }
    }

    // victory clip per attacker type
    victory(att) {
      const { S, audio } = this.c;
      switch (att.type) {
        case 'knight': audio.play('neigh'); return S.tween(0.6, k => { att.act.rear = k; att.act.victory = k; }, { ease: Ease.out });
        case 'bishop': audio.play('trumpet'); return S.tween(0.8, k => att.act.victory = k, { ease: Ease.out });
        case 'rook': audio.play('neigh'); return S.tween(0.6, k => { att.act.rear = k * 0.9; att.act.victory = k; }, { ease: Ease.out });
        case 'king': audio.play('flourish'); return S.tween(0.7, k => att.act.victory = k, { ease: Ease.out });
        default: audio.play('flourish'); return S.tween(0.5, k => att.act.victory = k, { ease: Ease.outBack });
      }
    }
  }

  root.CombatManager = CombatManager;
})(window);
