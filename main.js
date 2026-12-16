import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAMERA_CONFIG,
  DIFFICULTY,
  DIFFICULTY_PRESETS,
  PHYSICS,
  REALM_CONFIGS,
  STARTING_LIVES,
} from './settings.js';
import { soundEngine } from './audio.js';
import { UIController } from './ui.js';
import { PlayerController } from './player.js';
import { ObstacleSystem } from './obstacles.js';
import { LevelManager } from './levels.js';

const mountEl = document.getElementById('game-canvas-mount');

const isSoftwareGl = (() => {
  const probe = document.createElement('canvas').getContext('webgl2');
  if (!probe) return true;
  const ext = probe.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
  const gpu = String(probe.getParameter(param));
  probe.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

const renderer = new THREE.WebGLRenderer({
  antialias: !isSoftwareGl,
  powerPreference: 'high-performance',
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !isSoftwareGl;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
mountEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  CAMERA_CONFIG.BASE_FOV,
  window.innerWidth / window.innerHeight,
  0.2,
  550
);

// Procedural Studio IBL
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
pmremGenerator.dispose();

// Lighting Rig
const hemiLight = new THREE.HemisphereLight(0x9bd4ff, 0x9c6b3b, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff0cc, 1.9);
sunLight.position.set(24, 42, 18);
sunLight.castShadow = !isSoftwareGl;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 115;
const shadowBounds = 28;
sunLight.shadow.camera.left = -shadowBounds;
sunLight.shadow.camera.right = shadowBounds;
sunLight.shadow.camera.top = shadowBounds;
sunLight.shadow.camera.bottom = -shadowBounds;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.02;
scene.add(sunLight);
scene.add(sunLight.target);

// Custom Gradient Sky Dome
const skyUniforms = {
  topColor: { value: new THREE.Color(REALM_CONFIGS[0].skyTop) },
  horizonColor: { value: new THREE.Color(REALM_CONFIGS[0].skyHorizon) },
  bottomColor: { value: new THREE.Color(REALM_CONFIGS[0].skyBottom) },
};
const skyGeo = new THREE.SphereGeometry(360, 32, 20);
const skyMat = new THREE.ShaderMaterial({
  uniforms: skyUniforms,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  vertexShader: `
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform vec3 topColor;
    uniform vec3 horizonColor;
    uniform vec3 bottomColor;
    varying vec3 vWorldPos;
    void main() {
      float h = normalize(vWorldPos).y;
      vec3 col = mix(horizonColor, topColor, smoothstep(0.0, 0.65, max(h, 0.0)));
      col = mix(col, bottomColor, smoothstep(0.0, 0.38, max(-h, 0.0)));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const skyDome = new THREE.Mesh(skyGeo, skyMat);
scene.add(skyDome);
scene.fog = new THREE.FogExp2(REALM_CONFIGS[0].fogColor, REALM_CONFIGS[0].fogDensity);

// Instanced Drifting Cloud Sea
const CLOUD_COUNT = 72;
const cloudGeo = new THREE.DodecahedronGeometry(1, 1);
const cloudMat = new THREE.MeshStandardMaterial({
  color: REALM_CONFIGS[0].cloudColor,
  roughness: 0.92,
  metalness: 0.02,
});
const cloudInstanced = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUD_COUNT);
cloudInstanced.frustumCulled = false;
const cloudData = [];
const _dummy = new THREE.Object3D();

for (let i = 0; i < CLOUD_COUNT; i++) {
  const item = {
    x: (Math.random() - 0.5) * 260,
    y: -26 - Math.random() * 14,
    z: -Math.random() * 300 + 40,
    sx: 10 + Math.random() * 16,
    sy: 2.8 + Math.random() * 3.5,
    sz: 9 + Math.random() * 14,
    speed: 1.2 + Math.random() * 2.2,
    rotY: Math.random() * Math.PI * 2,
  };
  cloudData.push(item);
  _dummy.position.set(item.x, item.y, item.z);
  _dummy.rotation.set(0, item.rotY, 0);
  _dummy.scale.set(item.sx, item.sy, item.sz);
  _dummy.updateMatrix();
  cloudInstanced.setMatrixAt(i, _dummy.matrix);
}
cloudInstanced.instanceMatrix.needsUpdate = true;
scene.add(cloudInstanced);

// 3D Particle Burst System (Double Jump Rings, Relic Bursts, Crystal Shatters)
const PARTICLE_POOL_SIZE = 72;
const particles = [];
const pGeo = new THREE.OctahedronGeometry(0.16, 0);
for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
  const pMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0,
  });
  const mesh = new THREE.Mesh(pGeo, pMat);
  mesh.visible = false;
  scene.add(mesh);
  particles.push({
    mesh,
    mat: pMat,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.5,
  });
}

let particleCursor = 0;
function spawnBurst(pos, colorHex, count = 10, ringMode = false) {
  for (let i = 0; i < count; i++) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % PARTICLE_POOL_SIZE;
    p.mesh.position.set(pos.x, pos.y + (ringMode ? 0.15 : 0.7), pos.z);
    p.mat.color.setHex(colorHex);
    p.mat.opacity = 1;
    p.mesh.visible = true;
    p.maxLife = ringMode ? 0.38 : 0.52;
    p.life = p.maxLife;

    if (ringMode) {
      const ang = (i / count) * Math.PI * 2;
      const spd = 6.5;
      p.vx = Math.cos(ang) * spd;
      p.vy = 0.8;
      p.vz = Math.sin(ang) * spd;
    } else {
      p.vx = (Math.random() - 0.5) * 9.5;
      p.vy = 2.5 + Math.random() * 6.5;
      p.vz = (Math.random() - 0.5) * 9.5;
    }
  }
}

function updateParticles(dt) {
  for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
    const p = particles[i];
    if (p.life <= 0) continue;
    p.life -= dt;
    p.vy -= 14 * dt;
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.mesh.rotation.x += dt * 7;
    p.mesh.rotation.y += dt * 7;
    const t = Math.max(0, p.life / p.maxLife);
    p.mat.opacity = t;
    p.mesh.scale.setScalar(0.5 + t * 0.9);
    if (p.life <= 0) p.mesh.visible = false;
  }
}

// Core Gameplay Subsystems
const obstacles = new ObstacleSystem(scene);
const levelManager = new LevelManager(scene, renderer, obstacles);
const player = new PlayerController(scene);

const state = {
  mode: 'start',
  realmIndex: 0,
  lives: STARTING_LIVES,
  score: 0,
  combo: 1,
  maxCombo: 1,
  comboTimer: 0,
  relics: 0,
  portalZ: -188,
  bossArenaZ: null,
  orbitAngle: 0,
  camRoll: 0,
  shakeAmount: 0,
};

function applyRealmAtmosphere(index) {
  const cfg = REALM_CONFIGS[index];
  skyUniforms.topColor.value.setHex(cfg.skyTop);
  skyUniforms.horizonColor.value.setHex(cfg.skyHorizon);
  skyUniforms.bottomColor.value.setHex(cfg.skyBottom);
  scene.fog.color.setHex(cfg.fogColor);
  scene.fog.density = cfg.fogDensity;
  hemiLight.color.setHex(cfg.hemiSky);
  hemiLight.groundColor.setHex(cfg.hemiGround);
  hemiLight.intensity = cfg.hemiIntensity;
  sunLight.color.setHex(cfg.sunColor);
  sunLight.intensity = cfg.sunIntensity;
  cloudMat.color.setHex(cfg.cloudColor);
}

function loadRealmGeometry(index) {
  obstacles.dispose();
  const info = levelManager.buildRealm(index);
  state.portalZ = info.portalZ;
  state.bossArenaZ = info.bossArenaZ;
  player.reset(new THREE.Vector3(0, 0.25, 0));
  applyRealmAtmosphere(index);
}

function triggerHit() {
  if (player.invulnTimer > 0 || state.mode !== 'playing') return;
  const preset = DIFFICULTY_PRESETS[DIFFICULTY] || DIFFICULTY_PRESETS.balanced;
  state.lives -= 1;
  state.combo = 1;
  state.comboTimer = 0;
  state.shakeAmount = 0.45;
  player.invulnTimer = preset.extraHitInvuln;
  soundEngine.playHit();
  spawnBurst(player.root.position, 0xf43f5e, 14, false);

  if (state.lives <= 0) {
    endRun('gameOver');
  }
}

function endRun(endMode) {
  state.mode = endMode;
  ui.clearMovementInputs();
  if (endMode === 'gameOver') {
    soundEngine.playGameOver();
  } else {
    soundEngine.playPortal();
    spawnBurst(player.root.position, 0xfbbf24, 24, false);
  }
  ui.showScreen(endMode, {
    score: state.score,
    relics: state.relics,
    maxCombo: state.maxCombo,
    realmIndex: state.realmIndex,
  });
}

function startRun(realmIndex) {
  state.realmIndex = realmIndex;
  state.mode = 'playing';
  state.lives = STARTING_LIVES;
  state.score = 0;
  state.combo = 1;
  state.maxCombo = 1;
  state.comboTimer = 0;
  state.relics = 0;
  state.shakeAmount = 0;
  state.camRoll = 0;

  ui.clearMovementInputs();
  loadRealmGeometry(realmIndex);

  camera.position.set(0, CAMERA_CONFIG.OFFSET_Y, CAMERA_CONFIG.OFFSET_Z);
  camera.fov = CAMERA_CONFIG.BASE_FOV;
  camera.updateProjectionMatrix();

  soundEngine.playPortal();
  ui.showScreen('playing');
  syncHUD();
}

function syncHUD() {
  const totalDist = Math.abs(state.portalZ);
  const progress = THREE.MathUtils.clamp(Math.abs(player.root.position.z) / totalDist, 0, 1);

  let bossText = null;
  if (obstacles.boss && !obstacles.boss.defeated && state.bossArenaZ && player.root.position.z <= state.bossArenaZ) {
    const left = obstacles.boss.anchorsRemaining;
    bossText = `Guardian Shield · Dash ${left} Anchor${left === 1 ? '' : 's'}`;
  } else if (obstacles.boss && obstacles.boss.defeated) {
    bossText = 'Portal Unlocked · Enter Now';
  }

  ui.updateHUD({
    lives: state.lives,
    realmName: REALM_CONFIGS[state.realmIndex].name,
    progress,
    bossText,
    score: state.score,
    combo: state.combo,
    dashCharge: player.getDashCharge(),
  });
}

const ui = new UIController({
  onPreviewRealm(idx) {
    state.realmIndex = idx;
    loadRealmGeometry(idx);
  },
  onStartRealm(idx) {
    startRun(idx);
  },
  onTogglePause() {
    if (state.mode === 'playing') {
      state.mode = 'paused';
      ui.clearMovementInputs();
      ui.showScreen('paused', { realmIndex: state.realmIndex });
    } else if (state.mode === 'paused') {
      state.mode = 'playing';
      ui.showScreen('playing');
    }
  },
  onRestartRealm() {
    startRun(state.realmIndex);
  },
  onNextRealm() {
    const next = Math.min(REALM_CONFIGS.length - 1, state.realmIndex + 1);
    ui.selectRealm(next);
    startRun(next);
  },
  onReturnToMenu() {
    state.mode = 'start';
    ui.clearMovementInputs();
    loadRealmGeometry(ui.selectedRealmIndex);
    ui.showScreen('start');
  },
});

renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  ui.setContextLost(true);
});

renderer.domElement.addEventListener('webglcontextrestored', () => {
  ui.setContextLost(false);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
});

const clock = new THREE.Clock();
let frameId = 0;

function afterDraw(cb) {
  const gl = renderer.getContext();
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (status === gl.UNSIGNALED) {
      frameId = window.setTimeout(poll, 5);
    } else {
      gl.deleteSync(sync);
      frameId = window.setTimeout(cb, 80);
    }
  };
  frameId = window.setTimeout(poll, 5);
}

const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();

function tick() {
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, PHYSICS.MAX_DELTA_TIME);
  const elapsed = clock.elapsedTime;

  if (state.mode !== 'paused') {
    // Cloud drift relative to player Z
    const playerZ = player.root.position.z;
    for (let i = 0; i < CLOUD_COUNT; i++) {
      const c = cloudData[i];
      c.x += c.speed * dt;
      if (c.x > 135) c.x = -135;
      if (c.z > playerZ + 55) c.z -= 300;
      _dummy.position.set(c.x, c.y, c.z);
      _dummy.rotation.set(0, c.rotY, 0);
      _dummy.scale.set(c.sx, c.sy, c.sz);
      _dummy.updateMatrix();
      cloudInstanced.setMatrixAt(i, _dummy.matrix);
    }
    cloudInstanced.instanceMatrix.needsUpdate = true;
    updateParticles(dt);
  }

  if (state.mode === 'start') {
    state.orbitAngle += dt * 0.2;
    const radius = 20;
    camera.position.set(
      Math.sin(state.orbitAngle) * radius,
      7.2 + Math.sin(elapsed * 0.6) * 0.8,
      -8 + Math.cos(state.orbitAngle) * radius
    );
    camera.lookAt(0, 1.4, -10);
    camera.fov = THREE.MathUtils.damp(camera.fov, CAMERA_CONFIG.BASE_FOV, 6, dt);
    camera.updateProjectionMatrix();
  } else if (state.mode === 'playing') {
    // Combo decay
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }

    const inputFrame = {
      left: ui.input.left,
      right: ui.input.right,
      sprint: ui.input.sprint,
      brake: ui.input.brake,
      jumpTriggered: ui.consumeJump(),
      dashTriggered: ui.consumeDash(),
    };

    levelManager.update(dt, elapsed);

    player.update(dt, inputFrame, levelManager.platforms, {
      onDoubleJump(pos) {
        spawnBurst(pos, 0x38bdf8, 12, true);
      },
      onDashStart(pos) {
        state.shakeAmount = Math.max(state.shakeAmount, 0.22);
        spawnBurst(pos, 0x22d3ee, 10, false);
      },
      onLand() {
        state.shakeAmount = Math.max(state.shakeAmount, 0.08);
      },
    });

    obstacles.update(dt, elapsed, player, {
      onCollectRelic(points, isCore, pos) {
        state.relics += 1;
        state.combo = Math.min(8, state.combo + 1);
        state.maxCombo = Math.max(state.maxCombo, state.combo);
        state.comboTimer = PHYSICS.COMBO_WINDOW;
        state.score += points * state.combo;
        soundEngine.playRelic(state.combo, isCore);
        spawnBurst(pos, isCore ? 0x22d3ee : 0xfbbf24, isCore ? 16 : 9, false);
      },
      onBoost() {
        state.shakeAmount = Math.max(state.shakeAmount, 0.16);
      },
      onWindRing(pos) {
        spawnBurst(pos, 0x38bdf8, 14, true);
      },
      onCrystalSmash(pos) {
        state.score += 25 * state.combo;
        state.shakeAmount = Math.max(state.shakeAmount, 0.34);
        player.dashCooldownTimer *= 0.45;
        spawnBurst(pos, 0x67e8f9, 18, false);
      },
      onAnchorShattered(remaining, pos) {
        state.score += 100 * state.combo;
        state.shakeAmount = Math.max(state.shakeAmount, 0.42);
        player.dashCooldownTimer *= 0.3;
        spawnBurst(pos, 0x22d3ee, 22, false);
      },
      onBossDefeated(pos) {
        state.score += 300;
        state.shakeAmount = 0.6;
        soundEngine.playPortal();
        spawnBurst(pos, 0xfbbf24, 30, false);
      },
      onPlayerHit() {
        triggerHit();
      },
      onPortalEntered() {
        state.score += 250;
        const isFinalRealm = state.realmIndex >= REALM_CONFIGS.length - 1;
        endRun(isFinalRealm ? 'victory' : 'levelComplete');
      },
    });

    // Check void fall
    if (player.root.position.y < PHYSICS.FALL_VOID_Y) {
      state.lives -= 1;
      state.combo = 1;
      state.comboTimer = 0;
      soundEngine.playHit();
      if (state.lives <= 0) {
        endRun('gameOver');
      } else {
        player.respawnAtLastSafe();
        state.shakeAmount = 0.35;
      }
    }

    // Dynamic Third-Person Camera Rig (Spring follow, banking roll, FOV boost, landing dip, shake)
    const pPos = player.root.position;
    const steerDir = (ui.input.right ? 1 : 0) - (ui.input.left ? 1 : 0);

    _camTargetPos.set(
      pPos.x * 0.72,
      pPos.y + CAMERA_CONFIG.OFFSET_Y - player.landingDip,
      pPos.z + CAMERA_CONFIG.OFFSET_Z
    );
    const followFactor = 1 - Math.exp(-CAMERA_CONFIG.FOLLOW_DAMP * dt);
    camera.position.lerp(_camTargetPos, followFactor);

    if (state.shakeAmount > 0.005) {
      camera.position.x += (Math.random() - 0.5) * state.shakeAmount;
      camera.position.y += (Math.random() - 0.5) * state.shakeAmount;
      state.shakeAmount = THREE.MathUtils.damp(state.shakeAmount, 0, 12, dt);
    }

    _camLookTarget.set(
      pPos.x * 0.8,
      pPos.y + 1.5,
      pPos.z + CAMERA_CONFIG.LOOK_AHEAD_Z
    );
    camera.lookAt(_camLookTarget);

    // Subtle steering bank tilt
    const targetRoll = -steerDir * CAMERA_CONFIG.BANK_MAX_RAD;
    state.camRoll = THREE.MathUtils.damp(state.camRoll, targetRoll, CAMERA_CONFIG.BANK_DAMP, dt);
    camera.rotation.z += state.camRoll;

    // Dynamic FOV widening on Dash or Speed Boost
    const targetFov =
      player.isDashing() || player.isBoosting()
        ? CAMERA_CONFIG.BOOST_FOV
        : CAMERA_CONFIG.BASE_FOV;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, CAMERA_CONFIG.FOV_DAMP, dt);
      camera.updateProjectionMatrix();
    }

    // Keep Directional Sun shadow frustum centered near player
    sunLight.position.set(pPos.x + 24, pPos.y + 42, pPos.z + 18);
    sunLight.target.position.copy(pPos);
    sunLight.target.updateMatrixWorld();

    syncHUD();
  }

  skyDome.position.copy(camera.position);
  renderer.render(scene, camera);

  if (isSoftwareGl) afterDraw(tick);
  else frameId = requestAnimationFrame(tick);
}

loadRealmGeometry(0);
ui.showScreen('start');
tick();
