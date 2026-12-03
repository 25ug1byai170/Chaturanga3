// ===== Gaja (Bishop) =====
// Royal war elephant (Asian elephant: twin-domed head, small ears, arched back, five-nailed pillar feet)
// in full battle dress: gold mukhapat face plate with jewels, ear borders, jhool caparison in brocade with the house
// emblem, gold hem and tassels, belled anklets, gilded tusk bands and caps; an ambari howdah with gilded rails,
// four posts and a domed canopy carrying a spearman with a dhal; the mahout sits on the neck with an ankusha goad.
// Authored at true size (1 unit = 1.8 m; shoulder ~2.7 m) and scaled to the board.
// Animation (shared action channels):
//   idle (ears fan, trunk sways and curls, tail swish, weight shift, breathing), royal (trunk raised in salute),
//   walk (lateral-sequence amble, trunk swing), draw/guard (head lowered, tusks forward, ears spread, spearman ready),
//   windup / rear (forequarters rise, trunk up), strike (stamp down, tusk thrust, spear thrown forward),
//   swat (trunk sweep), hit (recoil, ears back), alert (ears out, trunk raised scenting), victory (trumpet),
//   defeat (front knees buckle, then the hind legs; trunk and ears fall, crew slump).
(function (root) {
  'use strict';
  const T = root.THREE, K = root.CharacterKit, C = root.Characters, MP = C.Maharaja.parts;
  const { lathe, tube, displace, gauss, plate, rectOutline, beads, add, joint, V3, sphere, torus } = K;
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;

  const GS = 0.42;             // authoring -> board scale
  const ZSHIFT = -0.2;
  const BY = 1.0;              // barrel centre height
  const UP_L = 0.44, LO_L = 0.42, FOOT = 0.06;
  const LEG_X = 0.24, LEG_Y = -0.08, LEG_Z = 0.5;
  const TR_L = [0.13, 0.125, 0.115, 0.105, 0.1, 0.09, 0.082, 0.066], TR_R = [0.12, 0.105, 0.092, 0.08, 0.068, 0.057, 0.047, 0.039, 0.034];
  const POST = 1.08;

  const PALETTES = {
    white: Object.assign({}, C.Ratha.PALETTES.white, { skin: 0xd6b48c, elephant: 0xb7b0a8, tusk: 0xeee3cc }),
    black: Object.assign({}, C.Ratha.PALETTES.black, { skin: 0xa8764e, elephant: 0x55504c, tusk: 0xe4d8bd })
  };

  const _m = new T.Matrix4(), _x = V3(0, 0, 0), _y = V3(0, 0, 0), _z = V3(0, 0, 0), UPV = V3(0, 1, 0);
  function orient(obj, pos, n, up) {
    _z.copy(n).normalize(); _x.crossVectors(up || UPV, _z); if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x);
    _m.makeBasis(_x, _y, _z); obj.quaternion.setFromRotationMatrix(_m); obj.position.copy(pos);
  }
  const tgt = (H, p, f, d, c, w) => { if (w <= 0) return; H.p.lerp(p, w); H.f.lerp(f, w); H.d.lerp(d, w); H.c = lerp(H.c, c, w); };
  const wp = o => o.getWorldPosition(V3(0, 0, 0));

  function build(side) {
    const P = PALETTES[side] || PALETTES.white, M = K.materials(P);
    const wr = K.Tex.leather(9).clone(); wr.wrapS = wr.wrapT = T.RepeatWrapping; wr.repeat.set(5, 5); wr.needsUpdate = true;
    const S = {
      skin: K.std({ color: P.elephant, bumpMap: wr, bumpScale: 0.006, roughness: 0.88, metalness: 0 }),
      skin2: K.std({ color: new T.Color(P.elephant).multiplyScalar(0.8), bumpMap: wr, bumpScale: 0.004, roughness: 0.85, metalness: 0, side: T.DoubleSide }),
      tusk: K.std({ color: P.tusk, roughness: 0.32, metalness: 0.05 }),
      nail: K.std({ color: 0xd9ccb4, roughness: 0.4, metalness: 0 }),
      eye: K.std({ color: 0x120c08, roughness: 0.05, metalness: 0.3 }),
      jhool: MP.withRepeat(K.std({ color: 0xffffff, map: K.Tex.brocade(P.lacquer, P.zari, 31, true), roughness: 0.7, metalness: 0.1, side: T.DoubleSide }), 4, 1),
      wood: K.std({ color: P.wood, roughness: 0.6, metalness: 0 }),
      lacquer: K.std({ color: 0xffffff, map: K.Tex.brocade(P.lacquer, P.zari, 23, false), roughness: 0.4, metalness: 0.2, side: T.DoubleSide }),
      canopy: K.std({ color: 0xffffff, map: K.Tex.brocade(P.fabric, P.zari, 17, true), roughness: 0.75, metalness: 0.1, side: T.DoubleSide })
    };
    const G = new T.Group(); G.name = 'Gaja-' + side;
    const body = joint(G, 0, 0, 0, 'body'); body.scale.setScalar(GS);
    const R0 = joint(body, 0, 0, ZSHIFT, 'team');
    const J = {};
    J.body = joint(R0, 0, BY, 0, 'barrel');

    // ---------------------------------------------------------------- barrel
    const bg = lathe([[0.001, -0.8], [0.2, -0.775], [0.34, -0.7], [0.43, -0.54], [0.47, -0.32], [0.48, -0.05], [0.47, 0.2], [0.45, 0.42], [0.4, 0.6], [0.3, 0.74], [0.001, 0.8]], 44);
    bg.rotateX(PI / 2);
    displace(bg, v => {
      v.x *= 0.8 + 0.04 * gauss(0, v.z, 0, 0.45, 1, 0.2);
      if (v.y > 0) v.y += 0.05 * gauss(0, v.z, 0, -0.05, 1, 0.45) * (v.y / 0.48);       // arched back
      else v.y *= 1.06;                                                               // belly
      v.x += Math.sign(v.x) * 0.025 * gauss(v.y, v.z, -0.05, 0.45, 0.18, 0.12);       // shoulder
      v.x += Math.sign(v.x) * 0.02 * gauss(v.y, v.z, 0.0, -0.5, 0.2, 0.14);           // thigh
    });
    const barrel = add(J.body, bg, S.skin); barrel.userData.dynamic = true;
    add(J.body, sphere(1, 28, 18), S.skin, 0, 0.08, 0.66, 0, 0, 0, 0.3, 0.36, 0.26);   // neck

    // ---------------------------------------------------------------- legs
    const GE = {
      up: lathe([[0.17, 0.08], [0.168, -0.04], [0.148, -0.2], [0.132, -0.34], [0.126, -UP_L]], 22),
      lo: lathe([[0.13, 0.02], [0.122, -0.1], [0.12, -0.3], [0.128, -0.38], [0.138, -LO_L]], 22),
      foot: lathe([[0.139, 0.0], [0.15, -0.035], [0.152, -FOOT], [0.0005, -FOOT - 0.001]], 22)
    };
    const mkLeg = (fore, s) => {
      const k = (fore ? 'f' : 'h') + (s < 0 ? 'R' : 'L');
      const top = J[k] = joint(J.body, s * LEG_X, LEG_Y, fore ? LEG_Z : -LEG_Z);
      add(top, GE.up, S.skin);
      const kn = J[k + 'k'] = joint(top, 0, -UP_L, 0);
      add(kn, sphere(0.132, 14, 10), S.skin);
      add(kn, GE.lo, S.skin);
      // belled anklet and leg cloth
      add(kn, torus(0.13, 0.012, 6, 28), M.gold, 0, -0.3, 0, PI / 2, 0, 0);
      const bells = []; for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; bells.push([Math.sin(a) * 0.135, -0.325, Math.cos(a) * 0.135]); }
      add(kn, beads(bells, 0.014, 9, true), M.goldPlain);
      add(kn, torus(0.128, 0.008, 5, 28), M.velvet, 0, -0.27, 0, PI / 2, 0, 0);
      const ft = J[k + 'f'] = joint(kn, 0, -LO_L, 0);
      add(ft, GE.foot, S.skin2);
      for (let i = 0; i < (fore ? 5 : 4); i++) { const a = (i / ((fore ? 5 : 4) - 1) - 0.5) * 1.6; add(ft, sphere(0.028, 8, 6), S.nail, Math.sin(a) * 0.145, -0.04, Math.cos(a) * 0.145, 0, 0, 0, 1, 0.75, 0.6); }
    };
    [-1, 1].forEach(s => { mkLeg(true, s); mkLeg(false, s); });

    // ---------------------------------------------------------------- tail
    J.tail = joint(J.body, 0, 0.18, -0.78);
    add(J.tail, tube([[0, 0, 0], [0, -0.15, -0.05], [0, -0.35, -0.06], [0, -0.55, -0.04]], u => 0.035 * (1 - u * 0.7), { tubular: 14, radial: 8 }), S.skin);
    add(J.tail, tube([[0, -0.5, -0.04], [0, -0.58, -0.04], [0, -0.64, -0.03]], [0.014, 0.028], { flat: 0.6, tubular: 8, radial: 6 }), M.hair);

    // ---------------------------------------------------------------- jhool (caparison)
    const jg = new T.CylinderGeometry(0.5, 0.5, 1.02, 32, 1, true, 0.95, 2 * PI - 1.9); jg.rotateX(PI / 2); jg.scale(0.86, 1.02, 1);
    add(J.body, jg, S.jhool, 0, 0.01, -0.06);
    [-1, 1].forEach(s => {
      const x = s * 0.5 * 0.86 * Math.sin(0.95), y = 0.01 - 0.5 * 1.02 * Math.cos(0.95);
      add(J.body, tube([[x, y, -0.57], [x, y, 0.45]], 0.012, { tubular: 4, radial: 6 }), M.gold);
      const tas = []; for (let i = 0; i <= 12; i++) tas.push([x * 1.005, y - 0.03, -0.55 + i * 0.083]);
      add(J.body, beads(tas, 0.017, 13), M.goldPlain);
      add(J.body, new T.CircleGeometry(0.11, 32), M.insignia, s * 0.425, 0.08, -0.06, 0, s * PI / 2, 0, 1, 1, 1);
      add(J.body, torus(0.113, 0.009, 6, 36), M.gold, s * 0.428, 0.08, -0.06, 0, s * PI / 2, 0);
      [0.2, -0.32].forEach(z => add(J.body, torus(0.04, 0.006, 5, 20), M.gold, s * 0.43, 0.08, z, 0, s * PI / 2, 0));
    });
    // girth rope with a bell under the belly
    const loop = (z, rx, ry, n) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; p.push([Math.cos(a) * rx, Math.sin(a) * ry, z]); } return p; };
    add(J.body, tube(loop(0.3, 0.41, 0.5, 24), 0.014, { closed: true, tubular: 48, radial: 6 }), M.velvet);
    add(J.body, lathe([[0.0001, 0], [0.035, -0.01], [0.045, -0.06], [0.05, -0.09], [0.0001, -0.09]], 14), M.goldPlain, 0, -0.5, 0.3);

    // ---------------------------------------------------------------- head
    J.head = joint(J.body, 0, 0.2, 0.74, 'head'); J.head.scale.setScalar(1.22);
    const hg = new T.SphereGeometry(1, 36, 26);
    displace(hg, v => {
      const ax = Math.abs(v.x); let d = 0;
      d += 0.12 * gauss(ax, v.y, 0.38, 0.85, 0.22, 0.2);            // twin domes
      d -= 0.06 * gauss(v.x, v.y, 0, 0.9, 0.12, 0.2);               // groove between them
      d -= 0.05 * gauss(ax, v.y, 0.75, 0.1, 0.18, 0.22) * sstep(-0.2, 0.4, v.z);   // temple hollow
      if (v.z > 0.3) v.z *= 0.92;                                    // flat forehead
      if (v.y < -0.3) { v.x *= 0.85; v.z += 0.08 * sstep(-0.3, -0.9, v.y) * Math.max(0, v.z); }   // jaw into the trunk base
      v.multiplyScalar(1 + d); v.set(v.x * 0.27, v.y * 0.31, v.z * 0.3);
    });
    add(J.head, hg, S.skin, 0, 0.06, 0.12);
    [-1, 1].forEach(s => {
      add(J.head, sphere(1, 12, 10), S.eye, s * 0.215, 0.02, 0.27, 0, 0, 0, 0.016, 0.014, 0.012);
      add(J.head, torus(0.022, 0.007, 6, 16), S.skin2, s * 0.213, 0.02, 0.265, 0, s * 1.1, 0, 1, 0.8, 1);
      // ear: thin shell with a gold-bordered velvet trim
      const ear = J['ear' + (s < 0 ? 'R' : 'L')] = joint(J.head, s * 0.24, 0.1, 0.06);
      const eg = new T.SphereGeometry(1, 20, 16, 0, PI * 2, 0, PI);
      displace(eg, v => { v.set(v.x * 0.035, v.y * 0.24, v.z * 0.2); v.x += 0.06 * (v.y * v.y + v.z * v.z) * 4 * s; v.z -= 0.17; v.y -= 0.06 + 0.06 * Math.max(0, -v.y) / 0.24; });
      add(ear, eg, S.skin2);
      const rim = []; for (let i = 0; i <= 18; i++) { const a = -0.4 + i / 18 * (PI + 0.8); rim.push([s * 0.025, -0.06 + Math.cos(a) * 0.235 - 0.05 * Math.max(0, -Math.cos(a)), -0.17 - Math.sin(a) * 0.2]); }
      add(ear, tube(rim, 0.012, { tubular: 36, radial: 5 }), M.velvet);
      add(ear, tube(rim.map(p => [p[0] * 1.6, p[1], p[2]]), 0.005, { tubular: 36, radial: 4 }), M.gold);
      // tusks with gold bands and caps
      const tk = J['tusk' + (s < 0 ? 'R' : 'L')] = joint(J.head, s * 0.11, -0.2, 0.3);
      const tp = [[0, 0, 0], [s * 0.02, -0.1, 0.1], [s * 0.04, -0.14, 0.26], [s * 0.05, -0.08, 0.42]];
      add(tk, tube(tp, u => 0.036 * (1 - u * 0.72), { tubular: 18, radial: 10 }), S.tusk);
      add(tk, torus(0.036, 0.008, 6, 18), M.gold, 0, -0.01, 0.01, PI / 2 - 0.7, 0, 0);
      add(tk, torus(0.029, 0.007, 6, 18), M.gold, s * 0.03, -0.135, 0.22, PI / 2 + 0.15, 0, 0);
      add(tk, new T.ConeGeometry(0.014, 0.05, 10), M.goldPlain, s * 0.05, -0.075, 0.44, PI / 2 - 0.4, 0, 0);
      add(J.head, sphere(1, 12, 10), S.skin, s * 0.1, -0.2, 0.28, 0, 0, 0, 0.06, 0.05, 0.06);   // tusk sheath
    });
    // mukhapat: gold face plate down the forehead, jewelled, with a pendant chain onto the trunk
    add(J.head, plate(0.2, 0.3, 0.008, 0.06), M.gold, 0, 0.12, 0.395, -0.25, 0, 0);
    add(J.head, torus(0.045, 0.008, 6, 24), M.goldPlain, 0, 0.14, 0.405, -0.25, 0, 0);
    add(J.head, sphere(0.03, 12, 10), M.jewel, 0, 0.14, 0.408);
    [-1, 1].forEach(s => [[0.06, 0.24], [0.07, 0.02], [0.04, -0.05]].forEach(([x, y]) => add(J.head, sphere(0.014, 10, 8), M.jewel, s * x, y, 0.4 - (y - 0.12) * 0.25)));
    add(J.head, beads([[-0.1, 0.27, 0.36], [0, 0.31, 0.37], [0.1, 0.27, 0.36]], 0.012, 9), M.pearl);
    add(J.head, plate(0.12, 0.12, 0.008, 0.05), M.gold, 0, -0.06, 0.4, -0.05, 0, PI / 4);
    // lower lip
    add(J.head, sphere(1, 14, 10), S.skin2, 0, -0.24, 0.2, 0, 0, 0, 0.07, 0.04, 0.08);

    // ---------------------------------------------------------------- trunk (8 segments)
    J.trunk = [];
    let tp = J.trunkRoot = joint(J.head, 0, -0.14, 0.34);
    for (let i = 0; i < TR_L.length; i++) {
      const L = TR_L[i], r0 = TR_R[i], r1 = TR_R[i + 1];
      const sg = lathe([[r0, 0.01], [lerp(r0, r1, 0.5), -L * 0.5], [r1, -L - 0.005]], 18);
      displace(sg, v => { const f = 1 + 0.06 * Math.max(0, Math.sin(v.y * 140)) * (v.z > 0 ? 0.7 : 0.25); v.x *= f; v.z *= f; v.z *= 0.92; });
      add(tp, sg, S.skin);
      add(tp, sphere(r1, 14, 10), S.skin, 0, -L, 0);
      if (i === 0) { add(tp, torus(r0 * 0.98, 0.01, 6, 26), M.gold, 0, -0.04, 0, PI / 2, 0, 0); add(tp, beads([[0, -0.02, r0 + 0.01], [0, -0.09, r0 + 0.005], [0, -0.15, lerp(r0, r1, 0.9) + 0.005]], 0.014, 5), M.goldPlain); }
      if (i === 2) add(tp, torus(r0 * 0.97, 0.008, 6, 22), M.gold, 0, -0.05, 0, PI / 2, 0, 0);
      J.trunk.push(tp);
      tp = joint(tp, 0, -L, 0);
    }
    add(tp, sphere(1, 12, 8), S.skin2, 0, -0.012, 0.012, 0, 0, 0, 0.034, 0.026, 0.03);   // tip with the finger
    add(tp, new T.ConeGeometry(0.012, 0.03, 8), S.skin2, 0, -0.02, 0.03, PI / 2 + 0.8, 0, 0);

    // ---------------------------------------------------------------- ambari (howdah)
    const HW = J.howdah = joint(J.body, 0, 0.53, -0.1, 'howdah');
    add(HW, plate(0.56, 0.62, 0.05, 0.03), S.wood, 0, 0, 0, PI / 2, 0, 0);
    add(HW, sphere(1, 24, 8, 0, PI * 2, 0, PI / 2), M.velvet, 0, -0.01, 0, 0, 0, 0, 0.34, 0.08, 0.38);   // cushion seat
    const wall = (y) => rectOutline(0.56, 0.62, 0.03, 3).map(p => [p[0], y, -p[1]]);
    add(HW, tube(wall(0.025), 0.01, { closed: true, tubular: 48, radial: 5 }), M.gold);
    add(HW, tube(wall(0.2), 0.014, { closed: true, tubular: 48, radial: 6 }), M.gold);
    add(HW, tube(wall(0.115), 0.006, { closed: true, tubular: 48, radial: 5 }), M.gold);
    [[0, 0.3, 0.56, 0], [0, -0.3, 0.56, 0], [0.27, 0, 0.6, PI / 2], [-0.27, 0, 0.6, PI / 2]].forEach(([x, z, w, ry]) => {
      add(HW, new T.PlaneGeometry(w, 0.17), S.lacquer, x, 0.11, z, 0, ry, 0);
    });
    add(HW, new T.CircleGeometry(0.05, 24), M.insignia, 0, 0.11, 0.302);
    add(HW, torus(0.052, 0.006, 5, 24), M.gold, 0, 0.11, 0.303);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const x = sx * 0.265, z = sz * 0.295;
      add(HW, new T.CylinderGeometry(0.013, 0.016, POST, 8).translate(0, POST / 2, 0), M.gold, x, 0, z);
      add(HW, sphere(0.022, 10, 8), M.jewel, x, 0.22, z);
      add(HW, lathe([[0.0001, 0], [0.022, 0.015], [0.016, 0.04], [0.0001, 0.07]], 10), M.gold, x, 0.2 + 0.01, z);
    });
    // canopy: frame ring, scalloped valance, onion dome, finial
    add(HW, tube(wall(POST), 0.012, { closed: true, tubular: 48, radial: 5 }), M.gold);
    const val = new T.CylinderGeometry(0.41, 0.41, 0.08, 40, 1, true);
    displace(val, v => { if (v.y < 0) { const a = Math.atan2(v.z, v.x); v.y += 0.025 * Math.abs(Math.sin(a * 8)); } });
    add(HW, val, S.canopy, 0, POST - 0.03, 0, 0, 0, 0, 0.72, 1, 0.8);
    const dome = lathe([[0.3, 0], [0.33, 0.06], [0.31, 0.14], [0.24, 0.22], [0.13, 0.28], [0.05, 0.33], [0.02, 0.37], [0.0001, 0.39]], 32, { xScale: 0.95, zScale: 1.05 });
    add(HW, dome, S.canopy, 0, POST, 0);
    add(HW, lathe([[0.31, -0.01], [0.335, 0.0], [0.335, 0.025], [0.31, 0.035]], 32, { smooth: false, xScale: 0.95, zScale: 1.05 }), M.gold, 0, POST, 0);
    add(HW, lathe([[0.0001, 0], [0.03, 0.02], [0.035, 0.05], [0.015, 0.08], [0.022, 0.1], [0.006, 0.15], [0.0001, 0.16]], 14), M.gold, 0, POST + 0.37, 0);
    add(HW, sphere(0.016, 10, 8), M.jewel, 0, POST + 0.47, 0);
    const fringe = []; for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2; fringe.push([Math.cos(a) * 0.41 * 0.72, POST - 0.085, Math.sin(a) * 0.41 * 0.8]); }
    add(HW, beads(fringe.concat([fringe[0]]), 0.01, 20), M.goldPlain);

    // ---------------------------------------------------------------- crew
    const warrior = C.Warrior.build(M, P, { kind: 'cavalry' });
    warrior.group.position.set(0, 0.025, -0.04); HW.add(warrior.group);
    J.spear = C.Warrior.spear(M, P, 1.05, 0.35); warrior.hands.R.grip.add(J.spear);
    J.shield = C.Warrior.dhal(M, 0.12); warrior.body.add(J.shield);
    const mahout = C.Warrior.build(M, P, { kind: 'charioteer' });
    mahout.group.position.set(0, 0.5 + 0.06 - 0.5, 0.5); J.body.add(mahout.group);
    // ankusha: gilded goad with a spike and a hook
    J.ankusha = new T.Group(); mahout.hands.R.grip.add(J.ankusha);
    add(J.ankusha, new T.CylinderGeometry(0.007, 0.008, 0.42, 7).rotateX(PI / 2).translate(0, 0, 0.1), M.gold);
    add(J.ankusha, new T.ConeGeometry(0.01, 0.06, 6).rotateX(PI / 2), M.steel, 0, 0, 0.34);
    add(J.ankusha, tube([[0, 0, 0.27], [0, -0.04, 0.26], [0, -0.06, 0.22], [0, -0.045, 0.2]], u => 0.007 * (1 - u * 0.7), { tubular: 10, radial: 5 }), M.steel);
    add(J.ankusha, sphere(0.014, 10, 8), M.jewel, 0, 0, -0.11);

    const toW = v => warrior.body.worldToLocal(v.clone());
    // ---------------------------------------------------------------- pose solver
    function solve(loco, act, t) {
      const A = k => act[k] || 0;
      const amp = loco.amp || 0, ph = (loco.phase || 0) * 1.4;
      const def = A('defeat'), vic = A('victory'), hit = A('hit'), alert = A('alert'), royal = A('royal'), rear = A('rear');
      const guard = A('guard'), wind = A('windup'), strike = A('strike'), draw = A('draw'), swat = A('swat');
      const kd1 = sstep(0, 0.3, def), kd2 = sstep(0.15, 0.6, def), kd3 = sstep(0.5, 0.95, def);
      const armed = clamp(Math.max(draw, wind, guard, strike, alert * 0.6), 0, 1) * (1 - kd1);
      const ready = sstep(0.15, 1, armed) * (1 - vic) * (1 - royal);
      const g = guard * (1 - strike) * (1 - kd1), wd = wind * (1 - strike) * (1 - kd1), st = strike * (1 - kd1);
      const idle = (1 - clamp(amp * 3, 0, 1));
      const lift = clamp(Math.max(rear, wd * 0.85, vic * 0.55), 0, 1) * (1 - kd1);
      const stamp = st * Math.sin(PI * clamp(strike * 1.4, 0, 1));
      const br = Math.sin(t * 1.1);

      // legs: lateral-sequence amble; forequarters rise on the hind legs
      const OFF = { hL: 0, fL: PI / 2, hR: PI, fR: PI * 1.5 };
      const theta = 0.32 * lift - 0.06 * stamp;
      ['fR', 'fL', 'hR', 'hL'].forEach(k => {
        const fore = k[0] === 'f', p = ph + OFF[k];
        let hip = -Math.sin(p) * 0.26 * amp, knee = Math.pow(Math.max(0, Math.cos(p)), 1.3) * 0.55 * amp;
        if (k === 'hR') knee += 0.12 * idle * (0.5 + 0.5 * Math.sin(t * 0.4));     // weight shift
        if (fore) { hip = lerp(hip, k === 'fR' ? -0.7 : -0.55, lift) + theta * (1 - lift); knee = lerp(knee, k === 'fR' ? 1.25 : 1.0, lift); }
        else { hip += theta; }
        // defeat: front knees buckle first, then the hind legs fold
        if (fore) { hip = lerp(hip, -theta, kd2); knee = lerp(knee, 1.62, kd2); }
        else { hip = lerp(hip, -0.6, kd3); knee = lerp(knee, 1.62, kd3); }
        J[k].rotation.set(hip, 0, 0); J[k + 'k'].rotation.set(knee, 0, 0);
        J[k + 'f'].rotation.set(-(hip + knee) * (fore ? 1 - kd2 : 1 - kd3) + (fore ? 0.1 * kd2 : 0), 0, 0);
      });
      const sag = 0.17 * kd2 + 0.2 * kd3;
      const pitch = -theta + 0.33 * kd2 * (1 - kd3) + 0.02 * kd3;
      J.body.rotation.set(pitch, 0, Math.sin(ph) * 0.025 * amp + 0.1 * kd3 + Math.sin(t * 0.4) * 0.008 * idle);
      J.body.position.set(0, BY + LEG_Z * Math.sin(theta) - sag + Math.abs(Math.sin(ph * 2)) * 0.012 * amp + br * 0.003, 0);
      barrel.scale.set(1 + br * 0.006, 1 + br * 0.006, 1);

      // head, ears, trunk, tail
      const raise = clamp(Math.max(royal, vic, alert * 0.6, wd * 0.8), 0, 1) * (1 - kd1);
      J.head.rotation.set(Math.sin(ph * 2) * 0.03 * amp + Math.sin(t * 0.7) * 0.03 * idle - 0.25 * raise + 0.25 * g + 0.3 * stamp - 0.25 * hit + 0.3 * kd2,
        Math.sin(t * 0.37) * 0.12 * idle * (1 - ready) + (swat > 0 && swat < 1 ? (0.5 - swat) * 0.6 : 0), 0);
      const fan = 0.25 + 0.2 * Math.sin(t * 2.2) * idle + 0.35 * Math.max(alert, g, wd) + 0.2 * vic - 0.3 * hit - 0.25 * kd2;
      [J.earR, J.earL].forEach((e, i) => { const s = i ? 1 : -1; e.rotation.set(0.05 * Math.sin(t * 2.2 + i), -s * fan, s * 0.06 * kd2); });
      const sweep = swat > 0 && swat < 1 ? lerp(1.1, -1.1, swat) : 0;
      J.trunkRoot.rotation.set(-0.2, 0, sweep * 0.5);
      J.trunk.forEach((sg, i) => {
        const u = i / (J.trunk.length - 1);
        const sway = Math.sin(t * 1.2 + i * 0.6) * (0.05 + 0.04 * amp) * (1 - kd2) + Math.sin(ph + i * 0.5) * 0.06 * amp;
        const curl = -0.04 - 0.12 * Math.pow(u, 2) * (0.6 + 0.4 * Math.sin(t * 0.5)) * idle;
        const up = -(0.26 + 0.36 * u) * raise;                       // trumpet salute: trunk lifts and curls back
        const coil = -(0.25 * u) * g + 0.12 * stamp;                 // guarded: curled up between the tusks
        const limp = (0.1 + 0.15 * u) * kd2 * (1 - kd3 * 0.5);
        sg.rotation.set(curl + up + coil + limp + 0.05 * hit, sway * 0.3, sway + sweep * 0.08);
      });
      J.tail.rotation.set(0.12 + 0.2 * hit + Math.sin(t * 1.1) * 0.08, 0, Math.sin(t * 1.3) * 0.25 * (1 - kd3));
      G.updateMatrixWorld(true);

      // mahout astride the neck, goad raised for the charge
      const mn = mahout.zeroAng();
      mn.hipR = [-1.25, 0, -0.75]; mn.hipL = [-1.25, 0, 0.75]; mn.kneeR = [1.45, 0, 0]; mn.kneeL = [1.45, 0, 0]; mn.ankR = [-0.3, 0, 0]; mn.ankL = [-0.3, 0, 0];
      mn.spine = [0.1 + 0.2 * stamp + 0.35 * theta - 0.15 * hit + 0.5 * kd2, 0, 0]; mn.chest = [-0.03 + br * 0.01, 0, 0];
      mn.head = [-0.08 + 0.3 * kd2, Math.sin(t * 0.29 + 1) * 0.2 * idle * (1 - kd1), 0];
      mahout.setBody(mn, [0, 0.5, 0]);
      const MR = { p: V3(-0.14, 0.66, 0.16), f: V3(0, 0.3, 1), d: V3(0.3, -0.8, 0.2), c: 0.92, pole: V3(-0.3, -0.1, -0.35) };
      tgt(MR, V3(-0.12, 0.9, 0.08), V3(0, 0.2, 1), V3(0.6, 0.6, 0), 0.92, Math.max(wd, raise * 0.6));
      tgt(MR, V3(-0.08, 0.6, 0.28), V3(0, -0.3, 1), V3(0.5, -0.6, 0), 0.92, stamp);
      tgt(MR, V3(-0.12, 0.48, 0.22), V3(0, 0, 1), V3(0, -1, 0.2), 0.5, kd2);
      mahout.arm('R', MR);
      mahout.arm('L', { p: V3(0.1, 0.56, 0.2 + 0.02 * kd2), f: V3(0, 1, 0.2), d: V3(-0.2, -0.6, 1), c: 0.95 });

      // spearman in the howdah
      const an = warrior.zeroAng();
      an.hipR = [0, 0, -0.08]; an.hipL = [0, 0, 0.08]; an.ankR = [0, 0, 0.08]; an.ankL = [0, 0, -0.08];
      an.spine = [-0.25 * theta + 0.1 * st, -0.12 * ready, 0]; an.chest = [-0.03 + br * 0.01, 0.3 * g - 0.45 * wd + 0.3 * st, 0];
      an.head = [-0.03, Math.sin(t * 0.31) * 0.25 * (1 - ready) * (1 - alert) + 0.4 * wd - 0.3 * st + 0.4 * Math.sin(t * 0.9) * alert, 0];
      const mixA = (k, v, s) => { const a = an[k]; for (let i = 0; i < 3; i++) a[i] = lerp(a[i], v[i], s); };
      mixA('hipR', [-0.08, 0, 0.02], kd2); mixA('kneeR', [1.62, 0, 0], kd2); mixA('ankR', [0.6, 0, 0], kd2);
      mixA('hipL', [-1.45, 0, -0.05], kd2); mixA('kneeL', [1.42, 0, 0], kd2); mixA('ankL', [0.03, 0, 0], kd2);
      mixA('spine', [0.3, 0, 0.05], kd2); mixA('head', [0.4, 0, 0], kd2);
      warrior.setBody(an, [0, lerp(0.5, 0.275, kd2), 0]);
      const WRt = { p: V3(-0.185, 0.5, 0.07), f: V3(0, 1, 0.02), d: V3(0, -0.15, 1), c: 0.92, pole: V3(-0.3, -0.1, -0.35) };
      tgt(WRt, V3(-0.12, 0.62, 0.1), V3(0, 1, 0.06), V3(0.35, 0, 1), 0.92, royal);
      tgt(WRt, V3(-0.14, 0.66, 0.15), V3(0, 0.22, 1), V3(0.6, -0.8, 0), 0.92, ready);
      tgt(WRt, V3(-0.2, 0.94, -0.15), V3(0, -0.05, 1), V3(1, 0.1, 0), 0.92, wd);
      tgt(WRt, V3(-0.04, 0.8, 0.34), V3(0, -0.15, 1), V3(1, -0.2, 0), 0.92, st);
      tgt(WRt, V3(-0.15, 1.08, 0.05), V3(0, 1, 0.12), V3(0, 0.1, 1), 0.92, vic);
      tgt(WRt, V3(-0.03, 0.33, 0.21), V3(0.3, 0, 1), V3(0, -1, 0.4), 0.5, kd2);
      warrior.arm('R', WRt);
      const WL = { p: V3(0.17, 0.62, 0.16), f: V3(0, 1, 0), d: V3(-0.3, 0, 1), c: 0.9 }, n = V3(0.6, 0.05, 1);
      tgt(WL, V3(0.05, 0.72, 0.21), V3(0, 1, 0), V3(-1, 0, 0.3), 0.9, Math.max(g, hit)); n.lerp(V3(0.1, 0.15, 1), Math.max(g, hit));
      tgt(WL, V3(0.24, 0.72, 0.05), V3(0, 0, 1), V3(0.3, 1, 0), 0.9, vic); n.lerp(V3(1, 0.2, 0.3), vic);
      tgt(WL, V3(0.22, 0.25, 0.1), V3(0, 0, 1), V3(0, -1, 0.2), 0.9, kd2); n.lerp(V3(1, 0.1, 0.4), kd2);
      warrior.arm('L', WL);
      orient(J.shield, toW(wp(warrior.hands.L.grip)).addScaledVector(n.normalize(), 0.012), n, UPV);
    }
    solve({ amp: 0, phase: 0 }, {}, 0);

    const k = GS, az = ZSHIFT;
    const views = {
      face: [[0.34, 0.05, 0.42], [0, (BY + 0.53 + 0.5) * k * 1.02, (0.6 + az) * k], 26],
      armour: [[0.6, 0.15, 0.5], [0, (BY + 0.8) * k, (-0.1 + az) * k], 32],
      sword: [[0.55, 0.0, 0.55], [0, (BY + 0.05) * k, (1.0 + az) * k], 30],
      hands: [[0.45, 0.05, 0.35], [LEG_X * k, 0.3 * k, (LEG_Z + az) * k], 30]
    };
    const labels = { royal: 'Trunk raised in salute', walk: 'Amble', draw: 'Spearman ready', guard: 'Tusks lowered', attack: 'Rear and stamp',
      block: 'Brace', defeat: 'Defeat: kneels and falls' };
    return { group: G, solve, ownsBody: true, height: (BY + 0.53 + POST + 0.48) * GS, frame: 1.12, joints: J, palette: P, views, labels };
  }

  root.Characters = root.Characters || {};
  root.Characters.Gaja = { build, PALETTES };
})(window);
