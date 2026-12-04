'use strict';

let scene, camera, renderer, clock;
let player, playerSide = 'ALPHA';
let allies = [], enemies = [];
let bullets = [], bloodParticles = [], explosions = [];
let map = { width: 200, height: 200 };
let keys = {}, mouseX = 0, mouseY = 0;
let playerHP = 100, ammo = 30, ammoReserve = 90;
let isReloading = false, reloadTime = 0;
let waveNumber = 0, gameRunning = false;
let minimapCanvas, minimapCtx;
let coverObjects = [], trees = [];
let surrenderTimer = null;
const ENEMY_COUNT_PER_WAVE = 8;
const ALLY_COUNT = 4;
const SHOOT_COOLDOWN = 0.1;
let shootTimer = 0;
let squadCommand = 'follow'; // 'follow' | 'hold'
let holdPosition = null;

// ---- ЗАПУСК ----
function startGame(side) {
  playerSide = side;
  document.getElementById('menu').style.display = 'none';
  showHUD();
  initThree();
  buildMap();
  spawnPlayer();
  spawnAllies();
  spawnWave();
  gameRunning = true;
  animate();
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKeyUp);
  document.getElementById('gameCanvas').addEventListener('click', () => {
    document.getElementById('gameCanvas').requestPointerLock();
  });
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mousedown', onMouseDown);
  updateSideIndicator();
}

function showHUD() {
  document.getElementById('hud').style.display = 'block';
  document.getElementById('health-bar-wrap').style.display = 'block';
  document.getElementById('ammo-display').style.display = 'block';
  document.getElementById('minimap').style.display = 'block';
  document.getElementById('crosshair').style.display = 'block';
  document.getElementById('controls-hint').style.display = 'block';
  minimapCanvas = document.getElementById('minimap');
  minimapCtx = minimapCanvas.getContext('2d');
}

function updateSideIndicator() {
  const el = document.getElementById('side-indicator');
  if (playerSide === 'ALPHA') {
    el.style.color = '#2196F3';
    el.style.borderColor = '#2196F3';
    el.textContent = '🔵 АЛЬФА';
  } else {
    el.style.color = '#e63946';
    el.style.borderColor = '#e63946';
    el.textContent = '🔴 ОМЕГА';
  }
}

// ---- THREE.JS ИНИЦИАЛИЗАЦИЯ ----
function initThree() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87CEEB);
  scene.fog = new THREE.Fog(0x87CEEB, 30, 120);

  camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);
  camera.position.set(0, 1.7, 0);

  renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('gameCanvas'), antialias: false });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;

  // Свет
  const ambient = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff5cc, 1.2);
  sun.position.set(50, 100, 50);
  sun.castShadow = true;
  scene.add(sun);

  clock = new THREE.Clock();
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

// ---- КАРТА ----
function buildMap() {
  // Земля
  const groundGeo = new THREE.PlaneGeometry(map.width, map.height);
  const groundMat = new THREE.MeshLambertMaterial({ color: 0x4a7c3f });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Поле (жёлтые полосы)
  for (let i = 0; i < 20; i++) {
    const geo = new THREE.PlaneGeometry(2, map.height);
    const mat = new THREE.MeshLambertMaterial({ color: 0x8B7355, transparent: true, opacity: 0.3 });
    const strip = new THREE.Mesh(geo, mat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(-map.width/2 + i * 10 + Math.random()*4, 0.01, 0);
    scene.add(strip);
  }

  // Окопы
  spawnTrenches();
  // Укрытия
  spawnCovers();
  // Лес
  spawnForest();
  // Границы
  spawnBorders();
}

function spawnTrenches() {
  const trenchPositions = [
    { x: -20, z: 10, rot: 0 },
    { x: 20, z: -15, rot: Math.PI/4 },
    { x: 0, z: 30, rot: Math.PI/2 },
    { x: -35, z: -20, rot: 0 },
    { x: 35, z: 20, rot: Math.PI/3 }
  ];
  trenchPositions.forEach(t => {
    const geo = new THREE.BoxGeometry(12, 0.6, 2);
    const mat = new THREE.MeshLambertMaterial({ color: 0x5C4033 });
    const trench = new THREE.Mesh(geo, mat);
    trench.position.set(t.x, -0.3, t.z);
    trench.rotation.y = t.rot;
    scene.add(trench);
    // Земляной бруствер
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(12, 1, 1),
      new THREE.MeshLambertMaterial({ color: 0x6B4F3A })
    );
    wall.position.set(t.x, 0.3, t.z + 1.5);
    wall.rotation.y = t.rot;
    scene.add(wall);
    coverObjects.push(wall);
  });
}

function spawnCovers() {
  const positions = [
    {x:10, z:5}, {x:-15, z:-10}, {x:25, z:-5},
    {x:-5, z:20}, {x:40, z:0}, {x:-40, z:15},
    {x:15, z:-30}, {x:-25, z:30}, {x:0, z:-40},
    {x:30, z:35}, {x:-30, z:-35}
  ];
  positions.forEach(p => {
    // Случайно: ящик или стена
    const isWall = Math.random() > 0.5;
    let geo, mat;
    if (isWall) {
      geo = new THREE.BoxGeometry(6 + Math.random()*4, 1.5, 0.8);
      mat = new THREE.MeshLambertMaterial({ color: 0x888888 });
    } else {
      geo = new THREE.BoxGeometry(1.5, 1.2, 1.5);
      mat = new THREE.MeshLambertMaterial({ color: 0x8B6914 });
    }
    const cover = new THREE.Mesh(geo, mat);
    cover.position.set(p.x + (Math.random()-0.5)*6, 0.75, p.z + (Math.random()-0.5)*6);
    cover.rotation.y = Math.random() * Math.PI;
    cover.castShadow = true;
    scene.add(cover);
    coverObjects.push(cover);
  });
}

function spawnForest() {
  for (let i = 0; i < 40; i++) {
    const x = (Math.random() - 0.5) * 180;
    const z = (Math.random() - 0.5) * 180;
    // Ствол
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.3, 3, 6),
      new THREE.MeshLambertMaterial({ color: 0x5C3A1E })
    );
    trunk.position.set(x, 1.5, z);
    scene.add(trunk);
    // Крона
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(1.5, 4, 7),
      new THREE.MeshLambertMaterial({ color: 0x1a5c1a })
    );
    crown.position.set(x, 5, z);
    scene.add(crown);
    trees.push({ x, z, r: 1.5 });
  }
}

function spawnBorders() {
  const h = 3, w = map.width;
  [[0,w/2],[Math.PI,-(w/2)],[Math.PI/2,0],[-Math.PI/2,0]].forEach(([rot, pos]) => {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 1),
      new THREE.MeshLambertMaterial({ color: 0x555555 })
    );
    wall.rotation.y = rot;
    if (Math.abs(rot) < 0.1 || Math.abs(rot-Math.PI) < 0.1) {
      wall.position.set(pos, h/2, 0);
    } else {
      wall.position.set(0, h/2, pos > 0 ? w/2 : -w/2);
    }
    scene.add(wall);
  });
}

// ---- ИГРОК ----
function spawnPlayer() {
  player = {
    mesh: null,
    x: 0, y: 0, z: 0,
    yaw: 0, pitch: 0,
    speed: 6,
    hp: 100,
    alive: true
  };
  camera.position.set(player.x, 1.7, player.z);
}

// ---- СОЮЗНИКИ ----
function spawnAllies() {
  const color = playerSide === 'ALPHA' ? 0x2196F3 : 0xe63946;
  for (let i = 0; i < ALLY_COUNT; i++) {
    const ally = createDummy(color);
    ally.mesh.position.set(
      player.x + (Math.random()-0.5)*6,
      0,
      player.z + (Math.random()-0.5)*6
    );
    ally.state = 'follow';
    ally.holdPos = null;
    ally.fireTimer = Math.random() * 2;
    ally.hp = 100;
    ally.alive = true;
    ally.side = playerSide;
    allies.push(ally);
    scene.add(ally.mesh);
  }
}

function createDummy(color) {
  const group = new THREE.Group();
  // Тело (квадратное)
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.7, 0.3),
    new THREE.MeshLambertMaterial({ color })
  );
  body.position.y = 0.9;
  group.add(body);
  // Голова
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.4, 0.4),
    new THREE.MeshLambertMaterial({ color })
  );
  head.position.y = 1.5;
  group.add(head);
  // Ноги
  [-0.15, 0.15].forEach(ox => {
    const leg = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.5, 0.18),
      new THREE.MeshLambertMaterial({ color: 0x222222 })
    );
    leg.position.set(ox, 0.25, 0);
    group.add(leg);
  });
  // Руки
  [-0.35, 0.35].forEach(ox => {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.5, 0.15),
      new THREE.MeshLambertMaterial({ color })
    );
    arm.position.set(ox, 0.9, 0);
    group.add(arm);
  });
  group.position.y = 0;
  return { mesh: group, hp: 100, alive: true };
}

// ---- ВОЛНЫ ВРАГОВ ----
function spawnWave() {
  waveNumber++;
  showWaveText('ВОЛНА ' + waveNumber);
  const count = ENEMY_COUNT_PER_WAVE + (waveNumber - 1) * 3;
  const enemyColor = playerSide === 'ALPHA' ? 0xe63946 : 0x2196F3;
  for (let i = 0; i < count; i++) {
    const enemy = createDummy(enemyColor);
    // Спавн на краях карты
    const side = Math.floor(Math.random() * 4);
    let sx, sz;
    if (side === 0) { sx = (Math.random()-0.5)*map.width; sz = -map.height/2 + 10; }
    else if (side === 1) { sx = (Math.random()-0.5)*map.width; sz = map.height/2 - 10; }
    else if (side === 2) { sx = -map.width/2 + 10; sz = (Math.random()-0.5)*map.height; }
    else { sx = map.width/2 - 10; sz = (Math.random()-0.5)*map.height; }
    enemy.mesh.position.set(sx, 0, sz);
    enemy.state = 'advance'; // advance | cover | retreat | surrender
    enemy.targetCover = null;
    enemy.fireTimer = Math.random() * 3;
    enemy.retreatTimer = 0;
    enemy.surrenderTimer = 0;
    enemy.side = playerSide === 'ALPHA' ? 'OMEGA' : 'ALPHA';
    enemies.push(enemy);
    scene.add(enemy.mesh);
  }
}

function showWaveText(text) {
  const el = document.getElementById('wave-info');
  el.textContent = text;
  el.style.opacity = 1;
  setTimeout(() => { el.style.opacity = 0; }, 2500);
}

// ---- УПРАВЛЕНИЕ ----
function onKey(e) {
  keys[e.code] = true;
  if (e.code === 'KeyR' && !isReloading && ammo < 30) startReload();
  if (e.code === 'KeyF') { squadCommand = 'follow'; addKillFeed('📢 КОМАНДА: Следовать за мной'); }
  if (e.code === 'KeyG') {
    squadCommand = 'hold';
    holdPosition = { x: camera.position.x, z: camera.position.z };
    addKillFeed('📢 КОМАНДА: Занять позицию');
  }
}
function onKeyUp(e) { keys[e.code] = false; }

function onMouseMove(e) {
  if (document.pointerLockElement === document.getElementById('gameCanvas')) {
    player.yaw -= e.movementX * 0.002;
    player.pitch -= e.movementY * 0.002;
    player.pitch = Math.max(-Math.PI/3, Math.min(Math.PI/3, player.pitch));
  }
}

function onMouseDown(e) {
  if (e.button === 0) shoot();
}

// ---- СТРЕЛЬБА ----
function shoot() {
  if (!gameRunning || isReloading || ammo <= 0) return;
  if (shootTimer > 0) return;
  ammo--;
  shootTimer = SHOOT_COOLDOWN;
  updateAmmoDisplay();
  // Звук (визуальная отдача)
  camera.position.z += Math.sin(player.yaw) * -0.05;
  camera.position.x += Math.cos(player.yaw) * -0.05;

  // Пуля
  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);
  spawnBullet(camera.position.clone(), dir, 'player');

  if (ammo <= 0) startReload();
}

function startReload() {
  if (isReloading || ammoReserve <= 0) return;
  isReloading = true;
  reloadTime = 2.5;
  addKillFeed('🔄 Перезарядка...');
}

function spawnBullet(pos, dir, owner) {
  const geo = new THREE.SphereGeometry(0.05, 4, 4);
  const mat = new THREE.MeshBasicMaterial({ color: owner === 'player' ? 0xFFFF00 : 0xFF4444 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(pos);
  scene.add(mesh);
  bullets.push({ mesh, dir: dir.clone(), speed: 60, owner, alive: true, traveled: 0 });
}

// ---- КРОВЬ ----
function spawnBlood(pos) {
  for (let i = 0; i < 8; i++) {
    const geo = new THREE.SphereGeometry(0.06, 3, 3);
    const mat = new THREE.MeshBasicMaterial({ color: 0xCC0000 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    scene.add(mesh);
    const vel = new THREE.Vector3(
      (Math.random()-0.5)*4,
      Math.random()*3,
      (Math.random()-0.5)*4
    );
    bloodParticles.push({ mesh, vel, life: 0.6, alive: true });
  }
}

// ---- ВЗРЫВ (для эффекта попадания) ----
function spawnHitEffect(pos) {
  for (let i = 0; i < 5; i++) {
    const geo = new THREE.SphereGeometry(0.08, 3, 3);
    const mat = new THREE.MeshBasicMaterial({ color: 0xFF8800 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    scene.add(mesh);
    const vel = new THREE.Vector3(
      (Math.random()-0.5)*2,
      Math.random()*2,
      (Math.random()-0.5)*2
    );
    bloodParticles.push({ mesh, vel, life: 0.3, alive: true });
  }
}

// ---- ИИ ВРАГОВ ----
function updateEnemyAI(enemy, dt, aliveAllies, playerPos) {
  if (!enemy.alive) return;

  const epos = enemy.mesh.position;
  const distToPlayer = epos.distanceTo(playerPos);
  const aliveEnemies = enemies.filter(e => e.alive).length;
  const totalForce = aliveEnemies + aliveAllies.length;

  // Сдача если меньшинство
  if (aliveEnemies < 2 && Math.random() < 0.001) {
    enemy.state = 'surrender';
    triggerSurrender(enemy);
    return;
  }

  enemy.fireTimer -= dt;

  if (enemy.state === 'advance') {
    // Двигаться к игроку, но оставаться на дистанции
    const idealDist = 20 + Math.random() * 15;
    if (distToPlayer > idealDist) {
      moveToward(enemy.mesh, playerPos, 2.5 * dt);
    } else {
      // Занять укрытие
      const cover = findNearestCover(epos);
      if (cover) {
        enemy.targetCover = cover;
        enemy.state = 'cover';
      }
    }
    // Стрелять
    if (enemy.fireTimer <= 0 && distToPlayer < 50) {
      enemyShoot(enemy, playerPos);
      enemy.fireTimer = 1.5 + Math.random() * 1.5;
    }
  } else if (enemy.state === 'cover') {
    // Прячется за укрытием и стреляет
    if (enemy.targetCover) {
      const coverPos = enemy.targetCover.position.clone();
      coverPos.y = 0;
      const distToCover = epos.distanceTo(coverPos);
      if (distToCover > 2) {
        moveToward(enemy.mesh, coverPos, 3 * dt);
      }
    }
    // Периодически высовываться и стрелять
    if (enemy.fireTimer <= 0 && distToPlayer < 60) {
      enemyShoot(enemy, playerPos);
      enemy.fireTimer = 2 + Math.random() * 2;
    }
    // Если враг слишком близко — отступить
    if (distToPlayer < 10) enemy.state = 'retreat';
    // Если преимущество на нашей стороне — атаковать
    if (aliveEnemies > aliveAllies.length + 1) enemy.state = 'advance';
  } else if (enemy.state === 'retreat') {
    // Отступление с перестрелкой
    const away = epos.clone().sub(playerPos).normalize();
    enemy.mesh.position.addScaledVector(away, 4 * dt);
    enemy.mesh.position.clamp(
      new THREE.Vector3(-map.width/2, 0, -map.height/2),
      new THREE.Vector3(map.width/2, 0, map.height/2)
    );
    if (enemy.fireTimer <= 0 && distToPlayer < 40) {
      enemyShoot(enemy, playerPos);
      enemy.fireTimer = 2.5 + Math.random();
    }
    enemy.retreatTimer += dt;
    if (enemy.retreatTimer > 4) {
      enemy.retreatTimer = 0;
      enemy.state = 'cover';
    }
  } else if (enemy.state === 'surrender') {
    // Стоит на месте
  }

  // Поворот к игроку
  enemy.mesh.lookAt(new THREE.Vector3(playerPos.x, epos.y, playerPos.z));
}

function moveToward(mesh, target, speed) {
  const dir = target.clone().sub(mesh.position);
  dir.y = 0;
  if (dir.length() < 0.1) return;
  dir.normalize();
  mesh.position.addScaledVector(dir, speed);
}

function findNearestCover(pos) {
  let nearest = null, minDist = Infinity;
  coverObjects.forEach(c => {
    const d = pos.distanceTo(c.position);
    if (d < minDist) { minDist = d; nearest = c; }
  });
  return nearest;
}

function enemyShoot(enemy, targetPos) {
  const from = enemy.mesh.position.clone();
  from.y += 1.4;
  // Небольшой разброс
  const spread = 0.08;
  const dir = targetPos.clone().add(new THREE.Vector3(
    (Math.random()-0.5)*spread*10,
    1.7,
    (Math.random()-0.5)*spread*10
  )).sub(from).normalize();
  spawnBullet(from, dir, 'enemy');
}

function triggerSurrender(enemy) {
  if (surrenderTimer) return;
  document.getElementById('surrender-modal').style.display = 'block';
  surrenderTimer = setTimeout(() => {
    document.getElementById('surrender-modal').style.display = 'none';
    surrenderTimer = null;
  }, 8000);
}

function acceptSurrender() {
  document.getElementById('surrender-modal').style.display = 'none';
  enemies.forEach(e => {
    if (e.state === 'surrender' && e.alive) {
      scene.remove(e.mesh);
      e.alive = false;
    }
  });
  addKillFeed('🏳 Противник сдался — принято');
  checkWaveComplete();
}

// ---- ИИ СОЮЗНИКОВ ----
function updateAllyAI(ally, dt) {
  if (!ally.alive) return;
  const apos = ally.mesh.position;
  const playerPos = new THREE.Vector3(camera.position.x, 0, camera.position.z);

  if (squadCommand === 'follow' || ally.state === 'follow') {
    const dist = apos.distanceTo(playerPos);
    if (dist > 4) {
      moveToward(ally.mesh, playerPos, 4 * dt);
    }
  } else if (squadCommand === 'hold' && holdPosition) {
    const hp = new THREE.Vector3(holdPosition.x, 0, holdPosition.z);
    const dist = apos.distanceTo(hp);
    if (dist > 2) moveToward(ally.mesh, hp, 3 * dt);
  }

  // Стрелять по ближайшему врагу
  ally.fireTimer -= dt;
  if (ally.fireTimer <= 0) {
    const target = findNearestEnemy(apos);
    if (target) {
      const dist = apos.distanceTo(target.mesh.position);
      if (dist < 50) {
        const from = apos.clone(); from.y += 1.4;
        const to = target.mesh.position.clone(); to.y += 1.4;
        const dir = to.sub(from).normalize();
        spawnBullet(from, dir, 'ally');
        ally.fireTimer = 1.2 + Math.random();
      }
    }
  }
}

function findNearestEnemy(pos) {
  let nearest = null, minDist = Infinity;
  enemies.forEach(e => {
    if (!e.alive) return;
    const d = pos.distanceTo(e.mesh.position);
    if (d < minDist) { minDist = d; nearest = e; }
  });
  return nearest;
}

// ---- ОБНОВЛЕНИЕ ПУЛЬ ----
function updateBullets(dt) {
  const playerPos = new THREE.Vector3(camera.position.x, camera.position.y, camera.position.z);

  bullets.forEach(b => {
    if (!b.alive) return;
    b.mesh.position.addScaledVector(b.dir, b.speed * dt);
    b.traveled += b.speed * dt;
    if (b.traveled > 200) { scene.remove(b.mesh); b.alive = false; return; }

    // Попадание в врагов (пули игрока и союзников)
    if (b.owner === 'player' || b.owner === 'ally') {
      enemies.forEach(e => {
        if (!e.alive) return;
        if (b.mesh.position.distanceTo(e.mesh.position.clone().setY(1.2)) < 0.8) {
          hitEnemy(e, b.owner === 'player' ? 25 : 15);
          spawnBlood(b.mesh.position.clone());
          scene.remove(b.mesh); b.alive = false;
        }
      });
    }

    // Попадание во врагов (пули врагов) — в игрока
    if (b.owner === 'enemy') {
      if (b.mesh.position.distanceTo(playerPos) < 1.2) {
        playerHP -= 10;
        playerHP = Math.max(0, playerHP);
        updateHealthBar();
        spawnHitEffect(playerPos.clone());
        scene.remove(b.mesh); b.alive = false;
        if (playerHP <= 0) gameOver();
        return;
      }
      // В союзников
      allies.forEach(a => {
        if (!a.alive) return;
        if (b.mesh.position.distanceTo(a.mesh.position.clone().setY(1.2)) < 0.8) {
          a.hp -= 15;
          spawnBlood(b.mesh.position.clone());
          scene.remove(b.mesh); b.alive = false;
          if (a.hp <= 0) { scene.remove(a.mesh); a.alive = false; addKillFeed('💀 Союзник выбыл'); }
        }
      });
    }

    // Земля
    if (b.mesh.position.y < 0) { scene.remove(b.mesh); b.alive = false; }
  });

  bullets = bullets.filter(b => b.alive);
}

function hitEnemy(enemy, dmg) {
  enemy.hp -= dmg;
  if (enemy.hp <= 0) {
    scene.remove(enemy.mesh);
    enemy.alive = false;
    addKillFeed('✅ Противник уничтожен');
    checkWaveComplete();
  } else {
    // Отступить при попадании
    if (enemy.state !== 'retreat' && Math.random() < 0.5) {
      enemy.state = 'retreat';
    }
  }
}

function checkWaveComplete() {
  const alive = enemies.filter(e => e.alive).length;
  if (alive === 0) {
    setTimeout(() => spawnWave(), 3000);
    showWaveText('ВОЛНА ЗАВЕРШЕНА!');
  }
}

// ---- ЧАСТИЦЫ КРОВИ ----
function updateBlood(dt) {
  bloodParticles.forEach(p => {
    if (!p.alive) return;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.vel.y -= 9.8 * dt;
    p.life -= dt;
    if (p.life <= 0) { scene.remove(p.mesh); p.alive = false; }
  });
  bloodParticles = bloodParticles.filter(p => p.alive);
}

// ---- ДВИЖЕНИЕ ИГРОКА ----
function updatePlayer(dt) {
  const speed = player.speed;
  const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));

  if (keys['KeyW']) camera.position.addScaledVector(fwd, speed * dt);
  if (keys['KeyS']) camera.position.addScaledVector(fwd, -speed * dt);
  if (keys['KeyA']) camera.position.addScaledVector(right, -speed * dt);
  if (keys['KeyD']) camera.position.addScaledVector(right, speed * dt);

  // Граница карты
  camera.position.x = Math.max(-map.width/2+2, Math.min(map.width/2-2, camera.position.x));
  camera.position.z = Math.max(-map.height/2+2, Math.min(map.height/2-2, camera.position.z));
  camera.position.y = 1.7;

  // Поворот камеры
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;

  // Перезарядка
  if (isReloading) {
    reloadTime -= dt;
    if (reloadTime <= 0) {
      const need = 30 - ammo;
      const got = Math.min(need, ammoReserve);
      ammo += got; ammoReserve -= got;
      isReloading = false;
      updateAmmoDisplay();
    }
  }

  // Автоогонь при зажатой ЛКМ
  if (keys['Mouse0']) shoot();
  if (shootTimer > 0) shootTimer -= dt;
}

// ---- HUD ----
function updateHealthBar() {
  document.getElementById('health-fill').style.width = playerHP + '%';
  const fill = document.getElementById('health-fill');
  if (playerHP > 60) fill.style.background = '#4caf50';
  else if (playerHP > 30) fill.style.background = '#FF9800';
  else fill.style.background = '#e63946';
}

function updateAmmoDisplay() {
  document.getElementById('ammo-count').textContent = ammo;
}

function addKillFeed(text) {
  const feed = document.getElementById('kill-feed');
  const div = document.createElement('div');
  div.className = 'kill-entry';
  div.textContent = text;
  feed.appendChild(div);
  if (feed.children.length > 6) feed.removeChild(feed.firstChild);
  setTimeout(() => { if (div.parentNode) div.parentNode.removeChild(div); }, 4000);
}

// ---- МИНИМАПА ----
function drawMinimap() {
  if (!minimapCtx) return;
  const ctx = minimapCtx;
  const W = 120, H = 120;
  const scale = W / map.width;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(0,30,0,0.8)';
  ctx.fillRect(0, 0, W, H);

  const toMap = (x, z) => ({
    mx: (x + map.width/2) * scale,
    mz: (z + map.height/2) * scale
  });

  // Игрок
  const pp = toMap(camera.position.x, camera.position.z);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(pp.mx, pp.mz, 3, 0, Math.PI*2); ctx.fill();

  // Союзники
  ctx.fillStyle = playerSide === 'ALPHA' ? '#2196F3' : '#e63946';
  allies.forEach(a => {
    if (!a.alive) return;
    const p = toMap(a.mesh.position.x, a.mesh.position.z);
    ctx.beginPath(); ctx.arc(p.mx, p.mz, 2, 0, Math.PI*2); ctx.fill();
  });

  // Враги
  ctx.fillStyle = playerSide === 'ALPHA' ? '#e63946' : '#2196F3';
  enemies.forEach(e => {
    if (!e.alive) return;
    const dist = Math.hypot(e.mesh.position.x - camera.position.x, e.mesh.position.z - camera.position.z);
    if (dist > 60) return; // Только видимые
    const p = toMap(e.mesh.position.x, e.mesh.position.z);
    ctx.beginPath(); ctx.arc(p.mx, p.mz, 2, 0, Math.PI*2); ctx.fill();
  });

  // Рамка
  ctx.strokeStyle = '#555';
  ctx.strokeRect(0, 0, W, H);
}

// ---- КОНЕЦ ИГРЫ ----
function gameOver() {
  gameRunning = false;
  document.exitPointerLock();
  const el = document.getElementById('wave-info');
  el.innerHTML = '💀 УБИТ<br><small style="font-size:1rem">Волна ' + waveNumber + '</small><br><button onclick="location.reload()" style="margin-top:16px;padding:10px 24px;font-size:1rem;cursor:pointer;border:1px solid #fff;background:transparent;color:#fff;border-radius:4px">Играть снова</button>';
  el.style.opacity = 1;
}

// ---- ГЛАВНЫЙ ЦИКЛ ----
function animate() {
  if (!gameRunning) return;
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  updatePlayer(dt);

  const playerPos = new THREE.Vector3(camera.position.x, 0, camera.position.z);
  const aliveAllies = allies.filter(a => a.alive);

  enemies.forEach(e => updateEnemyAI(e, dt, aliveAllies, playerPos));
  allies.forEach(a => updateAllyAI(a, dt));
  updateBullets(dt);
  updateBlood(dt);
  drawMinimap();

  renderer.render(scene, camera);
}
