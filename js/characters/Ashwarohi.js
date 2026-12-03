// ===== Ashwarohi (Knight) =====
// Armoured horseman: the Ratha's war horse (shared Horse module) under a velvet saddle with a gilded cantle,
// stirrups and a breast collar; the rider (shared Warrior body, 'cavalry') wears the lamellar kavacha with the house
// emblem, pauldrons, bracers, greaves and the gilded kirita helmet, and carries a long bhala lance and a dhal shield.
// The left hand holds the reins. Authored at true size (1 unit = 1.8 m) and scaled to the board.
// Animation (shared action channels):
//   idle (horse breathes, paws, swishes; rider scans), royal (horse collected, lance presented), travel (walk ->
//   gallop, rider rises in the stirrups), draw (lance lowered), guard (shield up, lance back, horse alert),
//   windup (horse rears, lance raised overhead), strike (charge: lance couched and driven forward),
//   hit (jolt), alert (check), victory (horse rears, lance raised),
//   defeat (the horse folds to the ground, the rider slumps over its neck, lance falls).
(function (root) {
  'use strict';
  const T = root.THREE, K = root.CharacterKit, C = root.Characters;
  const { lathe, tube, add, joint, V3, sphere, torus } = K;
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;

  const KS = 0.6;               // authoring -> board scale
  const ZSHIFT = -0.36;          // centres horse and rider on the pedestal
  const SEAT = [0, 0.205, 0.4];  // saddle seat in the horse's barrel frame
  const SP_LEN = 1.2, SP_BUTT = 0.36, SH_R = 0.12;

  const _m = new T.Matrix4(), _x = V3(0, 0, 0), _y = V3(0, 0, 0), _z = V3(0, 0, 0), UPV = V3(0, 1, 0);
  function orient(obj, pos, n, up) {
    _z.copy(n).normalize(); _x.crossVectors(up || UPV, _z); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x);
    _m.makeBasis(_x, _y, _z); obj.quaternion.setFromRotationMatrix(_m); obj.position.copy(pos);
  }
  const _a = V3(0, 0, 0), _b = V3(0, 0, 0), _d = V3(0, 0, 0);
  function span(mesh, wa, wb) {
    const p = mesh.parent, a = p.worldToLocal(_a.copy(wa)), b = p.worldToLocal(_b.copy(wb));
    _d.subVectors(b, a); const L = _d.length() || 1e-4;
    mesh.position.addVectors(a, b).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(UPV, _d.divideScalar(L)); mesh.scale.set(1, L, 1);
  }
  const tgt = (H, p, f, d, c, w) => { if (w <= 0) return; H.p.lerp(p, w); H.f.lerp(f, w); H.d.lerp(d, w); H.c = lerp(H.c, c, w); };
  const wp = o => o.getWorldPosition(V3(0, 0, 0));

  function build(side) {
    const P = C.Ratha.PALETTES[side] || C.Ratha.PALETTES.white, M = K.materials(P), HM = C.Horse.materials(P.horse);
    const G = new T.Group(); G.name = 'Ashwarohi-' + side;
    const body = joint(G, 0, 0, 0, 'body'); body.scale.setScalar(KS);
    const R0 = joint(body, 0, 0, ZSHIFT, 'team');
    const horse = C.Horse.build(M, HM, { seed: side === 'white' ? 4 : 7 }); R0.add(horse.group);
    const HJ = horse.J, J = Object.assign({}, HJ);

    // ---- saddle: velvet pad, gilded pommel and cantle, girth, stirrups ----
    const sd = joint(HJ.body, SEAT[0], SEAT[1], SEAT[2], 'saddle'); J.saddle = sd;
    add(sd, sphere(1, 20, 8, 0, PI * 2, 0, PI / 2), M.velvet, 0, -0.03, 0, 0, 0, 0, 0.13, 0.04, 0.16);
    add(sd, torus(0.128, 0.004, 5, 28), M.gold, 0, -0.028, 0, PI / 2, 0, 0, 1, 1.25, 1);
    add(sd, lathe([[0.05, 0], [0.055, 0.02], [0.045, 0.04], [0.02, 0.05]], 16, { zScale: 0.5 }), M.gold, 0, -0.01, -0.13);
    add(sd, lathe([[0.03, 0], [0.034, 0.025], [0.02, 0.045]], 14, { zScale: 0.7 }), M.gold, 0, -0.01, 0.13);
    add(sd, sphere(0.011, 10, 8), M.jewel, 0, 0.04, 0.135);
    const stir = [-1, 1].map(s => {
      const st = joint(HJ.body, s * 0.16, SEAT[1] - 0.04, SEAT[2]);
      const ring = joint(st, 0, 0, 0); add(ring, torus(0.022, 0.0035, 5, 14), M.goldPlain, 0, 0, 0, 0, PI / 2, 0);
      add(ring, new T.BoxGeometry(0.008, 0.006, 0.045), M.goldPlain, 0, -0.02, 0);
      return { top: st, ring, strap: null };
    });
    stir.forEach(s => { s.strap = add(R0, new T.CylinderGeometry(0.004, 0.004, 1, 4, 1), M.leather); s.strap.userData.dynamic = true; });

    // ---- rider ----
    const rider = C.Warrior.build(M, P, { kind: 'cavalry' });
    rider.group.position.set(0, SEAT[1] + 0.06 - 0.5, SEAT[2] - 0.01); HJ.body.add(rider.group);
    Object.keys(rider.J).forEach(k => { J['r_' + k] = rider.J[k]; });
    J.lance = C.Warrior.spear(M, P, SP_LEN, SP_BUTT); rider.hands.R.grip.add(J.lance);
    J.lanceDrop = C.Warrior.spear(M, P, SP_LEN, SP_BUTT); J.lanceDrop.visible = false; R0.add(J.lanceDrop);
    J.lanceDrop.position.set(-0.3, 0.012, 0.45); J.lanceDrop.rotation.set(0, 0.35, 0);
    J.shield = C.Warrior.dhal(M, SH_R); rider.body.add(J.shield);
    const reins = []; for (let i = 0; i < 2; i++) reins.push(add(R0, new T.CylinderGeometry(0.0028, 0.0028, 1, 4, 1), M.leather));
    reins.forEach(r => { r.userData.dynamic = true; });

    const toB = v => rider.body.worldToLocal(v.clone());
    function solve(loco, act, t) {
      const A = k => act[k] || 0;
      const amp = loco.amp || 0, ph = (loco.phase || 0) * 2.0;
      const def = A('defeat'), vic = A('victory'), hit = A('hit'), alert = A('alert'), royal = A('royal'), rear = A('rear');
      const guard = A('guard'), wind = A('windup'), strike = A('strike'), draw = A('draw');
      const kd1 = sstep(0, 0.35, def), kd2 = sstep(0.2, 0.75, def), kd3 = sstep(0.6, 1, def);
      const armed = clamp(Math.max(draw, wind, guard, strike, alert * 0.6), 0, 1) * (1 - kd1);
      const ready = sstep(0.15, 1, armed) * (1 - vic) * (1 - royal);
      const g = guard * (1 - strike) * (1 - kd1), wd = wind * (1 - strike) * (1 - kd1), st = strike * (1 - kd1);
      const gallop = clamp((amp - 0.35) / 0.4, 0, 1) * amp;

      // ---- horse ----
      const R = clamp(Math.max(rear, wd * 0.85, vic * 0.9, Math.sin(PI * clamp(def / 0.4, 0, 1)) * 0.6) * (1 - kd2), 0, 1);
      horse.solve({ phase: ph, amp: amp * (1 - kd1) }, { rear: R, hit: hit * (1 - kd2), alert: Math.max(alert, g * 0.6), low: kd3 * 0.7, charge: st, proud: royal }, t);
      // defeat: forelegs fold under, hind legs tuck, the barrel settles onto the ground
      if (kd2 > 0) {
        const B = HJ.body, k = kd2;
        ['fR', 'fL'].forEach((l, i) => { HJ[l].rotation.x = lerp(HJ[l].rotation.x, 0.15 + i * 0.1, k); HJ[l + 'k'].rotation.x = lerp(HJ[l + 'k'].rotation.x, 2.3, k); HJ[l + 'f'].rotation.x = lerp(HJ[l + 'f'].rotation.x, 0.4, k); });
        ['hR', 'hL'].forEach((l, i) => { HJ[l].rotation.x = lerp(HJ[l].rotation.x, -0.95 - i * 0.1, k); HJ[l + 'k'].rotation.x = lerp(HJ[l + 'k'].rotation.x, 2.2, k); HJ[l + 'f'].rotation.x = lerp(HJ[l + 'f'].rotation.x, -0.6, k); });
        B.position.y = lerp(B.position.y, 0.3, k); B.rotation.x = lerp(B.rotation.x, 0.04, k); B.rotation.z = lerp(B.rotation.z, 0.12 * kd3, k);
        HJ.neck.rotation.x = lerp(HJ.neck.rotation.x, 0.6 + 0.2 * kd3, k); HJ.head.rotation.x = lerp(HJ.head.rotation.x, 0.5, k);
      }
      G.updateMatrixWorld(true);

      // ---- rider: seated, rising in the stirrups at the gallop ----
      const an = rider.zeroAng();
      const add3 = (k, v, s) => { const a = an[k]; for (let i = 0; i < 3; i++) a[i] += v[i] * s; };
      const mix3 = (k, v, s) => { const a = an[k]; for (let i = 0; i < 3; i++) a[i] = lerp(a[i], v[i], s); };
      const post = gallop * (0.5 + 0.5 * Math.sin(ph * 2 + 1.2));
      an.hipR = [-1.15 + 0.35 * post, 0, -0.42]; an.hipL = [-1.15 + 0.35 * post, 0, 0.42];
      an.kneeR = [1.35 - 0.3 * post, 0, 0]; an.kneeL = [1.35 - 0.3 * post, 0, 0];
      an.ankR = [-0.3, 0, 0.1]; an.ankL = [-0.3, 0, -0.1];
      const br = Math.sin(t * 1.5);
      an.spine = [0.06 + 0.25 * gallop + 0.12 * st + 0.7 * R * (1 - kd2), 0, 0];
      an.chest = [-0.03 + br * 0.01 + 0.25 * R * (1 - kd2), 0, 0];
      an.head = [-0.04 - 0.15 * gallop - 0.3 * R * (1 - kd2), Math.sin(t * 0.33) * 0.25 * (1 - ready) * (1 - alert) * (1 - amp), 0];
      add3('chest', [-0.06, 0, 0], royal); add3('head', [-0.06, 0, 0], royal);
      add3('chest', [0.05, 0.3, 0], g); add3('chest', [-0.05, -0.45, 0], wd); add3('head', [0, 0.35, 0], wd);
      add3('spine', [0.1, 0, 0], st); add3('chest', [0.05, 0.25, 0], st); add3('head', [-0.12, -0.25, 0], st);
      add3('chest', [0, 0.3 * Math.sin(t * 0.9), 0], alert * (1 - ready)); add3('head', [-0.06, 0.5 * Math.sin(t * 0.9 + 0.4), 0], alert);
      add3('spine', [-0.25, 0, 0.06], hit); add3('head', [-0.2, 0, 0], hit);
      add3('chest', [-0.12, 0, 0], vic);
      // defeat: slumps forward over the neck
      add3('spine', [-0.2, 0, 0], kd1 * (1 - kd2));
      mix3('spine', [0.55 + 0.2 * kd3, 0, 0.12], kd2); mix3('chest', [0.2, 0, 0], kd2); mix3('head', [0.35, 0.3, 0], kd2);
      rider.setBody(an, [0, 0.5 + 0.035 * post, -0.02 * post]);

      // ---- right arm: lance ----
      const R_ = { p: V3(-0.16, 0.66, 0.12), f: V3(0, 1, 0.12), d: V3(0.1, -0.15, 1), c: 0.92, pole: V3(-0.3, -0.1, -0.35) };
      tgt(R_, V3(-0.16, 0.68, 0.15), V3(0, 1, 0.6), V3(0.2, -0.6, 1), 0.92, gallop * (1 - ready));
      tgt(R_, V3(-0.12, 0.76, 0.14), V3(0, 1, 0.04), V3(0.35, 0, 1), 0.92, royal);
      tgt(R_, V3(-0.16, 0.7, 0.12), V3(0, 0.15, 1), V3(0.6, -0.8, 0), 0.92, ready);
      tgt(R_, V3(-0.2, 0.78, -0.05), V3(0, 0.45, 1), V3(1, -0.3, 0), 0.92, g);
      tgt(R_, V3(-0.17, 1.02, -0.1), V3(0, 0.1, 1), V3(1, 0.1, 0), 0.92, wd);
      tgt(R_, V3(-0.12, 0.7, 0.2), V3(0.05, -0.05, 1), V3(0.7, -0.7, 0), 0.92, st);
      tgt(R_, V3(-0.15, 1.12, 0.06), V3(0, 1, 0.15), V3(0, 0.1, 1), 0.92, vic);
      tgt(R_, V3(-0.12, 0.5, 0.3), V3(0.3, 0, 1), V3(0, -1, 0.3), 0.5, kd2);
      rider.arm('R', R_);
      J.lance.visible = kd2 < 0.4; J.lanceDrop.visible = !J.lance.visible;

      // ---- left arm: reins and dhal ----
      const L = { p: V3(0.07, 0.62, 0.2), f: V3(0, 1, 0.2), d: V3(-0.2, -0.3, 1), c: 0.95 };
      const n = V3(1, 0.05, 0.45);
      const shN = (v, s) => n.lerp(v, s);
      tgt(L, V3(0.06, 0.66, 0.28), V3(0, 1, 0.1), V3(-0.2, -0.3, 1), 0.95, gallop);
      tgt(L, V3(0.08, 0.78, 0.18), V3(0, 1, 0), V3(-1, 0, 0.3), 0.9, Math.max(g, alert * (1 - ready), hit)); shN(V3(0.25, 0.1, 1), Math.max(g, alert * (1 - ready), hit));
      tgt(L, V3(0.12, 0.72, 0.22), V3(0, 1, 0), V3(-0.8, 0, 0.5), 0.9, wd + st); shN(V3(0.35, 0.05, 1), clamp(wd + st, 0, 1));
      tgt(L, V3(0.05, 0.52, 0.22), V3(0, 1, 0.2), V3(-0.2, -0.6, 1), 0.95, kd2);
      rider.arm('L', L);
      orient(J.shield, toB(wp(rider.hands.L.grip)).addScaledVector(n.normalize(), 0.012), n, UPV);

      // ---- reins from the bit rings to the left hand; stirrup leathers to the feet ----
      const hand = wp(rider.hands.L.grip);
      [HJ.bitR, HJ.bitL].forEach((b, i) => span(reins[i], wp(b), hand));
      stir.forEach((s, i) => {
        const ank = wp(rider.J[i ? 'ankL' : 'ankR']), top = wp(s.top);
        s.ring.position.copy(s.top.worldToLocal(ank.clone())); s.ring.position.y -= 0.035;
        span(s.strap, top, s.ring.localToWorld(V3(0, 0.02, 0)));
      });
    }
    solve({ amp: 0, phase: 0 }, {}, 0);

    const k = KS, az = ZSHIFT;
    const yr = C.Horse.BODY_Y + SEAT[1];
    const views = {
      face: [[0.3, 0.05, 0.42], [0, (yr + 0.5) * k, (SEAT[2] + az) * k], 27],
      armour: [[0.42, 0.1, 0.5], [0, (yr + 0.18) * k, (SEAT[2] + az) * k], 30],
      sword: [[-0.5, 0.1, 0.5], [0, 0.78 * k, (0.9 + az) * k], 30],
      hands: [[-0.5, 0.06, 0.3], [-0.05, (yr + 0.1) * k, (SEAT[2] + 0.2 + az) * k], 28]
    };
    const labels = { royal: 'Presents the lance', walk: 'Walk to gallop', draw: 'Lower lance', guard: 'Shield up, horse alert',
      attack: 'Rear and charge', block: 'Shield block', defeat: 'Defeat: horse goes down' };
    return { group: G, solve, ownsBody: true, height: (yr + 0.62) * KS, joints: J, palette: P, views, labels };
  }

  root.Characters = root.Characters || {};
  root.Characters.Ashwarohi = { build };
})(window);
