// ===== Maharaja (King) =====
// Rajput-inspired warrior king. Real-world proportions (1 unit = 1.8 m, ~7.5 heads tall).
// Construction: sculpted head (displaced skull with brow ridge, cheekbones, eye sockets, jaw), eyes with lids,
// groomed beard and curled moustache with greying strands; royal pagri with gold mukut band, sarpech and
// heron-feather kalgi; lamellar cuirass with char-aina plates bearing the army emblem; three-tier pauldrons,
// vambraces, knee cops and greaves; brocade jama with zari hem, kamarband, patka and katar; talwar with
// disc pommel and knuckle guard in a velvet scabbard; jointed hands with fingers; brocade cape.
// Animation: FK legs/torso + two-bone IK arms driven by the shared action channels.
//   idle breathing, royal stance (act.royal), stately walk, turning (via loco), sword draw (act.draw / armed),
//   defensive stance (guard), attack (windup -> strike), block + impact (guard + hit), check warning (alert),
//   checkmate defeat (defeat: kneels and lays down his sword), victory.
(function (root) {
  'use strict';
  const T = root.THREE, K = root.CharacterKit;
  const { lathe, tube, displace, gauss, plate, rectOutline, beads, add, joint, ik2, aim, V3, sphere, torus } = K;
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;

  // two royal houses: same body, different heraldry and colours
  const PALETTES = {
    white: { emblem: 'sun', skin: 0xa36a44, hair: 0x2a1c12, grey: 0.22, fabric: 0x8a1320, fabric2: 0xcf8a20, zari: 0xe4b44c, trousers: 0xeadfc8,
      turban: 0xf1e8d6, turban2: 0x9a1824, armour: 0xc9a456, gold: 0xe8bd55, bronze: 0xa8743a, steel: 0xd8dce1, leather: 0x5a3418,
      velvet: 0x6a0f18, jewel: 0xc2102e, feather: 0xf6f2e8, featherTip: 0x2a1a10, emblemFg: 0xf4c850, emblemBg: 0x7a1018, house: 'Suryavanshi' },
    black: { emblem: 'moon', skin: 0x97623e, hair: 0x201710, grey: 0.22, fabric: 0x1a1e48, fabric2: 0x5c1022, zari: 0xbcc5ce, trousers: 0x2b2531,
      turban: 0x222a5c, turban2: 0x5c1022, armour: 0x3d4048, gold: 0xb09050, bronze: 0x6e5030, steel: 0xa2a9b2, leather: 0x2a1a10,
      velvet: 0x14163a, jewel: 0x2b6ad6, feather: 0x183838, featherTip: 0x40b0b0, emblemFg: 0xdde2e8, emblemBg: 0x141834, house: 'Chandravanshi' }
  };

  function withRepeat(mat, rx, ry) {
    const m = mat.clone();
    ['map', 'bumpMap', 'roughnessMap'].forEach(k => { if (m[k]) { m[k] = m[k].clone(); m[k].needsUpdate = true; m[k].repeat.set(rx, ry); } });
    return m;
  }

  // ---------------------------------------------------------------- talwar
  const BLADE_L = 0.42, BLADE_Z0 = 0.045;
  const bladeCurve = u => 0.026 * u * u;                  // spine-side sweep
  const bladeW = u => 0.017 * (1 - 0.3 * u) * (u > 0.86 ? Math.sqrt(Math.max(0, (1 - u) / 0.14)) : 1);
  function hilt(M) {
    const g = new T.Group();
    const grip = lathe([[0.006, -0.034], [0.0086, -0.014], [0.0092, 0], [0.0086, 0.014], [0.006, 0.034]], 16); grip.rotateX(PI / 2);
    add(g, grip, M.gold);
    add(g, tube([[0, -0.034, 0.036], [0, -0.012, 0.041], [0, 0.012, 0.041], [0, 0.034, 0.036]], 0.0055, { binormal: [1, 0, 0], tubular: 12, radial: 8 }), M.gold);
    add(g, sphere(0.0072, 10, 8), M.gold, 0, -0.035, 0.035); add(g, sphere(0.0072, 10, 8), M.gold, 0, 0.035, 0.035);
    add(g, plate(0.02, 0.022, 0.006, 0.006, 0.001), M.gold, 0, 0, 0.052, 0, PI / 2, 0);                   // langet
    const pom = lathe([[0.0055, 0], [0.019, 0.004], [0.021, 0.008], [0.009, 0.011], [0.004, 0.018], [0.0001, 0.022]], 20); pom.rotateX(-PI / 2);
    add(g, pom, M.gold, 0, 0, -0.035);
    add(g, tube([[0, -0.034, 0.038], [0, -0.05, 0.015], [0, -0.042, -0.02], [0, -0.016, -0.036]], 0.0032, { binormal: [1, 0, 0], tubular: 16, radial: 6 }), M.gold);   // knuckle guard
    add(g, sphere(0.004, 8, 6), M.jewel, 0.0085, 0, 0); add(g, sphere(0.004, 8, 6), M.jewel, -0.0085, 0, 0);
    return g;
  }
  function blade(M) {
    const s = new T.Shape(), n = 22;
    for (let i = 0; i <= n; i++) { const u = i / n; s[i ? 'lineTo' : 'moveTo'](u * BLADE_L, bladeCurve(u) - bladeW(u) / 2); }
    for (let i = n; i >= 0; i--) { const u = i / n; s.lineTo(u * BLADE_L, bladeCurve(u) + bladeW(u) / 2); }
    const g = new T.ExtrudeGeometry(s, { depth: 0.0024, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0012, bevelSegments: 1, curveSegments: 4 });
    g.translate(0, 0, -0.0012); g.rotateY(-PI / 2); g.translate(0, 0, BLADE_Z0);
    const m = new T.Mesh(g, M.steel); m.castShadow = true; return m;
  }
  function scabbard(M) {
    const g = new T.Group(), pts = [];
    for (let i = 0; i <= 12; i++) { const u = i / 12; pts.push([0, bladeCurve(u), BLADE_Z0 - 0.004 + u * (BLADE_L + 0.012)]); }
    add(g, tube(pts, u => bladeW(Math.min(u, 0.97)) / 2 + 0.0045, { binormal: [1, 0, 0], flat: 0.34, tubular: 30, radial: 12 }), M.velvet);
    [0.03, 0.15, 0.3].forEach((u, i) => { const z = BLADE_Z0 + u * BLADE_L, w = bladeW(u) / 2 + 0.006;
      add(g, tube([[0, bladeCurve(u) - w, z], [0.0035, bladeCurve(u), z], [0, bladeCurve(u) + w, z], [-0.0035, bladeCurve(u), z]], 0.0022, { closed: true, tubular: 16, radial: 6 }), M.gold); });
    const chape = []; for (let i = 0; i <= 6; i++) { const u = 0.86 + i / 6 * 0.14; chape.push([0, bladeCurve(u), BLADE_Z0 + u * BLADE_L + 0.006]); }
    add(g, tube(chape, u => 0.0068 * (1 - u * 0.6), { binormal: [1, 0, 0], flat: 0.5, tubular: 10, radial: 10 }), M.gold);
    return g;
  }

  // ---------------------------------------------------------------- hand with fingers
  function makeHand(parent, s, M, forearm, size) {
    const h = joint(parent, 0, -(forearm || 0.155), 0), fingers = [], thumb = [];
    if (size) h.scale.setScalar(size);
    add(h, sphere(1, 16, 12), M.skin, 0, -0.03, 0, 0, 0, 0, 0.0085, 0.029, 0.022);
    add(h, sphere(1, 12, 8), M.skin, 0, -0.008, 0, 0, 0, 0, 0.012, 0.012, 0.017);   // wrist
    const zs = [0.0155, 0.0052, -0.0052, -0.0152], ls = [1, 1.08, 1.0, 0.82];
    zs.forEach((z, i) => {
      const L = [0.021, 0.014, 0.012].map(l => l * ls[i]), r = [0.0047, 0.0043, 0.0039].map(x => x * (i === 3 ? 0.9 : 1));
      const f0 = joint(h, -s * 0.0005, -0.054, z), segs = [f0];
      let cur = f0;
      for (let k = 0; k < 3; k++) {
        add(cur, sphere(r[k] * 1.02, 8, 6), M.skin);
        add(cur, new T.CylinderGeometry(r[k] * 0.95, r[k], L[k], 8).translate(0, -L[k] / 2, 0), M.skin);
        if (k < 2) { cur = joint(cur, 0, -L[k], 0); segs.push(cur); }
        else add(cur, sphere(r[k] * 0.95, 8, 6), M.skin, 0, -L[k], 0);
      }
      if (i === 0 || i === 2) add(f0, torus(r[0] * 1.15, 0.0014, 5, 12), M.goldPlain, 0, -0.008, 0, PI / 2, 0, 0);
      fingers.push(segs);
    });
    const t0 = joint(h, -s * 0.006, -0.014, 0.019); t0.rotation.set(-0.7, 0, -s * 0.6);
    add(t0, sphere(0.0062, 8, 6), M.skin);
    add(t0, new T.CylinderGeometry(0.0054, 0.0062, 0.02, 8).translate(0, -0.01, 0), M.skin);
    const t1 = joint(t0, 0, -0.02, 0);
    add(t1, new T.CylinderGeometry(0.0047, 0.0054, 0.017, 8).translate(0, -0.0085, 0), M.skin);
    add(t1, sphere(0.0047, 8, 6), M.skin, 0, -0.017, 0);
    thumb.push(t0, t1);
    const grip = joint(h, -s * 0.017, -0.063, 0.0);
    return { hand: h, fingers, thumb, grip, s,
      curl(c) {
        fingers.forEach((segs, i) => { const k = c * (1 + i * 0.05); segs[0].rotation.z = -s * k * 1.05; segs[1].rotation.z = -s * k * 1.35; segs[2].rotation.z = -s * k * 1.0; });
        t1.rotation.z = -s * c * 0.8; t0.rotation.x = -0.7 - c * 0.2;
      } };
  }

  // ---------------------------------------------------------------- build
  function build(side) {
    const P = PALETTES[side] || PALETTES.white, M = K.materials(P);
    const S = { skirt: withRepeat(M.fabricBorder, 4, 1), sleeve: withRepeat(M.fabric, 2, 1.4), cape: withRepeat(M.fabricBorder, 2, 1.2),
      lam: withRepeat(M.lamellar, 3, 2), lamSkirt: withRepeat(M.lamellar, 3, 0.7), shoe: K.std({ color: 0xffffff, map: K.Tex.brocade(P.velvet, P.zari, 21, false), roughness: 0.7, metalness: 0.05 }) };
    const G = new T.Group(); G.name = 'Maharaja-' + side;
    const body = joint(G, 0, 0, 0, 'body'), J = {};
    J.pelvis = joint(body, 0, 0.5, 0, 'pelvis');
    const zs = 0.86;

    // --- lower garment, armour skirt, belt, sash, katar ---
    const skirtG = lathe([[0.14, -0.215], [0.133, -0.18], [0.118, -0.11], [0.1, -0.03], [0.09, 0.04], [0.084, 0.075]], 48, { zScale: zs });
    displace(skirtG, v => { const a = Math.atan2(v.z, v.x), k = sstep(0.05, -0.2, v.y); const f = 1 + 0.03 * Math.sin(a * 26) * k; v.x *= f; v.z *= f; });
    add(J.pelvis, skirtG, S.skirt);
    add(J.pelvis, lathe([[0.094, 0.06], [0.1, 0.0], [0.112, -0.06], [0.124, -0.1]], 48, { zScale: zs }), S.lamSkirt);
    add(J.pelvis, tube(ellipse(0.124, 0.124 * zs, -0.1, 40), 0.0032, { closed: true, tubular: 60, radial: 6 }), M.gold);
    add(J.pelvis, lathe([[0.093, 0.09], [0.097, 0.078], [0.097, 0.056], [0.093, 0.046]], 48, { zScale: zs, smooth: false }), M.gold);
    add(J.pelvis, lathe([[0.091, 0.104], [0.095, 0.097], [0.095, 0.09]], 48, { zScale: zs, smooth: false }), M.fabric2);
    add(J.pelvis, plate(0.05, 0.036, 0.006, 0.012), [M.gold, M.goldPlain], 0, 0.067, 0.097 * zs + 0.004);
    add(J.pelvis, sphere(0.0085, 14, 10), M.jewel, 0, 0.067, 0.097 * zs + 0.009, 0, 0, 0, 1, 1, 0.55);
    add(J.pelvis, beads(circle(0.014, 0.067, 0.097 * zs + 0.008, 14), 0.0022, 14), M.pearl);
    const patka = new T.Mesh(new T.PlaneGeometry(0.056, 0.2, 2, 12).translate(0, -0.1, 0), withRepeat(M.fabricBorder, 0.6, 0.9));
    patka.position.set(-0.034, 0.05, 0.084); patka.rotation.x = 0.13; patka.castShadow = true; patka.userData.dynamic = true; J.pelvis.add(patka);
    const patkaBase = Float32Array.from(patka.geometry.attributes.position.array);
    const katar = joint(J.pelvis, 0.045, 0.07, 0.083); katar.rotation.set(0.1, 0, -0.35);
    add(katar, plate(0.028, 0.1, 0.008, 0.01), M.velvet, 0, -0.045, 0); add(katar, new T.ConeGeometry(0.012, 0.03, 4), M.gold, 0, -0.1, 0, PI, PI / 4, 0, 1, 1, 0.4);
    add(katar, new T.BoxGeometry(0.004, 0.05, 0.006), M.gold, -0.013, 0.025, 0); add(katar, new T.BoxGeometry(0.004, 0.05, 0.006), M.gold, 0.013, 0.025, 0);
    add(katar, new T.CylinderGeometry(0.0035, 0.0035, 0.026, 6), M.gold, 0, 0.03, 0, 0, 0, PI / 2); add(katar, new T.CylinderGeometry(0.0035, 0.0035, 0.026, 6), M.gold, 0, 0.04, 0, 0, 0, PI / 2);

    // --- scabbard + sheathed hilt on the left hip ---
    const scabTilt = joint(J.pelvis, 0.09, 0.058, 0.035); scabTilt.rotation.z = 0.16;
    J.scab = joint(scabTilt, 0, 0, 0); J.scab.rotation.x = PI / 2 + 0.42;
    J.scab.add(scabbard(M));
    J.sheathHilt = hilt(M); J.scab.add(J.sheathHilt);
    add(J.pelvis, tube([[0.06, 0.075, 0.07], [0.09, 0.062, 0.05], [0.096, 0.05, 0.03]], 0.003, { tubular: 8, radial: 5, flat: 0.4 }), M.leather);

    // --- legs ---
    [-1, 1].forEach(s => {
      const key = s < 0 ? 'R' : 'L';
      const hip = J['hip' + key] = joint(J.pelvis, s * 0.055, -0.02, 0);
      add(hip, lathe([[0.05, 0.02], [0.053, -0.03], [0.048, -0.1], [0.04, -0.17], [0.035, -0.225]], 22), M.trousers);
      const knee = J['knee' + key] = joint(hip, 0, -0.225, 0);
      const cop = sphere(0.033, 18, 10, 0, PI * 2, 0, 1.25); cop.rotateX(PI / 2);
      add(knee, cop, M.armour, 0, 0.004, 0.014, 0, 0, 0, 1, 0.95, 0.75);
      add(knee, torus(0.031, 0.0022, 6, 24), M.gold, 0, 0.004, 0.022, 0, 0, 0, 1, 0.95, 1);
      const grv = lathe([[0.037, -0.015], [0.04, -0.05], [0.036, -0.1], [0.029, -0.16], [0.027, -0.198]], 28);
      displace(grv, v => { if (v.z > 0) v.z += 0.004 * Math.exp(-((v.x / 0.012) ** 2)); });
      add(knee, grv, M.armour);
      add(knee, torus(0.0375, 0.0024, 6, 28), M.gold, 0, -0.017, 0, PI / 2, 0, 0);
      add(knee, torus(0.0275, 0.0022, 6, 28), M.gold, 0, -0.197, 0, PI / 2, 0, 0);
      add(knee, plate(0.022, 0.05, 0.003, 0.006), M.gold, 0, -0.075, 0.039, -0.05, 0, 0);
      add(knee, lathe([[0.027, -0.195], [0.03, -0.205], [0.028, -0.212]], 20), M.trousers);
      const ank = J['ank' + key] = joint(knee, 0, -0.21, 0);
      const fs = new T.Shape();
      fs.moveTo(-0.035, -0.045); fs.lineTo(0.1, -0.045); fs.quadraticCurveTo(0.125, -0.045, 0.13, -0.03); fs.quadraticCurveTo(0.142, -0.016, 0.134, -0.006);
      fs.lineTo(0.12, -0.02); fs.quadraticCurveTo(0.07, -0.02, 0.02, 0.0); fs.lineTo(-0.025, 0.004); fs.quadraticCurveTo(-0.048, -0.01, -0.035, -0.045);
      const fg = new T.ExtrudeGeometry(fs, { depth: 0.046, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 5 });
      fg.translate(0, 0, -0.023); fg.rotateY(-PI / 2);
      displace(fg, v => { v.x *= 1 - 0.5 * clamp((v.z - 0.04) / 0.09, 0, 1); });
      add(ank, fg, S.shoe);
    });

    // --- torso ---
    J.spine = joint(J.pelvis, 0, 0.07, 0, 'spine');
    J.chest = joint(J.spine, 0, 0.1, 0, 'chest');
    const cuir = lathe([[0.09, -0.135], [0.094, -0.09], [0.1, -0.03], [0.108, 0.04], [0.112, 0.09], [0.104, 0.128], [0.082, 0.152], [0.05, 0.166]], 56, { zScale: 0.74 });
    displace(cuir, v => { const ax = Math.abs(v.x); v.z += Math.sign(v.z) * 0.006 * gauss(ax, v.y, 0.05, 0.065, 0.04, 0.04); });
    add(J.chest, cuir, S.lam);
    add(J.chest, tube(ellipse(0.091, 0.091 * 0.74, -0.135, 40), 0.0035, { closed: true, tubular: 60, radial: 6 }), M.gold);
    // char-aina: front and back mirror plates with the house emblem, side plates
    const fp = joint(J.chest, 0, 0.03, 0.089); fp.rotation.x = -0.07;
    add(fp, plate(0.1, 0.115, 0.005, 0.014), [M.insignia, M.gold]);
    add(fp, tube(rectOutline(0.104, 0.119, 0.016, 4), 0.0034, { closed: true, tubular: 64, radial: 6 }), M.gold);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => add(fp, sphere(0.0045, 8, 6), M.jewel, a * 0.044, b * 0.051, 0.004));
    const bp = joint(J.chest, 0, 0.03, -0.088); bp.rotation.set(0.05, PI, 0);
    add(bp, plate(0.1, 0.115, 0.005, 0.014), [M.insignia, M.gold]);
    add(bp, tube(rectOutline(0.104, 0.119, 0.016, 4), 0.0034, { closed: true, tubular: 64, radial: 6 }), M.gold);
    [-1, 1].forEach(s => { const sp = joint(J.chest, s * 0.106, -0.01, 0); sp.rotation.y = s * PI / 2; add(sp, plate(0.06, 0.09, 0.004, 0.01), M.gold); });
    add(J.chest, lathe([[0.074, 0.128], [0.066, 0.145], [0.052, 0.16], [0.046, 0.172]], 40, { zScale: 0.8 }), M.gold);
    add(J.chest, beads(ellipse(0.068, 0.068 * 0.8, 0.14, 24).slice(0, 25), 0.003, 24), M.jewel);
    // necklaces: pearl strands and a pendant
    add(J.chest, beads([[-0.058, 0.152, 0.042], [-0.035, 0.12, 0.08], [0, 0.104, 0.091], [0.035, 0.12, 0.08], [0.058, 0.152, 0.042]], 0.0032, 30), M.pearl);
    add(J.chest, beads([[-0.062, 0.148, 0.04], [-0.04, 0.105, 0.085], [0, 0.088, 0.096], [0.04, 0.105, 0.085], [0.062, 0.148, 0.04]], 0.0026, 34), M.goldPlain);
    add(J.chest, sphere(0.009, 14, 10), M.jewel, 0, 0.078, 0.098, 0, 0, 0, 1, 1.3, 0.6);
    add(J.chest, torus(0.0105, 0.002, 6, 20), M.goldPlain, 0, 0.078, 0.098, 0, 0, 0, 1, 1.3, 1);

    // --- cape (animated cloth) ---
    J.cape = joint(J.chest, 0, 0.142, -0.07);
    const capeG = new T.PlaneGeometry(0.27, 0.62, 10, 18).translate(0, -0.31, 0);
    const cp = capeG.attributes.position;
    for (let i = 0; i < cp.count; i++) { const x = cp.getX(i), y = cp.getY(i), s = -y / 0.62; cp.setX(i, x * (1 + 0.3 * s)); cp.setZ(i, 0.045 * (x / 0.135) ** 2 - 0.012 * s); }
    const cape = new T.Mesh(capeG, S.cape); cape.castShadow = true; cape.userData.dynamic = true; J.cape.add(cape);
    const capeBase = Float32Array.from(cp.array);
    [-1, 1].forEach(s => { add(J.chest, new T.CylinderGeometry(0.011, 0.011, 0.004, 16), M.gold, s * 0.085, 0.146, -0.03, PI / 2, 0, 0); add(J.chest, sphere(0.0045, 8, 6), M.jewel, s * 0.085, 0.146, -0.027); });

    // --- arms ---
    const hands = {};
    [-1, 1].forEach(s => {
      const key = s < 0 ? 'R' : 'L';
      const sh = J['sh' + key] = joint(J.chest, s * 0.118, 0.135, -0.005);
      add(sh, lathe([[0.036, 0.012], [0.039, -0.02], [0.036, -0.08], [0.031, -0.14], [0.028, -0.185]], 24), S.sleeve);
      add(sh, lathe([[0.037, -0.055], [0.0405, -0.062], [0.0405, -0.076], [0.037, -0.083]], 24, { smooth: false }), M.gold);
      add(sh, sphere(0.006, 10, 8), M.jewel, s * 0.039, -0.069, 0.006);
      const pa = joint(sh, s * 0.006, 0.006, 0); pa.rotation.z = s * 0.38;
      [[0.052, 0.014, 0, 1.25], [0.056, -0.008, 0.85, 0.5], [0.059, -0.03, 0.95, 0.48]].forEach(([r, y, t0, tl], k) => {
        const g = sphere(r, 28, 10, 0, PI * 2, t0, tl);
        add(pa, g, k ? M.armour : M.gold, 0, y, 0, 0, 0, 0, 1, 0.78, 0.95);
        const te = t0 + tl, rr = r * Math.sin(te), yy = y + r * Math.cos(te) * 0.78;
        add(pa, torus(rr, 0.0024, 6, 32), M.gold, 0, yy, 0, PI / 2, 0, 0, 1, 0.95, 1);
        if (k === 2) add(pa, beads(ellipse(rr, rr * 0.95, yy + 0.002, 18).slice(0, 19), 0.0022, 18), M.goldPlain);
      });
      add(pa, sphere(0.009, 12, 8), M.jewel, 0, 0.056, 0);
      const el = J['el' + key] = joint(sh, 0, -0.185, 0);
      const ec = sphere(0.03, 16, 8, 0, PI * 2, 0, 1.3); ec.rotateX(-PI / 2);
      add(el, ec, M.armour, 0, 0, -0.012, 0, 0, 0, 1, 1, 0.8);
      add(el, lathe([[0.031, -0.01], [0.033, -0.035], [0.03, -0.08], [0.025, -0.13], [0.0235, -0.15]], 24), M.armour);
      add(el, torus(0.0322, 0.0022, 6, 24), M.gold, 0, -0.016, 0, PI / 2, 0, 0);
      add(el, torus(0.0238, 0.0022, 6, 24), M.gold, 0, -0.149, 0, PI / 2, 0, 0);
      add(el, plate(0.016, 0.095, 0.003, 0.006), M.gold, s * 0.03, -0.08, 0, 0, s * PI / 2, 0);
      hands[key] = makeHand(el, s, M);
    });
    J.swordHand = new T.Group(); J.swordHand.add(hilt(M)); J.swordHand.add(blade(M)); hands.R.grip.add(J.swordHand); J.swordHand.visible = false;
    J.dropped = new T.Group(); J.dropped.add(hilt(M)); J.dropped.add(blade(M)); J.dropped.position.set(-0.24, 0.02, 0.3); J.dropped.rotation.set(0, PI / 2 + 0.25, PI / 2);   // lying flat before him
    J.dropped.visible = false; body.add(J.dropped);

    // --- neck and head ---
    J.neck = joint(J.chest, 0, 0.165, -0.004, 'neck');
    const neckG = lathe([[0.037, -0.012], [0.034, 0.016], [0.034, 0.042]], 24, { zScale: 0.95 });
    displace(neckG, v => { if (v.z > 0) v.z += 0.003 * gauss(v.x, v.y, 0, 0.02, 0.008, 0.01); });
    add(J.neck, neckG, M.skin);
    J.head = joint(J.neck, 0, 0.038, 0.006, 'head');
    buildHead(J, M, P);

    const height = 1.16;
    let blink = 0, nextBlink = 2;
    const tmp = { a: V3(0, 0, 0), b: V3(0, 0, 0), c: V3(0, 0, 0) };

    // ---------------------------------------------------------------- pose solver
    function solve(loco, act, t) {
      const amp = loco.amp || 0, ph = loco.phase || 0, sn = Math.sin(ph), cs = Math.cos(ph);
      const A = k => act[k] || 0;
      const def = A('defeat'), vic = A('victory'), hit = A('hit'), alert = A('alert'), royal = A('royal');
      const kd1 = sstep(0, 0.3, def), kd2 = sstep(0.25, 0.65, def), kd3 = sstep(0.65, 1, def);
      const armed = clamp(Math.max(A('draw'), A('windup'), A('guard'), A('strike'), vic, royal, kd1 * (1 - kd3)), 0, 1);
      const reach = Math.sin(PI * clamp(armed / 0.45, 0, 1)) * (armed < 0.45 ? 1 : 0) + clamp(alert * 0.85, 0, 1) * (1 - armed);
      const ready = sstep(0.45, 1, armed) * (1 - kd2);
      const guard = A('guard'), wind = A('windup'), strike = A('strike');
      const block = Math.min(guard, hit * 2.5);
      const br = Math.sin(t * 1.55), sway = Math.sin(t * 0.37);

      // torso / legs (FK angles)
      const ang = { pelvis: [0, sn * 0.07 * amp, cs * 0.025 * amp + sway * 0.012], spine: [-0.02 + 0.03 * amp, 0, 0], chest: [-0.05 + br * 0.012, -sn * 0.06 * amp, 0],
        neck: [0.02, 0, 0], head: [-0.04 + Math.sin(t * 0.5) * 0.015, Math.sin(t * 0.23) * 0.08 + Math.sin(t * 0.71) * 0.02, 0],
        hipR: [-sn * 0.42 * amp - 0.04 * amp, 0, -sway * 0.01], hipL: [sn * 0.42 * amp - 0.04 * amp, 0, -sway * 0.01],
        kneeR: [Math.max(0, cs) * 0.75 * amp + 0.06 * amp, 0, 0], kneeL: [Math.max(0, -cs) * 0.75 * amp + 0.06 * amp, 0, 0], ankR: [0, 0, 0], ankL: [0, 0, 0] };
      let drop = -(Math.abs(cs) - 0.5) * 0.012 * amp, px = sway * 0.004;
      const mix = (key, v, w) => { const a = ang[key]; for (let i = 0; i < 3; i++) a[i] = lerp(a[i], v[i], w); };
      const addA = (key, v, w) => { const a = ang[key]; for (let i = 0; i < 3; i++) a[i] += v[i] * w; };
      // royal stance: chest out, chin high, feet planted
      addA('chest', [-0.06, 0, 0], royal); addA('head', [-0.06, -ang.head[1], 0], royal);
      // check warning: rises, head snaps up and round towards the threat
      addA('chest', [-0.08, 0.12, 0], alert); addA('head', [-0.1, 0.35, 0], alert); addA('spine', [-0.03, 0, 0], alert);
      // defensive stance: knees bent, weight forward
      const gw = Math.max(guard, wind * 0.6) * (1 - kd2);
      addA('hipR', [-0.3, 0, 0], gw); addA('hipL', [-0.42, 0, 0], gw); addA('kneeR', [0.5, 0, 0], gw); addA('kneeL', [0.5, 0, 0], gw); addA('spine', [0.12, 0, 0], guard); addA('chest', [0, 0.18, 0], guard);
      drop += 0.035 * gw;
      addA('chest', [-0.08, -0.35, 0], wind); addA('spine', [-0.06, 0, 0], wind);
      addA('chest', [0.2, 0.7, 0], strike); addA('spine', [0.18, 0, 0], strike); addA('hipL', [-0.35, 0, 0], strike); addA('kneeL', [0.35, 0, 0], strike); addA('hipR', [0.25, 0, 0], strike);
      addA('spine', [-0.22, 0, 0], hit); addA('head', [-0.28, 0, 0], hit); addA('chest', [-0.05, 0, 0.1], hit);
      addA('chest', [-0.12, 0, 0], vic); addA('head', [-0.18, 0, 0], vic);
      // defeat: stagger, kneel on the right knee, lay the sword down, bow
      addA('spine', [-0.15, 0, 0], kd1 * (1 - kd2));
      mix('hipR', [-0.08, 0, 0.02], kd2); mix('kneeR', [1.62, 0, 0], kd2); mix('ankR', [0.6, 0, 0], kd2);
      mix('hipL', [-1.45, 0, -0.05], kd2); mix('kneeL', [1.42, 0, 0], kd2); mix('ankL', [0.0, 0, 0], kd2);
      mix('spine', [0.22 + 0.12 * kd3, 0, 0], kd2); mix('chest', [0.12, 0, 0], kd2); mix('head', [0.2 + 0.35 * kd3, 0, 0], kd2);
      drop = lerp(drop, 0.225, kd2);
      // walking pelvis bob only when walking
      ['pelvis', 'spine', 'chest', 'neck', 'head', 'hipR', 'hipL', 'kneeR', 'kneeL', 'ankR', 'ankL'].forEach(k => { const j = J[k], a = ang[k]; j.rotation.set(a[0], a[1], a[2]); });
      J.pelvis.position.set(px, 0.5 - drop, 0);
      G.updateMatrixWorld(true);

      // ---- hand targets (model space) ----
      const hilt0 = G.worldToLocal(J.sheathHilt.getWorldPosition(tmp.a).clone());
      const hiltUp = V3(0, 0, -1).applyQuaternion(J.scab.getWorldQuaternion(new T.Quaternion())).applyQuaternion(G.getWorldQuaternion(new T.Quaternion()).invert());
      const R = { p: V3(-0.135, 0.47 + br * 0.002, 0.035 - sn * 0.06 * amp), f: V3(0, 0, 1), d: V3(0.1, -1, 0.15), c: 0.35 };
      const L = { p: hilt0.clone().add(V3(0.006, 0.004, 0.022)), f: hiltUp.clone().multiplyScalar(-1).add(V3(0, 0, 0.6)), d: V3(-0.25, -1, 0.3), c: 0.95 };
      const tgt = (H, p, f, d, c, w) => { if (w <= 0) return; H.p.lerp(p, w); H.f.lerp(f, w); H.d.lerp(d, w); H.c = lerp(H.c, c, w); };
      // royal stance: both hands on the pommel of the planted sword
      tgt(R, V3(-0.012, 0.6, 0.2), V3(0.0, -1, 0.15), V3(0.15, 0, 1), 1.15, royal * ready);
      tgt(L, V3(0.012, 0.635, 0.205), V3(0, 0.2, 1), V3(-0.4, -0.6, 0.3), 0.7, royal);
      // draw: right hand crosses to the hilt, then pulls the blade out along the scabbard line
      tgt(R, hilt0.clone().add(V3(-0.004, 0.012, 0.02)), hiltUp.clone().negate(), V3(0.25, -0.4, 1), 0.95, reach);
      tgt(R, V3(-0.15, 0.68, 0.2), V3(0.12, 0.85, 0.5), V3(0, -0.4, 0.9), 1.2, ready * (1 - royal) * (1 - gw) * (1 - wind) * (1 - strike) * (1 - vic));
      tgt(L, V3(0.16, 0.58, 0.12), V3(0, 0, 1), V3(0, -1, 0.3), 0.3, ready * (1 - royal) * (1 - kd2));
      tgt(R, V3(-0.07, 0.74, 0.27), V3(0.55, 0.7, 0.45), V3(0, -0.3, 1), 1.2, guard * (1 - block));
      tgt(L, V3(0.12, 0.74, 0.2), V3(0, 1, 0.2), V3(0, -0.2, 1), 0.45, guard);
      tgt(R, V3(-0.13, 0.94, 0.25), V3(1, 0.12, 0.2), V3(0, -1, 0.25), 1.2, block);
      tgt(L, V3(0.11, 0.95, 0.26), V3(0, 1, 0), V3(-0.2, -0.4, 1), 0.3, block);
      tgt(R, V3(-0.12, 1.03, -0.05), V3(0.3, 0.35, -1), V3(0, -0.6, -0.4), 1.2, wind * (1 - strike));
      tgt(L, V3(0.13, 0.73, 0.25), V3(0, 0.5, 1), V3(0, -0.6, 0.6), 0.4, wind * (1 - strike));
      tgt(R, V3(0.07, 0.6, 0.35), V3(0.5, -0.5, 0.75), V3(0, -0.6, 0.4), 1.2, strike);
      tgt(L, V3(0.2, 0.62, -0.06), V3(0, 0, -1), V3(0, -1, 0), 0.4, strike);
      tgt(R, V3(-0.24, 0.7, -0.02), V3(-0.3, 0.6, -0.3), V3(-0.3, -0.8, 0), 1.1, hit * (1 - block));
      tgt(L, V3(0.22, 0.68, 0.03), V3(0, 0, 1), V3(0.3, -0.8, 0), 0.3, hit * (1 - block));
      tgt(R, V3(-0.12, 1.13, 0.12), V3(0.05, 1, 0.12), V3(0, -0.25, 1), 1.2, vic);
      tgt(L, V3(0.17, 0.64, 0.1), V3(0, 0, 1), V3(0, -1, 0.2), 0.5, vic);
      // defeat: lower the sword to the ground before him, then rest both hands on the raised knee
      tgt(R, V3(-0.06, 0.2, 0.27), V3(1, 0, 0.1), V3(0, -0.6, 0.8), 1.15, kd2 * (1 - kd3));
      tgt(L, V3(0.06, 0.3, 0.17), V3(0, 0, 1), V3(0, -1, 0.4), 0.5, kd2);
      tgt(R, V3(0.02, 0.29, 0.2), V3(0.3, 0, 1), V3(0, -1, 0.4), 0.5, kd3);

      [['R', R, -1], ['L', L, 1]].forEach(([k, H, s]) => {
        const hd = hands[k], d = H.d.clone().normalize();
        const wrist = G.localToWorld(H.p.clone().addScaledVector(d, -0.062).add(V3(0, 0, 0)));
        const sh = J['sh' + k].getWorldPosition(tmp.b);
        const pole = G.localToWorld(G.worldToLocal(sh.clone()).add(V3(s * 0.3, -0.12, -0.35)));
        ik2(J['sh' + k], J['el' + k], 0.185, 0.155, wrist, pole);
        const gq = G.getWorldQuaternion(new T.Quaternion());
        aim(hd.hand, H.f.clone().applyQuaternion(gq), d.clone().applyQuaternion(gq));
        hd.curl(H.c);
      });
      // sword state: sheathed -> in hand -> laid on the ground
      const drawn = armed > 0.45 && kd3 < 0.15;
      J.swordHand.visible = drawn; J.sheathHilt.visible = !drawn && !(kd3 >= 0.15 && def > 0);
      J.dropped.visible = kd3 >= 0.15;

      // eyes blink; cape and sash follow motion
      if (t > nextBlink) { blink = 1; nextBlink = t + 2.5 + ((t * 7.3) % 3); }
      blink = Math.max(0, blink - 0.12);
      const lid = Math.sin(blink * PI);
      J.lids.forEach(l => { l.rotation.x = l.userData.base + lid * 0.9 + 0.35 * (kd3 + hit * 0.5); });
      const lift = 0.03 + amp * 0.14 + hit * 0.1 + strike * 0.08 + wind * 0.04;
      J.cape.rotation.x = -(ang.spine[0] + ang.chest[0]) * 0.85 - kd2 * 0.1;
      const pa = capeG.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const bx = capeBase[i * 3], by = capeBase[i * 3 + 1], bz = capeBase[i * 3 + 2], s = -by / 0.62;
        pa.setZ(i, bz - s * s * lift + Math.sin(t * 2.3 + s * 4.5 + bx * 9) * 0.011 * s * (1 + amp * 2) - kd2 * s * 0.05);
        pa.setX(i, bx + Math.sin(t * 1.7 + s * 3) * 0.006 * s);
      }
      pa.needsUpdate = true; capeG.computeVertexNormals();
      const pk = patka.geometry.attributes.position;
      for (let i = 0; i < pk.count; i++) { const by = patkaBase[i * 3 + 1], s = -by / 0.2; pk.setZ(i, patkaBase[i * 3 + 2] + Math.sin(t * 2.1 + s * 3) * 0.006 * s + s * s * amp * 0.03); }
      pk.needsUpdate = true; patka.geometry.computeVertexNormals();
    }

    solve({ amp: 0, phase: 0 }, {}, 0);
    return { group: G, solve, ownsBody: true, height, joints: J, palette: P };
  }

  // ---------------------------------------------------------------- head
  function buildHead(J, M, P) {
    const H = J.head, hc = V3(0, 0.055, 0.006), Sx = 0.047, Sy = 0.066, Sz = 0.056;
    const skull = new T.SphereGeometry(1, 44, 32);   // full resolution: the facial displacement needs it
    displace(skull, v => {
      const ax = Math.abs(v.x), y = v.y, f = sstep(0.0, 0.6, v.z);
      let d = 0;
      d += 0.06 * gauss(v.x, y, 0, -0.8, 0.24, 0.15) * f;          // chin
      d += 0.05 * gauss(ax, y, 0.5, 0.0, 0.18, 0.14) * f;          // cheekbones
      d -= 0.06 * gauss(ax, y, 0.35, 0.17, 0.14, 0.085) * f;       // eye sockets
      d += 0.06 * gauss(ax, y, 0.33, 0.31, 0.25, 0.06) * f;        // brow ridge
      d += 0.03 * gauss(v.x, y, 0, 0.28, 0.12, 0.08) * f;          // glabella
      d -= 0.04 * gauss(ax, y, 0.78, 0.2, 0.15, 0.2);              // temples
      d -= 0.035 * gauss(ax, y, 0.42, -0.32, 0.15, 0.15) * f;      // hollow under the cheekbone
      d += 0.025 * gauss(v.x, y, 0, -0.45, 0.22, 0.1) * f;         // mouth
      d += 0.03 * gauss(ax, y, 0.62, -0.6, 0.18, 0.15) * f;        // jaw angle
      if (y < -0.25) v.x *= 1 - 0.15 * sstep(-0.25, -0.95, y);
      if (v.z < 0) v.z *= 1.07;
      v.multiplyScalar(1 + d); v.set(v.x * Sx, v.y * Sy, v.z * Sz).add(hc);
    });
    add(H, skull, M.skin);
    // nose: bridge, tip, alae
    // nose: narrow bridge blending into the brow, a modest tip and small alae
    add(H, sphere(1, 16, 12), M.skin, 0, hc.y - 0.004, hc.z + 0.049, -0.2, 0, 0, 0.0062, 0.02, 0.0105);
    add(H, sphere(0.0056, 12, 9), M.skin, 0, hc.y - 0.019, hc.z + 0.0575);
    [-1, 1].forEach(s => add(H, sphere(0.0041, 9, 7), M.skin, s * 0.0072, hc.y - 0.0215, hc.z + 0.0525));
    // lips
    add(H, tube([[-0.012, hc.y - 0.034, hc.z + 0.051], [0, hc.y - 0.0315, hc.z + 0.055], [0.012, hc.y - 0.034, hc.z + 0.051]], 0.0028, { flat: 0.8, tubular: 12, radial: 8 }), M.lip);
    add(H, sphere(1, 14, 10), M.lip, 0, hc.y - 0.0395, hc.z + 0.05, 0, 0, 0, 0.011, 0.0035, 0.006);
    // eyes with irises, pupils, catchlights and blinking lids
    J.lids = [];
    [-1, 1].forEach(s => {
      // eyeball sits proud of the socket surface so the sclera and iris read from game distance
      const ex = s * 0.0165, ey = hc.y + 0.011, ez = hc.z + 0.0435;
      add(H, sphere(0.0086, 16, 12), M.sclera, ex, ey, ez);
      add(H, new T.CircleGeometry(0.0046, 20), M.iris, ex, ey, ez + 0.0087);
      add(H, new T.CircleGeometry(0.002, 12), M.pupil, ex, ey, ez + 0.0088);
      const lidU = joint(H, ex, ey, ez); lidU.userData.base = -0.75; add(lidU, sphere(0.0094, 18, 8, 0, PI * 2, 0, 1.25), M.skin);
      const lidL = joint(H, ex, ey, ez); lidL.rotation.x = 0.25; add(lidL, sphere(0.0091, 18, 6, 0, PI * 2, 2.25, 0.85), M.skin);
      J.lids.push(lidU);
      add(H, tube([[s * 0.006, ey + 0.015, hc.z + 0.05], [s * 0.018, ey + 0.0185, hc.z + 0.048], [s * 0.031, ey + 0.015, hc.z + 0.04]], [0.0033, 0.0017], { flat: 0.5, tubular: 12, radial: 6 }), M.hair);   // brow
      add(H, sphere(1, 14, 12), M.skin, s * 0.047, hc.y + 0.002, hc.z - 0.006, 0, s * 0.3, 0, 0.0065, 0.017, 0.011);   // ear
      add(H, torus(0.006, 0.0016, 6, 16), M.goldPlain, s * 0.0495, hc.y - 0.017, hc.z - 0.004, 0, PI / 2, 0);
      add(H, sphere(0.0042, 10, 8), M.pearl, s * 0.0495, hc.y - 0.026, hc.z - 0.004);
    });
    // beard: chin + jaw shell and two cheek patches; curled Rajput moustache
    const beard = (phi0, phiL, th0, thL, sc, chin) => {
      const g = sphere(1, 40, 18, phi0, phiL, th0, thL);
      displace(g, v => {
        const f = sstep(0.1, 0.7, v.z), n = Math.sin(v.x * 37 + v.y * 11) * 0.5 + Math.sin(v.y * 29 - v.x * 13) * 0.5;
        v.multiplyScalar(sc * (1 + 0.025 * n));
        if (chin && v.y < -0.55) { const k = sstep(-0.55, -1.05, v.y) * f; v.y -= 0.28 * k * Math.exp(-((v.x / 0.55) ** 2)); v.z += 0.12 * k; }
        if (v.y < -0.3) v.x *= 1 - 0.13 * sstep(-0.3, -0.95, v.y);
        v.set(v.x * Sx, v.y * Sy, v.z * Sz).add(hc);
      });
      add(H, g, M.hair);
    };
    beard(PI / 2 - 1.75, 3.5, 2.18, 0.96, 1.07, true);
    // cheek patches start below the cheekbones so the upper face stays clear
    beard(PI / 2 + 0.42, 1.45, 1.72, 0.52, 1.05, false);
    beard(PI / 2 - 1.87, 1.45, 1.72, 0.52, 1.05, false);
    beard(PI / 2 + 1.6, PI * 2 - 3.2, 1.1, 0.95, 1.03, false);          // nape hair
    [-1, 1].forEach(s => add(H, tube([[s * 0.002, hc.y - 0.027, hc.z + 0.058], [s * 0.016, hc.y - 0.031, hc.z + 0.054], [s * 0.03, hc.y - 0.03, hc.z + 0.046],
      [s * 0.04, hc.y - 0.02, hc.z + 0.039], [s * 0.041, hc.y - 0.009, hc.z + 0.037], [s * 0.035, hc.y - 0.005, hc.z + 0.039]], u => 0.0048 * (1 - u * 0.82), { flat: 0.7, tubular: 24, radial: 8 }), M.hair));

    // pagri with mukut band, sarpech and kalgi
    // sits on the forehead above the brows (eyes stay visible) and hugs the skull
    const tb = joint(H, 0, hc.y + 0.03, hc.z - 0.006); tb.scale.set(0.86, 0.82, 0.86); tb.rotation.x = -0.08;
    add(tb, lathe([[0.061, 0.0], [0.066, 0.025], [0.067, 0.05], [0.062, 0.075], [0.049, 0.092], [0.026, 0.103], [0.0, 0.106]], 36, { xScale: 0.87 }), M.turban);
    [[0.063, 0.012, 0.2, 'turban'], [0.066, 0.03, -0.18, 'turban2'], [0.066, 0.047, 0.17, 'turban'], [0.061, 0.063, -0.16, 'turban2'], [0.052, 0.078, 0.14, 'turban']].forEach(([r, y, tz, m]) =>
      add(tb, torus(r, 0.0095, 8, 36), M[m], 0, y, 0, PI / 2, 0, tz, 0.87, 1, 1));
    add(tb, lathe([[0.0705, 0.003], [0.0725, 0.011], [0.0725, 0.026], [0.0705, 0.034]], 40, { smooth: false, phiStart: -1.75, phiLength: 3.5, xScale: 0.87 }), M.gold);
    for (let k = -3; k <= 3; k++) {
      const a = k * 0.45, x = 0.073 * 0.87 * Math.sin(a), z = 0.073 * Math.cos(a);
      add(tb, new T.ConeGeometry(0.0085, 0.024 - Math.abs(k) * 0.002, 4), M.gold, x, 0.046 - Math.abs(k) * 0.001, z, 0, a + PI / 4, 0, 1, 1, 0.45);
      add(tb, sphere(0.0034, 8, 6), M.jewel, x * 1.02, 0.03, z * 1.02);
    }
    const arc = []; for (let i = 0; i <= 20; i++) { const a = -1.7 + i / 20 * 3.4; arc.push([0.0735 * 0.87 * Math.sin(a), 0.004, 0.0735 * Math.cos(a)]); }
    add(tb, beads(arc, 0.0022, 40), M.pearl);
    add(tb, sphere(0.008, 16, 12), M.jewel, 0, 0.019, 0.077, 0, 0, 0, 1, 1.15, 0.6);
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; add(tb, sphere(0.0034, 6, 5), M.goldPlain, Math.cos(a) * 0.012, 0.019 + Math.sin(a) * 0.013, 0.075); }
    const sar = joint(tb, 0, 0.062, 0.064); sar.rotation.x = -0.32;
    add(sar, plate(0.018, 0.04, 0.003, 0.007), M.gold);
    add(sar, beads([[0, -0.014, 0.003], [0, 0.014, 0.003]], 0.0032, 3), M.jewel);
    [[-0.005, -0.2, 1], [0, 0, 1.12], [0.005, 0.2, 1]].forEach(([x, tz, l]) => {
      const pts = [[x, 0.018, 0], [x * 1.5 + 0.002, 0.05 * l, -0.006], [x * 2 + 0.006, 0.085 * l, -0.022], [x * 3 + 0.012, 0.11 * l, -0.048]];
      const fe = add(sar, tube(pts, u => u < 0.12 ? 0.0012 : 0.0062 * Math.sin(PI * Math.min(1, (u - 0.05) / 0.95)) + 0.0008, { flat: 0.16, tubular: 18, radial: 6 }), M.feather);
      fe.rotation.z = tz;
      add(sar, sphere(0.0028, 6, 5), M.featherTip, pts[3][0], pts[3][1], pts[3][2]).rotation.z = tz;
    });
    [-1, 1].forEach(s => add(tb, beads([[s * 0.008, 0.07, 0.06], [s * 0.04, 0.045, 0.05], [s * 0.058, 0.03, 0.0], [s * 0.05, 0.05, -0.04]], 0.0024, 26), M.pearl));
  }

  function ellipse(rx, rz, y, n) { const p = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; p.push([Math.sin(a) * rx, y, Math.cos(a) * rz]); } return p; }
  function circle(r, y, z, n) { const p = []; for (let i = 0; i <= n; i++) { const a = i / n * PI * 2; p.push([Math.cos(a) * r, y + Math.sin(a) * r, z]); } return p; }

  root.Characters = root.Characters || {};
  // shared parts reused by other human characters (Maharani, later Padati)
  const parts = { makeHand, hilt, blade, scabbard, withRepeat, ellipse, circle, BLADE_L, BLADE_Z0, bladeCurve, bladeW };
  root.Characters.Maharaja = { build, PALETTES, parts };
})(window);
