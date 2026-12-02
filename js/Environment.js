// ===== Environment: ancient Indian royal war arena =====
// Rajput/temple-inspired: carved sandstone pillars with bracket capitals and a lintel colonnade,
// cusped-arch palace facade with jharokha balconies and chhatri pavilions, dhvaja war banners,
// fire braziers, weapon racks, nagara war-drums, shamiana tents and a distant hill fort at dusk.
(function (root) {
  'use strict';
  const T = root.THREE, A = root.Assets, { Tex, std } = A;
  const { rng } = root.Core;

  class Environment {
    constructor(scene, renderer) {
      this.scene = scene; this.group = new T.Group(); scene.add(this.group);
      this.flags = []; this.flames = []; this.lights = []; this.time = 0;
      const sandstone = A.Tex.sandstone('#c0794c', 21, [3, 3]);
      this.sand = std(0xffffff, 0.85, 0, { map: sandstone });
      this.cream = std(0xffffff, 0.8, 0, { map: A.Tex.sandstone('#e4c690', 23, [3, 3]) });
      this.red = std(0xffffff, 0.85, 0, { map: A.Tex.sandstone('#9c4a30', 27, [3, 3]) });
      this.gold = std(0xe3b04b, 0.3, 0.95);
      this.bronze = std(0x7b4d22, 0.4, 0.85);
      this.dark = std(0x2a1a10, 0.8, 0.1);

      // sky + reflection environment
      const skyTex = Tex.sky();
      const sky = new T.Mesh(new T.SphereGeometry(400, 32, 16), new T.MeshBasicMaterial({ map: skyTex, side: T.BackSide, fog: false, depthWrite: false }));
      sky.renderOrder = -10; sky.rotation.y = 0; scene.add(sky); this.sky = sky;
      const pm = new T.PMREMGenerator(renderer);
      scene.environment = pm.fromEquirectangular(skyTex).texture; pm.dispose();
      scene.fog = new T.FogExp2(0x8b5a52, 0.0105);

      this.lighting(); this.ground(); this.colonnades(); this.facade(); this.banners(); this.braziers();
      this.props(); this.distant(); this.ambient();
      this.flags.forEach(f => f.mesh.userData.dynamic = true); this.flames.forEach(f => f.m.userData.dynamic = true);
      root.Core.mergeStatic(this.group);
    }

    lighting() {
      const s = this.scene;
      s.add(new T.HemisphereLight(0xffc89a, 0x3b2a4a, 0.4));
      const sun = new T.DirectionalLight(0xffc27a, 1.9);
      sun.position.set(-7, 9, -9); sun.target.position.set(0, 0, 0);       // low sun behind the dark army
      sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
      const c = sun.shadow.camera; c.near = 1; c.far = 40; c.left = -9; c.right = 9; c.top = 9; c.bottom = -9; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
      s.add(sun); s.add(sun.target); this.sun = sun;
      const fill = new T.DirectionalLight(0x8fa6ff, 0.55); fill.position.set(8, 6, 10); s.add(fill);
    }

    ground() {
      const g = new T.Mesh(new T.CircleGeometry(160, 48), std(0xffffff, 1, 0, { map: Tex.ground() }));
      g.rotation.x = -Math.PI / 2; g.position.y = -1.5; g.receiveShadow = true; this.group.add(g);
      // sandy paved courtyard ring around the plinth
      const ring = new T.Mesh(new T.RingGeometry(8.5, 21, 40), std(0xffffff, 0.9, 0, { map: Tex.sandstone('#b98c5d', 41, [6, 6]) }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = -1.49; ring.receiveShadow = true; this.group.add(ring);
    }

    // temple pillar: stepped base, octagonal fluted shaft with carved rings, kalasha, bracket capital
    pillar(x, z, h, mats) {
      const g = new T.Group(); g.position.set(x, -1.5, z);
      const m = (geo, mat, y) => { const o = new T.Mesh(geo, mat); o.position.y = y; o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
      m(new T.BoxGeometry(1.0, 0.25, 1.0), mats.sand, 0.125); m(new T.BoxGeometry(0.8, 0.25, 0.8), mats.cream, 0.375);
      m(new T.CylinderGeometry(0.34, 0.4, 0.3, 8), mats.sand, 0.65);                       // lotus base
      m(new T.CylinderGeometry(0.27, 0.3, h * 0.7, 8), mats.sand, 0.8 + h * 0.35);            // octagonal shaft
      for (let i = 0; i < 4; i++) m(new T.TorusGeometry(0.29, 0.03, 6, 8), mats.gold, 1.0 + i * (h * 0.7 / 3.4)).rotation.x = Math.PI / 2;
      const top = 0.8 + h * 0.7;
      m(new T.SphereGeometry(0.38, 10, 8), mats.cream, top + 0.15).scale.set(1, 0.7, 1);        // kalasha vase
      m(new T.CylinderGeometry(0.36, 0.28, 0.12, 8), mats.sand, top + 0.4);
      m(new T.BoxGeometry(1.1, 0.2, 0.5), mats.sand, top + 0.55);                                // bracket capital (bhadra)
      m(new T.BoxGeometry(0.5, 0.2, 1.1), mats.sand, top + 0.55);
      m(new T.BoxGeometry(1.25, 0.12, 0.62), mats.cream, top + 0.7);
      m(new T.BoxGeometry(0.62, 0.12, 1.25), mats.cream, top + 0.7);
      this.group.add(g); g.userData.top = top + 0.76 - 1.5; return g;
    }

    colonnades() {
      const mats = { sand: this.sand, cream: this.cream, gold: this.gold };
      const zs = [-6, -2, 2, 6];
      const h = 4.2; let topY = 0;
      [-7.8, 7.8].forEach(x => zs.forEach(z => { const p = this.pillar(x, z, h, mats); topY = p.userData.top; }));
      // lintels with carved cusped-arch fascia between pillars (open side faces the board)
      [-7.8, 7.8].forEach(x => {
        const beam = new T.Mesh(new T.BoxGeometry(0.7, 0.5, 14.4), this.cream); beam.position.set(x, topY + 0.25, 0); beam.castShadow = true; this.group.add(beam);
        const band = new T.Mesh(new T.BoxGeometry(0.74, 0.1, 14.5), this.gold); band.position.set(x, topY + 0.55, 0); this.group.add(band);
        for (let i = 0; i < 3; i++) this.cuspedArch(x + (x < 0 ? 0.36 : -0.36), topY - 0.65, -4 + i * 4, 3.0, 1.3, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0.12, this.red);
        // kangura (stepped merlons) along the roof edge
        for (let i = 0; i < 16; i++) { const k = new T.Mesh(new T.ConeGeometry(0.2, 0.5, 4), this.sand); k.position.set(x, topY + 0.85, -7 + i * 0.93); k.rotation.y = Math.PI / 4; k.castShadow = true; this.group.add(k); }
      });
      this.topY = topY;
    }

    // multifoil (cusped) arch wall panel: extruded slab with a scalloped opening
    cuspedArch(x, y, z, w, h, rotY, depth, mat) {
      const sh = new T.Shape(); const hw = w / 2, hh = h;
      sh.moveTo(-hw - 0.4, -0.06); sh.lineTo(hw + 0.4, -0.06); sh.lineTo(hw + 0.4, hh + 0.9); sh.lineTo(-hw - 0.4, hh + 0.9); sh.lineTo(-hw - 0.4, -0.06);
      const hole = new T.Path(); const pts = []; const N = 90;
      pts.push([-hw, 0]);
      for (let i = 0; i <= N; i++) {
        const th = Math.PI - i / N * Math.PI;                       // from left to right over the top
        const scal = 1 - 0.05 * Math.abs(Math.cos(th * 4.5));        // scalloped cusps
        const px = Math.cos(th) * hw * scal, py = hh * 0.55 + Math.pow(Math.max(0, Math.sin(th)), 0.8) * hh * 0.45 * scal + (Math.sin(th) > 0.7 ? Math.pow(Math.sin(th) - 0.7, 2) * 1.2 : 0);
        pts.push([px, py]);
      }
      pts.push([hw, 0]);
      hole.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(p => hole.lineTo(p[0], p[1])); hole.lineTo(pts[0][0], pts[0][1]);
      sh.holes.push(hole);
      const geo = new T.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = rotY; m.castShadow = true; m.receiveShadow = true; this.group.add(m);
      // gold inlay along the opening
      const line = new T.Line(new T.BufferGeometry().setFromPoints(pts.map(p => new T.Vector3(p[0], p[1], depth + 0.01))), new T.LineBasicMaterial({ color: 0xf0c050 }));
      m.add(line);
      return m;
    }

    // palace facade (behind the dark army): five arches, jharokha balconies, chhatris, lotus dome
    facade() {
      const z = -14, g = new T.Group(); g.position.set(0, -1.5, z); this.group.add(g);
      const wall = new T.Mesh(new T.BoxGeometry(34, 8.2, 1.4), this.red); wall.position.set(0, 4.1, -0.4); wall.castShadow = true; wall.receiveShadow = true; g.add(wall);
      const cornice = new T.Mesh(new T.BoxGeometry(34.6, 0.5, 2.0), this.cream); cornice.position.set(0, 8.3, 0.0); cornice.castShadow = true; g.add(cornice);
      const gb = new T.Mesh(new T.BoxGeometry(34.7, 0.12, 2.06), this.gold); gb.position.set(0, 8.6, 0.0); g.add(gb);
      for (let i = 0; i < 40; i++) { const k = new T.Mesh(new T.ConeGeometry(0.28, 0.7, 4), this.cream); k.position.set(-16.6 + i * 0.85, 9.0, 0.0); k.rotation.y = Math.PI / 4; k.castShadow = true; g.add(k); }
      // arches: lit interior reveals sunset glow
      const glow = new T.MeshBasicMaterial({ color: 0xff9a4a, fog: false });
      for (let i = -2; i <= 2; i++) {
        const x = i * 6.4;
        const back = new T.Mesh(new T.PlaneGeometry(4.6, 5.4), new T.MeshBasicMaterial({ color: i === 0 ? 0xffb15a : 0x4a2a2a })); back.position.set(x, 3.2, 0.32); g.add(back);
        const a = this.cuspedArch(x, 0, 0.3, 4.2, 5.2, 0, 0.25, this.cream); g.remove(a); a.position.set(x, 0, 0.35); g.add(a);
        // lamps inside arch
        const lamp = new T.Mesh(new T.SphereGeometry(0.1, 6, 5), new T.MeshBasicMaterial({ color: 0xffc860 })); lamp.position.set(x, 2.7, 0.7); g.add(lamp); this.flames.push({ m: lamp, ph: i, base: 1 });
        // jharokha balcony above
        const jb = new T.Group(); jb.position.set(x, 6.4, 0.95);
        const bal = new T.Mesh(new T.BoxGeometry(2.0, 1.2, 0.7), this.cream); bal.castShadow = true; jb.add(bal);
        const dome = new T.Mesh(new T.SphereGeometry(0.85, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.red); dome.position.y = 0.9; dome.scale.y = 0.85; jb.add(dome);
        const fin = new T.Mesh(new T.ConeGeometry(0.08, 0.45, 6), this.gold); fin.position.y = 1.85; jb.add(fin);
        const op = new T.Mesh(new T.BoxGeometry(1.3, 0.8, 0.05), this.dark); op.position.set(0, 0.0, 0.37); jb.add(op);
        g.add(jb);
      }
      // chhatri pavilions at both ends and flanking the centre
      [-15.2, 15.2, -9.6, 9.6].forEach(x => this.chhatri(g, x, 9.0));
      // central lotus-bud dome
      const cd = new T.Mesh(new T.SphereGeometry(2.0, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), this.cream); cd.position.set(0, 8.8, -0.2); cd.scale.y = 1.15; cd.castShadow = true; g.add(cd);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; const pe = new T.Mesh(new T.ConeGeometry(0.22, 0.7, 4), this.gold); pe.position.set(Math.sin(a) * 2.0, 8.9, Math.cos(a) * 2.0 - 0.2); pe.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5); g.add(pe); }
      const kal = new T.Mesh(new T.CylinderGeometry(0.1, 0.18, 1.2, 8), this.gold); kal.position.set(0, 11.6, -0.2); g.add(kal);
      const fb = new T.Mesh(new T.SphereGeometry(0.28, 8, 6), this.gold); fb.position.set(0, 12.4, -0.2); g.add(fb);
    }

    chhatri(parent, x, y) {
      const g = new T.Group(); g.position.set(x, y, 0.2);
      const base = new T.Mesh(new T.BoxGeometry(2.2, 0.3, 2.2), this.cream); base.position.y = 0.15; g.add(base);
      [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]].forEach(([px, pz]) => {
        const p = new T.Mesh(new T.CylinderGeometry(0.09, 0.12, 1.6, 8), this.sand); p.position.set(px, 1.1, pz); p.castShadow = true; g.add(p);
        const cap = new T.Mesh(new T.BoxGeometry(0.34, 0.12, 0.34), this.gold); cap.position.set(px, 1.95, pz); g.add(cap);
      });
      const slab = new T.Mesh(new T.BoxGeometry(2.4, 0.18, 2.4), this.cream); slab.position.y = 2.0; slab.castShadow = true; g.add(slab);
      const dome = new T.Mesh(new T.SphereGeometry(1.0, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), this.cream); dome.position.y = 2.1; dome.scale.y = 1.05; dome.castShadow = true; g.add(dome);
      const lot = new T.Mesh(new T.CylinderGeometry(0.1, 0.25, 0.3, 8), this.gold); lot.position.y = 3.2; g.add(lot);
      const sp = new T.Mesh(new T.ConeGeometry(0.09, 0.6, 8), this.gold); sp.position.y = 3.6; g.add(sp);
      parent.add(g);
    }

    // dhvaja war banners on tall poles with swallow-tail flags
    banners() {
      const cols = [0xe4802a, 0x9c1f2e, 0xf3c44d, 0x2f7a6a];
      const spots = [[-5.4, -6.2], [5.4, -6.2], [-5.4, 6.2], [5.4, 6.2], [-9.5, 0], [9.5, 0]];
      spots.forEach(([x, z], i) => {
        const pole = new T.Mesh(new T.CylinderGeometry(0.05, 0.07, 6.2, 8), this.bronze); pole.position.set(x, -1.5 + 3.1, z); pole.castShadow = true; this.group.add(pole);
        const top = new T.Mesh(new T.ConeGeometry(0.1, 0.5, 6), this.gold); top.position.set(x, 4.9, z); this.group.add(top);
        const geo = new T.PlaneGeometry(1.8, 0.95, 14, 4);
        // swallow-tail cut: pull the far corner vertices inward
        const pos = geo.attributes.position;
        for (let k = 0; k < pos.count; k++) { const u = pos.getX(k) / 1.8 + 0.5, v = pos.getY(k); if (u > 0.7 && Math.abs(v) < 0.2 * (u - 0.7) / 0.3 * 2.4) pos.setX(k, pos.getX(k) - (u - 0.7) * 0.9 * (1 - Math.abs(v) / 0.5)); }
        const cloth = new T.Mesh(geo, new T.MeshStandardMaterial({ color: cols[i % cols.length], side: T.DoubleSide, roughness: 0.8 }));
        cloth.position.set(x + 0.95, 4.2, z); cloth.castShadow = true; this.group.add(cloth);
        const emb = new T.Mesh(new T.CircleGeometry(0.2, 12), new T.MeshBasicMaterial({ color: 0xf6d36a, side: T.DoubleSide })); emb.position.set(0, 0, 0.01); cloth.add(emb);
        this.flags.push({ mesh: cloth, base: Float32Array.from(pos.array), ph: i * 1.3 });
      });
    }

    braziers() {
      [[-6.4, -6.4], [6.4, -6.4], [-6.4, 6.4], [6.4, 6.4]].forEach(([x, z], i) => {
        const g = new T.Group(); g.position.set(x, -0.98, z);
        for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; const leg = new T.Mesh(new T.CylinderGeometry(0.04, 0.06, 1.3, 6), this.bronze); leg.position.set(Math.sin(a) * 0.3, 0.6, Math.cos(a) * 0.3); leg.rotation.set(Math.cos(a) * -0.25, 0, Math.sin(a) * 0.25); leg.castShadow = true; g.add(leg); }
        const bowl = new T.Mesh(new T.SphereGeometry(0.46, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), this.bronze); bowl.position.y = 1.3; bowl.castShadow = true; g.add(bowl);
        const rim = new T.Mesh(new T.TorusGeometry(0.46, 0.04, 6, 20), this.gold); rim.rotation.x = Math.PI / 2; rim.position.y = 1.3; g.add(rim);
        const emberMat = new T.MeshBasicMaterial({ color: 0xff7a22 }); const ember = new T.Mesh(new T.CircleGeometry(0.42, 14), emberMat); ember.rotation.x = -Math.PI / 2; ember.position.y = 1.31; g.add(ember);
        const mkFlame = (r, h, c, o) => { const f = new T.Mesh(new T.ConeGeometry(r, h, 8, 1, true), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); f.position.y = 1.3 + h / 2; g.add(f); this.flames.push({ m: f, ph: i + h * 4, base: 1, flame: true }); return f; };
        mkFlame(0.34, 0.9, 0xff6a1a, 0.55); mkFlame(0.22, 0.7, 0xffb43a, 0.7); mkFlame(0.1, 0.5, 0xfff0a0, 0.8);
        const l = new T.PointLight(0xff8a3a, 1.9, 13, 1.6); l.position.set(x, 0.6, z); this.group.add(l); this.lights.push({ l, ph: i * 2.1, base: 1.9 });
        this.group.add(g);
      });
    }

    props() {
      // weapon racks: spears and round shields beside the colonnade
      [[-6.4, -3.6, 1], [6.4, -3.6, -1], [-6.4, 3.6, 1], [6.4, 3.6, -1]].forEach(([x, z, s]) => {
        const g = new T.Group(); g.position.set(x, -0.98, z); g.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
        const frame = new T.Mesh(new T.BoxGeometry(1.6, 0.08, 0.14), this.bronze); frame.position.y = 0.6; g.add(frame);
        [-0.75, 0.75].forEach(px => { const p = new T.Mesh(new T.BoxGeometry(0.08, 0.9, 0.12), this.bronze); p.position.set(px, 0.45, 0); g.add(p); });
        for (let i = 0; i < 5; i++) { const sp = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 1.9, 5), A.std(0x7a4a22, 0.7, 0)); sp.position.set(-0.6 + i * 0.3, 0.95, 0); sp.rotation.z = (i - 2) * 0.03; sp.castShadow = true; g.add(sp); const tip = new T.Mesh(new T.ConeGeometry(0.04, 0.2, 4), A.std(0xcfd3d8, 0.3, 0.9)); tip.position.set(-0.6 + i * 0.3 + (i - 2) * 0.03 * 0.95, 1.95, 0); tip.scale.z = 0.35; g.add(tip); }
        for (let i = 0; i < 3; i++) { const sh = new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 0.04, 16), A.std(0x7a3b22, 0.6, 0.1)); sh.rotation.x = Math.PI / 2; sh.position.set(-0.5 + i * 0.5, 0.35, 0.18); g.add(sh); const bs = new T.Mesh(new T.SphereGeometry(0.07, 8, 6), this.gold); bs.position.set(-0.5 + i * 0.5, 0.35, 0.22); g.add(bs); }
        this.group.add(g);
      });
      // nagara war drums
      [[-5.2, 7.8], [5.2, 7.8]].forEach(([x, z]) => {
        const g = new T.Group(); g.position.set(x, -0.98, z);
        const body = new T.Mesh(new T.SphereGeometry(0.5, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), this.bronze); body.position.y = 0.55; body.castShadow = true; g.add(body);
        const head = new T.Mesh(new T.CircleGeometry(0.5, 20), A.std(0xe0cfa6, 0.8, 0)); head.rotation.x = -Math.PI / 2; head.position.y = 0.56; g.add(head);
        const rim = new T.Mesh(new T.TorusGeometry(0.5, 0.03, 6, 22), this.gold); rim.rotation.x = Math.PI / 2; rim.position.y = 0.56; g.add(rim);
        for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; const leg = new T.Mesh(new T.CylinderGeometry(0.03, 0.04, 0.6, 5), this.dark); leg.position.set(Math.sin(a) * 0.3, 0.3, Math.cos(a) * 0.3); g.add(leg); }
        this.group.add(g);
      });
      // shamiana (striped war tents) at the courtyard edge
      [[-15, 3], [15, 3], [-14, 11], [14, 11]].forEach(([x, z], i) => {
        const g = new T.Group(); g.position.set(x, -1.5, z);
        const canopy = new T.Mesh(new T.ConeGeometry(3.4, 2.4, 8), new T.MeshStandardMaterial({ map: Tex.stripes(i % 2 ? '#c8452d' : '#e4a03a', '#f2e3b8', 8), roughness: 0.9 }));
        canopy.position.y = 2.7; canopy.castShadow = true; g.add(canopy);
        const wall = new T.Mesh(new T.CylinderGeometry(3.0, 3.0, 1.6, 8, 1, true), new T.MeshStandardMaterial({ map: Tex.stripes(i % 2 ? '#c8452d' : '#e4a03a', '#f2e3b8', 8), roughness: 0.9, side: T.DoubleSide }));
        wall.position.y = 0.8; g.add(wall);
        const fin = new T.Mesh(new T.SphereGeometry(0.16, 6, 5), this.gold); fin.position.y = 4.0; g.add(fin);
        this.group.add(g);
      });
    }

    // layered hills and a distant hill-fort with domes and bastions, tinted by haze
    distant() {
      const layer = (z, col, h, seed, n) => {
        const R = rng(seed), sh = new T.Shape(); sh.moveTo(-150, 0);
        for (let i = 0; i <= n; i++) sh.lineTo(-150 + i * 300 / n, h * (0.4 + R() * 0.6) * (0.6 + 0.4 * Math.sin(i * 0.5)));
        sh.lineTo(150, 0); sh.lineTo(-150, 0);
        const m = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ color: col })); m.position.set(0, -2, z); this.group.add(m);
      };
      layer(-130, 0x5a3a4a, 28, 5, 40); layer(-100, 0x4a2f40, 20, 8, 36); layer(-75, 0x3b2638, 12, 13, 30);
      const fort = new T.Group(); fort.position.set(40, -2, -85); this.group.add(fort);
      const fm = new T.MeshBasicMaterial({ color: 0x2c1c30 });
      const wall = new T.Mesh(new T.BoxGeometry(46, 9, 3), fm); wall.position.y = 4.5; fort.add(wall);
      for (let i = 0; i < 34; i++) { const k = new T.Mesh(new T.BoxGeometry(0.9, 1.1, 1.0), fm); k.position.set(-22 + i * 1.35, 9.5, 0); fort.add(k); }
      [-20, -8, 6, 21].forEach((x, i) => { const tw = new T.Mesh(new T.CylinderGeometry(2.6, 3.0, 13 + (i % 2) * 3, 10), fm); tw.position.set(x, 6.5 + (i % 2) * 1.5, 0); fort.add(tw); const d = new T.Mesh(new T.SphereGeometry(2.7, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), fm); d.position.set(x, 13.5 + (i % 2) * 3, 0); fort.add(d); const sp = new T.Mesh(new T.ConeGeometry(0.2, 2, 5), fm); sp.position.set(x, 17.2 + (i % 2) * 3, 0); fort.add(sp); });
      // tiny lit windows
      const wm = new T.MeshBasicMaterial({ color: 0xffb04a });
      for (let i = 0; i < 18; i++) { const w = new T.Mesh(new T.PlaneGeometry(0.5, 0.9), wm); w.position.set(-21 + i * 2.5, 5 + (i % 3), 1.6); fort.add(w); }
    }

    ambient() {
      this.fx = new root.Core.Particles(this.scene, 700, true);
      this.R = rng(99); this.acc = 0;
    }

    update(dt, t) {
      this.time = t;
      this.flags.forEach(f => {
        const p = f.mesh.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const bx = f.base[i * 3], by = f.base[i * 3 + 1], u = bx / 1.8 + 0.5;
          p.setZ(i, Math.sin(bx * 4 - t * 4 + f.ph) * 0.12 * u + Math.sin(bx * 9 - t * 6.5 + f.ph) * 0.03 * u);
          p.setY(i, by + Math.sin(bx * 3 - t * 3 + f.ph) * 0.04 * u);
        }
        p.needsUpdate = true; f.mesh.geometry.computeVertexNormals();
      });
      this.flames.forEach(f => { const k = 1 + Math.sin(t * 11 + f.ph * 3) * 0.12 + Math.sin(t * 23 + f.ph) * 0.07; if (f.flame) { f.m.scale.set(1 / k, k, 1 / k); f.m.rotation.y += 0.05; } else f.m.scale.setScalar(k * 0.95); });
      this.lights.forEach(l => { l.l.intensity = l.base * (1 + Math.sin(t * 13 + l.ph) * 0.12 + Math.sin(t * 31 + l.ph * 2) * 0.08); });
      // drifting embers above braziers and marigold petals / dust motes
      this.acc += dt * 26;
      while (this.acc > 1) {
        this.acc -= 1; const R = this.R;
        const b = [[-6.4, -6.4], [6.4, -6.4], [-6.4, 6.4], [6.4, 6.4]][(R() * 4) | 0];
        this.fx.emit({ x: b[0] + (R() - 0.5) * 0.4, y: 0.4, z: b[1] + (R() - 0.5) * 0.4, vx: (R() - 0.5) * 0.3, vy: 0.5 + R() * 0.9, vz: (R() - 0.5) * 0.3, life: 2 + R() * 2, size: 0.05 + R() * 0.05, size2: 0.01, color: R() > 0.5 ? 0xff9a3a : 0xffd070, drag: 0.2 });
        this.fx.emit({ x: (R() - 0.5) * 16, y: 0.2 + R() * 3, z: (R() - 0.5) * 16, vx: 0.15 + R() * 0.2, vy: (R() - 0.5) * 0.05, vz: (R() - 0.5) * 0.15, life: 5 + R() * 4, size: 0.035, size2: 0.035, color: 0xffd9a0, alpha: 0.35 });
      }
    }
  }

  root.Environment = Environment;
})(window);
