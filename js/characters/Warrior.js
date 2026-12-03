// ===== Warrior: mid-detail human for crews and riders =====
// Ratha archer (rathi) and charioteer (sarathi); reusable later for riders and foot soldiers.
// Same skeleton and authoring units as the Maharaja (1 unit = 1.8 m) with lighter meshes, because these figures
// are seen smaller. The owner authors poses: setBody(angles, pelvisPos) for FK, then arm('R'|'L', target) for IK.
//   archer:     lamellar kavacha with the house emblem, pauldrons, leather bracers, greaves, gilded kirita helmet
//               with aventail and plume, short beard, quiver on the back
//   charioteer: brocade angarkha with cross-strap, wrapped shins, pagri with a peacock feather
(function (root) {
  'use strict';
  const T = root.THREE, K = root.CharacterKit, MP = root.Characters.Maharaja.parts;
  const { lathe, tube, displace, gauss, plate, beads, add, joint, ik2, aim, V3, sphere, torus } = K;
  const { makeHand, withRepeat, ellipse } = MP;
  const PI = Math.PI;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const ARM_A = 0.185, ARM_B = 0.155;
  const KEYS = ['pelvis', 'spine', 'chest', 'neck', 'head', 'hipR', 'hipL', 'kneeR', 'kneeL', 'ankR', 'ankL'];
  const ZERO = [0, 0, 0];
  const zeroAng = () => { const a = {}; KEYS.forEach(k => a[k] = [0, 0, 0]); return a; };

  let peacock = null;
  function build(M, P, o) {
    o = o || {};
    const kind = o.kind || 'archer';
    // o.lod < 1 lowers curved-surface segment counts (Ratha crew, seen small and half hidden by the car)
    const q = o.lod || 1, n = v => Math.max(5, Math.round(v * q));
    // 'archer' and 'cavalry' wear the lamellar kavacha and kirita helmet; 'charioteer' and 'foot' the angarkha and pagri
    const archer = kind === 'archer' || kind === 'cavalry', bowman = kind === 'archer', foot = kind === 'foot';
    const S = { skirt: withRepeat(M.fabricBorder, 3, 1), sleeve: withRepeat(M.fabric, 1.5, 1), coat: withRepeat(M.fabric, 2, 1.4), lam: withRepeat(M.lamellar, 2.5, 1.6) };
    const G = new T.Group(); G.name = 'Warrior-' + (archer ? 'archer' : 'charioteer');
    const body = joint(G, 0, 0, 0, 'body'), J = {};
    J.pelvis = joint(body, 0, 0.5, 0, 'pelvis');
    const zs = 0.86;

    // --- jama skirt, belt, sash ---
    const skirtG = lathe([[0.152, -0.2], [0.142, -0.15], [0.124, -0.07], [0.109, 0.0], [0.093, 0.05], [0.086, 0.075]], n(32), { zScale: 0.95 });
    displace(skirtG, v => { const a = Math.atan2(v.z, v.x), k = sstep(0.0, -0.2, v.y), f = 1 + 0.035 * Math.sin(a * 18) * k; v.x *= f; v.z *= f; });
    const skirt = add(J.pelvis, skirtG, S.skirt);
    add(J.pelvis, lathe([[0.091, 0.04], [0.095, 0.05], [0.095, 0.075], [0.091, 0.085]], n(32), { zScale: zs, smooth: false }), M.gold);
    add(J.pelvis, plate(0.04, 0.03, 0.005, 0.01), M.goldPlain, 0, 0.062, 0.095 * zs + 0.003);

    // --- legs ---
    [-1, 1].forEach(s => {
      const key = s < 0 ? 'R' : 'L';
      const hip = J['hip' + key] = joint(J.pelvis, s * 0.055, -0.02, 0);
      add(hip, lathe([[0.05, 0.02], [0.052, -0.03], [0.046, -0.1], [0.038, -0.17], [0.033, -0.225]], n(16)), M.trousers);
      const knee = J['knee' + key] = joint(hip, 0, -0.225, 0);
      add(knee, sphere(0.034, n(12), n(8)), M.trousers);
      add(knee, lathe([[0.035, -0.01], [0.037, -0.05], [0.033, -0.1], [0.027, -0.16], [0.025, -0.2]], n(16)), archer ? M.armour : M.fabric2);
      add(knee, torus(0.036, 0.002, 5, 20), M.gold, 0, -0.02, 0, PI / 2, 0, 0);
      add(knee, torus(0.0255, 0.002, 5, 20), M.gold, 0, -0.195, 0, PI / 2, 0, 0);
      if (!archer) [-0.07, -0.12].forEach(y => add(knee, torus(0.033 - (y + 0.07) * 0.1, 0.0022, 5, 18), M.leather, 0, y, 0, PI / 2, 0, 0));
      const ank = J['ank' + key] = joint(knee, 0, -0.21, 0);
      const fs = new T.Shape();
      fs.moveTo(-0.035, -0.045); fs.lineTo(0.1, -0.045); fs.quadraticCurveTo(0.125, -0.045, 0.13, -0.03); fs.quadraticCurveTo(0.142, -0.016, 0.134, -0.006);
      fs.lineTo(0.12, -0.02); fs.quadraticCurveTo(0.07, -0.02, 0.02, 0.0); fs.lineTo(-0.025, 0.004); fs.quadraticCurveTo(-0.048, -0.01, -0.035, -0.045);
      const fg = new T.ExtrudeGeometry(fs, { depth: 0.044, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1, curveSegments: 3 });
      fg.translate(0, 0, -0.022); fg.rotateY(-PI / 2);
      displace(fg, v => { v.x *= 1 - 0.5 * clamp((v.z - 0.04) / 0.09, 0, 1); });
      add(ank, fg, M.velvet);
    });

    // --- torso ---
    J.spine = joint(J.pelvis, 0, 0.07, 0, 'spine');
    J.chest = joint(J.spine, 0, 0.1, 0, 'chest');
    const cuir = lathe([[0.088, -0.135], [0.092, -0.09], [0.098, -0.03], [0.106, 0.04], [0.11, 0.09], [0.102, 0.128], [0.08, 0.152], [0.05, 0.166]], n(36), { zScale: 0.74 });
    add(J.chest, cuir, archer ? S.lam : S.coat);
    add(J.chest, tube(ellipse(0.089, 0.089 * 0.74, -0.135, n(32)), 0.003, { closed: true, tubular: n(40), radial: 5 }), M.gold);
    add(J.chest, lathe([[0.074, 0.128], [0.064, 0.147], [0.05, 0.162], [0.045, 0.17]], n(28), { zScale: 0.8 }), M.gold);
    if (archer) {
      add(J.chest, new T.CircleGeometry(0.036, 24), M.insignia, 0, 0.03, 0.086, -0.08, 0, 0);
      add(J.chest, torus(0.037, 0.0035, 5, 28), M.gold, 0, 0.03, 0.085, -0.08, 0, 0);
    }
    if (bowman) {
      // quiver on the back, mouth over the right shoulder
      const qv = J.quiver = joint(J.chest, -0.04, 0.0, -0.09); qv.rotation.set(-0.15, 0, 0.35);
      add(qv, lathe([[0.022, -0.17], [0.026, -0.12], [0.028, 0.05], [0.03, 0.1], [0.031, 0.12]], 14), M.leather);
      [-0.12, 0.08, 0.115].forEach(y => add(qv, torus(0.029, 0.0025, 5, 16), M.gold, 0, y, 0, PI / 2, 0, 0));
      [[-0.012, -0.006], [0.01, -0.01], [0, 0.012], [-0.014, 0.012], [0.014, 0.008]].forEach(([x, z], i) => {
        add(qv, new T.CylinderGeometry(0.0025, 0.0025, 0.07, 4), M.leather, x, 0.15, z);
        add(qv, new T.BoxGeometry(0.0015, 0.03, 0.012), M.feather, x, 0.17 + (i % 2) * 0.006, z, 0, i, 0);
      });
      add(J.chest, tube([[-0.085, 0.13, 0.03], [-0.02, 0.06, 0.088], [0.06, -0.06, 0.082], [0.09, -0.12, 0.04]], 0.006, { flat: 0.35, tubular: 12, radial: 5 }), M.leather);
    } else if (archer) {
      // cavalry: gilded scarf knotted at the throat
      add(J.chest, tube([[-0.06, 0.15, 0.03], [0, 0.135, 0.075], [0.06, 0.15, 0.03]], 0.009, { flat: 0.4, tubular: 12, radial: 5 }), M.fabric2);
      add(J.chest, sphere(0.011, 8, 6), M.fabric2, 0, 0.128, 0.078);
    } else {
      if (foot) {
        // quilted vest: stitched bands over the angarkha, katar dagger in the sash
        [[-0.09, 0.093], [-0.04, 0.098], [0.01, 0.104], [0.06, 0.109]].forEach(([y, r]) => add(J.chest, tube(ellipse(r, r * 0.74, y, 28), 0.0028, { closed: true, tubular: 36, radial: 4 }), M.fabric2));
        const kt = joint(J.pelvis, 0.05, 0.07, 0.082); kt.rotation.set(0.1, 0, -0.5);
        add(kt, new T.BoxGeometry(0.022, 0.03, 0.008), M.goldPlain);
        add(kt, new T.ConeGeometry(0.012, 0.06, 4).translate(0, -0.045, 0), M.leather, 0, 0, 0, 0, PI / 4, 0, 1, 1, 0.45);
        add(kt, sphere(0.005, 6, 4), M.goldPlain, 0, -0.075, 0);
      }
      add(J.chest, tube([[0.085, 0.13, 0.03], [0.02, 0.06, 0.088], [-0.06, -0.06, 0.082], [-0.09, -0.12, 0.04]], 0.008, { flat: 0.3, tubular: 12, radial: 5 }), M.fabric2);
      if (!foot) add(J.chest, beads([[-0.05, 0.14, 0.05], [0, 0.11, 0.085], [0.05, 0.14, 0.05]], 0.0035, 15), M.pearl);
    }

    // --- arms ---
    const hands = {};
    [-1, 1].forEach(s => {
      const key = s < 0 ? 'R' : 'L';
      const sh = J['sh' + key] = joint(J.chest, s * 0.118, 0.135, -0.005);
      add(sh, lathe([[0.036, 0.012], [0.038, -0.02], [0.035, -0.08], [0.03, -0.14], [0.027, -0.185]], n(16)), S.sleeve);
      if (archer) {
        add(sh, sphere(0.045, n(16), n(8), 0, PI * 2, 0, 1.35), M.armour, s * 0.004, 0.0, 0, 0, 0, s * 0.2, 1, 0.75, 0.95);
        add(sh, torus(0.044, 0.0025, 5, 24), M.gold, s * 0.008, -0.007, 0, PI / 2, s * 0.2, 0, 1, 0.95, 1);
      }
      const el = J['el' + key] = joint(sh, 0, -ARM_A, 0);
      add(el, sphere(0.028, n(10), n(8)), S.sleeve);
      add(el, lathe([[0.03, -0.01], [0.031, -0.04], [0.028, -0.08], [0.024, -0.13], [0.023, -0.15]], n(16)), archer ? M.leather : M.skin);
      add(el, torus(0.024, 0.002, 5, 18), M.gold, 0, -0.145, 0, PI / 2, 0, 0);
      hands[key] = makeHand(el, s, M, ARM_B);
    });

    // --- neck, head ---
    J.neck = joint(J.chest, 0, 0.165, -0.004, 'neck');
    add(J.neck, lathe([[0.036, -0.012], [0.034, 0.016], [0.034, 0.042]], n(16), { zScale: 0.95 }), M.skin);
    J.head = joint(J.neck, 0, 0.038, 0.006, 'head');
    buildHead(J, M, P, archer, foot, n);

    // ---------------------------------------------------------------- posing API
    const tmp = { s: V3(0, 0, 0), b: V3(0, 0, 0) };
    function setBody(ang, pelvisPos) {
      KEYS.forEach(k => { const a = (ang && ang[k]) || ZERO; J[k].rotation.set(a[0], a[1], a[2]); });
      const p = pelvisPos || [0, 0.5, 0]; J.pelvis.position.set(p[0], p[1], p[2]);
      // the jama flares over a raised thigh instead of letting it poke through
      const fR = Math.max(0, -J.hipR.rotation.x), fL = Math.max(0, -J.hipL.rotation.x), bk = Math.max(0, J.hipR.rotation.x, J.hipL.rotation.x);
      const fl = Math.min(1.2, Math.max(fR, fL));
      skirt.scale.set(1 + 0.12 * fl, 1 - 0.1 * fl, 1 + 0.45 * fl + 0.25 * bk);
      skirt.position.z = 0.03 * fl - 0.015 * bk;
      G.updateMatrixWorld(true);
    }
    // H = { p, f, d, c, pole } in body space: p grip point, f hand +z (thumb side), d finger direction, c curl
    function arm(key, H) {
      const s = key === 'R' ? -1 : 1, hd = hands[key], d = H.d.clone().normalize();
      const ws = body.getWorldScale(tmp.s).x;
      const wrist = body.localToWorld(H.p.clone().addScaledVector(d, -0.062));
      const shw = J['sh' + key].getWorldPosition(tmp.b);
      const pole = body.localToWorld(body.worldToLocal(shw.clone()).add(H.pole || V3(s * 0.3, -0.12, -0.35)));
      ik2(J['sh' + key], J['el' + key], ARM_A * ws, ARM_B * ws, wrist, pole);
      const bq = body.getWorldQuaternion(new T.Quaternion());
      aim(hd.hand, H.f.clone().applyQuaternion(bq), d.applyQuaternion(bq));
      hd.curl(H.c);
      hd.hand.updateMatrixWorld(true);
    }
    setBody(zeroAng(), null);
    return { group: G, body, J, hands, setBody, arm, zeroAng, toBody: w => body.worldToLocal(w.clone()) };
  }

  // ---------------------------------------------------------------- head
  function buildHead(J, M, P, archer, foot, n) {
    const H = J.head, hc = V3(0, 0.055, 0.006), Sx = 0.046, Sy = 0.064, Sz = 0.055;
    const skull = new T.SphereGeometry(1, n(28), n(20));
    displace(skull, v => {
      const ax = Math.abs(v.x), y = v.y, f = sstep(0, 0.6, v.z); let d = 0;
      d += 0.05 * gauss(v.x, y, 0, -0.8, 0.24, 0.15) * f;
      d += 0.05 * gauss(ax, y, 0.5, 0, 0.18, 0.14) * f;
      d -= 0.06 * gauss(ax, y, 0.35, 0.17, 0.14, 0.09) * f;
      d += 0.05 * gauss(ax, y, 0.33, 0.31, 0.25, 0.06) * f;
      d -= 0.04 * gauss(ax, y, 0.78, 0.2, 0.15, 0.2);
      d += 0.03 * gauss(ax, y, 0.62, -0.6, 0.18, 0.15) * f;
      if (y < -0.25) v.x *= 1 - 0.15 * sstep(-0.25, -0.95, y);
      if (v.z < 0) v.z *= 1.07;
      v.multiplyScalar(1 + d); v.set(v.x * Sx, v.y * Sy, v.z * Sz).add(hc);
    });
    add(H, skull, M.skin);
    add(H, sphere(1, 12, 10), M.skin, 0, hc.y - 0.006, hc.z + 0.048, -0.2, 0, 0, 0.006, 0.018, 0.0095);
    add(H, sphere(0.0052, 10, 8), M.skin, 0, hc.y - 0.02, hc.z + 0.0555);
    add(H, tube([[-0.011, hc.y - 0.034, hc.z + 0.05], [0, hc.y - 0.032, hc.z + 0.054], [0.011, hc.y - 0.034, hc.z + 0.05]], 0.0024, { flat: 0.8, tubular: 10, radial: 6 }), M.lip);
    [-1, 1].forEach(s => {
      const ex = s * 0.0165, ey = hc.y + 0.011, ez = hc.z + 0.043;
      add(H, sphere(0.0082, 12, 10), M.sclera, ex, ey, ez);
      add(H, new T.CircleGeometry(0.0045, 14), M.iris, ex, ey, ez + 0.0083);
      add(H, new T.CircleGeometry(0.0019, 10), M.pupil, ex, ey, ez + 0.0084);
      const lid = joint(H, ex, ey, ez); lid.rotation.x = -0.6; add(lid, sphere(0.009, 14, 6, 0, PI * 2, 0, 1.25), M.skin);
      add(H, tube([[s * 0.006, ey + 0.015, hc.z + 0.05], [s * 0.018, ey + 0.018, hc.z + 0.048], [s * 0.03, ey + 0.014, hc.z + 0.04]], [0.003, 0.0015], { flat: 0.5, tubular: 10, radial: 6 }), M.hair);
      add(H, sphere(1, 10, 8), M.skin, s * 0.047, hc.y + 0.002, hc.z - 0.006, 0, s * 0.3, 0, 0.0065, 0.017, 0.011);
      add(H, torus(0.0055, 0.0015, 5, 12), M.goldPlain, s * 0.049, hc.y - 0.016, hc.z - 0.004, 0, PI / 2, 0);
      add(H, tube([[s * 0.002, hc.y - 0.027, hc.z + 0.057], [s * 0.016, hc.y - 0.03, hc.z + 0.053], [s * 0.028, hc.y - 0.028, hc.z + 0.046], [s * 0.034, hc.y - 0.018, hc.z + 0.041]], u => 0.0042 * (1 - u * 0.75), { flat: 0.7, tubular: 14, radial: 6 }), M.hair);
    });
    const shell = (phi0, phiL, th0, thL, sc) => {
      const g = sphere(1, n(28), n(12), phi0, phiL, th0, thL);
      displace(g, v => { v.multiplyScalar(sc); if (v.y < -0.3) v.x *= 1 - 0.13 * sstep(-0.3, -0.95, v.y); v.set(v.x * Sx, v.y * Sy, v.z * Sz).add(hc); });
      add(H, g, M.hair);
    };
    if (archer) shell(PI / 2 - 1.7, 3.4, 2.15, 0.95, 1.06);       // short beard
    shell(PI / 2 + 1.6, PI * 2 - 3.2, 0.9, 1.1, 1.04);              // nape hair

    if (archer) {
      // kirita helmet: gilded cone over a bronze brow band, aventail, plume
      const tb = joint(H, 0, hc.y + 0.028, hc.z - 0.004); tb.rotation.x = -0.06;
      add(tb, lathe([[0.056, 0], [0.058, 0.018], [0.054, 0.045], [0.042, 0.075], [0.026, 0.1], [0.012, 0.125], [0.004, 0.15], [0.0001, 0.16]], n(28), { xScale: 0.9 }), M.gold);
      add(tb, lathe([[0.059, -0.004], [0.061, 0.004], [0.061, 0.018], [0.059, 0.024]], n(28), { smooth: false, xScale: 0.9 }), M.bronze);
      const band = []; for (let i = 0; i <= 14; i++) { const a = -1.5 + i / 14 * 3; band.push([0.062 * 0.9 * Math.sin(a), 0.01, 0.062 * Math.cos(a)]); }
      add(tb, beads(band, 0.0026, 15), M.jewel);
      [-0.45, 0, 0.45].forEach(a => add(tb, new T.ConeGeometry(0.009, a ? 0.03 : 0.04, 4), M.gold, 0.06 * 0.9 * Math.sin(a), 0.035 + (a ? 0 : 0.005), 0.06 * Math.cos(a), -0.15, a, 0, 1, 1, 0.45));
      add(tb, sphere(0.0065, 10, 8), M.jewel, 0, 0.012, 0.064);
      add(tb, lathe([[0.058, 0.0], [0.064, -0.04], [0.07, -0.072]], 20, { phiStart: PI - 1.5, phiLength: 3.0, xScale: 0.92 }), M.armour);
      add(tb, tube([[0, 0.15, 0], [0, 0.19, -0.02], [0, 0.215, -0.06], [0, 0.22, -0.09]], u => 0.008 * Math.sin(PI * Math.min(1, u * 1.1)) + 0.0012, { flat: 0.25, tubular: 12, radial: 6 }), M.feather);
    } else {
      // pagri with a peacock feather
      const tb = joint(H, 0, hc.y + 0.03, hc.z - 0.006); tb.scale.set(0.86, 0.82, 0.86); tb.rotation.x = -0.08;
      add(tb, lathe([[0.061, 0], [0.066, 0.025], [0.067, 0.05], [0.062, 0.072], [0.048, 0.088], [0.025, 0.098], [0, 0.1]], n(24), { xScale: 0.87 }), M.turban);
      [[0.064, 0.014, 0.18, 'turban'], [0.066, 0.036, -0.18, 'turban2'], [0.061, 0.058, 0.16, 'turban']].forEach(([r, y, tz, m]) => add(tb, torus(r, 0.009, 6, n(28)), M[m], 0, y, 0, PI / 2, 0, tz, 0.87, 1, 1));
      add(tb, sphere(0.008, 10, 8), M.jewel, 0, 0.036, 0.075);
      if (foot) {
        // tail of the pagri falling behind the neck
        add(tb, tube([[0.02, 0.03, -0.06], [0.03, -0.02, -0.075], [0.035, -0.09, -0.07]], [0.014, 0.01], { flat: 0.75, tubular: 10, radial: 6 }), M.turban2);
        return;
      }
      if (!peacock) peacock = { vane: K.std({ color: 0x1f7a6e, roughness: 0.3, metalness: 0.45, side: T.DoubleSide }), eye: K.std({ color: 0x0c2a78, roughness: 0.25, metalness: 0.5, side: T.DoubleSide }) };
      const pf = joint(tb, 0.01, 0.07, 0.055); pf.rotation.set(-0.35, 0, -0.15);
      add(pf, tube([[0, 0, 0], [0, 0.05, -0.008], [0, 0.11, -0.03]], 0.0013, { tubular: 6, radial: 4 }), M.goldPlain);
      add(pf, new T.CircleGeometry(0.015, 14), peacock.vane, 0, 0.11, -0.03, -0.25, 0, 0, 0.8, 1.35, 1);
      add(pf, new T.CircleGeometry(0.007, 12), peacock.eye, 0, 0.112, -0.0285, -0.25, 0, 0, 0.8, 1.2, 1);
    }
  }

  // ---------------------------------------------------------------- weapons
  let shaftMat = null;
  // bhala spear in the grip frame: shaft along +z, grip at the origin, `butt` of shaft behind the hand
  function spear(M, P, len, butt) {
    if (!shaftMat) shaftMat = K.std({ color: 0x7a5232, roughness: 0.55, metalness: 0 });
    const g = new T.Group(), L = len - butt;
    add(g, new T.CylinderGeometry(0.0065, 0.0075, len, 7).rotateX(PI / 2).translate(0, 0, (L - butt) / 2), shaftMat);
    [[-butt + 0.02, 0.009, 0.03], [-0.07, 0.0085, 0.012], [0.07, 0.0085, 0.012], [L - 0.02, 0.009, 0.035]].forEach(([z, r, h]) =>
      add(g, new T.CylinderGeometry(r, r, h, 8).rotateX(PI / 2), M.gold, 0, 0, z));
    add(g, new T.ConeGeometry(0.008, 0.05, 6).rotateX(-PI / 2), M.steel, 0, 0, -butt - 0.02);
    // leaf blade with a midrib, gold socket and red tassel
    const blade = lathe([[0.0001, 0], [0.012, 0.03], [0.02, 0.07], [0.017, 0.11], [0.0001, 0.17]], 12, { zScale: 0.22 });
    blade.rotateX(PI / 2); add(g, blade, M.steel, 0, 0, L);
    add(g, new T.CylinderGeometry(0.0022, 0.0022, 0.15, 4).rotateX(PI / 2), M.steel, 0, 0, L + 0.08, 0, 0, 0, 1, 2.6, 1);
    add(g, lathe([[0.006, -0.03], [0.011, 0.0], [0.009, 0.01]], 10).rotateX(PI / 2), M.gold, 0, 0, L);
    add(g, lathe([[0.004, 0.0], [0.016, -0.03], [0.02, -0.07], [0.0001, -0.075]], 10).rotateX(PI / 2), M.velvet, 0, 0, L - 0.035);
    return g;
  }
  // dhal: convex hide shield, face along +z, gold rim, four bosses, house emblem; origin at the hand grip behind it
  function dhal(M, r) {
    const g = new T.Group(), prof = [];
    for (let i = 0; i <= 8; i++) { const u = i / 8; prof.push([Math.max(0.0001, r * (1 - u)), 0.035 + 0.045 * Math.sqrt(1 - Math.pow(1 - u, 2)) - 0.01 * (1 - u)]); }
    const face = lathe(prof, 36); face.rotateX(PI / 2); add(g, face, M.armour);
    add(g, torus(r, 0.007, 6, 40), M.gold, 0, 0, 0.026);
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; add(g, sphere(0.014, 10, 8), M.goldPlain, Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, 0.072, 0, 0, 0, 1, 1, 0.6); }
    add(g, new T.CircleGeometry(r * 0.22, 24), M.insignia, 0, 0, 0.081);
    add(g, torus(r * 0.23, 0.003, 5, 24), M.gold, 0, 0, 0.081);
    add(g, torus(r * 0.75, 0.0025, 5, 36), M.gold, 0, 0, 0.065);
    return g;
  }

  root.Characters = root.Characters || {};
  root.Characters.Warrior = { build, zeroAng, spear, dhal, ARM_A, ARM_B };
})(window);
