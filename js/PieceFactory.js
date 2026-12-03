// ===== PieceFactory (PieceManager's model side) =====
// Builds the six ancient Indian characters as procedural 3D rigs and solves their poses.
//   Padati   (pawn)   - foot soldier: turban, quilted vest, bhala spear, dhal shield
//   Ashwarohi(knight) - armoured war-horse + mounted spearman
//   Gaja     (bishop) - caparisoned war elephant, ambari with canopy, mahout
//   Ratha    (rook)   - spoked-wheel chariot, yoked horses, standing archer, dhvaja banner
//   Maharani (queen)  - crowned warrior-queen in sari with talwar and dhal
//   Maharaja (king)   - mukut crown, kavacha, uttariya cape, talwar, royal chhatra parasol
// A rig exposes two animation inputs that the Movement/Combat animators drive:
//   rig.loco = { phase, amp, dist }   locomotion cycle
//   rig.act  = { windup, strike, guard, hit, defeat, victory, rear, swat, spin }   action channels 0..1
(function (root) {
  'use strict';
  const T = root.THREE;
  const { clamp, lerp } = root.Core;
  const H = root.Humanoid;
  const { box, cyl, sph, cone, tor, add, piv, limb, memo } = H.geo;

  const INFO = {
    pawn: { name: 'Padati', title: 'Foot Soldier', sa: 'पदाति', radius: 0.3, height: 0.8, mass: 1, scale: 0.86 },
    knight: { name: 'Ashwarohi', title: 'Cavalry', sa: 'अश्वारोही', radius: 0.4, height: 1.0, mass: 3, scale: 0.8 },
    bishop: { name: 'Gaja', title: 'War Elephant', sa: 'गज', radius: 0.5, height: 1.2, mass: 6, scale: 0.86 },
    rook: { name: 'Ratha', title: 'War Chariot', sa: 'रथ', radius: 0.5, height: 0.95, mass: 5, scale: 0.78 },
    queen: { name: 'Maharani', title: 'Warrior Queen', sa: 'महारानी', radius: 0.32, height: 1.05, mass: 2, scale: 1.0 },
    king: { name: 'Maharaja', title: 'Great King', sa: 'महाराजा', radius: 0.34, height: 1.35, mass: 2.5, scale: 1.08 }
  };

  // Options.pedestal: the inspector shows each character on a display pedestal; the game turns it off.
  // Options.shadowMin: parts smaller than this (bounding radius, world units) cast no shadow. The game sets it so
  // jewels, rivets and beads stay out of the shadow pass; the inspector keeps every shadow for close-ups.
  const Options = { pedestal: true, shadowMin: 0 };
  // footing probes per piece: [half length along the heading, half width]; 0 = stands on one point (people)
  const FOOT = { pawn: [0, 0], king: [0, 0], queen: [0, 0], knight: [0.3, 0.12], bishop: [0.38, 0.2], rook: [0.42, 0.25] };

  // ---------- pedestal (shared by both armies) ----------
  function pedestal(P, side) {
    const g = piv(null);
    const base = add(g, cyl(0.37, 0.4, 0.05, 20), P.wood, 0, 0.025, 0);
    add(g, tor(0.37, 0.016, 6, 28), P.gold, 0, 0.05, 0, { r: [Math.PI / 2, 0, 0], ns: 1 });
    const ringMat = new T.MeshStandardMaterial({ color: P.ring, emissive: P.ring, emissiveIntensity: 0.55, roughness: 0.4, metalness: 0.4 });
    add(g, tor(0.31, 0.012, 6, 28), ringMat, 0, 0.055, 0, { r: [Math.PI / 2, 0, 0], ns: 1 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(g, cone(0.025, 0.07, 5), P.gold, Math.sin(a) * 0.395, 0.04, Math.cos(a) * 0.395, { r: [Math.PI / 2 - 0.2, 0, 0], ns: 1 }).rotation.set(Math.PI / 2, 0, 0); }
    g.children[g.children.length - 1].parent && 0;
    return g;
  }

  // ---------- horse ----------
  function makeHorse(P, o) {
    o = o || {};
    const g = piv(null), parts = {};
    const mane = P.horseMane;
    const fore = parts.fore = piv(g, 0, 0.4, -0.22);
    add(fore, sph(0.15, 14, 10), P.horse, 0, 0.0, 0.22, { s: [1, 1, 2.35] });           // barrel
    add(fore, sph(0.155, 12, 10), P.horse, 0, 0.0, 0.0);                                  // haunch
    add(fore, sph(0.16, 12, 10), P.horse, 0, 0.02, 0.44, { s: [1, 1.05, 1] });            // chest
    // caparison / saddle cloth with gold border and tassels
    add(fore, box(0.33, 0.012, 0.36), P.cloth2, 0, 0.145, 0.2, { ns: 1 });
    add(fore, box(0.015, 0.2, 0.36), P.cloth2, -0.158, 0.06, 0.2, { ns: 1 }); add(fore, box(0.015, 0.2, 0.36), P.cloth2, 0.158, 0.06, 0.2, { ns: 1 });
    add(fore, box(0.016, 0.02, 0.38), P.gold, -0.162, -0.04, 0.2, { ns: 1 }); add(fore, box(0.016, 0.02, 0.38), P.gold, 0.162, -0.04, 0.2, { ns: 1 });
    for (let i = 0; i < 6; i++) { add(fore, sph(0.015, 6, 5), P.gold, -0.163, -0.075, 0.06 + i * 0.07, { ns: 1 }); add(fore, sph(0.015, 6, 5), P.gold, 0.163, -0.075, 0.06 + i * 0.07, { ns: 1 }); }
    // chest strap with bells
    add(fore, tor(0.15, 0.012, 6, 18), P.gold, 0, -0.02, 0.45, { r: [0, 0, 0], s: [1, 1, 1], ns: 1 }).rotation.set(0, 0, 0);
    for (let i = 0; i < 5; i++) { const a = -0.8 + i * 0.4; add(fore, sph(0.018, 6, 5), P.gold, Math.sin(a) * 0.15, -0.1 - Math.cos(a) * 0.02, 0.5, { ns: 1 }); }
    // neck + head
    const neck = parts.neck = piv(fore, 0, 0.08, 0.5); neck.rotation.x = -0.7;
    add(neck, cyl(0.065, 0.1, 0.3, 10), P.horse, 0, 0.15, 0);
    for (let i = 0; i < 6; i++) add(neck, box(0.03, 0.06, 0.035), mane, 0, 0.04 + i * 0.045, -0.085 - 0.002 * i, { r: [0.4, 0, 0], ns: 1 });
    const head = parts.head = piv(neck, 0, 0.3, 0); head.rotation.x = 1.0;
    add(head, sph(0.075, 10, 8), P.horse, 0, 0.03, 0.01, { s: [1, 1.15, 1.1] });
    add(head, cyl(0.045, 0.06, 0.2, 8), P.horse, 0, 0.0, 0.1, { r: [Math.PI / 2 - 0.15, 0, 0] });
    add(head, sph(0.05, 8, 6), P.horse, 0, -0.02, 0.2, { s: [1, 0.9, 1] });
    add(head, cyl(0.045, 0.045, 0.2, 8), P.gold, 0, 0.0, 0.09, { r: [Math.PI / 2 - 0.15, 0, 0], s: [1.12, 0.35, 1.1], ns: 1 });  // chamfron
    add(head, sph(0.017, 6, 5), P.jewel, 0, 0.065, 0.06, { ns: 1 });
    add(head, sph(0.011, 5, 4), P.hair, -0.062, 0.05, 0.035, { ns: 1 }); add(head, sph(0.011, 5, 4), P.hair, 0.062, 0.05, 0.035, { ns: 1 });
    add(head, cone(0.018, 0.07, 5), P.horse, -0.04, 0.12, -0.02, { r: [-0.2, 0, -0.2], ns: 1 }); add(head, cone(0.018, 0.07, 5), P.horse, 0.04, 0.12, -0.02, { r: [-0.2, 0, 0.2], ns: 1 });
    add(head, box(0.012, 0.012, 0.17), P.leather, 0, 0.03, 0.14, { ns: 1 });
    add(head, tor(0.058, 0.006, 5, 12), P.leather, 0, -0.012, 0.19, { ns: 1 });
    // plume on head (kalgi)
    add(head, cone(0.015, 0.1, 5), P.cloth2, 0, 0.14, 0.0, { r: [-0.4, 0, 0], ns: 1 });
    // tail
    const tail = parts.tail = piv(fore, 0, 0.06, -0.15);
    add(tail, cyl(0.03, 0.01, 0.34, 6), mane, 0, -0.16, -0.04, { r: [0.25, 0, 0], ns: 1 });
    // legs: front legs hang off the rotating forebody, hind legs off the fixed anchor
    const mkLeg = (parent, x, z, r1) => {
      const hip = piv(parent, x, 0, z);
      limb(hip, 0.2, r1, r1 * 0.7, P.horse, 7);
      const knee = piv(hip, 0, -0.2, 0);
      limb(knee, 0.17, r1 * 0.65, r1 * 0.5, P.horse, 7);
      add(knee, cyl(0.04, 0.045, 0.045, 8), P.gold, 0, -0.16, 0, { ns: 1 });  // hoof guard
      add(knee, cyl(0.04, 0.04, 0.03, 8), P.cloth2, 0, -0.1, 0, { ns: 1 });  // leg bandage
      return { hip, knee };
    };
    const fR = mkLeg(fore, -0.075, 0.46, 0.045), fL = mkLeg(fore, 0.075, 0.46, 0.045);
    const hR = mkLeg(g, -0.075, -0.24 + 0.0, 0.055), hL = mkLeg(g, 0.075, -0.24, 0.055);
    hR.hip.position.y = hL.hip.position.y = 0.4; fR.hip.position.y = fL.hip.position.y = 0.0;
    parts.fR = fR; parts.fL = fL; parts.hR = hR; parts.hL = hL;
    // rider mounting point (in forebody frame)
    parts.saddle = piv(fore, 0, 0.16, 0.2);
    return { group: g, parts, seed: o.seed || 0 };
  }

  function solveHorse(hz, L, A, t, rearOverride) {
    const p = hz.parts, amp = L.amp, φ = L.phase, sd = hz.seed;
    const gw = clamp((amp - 0.45) / 0.45, 0, 1);        // blend walk -> gallop
    const wk = Math.sin(φ), gl = (o) => Math.sin(φ + o);
    let fR = lerp(wk * 0.5, gl(0) * 1.0, gw), fL = lerp(-wk * 0.5, gl(-0.7) * 1.0, gw);
    let hR = lerp(-wk * 0.5, gl(2.5) * 0.9, gw), hL = lerp(wk * 0.5, gl(1.9) * 0.9, gw);
    amp === 0 && (fR = fL = hR = hL = 0);
    const bend = (v, ph) => Math.max(0, Math.cos(φ + ph)) * (0.9 + gw * 0.6) * amp;
    let kfR = bend(0, 0), kfL = bend(0, gw ? -0.7 : Math.PI), khR = bend(0, gw ? 2.5 : Math.PI) * 0.8, khL = bend(0, gw ? 1.9 : 0) * 0.8;
    const R = Math.max(A.rear, A.victory * 0.9), Hh = A.hit, D = A.defeat;
    // rear: forebody pitches up, forelegs fold, hind legs brace
    fR = lerp(fR, -1.15, R); fL = lerp(fL, -1.0, R); kfR = lerp(kfR, 1.6, R); kfL = lerp(kfL, 1.5, R);
    hR = lerp(hR, 0.25, R); hL = lerp(hL, 0.25, R); khR = lerp(khR, 0.3, R); khL = lerp(khL, 0.3, R);
    // defeat flail
    const fl = D > 0 && D < 1 ? Math.sin(t * 22) * 0.5 * (1 - D) : 0;
    p.fore.rotation.x = -R * 0.8 - Hh * 0.22 + Math.sin(φ * 2) * 0.05 * amp * gw + D * 0.05;
    p.fore.position.y = 0.4 + Math.abs(Math.sin(φ)) * 0.035 * amp * (0.5 + gw) + R * 0.0;
    p.fR.hip.rotation.x = fR + fl; p.fL.hip.rotation.x = fL - fl; p.hR.hip.rotation.x = hR - fl; p.hL.hip.rotation.x = hL + fl;
    p.fR.knee.rotation.x = kfR; p.fL.knee.rotation.x = kfL; p.hR.knee.rotation.x = khR; p.hL.knee.rotation.x = khL;
    p.neck.rotation.x = -0.7 + R * 0.35 - Hh * 0.25 + D * 0.5 + Math.sin(t * 1.3 + sd) * 0.04 + Math.sin(φ * 2) * 0.05 * amp;
    p.head.rotation.x = 1.0 - R * 0.3 + D * 0.3;
    p.tail.rotation.set(-amp * gw * 0.9 + Math.sin(t * 1.7 + sd) * 0.15, 0, Math.sin(t * 2.1 + sd) * 0.2 * (1 - gw));
  }

  // ---------- elephant (Gaja) ----------
  function makeElephant(P, o) {
    const g = piv(null), parts = {};
    const skin = P.elephant;
    // legs (two segments so they can kneel)
    const mkLeg = (x, z) => {
      const hip = piv(g, x, 0.31, z);
      limb(hip, 0.16, 0.098, 0.088, skin, 10);
      const knee = piv(hip, 0, -0.16, 0);
      limb(knee, 0.15, 0.088, 0.085, skin, 10);
      add(knee, cyl(0.092, 0.092, 0.03, 10), P.gold, 0, -0.1, 0, { ns: 1 });            // gold anklet
      add(knee, cyl(0.1, 0.1, 0.03, 10), P.cloth2, 0, -0.13, 0, { ns: 1 });
      for (let i = 0; i < 4; i++) { const a = -0.5 + i * 0.33; add(knee, sph(0.017, 5, 4), P.tusk, Math.sin(a) * 0.09, -0.15, Math.cos(a) * 0.09, { ns: 1 }); }
      return { hip, knee };
    };
    parts.fR = mkLeg(-0.18, 0.27); parts.fL = mkLeg(0.18, 0.27); parts.hR = mkLeg(-0.18, -0.27); parts.hL = mkLeg(0.18, -0.27);
    const torso = parts.torso = piv(g, 0, 0.31, 0);
    add(torso, sph(0.27, 16, 12), skin, 0, 0.26, 0, { s: [1.1, 1.0, 1.75] });
    add(torso, sph(0.2, 12, 10), skin, 0, 0.42, -0.02, { s: [1.0, 0.7, 1.6] });
    // caparison: draped cloth with gold borders, tassels, fringe
    // jhool: curved cloth caparison draped over the back, falling to below the flanks
    const drape = memo('jhool', () => new T.CylinderGeometry(0.32, 0.32, 0.7, 20, 1, true, Math.PI * 0.3, Math.PI * 1.4));
    add(torso, drape, P.cloth2, 0, 0.26, -0.02, { r: [Math.PI / 2, 0, 0], s: [1, 1, 0.95] });
    const hem = memo('jhoolHem', () => new T.CylinderGeometry(0.325, 0.325, 0.72, 20, 1, true, Math.PI * 0.3, Math.PI * 0.1));
    add(torso, hem, P.gold, 0, 0.26, -0.02, { r: [Math.PI / 2, 0, 0], s: [1, 1, 0.95], ns: 1 });
    const hem2 = memo('jhoolHem2', () => new T.CylinderGeometry(0.325, 0.325, 0.72, 20, 1, true, Math.PI * 1.6, Math.PI * 0.1));
    add(torso, hem2, P.gold, 0, 0.26, -0.02, { r: [Math.PI / 2, 0, 0], s: [1, 1, 0.95], ns: 1 });
    // embroidered medallions with gold bosses on each flank
    add(torso, cyl(0.1, 0.1, 0.012, 16), P.cloth, -0.312, 0.2, 0, { r: [0, 0, Math.PI / 2 + 0.25], ns: 1 }); add(torso, cyl(0.1, 0.1, 0.012, 16), P.cloth, 0.312, 0.2, 0, { r: [0, 0, Math.PI / 2 - 0.25], ns: 1 });
    add(torso, sph(0.04, 8, 6), P.gold, -0.322, 0.2, 0, { ns: 1 }); add(torso, sph(0.04, 8, 6), P.gold, 0.322, 0.2, 0, { ns: 1 });
    // tassel fringe along the hem
    for (let i = 0; i < 9; i++) { add(torso, sph(0.02, 6, 5), P.gold, -0.262, 0.05, -0.3 + i * 0.075, { ns: 1 }); add(torso, sph(0.02, 6, 5), P.gold, 0.262, 0.05, -0.3 + i * 0.075, { ns: 1 }); }
    // armour plates on flanks (iron or gilded)
    add(torso, box(0.03, 0.14, 0.2), P.armor, -0.335, 0.3, 0.17, { ns: 1, r: [0, 0, 0.1] }); add(torso, box(0.03, 0.14, 0.2), P.armor, 0.335, 0.3, 0.17, { ns: 1, r: [0, 0, -0.1] });
    // tail
    const tail = parts.tail = piv(torso, 0, 0.3, -0.5);
    add(tail, cyl(0.02, 0.008, 0.3, 5), skin, 0, -0.14, 0, { ns: 1 }); add(tail, sph(0.025, 5, 4), P.hair, 0, -0.3, 0, { ns: 1 });
    // head
    const head = parts.head = piv(torso, 0, 0.34, 0.44);
    add(head, sph(0.2, 14, 12), skin, 0, 0, 0.0, { s: [1, 1.08, 1.0] });
    add(head, sph(0.12, 10, 8), skin, 0, 0.14, -0.04, { s: [1.2, 0.8, 1] });    // domed brow
    add(head, cyl(0.19, 0.12, 0.2, 4), P.gold, 0, 0.08, 0.12, { r: [-0.6, Math.PI / 4, 0], s: [1.1, 1, 0.5] });   // frontlet (face plate)
    add(head, sph(0.035, 8, 6), P.jewel, 0, 0.11, 0.2, { ns: 1 });
    add(head, tor(0.14, 0.014, 6, 20), P.gold, 0, 0.12, 0.05, { r: [Math.PI / 2 - 0.4, 0, 0], ns: 1 });
    for (const sx of [-1, 1]) {
      add(head, sph(0.019, 6, 5), P.hair, sx * 0.145, 0.05, 0.1, { ns: 1 });
      // tusks (gold capped)
      const tk = piv(head, sx * 0.095, -0.08, 0.16); tk.rotation.set(0.9, sx * 0.15, 0);
      add(tk, cyl(0.03, 0.016, 0.26, 8), P.tusk, 0, 0.13, 0); const tip = piv(tk, 0, 0.26, 0); tip.rotation.x = -0.9;
      add(tip, cyl(0.016, 0.006, 0.14, 8), P.tusk, 0, 0.07, 0); add(tk, cyl(0.034, 0.034, 0.04, 8), P.gold, 0, 0.04, 0, { ns: 1 }); add(tk, cyl(0.026, 0.026, 0.03, 8), P.gold, 0, 0.16, 0, { ns: 1 });
      // ears
      const ear = piv(head, sx * 0.17, 0.08, -0.04); parts['ear' + (sx < 0 ? 'R' : 'L')] = ear;
      add(ear, sph(0.17, 10, 8), skin, sx * 0.1, -0.05, -0.02, { s: [0.2, 1.0, 0.85] });
      add(ear, tor(0.15, 0.01, 5, 16), P.cloth2, sx * 0.108, -0.04, -0.02, { r: [0, Math.PI / 2, 0], s: [1, 1.15, 1], ns: 1 });
    }
    // trunk: 5-segment chain
    const trunk = parts.trunk = [];
    let parent = piv(head, 0, -0.1, 0.18); parts.trunkRoot = parent;
    const lens = [0.15, 0.14, 0.13, 0.12, 0.09], r1 = [0.085, 0.075, 0.063, 0.052, 0.042];
    for (let i = 0; i < 5; i++) {
      limb(parent, lens[i], r1[i], (r1[i + 1] || 0.034), skin, 9);
      if (i === 0) add(parent, tor(0.08, 0.012, 5, 14), P.gold, 0, -0.03, 0, { r: [Math.PI / 2, 0, 0], ns: 1 });
      if (i === 2) add(parent, tor(0.06, 0.011, 5, 12), P.cloth2, 0, -0.06, 0, { r: [Math.PI / 2, 0, 0], ns: 1 });
      trunk.push(parent);
      if (i < 4) parent = piv(parent, 0, -lens[i], 0);
    }
    // mahout (driver) on the neck with ankusha hook
    const mh = H.build({ P, side: o.side, kind: 'rider', style: 'sword', seated: true, scale: 1, seed: 7 });
    // mahout sits astride the neck, in front of the howdah, hips on the back's surface
    mh.group.scale.setScalar(0.56); mh.group.position.set(0, 0.48 - 0.34 * 0.56, 0.3); mh.group.rotation.x = 0.12; mh.straddle = 1.2;
    torso.add(mh.group); parts.mahout = mh;
    const hook = piv(mh.parts.handR, 0, 0, 0);
    add(hook, cyl(0.012, 0.012, 0.5, 5), P.wood, 0, 0.1, 0); add(hook, cone(0.03, 0.09, 5), P.gold, 0, 0.38, 0); add(hook, cone(0.015, 0.1, 5), P.gold, 0.04, 0.34, 0, { r: [0, 0, -1.1], ns: 1 });
    mh.parts.weapon.visible = false;
    // ambari (howdah) with canopy
    const how = parts.howdah = piv(torso, 0, 0.52, -0.13);
    add(how, box(0.44, 0.05, 0.46), P.wood, 0, 0.0, 0);
    add(how, box(0.46, 0.012, 0.48), P.gold, 0, 0.032, 0, { ns: 1 });
    for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) { add(how, cyl(0.016, 0.016, 0.34, 6), P.gold, x, 0.2, z, { ns: 1 }); add(how, sph(0.026, 6, 5), P.jewel, x, 0.38, z, { ns: 1 }); }
    add(how, box(0.42, 0.1, 0.02), P.cloth, 0, 0.1, 0.21, { ns: 1 }); add(how, box(0.42, 0.1, 0.02), P.cloth2, 0, 0.1, -0.21, { ns: 1 });
    add(how, box(0.02, 0.1, 0.4), P.cloth2, -0.21, 0.1, 0, { ns: 1 }); add(how, box(0.02, 0.1, 0.4), P.cloth2, 0.21, 0.1, 0, { ns: 1 });
    add(how, cone(0.37, 0.18, 4), P.cloth2, 0, 0.44, 0, { r: [0, Math.PI / 4, 0] });
    add(how, cone(0.38, 0.03, 4), P.gold, 0, 0.35, 0, { r: [0, Math.PI / 4, 0], s: [1, 1, 1], ns: 1 });
    add(how, sph(0.04, 8, 6), P.gold, 0, 0.55, 0, { ns: 1 }); add(how, cyl(0.006, 0.006, 0.07, 4), P.gold, 0, 0.6, 0, { ns: 1 });
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(how, sph(0.012, 5, 4), P.gold, Math.sin(a) * 0.25, 0.33, Math.cos(a) * 0.25, { ns: 1 }); }
    // banner pole at howdah rear
    const pole = parts.banner = piv(how, 0, 0.1, -0.25);
    add(pole, cyl(0.01, 0.01, 0.5, 5), P.gold, 0, 0.25, 0, { ns: 1 });
    add(pole, box(0.012, 0.13, 0.2), P.cloth, 0, 0.42, -0.1, { ns: 1 });
    return { group: g, parts, seed: o.seed || 0 };
  }

  function solveElephant(el, L, A, t, o) {
    const p = el.parts, amp = L.amp, φ = L.phase, sd = el.seed;
    const W = A.windup, S = A.strike, Hh = A.hit, D = A.defeat, V = A.victory, SW = A.swat, R = Math.max(A.rear, 0);
    const s = Math.sin(φ), c = Math.cos(φ);
    let fR = s * 0.42 * amp, fL = -s * 0.42 * amp, hR = -s * 0.42 * amp, hL = s * 0.42 * amp;
    let kfR = Math.max(0, c) * 0.55 * amp, kfL = Math.max(0, -c) * 0.55 * amp, khR = kfL, khL = kfR;
    const lift = Math.max(W * 0.5, V * 0.5, R * 0.9);                                  // front legs raised for windup / trumpet
    fR = lerp(fR, -0.55, lift); fL = lerp(fL, -0.45, lift); kfR = lerp(kfR, 1.0, lift); kfL = lerp(kfL, 0.9, lift);
    // collapse: front legs buckle, then topple
    const D1 = clamp(D / 0.5, 0, 1), D2 = clamp((D - 0.45) / 0.55, 0, 1);
    fR = lerp(fR, -1.15, D1); fL = lerp(fL, -1.0, D1); kfR = lerp(kfR, 1.85, D1); kfL = lerp(kfL, 1.8, D1);
    hR = lerp(hR, 0.2, D1); hL = lerp(hL, 0.3, D1);
    p.fR.hip.rotation.x = fR; p.fL.hip.rotation.x = fL; p.hR.hip.rotation.x = hR; p.hL.hip.rotation.x = hL;
    p.fR.knee.rotation.x = kfR; p.fL.knee.rotation.x = kfL; p.hR.knee.rotation.x = khR; p.hL.knee.rotation.x = khL;
    p.torso.position.y = 0.31 + Math.abs(s) * 0.018 * amp - D1 * 0.17 + Math.sin(t * 1.6 + sd) * 0.003;
    p.torso.rotation.set(-lift * 0.16 + S * 0.1 + D1 * 0.1 - Hh * 0.08, 0, s * 0.045 * amp + D2 * 0.25 * 0);
    // head & ears & trunk
    p.head.rotation.set(Math.sin(φ * 2) * 0.04 * amp + Math.sin(t * 0.9 + sd) * 0.03 - W * 0.38 + S * 0.62 - V * 0.4 - Hh * 0.35 + D * 0.5, Math.sin(t * 0.6 + sd) * 0.07 + (SW > 0 && SW < 1 ? (0.5 - SW) * 0.5 : 0), 0);
    p.earR.rotation.y = -(0.28 + Math.sin(t * 2.6 + sd) * 0.1 + amp * Math.sin(t * 7) * 0.08 + V * 0.3);
    p.earL.rotation.y = (0.28 + Math.sin(t * 2.6 + sd + 1) * 0.1 + amp * Math.sin(t * 7) * 0.08 + V * 0.3);
    const raise = Math.max(W, V), swing = SW > 0 && SW < 1 ? lerp(1.1, -1.1, SW) : 0;
    p.trunkRoot.rotation.y = swing;
    for (let i = 0; i < p.trunk.length; i++) {
      const base = -0.08 - i * 0.06;
      const sway = Math.sin(t * 1.4 + sd + i * 0.7) * (0.06 + amp * 0.05) + Math.sin(φ * 1 + i * 0.5) * 0.08 * amp;
      const up = -(0.5 + i * 0.22) * raise - (SW > 0 && SW < 1 ? 0.55 : 0) * (i > 0 ? 1 : 0.4);
      const slam = S * (i === 0 ? 0.6 : 0.5);
      const drop = D * (0.25 + i * 0.2);
      p.trunk[i].rotation.x = (i === 0 ? base - 0.15 : base) + sway + up + slam + drop;
    }
    p.tail.rotation.z = Math.sin(t * 2 + sd) * 0.2; p.tail.rotation.x = Math.sin(t * 1.3) * 0.1;
    p.banner.rotation.x = -amp * 0.15 + Math.sin(t * 3 + sd) * 0.03;
    // mahout reacts
    if (p.mahout) H.solve(p.mahout, { phase: 0, amp: 0 }, { windup: W * 0.8, strike: 0, guard: 0, hit: Hh, defeat: 0, victory: V }, t, {});
    // whole-body topple handled by model (see Rig.apply)
    el.D2 = D2;
  }

  // ---------- chariot (Ratha) ----------
  function makeChariot(P, o) {
    const g = piv(null), parts = {};
    // wheels: rim, hub, spokes, gold bands
    const mkWheel = (sx) => {
      const pv = piv(g, sx * 0.34, 0.2, -0.1);
      const rim = add(pv, tor(0.2, 0.028, 8, 24), P.wood, 0, 0, 0, { r: [0, Math.PI / 2, 0] });
      add(pv, tor(0.2, 0.03, 4, 24), P.armor, 0, 0, sx * 0.006, { r: [0, Math.PI / 2, 0], s: [1, 1, 0.45], ns: 1 });
      add(pv, cyl(0.045, 0.045, 0.09, 12), P.gold, 0, 0, 0, { r: [0, 0, Math.PI / 2] });
      add(pv, sph(0.035, 8, 6), P.jewel, sx * 0.05, 0, 0, { ns: 1 });
      for (let i = 0; i < 8; i++) { const sp = piv(pv, 0, 0, 0); sp.rotation.x = i / 8 * Math.PI * 2; add(sp, box(0.022, 0.2, 0.03), P.wood, 0, 0.11, 0); add(sp, sph(0.016, 5, 4), P.gold, 0, 0.19, 0, { ns: 1 }); }
      return pv;
    };
    parts.wheelR = mkWheel(-1); parts.wheelL = mkWheel(1);
    add(g, cyl(0.025, 0.025, 0.7, 8), P.gold, 0, 0.2, -0.1, { r: [0, 0, Math.PI / 2], ns: 1 });  // axle
    const body = parts.body = piv(g, 0, 0.0, -0.08);
    add(body, box(0.5, 0.045, 0.52), P.wood, 0, 0.27, 0);
    add(body, box(0.52, 0.012, 0.54), P.gold, 0, 0.3, 0, { ns: 1 });
    // curved front wall (parapet) with sun emblem, side rails
    add(body, box(0.52, 0.2, 0.04), P.cloth2, 0, 0.4, 0.25);
    add(body, box(0.54, 0.03, 0.06), P.gold, 0, 0.5, 0.25, { ns: 1 });
    add(body, cyl(0.075, 0.075, 0.02, 16), P.gold, 0, 0.42, 0.275, { r: [Math.PI / 2, 0, 0], ns: 1 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(body, cone(0.012, 0.045, 4), P.gold, Math.sin(a) * 0.1, 0.42 + Math.cos(a) * 0.1, 0.28, { r: [0, 0, -a], ns: 1 }); }
    for (const sx of [-1, 1]) { add(body, box(0.03, 0.12, 0.5), P.cloth2, sx * 0.26, 0.36, 0, { ns: 1 }); add(body, box(0.04, 0.025, 0.52), P.gold, sx * 0.26, 0.43, 0, { ns: 1 }); }
    // trim gems / tassels
    for (let i = 0; i < 5; i++) add(body, sph(0.014, 5, 4), P.jewel, -0.2 + i * 0.1, 0.27, 0.28, { ns: 1 });
    // pole, yoke
    add(g, cyl(0.022, 0.016, 0.62, 7), P.wood, 0, 0.3, 0.38, { r: [Math.PI / 2 - 0.05, 0, 0] });
    add(g, cyl(0.016, 0.016, 0.4, 6), P.gold, 0, 0.5, 0.62, { r: [0, 0, Math.PI / 2], ns: 1 });
    add(g, sph(0.03, 6, 5), P.gold, -0.2, 0.5, 0.62, { ns: 1 }); add(g, sph(0.03, 6, 5), P.gold, 0.2, 0.5, 0.62, { ns: 1 });
    // dhvaja banner at the rear
    const flag = parts.flag = piv(body, 0, 0.3, -0.24);
    add(flag, cyl(0.011, 0.011, 0.68, 5), P.gold, 0, 0.34, 0, { ns: 1 });
    add(flag, cone(0.025, 0.07, 5), P.gold, 0, 0.7, 0, { ns: 1 });
    const cloth = parts.flagCloth = piv(flag, 0, 0.58, 0);
    add(cloth, box(0.012, 0.15, 0.3), P.cloth2, 0, 0, -0.15, { ns: 1 });
    add(cloth, cyl(0.04, 0.04, 0.014, 12), P.gold, 0, 0, -0.1, { r: [0, 0, Math.PI / 2], ns: 1 });
    add(cloth, cone(0.06, 0.12, 3), P.cloth2, 0, 0, -0.34, { r: [0, 0, 0], ns: 1 }).rotation.set(0, 0, Math.PI / 2 * 0);
    // horses (yoked pair)
    parts.horses = [-1, 1].map(sx => {
      const hz = makeHorse(P, { seed: sx + 5 }); hz.group.scale.setScalar(0.54); hz.group.position.set(sx * 0.16, 0, 0.8 - 0.12); g.add(hz.group);
      add(hz.group, box(0.02, 0.02, 0.01), P.gold, 0, 0.1, 0, { ns: 1 });
      return hz;
    });
    // archer-warrior standing on the platform
    const ar = H.build({ P, side: o.side, kind: 'archer', style: 'bow', seated: false, scale: 1, seed: 3 });
    ar.group.scale.setScalar(0.68); ar.group.position.set(0, 0.29, -0.08);
    body.add(ar.group); parts.archer = ar;
    ar.parts.legR.rotation.z = -0.12; ar.parts.legL.rotation.z = 0.12;
    return { group: g, parts, seed: o.seed || 0 };
  }

  function solveChariot(ch, L, A, t) {
    const p = ch.parts, amp = L.amp, D = A.defeat, Hh = A.hit;
    const wr = L.dist / 0.2;
    p.wheelR.rotation.x = wr; p.wheelL.rotation.x = wr;
    const gall = { phase: L.phase, amp: Math.min(1, amp * 1.15) };
    p.horses.forEach(hz => solveHorse(hz, gall, { rear: A.rear, hit: Hh, defeat: 0, victory: A.victory * 0.7 }, t));
    // archer: legs still, upper body animated; pitching with the road
    const act = { windup: A.windup, strike: A.strike, guard: A.guard, hit: Hh, defeat: 0, victory: A.victory };
    H.solve(p.archer, { phase: 0, amp: 0 }, act, t, {});
    p.archer.parts.legR.rotation.z = -0.12; p.archer.parts.legL.rotation.z = 0.12;
    p.archer.parts.legR.rotation.x = -0.1 - D * 0.5; p.archer.parts.legL.rotation.x = 0.1;
    p.body.rotation.x = Math.sin(L.phase * 2) * 0.012 * amp;
    p.body.position.y = Math.abs(Math.sin(L.phase)) * 0.012 * amp;
    p.flag.rotation.x = -amp * 0.25 + Math.sin(t * 3 + ch.seed) * 0.03;
    p.flagCloth.rotation.y = Math.sin(t * 5 + ch.seed) * 0.1 * (0.3 + amp);
    // defeat: wheel snaps off, chariot lists to the side, archer thrown clear
    p.wheelR.position.x = -0.34 - D * 0.45; p.wheelR.position.y = 0.2 - D * 0.0;
    p.wheelR.rotation.z = -D * 1.3;
    p.body.rotation.z = D * 0.28; p.body.position.x = -D * 0.0;
    p.archer.group.position.x = D * 0.25; p.archer.group.rotation.z = D * 0.9; p.archer.group.position.y = 0.29 - D * 0.07;
  }

  // ---------- Rig ----------
  class Rig {
    constructor(type, side) {
      this.type = type; this.side = side; this.info = INFO[type];
      this.P = root.Assets.armyPalette(side);
      this.root = new T.Group(); this.root.name = `${side}-${type}`;
      this.model = new T.Group(); this.root.add(this.model);
      // alert: check warning; draw: weapon drawn without attacking; royal: ceremonial stance (inspector)
      this.act = { windup: 0, strike: 0, guard: 0, hit: 0, defeat: 0, victory: 0, rear: 0, swat: 0, spin: 0, alert: 0, draw: 0, royal: 0 };
      this.loco = { phase: 0, amp: 0, dist: 0 };
      this.sq = null; this.defeatSide = 1; this.lunge = 0; this.hover = 0; this.time = 0;
      this.baseYaw = side === 'white' ? Math.PI : 0;
      this.root.rotation.y = this.baseYaw;
      this.build();
      this.root.traverse(o => { if (o.isMesh) { o.userData.rig = this; } });
      // pick hitbox (invisible) so tall pieces are easy to click
      const hb = new T.Mesh(cyl(this.info.radius, this.info.radius, this.info.height, 8), new T.MeshBasicMaterial({ visible: false }));
      hb.position.y = this.info.height / 2; hb.userData.rig = this; hb.userData.hitbox = true; this.root.add(hb);
      this.hitbox = hb;
      this.root.userData.rig = this;
      root.Core.mergeStatic(this.root);
      if (Options.shadowMin > 0) this.trimShadows(Options.shadowMin);
    }
    trimShadows(min) {
      this.root.updateMatrixWorld(true);
      const s = new T.Vector3(), _tv = new T.Vector3(), _tq = new T.Quaternion();
      this.root.traverse(o => {
        if (!o.isMesh || !o.castShadow || !o.geometry) return;
        const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
        o.matrixWorld.decompose(_tv, _tq, s);
        if (g.boundingSphere.radius * Math.max(s.x, s.y, s.z) < min) o.castShadow = false;
      });
    }
    build() {
      const P = this.P, type = this.type, side = this.side, sc = this.info.scale;
      // display pedestal for the inspector only; on the battlefield the characters stand on the ground itself
      this.ped = Options.pedestal ? pedestal(P, side) : null; if (this.ped) this.root.add(this.ped);
      this.lift = this.ped ? 0.055 : 0;
      const m = this.model; m.position.y = this.lift;
      const seed = type.length * 3 + (side === 'white' ? 1 : 2);
      switch (type) {
        case 'pawn': {
          const C = root.CharacterRegistry && root.CharacterRegistry.build('pawn', side);
          if (C) { m.add(C.group); this.character = C; this.ownsBody = !!C.ownsBody; this.solver = (t) => C.solve(this.loco, this.act, t); break; }
          const h = H.build({ P, side, kind: 'foot', style: 'spear', shield: true, scale: sc, seed });
          h.group.scale.setScalar(sc); m.add(h.group); this.h = h; this.solver = (t) => H.solve(h, this.loco, this.act, t, {}); break;
        }
        case 'knight': {
          const C = root.CharacterRegistry && root.CharacterRegistry.build('knight', side);
          if (C) { m.add(C.group); this.character = C; this.ownsBody = !!C.ownsBody; this.solver = (t) => C.solve(this.loco, this.act, t); break; }
          const hz = makeHorse(P, { seed }); const rider = H.build({ P, side, kind: 'rider', style: 'spear', seated: true, shield: true, seed });
          // seat the rider: hips (0.34 * scale above the rig origin) rest on the saddle cloth
          rider.group.scale.setScalar(0.62); rider.group.position.set(0, -0.34 * 0.62 + 0.005, -0.03); hz.parts.saddle.add(rider.group);
          rider.straddle = 0.95;
          hz.group.scale.setScalar(sc); m.add(hz.group); this.hz = hz; this.h = rider;
          this.solver = (t) => {
            solveHorse(hz, this.loco, this.act, t);
            H.solve(rider, { phase: this.loco.phase, amp: this.loco.amp * 0.3 }, this.act, t, { seated: true });
            // lance leans forward at the gallop
            rider.parts.spine.rotation.x += this.loco.amp * 0.12;
          }; break;
        }
        case 'bishop': {
          const C = root.CharacterRegistry && root.CharacterRegistry.build('bishop', side);
          if (C) { m.add(C.group); this.character = C; this.ownsBody = !!C.ownsBody; this.solver = (t) => C.solve(this.loco, this.act, t); break; }
          const el = makeElephant(P, { side, seed }); el.group.scale.setScalar(sc); m.add(el.group); this.el = el;
          this.solver = (t) => solveElephant(el, this.loco, this.act, t, {}); break;
        }
        case 'rook': {
          // high-detail character from the CharacterRegistry when available; legacy chariot otherwise
          const C = root.CharacterRegistry && root.CharacterRegistry.build('rook', side);
          if (C) { m.add(C.group); this.character = C; this.ownsBody = !!C.ownsBody; this.solver = (t) => C.solve(this.loco, this.act, t); break; }
          const ch = makeChariot(P, { side, seed }); ch.group.scale.setScalar(sc); m.add(ch.group); this.ch = ch;
          this.solver = (t) => solveChariot(ch, this.loco, this.act, t); break;
        }
        case 'queen': {
          // high-detail character from the CharacterRegistry when available; legacy figure otherwise
          const C = root.CharacterRegistry && root.CharacterRegistry.build('queen', side);
          if (C) { m.add(C.group); this.character = C; this.ownsBody = !!C.ownsBody; this.solver = (t) => C.solve(this.loco, this.act, t); break; }
          const h = H.build({ P, side, kind: 'queen', style: 'sweep', shield: true, scale: sc, seed });
          h.group.scale.setScalar(sc); m.add(h.group); this.h = h; this.solver = (t) => H.solve(h, this.loco, this.act, t, {}); break;
        }
        case 'king': {
          // high-detail character from the CharacterRegistry when available; legacy figure otherwise
          const C = root.CharacterRegistry && root.CharacterRegistry.build('king', side);
          if (C) { m.add(C.group); this.character = C; this.ownsBody = !!C.ownsBody; this.solver = (t) => C.solve(this.loco, this.act, t); break; }
          const h = H.build({ P, side, kind: 'king', style: 'sword', scale: sc, seed });
          h.group.scale.setScalar(sc); m.add(h.group); this.h = h;
          // royal chhatra (parasol) held behind the king
          const ch = piv(h.parts.spine, 0, 0.1, -0.2);
          add(ch, cyl(0.011, 0.011, 0.62, 6), P.gold, 0, 0.35, 0, { ns: 1 });
          add(ch, cone(0.3, 0.14, 16), P.cloth2, 0, 0.7, 0);
          add(ch, cyl(0.3, 0.3, 0.025, 16), P.gold, 0, 0.635, 0, { ns: 1 });
          for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; add(ch, sph(0.016, 5, 4), P.gold, Math.sin(a) * 0.3, 0.615, Math.cos(a) * 0.3, { ns: 1 }); add(ch, cyl(0.003, 0.003, 0.05, 3), P.cloth, Math.sin(a) * 0.3, 0.59, Math.cos(a) * 0.3, { ns: 1 }); }
          add(ch, sph(0.03, 8, 6), P.gold, 0, 0.8, 0, { ns: 1 }); add(ch, cone(0.015, 0.07, 5), P.gold, 0, 0.84, 0, { ns: 1 });
          this.chhatra = ch;
          this.solver = (t) => H.solve(h, this.loco, this.act, t, {}); break;
        }
      }
      this.root.traverse(o => { if (o.isMesh) o.receiveShadow = false; });
    }
    setSquare(r, c) { this.sq = [r, c]; }
    // advance idle/pose each frame
    update(dt, t) {
      this.time = t;
      const a = this.act, m = this.model;
      this.solver(t);
      // whole-body channels
      let y = this.lift + this.footing(dt), rx = this.pitch, rz = this.roll, ry = 0, px = 0, pz = 0;
      const D = a.defeat, Hh = a.hit;
      if (this.ownsBody) {
        // the character animates its own kneel / defeat; only travel offsets apply here
        if (this.act.spin) ry = this.act.spin * Math.PI * 2;
      } else if (this.type === 'pawn' || this.type === 'queen' || this.type === 'king') {
        const kneel = clamp(D / 0.4, 0, 1), fall = clamp((D - 0.3) / 0.7, 0, 1);
        rx += -1.5 * fall; y += 0.07 * fall - 0.12 * kneel * (1 - fall);
        rz += 0.15 * fall * this.defeatSide;
        pz = -0.08 * Hh;
        if (this.act.spin) ry = this.act.spin * Math.PI * 2;
      } else if (this.type === 'knight') {
        rz += D * (Math.PI / 2 - 0.05) * this.defeatSide; y += D * 0.16;
      } else if (this.type === 'bishop') {
        const D2 = this.el.D2 || 0;
        rz += D2 * 1.2 * this.defeatSide; y += D2 * 0.12; px = 0;
      } else if (this.type === 'rook') {
        rx += -Hh * 0.06;
      }
      pz += this.lunge;
      m.position.set(px, y + this.hover, pz); m.rotation.set(rx, ry, rz);
    }
    // Ground under the rig: height (smoothed, so a block edge reads as a quick step up or down) and, for
    // horses, the elephant and the chariot, the pitch and roll of the ground beneath their length and width.
    footing(dt) {
      if (this.grounded === false) { this.gy = 0; this.pitch = this.roll = 0; return 0; }
      const G = root.Ground, p = this.root.position, yaw = this.root.rotation.y;
      const fx = Math.sin(yaw), fz = Math.cos(yaw), L = FOOT[this.type][0], W = FOOT[this.type][1];
      const h0 = G.at(p.x, p.z);
      let h = h0, pitch = 0, roll = 0;
      if (L > 0) {
        const hf = G.at(p.x + fx * L, p.z + fz * L), hb = G.at(p.x - fx * L, p.z - fz * L);
        const hr = G.at(p.x + fz * W, p.z - fx * W), hl = G.at(p.x - fz * W, p.z + fx * W);
        h = (hf + hb + hr + hl + h0 * 2) / 6;
        pitch = clamp(-Math.atan2(hf - hb, 2 * L), -0.18, 0.18);
        roll = clamp(Math.atan2(hr - hl, 2 * W), -0.1, 0.1);
      }
      if (this.gy === undefined || !(dt > 0)) { this.gy = h; this.pitch = pitch; this.roll = roll; }
      else { const k = Math.min(1, dt * 14); this.gy += (h - this.gy) * k; this.pitch += (pitch - this.pitch) * k; this.roll += (roll - this.roll) * k; }
      return this.gy;
    }
    reset() {
      Object.keys(this.act).forEach(k => this.act[k] = 0);
      this.lunge = 0; this.hover = 0; this.loco.amp = 0;
      this.model.position.set(0, this.lift, 0); this.model.rotation.set(0, 0, 0); this.model.scale.set(1, 1, 1);
    }
  }

  function create(type, side) { return new Rig(type, side); }
  root.PieceFactory = { create, INFO, Rig, Options };
})(window);
