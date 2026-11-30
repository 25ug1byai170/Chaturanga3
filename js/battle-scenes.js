// ===== BATTLE SCENES v2 =====
// Cinematic 2D canvas battle animations with dynamic terrain backdrops

class BattleScenes {
  constructor() {
    this.overlay    = document.getElementById('battle-overlay');
    this.canvas     = document.getElementById('battle-canvas');
    this.ctx        = this.canvas.getContext('2d');
    this.titleEl    = document.getElementById('battle-title');
    this.subtitleEl = document.getElementById('battle-subtitle');
    this.resultEl   = document.getElementById('battle-result');
    this.animFrame  = null;
    this.battleDone = false;
    this.onComplete = null;
    this.skipBound  = this.skip.bind(this);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.canvas.width  = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  skip() {
    if (this.animFrame) cancelAnimationFrame(this.animFrame);
    this.battleDone = true;
    this.hide();
    if (this.onComplete) { this.onComplete(); this.onComplete = null; }
  }

  hide() {
    this.overlay.style.display = 'none';
    this.overlay.removeEventListener('click', this.skipBound);
    if (this.animFrame) { cancelAnimationFrame(this.animFrame); this.animFrame = null; }
  }

  show() {
    this.overlay.style.display = 'flex';
    this.overlay.addEventListener('click', this.skipBound);
    this.battleDone = false;
    this.resultEl.style.opacity = '0';
  }

  showBattle(attacker, defender, onComplete) {
    if (!attacker || !defender) { if (onComplete) onComplete(); return; }
    this.onComplete = onComplete;
    this.show();
    const aName = window.PIECE_NAMES[attacker.type] || { en: attacker.type, sa: '' };
    const dName = window.PIECE_NAMES[defender.type] || { en: defender.type, sa: '' };
    const aSide = attacker.color === 'white' ? 'White' : 'Black';
    const dSide = defender.color === 'white' ? 'White' : 'Black';
    const terrain = window.getTerrainForBattle(attacker.type, defender.type);
    this.titleEl.textContent    = terrain.primary.icon + ' ' + terrain.primary.name.toUpperCase() + ' ' + terrain.primary.icon;
    this.subtitleEl.textContent = aSide + ' ' + aName.en + '  \u2694  ' + dSide + ' ' + dName.en;
    this.runBattle(attacker, defender, aName, dName, terrain, onComplete);
  }

  runBattle(attacker, defender, aName, dName, terrain, onComplete) {
    const ctx = this.ctx;
    const W = this.canvas.width, H = this.canvas.height;
    const def = terrain.primary;
    let frame = 0;
    const TOTAL  = 210;
    const CLASH  = 65;
    const RESULT = 170;
    const aColor = attacker.color === 'white' ? '#E8D8A8' : '#5a2810';
    const dColor = defender.color === 'white' ? '#E8D8A8' : '#5a2810';
    const aArm   = attacker.color === 'white' ? '#D4AF37' : '#8B0000';
    const dArm   = defender.color === 'white' ? '#D4AF37' : '#8B0000';

    const particles = [];
    const trails = [];

    const addP = (x,y,vx,vy,col,sz,life,glow) =>
      particles.push({x,y,vx,vy,col,sz,life,maxLife:life,alpha:1,glow:!!glow});

    const burst = (x,y,n,cols,spd,glow) => {
      for (let i=0;i<n;i++){
        const a=Math.random()*Math.PI*2, s=2+Math.random()*(spd||7);
        addP(x,y,Math.cos(a)*s,Math.sin(a)*s,cols[i%cols.length],2+Math.random()*4,25+Math.random()*35,glow);
      }
    };

    const groundY = H * 0.70;
    const startAX = -130;
    const targetAX = W * 0.33;
    const dStandX  = W * 0.68;
    let clashed=false, defDead=false, defDeadF=0, realFrame=0;

    const drawBg = (f) => {
      const sky = ctx.createLinearGradient(0,0,0,H);
      sky.addColorStop(0, def.skyTop);
      sky.addColorStop(0.55, def.skyBot);
      sky.addColorStop(1, def.groundTop);
      ctx.fillStyle = sky;
      ctx.fillRect(0,0,W,H);
      _drawSun(ctx, def, W, H);
      _drawMidground(ctx, def, W, H, groundY, f);
      const grd = ctx.createLinearGradient(0, groundY, 0, H);
      grd.addColorStop(0, def.groundTop);
      grd.addColorStop(1, def.groundBot);
      ctx.fillStyle = grd;
      ctx.fillRect(0, groundY, W, H-groundY);
      _drawGroundFX(ctx, def, W, H, groundY, f);
    };

    const drawShadow = (x) => {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(x, groundY+6, 42, 11, 0, 0, Math.PI*2);
      ctx.fill();
      ctx.restore();
    };

    const anim = () => {
      if (this.battleDone) return;
      const dt = (realFrame >= CLASH-5 && realFrame <= CLASH+30) ? 0.65 : 1;
      realFrame += dt;
      ctx.clearRect(0,0,W,H);
      drawBg(frame);

      // trails
      for (let i=trails.length-1;i>=0;i--){
        const tr=trails[i]; tr.life--;
        ctx.save(); ctx.globalAlpha=(tr.life/tr.maxLife)*0.35;
        ctx.fillStyle=tr.col; ctx.shadowColor=tr.col; ctx.shadowBlur=10;
        ctx.beginPath(); ctx.arc(tr.x,tr.y,18,0,Math.PI*2); ctx.fill();
        ctx.restore();
        if(tr.life<=0) trails.splice(i,1);
      }

      const prog = Math.min(realFrame/CLASH, 1);
      const eased = prog<0.5 ? 4*prog*prog*prog : 1-Math.pow(-2*prog+2,3)/2;
      let ax = startAX + eased*(targetAX - startAX);
      let ay = groundY - 90;
      let dx = dStandX;
      let dy = groundY - 90;

      if (realFrame > CLASH) {
        const kb = Math.min((realFrame-CLASH)*1.5, 55);
        dx = dStandX + kb;
        if (!defDead) { defDead=true; defDeadF=realFrame; }
      }
      let deadProg = 0;
      if (defDead) {
        deadProg = Math.min((realFrame-defDeadF)/55, 1);
        dy = (groundY-90) + deadProg*90;
      }

      // screen shake
      let sx=0, sy=0;
      if (realFrame>CLASH && realFrame<CLASH+22){
        const str=(CLASH+22-realFrame)*1.1;
        sx=(Math.random()-0.5)*str; sy=(Math.random()-0.5)*str;
      }

      // clash trigger
      if (!clashed && realFrame>=CLASH-0.5 && realFrame<CLASH+1.5){
        clashed=true;
        burst(ax, ay, 70, def.particleColors, 9, true);
        burst(ax, ay, 25, ['#ffffff','#FFD700','#FF8C00'], 11, true);
        burst(ax, ay, 20, def.particleColors, 13, false);
      }

      // attacker trail during rush
      if (realFrame < CLASH && realFrame > 8) {
        trails.push({x:ax, y:ay, col:aArm, life:7, maxLife:7});
      }

      ctx.save();
      ctx.translate(sx, sy);

      drawShadow(ax);
      if (!defDead || realFrame < defDeadF+35) drawShadow(dx);

      _drawWarrior(ctx, attacker.type, aColor, aArm, ax, ay, frame, false, false, realFrame, CLASH);
      if (!defDead) {
        _drawWarrior(ctx, defender.type, dColor, dArm, dx, dy, frame, true, false, realFrame, CLASH);
      } else {
        ctx.globalAlpha = Math.max(0, 1 - deadProg*1.1);
        _drawWarrior(ctx, defender.type, dColor, dArm, dx, dy, frame, true, true, realFrame, CLASH);
        ctx.globalAlpha = 1;
      }

      // clash flash
      if (realFrame>=CLASH && realFrame<CLASH+10){
        const fa=(1-(realFrame-CLASH)/10)*0.8;
        const fg=ctx.createRadialGradient(ax,ay,0,ax,ay,250);
        fg.addColorStop(0, 'rgba(255,230,100,'+fa+')');
        fg.addColorStop(0.4,'rgba(255,80,0,'+(fa*0.4)+')');
        fg.addColorStop(1,'transparent');
        ctx.fillStyle=fg; ctx.fillRect(0,0,W,H);
      }

      ctx.restore();

      // particles
      for(let i=particles.length-1;i>=0;i--){
        const p=particles[i];
        p.x+=p.vx*dt; p.y+=p.vy*dt;
        p.vy+=0.35*dt; p.vx*=0.97;
        p.life-=dt; p.alpha=p.life/p.maxLife;
        if(p.life<=0){particles.splice(i,1);continue;}
        ctx.save(); ctx.globalAlpha=p.alpha;
        ctx.fillStyle=p.col;
        if(p.glow){ctx.shadowColor=p.col;ctx.shadowBlur=8;}
        ctx.beginPath(); ctx.arc(p.x+sx,p.y+sy,p.sz,0,Math.PI*2); ctx.fill();
        ctx.restore();
      }

      _drawLabels(ctx, aName, dName, W, groundY);

      // VS
      if (realFrame < CLASH-5) {
        ctx.save();
        ctx.globalAlpha=Math.min(1,(realFrame/15));
        ctx.font='bold '+(28+Math.sin(frame*0.15)*3)+'px Cinzel,serif';
        ctx.fillStyle='#D4AF37'; ctx.shadowColor='#FF9933'; ctx.shadowBlur=20;
        ctx.textAlign='center';
        ctx.fillText('VS', W/2, groundY-110);
        ctx.restore();
      }

      // CLASH text
      if (realFrame>=CLASH && realFrame<CLASH+40){
        const t=realFrame-CLASH;
        const al=Math.min(1,t/6)*Math.max(0,1-(t-20)/20);
        const sc=1+t*0.04;
        ctx.save(); ctx.globalAlpha=al;
        ctx.font='bold '+Math.floor(52*sc)+'px Cinzel,serif';
        ctx.textAlign='center';
        ctx.fillStyle='#FFD700'; ctx.shadowColor='#FF2200'; ctx.shadowBlur=30;
        ctx.fillText('\u2694  CLASH!  \u2694', W/2, H/2-20);
        ctx.restore();
      }

      // Result
      if (realFrame >= RESULT) {
        const t=(realFrame-RESULT)/25;
        this.resultEl.style.opacity = Math.min(t,1).toString();
        this.resultEl.textContent   = aName.en.toUpperCase() + ' TRIUMPHANT!';
      }

      frame++;
      if (frame > TOTAL) {
        this.hide();
        if (onComplete) onComplete();
        this.onComplete = null;
        return;
      }
      this.animFrame = requestAnimationFrame(anim);
    };
    this.animFrame = requestAnimationFrame(anim);
  }
}

// ===== TERRAIN DRAWING HELPERS =====

function _drawSun(ctx, def, W, H) {
  const sx = W*0.78, sy = H*0.18;
  const rg = ctx.createRadialGradient(sx,sy,0,sx,sy,200);
  rg.addColorStop(0, def.sunColor+'DD');
  rg.addColorStop(0.08, def.sunColor+'88');
  rg.addColorStop(0.4, def.sunGlow);
  rg.addColorStop(1,'transparent');
  ctx.fillStyle=rg; ctx.fillRect(0,0,W,H);
}

function _drawMidground(ctx, def, W, H, groundY, f) {
  switch(def.id){
    case 'plains': {
      ctx.fillStyle='#4a3010';
      ctx.beginPath(); ctx.moveTo(0,groundY);
      for(let x=0;x<=W;x+=30){
        ctx.lineTo(x, groundY-50+Math.sin(x*0.015+1.2)*35+Math.sin(x*0.008)*25);
      }
      ctx.lineTo(W,groundY); ctx.lineTo(0,groundY); ctx.fill();
      break;
    }
    case 'forest': {
      ['#1a3010','#254a18'].forEach((col,li)=>{
        ctx.fillStyle=col; ctx.beginPath(); ctx.moveTo(0,groundY);
        for(let x=0;x<=W;x+=15){
          const h=40+li*30+Math.sin(x*(0.05+li*0.03)+f*0.01)*25+Math.abs(Math.sin(x*0.04))*20;
          ctx.lineTo(x,groundY-h);
        }
        ctx.lineTo(W,groundY); ctx.lineTo(0,groundY); ctx.fill();
      });
      break;
    }
    case 'savanna': {
      ctx.fillStyle='#5a3010';
      for(let tx=80;tx<W;tx+=160+Math.sin(tx)*40){
        const th=50+Math.sin(tx*0.03)*20;
        ctx.fillRect(tx-4,groundY-th,8,th);
        ctx.beginPath(); ctx.ellipse(tx,groundY-th-20,35,14,0,0,Math.PI*2); ctx.fill();
      }
      break;
    }
    case 'fortress': {
      ctx.fillStyle='#333344';
      ctx.fillRect(0,groundY-90,W,90);
      for(let x=0;x<W;x+=50){
        ctx.fillStyle='#444455'; ctx.fillRect(x,groundY-130,28,44);
      }
      break;
    }
    case 'volcanic': {
      ctx.fillStyle='#1a0800';
      ctx.beginPath(); ctx.moveTo(0,groundY);
      [0.1,0.25,0.45,0.6,0.78,0.9].forEach((px,i)=>{
        const ph=groundY-100-i*20-Math.abs(Math.sin(px*10))*60;
        ctx.lineTo(W*(px-0.06),groundY-20);
        ctx.lineTo(W*px,ph);
        ctx.lineTo(W*(px+0.07),groundY-15);
      });
      ctx.lineTo(W,groundY); ctx.lineTo(0,groundY); ctx.fill();
      [0.1,0.45,0.78].forEach(px=>{
        const lg=ctx.createLinearGradient(W*px,groundY-60,W*px,groundY);
        lg.addColorStop(0,'rgba(255,60,0,0.4)'); lg.addColorStop(1,'transparent');
        ctx.fillStyle=lg; ctx.fillRect(W*px-30,groundY-60,60,60);
      });
      break;
    }
    case 'ruins': {
      ctx.fillStyle='#252535';
      [0.08,0.2,0.32,0.65,0.78,0.9].forEach((cp,i)=>{
        const ch=90+Math.sin(cp*7)*30;
        ctx.fillRect(W*cp-10,groundY-ch,20,ch);
        if(i%3!==0) ctx.fillRect(W*cp-15,groundY-ch-15,30,15);
      });
      for(let fx=0;fx<W;fx+=80){
        const fg=ctx.createRadialGradient(fx,groundY,0,fx,groundY,100);
        fg.addColorStop(0,'rgba(80,80,180,0.15)'); fg.addColorStop(1,'transparent');
        ctx.fillStyle=fg; ctx.fillRect(fx-100,groundY-80,200,80);
      }
      break;
    }
  }
}

function _drawGroundFX(ctx, def, W, H, groundY, f) {
  if(def.id==='volcanic'){
    ctx.fillStyle='rgba(255,40,0,0.08)';
    for(let i=0;i<5;i++){
      ctx.beginPath();
      ctx.ellipse((i/5)*W+Math.sin(f*0.04+i)*20,groundY+8,60,16,0,0,Math.PI*2);
      ctx.fill();
    }
  }
  if(def.id==='forest'){
    ctx.fillStyle='rgba(50,120,20,0.12)';
    ctx.fillRect(0,groundY,W,H-groundY);
  }
  if(def.id==='ruins'){
    ctx.fillStyle='rgba(60,60,160,0.07)';
    ctx.fillRect(0,groundY,W,H-groundY);
  }
}

function _drawLabels(ctx, aName, dName, W, groundY) {
  ctx.save();
  ctx.font='15px Cinzel,serif';
  ctx.textAlign='center';
  ctx.fillStyle='#D4AF37'; ctx.shadowColor='#FF9933'; ctx.shadowBlur=8;
  ctx.fillText(aName.sa||aName.en, W*0.28, groundY+30);
  ctx.fillText('('+aName.en+')', W*0.28, groundY+50);
  ctx.fillText(dName.sa||dName.en, W*0.72, groundY+30);
  ctx.fillText('('+dName.en+')', W*0.72, groundY+50);
  ctx.restore();
}

// ===== WARRIOR DRAWING =====

function _drawWarrior(ctx, type, bodyCol, armorCol, x, y, frame, facingLeft, dead, realFrame, clashFrame) {
  ctx.save();
  ctx.translate(x, y);
  if (facingLeft) ctx.scale(-1, 1);
  if (dead) {
    ctx.rotate(Math.PI / 2);
    ctx.translate(-30, -20);
  } else {
    const bob = Math.sin(frame * 0.14) * (realFrame < clashFrame ? 4 : 2);
    ctx.translate(0, bob);
  }

  switch(type) {
    case 'pawn':   _wSoldier(ctx, bodyCol, armorCol, frame, dead, realFrame, clashFrame); break;
    case 'knight': _wHorseman(ctx, bodyCol, armorCol, frame, dead, realFrame, clashFrame); break;
    case 'bishop': _wElephant(ctx, bodyCol, armorCol, frame, dead, realFrame, clashFrame); break;
    case 'rook':   _wChariot(ctx, bodyCol, armorCol, frame, dead, realFrame, clashFrame); break;
    case 'queen':  _wCommander(ctx, bodyCol, armorCol, frame, dead, realFrame, clashFrame, true); break;
    case 'king':   _wCommander(ctx, bodyCol, armorCol, frame, dead, realFrame, clashFrame, false); break;
    default:       _wSoldier(ctx, bodyCol, armorCol, frame, dead, realFrame, clashFrame);
  }
  ctx.restore();
}

function _skinColor(bodyCol) {
  return bodyCol.startsWith('#E') ? '#DEB887' : '#A0522D';
}

function _wSoldier(ctx, bc, ac, f, dead, rf, cf) {
  const sc = _skinColor(bc);
  const run = dead ? 0 : (rf < cf ? Math.sin(f*0.18)*12 : 0);
  // Legs
  ctx.fillStyle = bc;
  ctx.fillRect(-8, 20, 7, 28+Math.sin(f*0.18)*5*(dead?0:1));
  ctx.fillRect(2, 20, 7, 28-Math.sin(f*0.18)*5*(dead?0:1));
  // Body
  ctx.fillStyle = ac;
  ctx.fillRect(-15,-10,30,32);
  ctx.strokeStyle = '#8B6914'; ctx.lineWidth=1.5;
  ctx.strokeRect(-15,-10,30,32);
  ctx.beginPath(); ctx.moveTo(-15,5); ctx.lineTo(15,5); ctx.stroke();
  // Arms
  ctx.fillStyle = bc;
  ctx.fillRect(-22,-8,8,22); ctx.fillRect(14,-8,8,22);
  // Head
  ctx.fillStyle = ac;
  ctx.beginPath(); ctx.arc(0,-22,16,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = sc;
  ctx.beginPath(); ctx.arc(4,-20,9,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#000'; ctx.beginPath(); ctx.arc(7,-21,2,0,Math.PI*2); ctx.fill();
  // Helmet crest
  ctx.fillStyle='#FF6600';
  ctx.beginPath(); ctx.moveTo(-6,-36); ctx.lineTo(0,-52); ctx.lineTo(6,-36); ctx.fill();
  // Spear
  ctx.strokeStyle='#8B4513'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(20,-40+run); ctx.lineTo(20,40+run); ctx.stroke();
  ctx.fillStyle='#C0C0C0';
  ctx.beginPath(); ctx.moveTo(15,-40+run); ctx.lineTo(20,-55+run); ctx.lineTo(25,-40+run); ctx.fill();
  // Shield
  ctx.fillStyle = ac;
  ctx.beginPath(); ctx.ellipse(-22,5,12,18,0.2,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='#8B6914'; ctx.lineWidth=1; ctx.stroke();
  // Glow on weapon during attack
  if (rf >= cf-5 && rf < cf+5) {
    ctx.save(); ctx.shadowColor='#FFD700'; ctx.shadowBlur=20;
    ctx.strokeStyle='#FFD700'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(20,-50+run); ctx.lineTo(20,-40+run); ctx.stroke();
    ctx.restore();
  }
}

function _wHorseman(ctx, bc, ac, f, dead, rf, cf) {
  const gallop = dead ? 0 : Math.sin(f*0.22)*12;
  // Horse body
  ctx.fillStyle = dead?'#6B4423':'#8B6914';
  ctx.beginPath(); ctx.ellipse(0,20,50,28,0,0,Math.PI*2); ctx.fill();
  // Legs
  ctx.strokeStyle = dead?'#6B4423':'#8B6914'; ctx.lineWidth=8;
  [-30,-14,14,30].forEach((lx,i)=>{
    ctx.beginPath();
    const lb=Math.sin(f*0.22+i*1.5)*(dead?0:14);
    ctx.moveTo(lx,40); ctx.lineTo(lx+lb,76); ctx.stroke();
  });
  // Horse head
  ctx.fillStyle = dead?'#6B4423':'#8B6914';
  ctx.beginPath(); ctx.ellipse(55,0,22,16,-0.5,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#000'; ctx.beginPath(); ctx.arc(65,-4,3,0,Math.PI*2); ctx.fill();
  // Mane
  ctx.fillStyle='#4A3000';
  for(let i=0;i<5;i++){
    ctx.beginPath(); ctx.moveTo(10+i*8,-15+gallop); ctx.lineTo(5+i*8,-5+gallop); ctx.lineTo(15+i*8,-5+gallop); ctx.closePath(); ctx.fill();
  }
  // Rider
  ctx.fillStyle = ac; ctx.fillRect(-12,-40,24,35);
  ctx.fillStyle = ac; ctx.beginPath(); ctx.arc(0,-52,14,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = _skinColor(bc); ctx.beginPath(); ctx.arc(4,-50,8,0,Math.PI*2); ctx.fill();
  // Sword
  ctx.strokeStyle='#C0C0C0'; ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(18,-38); ctx.lineTo(40,-75+gallop); ctx.stroke();
  ctx.fillStyle='#FFD700'; ctx.fillRect(14,-42,8,6);
  if(rf>=cf-5&&rf<cf+8){ctx.save();ctx.shadowColor='#FFD700';ctx.shadowBlur=22;ctx.strokeStyle='#FFD700';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(30,-55+gallop);ctx.lineTo(40,-75+gallop);ctx.stroke();ctx.restore();}
}

function _wElephant(ctx, bc, ac, f, dead, rf, cf) {
  const sway = dead?0:Math.sin(f*0.08)*5;
  ctx.fillStyle='#696969';
  ctx.beginPath(); ctx.ellipse(0,20,55,45,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#555';
  [-32,-12,12,32].forEach((lx,i)=>{
    const lh=dead?0:Math.sin(f*0.1+i*1.5)*6;
    ctx.fillRect(lx-6,55,12,22+lh);
  });
  ctx.fillStyle='#696969'; ctx.beginPath(); ctx.ellipse(50,-10,30,28,-0.3,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='#555'; ctx.lineWidth=10;
  ctx.beginPath(); ctx.moveTo(72,0);
  const ts=Math.sin(f*0.08+1)*20;
  ctx.bezierCurveTo(90,20,85+ts,50,70+ts,65); ctx.stroke();
  ctx.strokeStyle='#FFFFF0'; ctx.lineWidth=5;
  ctx.beginPath(); ctx.moveTo(68,5); ctx.quadraticCurveTo(90,15,85,28); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(68,15); ctx.quadraticCurveTo(90,22,82,35); ctx.stroke();
  ctx.fillStyle = ac; ctx.fillRect(-30,-35,55,18); ctx.fillRect(-28,-52,50,18);
  ctx.fillStyle = bc; ctx.fillRect(-10,-70,18,20);
  ctx.fillStyle = ac; ctx.beginPath(); ctx.arc(0,-78,12,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#000'; ctx.beginPath(); ctx.arc(60,-16,4,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(61,-17,1.5,0,Math.PI*2); ctx.fill();
  if(rf>=cf-5&&rf<cf+8){ctx.save();ctx.shadowColor='#FF9933';ctx.shadowBlur=24;ctx.strokeStyle='#FF9933';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(72,0);ctx.lineTo(90,-10);ctx.stroke();ctx.restore();}
}

function _wChariot(ctx, bc, ac, f, dead, rf, cf) {
  const roll=dead?0:f*0.12;
  const drawWheel=(wx,wy)=>{
    ctx.strokeStyle='#8B6914'; ctx.lineWidth=6;
    ctx.beginPath(); ctx.arc(wx,wy,30,0,Math.PI*2); ctx.stroke();
    ctx.lineWidth=3;
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2+roll; ctx.beginPath(); ctx.moveTo(wx,wy); ctx.lineTo(wx+Math.cos(a)*28,wy+Math.sin(a)*28); ctx.stroke();}
    ctx.fillStyle='#D4AF37'; ctx.beginPath(); ctx.arc(wx,wy,6,0,Math.PI*2); ctx.fill();
  };
  drawWheel(-35,40); drawWheel(35,40);
  ctx.strokeStyle='#8B4513'; ctx.lineWidth=8; ctx.beginPath(); ctx.moveTo(-35,40); ctx.lineTo(35,40); ctx.stroke();
  ctx.fillStyle=ac; ctx.fillRect(-42,-20,84,62);
  ctx.fillStyle=bc; ctx.fillRect(-38,-16,76,55);
  ctx.strokeStyle='#FFD700'; ctx.lineWidth=2; ctx.strokeRect(-42,-20,84,62);
  for(let i=0;i<5;i++){ctx.fillStyle=ac; ctx.fillRect(-40+i*18,-38,12,20);}
  ctx.fillStyle='#8B6914';
  [-25,25].forEach(hx=>{
    ctx.beginPath(); ctx.ellipse(hx+55,15,25,16,0,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx+85,0,14,10,-0.4,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='#8B6914'; ctx.lineWidth=6;
    [-14,-4,6,16].forEach((lx,i)=>{
      const lb=Math.sin(f*0.2+i*1.5)*(dead?0:8);
      ctx.beginPath(); ctx.moveTo(hx+50+lx,28); ctx.lineTo(hx+50+lx+lb,50); ctx.stroke();
    });
  });
  ctx.fillStyle=ac; ctx.fillRect(-12,-58,22,40);
  ctx.fillStyle=ac; ctx.beginPath(); ctx.arc(2,-68,14,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='#8B4513'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.arc(20,-60,22,-Math.PI*0.7,Math.PI*0.3); ctx.stroke();
  ctx.strokeStyle='#C0C0C0'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(10,-72); ctx.lineTo(42,-52); ctx.stroke();
  if(rf>=cf-5&&rf<cf+8){ctx.save();ctx.shadowColor='#CCCCFF';ctx.shadowBlur=18;ctx.strokeStyle='#CCCCFF';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(10,-72);ctx.lineTo(42,-52);ctx.stroke();ctx.restore();}
}

function _wCommander(ctx, bc, ac, f, dead, rf, cf, isQueen) {
  const sc=_skinColor(bc);
  const bob=dead?0:Math.sin(f*0.1)*4;
  ctx.fillStyle=ac; ctx.fillRect(-18,20,36,30);
  ctx.fillStyle=bc;
  ctx.beginPath(); ctx.moveTo(-20,15);
  for(let i=0;i<=8;i++){ctx.lineTo(-20+i*5,15+Math.sin(i+f*0.05)*4);}
  ctx.lineTo(20,50); ctx.lineTo(-20,50); ctx.closePath(); ctx.fill();
  ctx.fillStyle=ac; ctx.fillRect(-16,-25,32,42);
  ctx.strokeStyle='#FFD700'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.arc(0,-8,12,0,Math.PI*2); ctx.stroke();
  ctx.fillStyle=bc; ctx.fillRect(-25,-22,10,30); ctx.fillRect(15,-22,10,30);
  ctx.fillStyle=sc; ctx.fillRect(-6,-35,12,12);
  ctx.fillStyle=sc; ctx.beginPath(); ctx.arc(0,-48,16,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#000'; ctx.beginPath(); ctx.arc(5,-50,2.5,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='#000'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.moveTo(1,-55); ctx.lineTo(10,-53); ctx.stroke();
  if(isQueen){
    ctx.fillStyle='#FFD700'; ctx.fillRect(-18,-68,36,10);
    for(let i=0;i<5;i++){const cx=-16+i*8; ctx.beginPath(); ctx.moveTo(cx,-68); ctx.lineTo(cx+4,-84); ctx.lineTo(cx+8,-68); ctx.fill();}
    ctx.fillStyle='#FF0080'; ctx.beginPath(); ctx.arc(0,-74,5,0,Math.PI*2); ctx.fill();
  } else {
    ctx.fillStyle=ac; ctx.beginPath(); ctx.arc(0,-58,20,Math.PI,0); ctx.fill(); ctx.fillRect(-20,-62,40,6);
    ctx.fillStyle='#FFD700'; ctx.beginPath(); ctx.arc(0,-72,8,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#FF0000'; ctx.beginPath(); ctx.arc(0,-72,4,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='#FF9933'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(0,-78); ctx.bezierCurveTo(10,-95,20,-100,15,-115+bob*2); ctx.stroke();
  }
  const wb=dead?0:Math.sin(f*0.15)*10;
  ctx.strokeStyle='#C0C0C0'; ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(22,-15+wb); ctx.lineTo(50,-55+wb); ctx.stroke();
  ctx.fillStyle='#FFD700';
  ctx.beginPath(); ctx.moveTo(42,-60+wb); ctx.lineTo(50,-55+wb); ctx.lineTo(45,-48+wb); ctx.fill();
  if(rf>=cf-5&&rf<cf+8){
    ctx.save(); ctx.shadowColor=isQueen?'#FF00FF':'#FFD700'; ctx.shadowBlur=28;
    ctx.strokeStyle=isQueen?'#FF88FF':'#FFD700'; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(32,-42+wb); ctx.lineTo(50,-55+wb); ctx.stroke();
    ctx.restore();
  }
}

window.BattleScenes = BattleScenes;
