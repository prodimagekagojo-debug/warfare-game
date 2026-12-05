'use strict';

// ================================================================
// WARFARE FPS v2.0 - Full AI + Squad System + Blood + Minimap
// ================================================================

let scene, camera, renderer;
let player, playerSide = 'ALPHA';
let allies = [], enemies = [];
let bullets = [], bloodParticles = [];
let mapObjects = [];
let squadCommand = 'follow';
let keys = {};
let hp = 100, maxHp = 100;
let ammo = 30, maxAmmo = 30, reserve = 270;
let kills = 0, allyKills = 0;
let lastShot = 0, reloading = false;
let pitch = 0, yaw = 0;
let gameActive = false;
let surrenderPending = null;
let minimapCtx = null;
const MAP_SIZE = 200;

function startGame(side) {
  playerSide = side;
  document.getElementById('menu').style.display = 'none';
  document.getElementById('hud').style.display = 'block';
  document.getElementById('health-bar-wrap').style.display = 'block';
  document.getElementById('ammo-display').style.display = 'block';
  document.getElementById('minimap').style.display = 'block';
  document.getElementById('crosshair').style.display = 'block';
  document.getElementById('controls-hint').style.display = 'block';
  document.getElementById('side-indicator').innerHTML =
    `<span style="color:${side==='ALPHA'?'#00aaff':'#ff3333'};letter-spacing:2px;font-family:Courier New">&#9641; ${side}</span>`;
  initThreeJS();
}

function initThreeJS() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87ceeb);
  scene.fog = new THREE.Fog(0x87ceeb, 50, 160);

  camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 300);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  document.body.appendChild(renderer.domElement);
  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.top = '0';
  renderer.domElement.style.left = '0';
  renderer.domElement.style.zIndex = '1';

  const amb = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(amb);
  const dir = new THREE.DirectionalLight(0xffffff, 1.0);
  dir.position.set(50, 100, 50);
  dir.castShadow = true;
  scene.add(dir);

  buildMap();
  spawnPlayer();
  spawnAllies(5);
  spawnEnemies(15);

  minimapCtx = document.getElementById('minimap').getContext('2d');

  document.addEventListener('click', () => {
    if (gameActive) renderer.domElement.requestPointerLock();
  });
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (e.code === 'KeyR' && !reloading) reload();
    if (e.code === 'KeyF') fire();
    if (e.code === 'KeyG') showCommandMenu();
    if (e.code === 'Tab') { e.preventDefault(); showStats(); }
  });
  document.addEventListener('keyup', e => { delete keys[e.code]; });
  document.addEventListener('click', e => {
    if (gameActive && e.target === renderer.domElement) fire();
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth/window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  gameActive = true;
  animate();
}

function buildMap() {
  // Ground - green field
  const groundGeo = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, 20, 20);
  const groundMat = new THREE.MeshLambertMaterial({ color: 0x4a7b3f });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Trenches (dark brown dug-in rectangles)
  const trenchPos = [
    { x: -20, z: 0, w: 5, l: 40 },
    { x: 20, z: -10, w: 5, l: 40 },
    { x: 0, z: 30, w: 40, l: 5 },
    { x: -35, z: -30, w: 4, l: 30 },
    { x: 40, z: 25, w: 4, l: 25 },
  ];
  trenchPos.forEach(t => {
    const geo = new THREE.BoxGeometry(t.w, 1.2, t.l);
    const mat = new THREE.MeshLambertMaterial({ color: 0x6b4c23 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(t.x, -0.6, t.z);
    scene.add(mesh);
    mapObjects.push({ mesh, type: 'trench', pos: { x: t.x, z: t.z } });
  });

  // Cover objects - sandbags/walls
  const coverPos = [
    { x: -15, z: -15 }, { x: 15, z: -15 }, { x: 0, z: -25 },
    { x: -30, z: 10 }, { x: 30, z: 10 }, { x: -10, z: 20 },
    { x: 10, z: 20 }, { x: -25, z: -5 }, { x: 25, z: -5 },
    { x: 0, z: -40 }, { x: -45, z: 0 }, { x: 45, z: 0 },
  ];
  coverPos.forEach(c => {
    const w = 2 + Math.random()*2;
    const h = 1.2 + Math.random()*0.8;
    const d = 2 + Math.random()*2;
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshLambertMaterial({ color: 0x887050 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(c.x, h/2, c.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    mapObjects.push({ mesh, type: 'cover', pos: { x: c.x, z: c.z }, w, d });
  });

  // Forest trees
  for (let i = 0; i < 60; i++) {
    const x = (Math.random() - 0.5) * MAP_SIZE * 0.9;
    const z = (Math.random() - 0.5) * MAP_SIZE * 0.9;
    if (Math.abs(x) < 30 && Math.abs(z) < 30) continue;
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.4, 3.5, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4d2600 });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.set(x, 1.75, z);
    scene.add(trunk);
    const leafGeo = new THREE.ConeGeometry(1.8, 4, 6);
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x1a5220 });
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(x, 5.5, z);
    scene.add(leaf);
    mapObjects.push({ mesh: trunk, type: 'tree', pos: { x, z }, w: 1, d: 1 });
  }
}

function makeDummy(color) {
  const g = new THREE.Group();
  // Body
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.7, 0.3),
    new THREE.MeshLambertMaterial({ color })
  );
  body.position.y = 0.75;
  g.add(body);
  // Head
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.3, 0.3),
    new THREE.MeshLambertMaterial({ color: 0xffcc99 })
  );
  head.position.y = 1.25;
  g.add(head);
  // Legs
  [-0.15, 0.15].forEach(ox => {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.5, 0.2),
      new THREE.MeshLambertMaterial({ color })
    );
    leg.position.set(ox, 0.25, 0);
    g.add(leg);
  });
  // Arms
  [-0.4, 0.4].forEach(ox => {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.5, 0.15),
      new THREE.MeshLambertMaterial({ color })
    );
    arm.position.set(ox, 0.75, 0);
    g.add(arm);
  });
  // Gun (AK shape)
  const gun = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.08, 0.5),
    new THREE.MeshLambertMaterial({ color: 0x222222 })
  );
  gun.position.set(0.35, 0.75, -0.3);
  g.add(gun);
  g.castShadow = true;
  return g;
}

function spawnPlayer() {
  player = { pos: { x: 0, y: 1.6, z: 10 }, hp: 100 };
  camera.position.set(0, 1.6, 10);
}

function spawnAllies(number) {
  for (let i = 0; i < number; i++) {
    const color = playerSide === 'ALPHA' ? 0x0066ff : 0xff2200;
    const mesh = makeDummy(color);
    mesh.position.set(
      player.pos.x + (Math.random() - 0.5) * 8,
      0,
      player.pos.z + (Math.random() - 0.5) * 8
    );
    scene.add(mesh);
    allies.push({
      mesh,
      hp: 100,
      state: 'follow',
      holdPos: null,
      shootCooldown: Math.random() * 2,
      spreadOffset: { x: (Math.random()-0.5)*12, z: (Math.random()-0.5)*12 }
    });
  }
}

function spawnEnemies(number) {
  for (let i = 0; i < number; i++) {
    const color = playerSide === 'ALPHA' ? 0xff2200 : 0x0066ff;
    const mesh = makeDummy(color);
    const angle = Math.random() * Math.PI * 2;
    const r = 50 + Math.random() * 40;
    const eX = Math.cos(angle) * r;
    const eZ = Math.sin(angle) * r;
    mesh.position.set(eX, 0, eZ);
    scene.add(mesh);
    enemies.push({
      mesh,
      hp: 100,
      state: 'advance',
      shootCooldown: Math.random() * 3,
      surrendered: false
    });
  }
}

function spawnBlood(x, y, z) {
  for (let i = 0; i < 12; i++) {
    const geo = new THREE.SphereGeometry(0.06 + Math.random() * 0.08, 3, 3);
    const mat = new THREE.MeshBasicMaterial({ color: 0xcc0000, transparent: true, opacity: 1 });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    scene.add(m);
    bloodParticles.push({
      mesh: m,
      vel: {
        x: (Math.random()-0.5) * 0.2,
        y: Math.random() * 0.2,
        z: (Math.random()-0.5) * 0.2
      },
      life: 1.0
    });
  }
}

function fire() {
  if (!gameActive || reloading) return;
  if (ammo <= 0) { reload(); return; }
  const now = Date.now();
  if (now - lastShot < 100) return;
  lastShot = now;
  ammo--;
  updateHUD();

  const dir = new THREE.Vector3(0, 0, -1);
  dir.applyQuaternion(camera.quaternion);

  const ray = new THREE.Raycaster(camera.position.clone(), dir, 0, 200);
  const targets = enemies.map(e => e.mesh);
  const hits = ray.intersectObjects(targets, true);
  if (hits.length) {
    const hit = hits[0];
    const enemy = enemies.find(e =>
      hit.object.parent === e.mesh || hit.object === e.mesh
    );
    if (enemy && !enemy.surrendered) {
      enemy.hp -= 25 + Math.random() * 10;
      spawnBlood(hit.point.x, hit.point.y, hit.point.z);
      if (enemy.hp <= 0) killEnemy(enemy);
    }
  }
}

function reload() {
  if (reloading || reserve <= 0) return;
  reloading = true;
  document.getElementById('wave-info').innerHTML =
    '<span style="color:#ffc800">&#9654; ПЕРЕЗАРЯДКА...</span>';
  setTimeout(() => {
    const need = maxAmmo - ammo;
    const take = Math.min(need, reserve);
    ammo += take;
    reserve -= take;
    reloading = false;
    updateHUD();
    document.getElementById('wave-info').innerHTML = '';
  }, 2200);
}

function killEnemy(enemy) {
  spawnBlood(enemy.mesh.position.x, 1, enemy.mesh.position.z);
  scene.remove(enemy.mesh);
  enemies.splice(enemies.indexOf(enemy), 1);
  kills++;
  addKillfeed('Вы', 'врага', '#ff3333');
  updateHUD();
  if (enemies.length === 0) victory();
}

function addKillfeed(killer, victim, color) {
  const kf = document.getElementById('kill-feed');
  const e = document.createElement('div');
  e.style.cssText = `color:${color};font-family:Courier New;font-size:11px;margin-bottom:2px;`;
  e.textContent = `★ ${killer} → ${victim}`;
  kf.appendChild(e);
  setTimeout(() => { e.style.opacity = '0'; e.style.transition = 'opacity 1s'; }, 2000);
  setTimeout(() => { if (kf.contains(e)) kf.removeChild(e); }, 3100);
}

function updateHUD() {
  document.getElementById('health-fill').style.width = (hp/maxHp*100) + '%';
  document.getElementById('ammo-count').textContent = `${ammo} / ${reserve}`;
}

function showCommandMenu() {
  const existing = document.getElementById('cmd-popup');
  if (existing) { existing.remove(); return; }
  const m = document.createElement('div');
  m.id = 'cmd-popup';
  m.style.cssText = 'position:fixed;top:30%;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.85);padding:16px;color:#fff;font-family:Courier New;font-size:14px;border:1px solid #555;z-index:999;';
  m.innerHTML = `
    <div style="margin-bottom:12px;letter-spacing:2px">КОМАНДА ОТРЯДУ</div>
    <button style="display:block;margin:8px 0;padding:6px 20px;border:1px solid #555;background:transparent;color:#fff;font-family:Courier New;cursor:pointer" onclick="cmd('follow');document.getElementById('cmd-popup').remove()">&#128330; СЛЕДОВАТЬ</button>
    <button style="display:block;margin:8px 0;padding:6px 20px;border:1px solid #555;background:transparent;color:#fff;font-family:Courier New;cursor:pointer" onclick="cmd('hold');document.getElementById('cmd-popup').remove()">&#10039; ЗАНЯТЬ ПОЗИЦИЮ</button>
    <button style="display:block;margin:8px 0;padding:6px 20px;border:1px solid #555;background:transparent;color:#fff;font-family:Courier New;cursor:pointer" onclick="cmd('spread');document.getElementById('cmd-popup').remove()">&#10024; РАССЫПАТЬСЯ</button>
  `;
  document.body.appendChild(m);
  setTimeout(() => { if (m.parentNode) m.remove(); }, 6000);
}

function cmd(type) {
  squadCommand = type;
  allies.forEach(a => {
    a.state = type;
    if (type === 'hold') {
      a.holdPos = { x: a.mesh.position.x, z: a.mesh.position.z };
    }
  });
}

function onMouseMove(e) {
  if (!gameActive) return;
  const sensitivity = 0.002;
  if (document.pointerLockElement) {
    yaw -= e.movementX * sensitivity;
    pitch -= e.movementY * sensitivity;
    pitch = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, pitch));
  }
}

function movePlayer(dt) {
  const speed = 8.0;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  fwd.normalize();
  const right = new THREE.Vector3();
  right.crossVectors(fwd, new THREE.Vector3(0, 1, 0));

  if (keys['KeyW'] || keys['ArrowUp'])    camera.position.addScaledVector(fwd,  speed * dt);
  if (keys['KeyS'] || keys['ArrowDown'])  camera.position.addScaledVector(fwd, -speed * dt);
  if (keys['KeyA'] || keys['ArrowLeft'])  camera.position.addScaledVector(right, -speed * dt);
  if (keys['KeyD'] || keys['ArrowRight']) camera.position.addScaledVector(right,  speed * dt);

  camera.position.x = Math.max(-MAP_SIZE/2, Math.min(MAP_SIZE/2, camera.position.x));
  camera.position.z = Math.max(-MAP_SIZE/2, Math.min(MAP_SIZE/2, camera.position.z));
  camera.position.y = 1.6;

  camera.rotation.order = 'YXZ';
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;

  player.pos = { x: camera.position.x, y: camera.position.y, z: camera.position.z };
}

function updateAllies(dt) {
  const speed = 3.5;
  allies.forEach((a, idx) => {
    if (a.hp <= 0) return;
    let tx = player.pos.x, tz = player.pos.z;
    if (a.state === 'follow') {
      tx = player.pos.x + (idx%3 - 1) * 3.5;
      tz = player.pos.z + 4 + Math.floor(idx/3) * 3;
    } else if (a.state === 'hold' && a.holdPos) {
      tx = a.holdPos.x; tz = a.holdPos.z;
    } else if (a.state === 'spread') {
      tx = player.pos.x + a.spreadOffset.x;
      tz = player.pos.z + a.spreadOffset.z;
    }
    const dx = tx - a.mesh.position.x;
    const dz = tz - a.mesh.position.z;
    const dist = Math.sqrt(dx*dx + dz*dz);
    if (dist > 1.5) {
      a.mesh.position.x += dx/dist * speed * dt;
      a.mesh.position.z += dz/dist * speed * dt;
    }

    // Ally shoots nearest enemy
    if (enemies.length === 0) return;
    a.shootCooldown -= dt;
    if (a.shootCooldown <= 0) {
      let nearest = null, nearDist = Infinity;
      enemies.forEach(e => {
        const edx = e.mesh.position.x - a.mesh.position.x;
        const edz = e.mesh.position.z - a.mesh.position.z;
        const ed = Math.sqrt(edx**2 + edz**2);
        if (ed < nearDist && ed < 60) { nearDist = ed; nearest = e; }
      });
      if (nearest) {
        nearest.hp -= 12 + Math.random() * 10;
        spawnBlood(nearest.mesh.position.x, 1.0, nearest.mesh.position.z);
        if (nearest.hp <= 0) {
          scene.remove(nearest.mesh);
          enemies.splice(enemies.indexOf(nearest), 1);
          allyKills++;
          addKillfeed('Союзник', 'врага', '#00aaff');
          if (enemies.length === 0) victory();
        }
      }
      a.shootCooldown = 1.5 + Math.random();
    }

    // Face nearest enemy
    if (enemies.length > 0) {
      let nearE = enemies[0], nearD = Infinity;
      enemies.forEach(e => {
        const d = Math.sqrt((e.mesh.position.x-a.mesh.position.x)**2 + (e.mesh.position.z-a.mesh.position.z)**2);
        if (d < nearD) { nearD = d; nearE = e; }
      });
      a.mesh.lookAt(new THREE.Vector3(nearE.mesh.position.x, a.mesh.position.y, nearE.mesh.position.z));
    }
  });
}

function updateEnemies(dt) {
  const enemyCount = enemies.length;
  const friendlyCount = allies.length + 1;

  enemies.forEach(enemy => {
    if (enemy.surrendered) return;
    if (enemy.hp <= 0) return;

    const pX = enemy.mesh.position.x - player.pos.x;
    const pZ = enemy.mesh.position.z - player.pos.z;
    const distToPlayer = Math.sqrt(pX*pX + pZ*pZ);

    // AI state machine
    if (enemy.hp < 20 && enemyCount < friendlyCount / 2) {
      enemy.state = 'surrender';
    } else if (enemy.hp < 40 && enemyCount < friendlyCount) {
      enemy.state = 'retreat';
    } else if (distToPlayer < 25 && enemy.state === 'advance') {
      enemy.state = 'hold'; // found cover distance, stop and shoot
    } else if (distToPlayer > 45 && enemy.state === 'hold') {
      enemy.state = 'advance';
    }

    switch (enemy.state) {
      case 'advance': {
        if (distToPlayer > 15) {
          enemy.mesh.position.x -= pX / distToPlayer * 4 * dt;
          enemy.mesh.position.z -= pZ / distToPlayer * 4 * dt;
        }
        break;
      }
      case 'hold': {
        // Stay and shoot — no movement
        break;
      }
      case 'retreat': {
        enemy.mesh.position.x += pX / distToPlayer * 3 * dt;
        enemy.mesh.position.z += pZ / distToPlayer * 3 * dt;
        break;
      }
      case 'surrender': {
        if (!enemy.surrendered) {
          enemy.surrendered = true;
          enemy.mesh.rotation.x = Math.PI / 2; // lay down
          showSurrenderModal(enemy);
        }
        return;
      }
    }

    // Face player
    enemy.mesh.lookAt(new THREE.Vector3(camera.position.x, enemy.mesh.position.y, camera.position.z));

    // Enemy shoots
    enemy.shootCooldown -= dt;
    if (enemy.shootCooldown <= 0 && distToPlayer < 80) {
      enemy.shootCooldown = 1.8 + Math.random() * 2;
      const accuracy = distToPlayer < 30 ? 0.65 : 0.35;
      if (Math.random() < accuracy) {
        hp -= 5 + Math.random() * 12;
        hp = Math.max(0, hp);
        updateHUD();
        // Hit flash
        document.body.style.outline = '4px solid red';
        setTimeout(() => { document.body.style.outline = 'none'; }, 150);
        if (hp <= 0) gameOver(false);
      }
    }
  });
}

function showSurrenderModal(enemy) {
  const info = document.getElementById('surrender-modal');
  info.style.display = 'block';
  surrenderPending = enemy;
  setTimeout(() => { info.style.display = 'none'; }, 6000);
}

function acceptSurrender() {
  if (surrenderPending) {
    scene.remove(surrenderPending.mesh);
    enemies.splice(enemies.indexOf(surrenderPending), 1);
    addKillfeed('Сдался', 'enemy', '#ffaa00');
    surrenderPending = null;
    document.getElementById('surrender-modal').style.display = 'none';
  }
  if (enemies.length === 0) victory();
}

function updateBlood(dt) {
  bloodParticles.forEach(p => {
    p.mesh.position.x += p.vel.x;
    p.mesh.position.y += p.vel.y;
    p.mesh.position.z += p.vel.z;
    p.vel.y -= 0.015;
    p.life -= dt * 0.8;
    p.mesh.material.opacity = Math.max(0, p.life);
  });
  for (let i = bloodParticles.length-1; i >= 0; i--) {
    if (bloodParticles[i].life <= 0) {
      scene.remove(bloodParticles[i].mesh);
      bloodParticles.splice(i, 1);
    }
  }
}

function drawMinimap() {
  if (!minimapCtx) return;
  const w = 120, h = 120;
  minimapCtx.clearRect(0, 0, w, h);
  minimapCtx.fillStyle = 'rgba(0,50,0,0.75)';
  minimapCtx.fillRect(0, 0, w, h);

  const scale = w / MAP_SIZE;
  const mx = (xv, zv) => ({ x: xv * scale + w/2, y: zv * scale + h/2 });

  enemies.forEach(e => {
    const p = mx(e.mesh.position.x, e.mesh.position.z);
    minimapCtx.fillStyle = '#ff3333';
    minimapCtx.beginPath();
    minimapCtx.arc(p.x, p.y, 2, 0, Math.PI*2);
    minimapCtx.fill();
  });
  allies.forEach(a => {
    const p = mx(a.mesh.position.x, a.mesh.position.z);
    minimapCtx.fillStyle = '#00aaff';
    minimapCtx.beginPath();
    minimapCtx.arc(p.x, p.y, 2, 0, Math.PI*2);
    minimapCtx.fill();
  });
  const pp = mx(camera.position.x, camera.position.z);
  minimapCtx.fillStyle = '#ffff00';
  minimapCtx.beginPath();
  minimapCtx.arc(pp.x, pp.y, 3, 0, Math.PI*2);
  minimapCtx.fill();

  // Border
  minimapCtx.strokeStyle = 'rgba(255,255,255,0.3)';
  minimapCtx.strokeRect(0, 0, w, h);
}

function victory() {
  gameActive = false;
  showGameOver(true);
}
function gameOver(win) {
  gameActive = false;
  showGameOver(win);
}

function showGameOver(win) {
  const msg = win ? '&#10003; ПОБЕДА!' : 'ПОТЕРИ... МИССИЯ ПРОВАЛЕНА';
  const over = document.createElement('div');
  over.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,0.85);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;z-index:999;font-family:Courier New';
  over.innerHTML = `
    <h2 style="font-size:50px;color:${win ? '#00ff66' : '#ff3333'};margin-bottom:20px">${msg}</h2>
    <p>Убито вами: <strong>${kills}</strong> &nbsp;&#183;&nbsp; Убито союзниками: <strong>${allyKills}</strong></p>
    <button onclick="location.reload()" style="margin-top:20px;padding:14px 40px;font-size:18px;background:transparent;border:2px solid #fff;color:#fff;cursor:pointer;font-family:Courier New;letter-spacing:4px">НОВАЯ ИГРА</button>
  `;
  document.body.appendChild(over);
}

function showStats() {
  const existing = document.getElementById('stats-popup');
  if (existing) { existing.remove(); return; }
  const m = document.createElement('div');
  m.id = 'stats-popup';
  m.style.cssText = 'position:fixed;top:30%;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.85);padding:24px;color:#fff;font-family:Courier New;border:1px solid #555;z-index:999;';
  m.innerHTML = `
    <div>&#127942; Убито вами: <strong>${kills}</strong></div>
    <div>&#128100; Убито союзниками: <strong>${allyKills}</strong></div>
    <div>&#128312; Осталось врагов: <strong>${enemies.length}</strong></div>
    <div>&#128100; Союзников живо: <strong>${allies.length}</strong></div>
    <div>&#10084; HP: <strong>${hp}</strong>/${maxHp}</div>
    <div>&#128165; Патроны: <strong>${ammo}</strong>+${reserve}</div>
    <div style="margin-top:10px;color:#888;font-size:11px">Tab — закрыть</div>
  `;
  document.body.appendChild(m);
}

let lastTime = 0;
function animate(time = 0) {
  if (!gameActive) return;
  requestAnimationFrame(animate);
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;

  movePlayer(dt);
  updateAllies(dt);
  updateEnemies(dt);
  updateBlood(dt);
  drawMinimap();

  renderer.render(scene, camera);
}
