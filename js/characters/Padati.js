// ===== Padati (Pawn) =====
// Foot soldier of the epic-era army: pagri with a trailing tail, quilted angarkha vest over a brocade jama,
// cross-strap with pearls, katar dagger in the sash, wrapped shins, a bhala spear (leaf blade, gold socket, red tassel)
// and a dhal shield (convex hide, gold rim, four bosses, house emblem). Built on the shared Warrior body
// (1 unit = 1.8 m) and scaled to the board.
// Animation (shared action channels):
//   idle (spear grounded, breathing, scanning), royal (attention, spear presented), walk (spear carried at the slope),
//   draw (spear levelled, shield up), guard (crouch behind the shield, spear over its rim), windup (spear drawn back),
//   strike (lunging thrust), hit (recoil behind the shield), alert (check: shield up, looking round),
//   victory (spear raised), defeat (drops to one knee, spear falls, shield grounded, head bowed).
(function (root) {
  'use strict';
  const T = root.THREE, K = root.CharacterKit, C = root.Characters;
  const { joint, V3 } = K;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const PS = 0.8;                 // authoring -> board scale
  const SP_LEN = 1.12, SP_BUTT = 0.5, SH_R = 0.13;

  const _m = new T.Matrix4(), _x = V3(0, 0, 0), _y = V3(0, 0, 0), _z = V3(0, 0, 0), UPV = V3(0, 1, 0);
  // place obj at pos with its +z along n and +y as close to `up` as possible (all in the parent's frame)
  function orient(obj, pos, n, up) {
    _z.copy(n).normalize(); _x.crossVectors(up || UPV, _z); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x);
    _m.makeBasis(_x, _y, _z); obj.quaternion.setFromRotationMatrix(_m); obj.position.copy(pos);
  }
  const tgt = (H, p, f, d, c, w) => { if (w <= 0) return; H.p.lerp(p, w); H.f.lerp(f, w); H.d.lerp(d, w); H.c = lerp(H.c, c, w); };
  const wp = o => o.getWorldPosition(V3(0, 0, 0));

  // planted-foot helper: foot stays level with the ground
  const flat = (an, k) => { an['ank' + k][0] = -(an['hip' + k][0] + an['knee' + k][0]); };

  function build(side) {
    const P = C.Ratha.PALETTES[side] || C.Ratha.PALETTES.white, M = K.materials(P);
    const G = new T.Group(); G.name = 'Padati-' + side;
    const body = joint(G, 0, 0, 0, 'body'); body.scale.setScalar(PS);
    const w = C.Warrior.build(M, P, { kind: 'foot' }); body.add(w.group);
    const J = Object.assign({}, w.J);
    J.spear = C.Warrior.spear(M, P, SP_LEN, SP_BUTT); w.hands.R.grip.add(J.spear);
    J.spearDrop = C.Warrior.spear(M, P, SP_LEN, SP_BUTT); J.spearDrop.visible = false; w.body.add(J.spearDrop);
    J.spearDrop.position.set(-0.05, 0.012, 0.18); J.spearDrop.rotation.set(0, 1.25, 0);
    J.shield = C.Warrior.dhal(M, SH_R); w.body.add(J.shield);

    const toB = v => w.body.worldToLocal(v.clone());
    function solve(loco, act, t) {
      const A = k => act[k] || 0;
      const amp = loco.amp || 0, ph = loco.phase || 0;
      const def = A('defeat'), vic = A('victory'), hit = A('hit'), alert = A('alert'), royal = A('royal');
      const guard = A('guard'), wind = A('windup'), strike = A('strike'), draw = A('draw');
      const kd1 = sstep(0, 0.35, def), kd2 = sstep(0.25, 0.75, def), kd3 = sstep(0.65, 1, def);
      const armed = clamp(Math.max(draw, wind, guard, strike, alert * 0.7), 0, 1) * (1 - kd1);
      const ready = sstep(0.15, 1, armed) * (1 - vic) * (1 - royal);
      const walk = amp * (1 - kd1);
      const br = Math.sin(t * 1.6), g = guard * (1 - strike) * (1 - kd1), wd = wind * (1 - strike) * (1 - kd1), st = strike * (1 - kd1);

      // ---- legs and torso (FK) ----
      const an = w.zeroAng();
      const add3 = (k, v, s) => { const a = an[k]; for (let i = 0; i < 3; i++) a[i] += v[i] * s; };
      const mix3 = (k, v, s) => { const a = an[k]; for (let i = 0; i < 3; i++) a[i] = lerp(a[i], v[i], s); };
      [['R', ph], ['L', ph + Math.PI]].forEach(([k, p]) => {
        an['hip' + k] = [-0.42 * walk * Math.sin(p), 0, (k === 'R' ? -1 : 1) * 0.04 * (1 - walk)];
        an['knee' + k] = [walk * (0.08 + 0.9 * Math.pow(Math.max(0, Math.cos(p)), 1.4)), 0, 0];
      });
      an.spine = [0.04 * walk, 0.08 * walk * Math.sin(ph), 0]; an.chest = [-0.03 + br * 0.012, -0.12 * walk * Math.sin(ph), 0];
      an.head = [-0.02, Math.sin(t * 0.31) * 0.22 * (1 - ready) * (1 - alert) * (1 - walk), 0];
      // royal: heels together, chest out
      mix3('hipR', [0, 0, 0], royal); mix3('hipL', [0, 0, 0], royal); add3('chest', [-0.06, 0, 0], royal); add3('head', [-0.05, 0, 0], royal);
      // ready / guard: staggered crouch, left foot forward behind the shield
      const stance = Math.max(ready * 0.5, g);
      add3('hipL', [-0.55, 0, 0.05], stance); add3('kneeL', [0.6, 0, 0], stance);
      add3('hipR', [0.2, 0, -0.08], stance); add3('kneeR', [0.45, 0, 0], stance);
      add3('spine', [0.12, -0.15, 0], stance); add3('chest', [0.06, 0.2, 0], g); add3('head', [-0.05, -0.05, 0], g);
      // windup: weight back, right shoulder drawn back
      add3('hipR', [0.15, 0, 0], wd); add3('kneeR', [0.3, 0, 0], wd); add3('chest', [-0.05, -0.45, 0], wd); add3('spine', [-0.05, -0.15, 0], wd); add3('head', [0, 0.4, 0], wd);
      // strike: deep lunge on the left leg, right leg driving straight behind
      mix3('hipL', [-1.0, 0, 0.05], st); mix3('kneeL', [1.05, 0, 0], st); mix3('hipR', [0.5, 0, -0.06], st); mix3('kneeR', [0.12, 0, 0], st);
      mix3('spine', [0.3, 0.25, 0], st); mix3('chest', [0.08, 0.3, 0], st); mix3('head', [-0.2, -0.4, 0], st);
      // alert: shield up, looking round
      add3('chest', [0, 0.25 * Math.sin(t * 0.9), 0], alert * (1 - ready)); add3('head', [-0.06, 0.55 * Math.sin(t * 0.9 + 0.4), 0], alert);
      // hit: recoil
      add3('spine', [-0.22, 0, 0.05], hit); add3('head', [-0.25, 0, 0], hit); add3('hipR', [-0.1, 0, 0], hit); add3('kneeR', [0.25, 0, 0], hit);
      // victory: chest up, head raised
      add3('chest', [-0.14, 0, 0], vic); add3('head', [-0.25, 0, 0], vic);
      ['R', 'L'].forEach(k => flat(an, k));
      // defeat: down on the right knee, bowing
      mix3('hipR', [-0.08, 0, 0.02], kd2); mix3('kneeR', [1.62, 0, 0], kd2); mix3('ankR', [0.6, 0, 0], kd2);
      mix3('hipL', [-1.45, 0, -0.05], kd2); mix3('kneeL', [1.42, 0, 0], kd2); mix3('ankL', [0.03, 0, 0], kd2);
      add3('spine', [-0.15, 0, 0], kd1 * (1 - kd2));
      mix3('spine', [0.25 + 0.15 * kd3, 0, 0.06], kd2); mix3('chest', [0.12, 0, 0], kd2); mix3('head', [0.3 + 0.3 * kd3, 0, 0], kd2);

      // ground the lowest foot, then the kneel's fixed height takes over
      const pz = 0.05 * st - 0.03 * hit;
      w.setBody(an, [0, 0.5, pz]);
      const lowA = Math.min(toB(wp(J.ankR)).y, toB(wp(J.ankL)).y) - 0.045;
      const bob = 0.012 * walk * (0.5 - 0.5 * Math.cos(2 * ph));
      w.setBody(an, [0, lerp(0.5 - lowA - bob, 0.275, kd2), pz]);

      // ---- right arm: spear ----
      const sw = Math.sin(ph) * walk;
      const R = { p: V3(-0.185, 0.5, 0.07), f: V3(0, 1, 0.02), d: V3(0, -0.15, 1), c: 0.92, pole: V3(-0.3, -0.1, -0.35) };
      tgt(R, V3(-0.17, 0.6, 0.1 - sw * 0.03), V3(0, 1, 0.5), V3(0.1, -0.5, 1), 0.92, walk);
      tgt(R, V3(-0.12, 0.62, 0.1), V3(0, 1, 0.06), V3(0.35, 0, 1), 0.92, royal);
      tgt(R, V3(-0.14, 0.62, 0.15), V3(0, 0.22, 1), V3(0.6, -0.8, 0), 0.92, ready);
      tgt(R, V3(-0.12, 0.82, 0.02), V3(0, 0.08, 1), V3(1, -0.4, 0), 0.92, g);
      tgt(R, V3(-0.2, 0.92, -0.15), V3(0, -0.05, 1), V3(1, 0.1, 0), 0.92, wd);
      tgt(R, V3(-0.04, 0.78, 0.36), V3(0, -0.12, 1), V3(1, -0.2, 0), 0.92, st);
      tgt(R, V3(-0.15, 1.08, 0.05), V3(0, 1, 0.12), V3(0, 0.1, 1), 0.92, vic);
      tgt(R, V3(-0.03, 0.33, 0.21), V3(0.3, 0, 1), V3(0, -1, 0.4), 0.5, kd2);
      w.arm('R', R);
      J.spear.visible = kd2 < 0.45; J.spearDrop.visible = !J.spear.visible;

      // ---- left arm: dhal ----
      const L = { p: V3(0.2, 0.47, 0.04 + sw * 0.05), f: V3(0, 0, 1), d: V3(0, -1, 0.1), c: 0.9 };
      const n = V3(1, 0, 0.35);
      const shN = (v, s) => n.lerp(v, s);
      tgt(L, V3(0.21, 0.5, 0.0), V3(0, 0, 1), V3(0, -1, 0), 0.9, royal);
      tgt(L, V3(0.14, 0.66, 0.2), V3(0, 1, 0), V3(-0.3, 0, 1), 0.9, Math.max(ready, alert * (1 - ready)));
      shN(V3(0.45, 0.05, 1), Math.max(ready, alert * (1 - ready)));
      tgt(L, V3(0.05, 0.7, 0.21), V3(0, 1, 0), V3(-1, 0, 0.3), 0.9, g); shN(V3(0.1, 0.12, 1), g);
      tgt(L, V3(0.1, 0.72, 0.24), V3(0, 1, 0), V3(-1, 0, 0.4), 0.9, wd); shN(V3(0.2, 0.05, 1), wd);
      tgt(L, V3(0.2, 0.62, 0.12), V3(0, 1, 0), V3(-0.2, 0, 1), 0.9, st); shN(V3(0.9, 0, 0.6), st);
      tgt(L, V3(0.07, 0.8, 0.18), V3(0, 1, 0), V3(-1, 0.2, 0.2), 0.9, hit); shN(V3(0.15, 0.3, 1), hit);
      tgt(L, V3(0.24, 0.72, 0.05), V3(0, 0, 1), V3(0.3, 1, 0), 0.9, vic); shN(V3(1, 0.2, 0.3), vic);
      tgt(L, V3(0.23, 0.2, 0.12), V3(0, 0, 1), V3(0, -1, 0.2), 0.9, kd2); shN(V3(1, 0.1, 0.45), kd2);
      w.arm('L', L);
      orient(J.shield, toB(wp(w.hands.L.grip)).addScaledVector(n.normalize(), 0.012), n, UPV);
    }
    solve({ amp: 0, phase: 0 }, {}, 0);
    const labels = { royal: 'Attention (spear presented)', walk: 'March', draw: 'Level spear', guard: 'Shield wall stance', attack: 'Lunging thrust',
      block: 'Shield block', defeat: 'Defeat: kneels, spear falls' };
    const views = {
      face: [[0, 0.02, 0.75], [0, 0.98 * PS, 0.01], 22],
      armour: [[0.15, 0.08, 0.95], [0, 0.66 * PS, 0], 30],
      sword: [[0.45, 0.05, 0.75], [0.1, 0.55 * PS, 0.05], 32],
      hands: [[-0.3, 0.05, 0.6], [-0.15 * PS, 0.5 * PS, 0.05], 28]
    };
    return { group: G, solve, ownsBody: true, height: 1.07 * PS, joints: J, palette: P, views, labels };
  }

  root.Characters = root.Characters || {};
  root.Characters.Padati = { build };
})(window);
