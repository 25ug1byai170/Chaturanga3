// ===== CharacterRegistry: chess piece -> character =====
// status: 'review'  new high-detail character awaiting approval (used in game and in the Inspector)
//         'approved' signed off
//         'legacy'  original low-poly model in PieceFactory (to be replaced one by one)
// asset:  optional path to an authored GLB (see docs/CHARACTER_WORKFLOW.md); not used yet.
(function (root) {
  'use strict';
  const DEF = {
    king:   { id: 'maharaja',  name: 'Maharaja',  role: 'King',   status: 'approved', module: 'Maharaja', asset: null },
    queen:  { id: 'maharani',  name: 'Maharani',  role: 'Queen',  status: 'approved', module: 'Maharani', asset: null },
    rook:   { id: 'ratha',     name: 'Ratha',     role: 'Rook',   status: 'approved', module: 'Ratha', asset: null },
    bishop: { id: 'gaja',      name: 'Gaja',      role: 'Bishop', status: 'approved', module: 'Gaja', asset: null },
    knight: { id: 'ashwarohi', name: 'Ashwarohi', role: 'Knight', status: 'approved', module: 'Ashwarohi', asset: null },
    pawn:   { id: 'padati',    name: 'Padati',    role: 'Pawn',   status: 'approved', module: 'Padati', asset: null }
  };
  const CharacterRegistry = {
    DEF,
    types: Object.keys(DEF),
    get: type => DEF[type],
    // returns { group, solve, ownsBody, height } or null when the piece still uses its legacy model
    build(type, side) {
      const d = DEF[type], C = root.Characters || {};
      if (!d || !d.module || !C[d.module]) return null;
      return C[d.module].build(side);
    }
  };
  root.CharacterRegistry = CharacterRegistry;
})(window);
