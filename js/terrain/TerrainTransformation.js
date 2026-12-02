// ===== TerrainTransformation: per-square two-layer state and smooth transitions =====
// For every square: `base` (immutable terrain id) and an ACTIVE layer { cur, blend, target }.
//   - target: the piece that should be shaping the square (or null)
//   - cur:    the piece adaptation currently drawn, faded in by `blend` (0..1)
// Changing identity always fades the old adaptation out to 0 before the new one fades in,
// so a defeated unit's adaptation can never linger under the victor.
// Watches tie transitions to the moving 3D rigs: departure starts when the rig leaves its square,
// arrival when it reaches the destination, removal when a defeated rig disappears.
(function (root) {
  'use strict';
  const same = (a, b) => !!(a && b && a.type === b.type && a.side === b.side);
  const DUR = { normal: { in: 0.9, out: 1.1 }, fast: { in: 0.3, out: 0.3 }, instant: { in: 0.001, out: 0.001 } };
  const TRAIL_LIFE = 8;   // seconds a passing track stays visible

  class TerrainTransformation {
    // baseIds[64]; sqAt(x,z) -> index | -1; center(i) -> {x,z}
    constructor(baseIds, sqAt, center) {
      this.sqAt = sqAt; this.center = center;
      this.sq = baseIds.map(b => ({ base: b, cur: null, target: null, blend: 0, inDur: DUR.normal.in, outDur: DUR.normal.out, trail: { type: null, dir: 0, amt: 0 } }));
      Object.freeze(this.baseIds = baseIds.slice());
      this.watches = [];
    }

    setTarget(i, occ, mode) {
      const s = this.sq[i], d = DUR[mode] || DUR.normal;
      s.target = occ ? { type: occ.type, side: occ.side, dir: occ.dir || 0 } : null;
      s.inDur = d.in; s.outDur = d.out;
      if (mode === 'instant') { s.cur = s.target ? Object.assign({}, s.target) : null; s.blend = s.target ? 1 : 0; }
    }
    setDir(i, dir) { const s = this.sq[i]; if (s.target) s.target.dir = dir; if (s.cur) s.cur.dir = dir; }
    clearTrails() { this.sq.forEach(s => { s.trail.type = null; s.trail.amt = 0; }); }

    // ----- watches -----
    // w: { getPos:()=>{x,y,z}, from, to, occ, heading, onDepart(i), onArrive(i) }
    addMoveWatch(w) { this.watches.push(Object.assign({ kind: 'move', departed: false, arrived: false }, w)); }
    // w: { sq, isGone:()=>bool, onGone(i) }
    addRemovalWatch(w) { this.watches.push(Object.assign({ kind: 'removal', done: false }, w)); }
    clearWatches() { this.watches.length = 0; }

    _runWatches() {
      for (const w of this.watches) {
        if (w.kind === 'removal') {
          if (!w.done && w.isGone()) { w.done = true; this.setTarget(w.sq, null, 'normal'); if (w.onGone) w.onGone(w.sq); }
          continue;
        }
        if (w.arrived) continue;
        const p = w.getPos();
        const fc = this.center(w.from), tc = this.center(w.to);
        if (!w.departed && Math.hypot(p.x - fc.x, p.z - fc.z) > 0.25) {
          w.departed = true;
          // only revert if this piece's adaptation is what the square shows (castling never clashes, but be safe)
          const s = this.sq[w.from]; if (!s.target || same(s.target, w.occ)) this.setTarget(w.from, null, 'normal');
          // the vacated square keeps the departing unit's tracks, fading while it returns to base terrain
          const ft = this.sq[w.from].trail; ft.type = w.occ.type; ft.dir = w.heading; ft.amt = 1;
          if (w.onDepart) w.onDepart(w.from);
        }
        // tracks on squares crossed in between (not while airborne, e.g. the Ashwarohi's leap)
        if (w.departed && (p.y || 0) < 0.12) {
          const i = this.sqAt(p.x, p.z);
          if (i >= 0 && i !== w.from && i !== w.to) { const tr = this.sq[i].trail; tr.type = w.occ.type; tr.dir = w.heading; tr.amt = 1; }
        }
        if (w.departed && Math.hypot(p.x - tc.x, p.z - tc.z) < 0.45) {
          w.arrived = true; this.setTarget(w.to, w.occ, 'normal');
          if (w.onArrive) w.onArrive(w.to);
        }
      }
    }

    // advance transitions; returns indices whose drawn state changed
    step(dt) {
      this._runWatches();
      const dirty = [];
      for (let i = 0; i < this.sq.length; i++) {
        const s = this.sq[i], T = s.target, b0 = s.blend, c0 = s.cur, a0 = s.trail.amt;
        if (!T) {
          if (s.blend > 0) s.blend = Math.max(0, s.blend - dt / s.outDur);
          if (s.blend === 0) s.cur = null;
        } else if (s.cur && !same(s.cur, T)) {             // identity change: fade out first
          s.blend = Math.max(0, s.blend - dt / (s.outDur * 0.6));
          if (s.blend === 0) s.cur = Object.assign({}, T);
        } else {
          if (!s.cur) s.cur = Object.assign({}, T);
          s.cur.dir = T.dir;
          if (s.blend < 1) s.blend = Math.min(1, s.blend + dt / s.inDur);
        }
        if (s.trail.amt > 0) { s.trail.amt = Math.max(0, s.trail.amt - dt / TRAIL_LIFE); if (s.trail.amt === 0) s.trail.type = null; }
        if (s.blend !== b0 || s.cur !== c0 || s.trail.amt !== a0) dirty.push(i);
      }
      return dirty;
    }

    // occ[i] = {type, side} | null. True if every square targets exactly its occupant and bases are intact.
    verify(occ, baseIds) {
      for (let i = 0; i < this.sq.length; i++) {
        const s = this.sq[i], o = occ[i];
        if (baseIds && s.base !== baseIds[i]) return false;
        if (s.base !== this.baseIds[i]) return false;
        if (!o && s.target) return false;
        if (o && !same(s.target, o)) return false;
      }
      return true;
    }
    settled() { return this.sq.every(s => (s.target ? same(s.cur, s.target) && s.blend === 1 : s.blend === 0 && !s.cur)); }
  }

  TerrainTransformation.same = same;
  if (typeof module !== 'undefined' && module.exports) module.exports = TerrainTransformation;
  root.TerrainTransformation = TerrainTransformation;
})(typeof window !== 'undefined' ? window : globalThis);
