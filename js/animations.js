// ===== ANIMATION MANAGER =====
// Handles 3D piece movement, cinematic camera, death + terrain reveal animations

class AnimationManager {
  constructor(renderer) {
    this.renderer = renderer;
    this.T = THREE;
    this.queue   = [];
    this.running = false;
  }

  queueMove(moveInfo,onComplete){this.queue.push({type:'move',moveInfo,onComplete});if(!this.running)this.processNext();}
  queueCapture(moveInfo,onComplete){this.queue.push({type:'capture',moveInfo,onComplete});if(!this.running)this.processNext();}

  processNext(){
    if(this.queue.length===0){this.running=false;return;}
    this.running=true;
    const item=this.queue.shift();
    if(item.type==='move') this.animateMove(item.moveInfo,item.onComplete);
    else                   this.animateCapture(item.moveInfo,item.onComplete);
  }

  // ===== NORMAL MOVE =====
  animateMove(moveInfo,onComplete){
    const {from,to,piece,castling}=moveInfo;
    const r=this.renderer;
    const mesh=r.getPieceMesh(from[0],from[1]);
    if(!mesh){if(onComplete)onComplete();this.processNext();return;}
    const fromW=r.boardToWorld(from[0],from[1]);
    const toW  =r.boardToWorld(to[0],to[1]);

    this.doCinematicCamera(from,to,piece,()=>{
      this.doMoveAnimation(mesh,fromW,toW,piece.type,()=>{
        r.movePieceMesh(from[0],from[1],to[0],to[1]);
        if(castling) r.doCastlingVisual(to,castling,piece.color,this);
        if(onComplete)onComplete();
        this.processNext();
      });
    });
  }

  // ===== CAPTURE MOVE =====
  animateCapture(moveInfo,onComplete){
    const {from,to,piece,captured,enPassantCapture}=moveInfo;
    const r=this.renderer;
    const capRow=enPassantCapture?enPassantCapture[0]:to[0];
    const capCol=enPassantCapture?enPassantCapture[1]:to[1];
    const pieceMesh  =r.getPieceMesh(from[0],from[1]);
    const capturedMesh=r.getPieceMesh(capRow,capCol);
    const fromW=r.boardToWorld(from[0],from[1]);
    const toW  =r.boardToWorld(to[0],to[1]);

    // 1. Show 2D cinematic battle scene
    window.battleScenes.showBattle(piece,captured,()=>{
      if(!pieceMesh){if(onComplete)onComplete();this.processNext();return;}

      // 2. Zoom camera toward capture square
      this.zoomToCapture(to,()=>{
        // 3. Apply terrain transformation to the square
        r.applyTerrainToSquare(to[0],to[1],piece.type,captured.type);
        this.spawnTerrainRevealParticles(r.boardToWorld(to[0],to[1]),piece.type);

        // 4. Death animation for captured piece
        if(capturedMesh){
          this.deathAnimation(capturedMesh,()=>{
            r.removePieceMesh(capRow,capCol);
            // 5. Move attacker
            this.doMoveAnimation(pieceMesh,fromW,toW,piece.type,()=>{
              r.movePieceMesh(from[0],from[1],to[0],to[1]);
              // 6. Victory pose
              this.victoryFlash(pieceMesh);
              // 7. Return camera
              this.returnCameraToBoard(()=>{
                if(onComplete)onComplete();
                this.processNext();
              });
            });
          });
        } else {
          this.doMoveAnimation(pieceMesh,fromW,toW,piece.type,()=>{
            r.movePieceMesh(from[0],from[1],to[0],to[1]);
            this.returnCameraToBoard(()=>{
              if(onComplete)onComplete();
              this.processNext();
            });
          });
        }
      });
    });
  }

  // ===== ZOOM INTO CAPTURE SQUARE =====
  zoomToCapture(toSquare,onComplete){
    const r=this.renderer;
    const toW=r.boardToWorld(toSquare[0],toSquare[1]);
    // Store current polar so we can return
    this._savedPolar={...r.cameraPolar};

    const startPos=r.camera.position.clone();
    // Target: close-up angle over the capture square
    const targetPos=new this.T.Vector3(toW.x+2.5, 3.2, toW.z+2.5);
    const duration=0.55, t0=performance.now();

    const go=()=>{
      const t=Math.min((performance.now()-t0)/1000/duration,1);
      const e=t<0.5?2*t*t:-1+(4-2*t)*t;
      r.camera.position.lerpVectors(startPos,targetPos,e);
      r.camera.lookAt(toW.x,0.1,toW.z);
      if(t<1)requestAnimationFrame(go);
      else if(onComplete)onComplete();
    };
    requestAnimationFrame(go);
  }

  // ===== RETURN CAMERA TO BOARD =====
  returnCameraToBoard(onComplete){
    const r=this.renderer;
    const saved=this._savedPolar||{theta:Math.PI,phi:Math.PI/3.5,radius:14};
    const duration=0.9, t0=performance.now();
    const startP={...r.cameraPolar};

    const go=()=>{
      const t=Math.min((performance.now()-t0)/1000/duration,1);
      const e=1-Math.pow(1-t,3);
      r.cameraPolar.theta =startP.theta +(saved.theta -startP.theta )*e;
      r.cameraPolar.phi   =startP.phi   +(saved.phi   -startP.phi   )*e;
      r.cameraPolar.radius=startP.radius+(saved.radius-startP.radius)*e;
      r.updateCameraFromSpherical();
      if(t<1)requestAnimationFrame(go);
      else if(onComplete)onComplete();
    };
    requestAnimationFrame(go);
  }

  // ===== CINEMATIC CAMERA FOR NORMAL MOVES =====
  doCinematicCamera(from,to,piece,onComplete){
    const r=this.renderer;
    const origPolar={...r.cameraPolar};
    const origTarget=r.cameraTarget?r.cameraTarget.clone():new this.T.Vector3(0,0,0);
    const fromW=r.boardToWorld(from[0],from[1]);
    const toW  =r.boardToWorld(to[0],to[1]);
    const midX=(fromW.x+toW.x)/2, midZ=(fromW.z+toW.z)/2;
    const camMap={
      rook:[{x:midX+4,y:2.5,z:midZ+4,tx:midX,ty:0,tz:midZ},{x:midX-5,y:3,z:midZ,tx:midX,ty:0,tz:midZ}],
      bishop:[{x:midX+3,y:4,z:midZ-3,tx:midX,ty:0,tz:midZ}],
      knight:[{x:fromW.x+2,y:3,z:fromW.z-3,tx:midX,ty:0,tz:midZ}],
      queen:[{x:midX,y:6,z:midZ+4,tx:midX,ty:0,tz:midZ}],
      king:[{x:midX,y:5,z:midZ+3,tx:midX,ty:0,tz:midZ}],
      pawn:[{x:fromW.x+2,y:2,z:fromW.z+2,tx:midX,ty:0,tz:midZ}]
    };
    const cams=camMap[piece.type]||camMap.pawn;
    const cam=cams[Math.floor(Math.random()*cams.length)];
    const startPos=r.camera.position.clone();
    const duration=0.45, t0=performance.now();
    const go=()=>{
      const t=Math.min((performance.now()-t0)/1000/duration,1);
      const e=t<0.5?2*t*t:-1+(4-2*t)*t;
      r.camera.position.x=startPos.x+(cam.x-startPos.x)*e;
      r.camera.position.y=startPos.y+(cam.y-startPos.y)*e;
      r.camera.position.z=startPos.z+(cam.z-startPos.z)*e;
      r.camera.lookAt(cam.tx,cam.ty,cam.tz);
      if(t<1)requestAnimationFrame(go);
      else{if(onComplete)onComplete();setTimeout(()=>this.returnCameraToBoard(null),700);}
    };
    requestAnimationFrame(go);
  }

  // ===== PIECE MOVEMENT ARC =====
  doMoveAnimation(pieceMesh,fromPos,toPos,pieceType,onComplete){
    if(!pieceMesh){if(onComplete)onComplete();return;}
    const duration =pieceType==='knight'?0.7:0.5;
    const arcHeight=pieceType==='knight'?2.5:pieceType==='rook'?0.4:0.9;
    const t0=performance.now();
    const startPos=pieceMesh.position.clone();
    this.spawnDustParticles(fromPos);
    const go=()=>{
      const t=Math.min((performance.now()-t0)/1000/duration,1);
      const e=t<0.5?2*t*t:-1+(4-2*t)*t;
      pieceMesh.position.x=startPos.x+(toPos.x-startPos.x)*e;
      pieceMesh.position.z=startPos.z+(toPos.z-startPos.z)*e;
      pieceMesh.position.y=startPos.y+Math.sin(t*Math.PI)*arcHeight;
      if(pieceType==='knight')pieceMesh.rotation.z=Math.sin(t*Math.PI)*0.3;
      if(t<1)requestAnimationFrame(go);
      else{
        pieceMesh.position.set(toPos.x,toPos.y,toPos.z);
        pieceMesh.rotation.z=0;
        this.spawnDustParticles(toPos);
        if(onComplete)onComplete();
      }
    };
    requestAnimationFrame(go);
  }

  // ===== DEATH ANIMATION =====
  deathAnimation(mesh,onComplete){
    if(!mesh){if(onComplete)onComplete();return;}
    const duration=0.55, t0=performance.now();
    const startPos=mesh.position.clone();
    const startRot={x:mesh.rotation.x,z:mesh.rotation.z};
    const startScale=mesh.scale.x;
    const go=()=>{
      const t=Math.min((performance.now()-t0)/1000/duration,1);
      mesh.position.y=startPos.y-t*0.6;
      mesh.rotation.x=startRot.x+t*(Math.PI/2);
      mesh.rotation.z=startRot.z+t*0.9;
      const s=startScale*(1-t*0.8);
      mesh.scale.set(s,s,s);
      mesh.traverse(child=>{
        if(child.isMesh&&child.material){
          child.material.transparent=true;
          child.material.opacity=Math.max(0,1-t*1.4);
        }
      });
      if(t<1)requestAnimationFrame(go);
      else if(onComplete)onComplete();
    };
    requestAnimationFrame(go);
  }

  // ===== VICTORY FLASH =====
  victoryFlash(mesh){
    if(!mesh)return;
    const T=this.T;
    let count=0;
    const flash=()=>{
      const on=count%2===0;
      mesh.traverse(child=>{
        if(child.isMesh&&child.material){
          child.material.emissive=new T.Color(on?0xFFD700:0x000000);
          child.material.emissiveIntensity=on?0.9:0;
        }
      });
      count++;
      if(count<6)setTimeout(flash,120);
      else{
        // Reset emissive
        mesh.traverse(child=>{
          if(child.isMesh&&child.material){
            child.material.emissive=new T.Color(0x000000);
            child.material.emissiveIntensity=0;
          }
        });
      }
    };
    flash();
  }

  // ===== TERRAIN REVEAL PARTICLES =====
  spawnTerrainRevealParticles(pos, attackerType){
    const T=this.T;
    const scene=this.renderer.scene;
    const def=window.TERRAIN_DEFS[attackerType]||window.TERRAIN_DEFS.pawn;
    const colors=def.particleColors||['#D4AF37','#FF9933'];
    const count=24;
    const particles=[];
    for(let i=0;i<count;i++){
      const col=colors[i%colors.length];
      const hex=parseInt(col.replace('#',''),16);
      const geo=new T.SphereGeometry(0.03+Math.random()*0.06,4,4);
      const mat=new T.MeshBasicMaterial({color:hex,transparent:true,opacity:0.85});
      const mesh=new T.Mesh(geo,mat);
      mesh.position.set(
        pos.x+(Math.random()-0.5)*0.8,
        pos.y+0.1,
        pos.z+(Math.random()-0.5)*0.8
      );
      const a=Math.random()*Math.PI*2;
      const spd=0.04+Math.random()*0.08;
      const vel={x:Math.cos(a)*spd,y:0.06+Math.random()*0.1,z:Math.sin(a)*spd};
      scene.add(mesh);
      particles.push({mesh,vel,life:0});
    }
    const go=()=>{
      let alive=false;
      for(let i=particles.length-1;i>=0;i--){
        const p=particles[i];
        p.life+=0.045;
        p.mesh.position.x+=p.vel.x;
        p.mesh.position.y+=p.vel.y;
        p.mesh.position.z+=p.vel.z;
        p.vel.y-=0.004;
        p.mesh.material.opacity=Math.max(0,0.85-p.life);
        if(p.life<0.85){alive=true;}
        else{scene.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();particles.splice(i,1);}
      }
      if(alive)requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }

  // ===== DUST PARTICLES =====
  spawnDustParticles(pos){
    const T=this.T;
    const scene=this.renderer.scene;
    const count=12, particles=[];
    for(let i=0;i<count;i++){
      const geo=new T.SphereGeometry(0.03+Math.random()*0.06,4,4);
      const mat=new T.MeshBasicMaterial({color:new T.Color(0.8+Math.random()*0.2,0.6+Math.random()*0.2,0.3),transparent:true,opacity:0.6});
      const mesh=new T.Mesh(geo,mat);
      mesh.position.set(pos.x+(Math.random()-0.5)*0.5,pos.y+0.1,pos.z+(Math.random()-0.5)*0.5);
      const vel={x:(Math.random()-0.5)*0.05,y:0.03+Math.random()*0.08,z:(Math.random()-0.5)*0.05};
      scene.add(mesh);
      particles.push({mesh,vel,life:0});
    }
    const go=()=>{
      let alive=false;
      for(let i=particles.length-1;i>=0;i--){
        const p=particles[i];
        p.life+=0.04;
        p.mesh.position.x+=p.vel.x; p.mesh.position.y+=p.vel.y; p.mesh.position.z+=p.vel.z;
        p.vel.y-=0.003;
        p.mesh.material.opacity=Math.max(0,0.6-p.life);
        if(p.life<0.6)alive=true;
        else{scene.remove(p.mesh);p.mesh.geometry.dispose();p.mesh.material.dispose();particles.splice(i,1);}
      }
      if(alive)requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }

  // ===== CHECK ANIMATION =====
  animateCheck(kingMesh){
    if(!kingMesh)return;
    const T=this.T;
    let count=0;
    const flash=()=>{
      const on=count%2===0;
      kingMesh.traverse(child=>{
        if(child.isMesh&&child.material){
          child.material.emissive=new T.Color(on?0xff0000:0x000000);
          child.material.emissiveIntensity=on?0.9:0;
        }
      });
      count++;
      if(count<8)setTimeout(flash,150);
    };
    flash();
  }

  // ===== VICTORY ANIMATION =====
  animateVictory(kingMesh){
    if(!kingMesh)return;
    let t=0;
    const baseY=kingMesh.position.y;
    const go=()=>{
      t+=0.05;
      kingMesh.position.y=baseY+Math.sin(t)*0.09;
      kingMesh.rotation.y+=0.03;
      if(t<Math.PI*6)requestAnimationFrame(go);
    };
    requestAnimationFrame(go);
  }
}

window.AnimationManager = AnimationManager;
