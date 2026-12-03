// ===== CharacterKit: shared tools for high-detail procedural characters =====
// Geometry: smooth lathes, tapered tubes, displaced surfaces, rounded plates.
// Materials: canvas-generated PBR maps (colour, bump, roughness) for fabric, brocade, metal, lamellar armour,
// leather, skin and hair, plus heraldic insignia. Everything is generated locally; nothing is downloaded.
// Rigging: a two-bone IK solver so poses can be authored as hand targets instead of raw angles.
(function (root) {
  'use strict';
  const T = root.THREE;
  const { rng } = root.Core;
  const V2 = (x, y) => new T.Vector2(x, y), V3 = (x, y, z) => new T.Vector3(x, y, z);
  const cache = new Map();
  const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
  // geometry quality: authored segment counts are scaled by these factors (triangle budget, see CHARACTER_WORKFLOW.md)
  const Q = { radial: 0.55, tubular: 0.5 };

  // ---------------------------------------------------------------- geometry
  // profile: [[radius, y], ...] interpolated with a spline so silhouettes are smooth
  function lathe(profile, seg, opts) {
    opts = opts || {};
    let pts = profile.map(p => V2(p[0], p[1]));
    // three's LatheGeometry faces outward only for profiles running bottom -> top; normalise so either order works
    if (pts.length > 1 && pts[0].y > pts[pts.length - 1].y) pts.reverse();
    if (opts.smooth !== false && pts.length > 2) pts = new T.SplineCurve(pts).getPoints(opts.samples || pts.length * 2 + 2);
    const g = new T.LatheGeometry(pts, Math.max(8, Math.round((seg || 24) * Q.radial)), opts.phiStart || 0, opts.phiLength || Math.PI * 2);
    if (opts.zScale) g.scale(1, 1, opts.zScale);
    if (opts.xScale) g.scale(opts.xScale, 1, 1);
    return g;
  }

  // tapered tube along a Catmull-Rom curve. r: number | [r0, r1] | fn(u). flat squashes one axis (ribbons, blades).
  // binormal: fixed side vector for planar curves (avoids Frenet twisting).
  function tube(points, r, opts) {
    opts = opts || {};
    const tubular = Math.max(4, Math.round((opts.tubular || 24) * Q.tubular)), radial = Math.max(4, Math.round((opts.radial || 8) * Q.radial)), flat = opts.flat || 1;
    const curve = new T.CatmullRomCurve3(points.map(p => V3(p[0], p[1], p[2])), !!opts.closed);
    const rad = typeof r === 'function' ? r : Array.isArray(r) ? (u => r[0] + (r[1] - r[0]) * u) : (() => r);
    const pos = [], uv = [], idx = [];
    const Tn = V3(0, 0, 0), N = V3(0, 0, 0), B = V3(0, 0, 0), P = V3(0, 0, 0);
    const fr = opts.binormal ? null : curve.computeFrenetFrames(tubular, !!opts.closed);
    for (let i = 0; i <= tubular; i++) {
      const u = i / tubular;
      curve.getPointAt(u, P); curve.getTangentAt(u, Tn);
      if (fr) { N.copy(fr.normals[i]); B.copy(fr.binormals[i]); }
      else { B.set(opts.binormal[0], opts.binormal[1], opts.binormal[2]).normalize(); N.crossVectors(B, Tn).normalize(); B.crossVectors(Tn, N).normalize(); }
      const rr = rad(u);
      for (let j = 0; j <= radial; j++) {
        const v = j / radial * Math.PI * 2, c = Math.cos(v), s = Math.sin(v);
        pos.push(P.x + rr * (c * N.x + flat * s * B.x), P.y + rr * (c * N.y + flat * s * B.y), P.z + rr * (c * N.z + flat * s * B.z));
        uv.push(u, j / radial);
      }
    }
    for (let i = 0; i < tubular; i++) for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = (i + 1) * (radial + 1) + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  // move every vertex: fn(v: Vector3) mutates v (geometry-local space)
  function displace(g, fn) {
    const p = g.attributes.position, v = V3(0, 0, 0);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, i); p.setXYZ(i, v.x, v.y, v.z); }
    p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
  const gauss = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));

  // rounded rectangle plate (extruded), UVs normalised to 0..1 on the faces
  function plate(w, h, depth, radius, bevel) {
    const s = new T.Shape(), x = -w / 2, y = -h / 2, r = Math.min(radius, w / 2, h / 2);
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    const b = bevel === undefined ? depth * 0.4 : bevel;
    const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 3 });
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x) / w, (p.getY(i) - y) / h);
    g.translate(0, 0, -depth / 2);
    return g;
  }
  // points of a rounded rectangle outline (for gold rims)
  function rectOutline(w, h, r, n) {
    const pts = [], x0 = w / 2 - r, y0 = h / 2 - r;
    [[x0, y0, 0], [-x0, y0, Math.PI / 2], [-x0, -y0, Math.PI], [x0, -y0, Math.PI * 1.5]].forEach(([cx, cy, a0]) => {
      for (let k = 0; k <= n; k++) { const a = a0 + k / n * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0]); }
    });
    return pts;
  }
  // beads along a curve (pearl strings, chains, studs), merged into one geometry
  function beads(points, r, count, detail) {
    const curve = new T.CatmullRomCurve3(points.map(p => V3(p[0], p[1], p[2])));
    const parts = [];
    for (let i = 0; i < count; i++) { const g = new T.SphereGeometry(r, detail || 5, detail ? detail - 2 : 3); const p = curve.getPointAt(count === 1 ? 0.5 : i / (count - 1)); g.translate(p.x, p.y, p.z); parts.push(g); }
    return merge(parts);
  }
  function merge(list) {
    let n = 0, ni = 0; list.forEach(g => { if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); n += g.attributes.position.count; ni += g.index.count; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = new Uint32Array(ni);
    let o = 0, oi = 0;
    list.forEach(g => {
      const c = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3);
      if (!g.attributes.normal) g.computeVertexNormals();
      nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      const gi = g.index.array; for (let k = 0; k < gi.length; k++) idx[oi + k] = gi[k] + o;
      o += c; oi += gi.length; g.dispose();
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(new T.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    return g;
  }

  // ---------------------------------------------------------------- textures
  function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function tex(c, srgb, rep) {
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
    if (srgb) t.encoding = T.sRGBEncoding;
    if (rep) t.repeat.set(rep[0], rep[1]);
    return t;
  }
  const hex = c => '#' + new T.Color(c).getHexString();
  function noiseFill(g, w, h, R, n, a, light, dark, size) {
    for (let i = 0; i < n; i++) { g.fillStyle = R() > 0.5 ? `rgba(${light},${R() * a})` : `rgba(${dark},${R() * a})`; const s = (size || 1.5) * (0.5 + R()); g.fillRect(R() * w, R() * h, s, s); }
  }

  const Tex = {
    // woven fabric: fine twill weave in the bump map
    weave(seed) {
      return memo('weave' + seed, () => {
        const S = 256, c = cv(S, S), g = c.getContext('2d'), R = rng(seed || 3);
        g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
        for (let y = 0; y < S; y += 4) for (let x = 0; x < S; x += 4) { const k = ((x + y) / 4) % 4 < 2; g.fillStyle = k ? '#9a9a9a' : '#686868'; g.fillRect(x, y, 4, 2); g.fillStyle = k ? '#727272' : '#929292'; g.fillRect(x, y + 2, 4, 2); }
        noiseFill(g, S, S, R, 3000, 0.25, '255,255,255', '0,0,0', 1);
        return tex(c, false, [6, 6]);
      });
    },
    // brocade: base colour with repeating gold buti (paisley + lotus) and an embroidered border band
    brocade(base, gold, seed, border) {
      return memo(['brocade', base, gold, seed, border].join(), () => {
        const S = 512, c = cv(S, S), g = c.getContext('2d'), R = rng(seed || 7);
        g.fillStyle = hex(base); g.fillRect(0, 0, S, S);
        noiseFill(g, S, S, R, 6000, 0.08, '255,255,255', '0,0,0', 1.2);
        const G = hex(gold);
        g.strokeStyle = G; g.fillStyle = G; g.lineWidth = 2;
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
          const x = i * 128 + (j % 2) * 64 + 32, y = j * 128 + 40;
          g.save(); g.translate(x, y); g.rotate(-0.4); g.globalAlpha = 0.85;
          g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(16, -4, 18, -26, 2, -30); g.bezierCurveTo(9, -20, 3, -10, -8, -8); g.bezierCurveTo(-12, -6, -6, 0, 0, 0); g.stroke();
          g.beginPath(); g.arc(3, -12, 3, 0, 7); g.fill(); g.restore();
          g.globalAlpha = 0.7; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; g.beginPath(); g.ellipse(x + 48 + Math.cos(a) * 7, y + 50 + Math.sin(a) * 7, 5, 2.5, a, 0, 7); g.fill(); }
          g.globalAlpha = 1;
        }
        if (border) {   // heavy zari border along the bottom of the texture (v = 0)
          g.fillStyle = G; g.fillRect(0, S - 70, S, 70);
          g.fillStyle = hex(base); g.fillRect(0, S - 62, S, 6); g.fillRect(0, S - 18, S, 6);
          g.strokeStyle = hex(base); g.lineWidth = 3; g.beginPath();
          for (let x = 0; x <= S; x += 16) { g.lineTo(x, S - 48); g.lineTo(x + 8, S - 28); } g.stroke();
        }
        return tex(c, true);
      });
    },
    // hammered and engraved metal: bump (dents + engraved scrolls) and roughness (polish + scratches)
    metal(seed, engraved) {
      return memo('metal' + seed + engraved, () => {
        const S = 512, R = rng(seed || 11);
        const b = cv(S, S), gb = b.getContext('2d'); gb.fillStyle = '#808080'; gb.fillRect(0, 0, S, S);
        for (let i = 0; i < 260; i++) { const x = R() * S, y = R() * S, r = 6 + R() * 16, gr = gb.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(60,60,60,0.35)'); gr.addColorStop(1, 'rgba(128,128,128,0)'); gb.fillStyle = gr; gb.fillRect(x - r, y - r, r * 2, r * 2); }
        if (engraved) {
          gb.strokeStyle = 'rgba(40,40,40,0.9)'; gb.lineWidth = 2.2;
          for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
            const x = i * 128 + 64, y = j * 128 + 64;
            gb.beginPath(); for (let a = 0; a < 12.5; a += 0.2) { const rr = 4 + a * 3.2; gb.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8); } gb.stroke();
            for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; gb.beginPath(); gb.ellipse(x + Math.cos(a) * 46, y + Math.sin(a) * 46, 9, 4, a, 0, 7); gb.stroke(); }
          }
        }
        const r = cv(S, S), gr = r.getContext('2d'); gr.fillStyle = '#5a5a5a'; gr.fillRect(0, 0, S, S);
        gr.strokeStyle = 'rgba(200,200,200,0.35)'; gr.lineWidth = 0.7;
        for (let i = 0; i < 400; i++) { const x = R() * S, y = R() * S, a = R() * Math.PI, l = 8 + R() * 40; gr.beginPath(); gr.moveTo(x, y); gr.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); gr.stroke(); }
        return { bump: tex(b), rough: tex(r) };
      });
    },
    // lamellar armour: rows of small overlapping plates with rivets (colour multiplier + bump)
    lamellar(cols, rows) {
      return memo('lam' + cols + rows, () => {
        const S = 512, c = cv(S, S), g = c.getContext('2d'), b = cv(S, S), gb = b.getContext('2d');
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S); gb.fillStyle = '#808080'; gb.fillRect(0, 0, S, S);
        const w = S / cols, h = S / rows;
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const x = i * w + (j % 2) * w / 2, y = j * h;
          for (const dx of [0, -S]) {
            const gr = gb.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#5a5a5a'); gr.addColorStop(0.75, '#b8b8b8'); gr.addColorStop(1, '#404040');
            gb.fillStyle = gr; gb.beginPath(); gb.moveTo(x + dx + 2, y); gb.lineTo(x + dx + w - 2, y); gb.lineTo(x + dx + w - 2, y + h * 0.7); gb.quadraticCurveTo(x + dx + w / 2, y + h * 1.15, x + dx + 2, y + h * 0.7); gb.closePath(); gb.fill();
            g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + dx + w - 3, y, 2, h * 0.8);
            g.fillStyle = 'rgba(255,240,200,0.5)'; g.beginPath(); g.arc(x + dx + w / 2, y + h * 0.25, 2.2, 0, 7); g.fill();
            gb.fillStyle = '#e0e0e0'; gb.beginPath(); gb.arc(x + dx + w / 2, y + h * 0.25, 2.2, 0, 7); gb.fill();
          }
          g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y + h - 2, S, 2);
        }
        return { map: tex(c, true), bump: tex(b) };
      });
    },
    leather(seed) {
      return memo('leather' + seed, () => {
        const S = 256, c = cv(S, S), g = c.getContext('2d'), R = rng(seed || 5);
        g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
        for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(${R() > 0.5 ? '40,40,40' : '200,200,200'},0.25)`; g.lineWidth = 0.8; const x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 12, y + (R() - 0.5) * 12); g.stroke(); }
        return tex(c, false, [3, 3]);
      });
    },
    // skin: colour variation (warmth, slight redness on cheeks/nose via vertex placement) and pores
    skin(seed) {
      return memo('skin' + seed, () => {
        const S = 256, c = cv(S, S), g = c.getContext('2d'), b = cv(S, S), gb = b.getContext('2d'), R = rng(seed || 9);
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
        for (let i = 0; i < 90; i++) { const x = R() * S, y = R() * S, r = 10 + R() * 40, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, R() > 0.5 ? 'rgba(170,90,70,0.10)' : 'rgba(90,60,40,0.08)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
        gb.fillStyle = '#808080'; gb.fillRect(0, 0, S, S); noiseFill(gb, S, S, R, 9000, 0.35, '255,255,255', '0,0,0', 1);
        return { map: tex(c, true, [2, 2]), bump: tex(b, false, [3, 3]) };
      });
    },
    // hair / beard strands, optionally salt-and-pepper
    hair(seed, grey) {
      return memo('hair' + seed + grey, () => {
        const S = 256, c = cv(S, S), g = c.getContext('2d'), b = cv(S, S), gb = b.getContext('2d'), R = rng(seed || 13);
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S); gb.fillStyle = '#808080'; gb.fillRect(0, 0, S, S);
        for (let i = 0; i < 1400; i++) {
          const x = R() * S, y = R() * S, l = 18 + R() * 40, a = Math.PI / 2 + (R() - 0.5) * 0.35;
          gb.strokeStyle = R() > 0.5 ? 'rgba(220,220,220,0.5)' : 'rgba(30,30,30,0.5)'; gb.lineWidth = 1;
          gb.beginPath(); gb.moveTo(x, y); gb.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); gb.stroke();
          if (grey && R() < grey) { g.strokeStyle = 'rgba(210,205,200,0.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
          else if (R() < 0.3) { g.strokeStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
        }
        return { map: tex(c, true, [3, 2]), bump: tex(b, false, [3, 2]) };
      });
    },
    // twisted turban cloth: diagonal folds
    twist(seed) {
      return memo('twist' + seed, () => {
        const S = 256, c = cv(S, S), g = c.getContext('2d');
        g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
        for (let i = -S; i < S * 2; i += 14) { const gr = g.createLinearGradient(i, 0, i + 14, 0); gr.addColorStop(0, '#5a5a5a'); gr.addColorStop(0.5, '#b0b0b0'); gr.addColorStop(1, '#5a5a5a'); g.save(); g.translate(i, 0); g.transform(1, 0, -0.6, 1, 0, 0); g.fillStyle = gr; g.fillRect(0, 0, 14, S); g.restore(); }
        return tex(c, false, [8, 1]);
      });
    },
    // heraldry: 'sun' (Suryavanshi) or 'moon' (Chandravanshi) emblem on a disc
    insignia(kind, fg, bg) {
      return memo(['ins', kind, fg, bg].join(), () => {
        const S = 512, c = cv(S, S), g = c.getContext('2d'), F = hex(fg), Bk = hex(bg);
        g.fillStyle = Bk; g.fillRect(0, 0, S, S);
        g.strokeStyle = F; g.fillStyle = F; g.lineWidth = 10; g.beginPath(); g.arc(256, 256, 236, 0, 7); g.stroke();
        g.lineWidth = 3; g.beginPath(); g.arc(256, 256, 214, 0, 7); g.stroke();
        for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2; g.beginPath(); g.arc(256 + Math.cos(a) * 225, 256 + Math.sin(a) * 225, 3.5, 0, 7); g.fill(); }
        if (kind === 'sun') {
          for (let k = 0; k < 16; k++) {
            const a = k / 16 * Math.PI * 2, l = k % 2 ? 150 : 195;
            g.beginPath(); g.moveTo(256 + Math.cos(a - 0.09) * 92, 256 + Math.sin(a - 0.09) * 92); g.lineTo(256 + Math.cos(a) * l, 256 + Math.sin(a) * l); g.lineTo(256 + Math.cos(a + 0.09) * 92, 256 + Math.sin(a + 0.09) * 92); g.closePath(); g.fill();
          }
          g.beginPath(); g.arc(256, 256, 86, 0, 7); g.fill();
          g.fillStyle = Bk; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; g.beginPath(); g.ellipse(256 + Math.cos(a) * 44, 256 + Math.sin(a) * 44, 26, 10, a, 0, 7); g.fill(); }
          g.fillStyle = F; g.beginPath(); g.arc(256, 256, 22, 0, 7); g.fill();
        } else {
          g.beginPath(); g.arc(240, 262, 150, 0, 7); g.fill();
          g.fillStyle = Bk; g.beginPath(); g.arc(300, 220, 132, 0, 7); g.fill();
          g.fillStyle = F;
          const star = (x, y, r) => { g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
          star(330, 230, 46); star(372, 330, 18); star(300, 130, 14);
        }
        return tex(c, true);
      });
    }
  };

  // ---------------------------------------------------------------- materials
  // palette colours are authored in sRGB; the renderer outputs sRGB, so convert flat colours to linear
  const lin = c => (c === undefined || c === null) ? c : (c.isColor ? c.clone() : new T.Color(c)).convertSRGBToLinear();
  function std(o) {
    o = Object.assign({ envMapIntensity: 0.9 }, o);
    if (o.color !== undefined) o.color = lin(o.color);
    if (o.emissive !== undefined) o.emissive = lin(o.emissive);
    return new T.MeshStandardMaterial(o);
  }
  // build a full material set from an army palette
  function materials(P) {
    const metal = Tex.metal(11, false), engraved = Tex.metal(17, true), lam = Tex.lamellar(16, 9), skin = Tex.skin(9), beard = Tex.hair(13, P.grey || 0);
    const m = {
      skin: std({ color: P.skin, map: skin.map, bumpMap: skin.bump, bumpScale: 0.0006, roughness: 0.62, metalness: 0 }),
      lip: std({ color: new T.Color(P.skin).multiplyScalar(0.72).lerp(new T.Color(0x8a3a30), 0.25), roughness: 0.45, metalness: 0 }),
      sclera: std({ color: 0xece4d6, roughness: 0.2, metalness: 0 }),
      iris: std({ color: 0x3a2312, roughness: 0.15, metalness: 0 }),
      pupil: std({ color: 0x050403, roughness: 0.1, metalness: 0 }),
      hair: std({ color: P.hair, map: beard.map, bumpMap: beard.bump, bumpScale: 0.0012, roughness: 0.55, metalness: 0 }),
      fabric: std({ color: 0xffffff, map: Tex.brocade(P.fabric, P.zari, 7, false), bumpMap: Tex.weave(3), bumpScale: 0.0006, roughness: 0.82, metalness: 0, side: T.DoubleSide }),
      fabricBorder: std({ color: 0xffffff, map: Tex.brocade(P.fabric, P.zari, 7, true), bumpMap: Tex.weave(3), bumpScale: 0.0006, roughness: 0.75, metalness: 0.1, side: T.DoubleSide }),
      fabric2: std({ color: P.fabric2, bumpMap: Tex.weave(4), bumpScale: 0.0006, roughness: 0.85, metalness: 0, side: T.DoubleSide }),
      trousers: std({ color: P.trousers, bumpMap: Tex.weave(5), bumpScale: 0.0005, roughness: 0.85, metalness: 0 }),
      turban: std({ color: P.turban, bumpMap: Tex.twist(2), bumpScale: 0.0018, roughness: 0.78, metalness: 0 }),
      turban2: std({ color: P.turban2, bumpMap: Tex.twist(3), bumpScale: 0.0018, roughness: 0.75, metalness: 0 }),
      armour: std({ color: P.armour, bumpMap: metal.bump, bumpScale: 0.0008, roughnessMap: metal.rough, roughness: 0.55, metalness: 0.95 }),
      lamellar: std({ color: P.armour, map: lam.map, bumpMap: lam.bump, bumpScale: 0.0016, roughnessMap: metal.rough, roughness: 0.6, metalness: 0.92 }),
      gold: std({ color: P.gold, bumpMap: engraved.bump, bumpScale: 0.0008, roughnessMap: engraved.rough, roughness: 0.38, metalness: 1 }),
      goldPlain: std({ color: P.gold, roughness: 0.28, metalness: 1 }),
      bronze: std({ color: P.bronze, bumpMap: engraved.bump, bumpScale: 0.0009, roughness: 0.45, metalness: 1 }),
      steel: std({ color: P.steel, roughnessMap: metal.rough, roughness: 0.22, metalness: 1, envMapIntensity: 1.2 }),
      leather: std({ color: P.leather, bumpMap: Tex.leather(5), bumpScale: 0.0008, roughness: 0.7, metalness: 0 }),
      velvet: std({ color: P.velvet, bumpMap: Tex.weave(6), bumpScale: 0.0004, roughness: 0.95, metalness: 0 }),
      jewel: std({ color: P.jewel, roughness: 0.08, metalness: 0.2, emissive: new T.Color(P.jewel).multiplyScalar(0.18), envMapIntensity: 1.6 }),
      pearl: std({ color: 0xf2ece0, roughness: 0.25, metalness: 0.15 }),
      feather: std({ color: P.feather, roughness: 0.7, metalness: 0, side: T.DoubleSide }),
      featherTip: std({ color: P.featherTip, roughness: 0.4, metalness: 0.3, side: T.DoubleSide }),
      insignia: std({ color: 0xffffff, map: Tex.insignia(P.emblem, P.emblemFg, P.emblemBg), bumpMap: engraved.bump, bumpScale: 0.0005, roughness: 0.35, metalness: 0.85 }),
      capeInsignia: std({ color: 0xffffff, map: Tex.insignia(P.emblem, P.zari, P.fabric), roughness: 0.8, metalness: 0.1, side: T.DoubleSide })
    };
    return m;
  }

  // ---------------------------------------------------------------- mesh helpers
  function add(parent, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) {
    const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0);
    if (sx !== undefined) m.scale.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  function joint(parent, x, y, z, name) { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); if (name) g.name = name; parent.add(g); return g; }

  // ---------------------------------------------------------------- two-bone IK
  // Rotates `upper` and `lower` (both hanging along -Y at rest) so the end effector (at `endLen` below `lower`)
  // reaches `target` (world space); `pole` (world) chooses the bend direction.
  const _a = V3(0, 0, 0), _b = V3(0, 0, 0), _c = V3(0, 0, 0), _d = V3(0, 0, 0), _q = new T.Quaternion(), _qp = new T.Quaternion(), DOWN = V3(0, -1, 0);
  function ik2(upper, lower, lenA, lenB, target, pole) {
    upper.quaternion.identity(); lower.quaternion.identity();
    upper.updateMatrixWorld(true);
    const S = upper.getWorldPosition(_a);
    const toT = _b.subVectors(target, S); let dist = toT.length();
    const maxD = (lenA + lenB) * 0.999, minD = Math.abs(lenA - lenB) + 1e-3;
    dist = Math.max(minD, Math.min(maxD, dist)); toT.normalize();
    // elbow position: law of cosines, bend toward the pole
    const cosA = (lenA * lenA + dist * dist - lenB * lenB) / (2 * lenA * dist), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const pv = _c.subVectors(pole, S); pv.sub(_d.copy(toT).multiplyScalar(pv.dot(toT))).normalize();
    const E = _d.copy(S).addScaledVector(toT, cosA * lenA).addScaledVector(pv, sinA * lenA);
    const elbowW = E.clone(), endW = S.clone().addScaledVector(toT, dist);
    // upper: rest -Y -> direction S->E (in parent space)
    upper.parent.getWorldQuaternion(_qp);
    const dirU = _a.subVectors(elbowW, S).normalize().applyQuaternion(_qp.clone().invert());
    upper.quaternion.setFromUnitVectors(DOWN, dirU);
    upper.updateMatrixWorld(true);
    upper.getWorldQuaternion(_q);
    const dirL = _b.subVectors(endW, elbowW).normalize().applyQuaternion(_q.clone().invert());
    lower.quaternion.setFromUnitVectors(DOWN, dirL);
    lower.updateMatrixWorld(true);
  }
  // orient `node` so its local +Z points along `fwd` and local -Y along `down` (both world directions)
  const _m = new T.Matrix4(), _x = V3(0, 0, 0), _y = V3(0, 0, 0), _z = V3(0, 0, 0);
  function aim(node, fwd, down) {
    _z.copy(fwd).normalize();
    _y.copy(down).negate(); _y.sub(_x.copy(_z).multiplyScalar(_y.dot(_z))).normalize();
    _x.crossVectors(_y, _z);
    _m.makeBasis(_x, _y, _z); _q.setFromRotationMatrix(_m);
    node.parent.getWorldQuaternion(_qp);
    node.quaternion.copy(_qp.invert().multiply(_q));
  }

  // sphere / torus with the same quality scaling (minimum counts keep small parts round)
  const sphere = (r, w, h, ...rest) => new T.SphereGeometry(r, Math.max(5, Math.round(w * Q.radial)), Math.max(3, Math.round(h * Q.radial)), ...rest);
  const torus = (r, t, rad, tub, ...rest) => new T.TorusGeometry(r, t, Math.max(3, Math.round(rad * Q.radial)), Math.max(8, Math.round(tub * Q.tubular)), ...rest);

  root.CharacterKit = { lathe, tube, displace, gauss, plate, rectOutline, beads, merge, Tex, materials, std, add, joint, ik2, aim, memo, V3, sphere, torus, Q };
})(window);
