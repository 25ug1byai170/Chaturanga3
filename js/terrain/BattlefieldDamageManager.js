// ===== BattlefieldDamageManager: temporary scars left by combat =====
// A capture scorches and churns its square. The scar fades over the following moves and is never part of the
// base terrain. A snapshot is taken before every move so Undo restores the exact previous battlefield.
(function (root) {
  'use strict';
  const POWER = { pawn: 0.5, knight: 0.8, bishop: 1.0, rook: 0.9, queen: 0.7, king: 0.8 };
  const DECAY_PER_MOVE = 0.8, CUTOFF = 0.06;

  class BattlefieldDamageManager {
    constructor(n) { this.value = new Float32Array(n || 64); this.stack = []; }
    // call once per committed move, before any capture of that move is recorded
    beginMove() {
      this.stack.push(Float32Array.from(this.value));
      for (let i = 0; i < this.value.length; i++) { const v = this.value[i] * DECAY_PER_MOVE; this.value[i] = v < CUTOFF ? 0 : v; }
    }
    addCapture(i, attackerType) { this.value[i] = Math.min(1, this.value[i] + 0.55 + 0.35 * (POWER[attackerType] || 0.6)); }
    undo() { if (this.stack.length) this.value.set(this.stack.pop()); }
    reset() { this.value.fill(0); this.stack.length = 0; }
  }

  BattlefieldDamageManager.POWER = POWER;
  if (typeof module !== 'undefined' && module.exports) module.exports = BattlefieldDamageManager;
  root.BattlefieldDamageManager = BattlefieldDamageManager;
})(typeof window !== 'undefined' ? window : globalThis);
