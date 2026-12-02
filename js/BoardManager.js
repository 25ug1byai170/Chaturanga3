// ===== BoardManager: the 8x8 royal board, square picking and all square indicators =====
// Square (row, col): row 0 = rank 8 (Maharaja of the dark army's side), col 0 = file a.
// World: x = col - 3.5, z = row - 3.5, board top at y = 0.
(function (root) {
  'use strict';
  const T = root.THREE, A = root.Assets;
  const { Tex, std } = A;
  const FILES = 'abcdefgh';

  const world = (r, c, y) => new T.Vector3(c - 3.5, y || 0, r - 3.5);
  const name = (r, c) => FILES[c] + (8 - r);

  class BoardManager {
    constructor(scene) {
      this.scene = scene;
      this.group = new T.Group(); scene.add(this.group);
      this.squares = [];            // squares[r][c] = mesh
      this.overlays = [];           // flat tinted overlays
      this.markers = new Map();     // key -> Group (3D marker)
      this.state = { selected: null, legal: [], last: [], check: null, hover: null, mate: null };
      this.time = 0;
      this.plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
      this.ray = new T.Raycaster();
      this.build();
    }

    build() {
      const g = this.group;
      // --- squares: pale sandstone vs dark carved wood, each with an inlaid lotus
      const lightTex = Tex.square('#e9d3a6', 'rgba(150,100,45,0.9)', 11);
      const darkTex = Tex.square('#5a3419', 'rgba(224,176,74,0.85)', 31);
      const lightMat = std(0xffffff, 0.55, 0.05, { map: lightTex });
      const darkMat = std(0xffffff, 0.45, 0.12, { map: darkTex });
      const sqGeo = new T.BoxGeometry(0.995, 0.12, 0.995);
      for (let r = 0; r < 8; r++) {
        this.squares[r] = []; this.overlays[r] = [];
        for (let c = 0; c < 8; c++) {
          const m = new T.Mesh(sqGeo, (r + c) % 2 === 0 ? lightMat : darkMat);
          m.position.set(c - 3.5, -0.06, r - 3.5); m.receiveShadow = true;
          m.userData.sq = [r, c]; m.name = 'sq-' + name(r, c);
          g.add(m); this.squares[r][c] = m;
          const ov = new T.Mesh(new T.PlaneGeometry(0.97, 0.97), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
          ov.rotation.x = -Math.PI / 2; ov.position.set(c - 3.5, 0.006, r - 3.5); ov.renderOrder = 2; ov.visible = false; ov.userData.dynamic = true;
          g.add(ov); this.overlays[r][c] = ov;
        }
      }
      // --- carved border with gold inlay
      const bTex = Tex.border();
      const sand = std(0xffffff, 0.8, 0, { map: Tex.sandstone('#c9895a', 4, [2, 1]) });
      const W = 0.7, L = 8 + W * 2;
      // top faces carry the pattern (rotate texture on side strips)
      const mk = (w, d, x, z, vertical) => {
        const t = bTex.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T.RepeatWrapping;
        t.repeat.set(vertical ? 1 : 2.4, 1); t.center.set(0.5, 0.5); t.rotation = vertical ? Math.PI / 2 : 0; t.repeat.set(vertical ? 1 : 2.4, vertical ? 2.4 : 1);
        t.repeat.set(2.4, 1);
        const top = new T.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.2 });
        const m = new T.Mesh(new T.BoxGeometry(w, 0.16, d), [sand, sand, top, sand, sand, sand]);
        m.position.set(x, -0.02, z); m.receiveShadow = true; m.castShadow = true; g.add(m);
        return m;
      };
      mk(L, W, 0, -(4 + W / 2), false); mk(L, W, 0, 4 + W / 2, false);
      const sideL = mk(W, 8, -(4 + W / 2), 0, true), sideR = mk(W, 8, 4 + W / 2, 0, true);
      [sideL, sideR].forEach(m => { m.material[2].map.rotation = Math.PI / 2; m.material[2].map.repeat.set(1, 2.4); m.material[2].map.needsUpdate = true; });
      // inner gold inlay line and outer bronze rail
      const gold = std(0xe0b04a, 0.25, 0.95), bronze = std(0x8a5a2a, 0.35, 0.85);
      const line = (w, d, x, z, m, h) => { const b = new T.Mesh(new T.BoxGeometry(w, h || 0.03, d), m); b.position.set(x, 0.07, z); b.castShadow = true; g.add(b); };
      line(8.04, 0.05, 0, -4.02, gold); line(8.04, 0.05, 0, 4.02, gold); line(0.05, 8.04, -4.02, 0, gold); line(0.05, 8.04, 4.02, 0, gold);
      line(L + 0.06, 0.08, 0, -(L / 2), bronze, 0.07); line(L + 0.06, 0.08, 0, L / 2, bronze, 0.07); line(0.08, L, -(L / 2), 0, bronze, 0.07); line(0.08, L, L / 2, 0, bronze, 0.07);
      // corner lotus finials
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        const p = new T.Group(); p.position.set(sx * (L / 2 - 0.02), 0.09, sz * (L / 2 - 0.02));
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const pt = new T.Mesh(new T.ConeGeometry(0.06, 0.2, 5), gold); pt.position.set(Math.sin(a) * 0.1, 0.1, Math.cos(a) * 0.1); pt.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5); p.add(pt); }
        const bud = new T.Mesh(new T.SphereGeometry(0.07, 10, 8), std(0xd8343c, 0.3, 0.3)); bud.position.y = 0.14; p.add(bud);
        p.traverse(o => o.isMesh && (o.castShadow = true)); g.add(p);
      });
      // file / rank labels carved into the border (both sides)
      const lblMat = (ch) => new T.MeshBasicMaterial({ map: Tex.label(ch), transparent: true, depthWrite: false });
      for (let i = 0; i < 8; i++) {
        const f = FILES[i].toUpperCase(), rk = String(8 - i);
        [[(i - 3.5), 4.38, 0], [(i - 3.5), -4.38, Math.PI]].forEach(([x, z, rot]) => { const m = new T.Mesh(new T.PlaneGeometry(0.42, 0.42), lblMat(f)); m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, 0.065, z); m.renderOrder = 3; g.add(m); });
        [[-4.38, i - 3.5, Math.PI / 2], [4.38, i - 3.5, -Math.PI / 2]].forEach(([x, z, rot]) => { const m = new T.Mesh(new T.PlaneGeometry(0.42, 0.42), lblMat(rk)); m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, 0.065, z); m.renderOrder = 3; g.add(m); });
      }
      // --- stepped sandstone plinth with carved lotus frieze
      const stoneTex = Tex.sandstone('#c98f5e', 9, [4, 1]);
      const stone = std(0xffffff, 0.85, 0, { map: stoneTex });
      const friezeTex = Tex.border(); friezeTex.wrapS = friezeTex.wrapT = T.RepeatWrapping; friezeTex.repeat.set(3, 1);
      const frieze = std(0xffffff, 0.7, 0.1, { map: friezeTex });
      const tiers = [[10.0, -0.1, 0.44, frieze], [11.8, -0.54, 0.44, stone], [13.8, -0.98, 0.52, frieze]];
      tiers.forEach(([s, top, h, side]) => {
        const m = new T.Mesh(new T.BoxGeometry(s, h, s), [side, side, stone, stone, side, side]);
        m.position.set(0, top - h / 2, 0); m.receiveShadow = true; m.castShadow = true; g.add(m);
      });
      // corner stair/lotus posts along plinth edge and diya lamps
      this.lamps = [];
      for (let i = 0; i < 28; i++) {
        const t = i / 28 * 4, side = Math.floor(t), u = (t - side) * 13.2 - 6.6;
        const pos = [[u, 6.7], [6.7, -u], [-u, -6.7], [-6.7, u]][side];
        const lamp = new T.Mesh(new T.SphereGeometry(0.05, 6, 5), new T.MeshBasicMaterial({ color: 0xffb23a }));
        lamp.position.set(pos[0], -0.99 + 0.56, pos[1]); lamp.scale.y = 1.4; lamp.userData.dynamic = true; g.add(lamp); this.lamps.push(lamp);
        const cup = new T.Mesh(new T.CylinderGeometry(0.07, 0.04, 0.04, 8), bronze); cup.position.set(pos[0], -0.99 + 0.5, pos[1]); g.add(cup);
      }
    }

    // ----- coordinates -----
    mergeStatic() { root.Core.mergeStatic(this.group); }
    squareCenter(r, c, y) { return world(r, c, y); }
    squareName(r, c) { return name(r, c); }

    // Find square under screen ray. Returns [r,c] or null.
    pickSquare(ndc, camera) {
      this.ray.setFromCamera(ndc, camera);
      const hit = new T.Vector3();
      if (!this.ray.ray.intersectPlane(this.plane, hit)) return null;
      const c = Math.floor(hit.x + 4), r = Math.floor(hit.z + 4);
      if (r < 0 || r > 7 || c < 0 || c > 7) return null;
      return [r, c];
    }

    // ----- indicators -----
    _ov(r, c, color, opacity) { const o = this.overlays[r][c]; o.material.color.set(color); o.material.opacity = opacity; o.visible = opacity > 0; o.userData.base = opacity; }
    _marker(kind, r, c) {
      const key = kind + r + c; let m = this.markers.get(key);
      if (m) { m.visible = true; return m; }
      m = new T.Group(); m.position.set(c - 3.5, 0.02, r - 3.5);
      if (kind === 'legal') {                 // marigold lotus
        const gold = new T.MeshBasicMaterial({ color: 0xffc94d, transparent: true, opacity: 0.95 });
        for (let i = 0; i < 8; i++) { const p = new T.Group(); p.rotation.y = i / 8 * Math.PI * 2; const pt = new T.Mesh(new T.ConeGeometry(0.05, 0.2, 4), gold); pt.rotation.x = Math.PI / 2; pt.position.set(0, 0.012, 0.12); pt.scale.set(1, 1, 0.35); p.add(pt); m.add(p); }
        const core = new T.Mesh(new T.CircleGeometry(0.09, 16), new T.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.95 })); core.rotation.x = -Math.PI / 2; core.position.y = 0.012; m.add(core);
      } else if (kind === 'capture') {         // crimson war-ring with spikes
        const red = new T.MeshBasicMaterial({ color: 0xff3b2a, transparent: true, opacity: 0.95 });
        const ring = new T.Mesh(new T.RingGeometry(0.34, 0.43, 32), red); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; m.add(ring);
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const sp = new T.Mesh(new T.CircleGeometry(0.08, 3), red); sp.rotation.set(-Math.PI / 2, 0, -a + Math.PI / 2); sp.position.set(Math.sin(a) * 0.44, 0.012, Math.cos(a) * 0.44); m.add(sp); }
      } else if (kind === 'selected') {        // gold corner brackets + glow
        const gold = new T.MeshBasicMaterial({ color: 0xffe08a });
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
          const a = new T.Mesh(new T.PlaneGeometry(0.3, 0.06), gold), b = new T.Mesh(new T.PlaneGeometry(0.06, 0.3), gold);
          a.rotation.x = b.rotation.x = -Math.PI / 2; a.position.set(sx * 0.35, 0.012, sz * 0.47); b.position.set(sx * 0.47, 0.012, sz * 0.35); m.add(a); m.add(b);
        });
      } else if (kind === 'check') {           // pulsing red war halo
        const ring = new T.Mesh(new T.RingGeometry(0.3, 0.52, 40), new T.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.8, blending: T.AdditiveBlending, depthWrite: false }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.015; m.add(ring);
      }
      m.traverse(o => { if (o.isMesh) o.renderOrder = 4; });
      this.group.add(m); this.markers.set(key, m); return m;
    }

    clearIndicators() {
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) this._ov(r, c, 0xffffff, 0);
      this.markers.forEach(m => m.visible = false);
    }
    // state: { last:[[r,c],[r,c]], check:[r,c], selected:[r,c], legal:[{to,capture}], hover:[r,c], mate:[r,c] }
    setIndicators(s) {
      this.state = Object.assign({}, s);
      this.clearIndicators();
      if (s.last) s.last.forEach(q => this._ov(q[0], q[1], 0xe8a22a, 0.38));
      if (s.check) { this._ov(s.check[0], s.check[1], 0xff2a2a, 0.5); this._marker('check', s.check[0], s.check[1]); }
      if (s.mate) { this._ov(s.mate[0], s.mate[1], 0xff0000, 0.7); this._marker('check', s.mate[0], s.mate[1]); }
      if (s.hover && !(s.selected && s.hover[0] === s.selected[0] && s.hover[1] === s.selected[1])) this._ov(s.hover[0], s.hover[1], 0xffffff, 0.16);
      if (s.selected) { this._ov(s.selected[0], s.selected[1], 0x66d9a0, 0.45); this._marker('selected', s.selected[0], s.selected[1]); }
      (s.legal || []).forEach(m => {
        const [r, c] = m.to;
        if (m.capture) { this._ov(r, c, 0xd02818, 0.42); this._marker('capture', r, c); }
        else { this._ov(r, c, 0xffc94d, 0.18); this._marker('legal', r, c); }
      });
    }

    update(dt, t) {
      this.time = t;
      this.markers.forEach((m, k) => {
        if (!m.visible) return;
        if (k.startsWith('capture')) { const s = 1 + Math.sin(t * 6) * 0.07; m.scale.set(s, 1, s); m.rotation.y = t * 0.8; }
        else if (k.startsWith('legal')) { const s = 0.9 + Math.sin(t * 3) * 0.1; m.scale.set(s, 1, s); m.rotation.y = t * 0.6; }
        else if (k.startsWith('check')) { const s = 1 + (Math.sin(t * 5) * 0.5 + 0.5) * 0.35; m.scale.set(s, 1, s); }
      });
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const o = this.overlays[r][c]; if (o.visible && o.userData.base > 0.3) o.material.opacity = o.userData.base * (0.8 + 0.2 * Math.sin(t * 4)); }
      this.lamps.forEach((l, i) => { l.scale.y = 1.4 + Math.sin(t * 9 + i * 1.7) * 0.25; });
    }
  }

  BoardManager.world = world; BoardManager.sqName = name;
  root.BoardManager = BoardManager;
})(window);
