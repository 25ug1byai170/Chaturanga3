// ===== TerrainEffects: terrain-aware particles (GPU point sprites, two draw calls total) =====
// Bursts on footfalls / arrivals / impacts (dust, sand, splash, mud, snow, ice glints, rock chips, leaves, salt)
// and ambient weather per base terrain (snowfall, river/marsh mist, desert heat motes, forest fireflies).
(function (root) {
  'use strict';
  const { Particles, rng } = root.Core;
  const Reg = root.TerrainRegistry;
  const hex = s => parseInt(String(s).replace('#', ''), 16);

  // particle sources lifted onto the 3D ground under (x, z)
  const lift = (P, gy) => ({ burst: (x, y, z, n, o) => P.burst(x, y + gy, z, n, o), emit: o => { o.y += gy; P.emit(o); } });
  const groundY = (x, z) => (root.Ground ? root.Ground.at(x, z) : 0);

  const RATE = { snow: 0.8, mist: 0.25, heat: 0.3, glint: 0.5, fireflies: 0.18, motes: 0.15, dust: 0.12 };

  class TerrainEffects {
    constructor(scene) {
      this.soft = new Particles(scene, 1200, false);
      this.glow = new Particles(scene, 600, true);
      this.R = rng(4242); this.acc = new Float32Array(64); this.aura = new Float32Array(64); this.wind = 0.15;
    }

    burst(kind, x, z, s, terrain) {
      const R = this.R, gy = groundY(x, z), soft = lift(this.soft, gy), glow = lift(this.glow, gy);
      s = Math.max(0.15, s || 1);
      const ground = terrain ? [hex(terrain.c1), hex(terrain.c2)] : [0xcaa57b, 0xb98f64];
      const n = k => Math.max(2, Math.round(k * s));
      switch (kind) {
        case 'splash':
          soft.burst(x, 0.05, z, n(16), { speed: 1.5 * s, up: 1.3, life: 0.7, size: 0.06, size2: 0.03, color: [0xe6f6ff, 0xa8d6e6, 0xffffff], grav: 6, drag: 0.4, alpha: 0.85, spread: 0.25, rand: R });
          soft.burst(x, 0.04, z, n(4), { speed: 0.3, up: 0.1, life: 1.4, size: 0.25, size2: 0.7, color: 0xd8eef4, grav: 0, drag: 2, alpha: 0.25, spread: 0.3, rand: R });
          break;
        case 'mud':
          soft.burst(x, 0.05, z, n(12), { speed: 1.0 * s, up: 0.9, life: 0.7, size: 0.06, size2: 0.05, color: [0x3a3020, 0x4a3c24, 0x2a2418], grav: 7, drag: 0.6, alpha: 0.95, spread: 0.25, rand: R });
          break;
        case 'snow':
          soft.burst(x, 0.05, z, n(10), { speed: 0.6 * s, up: 0.5, life: 1.2, size: 0.12, size2: 0.4, color: [0xffffff, 0xeaf2ff], grav: 0.3, drag: 1.8, alpha: 0.7, spread: 0.3, rand: R });
          break;
        case 'ice':
          glow.burst(x, 0.06, z, n(10), { speed: 0.8 * s, up: 0.6, life: 0.5, size: 0.05, size2: 0.01, color: [0xffffff, 0xcdeeff], grav: 3, drag: 0.8, rand: R });
          soft.burst(x, 0.04, z, n(5), { speed: 0.4, up: 0.2, life: 0.9, size: 0.1, size2: 0.25, color: 0xe8f6ff, drag: 2, alpha: 0.4, spread: 0.2, rand: R });
          break;
        case 'debris':
          soft.burst(x, 0.05, z, n(10), { speed: 1.2 * s, up: 0.8, life: 0.8, size: 0.04, size2: 0.035, color: [0x5a524a, 0x7a7068, 0x3a3430], grav: 8, drag: 0.4, alpha: 1, spread: 0.2, rand: R });
          soft.burst(x, 0.04, z, n(6), { speed: 0.5, up: 0.3, life: 1.1, size: 0.16, size2: 0.45, color: ground, grav: -0.05, drag: 2, alpha: 0.35, spread: 0.3, rand: R });
          break;
        case 'leaves':
          soft.burst(x, 0.12, z, n(10), { speed: 0.7 * s, up: 0.9, life: 2.0, size: 0.05, size2: 0.04, color: [0x3f7a2a, 0x6a8a30, 0x8a6a2a], grav: 0.8, drag: 1.6, alpha: 0.95, spread: 0.35, rand: R });
          break;
        case 'salt':
          glow.burst(x, 0.05, z, n(8), { speed: 0.6 * s, up: 0.4, life: 0.6, size: 0.04, size2: 0.01, color: 0xffffff, grav: 2, drag: 1, rand: R });
          soft.burst(x, 0.04, z, n(8), { speed: 0.6 * s, up: 0.3, life: 1.0, size: 0.14, size2: 0.4, color: [0xf6f2ea, 0xe0d8c8], grav: -0.05, drag: 2, alpha: 0.4, spread: 0.3, rand: R });
          break;
        case 'grass':
          soft.burst(x, 0.06, z, n(8), { speed: 0.6 * s, up: 0.6, life: 0.9, size: 0.035, size2: 0.03, color: [0x6a8a30, 0x8aa040, 0xb0a050], grav: 2.5, drag: 1.2, alpha: 0.9, spread: 0.3, rand: R });
          soft.burst(x, 0.04, z, n(4), { speed: 0.4, up: 0.2, life: 0.9, size: 0.14, size2: 0.35, color: ground, drag: 2, alpha: 0.3, spread: 0.3, rand: R });
          break;
        default: // dust / sand
          soft.burst(x, 0.04, z, n(12), { speed: 0.8 * s, up: 0.35, life: 1.1, size: 0.18, size2: 0.55, color: ground, grav: -0.06, drag: 2.0, alpha: 0.45, spread: 0.3, rand: R });
      }
    }

    // royal escort: marigold petals and a ring of golden motes
    royal(x, z, side) {
      const R = this.R, gy = groundY(x, z), sp = lift(this.soft, gy), gp = lift(this.glow, gy);
      for (let i = 0; i < 18; i++) sp.emit({ x: x + (R() - 0.5) * 0.5, y: 0.5 + R() * 0.4, z: z + (R() - 0.5) * 0.5, vx: (R() - 0.5) * 0.8, vy: 0.4 + R() * 0.4, vz: (R() - 0.5) * 0.8, life: 1.8 + R(), size: 0.07, size2: 0.05, color: R() > 0.5 ? 0xff9a1f : (side === 'white' ? 0xffc21a : 0xc0392b), grav: 0.9, drag: 1.4, alpha: 0.95 });
      for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; gp.emit({ x: x + Math.cos(a) * 0.42, y: 0.05, z: z + Math.sin(a) * 0.42, vx: 0, vy: 0.35 + R() * 0.2, vz: 0, life: 1.2, size: 0.06, size2: 0.01, color: 0xffd36a }); }
    }

    // ambient weather; `tm` gives base ids and active state
    ambient(dt, tm) {
      const R = this.R, sq = tm.trans.sq;
      for (let i = 0; i < 64; i++) {
        const t = Reg.get(sq[i].base), rate = RATE[t.ambient] || 0;
        const cx = (i % 8) - 3.5, cz = Math.floor(i / 8) - 3.5;
        this.acc[i] += dt * rate;
        while (this.acc[i] >= 1) {
          this.acc[i] -= 1;
          const x = cx + (R() - 0.5) * 0.95, z = cz + (R() - 0.5) * 0.95, gy = groundY(x, z), soft = lift(this.soft, gy), glow = lift(this.glow, gy);
          switch (t.ambient) {
            case 'snow': soft.emit({ x, y: 1.3 + R() * 0.8, z, vx: this.wind * (0.5 + R()), vy: -0.3 - R() * 0.15, vz: (R() - 0.5) * 0.1, life: 4.5, size: 0.035, size2: 0.03, color: 0xffffff, alpha: 0.85 }); break;
            case 'mist': soft.emit({ x, y: 0.06 + R() * 0.1, z, vx: this.wind * 0.4, vy: 0.01, vz: (R() - 0.5) * 0.05, life: 5, size: 0.55, size2: 1.1, color: 0xd6e4e8, alpha: 0.12 }); break;
            case 'heat': glow.emit({ x, y: 0.05, z, vx: this.wind * 0.3, vy: 0.12 + R() * 0.1, vz: 0, life: 2.5, size: 0.03, size2: 0.01, color: 0xffb060, alpha: 0.35 }); break;
            case 'glint': glow.emit({ x, y: 0.02, z, life: 0.5, size: 0.05, size2: 0.005, color: 0xffffff, alpha: 0.9 }); break;
            case 'fireflies': glow.emit({ x, y: 0.12 + R() * 0.3, z, vx: (R() - 0.5) * 0.15, vy: (R() - 0.5) * 0.05, vz: (R() - 0.5) * 0.15, life: 3, size: 0.04, size2: 0.03, color: 0xd8ff6a, alpha: 0.8 }); break;
            case 'motes': soft.emit({ x, y: 0.1 + R() * 0.3, z, vx: this.wind * 0.6, vy: 0.04, vz: 0, life: 3, size: 0.02, size2: 0.02, color: 0xf4e8c0, alpha: 0.45 }); break;
            case 'dust': soft.emit({ x, y: 0.03, z, vx: this.wind * 1.4, vy: 0.02, vz: (R() - 0.5) * 0.1, life: 2.2, size: 0.1, size2: 0.3, color: hex(t.c1), alpha: 0.18 }); break;
          }
        }
        // royal aura while a Maharaja / Maharani holds the square
        const s = sq[i];
        if (s.cur && (s.cur.type === 'king' || s.cur.type === 'queen') && s.blend > 0.6) {
          this.aura[i] += dt * 0.9;
          while (this.aura[i] >= 1) { this.aura[i] -= 1; const a = R() * Math.PI * 2, ax = cx + Math.cos(a) * 0.4, az = cz + Math.sin(a) * 0.4; this.glow.emit({ x: ax, y: 0.04 + groundY(ax, az), z: cz + Math.sin(a) * 0.4, vy: 0.25, life: 1.4, size: 0.045, size2: 0.01, color: 0xffd36a, alpha: 0.8 }); }
        }
      }
    }

    update(dt, camera, vh) { this.soft.update(dt, camera, vh); this.glow.update(dt, camera, vh); }
    clear() { this.soft.clear(); this.glow.clear(); }
  }

  root.TerrainEffects = TerrainEffects;
})(typeof window !== 'undefined' ? window : globalThis);
