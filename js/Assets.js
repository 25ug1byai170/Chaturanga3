// ===== Assets: procedural textures and shared materials (no external files) =====
(function (root) {
  'use strict';
  const T = root.THREE;
  const { rng } = root.Core;

  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function tex(c, repeat) {
    const t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding; t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }
  function speckle(ctx, w, h, seed, n, alphaMax, light, dark) {
    const R = rng(seed);
    for (let i = 0; i < n; i++) {
      const x = R() * w, y = R() * h, r = R() * 1.6 + 0.3;
      ctx.fillStyle = R() > 0.5 ? `rgba(${light},${R() * alphaMax})` : `rgba(${dark},${R() * alphaMax})`;
      ctx.fillRect(x, y, r, r);
    }
  }
  function strata(ctx, w, h, seed, n, rgb, a) {
    const R = rng(seed);
    for (let i = 0; i < n; i++) {
      const y = R() * h; ctx.strokeStyle = `rgba(${rgb},${R() * a})`; ctx.lineWidth = 0.5 + R() * 2;
      ctx.beginPath(); ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.03 + i) * 3 + (R() - 0.5) * 2);
      ctx.stroke();
    }
  }
  function petal(ctx, x, y, len, wid, ang) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(wid, -len * 0.5, 0, -len); ctx.quadraticCurveTo(-wid, -len * 0.5, 0, 0);
    ctx.restore();
  }
  function lotus(ctx, cx, cy, r, n, stroke, fill) {
    ctx.strokeStyle = stroke; ctx.fillStyle = fill; ctx.lineWidth = Math.max(1, r * 0.06);
    for (let i = 0; i < n; i++) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(i / n * Math.PI * 2);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(r * 0.38, -r * 0.5, 0, -r); ctx.quadraticCurveTo(-r * 0.38, -r * 0.5, 0, 0);
      ctx.fill(); ctx.stroke(); ctx.restore();
    }
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.14, 0, 7); ctx.fill(); ctx.stroke();
  }
  // paisley / mango motif ("kalka")
  function kalka(ctx, x, y, s, ang, stroke, fill) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(0.55, -0.1, 0.62, -0.85, 0.05, -1.0);
    ctx.bezierCurveTo(0.3, -0.7, 0.1, -0.35, -0.3, -0.25);
    ctx.bezierCurveTo(-0.45, -0.18, -0.25, 0.0, 0, 0);
    ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 0.06; ctx.fill(); ctx.stroke(); ctx.restore();
  }

  const Tex = {};

  Tex.sandstone = (base, seed, repeat) => {
    const c = canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 512, 512);
    strata(g, 512, 512, seed, 40, '120,70,40', 0.12);
    speckle(g, 512, 512, seed + 1, 9000, 0.22, '255,235,200', '90,50,30');
    return tex(c, repeat);
  };

  // Board squares: carved eight-petal lotus inside a recessed border.
  Tex.square = (base, line, seed) => {
    const S = 256, c = canvas(S, S), g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    strata(g, S, S, seed, 16, '110,70,40', 0.1);
    speckle(g, S, S, seed + 2, 3000, 0.2, '255,240,210', '80,45,25');
    g.strokeStyle = line; g.lineWidth = 3; g.strokeRect(6, 6, S - 12, S - 12);
    g.lineWidth = 1.2; g.strokeRect(12, 12, S - 24, S - 24);
    g.globalAlpha = 0.5; lotus(g, S / 2, S / 2, 56, 8, line, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.35; lotus(g, S / 2, S / 2, 30, 8, line, 'rgba(0,0,0,0)');
    g.globalAlpha = 1;
    [[22, 22], [S - 22, 22], [22, S - 22], [S - 22, S - 22]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fillStyle = line; g.fill(); });
    return tex(c);
  };

  // Carved border: rows of lotus petals, kalka and meander over sandstone, gold inlay lines.
  Tex.border = () => {
    const W = 1024, H = 128, c = canvas(W, H), g = c.getContext('2d');
    g.fillStyle = '#7b3f23'; g.fillRect(0, 0, W, H);
    strata(g, W, H, 77, 14, '40,15,5', 0.25);
    speckle(g, W, H, 78, 4000, 0.18, '230,170,110', '30,10,5');
    g.strokeStyle = '#e0b04a'; g.lineWidth = 5; g.strokeRect(5, 5, W - 10, H - 10);
    g.lineWidth = 2; g.strokeRect(14, 14, W - 28, H - 28);
    g.strokeRect(14, H - 40, W - 28, 0.1);
    // repeating motif
    for (let i = 0; i < 16; i++) {
      const x = i * 64 + 32;
      if (i % 2 === 0) lotus(g, x, 68, 30, 8, '#f0cf79', 'rgba(224,176,74,0.28)');
      else { kalka(g, x - 4, 92, 54, -0.5, '#f0cf79', 'rgba(224,176,74,0.28)'); }
    }
    // stepped meander along top
    g.strokeStyle = '#d6a23c'; g.lineWidth = 2.5; g.beginPath();
    for (let x = 12; x < W - 12; x += 16) { const k = ((x - 12) / 16) % 2; g.lineTo(x, k ? 24 : 32); g.lineTo(x + 8, k ? 24 : 32); g.lineTo(x + 8, k ? 32 : 24); }
    g.stroke();
    return tex(c);
  };

  // File / rank labels so every square can be identified.
  Tex.label = (txt) => {
    const c = canvas(128, 128), g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    g.font = 'bold 84px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 6;
    g.fillStyle = '#f3d27a'; g.fillText(txt, 64, 70);
    return tex(c);
  };

  Tex.ground = () => {
    const c = canvas(512, 512), g = c.getContext('2d');
    g.fillStyle = '#7a5a3a'; g.fillRect(0, 0, 512, 512);
    const R = rng(5);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(${R() > 0.5 ? '200,160,110' : '70,45,25'},${0.05 + R() * 0.08})`;
      g.beginPath(); g.arc(R() * 512, R() * 512, 10 + R() * 50, 0, 7); g.fill();
    }
    speckle(g, 512, 512, 6, 14000, 0.3, '230,200,150', '50,30,15');
    return tex(c, [18, 18]);
  };

  Tex.wood = (seed) => {
    const c = canvas(256, 256), g = c.getContext('2d'), R = rng(seed || 3);
    g.fillStyle = '#3a2112'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${R() > 0.5 ? '120,70,35' : '15,5,0'},${0.1 + R() * 0.25})`; g.lineWidth = 0.6 + R() * 2; const y = R() * 256; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + R() * 8 - 4, 170, y + R() * 8 - 4, 256, y + R() * 6 - 3); g.stroke(); }
    return tex(c, [1, 1]);
  };

  // Cloth textiles for banners/awnings
  Tex.stripes = (a, b, n) => {
    const c = canvas(256, 64), g = c.getContext('2d'); const w = 256 / n;
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * w, 0, w, 64); }
    return tex(c, [1, 1]);
  };

  // Equirectangular dusk sky -> used for sky dome AND reflection environment.
  Tex.sky = () => {
    const W = 1024, H = 512, c = canvas(W, H), g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#0d1230'); gr.addColorStop(0.28, '#2a2150'); gr.addColorStop(0.43, '#8a3d4a');
    gr.addColorStop(0.49, '#e5833a'); gr.addColorStop(0.52, '#f2b45a'); gr.addColorStop(0.56, '#6b4a3a'); gr.addColorStop(1, '#2a1c14');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // sun glow near horizon on the -z (back/black side) direction (u ~ 0.25)
    const sg = g.createRadialGradient(256, 245, 4, 256, 245, 190);
    sg.addColorStop(0, 'rgba(255,240,190,1)'); sg.addColorStop(0.15, 'rgba(255,190,100,0.8)'); sg.addColorStop(1, 'rgba(255,120,60,0)');
    g.fillStyle = sg; g.fillRect(0, 0, W, H);
    const R = rng(21);
    for (let i = 0; i < 70; i++) {
      const y = 90 + R() * 150, x = R() * W, w = 60 + R() * 200;
      g.fillStyle = `rgba(${R() > 0.5 ? '255,170,110' : '90,50,90'},${0.05 + R() * 0.1})`;
      g.beginPath(); g.ellipse(x, y, w, 6 + R() * 12, 0, 0, 7); g.fill();
    }
    for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(255,255,255,${R() * 0.8})`; g.fillRect(R() * W, R() * 110, 1.5, 1.5); }
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.mapping = T.EquirectangularReflectionMapping;
    return t;
  };

  // ---------- shared material palettes (one family, two armies) ----------
  const std = (color, rough, metal, extra) => new T.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal, envMapIntensity: 0.55 }, extra || {}));

  function armyPalette(side) {
    if (side === 'white') return { // Suryavanshi: ivory, saffron, bright gold
      cloth: std(0xf1e4c4, 0.85, 0), cloth2: std(0xe4802a, 0.8, 0), cloth3: std(0x2f7a6a, 0.8, 0),
      armor: std(0xcfa857, 0.38, 0.85), gold: std(0xf3c44d, 0.28, 1), jewel: std(0xd8343c, 0.15, 0.4, { emissive: 0x330508 }),
      leather: std(0x8a5a2a, 0.8, 0), wood: std(0x7a4a22, 0.75, 0), steel: std(0xd9dde2, 0.28, 0.95),
      skin: std(0xb27648, 0.65, 0), hair: std(0x1a110c, 0.7, 0), horse: std(0xeee6d4, 0.65, 0), horseMane: std(0xcbb88c, 0.8, 0),
      elephant: std(0xb8b2a6, 0.85, 0), tusk: std(0xf6efdc, 0.4, 0.1), accent: 0xf3c44d, ring: 0xf3c44d, hex: '#f3c44d'
    };
    return { // Chandravanshi: indigo, maroon, iron and blackened gold
      cloth: std(0x232850, 0.85, 0), cloth2: std(0x7a1624, 0.8, 0), cloth3: std(0x3a2a55, 0.8, 0),
      armor: std(0x3c3f48, 0.42, 0.9), gold: std(0xa27a2a, 0.38, 0.95), jewel: std(0x3aa6c8, 0.15, 0.4, { emissive: 0x04202a }),
      leather: std(0x3a2416, 0.8, 0), wood: std(0x2e1a0e, 0.75, 0), steel: std(0x8c929c, 0.32, 0.95),
      skin: std(0x9a623a, 0.65, 0), hair: std(0x0d0907, 0.7, 0), horse: std(0x1d1a1c, 0.55, 0.05), horseMane: std(0x0a0808, 0.8, 0),
      elephant: std(0x58585e, 0.85, 0), tusk: std(0xe4d9bd, 0.4, 0.1), accent: 0xc0392b, ring: 0xb8321f, hex: '#c0392b'
    };
  }

  root.Assets = { Tex, armyPalette, std, canvas, tex, lotus, kalka, speckle, strata };
})(window);
