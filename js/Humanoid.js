// ===== Humanoid: shared jointed character builder + pose solver =====
// Used by Padati (foot soldier), Ashwarohi's rider, Ratha's archer, Maharaja and Maharani.
// Conventions: character faces +Z, character's right hand is -X. Limbs hang along -Y;
// rotation.x < 0 swings a limb FORWARD. Spine rotation.y > 0 brings the right shoulder forward.
(function (root) {
  'use strict';
  const T = root.THREE;
  const { clamp, lerp } = root.Core;

  // ---------- geometry helpers (cached; shared by every piece) ----------
  const cache = new Map();
  const memo = (k, f) => { let g = cache.get(k); if (!g) { g = f(); cache.set(k, g); } return g; };
  const box = (w, h, d) => memo(`b${w}_${h}_${d}`, () => new T.BoxGeometry(w, h, d));
  const cyl = (a, b, h, s = 12) => memo(`c${a}_${b}_${h}_${s}`, () => new T.CylinderGeometry(a, b, h, s));
  const sph = (r, w = 14, h = 10) => memo(`s${r}_${w}_${h}`, () => new T.SphereGeometry(r, w, h));
  const cone = (r, h, s = 10) => memo(`k${r}_${h}_${s}`, () => new T.ConeGeometry(r, h, s));
  const tor = (R, r, rs = 8, ts = 20) => memo(`t${R}_${r}_${rs}_${ts}`, () => new T.TorusGeometry(R, r, rs, ts));

  function add(parent, g, m, x, y, z, o) {
    const me = new T.Mesh(g, m);
    me.position.set(x || 0, y || 0, z || 0);
    if (o) { if (o.s) me.scale.set(o.s[0], o.s[1], o.s[2]); if (o.r) me.rotation.set(o.r[0], o.r[1], o.r[2]); if (o.ns) me.castShadow = false; }
    if (!o || !o.ns) me.castShadow = true;
    parent.add(me); return me;
  }
  function piv(parent, x, y, z) { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(g); return g; }
  // limb mesh hanging down from its pivot
  function limb(parent, len, r1, r2, mat, seg = 8) { return add(parent, cyl(r1, r2, len, seg), mat, 0, -len / 2, 0); }

  // curved sword blade (talwar): chain of small boxes bending forward
  function curvedBlade(parent, len, mat, goldMat, curve = 0.55) {
    const g = piv(parent, 0, 0, 0);
    const n = 5, seg = len / n;
    let y = 0, z = 0, a = 0;
    for (let i = 0; i < n; i++) {
      const b = add(g, box(0.012, seg * 1.05, 0.05 - i * 0.004), mat, 0, y + seg / 2 * Math.cos(a), z + seg / 2 * Math.sin(a), { r: [a, 0, 0] });
      y += seg * Math.cos(a); z += seg * Math.sin(a); a += curve / n;
    }
    add(g, box(0.07, 0.016, 0.02), goldMat, 0, 0, 0);               // guard (quillon)
    add(g, cyl(0.014, 0.014, 0.1, 6), goldMat, 0, -0.06, 0);        // grip
    add(g, sph(0.022, 8, 6), goldMat, 0, -0.12, 0);                 // pommel
    return g;
  }

  // ---------- headgear ----------
  function buildHead(head, P, kind, side) {
    const gold = P.gold, jewel = P.jewel;
    // skull + face
    add(head, sph(0.088, 16, 12), P.skin, 0, 0, 0, { s: [1, 1.08, 1] });
    add(head, sph(0.014, 6, 6), P.hair, -0.032, 0.012, 0.081, { ns: 1 }); add(head, sph(0.014, 6, 6), P.hair, 0.032, 0.012, 0.081, { ns: 1 });
    add(head, cone(0.014, 0.03, 6), P.skin, 0, -0.01, 0.092, { r: [Math.PI / 2, 0, 0], ns: 1 });
    if (kind !== 'queen') add(head, box(0.07, 0.012, 0.014), P.hair, 0, -0.04, 0.083, { ns: 1 }); // moustache
    add(head, sph(0.012, 6, 6), P.skin, -0.088, 0, 0, { ns: 1 }); add(head, sph(0.012, 6, 6), P.skin, 0.088, 0, 0, { ns: 1 });
    add(head, tor(0.011, 0.004, 6, 10), gold, -0.088, -0.03, 0, { r: [0, Math.PI / 2, 0], ns: 1 }); add(head, tor(0.011, 0.004, 6, 10), gold, 0.088, -0.03, 0, { r: [0, Math.PI / 2, 0], ns: 1 }); // earrings

    if (kind === 'turban') {            // pagri: layered wraps in army colours, brooch and plume
      add(head, sph(0.1, 14, 10), P.cloth2, 0, 0.045, -0.004, { s: [1.08, 0.82, 1.1] });
      add(head, tor(0.096, 0.025, 8, 20), P.cloth, 0, 0.05, 0, { r: [Math.PI / 2 + 0.2, 0, 0], s: [1, 1, 1] });
      add(head, tor(0.092, 0.022, 8, 20), P.cloth2, 0, 0.085, -0.006, { r: [Math.PI / 2 + 0.05, 0.1, 0] });
      add(head, tor(0.08, 0.02, 8, 18), P.cloth, 0, 0.115, -0.01, { r: [Math.PI / 2, -0.2, 0] });
      add(head, sph(0.017, 8, 6), jewel, 0, 0.08, 0.095, { ns: 1 });
      add(head, cyl(0.004, 0.002, 0.11, 5), gold, 0, 0.19, 0.07, { r: [-0.4, 0, 0], ns: 1 });
    } else if (kind === 'helm') {      // lamellar iron cap with chain aventail (Indian "top")
      add(head, memo('dome', () => new T.SphereGeometry(0.1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), P.armor, 0, 0.012, 0, { s: [1, 1.05, 1.05] });
      add(head, cone(0.02, 0.07, 8), P.gold, 0, 0.12, 0);
      add(head, cyl(0.1, 0.108, 0.025, 14), P.gold, 0, 0.04, 0);
      add(head, box(0.19, 0.1, 0.03), P.armor, 0, -0.04, -0.09);
    } else if (kind === 'crown') {      // Maharaja mukut: tiered conical crown, jewelled band, kalgi plume
      add(head, cyl(0.098, 0.1, 0.05, 16), gold, 0, 0.065, 0);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(head, sph(0.013, 6, 6), jewel, Math.sin(a) * 0.1, 0.065, Math.cos(a) * 0.1, { ns: 1 }); }
      add(head, cyl(0.07, 0.098, 0.07, 16), gold, 0, 0.125, 0);
      add(head, cyl(0.04, 0.07, 0.07, 16), side === 'white' ? P.cloth2 : P.cloth2, 0, 0.19, 0);
      add(head, cone(0.04, 0.1, 14), gold, 0, 0.275, 0);
      add(head, sph(0.02, 8, 6), jewel, 0, 0.335, 0, { ns: 1 });
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.55; add(head, cone(0.014, 0.05, 5), gold, Math.sin(a) * 0.09, 0.13 + Math.abs(i - 2) * -0.01, Math.cos(a) * 0.09, { r: [0, a, 0], ns: 1 }); }
      // peacock-feather plume
      add(head, cyl(0.004, 0.004, 0.14, 5), P.gold, 0.02, 0.28, -0.03, { r: [0.35, 0, -0.3], ns: 1 });
      add(head, sph(0.03, 8, 6), P.cloth3, 0.07, 0.34, -0.08, { s: [0.7, 1.4, 0.4], r: [0.35, 0, -0.5], ns: 1 });
      add(head, sph(0.011, 6, 6), jewel, 0.07, 0.35, -0.075, { ns: 1 });
    } else if (kind === 'queen') {      // Maharani: jewelled tiara, maang-tikka, hair bun with flowers
      add(head, sph(0.094, 14, 10), P.hair, 0, 0.02, -0.014, { s: [1.02, 1, 1.02] });
      add(head, sph(0.1, 12, 8), P.hair, 0, -0.01, -0.07, { s: [0.9, 1.1, 0.8] });
      add(head, tor(0.092, 0.012, 6, 24), gold, 0, 0.055, 0, { r: [Math.PI / 2 - 0.15, 0, 0] });
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.42; add(head, cone(0.014, 0.065 - Math.abs(i - 3) * 0.008, 6), gold, Math.sin(a) * 0.092, 0.095, Math.cos(a) * 0.092, { r: [0, a, 0], ns: 1 }); if (i % 2 === 0) add(head, sph(0.01, 6, 6), jewel, Math.sin(a) * 0.092, 0.135 - Math.abs(i - 3) * 0.008, Math.cos(a) * 0.092, { ns: 1 }); }
      add(head, cone(0.03, 0.09, 10), gold, 0, 0.14, -0.01);
      add(head, sph(0.017, 8, 6), jewel, 0, 0.19, -0.01, { ns: 1 });
      add(head, cyl(0.002, 0.002, 0.05, 4), gold, 0, 0.045, 0.092, { ns: 1 });
      add(head, sph(0.013, 6, 6), jewel, 0, 0.018, 0.094, { ns: 1 });
      for (let i = 0; i < 4; i++) add(head, sph(0.017, 6, 6), i % 2 ? P.cloth2 : P.cloth, -0.04 + i * 0.027, 0.0, -0.13, { ns: 1 });
    }
  }

  // ---------- the builder ----------
  // cfg: { P:palette, side, kind:'foot'|'rider'|'king'|'queen'|'archer', style:'spear'|'sword'|'sweep'|'bow',
  //        seated:bool, scale:number, seed:number }
  function build(cfg) {
    const P = cfg.P, kind = cfg.kind;
    const g = piv(null);
    const parts = {};
    const hipsY = 0.34;
    const hips = parts.hips = piv(g, 0, hipsY, 0);

    // ---- legs ----
    const mkLeg = (sx) => {
      const hipP = piv(hips, sx * 0.065, 0, 0);
      limb(hipP, 0.17, 0.042, 0.032, kind === 'queen' ? P.cloth2 : P.skin);
      add(hipP, cyl(0.045, 0.045, 0.012, 8), P.gold, 0, -0.14, 0, { ns: 1 });
      const knee = piv(hipP, 0, -0.17, 0);
      limb(knee, 0.17, 0.032, 0.026, P.skin);
      if (kind !== 'queen') add(knee, cyl(0.036, 0.03, 0.08, 8), P.cloth, 0, -0.05, 0, { ns: 1 }); // leg wraps
      add(knee, tor(0.03, 0.006, 5, 10), P.gold, 0, -0.15, 0, { r: [Math.PI / 2, 0, 0], ns: 1 }); // anklet
      add(knee, box(0.05, 0.03, 0.1), P.leather, 0, -0.18, 0.025);                                // juti shoe
      add(knee, cone(0.02, 0.05, 6), P.leather, 0, -0.18, 0.09, { r: [Math.PI / 2, 0, 0], ns: 1 }); // curled toe
      return { hip: hipP, knee };
    };
    const lR = mkLeg(-1), lL = mkLeg(1);
    parts.legR = lR.hip; parts.kneeR = lR.knee; parts.legL = lL.hip; parts.kneeL = lL.knee;

    // ---- lower garment ----
    if (kind === 'queen') {
      add(hips, cyl(0.1, 0.205, 0.36, 18), P.cloth2, 0, -0.14, 0, { ns: 0 });
      add(hips, cyl(0.2, 0.208, 0.04, 18), P.gold, 0, -0.31, 0, { ns: 1 });
      add(hips, cyl(0.207, 0.211, 0.022, 18), P.cloth, 0, -0.27, 0, { ns: 1 });
      parts.skirt = hips;
    } else if (kind === 'king') {
      add(hips, cyl(0.105, 0.19, 0.3, 16), P.cloth2, 0, -0.09, 0);
      add(hips, cyl(0.19, 0.195, 0.03, 16), P.gold, 0, -0.23, 0, { ns: 1 });
      add(hips, box(0.1, 0.27, 0.02), P.cloth, 0, -0.1, 0.165, { r: [0.1, 0, 0] });  // front pleat panel
      add(hips, box(0.1, 0.03, 0.025), P.gold, 0, -0.23, 0.172, { ns: 1 });
    } else {
      add(hips, cyl(0.1, 0.15, 0.24, 14), P.cloth, 0, -0.06, 0);                    // dhoti
      add(hips, cyl(0.151, 0.151, 0.025, 14), P.cloth2, 0, -0.17, 0, { ns: 1 });
      add(hips, box(0.09, 0.2, 0.02), P.cloth2, 0, -0.05, 0.145, { r: [0.12, 0, 0] });
    }

    // ---- spine / torso ----
    const spine = parts.spine = piv(hips, 0, 0.02, 0);
    const chest = piv(spine, 0, 0, 0);
    const torsoMat = kind === 'king' || kind === 'archer' ? P.armor : (kind === 'queen' ? P.cloth2 : P.cloth2);
    add(chest, cyl(0.11, 0.095, 0.3, 14), kind === 'queen' ? P.cloth2 : torsoMat, 0, 0.15, 0, { s: [1, 1, 0.8] });
    add(chest, cyl(0.1, 0.1, 0.035, 14), P.gold, 0, 0.01, 0, { s: [1, 1, 0.82], ns: 1 });    // kamarband
    if (kind === 'king') {              // jewelled kavacha + haar necklaces
      add(chest, cyl(0.115, 0.1, 0.17, 14), P.gold, 0, 0.2, 0.012, { s: [1, 1, 0.8], ns: 1 });
      add(chest, tor(0.07, 0.01, 6, 18), P.gold, 0, 0.27, 0.035, { r: [1.15, 0, 0], s: [1, 1, 1] });
      add(chest, tor(0.085, 0.012, 6, 18), P.jewel, 0, 0.24, 0.04, { r: [1.25, 0, 0] });
      add(chest, sph(0.025, 8, 6), P.jewel, 0, 0.19, 0.088, { ns: 1 });
      add(chest, box(0.04, 0.22, 0.012), P.cloth, -0.07, 0.17, 0.083, { r: [0, 0, 0.5], ns: 1 });
    } else if (kind === 'queen') {
      add(chest, cyl(0.108, 0.098, 0.12, 14), P.gold, 0, 0.23, 0.01, { s: [1, 1, 0.82], ns: 1 });
      add(chest, tor(0.075, 0.012, 6, 18), P.gold, 0, 0.27, 0.03, { r: [1.15, 0, 0] });
      add(chest, tor(0.09, 0.011, 6, 18), P.jewel, 0, 0.23, 0.04, { r: [1.25, 0, 0] });
      add(chest, box(0.06, 0.36, 0.012), P.cloth, 0, 0.12, -0.05, { ns: 1 });
      // pallu: shawl over left shoulder, flowing behind
      const pallu = parts.pallu = piv(chest, 0.09, 0.3, 0);
      add(pallu, box(0.12, 0.5, 0.012), P.cloth, 0.0, -0.22, -0.085, { r: [0.12, 0, -0.08] });
      add(pallu, box(0.125, 0.03, 0.014), P.gold, 0, -0.46, -0.09, { ns: 1 });
      // braid
      const braid = parts.braid = piv(chest, 0, 0.32, -0.1);
      for (let i = 0; i < 6; i++) add(braid, sph(0.022 - i * 0.002, 6, 5), P.hair, 0, -i * 0.05, -0.02 - i * 0.004, { ns: 1 });
      add(braid, sph(0.014, 6, 5), P.gold, 0, -0.32, -0.04, { ns: 1 });
    } else if (kind === 'archer') {
      add(chest, cyl(0.113, 0.1, 0.16, 14), P.armor, 0, 0.2, 0.01, { s: [1, 1, 0.8], ns: 1 });
      add(chest, cyl(0.08, 0.08, 0.2, 8), P.leather, -0.04, 0.2, -0.1, { r: [0.25, 0, 0.35], ns: 1 });  // quiver
      for (let i = 0; i < 3; i++) add(chest, cone(0.012, 0.05, 5), P.steel, -0.07 + i * 0.015, 0.34 + i * 0.01, -0.12, { ns: 1, r: [0.25, 0, 0.35] });
    } else {                            // foot / rider: quilted vest and cross-sash
      add(chest, cyl(0.113, 0.1, 0.2, 14), P.armor, 0, 0.19, 0.008, { s: [1, 1, 0.8], ns: 1 });
      add(chest, box(0.05, 0.34, 0.012), P.cloth, 0.03, 0.17, 0.086, { r: [0, 0, -0.55], ns: 1 });
      add(chest, tor(0.07, 0.008, 5, 14), P.gold, 0, 0.26, 0.03, { r: [1.2, 0, 0], ns: 1 });
    }
    // neck + head
    add(chest, cyl(0.035, 0.04, 0.05, 8), P.skin, 0, 0.32, 0, { ns: 1 });
    const head = parts.head = piv(chest, 0, 0.405, 0);
    const headKind = { foot: 'turban', rider: 'turban', archer: 'helm', king: 'crown', queen: 'queen' }[kind] || 'turban';
    buildHead(head, P, headKind, cfg.side);

    // ---- arms ----
    const mkArm = (sx) => {
      const sh = piv(chest, sx * 0.145, 0.275, 0);
      add(sh, sph(0.04, 8, 6), kind === 'king' || kind === 'archer' ? P.gold : P.cloth2, 0, 0, 0, { ns: 1 });
      limb(sh, 0.16, 0.034, 0.028, P.skin);
      add(sh, cyl(0.037, 0.037, 0.03, 8), P.gold, 0, -0.07, 0, { ns: 1 });          // bajuband armlet
      const el = piv(sh, 0, -0.16, 0);
      limb(el, 0.15, 0.028, 0.022, kind === 'king' || kind === 'archer' ? P.armor : P.skin);
      add(el, cyl(0.03, 0.03, 0.05, 8), P.gold, 0, -0.1, 0, { ns: 1 });             // bracer / bangles
      const hand = piv(el, 0, -0.16, 0);
      add(hand, sph(0.027, 8, 6), P.skin, 0, 0, 0, { ns: 1 });
      return { sh, el, hand };
    };
    const aR = mkArm(-1), aL = mkArm(1);
    parts.armR = aR.sh; parts.elbR = aR.el; parts.handR = aR.hand;
    parts.armL = aL.sh; parts.elbL = aL.el; parts.handL = aL.hand;

    // king's cape (uttariya)
    if (kind === 'king') {
      const cape = parts.cape = piv(chest, 0, 0.3, -0.08);
      add(cape, box(0.3, 0.62, 0.012), P.cloth, 0, -0.3, -0.03, { r: [0.1, 0, 0] });
      add(cape, box(0.3, 0.035, 0.016), P.gold, 0, -0.6, -0.02, { ns: 1 });
      add(cape, box(0.34, 0.03, 0.02), P.gold, 0, 0.01, 0, { ns: 1 });
    }

    // ---- weapons & shield ----
    const style = cfg.style;
    const weapon = parts.weapon = piv(parts.handR, 0, 0, 0);
    if (style === 'spear') {            // bhala: long shaft, leaf blade, red tassel, steel butt
      add(weapon, cyl(0.011, 0.011, 0.95, 6), P.wood, 0, 0.18, 0);
      add(weapon, cone(0.03, 0.17, 4), P.steel, 0, 0.72, 0, { s: [1, 1, 0.35] });
      add(weapon, sph(0.025, 6, 5), P.cloth2, 0, 0.62, 0, { s: [1, 1.5, 1], ns: 1 });
      add(weapon, cyl(0.018, 0.018, 0.03, 6), P.gold, 0, 0.64, 0, { ns: 1 });
      add(weapon, cone(0.012, 0.04, 5), P.steel, 0, -0.32, 0, { r: [Math.PI, 0, 0], ns: 1 });
    } else if (style === 'sword' || style === 'sweep') {
      curvedBlade(weapon, style === 'sword' ? 0.46 : 0.4, P.steel, P.gold);
    } else if (style === 'bow') {
      // the bow is held in the LEFT hand
      const bow = parts.bow = piv(parts.handL, 0, 0, 0);
      add(bow, cyl(0.014, 0.014, 0.16, 6), P.wood, 0, 0, 0, { ns: 1 });                       // grip
      add(bow, cyl(0.012, 0.007, 0.26, 6), P.wood, 0, 0.2, -0.035, { r: [-0.3, 0, 0], ns: 1 });   // upper limb
      add(bow, cyl(0.007, 0.012, 0.26, 6), P.wood, 0, -0.2, -0.035, { r: [0.3, 0, 0], ns: 1 });   // lower limb
      add(bow, sph(0.012, 5, 4), P.gold, 0, 0.33, -0.08, { ns: 1 }); add(bow, sph(0.012, 5, 4), P.gold, 0, -0.33, -0.08, { ns: 1 });
      add(bow, cyl(0.002, 0.002, 0.66, 3), P.cloth, 0, 0, -0.08, { ns: 1 });                    // string
      const arrow = parts.arrow = piv(bow, 0, 0, 0);
      add(arrow, cyl(0.005, 0.005, 0.5, 4), P.wood, 0, 0, 0.15, { r: [Math.PI / 2, 0, 0], ns: 1 });
      add(arrow, cone(0.014, 0.05, 4), P.steel, 0, 0, 0.42, { r: [Math.PI / 2, 0, 0], ns: 1 });
      add(arrow, box(0.04, 0.002, 0.07), P.cloth2, 0, 0, -0.07, { ns: 1 });
      arrow.visible = false;
    }
    if (cfg.shield) {                   // dhal: round bossed shield on the left forearm
      const sh = parts.shield = piv(parts.elbL, 0.015, -0.1, 0.06);
      add(sh, cyl(0.17, 0.17, 0.02, 20), P.leather, 0, 0, 0, { r: [Math.PI / 2, 0, 0] });
      add(sh, tor(0.17, 0.014, 6, 24), P.gold, 0, 0, 0.012);
      add(sh, tor(0.115, 0.008, 5, 20), P.cloth2, 0, 0, 0.016, { ns: 1 });
      add(sh, sph(0.045, 10, 8), P.gold, 0, 0, 0.022, { s: [1, 1, 0.6] });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(sh, sph(0.011, 5, 4), P.gold, Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0.018, { ns: 1 }); }
    }
    // sheathed sword at the hip
    if (kind === 'foot' || kind === 'rider') {
      const sw = piv(hips, 0.1, 0.0, -0.02); sw.rotation.z = 0.0; sw.rotation.x = -0.15;
      add(sw, box(0.03, 0.34, 0.05), P.leather, 0.04, -0.22, 0, { r: [0, 0, 0.12], ns: 1 });
      add(sw, box(0.04, 0.03, 0.055), P.gold, 0.036, -0.06, 0, { ns: 1 });
    }

    const h = { group: g, parts, style, kind, seated: !!cfg.seated, seed: cfg.seed || 0 };
    return h;
  }

  // ---------- pose solver ----------
  const POSE = {   // [armRx, elbowRx, spineY, spineX, weaponRotX, armRz]
    spear: { base: [-0.25, -0.9, 0, 0, 0.0, 0], wind: [0.55, -0.45, -0.55, 0.0, 1.3, 0], strike: [-1.4, -0.15, 0.5, 0.32, 1.45, 0] },
    sword: { base: [-0.2, -0.7, 0, 0, 0.35, 0], wind: [-2.75, -0.45, -0.1, -0.2, 0.25, 0], strike: [-0.55, -0.12, 0.28, 0.5, 1.9, 0] },
    sweep: { base: [-0.2, -0.7, 0, 0, 0.35, 0], wind: [-0.35, -0.2, -0.95, 0.0, 1.5, -1.25], strike: [-0.35, -0.2, 0.95, 0.05, 1.5, -1.25] },
    bow: { base: [-0.3, -0.9, 0, 0, 0, 0], wind: [-1.45, -2.1, 0.0, 0.0, 0, 0], strike: [-1.35, -0.5, 0.0, 0.05, 0, 0] }
  };
  const mix = (a, b, c, W, S) => lerp(lerp(a, b, W), c, S);

  function solve(h, L, A, t, o) {
    const p = h.parts, amp = L.amp, s = Math.sin(L.phase), c = Math.cos(L.phase);
    const W = A.windup, S = A.strike, G = A.guard, H = A.hit, D = A.defeat, V = A.victory;
    const sd = h.seed;
    const pose = POSE[h.style] || POSE.sword;
    const seated = h.seated;
    const breath = Math.sin(t * 2.1 + sd) * 0.012;

    // legs
    let legR = 0, legL = 0, kR = 0, kL = 0, bob = 0;
    if (seated) { legR = -0.55; legL = -0.55; kR = 1.1; kL = 1.1; }
    else {
      legR = -s * 0.85 * amp; legL = s * 0.85 * amp;
      kR = Math.max(0, c) * 0.95 * amp; kL = Math.max(0, -c) * 0.95 * amp;
      bob = Math.abs(s) * 0.035 * amp;
    }
    // guard crouch / defeat kneel
    legR -= G * 0.28; legL -= G * 0.28; kR += G * 0.6; kL += G * 0.6;
    const crouch = G * 0.07 + H * 0.02;

    // arms
    let aRx, eR, sY, sX, wRot, aRz;
    aRx = mix(pose.base[0], pose.wind[0], pose.strike[0], W, S);
    eR = mix(pose.base[1], pose.wind[1], pose.strike[1], W, S);
    sY = mix(pose.base[2], pose.wind[2], pose.strike[2], W, S);
    sX = mix(pose.base[3], pose.wind[3], pose.strike[3], W, S);
    wRot = mix(pose.base[4], pose.wind[4], pose.strike[4], W, S);
    aRz = mix(pose.base[5], pose.wind[5], pose.strike[5], W, S);
    let aLx = -0.2, eL = -1.0, aLz = 0;
    if (!seated) { aRx += s * 0.5 * amp * (1 - Math.max(W, S)) * 0.5; aLx -= s * 0.45 * amp; }
    // bow archer: left arm extends forward holding the bow
    if (h.style === 'bow') { aLx = lerp(-0.5, -1.55, Math.max(W, S)); eL = lerp(-0.9, -0.1, Math.max(W, S)); }
    // shield guard
    aLx = lerp(aLx, -1.25, G); eL = lerp(eL, -1.3, G);
    // spear arm also braces in guard when no shield is up
    // victory: weapon arm raised
    aRx = lerp(aRx, -2.85, V); eR = lerp(eR, -0.35, V); aRz = lerp(aRz, -0.25, V); wRot = lerp(wRot, 0.1, V);
    // hit: arms flung
    aRx += H * 0.6; aLx += H * 0.8; eL = lerp(eL, -0.2, H);

    // torso
    let spX = sX + (amp > 0 ? 0.07 * amp : 0) + G * 0.14 - V * 0.14 - H * 0.35;
    let spZ = seated ? 0 : s * 0.05 * amp;
    sY += (seated ? 0 : s * 0.14 * amp) * (1 - Math.max(W, S));
    const headX = -0.05 * amp + H * -0.35 - V * 0.2;

    // write
    const spl = seated ? (h.straddle || 0.45) : 0;          // riders straddle the mount
    p.legR.rotation.set(legR, 0, -spl); p.legL.rotation.set(legL, 0, spl);
    p.kneeR.rotation.x = kR; p.kneeL.rotation.x = kL;
    p.armR.rotation.set(aRx, 0, aRz - 0.08); p.elbR.rotation.set(eR, 0, 0);
    p.armL.rotation.set(aLx, 0, 0.1 + aLz); p.elbL.rotation.set(eL, 0, 0);
    p.spine.rotation.set(spX, sY, spZ);
    p.head.rotation.set(headX, -sY * 0.5 + Math.sin(t * 0.7 + sd) * 0.05, 0);
    p.hips.position.y = 0.34 + bob - crouch + (h.kind === 'queen' ? 0 : 0) + breath * 0.3;
    if (p.weapon) p.weapon.rotation.x = wRot;
    if (p.bow) { p.bow.rotation.set(0, 0, 0); }
    if (p.cape) p.cape.rotation.x = 0.05 + amp * 0.45 + Math.sin(t * 3 + sd) * 0.04 * (1 + amp) + H * 0.5;
    if (p.pallu) { p.pallu.rotation.x = amp * 0.35 + Math.sin(t * 2.4 + sd) * 0.05; p.pallu.rotation.z = Math.sin(t * 1.7 + sd) * 0.04 + s * 0.05 * amp; }
    if (p.braid) p.braid.rotation.x = 0.1 + amp * 0.3 + Math.sin(t * 2 + sd) * 0.05;
    if (p.skirt) { p.skirt.rotation.z = s * 0.025 * amp; }
    // bow draw visuals
    if (p.arrow) { p.arrow.visible = W > 0.05 && S < 0.5; p.arrow.position.set(0, 0, -0.0); p.arrow.rotation.x = 0; }
  }

  root.Humanoid = { build, solve, geo: { box, cyl, sph, cone, tor, add, piv, limb, memo }, curvedBlade };
})(window);
