// ===== Ratha (Rook) =====
// Epic-era war chariot: two yoked war horses, a charioteer (sarathi) at the reins and a standing archer (rathi)
// with a long recurve bow. Authored at true size in the Maharaja's units (1 unit = 1.8 m), then scaled to the board.
// Construction: twelve-spoked wheels with iron tyres and bronze naves; lacquered car with a curved front parapet
// bearing the house emblem, gilded rails and finials, side quivers; pole and yoke resting on the horses' withers;
// dhvaja banner with the house emblem; reins from the bits to the charioteer's hands.
// Animation (shared action channels):
//   idle (horses breathe, paw, swish; banner stirs; archer scans), royal (salute, horses collected),
//   travel (wheels roll by distance; walk -> gallop), turning, draw (arrow from the quiver, nocked),
//   guard (archer crouches behind the parapet at half draw), windup (full draw), strike (loose + charge),
//   rear (horses rear, car tips back), hit (jolt), alert (check), victory (bow raised),
//   defeat (right wheel breaks away, car crashes onto the axle, banner snaps, crew thrown to their knees).
(function (root) {
  'use strict';
  const T = root.THREE, K = root.CharacterKit, C = root.Characters;
  const { lathe, tube, plate, rectOutline, beads, add, joint, merge, V3, sphere, torus } = K;
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;

  const RS = 0.55;              // authoring -> board scale
  const WR = 0.36;              // wheel radius
  const FLOOR = 0.4;            // top of the car floor
  const TRACK = 0.37;           // hub distance from the centre line
  const HX = 0.21, HZ = 0.55;   // horse placement (hip pivots)
  const ZSHIFT = -0.645;        // centres the whole team on the pedestal
  const YOKE_Y = C.Horse.BODY_Y + 0.24;
  const PR = 0.3, PZ = -0.04, PA = 1.0, PH = 0.27;   // front parapet: radius, centre z, half angle, height
  const BL = 0.38;              // bow half length

  const MJ = C.Maharaja.PALETTES;
  const PALETTES = {
    white: Object.assign({}, MJ.white, { grey: 0.05, fabric2: 0xcf8a20, turban: 0xcf8a20, turban2: 0x8a1320,
      wood: 0x8a5a32, lacquer: 0x8a1320, bow: 0x5a1a12,
      horse: { coat: 0xe8e2d6, coat2: 0xbdb5a8, mane: 0xf3efe6, hoof: 0x4a4038, muzzle: 0x6a5e56 } }),
    black: Object.assign({}, MJ.black, { grey: 0.05, fabric2: 0x1d6e6a, turban: 0x1d6e6a, turban2: 0x1a1e48, trousers: 0x2b2531,
      wood: 0x4a3020, lacquer: 0x1a1e48, bow: 0x14141c,
      horse: { coat: 0x2b1e17, coat2: 0x120d0a, mane: 0x0e0a08, hoof: 0x1e1915, muzzle: 0x221a16 } })
  };

  function woodTex() {
    return K.memo('ratha-wood', () => {
      const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
      g.fillStyle = '#c8a27a'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 70; i++) {
        const y = (i * 37) % 256; g.strokeStyle = `rgba(70,40,20,${0.12 + (i % 5) * 0.04})`; g.lineWidth = 1 + (i % 3);
        g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 3); g.stroke();
      }
      const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; return t;
    });
  }

  // place a unit cylinder (height 1 along +y) so it spans world points a -> b
  const _a = V3(0, 0, 0), _b = V3(0, 0, 0), _d = V3(0, 0, 0), UP = V3(0, 1, 0);
  function span(mesh, wa, wb) {
    const p = mesh.parent, a = p.worldToLocal(_a.copy(wa)), b = p.worldToLocal(_b.copy(wb));
    _d.subVectors(b, a); const L = _d.length() || 1e-4;
    mesh.position.addVectors(a, b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(UP, _d.divideScalar(L));
    mesh.scale.set(1, L, 1);
  }
  function rod(parent, r, mat) { const m = add(parent, new T.CylinderGeometry(r, r, 1, 5, 1), mat); m.userData.dynamic = true; return m; }

  // recurve bow in the grip frame: limbs along +-z, string on the +y side (towards the archer)
  function buildBow(M, S) {
    const g = new T.Group(), limbs = [];
    add(g, lathe([[0.008, -0.04], [0.011, -0.03], [0.011, 0.03], [0.008, 0.04]], 10), M.leather);
    [1, -1].forEach(dir => {
      const lj = joint(g, 0, 0, dir * 0.035), pts = [];
      for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push([0, 0.13 * u * u - 0.05 * Math.pow(Math.max(0, (u - 0.8) / 0.2), 2), dir * u * (BL - 0.035)]); }
      add(lj, tube(pts, u => 0.011 * (1 - 0.55 * u) + 0.002, { binormal: [1, 0, 0], flat: 0.55, tubular: 20, radial: 6 }), S.bow);
      [3, 6].forEach(i => add(lj, torus(0.0105 - i * 0.0006, 0.0018, 4, 12), M.gold, pts[i][0], pts[i][1], pts[i][2]));
      const tip = joint(lj, pts[10][0], pts[10][1], pts[10][2]);
      add(tip, sphere(0.005, 8, 6), M.gold);
      limbs.push({ root: lj, tip, dir });
    });
    return { group: g, limbs };
  }
  function buildArrow(M, S) {
    const g = new T.Group();
    add(g, new T.CylinderGeometry(0.0032, 0.0032, 0.4, 5).rotateX(PI / 2).translate(0, 0, 0.2), S.shaft);
    add(g, new T.ConeGeometry(0.008, 0.035, 4).rotateX(PI / 2).translate(0, 0, 0.415), M.steel);
    [0, 2.09, 4.19].forEach(a => add(g, new T.BoxGeometry(0.0012, 0.012, 0.05), M.feather, Math.sin(a) * 0.005, Math.cos(a) * 0.005, 0.04, 0, 0, -a));
    return g;
  }

  function build(side) {
    const P = PALETTES[side] || PALETTES.white, M = K.materials(P), HM = C.Horse.materials(P.horse);
    const S = {
      wood: K.std({ color: P.wood, map: woodTex(), roughness: 0.62, metalness: 0 }),
      lacquer: K.std({ color: 0xffffff, map: K.Tex.brocade(P.lacquer, P.zari, 29, false), roughness: 0.38, metalness: 0.2, side: T.DoubleSide }),
      bow: K.std({ color: P.bow, roughness: 0.3, metalness: 0.25 }),
      shaft: K.std({ color: 0xcaa476, roughness: 0.6, metalness: 0 }),
      string: K.std({ color: 0xe8dcc0, roughness: 0.7, metalness: 0 })
    };
    const ft = K.Tex.insignia(P.emblem, P.zari, P.fabric).clone(); ft.wrapS = ft.wrapT = T.ClampToEdgeWrapping; ft.needsUpdate = true;
    S.flag = K.std({ color: 0xffffff, map: ft, roughness: 0.8, metalness: 0.05, side: T.DoubleSide });

    const G = new T.Group(); G.name = 'Ratha-' + side;
    const body = joint(G, 0, 0, 0, 'body'); body.scale.setScalar(RS);
    const R0 = joint(body, 0, 0, ZSHIFT, 'team');
    const J = {};

    // ---------------------------------------------------------------- wheels (shared geometry)
    const sp = [], st = [];
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * PI * 2;
      sp.push(new T.CylinderGeometry(0.009, 0.013, WR - 0.08, 6).translate(0, 0.05 + (WR - 0.08) / 2, 0).rotateX(a));
      st.push(new T.SphereGeometry(0.009, 6, 4).translate(0, WR - 0.03, 0).rotateX(a + 0.001));
    }
    const W = { spokes: merge(sp), studs: merge(st), hub: lathe([[0.03, -0.075], [0.05, -0.05], [0.058, -0.01], [0.058, 0.01], [0.05, 0.05], [0.03, 0.075]], 20).rotateZ(PI / 2) };
    const wheel = (parent, s) => {
      add(parent, torus(WR - 0.026, 0.026, 6, 40), S.wood, 0, 0, 0, 0, PI / 2, 0, 1, 1, 0.9);
      add(parent, torus(WR - 0.003, 0.007, 4, 40), M.steel, 0, 0, 0, 0, PI / 2, 0, 1, 1, 3.2);
      add(parent, W.spokes, S.wood); add(parent, W.studs, M.gold); add(parent, W.hub, M.bronze);
      add(parent, torus(0.13, 0.006, 4, 28), M.gold, s * 0.012, 0, 0, 0, PI / 2, 0);
      add(parent, sphere(0.018, 10, 8), M.jewel, s * 0.085, 0, 0);
    };

    // ---------------------------------------------------------------- car (tilts over the left hub)
    J.tilt = joint(R0, TRACK, WR, 0, 'tilt');
    J.car = joint(J.tilt, -TRACK, -WR, 0, 'car');
    const car = J.car;
    add(car, plate(0.58, 0.48, 0.035, 0.03), S.wood, 0, FLOOR - 0.0175, 0, PI / 2, 0, 0);
    add(car, tube(rectOutline(0.58, 0.48, 0.03, 3).map(p => [p[0], FLOOR - 0.002, -p[1]]), 0.008, { closed: true, tubular: 48, radial: 5 }), M.gold);
    add(car, new T.CylinderGeometry(0.022, 0.022, 2 * TRACK + 0.06, 10), M.bronze, 0, WR, 0, 0, 0, PI / 2);
    add(car, new T.BoxGeometry(0.05, 0.03, 0.46), S.wood, 0, FLOOR - 0.05, 0);
    // front parapet with gilded bands and the house emblem
    add(car, lathe([[PR, 0], [PR, PH]], 24, { smooth: false, phiStart: -PA, phiLength: 2 * PA, zScale: 0.95 }), S.lacquer, 0, FLOOR, PZ);
    const arcPts = (y, r, n) => { const p = []; for (let i = 0; i <= n; i++) { const f = -PA + 2 * PA * i / n; p.push([r * Math.sin(f), FLOOR + y, PZ + r * Math.cos(f) * 0.95]); } return p; };
    add(car, tube(arcPts(PH, PR, 16), 0.011, { tubular: 32, radial: 6 }), M.gold);
    add(car, tube(arcPts(0.13, PR + 0.003, 16), 0.005, { tubular: 32, radial: 5 }), M.gold);
    add(car, tube(arcPts(0.008, PR + 0.003, 16), 0.006, { tubular: 32, radial: 5 }), M.gold);
    add(car, beads(arcPts(0.2, PR + 0.006, 16), 0.005, 13), M.jewel);
    const ez = PZ + PR * 0.95 + 0.004;
    add(car, new T.CircleGeometry(0.06, 28), M.insignia, 0, FLOOR + 0.135, ez);
    add(car, torus(0.062, 0.006, 5, 32), M.gold, 0, FLOOR + 0.135, ez);
    [-1, 1].forEach(s => {
      const x = s * PR * Math.sin(PA), z = PZ + PR * 0.95 * Math.cos(PA);
      add(car, new T.CylinderGeometry(0.012, 0.014, PH + 0.05, 8), M.gold, x, FLOOR + (PH + 0.05) / 2, z);
      add(car, new T.ConeGeometry(0.018, 0.04, 8), M.gold, x, FLOOR + PH + 0.07, z);
      add(car, sphere(0.012, 10, 8), M.jewel, x, FLOOR + PH + 0.05, z);
      // side rail, side board, rear post
      add(car, tube([[x, FLOOR + PH, z], [s * 0.275, FLOOR + 0.2, -0.05], [s * 0.275, FLOOR + 0.16, -0.22]], 0.009, { tubular: 14, radial: 5 }), M.gold);
      add(car, plate(0.33, 0.1, 0.012, 0.01), S.lacquer, s * 0.277, FLOOR + 0.06, -0.06, 0, PI / 2, 0);
      add(car, new T.CylinderGeometry(0.01, 0.012, 0.17, 8), M.gold, s * 0.275, FLOOR + 0.085, -0.22);
      add(car, sphere(0.014, 10, 8), M.gold, s * 0.275, FLOOR + 0.175, -0.22);
      // side quiver with arrows
      const q = joint(car, s * 0.305, FLOOR - 0.02, 0.06); q.rotation.set(-0.25, 0, -s * 0.2);
      add(q, lathe([[0.03, -0.02], [0.034, 0.05], [0.036, 0.2], [0.04, 0.24]], 14), M.leather);
      [0.02, 0.22].forEach(y => add(q, torus(0.036, 0.003, 5, 16), M.gold, 0, y, 0, PI / 2, 0, 0));
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2, x2 = Math.cos(a) * 0.018, z2 = Math.sin(a) * 0.018;
        add(q, new T.CylinderGeometry(0.003, 0.003, 0.08, 4), S.shaft, x2, 0.27, z2);
        add(q, new T.BoxGeometry(0.0012, 0.035, 0.014), M.feather, x2, 0.29, z2, 0, a, 0); }
    });
    J.poleRoot = joint(car, 0, FLOOR - 0.035, 0.26);
    add(car, sphere(0.03, 10, 8), M.gold, 0, FLOOR - 0.035, 0.255);
    J.wheelL = joint(car, TRACK, WR, 0); J.spinL = joint(J.wheelL); wheel(J.spinL, 1);
    J.wheelR = joint(R0, -TRACK, WR, 0); J.spinR = joint(J.wheelR); wheel(J.spinR, -1);

    // ---------------------------------------------------------------- dhvaja (banner)
    J.flagPole = joint(car, 0.235, FLOOR, -0.2);
    add(J.flagPole, new T.CylinderGeometry(0.009, 0.011, 1.0, 8).translate(0, 0.5, 0), M.gold);
    add(J.flagPole, lathe([[0.0001, 0], [0.02, 0.01], [0.024, 0.03], [0.012, 0.05], [0.016, 0.06], [0.003, 0.09], [0.0001, 0.1]], 14), M.gold, 0, 1.0, 0);
    add(J.flagPole, sphere(0.012, 10, 8), M.jewel, 0, 1.05, 0);
    J.flag = joint(J.flagPole, 0, 0.94, 0);
    const FW = 0.3, FH = 0.17;
    const flagG = new T.PlaneGeometry(FW, FH, 12, 5).translate(-FW / 2, -FH / 2, 0);
    { const p = flagG.attributes.position, uv = flagG.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        let x = p.getX(i); const y = p.getY(i), k = clamp((-x - 0.2) / 0.1, 0, 1), dy = Math.abs(y + FH / 2);
        if (dy < 0.045) x += k * 0.06 * (1 - dy / 0.045);          // swallowtail
        p.setX(i, x);
        uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * (FW / FH) * 1.25, 0.5 + (uv.getY(i) - 0.5) * 1.25);
      } }
    flagG.rotateY(-PI / 2);                                         // streams back along -z
    const flag = add(J.flag, flagG, S.flag); flag.userData.dynamic = true;
    const flagBase = Float32Array.from(flagG.attributes.position.array);

    // ---------------------------------------------------------------- crew
    const archer = C.Warrior.build(M, P, { kind: 'archer', lod: 0.7 });
    archer.group.position.set(0.1, FLOOR, -0.1); car.add(archer.group);
    const sarathi = C.Warrior.build(M, P, { kind: 'charioteer', lod: 0.7 });
    sarathi.group.position.set(-0.12, FLOOR, 0.06); car.add(sarathi.group);
    const bow = buildBow(M, S);
    J.bowHand = bow.group; archer.hands.L.grip.add(bow.group);
    J.bowDrop = buildBow(M, S).group; J.bowDrop.position.set(0.12, FLOOR + 0.012, 0.0); J.bowDrop.rotation.set(-PI / 2, 0.3, 0); J.bowDrop.visible = false; car.add(J.bowDrop);
    J.arrow = buildArrow(M, S); J.arrow.visible = false; car.add(J.arrow);
    const strings = [rod(car, 0.0016, S.string), rod(car, 0.0016, S.string)];

    // ---------------------------------------------------------------- horses, yoke, pole, reins
    const horses = [-1, 1].map((s, i) => {
      const h = C.Horse.build(M, HM, { seed: i * 3 + (side === 'white' ? 1 : 2), lod: 0.5 });
      h.group.position.set(s * HX, 0, HZ); R0.add(h.group); return h;
    });
    J.yoke = joint(R0, 0, YOKE_Y, HZ + 0.6);
    add(J.yoke, tube([[-0.33, -0.05, 0], [-0.25, 0.0, 0], [0, 0.022, 0], [0.25, 0.0, 0], [0.33, -0.05, 0]], 0.016, { tubular: 20, radial: 6 }), S.wood);
    [-1, 1].forEach(s => { add(J.yoke, sphere(0.022, 10, 8), M.gold, s * 0.335, -0.055, 0); add(J.yoke, torus(0.018, 0.004, 5, 14), M.gold, s * 0.2, 0.003, 0, 0, PI / 2, 0); });
    add(J.yoke, torus(0.02, 0.005, 5, 14), M.gold, 0, 0.02, 0, 0, PI / 2, 0);
    J.yokeSocket = joint(J.yoke, 0, 0.0, -0.01);
    const pole = rod(R0, 0.02, S.wood);
    const reins = []; for (let i = 0; i < 8; i++) reins.push(rod(R0, 0.0028, M.leather));

    const height = (FLOOR + 1.12) * RS;
    const tmp = { s: V3(0, 0, 0), a: V3(0, 0, 0), u: V3(0, 0, 0), l: V3(0, 0, 0), g: V3(0, 0, 0) };
    const tgt = (H, p, f, d, c, w) => { if (w <= 0) return; H.p.lerp(p, w); H.f.lerp(f, w); H.d.lerp(d, w); H.c = lerp(H.c, c, w); };
    const wp = o => o.getWorldPosition(V3(0, 0, 0));

    // ---------------------------------------------------------------- pose solver
    function solve(loco, act, t) {
      const A = k => act[k] || 0;
      const amp = loco.amp || 0, ph = (loco.phase || 0) * 2.2, dist = loco.dist || 0;
      const def = A('defeat'), vic = A('victory'), hit = A('hit'), alert = A('alert'), royal = A('royal'), rear = A('rear');
      const guard = A('guard'), wind = A('windup'), strike = A('strike'), draw = A('draw');
      const kd1 = sstep(0, 0.3, def), kd2 = sstep(0.2, 0.65, def), kd3 = sstep(0.6, 1, def);
      const armed = clamp(Math.max(draw, wind, guard, strike, alert * 0.6), 0, 1) * (1 - kd1);
      const reach = armed < 0.45 ? Math.sin(PI * clamp(armed / 0.45, 0, 1)) : 0;
      const ready = sstep(0.45, 1, armed);
      const released = strike > 0.15;
      const ws = body.getWorldScale(tmp.s).x;

      // horses
      const panic = Math.sin(PI * clamp(def / 0.55, 0, 1));
      horses.forEach((h, i) => h.solve({ phase: ph + i * 0.35, amp }, {
        rear: clamp(Math.max(rear, panic * 0.7), 0, 1), hit: hit * (1 - kd2), alert: Math.max(alert, guard * 0.5), low: kd3 * 0.8,
        charge: strike * (1 - kd1), proud: royal }, t + i * 1.7));
      G.updateMatrixWorld(true);

      // yoke rides on the withers; the car pitches with it
      const wa = R0.worldToLocal(wp(horses[0].J.withers)), wb = R0.worldToLocal(wp(horses[1].J.withers));
      J.yoke.position.addVectors(wa, wb).multiplyScalar(0.5);
      J.yoke.rotation.set(0, 0, Math.atan2(wb.y - wa.y, wb.x - wa.x));
      const lift = J.yoke.position.y - YOKE_Y;
      const crash = sstep(0.25, 0.6, def), jolt = Math.sin(PI * clamp((def - 0.55) / 0.15, 0, 1)) * 0.04;
      J.tilt.rotation.set(-clamp(lift * 0.35, -0.05, 0.2) - hit * 0.05 + Math.sin(ph * 2) * 0.012 * amp, 0, crash * 0.47 - jolt);
      J.tilt.position.set(TRACK, WR + Math.abs(Math.sin(ph)) * 0.008 * amp, -hit * 0.02);

      // wheels roll by distance; the right wheel breaks away and falls flat
      const roll = dist / (WR * ws);
      J.spinL.rotation.x = roll;
      const wbk = sstep(0.05, 0.35, def), fa = sstep(0.25, 0.7, def) * PI / 2;
      J.spinR.rotation.x = roll + wbk * 1.2;
      J.wheelR.position.set(-TRACK - 0.14 * wbk - WR * Math.sin(fa) * 0.95, 0.025 + (WR - 0.025) * Math.cos(fa), 0.05 * wbk);
      J.wheelR.rotation.set(0, -0.3 * wbk, fa);

      // banner: leans back at speed, snaps in defeat, cloth waves
      const snap = sstep(0.35, 0.65, def);
      J.flagPole.rotation.set(-0.12 * amp + snap * 0.5, 0, -snap * 0.9);
      const fp = flagG.attributes.position;
      for (let i = 0; i < fp.count; i++) {
        const bx = flagBase[i * 3], by = flagBase[i * 3 + 1], bz = flagBase[i * 3 + 2], d = -bz / FW;
        fp.setX(i, bx + Math.sin(t * 6.5 + bz * 20) * 0.025 * d * (0.4 + amp * 0.8 + vic * 0.5));
        fp.setY(i, by - d * d * 0.05 * (1 - amp) * (0.3 + snap));
      }
      fp.needsUpdate = true; flagG.computeVertexNormals();
      G.updateMatrixWorld(true);

      // ---- archer ----
      const br = Math.sin(t * 1.5), ride = 0.5 + 0.5 * Math.sin(ph * 2);
      const aimW = ready * (1 - royal) * (1 - vic);
      const full = clamp(Math.max(wind, guard * 0.6), 0, 1);
      const g = guard * (1 - kd1);
      const an = archer.zeroAng();
      const addA = (k, v, w) => { const a = an[k]; for (let i = 0; i < 3; i++) a[i] += v[i] * w; };
      const mixA = (k, v, w) => { const a = an[k]; for (let i = 0; i < 3; i++) a[i] = lerp(a[i], v[i], w); };
      an.hipR = [-0.06 * amp * ride, 0, -0.07]; an.hipL = [-0.06 * amp * ride, 0, 0.07]; an.ankR = [0, 0, 0.07]; an.ankL = [0, 0, -0.07];
      an.kneeR = [0.12 * amp * ride, 0, 0]; an.kneeL = [0.12 * amp * ride, 0, 0];
      an.chest = [-0.04 + br * 0.01, 0, 0];
      an.head = [-0.02, Math.sin(t * 0.31) * 0.25 * (1 - aimW) * (1 - alert), 0];
      addA('spine', [0, -0.3, 0], aimW); addA('chest', [0, -0.62 - 0.1 * strike, 0], aimW); addA('head', [0, 0.92, 0], aimW);
      addA('chest', [0, 0.25, 0], alert * (1 - aimW)); addA('head', [-0.08, 0.45, 0], alert * (1 - aimW));
      addA('hipR', [-0.8, 0, 0], g); addA('hipL', [-0.8, 0, 0], g); addA('kneeR', [1.3, 0, 0], g); addA('kneeL', [1.3, 0, 0], g);
      addA('ankR', [-0.5, 0, 0], g); addA('ankL', [-0.5, 0, 0], g); addA('spine', [0.15, 0, 0], g);
      addA('spine', [-0.2, 0, 0], hit); addA('head', [-0.2, 0, 0], hit); addA('chest', [0, 0, 0.08], hit);
      addA('chest', [-0.12, 0, 0], vic); addA('head', [-0.2, 0, 0], vic);
      addA('chest', [-0.05, 0, 0], royal); addA('head', [-0.06, 0, 0], royal);
      addA('spine', [-0.15, 0, 0], kd1 * (1 - kd2));
      mixA('hipR', [-0.08, 0, 0.02], kd2); mixA('kneeR', [1.62, 0, 0], kd2); mixA('ankR', [0.6, 0, 0], kd2);
      mixA('hipL', [-1.45, 0, -0.05], kd2); mixA('kneeL', [1.42, 0, 0], kd2); mixA('ankL', [0, 0, 0], kd2);
      mixA('spine', [0.2 + 0.15 * kd3, 0, 0.1], kd2); mixA('chest', [0.12, 0, 0], kd2); mixA('head', [0.25 + 0.3 * kd3, 0, 0], kd2);
      let drop = 0.012 * amp * ride + 0.094 * g; drop = lerp(drop, 0.225, kd2);
      archer.setBody(an, [0, 0.5 - drop, 0]);

      const toB = w => archer.body.worldToLocal(w.clone());
      const shL = toB(wp(archer.J.shL));
      const L = { p: V3(0.19, 0.5, 0.06), f: V3(0, 1, 0.08), d: V3(0, -0.15, 1), c: 0.9 };
      tgt(L, V3(0.2, 0.66, 0.12), V3(0, 1, 0), V3(0, 0, 1), 0.9, royal);
      tgt(L, V3(0.09, 0.7, 0.3), V3(0.3, 1, 0.1), V3(0, -0.15, 1), 0.9, ready * (1 - royal) * (1 - vic));
      tgt(L, shL.clone().add(V3(0, 0.01, 0.335)), V3(0.12, 1, 0), V3(0, 0.03, 1), 0.9, aimW * full);
      tgt(L, V3(0.24, 0.64, 0.0), V3(0.3, 1, 0), V3(0.5, -0.5, 0.5), 0.9, hit * (1 - aimW));
      tgt(L, V3(0.12, 1.05, 0.12), V3(1, 0, 0), V3(0, 1, 0.3), 0.9, vic);
      tgt(L, V3(0.17, 0.27, 0.06), V3(0, 0, 1), V3(0.3, -1, 0), 0.9, kd2);
      archer.arm('L', L);

      // bow flex and the nock point
      const drawAmt = released ? 0 : ready * lerp(0.1, 1, full);
      bow.limbs.forEach(l => { l.root.rotation.x = -l.dir * drawAmt * 0.22; });
      bow.group.updateMatrixWorld(true);
      const tipU = wp(bow.limbs[0].tip), tipL = wp(bow.limbs[1].tip), grip = wp(bow.group);
      const restMid = tipU.clone().add(tipL).multiplyScalar(0.5);
      const anchor = archer.J.head.localToWorld(V3(-0.026, 0.008, 0.045));
      const nock = restMid.clone().lerp(anchor, drawAmt);
      const holdW = ready * (1 - royal) * (1 - vic);
      const nB = toB(nock), toward = toB(grip).sub(nB).normalize();
      const R = { p: V3(-0.17, 0.52, 0.05), f: V3(0, 0, 1), d: V3(0.1, -1, 0.15), c: 0.4, pole: V3(-0.3, -0.12, -0.35) };
      tgt(R, V3(-0.09, 0.93, -0.1), V3(0, 0, -1), V3(0, 1, -0.2), 0.6, reach);
      tgt(R, nB, V3(0, 1, 0), toward, 0.8, holdW * (released ? 0 : 1));
      tgt(R, toB(anchor).add(V3(-0.06, 0.03, -0.09)), V3(0, 1, 0), V3(0.3, 0.2, 1), 0.15, holdW * (released ? 1 : 0));
      tgt(R, V3(0.0, 0.82, 0.11), V3(0, 1, 0), V3(1, 0, 0.2), 1, royal);
      tgt(R, V3(-0.14, 1.06, 0.1), V3(0, 0, 1), V3(0, 1, 0.15), 1, vic);
      tgt(R, V3(-0.24, 0.7, -0.02), V3(-0.3, 0.6, -0.3), V3(-0.3, -0.8, 0), 1, hit * (1 - holdW));
      tgt(R, V3(0.02, 0.29, 0.2), V3(0.3, 0, 1), V3(0, -1, 0.4), 0.5, kd2);
      R.pole.lerp(V3(-0.35, 0.25, -0.3), holdW);
      archer.arm('R', R);
      const nocked = holdW > 0.5 && !released && kd1 < 0.2;
      const nockW = nocked ? wp(archer.hands.R.grip) : restMid;
      span(strings[0], tipU, nockW); span(strings[1], nockW, tipL);
      J.arrow.visible = nocked;
      if (nocked) { J.arrow.position.copy(car.worldToLocal(nockW.clone())); J.arrow.lookAt(grip); }
      J.bowHand.visible = kd2 < 0.45; J.bowDrop.visible = kd2 >= 0.45;
      strings.forEach(s => { s.visible = kd2 < 0.45; });

      // ---- charioteer ----
      const sn = sarathi.zeroAng();
      const back = Math.max(alert, rear * 0.8, guard * 0.4);
      sn.hipR = [-0.16, 0, -0.06]; sn.hipL = [-0.16, 0, 0.06]; sn.kneeR = [0.2 + 0.1 * amp * ride, 0, 0]; sn.kneeL = [0.2 + 0.1 * amp * ride, 0, 0];
      sn.ankR = [-0.04, 0, 0.06]; sn.ankL = [-0.04, 0, -0.06];
      sn.spine = [0.12 + 0.15 * strike - 0.18 * back - 0.2 * hit - 0.1 * royal, 0, 0];
      sn.chest = [0.04 + br * 0.008, 0, 0];
      sn.head = [-0.12 - 0.05 * back, Math.sin(t * 0.27 + 1) * 0.12 * (1 - amp), 0];
      const sm = (k, v, w) => { const a = sn[k]; for (let i = 0; i < 3; i++) a[i] = lerp(a[i], v[i], w); };
      sm('hipR', [-0.08, 0, 0.02], kd2); sm('kneeR', [1.62, 0, 0], kd2); sm('ankR', [0.6, 0, 0], kd2);
      sm('hipL', [-1.45, 0, -0.05], kd2); sm('kneeL', [1.42, 0, 0], kd2); sm('ankL', [0, 0, 0], kd2);
      sm('spine', [0.3 + 0.15 * kd3, 0, -0.08], kd2); sm('head', [0.3 + 0.2 * kd3, 0, 0], kd2);
      sarathi.setBody(sn, [0, lerp(0.49 - 0.012 * amp * ride, 0.275, kd2), 0]);
      [['R', -1], ['L', 1]].forEach(([k, s]) => {
        const H = { p: V3(s * 0.075, 0.6, 0.25), f: V3(0, 1, 0.2), d: V3(0, -0.25, 1), c: 0.95 };
        tgt(H, V3(s * 0.08, 0.68, 0.14), V3(0, 1, 0.3), V3(0, -0.1, 1), 0.95, back);
        tgt(H, V3(s * 0.07, 0.56, 0.34), V3(0, 1, 0.1), V3(0, -0.3, 1), 0.95, strike);
        if (k === 'R') tgt(H, V3(-0.13, 1.02, 0.1), V3(0, 0, 1), V3(0, 1, 0.1), 1, vic);
        tgt(H, V3(s * 0.1, 0.32, 0.18), V3(0, 1, 0.3), V3(0, -0.6, 1), 0.6, kd2);
        sarathi.arm(k, H);
      });

      // reins (bits -> hands, slight sag), pole (car -> yoke)
      const hw = [wp(sarathi.hands.R.grip), wp(sarathi.hands.L.grip)];
      horses.forEach((h, i) => [h.J.bitR, h.J.bitL].forEach((b, k) => {
        const a = wp(b), e = hw[i], m = a.clone().lerp(e, 0.5); m.y -= (0.02 + 0.1 * kd2) * ws;
        span(reins[i * 4 + k * 2], a, m); span(reins[i * 4 + k * 2 + 1], m, e);
      }));
      span(pole, wp(J.poleRoot), wp(J.yokeSocket));
    }

    solve({ amp: 0, phase: 0, dist: 0 }, {}, 0);
    // close-up framing (offset, target, fov) in world units relative to the rig
    const k = RS, az = ZSHIFT;
    const views = {
      face: [[0.32, 0.04, 0.42], [0.06, (FLOOR + 0.93) * k, (-0.1 + az) * k], 26],
      armour: [[-0.42, 0.12, 0.55], [-0.06, (FLOOR + 0.5) * k, (0.06 + az) * k], 30],
      sword: [[-0.55, 0.08, 0.38], [-HX * k, 0.5 * k * 1.75, (HZ + 0.95 + az) * k], 30],
      hands: [[-0.62, 0.14, 0.3], [-TRACK * k, WR * k, az * k], 32]
    };
    const labels = { royal: 'Salute', walk: 'Charge (gallop)', draw: 'Nock arrow', guard: 'Defensive stance', attack: 'Loose and charge',
      block: 'Impact', defeat: 'Defeat: wheel breaks' };
    return { group: G, solve, ownsBody: true, height, joints: J, palette: P, views, labels };
  }

  root.Characters = root.Characters || {};
  root.Characters.Ratha = { build, PALETTES };
})(window);
