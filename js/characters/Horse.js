// ===== Horse: war horse for the Ratha (reusable by the Ashwarohi) =====
// Same authoring units as the human characters (1 unit = 1.8 m): withers ~1.5 m, true leg proportions.
// Construction: lathed barrel shaped for withers, deep chest, tucked flank and haunches; arched neck with mane locks;
// head with jowl, eyes, nostrils, ears; jointed legs (forearm/gaskin, knee/hock, cannon, fetlock, pastern, hoof);
// two-piece tail; tack: bridle with gold rosettes and bit rings, chamfron, plume, breast collar with bells,
// withers pad (yoke seat), caparison with the house emblem, leg wraps.
// solve(gait, act, t): gait = { phase, amp } (walk blends into a transverse gallop as amp rises);
// act = { rear, hit, alert, low, charge, proud } 0..1. Idle: breathing, head and ear movement, tail swish,
// resting hind leg, occasional pawing.
(function (root) {
  'use strict';
  const T = root.THREE, K = root.CharacterKit;
  const { lathe, tube, displace, gauss, plate, beads, add, joint, sphere, torus } = K;
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, k) => a + (b - a) * k;

  const BODY_Y = 0.61;                       // hip pivot height (barrel centre 0.3 ahead of it)
  const FORE_A = 0.27, FORE_B = 0.17, HIND_A = 0.275, HIND_B = 0.21, PAST = 0.055;
  const NECK = [[0.15, -0.08], [0.138, 0.03], [0.115, 0.13], [0.09, 0.23], [0.075, 0.31], [0.07, 0.36]];
  const NECK_X = 0.56;
  const neckR = y => { for (let i = 1; i < NECK.length; i++) if (y <= NECK[i][1]) { const a = NECK[i - 1], b = NECK[i], k = (y - a[1]) / (b[1] - a[1]); return lerp(a[0], b[0], k); } return NECK[NECK.length - 1][0]; };
  const crestBulge = y => 0.025 * Math.sin(PI * clamp(y / 0.36, 0, 1));

  function materials(c) {
    const h = K.Tex.hair(31, 0);
    return {
      coat: K.std({ color: c.coat, map: h.map, bumpMap: h.bump, bumpScale: 0.0004, roughness: 0.5, metalness: 0 }),
      coat2: K.std({ color: c.coat2, map: h.map, bumpMap: h.bump, bumpScale: 0.0004, roughness: 0.55, metalness: 0 }),
      mane: K.std({ color: c.mane, map: h.map, bumpMap: h.bump, bumpScale: 0.001, roughness: 0.6, metalness: 0, side: T.DoubleSide }),
      hoof: K.std({ color: c.hoof, roughness: 0.35, metalness: 0.1 }),
      muzzle: K.std({ color: c.muzzle, roughness: 0.45, metalness: 0 }),
      eye: K.std({ color: 0x0d0805, roughness: 0.04, metalness: 0.3, envMapIntensity: 1.5 })
    };
  }

  // geometry shared by every horse (built once)
  // (one cached set per level of detail)
  const GEO = {};
  function geo(q) {
    if (GEO[q]) return GEO[q];
    const n = v => Math.max(5, Math.round(v * q));
    const g = {};
    g.foreUp = lathe([[0.072, 0.06], [0.068, -0.03], [0.054, -0.12], [0.038, -0.2], [0.03, -0.245], [0.031, -0.27]], n(16), { zScale: 1.15, xScale: 0.78 });
    g.hindUp = lathe([[0.1, 0.08], [0.104, 0.0], [0.09, -0.08], [0.066, -0.16], [0.045, -0.22], [0.035, -0.26], [0.036, -0.275]], n(18), { xScale: 0.62 });
    displace(g.hindUp, v => { if (v.z > 0) v.z += 0.02 * gauss(0, v.y, 0, -0.08, 1, 0.05); });   // stifle
    g.canF = lathe([[0.029, 0.01], [0.024, -0.035], [0.022, -FORE_B + 0.04], [0.026, -FORE_B]], n(12), { xScale: 0.8, zScale: 1.1 });
    g.canH = lathe([[0.029, 0.01], [0.024, -0.04], [0.023, -HIND_B + 0.04], [0.027, -HIND_B]], n(12), { xScale: 0.8, zScale: 1.1 });
    g.wrapF = lathe([[0.0265, -0.035], [0.028, -0.06], [0.0275, -0.11]], n(12), { smooth: false, xScale: 0.82, zScale: 1.1 });
    g.wrapH = lathe([[0.0265, -0.045], [0.0285, -0.08], [0.028, -0.14]], n(12), { smooth: false, xScale: 0.82, zScale: 1.1 });
    g.pastern = lathe([[0.023, 0.005], [0.02, -0.03], [0.021, -PAST]], n(10));
    g.hoof = lathe([[0.023, 0.0], [0.029, -0.025], [0.034, -0.05], [0.0005, -0.051]], n(12), { zScale: 1.1 });
    return (GEO[q] = g);
  }

  function build(M, HM, o) {
    o = o || {};
    const G = new T.Group(); G.name = 'Horse';
    // o.lod (0..1] lowers segment counts on every horse mesh (the Ratha's two-horse team uses it)
    const q = o.lod || 1, n = v => Math.max(5, Math.round(v * q));
    const J = {}, GE = geo(q);
    J.body = joint(G, 0, BODY_Y, 0, 'barrel');

    // --- barrel: lathe along z (tail -z, chest +z), shaped by displacement ---
    const BODY = [[0.001, -0.47], [0.075, -0.455], [0.135, -0.415], [0.172, -0.345], [0.186, -0.25], [0.18, -0.12], [0.172, 0.0], [0.176, 0.12], [0.184, 0.22], [0.176, 0.31], [0.145, 0.385], [0.085, 0.44], [0.001, 0.462]];
    const bg = lathe(BODY, n(40)); bg.rotateX(PI / 2);
    displace(bg, v => {
      const up = Math.max(0, v.y) / 0.18;
      v.x *= 0.86 + 0.08 * gauss(0, v.z, 0, -0.3, 1, 0.12);                       // haunches
      v.y += 0.045 * gauss(v.x, v.z, 0, 0.3, 0.07, 0.08) * up;                    // withers
      v.y -= 0.012 * gauss(0, v.z, 0, 0.05, 1, 0.14) * up;                        // back
      if (v.y < 0) { v.y *= 1 - 0.12 * sstep(0.05, -0.3, v.z); v.z += 0.03 * sstep(0.25, 0.4, v.z) * Math.min(1, -v.y / 0.12); }   // tucked flank, deep chest
      v.x += Math.sign(v.x) * 0.012 * gauss(v.y, v.z, -0.02, 0.28, 0.08, 0.07);  // shoulder
    });
    const barrel = add(J.body, bg, HM.coat, 0, 0, 0.3); barrel.userData.dynamic = true;

    // --- neck, mane ---
    J.neck = joint(J.body, 0, 0.07, 0.6, 'neck'); J.neck.rotation.x = 0.6;
    const ng = lathe(NECK, n(28), { xScale: NECK_X });
    displace(ng, v => { if (v.z < 0) v.z -= crestBulge(v.y); });
    add(J.neck, ng, HM.coat);
    const crest = []; for (let i = 0; i <= 8; i++) { const y = -0.03 + i * 0.048; crest.push([0, y, -(neckR(y) + crestBulge(y)) + 0.004]); }
    add(J.neck, tube(crest, [0.016, 0.011], { tubular: 16, radial: 6 }), HM.mane);
    for (let i = 0; i < 9; i++) {
      const y = 0.0 + i * 0.04, r = neckR(y) + crestBulge(y), xw = neckR(y) * NECK_X;
      const pt = (ph, out, dy) => [-(xw + out) * Math.sin(ph), y + dy, -(r + out) * Math.cos(ph)];
      add(J.neck, tube([pt(0, 0.004, 0.01), pt(0.8, 0.008, -0.025), pt(1.25, 0.01, -0.07)], [0.017, 0.004], { flat: 0.35, tubular: 8, radial: 6 }), HM.mane);
    }

    // --- head ---
    J.head = joint(J.neck, 0, 0.345, -0.01, 'head'); J.head.rotation.x = 0.4;
    const hg = lathe([[0.001, -0.035], [0.048, -0.028], [0.07, 0.0], [0.074, 0.05], [0.064, 0.11], [0.052, 0.17], [0.046, 0.23], [0.048, 0.28], [0.04, 0.315], [0.001, 0.333]], n(28));
    hg.rotateX(PI / 2);
    displace(hg, v => {
      v.x *= lerp(0.78, 0.62, clamp(v.z / 0.3, 0, 1));
      if (v.y > 0) v.y *= 0.82;                                                            // flat forehead and face
      else v.y -= 0.03 * gauss(0, v.z, 0, 0.04, 1, 0.06) * Math.min(1, -v.y / 0.04);       // round jowl
    });
    add(J.head, hg, HM.coat);
    add(J.head, sphere(1, n(16), n(10)), HM.muzzle, 0, -0.006, 0.292, 0, 0, 0, 0.03, 0.036, 0.042);
    [-1, 1].forEach(s => {
      add(J.head, sphere(1, 10, 8), HM.eye, s * 0.02, 0.006, 0.322, 0, 0, 0, 0.007, 0.011, 0.006);      // nostril
      add(J.head, sphere(1, n(12), n(10)), HM.eye, s * 0.05, 0.03, 0.075, 0, 0, 0, 0.01, 0.013, 0.014);      // eye
      add(J.head, sphere(1, 10, 6, 0, PI * 2, 0, 1.2), HM.coat, s * 0.049, 0.036, 0.075, 0, 0, -s * 0.5, 0.012, 0.012, 0.016);   // brow
      const ear = J['ear' + (s < 0 ? 'R' : 'L')] = joint(J.head, s * 0.032, 0.05, -0.005);
      ear.rotation.set(-0.85, 0, -s * 0.12); ear.scale.setScalar(0.72);
      add(ear, lathe([[0.017, 0], [0.019, 0.018], [0.013, 0.045], [0.001, 0.068]], 12, { zScale: 0.55 }), HM.coat);
      // bridle: cheek straps, rosettes, bit ring
      add(J.head, tube([[s * 0.058, 0.0, 0.015], [s * 0.05, 0.0, 0.12], [s * 0.036, -0.005, 0.225]], 0.004, { tubular: 8, radial: 5 }), M.leather);
      add(J.head, sphere(0.008, 8, 6), M.goldPlain, s * 0.06, 0.0, 0.015);
      const bit = J['bit' + (s < 0 ? 'R' : 'L')] = joint(J.head, s * 0.036, -0.012, 0.255);
      add(bit, torus(0.009, 0.0018, 5, 12), M.goldPlain, 0, 0, 0, 0, PI / 2, 0);
    });
    add(J.head, tube([[-0.024, -0.03, 0.29], [0, -0.034, 0.326], [0.024, -0.03, 0.29]], 0.0018, { tubular: 6, radial: 4 }), HM.eye);   // mouth
    const loop = (z, rx, ry, n) => { const p = []; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; p.push([Math.cos(a) * rx, Math.sin(a) * ry, z]); } return p; };
    add(J.head, tube(loop(0.225, 0.034, 0.05, 14), 0.004, { closed: true, tubular: n(28), radial: 5 }), M.leather);   // noseband
    add(J.head, tube(loop(0.012, 0.06, 0.075, 16), 0.0045, { closed: true, tubular: n(32), radial: 5 }), M.leather);  // headstall
    add(J.head, beads([[-0.052, 0.04, 0.025], [0, 0.064, 0.035], [0.052, 0.04, 0.025]], 0.0042, 9), M.goldPlain);   // browband
    add(J.head, plate(0.05, 0.15, 0.004, 0.012), M.gold, 0, 0.052, 0.135, -PI / 2 + 0.14, 0, 0);                    // chamfron
    add(J.head, sphere(0.009, 10, 8), M.jewel, 0, 0.058, 0.09);
    add(J.head, tube([[0, 0.062, -0.012], [0, 0.072, 0.035], [0, 0.058, 0.085]], [0.012, 0.003], { flat: 0.4, tubular: 8, radial: 6 }), HM.mane);   // forelock
    // plume (kalgi) between the ears
    const pl = joint(J.head, 0, 0.068, -0.02); pl.rotation.x = -1.0;
    add(pl, lathe([[0.004, 0], [0.012, 0.012], [0.008, 0.024]], 10), M.gold);
    [-0.25, 0, 0.25].forEach(rz => {
      const f = add(pl, tube([[0, 0.02, 0], [0, 0.07, -0.006], [0, 0.12, -0.022], [0, 0.15, -0.05]], u => 0.012 * Math.sin(PI * Math.min(1, u * 1.1)) + 0.002, { flat: 0.3, tubular: n(12), radial: n(6) }), M.feather);
      f.rotation.z = rz;
    });

    // --- tack on the body (joint frame: barrel centre at z 0.3) ---
    const collar = [[-0.152, 0.09, 0.62], [-0.132, 0.0, 0.7], [-0.072, -0.05, 0.75], [0, -0.062, 0.766], [0.072, -0.05, 0.75], [0.132, 0.0, 0.7], [0.152, 0.09, 0.62]];
    add(J.body, tube(collar, 0.013, { flat: 0.45, tubular: n(24), radial: n(6) }), M.velvet);
    add(J.body, beads(collar.slice(1, 6).map(p => [p[0] * 1.06, p[1] - 0.018, p[2] + 0.012]), 0.0085, 9), M.goldPlain);   // bells
    J.withers = joint(J.body, 0, 0.24, 0.6);
    add(J.body, sphere(1, n(16), n(8), 0, PI * 2, 0, PI / 2), M.velvet, 0, 0.205, 0.6, 0, 0, 0, 0.095, 0.05, 0.1);
    add(J.body, torus(0.094, 0.004, 5, n(24)), M.gold, 0, 0.205, 0.6, PI / 2, 0, 0, 1, 1.05, 1);
    add(J.body, tube(loop(0.48, 0.163, 0.192, 18).map(p => [p[0], p[1] - 0.01, p[2]]), 0.011, { closed: true, flat: 0.4, tubular: n(36), radial: 5 }), M.leather);   // girth
    // caparison (jhool) over the back
    const jg = new T.CylinderGeometry(0.196, 0.196, 0.34, 20, 1, true, 1.3, 3.68); jg.rotateX(PI / 2); jg.scale(0.88, 1, 1);
    add(J.body, jg, M.fabric, 0, 0.004, 0.3);
    [-1, 1].forEach(s => {
      const x = s * 0.196 * 0.88 * Math.sin(1.3), y = 0.004 - 0.196 * Math.cos(1.3);
      add(J.body, tube([[x, y, 0.13], [x, y, 0.47]], 0.005, { tubular: 4, radial: 5 }), M.gold);
      add(J.body, beads([[x * 1.01, y - 0.014, 0.14], [x * 1.01, y - 0.014, 0.46]], 0.0075, 6), M.goldPlain);
      add(J.body, new T.CircleGeometry(0.042, n(24)), M.insignia, s * 0.17, 0.05, 0.3, 0, s * PI / 2, 0);
      add(J.body, torus(0.043, 0.004, 5, n(28)), M.gold, s * 0.171, 0.05, 0.3, 0, s * PI / 2, 0);
    });

    // --- tail ---
    J.tail = joint(J.body, 0, 0.11, -0.13); 
    const dock = [[0, 0.01, 0.02], [0, -0.01, -0.03], [0, -0.06, -0.06], [0, -0.13, -0.075]];
    add(J.tail, tube(dock, [0.026, 0.02], { tubular: n(10), radial: n(8) }), HM.coat);
    add(J.tail, tube(dock.map(p => [p[0], p[1], p[2] - 0.006]), [0.028, 0.03], { flat: 0.7, tubular: n(10), radial: n(8) }), HM.mane);
    add(J.tail, torus(0.027, 0.005, 5, 14), M.fabric2, 0, -0.04, -0.05, PI / 2 - 0.6, 0, 0);
    J.tail2 = joint(J.tail, 0, -0.125, -0.075);
    add(J.tail2, tube([[0, 0, 0], [0, -0.08, -0.01], [0, -0.18, 0.0], [0, -0.3, 0.02]], u => 0.022 + 0.022 * Math.sin(PI * Math.min(1, u * 1.2)), { flat: 0.55, tubular: n(14), radial: n(8) }), HM.mane);

    // --- legs ---
    const mkLeg = (fore, s) => {
      const key = (fore ? 'f' : 'h') + (s < 0 ? 'R' : 'L');
      const top = J[key] = joint(J.body, s * (fore ? 0.095 : 0.1), fore ? -0.07 : -0.03, fore ? 0.57 : 0);
      add(top, fore ? GE.foreUp : GE.hindUp, HM.coat);
      if (fore) add(top, sphere(0.04, n(10), n(8)), HM.coat, 0, -0.11, -0.035);
      const mid = J[key + 'k'] = joint(top, 0, -(fore ? FORE_A : HIND_A), 0);
      add(mid, sphere(1, n(10), n(8)), HM.coat, 0, 0, 0, 0, 0, 0, fore ? 0.028 : 0.029, fore ? 0.032 : 0.034, fore ? 0.034 : 0.036);
      if (!fore) add(mid, sphere(0.02, 8, 6), HM.coat, 0, 0.012, -0.03);
      add(mid, fore ? GE.canF : GE.canH, HM.coat2);
      add(mid, fore ? GE.wrapF : GE.wrapH, M.fabric2);
      add(mid, torus(0.028, 0.0025, 5, n(16)), M.gold, 0, fore ? -0.035 : -0.045, 0, PI / 2, 0, 0, 0.82, 1.1, 1);
      const fet = J[key + 'f'] = joint(mid, 0, -(fore ? FORE_B : HIND_B), 0);
      add(fet, sphere(0.027, n(10), n(8)), HM.coat2);
      add(fet, GE.pastern, HM.coat2);
      const hoof = J[key + 'h'] = joint(fet, 0, -PAST, 0);
      add(hoof, GE.hoof, HM.hoof);
    };
    [-1, 1].forEach(s => { mkLeg(true, s); mkLeg(false, s); });

    const sd = o.seed || 0;
    // phase offsets [walk, gallop]
    const OFF = { fL: [PI / 2, 2.3], fR: [PI * 1.5, 2.9], hL: [0, 0], hR: [PI, 0.6] };

    function solve(g, a, t) {
      const amp = g.amp || 0, ph = g.phase || 0;
      const gw = clamp((amp - 0.35) / 0.4, 0, 1);
      const R = clamp(a.rear || 0, 0, 1), hit = a.hit || 0, alert = a.alert || 0, low = a.low || 0, charge = a.charge || 0, proud = a.proud || 0;
      const idle = (1 - clamp(amp * 3, 0, 1)) * (1 - R);
      const paw = Math.pow(Math.max(0, Math.sin(t * 0.6 + sd * 2.1)), 12) * idle;
      const leg = k => {
        const fore = k[0] === 'f', p = ph + lerp(OFF[k][0], OFF[k][1], gw);
        return [-Math.sin(p) * amp * lerp(0.3, fore ? 0.6 : 0.5, gw), Math.pow(Math.max(0, Math.cos(p)), 1.3) * amp * lerp(0.7, fore ? 1.5 : 1.1, gw)];
      };
      ['fR', 'fL'].forEach(k => {
        let [sw, lift] = leg(k);
        if (k === 'fR') { lift += paw * 1.1; sw -= paw * 0.35; }
        sw = lerp(sw, k === 'fL' ? -0.45 : -0.6, R) - charge * 0.1; lift = lerp(lift, k === 'fL' ? 1.4 : 1.65, R);
        J[k].rotation.set(sw, 0, 0); J[k + 'k'].rotation.set(lift, 0, 0); J[k + 'f'].rotation.set(-0.45 + lift * 0.55, 0, 0); J[k + 'h'].rotation.set(0.45, 0, 0);
      });
      ['hR', 'hL'].forEach(k => {
        let [sw, lift] = leg(k);
        if (k === 'hR') lift += 0.28 * idle;      // resting hind leg
        const hip = lerp(0.18 + sw, 0.53, R), hock = lerp(-0.18 - lift * 0.8, 0.57, R), fet = lerp(-0.45 + lift * 0.5, -0.75, R);
        J[k].rotation.set(hip, 0, 0); J[k + 'k'].rotation.set(hock, 0, 0); J[k + 'f'].rotation.set(fet, 0, 0); J[k + 'h'].rotation.set(0.45, 0, 0);
      });
      const pitch = -0.8 * R * (1 + 0.04 * Math.sin(t * 3)) + Math.sin(ph * 2) * 0.05 * gw * amp - hit * 0.06 + charge * 0.05;
      J.body.rotation.set(pitch, 0, Math.sin(ph) * 0.02 * amp * (1 - gw));
      J.body.position.set(0, BODY_Y + Math.abs(Math.sin(ph)) * 0.025 * amp * (0.4 + gw) - 0.02 * R - 0.01 * idle * 0.28, 0);
      const br = Math.sin(t * 1.7 + sd);
      barrel.scale.set(1 + br * 0.008, 1 + br * 0.008, 1);
      const nod = Math.sin(ph * 2 + 0.6) * amp * lerp(0.05, 0.12, gw);
      const look = Math.sin(t * 0.37 + sd) * 0.12 * idle + Math.sin(t * 0.9 + sd) * 0.03;
      const nx = 0.6 + nod + 0.12 * gw * amp - 0.28 * alert - 0.3 * hit + 0.45 * low - 0.15 * proud + 0.15 * charge + 0.25 * R;
      const hx = 0.4 - 0.05 * gw * amp - 0.12 * alert - 0.15 * hit + 0.15 * low + 0.22 * proud - 0.1 * charge + 0.25 * R;
      J.neck.rotation.set(nx, look, 0);
      J.head.rotation.set(hx + Math.sin(t * 0.8 + sd) * 0.03 * idle, look * 0.6, Math.sin(t * 0.5 + sd) * 0.03);
      [J.earR, J.earL].forEach((e, i) => { const s = i ? 1 : -1; e.rotation.set(-0.85 + 0.35 * alert - 0.4 * low - 0.2 * charge, 0, -s * (0.12 + 0.3 * Math.pow(Math.max(0, Math.sin(t * 1.3 + i * 2 + sd)), 6) + 0.5 * low)); });
      J.tail.rotation.set(0.15 + 0.75 * gw * amp + 0.4 * R + 0.3 * hit, 0, Math.sin(t * 1.25 + sd) * 0.18 * (1 - gw * amp));
      J.tail2.rotation.set(0.2 * gw * amp + Math.sin(t * 1.7 + sd) * 0.05, 0, Math.sin(t * 1.25 + sd - 0.8) * 0.2);
    }
    solve({ amp: 0, phase: 0 }, {}, 0);
    return { group: G, J, solve };
  }

  root.Characters = root.Characters || {};
  root.Characters.Horse = { build, materials, BODY_Y };
})(window);
