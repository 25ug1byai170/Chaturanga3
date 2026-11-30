// ===== 3D RENDERER =====
// Handles Three.js scene, board, pieces, lighting, terrain squares, visual effects

class ChaturangaRenderer {
  constructor(canvas) {
    this.canvas       = canvas;
    this.T            = THREE;
    this.scene        = null;
    this.camera       = null;
    this.renderer     = null;
    this.boardMeshes  = [];
    this.pieceMeshes  = {}; // "row_col" -> Group
    this.highlightMeshes = [];
    this.pieceBuilder = null;
    this.terrainBuilder = null;
    this.cameraTarget = null;
    this.cameraPolar  = { theta: Math.PI, phi: Math.PI / 3.5, radius: 14 };
    this.squareSize   = 1.0;
    this.boardOffset  = -3.5;
    this.cinematicMode = false;
    this.boardLight   = null;
    this.terrainLightTime = 0;
  }

  init() {
    const T = this.T;
    this.cameraTarget = new T.Vector3(0, 0, 0);

    this.scene = new T.Scene();
    this.scene.background = new T.Color(0x060308);
    this.scene.fog = new T.FogExp2(0x060308, 0.022);

    this.camera = new T.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
    this.updateCameraFromSpherical();

    this.renderer = new T.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFSoftShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    this.pieceBuilder   = new PieceBuilder(T);
    this.terrainBuilder = new TerrainBuilder(T);

    this.buildEnvironment();
    this.buildBoard();
    this.setupLighting();
    this.setupControls();

    window.addEventListener('resize', () => this.onResize());
    return this;
  }

  buildEnvironment() {
    const T = this.T;
    // Stars
    const starGeo = new T.BufferGeometry();
    const starCount = 2200;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(Math.random() * 2 - 1);
      const r  = 85 + Math.random() * 35;
      starPos[i*3]   = r * Math.sin(ph) * Math.cos(th);
      starPos[i*3+1] = r * Math.sin(ph) * Math.sin(th);
      starPos[i*3+2] = r * Math.cos(ph);
    }
    starGeo.setAttribute('position', new T.BufferAttribute(starPos, 3));
    this.scene.add(new T.Points(starGeo, new T.PointsMaterial({ color: 0xffffff, size: 0.14, sizeAttenuation: true })));

    // Ground
    const ground = new T.Mesh(
      new T.PlaneGeometry(80, 80),
      new T.MeshStandardMaterial({ color: 0x1a0a00, roughness: 0.95, metalness: 0.0 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.42;
    ground.receiveShadow = true;
    this.scene.add(ground);

    this.addTorches();
    this.addPillars();
  }

  addTorches() {
    const T = this.T;
    const positions = [[-5.5,-5.5],[-5.5,5.5],[5.5,-5.5],[5.5,5.5]];
    positions.forEach(([x,z]) => {
      const pole = new T.Mesh(new T.CylinderGeometry(0.07,0.1,2.5,8),
        new T.MeshStandardMaterial({color:0x8B4513,roughness:0.8}));
      pole.position.set(x,0.85,z); pole.castShadow=true; this.scene.add(pole);

      const bowl = new T.Mesh(new T.CylinderGeometry(0.18,0.1,0.3,10),
        new T.MeshStandardMaterial({color:0x8B6914,metalness:0.6,roughness:0.3}));
      bowl.position.set(x,2.2,z); this.scene.add(bowl);

      const light = new T.PointLight(0xFF6600, 1.5, 10);
      light.position.set(x,2.5,z); this.scene.add(light);

      const flicker = () => {
        light.intensity = 1.5 + (Math.random()-0.5)*0.6;
        light.position.x = x + (Math.random()-0.5)*0.05;
        light.position.z = z + (Math.random()-0.5)*0.05;
        setTimeout(flicker, 60+Math.random()*80);
      };
      setTimeout(flicker, Math.random()*500);
    });
  }

  addPillars() {
    const T = this.T;
    const mat = new T.MeshStandardMaterial({ color: 0xC19A6B, roughness: 0.6, metalness: 0.3 });
    [[-5,-5],[-5,5],[5,-5],[5,5]].forEach(([x,z]) => {
      const shaft = new T.Mesh(new T.CylinderGeometry(0.2,0.25,4,12), mat);
      shaft.position.set(x,1.6,z); shaft.castShadow=true; this.scene.add(shaft);
      const cap = new T.Mesh(new T.CylinderGeometry(0.38,0.22,0.3,12), mat);
      cap.position.set(x,3.75,z); this.scene.add(cap);
    });
  }

  buildBoard() {
    const T  = this.T;
    const s  = this.squareSize;
    const o  = this.boardOffset;

    // Board base
    const base = new T.Mesh(
      new T.BoxGeometry(9.4,0.35,9.4),
      new T.MeshStandardMaterial({color:0x6B3410,roughness:0.6,metalness:0.3})
    );
    base.position.y = -0.3; base.receiveShadow=true; base.castShadow=true; this.scene.add(base);

    // Gold frame
    const frameMat = new T.MeshStandardMaterial({color:0xD4AF37,roughness:0.2,metalness:0.85});
    [{w:9.6,h:0.18,d:0.28,x:0,y:0.07,z:-4.7},{w:9.6,h:0.18,d:0.28,x:0,y:0.07,z:4.7},
     {w:0.28,h:0.18,d:9.6,x:-4.7,y:0.07,z:0},{w:0.28,h:0.18,d:9.6,x:4.7,y:0.07,z:0}]
    .forEach(b=>{
      const m=new T.Mesh(new T.BoxGeometry(b.w,b.h,b.d),frameMat);
      m.position.set(b.x,b.y,b.z); m.receiveShadow=true; this.scene.add(m);
    });

    // Squares
    for (let row=0;row<8;row++) {
      for (let col=0;col<8;col++) {
        const isLight = (row+col)%2===0;
        const color   = isLight ? 0xF0D9B5 : 0x8B5E3C;
        const mat = new T.MeshStandardMaterial({
          color, roughness: isLight?0.4:0.65, metalness: isLight?0.14:0.08,
        });
        const mesh = new T.Mesh(new T.BoxGeometry(s-0.02,0.12,s-0.02), mat);
        mesh.position.set(o+col*s+s/2, 0, o+row*s+s/2);
        mesh.receiveShadow = true;
        mesh.userData.row = row; mesh.userData.col = col;
        mesh.userData.isSquare = true;
        mesh.userData.originalColor = color;
        mesh.userData.originalRough  = isLight ? 0.4 : 0.65;
        this.scene.add(mesh);
        this.boardMeshes.push(mesh);
      }
    }
  }

  setupLighting() {
    const T = this.T;
    this.scene.add(new T.AmbientLight(0x3D2B1F, 0.45));

    const dir = new T.DirectionalLight(0xFFD080, 1.3);
    dir.position.set(8,12,6); dir.castShadow=true;
    dir.shadow.mapSize.width  = 2048; dir.shadow.mapSize.height = 2048;
    dir.shadow.camera.near=0.5; dir.shadow.camera.far=50;
    dir.shadow.camera.left=-12; dir.shadow.camera.right=12;
    dir.shadow.camera.top=12;   dir.shadow.camera.bottom=-12;
    dir.shadow.bias=-0.0002; this.scene.add(dir);

    const rim = new T.DirectionalLight(0xFF5500, 0.5);
    rim.position.set(-6,4,-8); this.scene.add(rim);

    this.boardLight = new T.PointLight(0xFFCC66, 0.65, 13);
    this.boardLight.position.set(0,4,0); this.scene.add(this.boardLight);
  }

  setupControls() {
    const canvas = this.canvas;
    let isDown=false, lastX, lastY;
    canvas.addEventListener('mousedown', e=>{isDown=true;lastX=e.clientX;lastY=e.clientY;});
    canvas.addEventListener('mousemove', e=>{
      if(!isDown)return;
      const dx=e.clientX-lastX, dy=e.clientY-lastY;
      lastX=e.clientX; lastY=e.clientY;
      this.cameraPolar.theta -= dx*0.01;
      this.cameraPolar.phi = Math.max(0.18,Math.min(Math.PI/2.1,this.cameraPolar.phi+dy*0.01));
      this.updateCameraFromSpherical();
    });
    canvas.addEventListener('mouseup',    ()=>isDown=false);
    canvas.addEventListener('mouseleave', ()=>isDown=false);
    canvas.addEventListener('wheel', e=>{
      e.preventDefault();
      this.cameraPolar.radius=Math.max(5,Math.min(22,this.cameraPolar.radius+e.deltaY*0.01));
      this.updateCameraFromSpherical();
    },{passive:false});
    // Touch
    canvas.addEventListener('touchstart',e=>{if(e.touches.length===1){isDown=true;lastX=e.touches[0].clientX;lastY=e.touches[0].clientY;}});
    canvas.addEventListener('touchmove',e=>{
      e.preventDefault();
      if(e.touches.length===1&&isDown){
        const dx=e.touches[0].clientX-lastX,dy=e.touches[0].clientY-lastY;
        lastX=e.touches[0].clientX;lastY=e.touches[0].clientY;
        this.cameraPolar.theta-=dx*0.01;
        this.cameraPolar.phi=Math.max(0.18,Math.min(Math.PI/2.1,this.cameraPolar.phi+dy*0.01));
        this.updateCameraFromSpherical();
      }
    },{passive:false});
    canvas.addEventListener('touchend',()=>isDown=false);
  }

  updateCameraFromSpherical() {
    const {theta,phi,radius}=this.cameraPolar;
    this.camera.position.x=radius*Math.sin(phi)*Math.sin(theta);
    this.camera.position.y=radius*Math.cos(phi);
    this.camera.position.z=radius*Math.sin(phi)*Math.cos(theta);
    this.camera.lookAt(this.cameraTarget);
  }

  boardToWorld(row, col) {
    const s=this.squareSize;
    return new this.T.Vector3(this.boardOffset+col*s+s/2, 0.12, this.boardOffset+row*s+s/2);
  }

  // ===== PIECE MANAGEMENT =====
  placePieces(boardState) {
    Object.values(this.pieceMeshes).forEach(m=>this.scene.remove(m));
    this.pieceMeshes={};
    for(let r=0;r<8;r++) for(let c=0;c<8;c++){
      const p=boardState[r][c];
      if(p) this.addPieceMesh(p.type,p.color,r,c);
    }
  }

  addPieceMesh(type,color,row,col){
    const mesh=this.pieceBuilder.buildPiece(type,color);
    const pos=this.boardToWorld(row,col);
    mesh.position.copy(pos);
    mesh.scale.set(0.38,0.38,0.38);
    if(color==='black') mesh.rotation.y=Math.PI;
    mesh.castShadow=true;
    this.scene.add(mesh);
    this.pieceMeshes[`${row}_${col}`]=mesh;
    return mesh;
  }

  getPieceMesh(row,col){ return this.pieceMeshes[`${row}_${col}`]||null; }

  removePieceMesh(row,col){
    const key=`${row}_${col}`;
    const mesh=this.pieceMeshes[key];
    if(!mesh)return;
    this.scene.remove(mesh);
    mesh.traverse(child=>{
      if(child.geometry)child.geometry.dispose();
      if(child.material){
        if(Array.isArray(child.material))child.material.forEach(m=>m.dispose());
        else child.material.dispose();
      }
    });
    delete this.pieceMeshes[key];
  }

  movePieceMesh(fr,fc,tr,tc){
    const key=`${fr}_${fc}`;
    const mesh=this.pieceMeshes[key];
    if(!mesh)return;
    delete this.pieceMeshes[key];
    this.pieceMeshes[`${tr}_${tc}`]=mesh;
  }

  doCastlingVisual(to,side,color,animManager){
    const rank=color==='white'?7:0;
    const fromCol=side==='kingside'?7:0;
    const toCol  =side==='kingside'?5:3;
    const rookMesh=this.getPieceMesh(rank,fromCol);
    if(!rookMesh)return;
    delete this.pieceMeshes[`${rank}_${fromCol}`];
    this.pieceMeshes[`${rank}_${toCol}`]=rookMesh;
    const fromPos=this.boardToWorld(rank,fromCol);
    const toPos  =this.boardToWorld(rank,toCol);
    if(animManager) animManager.doMoveAnimation(rookMesh,fromPos,toPos,'rook',null);
    else rookMesh.position.copy(toPos);
  }

  // ===== TERRAIN =====
  applyTerrainToSquare(row, col, attackerType, defenderType) {
    const terrain = this.terrainBuilder.placeTerrainOnSquare(
      this.scene, row, col, attackerType, defenderType,
      this.boardOffset, this.squareSize
    );

    // Recolor the board square to match terrain
    const def = window.TERRAIN_DEFS[attackerType] || window.TERRAIN_DEFS.pawn;
    const square = this.boardMeshes.find(m=>m.userData.row===row&&m.userData.col===col);
    if (square) {
      const isLight = (row+col)%2===0;
      const newColor = isLight ? def.squareColors.light : def.squareColors.dark;
      square.material.color.setHex(newColor);
      square.material.roughness = 0.75;
      square.userData.terrainColor = newColor;
    }

    // Update terrain legend
    const legendEl = document.getElementById('terrain-info-display');
    if (legendEl) {
      legendEl.textContent = def.icon+' '+def.name+': '+def.desc;
      legendEl.style.color = 'rgba(212,175,55,0.9)';
    }
  }

  clearAllTerrain() {
    this.terrainBuilder.clearAll(this.scene);
    // Restore square colors
    this.boardMeshes.forEach(m=>{
      m.material.color.setHex(m.userData.originalColor);
      m.material.roughness = m.userData.originalRough || 0.5;
      m.material.emissive.setHex(0x000000);
      m.material.emissiveIntensity = 0;
      delete m.userData.terrainColor;
    });
  }

  // ===== HIGHLIGHTS =====
  clearHighlights() {
    const T=this.T;
    this.highlightMeshes.forEach(m=>{
      this.scene.remove(m);
      if(m.geometry)m.geometry.dispose();
      if(m.material)m.material.dispose();
    });
    this.highlightMeshes=[];
    this.boardMeshes.forEach(m=>{
      const col=m.userData.terrainColor||m.userData.originalColor;
      m.material.color.setHex(col);
      m.material.emissive.setHex(0x000000);
      m.material.emissiveIntensity=0;
    });
  }

  highlightSquare(row,col,type='selected'){
    const T=this.T;
    const colors   ={selected:0x44AA44,valid:0x2255DD,capture:0xDD4422,check:0xFF0000,lastMove:0xAAAA22};
    const emissives={selected:0x225522,valid:0x112244,capture:0x441111,check:0x550000,lastMove:0x333300};
    const sq=this.boardMeshes.find(m=>m.userData.row===row&&m.userData.col===col);
    if(sq){
      sq.material.color.setHex(colors[type]||0x44AA44);
      sq.material.emissive.setHex(emissives[type]||0x112211);
      sq.material.emissiveIntensity=type==='check'?0.7:0.35;
    }
    if(type==='valid'||type==='capture'){
      const pos=this.boardToWorld(row,col);
      const r  =type==='capture'?0.38:0.18;
      const dot=new T.Mesh(
        new T.CylinderGeometry(r,r,0.06,16),
        new T.MeshBasicMaterial({color:type==='capture'?0xFF4422:0x44AAFF,transparent:true,opacity:0.72,depthWrite:false})
      );
      dot.position.set(pos.x,0.2,pos.z);
      this.scene.add(dot);
      this.highlightMeshes.push(dot);
    }
  }

  highlightLastMove(from,to){this.highlightSquare(from[0],from[1],'lastMove');this.highlightSquare(to[0],to[1],'lastMove');}
  highlightCheck(row,col){this.highlightSquare(row,col,'check');}

  // ===== RAYCASTING =====
  getClickedSquare(clientX,clientY){
    const T=this.T;
    const rect=this.canvas.getBoundingClientRect();
    const mouse=new T.Vector2(
      ((clientX-rect.left)/rect.width)*2-1,
      -((clientY-rect.top)/rect.height)*2+1
    );
    const ray=new T.Raycaster();
    ray.setFromCamera(mouse,this.camera);

    const boardHits=ray.intersectObjects(this.boardMeshes,false);
    if(boardHits.length>0){
      const o=boardHits[0].object;
      if(o.userData.isSquare) return {row:o.userData.row,col:o.userData.col};
    }
    const pArr=Object.values(this.pieceMeshes);
    const pHits=ray.intersectObjects(pArr,true);
    if(pHits.length>0){
      let o=pHits[0].object;
      while(o){
        for(const[key,root]of Object.entries(this.pieceMeshes)){
          if(root===o){const[r,c]=key.split('_').map(Number);return{row:r,col:c};}
        }
        o=o.parent;
      }
    }
    return null;
  }

  // ===== CAMERA =====
  setCameraView(view){
    if(view==='cinematic'){this.cinematicMode=true;return;}
    this.cinematicMode=false;
    const targets={top:{theta:0,phi:0.08,radius:14},white:{theta:Math.PI,phi:Math.PI/3.5,radius:14},black:{theta:0,phi:Math.PI/3.5,radius:14}};
    const target=targets[view]; if(!target)return;
    const start={theta:this.cameraPolar.theta,phi:this.cameraPolar.phi,radius:this.cameraPolar.radius};
    const t0=performance.now();
    const go=()=>{
      const t=Math.min((performance.now()-t0)/1000,1);
      const e=1-Math.pow(1-t,3);
      this.cameraPolar.theta =start.theta +(target.theta -start.theta )*e;
      this.cameraPolar.phi   =start.phi   +(target.phi   -start.phi   )*e;
      this.cameraPolar.radius=start.radius+(target.radius-start.radius)*e;
      this.updateCameraFromSpherical();
      if(t<1)requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }

  // ===== RENDER LOOP =====
  startRenderLoop(){
    let time=0;
    const render=()=>{
      requestAnimationFrame(render);
      time+=0.01;
      if(this.boardLight) this.boardLight.intensity=0.55+Math.sin(time*0.7)*0.1;
      if(this.cinematicMode){this.cameraPolar.theta+=0.003;this.updateCameraFromSpherical();}
      this.highlightMeshes.forEach(m=>{
        m.rotation.y+=0.02;
        if(m.material)m.material.opacity=0.52+Math.sin(time*3)*0.2;
      });
      // Animate terrain glows
      if(this.terrainBuilder) this.terrainBuilder.updateTerrainAnimations(0.01);
      this.renderer.render(this.scene,this.camera);
    };
    render();
  }

  onResize(){
    this.camera.aspect=window.innerWidth/window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth,window.innerHeight);
  }
}

window.ChaturangaRenderer = ChaturangaRenderer;
