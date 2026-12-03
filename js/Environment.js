// ===== Environment: the battlefield around the board =====
// A war-film setting at true scale (one square ~2.4 m, a soldier ~0.75 units): the carved board kerb lies at ground
// level in a rolling, trampled plain. Behind each line stand that army's massed ranks with war elephants and dhvaja
// banners, its camp of shamiana tents and campfires further back; smoke columns rise from the wider battle, low dust
// drifts across the field, and a hill fort and ridges fade into the dusk haze.
(function (root) {
  'use strict';
  const T = root.THREE, A = root.Assets, { Tex, std } = A;
  const { rng } = root.Core;
  const TAU = Math.PI * 2;
  const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const h2 = (x, y) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vnoise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const fbm = (x, y) => { let s = 0, a = 0.5; for (let i = 0; i < 4; i++) { s += a * vnoise(x, y); x = x * 2.03 + 1.7; y = y * 2.03 + 1.7; a *= 0.5; } return s; };

  const HOLE = 4.75;                                  // the board and its kerb occupy |x|, |z| < HOLE
  // field height: level against the kerb, gently rolling a few squares out, rising to low ridges far away
  function fieldHeight(x, z) {
    const d = Math.max(Math.abs(x), Math.abs(z)), r = Math.hypot(x, z);
    return -0.02 + sstep(HOLE, 7.5, d) * 0.08 * (fbm(x * 0.7, z * 0.7) - 0.45)
      + sstep(11, 40, r) * (fbm(x * 0.05 + 3, z * 0.05) * 3.4 - 1.0) + sstep(45, 140, r) * 3.0;
  }
  // concatenate geometries (non-indexed) into one
  function merge(list) {
    const parts = list.map(g => g.index ? g.toNonIndexed() : g);
    let n = 0; parts.forEach(g => n += g.attributes.position.count);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
    parts.forEach(g => { if (!g.attributes.normal) g.computeVertexNormals(); pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    return g;
  }
  const at = (g, x, y, z, rx, ry, rz) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };

  // army colours for the ranks (cloth, turbans, shields) and their tents
  const ARMY = {
    white: { cloth: [0x8e2620, 0xa8521c, 0x9a3a22, 0xb09a78, 0x7a2a1a], tent: ['#9c3a26', '#d8c8a0'], flag: [0xd8701f, 0xe8b440], face: Math.PI },
    black: { cloth: [0x232a5a, 0x4a1622, 0x1e1e26, 0x2e2648, 0x34303a], tent: ['#283262', '#a8946c'], flag: [0x2a3a8a, 0x8a1f2e], face: 0 }
  };

  class Environment {
    constructor(scene, renderer) {
      this.scene = scene; this.group = new T.Group(); scene.add(this.group);
      this.flags = []; this.flames = []; this.lights = []; this.fires = []; this.plumes = []; this.time = 0;
      this.uniforms = { uTime: { value: 0 } };
      this.gold = std(0xe3b04b, 0.3, 0.95);
      this.bronze = std(0x7b4d22, 0.4, 0.85);
      this.dark = std(0x2a1a10, 0.8, 0.1);
      this.wood = std(0x4a3020, 0.85, 0);

      // sky + reflection environment; warm dusk haze thickened by the dust and smoke of battle
      const skyTex = Tex.sky();
      const sky = new T.Mesh(new T.SphereGeometry(400, 32, 16), new T.MeshBasicMaterial({ map: skyTex, side: T.BackSide, fog: false, depthWrite: false }));
      sky.renderOrder = -10; scene.add(sky); this.sky = sky;
      const pm = new T.PMREMGenerator(renderer);
      scene.environment = pm.fromEquirectangular(skyTex).texture; pm.dispose();
      scene.fog = new T.FogExp2(0x6e5246, 0.017);

      this.R = rng(99);
      this.lighting(); this.ground(); this.scatter(); this.armies(); this.camps(); this.banners(); this.drums(); this.distant(); this.ambient();
      this.flags.forEach(f => f.mesh.userData.dynamic = true); this.flames.forEach(f => f.m.userData.dynamic = true);
      root.Core.mergeStatic(this.group);
    }

    lighting() {
      const s = this.scene;
      s.add(new T.HemisphereLight(0xffc29a, 0x2a2030, 0.38));
      const sun = new T.DirectionalLight(0xffb06a, 2.1);
      sun.position.set(-8, 7, -10); sun.target.position.set(0, 0, 0);      // low sun behind the dark army: long raking shadows
      sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
      const c = sun.shadow.camera; c.near = 1; c.far = 40; c.left = -9; c.right = 9; c.top = 9; c.bottom = -9; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
      s.add(sun); s.add(sun.target); this.sun = sun;
      const fill = new T.DirectionalLight(0x8a9cff, 0.4); fill.position.set(8, 6, 10); s.add(fill);
    }

    // ---------------------------------------------------------------- ground: trampled plain with a hole for the board
    ground() {
      const cs = [], inner = []; let c = HOLE, step = 0.45;
      while (c < 170) { c += step; step *= 1.09; cs.push(c); }
      for (let k = 0; k <= 10; k++) inner.push(-HOLE + k * HOLE / 5);
      const xs = cs.slice().reverse().map(v => -v).concat(inner, cs), n = xs.length;
      const pos = [], col = [], idx = [], cA = new T.Color(), cB = new T.Color();
      const dirt = new T.Color(0.16, 0.1, 0.06), dry = new T.Color(0.25, 0.19, 0.1), green = new T.Color(0.12, 0.14, 0.06), burnt = new T.Color(0.05, 0.04, 0.03);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const x = xs[i], z = xs[j], r = Math.hypot(x, z);
        pos.push(x, fieldHeight(x, z), z);
        cA.copy(dry).lerp(green, sstep(0.45, 0.65, fbm(x * 0.15, z * 0.15)));
        cA.lerp(dirt, Math.min(1, (1 - sstep(6, 16, r)) * 0.85 + sstep(0.6, 0.75, fbm(x * 0.4 + 9, z * 0.4)) * 0.5));   // churned by the armies
        cA.lerp(burnt, sstep(0.68, 0.78, fbm(x * 0.25 + 31, z * 0.25)) * 0.8 * (1 - sstep(30, 60, r)));               // scorched ground
        col.push(cA.r, cA.g, cA.b);
      }
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
        if (xs[i] >= -HOLE && xs[i + 1] <= HOLE && xs[j] >= -HOLE && xs[j + 1] <= HOLE) continue;   // the board sits here
        const a = j * n + i, b = a + 1, d = a + n, e = d + 1; idx.push(a, d, b, b, d, e);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      g.setIndex(idx); g.computeVertexNormals();
      const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
      mat.onBeforeCompile = sh => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vGW;
float gh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`)
          .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.7 + 0.35 * gn(vGW * 7.0) + 0.25 * gn(vGW * 1.3) - 0.12 * gn(vGW * 33.0);');
      };
      mat.customProgramCacheKey = () => 'battlefield-ground-v1';
      const m = new T.Mesh(g, mat); m.receiveShadow = true; m.name = 'battlefield'; this.group.add(m);
    }

    // dry grass tufts and stones across the plain
    scatter() {
      const R = rng(7), D = new T.Object3D();
      const tuft = new T.InstancedMesh(new T.ConeGeometry(0.5, 1, 3).translate(0, 0.5, 0), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), 2600);
      const stone = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), 160);
      const cc = new T.Color();
      for (let i = 0; i < tuft.count; i++) {
        let x, z; do { x = (R() - 0.5) * 70; z = (R() - 0.5) * 70; } while (Math.max(Math.abs(x), Math.abs(z)) < HOLE + 0.3);
        const h = 0.05 + R() * 0.12;
        D.position.set(x, fieldHeight(x, z), z); D.rotation.set((R() - 0.5) * 0.4, R() * TAU, (R() - 0.5) * 0.4); D.scale.set(0.03, h, 0.03); D.updateMatrix();
        tuft.setMatrixAt(i, D.matrix); tuft.setColorAt(i, cc.setHSL(0.13 + R() * 0.06, 0.35, 0.28 + R() * 0.15));
      }
      for (let i = 0; i < stone.count; i++) {
        let x, z; do { x = (R() - 0.5) * 60; z = (R() - 0.5) * 60; } while (Math.max(Math.abs(x), Math.abs(z)) < HOLE + 0.3);
        const s = 0.03 + R() * R() * 0.18;
        D.position.set(x, fieldHeight(x, z) - s * 0.3, z); D.rotation.set(R() * 3, R() * TAU, R() * 3); D.scale.set(s, s * 0.6, s); D.updateMatrix();
        stone.setMatrixAt(i, D.matrix); stone.setColorAt(i, cc.setHSL(0.07, 0.15, 0.2 + R() * 0.15));
      }
      tuft.receiveShadow = stone.receiveShadow = stone.castShadow = true; tuft.frustumCulled = stone.frustumCulled = false;
      this.group.add(tuft); this.group.add(stone);
    }

    // instanced mesh whose figures sway slightly (breathing, shifting weight, spears moving)
    swaying(geo, mat, count, amp) {
      mat.onBeforeCompile = sh => {
        sh.uniforms.uTime = this.uniforms.uTime;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  float eph = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 1.7;
  transformed.x += sin(uTime * 1.1 + eph) * ${amp.toFixed(3)} * max(position.y, 0.0);
  transformed.z += sin(uTime * 0.8 + eph * 1.3) * ${(amp * 0.6).toFixed(3)} * max(position.y, 0.0);
#endif`);
      };
      mat.customProgramCacheKey = () => 'sway-' + amp;
      const m = new T.InstancedMesh(geo, mat, count); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m;
    }

    // ---------------------------------------------------------------- the two armies waiting behind their lines
    armies() {
      // foot soldier ~0.75 tall: cloth parts take the army colour, the rest is skin, leather and iron
      // human proportions: legs ~45% of the height, narrow tunic, broad shoulders, head ~1/8
      const cloth = merge([
        at(new T.CylinderGeometry(0.062, 0.07, 0.24, 7), 0, 0.47, 0),                       // tunic / kavacha
        at(new T.CylinderGeometry(0.072, 0.092, 0.1, 7), 0, 0.33, 0),                       // short jama skirt
        at(new T.BoxGeometry(0.19, 0.05, 0.085), 0, 0.585, 0),                             // shoulders
        at(new T.CylinderGeometry(0.046, 0.05, 0.045, 7), 0, 0.715, -0.004),                // pagri / helmet band
        at(new T.ConeGeometry(0.047, 0.06, 7), 0, 0.765, -0.004),
        at(new T.CylinderGeometry(0.1, 0.1, 0.018, 10), -0.125, 0.44, 0.06, Math.PI / 2, 0.35, 0)   // dhal shield on the left arm
      ]);
      const body = merge([
        at(new T.CylinderGeometry(0.03, 0.022, 0.32, 5), 0.038, 0.16, 0), at(new T.CylinderGeometry(0.03, 0.022, 0.32, 5), -0.038, 0.16, 0),
        at(new T.SphereGeometry(0.045, 7, 5), 0, 0.665, 0.004).scale(1, 1, 1), at(new T.CylinderGeometry(0.022, 0.02, 0.08, 5), 0, 0.615, 0),
        at(new T.CylinderGeometry(0.019, 0.016, 0.27, 5), 0.105, 0.46, 0.03, 0.35, 0, 0.08),
        at(new T.CylinderGeometry(0.019, 0.016, 0.27, 5), -0.1, 0.47, 0.04, 0.5, 0, -0.12),
        at(new T.CylinderGeometry(0.0055, 0.0055, 1.3, 4), 0.115, 0.62, 0.08), at(new T.ConeGeometry(0.014, 0.075, 4), 0.115, 1.3, 0.08)
      ]);
      // war elephant ~1.35 at the shoulder with caparison and howdah
      const eCloth = merge([at(new T.BoxGeometry(0.4, 0.2, 0.46), 0, 1.33, -0.06), at(new T.BoxGeometry(0.62, 0.3, 0.66), 0, 0.98, -0.05),
        at(new T.ConeGeometry(0.3, 0.22, 4), 0, 1.54, -0.06, 0, Math.PI / 4, 0)]);
      const eBody = merge([
        at(new T.SphereGeometry(1, 12, 8).scale(0.34, 0.36, 0.56), 0, 0.92, 0), at(new T.SphereGeometry(0.24, 10, 7), 0, 1.04, 0.56),
        at(new T.SphereGeometry(1, 8, 6).scale(0.03, 0.2, 0.16), 0.21, 1.02, 0.5), at(new T.SphereGeometry(1, 8, 6).scale(0.03, 0.2, 0.16), -0.21, 1.02, 0.5),   // ears
        at(new T.CylinderGeometry(0.075, 0.03, 0.75, 6), 0, 0.64, 0.8, 0.22, 0, 0),                                                                             // trunk
        at(new T.ConeGeometry(0.025, 0.28, 5), 0.08, 0.82, 0.78, 1.9, 0, 0), at(new T.ConeGeometry(0.025, 0.28, 5), -0.08, 0.82, 0.78, 1.9, 0, 0),              // tusks
        ...[[-0.19, -0.3], [0.19, -0.3], [-0.19, 0.3], [0.19, 0.3]].map(([x, z]) => at(new T.CylinderGeometry(0.095, 0.09, 0.66, 7), x, 0.33, z))
      ]);
      const N = 2 * 6 * 31, EN = 2 * 5;
      const mCloth = this.swaying(cloth, new T.MeshStandardMaterial({ color: 0xa8a8a8, roughness: 0.9 }), N, 0.012);   // dulled by dust and distance
      const mBody = this.swaying(body, new T.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.8, metalness: 0.1 }), N, 0.012);
      const eC = this.swaying(eCloth, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), EN, 0.004);
      const eB = this.swaying(eBody, new T.MeshStandardMaterial({ color: 0x5a524c, roughness: 0.9 }), EN, 0.004);
      const R = rng(31), D = new T.Object3D(), cc = new T.Color();
      let k = 0, e = 0;
      ['white', 'black'].forEach(side => {
        const s = side === 'white' ? 1 : -1, P = ARMY[side];
        for (let row = 0; row < 6; row++) for (let i = 0; i < 31; i++) {
          const x = -9.3 + i * 0.62 + (row % 2) * 0.31 + (R() - 0.5) * 0.12, z = s * (7.3 + row * 0.7 + (R() - 0.5) * 0.12);
          D.position.set(x, fieldHeight(x, z), z); D.rotation.set(0, P.face + (R() - 0.5) * 0.3, 0); D.scale.setScalar(0.92 + R() * 0.16); D.updateMatrix();
          mCloth.setMatrixAt(k, D.matrix); mBody.setMatrixAt(k, D.matrix);
          mCloth.setColorAt(k, cc.set(P.cloth[(R() * P.cloth.length) | 0]).offsetHSL(0, 0, (R() - 0.5) * 0.08)); k++;
        }
        for (let i = 0; i < 5; i++) {
          const x = -8 + i * 4 + (R() - 0.5) * 0.6, z = s * (12.4 + (R() - 0.5) * 0.8);
          D.position.set(x, fieldHeight(x, z), z); D.rotation.set(0, P.face + (R() - 0.5) * 0.4, 0); D.scale.setScalar(0.95 + R() * 0.1); D.updateMatrix();
          eC.setMatrixAt(e, D.matrix); eB.setMatrixAt(e, D.matrix); eC.setColorAt(e, cc.set(P.cloth[i % 2])); e++;
        }
      });
    }

    // camps behind each army: shamiana tents and campfires
    camps() {
      const R = rng(53);
      ['white', 'black'].forEach(side => {
        const s = side === 'white' ? 1 : -1, P = ARMY[side];
        const stripes = Tex.stripes(P.tent[0], P.tent[1], 8);
        const canopyM = new T.MeshStandardMaterial({ map: stripes, roughness: 0.9 }), wallM = new T.MeshStandardMaterial({ map: stripes, roughness: 0.9, side: T.DoubleSide });
        for (let i = 0; i < 9; i++) {
          const x = -15 + i * 3.7 + (R() - 0.5) * 1.5, z = s * (16.5 + R() * 6), r = 0.8 + R() * 0.5;
          const g = new T.Group(); g.position.set(x, fieldHeight(x, z), z); g.rotation.y = R() * TAU;
          const canopy = new T.Mesh(new T.ConeGeometry(r * 1.15, r * 0.8, 8), canopyM); canopy.position.y = r * 0.75 + r * 0.4; canopy.castShadow = true; g.add(canopy);
          const wall = new T.Mesh(new T.CylinderGeometry(r, r, r * 0.75, 8, 1, true), wallM); wall.position.y = r * 0.375; g.add(wall);
          const pole = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.4, 5), this.wood); pole.position.y = r * 1.55 + 0.2; g.add(pole);
          this.group.add(g);
        }
        [-6.5, 6.5].forEach((x0, j) => this.campfire(x0 + (R() - 0.5), s * (13.2 + R()), j + (s > 0 ? 0 : 2)));
      });
    }
    campfire(x, z, i) {
      const g = new T.Group(); g.position.set(x, fieldHeight(x, z), z);
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; const log = new T.Mesh(new T.CylinderGeometry(0.025, 0.03, 0.34, 5), this.wood); log.position.set(Math.cos(a) * 0.08, 0.05, Math.sin(a) * 0.08); log.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); g.add(log); }
      const ember = new T.Mesh(new T.CircleGeometry(0.16, 12), new T.MeshBasicMaterial({ color: 0xff6a1a })); ember.rotation.x = -Math.PI / 2; ember.position.y = 0.01; g.add(ember);
      const mkFlame = (r, h, c, o) => { const f = new T.Mesh(new T.ConeGeometry(r, h, 8, 1, true), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide })); f.position.y = 0.03 + h / 2; g.add(f); this.flames.push({ m: f, ph: i + h * 4, base: 1, flame: true }); };
      mkFlame(0.15, 0.42, 0xff6a1a, 0.55); mkFlame(0.1, 0.32, 0xffb43a, 0.7); mkFlame(0.05, 0.22, 0xfff0a0, 0.8);
      const l = new T.PointLight(0xff8a3a, 1.6, 9, 1.6); l.position.set(x, g.position.y + 0.5, z); this.group.add(l); this.lights.push({ l, ph: i * 2.1, base: 1.6 });
      this.group.add(g); this.fires.push([x, g.position.y, z]);
    }

    // dhvaja war banners carried in the ranks
    banners() {
      ['white', 'black'].forEach(side => {
        const s = side === 'white' ? 1 : -1, P = ARMY[side];
        [-7.5, -2.5, 2.5, 7.5].forEach((x, i) => {
          const z = s * 10.7, y0 = fieldHeight(x, z);
          const pole = new T.Mesh(new T.CylinderGeometry(0.018, 0.024, 2.4, 6), this.wood); pole.position.set(x, y0 + 1.2, z); pole.castShadow = true; this.group.add(pole);
          const top = new T.Mesh(new T.ConeGeometry(0.04, 0.18, 6), this.gold); top.position.set(x, y0 + 2.48, z); this.group.add(top);
          const geo = new T.PlaneGeometry(0.9, 0.5, 12, 4), pos = geo.attributes.position;
          for (let k = 0; k < pos.count; k++) { const u = pos.getX(k) / 0.9 + 0.5, v = pos.getY(k); if (u > 0.7 && Math.abs(v) < 0.1 * (u - 0.7) / 0.3 * 2.4) pos.setX(k, pos.getX(k) - (u - 0.7) * 0.45 * (1 - Math.abs(v) / 0.25)); }
          const cloth = new T.Mesh(geo, new T.MeshStandardMaterial({ color: P.flag[i % 2], side: T.DoubleSide, roughness: 0.8 }));
          cloth.position.set(x + 0.47, y0 + 2.12, z); cloth.castShadow = true; this.group.add(cloth);
          const emb = new T.Mesh(new T.CircleGeometry(0.1, 12), new T.MeshBasicMaterial({ color: 0xf6d36a, side: T.DoubleSide })); emb.position.set(0, 0, 0.005); cloth.add(emb);
          this.flags.push({ mesh: cloth, base: Float32Array.from(pos.array), ph: i * 1.3 + s, w: 0.9 });
        });
      });
    }

    // nagara war drums on the flanks of each army
    drums() {
      [[-10.6, 7.2], [10.6, 7.2], [-10.6, -7.2], [10.6, -7.2]].forEach(([x, z]) => {
        const g = new T.Group(); g.position.set(x, fieldHeight(x, z), z); g.scale.setScalar(0.4);
        const body = new T.Mesh(new T.SphereGeometry(0.5, 14, 10, 0, TAU, Math.PI / 2, Math.PI / 2), this.bronze); body.position.y = 0.55; body.castShadow = true; g.add(body);
        const head = new T.Mesh(new T.CircleGeometry(0.5, 20), std(0xe0cfa6, 0.8, 0)); head.rotation.x = -Math.PI / 2; head.position.y = 0.56; g.add(head);
        const rim = new T.Mesh(new T.TorusGeometry(0.5, 0.03, 6, 22), this.gold); rim.rotation.x = Math.PI / 2; rim.position.y = 0.56; g.add(rim);
        for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; const leg = new T.Mesh(new T.CylinderGeometry(0.03, 0.04, 0.6, 5), this.dark); leg.position.set(Math.sin(a) * 0.3, 0.3, Math.cos(a) * 0.3); g.add(leg); }
        this.group.add(g);
      });
    }

    // layered ridges on both horizons and a hill fort behind the dark army, tinted by haze
    distant() {
      const layer = (z, col, h, seed, n, flip) => {
        // weathered ridgeline: long smooth swells with small irregular shoulders (no cardboard peaks)
        const sh = new T.Shape(); sh.moveTo(-150, 0); n *= 4;
        for (let i = 0; i <= n; i++) { const x = -150 + i * 300 / n, u = x * 0.02 + seed;
          sh.lineTo(x, h * (0.35 + 0.35 * fbm(u, seed) + 0.3 * Math.pow(Math.sin(u * 0.9) * 0.5 + 0.5, 2))); }
        sh.lineTo(150, 0); sh.lineTo(-150, 0);
        const m = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ color: col })); m.position.set(0, -2, z); if (flip) m.rotation.y = Math.PI; this.group.add(m);
      };
      layer(-130, 0x5a3a4a, 20, 5, 40); layer(-100, 0x4a2f40, 13, 8, 36); layer(-75, 0x3b2638, 8, 13, 30);
      layer(130, 0x6a4a50, 16, 17, 40, true); layer(95, 0x553844, 10, 19, 34, true);
      const fort = new T.Group(); fort.position.set(40, -2, -85); this.group.add(fort);
      const fm = new T.MeshBasicMaterial({ color: 0x2c1c30 });
      const wall = new T.Mesh(new T.BoxGeometry(46, 9, 3), fm); wall.position.y = 4.5; fort.add(wall);
      for (let i = 0; i < 34; i++) { const k = new T.Mesh(new T.BoxGeometry(0.9, 1.1, 1.0), fm); k.position.set(-22 + i * 1.35, 9.5, 0); fort.add(k); }
      [-20, -8, 6, 21].forEach((x, i) => { const tw = new T.Mesh(new T.CylinderGeometry(2.6, 3.0, 13 + (i % 2) * 3, 10), fm); tw.position.set(x, 6.5 + (i % 2) * 1.5, 0); fort.add(tw); const d = new T.Mesh(new T.SphereGeometry(2.7, 10, 6, 0, TAU, 0, Math.PI / 2), fm); d.position.set(x, 13.5 + (i % 2) * 3, 0); fort.add(d); const sp = new T.Mesh(new T.ConeGeometry(0.2, 2, 5), fm); sp.position.set(x, 17.2 + (i % 2) * 3, 0); fort.add(sp); });
      const wm = new T.MeshBasicMaterial({ color: 0xffb04a });
      for (let i = 0; i < 18; i++) { const w = new T.Mesh(new T.PlaneGeometry(0.5, 0.9), wm); w.position.set(-21 + i * 2.5, 5 + (i % 3), 1.6); fort.add(w); }
    }

    // smoke of the wider battle, campfire embers and low drifting dust
    ambient() {
      this.glow = new root.Core.Particles(this.scene, 700, true);
      this.smoke = new root.Core.Particles(this.scene, 900, false);
      this.fx = { update: (dt, camera, vh) => { this.glow.update(dt, camera, vh); this.smoke.update(dt, camera, vh); } };
      [[-19, -27], [23, -21], [-31, 7], [27, 15], [-13, 31], [9, -38]].forEach(([x, z], i) => this.plumes.push({ x, y: fieldHeight(x, z), z, acc: 0, rate: 3 + (i % 3), big: 1 + (i % 2) * 0.6 }));
      this.acc = 0; this.hazeAcc = 0;
    }

    update(dt, t) {
      this.time = t; this.uniforms.uTime.value = t;
      this.flags.forEach(f => {
        const p = f.mesh.geometry.attributes.position, W = f.w || 1.8;
        for (let i = 0; i < p.count; i++) {
          const bx = f.base[i * 3], by = f.base[i * 3 + 1], u = bx / W + 0.5;
          p.setZ(i, (Math.sin(bx * 4 / W * 1.8 - t * 4 + f.ph) * 0.12 + Math.sin(bx * 9 / W * 1.8 - t * 6.5 + f.ph) * 0.03) * u * W / 1.8);
          p.setY(i, by + Math.sin(bx * 3 - t * 3 + f.ph) * 0.04 * u * W / 1.8);
        }
        p.needsUpdate = true; f.mesh.geometry.computeVertexNormals();
      });
      this.flames.forEach(f => { const k = 1 + Math.sin(t * 11 + f.ph * 3) * 0.12 + Math.sin(t * 23 + f.ph) * 0.07; if (f.flame) { f.m.scale.set(1 / k, k, 1 / k); f.m.rotation.y += 0.05; } else f.m.scale.setScalar(k * 0.95); });
      this.lights.forEach(l => { l.l.intensity = l.base * (1 + Math.sin(t * 13 + l.ph) * 0.12 + Math.sin(t * 31 + l.ph * 2) * 0.08); });
      const R = this.R, wind = 0.25 + 0.1 * Math.sin(t * 0.13);
      // campfire embers and thin smoke
      this.acc += dt * 14;
      while (this.acc > 1) {
        this.acc -= 1;
        const f = this.fires[(R() * this.fires.length) | 0];
        this.glow.emit({ x: f[0] + (R() - 0.5) * 0.15, y: f[1] + 0.2, z: f[2] + (R() - 0.5) * 0.15, vx: (R() - 0.5) * 0.2 + wind * 0.3, vy: 0.4 + R() * 0.6, vz: (R() - 0.5) * 0.2, life: 1.5 + R() * 1.5, size: 0.03 + R() * 0.03, size2: 0.005, color: R() > 0.5 ? 0xff9a3a : 0xffd070, drag: 0.3 });
        if (R() < 0.4) this.smoke.emit({ x: f[0], y: f[1] + 0.4, z: f[2], vx: wind * 0.4, vy: 0.25 + R() * 0.1, vz: (R() - 0.5) * 0.05, life: 6, size: 0.25, size2: 1.4, color: 0x6a625a, alpha: 0.16, drag: 0.1 });
      }
      // billowing columns from burning ground across the wider battlefield
      this.plumes.forEach(p => {
        p.acc += dt * p.rate;
        while (p.acc > 1) {
          p.acc -= 1;
          this.smoke.emit({ x: p.x + (R() - 0.5) * 0.8, y: p.y + 0.3, z: p.z + (R() - 0.5) * 0.8, vx: wind * (0.6 + R() * 0.4), vy: 0.7 + R() * 0.4, vz: (R() - 0.5) * 0.15, life: 13 + R() * 5, size: 1.2 * p.big, size2: 7 * p.big, color: R() > 0.5 ? 0x2e2824 : 0x4a403a, alpha: 0.34, drag: 0.05 });
          if (R() < 0.5) this.glow.emit({ x: p.x + (R() - 0.5) * 0.8, y: p.y + 0.2, z: p.z + (R() - 0.5) * 0.8, vy: 0.5, life: 0.9, size: 1.2 * p.big, size2: 0.4, color: 0xff6a20, alpha: 0.5 });
        }
      });
      // low dust drifting across the field and between the ranks
      this.hazeAcc += dt * 3.5;
      while (this.hazeAcc > 1) {
        this.hazeAcc -= 1;
        const a = R() * TAU, r = 5.5 + R() * 9, x = Math.cos(a) * r, z = Math.sin(a) * r;
        this.smoke.emit({ x, y: fieldHeight(x, z) + 0.15 + R() * 0.3, z, vx: wind * 1.2, vy: 0.02, vz: (R() - 0.5) * 0.1, life: 9 + R() * 4, size: 1.8, size2: 4.0, color: 0x9a7a5a, alpha: 0.07, drag: 0 });
      }
    }
  }

  Environment.fieldHeight = fieldHeight;
  root.Environment = Environment;
})(window);
