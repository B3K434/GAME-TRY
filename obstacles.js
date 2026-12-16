import * as THREE from 'three';
import { DIFFICULTY, DIFFICULTY_PRESETS, PHYSICS } from './settings.js';
import { soundEngine } from './audio.js';

const _boxA = new THREE.Box3();
const _boxB = new THREE.Box3();
const _obsSize = new THREE.Vector3();

export class ObstacleSystem {
  constructor(scene) {
    this.scene = scene;
    this.disposables = [];
    this.relics = [];
    this.boostPads = [];
    this.windRings = [];
    this.crystals = [];
    this.windBlades = [];
    this.lasers = [];
    this.drones = [];
    this.boss = null;
    this.portal = null;
  }

  _track(res) {
    this.disposables.push(res);
    return res;
  }

  _getMaterials() {
    if (this.mats) return this.mats;
    this.mats = {
      goldRelic: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xd97706,
          emissiveIntensity: 0.9,
          roughness: 0.18,
          metalness: 0.9,
        })
      ),
      radiantCore: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x67e8f9,
          emissive: 0x06b6d4,
          emissiveIntensity: 1.4,
          roughness: 0.12,
          metalness: 0.35,
        })
      ),
      boostPad: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xf97316,
          emissiveIntensity: 1.35,
          roughness: 0.3,
          metalness: 0.4,
        })
      ),
      windRing: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 1.1,
          roughness: 0.25,
          metalness: 0.6,
        })
      ),
      crystal: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.65,
          roughness: 0.12,
          metalness: 0.15,
          transparent: true,
          opacity: 0.84,
        })
      ),
      bladeStone: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x475569,
          roughness: 0.72,
          metalness: 0.35,
        })
      ),
      hazardGlow: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xf43f5e,
          emissive: 0xe11d48,
          emissiveIntensity: 1.6,
          roughness: 0.2,
          metalness: 0.2,
        })
      ),
      droneHull: this._track(
        new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          roughness: 0.35,
          metalness: 0.82,
        })
      ),
      portalArch: this._track(
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          roughness: 0.22,
          metalness: 0.88,
          emissive: 0x78350f,
          emissiveIntensity: 0.4,
        })
      ),
      portalField: this._track(
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
        })
      ),
    };
    return this.mats;
  }

  addRelic(x, y, z, isCore = false) {
    const m = this._getMaterials();
    const group = new THREE.Group();
    group.position.set(x, y, z);

    if (isCore) {
      const geo = this._track(new THREE.IcosahedronGeometry(0.55, 0));
      const mesh = new THREE.Mesh(geo, m.radiantCore);
      const ringGeo = this._track(new THREE.TorusGeometry(0.82, 0.07, 8, 24));
      const ring = new THREE.Mesh(ringGeo, m.goldRelic);
      group.add(mesh, ring);
      group.userData.ring = ring;
    } else {
      const geo = this._track(new THREE.OctahedronGeometry(0.4, 0));
      const mesh = new THREE.Mesh(geo, m.goldRelic);
      group.add(mesh);
    }

    this.scene.add(group);
    this.relics.push({
      mesh: group,
      baseY: y,
      isCore,
      points: isCore ? 50 : 10,
      collected: false,
      phase: Math.random() * Math.PI * 2,
    });
  }

  addBoostPad(x, y, z) {
    const m = this._getMaterials();
    const group = new THREE.Group();
    group.position.set(x, y + 0.04, z);

    const chevGeo = this._track(new THREE.BoxGeometry(2.2, 0.08, 3.2));
    const pad = new THREE.Mesh(chevGeo, m.boostPad);
    group.add(pad);

    for (let i = -1; i <= 1; i++) {
      const bar = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(1.7, 0.12, 0.28)),
        m.radiantCore
      );
      bar.position.set(0, 0.05, i * 0.85);
      group.add(bar);
    }

    this.scene.add(group);
    this.boostPads.push({
      mesh: group,
      halfW: 1.35,
      halfD: 1.85,
      y,
      cooldown: 0,
    });
  }

  addWindRing(x, y, z, lift = PHYSICS.WIND_RING_LIFT) {
    const m = this._getMaterials();
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const outer = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(1.65, 0.16, 12, 32)),
      m.windRing
    );
    const inner = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(1.22, 0.08, 8, 24)),
      m.goldRelic
    );
    group.add(outer, inner);

    this.scene.add(group);
    this.windRings.push({
      mesh: group,
      inner,
      radius: 2.05,
      lift,
      cooldown: 0,
    });
  }

  addFragileCrystal(x, y, z, width = 3.2, height = 2.6) {
    const m = this._getMaterials();
    const group = new THREE.Group();
    group.position.set(x, y + height * 0.5, z);

    const mainWall = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(width, height, 0.7)),
      m.crystal
    );
    mainWall.castShadow = true;
    group.add(mainWall);

    // Crystal spikes accent
    for (let i = -1; i <= 1; i++) {
      const spire = new THREE.Mesh(
        this._track(new THREE.ConeGeometry(0.38, height * 0.7, 5)),
        m.radiantCore
      );
      spire.position.set(i * (width * 0.28), height * 0.3, 0);
      group.add(spire);
    }

    this.scene.add(group);
    this.crystals.push({
      mesh: group,
      width,
      height,
      depth: 0.8,
      shattered: false,
    });
  }

  addWindBlade(x, y, z, radius = 3.2, speed = 2.2) {
    const m = this._getMaterials();
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);

    const hub = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.45, 0.55, 1.3, 12)),
      m.bladeStone
    );
    hub.castShadow = true;
    pivot.add(hub);

    const bladeGeo = this._track(new THREE.BoxGeometry(radius * 2, 0.36, 0.52));
    const blade1 = new THREE.Mesh(bladeGeo, m.bladeStone);
    blade1.castShadow = true;
    const trim = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(radius * 2 + 0.08, 0.14, 0.56)),
      m.hazardGlow
    );
    pivot.add(blade1, trim);

    this.scene.add(pivot);
    this.windBlades.push({
      pivot,
      radius,
      speed,
      angle: Math.random() * Math.PI * 2,
    });
  }

  addLaserGate(x, y, z, span = 7.2, sweepSpeed = 1.6) {
    const m = this._getMaterials();
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const postGeo = this._track(new THREE.BoxGeometry(0.45, 3.2, 0.45));
    const leftPost = new THREE.Mesh(postGeo, m.droneHull);
    leftPost.position.set(-span * 0.5, 1.6, 0);
    const rightPost = new THREE.Mesh(postGeo, m.droneHull);
    rightPost.position.set(span * 0.5, 1.6, 0);

    const beamGeo = this._track(new THREE.CylinderGeometry(0.11, 0.11, span, 10));
    beamGeo.rotateZ(Math.PI / 2);
    const beam = new THREE.Mesh(beamGeo, m.hazardGlow);
    beam.position.set(0, 1.2, 0);

    group.add(leftPost, rightPost, beam);
    this.scene.add(group);
    this.lasers.push({
      group,
      beam,
      span,
      sweepSpeed,
      phase: Math.random() * Math.PI * 2,
    });
  }

  addHunterDrone(x, y, z, patrolRange = 3.5) {
    const m = this._getMaterials();
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const hull = new THREE.Mesh(
      this._track(new THREE.OctahedronGeometry(0.65, 1)),
      m.droneHull
    );
    hull.castShadow = true;

    const eyeMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xff3b5c,
        emissive: 0xe11d48,
        emissiveIntensity: 1.5,
      })
    );
    const eye = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.24, 12, 12)),
      eyeMat
    );
    eye.position.z = 0.5;

    const wingGeo = this._track(new THREE.BoxGeometry(1.7, 0.12, 0.35));
    const wings = new THREE.Mesh(wingGeo, m.droneHull);

    group.add(hull, eye, wings);
    this.scene.add(group);
    this.drones.push({
      mesh: group,
      eyeMat,
      originX: x,
      originY: y,
      originZ: z,
      patrolRange,
      phase: Math.random() * Math.PI * 2,
      state: 'patrol',
      stateTimer: 0,
    });
  }

  addAscensionPortal(x, y, z, locked = false) {
    const m = this._getMaterials();
    const group = new THREE.Group();
    group.position.set(x, y, z);

    const outerRing = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(3.2, 0.28, 14, 42)),
      m.portalArch
    );
    outerRing.position.y = 3.4;
    outerRing.castShadow = true;

    const innerField = new THREE.Mesh(
      this._track(new THREE.CircleGeometry(2.95, 36)),
      m.portalField
    );
    innerField.position.y = 3.4;
    innerField.visible = !locked;

    group.add(outerRing, innerField);
    this.scene.add(group);
    this.portal = {
      mesh: group,
      outerRing,
      innerField,
      locked,
      radius: 3.1,
    };
  }

  addCitadelGuardian(x, y, z) {
    const m = this._getMaterials();
    const group = new THREE.Group();
    group.position.set(x, y + 4.0, z);

    const coreMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 1.6,
        roughness: 0.18,
        metalness: 0.4,
      })
    );
    const core = new THREE.Mesh(
      this._track(new THREE.IcosahedronGeometry(1.6, 1)),
      coreMat
    );
    const shellA = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(2.4, 0.16, 10, 32)),
      m.portalArch
    );
    const shellB = new THREE.Mesh(
      this._track(new THREE.TorusGeometry(2.9, 0.12, 10, 32)),
      m.windRing
    );
    group.add(core, shellA, shellB);
    this.scene.add(group);

    // 3 Orbiting Energy Anchors for the player to Energy Dash through
    const anchors = [];
    const anchorPositions = [
      new THREE.Vector3(-4.6, y + 1.4, z + 14),
      new THREE.Vector3(4.6, y + 1.4, z + 8),
      new THREE.Vector3(0, y + 1.6, z + 3.5),
    ];
    anchorPositions.forEach((pos) => {
      const aGroup = new THREE.Group();
      aGroup.position.copy(pos);
      const crystal = new THREE.Mesh(
        this._track(new THREE.OctahedronGeometry(0.95, 0)),
        m.radiantCore
      );
      const halo = new THREE.Mesh(
        this._track(new THREE.TorusGeometry(1.35, 0.1, 8, 24)),
        m.goldRelic
      );
      halo.rotation.x = Math.PI / 2;
      aGroup.add(crystal, halo);
      this.scene.add(aGroup);
      anchors.push({
        mesh: aGroup,
        basePos: pos.clone(),
        destroyed: false,
        radius: 1.75,
      });
    });

    // Shockwave Ring Pool
    const shockwaves = [];
    for (let i = 0; i < 3; i++) {
      const swMat = this._track(
        new THREE.MeshBasicMaterial({
          color: 0xf43f5e,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
        })
      );
      const swMesh = new THREE.Mesh(
        this._track(new THREE.RingGeometry(0.75, 1.15, 36)),
        swMat
      );
      swMesh.rotation.x = -Math.PI / 2;
      swMesh.position.set(x, y + 0.16, z);
      swMesh.visible = false;
      this.scene.add(swMesh);
      shockwaves.push({
        mesh: swMesh,
        mat: swMat,
        active: false,
        radius: 1,
      });
    }

    this.boss = {
      mesh: group,
      core,
      shellA,
      shellB,
      arenaY: y,
      originZ: z,
      anchors,
      anchorsRemaining: 3,
      defeated: false,
      shockwaves,
      pulseTimer: 1.2,
    };
  }

  update(dt, elapsed, player, callbacks) {
    const preset = DIFFICULTY_PRESETS[DIFFICULTY] || DIFFICULTY_PRESETS.balanced;
    const pBox = player.getBoundingBox();
    const pPos = player.root.position;
    const dashing = player.isDashing();

    // 1. Collectibles
    for (let i = 0; i < this.relics.length; i++) {
      const r = this.relics[i];
      if (r.collected) continue;
      r.mesh.rotation.y += dt * (r.isCore ? 2.6 : 2.1);
      r.mesh.position.y = r.baseY + Math.sin(elapsed * 3.0 + r.phase) * 0.22;
      if (r.mesh.userData.ring) {
        r.mesh.userData.ring.rotation.x += dt * 3.2;
      }

      const dx = pPos.x - r.mesh.position.x;
      const dy = pPos.y + 0.9 - r.mesh.position.y;
      const dz = pPos.z - r.mesh.position.z;
      if (dx * dx + dy * dy + dz * dz < 1.95 * 1.95) {
        r.collected = true;
        r.mesh.visible = false;
        callbacks.onCollectRelic?.(r.points, r.isCore, r.mesh.position);
      }
    }

    // 2. Speed Boost Chevrons
    for (let i = 0; i < this.boostPads.length; i++) {
      const b = this.boostPads[i];
      if (b.cooldown > 0) b.cooldown -= dt;
      if (
        b.cooldown <= 0 &&
        Math.abs(pPos.x - b.mesh.position.x) < b.halfW &&
        Math.abs(pPos.z - b.mesh.position.z) < b.halfD &&
        Math.abs(pPos.y - b.y) < 1.1
      ) {
        b.cooldown = 0.5;
        player.applyBoostPad();
        callbacks.onBoost?.();
      }
    }

    // 3. Wind Rings
    for (let i = 0; i < this.windRings.length; i++) {
      const w = this.windRings[i];
      if (w.cooldown > 0) w.cooldown -= dt;
      w.inner.rotation.z += dt * 2.5;
      const dx = pPos.x - w.mesh.position.x;
      const dy = pPos.y + 0.9 - w.mesh.position.y;
      const dz = pPos.z - w.mesh.position.z;
      if (w.cooldown <= 0 && dx * dx + dy * dy + dz * dz < w.radius * w.radius) {
        w.cooldown = 0.65;
        player.applyWindLift(w.lift);
        soundEngine.playJump(true);
        callbacks.onWindRing?.(w.mesh.position);
      }
    }

    // 4. Fragile Crystal Barriers (dash-smashable!)
    for (let i = 0; i < this.crystals.length; i++) {
      const c = this.crystals[i];
      if (c.shattered) continue;
      _boxA.setFromCenterAndSize(
        c.mesh.position,
        _obsSize.set(c.width, c.height, c.depth)
      );
      if (_boxA.intersectsBox(pBox)) {
        if (dashing) {
          c.shattered = true;
          c.mesh.visible = false;
          soundEngine.playAnchor();
          callbacks.onCrystalSmash?.(c.mesh.position);
        } else {
          callbacks.onPlayerHit?.();
        }
      }
    }

    // 5. Spinning Stone Wind-Blades
    for (let i = 0; i < this.windBlades.length; i++) {
      const wb = this.windBlades[i];
      wb.angle += dt * wb.speed * preset.hazardSpeedScale;
      wb.pivot.rotation.y = wb.angle;

      // Project player onto rotating blade line in XZ
      const dx = pPos.x - wb.pivot.position.x;
      const dy = pPos.y + 0.8 - wb.pivot.position.y;
      const dz = pPos.z - wb.pivot.position.z;
      if (Math.abs(dy) < 0.85 && dx * dx + dz * dz < wb.radius * wb.radius) {
        const cosA = Math.cos(wb.angle);
        const sinA = Math.sin(wb.angle);
        const localZ = Math.abs(-dx * sinA + dz * cosA);
        const localX = Math.abs(dx * cosA + dz * sinA);
        if (localZ < 0.55 && localX < wb.radius) {
          callbacks.onPlayerHit?.();
        }
      }
    }

    // 6. Sweeping Laser Gates
    for (let i = 0; i < this.lasers.length; i++) {
      const l = this.lasers[i];
      const sweepY = 0.85 + (Math.sin(elapsed * l.sweepSpeed * preset.hazardSpeedScale + l.phase) * 0.5 + 0.5) * 1.9;
      l.beam.position.y = sweepY;

      const worldY = l.group.position.y + sweepY;
      if (
        Math.abs(pPos.x - l.group.position.x) < l.span * 0.5 &&
        Math.abs(pPos.z - l.group.position.z) < 0.52 &&
        pPos.y < worldY + 0.28 &&
        pPos.y + 1.65 > worldY - 0.28
      ) {
        callbacks.onPlayerHit?.();
      }
    }

    // 7. Patrolling & Lunging Hunter Drones
    for (let i = 0; i < this.drones.length; i++) {
      const d = this.drones[i];
      const distToPlayerZ = pPos.z - d.mesh.position.z;

      if (d.state === 'patrol') {
        d.mesh.position.x =
          d.originX +
          Math.sin(elapsed * 1.8 * preset.hazardSpeedScale + d.phase) * d.patrolRange;
        d.mesh.position.y = d.originY + Math.sin(elapsed * 3.2 + d.phase) * 0.25;
        if (distToPlayerZ > 4 && distToPlayerZ < 20) {
          d.state = 'telegraph';
          d.stateTimer = 0.42;
          d.eyeMat.emissiveIntensity = 4.0;
        }
      } else if (d.state === 'telegraph') {
        d.stateTimer -= dt;
        d.mesh.position.y += Math.sin(elapsed * 40) * 0.03;
        if (d.stateTimer <= 0) {
          d.state = 'lunge';
          d.stateTimer = 0.7;
        }
      } else if (d.state === 'lunge') {
        d.stateTimer -= dt;
        d.mesh.position.z += 15 * preset.hazardSpeedScale * dt;
        if (d.stateTimer <= 0) d.state = 'done';
      }

      _boxB.setFromCenterAndSize(d.mesh.position, _obsSize.set(1.15, 0.9, 1.15));
      if (!dashing && _boxB.intersectsBox(pBox)) {
        callbacks.onPlayerHit?.();
      }
    }

    // 8. Citadel Guardian Core Finale (Realm 3)
    if (this.boss && !this.boss.defeated) {
      this.boss.core.rotation.y += dt * 1.4;
      this.boss.shellA.rotation.x += dt * 1.8;
      this.boss.shellB.rotation.y -= dt * 2.1;

      // Update 3 orbiting anchors
      for (let i = 0; i < this.boss.anchors.length; i++) {
        const a = this.boss.anchors[i];
        if (a.destroyed) continue;
        a.mesh.rotation.y += dt * 2.4;
        a.mesh.position.x = a.basePos.x + Math.sin(elapsed * 1.4 + i * 2) * 1.6;
        a.mesh.position.y = a.basePos.y + Math.cos(elapsed * 2.2 + i) * 0.35;

        const dx = pPos.x - a.mesh.position.x;
        const dy = pPos.y + 0.9 - a.mesh.position.y;
        const dz = pPos.z - a.mesh.position.z;
        if (dx * dx + dy * dy + dz * dz < a.radius * a.radius) {
          if (dashing) {
            a.destroyed = true;
            a.mesh.visible = false;
            this.boss.anchorsRemaining -= 1;
            soundEngine.playAnchor();
            callbacks.onAnchorShattered?.(this.boss.anchorsRemaining, a.mesh.position);
            if (this.boss.anchorsRemaining <= 0) {
              this.boss.defeated = true;
              this.boss.mesh.visible = false;
              if (this.portal) {
                this.portal.locked = false;
                this.portal.innerField.visible = true;
              }
              callbacks.onBossDefeated?.(this.boss.mesh.position);
            }
          }
        }
      }

      // Emit shockwave rings when player is in the arena
      if (pPos.z < this.boss.originZ + 38) {
        this.boss.pulseTimer -= dt;
        if (this.boss.pulseTimer <= 0) {
          this.boss.pulseTimer = 2.05 / preset.hazardSpeedScale;
          const sw = this.boss.shockwaves.find((s) => !s.active);
          if (sw) {
            sw.active = true;
            sw.radius = 1.2;
            sw.mesh.visible = true;
            sw.mesh.scale.setScalar(1.2);
          }
        }
      }

      for (let i = 0; i < this.boss.shockwaves.length; i++) {
        const sw = this.boss.shockwaves[i];
        if (!sw.active) continue;
        sw.radius += 14.5 * preset.hazardSpeedScale * dt;
        sw.mesh.scale.setScalar(sw.radius);
        sw.mat.opacity = Math.max(0, 1 - sw.radius / 28);

        const dx = pPos.x - sw.mesh.position.x;
        const dz = pPos.z - sw.mesh.position.z;
        const playerDist = Math.sqrt(dx * dx + dz * dz);
        const heightAboveFloor = pPos.y - this.boss.arenaY;
        if (
          Math.abs(playerDist - sw.radius) < 0.72 &&
          heightAboveFloor < 1.15 &&
          heightAboveFloor > -0.5 &&
          !dashing
        ) {
          callbacks.onPlayerHit?.();
        }

        if (sw.radius > 28) {
          sw.active = false;
          sw.mesh.visible = false;
        }
      }
    }

    // 9. Ascension Portal & Locked Repulsor Barrier
    if (this.portal) {
      this.portal.outerRing.rotation.z += dt * 0.8;
      if (this.portal.locked) {
        if (pPos.z < this.portal.mesh.position.z + 6.5) {
          pPos.z = this.portal.mesh.position.z + 32;
          player.vy = 11.5;
          player.grounded = false;
          player.jumpsRemaining = 1;
          soundEngine.playBoost();
        }
      } else {
        const dx = pPos.x - this.portal.mesh.position.x;
        const dy = pPos.y + 1.0 - (this.portal.mesh.position.y + 2.6);
        const dz = pPos.z - this.portal.mesh.position.z;
        if (dx * dx + dy * dy + dz * dz < this.portal.radius * this.portal.radius) {
          callbacks.onPortalEntered?.();
        }
      }
    }
  }

  dispose() {
    this.relics.forEach((r) => this.scene.remove(r.mesh));
    this.boostPads.forEach((b) => this.scene.remove(b.mesh));
    this.windRings.forEach((w) => this.scene.remove(w.mesh));
    this.crystals.forEach((c) => this.scene.remove(c.mesh));
    this.windBlades.forEach((wb) => this.scene.remove(wb.pivot));
    this.lasers.forEach((l) => this.scene.remove(l.group));
    this.drones.forEach((d) => this.scene.remove(d.mesh));
    if (this.boss) {
      this.scene.remove(this.boss.mesh);
      this.boss.anchors.forEach((a) => this.scene.remove(a.mesh));
      this.boss.shockwaves.forEach((s) => this.scene.remove(s.mesh));
    }
    if (this.portal) this.scene.remove(this.portal.mesh);
    this.disposables.forEach((d) => d.dispose?.());
    this.disposables = [];
    this.mats = null;
  }
}
