// ===== Effects: dust, sparks, golden motes, marigold petals, light column =====
(function (root) {
  'use strict';
  const T = root.THREE;
  const { Particles, rng } = root.Core;

  class Effects {
    constructor(scene) {
      this.scene = scene;
      this.dust = new Particles(scene, 500, false);
      this.glow = new Particles(scene, 900, true);
      this.R = rng(1234);
      this.columns = [];
    }
    r() { return this.R(); }
    // ground dust puff
    dustPuff(x, z, n, scale, dir) {
      const gy = root.Ground.at(x, z);
      this.dust.burst(x, 0.04 + gy, z, n || 8, { speed: 0.5 * (scale || 1), up: 0.25, life: 0.8, size: 0.16 * (scale || 1), size2: 0.42 * (scale || 1), color: [0xcaa57b, 0xb98f64, 0xdcc196], grav: -0.1, drag: 2.2, alpha: 0.45, spread: 0.25, rand: this.R });
      if (dir) for (let i = 0; i < (n || 8) / 2; i++) this.dust.emit({ x, y: 0.05 + gy, z, vx: dir.x * (0.8 + this.r()), vy: 0.1, vz: dir.z * (0.8 + this.r()), life: 0.7, size: 0.14, size2: 0.4, color: 0xcaa57b, drag: 2, alpha: 0.4 });
    }
    sparks(x, y, z, n, big) {
      this.glow.burst(x, y, z, n || 14, { speed: big ? 3.2 : 2.2, up: 0.7, life: big ? 0.7 : 0.5, size: big ? 0.07 : 0.05, size2: 0.01, color: [0xfff1b0, 0xffc04a, 0xffffff, 0xff8a2a], grav: 4.5, drag: 0.6, rand: this.R });
      this.glow.emit({ x, y, z, life: 0.16, size: big ? 0.9 : 0.55, size2: 0.1, color: 0xfff0c0, alpha: 0.9 });
    }
    // golden dissolve for a defeated piece
    dissolve(x, z, h) {
      const gy = root.Ground.at(x, z);
      for (let i = 0; i < 46; i++) {
        const R = this.R; this.glow.emit({ x: x + (R() - 0.5) * 0.5, y: gy + 0.1 + R() * h, z: z + (R() - 0.5) * 0.5, vx: (R() - 0.5) * 0.6, vy: 0.5 + R() * 1.2, vz: (R() - 0.5) * 0.6, life: 1 + R(), size: 0.06 + R() * 0.07, size2: 0.01, color: R() > 0.4 ? 0xffd066 : 0xffa84a, drag: 0.7, grav: -0.2 });
      }
      this.petals(x, z, 18);
    }
    petals(x, z, n) {
      const gy = root.Ground.at(x, z);
      for (let i = 0; i < n; i++) { const R = this.R; this.dust.emit({ x: x + (R() - 0.5) * 0.4, y: gy + 0.2 + R() * 0.6, z: z + (R() - 0.5) * 0.4, vx: (R() - 0.5) * 1.1, vy: 0.9 + R() * 0.8, vz: (R() - 0.5) * 1.1, life: 1.6 + R(), size: 0.1, size2: 0.06, color: R() > 0.5 ? 0xff9a1f : 0xffc21a, grav: 0.8, drag: 1.2, alpha: 0.95 }); }
    }
    // victory / promotion pillar of light
    column(x, z, color, dur) {
      const g = new T.Mesh(new T.CylinderGeometry(0.38, 0.5, 3.4, 20, 1, true), new T.MeshBasicMaterial({ color: color || 0xffd36a, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      g.position.set(x, 1.7 + root.Ground.at(x, z), z); this.scene.add(g); this.columns.push({ m: g, t: 0, dur: dur || 1.4 });
    }
    ring(x, z, color) {
      const m = new T.Mesh(new T.RingGeometry(0.2, 0.32, 40), new T.MeshBasicMaterial({ color: color || 0xffd36a, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03 + root.Ground.at(x, z), z); this.scene.add(m); this.columns.push({ m, t: 0, dur: 0.8, ring: true });
    }
    update(dt, camera, vh) {
      this.dust.update(dt, camera, vh); this.glow.update(dt, camera, vh);
      for (let i = this.columns.length - 1; i >= 0; i--) {
        const c = this.columns[i]; c.t += dt; const k = c.t / c.dur;
        if (k >= 1) { this.scene.remove(c.m); c.m.geometry.dispose(); c.m.material.dispose(); this.columns.splice(i, 1); continue; }
        if (c.ring) { c.m.scale.setScalar(1 + k * 5); c.m.material.opacity = 0.9 * (1 - k); }
        else { c.m.material.opacity = Math.sin(k * Math.PI) * 0.45; c.m.scale.set(1 - k * 0.3, 1, 1 - k * 0.3); c.m.rotation.y += dt * 2; }
      }
    }
    clear() { this.dust.clear(); this.glow.clear(); this.columns.forEach(c => { this.scene.remove(c.m); }); this.columns.length = 0; }
  }
  root.Effects = Effects;
})(window);
