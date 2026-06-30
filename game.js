(() => {
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const comboEl = document.getElementById('combo');
  const speedEl = document.getElementById('speed');
  const messageEl = document.getElementById('message');
  const startBtn = document.getElementById('startBtn');
  const leftBtn = document.getElementById('leftBtn');
  const rightBtn = document.getElementById('rightBtn');

  const state = {
    running: false,
    gameOver: false,
    score: 0,
    best: Number(localStorage.getItem('gemGlideBest') || 0),
    combo: 1,
    comboTimer: 0,
    speed: 1,
    laneIndex: 1,
    targetLaneIndex: 1,
    lanes: [-4.5, 0, 4.5],
    spawnTimer: 0,
    spawnRate: 0.8,
    obstacleRate: 0.34,
    gemRate: 0.58,
    shake: 0,
    particles: []
  };

  bestEl.textContent = state.best.toString();

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x050816, 18, 100);
  scene.background = new THREE.Color(0x050816);

  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 250);
  camera.position.set(0, 6.5, 14);
  camera.lookAt(0, 1, -14);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  document.body.appendChild(renderer.domElement);

  const ambient = new THREE.AmbientLight(0x8bb6ff, 1.2);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(5, 18, 10);
  scene.add(sun);

  const rim = new THREE.PointLight(0x8affff, 3.5, 60);
  rim.position.set(-6, 4, 2);
  scene.add(rim);

  const floorGeo = new THREE.PlaneGeometry(70, 320, 1, 1);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x0b1130,
    metalness: 0.3,
    roughness: 0.9
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -80;
  scene.add(floor);

  const grid = new THREE.GridHelper(70, 70, 0x2a3f7a, 0x16244a);
  grid.position.y = 0.02;
  scene.add(grid);

  const laneLines = new THREE.Group();
  for (const x of state.lanes) {
    const geo = new THREE.BoxGeometry(0.08, 0.05, 300);
    const mat = new THREE.MeshStandardMaterial({ color: 0x223066, emissive: 0x11182a });
    const line = new THREE.Mesh(geo, mat);
    line.position.set(x, 0.03, -90);
    laneLines.add(line);
  }
  scene.add(laneLines);

  const player = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.75, 1.3, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x76f3ff, emissive: 0x113344, metalness: 0.2, roughness: 0.25 })
  );
  body.rotation.z = Math.PI / 2;
  player.add(body);

  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9bffea, roughness: 0.15, metalness: 0.1 })
  );
  visor.position.set(0.7, 0.25, 0);
  player.add(visor);

  const thruster = new THREE.Mesh(
    new THREE.ConeGeometry(0.33, 0.9, 12),
    new THREE.MeshStandardMaterial({ color: 0xb7ff9f, emissive: 0x4cff7a, roughness: 0.3 })
  );
  thruster.rotation.z = Math.PI / 2;
  thruster.position.set(-0.9, -0.2, 0);
  player.add(thruster);

  player.position.set(state.lanes[1], 1.35, 3.6);
  scene.add(player);

  const playerHit = { radius: 1.05 };

  const gemGeo = new THREE.OctahedronGeometry(0.65, 0);
  const gemMat = new THREE.MeshStandardMaterial({ color: 0x8cff6a, emissive: 0x205b12, metalness: 0.15, roughness: 0.2 });
  const orbGeo = new THREE.SphereGeometry(0.72, 18, 18);
  const orbMat = new THREE.MeshStandardMaterial({ color: 0xff4d61, emissive: 0x5c1018, metalness: 0.1, roughness: 0.35 });
  const boostMat = new THREE.MeshStandardMaterial({ color: 0xffd26a, emissive: 0x5f3d06, metalness: 0.1, roughness: 0.25 });

  const things = [];
  const starfield = [];
  const starGeo = new THREE.SphereGeometry(0.08, 8, 8);
  const starMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x224488, roughness: 0.8 });

  for (let i = 0; i < 170; i++) {
    const star = new THREE.Mesh(starGeo, starMat);
    star.position.set((Math.random() - 0.5) * 90, Math.random() * 40 + 2, -Math.random() * 200);
    star.scale.setScalar(Math.random() * 1.8 + 0.4);
    scene.add(star);
    starfield.push(star);
  }

  const splashGeo = new THREE.SphereGeometry(0.12, 8, 8);
  function spawnSplash(x, y, z, color = 0xffffff, count = 10) {
    for (let i = 0; i < count; i++) {
      const particle = new THREE.Mesh(
        splashGeo,
        new THREE.MeshStandardMaterial({ color, emissive: color, roughness: 0.5 })
      );
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        Math.random() * 1.4,
        (Math.random() - 0.5) * 2
      ).normalize().multiplyScalar(Math.random() * 6 + 2);
      particle.userData = { vel: dir, life: 1 };
      particle.position.set(x, y, z);
      scene.add(particle);
      state.particles.push(particle);
    }
  }

  function resetGame() {
    state.running = true;
    state.gameOver = false;
    state.score = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.speed = 1;
    state.spawnTimer = 0;
    state.spawnRate = 0.8;
    state.obstacleRate = 0.34;
    state.gemRate = 0.58;
    state.shake = 0;
    state.targetLaneIndex = 1;
    state.laneIndex = 1;
    player.position.set(state.lanes[1], 1.35, 3.6);
    player.rotation.set(0, 0, 0);

    for (const obj of things) scene.remove(obj.mesh);
    things.length = 0;

    messageEl.style.display = 'none';
  }

  function endGame() {
    state.running = false;
    state.gameOver = true;
    state.best = Math.max(state.best, Math.floor(state.score));
    localStorage.setItem('gemGlideBest', String(state.best));
    bestEl.textContent = state.best.toString();

    messageEl.style.display = 'block';
    messageEl.querySelector('h1').textContent = 'Crash! 💥';
    messageEl.querySelector('p').innerHTML = `Score: <b>${Math.floor(state.score)}</b> — Best: <b>${state.best}</b>.`;
    messageEl.querySelectorAll('p')[1].innerHTML = 'Tap restart and try to beat your best streak.';
    startBtn.textContent = 'Play Again';
  }

  function clampLane(i) {
    return Math.max(0, Math.min(state.lanes.length - 1, i));
  }

  function moveLane(dir) {
    if (!state.running) return;
    state.targetLaneIndex = clampLane(state.targetLaneIndex + dir);
  }

  function laneName(i) {
    return i === 0 ? 'left' : i === 1 ? 'mid' : 'right';
  }

  function addThing(kind, laneIndex) {
    const isGem = kind === 'gem';
    const mesh = new THREE.Mesh(isGem ? gemGeo : orbGeo, isGem ? gemMat.clone() : orbMat.clone());
    if (kind === 'boost') {
      mesh.geometry = new THREE.IcosahedronGeometry(0.72, 0);
      mesh.material = boostMat.clone();
    }
    mesh.position.set(state.lanes[laneIndex], 1.25, -95);
    mesh.rotation.set(Math.random(), Math.random(), Math.random());
    scene.add(mesh);

    things.push({
      kind,
      laneIndex,
      mesh,
      spin: (Math.random() - 0.5) * 0.12 + 0.04,
      bob: Math.random() * Math.PI * 2,
      hit: false
    });
  }

  function updateHUD() {
    scoreEl.textContent = Math.floor(state.score).toString();
    comboEl.textContent = `x${state.combo.toFixed(1)}`;
    speedEl.textContent = state.speed.toFixed(1);
  }

  function updatePlayer(dt) {
    const targetX = state.lanes[state.targetLaneIndex];
    player.position.x = THREE.MathUtils.damp(player.position.x, targetX, 12, dt);
    player.rotation.z = THREE.MathUtils.damp(player.rotation.z, (state.targetLaneIndex - 1) * -0.16, 10, dt);
    player.rotation.y = THREE.MathUtils.damp(player.rotation.y, (state.targetLaneIndex - 1) * 0.18, 10, dt);
    player.position.y = 1.35 + Math.sin(performance.now() * 0.006) * 0.04;
    player.position.z = 3.6 + Math.sin(performance.now() * 0.004) * 0.1;
  }

  function updateWorld(dt) {
    const forward = 18 * state.speed * dt;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, player.position.x * 0.12, 4, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, 6.5 + Math.sin(performance.now() * 0.0015) * 0.08, 2, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, 14 + Math.sin(performance.now() * 0.001) * 0.08, 2, dt);
    camera.lookAt(player.position.x * 0.08, 1.4, -14);

    for (const star of starfield) {
      star.position.z += forward * 1.5;
      star.rotation.x += 0.01;
      if (star.position.z > 20) {
        star.position.z = -220 - Math.random() * 80;
        star.position.x = (Math.random() - 0.5) * 90;
        star.position.y = Math.random() * 40 + 2;
      }
    }

    for (const line of laneLines.children) {
      line.position.z += forward * 1.1;
      if (line.position.z > 20) line.position.z = -110;
    }

    floor.position.z += forward * 0.9;
    if (floor.position.z > -40) floor.position.z = -80;

    grid.position.z += forward * 0.85;
    if (grid.position.z > 20) grid.position.z = 0;
  }

  function collisionCheck(obj) {
    const dx = obj.mesh.position.x - player.position.x;
    const dy = obj.mesh.position.y - player.position.y;
    const dz = obj.mesh.position.z - player.position.z;
    const dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
    return dist < playerHit.radius + (obj.kind === 'gem' ? 0.7 : 0.95);
  }

  function updateThings(dt) {
    const forward = 26 * state.speed * dt;
    const toRemove = [];

    for (const obj of things) {
      obj.mesh.position.z += forward;
      obj.mesh.rotation.x += obj.spin;
      obj.mesh.rotation.y += obj.spin * 1.3;
      obj.mesh.position.y = 1.25 + Math.sin(performance.now() * 0.004 + obj.bob) * 0.35;

      if (!obj.hit && collisionCheck(obj)) {
        obj.hit = true;
        if (obj.kind === 'gem') {
          state.score += 10 * state.combo;
          state.combo = Math.min(6, state.combo + 0.1);
          state.comboTimer = 3.0;
          state.speed = Math.min(3.2, state.speed + 0.03);
          spawnSplash(obj.mesh.position.x, obj.mesh.position.y, obj.mesh.position.z, 0x98ff7f, 8);
          obj.mesh.visible = false;
          toRemove.push(obj);
        } else if (obj.kind === 'boost') {
          state.speed = Math.min(4.0, state.speed + 0.45);
          state.score += 15;
          spawnSplash(obj.mesh.position.x, obj.mesh.position.y, obj.mesh.position.z, 0xffd26a, 14);
          obj.mesh.visible = false;
          toRemove.push(obj);
        } else {
          state.shake = 0.35;
          spawnSplash(obj.mesh.position.x, obj.mesh.position.y, obj.mesh.position.z, 0xff5566, 18);
          endGame();
          return;
        }
      }

      if (obj.mesh.position.z > 18) toRemove.push(obj);
    }

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }

    for (const obj of toRemove) {
      const idx = things.indexOf(obj);
      if (idx >= 0) things.splice(idx, 1);
      scene.remove(obj.mesh);
    }

    // spawn pacing
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0 && state.running) {
      state.spawnTimer = Math.max(0.28, state.spawnRate * (1 / state.speed));
      const lane = Math.floor(Math.random() * 3);
      const roll = Math.random();

      if (roll < state.obstacleRate) {
        addThing('obstacle', lane);
      } else if (roll < state.obstacleRate + state.gemRate) {
        addThing('gem', lane);
      } else {
        addThing('boost', lane);
      }

      if (Math.random() < 0.35) {
        const lane2 = (lane + (Math.random() < 0.5 ? 1 : 2)) % 3;
        const roll2 = Math.random();
        if (roll2 < 0.28) addThing('obstacle', lane2);
        else addThing('gem', lane2);
      }
    }

    // difficulty ramps very gently
    state.score += dt * state.speed * 1.4;
    state.speed = Math.min(4.5, 1 + state.score / 260);
    state.spawnRate = Math.max(0.46, 0.8 - state.score / 1800);
    state.obstacleRate = Math.min(0.46, 0.34 + state.score / 1400);
  }

  function updateParticles(dt) {
    const alive = [];
    for (const p of state.particles) {
      p.userData.life -= dt * 1.5;
      p.position.addScaledVector(p.userData.vel, dt);
      p.userData.vel.y -= 8 * dt;
      p.scale.multiplyScalar(0.985);
      if (p.userData.life > 0) alive.push(p);
      else scene.remove(p);
    }
    state.particles = alive;
  }

  function screenShake(dt) {
    if (state.shake > 0) {
      const s = state.shake * state.shake;
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s;
      state.shake = Math.max(0, state.shake - dt * 1.4);
    }
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;

    if (state.running) {
      updatePlayer(dt);
      updateWorld(dt);
      updateThings(dt);
      updateParticles(dt);
      updateHUD();
      screenShake(dt);
    } else {
      updateParticles(dt);
      player.rotation.y += dt * 0.6;
      player.rotation.z = Math.sin(now * 0.001) * 0.1;
      player.position.y = 1.35 + Math.sin(now * 0.003) * 0.08;
      if (!state.gameOver) updateHUD();
    }

    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  }

  function onKey(e) {
    if (e.repeat) return;
    if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') moveLane(-1);
    if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') moveLane(1);
    if ((e.key === 'Enter' || e.key === ' ') && !state.running) resetGame();
  }

  function press(btn, dir) {
    const down = (ev) => { ev.preventDefault(); moveLane(dir); };
    btn.addEventListener('pointerdown', down, { passive:false });
  }

  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  });

  startBtn.addEventListener('click', resetGame);
  press(leftBtn, -1);
  press(rightBtn, 1);

  // little autoflow trick to keep the menu from feeling dead
  let attract = 0;
  setInterval(() => {
    if (!state.running && !state.gameOver) {
      attract = (attract + 1) % 3;
      state.targetLaneIndex = attract;
    }
  }, 900);

  resetGame();
  state.running = false;
  state.gameOver = false;
  messageEl.style.display = 'block';
  messageEl.querySelector('h1').textContent = 'Gem Glide ✨';
  messageEl.querySelector('p').innerHTML = 'Slide left and right, collect glowing gems, keep the combo alive, and dodge the red crash orbs.';
  messageEl.querySelectorAll('p')[1].innerHTML = 'Desktop: <b>A/D</b> or <b>Arrow Keys</b>. Mobile: use the buttons below.';
  startBtn.textContent = 'Tap to Start';
  updateHUD();
  requestAnimationFrame(loop);
})();
