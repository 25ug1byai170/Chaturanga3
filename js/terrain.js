// ===== TERRAIN SYSTEM =====
// Maps piece types to terrain environments.
// Controls both the 3D square transformation and the 2D battle backdrop.

const TERRAIN_DEFS = {
  pawn: {
    id: 'plains',
    name: 'Open Plains',
    icon: '🌾',
    desc: 'Foot soldiers clash on barren plains',
    skyTop:    '#1a1500',
    skyBot:    '#5c3d10',
    groundTop: '#8B6914',
    groundBot: '#5c3317',
    fogColor:  0x8B6914,
    squareColors: { light: 0xC8A84B, dark: 0x7A5C20 },
    ambientHex: '#3d2800',
    // Terrain decoration hints for 3D
    features: ['grass', 'dust'],
    particleColors: ['#C8A84B', '#8B6914', '#D4AF37'],
    sunColor: '#FF8C00',
    sunGlow: 'rgba(255,140,0,0.4)',
  },
  knight: {
    id: 'forest',
    name: 'Dark Forest',
    icon: '🌲',
    desc: 'Horse warriors charge through ancient woodland',
    skyTop:    '#0a1a0a',
    skyBot:    '#1a3a1a',
    groundTop: '#2d5a1b',
    groundBot: '#1a3010',
    fogColor:  0x1a3a1a,
    squareColors: { light: 0x4a7c35, dark: 0x2a4a1c },
    ambientHex: '#0a2a0a',
    features: ['trees', 'leaves'],
    particleColors: ['#4a7c35', '#2d5a1b', '#6aad45', '#c8f080'],
    sunColor: '#7FFF00',
    sunGlow: 'rgba(100,200,50,0.3)',
  },
  bishop: {
    id: 'savanna',
    name: 'African Savanna',
    icon: '🐘',
    desc: 'Elephant warriors thunder across sunlit savanna',
    skyTop:    '#1a0f00',
    skyBot:    '#8B4500',
    groundTop: '#c8882a',
    groundBot: '#7a5010',
    fogColor:  0xc87820,
    squareColors: { light: 0xE8A84B, dark: 0x9A6020 },
    ambientHex: '#5a3200',
    features: ['trees', 'dust', 'grass'],
    particleColors: ['#E8A84B', '#FF9933', '#D4AF37', '#FFC060'],
    sunColor: '#FF6600',
    sunGlow: 'rgba(255,100,0,0.6)',
  },
  rook: {
    id: 'fortress',
    name: 'Stone Fortress',
    icon: '🏰',
    desc: 'Armored guardians battle among ancient ramparts',
    skyTop:    '#0a0a1a',
    skyBot:    '#2a2a3a',
    groundTop: '#4a4a5a',
    groundBot: '#2a2a3a',
    fogColor:  0x2a2a3a,
    squareColors: { light: 0x888898, dark: 0x444455 },
    ambientHex: '#1a1a2a',
    features: ['walls', 'sparks'],
    particleColors: ['#888898', '#AAAACC', '#6666AA', '#ffffff'],
    sunColor: '#8888FF',
    sunGlow: 'rgba(100,100,255,0.4)',
  },
  queen: {
    id: 'volcanic',
    name: 'Volcanic Wasteland',
    icon: '🌋',
    desc: 'The elite warrior fights on a mythical volcanic plain',
    skyTop:    '#1a0000',
    skyBot:    '#5a1500',
    groundTop: '#8B1500',
    groundBot: '#3a0800',
    fogColor:  0x8B1500,
    squareColors: { light: 0xCC3300, dark: 0x661500 },
    ambientHex: '#3a0a00',
    features: ['lava', 'embers', 'sparks'],
    particleColors: ['#FF3300', '#FF6600', '#FF9900', '#FFCC00', '#FF0000'],
    sunColor: '#FF0000',
    sunGlow: 'rgba(255,0,0,0.6)',
  },
  king: {
    id: 'ruins',
    name: 'Ancient Ruins',
    icon: '🏛',
    desc: 'The royal warrior battles among crumbling ancient columns',
    skyTop:    '#000814',
    skyBot:    '#001a2e',
    groundTop: '#3a3a5a',
    groundBot: '#1a1a2a',
    fogColor:  0x101030,
    squareColors: { light: 0x6a6a9a, dark: 0x3a3a5a },
    ambientHex: '#0a0a1e',
    features: ['columns', 'sparks', 'mist'],
    particleColors: ['#6a6a9a', '#9a9aFF', '#D4AF37', '#8080FF', '#ffffff'],
    sunColor: '#8080FF',
    sunGlow: 'rgba(128,128,255,0.5)',
  }
};

// Determine dominant terrain from attacker, with secondary color accent from defender
function getTerrainForBattle(attackerType, defenderType) {
  const primary   = TERRAIN_DEFS[attackerType]   || TERRAIN_DEFS.pawn;
  const secondary = TERRAIN_DEFS[defenderType]   || TERRAIN_DEFS.pawn;
  return { primary, secondary };
}

// 3D terrain object builder — decorates a captured square with procedural geometry
class TerrainBuilder {
  constructor(THREE) {
    this.THREE = THREE;
    this.terrainGroups = {}; // key: "row_col" -> Group of terrain decor objects
  }

  // Place terrain decoration on a square after a capture
  placeTerrainOnSquare(scene, row, col, attackerType, defenderType, boardOffset, squareSize) {
    const T = this.THREE;
    const { primary } = getTerrainForBattle(attackerType, defenderType);
    const key = `${row}_${col}`;

    // Remove any existing terrain on this square
    this.removeTerrainFromSquare(scene, row, col);

    const group = new T.Group();
    const cx = boardOffset + col * squareSize + squareSize / 2;
    const cz = boardOffset + row * squareSize + squareSize / 2;
    group.position.set(cx, 0, cz);

    this._buildTerrain(T, group, primary);

    scene.add(group);
    this.terrainGroups[key] = group;
    return group;
  }

  removeTerrainFromSquare(scene, row, col) {
    const key = `${row}_${col}`;
    const existing = this.terrainGroups[key];
    if (existing) {
      scene.remove(existing);
      existing.traverse(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
          if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
          else child.material.dispose();
        }
      });
      delete this.terrainGroups[key];
    }
  }

  clearAll(scene) {
    Object.keys(this.terrainGroups).forEach(key => {
      const [row, col] = key.split('_').map(Number);
      this.removeTerrainFromSquare(scene, row, col);
    });
  }

  _buildTerrain(T, group, def) {
    const half = 0.46; // half square size minus margin
    switch (def.id) {
      case 'plains':  this._buildPlains(T, group, def, half); break;
      case 'forest':  this._buildForest(T, group, def, half); break;
      case 'savanna': this._buildSavanna(T, group, def, half); break;
      case 'fortress':this._buildFortress(T, group, def, half); break;
      case 'volcanic':this._buildVolcanic(T, group, def, half); break;
      case 'ruins':   this._buildRuins(T, group, def, half); break;
      default:        this._buildPlains(T, group, def, half);
    }
  }

  _mat(T, hex, rough = 0.8, metal = 0.1, emissiveHex = null, emissiveInt = 0) {
    const opts = { color: hex, roughness: rough, metalness: metal };
    if (emissiveHex !== null) { opts.emissive = emissiveHex; opts.emissiveIntensity = emissiveInt; }
    return new T.MeshStandardMaterial(opts);
  }

  _buildPlains(T, group, def, half) {
    // Cracked, dry earth — slightly elevated mound in the center
    const groundMat = this._mat(T, 0xA07828, 0.9, 0.0);
    const mound = new T.Mesh(new T.SphereGeometry(0.3, 8, 4), groundMat);
    mound.scale.y = 0.15;
    mound.position.y = 0.14;
    mound.receiveShadow = true;
    group.add(mound);

    // Grass tufts (3 small cylinders)
    const grassMat = this._mat(T, 0x7a9020, 0.9, 0.0);
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2;
      const r = 0.2 + Math.random() * 0.1;
      const tuft = new T.Mesh(new T.ConeGeometry(0.04, 0.18, 5), grassMat);
      tuft.position.set(Math.cos(angle) * r, 0.22, Math.sin(angle) * r);
      tuft.castShadow = true;
      group.add(tuft);
    }

    // Crack lines on ground (thin boxes)
    const crackMat = this._mat(T, 0x5a3a10, 1.0, 0.0);
    for (let i = 0; i < 2; i++) {
      const crack = new T.Mesh(new T.BoxGeometry(0.5 + Math.random() * 0.2, 0.01, 0.03), crackMat);
      crack.position.set((Math.random() - 0.5) * 0.3, 0.14, (Math.random() - 0.5) * 0.3);
      crack.rotation.y = Math.random() * Math.PI;
      group.add(crack);
    }
  }

  _buildForest(T, group, def, half) {
    // 2 small trees (cone + cylinder)
    const trunkMat = this._mat(T, 0x5a3010, 0.9, 0.0);
    const leafMat  = this._mat(T, 0x2a6a10, 0.8, 0.0);
    const positions = [[-0.2, 0.2], [0.2, -0.15]];
    positions.forEach(([px, pz]) => {
      const trunk = new T.Mesh(new T.CylinderGeometry(0.03, 0.05, 0.28, 6), trunkMat);
      trunk.position.set(px, 0.26, pz);
      group.add(trunk);
      const leaves = new T.Mesh(new T.ConeGeometry(0.16, 0.36, 7), leafMat);
      leaves.position.set(px, 0.56, pz);
      leaves.castShadow = true;
      group.add(leaves);
      // Second leaf layer
      const leaves2 = new T.Mesh(new T.ConeGeometry(0.11, 0.26, 7), leafMat);
      leaves2.position.set(px, 0.76, pz);
      group.add(leaves2);
    });

    // Ground moss
    const mossMat = this._mat(T, 0x3a7a20, 0.9, 0.0);
    const moss = new T.Mesh(new T.CircleGeometry(0.3, 8), mossMat);
    moss.rotation.x = -Math.PI / 2;
    moss.position.y = 0.13;
    group.add(moss);
  }

  _buildSavanna(T, group, def, half) {
    // Acacia-style tree: flat top, tall trunk
    const trunkMat  = this._mat(T, 0x8B5a20, 0.9, 0.1);
    const canopyMat = this._mat(T, 0x8B9A20, 0.8, 0.0);

    const trunk = new T.Mesh(new T.CylinderGeometry(0.04, 0.06, 0.5, 6), trunkMat);
    trunk.position.set(0.1, 0.37, 0.05);
    group.add(trunk);

    // Flat canopy (squashed sphere)
    const canopy = new T.Mesh(new T.SphereGeometry(0.22, 8, 4), canopyMat);
    canopy.scale.y = 0.35;
    canopy.position.set(0.1, 0.72, 0.05);
    canopy.castShadow = true;
    group.add(canopy);

    // Dry grass
    const grassMat = this._mat(T, 0xC8A020, 0.95, 0.0);
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2 + 0.2;
      const r = 0.18 + Math.random() * 0.1;
      const blade = new T.Mesh(new T.BoxGeometry(0.02, 0.14, 0.02), grassMat);
      blade.position.set(Math.cos(angle) * r, 0.19, Math.sin(angle) * r);
      blade.rotation.z = (Math.random() - 0.5) * 0.6;
      group.add(blade);
    }

    // Cracked dry ground
    const groundMat = this._mat(T, 0xC87020, 0.95, 0.0);
    const ground = new T.Mesh(new T.CircleGeometry(0.42, 10), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0.13;
    ground.receiveShadow = true;
    group.add(ground);
  }

  _buildFortress(T, group, def, half) {
    // Stone wall segments
    const stoneMat = this._mat(T, 0x666688, 0.85, 0.15);
    const mortarMat = this._mat(T, 0x444455, 0.9, 0.05);

    // Two wall pieces
    const wallA = new T.Mesh(new T.BoxGeometry(0.12, 0.38, 0.6), stoneMat);
    wallA.position.set(-0.2, 0.31, 0);
    wallA.castShadow = true;
    group.add(wallA);

    const wallB = new T.Mesh(new T.BoxGeometry(0.6, 0.28, 0.1), stoneMat);
    wallB.position.set(0, 0.26, -0.2);
    wallB.castShadow = true;
    group.add(wallB);

    // Battlements on wallA
    for (let i = 0; i < 2; i++) {
      const merlon = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.1), stoneMat);
      merlon.position.set(-0.2, 0.55, -0.1 + i * 0.2);
      group.add(merlon);
    }

    // Stone rubble bits
    for (let i = 0; i < 4; i++) {
      const rubble = new T.Mesh(new T.BoxGeometry(0.06, 0.05, 0.06), mortarMat);
      rubble.position.set(
        (Math.random() - 0.5) * 0.6,
        0.14,
        (Math.random() - 0.5) * 0.6
      );
      rubble.rotation.y = Math.random() * Math.PI;
      group.add(rubble);
    }

    // Stone floor slab
    const floorMat = this._mat(T, 0x555566, 0.85, 0.1);
    const floor = new T.Mesh(new T.BoxGeometry(0.88, 0.04, 0.88), floorMat);
    floor.position.y = 0.13;
    floor.receiveShadow = true;
    group.add(floor);
  }

  _buildVolcanic(T, group, def, half) {
    // Cracked lava ground
    const lavaMat  = this._mat(T, 0xCC2200, 0.7, 0.1, 0xFF3300, 0.6);
    const rockMat  = this._mat(T, 0x2a1000, 0.9, 0.2);

    const lavaSlab = new T.Mesh(new T.CircleGeometry(0.4, 10), lavaMat);
    lavaSlab.rotation.x = -Math.PI / 2;
    lavaSlab.position.y = 0.13;
    group.add(lavaSlab);

    // Obsidian shards
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 + 0.4;
      const r = 0.15 + Math.random() * 0.15;
      const shard = new T.Mesh(
        new T.ConeGeometry(0.04, 0.22, 4),
        rockMat
      );
      shard.position.set(Math.cos(angle) * r, 0.24, Math.sin(angle) * r);
      shard.rotation.z = (Math.random() - 0.5) * 0.8;
      shard.rotation.y = Math.random() * Math.PI;
      shard.castShadow = true;
      group.add(shard);
    }

    // Lava glow — point light inside the group
    const glow = new T.PointLight(0xFF4400, 1.2, 1.2);
    glow.position.set(0, 0.3, 0);
    group.add(glow);

    // Animated flicker stored for render loop
    group.userData.lavaGlow = glow;
    group.userData.lavaTime = Math.random() * 100;
  }

  _buildRuins(T, group, def, half) {
    // Ancient broken columns
    const stoneMat = this._mat(T, 0x7a7a9a, 0.75, 0.2);
    const baseMat  = this._mat(T, 0x505070, 0.85, 0.15);

    // Standing column (partial)
    const colShaft = new T.Mesh(new T.CylinderGeometry(0.07, 0.08, 0.5, 8), stoneMat);
    colShaft.position.set(0.1, 0.37, -0.1);
    colShaft.castShadow = true;
    group.add(colShaft);

    const colCap = new T.Mesh(new T.BoxGeometry(0.18, 0.06, 0.18), stoneMat);
    colCap.position.set(0.1, 0.65, -0.1);
    group.add(colCap);

    // Fallen column piece
    const fallen = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.4, 8), stoneMat);
    fallen.rotation.z = Math.PI / 2;
    fallen.position.set(-0.1, 0.19, 0.1);
    fallen.castShadow = true;
    group.add(fallen);

    // Ancient tile floor
    const tileMat = this._mat(T, 0x606080, 0.8, 0.15);
    const tiles = new T.Mesh(new T.BoxGeometry(0.88, 0.04, 0.88), tileMat);
    tiles.position.y = 0.13;
    tiles.receiveShadow = true;
    group.add(tiles);

    // Soft ambient glow
    const mystLight = new T.PointLight(0x8080FF, 0.6, 1.2);
    mystLight.position.set(0, 0.5, 0);
    group.add(mystLight);
    group.userData.mystGlow = mystLight;
    group.userData.mystTime = Math.random() * 100;
  }

  // Called each frame from render loop to animate glowing terrain
  updateTerrainAnimations(dt) {
    Object.values(this.terrainGroups).forEach(group => {
      if (group.userData.lavaGlow) {
        group.userData.lavaTime += dt;
        const g = group.userData.lavaGlow;
        g.intensity = 0.9 + Math.sin(group.userData.lavaTime * 4) * 0.5;
        // Pulse emissive on lava slab (child[0])
        const slab = group.children[0];
        if (slab && slab.material) {
          slab.material.emissiveIntensity = 0.4 + Math.sin(group.userData.lavaTime * 3) * 0.3;
        }
      }
      if (group.userData.mystGlow) {
        group.userData.mystTime += dt;
        const g = group.userData.mystGlow;
        g.intensity = 0.4 + Math.sin(group.userData.mystTime * 2.5) * 0.3;
      }
    });
  }
}

window.TERRAIN_DEFS = TERRAIN_DEFS;
window.getTerrainForBattle = getTerrainForBattle;
window.TerrainBuilder = TerrainBuilder;
