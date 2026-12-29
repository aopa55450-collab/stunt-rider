(() => {
  const VEHICLES = [
    { id:'welt', name:'🚲 Welt Rocket 2.0', type:'bike',
      maxSpeedFlat:35, maxSpeedDownhill:50, accelRate:14.5,
      minStuntSpeed:10, liftLow:68, liftHigh:125, brakeDrop:185, allowManual:true },
    { id:'yz450', name:'🏍 Yamaha YZ450', type:'moto',
      maxSpeedFlat:125, maxSpeedDownhill:142, accelRate:44.0,
      minStuntSpeed:15, liftLow:82, liftHigh:148, brakeDrop:215, allowManual:false }
  ];

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  let vehicleIdx = 0, mode = 'none', isPaused = false, isRunning = false, isCrashed = false;
  let speed = 0, distance = 0, wheelieAngle = 0, wheelRotation = 0, crankAngle = 0;
  let currentTilt = 0, currentYOffset = 0;
  const controls = { gas:false, brake:false };
  const cars = [ {x:650, speed:32, color:'#10b981'}, {x:1150, speed:26, color:'#f59e0b'} ];

  function getRoadProfile(d) {
    const cycle = ((d % 500) + 500) % 500;
    if (cycle < 420) return { yOffset:0, slopeDeg:0, distToBridge: Math.ceil(420-cycle) };
    const bp = cycle - 420, h = 68;
    if (bp < 40) { const t = bp/40; return { yOffset:-Math.sin(t*Math.PI/2)*h, slopeDeg:-14*Math.cos(t*Math.PI/2), distToBridge:0 }; }
    const t = (bp-40)/40;
    return { yOffset:-Math.cos(t*Math.PI/2)*h, slopeDeg:14*Math.sin(t*Math.PI/2), distToBridge:0 };
  }

  let lastTime = performance.now();

  function update(dt) {
    if (isPaused || isCrashed || !isRunning) return;
    const v = VEHICLES[vehicleIdx];
    const road = getRoadProfile(distance);
    const isUphill = road.slopeDeg < -2, isDownhill = road.slopeDeg > 2;
    const currentMax = isDownhill ? v.maxSpeedDownhill : v.maxSpeedFlat;

    if (isUphill) speed -= 9.5*dt; else if (isDownhill) speed += 14.0*dt;

    if (controls.gas && mode !== 'manual' && mode !== 'flamingo') {
      const climbBoost = isUphill ? 14.0 : 0;
      const angleFactor = wheelieAngle > 55 ? 0.35 : 1.0;
      speed += (v.accelRate * angleFactor + climbBoost) * dt;
    } else {
      speed -= (1.8 + speed * 0.025) * dt;
    }

    if (mode !== 'none' && wheelieAngle > 10) {
      if (wheelieAngle >= 50 && wheelieAngle <= 55) speed += 1.6*dt;
      else if (wheelieAngle > 55) speed -= ((wheelieAngle-55)*0.14)*dt;
    }

    if (controls.brake) speed -= (v.type==='moto'?58:34) * dt;
    speed = Math.max(0, Math.min(currentMax, speed));

    const speedMs = speed/3.6;
    distance += speedMs*dt;
    wheelRotation += speedMs*dt*2.8;
    if (controls.gas && v.type==='bike' && mode!=='manual' && mode!=='flamingo') crankAngle += (4+speed*0.25)*dt;

    if (mode === 'none') {
      wheelieAngle = Math.max(0, wheelieAngle - 160*dt);
    } else {
      if (controls.gas) {
        if (speed < 3) wheelieAngle += 35*dt;
        else { const ls = wheelieAngle<50 ? v.liftLow : v.liftHigh; wheelieAngle += ls*dt; }
      }
      if (controls.brake) wheelieAngle -= v.brakeDrop*dt;
      if (!controls.gas && wheelieAngle>0 && wheelieAngle<45) wheelieAngle -= (26+(45-wheelieAngle)*0.65)*dt;
      if (!controls.gas && !controls.brake && wheelieAngle>=45 && wheelieAngle<=62) wheelieAngle += Math.sin(performance.now()*0.005)*3.5*dt;
      if (wheelieAngle>68 && speed<v.minStuntSpeed && !controls.brake) wheelieAngle += 45*dt;
      wheelieAngle = Math.max(0, wheelieAngle);
      if (wheelieAngle >= 130) { wheelieAngle = 130; triggerCrash('ПЕРЕВОРОТ НАЗАД!'); }
    }

    const targetTilt = road.slopeDeg - wheelieAngle;
    currentTilt += (targetTilt - currentTilt) * 0.12;
    const targetYOffset = road.yOffset;
    currentYOffset += (targetYOffset - currentYOffset) * 0.15;

    cars.forEach(car => { car.x -= (car.speed/3.6 + speedMs)*14*dt; if (car.x<-180) car.x = 920+Math.random()*350; });

    document.getElementById('speedVal').textContent = speed.toFixed(1);
    document.getElementById('angleVal').textContent = Math.round(wheelieAngle)+'°';
    document.getElementById('bridgeVal').textContent = road.distToBridge===0?'На мосту':road.distToBridge+'м';
    const tn = {none:'—', wheelie:'Вилли', manual:'Мэнуал', handrag:'Хендраг', flamingo:'Фламинго'};
    document.getElementById('trickVal').textContent = tn[mode]||'—';
  }

  function drawCityBackground() {
    ctx.fillStyle = '#161a22'; ctx.fillRect(0,0,canvas.width,canvas.height);
    const farShift = (distance*4)%400;
    ctx.fillStyle = '#1f2530';
    for (let i=-1;i<4;i++) { const bx=i*400-farShift;
      ctx.fillRect(bx+20,140,75,240); ctx.fillRect(bx+115,95,95,285);
      ctx.fillRect(bx+230,165,80,215); ctx.fillRect(bx+325,115,65,265);
    }
    const nearShift = (distance*10)%480;
    for (let i=-1;i<3;i++) { const bx=i*480-nearShift;
      ctx.fillStyle='#262d3a';
      ctx.fillRect(bx+30,180,110,200); ctx.fillRect(bx+170,130,130,250); ctx.fillRect(bx+330,195,115,185);
      ctx.fillStyle='#3b4456';
      for (let wy=150;wy<340;wy+=28) { ctx.fillRect(bx+190,wy,14,16); ctx.fillRect(bx+220,wy,14,16); ctx.fillRect(bx+250,wy,14,16); }
    }
  }

  function drawRoadAndBridge() {
    const baseRoadY = 385;
    ctx.beginPath(); ctx.moveTo(0,canvas.height);
    for (let sx=0;sx<=canvas.width;sx+=16) { const worldM=distance+(sx-230)/14; const prof=getRoadProfile(worldM); ctx.lineTo(sx,baseRoadY+prof.yOffset); }
    ctx.lineTo(canvas.width,canvas.height); ctx.closePath();
    ctx.fillStyle='#2c313c'; ctx.fill();

    ctx.beginPath();
    for (let sx=0;sx<=canvas.width;sx+=16) { const worldM=distance+(sx-230)/14; const prof=getRoadProfile(worldM); if(sx===0)ctx.moveTo(sx,baseRoadY+prof.yOffset); else ctx.lineTo(sx,baseRoadY+prof.yOffset); }
    ctx.strokeStyle='#64748b'; ctx.lineWidth=4; ctx.stroke();

    ctx.fillStyle='#94a3b8';
    for (let sx=0;sx<=canvas.width;sx+=12) {
      const worldM=distance+(sx-230)/14;
      if (Math.floor(worldM*0.5)%2===0) { const prof=getRoadProfile(worldM); ctx.fillRect(sx,baseRoadY+prof.yOffset+28,10,4); }
    }
  }

  function drawFlamingoCars() {
    const baseRoadY=385;
    cars.forEach(car => {
      const worldM=distance+(car.x-230)/14; const prof=getRoadProfile(worldM); const cy=baseRoadY+prof.yOffset+12;
      ctx.save(); ctx.translate(car.x,cy); ctx.rotate((prof.slopeDeg*Math.PI)/180);
      ctx.fillStyle=car.color;
      ctx.beginPath(); ctx.roundRect(-55,-34,110,24,8); ctx.fill();
      ctx.beginPath(); ctx.roundRect(-34,-54,64,24,8); ctx.fill();
      ctx.fillStyle='#1e293b'; ctx.fillRect(-26,-49,22,14); ctx.fillRect(2,-49,22,14);
      ctx.fillStyle='#0f172a'; ctx.beginPath(); ctx.arc(-32,-8,12,0,Math.PI*2); ctx.arc(32,-8,12,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle='#fb7185'; ctx.lineWidth=3; ctx.beginPath(); ctx.moveTo(0,-54); ctx.lineTo(0,-68); ctx.stroke();
      ctx.fillStyle='#f43f5e'; ctx.beginPath(); ctx.ellipse(-2,-72,11,6,0,0,Math.PI*2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-10,-72); ctx.quadraticCurveTo(-18,-88,-11,-92); ctx.stroke();
      ctx.beginPath(); ctx.arc(-10,-92,3.5,0,Math.PI*2); ctx.fill();
      ctx.restore();
    });
  }

  function drawWheel(x,y,radius,isMoto) {
    ctx.save(); ctx.translate(x,y); ctx.rotate(wheelRotation);
    ctx.beginPath(); ctx.arc(0,0,radius,0,Math.PI*2); ctx.strokeStyle='#090a0d'; ctx.lineWidth=isMoto?11:8; ctx.stroke();
    ctx.beginPath(); ctx.arc(0,0,radius-5,0,Math.PI*2); ctx.strokeStyle=isMoto?'#38bdf8':'#334155'; ctx.lineWidth=2.5; ctx.stroke();
    ctx.strokeStyle='#94a3b8'; ctx.lineWidth=1.2;
    for (let i=0;i<6;i++) { const a=(i*Math.PI)/3; ctx.beginPath(); ctx.moveTo(Math.cos(a)*-(radius-6),Math.sin(a)*-(radius-6)); ctx.lineTo(Math.cos(a)*(radius-6),Math.sin(a)*(radius-6)); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0,0,11,0,Math.PI*2); ctx.strokeStyle='#cbd5e1'; ctx.lineWidth=2; ctx.stroke();
    ctx.restore();
  }

  function drawBikeAndRider() {
    const v = VEHICLES[vehicleIdx];
    const isMoto = v.type==='moto';
    const bikeX = 230;
    const roadProf = getRoadProfile(distance);
    const wheelRadius = isMoto ? 31 : 33;
    const pivotY = 385 + currentYOffset - wheelRadius;

    // Дуга угла станта
    if (wheelieAngle > 3) {
      ctx.save(); ctx.translate(bikeX,pivotY);
      const startRad = (currentTilt + wheelieAngle) * Math.PI / 180;
      const endRad = currentTilt * Math.PI / 180;
      ctx.beginPath(); ctx.moveTo(0,0); ctx.arc(0,0,115,endRad,startRad); ctx.closePath();
      ctx.fillStyle='rgba(148,163,184,0.16)'; ctx.fill();
      ctx.fillStyle='rgba(30,41,59,0.88)'; ctx.beginPath(); ctx.roundRect(122,-48,52,26,6); ctx.fill();
      ctx.fillStyle='#f8fafc'; ctx.font='bold 13px system-ui'; ctx.fillText(Math.round(wheelieAngle)+'°',134,-30);
      ctx.restore();
    }

    ctx.save(); ctx.translate(bikeX,pivotY);
    const totalTiltRad = (currentTilt * Math.PI) / 180;
    ctx.rotate(totalTiltRad);
    const wheelbase = isMoto ? 128 : 122;
    drawWheel(0,0,wheelRadius,isMoto); drawWheel(wheelbase,0,wheelRadius,isMoto);

    if (!isMoto) {
      ctx.strokeStyle='#0d0f12'; ctx.lineWidth=6; ctx.lineCap='round';
      ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(48,-2); ctx.lineTo(35,-58); ctx.closePath(); ctx.stroke();
      ctx.lineWidth=7; ctx.beginPath(); ctx.moveTo(48,-2); ctx.lineTo(96,-54); ctx.lineTo(35,-58); ctx.stroke();
      ctx.strokeStyle='#181b20'; ctx.lineWidth=6; ctx.beginPath(); ctx.moveTo(94,-66); ctx.lineTo(wheelbase,0); ctx.stroke();
      ctx.fillStyle='#090a0d'; ctx.beginPath(); ctx.roundRect(20,-72,26,7,3); ctx.fill();
      ctx.fillStyle='#1e293b'; ctx.beginPath(); ctx.arc(48,-2,8,0,Math.PI*2); ctx.fill();
    } else {
      ctx.strokeStyle='#cbd5e1'; ctx.lineWidth=6; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(52,-8); ctx.lineTo(92,-62); ctx.stroke();
      ctx.fillStyle='#334155'; ctx.beginPath(); ctx.roundRect(45,-36,34,28,5); ctx.fill();
      ctx.strokeStyle='#94a3b8'; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(74,-26); ctx.lineTo(18,-46); ctx.stroke();
      ctx.fillStyle='#1d4ed8'; ctx.beginPath(); ctx.moveTo(12,-52); ctx.lineTo(88,-66); ctx.lineTo(96,-46); ctx.lineTo(35,-44); ctx.closePath(); ctx.fill();
      ctx.fillStyle='#2563eb'; ctx.beginPath(); ctx.moveTo(96,-62); ctx.lineTo(132,-52); ctx.lineTo(96,-54); ctx.closePath(); ctx.fill();
      ctx.strokeStyle='#eab308'; ctx.lineWidth=6; ctx.beginPath(); ctx.moveTo(94,-70); ctx.lineTo(wheelbase,0); ctx.stroke();
      ctx.fillStyle='#1e3a8a'; ctx.beginPath(); ctx.roundRect(22,-64,48,9,4); ctx.fill();
    }

    // РАЙДЕР — позиция плеча и бедра в ЛОКАЛЬНЫХ координатах велика
    const hipX = mode==='manual' ? 22 : (mode==='flamingo' ? 28 : 34);
    const hipY = isMoto ? -66 : -74;
    const leanBack = mode==='manual' ? 16 : (mode==='handrag' ? 20 : 6);
    const shoulderX = hipX + 26 - leanBack;
    const shoulderY = hipY - 38;
    const barX = 94, barY = isMoto ? -74 : -70;

    // Переводим плечо в МИРОВЫЕ координаты (для руки хендрага)
    const cosT = Math.cos(totalTiltRad);
    const sinT = Math.sin(totalTiltRad);
    const worldShoulderX = bikeX + shoulderX * cosT - shoulderY * sinT;
    const worldShoulderY = pivotY + shoulderX * sinT + shoulderY * cosT;

    ctx.strokeStyle='#1e293b'; ctx.lineWidth=9; ctx.lineCap='round'; ctx.lineJoin='round';

    if (mode==='flamingo') {
      // ФЛАМИНГО: райдер откинут назад, одна нога на седле, другая вытянута назад
      // Нога на седле
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(hipX - 5, hipY + 5);
      ctx.lineTo(20, -68); // стопа на седле
      ctx.stroke();
      // Вторая нога вытянута назад (за спину)
      ctx.beginPath();
      ctx.moveTo(hipX, hipY);
      ctx.lineTo(hipX - 30, hipY + 10);
      ctx.lineTo(hipX - 50, hipY + 25);
      ctx.stroke();
      // Ботинок
      ctx.fillStyle='#f8fafc';
      ctx.fillRect(hipX - 55, hipY + 22, 12, 7);
    } else if (!isMoto && mode!=='manual') {
      const pedalX=48+Math.cos(crankAngle)*13, pedalY=-2+Math.sin(crankAngle)*13;
      const kneeX=(hipX+pedalX)*0.5+14, kneeY=(hipY+pedalY)*0.5-4;
      ctx.beginPath(); ctx.moveTo(hipX,hipY); ctx.lineTo(kneeX,kneeY); ctx.lineTo(pedalX,pedalY); ctx.stroke();
      ctx.fillStyle='#f8fafc'; ctx.fillRect(pedalX-4,pedalY-3,13,6);
    } else {
      const pegX=isMoto?56:48, pegY=isMoto?-12:-2;
      const kneeX=(hipX+pegX)*0.5+15, kneeY=(hipY+pegY)*0.5-3;
      ctx.beginPath(); ctx.moveTo(hipX,hipY); ctx.lineTo(kneeX,kneeY); ctx.lineTo(pegX,pegY); ctx.stroke();
      ctx.fillStyle='#f8fafc'; ctx.fillRect(pegX-4,pegY-3,13,6);
    }

    // Торс — для фламинго откинут назад сильнее
    const torsoLean = mode==='flamingo' ? -8 : 0;
    ctx.strokeStyle=isMoto?'#2563eb':'#e11d48'; ctx.lineWidth=14;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(shoulderX + torsoLean, shoulderY);
    ctx.stroke();

    // РУКИ
    if (mode==='handrag') {
      // Одна рука на руле (в локальных координатах)
      ctx.strokeStyle='#fde047';
      ctx.lineWidth=7;
      ctx.beginPath(); ctx.moveTo(shoulderX,shoulderY); ctx.lineTo(barX,barY); ctx.stroke();
      // Вторая рука — рисуется в МИРОВЫХ координатах, тянется К АСФАЛЬТУ (вниз)
      // Асфальт примерно на уровне pivotY + wheelRadius
      const groundY = pivotY + wheelRadius + 5;
      const handEndX = worldShoulderX - 15; // чуть назад
      const handEndY = groundY; // до асфальта
      ctx.strokeStyle='#f8fafc';
      ctx.lineWidth=7;
      ctx.beginPath();
      ctx.moveTo(worldShoulderX, worldShoulderY);
      ctx.lineTo(handEndX, handEndY);
      ctx.stroke();
      // Ладонь
      ctx.fillStyle='#f8fafc';
      ctx.beginPath(); ctx.arc(handEndX, handEndY, 5, 0, Math.PI*2); ctx.fill();
    } else if (mode==='flamingo') {
      // Фламинго — одна рука на руле, вторая откинута назад-вверх
      ctx.strokeStyle='#fde047';
      ctx.lineWidth=7;
      ctx.beginPath(); ctx.moveTo(shoulderX,shoulderY); ctx.lineTo(barX,barY); ctx.stroke();
      // Вторая рука назад-вверх (как на фото)
      ctx.strokeStyle='#fde047';
      ctx.beginPath();
      ctx.moveTo(shoulderX, shoulderY);
      ctx.lineTo(shoulderX - 25, shoulderY - 20);
      ctx.stroke();
    } else {
      // Обе руки на руле
      ctx.strokeStyle='#fde047';
      ctx.lineWidth=7;
      ctx.beginPath(); ctx.moveTo(shoulderX,shoulderY); ctx.lineTo((shoulderX+barX)*0.5,shoulderY+5); ctx.lineTo(barX,barY); ctx.stroke();
    }

    // Голова
    const headX = shoulderX + 5 + (mode==='flamingo' ? -5 : 0);
    const headY = shoulderY - 16;
    ctx.fillStyle='#fde047'; ctx.beginPath(); ctx.arc(headX,headY,9,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#0f172a'; ctx.beginPath(); ctx.arc(headX,headY-2,10.5,Math.PI,0); ctx.fill();
    ctx.fillStyle='#38bdf8'; ctx.fillRect(headX+2,headY-4,8,4);

    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05,(now-lastTime)/1000); lastTime=now;
    update(dt);
    if (isRunning && !isPaused) { drawCityBackground(); drawRoadAndBridge(); drawFlamingoCars(); drawBikeAndRider(); }
    requestAnimationFrame(loop);
  }

  const trickButtons = Array.from(document.querySelectorAll('.trick-btn'));
  const btnManual = document.getElementById('btnManual');
  function updateVehicleUI() {
    const v = VEHICLES[vehicleIdx];
    document.getElementById('vehicleName').textContent = v.name;
    btnManual.disabled = !v.allowManual;
    if (!v.allowManual && mode==='manual') setMode('wheelie');
  }
  function setMode(m) {
    const v = VEHICLES[vehicleIdx];
    if (m==='manual' && !v.allowManual) return;
    mode = m;
    trickButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.mode===mode));
    if (mode!=='none' && wheelieAngle<12 && speed>4) wheelieAngle = 15;
  }
  trickButtons.forEach(btn => btn.addEventListener('pointerdown', e => { e.preventDefault(); if(isCrashed)return; setMode(btn.dataset.mode); }));

  const mainMenu=document.getElementById('mainMenu'), garageScreen=document.getElementById('garageScreen'), gameLayout=document.getElementById('gameLayout');
  document.querySelector('[data-action="play"]').addEventListener('click', () => {
    mainMenu.style.display='none'; garageScreen.classList.remove('active');
    document.getElementById('settingsBtn').classList.add('hidden');
    gameLayout.classList.add('active');
    isRunning=true; isPaused=false; isCrashed=false; lastTime=performance.now();
    currentTilt = 0; currentYOffset = 0;
    updateVehicleUI();
  });
  document.querySelector('[data-action="garage"]').addEventListener('click', () => { mainMenu.style.display='none'; garageScreen.classList.add('active'); updateSelectedCard(); });
  document.getElementById('backBtn').addEventListener('click', () => { garageScreen.classList.remove('active'); mainMenu.style.display='flex'; });
  document.getElementById('settingsBtn').addEventListener('click', () => alert('Настройки будут здесь!'));
  document.querySelectorAll('.vehicle-card').forEach(card => card.addEventListener('click', () => { vehicleIdx=parseInt(card.dataset.vehicle); updateSelectedCard(); }));
  function updateSelectedCard() { document.querySelectorAll('.vehicle-card').forEach(card => card.classList.toggle('selected', parseInt(card.dataset.vehicle)===vehicleIdx)); }

  document.getElementById('prevVehicle').addEventListener('pointerdown', e => { e.preventDefault(); vehicleIdx=(vehicleIdx-1+VEHICLES.length)%VEHICLES.length; resetGame(); updateVehicleUI(); });
  document.getElementById('nextVehicle').addEventListener('pointerdown', e => { e.preventDefault(); vehicleIdx=(vehicleIdx+1)%VEHICLES.length; resetGame(); updateVehicleUI(); });
  function togglePause() { isPaused=!isPaused; document.getElementById('pauseOverlay').classList.toggle('active',isPaused); document.getElementById('pauseBtnSmall').textContent = isPaused?'▶ ИГРАТЬ':'❚❚ ПАУЗА'; }
  document.getElementById('pauseBtnSmall').addEventListener('click', togglePause);
  document.getElementById('resumeBtn').addEventListener('click', () => { isPaused=false; document.getElementById('pauseOverlay').classList.remove('active'); document.getElementById('pauseBtnSmall').textContent='❚❚ ПАУЗА'; lastTime=performance.now(); });
  document.getElementById('toMenuBtn').addEventListener('click', () => { isRunning=false; isPaused=false; gameLayout.classList.remove('active'); mainMenu.style.display='flex'; document.getElementById('settingsBtn').classList.remove('hidden'); });
  document.getElementById('restartBtn').addEventListener('click', resetGame);

  function triggerCrash(r) { isCrashed=true; document.getElementById('crashReason').textContent=r; document.getElementById('crashBanner').classList.add('active'); }
  function resetGame() { isCrashed=false; speed=0; wheelieAngle=0; currentTilt=0; currentYOffset=0; document.getElementById('crashBanner').classList.remove('active'); }

  function bindHold(el,key) {
    const s=e=>{e.preventDefault();controls[key]=true;el.classList.add('pressed');};
    const e2=e=>{e.preventDefault();controls[key]=false;el.classList.remove('pressed');};
    el.addEventListener('pointerdown',s); el.addEventListener('pointerup',e2); el.addEventListener('pointerleave',e2); el.addEventListener('pointercancel',e2);
  }
  bindHold(document.getElementById('gasBtn'),'gas');
  bindHold(document.getElementById('brakeBtn'),'brake');

  window.addEventListener('keydown', e => {
    if (e.code==='Escape') { if(isRunning) togglePause(); return; }
    if (e.code==='ArrowRight'||e.code==='KeyD'||e.code==='Space') { controls.gas=true; document.getElementById('gasBtn').classList.add('pressed'); }
    if (e.code==='ArrowLeft'||e.code==='KeyA') { controls.brake=true; document.getElementById('brakeBtn').classList.add('pressed'); }
    if (e.code==='Digit1') setMode('none');
    if (e.code==='Digit2') setMode('wheelie');
    if (e.code==='Digit3') setMode('handrag');
    if (e.code==='Digit4') setMode('manual');
    if (e.code==='Digit5') setMode('flamingo');
  });
  window.addEventListener('keyup', e => {
    if (e.code==='ArrowRight'||e.code==='KeyD'||e.code==='Space') { controls.gas=false; document.getElementById('gasBtn').classList.remove('pressed'); }
    if (e.code==='ArrowLeft'||e.code==='KeyA') { controls.brake=false; document.getElementById('brakeBtn').classList.remove('pressed'); }
  });

  requestAnimationFrame(loop);
})();