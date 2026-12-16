import * as THREE from 'three';
import { ASSETS_CONFIG, PHYSICS } from './settings.js';

function makeProceduralStoneTexture(baseHex, veinHex, gridMode = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (gridMode) {
    ctx.strokeStyle = veinHex;
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = veinHex;
    for (let i = 0; i < 42; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const w = 10 + Math.random() * 34;
      const h = 4 + Math.random() * 14;
      ctx.globalAlpha = 0.16;
      ctx.fillRect(x, y, w, h);
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export class LevelManager {
  constructor(scene, renderer, obstacles) {
    this.scene = scene;
    this.renderer = renderer;
    this.obstacles = obstacles;
    this.platforms = [];
    this.decorations = [];
    this.disposables = [];
    this.portalZ = -260;
    this.bossArenaZ = null;
  }

  _track(res) {
    this.disposables.push(res);
    return res;
  }

  _createMaterial(realmIdx) {
    const texConfigs = [
      { base: '#7c7060', vein: '#52493d', grid: false, key: 'ruinStone', top: 0x4d7c4f },
      { base: '#3e333a', vein: '#78350f', grid: true, key: 'foundryMetal', top: 0x52525b },
      { base: '#151c2e', vein: '#0891b2', grid: true, key: 'obsidianTile', top: 0x1e293b },
    ];
    const cfg = texConfigs[realmIdx];
    const tex = this._track(makeProceduralStoneTexture(cfg.base, cfg.vein, cfg.grid));
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    tex.repeat.set(2, 4);

    if (ASSETS_CONFIG.USE_CUSTOM_TEXTURES) {
      const loader = new THREE.TextureLoader();
      loader.load(
        ASSETS_CONFIG.textures[cfg.key],
        (customTex) => {
          customTex.colorSpace = THREE.SRGBColorSpace;
          customTex.wrapS = THREE.RepeatWrapping;
          customTex.wrapT = THREE.RepeatWrapping;
          customTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
          this._track(customTex);
          deckMat.map = customTex;
          deckMat.needsUpdate = true;
        },
        undefined,
        () => {}
      );
    }

    const deckMat = this._track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: realmIdx === 0 ? 0.85 : 0.48,
        metalness: realmIdx === 0 ? 0.08 : 0.55,
      })
    );
    const trimMat = this._track(
      new THREE.MeshStandardMaterial({
        color: cfg.top,
        roughness: realmIdx === 0 ? 0.78 : 0.35,
        metalness: realmIdx === 0 ? 0.06 : 0.65,
      })
    );
    const phaseMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.86,
        roughness: 0.2,
      })
    );
    const collapseMat = this._track(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0x9a3412,
        emissiveIntensity: 0.45,
        roughness: 0.5,
        metalness: 0.4,
      })
    );

    return { deckMat, trimMat, phaseMat, collapseMat };
  }

  _addPlatform(x, y, z, width, depth, mats, opts = {}) {
    const height = opts.height || 1.2;
    const type = opts.type || 'solid';
    const mat =
      type === 'phase'
        ? mats.phaseMat.clone()
        : type === 'collapse'
          ? mats.collapseMat.clone()
          : mats.deckMat;
    if (type === 'phase' || type === 'collapse') this._track(mat);

    const geo = this._track(new THREE.BoxGeometry(width, height, depth));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y - height * 0.5, z);
    mesh.receiveShadow = true;
    mesh.castShadow = type !== 'phase';

    // Top trim slab (offset cleanly, zero z-fighting)
    if (type === 'solid' || type === 'moving') {
      const cap = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(width - 0.2, 0.1, depth - 0.2)),
        mats.trimMat
      );
      cap.position.y = height * 0.5 + 0.03;
      cap.receiveShadow = true;
      mesh.add(cap);
    }

    this.scene.add(mesh);
    const p = {
      mesh,
      mat,
      width,
      height,
      depth,
      type,
      solid: true,
      basePos: new THREE.Vector3(x, y - height * 0.5, z),
      delta: new THREE.Vector3(),
      moveAxis: opts.moveAxis || 'x',
      moveAmp: opts.moveAmp || 0,
      moveSpeed: opts.moveSpeed || 1.4,
      phaseOffset: opts.phaseOffset || 0,
      phasePeriod: opts.phasePeriod || 3.4,
      triggered: false,
      collapseTimer: PHYSICS.COLLAPSE_TILE_DELAY,
      fallVy: 0,
      isBossFloor: Boolean(opts.isBossFloor),
    };
    this.platforms.push(p);
    return p;
  }

  _addRelicArc(x, y, zStart, count, spacing = 3.2, isCoreAtEnd = false) {
    for (let i = 0; i < count; i++) {
      const isCore = isCoreAtEnd && i === count - 1;
      this.obstacles.addRelic(x, y + 1.05, zStart - i * spacing, isCore);
    }
  }

  _addRuinPillars(x, y, z, realmIdx) {
    const mat = this._track(
      new THREE.MeshStandardMaterial({
        color: realmIdx === 0 ? 0x9c8f7b : realmIdx === 1 ? 0x523b3b : 0x1e293b,
        roughness: 0.72,
        metalness: realmIdx === 0 ? 0.1 : 0.6,
      })
    );
    const pillar = new THREE.Mesh(
      this._track(new THREE.CylinderGeometry(0.45, 0.58, 3.8, 8)),
      mat
    );
    pillar.position.set(x, y + 1.9, z);
    pillar.castShadow = true;
    this.scene.add(pillar);
    this.decorations.push(pillar);
  }

  buildRealm(realmIdx) {
    this.dispose();
    const mats = this._createMaterial(realmIdx);

    if (realmIdx === 0) {
      this._buildArchipelago(mats);
    } else if (realmIdx === 1) {
      this._buildFoundry(mats);
    } else {
      this._buildCitadel(mats);
    }

    return {
      platforms: this.platforms,
      portalZ: this.portalZ,
      bossArenaZ: this.bossArenaZ,
    };
  }

  _buildArchipelago(mats) {
    // Starting sanctuary island
    this._addPlatform(0, 0, -8, 10, 26, mats);
    this._addRuinPillars(-4.1, 0, -14, 0);
    this._addRuinPillars(4.1, 0, -14, 0);
    this._addRelicArc(0, 0, -8, 4);

    // Stepping islands + Speed Boost Chevron
    this._addPlatform(0, 0.4, -36, 8.5, 22, mats);
    this.obstacles.addBoostPad(0, 0.4, -32);
    this._addRelicArc(0, 0.4, -38, 3);

    // Split route: Main stone bridge vs Wind Ring upper sky-ruin!
    this.obstacles.addWindRing(0, 2.2, -52);
    // Main lower path
    this._addPlatform(-2.5, 0, -68, 5.5, 22, mats);
    this.obstacles.addWindBlade(-2.5, 1.1, -68, 2.6, 2.1);
    this._addRelicArc(-2.5, 0, -64, 3);

    // Elevated high-reward path
    this._addPlatform(2.8, 5.8, -72, 6.0, 24, mats);
    this._addRelicArc(2.8, 5.8, -64, 4, 3.2, true);

    // Crystal smash gauntlet
    this._addPlatform(0, 0.8, -104, 9.5, 32, mats);
    this.obstacles.addFragileCrystal(-2.2, 0.8, -98, 3.5, 2.7);
    this.obstacles.addFragileCrystal(2.2, 0.8, -109, 3.5, 2.7);
    this._addRelicArc(-2.2, 0.8, -101, 2);
    this._addRelicArc(2.2, 0.8, -112, 2, 3.0, true);

    // Final Wind-Blade & Boost finale
    this._addPlatform(0, 1.2, -144, 8.5, 28, mats);
    this.obstacles.addWindBlade(0, 2.3, -138, 3.2, -2.3);
    this.obstacles.addBoostPad(0, 1.2, -148);
    this._addRelicArc(0, 1.2, -151, 3, 3.0, true);

    // Ascension Portal Island
    this._addPlatform(0, 1.8, -182, 12, 26, mats);
    this._addRuinPillars(-4.8, 1.8, -188, 0);
    this._addRuinPillars(4.8, 1.8, -188, 0);
    this.obstacles.addAscensionPortal(0, 1.8, -188, false);
    this.portalZ = -188;
    this.bossArenaZ = null;
  }

  _buildFoundry(mats) {
    this._addPlatform(0, 0, -8, 10, 24, mats);
    this._addRelicArc(0, 0, -8, 4);

    // Moving hover-platform crossing
    this._addPlatform(0, 0.4, -30, 6.2, 12, mats, {
      type: 'moving',
      moveAxis: 'x',
      moveAmp: 3.4,
      moveSpeed: 1.5,
    });
    this.obstacles.addRelic(0, 1.6, -30, false);

    // Sky-dock with sweeping laser gate & crystal
    this._addPlatform(0, 0.8, -56, 9.5, 28, mats);
    this.obstacles.addLaserGate(0, 0.8, -50, 8.0, 2.1);
    this.obstacles.addFragileCrystal(0, 0.8, -61, 4.2, 2.8);
    this._addRelicArc(0, 0.8, -64, 3, 2.8, true);

    // Rhythmic Phase Bridge + Upper Bonus Hover Route
    this.obstacles.addWindRing(3.2, 2.4, -74);
    this._addPlatform(0, 0.8, -86, 5.2, 14, mats, {
      type: 'phase',
      phasePeriod: 3.6,
      phaseOffset: 0,
    });
    this._addPlatform(0, 0.8, -104, 5.2, 14, mats, {
      type: 'phase',
      phasePeriod: 3.6,
      phaseOffset: 1.4,
    });
    this._addPlatform(3.2, 6.2, -96, 6.0, 22, mats);
    this._addRelicArc(3.2, 6.2, -90, 4, 3.2, true);

    // Hunter Drone Gauntlet Dock
    this._addPlatform(0, 1.0, -138, 10.5, 36, mats);
    this.obstacles.addHunterDrone(-1.5, 2.4, -134, 3.2);
    this.obstacles.addLaserGate(0, 1.0, -142, 8.6, 2.4);
    this.obstacles.addHunterDrone(1.5, 2.4, -150, 3.4);
    this._addRelicArc(0, 1.0, -136, 4, 3.2, true);

    // Moving hover elevator + Boost stretch
    this._addPlatform(0, 1.4, -168, 6.5, 14, mats, {
      type: 'moving',
      moveAxis: 'x',
      moveAmp: 3.0,
      moveSpeed: 1.7,
    });
    this._addPlatform(0, 1.8, -196, 12, 26, mats);
    this.obstacles.addBoostPad(0, 1.8, -189);
    this.obstacles.addAscensionPortal(0, 1.8, -202, false);
    this.portalZ = -202;
    this.bossArenaZ = null;
  }

  _buildCitadel(mats) {
    this._addPlatform(0, 0, -8, 10, 24, mats);
    this._addRuinPillars(-4.2, 0, -15, 2);
    this._addRuinPillars(4.2, 0, -15, 2);
    this._addRelicArc(0, 0, -8, 4);

    // Collapsing Sky-Tile bridge
    for (let i = 0; i < 4; i++) {
      const z = -26 - i * 10.5;
      const x = (i % 2 === 0 ? -1.4 : 1.4);
      this._addPlatform(x, 0.3 * i, z, 4.8, 8.2, mats, { type: 'collapse' });
      this.obstacles.addRelic(x, 0.3 * i + 1.1, z, i === 3);
    }

    // Conduit Gauntlet: Wind Blades + Sweeping Lasers + Hunter Drone
    this._addPlatform(0, 1.2, -78, 10.5, 34, mats);
    this.obstacles.addBoostPad(0, 1.2, -66);
    this.obstacles.addWindBlade(0, 2.3, -74, 3.6, 2.7);
    this.obstacles.addLaserGate(0, 1.2, -83, 8.8, 2.5);
    this.obstacles.addHunterDrone(0, 2.6, -91, 3.8);
    this._addRelicArc(0, 1.2, -78, 3, 3.0, true);

    // High-altitude Wind Ring + Phase Bridge shortcut
    this.obstacles.addWindRing(0, 3.0, -98);
    this._addPlatform(0, 6.4, -118, 6.5, 22, mats);
    this._addRelicArc(0, 6.4, -112, 4, 3.0, true);
    this._addPlatform(-3.0, 1.4, -118, 5.2, 16, mats, {
      type: 'phase',
      phasePeriod: 3.2,
      phaseOffset: 0.4,
    });

    // Citadel Guardian Core Boss Arena
    const arenaZ = -188;
    this._addPlatform(0, 2.0, arenaZ, 17.0, 116, mats, { isBossFloor: true });
    this._addRuinPillars(-7.4, 2.0, arenaZ + 38, 2);
    this._addRuinPillars(7.4, 2.0, arenaZ + 38, 2);
    this._addRuinPillars(-7.4, 2.0, arenaZ, 2);
    this._addRuinPillars(7.4, 2.0, arenaZ, 2);
    this._addRuinPillars(-7.4, 2.0, arenaZ - 38, 2);
    this._addRuinPillars(7.4, 2.0, arenaZ - 38, 2);

    this.obstacles.addCitadelGuardian(0, 2.0, arenaZ - 32);
    this.obstacles.addAscensionPortal(0, 2.0, arenaZ - 48, true);
    this.portalZ = arenaZ - 48;
    this.bossArenaZ = arenaZ + 44;
  }

  update(dt, elapsed) {
    for (let i = 0; i < this.platforms.length; i++) {
      const p = this.platforms[i];
      p.delta.set(0, 0, 0);

      if (p.type === 'moving') {
        const prevX = p.mesh.position.x;
        const prevY = p.mesh.position.y;
        const offset = Math.sin(elapsed * p.moveSpeed + p.phaseOffset) * p.moveAmp;
        if (p.moveAxis === 'x') {
          p.mesh.position.x = p.basePos.x + offset;
        } else {
          p.mesh.position.y = p.basePos.y + offset;
        }
        p.delta.set(p.mesh.position.x - prevX, p.mesh.position.y - prevY, 0);
      } else if (p.type === 'phase') {
        const t = ((elapsed + p.phaseOffset) % p.phasePeriod) / p.phasePeriod;
        const active = t < 0.62;
        const warning = t >= 0.46 && t < 0.62;
        p.solid = active;
        if (warning) {
          p.mat.opacity = Math.floor(elapsed * 18) % 2 === 0 ? 0.85 : 0.25;
        } else {
          p.mat.opacity = active ? 0.86 : 0.1;
        }
      } else if (p.type === 'collapse' && p.triggered) {
        if (p.collapseTimer > 0) {
          p.collapseTimer -= dt;
          p.mesh.position.x = p.basePos.x + Math.sin(elapsed * 55) * 0.09;
          p.mat.emissiveIntensity = 1.1;
        } else {
          p.solid = false;
          p.fallVy -= 26 * dt;
          p.mesh.position.y += p.fallVy * dt;
        }
      }
    }
  }

  dispose() {
    this.platforms.forEach((p) => this.scene.remove(p.mesh));
    this.decorations.forEach((d) => this.scene.remove(d));
    this.disposables.forEach((d) => d.dispose?.());
    this.platforms = [];
    this.decorations = [];
    this.disposables = [];
  }
}
