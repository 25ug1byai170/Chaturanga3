// ===== Maharani (Queen) =====
// Rajput warrior-queen. Same authoring units as the Maharaja (1 unit = 1.8 m), built at 0.92 scale with
// female proportions: narrower shoulders, defined waist, wider hips, smaller head and hands.
// Construction: sculpted face (soft jaw, high cheekbones, kohl-lined blinking eyes, arched brows, full lips),
// center-parted hair with a long braid (gold parandi tassel, jasmine gajra), lotus-petal mukut, maang tikka,
// bindi, nath with chain, jhumka earrings, choker and rani-haar; fitted lamellar breastplate with the house
// emblem front and back, two-tier pauldrons, armlets, vambraces and glass bangles; pleated ghagra with zari hem
// over lamellar tassets, kamarband; leggings, greaves, anklets, juttis; dupatta down the back.
// Arms: talwar (shared with the Maharaja) and a dhal (round shield) bearing the house emblem.
// Animation: FK legs/torso + two-bone IK arms on the shared action channels.
//   idle breathing and weight shift, royal stance, graceful walk, turning (via loco), sword draw,
//   defensive stance (shield leads), attack (coil -> whirling sweep, skirt flares with act.spin),
//   block + impact, check alert, defeat (sinks to both knees, sword falls, bows with hand on heart), victory.
// Cloth: ghagra, dupatta and braid are vertex/joint animated; the ghagra pools on the floor when she kneels.
(function (root) {
  'use strict';
  const T = root.THREE, K = root.CharacterKit, MP = root.Characters.Maharaja.parts;
  const { lathe, tube, displace, gauss, plate, rectOutline, beads, add, joint, ik2, aim, V3, sphere, torus } = K;
  const { makeHand, hilt, blade, scabbard, withRepeat, ellipse } = MP;
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;
  const ring = (rx, rz, y, n) => { const p = ellipse(rx, rz, y, n); p.push(p[0]); return p; };
  // open arc a0..a1 (0 = front, +PI/2 = her left), ordered so bead strings follow the surface
  const arc = (rx, rz, y, a0, a1, n) => { const p = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; p.push([Math.sin(a) * rx, y, Math.cos(a) * rz]); } return p; };

  const SCALE = 0.92;                     // overall size relative to the Maharaja's authoring units
  const ARM_A = 0.172, ARM_B = 0.146;     // upper arm, forearm
  const HAND = 0.88;                      // hand (and held weapon) scale
  const ZS = 0.9;                         // ghagra depth / width

  const PALETTES = {
    white: { emblem: 'sun', house: 'Suryavanshi',
      skin: 0xb27a52, hair: 0x1c130d, grey: 0, lip: 0x9c3b3a,
      fabric: 0x9e1830, fabric2: 0xd9861c, zari: 0xe6b84e, trousers: 0x7c1426, veil: 0xd9741c,
      turban: 0xd9741c, turban2: 0x9e1830, shield: 0x6a3a1c,
      armour: 0xc9a456, gold: 0xe8bd55, bronze: 0xa8743a, steel: 0xd8dce1, leather: 0x5a3418, velvet: 0x6a0f18,
      jewel: 0xc2102e, feather: 0xf6f2e8, featherTip: 0x2a1a10, emblemFg: 0xf4c850, emblemBg: 0x7a1018 },
    black: { emblem: 'moon', house: 'Chandravanshi',
      skin: 0xa06c48, hair: 0x120d0a, grey: 0, lip: 0x8a3440,
      fabric: 0x1e2656, fabric2: 0x1d6e6a, zari: 0xbcc5ce, trousers: 0x2a2440, veil: 0x2c6c78,
      turban: 0x2c6c78, turban2: 0x1e2656, shield: 0x22252c,
      armour: 0x3d4048, gold: 0xb09050, bronze: 0x6e5030, steel: 0xa2a9b2, leather: 0x2a1a10, velvet: 0x14163a,
      jewel: 0x2b6ad6, feather: 0x183838, featherTip: 0x40b0b0, emblemFg: 0xdde2e8, emblemBg: 0x141834 }
  };

  // ---------------------------------------------------------------- dhal (round shield), axis +Y = outward face
  function buildShield(M, S) {
    const g = new T.Group(), R = 0.12;
    add(g, lathe([[R, 0], [R * 0.95, 0.009], [R * 0.78, 0.022], [R * 0.55, 0.032], [R * 0.36, 0.036], [0.0001, 0.037]], 40), S.shield);
    add(g, torus(R * 0.985, 0.005, 8, 48), M.gold, 0, 0.002, 0, PI / 2, 0, 0);
    add(g, torus(R * 0.8, 0.0022, 5, 44), M.gold, 0, 0.0215, 0, PI / 2, 0, 0);
    for (let k = 0; k < 4; k++) {   // four bosses
      const a = k / 4 * PI * 2 + PI / 4;
      add(g, sphere(0.011, 14, 8, 0, PI * 2, 0, PI / 2), M.gold, Math.cos(a) * R * 0.55, 0.031, Math.sin(a) * R * 0.55, 0, 0, 0, 1, 0.6, 1);
    }
    add(g, new T.CircleGeometry(0.03, 28), M.insignia, 0, 0.038, 0, -PI / 2, 0, 0);     // house emblem
    add(g, torus(0.031, 0.0024, 5, 32), M.gold, 0, 0.0378, 0, PI / 2, 0, 0);
    add(g, new T.CircleGeometry(R, 32), M.leather, 0, 0.0006, 0, PI / 2, 0, 0);          // hide backing
    [-1, 1].forEach(s => add(g, tube([[s * 0.022, -0.004, -0.03], [s * 0.022, -0.016, 0], [s * 0.022, -0.004, 0.03]], 0.0035, { tubular: 8, radial: 5, flat: 0.5 }), M.leather));
    return g;
  }

  // lotus petal for the mukut (flat, faces +z)
  function petal(w, h) {
    const s = new T.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(w, h * 0.42, 0, h); s.quadraticCurveTo(-w, h * 0.42, 0, 0);
    const g = new T.ExtrudeGeometry(s, { depth: 0.0016, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0006, bevelSegments: 1, curveSegments: 6 });
    g.translate(0, 0, -0.0008); return g;
  }

  // ---------------------------------------------------------------- build
  function build(side) {
    const P = PALETTES[side] || PALETTES.white, M = K.materials(P);
    const S = {
      skirt: withRepeat(M.fabricBorder, 6, 1), sleeve: withRepeat(M.fabric, 1.2, 0.6),
      lam: withRepeat(M.lamellar, 3, 2), lamSkirt: withRepeat(M.lamellar, 4, 0.5),
      veil: K.std({ color: 0xffffff, map: K.Tex.brocade(P.veil, P.zari, 23, true), bumpMap: K.Tex.weave(3), bumpScale: 0.0004, roughness: 0.72, metalness: 0.06, side: T.DoubleSide }),
      shoe: K.std({ color: 0xffffff, map: K.Tex.brocade(P.velvet, P.zari, 21, false), roughness: 0.7, metalness: 0.05 }),
      lip: K.std({ color: P.lip, roughness: 0.38, metalness: 0 }),
      kohl: K.std({ color: 0x0b0706, roughness: 0.7, metalness: 0 }),
      flower: K.std({ color: 0xf6f1e2, roughness: 0.6, metalness: 0 }),
      shield: K.std({ color: P.shield, bumpMap: K.Tex.leather(5), bumpScale: 0.0008, roughness: 0.45, metalness: 0.35 }),
      glass: K.std({ color: P.jewel, roughness: 0.15, metalness: 0.1 })
    };
    // braid: hair strands run diagonally so the plait reads as twisted
    S.braid = M.hair.clone();
    ['map', 'bumpMap'].forEach(k => { if (S.braid[k]) { S.braid[k] = S.braid[k].clone(); S.braid[k].needsUpdate = true; S.braid[k].repeat.set(6, 1); S.braid[k].rotation = 0.6; } });

    const G = new T.Group(); G.name = 'Maharani-' + side;
    const body = joint(G, 0, 0, 0, 'body'); body.scale.setScalar(SCALE);
    const J = {};
    J.pelvis = joint(body, 0, 0.5, 0, 'pelvis');

    // --- ghagra (pleated skirt to mid-calf, zari border at the hem), kamarband, tassets ---
    const SKIRT = [[0.19, -0.37], [0.176, -0.3], [0.152, -0.2], [0.127, -0.1], [0.108, -0.02], [0.096, 0.02], [0.08, 0.04], [0.074, 0.06]];
    const skirtG = lathe(SKIRT, 56, { zScale: ZS });
    displace(skirtG, v => { const a = Math.atan2(v.z, v.x), k = sstep(0.0, -0.34, v.y); const f = 1 + 0.035 * Math.sin(a * 30) * k; v.x *= f; v.z *= f; });
    const skirt = add(J.pelvis, skirtG, S.skirt); skirt.userData.dynamic = true;
    const skirtBase = Float32Array.from(skirtG.attributes.position.array);
    add(J.pelvis, lathe([[0.13, -0.075], [0.12, -0.035], [0.108, 0.0], [0.097, 0.03]], 48, { zScale: ZS }), S.lamSkirt);
    add(J.pelvis, tube(ring(0.13, 0.13 * ZS, -0.075, 40).slice(0, 40), 0.0028, { closed: true, tubular: 60, radial: 6 }), M.gold);
    add(J.pelvis, lathe([[0.086, 0.032], [0.091, 0.04], [0.091, 0.058], [0.086, 0.066]], 48, { zScale: ZS, smooth: false }), M.gold);
    add(J.pelvis, plate(0.042, 0.03, 0.006, 0.01), [M.gold, M.goldPlain], 0, 0.049, 0.091 * ZS + 0.004);
    add(J.pelvis, sphere(0.0075, 14, 10), M.jewel, 0, 0.049, 0.091 * ZS + 0.009, 0, 0, 0, 1, 1, 0.55);
    add(J.pelvis, beads(ring(0.012, 0.012, 0, 12).map(p => [p[0], 0.049 + p[2], 0.091 * ZS + 0.008]), 0.002, 13), M.pearl);
    // hanging pearl tassels from the kamarband
    [-0.05, -0.025, 0.025, 0.05].forEach(x => {
      const z = Math.sqrt(Math.max(0, 1 - (x / 0.091) ** 2)) * 0.091 * ZS + 0.003;
      add(J.pelvis, beads([[x, 0.031, z], [x, 0.0, z + 0.006], [x, -0.03, z + 0.014]], 0.0022, 9), M.pearl);
      add(J.pelvis, sphere(0.004, 10, 8), M.jewel, x, -0.034, z + 0.016);
    });

    // --- scabbard + sheathed hilt, angled out over the flared ghagra ---
    const scabTilt = joint(J.pelvis, 0.1, 0.05, 0.03); scabTilt.rotation.z = 0.24;
    J.scab = joint(scabTilt, 0, 0, 0); J.scab.rotation.x = PI / 2 + 0.62;   // hangs back along her left side J.scab.scale.setScalar(HAND);
    J.scab.add(scabbard(M));
    J.sheathHilt = hilt(M); J.scab.add(J.sheathHilt);

    // --- legs ---
    [-1, 1].forEach(s => {
      const key = s < 0 ? 'R' : 'L';
      const hip = J['hip' + key] = joint(J.pelvis, s * 0.052, -0.02, 0);
      add(hip, lathe([[0.047, 0.02], [0.05, -0.03], [0.044, -0.1], [0.036, -0.17], [0.031, -0.225]], 18), M.trousers);
      const knee = J['knee' + key] = joint(hip, 0, -0.225, 0);
      add(knee, sphere(0.031, 14, 10), M.trousers);
      add(knee, lathe([[0.032, 0.0], [0.033, -0.045]], 18), M.trousers);
      add(knee, lathe([[0.033, -0.04], [0.035, -0.07], [0.031, -0.12], [0.026, -0.17], [0.024, -0.196]], 26), M.armour);
      add(knee, torus(0.0335, 0.0022, 6, 28), M.gold, 0, -0.041, 0, PI / 2, 0, 0);
      add(knee, torus(0.0245, 0.002, 6, 28), M.gold, 0, -0.195, 0, PI / 2, 0, 0);
      add(knee, plate(0.018, 0.06, 0.003, 0.006), M.gold, 0, -0.11, 0.032, -0.08, 0, 0);
      add(knee, beads(ring(0.0262, 0.0262, -0.203, 16), 0.0026, 17), M.goldPlain);   // payal (anklet)
      const ank = J['ank' + key] = joint(knee, 0, -0.21, 0);
      const fs = new T.Shape();
      fs.moveTo(-0.035, -0.045); fs.lineTo(0.1, -0.045); fs.quadraticCurveTo(0.125, -0.045, 0.13, -0.03); fs.quadraticCurveTo(0.145, -0.012, 0.136, 0.0);
      fs.lineTo(0.12, -0.02); fs.quadraticCurveTo(0.07, -0.02, 0.02, 0.0); fs.lineTo(-0.025, 0.004); fs.quadraticCurveTo(-0.048, -0.01, -0.035, -0.045);
      const fg = new T.ExtrudeGeometry(fs, { depth: 0.042, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2, curveSegments: 5 });
      fg.translate(0, 0, -0.021); fg.rotateY(-PI / 2);
      displace(fg, v => { v.x *= 1 - 0.5 * clamp((v.z - 0.04) / 0.09, 0, 1); });
      fg.scale(0.88, 0.95, 0.9);
      add(ank, fg, S.shoe);
    });

    // --- torso: fitted lamellar breastplate ---
    J.spine = joint(J.pelvis, 0, 0.07, 0, 'spine');
    J.chest = joint(J.spine, 0, 0.095, 0, 'chest');
    const cuir = lathe([[0.082, -0.112], [0.08, -0.08], [0.087, -0.03], [0.097, 0.03], [0.1, 0.075], [0.093, 0.108], [0.074, 0.132], [0.046, 0.146]], 48, { zScale: 0.76 });
    displace(cuir, v => { if (v.z > 0) v.z += 0.02 * gauss(Math.abs(v.x), v.y, 0.042, 0.045, 0.032, 0.035); });
    add(J.chest, cuir, S.lam);
    add(J.chest, tube(ring(0.047, 0.047 * 0.78, 0.143, 24).slice(0, 24), 0.0028, { closed: true, tubular: 40, radial: 6 }), M.gold);
    // emblem plates: front (below the bust) and back
    const fp = joint(J.chest, 0, -0.048, 0.067); fp.rotation.x = 0.06;
    add(fp, plate(0.072, 0.07, 0.005, 0.012), [M.insignia, M.gold]);
    add(fp, tube(rectOutline(0.076, 0.074, 0.014, 4), 0.003, { closed: true, tubular: 56, radial: 6 }), M.gold);
    const bp = joint(J.chest, 0, 0.02, -0.077); bp.rotation.set(0.05, PI, 0);
    add(bp, plate(0.085, 0.1, 0.005, 0.014), [M.insignia, M.gold]);
    add(bp, tube(rectOutline(0.089, 0.104, 0.016, 4), 0.003, { closed: true, tubular: 56, radial: 6 }), M.gold);
    // rani-haar: two layered strands and a pendant
    add(J.chest, beads([[-0.05, 0.135, 0.048], [-0.035, 0.105, 0.074], [0, 0.085, 0.08], [0.035, 0.105, 0.074], [0.05, 0.135, 0.048]], 0.003, 28), M.pearl);
    add(J.chest, beads([[-0.054, 0.13, 0.052], [-0.04, 0.08, 0.08], [0, 0.056, 0.086], [0.04, 0.08, 0.08], [0.054, 0.13, 0.052]], 0.0026, 34), M.goldPlain);
    add(J.chest, sphere(0.0085, 14, 10), M.jewel, 0, 0.048, 0.089, 0, 0, 0, 1, 1.3, 0.6);
    add(J.chest, torus(0.0098, 0.0019, 6, 20), M.goldPlain, 0, 0.048, 0.089, 0, 0, 0, 1, 1.3, 1);

    // --- dupatta down the back (animated cloth, zari border at the hem) ---
    const CAPE_L = 0.38;
    J.cape = joint(J.chest, 0, 0.13, -0.062);
    const capeG = new T.PlaneGeometry(0.2, CAPE_L, 8, 14).translate(0, -CAPE_L / 2, 0);
    const cp = capeG.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), y = cp.getY(i), s = -y / CAPE_L, hw = 0.1 * (1 + 0.45 * s);
      // follows the back, then flares out over the belt, tassets and skirt
      cp.setX(i, x * (1 + 0.45 * s));
      cp.setZ(i, 0.02 * (x * (1 + 0.45 * s) / hw) ** 2 - 0.025 * sstep(0, 0.15, s) - 0.05 * sstep(0.5, 1, s));
    }
    capeG.computeVertexNormals();
    const cape = new T.Mesh(capeG, S.veil); cape.castShadow = true; cape.userData.dynamic = true; J.cape.add(cape);
    const capeBase = Float32Array.from(cp.array);
    [-1, 1].forEach(s => { add(J.chest, torus(0.009, 0.0035, 6, 16), M.gold, s * 0.07, 0.132, -0.044, PI / 2 - 0.4, 0, 0); add(J.chest, sphere(0.004, 8, 6), M.jewel, s * 0.07, 0.134, -0.04); });

    // --- arms ---
    const hands = {};
    [-1, 1].forEach(s => {
      const key = s < 0 ? 'R' : 'L';
      const sh = J['sh' + key] = joint(J.chest, s * 0.104, 0.126, -0.004);
      add(sh, lathe([[0.03, 0.012], [0.031, -0.02], [0.028, -0.09], [0.024, -0.172]], 20), M.skin);
      add(sh, lathe([[0.034, 0.016], [0.035, -0.02], [0.033, -0.05], [0.0315, -0.058]], 22), S.sleeve);
      add(sh, torus(0.0315, 0.002, 5, 24), M.gold, 0, -0.056, 0, PI / 2, 0, 0);
      add(sh, torus(0.0285, 0.0028, 6, 24), M.gold, 0, -0.095, 0, PI / 2, 0, 0);      // bajuband (armlet)
      add(sh, plate(0.012, 0.016, 0.003, 0.004), M.gold, s * 0.0295, -0.095, 0, 0, s * PI / 2, 0);
      add(sh, sphere(0.0045, 10, 8), M.jewel, s * 0.032, -0.095, 0);
      const pa = joint(sh, s * 0.005, 0.006, 0); pa.rotation.z = s * 0.4;
      [[0.044, 0.012, 0, 1.2], [0.047, -0.006, 0.85, 0.5]].forEach(([r, y, t0, tl], k) => {
        add(pa, sphere(r, 24, 10, 0, PI * 2, t0, tl), k ? M.armour : M.gold, 0, y, 0, 0, 0, 0, 1, 0.78, 0.95);
        const te = t0 + tl, rr = r * Math.sin(te), yy = y + r * Math.cos(te) * 0.78;
        add(pa, torus(rr, 0.0022, 6, 32), M.gold, 0, yy, 0, PI / 2, 0, 0, 1, 0.95, 1);
        if (k === 1) add(pa, beads(ellipse(rr, rr * 0.95, yy + 0.002, 16).concat([[0, yy + 0.002, rr * 0.95]]), 0.002, 17), M.goldPlain);
      });
      add(pa, sphere(0.008, 12, 8), M.jewel, 0, 0.047, 0);
      const el = J['el' + key] = joint(sh, 0, -ARM_A, 0);
      add(el, sphere(0.0245, 12, 8), M.skin);
      add(el, lathe([[0.026, -0.012], [0.028, -0.035], [0.026, -0.08], [0.021, -0.125], [0.0195, -0.138]], 22), M.armour);
      add(el, torus(0.027, 0.002, 6, 24), M.gold, 0, -0.016, 0, PI / 2, 0, 0);
      add(el, torus(0.0198, 0.002, 6, 24), M.gold, 0, -0.137, 0, PI / 2, 0, 0);
      add(el, plate(0.013, 0.08, 0.003, 0.005), M.gold, s * 0.026, -0.075, 0, 0, s * PI / 2, 0);
      [0, 1, 2].forEach(b => add(el, torus(0.0172, 0.0018, 5, 20), b === 1 ? S.glass : M.goldPlain, 0, -0.1405 - b * 0.0036, 0, PI / 2, 0, 0));   // bangles
      hands[key] = makeHand(el, s, M, ARM_B, HAND);
    });
    // talwar in the sword hand, dhal in the shield hand (shield sits on the palm side of the fist)
    J.swordHand = new T.Group(); J.swordHand.add(hilt(M)); J.swordHand.add(blade(M)); hands.R.grip.add(J.swordHand); J.swordHand.visible = false;
    J.shield = buildShield(M, S); J.shield.position.set(-0.03, -0.05, 0); J.shield.rotation.z = PI / 2; hands.L.hand.add(J.shield);
    J.dropped = new T.Group(); J.dropped.add(hilt(M)); J.dropped.add(blade(M)); J.dropped.scale.setScalar(HAND);
    J.dropped.position.set(-0.2, 0.012, 0.27); J.dropped.rotation.set(0, PI / 2 + 0.55, PI / 2);   // fallen beside her
    J.dropped.visible = false; body.add(J.dropped);

    // --- neck, choker, head ---
    J.neck = joint(J.chest, 0, 0.142, -0.004, 'neck');
    add(J.neck, lathe([[0.029, -0.01], [0.0265, 0.02], [0.027, 0.045]], 20, { zScale: 0.95 }), M.skin);
    add(J.neck, torus(0.0278, 0.0034, 6, 32), M.gold, 0, 0.012, 0, PI / 2, 0, 0, 1, 0.95, 1);
    add(J.neck, beads(arc(0.0305, 0.029, 0.012, -1.6, 1.6, 12), 0.0028, 11), M.jewel);
    J.head = joint(J.neck, 0, 0.036, 0.006, 'head');
    buildHead(J, M, P, S);

    // --- braid down the back, from the nape (counter-rotated so it keeps hanging) ---
    J.braid = joint(J.neck, 0, 0.072, -0.048);
    const BR = [[0, 0, 0], [0, -0.05, -0.02], [0, -0.11, -0.045], [0, -0.17, -0.058], [0, -0.23, -0.062], [0, -0.28, -0.062]];
    add(J.braid, tube(BR, u => 0.011 * (1 - 0.45 * u) * (0.82 + 0.18 * Math.abs(Math.sin(u * PI * 14))), { tubular: 120, radial: 10 }), S.braid);
    add(J.braid, beads([[0, 0.002, -0.011], [0, -0.04, -0.03], [0, -0.085, -0.05]], 0.0042, 12), S.flower);   // jasmine gajra
    const tip = BR[BR.length - 1];
    add(J.braid, lathe([[0.0001, -0.03], [0.006, -0.012], [0.0068, -0.004], [0.0058, 0.0]], 16), M.gold, tip[0], tip[1], tip[2]);
    [-1, 0, 1].forEach(k => add(J.braid, tube([[tip[0] + k * 0.003, tip[1] - 0.025, tip[2]], [tip[0] + k * 0.006, tip[1] - 0.05, tip[2] - 0.003], [tip[0] + k * 0.008, tip[1] - 0.07, tip[2] - 0.006]], [0.0022, 0.001], { tubular: 8, radial: 5 }), S.glass));

    const height = 1.07;
    let blink = 0, nextBlink = 1.5;
    const tmp = { a: V3(0, 0, 0), b: V3(0, 0, 0), s: V3(0, 0, 0) };

    // ---------------------------------------------------------------- pose solver
    function solve(loco, act, t) {
      const amp = loco.amp || 0, ph = loco.phase || 0, sn = Math.sin(ph), cs = Math.cos(ph);
      const A = k => act[k] || 0;
      const def = A('defeat'), vic = A('victory'), hit = A('hit'), alert = A('alert'), royal = A('royal'), spin = A('spin');
      const kd1 = sstep(0, 0.3, def), kd2 = sstep(0.25, 0.65, def), kd3 = sstep(0.6, 1, def);
      const armed = clamp(Math.max(A('draw'), A('windup'), A('guard'), A('strike'), vic, royal, kd1 * (1 - kd2)), 0, 1);
      const reach = Math.sin(PI * clamp(armed / 0.45, 0, 1)) * (armed < 0.45 ? 1 : 0) + clamp(alert * 0.85, 0, 1) * (1 - armed);
      const ready = sstep(0.45, 1, armed) * (1 - kd2);
      const guard = A('guard'), wind = A('windup'), strike = A('strike');
      const hitP = hit * (1 - kd2);
      const block = Math.min(guard, hitP * 2.5);
      const br = Math.sin(t * 1.4), sway = Math.sin(t * 0.33);

      // torso / legs (FK angles): hip roll and counter-rotating shoulders give the walk its grace
      const ang = { pelvis: [0, sn * 0.09 * amp, cs * 0.05 * amp + sway * 0.018], spine: [-0.01 + 0.02 * amp, -sn * 0.03 * amp, -sway * 0.01],
        chest: [-0.04 + br * 0.01, -sn * 0.07 * amp, -cs * 0.03 * amp - sway * 0.008], neck: [0.02, 0, 0],
        head: [-0.03 + Math.sin(t * 0.5) * 0.012, Math.sin(t * 0.21) * 0.09 + Math.sin(t * 0.67) * 0.02, Math.sin(t * 0.29) * 0.03],
        hipR: [-sn * 0.36 * amp - 0.03 * amp, 0, -sway * 0.012], hipL: [sn * 0.36 * amp - 0.03 * amp, 0, -sway * 0.012],
        kneeR: [Math.max(0, cs) * 0.62 * amp + 0.05 * amp, 0, 0], kneeL: [Math.max(0, -cs) * 0.62 * amp + 0.05 * amp, 0, 0], ankR: [0, 0, 0], ankL: [0, 0, 0] };
      let drop = -(Math.abs(cs) - 0.5) * 0.01 * amp;
      const px = sway * 0.006;
      const mix = (key, v, w) => { const a = ang[key]; for (let i = 0; i < 3; i++) a[i] = lerp(a[i], v[i], w); };
      const addA = (key, v, w) => { const a = ang[key]; for (let i = 0; i < 3; i++) a[i] += v[i] * w; };
      addA('chest', [-0.05, 0, 0], royal); addA('head', [-0.05, -ang.head[1] * 0.8, 0], royal);
      addA('chest', [-0.06, 0.12, 0], alert); addA('head', [-0.08, 0.3, 0], alert);
      // defensive stance: knees bent, left (shield) shoulder turned forward
      const gw = Math.max(guard, wind * 0.6) * (1 - kd2);
      addA('hipR', [-0.22, 0, 0], gw); addA('hipL', [-0.4, 0, 0], gw); addA('kneeR', [0.42, 0, 0], gw); addA('kneeL', [0.45, 0, 0], gw);
      addA('spine', [0.1, 0, 0], guard); addA('chest', [0, -0.15, 0], guard);
      drop += 0.03 * gw;
      // attack: coil to the right, then unwind through a horizontal sweep
      addA('chest', [-0.04, -0.45, 0], wind); addA('spine', [0, -0.15, 0], wind);
      addA('chest', [0.1, 0.9, 0], strike); addA('spine', [0.1, 0.25, 0], strike); addA('hipL', [-0.25, 0, 0], strike); addA('kneeL', [0.3, 0, 0], strike); addA('hipR', [0.2, 0, 0], strike);
      addA('spine', [-0.2, 0, 0], hitP); addA('head', [-0.25, 0, 0], hitP); addA('chest', [-0.05, 0, -0.1], hitP);
      addA('chest', [-0.1, 0, 0], vic); addA('head', [-0.15, 0, 0], vic);
      // defeat: stagger, sink to both knees, bow
      addA('spine', [-0.18, 0, 0], kd1 * (1 - kd2)); addA('head', [-0.15, 0, 0], kd1 * (1 - kd2));
      mix('hipR', [-0.12, 0, 0.06], kd2); mix('kneeR', [1.62, 0, 0], kd2); mix('ankR', [0.7, 0, 0], kd2);
      mix('hipL', [-0.12, 0, -0.06], kd2); mix('kneeL', [1.62, 0, 0], kd2); mix('ankL', [0.7, 0, 0], kd2);
      mix('pelvis', [0, 0, 0], kd2);
      mix('spine', [0.12 + 0.3 * kd3, 0, 0], kd2); mix('chest', [0.08 + 0.15 * kd3, 0, 0], kd2); mix('head', [0.15 + 0.4 * kd3, 0, 0], kd2);
      drop = lerp(drop, 0.215, kd2);
      ['pelvis', 'spine', 'chest', 'neck', 'head', 'hipR', 'hipL', 'kneeR', 'kneeL', 'ankR', 'ankL'].forEach(k => { const j = J[k], a = ang[k]; j.rotation.set(a[0], a[1], a[2]); });
      J.pelvis.position.set(px, 0.5 - drop, 0);
      G.updateMatrixWorld(true);

      // ---- hand targets (body space) ----
      const bq = body.getWorldQuaternion(new T.Quaternion()), bqi = bq.clone().invert();
      const toB = w => body.worldToLocal(w.clone());
      const hilt0 = toB(J.sheathHilt.getWorldPosition(tmp.a));
      const hiltUp = V3(0, 0, -1).applyQuaternion(J.scab.getWorldQuaternion(new T.Quaternion())).applyQuaternion(bqi);
      const R = { p: V3(-0.125, 0.47 - drop, 0.04 - sn * 0.05 * amp), f: V3(0, 0, 1), d: V3(0.1, -1, 0.15), c: 0.35 };
      const L = { p: V3(0.17, 0.52 - drop, 0.08 + sn * 0.035 * amp), f: V3(0, 0, 1), d: V3(0, -1, 0.12), c: 0.9 };
      const tgt = (H, p, f, d, c, w) => { if (w <= 0) return; H.p.lerp(p, w); H.f.lerp(f, w); H.d.lerp(d, w); H.c = lerp(H.c, c, w); };
      // shield hand: aim by the shield's facing N (palm side of the left fist) and the finger direction d
      const shieldF = (N, d) => V3(0, 0, 0).crossVectors(N.clone().normalize(), d.clone().normalize());
      const tgtS = (p, N, d, c, w) => tgt(L, p, shieldF(N, d), d, c, w);
      tgtS(L.p.clone(), V3(1, 0, 0.35), V3(0, -1, 0.12), 0.9, 1);
      // royal stance: hand on the pommel of the planted sword, shield upright at her side
      tgt(R, V3(-0.1, 0.46, 0.2), V3(0.03, -1, 0.12), V3(0.15, 0, 1), 1.15, royal * ready);
      tgtS(V3(0.14, 0.5, 0.15), V3(0.5, 0, 1), V3(0, -1, 0), 0.9, royal);
      // draw from the left hip, then sword and shield at the ready
      tgt(R, hilt0.clone().add(V3(-0.004, 0.012, 0.02)), hiltUp.clone().negate(), V3(0.25, -0.4, 1), 0.95, reach);
      tgt(R, V3(-0.15, 0.64, 0.2), V3(0.12, 0.85, 0.5), V3(0, -0.4, 0.9), 1.2, ready * (1 - royal) * (1 - gw) * (1 - wind) * (1 - strike) * (1 - vic));
      tgtS(V3(0.13, 0.66, 0.2), V3(0.3, 0.05, 1), V3(-0.3, -0.95, 0), 0.9, ready * (1 - royal));
      // defensive stance: shield forward at the chest, sword raised behind it
      tgt(R, V3(-0.13, 0.86, 0.1), V3(0.25, 0.9, 0.35), V3(0, -0.3, 1), 1.2, guard * (1 - block));
      tgtS(V3(0.07, 0.74, 0.24), V3(0.1, 0.1, 1), V3(-0.5, -0.85, 0), 0.9, guard);
      // block: shield up to the face
      tgtS(V3(0.05, 0.9, 0.24), V3(0, 0.35, 1), V3(-0.6, -0.8, 0), 0.9, block);
      tgt(R, V3(-0.16, 0.8, 0.05), V3(0.2, 0.9, 0.2), V3(0, -0.3, 1), 1.2, block);
      // windup: blade drawn back level at shoulder height; strike: sweep across the front
      tgt(R, V3(-0.25, 0.8, -0.08), V3(-0.6, 0.15, -0.8), V3(0, -1, 0), 1.2, wind * (1 - strike));
      tgtS(V3(0.12, 0.72, 0.22), V3(0.2, 0, 1), V3(-0.3, -0.95, 0), 0.9, wind * (1 - strike));
      tgt(R, V3(0.12, 0.76, 0.33), V3(0.85, 0.05, 0.5), V3(0, -1, 0), 1.2, strike);
      tgtS(V3(0.18, 0.66, 0.0), V3(1, 0, -0.2), V3(0, -1, 0.1), 0.9, strike);
      // impact reaction
      tgt(R, V3(-0.25, 0.68, 0.0), V3(-0.3, 0.6, -0.3), V3(-0.3, -0.8, 0), 1.1, hitP * (1 - block));
      tgtS(V3(0.15, 0.75, 0.15), V3(0.3, 0.2, 1), V3(-0.3, -0.9, 0), 0.9, hitP * (1 - block));
      // victory: sword raised high
      tgt(R, V3(-0.1, 1.08, 0.1), V3(0.05, 1, 0.1), V3(0, -0.25, 1), 1.2, vic);
      tgtS(V3(0.17, 0.6, 0.1), V3(1, 0, 0.4), V3(0, -1, 0.1), 0.9, vic);
      // defeat: sword falls from the open hand, shield set down at her side, then right hand to the heart as she bows
      tgt(R, V3(-0.12, 0.3, 0.1), V3(0, 0, 1), V3(0, -1, 0.2), 0.3, kd2);
      tgtS(V3(0.15, 0.25, 0.1), V3(0.85, 0, 0.5), V3(0, -1, 0.1), 0.9, kd2);
      if (kd3 > 0) {
        const cq = J.chest.getWorldQuaternion(new T.Quaternion()).premultiply(bqi);
        const heart = toB(J.chest.localToWorld(V3(-0.028, 0.05, 0.11)));
        const fwd = V3(0, 0, 1).applyQuaternion(cq), fd = V3(0.6, 0.8, 0).normalize().applyQuaternion(cq);
        tgt(R, heart, V3(0, 0, 0).crossVectors(fwd, fd), fd, 0.15, kd3);
      }

      const ws = body.getWorldScale(tmp.s).x;
      [['R', R, -1], ['L', L, 1]].forEach(([k, H, s]) => {
        const hd = hands[k], d = H.d.clone().normalize();
        const wrist = body.localToWorld(H.p.clone().addScaledVector(d, -0.062 * HAND));
        const shw = J['sh' + k].getWorldPosition(tmp.b);
        const pole = body.localToWorld(toB(shw).add(V3(s * 0.3, -0.12, -0.35)));
        ik2(J['sh' + k], J['el' + k], ARM_A * ws, ARM_B * ws, wrist, pole);
        aim(hd.hand, H.f.clone().applyQuaternion(bq), d.clone().applyQuaternion(bq));
        hd.curl(H.c);
      });
      // sword: sheathed -> in hand -> fallen
      const fallen = def > 0 && kd2 >= 0.5;
      const drawn = armed > 0.45 && !fallen;
      J.swordHand.visible = drawn; J.sheathHilt.visible = !drawn && !fallen; J.dropped.visible = fallen;

      // eyes blink; jhumkas swing
      if (t > nextBlink) { blink = 1; nextBlink = t + 2.2 + ((t * 7.3) % 3); }
      blink = Math.max(0, blink - 0.12);
      const lid = Math.sin(blink * PI);
      J.lids.forEach(l => { l.rotation.x = l.userData.base + lid * 0.95 + 0.3 * (kd3 + hitP * 0.5); });
      J.jhumka.forEach((j, i) => { j.rotation.z = Math.sin(t * 2.2 + i) * 0.06 - ang.head[2] * 0.8; j.rotation.x = -ang.head[0] * 0.8 + amp * Math.sin(ph * 2) * 0.1; });

      // cloth: dupatta and braid trail with motion, ghagra swings with the legs, flares in the spin, pools when kneeling
      const flare = Math.sin(PI * clamp(spin, 0, 1)) * 0.3 + strike * 0.04;
      const lift = 0.02 + amp * 0.1 + hitP * 0.08 + strike * 0.06 + flare * 0.25;
      J.cape.rotation.x = -(ang.spine[0] + ang.chest[0]) * 0.85 - kd2 * 0.05;
      const pa = capeG.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const bx = capeBase[i * 3], by = capeBase[i * 3 + 1], bz = capeBase[i * 3 + 2], s = -by / CAPE_L;
        pa.setZ(i, bz - s * s * lift + Math.sin(t * 2.3 + s * 4.5 + bx * 9) * 0.008 * s * (1 + amp * 2));
        pa.setX(i, bx + Math.sin(t * 1.7 + s * 3) * 0.005 * s);
      }
      pa.needsUpdate = true; capeG.computeVertexNormals();
      const bend = ang.spine[0] + ang.chest[0] + ang.neck[0] + ang.head[0];
      J.braid.rotation.set(-bend * 0.6 + lift * 0.8 + Math.sin(t * 1.9) * 0.02, 0, Math.sin(t * 1.3) * 0.02 - ang.head[2]);

      const pelY = 0.5 - drop, fR = -ang.hipR[0], fL = -ang.hipL[0];
      const sp = skirtG.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        let x = skirtBase[i * 3], y = skirtBase[i * 3 + 1], z = skirtBase[i * 3 + 2];
        const k = sstep(0.0, -0.36, y), wR = sstep(0.03, -0.05, x);
        const r = 1 + flare * k * k; x *= r; z *= r; y += flare * k * k * 0.06;
        z += k * 0.2 * (wR * fR + (1 - wR) * fL) + Math.sin(t * 1.3 + y * 8) * 0.003 * k;
        const yb = pelY + y;
        if (yb < 0.006) {   // fabric pools on the ground around her knees
          const ex = 0.006 - yb, rr = Math.hypot(x, z / ZS) || 1, g = 1 + ex * 1.1 / rr;
          x *= g; z *= g; y = 0.006 + ex * 0.04 - pelY;
        }
        sp.setXYZ(i, x, y, z);
      }
      sp.needsUpdate = true; skirtG.computeVertexNormals();
    }

    solve({ amp: 0, phase: 0 }, {}, 0);
    return { group: G, solve, ownsBody: true, height, joints: J, palette: P };
  }

  // ---------------------------------------------------------------- head
  function buildHead(J, M, P, S) {
    const H = J.head, hc = V3(0, 0.05, 0.006), Sx = 0.0435, Sy = 0.06, Sz = 0.052;
    // displacement of the unit sphere (soft brow, high cheekbones, small chin, tapered jaw)
    const skullD = (x, y, z) => {
      const ax = Math.abs(x), f = sstep(0.0, 0.6, z);
      let d = 0;
      d += 0.035 * gauss(x, y, 0, -0.82, 0.2, 0.13) * f;            // chin
      d += 0.045 * gauss(ax, y, 0.5, 0.02, 0.18, 0.14) * f;          // cheekbones
      d -= 0.05 * gauss(ax, y, 0.35, 0.17, 0.14, 0.085) * f;         // eye sockets
      d += 0.025 * gauss(ax, y, 0.33, 0.32, 0.25, 0.06) * f;         // soft brow
      d -= 0.035 * gauss(ax, y, 0.78, 0.2, 0.15, 0.2);               // temples
      d -= 0.02 * gauss(ax, y, 0.42, -0.32, 0.15, 0.15) * f;         // under the cheekbone
      d += 0.014 * gauss(x, y, 0, -0.45, 0.2, 0.1) * f;              // mouth
      return d;
    };
    const skull = new T.SphereGeometry(1, 44, 32);   // full resolution: the facial displacement needs it
    displace(skull, v => {
      const d = skullD(v.x, v.y, v.z);
      if (v.y < -0.2) v.x *= 1 - 0.22 * sstep(-0.2, -0.95, v.y);
      if (v.z < 0) v.z *= 1.06;
      v.multiplyScalar(1 + d); v.set(v.x * Sx, v.y * Sy, v.z * Sz).add(hc);
    });
    add(H, skull, M.skin);
    // front surface depth at (x, y) in head space, so features sit on the skin instead of floating
    const faceZ = (x, y) => {
      const ux = x / Sx, uy = (y - hc.y) / Sy, uz = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy));
      return uz * (1 + skullD(ux, uy, uz)) * Sz + hc.z;
    };

    // nose: slim bridge, small tip and alae
    add(H, sphere(1, 14, 10), M.skin, 0, hc.y - 0.008, faceZ(0, hc.y - 0.008) - 0.0028, -0.26, 0, 0, 0.0036, 0.0135, 0.0062);
    add(H, sphere(1, 12, 9), M.skin, 0, hc.y - 0.0185, faceZ(0, hc.y - 0.0185) + 0.0026, 0, 0, 0, 0.0036, 0.0031, 0.0033);
    [-1, 1].forEach(s => add(H, sphere(0.0025, 9, 7), M.skin, s * 0.0047, hc.y - 0.0195, faceZ(s * 0.0047, hc.y - 0.0195) + 0.0006));
    // full lips with a cupid's bow
    const ly = hc.y - 0.03;
    add(H, tube([[-0.0105, ly - 0.001, faceZ(-0.0105, ly) - 0.001], [-0.004, ly + 0.0015, faceZ(-0.004, ly) + 0.0006], [0, ly + 0.0005, faceZ(0, ly) + 0.0008],
      [0.004, ly + 0.0015, faceZ(0.004, ly) + 0.0006], [0.0105, ly - 0.001, faceZ(0.0105, ly) - 0.001]], 0.0019, { flat: 0.6, tubular: 14, radial: 8 }), S.lip);
    add(H, sphere(1, 14, 10), S.lip, 0, ly - 0.004, faceZ(0, ly - 0.004) - 0.0022, 0, 0, 0, 0.0085, 0.003, 0.0042);
    // eyes: proud of the socket, kohl lash line on the lid, winged corners, thin arched brows
    J.lids = [];
    [-1, 1].forEach(s => {
      const ex = s * 0.0155, ey = hc.y + 0.009, ez = hc.z + 0.04;
      add(H, sphere(0.0082, 16, 12), M.sclera, ex, ey, ez);
      add(H, new T.CircleGeometry(0.0044, 20), M.iris, ex, ey, ez + 0.0083);
      add(H, new T.CircleGeometry(0.0019, 12), M.pupil, ex, ey, ez + 0.0084);
      const lidU = joint(H, ex, ey, ez); lidU.userData.base = -0.72;
      add(lidU, sphere(0.0089, 16, 8, 0, PI * 2, 0, 1.25), M.skin);
      add(lidU, torus(0.0089 * 0.949, 0.0009, 4, 18, PI), S.kohl, 0, 0.0089 * 0.315, 0, PI / 2, 0, 0);
      const lidL = joint(H, ex, ey, ez); lidL.rotation.x = 0.25; add(lidL, sphere(0.0086, 16, 6, 0, PI * 2, 2.25, 0.85), M.skin);
      J.lids.push(lidU);
      add(H, tube([[s * 0.0225, ey + 0.0005, ez + 0.0045], [s * 0.0275, ey + 0.004, faceZ(s * 0.0275, ey + 0.004) + 0.0006]], [0.0011, 0.0003], { tubular: 4, radial: 4 }), S.kohl);
      const by = ey + 0.0155;
      add(H, tube([[s * 0.006, by, faceZ(s * 0.006, by) + 0.0006], [s * 0.016, by + 0.003, faceZ(s * 0.016, by + 0.003) + 0.0006], [s * 0.026, by + 0.0005, faceZ(s * 0.026, by + 0.0005) + 0.0004]],
        [0.0016, 0.0007], { flat: 0.5, tubular: 12, radial: 5 }), M.hair);
      add(H, sphere(1, 12, 10), M.skin, s * 0.0435, hc.y, hc.z - 0.006, 0, s * 0.3, 0, 0.006, 0.0155, 0.01);   // ear
    });
    // bindi
    const biy = hc.y + 0.0155;
    add(H, sphere(0.0024, 10, 8), S.glass, 0, biy, faceZ(0, biy) + 0.0004, 0, 0, 0, 1, 1, 0.35);

    // jhumka earrings (swing in the solver)
    J.jhumka = [];
    [-1, 1].forEach(s => {
      add(H, sphere(0.0028, 8, 6), M.goldPlain, s * 0.0465, hc.y - 0.013, hc.z - 0.002);
      const jg = joint(H, s * 0.048, hc.y - 0.016, hc.z - 0.002); J.jhumka.push(jg);
      add(jg, tube([[0, 0, 0], [0, -0.006, 0]], 0.0007, { tubular: 4, radial: 4 }), M.goldPlain);
      add(jg, lathe([[0.0068, -0.017], [0.006, -0.013], [0.0035, -0.008], [0.0001, -0.005]], 16), M.gold);
      add(jg, beads(ring(0.0066, 0.0066, -0.0175, 10), 0.0013, 11), M.pearl);
      add(jg, sphere(0.0024, 8, 6), M.pearl, 0, -0.021, 0);
    });
    // nath (nose ring) on the left nostril with a chain to the hair
    const nx = 0.0047, ny = hc.y - 0.0235, nz = faceZ(nx, hc.y - 0.0195) + 0.0008;
    add(H, torus(0.0075, 0.0007, 4, 28), M.goldPlain, nx + 0.001, ny, nz, 0, PI / 2 - 0.35, 0);
    add(H, beads([[nx + 0.0035, ny - 0.0055, nz + 0.001], [nx + 0.0055, ny - 0.0035, nz]], 0.0011, 3), M.pearl);
    add(H, sphere(0.0016, 8, 6), S.glass, nx + 0.0045, ny - 0.0068, nz + 0.0012);
    add(H, beads([[nx + 0.006, ny - 0.002, nz - 0.001], [0.022, hc.y - 0.026, faceZ(0.022, hc.y - 0.026) + 0.003], [0.036, hc.y - 0.02, hc.z + 0.024], [0.044, hc.y + 0.004, hc.z + 0.006]], 0.0008, 30), M.goldPlain);

    // hair: center-parted cap over the top and back, hairline framing the face
    const hair = sphere(1, 40, 22, 0, PI * 2, 0, 1.95);
    displace(hair, v => {
      const line = 0.5 - 0.55 * v.x * v.x;                                   // hairline: high at the part, low at the temples
      let k = 1.065 - 0.025 * Math.exp(-((v.x / 0.07) ** 2)) * sstep(0.2, 0.7, v.y) * sstep(-0.3, 0.3, v.z);   // center part
      if (v.z > 0.15 && v.y < line) k = 0.9;                                   // tucked under the skin below the hairline
      k += 0.02 * sstep(0.1, -0.6, v.z) * sstep(0.4, -0.2, v.y);              // fuller at the back where it gathers
      v.multiplyScalar(k); v.set(v.x * Sx, v.y * Sy, v.z * Sz * 1.04).add(hc);
    });
    add(H, hair, M.hair);

    // mukut: gold band with lotus-petal spires, tilted back on the crown of the head
    // band radii match the hair cap at 60% of the head height, so it sits on the hair and stands proud above it
    const cr = joint(H, 0, hc.y + 0.036, hc.z);
    const CR = 0.0468, CX = 0.8;
    add(cr, lathe([[CR, 0], [CR * 1.02, 0.006], [CR * 1.02, 0.014], [CR, 0.018]], 40, { smooth: false, xScale: CX }), M.gold);
    add(cr, beads(arc(CR * CX * 1.03, CR * 1.03, 0.001, -1.7, 1.7, 26), 0.0017, 26), M.pearl);
    for (let k = -3; k <= 3; k++) {
      const a = k * 0.38, h = 0.032 - Math.abs(k) * 0.0045, w = 0.0085 - Math.abs(k) * 0.0006;
      const m = add(cr, petal(w, h), M.gold, CR * CX * Math.sin(a), 0.014, CR * Math.cos(a));
      m.rotation.order = 'YXZ'; m.rotation.set(-0.12, a, 0);
      add(cr, sphere(0.0028 + (k ? 0 : 0.0016), 10, 8), M.jewel, CR * CX * 1.04 * Math.sin(a), 0.014 + h * 0.36, CR * 1.04 * Math.cos(a));
    }
    // maang tikka: chain down the part to a pendant on the forehead
    const ty = hc.y + 0.028, tz = faceZ(0, ty) + 0.0035;   // just below the hairline, above the bindi
    add(H, beads([[0, hc.y + 0.052, faceZ(0, hc.y + 0.052) + 0.004], [0, hc.y + 0.045, faceZ(0, hc.y + 0.045) + 0.0045], [0, ty + 0.005, tz]], 0.001, 10), M.goldPlain);
    add(H, sphere(0.0042, 12, 9), S.glass, 0, ty, tz, 0, 0, 0, 1, 1.15, 0.5);
    add(H, torus(0.0048, 0.0011, 5, 18), M.goldPlain, 0, ty, tz - 0.0005, 0, 0, 0, 1, 1.15, 1);
    add(H, sphere(0.0018, 8, 6), M.pearl, 0, ty - 0.0058, tz);
  }

  root.Characters = root.Characters || {};
  root.Characters.Maharani = { build, PALETTES };
})(window);
