import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  ASSETS_CONFIG,
  DASH_COOLDOWN,
  DASH_SPEED,
  DIFFICULTY,
  DIFFICULTY_PRESETS,
  DOUBLE_JUMP_FORCE,
  GRAVITY,
  JUMP_FORCE,
  PHYSICS,
  PLAYER_SPEED,
} from './settings.js';
import { soundEngine } from './audio.js';

const _tempBox = new THREE.Box3();
const _tempVec = new THREE.Vector3();
const _boxSize = new THREE.Vector3(0.7, 1.85, 0.65);

export class PlayerController {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.visualGroup = new THREE.Group();
    this.root.add(this.visualGroup);
    scene.add(this.root);

    this.disposables = [];
    this.parts = this._buildProceduralRunner();
    this._createLandingReticle();
    this._createDashTrail();

    if (ASSETS_CONFIG.USE_CUSTOM_MODELS) {
      this._tryLoadCustomModel();
    }

    this.reset(new THREE.Vector3(0, 0.2, 0));
  }

  _track(obj) {
    this.disposables.push(obj);
    return obj;
  }

  _buildProceduralRunner() {
    const suitMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.62,
        metalness: 0.25,
      })
    );
    const armorMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.28,
        metalness: 0.68,
      })
    );
    const trimMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        roughness: 0.25,
        metalness: 0.85,
      })
    );
    const visorMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 2.0,
        roughness: 0.15,
        metalness: 0.2,
      })
    );
    const scarfMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.55,
        roughness: 0.5,
        metalness: 0.1,
      })
    );

    const bodyPivot = new THREE.Group();
    this.visualGroup.add(bodyPivot);

    // Torso & Chestplate
    const torso = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.56, 0.68, 0.34)),
      suitMat
    );
    torso.position.y = 1.18;
    torso.castShadow = true;
    bodyPivot.add(torso);

    const chestPlate = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.62, 0.36, 0.39)),
      armorMat
    );
    chestPlate.position.set(0, 1.32, 0);
    chestPlate.castShadow = true;
    bodyPivot.add(chestPlate);

    // Thruster Pack
    const pack = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.4, 0.44, 0.22)),
      armorMat
    );
    pack.position.set(0, 1.24, 0.24);
    pack.castShadow = true;
    bodyPivot.add(pack);

    const thrusterCore = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.11, 0.14, 0.14, 12)),
      visorMat
    );
    thrusterCore.rotation.x = Math.PI / 2;
    thrusterCore.position.set(0, 1.2, 0.36);
    bodyPivot.add(thrusterCore);

    // Head & Glowing Visor
    const head = new THREE.Group();
    head.position.set(0, 1.74, 0);
    const helmet = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.38, 0.36, 0.4)),
      armorMat
    );
    helmet.castShadow = true;
    head.add(helmet);

    const visor = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.34, 0.13, 0.1)),
      visorMat
    );
    visor.position.set(0, 0.02, -0.18);
    head.add(visor);

    const crest = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(0.1, 0.12, 0.36)),
      trimMat
    );
    crest.position.set(0, 0.2, 0.02);
    head.add(crest);
    bodyPivot.add(head);

    // Articulated Limbs (pivoted at shoulders and hips)
    const armGeo = this._track(new THREE.BoxGeometry(0.17, 0.56, 0.18));
    armGeo.translate(0, -0.24, 0);
    const legGeo = this._track(new THREE.BoxGeometry(0.2, 0.68, 0.22));
    legGeo.translate(0, -0.34, 0);
    const bootGeo = this._track(new THREE.BoxGeometry(0.22, 0.16, 0.32));

    const leftArm = new THREE.Mesh(armGeo, armorMat);
    leftArm.position.set(-0.4, 1.44, 0);
    leftArm.castShadow = true;
    bodyPivot.add(leftArm);

    const rightArm = new THREE.Mesh(armGeo, armorMat);
    rightArm.position.set(0.4, 1.44, 0);
    rightArm.castShadow = true;
    bodyPivot.add(rightArm);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.17, 0.84, 0);
    const leftLegMesh = new THREE.Mesh(legGeo, suitMat);
    leftLegMesh.castShadow = true;
    const leftBoot = new THREE.Mesh(bootGeo, trimMat);
    leftBoot.position.set(0, -0.68, -0.04);
    leftBoot.castShadow = true;
    leftLeg.add(leftLegMesh, leftBoot);
    bodyPivot.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.17, 0.84, 0);
    const rightLegMesh = new THREE.Mesh(legGeo, suitMat);
    rightLegMesh.castShadow = true;
    const rightBoot = new THREE.Mesh(bootGeo, trimMat);
    rightBoot.position.set(0, -0.68, -0.04);
    rightBoot.castShadow = true;
    rightLeg.add(rightLegMesh, rightBoot);
    bodyPivot.add(rightLeg);

    // Flowing 3-segment Energy Scarf
    const scarfSegs = [];
    let parent = bodyPivot;
    for (let i = 0; i < 3; i++) {
      const seg = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(0.24 - i * 0.04, 0.06, 0.38)),
        scarfMat
      );
      if (i === 0) {
        seg.position.set(0, 1.48, 0.32);
      } else {
        seg.position.set(0, 0, 0.34);
      }
      parent.add(seg);
      scarfSegs.push(seg);
      parent = seg;
    }

    // Energy Dash Shield Aura
    const dashAuraMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        wireframe: true,
      })
    );
    const dashAura = new THREE.Mesh(
      this._track(new THREE.IcosahedronGeometry(0.95, 1)),
      dashAuraMat
    );
    dashAura.position.y = 1.05;
    dashAura.visible = false;
    this.visualGroup.add(dashAura);

    return {
      bodyPivot,
      head,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      scarfSegs,
      dashAura,
      dashAuraMat,
      thrusterCore,
    };
  }

  _tryLoadCustomModel() {
    const loader = new GLTFLoader();
    loader.load(
      ASSETS_CONFIG.models.runner,
      (gltf) => {
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const scale = 1.9 / Math.max(size.y, 0.01);
        model.scale.setScalar(scale);
        box.setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.set(-center.x, -box.min.y, -center.z);
        model.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        this.parts.bodyPivot.visible = false;
        this.visualGroup.add(model);
      },
      undefined,
      () => {
        // Keep procedural runner cleanly
      }
    );
  }

  _createLandingReticle() {
    this.reticleGroup = new THREE.Group();
    const shadowMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x050811,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    const shadowDisc = new THREE.Mesh(
      this._track(new THREE.CircleGeometry(0.55, 24)),
      shadowMat
    );
    shadowDisc.rotation.x = -Math.PI / 2;

    const ringMat = this._track(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const ringMesh = new THREE.Mesh(
      this._track(new THREE.RingGeometry(0.58, 0.72, 28)),
      ringMat
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.01;

    this.reticleGroup.add(shadowDisc, ringMesh);
    this.reticleShadowMat = shadowMat;
    this.reticleRingMat = ringMat;
    this.scene.add(this.reticleGroup);
  }

  _createDashTrail() {
    this.trailCount = 8;
    this.trailNodes = [];
    const trailGeo = this._track(new THREE.BoxGeometry(0.36, 0.8, 0.14));
    for (let i = 0; i < this.trailCount; i++) {
      const mat = this._track(
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(trailGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.trailNodes.push({ mesh, mat, life: 0 });
    }
    this.trailTimer = 0;
    this.trailIndex = 0;
  }

  reset(spawnPos = new THREE.Vector3(0, 0.2, 0)) {
    this.root.position.copy(spawnPos);
    this.prevY = spawnPos.y;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.grounded = true;
    this.jumpsRemaining = 2;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.dashTimer = 0;
    this.dashCooldownTimer = 0;
    this.boostTimer = 0;
    this.invulnTimer = 0;
    this.runCycle = 0;
    this.landingDip = 0;
    this.lastSafePos = spawnPos.clone();
    this.standingPlatform = null;
    this.visualGroup.visible = true;
    this.visualGroup.scale.set(1, 1, 1);
    this.parts.dashAura.visible = false;
    this.trailNodes.forEach((n) => {
      n.mesh.visible = false;
      n.life = 0;
    });
  }

  respawnAtLastSafe() {
    this.root.position.copy(this.lastSafePos);
    this.root.position.y += 1.2;
    this.prevY = this.root.position.y;
    this.vx = 0;
    this.vy = 0;
    this.grounded = false;
    this.jumpsRemaining = 2;
    this.dashTimer = 0;
    this.invulnTimer = 1.4;
  }

  applyWindLift(liftVelocity = PHYSICS.WIND_RING_LIFT) {
    this.vy = liftVelocity;
    this.grounded = false;
    this.jumpsRemaining = 1;
    this.coyoteTimer = 0;
  }

  applyBoostPad() {
    this.boostTimer = PHYSICS.BOOST_DURATION;
    soundEngine.playBoost();
  }

  isDashing() {
    return this.dashTimer > 0;
  }

  isBoosting() {
    return this.boostTimer > 0;
  }

  getDashCharge() {
    if (this.dashCooldownTimer <= 0) return 1;
    return 1 - Math.min(1, this.dashCooldownTimer / DASH_COOLDOWN);
  }

  getBoundingBox() {
    _tempVec.set(
      this.root.position.x,
      this.root.position.y + 0.95,
      this.root.position.z
    );
    _tempBox.setFromCenterAndSize(_tempVec, _boxSize);
    return _tempBox;
  }

  update(dt, input, platforms, hooks = {}) {
    const preset = DIFFICULTY_PRESETS[DIFFICULTY] || DIFFICULTY_PRESETS.balanced;

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.dashCooldownTimer > 0) {
      this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
    }
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);

    // Queue jump buffer & dash trigger
    if (input.jumpTriggered) {
      this.jumpBufferTimer = preset.jumpBuffer;
    } else if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (input.dashTriggered && this.dashCooldownTimer <= 0 && this.dashTimer <= 0) {
      this.dashTimer = PHYSICS.DASH_DURATION;
      this.dashCooldownTimer = DASH_COOLDOWN;
      this.vy = Math.max(this.vy, 1.6);
      soundEngine.playDash();
      hooks.onDashStart?.(this.root.position);
    }

    // Carry horizontal/vertical delta from moving platform if standing on one
    if (this.grounded && this.standingPlatform && this.standingPlatform.delta) {
      this.root.position.x += this.standingPlatform.delta.x;
      this.root.position.y += this.standingPlatform.delta.y;
      this.root.position.z += this.standingPlatform.delta.z;
    }

    // Forward velocity (-Z)
    let forwardSpeed = PLAYER_SPEED * preset.speedScale;
    if (input.sprint) forwardSpeed *= PHYSICS.SPRINT_MULTIPLIER;
    if (input.brake) forwardSpeed *= PHYSICS.BRAKE_MULTIPLIER;
    if (this.boostTimer > 0) forwardSpeed *= PHYSICS.BOOST_SPEED_MULT;
    if (this.dashTimer > 0) {
      forwardSpeed = DASH_SPEED * preset.speedScale;
      this.dashTimer = Math.max(0, this.dashTimer - dt);
    }
    this.vz = -forwardSpeed;

    // Lateral steering (X)
    const steerDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const airFactor = this.grounded ? 1.0 : PHYSICS.AIR_STEER_FACTOR;
    const targetVx = steerDir * PHYSICS.STRAFE_SPEED * airFactor;
    this.vx = THREE.MathUtils.damp(this.vx, targetVx, PHYSICS.STRAFE_ACCEL, dt);

    // Coyote timer
    if (this.grounded) {
      this.coyoteTimer = preset.coyoteTime;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Execute buffered jump (ground/coyote or double jump)
    if (this.jumpBufferTimer > 0) {
      if (this.coyoteTimer > 0) {
        this.vy = JUMP_FORCE;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.jumpsRemaining = 1;
        this.standingPlatform = null;
        this.visualGroup.scale.set(0.84, 1.22, 0.84);
        soundEngine.playJump(false);
      } else if (this.jumpsRemaining > 0) {
        this.vy = DOUBLE_JUMP_FORCE;
        this.jumpsRemaining = 0;
        this.jumpBufferTimer = 0;
        this.visualGroup.scale.set(0.8, 1.25, 0.8);
        soundEngine.playJump(true);
        hooks.onDoubleJump?.(this.root.position);
      }
    }

    // Apply gravity (lighter glide during active Energy Dash)
    const gravScale = this.dashTimer > 0 ? 0.22 : 1.0;
    this.vy -= GRAVITY * gravScale * dt;

    // Integrate position
    this.prevY = this.root.position.y;
    this.root.position.x += this.vx * dt;
    this.root.position.y += this.vy * dt;
    this.root.position.z += this.vz * dt;

    // Platform grounding & highest surface below for Depth Reticle
    const wasGrounded = this.grounded;
    let landedPlatform = null;
    let highestBelowY = -Infinity;
    const px = this.root.position.x;
    const py = this.root.position.y;
    const pz = this.root.position.z;
    const footPad = 0.34;

    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (!p.solid) continue;

      const halfW = p.width * 0.5 + footPad;
      const halfD = p.depth * 0.5 + footPad;
      const pPos = p.mesh.position;

      if (Math.abs(px - pPos.x) <= halfW && Math.abs(pz - pPos.z) <= halfD) {
        const topY = pPos.y + p.height * 0.5;
        if (topY <= py + 0.45 && topY > highestBelowY) {
          highestBelowY = topY;
        }
        if (
          this.vy <= 0 &&
          this.prevY >= topY - 0.38 &&
          py <= topY + 0.14
        ) {
          if (!landedPlatform || topY > landedPlatform.topY) {
            landedPlatform = { platform: p, topY };
          }
        }
      }
    }

    if (landedPlatform) {
      this.root.position.y = landedPlatform.topY;
      this.vy = 0;
      this.grounded = true;
      this.jumpsRemaining = 2;
      this.standingPlatform = landedPlatform.platform;

      if (landedPlatform.platform.type === 'collapse') {
        landedPlatform.platform.triggered = true;
      } else if (landedPlatform.platform.type !== 'phase' && !landedPlatform.platform.isBossFloor) {
        this.lastSafePos.set(
          landedPlatform.platform.mesh.position.x,
          landedPlatform.topY,
          landedPlatform.platform.mesh.position.z
        );
      }

      if (!wasGrounded) {
        this.landingDip = 0.28;
        this.visualGroup.scale.set(1.2, 0.82, 1.2);
        hooks.onLand?.();
      }
    } else {
      this.grounded = false;
      this.standingPlatform = null;
    }

    // Update 3D Landing Shadow / Depth Reticle
    if (highestBelowY > -Infinity) {
      const dist = Math.max(0, this.root.position.y - highestBelowY);
      this.reticleGroup.visible = true;
      this.reticleGroup.position.set(px, highestBelowY + 0.03, pz);
      const shrink = THREE.MathUtils.clamp(1 - dist * 0.045, 0.45, 1.0);
      this.reticleGroup.scale.setScalar(shrink);
      this.reticleShadowMat.opacity = THREE.MathUtils.clamp(0.48 - dist * 0.03, 0.14, 0.48);
      this.reticleRingMat.opacity = this.grounded ? 0.4 : 0.9;
      this.reticleRingMat.color.setHex(this.jumpsRemaining === 0 ? 0xf59e0b : 0x38bdf8);
    } else {
      this.reticleGroup.visible = false;
    }

    // Update Procedural Limb Animation & Dash Visuals
    this._animateCharacter(dt, forwardSpeed, steerDir);
    this._updateDashTrail(dt);
  }

  _animateCharacter(dt, forwardSpeed, steerDir) {
    // Recover squash/stretch smoothly
    this.visualGroup.scale.x = THREE.MathUtils.damp(this.visualGroup.scale.x, 1, 14, dt);
    this.visualGroup.scale.y = THREE.MathUtils.damp(this.visualGroup.scale.y, 1, 14, dt);
    this.visualGroup.scale.z = THREE.MathUtils.damp(this.visualGroup.scale.z, 1, 14, dt);
    this.landingDip = THREE.MathUtils.damp(this.landingDip, 0, 12, dt);

    const speedRatio = forwardSpeed / PLAYER_SPEED;
    this.runCycle += dt * 11.5 * speedRatio;

    // Forward sprint lean + lateral bank tilt
    const targetPitch = this.dashTimer > 0 ? -0.45 : -0.14 * speedRatio;
    const targetRoll = -steerDir * 0.22;
    this.parts.bodyPivot.rotation.x = THREE.MathUtils.damp(
      this.parts.bodyPivot.rotation.x,
      targetPitch,
      12,
      dt
    );
    this.parts.bodyPivot.rotation.z = THREE.MathUtils.damp(
      this.parts.bodyPivot.rotation.z,
      targetRoll,
      12,
      dt
    );

    if (this.grounded) {
      const swing = Math.sin(this.runCycle) * 0.85;
      this.parts.leftLeg.rotation.x = swing;
      this.parts.rightLeg.rotation.x = -swing;
      this.parts.leftArm.rotation.x = -swing * 0.85;
      this.parts.rightArm.rotation.x = swing * 0.85;
      this.parts.bodyPivot.position.y = Math.abs(Math.cos(this.runCycle)) * 0.08;
    } else {
      const airPose = this.vy > 0 ? 0.55 : -0.35;
      this.parts.leftLeg.rotation.x = THREE.MathUtils.damp(this.parts.leftLeg.rotation.x, airPose, 10, dt);
      this.parts.rightLeg.rotation.x = THREE.MathUtils.damp(this.parts.rightLeg.rotation.x, -airPose * 0.7, 10, dt);
      this.parts.leftArm.rotation.x = THREE.MathUtils.damp(this.parts.leftArm.rotation.x, -0.7, 10, dt);
      this.parts.rightArm.rotation.x = THREE.MathUtils.damp(this.parts.rightArm.rotation.x, -0.7, 10, dt);
      this.parts.bodyPivot.position.y = THREE.MathUtils.damp(this.parts.bodyPivot.position.y, 0, 10, dt);
    }

    // Scarf wave
    this.parts.scarfSegs.forEach((seg, idx) => {
      seg.rotation.x = 0.16 + Math.sin(this.runCycle * 1.4 - idx * 0.8) * 0.18;
      seg.rotation.y = Math.cos(this.runCycle * 1.1 - idx * 0.6) * 0.14 - steerDir * 0.12;
    });

    // Dash aura & invulnerability blink
    const dashing = this.dashTimer > 0;
    this.parts.dashAura.visible = dashing;
    if (dashing) {
      this.parts.dashAuraMat.opacity = 0.55;
      this.parts.dashAura.rotation.y += dt * 10;
      this.parts.dashAura.rotation.x += dt * 6;
    }

    if (this.invulnTimer > 0) {
      this.visualGroup.visible = Math.floor(this.invulnTimer * 18) % 2 === 0;
    } else {
      this.visualGroup.visible = true;
    }
  }

  _updateDashTrail(dt) {
    if (this.dashTimer > 0 || this.boostTimer > 0) {
      this.trailTimer -= dt;
      if (this.trailTimer <= 0) {
        this.trailTimer = 0.028;
        const node = this.trailNodes[this.trailIndex];
        this.trailIndex = (this.trailIndex + 1) % this.trailCount;
        node.mesh.position.set(
          this.root.position.x,
          this.root.position.y + 1.0,
          this.root.position.z + 0.35
        );
        node.life = 0.24;
        node.mesh.visible = true;
        node.mat.color.setHex(this.dashTimer > 0 ? 0x22d3ee : 0xf59e0b);
      }
    }

    for (let i = 0; i < this.trailCount; i++) {
      const node = this.trailNodes[i];
      if (node.life > 0) {
        node.life -= dt;
        const t = Math.max(0, node.life / 0.24);
        node.mat.opacity = t * 0.55;
        node.mesh.scale.set(t, t, 1);
        if (node.life <= 0) node.mesh.visible = false;
      }
    }
  }

  dispose() {
    this.scene.remove(this.root, this.reticleGroup);
    this.trailNodes.forEach((n) => this.scene.remove(n.mesh));
    this.disposables.forEach((d) => d.dispose?.());
    this.disposables = [];
  }
}
