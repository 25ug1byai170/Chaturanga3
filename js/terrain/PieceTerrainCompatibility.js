// ===== PieceTerrainCompatibility: how each chess piece interacts with each terrain =====
// Pure, deterministic and purely visual: the profile drives imprints, particles, vegetation response and the
// tooltip text. It never influences which moves are legal (that is chess.js alone).
(function (root) {
  'use strict';
  const Reg = root.TerrainRegistry;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // weight: ground pressure. contact: feet | hooves | pads | wheels. speed: travel pace. royal: ceremonial treatment
  const PIECES = {
    pawn: { name: 'Padati', weight: 0.25, contact: 'feet', speed: 0.35, royal: false },
    knight: { name: 'Ashwarohi', weight: 0.55, contact: 'hooves', speed: 1.0, royal: false },
    bishop: { name: 'Gaja', weight: 1.0, contact: 'pads', speed: 0.3, royal: false },
    rook: { name: 'Ratha', weight: 0.75, contact: 'wheels', speed: 0.85, royal: false },
    queen: { name: 'Maharani', weight: 0.3, contact: 'feet', speed: 0.4, royal: true },
    king: { name: 'Maharaja', weight: 0.35, contact: 'feet', speed: 0.3, royal: true }
  };
  const TYPE_INDEX = { pawn: 1, knight: 2, bishop: 3, rook: 4, queen: 5, king: 6 };

  const NOTES = {
    feet: { splash: 'Wades through the shallows', mud: 'Footprints sink into the mud', snow: 'Steps compress the snow', ice: 'Careful steps on slippery ice',
      debris: 'Sandals scuff the rock', leaves: 'Treads softly on leaf litter', salt: 'Footprints crack the salt crust', dust: 'Footprints in the dust', grass: 'Flattens the grass underfoot' },
    hooves: { splash: 'Hooves throw up spray', mud: 'Hooves churn the mud, footing is poor', snow: 'Hooves kick up powder snow', ice: 'Hooves skid on the ice',
      debris: 'Iron-shod hooves ring on stone', leaves: 'Hoofbeats muffled by leaves', salt: 'Hooves beat a white trail', dust: 'A gallop raises clouds of dust', grass: 'A gallop parts the grass' },
    pads: { splash: 'The elephant wades, sending out waves', mud: 'Huge feet sink deep into the mire', snow: 'Deep round prints in the snow', ice: 'Heavy, cautious steps on ice',
      debris: 'A heavy tread grinds the rock', leaves: 'The forest closes in around the Gaja', salt: 'Great prints crush the salt', dust: 'A heavy tread stamps the earth', grass: 'Tramples a wide clearing' },
    wheels: { splash: 'Wheels plough through the water', mud: 'Wheels rut deep in the mud', snow: 'Wheels cut twin furrows in the snow', ice: 'Wheels slide on the ice',
      debris: 'Wheels jolt over the rock', leaves: 'Wheels crush the undergrowth', salt: 'Wheels score the salt flat', dust: 'Wheel tracks and trailing dust', grass: 'Wheels press twin tracks through the grass' }
  };

  const cache = new Map();
  function profile(type, terrainId) {
    const key = type + ':' + terrainId;
    if (cache.has(key)) return cache.get(key);
    const t = Reg.get(terrainId), p = PIECES[type];
    if (!t || !p) return null;
    const k = t.kind;
    const water = k === 'water' ? 1 : 0, ice = k === 'ice' ? 1 : 0, marsh = k === 'marsh' ? 1 : 0;
    const vegetated = !!(t.veg.blades || t.veg.trees);
    const imprint = clamp(t.soft * (0.35 + p.weight * 0.9), 0, 1) * (water ? 0.25 : 1);
    const dust = clamp((1 - t.wet) * (1 - t.cold) * t.open * (0.3 + p.speed * 0.7), 0, 1);
    const splash = water * (0.4 + p.weight * 0.6);
    const mud = marsh ? 0.6 + p.weight * 0.4 : (t.wet > 0.6 && t.soft > 0.45 ? 0.35 + p.weight * 0.3 : 0);
    const snow = k === 'snow' ? 0.5 + p.weight * 0.5 : 0;
    const slipBy = { feet: [0.35, 0.3, 0.2], hooves: [0.8, 0.6, 0.4], pads: [0.5, 0.2, 0.1], wheels: [0.75, 0.65, 0.45] }[p.contact];
    let slip = ice * slipBy[0] + marsh * slipBy[1] + water * slipBy[2];
    if (p.contact === 'wheels' && k === 'rock') slip += 0.3;          // chariot jolts over rock
    if (p.contact === 'wheels' && k === 'forest') slip += 0.2;
    if (k === 'snow') slip += p.contact === 'feet' ? 0.15 : 0.3;
    const footing = clamp(1 - slip * 0.85, 0.15, 1);
    const flatten = vegetated ? { feet: 0.55, hooves: 0.8, pads: 1.0, wheels: 0.9 }[p.contact] : 0;
    const grow = type === 'bishop' && (k === 'forest' || k === 'grass' || k === 'marsh') ? 1 : 0;
    let effect;
    if (splash > 0) effect = 'splash';
    else if (mud > 0) effect = 'mud';
    else if (snow > 0) effect = 'snow';
    else if (ice) effect = 'ice';
    else if (k === 'rock') effect = 'debris';
    else if (k === 'forest') effect = 'leaves';
    else if (k === 'salt') effect = 'salt';
    else if (dust > 0.35) effect = 'dust';
    else effect = 'grass';
    const visual = clamp(Math.max(imprint, mud * 0.9, snow, k === 'rock' || ice ? 0.45 : 0, 0.3), 0, 1);
    const out = {
      type, terrain: t.key, imprint, dust, splash, mud, snow, slip: clamp(slip, 0, 1), footing, flatten, grow,
      effect, royal: p.royal, weight: p.weight, contact: p.contact, visual,
      note: NOTES[p.contact][effect] + (p.royal ? '; a royal rangoli is laid in honour' : '')
    };
    cache.set(key, out);
    return out;
  }

  const PieceTerrainCompatibility = { PIECES, TYPE_INDEX, profile };
  if (typeof module !== 'undefined' && module.exports) module.exports = PieceTerrainCompatibility;
  root.PieceTerrainCompatibility = PieceTerrainCompatibility;
})(typeof window !== 'undefined' ? window : globalThis);
