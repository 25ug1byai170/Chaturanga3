// ===== TerrainManager: renders and orchestrates the dynamic two-layer terrain =====
// Rendering strategy (GPU friendly, nothing is rebuilt per move):
//   * ONE 8x8 surface mesh. Its MeshStandardMaterial is extended in-shader: three 8x8 data textures hold
//     per-square state (base id, active piece, blend, damage, heading, side, intensity, trail) and a 16x4 palette
//     texture holds the 14 terrains. Patterns (dunes, salt crust, fields, grass, forest floor, mud pools,
//     flowing water, basalt, snow, ice, laterite) and piece imprints are generated procedurally per pixel.
//     A move only rewrites a few texels (64 x 4 bytes per texture at most).
//   * Vegetation, rocks, snow mounds and battle debris are InstancedMeshes (7 draw calls). Only squares
//     whose state changed have their instance matrices recomputed. Wind sway runs in the vertex shader.
//   * Particles: TerrainEffects (2 draw calls).
// Synchronisation: transitions are triggered by watching the animated rigs, and endMove()/undo()/reset() always
// re-derive every target from ChessEngine.getBoard(), so the terrain can never drift from the real position.
(function (root) {
  'use strict';
  const T = root.THREE;
  const Reg = root.TerrainRegistry, Compat = root.PieceTerrainCompatibility;
  const TYPE_INDEX = Compat.TYPE_INDEX, NAMES = { pawn: 'Padati', knight: 'Ashwarohi', bishop: 'Gaja', rook: 'Ratha', queen: 'Maharani', king: 'Maharaja' };
  const TAU = Math.PI * 2, FILES = 'abcdefgh';
  const center = i => ({ x: (i % 8) - 3.5, z: Math.floor(i / 8) - 3.5 });
  const sqAt = (x, z) => { const c = Math.floor(x + 4), r = Math.floor(z + 4); return r < 0 || r > 7 || c < 0 || c > 7 ? -1 : r * 8 + c; };
  const facing = side => side === 'white' ? Math.PI : 0;     // white advances towards rank 8 (-z)
  const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const SLOTS = { blade: 10, canopy: 3, cone: 2, trunk: 4, rock: 4, mound: 3, debris: 6 };
  // A grass tuft: five thin, tapering blades that arch outwards from one root, shaded dark at the base.
  // Local units: the instance scales x/z by the blade width (~0.03) and y by the height, so a lean of ~2
  // local units puts the tips ~6 cm out from the root.
  const tuftGeometry = () => {
    const pos = [], col = [], idx = [], ROWS = 4;
    for (let b = 0; b < 5; b++) {
      const a = b * TAU / 5 + (b % 2) * 0.4, ca = Math.cos(a), sa = Math.sin(a);
      const lean = 1.3 + (b % 3) * 0.6, tall = 1 - (b % 2) * 0.25, base = pos.length / 3;
      for (let r = 0; r <= ROWS; r++) {
        const t = r / ROWS, off = lean * Math.pow(t, 1.7), hw = 0.45 * (1 - t) + 0.02, y = tall * t;
        // blade lies in the plane through the root, facing sideways (perpendicular to the lean)
        pos.push(ca * off - sa * hw, y, sa * off + ca * hw, ca * off + sa * hw, y, sa * off - ca * hw);
        const s = 0.45 + 0.55 * t; col.push(s, s, s, s, s, s);
      }
      for (let r = 0; r < ROWS; r++) { const v = base + r * 2; idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };

  // ------------------------------------------------------------------ 3D relief
  // One height model drives the tile mesh, the props, the particles and the pieces' footing.
  // Scale: a square is ~2.4 m (a Padati stands ~0.75 units). Plateaus step by up to ~0.16 (~40 cm) between
  // lands, and relief inside a square reaches ~0.08 (dune crests, basalt crags, snow drifts). The noise runs in
  // WORLD coordinates, so neighbouring squares of the same land read as one landscape cut into square blocks.
  const TILE = 0.492, BED = -0.12, NSEG = 20, NV = NSEG + 1;
  const h2 = (x, y) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const vnoise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const fbm = (x, y) => { let s = 0, a = 0.5; for (let i = 0; i < 4; i++) { s += a * vnoise(x, y); x = x * 2.03 + 1.7; y = y * 2.03 + 1.7; a *= 0.5; } return s; };
  const ridged = (x, y) => { let s = 0, a = 0.5; for (let i = 0; i < 4; i++) { s += a * (1 - Math.abs(2 * vnoise(x, y) - 1)); x = x * 2.1 + 3.1; y = y * 2.1 + 1.3; a *= 0.5; } return s; };
  // resting level of each land: rivers and marsh lie below the plains, the Himalaya and the plateaus above
  const plateau = t => t.kind === 'water' ? -0.075 : t.kind === 'marsh' ? -0.03 : 0.012 + t.elev * 0.075;
  function relief(kind, x, z) {
    switch (kind) {
      case 'sand': { const w = fbm(x * 0.9, z * 0.9), d = Math.sin(x * 2.6 + z * 1.1 + w * 5.0) * 0.5 + 0.5;
        return 0.09 * Math.pow(d, 1.8) + 0.004 * Math.sin(x * 14 + w * 6 + z * 3) - 0.032; }            // dune crests + wind ripples
      case 'salt': return 0.006 * fbm(x * 3, z * 3) - 0.003;                                             // flat crust
      case 'field': return 0.008 * (Math.sin((x + z) * 22) * 0.5 + 0.5) + 0.014 * fbm(x * 1.2, z * 1.2) - 0.011; // furrows
      case 'grass': return 0.042 * fbm(x * 1.6, z * 1.6) - 0.02;
      case 'forest': return 0.05 * fbm(x * 1.3 + 5, z * 1.3) + 0.014 * vnoise(x * 7, z * 7) - 0.03;     // roots and hummocks
      case 'marsh': { const p = fbm(x * 3.5, z * 3.5); return 0.016 * p - 0.025 * sstep(0.5, 0.62, p); } // mud banks and pools
      case 'water': return 0;
      case 'rock': return 0.13 * Math.pow(ridged(x * 1.4, z * 1.4), 2.2) + 0.016 * vnoise(x * 9, z * 9) - 0.045; // crags
      case 'snow': return 0.08 * fbm(x * 1.1 + 2, z * 1.1) - 0.032;                                      // drifts
      case 'ice': return 0.03 * Math.pow(fbm(x * 1.8, z * 1.8), 1.5) - 0.01;
      default: return 0.03 * fbm(x * 1.5, z * 1.5) - 0.02 * Math.pow(1 - Math.abs(2 * vnoise(x * 2.2, z * 2.2) - 1), 6) - 0.012; // laterite gullies
    }
  }
  // top of square i at tile-local (u, v)
  function tileHeight(t, x, z, u, v) {
    const e = Math.max(Math.abs(u), Math.abs(v));
    const foot = 0.3 + 0.7 * sstep(0.1, 0.42, e);                 // ground is calmer where the occupant stands
    const bevel = t.kind === 'water' ? 0 : 0.014 * sstep(0.45, TILE, e);   // worn, rounded block edges
    return plateau(t) + relief(t.kind, x, z) * foot - bevel;
  }

  // ------------------------------------------------------------------ shader
  const FRAG_HEAD = `
uniform sampler2D tState; uniform sampler2D tAux; uniform sampler2D tTrail; uniform sampler2D tPal; uniform float uTime;
varying vec3 vTP; varying float vWall;
float th21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float tnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(th21(i), th21(i + vec2(1.0, 0.0)), f.x), mix(th21(i + vec2(0.0, 1.0)), th21(i + vec2(1.0, 1.0)), f.x), f.y); }
float tfbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * tnoise(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
float tcells(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)); vec2 o = vec2(th21(i + g), th21(i + g + 17.3)); float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; } }
  return d2 - d1; }
float tprint(vec2 p, vec2 r){ return 1.0 - smoothstep(0.75, 1.0, length(p / r)); }
float tside(float k){ return mod(k, 2.0) < 0.5 ? -1.0 : 1.0; }
// q.x across, q.y along the heading. Returns an imprint mask 0..1 for each piece family.
float tPattern(float ty, vec2 q){
  float m = 0.0;
  if (ty < 1.5) {                       // Padati: alternating sandal prints
    for (int k = -2; k <= 2; k++) { float fk = float(k); m = max(m, tprint(q - vec2(0.07 * tside(fk), fk * 0.19), vec2(0.032, 0.058))); }
  } else if (ty < 2.5) {                // Ashwarohi: hoof crescents in gallop rhythm
    for (int k = -2; k <= 2; k++) { float fk = float(k); vec2 d = q - vec2(0.09 * tside(fk), fk * 0.2);
      m = max(m, tprint(d, vec2(0.05, 0.05)) * (1.0 - tprint(d - vec2(0.0, 0.02), vec2(0.03, 0.032)))); }
  } else if (ty < 3.5) {                // Gaja: four great pads with toe nails and a central depression
    for (int k = 0; k < 4; k++) { float fk = float(k); vec2 c = vec2(0.15 * tside(fk), fk < 1.5 ? -0.17 : 0.17);
      m = max(m, tprint(q - c, vec2(0.095, 0.095))); m = max(m, 0.8 * tprint(q - c - vec2(0.0, 0.1), vec2(0.03, 0.02))); }
    m = max(m, 0.35 * (1.0 - smoothstep(0.2, 0.42, length(q))));
  } else if (ty < 4.5) {                // Ratha: twin wheel ruts with tread, hoofprints between
    float lane = min(abs(q.x - 0.23), abs(q.x + 0.23));
    m = (1.0 - smoothstep(0.02, 0.042, lane)) * (0.75 + 0.25 * step(0.5, fract(q.y * 18.0)));
    for (int k = -2; k <= 2; k++) { float fk = float(k); m = max(m, 0.7 * tprint(q - vec2(0.06 * tside(fk), fk * 0.2), vec2(0.03, 0.03))); }
  } else {                              // royal: measured ceremonial steps
    for (int k = -2; k <= 2; k++) { float fk = float(k); m = max(m, 0.75 * tprint(q - vec2(0.06 * tside(fk), fk * 0.2), vec2(0.03, 0.055))); }
  }
  return clamp(m, 0.0, 1.0);
}
float tRangoli(vec2 L, float t){
  float r = length(L), a = atan(L.y, L.x);
  // drawn in the band left visible around the pedestal (r > 0.4), with lotus motifs in the corners
  float petals = 1.0 - smoothstep(0.0, 0.014, abs(r - (0.445 + 0.022 * cos(a * 12.0 + t * 0.2))));
  float ring = 1.0 - smoothstep(0.0, 0.008, abs(r - 0.415));
  vec2 cq = abs(L) - 0.4; float cr = length(cq); float ca = atan(cq.y, cq.x);
  float inner = (1.0 - smoothstep(0.0, 0.01, abs(cr - (0.045 + 0.018 * cos(ca * 8.0))))) * step(0.0, min(abs(L.x), abs(L.y)) - 0.3);
  float stp = 6.2831853 / 24.0; float aa = (floor(a / stp) + 0.5) * stp;
  float dots = 1.0 - smoothstep(0.008, 0.016, length(L - vec2(cos(aa), sin(aa)) * 0.478));
  return clamp(max(max(petals, inner), max(ring, dots)), 0.0, 1.0);
}
// screen-space bump: perturb the view-space normal by the slope of a procedural detail height
vec3 tBump(vec3 sp, vec3 sn, float h){
  vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, sn), r2 = cross(sn, sx); float det = dot(sx, r1);
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * sn - grad);
}
vec2 tHead(vec2 L, float yaw){ float c = cos(yaw), s = sin(yaw); return vec2(L.x * c - L.y * s, L.x * s + L.y * c); }
vec4 tPalAt(float id, float row){ return texture2D(tPal, vec2((id + 0.5) / 16.0, (row + 0.5) / 4.0)); }
`;

  const FRAG_MAIN = `
vec2 tP = vTP.xz; vec2 tG = tP + 4.0; vec2 tSq = clamp(floor(tG), 0.0, 7.0); vec2 tL = tG - tSq - 0.5;
vec2 tUV = (tSq + 0.5) / 8.0;
vec4 tS = texture2D(tState, tUV); vec4 tX = texture2D(tAux, tUV); vec4 tT = texture2D(tTrail, tUV);
float tId = floor(tS.r * 255.0 + 0.5);
vec3 tc1 = pow(tPalAt(tId, 0.0).rgb, vec3(2.2)); vec3 tc2 = pow(tPalAt(tId, 1.0).rgb, vec3(2.2));
vec4 tPr = tPalAt(tId, 2.0);
float tKind = floor(tPr.r * 255.0 + 0.5); float tRough = tPr.g; float tWet = tPr.b; float tElev = tPr.a; float tMetal = 0.0;
vec3 tCol; float tH = 0.0;     // tH: fine detail height (world units) that only bends the lighting normal
float tGrit = tnoise(tP * 140.0) * 0.6 + tnoise(tP * 57.0) * 0.4;   // close-up grain shared by every land
// ---------------- BASE TERRAIN (never modified by pieces) ----------------
if (tKind < 0.5) {               // sand dunes
  float rip = sin(tP.x * 14.0 + tfbm(tP * 2.0) * 6.0 + tP.y * 3.0) * 0.5 + 0.5;
  tCol = mix(tc2, tc1, rip * 0.35 + tfbm(tP * 6.0) * 0.45 + tGrit * 0.2);
  tH = rip * 0.004 + tGrit * 0.0012;
} else if (tKind < 1.5) {        // salt crust polygons
  float cl = tcells(tP * 5.0);
  tCol = mix(tc2, tc1, smoothstep(0.0, 0.05, cl)) * (0.9 + 0.1 * tGrit);
  tH = smoothstep(0.0, 0.05, cl) * 0.002 + tGrit * 0.0006;
} else if (tKind < 2.5) {        // furrowed fields with stubble
  float fu = sin((tP.x + tP.y) * 22.0) * 0.5 + 0.5;
  tCol = mix(tc2, tc1, fu * 0.4 + tfbm(tP * 4.0) * 0.4 + tGrit * 0.2);
  tH = fu * 0.004 + tGrit * 0.0015;
} else if (tKind < 3.5) {        // trampled grassland
  float bl = tnoise(vec2(tP.x * 40.0, tP.y * 6.0) + tfbm(tP * 3.0) * 3.0);
  tCol = mix(tc2, tc1, bl * 0.7 + tGrit * 0.3) * (0.85 + 0.25 * tfbm(tP * 1.3));
  tH = bl * 0.003 + tGrit * 0.002;
} else if (tKind < 4.5) {        // forest floor with leaf litter
  float lf = smoothstep(0.55, 0.7, tnoise(tP * 18.0));
  tCol = mix(tc2, tc1, tfbm(tP * 9.0)); tCol = mix(tCol, tc1 * 1.2 + vec3(0.04, 0.02, 0.0), lf * 0.4);
  tH = lf * 0.002 + tGrit * 0.002 + tfbm(tP * 9.0) * 0.002;
} else if (tKind < 5.5) {        // mangrove mud with tidal pools
  float pool = smoothstep(0.5, 0.62, tfbm(tP * 3.5 + vec2(0.0, uTime * 0.02)));
  tCol = mix(tc1, tc2 * 0.8, pool); tRough = mix(tRough, 0.06, pool);
  tH = (1.0 - pool) * (tGrit * 0.002 + tfbm(tP * 12.0) * 0.002) + pool * 0.0004 * sin(dot(tP, vec2(30.0, 21.0)) - uTime * 2.0);
} else if (tKind < 6.5) {        // flowing shallow water: dark, glossy, wind-ruffled; the sky does the colouring
  float wv = tfbm(tP * 4.0 + vec2(uTime * 0.15, uTime * 0.08));
  tCol = mix(tc2 * 0.55, tc1 * 0.7, wv * 0.6) + pow(tnoise(tP * 9.0 + vec2(uTime * 0.35, uTime * 0.2)), 12.0) * 0.12;
  tH = 0.0015 * sin(tP.y * 18.0 + uTime * 1.6 + tfbm(tP * 3.0) * 4.0) + 0.0012 * tnoise(tP * 26.0 + vec2(uTime * 0.9, uTime * 0.5));
  tRough = 0.05;
} else if (tKind < 7.5) {        // cracked basalt / rocky ridge: the cracks are real grooves
  float cl = tcells(tP * 3.2), cr = smoothstep(0.0, 0.035, cl);
  tCol = mix(tc2 * 0.55, mix(tc2, tc1, tfbm(tP * 7.0) * 0.7 + tGrit * 0.3), cr);
  tH = cr * 0.004 + tGrit * 0.0025 + tfbm(tP * 7.0) * 0.003;
} else if (tKind < 8.5) {        // wind-packed snow with sparkle
  tCol = mix(tc2, tc1, tfbm(tP * 5.0) * 0.6 + 0.4) + pow(th21(floor(tP * 120.0)), 40.0) * 0.6;
  tH = tfbm(tP * 5.0) * 0.004 + tnoise(tP * 30.0) * 0.001;
} else if (tKind < 9.5) {        // glacier ice (glossy: reflects the sky environment)
  float cl = smoothstep(0.0, 0.03, tcells(tP * 2.5));
  tCol = mix(tc2, tc1, tfbm(tP * 3.0)); tCol = mix(tCol * 0.75, tCol, cl); tMetal = 0.15;
  tH = cl * 0.0025 + tnoise(tP * 20.0) * 0.0006;
} else {                         // laterite soil
  tCol = mix(tc2, tc1, tfbm(tP * 6.0)) * (0.9 + 0.2 * smoothstep(0.6, 0.8, tnoise(tP * 20.0)));
  tH = tfbm(tP * 6.0) * 0.003 + tGrit * 0.002;
}
tCol *= 1.0 + tElev * 0.35 * (tfbm(tP * 1.7 + 9.0) - 0.5);      // relief shading from elevation
// ---------------- ACTIVE TERRAIN (piece adaptation, blended over the base) ----------------
float tType = floor(tS.g * 255.0 + 0.5), tBlend = tS.b, tDmg = tS.a;
float tYaw = tX.r * 6.2831853, tSide = tX.g, tInt = tX.b, tRoyal = tX.a;
float tOcc = tBlend * step(0.5, tType);
float tImp = 0.0;
if (tOcc > 0.002) tImp = tPattern(tType, tHead(tL, tYaw)) * tOcc * tInt;
float tTrType = floor(tT.r * 255.0 + 0.5);
if (tTrType > 0.5 && tT.b > 0.002) tImp = max(tImp, tPattern(tTrType, tHead(tL, tT.g * 6.2831853)) * tT.b * 0.7);
if (tKind > 5.5 && tKind < 6.5) {                       // water: expanding ripples instead of prints
  float r = length(tL); float act = max(tOcc * (0.4 + tInt), tT.b * 0.5);
  tCol += (sin(r * 70.0 - uTime * 5.0) * 0.5 + 0.5) * (1.0 - smoothstep(0.1, 0.5, r)) * act * 0.22;
} else if (tKind > 7.5 && tKind < 8.5) { tCol = mix(tCol, tCol * vec3(0.72, 0.8, 0.95), tImp);      // compressed snow
} else if (tKind > 8.5 && tKind < 9.5) { tCol = mix(tCol, tCol + 0.25, tImp * 0.6);                // scratched ice
} else if (tKind > 6.5 && tKind < 7.5) { tCol = mix(tCol, tCol * 1.25 + 0.03, tImp * 0.45);        // rock: pale scuffs
} else if ((tKind > 4.5 && tKind < 5.5) || tWet > 0.6) { tCol = mix(tCol, tc2 * 0.35, tImp); tRough = mix(tRough, 0.12, tImp); // water-filled mud prints
} else { tCol = mix(tCol, tCol * 0.55, tImp); }                                                       // soft ground
if (tKind < 5.5 || tKind > 6.5) tH -= tImp * (tKind > 6.5 && tKind < 7.5 ? 0.001 : 0.007);         // prints are pressed into the ground
// ground pushed aside by the occupant's weight: a soft, irregular halo around the footprint
float tR = length(tL) * (0.9 + 0.2 * tnoise(tP * 9.0));
float tRim = smoothstep(0.24, 0.34, tR) * (1.0 - smoothstep(0.36, 0.5, tR)) * tOcc * (0.25 + 0.35 * tInt);
if (tKind > 7.5 && tKind < 8.5) tCol = mix(tCol, tCol * 1.08 + 0.06, tRim);                       // snow piled up
else if (tKind > 8.5 && tKind < 9.5) tCol = mix(tCol, vec3(0.85, 0.93, 1.0), tRim * 0.5 * step(0.6, tnoise(tP * 40.0))); // frost cracks
else if (tKind > 6.5 && tKind < 7.5) tCol = mix(tCol, tCol * 1.2 + 0.03, tRim * 0.6);             // rock dust
else if (tKind > 5.5 && tKind < 6.5) { }                                                           // water: ripples above
else if ((tKind > 4.5 && tKind < 5.5) || tWet > 0.6) { tCol = mix(tCol, tc2 * 0.4, tRim); tRough = mix(tRough, 0.15, tRim); } // squelched mud
else tCol = mix(tCol, tCol * 0.8, tRim);                                                           // pressed earth / sand
float tVeg = step(1.5, tKind) * step(tKind, 4.5);
tCol = mix(tCol, tCol * 0.82, tOcc * tVeg * (1.0 - smoothstep(0.22, 0.46, length(tL))) * 0.6);        // trampled vegetation
if (tType > 1.5 && tType < 2.5) tCol = mix(tCol, tCol * 1.12 + 0.02, tOcc * (1.0 - smoothstep(0.06, 0.14, abs(tHead(tL, tYaw).x))) * 0.5); // gallop path
if (tType > 2.5 && tType < 3.5) tCol = mix(tCol, tCol * vec3(0.75, 1.05, 0.72), tOcc * tVeg * smoothstep(0.3, 0.5, length(tL)) * 0.7); // forest thickens round the Gaja
// army ring: a thin, broken line of coloured powder round each occupied square (saffron for white, indigo for black)
float tRr = length(tL);
float tRing = smoothstep(0.39, 0.405, tRr) * (1.0 - smoothstep(0.425, 0.44, tRr)) * tOcc * (0.45 + 0.55 * step(0.3, tnoise(tP * 34.0)));
tCol = mix(tCol, mix(vec3(0.98, 0.6, 0.14), vec3(0.2, 0.28, 0.78), tSide), tRing * 0.75);
if (tRoyal > 0.5) { vec3 rc = mix(vec3(1.0, 0.45, 0.05), vec3(0.5, 0.05, 0.12), tSide); float rg = tRangoli(tL, uTime) * tOcc; tCol = mix(tCol, rc, rg * 0.85); tRough = mix(tRough, 0.5, rg); }
// ---------------- BATTLEFIELD DAMAGE (temporary) ----------------
float tChurn = tDmg * (0.35 + 0.25 * tnoise(tP * 12.0));                       // trampled, churned earth over the whole square
tCol = mix(tCol, tCol * vec3(0.55, 0.48, 0.42), tChurn);
float tSc = smoothstep(0.25, 0.55, tfbm(tP * 4.0 + 17.0)) * tDmg;              // scorch patches
tCol = mix(tCol, vec3(0.045, 0.032, 0.022), tSc * 0.85);
tCol += vec3(0.9, 0.3, 0.05) * pow(tnoise(tP * 22.0 + uTime * 0.25), 6.0) * tSc;   // glowing embers
tRough = mix(tRough, 1.0, tSc);
tH += tChurn * (tnoise(tP * 30.0) - 0.5) * 0.008;                              // clods of churned earth
// ---------------- film grade: muted, dusty, warm (the palettes are authored bright) ----------------
float tLum = dot(tCol, vec3(0.299, 0.587, 0.114));
tCol = mix(vec3(tLum), tCol, 0.72) * vec3(1.03, 0.98, 0.9);
// ---------------- readability: chess checker tone and square borders ----------------
// (the blocks' own edges now separate the squares, so the checker tone is gentler)
tCol *= mod(tSq.x + tSq.y, 2.0) > 0.5 ? 0.8 : 1.04;
tCol *= mix(1.0, 0.72, smoothstep(0.46, 0.492, max(abs(tL.x), abs(tL.y))));
// ---------------- block walls: cut soil with strata, the land's own colour as a sod band at the top ----------------
if (vWall > 0.5) {
  float tDown = vWall - 1.0;                                                                     // 0 at the top edge, 1 at the bed
  float tBand = sin(vTP.y * 150.0 + tnoise(vec2(tP.x + tP.y, vTP.y) * 12.0) * 2.5) * 0.5 + 0.5;
  vec3 tSoil = mix(tc2 * 0.55 + vec3(0.06, 0.04, 0.02), vec3(0.2, 0.14, 0.09), 0.6);
  vec3 tWallC = mix(tSoil * 1.1, tSoil * 0.7, tBand * 0.6) * (0.85 + 0.3 * tnoise(vec2(tP.x + tP.y, vTP.y) * 45.0));
  tWallC *= 1.0 - 0.45 * smoothstep(-0.06, -0.12, vTP.y);                                       // darker toward the bed
  if (tKind > 5.5 && tKind < 6.5) tWallC = mix(tc2 * 0.45, vec3(0.12, 0.1, 0.07), smoothstep(-0.08, -0.12, vTP.y));
  float tSod = (1.0 - smoothstep(0.06, 0.14, tDown + 0.04 * tnoise(tP * 60.0))) * step(tKind, 5.5 + step(6.5, tKind) * 9.0);
  tCol = mix(tWallC, tCol * 0.8, tSod); tRough = mix(0.95, tRough, tSod); tMetal = 0.0;
  tH = tBand * 0.002 + tnoise(vec2(tP.x + tP.y, vTP.y) * 45.0) * 0.002;
}
diffuseColor.rgb = clamp(tCol, 0.0, 1.0);
`;

  class TerrainManager {
    constructor(scene) {
      this.scene = scene;
      this.group = new T.Group(); this.group.name = 'terrain'; scene.add(this.group);
      const base = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) base.push(Reg.baseAt(r, c));
      this.baseIds = Object.freeze(base);
      this.trans = new root.TerrainTransformation(base, sqAt, center);
      this.damage = new root.BattlefieldDamageManager(64);
      this.fx = new root.TerrainEffects(scene);
      this.dmgShow = new Float32Array(64);
      this.uniforms = { uTime: { value: 0 }, uWind: { value: 0.03 } };
      this.refreshCount = 0; this.uploadCount = 0;
      this.buildTextures(); this.buildSurface(); this.buildVegetation();
      for (let i = 0; i < 64; i++) { this.upload(i); this.refreshSquare(i); }
      this.flush();
    }

    // ---------------------------------------------------------------- GPU state
    buildTextures() {
      const mk = (w, h) => { const t = new T.DataTexture(new Uint8Array(w * h * 4), w, h, T.RGBAFormat); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
      this.tState = mk(8, 8); this.tAux = mk(8, 8); this.tTrail = mk(8, 8); this.tPal = mk(16, 4);
      const pd = this.tPal.image.data, col = new T.Color();
      Reg.TYPES.forEach(t => {
        const put = (row, a, b, c, d) => { const o = (row * 16 + t.id) * 4; pd[o] = a; pd[o + 1] = b; pd[o + 2] = c; pd[o + 3] = d; };
        col.set(t.c1); put(0, col.r * 255, col.g * 255, col.b * 255, 255);
        col.set(t.c2); put(1, col.r * 255, col.g * 255, col.b * 255, 255);
        put(2, t.kindIndex, t.rough * 255, t.wet * 255, t.elev * 255);
      });
      Object.assign(this.uniforms, { tState: { value: this.tState }, tAux: { value: this.tAux }, tTrail: { value: this.tTrail }, tPal: { value: this.tPal } });
    }

    // 64 square blocks of earth: a relief top (NSEG x NSEG quads) and four soil walls down to the bed
    buildHeights() {
      const H = this.hgt = new Float32Array(64 * NV * NV);
      for (let i = 0; i < 64; i++) {
        const t = Reg.get(this.baseIds[i]), c = center(i), o = i * NV * NV;
        for (let iz = 0; iz < NV; iz++) for (let ix = 0; ix < NV; ix++) {
          const u = -TILE + 2 * TILE * ix / NSEG, v = -TILE + 2 * TILE * iz / NSEG;
          H[o + iz * NV + ix] = tileHeight(t, c.x + u, c.z + v, u, v);
        }
      }
    }
    // bilinear height of the tile surface (0 off the board)
    heightAt(x, z) {
      const i = sqAt(x, z); if (i < 0) return 0;
      const c = center(i), s = NSEG / (2 * TILE);
      const gx = (Math.max(-TILE, Math.min(TILE, x - c.x)) + TILE) * s, gz = (Math.max(-TILE, Math.min(TILE, z - c.z)) + TILE) * s;
      const ix = Math.min(NSEG - 1, Math.floor(gx)), iz = Math.min(NSEG - 1, Math.floor(gz)), fx = gx - ix, fz = gz - iz;
      const H = this.hgt, o = i * NV * NV + iz * NV + ix;
      const a = H[o], b = H[o + 1], d = H[o + NV], e = H[o + NV + 1];
      return a + (b - a) * fx + (d - a) * fz + (a - b - d + e) * fx * fz;
    }
    // highest point of a square inside radius r of its centre (markers sit above the relief)
    peakAt(i, r) {
      const c = center(i); let m = -1;
      for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; for (const rr of [0, r * 0.5, r]) m = Math.max(m, this.heightAt(c.x + Math.cos(a) * rr, c.z + Math.sin(a) * rr)); }
      return m;
    }
    // draped copy of one tile top, in tile-local x/z, lifted by `lift` (square highlights follow the ground)
    tileTop(i, lift) {
      const g = new T.PlaneGeometry(2 * TILE, 2 * TILE, NSEG, NSEG); g.rotateX(-Math.PI / 2);
      const p = g.attributes.position, o = i * NV * NV;
      for (let k = 0; k < p.count; k++) {
        const ix = Math.round((p.getX(k) + TILE) / (2 * TILE) * NSEG), iz = Math.round((p.getZ(k) + TILE) / (2 * TILE) * NSEG);
        p.setY(k, this.hgt[o + iz * NV + ix] + (lift || 0));
      }
      g.computeVertexNormals(); return g;
    }
    tileGeometry() {
      const pos = [], wall = [], idx = [];
      const vtx = (x, y, z, w) => { pos.push(x, y, z); wall.push(w); return pos.length / 3 - 1; };
      for (let i = 0; i < 64; i++) {
        const c = center(i), o = i * NV * NV, H = this.hgt, base = pos.length / 3;
        for (let iz = 0; iz < NV; iz++) for (let ix = 0; ix < NV; ix++) vtx(c.x - TILE + 2 * TILE * ix / NSEG, H[o + iz * NV + ix], c.z - TILE + 2 * TILE * iz / NSEG, 0);
        for (let iz = 0; iz < NSEG; iz++) for (let ix = 0; ix < NSEG; ix++) {
          const a = base + iz * NV + ix, b = a + 1, d = a + NV, e = d + 1;
          idx.push(a, d, b, b, d, e);
        }
        // walls: edge loop of the top, walked so the faces point outwards
        const edges = [
          k => [k, 0], k => [NSEG, k], k => [NSEG - k, NSEG], k => [0, NSEG - k]
        ];
        edges.forEach(f => {
          const w0 = pos.length / 3;
          for (let k = 0; k <= NSEG; k++) {
            const [ix, iz] = f(k), x = c.x - TILE + 2 * TILE * ix / NSEG, z = c.z - TILE + 2 * TILE * iz / NSEG;
            vtx(x, H[o + iz * NV + ix], z, 1); vtx(x, BED, z, 2);
          }
          for (let k = 0; k < NSEG; k++) { const t0 = w0 + k * 2, b0 = t0 + 1, t1 = t0 + 2, b1 = t0 + 3; idx.push(t0, t1, b0, b0, t1, b1); }
        });
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('aWall', new T.Float32BufferAttribute(wall, 1));
      g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
      return g;
    }

    buildSurface() {
      this.buildHeights();
      root.Ground.at = (x, z) => this.heightAt(x, z);
      const geo = this.tileGeometry();
      const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.6 });
      mat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, this.uniforms);
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vTP; attribute float aWall; varying float vWall;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWall = aWall;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
          .replace('#include <map_fragment>', FRAG_MAIN)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = tRough;')
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = tBump(-vViewPosition, normal, tH * 2.5);')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = tMetal;');
      };
      mat.customProgramCacheKey = () => 'chaturanga-terrain-v3';
      mat.extensions = { derivatives: true };
      const m = this.surface = new T.Mesh(geo, mat);
      m.receiveShadow = true; m.castShadow = true; m.renderOrder = 1; m.name = 'terrain-surface';
      this.group.add(m);
      // dark earth bed seen in the narrow joints between the blocks
      const bed = new T.Mesh(new T.PlaneGeometry(8, 8), new T.MeshStandardMaterial({ color: 0x1c130c, roughness: 1, metalness: 0 }));
      bed.rotation.x = -Math.PI / 2; bed.position.y = BED + 0.001; bed.receiveShadow = true; bed.name = 'terrain-bed';
      this.group.add(bed);
    }

    // ---------------------------------------------------------------- instanced vegetation
    buildVegetation() {
      const G = {
        blade: tuftGeometry(),
        canopy: new T.IcosahedronGeometry(1, 0),
        cone: new T.ConeGeometry(1, 1, 6).translate(0, 0.5, 0),
        trunk: new T.CylinderGeometry(0.6, 1, 1, 5).translate(0, 0.5, 0),
        rock: new T.DodecahedronGeometry(1, 0),
        mound: new T.SphereGeometry(1, 8, 5, 0, TAU, 0, Math.PI / 2),
        debris: new T.BoxGeometry(1, 1, 1)
      };
      const SWAY = { blade: 1.0, canopy: 0.35, cone: 0.25, trunk: 0.15, rock: 0, mound: 0, debris: 0 };
      const ROUGH = { blade: 0.85, canopy: 0.8, cone: 0.8, trunk: 0.85, rock: 0.9, mound: 0.55, debris: 0.7 };
      const SHADOW = { blade: false, canopy: true, cone: true, trunk: true, rock: true, mound: false, debris: true };
      this.mesh = {}; this.inst = {};
      Object.keys(SLOTS).forEach(k => {
        const mat = new T.MeshStandardMaterial({ roughness: ROUGH[k], metalness: 0 });
        if (k === 'blade') { mat.vertexColors = true; mat.side = T.DoubleSide; }
        if (SWAY[k] > 0) {
          const amp = SWAY[k].toFixed(2);
          mat.onBeforeCompile = sh => {
            sh.uniforms.uTime = this.uniforms.uTime; sh.uniforms.uWind = this.uniforms.uWind;
            sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWind;')
              .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  float tph = instanceMatrix[3].x * 2.1 + instanceMatrix[3].z * 1.7;
  float tsw = (sin(uTime * 1.9 + tph) + 0.45 * sin(uTime * 4.3 + tph * 1.3)) * uWind * ${amp};
  float tyy = max(position.y, 0.0) * max(position.y, 0.0);
  transformed.x += tsw * tyy / max(length(instanceMatrix[0].xyz), 1e-4);
  transformed.z += 0.5 * tsw * tyy / max(length(instanceMatrix[2].xyz), 1e-4);
#endif`);
          };
          mat.customProgramCacheKey = () => 'veg-sway-' + amp;
        }
        const im = new T.InstancedMesh(G[k], mat, 64 * SLOTS[k]);
        im.castShadow = SHADOW[k]; im.receiveShadow = true; im.frustumCulled = false; im.name = 'terrain-' + k;
        im.instanceMatrix.setUsage(T.DynamicDrawUsage);
        const white = new T.Color(1, 1, 1); for (let j = 0; j < im.count; j++) im.setColorAt(j, white);
        this.mesh[k] = im; this.inst[k] = new Array(im.count).fill(null);
        this.group.add(im);
      });
      // deterministic placement from each square's BASE terrain recipe
      const rng = root.Core.rng;
      for (let i = 0; i < 64; i++) {
        const t = Reg.get(this.baseIds[i]), v = t.veg, R = rng(i * 97 + 13);
        const put = (k, j, d) => { if (j < SLOTS[k]) this.inst[k][i * SLOTS[k] + j] = d; };
        const col = (h, jit) => { const c = new T.Color(h); c.offsetHSL(0, 0, (R() - 0.5) * (jit || 0.08)); return c; };
        if (v.blades) for (let j = 0; j < v.blades[0]; j++) {
          const h = v.blades[2] * (0.7 + R() * 0.6), w = 0.022 + R() * 0.012;
          put('blade', j, { x: (R() - 0.5) * 0.9, z: (R() - 0.5) * 0.9, y: 0, rx: (R() - 0.5) * 0.35, ry: R() * TAU, rz: (R() - 0.5) * 0.35, sx: w, sy: h, sz: w, color: col(v.blades[1]) });
        }
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]], start = Math.floor(R() * 4);
        let canopyN = 0, coneN = 0, trunkN = 0;
        if (v.trees) for (let j = 0; j < v.trees[0]; j++) {
          const [sx, sz] = corners[(start + j) % 4], x = sx * (0.39 + R() * 0.04), z = sz * (0.39 + R() * 0.04), s = v.trees[4] * (0.85 + R() * 0.3);
          const style = v.trees[1], leaf = col(v.trees[2], 0.1), bark = col(v.trees[3], 0.05);
          if (style === 'round' || style === 'palm') {
            const palm = style === 'palm', th = palm ? s * 1.7 : s * 0.9;
            put('trunk', trunkN++, { x, z, y: 0, rx: palm ? 0.15 * sz : 0, ry: R() * TAU, rz: palm ? -0.15 * sx : 0, sx: palm ? 0.012 : 0.018, sy: th, sz: palm ? 0.012 : 0.018, color: bark, tree: true });
            put('canopy', canopyN++, { x: x - (palm ? 0.15 * sx * th * 0.9 : 0), z: z - (palm ? 0.15 * sz * th * 0.9 : 0), y: th + s * (palm ? 0.05 : 0.35), rx: 0, ry: R() * TAU, rz: 0, sx: s * (palm ? 0.6 : 0.55), sy: s * (palm ? 0.14 : 0.45), sz: s * (palm ? 0.6 : 0.55), color: leaf, tree: true });
          } else if (style === 'cone') {
            put('trunk', trunkN++, { x, z, y: 0, rx: 0, ry: 0, rz: 0, sx: 0.016, sy: s * 0.35, sz: 0.016, color: bark, tree: true });
            put('cone', coneN++, { x, z, y: s * 0.25, rx: 0, ry: R() * TAU, rz: 0, sx: s * 0.38, sy: s * 1.25, sz: s * 0.38, color: leaf, tree: true });
          } else if (style === 'bamboo') {
            for (let b = 0; b < 2; b++) put('trunk', trunkN++, { x: x + (b ? 0.025 : -0.02) * sx, z: z + (b ? -0.02 : 0.025) * sz, y: 0, rx: (R() - 0.5) * 0.12, ry: 0, rz: (R() - 0.5) * 0.12, sx: 0.01, sy: s * (0.9 + R() * 0.35), sz: 0.01, color: leaf, tree: true });
          }
        }
        const edge = () => { const along = (R() - 0.5) * 0.85, off = (R() > 0.5 ? 1 : -1) * (0.38 + R() * 0.08); return R() > 0.5 ? [along, off] : [off, along]; };
        if (v.rocks) for (let j = 0; j < v.rocks[0]; j++) { const [x, z] = edge(), s = v.rocks[2] * (0.6 + R() * 0.8); put('rock', j, { x, z, y: 0, rx: R() * 3, ry: R() * TAU, rz: R() * 3, sx: s, sy: s * 0.6, sz: s, color: col(v.rocks[1]) }); }
        if (v.mounds) for (let j = 0; j < v.mounds[0]; j++) { const [x, z] = edge(), s = v.mounds[2] * (0.7 + R() * 0.6); put('mound', j, { x, z, y: 0, rx: 0, ry: R() * TAU, rz: 0, sx: s * 1.3, sy: s * 0.6, sz: s * 1.3, color: col(v.mounds[1], 0.03) }); }
        for (let j = 0; j < SLOTS.debris; j++) {                      // dormant battle debris (shown with damage)
          // scattered in the border band outside the pedestal so the scars stay visible under the victor
          const a = R() * TAU, r = 0.43 + R() * 0.1, cl = v => Math.max(-0.46, Math.min(0.46, v));
          put('debris', j, { x: cl(Math.cos(a) * r), z: cl(Math.sin(a) * r), y: 0.008, rx: (R() - 0.5) * 0.6, ry: R() * TAU, rz: (R() - 0.5) * 0.6, sx: 0.1 + R() * 0.1, sy: 0.02, sz: 0.022, color: new T.Color(j % 3 === 0 ? 0xb8bec6 : j % 3 === 1 ? 0x2a1c10 : 0x6a4a2a) });   // broken spears, shield shards, splintered wood
        }
      }
      // every prop stands on the relief (trees and rocks sink in a little so slopes never show a gap underneath)
      Object.keys(SLOTS).forEach(k => this.inst[k].forEach((d, idx) => {
        if (!d) return; const c = center(Math.floor(idx / SLOTS[k]));
        d.g = this.heightAt(c.x + d.x, c.z + d.z) - (d.tree || k === 'rock' || k === 'mound' ? 0.012 : 0);
      }));
      this.dummy = new T.Object3D(); this.char = new T.Color(0x1a120c); this.tmpC = new T.Color();
      this.zero = new T.Matrix4().makeScale(0, 0, 0);
      Object.keys(SLOTS).forEach(k => { const im = this.mesh[k]; for (let j = 0; j < im.count; j++) { const d = this.inst[k][j]; if (d) im.setColorAt(j, d.color); else im.setMatrixAt(j, this.zero); } });
      this.dirtyMesh = new Set(Object.keys(SLOTS));
    }

    // recompute instance transforms of ONE square from its base layout + active state
    refreshSquare(i) {
      this.refreshCount++;
      const s = this.trans.sq[i], c = center(i);
      const b = s.cur ? s.blend : 0, prof = s.cur ? Compat.profile(s.cur.type, s.base) : null;
      const trail = s.trail.amt, dmg = this.dmgShow[i], D = this.dummy;
      Object.keys(SLOTS).forEach(k => {
        const im = this.mesh[k], n = SLOTS[k];
        for (let j = 0; j < n; j++) {
          const idx = i * n + j, d = this.inst[k][idx];
          if (!d) continue;
          let sx = d.sx, sy = d.sy, sz = d.sz, rx = d.rx, rz = d.rz, y = d.y;
          const dist = Math.hypot(d.x, d.z) || 1e-4;
          if (k === 'blade') {
            const f = Math.min(1, b * (prof ? prof.flatten : 0) * sstep(0.58, 0.18, dist) + trail * 0.45 + dmg * 0.6);
            const g = b * (prof ? prof.grow : 0) * sstep(0.3, 0.45, dist);
            sy *= (1 - 0.8 * f) * (1 + 0.6 * g); sx *= 1 + 0.3 * g;
            rx += f * 1.2 * (d.z / dist); rz -= f * 1.2 * (d.x / dist);         // pressed outward, away from the occupant
          } else if (d.tree) {
            const g = 1 + 0.5 * b * (prof ? prof.grow : 0);                     // the forest thickens round a Gaja
            const burn = 1 - 0.25 * dmg;
            sx *= g * burn; sy *= g * burn; sz *= g * burn; y *= g * burn;
          } else if (k === 'mound') {
            sy *= 1 - 0.5 * b * (prof ? Math.min(1, prof.snow + prof.weight * 0.3) : 0);
          } else if (k === 'debris') {
            const vis = Math.max(0, Math.min(1, (dmg - (j / n) * 0.8) * 3));
            sx *= vis; sy *= vis; sz *= vis;
          }
          D.position.set(c.x + d.x, y + 0.003 + d.g, c.z + d.z); D.rotation.set(rx, d.ry, rz); D.scale.set(sx, sy, sz); D.updateMatrix();
          im.setMatrixAt(idx, D.matrix);
          if (k === 'blade' || k === 'canopy' || k === 'cone') { this.tmpC.copy(d.color).lerp(this.char, dmg * 0.7); im.setColorAt(idx, this.tmpC); }
        }
        this.dirtyMesh.add(k);
      });
    }

    // write one square's texels
    upload(i) {
      this.uploadCount++;
      const s = this.trans.sq[i], o = i * 4;
      const st = this.tState.image.data, ax = this.tAux.image.data, tr = this.tTrail.image.data;
      const prof = s.cur ? Compat.profile(s.cur.type, s.base) : null;
      st[o] = s.base; st[o + 1] = s.cur ? TYPE_INDEX[s.cur.type] : 0; st[o + 2] = Math.round(s.blend * 255); st[o + 3] = Math.round(this.dmgShow[i] * 255);
      const enc = a => Math.round((((a % TAU) + TAU) % TAU) / TAU * 255) % 256;
      ax[o] = s.cur ? enc(s.cur.dir) : 0; ax[o + 1] = s.cur && s.cur.side === 'black' ? 255 : 0; ax[o + 2] = prof ? Math.round(prof.visual * 255) : 0; ax[o + 3] = prof && prof.royal ? 255 : 0;
      tr[o] = s.trail.type ? TYPE_INDEX[s.trail.type] : 0; tr[o + 1] = enc(s.trail.dir); tr[o + 2] = Math.round(s.trail.amt * 255); tr[o + 3] = 0;
      this.texDirty = true;
    }
    flush() {
      if (this.texDirty) { this.tState.needsUpdate = this.tAux.needsUpdate = this.tTrail.needsUpdate = true; this.texDirty = false; }
      this.dirtyMesh.forEach(k => { const im = this.mesh[k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; });
      this.dirtyMesh.clear();
    }

    // ---------------------------------------------------------------- synchronisation with the engine
    occupancy(board) { const o = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const p = board[r][c]; o.push(p ? { type: p.type, side: p.color } : null); } return o; }
    sync(board, mode) {
      const occ = this.occupancy(board);
      for (let i = 0; i < 64; i++) {
        const s = this.trans.sq[i], o = occ[i];
        if (!o) { if (s.target || mode === 'instant') this.trans.setTarget(i, null, mode); continue; }
        const keep = root.TerrainTransformation.same(s.target, o) ? s.target.dir : root.TerrainTransformation.same(s.cur, o) ? s.cur.dir : facing(o.side);
        if (mode === 'instant' || !root.TerrainTransformation.same(s.target, o)) this.trans.setTarget(i, { type: o.type, side: o.side, dir: keep }, mode);
      }
      if (mode === 'instant') for (let i = 0; i < 64; i++) { this.upload(i); this.refreshSquare(i); }
    }
    reset(board) {
      this.trans.clearWatches(); this.trans.clearTrails(); this.damage.reset(); this.dmgShow.fill(0); this.fx.clear();
      this.sync(board, 'instant'); this.flush();
    }
    beginMove() { this.trans.clearWatches(); this.damage.beginMove(); }
    endMove(board) { this.trans.clearWatches(); this.sync(board, 'normal'); }
    undo(board) { this.trans.clearWatches(); this.trans.clearTrails(); this.damage.undo(); this.sync(board, 'fast'); }
    verify(board) { return this.trans.verify(this.occupancy(board), Reg.GRID.flat()); }

    // ---------------------------------------------------------------- hooks used by GameManager
    watchMove(rig, from, to) {
      const f = from[0] * 8 + from[1], t = to[0] * 8 + to[1], a = center(f), b = center(t);
      const heading = Math.atan2(b.x - a.x, b.z - a.z);
      const occ = { type: rig.type, side: rig.side, dir: heading };
      this.trans.addMoveWatch({
        getPos: () => rig.root.position, from: f, to: t, occ, heading,
        onDepart: i => this.burstAt(i, rig.type, 0.5),
        onArrive: i => { this.burstAt(i, rig.type, 1.0); if (rig.type === 'king' || rig.type === 'queen') { const c = center(i); this.fx.royal(c.x, c.z, rig.side); } }
      });
    }
    watchDefeat(rig, sq, attackerType) {
      const i = sq[0] * 8 + sq[1];
      this.trans.addRemovalWatch({
        sq: i, isGone: () => !rig.root.visible || !rig.root.parent || rig.root.scale.x < 0.35,
        onGone: () => { this.damage.addCapture(i, attackerType); this.burstAt(i, 'bishop', 1.2); const c = center(i); this.fx.burst('debris', c.x, c.z, 1.0, Reg.get(this.baseIds[i])); }
      });
    }
    setOccupant(sq, type, side) {             // promotion: the pawn's adaptation gives way to the new piece's
      const i = sq[0] * 8 + sq[1], s = this.trans.sq[i];
      this.trans.setTarget(i, { type, side, dir: s.target ? s.target.dir : facing(side) }, 'normal');
    }
    burstAt(i, type, s) { const c = center(i), base = this.baseIds[i], p = Compat.profile(type, base); this.fx.burst(p.effect, c.x, c.z, s * (0.6 + p.weight * 0.8), Reg.get(base)); }
    footfall(rig, x, z, scale) {
      const i = sqAt(x, z); if (i < 0) return;
      const base = this.baseIds[i], p = Compat.profile(rig.type, base);
      this.fx.burst(p.effect, x, z, 0.3 + (scale || 0.5) * 0.4 + p.weight * 0.3, Reg.get(base));
    }
    impact(x, z, power) { const i = sqAt(x, z); if (i < 0) return; const base = this.baseIds[i], p = Compat.profile('bishop', base); this.fx.burst(p.effect, x, z, 0.8 + power * 0.15, Reg.get(base)); }

    // UI description of a square (both layers)
    describe(r, c) {
      const i = r * 8 + c, s = this.trans.sq[i], t = Reg.get(s.base);
      const out = { square: FILES[c] + (8 - r), terrain: t.name, region: t.region, desc: t.desc, elevation: t.elev, damage: this.damage.value[i], active: null };
      const occ = s.target || s.cur;
      if (occ) { const p = Compat.profile(occ.type, s.base); out.active = { piece: NAMES[occ.type], side: occ.side, note: p.note, footing: p.footing }; }
      return out;
    }

    // ---------------------------------------------------------------- per frame
    update(dt, t, camera, vh) {
      this.uniforms.uTime.value = t;
      this.uniforms.uWind.value = 0.03 + 0.02 * Math.sin(t * 0.31) + 0.01 * Math.sin(t * 1.7);
      this.fx.wind = 0.1 + this.uniforms.uWind.value * 3;
      const dirty = new Set(this.trans.step(dt));
      for (let i = 0; i < 64; i++) {
        const target = this.damage.value[i], d = target - this.dmgShow[i];
        if (Math.abs(d) > 0.002) { this.dmgShow[i] = Math.abs(d) < 0.01 ? target : this.dmgShow[i] + d * Math.min(1, dt * 2.5); dirty.add(i); }
      }
      dirty.forEach(i => { this.upload(i); this.refreshSquare(i); });
      this.flush();
      this.fx.ambient(dt, this);
      if (camera) this.fx.update(dt, camera, vh);
    }
  }

  TerrainManager.SLOTS = SLOTS; TerrainManager.sqAt = sqAt; TerrainManager.center = center;
  root.TerrainManager = TerrainManager;
})(typeof window !== 'undefined' ? window : globalThis);
