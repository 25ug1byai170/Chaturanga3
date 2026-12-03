// ===== Character Inspector =====
// Shows the exact in-game Rig (PieceFactory + CharacterRegistry) in a studio, driven by the real
// MovementAnimator and the same action channels the game uses. URL parameters for automation:
//   inspect.html?char=king&team=white|black|both&view=front&anim=walk&light=studio
// window.inspector exposes setView(), play(), pose(act, loco) for scripted screenshots.
(function (root) {
  'use strict';
  const T = root.THREE, { Scheduler, Ease, clamp } = root.Core;
  const $ = id => document.getElementById(id);
  const PI = Math.PI;

  const VIEWS = {   // [camera offset from target, target, fov]
    front: [[0, 0.12, 2.3], [0, 0.6, 0], 36], rear: [[0, 0.12, -2.3], [0, 0.6, 0], 36],
    left: [[2.3, 0.12, 0], [0, 0.6, 0], 36], right: [[-2.3, 0.12, 0], [0, 0.6, 0], 36],
    q1: [[1.55, 0.3, 1.7], [0, 0.6, 0], 36], q2: [[-1.55, 0.3, -1.7], [0, 0.6, 0], 36],
    top: [[0.01, 2.6, 0.35], [0, 0.45, 0], 36], full: [[0.9, 0.35, 3.0], [0, 0.62, 0], 36],
    face: [[0.11, 0.0, 0.42], [0, 1.0, 0.03], 28], armour: [[0.32, 0.08, 0.85], [0, 0.78, 0.02], 32],
    sword: [[0.55, 0.12, 0.55], [0.1, 0.6, 0.05], 32], hands: [[-0.42, 0.1, 0.42], [-0.13, 0.55, 0.05], 30]
  };
  const ANIMS = [
    ['idle', 'Idle breathing'], ['royal', 'Royal stance'], ['walk', 'Stately walk'], ['turn', 'Turning'], ['draw', 'Sword preparation'],
    ['guard', 'Defensive stance'], ['attack', 'Attack'], ['block', 'Block + impact'], ['check', 'Check warning'], ['defeat', 'Checkmate defeat'],
    ['victory', 'Victory'], ['showcase', 'Full showcase']
  ];

  class Inspector {
    constructor() {
      const cv = $('stage');
      const r = this.renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
      r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
      this.scene = new T.Scene(); this.camera = new T.PerspectiveCamera(36, 1, 0.02, 200);
      this.S = new Scheduler(); this.clock = new T.Clock(); this.time = 0; this.tok = 0; this.rigs = [];
      this.move = new root.MovementAnimator({ S: this.S, audio: { play() {} }, fx: { dustPuff() {} }, cam: { kick() {} } });
      this.view = 'q1'; this.yaw = 0; this.pitch = 0; this.zoom = 1; this.camPos = new T.Vector3(2, 1, 2); this.camTgt = new T.Vector3(0, 0.6, 0);
      this.studio(); this.ui();
      const q = new URLSearchParams(location.search);
      this.type = q.get('char') || 'king'; this.team = q.get('team') || 'white';
      if (q.get('light')) { $('light').value = q.get('light'); this.setLight(q.get('light')); }
      this.load(this.type, this.team);
      this.setView(q.get('view') || 'q1', true);
      this.play(q.get('anim') || 'idle');
      addEventListener('resize', () => this.resize()); this.resize();
      this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
    }

    studio() {
      const s = this.scene, A = root.Assets;
      const sky = A.Tex.sky(); const pm = new T.PMREMGenerator(this.renderer); s.environment = pm.fromEquirectangular(sky).texture; pm.dispose();
      s.background = new T.Color(0x1a120d); s.fog = new T.Fog(0x1a120d, 6, 16);
      const floor = new T.Mesh(new T.CircleGeometry(8, 64), new T.MeshStandardMaterial({ color: 0xffffff, map: A.Tex.sandstone('#6e4a30', 3, [6, 6]), roughness: 0.9 }));
      floor.rotation.x = -PI / 2; floor.receiveShadow = true; s.add(floor);
      const ring = new T.Mesh(new T.RingGeometry(1.4, 1.46, 64), new T.MeshBasicMaterial({ color: 0xc89a40 })); ring.rotation.x = -PI / 2; ring.position.y = 0.002; s.add(ring);
      this.hemi = new T.HemisphereLight(0xfff0dc, 0x2a1e18, 0.45); s.add(this.hemi);
      const key = this.key = new T.DirectionalLight(0xfff1de, 2.2); key.position.set(2.2, 3.6, 2.6); key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2.5, bottom: -0.5, near: 0.5, far: 12 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01;
      s.add(key);
      this.fill = new T.DirectionalLight(0x9fb4ff, 0.6); this.fill.position.set(-3, 1.5, 1.5); s.add(this.fill);
      this.rim = new T.DirectionalLight(0xffc890, 1.4); this.rim.position.set(-1.5, 2.2, -3); s.add(this.rim);
    }
    setLight(kind) {
      if (kind === 'dusk') { this.key.color.set(0xffb070); this.key.intensity = 2.0; this.key.position.set(-2.5, 2.2, -2.6); this.rim.color.set(0xff8a40); this.rim.position.set(2, 1.5, 3); this.hemi.intensity = 0.35; this.scene.background.set(0x3a2228); }
      else { this.key.color.set(0xfff1de); this.key.intensity = 2.2; this.key.position.set(2.2, 3.6, 2.6); this.rim.color.set(0xffc890); this.rim.position.set(-1.5, 2.2, -3); this.hemi.intensity = 0.45; this.scene.background.set(0x1a120d); }
    }

    ui() {
      const sel = $('char'), Reg = root.CharacterRegistry;
      Reg.types.forEach(t => { const d = Reg.get(t), o = document.createElement('option'); o.value = t; o.textContent = `${d.name} (${d.role})${d.status === 'legacy' ? ' : legacy model' : d.status === 'review' ? ' : in review' : ''}`; sel.appendChild(o); });
      sel.addEventListener('change', () => { this.load(sel.value, this.team); this.play('idle'); });
      document.querySelectorAll('#teams button').forEach(b => b.addEventListener('click', () => { this.load(this.type, b.dataset.team); this.play(this.anim || 'idle'); }));
      document.querySelectorAll('#views button').forEach(b => b.addEventListener('click', () => this.setView(b.dataset.view)));
      const box = $('anims'); ANIMS.forEach(([k, n]) => { const b = document.createElement('button'); b.textContent = n; b.dataset.anim = k; b.addEventListener('click', () => this.play(k)); box.appendChild(b); });
      $('light').addEventListener('change', e => this.setLight(e.target.value));
      $('glb').addEventListener('change', e => this.loadGLB(e.target.files[0]));
      // orbit: drag rotates, wheel zooms
      let down = null; const cv = $('stage');
      cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch }; });
      addEventListener('pointerup', () => { down = null; });
      addEventListener('pointermove', e => { if (!down) return; this.yaw = down.yaw - (e.clientX - down.x) * 0.008; this.pitch = clamp(down.pitch + (e.clientY - down.y) * 0.005, -0.6, 1.2); });
      cv.addEventListener('wheel', e => { e.preventDefault(); this.zoom = clamp(this.zoom * (1 + e.deltaY * 0.001), 0.3, 3); }, { passive: false });
    }

    load(type, team) {
      this.rigs.forEach(r => this.scene.remove(r.root)); this.rigs = [];
      this.type = type; this.team = team; $('char').value = type;
      const sides = team === 'both' ? ['white', 'black'] : [team];
      sides.forEach((side, i) => {
        const rig = root.PieceFactory.create(type, side);
        rig.baseYaw = 0; rig.root.rotation.y = 0;
        rig.root.position.set(sides.length > 1 ? (i ? 0.62 : -0.62) : 0, 0, 0);
        rig.home = rig.root.position.clone();
        rig.root.traverse(o => { if (o.isMesh && !o.userData.hitbox) { o.castShadow = true; o.receiveShadow = true; } });
        this.scene.add(rig.root); this.rigs.push(rig);
      });
      document.querySelectorAll('#teams button').forEach(b => b.classList.toggle('on', b.dataset.team === team));
      this.info();
    }
    info() {
      const d = root.CharacterRegistry.get(this.type), r = this.rigs[0];
      let tris = 0, meshes = 0; r.root.traverse(o => { if (o.isMesh && o.visible && !o.userData.hitbox) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
      const house = this.team === 'both' ? 'Suryavanshi + Chandravanshi' : (this.team === 'white' ? 'Suryavanshi (sun)' : 'Chandravanshi (moon)');
      $('info').innerHTML = '';
      const add = (html) => { const e = document.createElement('div'); e.textContent = html; $('info').appendChild(e); return e; };
      const h = add(d.name); h.innerHTML = ''; const b = document.createElement('b'); b.textContent = d.name; h.appendChild(b);
      const tag = document.createElement('span'); tag.className = 'tag ' + d.status; tag.textContent = d.status; h.appendChild(tag);
      add('Chess role: ' + d.role); add('House: ' + house);
      add(`Per character: ${Math.round(tris).toLocaleString()} triangles, ${meshes} meshes (including pedestal)`);
      if (d.status === 'legacy') add('This piece still uses its original low-poly model.');
      this.stats = { tris: Math.round(tris), meshes };
    }

    setView(name, instant) {
      if (!VIEWS[name]) return; this.view = name; this.yaw = 0; this.pitch = 0; this.zoom = 1;
      document.querySelectorAll('#views button').forEach(b => b.classList.toggle('on', b.dataset.view === name));
      if (instant) { const v = this.viewPose(); this.camPos.copy(v.pos); this.camTgt.copy(v.tgt); this.camera.fov = v.fov; this.camera.updateProjectionMatrix(); }
    }
    viewPose() {
      const r = this.rigs[0], both = this.rigs.length > 1;
      // characters may frame their own close-ups (e.g. the Ratha: archer, charioteer, horse head, wheel)
      const cv = r.character && r.character.views && r.character.views[this.view];
      if (cv) {
        const o = new T.Vector3(cv[0][0], cv[0][1], cv[0][2]).multiplyScalar(this.zoom).applyAxisAngle(new T.Vector3(0, 1, 0), this.yaw);
        const t = new T.Vector3(cv[1][0], cv[1][1], cv[1][2]).add(r.root.position.clone().setY(0));
        if (this.pitch) { const h = Math.hypot(o.x, o.z); o.y += h * Math.tan(this.pitch); }
        return { pos: t.clone().add(o), tgt: t, fov: cv[2] };
      }
      const [off, tgt, fov] = VIEWS[this.view];
      const base = both && !['face', 'armour', 'sword', 'hands'].includes(this.view) ? new T.Vector3(0, 0, 0) : r.root.position.clone().setY(0);
      // tall characters (e.g. the Gaja's canopy) may ask the full-body views to pull back a little
      const closeup = ['face', 'armour', 'sword', 'hands'].includes(this.view);
      const frame = !closeup && r.character && r.character.frame || 1;
      const scale = (both && base.x === 0 ? 1.55 : 1) * this.zoom * frame;
      const o = new T.Vector3(off[0], off[1], off[2]).multiplyScalar(scale);
      o.applyAxisAngle(new T.Vector3(0, 1, 0), this.yaw);
      // close-ups were framed on the Maharaja (1.16); scale their target height to the character shown
      const hs = ['face', 'armour', 'sword', 'hands'].includes(this.view) && r.character ? r.character.height / 1.16 : 1;
      const t = new T.Vector3(tgt[0], tgt[1] * hs, tgt[2]).add(base);
      if (this.pitch) { const h = Math.hypot(o.x, o.z); o.y += h * Math.tan(this.pitch); }
      return { pos: t.clone().add(o), tgt: t, fov };
    }

    // ---------------------------------------------------------------- animations
    reset() {
      this.S.reset();
      this.rigs.forEach(r => { r.reset(); r.root.position.copy(r.home); r.root.rotation.y = 0; r.loco.phase = 0; });
    }
    each(fn) { return Promise.all(this.rigs.map(fn)); }
    tw(dur, fn, ease) { return this.S.tween(dur, k => this.rigs.forEach(r => fn(r, k)), { ease: ease || Ease.inOut }); }
    async play(name) {
      const tok = ++this.tok; this.anim = name; this.reset();
      document.querySelectorAll('#anims button').forEach(b => b.classList.toggle('on', b.dataset.anim === name));
      const labelOf = a => { const c = this.rigs[0] && this.rigs[0].character, l = c && c.labels && c.labels[a]; return l || (ANIMS.find(x => x[0] === a) || [0, a])[1]; };
      const label = labelOf(name); $('anim').textContent = label;
      const ok = () => tok === this.tok, S = this.S;
      const seq = {
        idle: async () => {},
        royal: async () => { await this.tw(1.4, (r, k) => r.act.royal = k); },
        walk: async () => {
          while (ok()) {
            await this.each(r => this.move.travel(r, r.home.clone().add(new T.Vector3(0, 0, -0.9)), r.home.clone().add(new T.Vector3(0, 0, 0.9)), { quiet: true, noTurn: false }));
            if (!ok()) return; await this.each(r => this.move.turn(r, PI, 1.1));
            await this.each(r => this.move.travel(r, r.root.position.clone(), r.home.clone().add(new T.Vector3(0, 0, -0.9)), { quiet: true }));
            if (!ok()) return; await this.each(r => this.move.turn(r, 0, 1.1));
          }
        },
        turn: async () => { let y = 0; while (ok()) { y += PI / 2; await this.each(r => this.move.turn(r, y, 1.3)); await S.wait(0.6); } },
        draw: async () => { while (ok()) { await this.tw(1.5, (r, k) => r.act.draw = k); await S.wait(1.2); await this.tw(1.4, (r, k) => r.act.draw = 1 - k); await S.wait(0.8); } },
        guard: async () => { await this.tw(1.2, (r, k) => r.act.draw = k); await this.tw(0.6, (r, k) => r.act.guard = k, Ease.out); },
        attack: async () => {
          while (ok()) {
            await this.tw(0.9, (r, k) => r.act.draw = k);
            await this.tw(0.55, (r, k) => r.act.windup = k, Ease.out); await S.wait(0.25);
            // the queen's strike is a whirling sweep: combat spins her once during the blow (CombatManager.strikeBlow)
            const sd = this.type === 'queen' ? 0.38 : 0.26;
            await this.tw(sd, (r, k) => { r.act.strike = k; r.lunge = 0.25 * k; if (r.type === 'queen') r.act.spin = k; }, Ease.in3);
            this.rigs.forEach(r => { r.act.spin = 0; }); await S.wait(0.5);
            await this.tw(0.8, (r, k) => { r.act.strike = 1 - k; r.act.windup = 1 - k; r.lunge = 0.25 * (1 - k); }); await S.wait(0.6);
            await this.tw(0.9, (r, k) => r.act.draw = 1 - k); await S.wait(0.6);
          }
        },
        block: async () => {
          await this.tw(1.0, (r, k) => r.act.draw = k); await this.tw(0.5, (r, k) => r.act.guard = k, Ease.out);
          while (ok()) {
            await S.wait(0.6); await this.tw(0.2, (r, k) => { r.act.hit = Math.sin(k * PI) * 0.4; r.lunge = -0.04 * Math.sin(k * PI); }, Ease.linear);
            await S.wait(0.7); await this.tw(0.35, (r, k) => { r.act.guard = 1 - k; r.act.hit = Math.sin(k * PI); r.lunge = -0.08 * Math.sin(k * PI); }, Ease.linear);
            await this.tw(0.5, (r, k) => r.act.guard = k);
          }
        },
        check: async () => { while (ok()) { await this.tw(1.6, (r, k) => { r.act.alert = Math.sin(k * PI); r.act.hit = Math.sin(Math.min(1, k * 4) * PI) * 0.35; }, Ease.linear); await S.wait(1.2); } },
        defeat: async () => { while (ok()) { await S.wait(0.4); await this.tw(2.6, (r, k) => r.act.defeat = k); await S.wait(2.5); await this.tw(1.0, (r, k) => r.act.defeat = 1 - k); } },
        victory: async () => { await this.tw(1.0, (r, k) => r.act.draw = k); await this.tw(0.9, (r, k) => r.act.victory = k, Ease.out); },
        showcase: async () => {
          const steps = [['idle', 3, 'q1'], ['royal', 4, 'front'], ['walk', 7, 'left'], ['turn', 4, 'q1'], ['draw', 4.5, 'sword'], ['guard', 3, 'q1'], ['attack', 4.5, 'right'], ['block', 4, 'q1'], ['check', 3.5, 'face'], ['defeat', 5.5, 'q1'], ['victory', 3, 'front']];
          for (const [a, d, v] of steps) { if (!ok()) return; this.setView(v); this.reset(); $('anim').textContent = 'Showcase: ' + ANIMS.find(x => x[0] === a)[1]; const sub = seq[a](); await Promise.race([sub, S.wait(d)]); }
          if (ok()) this.play('showcase');
        }
      };
      await (seq[name] || seq.idle)();
    }
    // static pose for screenshots: pose({ windup: 1 }, { amp: 1, phase: 1 })
    pose(act, loco) { this.tok++; this.reset(); this.rigs.forEach(r => { Object.assign(r.act, act || {}); Object.assign(r.loco, loco || {}); r.update(0, this.time); }); }

    loadGLB(file) {
      if (!file || !T.GLTFLoader) return;
      const rd = new FileReader();
      rd.onload = () => new T.GLTFLoader().parse(rd.result, '', g => {
        if (this.glb) this.scene.remove(this.glb);
        const o = g.scene, box = new T.Box3().setFromObject(o), h = box.max.y - box.min.y || 1, s = (this.rigs[0].character ? this.rigs[0].character.height : 1.1) / h;
        o.scale.setScalar(s); o.position.set(0.9, -box.min.y * s, 0); o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } });
        this.glb = o; this.scene.add(o);
        if (g.animations && g.animations.length) { this.mixer = new T.AnimationMixer(o); this.mixer.clipAction(g.animations[0]).play(); }
      }, err => alert('Could not read GLB: ' + err.message));
      rd.readAsArrayBuffer(file);
    }

    resize() { const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    loop() {
      requestAnimationFrame(this.loop);
      const dt = Math.min(this.clock.getDelta(), 0.05); this.time += dt;
      this.S.update(dt);
      if ($('turntable').checked) this.yaw += dt * 0.35;
      this.rigs.forEach(r => r.update(dt, this.time));
      if (this.mixer) this.mixer.update(dt);
      const v = this.viewPose(), k = 1 - Math.exp(-dt * 5);
      this.camPos.lerp(v.pos, k); this.camTgt.lerp(v.tgt, k);
      this.camera.position.copy(this.camPos); this.camera.lookAt(this.camTgt);
      if (Math.abs(this.camera.fov - v.fov) > 0.01) { this.camera.fov += (v.fov - this.camera.fov) * k; this.camera.updateProjectionMatrix(); }
      this.renderer.render(this.scene, this.camera);
    }
  }

  addEventListener('DOMContentLoaded', () => { root.inspector = new Inspector(); });
})(window);
