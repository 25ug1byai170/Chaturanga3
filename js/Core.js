// ===== Core: easing, central animation scheduler, particles =====
// All animation runs through one Scheduler that is advanced by the render loop,
// so slow-motion, skip and hard-reset are possible and nothing runs on stray timers.
(function (root) {
  'use strict';
  const T = root.THREE;
  // ground height under a world (x, z). TerrainManager installs the real 3D tile surface; elsewhere (inspector) it is flat.
  root.Ground = root.Ground || { at: () => 0 };

  const Ease = {
    linear: t => t,
    inOut: t => t * t * (3 - 2 * t),
    inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
    in: t => t * t,
    in3: t => t * t * t,
    out: t => 1 - Math.pow(1 - t, 3),
    out2: t => 1 - (1 - t) * (1 - t),
    outBack: t => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
    outElastic: t => t === 0 || t === 1 ? t : Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
  const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

  // deterministic pseudo random (no Math.random in anything that affects visuals' repeatability)
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  class Scheduler {
    constructor() { this.tasks = []; this.base = 1; this.slow = 1; this.slowLeft = 0; this.time = 0; this.speed = 1; }
    // base: skip multiplier (reset per move); slow: hit-stop; speed: global (tests / accessibility), never reset
    get scale() { return this.base * this.slow * this.speed; }
    reset() { this.tasks.length = 0; this.slow = 1; this.slowLeft = 0; this.base = 1; }
    // tween(duration, fn(k, rawDt), {ease, delay}) -> Promise resolved after fn(1)
    tween(dur, fn, opt = {}) {
      return new Promise(res => this.tasks.push({ dur: Math.max(1e-4, dur), t: -(opt.delay || 0), fn, ease: opt.ease || Ease.linear, res, started: false }));
    }
    wait(sec) { return this.tween(sec, null); }
    // callback fired once after delay (scaled time)
    after(sec, fn) { return this.tween(sec, null).then(fn); }
    // hit-stop / slow motion measured in real seconds
    slowmo(scale, realSeconds) { this.slow = scale; this.slowLeft = realSeconds; }
    update(realDt) {
      realDt = Math.min(realDt, 0.1);
      if (this.slowLeft > 0) { this.slowLeft -= realDt; if (this.slowLeft <= 0) this.slow = 1; }
      const dt = realDt * this.scale;
      this.time += dt;
      const tasks = this.tasks;
      for (let i = 0; i < tasks.length; i++) {
        const k = tasks[i];
        k.t += dt;
        if (k.t < 0) continue;
        const p = Math.min(1, k.t / k.dur);
        if (k.fn) k.fn(k.ease(p), dt);
        if (p >= 1) { k.done = true; }
      }
      // resolve outside of loop so continuations may push new tasks safely
      const done = tasks.filter(k => k.done);
      if (done.length) { this.tasks = tasks.filter(k => !k.done); done.forEach(k => k.res()); }
    }
    get busy() { return this.tasks.length > 0; }
  }

  // ----- Particles (single draw call per system) -----
  const VERT = `
    attribute float size; attribute float alpha; attribute vec3 pcolor;
    varying float vA; varying vec3 vC; uniform float uScale;
    void main(){ vA = alpha; vC = pcolor; vec4 mv = modelViewMatrix * vec4(position,1.0);
      gl_PointSize = size * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`;
  const FRAG = `
    varying float vA; varying vec3 vC;
    void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;
      float a = smoothstep(0.5, 0.05, d) * vA; gl_FragColor = vec4(vC, a); }`;

  class Particles {
    constructor(scene, max, additive) {
      this.max = max; this.n = 0; this.p = [];
      const g = new T.BufferGeometry();
      this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
      this.size = new Float32Array(max); this.alpha = new Float32Array(max);
      g.setAttribute('position', new T.BufferAttribute(this.pos, 3));
      g.setAttribute('pcolor', new T.BufferAttribute(this.col, 3));
      g.setAttribute('size', new T.BufferAttribute(this.size, 1));
      g.setAttribute('alpha', new T.BufferAttribute(this.alpha, 1));
      g.setDrawRange(0, 0);
      this.mat = new T.ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
        blending: additive ? T.AdditiveBlending : T.NormalBlending, uniforms: { uScale: { value: 600 } }
      });
      this.points = new T.Points(g, this.mat);
      this.points.frustumCulled = false;
      this.points.renderOrder = 10;
      scene.add(this.points);
      this._c = new T.Color();
    }
    emit(o) {
      if (this.p.length >= this.max) this.p.shift();
      const c = this._c.set(o.color === undefined ? 0xffffff : o.color);
      this.p.push({
        x: o.x, y: o.y, z: o.z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0,
        life: o.life || 1, age: 0, size: o.size || 0.1, size2: o.size2 === undefined ? (o.size || 0.1) : o.size2,
        r: c.r, g: c.g, b: c.b, grav: o.grav === undefined ? 0 : o.grav, drag: o.drag || 0, a: o.alpha === undefined ? 1 : o.alpha
      });
    }
    burst(x, y, z, n, o) {
      const R = o.rand || Math.random;
      for (let i = 0; i < n; i++) {
        const a = R() * Math.PI * 2, s = (o.speed || 1) * (0.4 + R() * 0.8), up = o.up === undefined ? 0.5 : o.up;
        this.emit({
          x: x + (R() - 0.5) * (o.spread || 0), y, z: z + (R() - 0.5) * (o.spread || 0),
          vx: Math.cos(a) * s, vy: (R() * 0.8 + 0.2) * s * up * 2, vz: Math.sin(a) * s,
          life: (o.life || 0.8) * (0.6 + R() * 0.8), size: (o.size || 0.1) * (0.6 + R() * 0.8), size2: o.size2,
          color: Array.isArray(o.color) ? o.color[(R() * o.color.length) | 0] : o.color, grav: o.grav, drag: o.drag, alpha: o.alpha
        });
      }
    }
    update(dt, camera, viewportH) {
      const list = this.p;
      let w = 0;
      for (let i = 0; i < list.length; i++) {
        const q = list[i];
        q.age += dt;
        if (q.age >= q.life) continue;
        const dr = Math.exp(-q.drag * dt);
        q.vx *= dr; q.vz *= dr; q.vy = q.vy * dr - q.grav * dt;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        if (q.y < 0.02 && q.grav > 0) { q.y = 0.02; q.vy *= -0.2; q.vx *= 0.8; q.vz *= 0.8; }
        const k = q.age / q.life;
        const j = w * 3;
        this.pos[j] = q.x; this.pos[j + 1] = q.y; this.pos[j + 2] = q.z;
        this.col[j] = q.r; this.col[j + 1] = q.g; this.col[j + 2] = q.b;
        this.size[w] = lerp(q.size, q.size2, k);
        this.alpha[w] = q.a * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
        list[w++] = q;
      }
      list.length = w;
      const g = this.points.geometry;
      g.setDrawRange(0, w);
      ['position', 'pcolor', 'size', 'alpha'].forEach(n => g.attributes[n].needsUpdate = true);
      this.mat.uniforms.uScale.value = viewportH / (2 * Math.tan(camera.fov * Math.PI / 360));
    }
    clear() { this.p.length = 0; }
  }

  // Merge static leaf meshes that share a material under the same parent node into one mesh.
  // Pivots (Groups) are kept, so animated joints still work; draw calls drop by ~10x.
  // Meshes flagged userData.dynamic / userData.hitbox, multi-material or with children are left alone.
  function mergeStatic(rootObj) {
    const nodes = []; rootObj.traverse(n => nodes.push(n));
    for (const node of nodes) {
      const groups = new Map();
      for (const ch of node.children) {
        if (!ch.isMesh || ch.children.length || Array.isArray(ch.material) || ch.userData.dynamic || ch.userData.hitbox || !ch.visible || ch.isSkinnedMesh) continue;
        if (!groups.has(ch.material)) groups.set(ch.material, []);
        groups.get(ch.material).push(ch);
      }
      groups.forEach((list, mat) => {
        if (list.length < 2) return;
        const parts = []; let n = 0;
        for (const ch of list) {
          ch.updateMatrix();
          const g = ch.geometry.index ? ch.geometry.toNonIndexed() : ch.geometry.clone();
          g.applyMatrix4(ch.matrix); parts.push(g); n += g.attributes.position.count;
        }
        const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
        let o = 0;
        for (const g of parts) {
          const c = g.attributes.position.count;
          pos.set(g.attributes.position.array, o * 3);
          if (g.attributes.normal) nor.set(g.attributes.normal.array, o * 3);
          if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
          o += c; g.dispose();
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
        geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
        geo.computeBoundingSphere();
        const m = new T.Mesh(geo, mat);
        m.castShadow = list.some(c => c.castShadow); m.receiveShadow = list.some(c => c.receiveShadow);
        m.renderOrder = list[0].renderOrder;
        list.forEach(ch => node.remove(ch));
        node.add(m);
      });
    }
  }

  root.Core = { Ease, clamp, lerp, damp, angDiff, rng, Scheduler, Particles, mergeStatic };
})(window);
