// ===== TerrainRegistry: the 14 base terrains of the subcontinent and the board's geography =====
// Pure data. Each square's BASE terrain is fixed for the whole game; the ACTIVE layer (piece adaptation)
// is held separately by TerrainTransformation and never writes back here.
(function (root) {
  'use strict';

  // shader pattern families (several terrains share one family with different colours / properties)
  const KIND = { sand: 0, salt: 1, field: 2, grass: 3, forest: 4, marsh: 5, water: 6, rock: 7, snow: 8, ice: 9, soil: 10 };

  // soft: how deeply things sink in. wet: moisture. cold: snow/ice. open: room to gallop. elev: relief (0..1).
  // veg: decoration recipe (instanced): blades [n, colour, height], trees [n, style, canopy, trunk, size],
  //      rocks [n, colour, size], mounds [n, colour, size]
  // ambient: environmental particles over the square
  const TYPES = [
    { key: 'thar', name: 'Thar Desert', region: 'Rajputana', kind: 'sand', c1: '#e8c088', c2: '#c48f58', rough: 0.95, wet: 0.0, soft: 0.85, cold: 0, open: 1.0, elev: 0.15,
      veg: { blades: [2, '#b89a5c', 0.06], rocks: [1, '#a5774e', 0.04] }, ambient: 'heat', desc: 'Wind-rippled dunes of soft sand' },
    { key: 'rann', name: 'Rann of Kutch', region: 'Kutch', kind: 'salt', c1: '#f4f1e8', c2: '#c9bfac', rough: 0.7, wet: 0.15, soft: 0.35, cold: 0, open: 1.0, elev: 0.05,
      veg: { rocks: [2, '#ece8dc', 0.035] }, ambient: 'glint', desc: 'Cracked white salt flats' },
    { key: 'gangetic', name: 'Gangetic Plains', region: 'Madhyadesha', kind: 'field', c1: '#c9b25a', c2: '#7f8a3a', rough: 0.9, wet: 0.35, soft: 0.6, cold: 0, open: 0.9, elev: 0.1,
      veg: { blades: [8, '#c8b04e', 0.085] }, ambient: 'motes', desc: 'Fertile alluvial wheat fields' },
    { key: 'terai', name: 'Terai Grassland', region: 'Himalayan foothills', kind: 'grass', c1: '#8fae4a', c2: '#4f7a2c', rough: 0.9, wet: 0.45, soft: 0.55, cold: 0.1, open: 0.6, elev: 0.2,
      veg: { blades: [10, '#86a840', 0.14] }, ambient: 'motes', desc: 'Tall elephant grass' },
    { key: 'ghats', name: 'Western Ghats Rainforest', region: 'Sahyadri', kind: 'forest', c1: '#4a7a30', c2: '#22401a', rough: 0.9, wet: 0.7, soft: 0.5, cold: 0.05, open: 0.2, elev: 0.45,
      veg: { blades: [4, '#3f7a2a', 0.07], trees: [2, 'round', '#2f6a26', '#4a3220', 0.13] }, ambient: 'fireflies', desc: 'Dense monsoon forest floor' },
    { key: 'sundarbans', name: 'Sundarbans Mangrove', region: 'Gangetic delta', kind: 'marsh', c1: '#5e5c3a', c2: '#34484a', rough: 0.6, wet: 0.95, soft: 0.95, cold: 0, open: 0.4, elev: 0.0,
      veg: { blades: [6, '#6b7a3a', 0.12], trees: [1, 'round', '#3d5a2a', '#3a2a1a', 0.1] }, ambient: 'mist', desc: 'Tidal mud and mangrove pools' },
    { key: 'ganga', name: 'Ganga Shallows', region: 'Sacred river', kind: 'water', c1: '#5a96a6', c2: '#24566c', rough: 0.08, wet: 1.0, soft: 0.7, cold: 0.1, open: 1.0, elev: 0.0,
      veg: { blades: [2, '#6a8a4a', 0.09], rocks: [1, '#7a7a70', 0.035] }, ambient: 'mist', desc: 'Shallow fords of a sacred river' },
    { key: 'deccan', name: 'Deccan Basalt', region: 'Deccan plateau', kind: 'rock', c1: '#6e645c', c2: '#3e3834', rough: 0.85, wet: 0.1, soft: 0.05, cold: 0, open: 0.8, elev: 0.5,
      veg: { rocks: [3, '#4a4440', 0.05], blades: [2, '#8a8a4a', 0.05] }, ambient: 'dust', desc: 'Hard volcanic basalt plateau' },
    { key: 'himalaya', name: 'Himalayan Snowfield', region: 'Himavat', kind: 'snow', c1: '#f6f8fc', c2: '#c4d2e4', rough: 0.6, wet: 0.3, soft: 0.75, cold: 1, open: 0.8, elev: 0.9,
      veg: { mounds: [2, '#ffffff', 0.07], trees: [1, 'cone', '#2a4a3a', '#3a2a1a', 0.12] }, ambient: 'snow', desc: 'Deep powder snow' },
    { key: 'glacier', name: 'Glacier Ice', region: 'High Himalaya', kind: 'ice', c1: '#d4ebf6', c2: '#7aaccb', rough: 0.06, wet: 0.2, soft: 0.05, cold: 1, open: 0.9, elev: 0.95,
      veg: { rocks: [2, '#b8dcec', 0.045], mounds: [1, '#eef6fb', 0.05] }, ambient: 'snow', desc: 'Smooth blue glacier ice' },
    { key: 'malabar', name: 'Malabar Coast', region: 'Kerala shore', kind: 'sand', c1: '#f0dcae', c2: '#d2ae78', rough: 0.85, wet: 0.5, soft: 0.7, cold: 0, open: 0.9, elev: 0.0,
      veg: { trees: [1, 'palm', '#3a7a30', '#6a4a2a', 0.12], blades: [2, '#8aa050', 0.06] }, ambient: 'motes', desc: 'Damp golden beach sand' },
    { key: 'laterite', name: 'Laterite Highlands', region: 'Kalinga', kind: 'soil', c1: '#b65c3c', c2: '#7a3422', rough: 0.95, wet: 0.3, soft: 0.45, cold: 0, open: 0.8, elev: 0.3,
      veg: { blades: [3, '#9a8a4a', 0.06], rocks: [2, '#8a4028', 0.04] }, ambient: 'dust', desc: 'Iron-red laterite earth' },
    { key: 'aravalli', name: 'Aravalli Hills', region: 'Mewar', kind: 'rock', c1: '#ae8f70', c2: '#6e5640', rough: 0.9, wet: 0.1, soft: 0.15, cold: 0, open: 0.6, elev: 0.6,
      veg: { rocks: [3, '#8a6e52', 0.05], trees: [1, 'round', '#5a6a30', '#4a3220', 0.07] }, ambient: 'dust', desc: 'Weathered rocky ridges' },
    { key: 'vindhya', name: 'Vindhya Bamboo Forest', region: 'Central India', kind: 'forest', c1: '#76863a', c2: '#3a4a1e', rough: 0.9, wet: 0.45, soft: 0.45, cold: 0, open: 0.3, elev: 0.35,
      veg: { trees: [2, 'bamboo', '#7a9a3a', '#8aa040', 0.2], blades: [4, '#6a8a30', 0.07] }, ambient: 'fireflies', desc: 'Bamboo groves and leaf litter' }
  ];
  TYPES.forEach((t, i) => { t.id = i; t.kindIndex = KIND[t.kind]; });

  // Board geography: north (rank 8) is the Himalaya, the Ganga flows south-east to the Sundarbans delta,
  // the Thar and Rann lie west, the Deccan, Ghats and Malabar coast south.
  const CODE = { I: 'glacier', S: 'himalaya', R: 'aravalli', T: 'terai', G: 'gangetic', W: 'ganga', D: 'thar', K: 'rann',
    M: 'sundarbans', C: 'deccan', L: 'laterite', F: 'ghats', X: 'malabar', B: 'vindhya' };
  const MAP = [            // row 0 = rank 8 ... row 7 = rank 1; columns a..h
    'I S S I S S I S',
    'S R S T T S R S',
    'D R T G W G T T',
    'D D G G W G G B',
    'K D R W G G B M',
    'K R B W C L M M',
    'X F C C W L M W',
    'X F L C L W M X'
  ];
  const byKey = {}; TYPES.forEach(t => { byKey[t.key] = t; });
  const GRID = MAP.map(row => row.split(' ').map(ch => byKey[CODE[ch]].id));

  const TerrainRegistry = {
    KIND, TYPES, GRID,
    count: TYPES.length,
    get: id => TYPES[id],
    byKey: k => byKey[k],
    baseAt: (r, c) => GRID[r][c]
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = TerrainRegistry;
  root.TerrainRegistry = TerrainRegistry;
})(typeof window !== 'undefined' ? window : globalThis);
