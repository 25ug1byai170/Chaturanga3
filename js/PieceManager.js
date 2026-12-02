// ===== PieceManager: owns the 3D piece rigs and which rig stands on which square =====
// The visual board mirrors ChessEngine.getBoard(). After every animation GameManager calls
// verify()/rebuild(), so even if an animation throws the visible board always equals the true position.
(function (root) {
  'use strict';
  const T = root.THREE;

  class PieceManager {
    constructor(scene, board) {
      this.scene = scene; this.board = board; this.group = new T.Group(); scene.add(this.group);
      this.rigs = new Map();       // "r,c" -> Rig
      this.captured = [];
    }
    key(r, c) { return r + ',' + c; }
    rigAt(r, c) { return this.rigs.get(this.key(r, c)) || null; }

    place(type, side, r, c) {
      const rig = root.PieceFactory.create(type, side);
      const p = this.board.squareCenter(r, c);
      rig.root.position.set(p.x, 0, p.z); rig.setSquare(r, c);
      this.group.add(rig.root); this.rigs.set(this.key(r, c), rig); return rig;
    }
    detach(r, c) { const k = this.key(r, c), rig = this.rigs.get(k); this.rigs.delete(k); return rig || null; }
    attach(rig, r, c) { rig.setSquare(r, c); this.rigs.set(this.key(r, c), rig); }
    remove(rig) { if (!rig) return; this.group.remove(rig.root); this.rigs.forEach((v, k) => { if (v === rig) this.rigs.delete(k); }); }

    clear() { this.rigs.forEach(r => this.group.remove(r.root)); this.rigs.clear(); }
    rebuild(b) {
      this.clear();
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const p = b[r][c]; if (p) this.place(p.type, p.color, r, c); }
    }
    // true if every square holds exactly the rig the engine says it should, standing on its square centre
    verify(b) {
      let n = 0;
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const p = b[r][c], rig = this.rigAt(r, c);
        if (!p && !rig) continue;
        if (!p || !rig || rig.type !== p.type || rig.side !== p.color || !rig.root.visible) return false;
        const w = this.board.squareCenter(r, c);
        if (Math.abs(rig.root.position.x - w.x) > 0.02 || Math.abs(rig.root.position.z - w.z) > 0.02 || rig.root.scale.x < 0.99) return false;
        n++;
      }
      return n === this.rigs.size;
    }
    // restore every rig to a clean idle pose on its square
    settle() { this.rigs.forEach(r => { r.reset(); const w = this.board.squareCenter(r.sq[0], r.sq[1]); r.root.position.set(w.x, 0, w.z); r.root.rotation.set(0, r.baseYaw, 0); r.root.scale.set(1, 1, 1); r.root.visible = true; }); }

    // update every rig in the scene, including ones detached from a square while they animate
    update(dt, t) { const ch = this.group.children; for (let i = 0; i < ch.length; i++) { const r = ch[i].userData.rig; if (r) r.update(dt, t); } }

    // pick a rig by screen ray (uses invisible hitboxes)
    pick(ray) {
      const boxes = []; this.rigs.forEach(r => boxes.push(r.hitbox));
      const hit = ray.intersectObjects(boxes, false)[0];
      return hit ? hit.object.userData.rig : null;
    }
  }
  root.PieceManager = PieceManager;
})(window);
