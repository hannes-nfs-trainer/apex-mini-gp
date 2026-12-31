// Three.js 2.5D/3D Renderer: Sleek Low-Poly F1 Cars, Unobstructed Circuits & 8 Animated F1 Pit Crews

import * as THREE from 'three';
import { DRIVERS, PHYSICS, TIRE_COMPOUNDS } from './config.js';
import { sampleTrackAtS, sampleBranchAtS, getTerrainHeight, buildObstacleGrid } from './tracks.js';
import { getTrackRacingLine } from './racingLine.js';

const MAX_SKIDS = 320;
const MAX_PARTICLES = 240;
const MAX_RAIN = 220;

export class GameRenderer {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(44, w / h, 1, 850);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
      preserveDrawingBuffer: false
    });
    this.renderer.setPixelRatio(this._computeOptimalDpr(w, h));
    this.renderer.setSize(w, h, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    container.appendChild(this.renderer.domElement);

    // Clean, vibrant motorsport daylight lighting
    this.hemiLight = new THREE.HemisphereLight(0xf6fbff, 0x3b4d3b, 0.92);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff9ee, 1.15);
    this.dirLight.position.set(90, 180, 100);
    this.scene.add(this.dirLight);

    this.fillLight = new THREE.DirectionalLight(0xcbe4ff, 0.32);
    this.fillLight.position.set(-100, 90, -80);
    this.scene.add(this.fillLight);

    this.trackGroup = null;
    this.trackResources = { textures: [] };
    this.carGroup = new THREE.Group();
    this.scene.add(this.carGroup);
    this.carMeshes = new Map();
    this.towMeshes = new Map(); // Lazy-created 3D F1 Recovery Tow Trucks!
    this.pitCrewRigs = []; // 8 animated pit crew groups (one per team box!)

    // Live 3D Garage Showroom state
    this.garageGroup = null;
    this.garageTurntable = null;
    this.garageCarRig = null;
    this.garageRimMat = null;
    this.garageYaw = 0.65;
    this.garageActive = false;
    this._savedSceneEnv = null;

    this.shadowTexture = createSoftShadowTexture();

    this.camTarget = new THREE.Vector3(0, 0, 90);
    this.camLookAhead = new THREE.Vector3(0, 0, 0);
    this.cameraDistanceScale = 1.0;
    this.camZoomExtra = 0;
    this.camFovExtra = 0;
    this.camShake = 0;
    this.camSwingYaw = 0;
    this.camAngleShift = 0;
    this.camVistaZ = 0;
    this.pitArrowMaterials = [];
    this.roadAsphaltMats = [];
    this._baseEnvColors = null;
    this.playerPitBeacon = null;
    this.waterMesh = null;
    this.ferrisWheel = null;
    this.racingLineMesh = null;
    this.racingLineData = null;
    this._racingLineVisible = true;
    this._racingLineFrame = 0;
    this.ghostRig = null;
    this.rivalMarker = null;
    this.rainMesh = null;
    this.rainDrops = [];
    this.animTime = 0;

    this._initSkidPool();
    this._initParticlePool();
    this._initSlipstreamVisual();
    this._initRainPool();
    this._initRivalMarker();

    this._projVec = new THREE.Vector3();
    this._dummy = new THREE.Object3D();
    this._tempColor = new THREE.Color();
    this._carById = new Map();
    this._renderPosById = new Map();
    this._lastWetVisual = -1;
    this._lastCloudVisual = -1;
    this._skidsDirty = false;

    // Cinematic Track Flyover & Mario-Kart Wide Scenic Intro state
    this.flyoverActive = false;
    this._flyPos = new THREE.Vector3();
    this._flyLook = new THREE.Vector3();
    this._flyDesiredPos = new THREE.Vector3();
    this._flyDesiredLook = new THREE.Vector3();
    this._flyInitialized = false;
    this._savedFlyFog = null;
    this._introShots = [];
    this._introTotalDur = 8.6;
    this._transStartPos = new THREE.Vector3();
    this._transStartLook = new THREE.Vector3();
    this._transEndPos = new THREE.Vector3();
    this._transEndLook = new THREE.Vector3();
    this._transStartFov = 48;
    this._transArcLift = 0;

    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onResize);
  }

  _computeOptimalDpr(w, h) {
    const isPhone = Math.min(w, h) <= 500;
    const maxPixels = isPhone ? 1350000 : 1950000;
    const maxDpr = isPhone ? 1.5 : 1.3;
    const budgetDpr = Math.sqrt(maxPixels / Math.max(1, w * h));
    return Math.max(1, Math.min(window.devicePixelRatio || 1, maxDpr, budgetDpr));
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this._computeOptimalDpr(w, h));
    this.renderer.setSize(w, h, false);
  }

  _initSkidPool() {
    const geo = new THREE.PlaneGeometry(0.46, 1.45);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x101216,
      transparent: true,
      opacity: 0.46,
      depthWrite: false
    });
    this.skidMesh = new THREE.InstancedMesh(geo, mat, MAX_SKIDS);
    this.skidMesh.frustumCulled = false;
    this.skidIndex = 0;
    this.resetSkids();
    this.scene.add(this.skidMesh);
  }

  resetSkids() {
    const m = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_SKIDS; i++) {
      this.skidMesh.setMatrixAt(i, m);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.skidIndex = 0;
  }

  addSkidMark(x, y, z, heading, pitch = 0) {
    this._dummy.position.set(x, y + 0.028, z);
    this._dummy.rotation.set(pitch, heading, 0);
    this._dummy.scale.set(1, 1, 1);
    this._dummy.updateMatrix();
    this.skidMesh.setMatrixAt(this.skidIndex, this._dummy.matrix);
    this.skidIndex = (this.skidIndex + 1) % MAX_SKIDS;
    this._skidsDirty = true;
  }

  _initSlipstreamVisual() {
    // 6 fine animated aerodynamic airflow lines streaming from rival rear wing past the player's nose!
    this.slipstreamGroup = new THREE.Group();
    this.slipstreamGroup.visible = false;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xbaf2ff,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.slipstreamMat = mat;
    const geo = new THREE.PlaneGeometry(0.11, 1);
    geo.rotateX(-Math.PI / 2);
    this.slipStreams = [];
    const specs = [
      { lat: -0.95, y: 0.62, phase: 0.0, lenFrac: 0.42 },
      { lat:  0.95, y: 0.62, phase: 0.35, lenFrac: 0.42 },
      { lat: -0.48, y: 0.96, phase: 0.18, lenFrac: 0.36 },
      { lat:  0.48, y: 0.96, phase: 0.68, lenFrac: 0.36 },
      { lat: -1.28, y: 0.46, phase: 0.52, lenFrac: 0.30 },
      { lat:  1.28, y: 0.46, phase: 0.86, lenFrac: 0.30 }
    ];
    for (let i = 0; i < specs.length; i++) {
      const m = new THREE.Mesh(geo, mat);
      this.slipstreamGroup.add(m);
      this.slipStreams.push({ mesh: m, ...specs[i] });
    }
    this.scene.add(this.slipstreamGroup);
  }

  _initParticlePool() {
    const geo = new THREE.BoxGeometry(0.55, 0.55, 0.55);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
      depthWrite: false
    });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particles = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0, y: -50, z: 0,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 0.5,
        size: 1
      });
    }
    this.particleCursor = 0;
    this.resetParticles();
    this.scene.add(this.particleMesh);
  }

  _initRainPool() {
    const geo = new THREE.BoxGeometry(0.09, 2.8, 0.09);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xcbe8ff,
      transparent: true,
      opacity: 0.45,
      depthWrite: false
    });
    this.rainMesh = new THREE.InstancedMesh(geo, mat, MAX_RAIN);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    this.rainDrops = [];
    for (let i = 0; i < MAX_RAIN; i++) {
      this.rainDrops.push({
        ox: (Math.random() - 0.5) * 135,
        y: Math.random() * 68,
        oz: (Math.random() - 0.5) * 95,
        spd: 62 + Math.random() * 24
      });
    }
    this.scene.add(this.rainMesh);
  }

  _initRivalMarker() {
    const group = new THREE.Group();
    const goldMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const rimMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.35, 4), goldMat);
    arrow.rotation.x = Math.PI;
    arrow.position.y = 0.0;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), rimMat);
    star.position.y = 1.15;
    group.add(arrow, star);
    group.visible = false;
    this.rivalMarker = group;
    this.scene.add(group);
  }

  buildGhostCar(driver) {
    this.disposeGhostCar();
    const rig = this._createFormulaCarMesh(driver);
    rig.root.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        if (obj === rig.shadow) {
          obj.visible = false;
          return;
        }
        const ghostMat = new THREE.MeshLambertMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.35,
          transparent: true,
          opacity: 0.42,
          depthWrite: false
        });
        obj.material.dispose();
        obj.material = ghostMat;
      }
    });
    if (rig.boostFlame) rig.boostFlame.visible = false;
    rig.root.visible = false;
    this.ghostRig = rig;
    this.scene.add(rig.root);
  }

  updateGhostCar(pose) {
    if (!this.ghostRig) return;
    if (!pose) {
      this.ghostRig.root.visible = false;
      return;
    }
    this.ghostRig.root.visible = true;
    this.ghostRig.root.position.set(pose.x, (pose.y || 0) + 0.05, pose.z);
    this.ghostRig.root.rotation.y = pose.heading || 0;
    this.ghostRig.chassisPivot.rotation.x = pose.pitch || 0;
  }

  disposeGhostCar() {
    if (this.ghostRig) {
      this.scene.remove(this.ghostRig.root);
      disposeObjectTree(this.ghostRig.root);
      this.ghostRig = null;
    }
  }

  resetParticles() {
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles[i].active = false;
      this.particleMesh.setMatrixAt(i, zeroMat);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  spawnParticle(x, y, z, vx, vy, vz, colorHex, maxLife = 0.5, size = 1) {
    const p = this.particles[this.particleCursor];
    const idx = this.particleCursor;
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = maxLife;
    p.size = size;
    this._tempColor.setHex(colorHex);
    this.particleMesh.setColorAt(idx, this._tempColor);
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  updateParticles(dt) {
    let anyDirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyDirty = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this._dummy.scale.set(0, 0, 0);
        this._dummy.position.set(0, -50, 0);
        this._dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this._dummy.matrix);
        continue;
      }
      const t = p.life / p.maxLife;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 5.2 * dt;
      const s = p.size * (1 - t * 0.65);
      this._dummy.position.set(p.x, p.y, p.z);
      this._dummy.rotation.set(t * 2.2, t * 3.1, 0);
      this._dummy.scale.set(s, s, s);
      this._dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, this._dummy.matrix);
    }
    if (anyDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  disposeTrack() {
    if (this.trackGroup) {
      this.scene.remove(this.trackGroup);
      disposeObjectTree(this.trackGroup);
      this.trackGroup = null;
    }
    for (const tex of this.trackResources.textures) {
      tex.dispose();
    }
    this.trackResources.textures = [];
    this.pitArrowMaterials = [];
    this.roadAsphaltMats = [];
    this.pitCrewRigs = [];
    this._lastWetVisual = -1;
    this._lastCloudVisual = -1;
    this._skidsDirty = false;
    if (this.rainMesh) this.rainMesh.visible = false;
    if (this.rivalMarker) this.rivalMarker.visible = false;
    this.playerPitBeacon = null;
    this.waterMesh = null;
    this.ferrisWheel = null;
    this.racingLineMesh = null;
    this.racingLineData = null;
    this.resetSkids();
    this.resetParticles();
  }

  disposeCars() {
    while (this.carGroup.children.length > 0) {
      const child = this.carGroup.children[0];
      this.carGroup.remove(child);
      disposeObjectTree(child);
    }
    this.carMeshes.clear();
    this.towMeshes.clear();
    this.disposeGhostCar();
    if (this.rivalMarker) this.rivalMarker.visible = false;
  }

  loadTrack(track) {
    this.disposeTrack();
    track.sceneryObstacles = [];

    const group = new THREE.Group();
    this.trackGroup = group;
    const env = track.env;

    this.scene.background = new THREE.Color(env.skyColor);
    this.scene.fog = new THREE.Fog(env.fogColor, 310, 820);

    // Theme-specific daylight / desert sun / sakura spring / F1 night / volcano / arctic lighting
    const isNight = track.theme === 'night' || track.theme === 'garage' || track.theme === 'volcano';
    const isStreet = track.theme === 'harbor' || track.theme === 'night' || track.theme === 'garage';
    if (track.theme === 'garage') {
      // Crisp overhead fluorescent garage decks + neon magenta/amber Tokyo Drift reflections!
      this.hemiLight.color.setHex(0xe2ecff);
      this.hemiLight.groundColor.setHex(0x1f2636);
      this.hemiLight.intensity = 0.94;
      this.dirLight.color.setHex(0xfff6e0);
      this.dirLight.intensity = 1.30;
      this.fillLight.color.setHex(0xf472b6);
      this.fillLight.intensity = 0.44;
    } else if (track.theme === 'volcano') {
      // Dramatic molten caldera sunset glow + obsidian twilight & fiery amber magma under-lighting!
      this.hemiLight.color.setHex(0xffd7b5);
      this.hemiLight.groundColor.setHex(0x451a12);
      this.hemiLight.intensity = 0.92;
      this.dirLight.color.setHex(0xffbe80);
      this.dirLight.intensity = 1.28;
      this.fillLight.color.setHex(0xff551a);
      this.fillLight.intensity = 0.56;
    } else if (track.theme === 'arctic') {
      // Crisp polar twilight + shimmering emerald-cyan Aurora ambient bounce over snow & glaciers!
      this.hemiLight.color.setHex(0xdcf4ff);
      this.hemiLight.groundColor.setHex(0x3a6a8c);
      this.hemiLight.intensity = 0.98;
      this.dirLight.color.setHex(0xf0f9ff);
      this.dirLight.intensity = 1.22;
      this.fillLight.color.setHex(0x34d399);
      this.fillLight.intensity = 0.42;
    } else if (track.theme === 'night') {
      this.hemiLight.color.setHex(0xcbe5ff);
      this.hemiLight.groundColor.setHex(0x162238);
      this.hemiLight.intensity = 0.88;
      this.dirLight.color.setHex(0xfff6e5);
      this.dirLight.intensity = 1.28;
      this.fillLight.color.setHex(0x60a5fa);
      this.fillLight.intensity = 0.45;
    } else if (track.theme === 'dune' || track.theme === 'california') {
      this.hemiLight.color.setHex(0xfff8eb);
      this.hemiLight.groundColor.setHex(env.groundColor);
      this.hemiLight.intensity = 0.92;
      this.dirLight.color.setHex(0xffebd0);
      this.dirLight.intensity = 1.18;
      this.fillLight.color.setHex(0xfde68a);
      this.fillLight.intensity = 0.28;
    } else if (track.theme === 'sakura') {
      this.hemiLight.color.setHex(0xfff3f8);
      this.hemiLight.groundColor.setHex(env.groundColor);
      this.hemiLight.intensity = 0.95;
      this.dirLight.color.setHex(0xfffaf2);
      this.dirLight.intensity = 1.14;
      this.fillLight.color.setHex(0xfbcfe8);
      this.fillLight.intensity = 0.32;
    } else {
      this.hemiLight.color.setHex(0xf6fbff);
      this.hemiLight.groundColor.setHex(env.groundColor);
      this.hemiLight.intensity = 0.92;
      this.dirLight.color.setHex(0xfff9ee);
      this.dirLight.intensity = 1.15;
      this.fillLight.color.setHex(0xcbe4ff);
      this.fillLight.intensity = 0.32;
    }

    // Save dry base environment colors & light intensities for smooth dynamic rain transitions
    this._baseEnvColors = {
      sky: new THREE.Color(env.skyColor),
      fog: new THREE.Color(env.fogColor),
      hemiInt: this.hemiLight.intensity,
      dirInt: this.dirLight.intensity,
      isNight
    };

    // 1. 3D Sculpted Landscape Terrain Mesh with elevation-based coloring & sightline-capped foreground!
    this._buildLandscapeTerrain(group, track);

    // 2. Track Embankment Skirts beneath elevated hillside sections (gives solid sculpted viaduct feel!)
    const skirtColorMap = {
      classic: 0x5c6858,
      eifel: 0x455943,
      park: 0x4f644d,
      sakura: 0x5a6b56,
      brazil: 0x615d4c,
      california: 0x9c8252,
      harbor: 0x64748b,
      night: 0x263248,
      garage: 0x475569,
      volcano: 0x271e1e,
      arctic: 0x6495b8,
      dune: 0xb87a3d
    };
    const skirtColor = track.isMountainPass ? 0x64748b : (skirtColorMap[track.theme] || 0x5c6858);
    const skirtMat = new THREE.MeshLambertMaterial({ color: skirtColor, side: THREE.DoubleSide });
    const skirtDepth = track.theme === 'garage' ? 28 : track.isMountainPass || track.theme === 'volcano' || track.theme === 'arctic' ? 26 : 16;
    const outerSpan = track.halfWidth + track.curbWidth + (isStreet ? 1.4 : 2.2);
    const skirtL = createEmbankmentGeometry(track, track.samples, -outerSpan, skirtDepth, true);
    const skirtR = createEmbankmentGeometry(track, track.samples, outerSpan, skirtDepth, true);
    if (skirtL) group.add(new THREE.Mesh(skirtL, skirtMat));
    if (skirtR) group.add(new THREE.Mesh(skirtR, skirtMat));

    // 3. Runoff shoulders following exact 3D elevation & outer-corner widening (strictly inside 1:1 solid barriers!)
    if (track.theme === 'classic' || track.theme === 'eifel' || track.theme === 'park' || track.theme === 'sakura' || track.theme === 'brazil' || track.theme === 'volcano' || track.theme === 'arctic') {
      const runoffGeo = createRibbonGeometry(
        track.samples, true,
        (s) => -((s.wallOffNeg ?? track.wallOffset) - 0.05),
        (s) => (s.wallOffPos ?? track.wallOffset) - 0.05,
        -0.08, 20, true
      );
      group.add(new THREE.Mesh(runoffGeo, new THREE.MeshLambertMaterial({ color: env.runoffColor })));
      this._buildGravelTraps(group, track, env.gravelColor);
    } else if (track.theme === 'dune' || track.theme === 'california') {
      const sandGeo = createRibbonGeometry(
        track.samples, true,
        (s) => -((s.wallOffNeg ?? track.wallOffset) - 0.05),
        (s) => (s.wallOffPos ?? track.wallOffset) - 0.05,
        -0.08, 24, true
      );
      group.add(new THREE.Mesh(sandGeo, new THREE.MeshLambertMaterial({ color: env.runoffColor })));
    }

    // 3. Left & Right Curbs (y = 0.016 — flush alongside widened outer-corner asphalt!)
    const curbTex = createCurbTexture(env.curbA, env.curbB);
    this.trackResources.textures.push(curbTex);
    const curbMat = new THREE.MeshLambertMaterial({ map: curbTex });

    const leftCurbGeo = createRibbonGeometry(
      track.samples, true,
      (s) => -((s.halfNeg ?? track.halfWidth) + track.curbWidth),
      (s) => -(s.halfNeg ?? track.halfWidth) + 0.15,
      0.016, 5.4
    );
    const rightCurbGeo = createRibbonGeometry(
      track.samples, true,
      (s) => (s.halfPos ?? track.halfWidth) - 0.15,
      (s) => (s.halfPos ?? track.halfWidth) + track.curbWidth,
      0.016, 5.4
    );
    group.add(new THREE.Mesh(leftCurbGeo, curbMat));
    group.add(new THREE.Mesh(rightCurbGeo, curbMat));

    // 4. Main Asphalt / Polished Garage Concrete Surface (y = 0.05) — smoothly widens on corner outsides for drifting!
    const asphaltTex =
      track.theme === 'garage'
        ? createGarageConcreteTexture(env.asphaltColor)
        : createAsphaltTexture(env.asphaltColor);
    this.trackResources.textures.push(asphaltTex);
    const asphaltMat = new THREE.MeshPhongMaterial({
      map: asphaltTex,
      color: 0xffffff,
      specular: 0x0f172a,
      shininess: 10
    });
    this.roadAsphaltMats.push(asphaltMat);
    const roadGeo = createRibbonGeometry(
      track.samples, true,
      (s) => -(s.halfNeg ?? track.halfWidth),
      (s) => s.halfPos ?? track.halfWidth,
      0.05, 16
    );
    group.add(new THREE.Mesh(roadGeo, asphaltMat));

    // 4b. Multi-Route Branching Roads ("Abzweigungen") — natural narrower, twistier side roads (no neon color marking!)
    if (track.branches && track.branches.length > 0) {
      this._buildBranchRoutes(group, track, env, skirtMat, curbMat, asphaltMat);
    }

    // 4c. Dynamic Ideal Racing Line (Green / Yellow / Red speed-adaptive vertex-colored 1-draw-call ribbon!)
    this._buildDynamicRacingLine(group, track);

    // 5. Real Formula 1 Pit Lane with 8 Individual Team Pit Boxes, Garages & Animated Pit Crews!
    this._buildFormula1PitLane(group, track);

    // 6. Start/Finish Checkered Line, Starting Grid & Unobstructed Side Light Towers (no overhead blocker!)
    this._buildStartFinish(group, track);

    // 7. Trackside Barriers & Sightline-Safe Theme Scenery (ZERO occlusion over the track!)
    this._buildThemeScenery(group, track);

    // 8. Index ALL track + scenery colliders into O(1) spatial hash grid for instant collision checks!
    buildObstacleGrid(track);

    // 9. Batch all static track, garage, barrier & scenery meshes by material -> 10x fewer WebGL draw calls!
    const skipStatic = new Set();
    if (this.waterMesh) skipStatic.add(this.waterMesh);
    if (this.ferrisWheel) skipStatic.add(this.ferrisWheel);
    if (this.playerPitBeacon) skipStatic.add(this.playerPitBeacon);
    if (this.racingLineMesh) skipStatic.add(this.racingLineMesh);
    for (let i = 0; i < this.pitCrewRigs.length; i++) {
      if (this.pitCrewRigs[i].group) skipStatic.add(this.pitCrewRigs[i].group);
    }
    const dynMats = new Set([...this.pitArrowMaterials, ...this.roadAsphaltMats]);
    group.traverse((obj) => {
      if (obj.isMesh && dynMats.has(obj.material)) skipStatic.add(obj);
    });
    batchStaticMeshes(group, skipStatic, true);

    this.scene.add(group);
  }

  setRacingLineVisible(visible) {
    this._racingLineVisible = Boolean(visible);
    if (this.racingLineMesh) {
      this.racingLineMesh.visible = this._racingLineVisible && !this.flyoverActive && !this.garageActive;
    }
  }

  _buildDynamicRacingLine(group, track) {
    const rl = getTrackRacingLine(track);
    if (!rl || !track.samples || track.samples.length < 16) return;

    const n = track.samples.length;
    const halfLineW = 0.72;
    const positions = new Float32Array((n + 1) * 2 * 3);
    const uvs = new Float32Array((n + 1) * 2 * 2);
    const colors = new Float32Array((n + 1) * 2 * 3);
    const indices = [];

    let distAccum = 0;
    for (let i = 0; i <= n; i++) {
      const idx = i % n;
      const s = track.samples[idx];
      const off = rl.offset[idx];
      if (i > 0) {
        const prev = track.samples[(i - 1) % n];
        distAccum += Math.hypot(s.x - prev.x, s.z - prev.z);
      }

      const cx = s.x + s.nx * off;
      const cz = s.z + s.nz * off;
      const cy = (s.y || 0) + 0.088;

      const vBase = i * 6;
      positions[vBase]     = cx - s.nx * halfLineW;
      positions[vBase + 1] = cy;
      positions[vBase + 2] = cz - s.nz * halfLineW;
      positions[vBase + 3] = cx + s.nx * halfLineW;
      positions[vBase + 4] = cy;
      positions[vBase + 5] = cz + s.nz * halfLineW;

      const uvBase = i * 4;
      const vCoord = distAccum / 6.5;
      uvs[uvBase]     = 0;
      uvs[uvBase + 1] = vCoord;
      uvs[uvBase + 2] = 1;
      uvs[uvBase + 3] = vCoord;

      colors[vBase] = 0.13; colors[vBase + 1] = 0.90; colors[vBase + 2] = 0.39;
      colors[vBase + 3] = 0.13; colors[vBase + 4] = 0.90; colors[vBase + 5] = 0.39;

      if (i < n) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);

    const tex = createRacingLineTexture();
    this.trackResources.textures.push(tex);

    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      vertexColors: true,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 3;
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);

    this.racingLineMesh = mesh;
    this.racingLineData = rl;
  }

  _updateRacingLineColors(playerCar, track, visible, wetness = 0) {
    if (!this.racingLineMesh || !this.racingLineData) return;
    const show = Boolean(visible && this._racingLineVisible && playerCar && !this.flyoverActive && !this.garageActive && playerCar.pitState === 'none');
    this.racingLineMesh.visible = show;
    if (!show) return;

    // Update at ~30 Hz (every 2nd frame) -> silky & ultra-lightweight on mobile GPUs
    this._racingLineFrame = (this._racingLineFrame + 1) & 1;
    if (this._racingLineFrame === 1) return;

    const rl = this.racingLineData;
    const n = rl.sampleCount;
    const colorAttr = this.racingLineMesh.geometry.attributes.color;
    const arr = colorAttr.array;

    const comp = TIRE_COMPOUNDS[playerCar.tireCompound] || TIRE_COMPOUNDS.soft;
    const wetScale = wetness > 0.1 && comp.id !== 'wet' ? 1 - wetness * 0.24 : 1.0;
    const tireScale = playerCar.tireHealth < 30 ? 0.85 + 0.15 * (playerCar.tireHealth / 30) : 1.0;
    const gripScale = wetScale * tireScale;
    const vNow = Math.max(14, Math.abs(playerCar.speed || 0));
    const pIdx = playerCar.trackIndex || 0;
    const apexFlash = (playerCar.apexBoostTimer || 0) > 0.7 ? 0.22 : 0;

    for (let i = 0; i <= n; i++) {
      const idx = i % n;
      const fwdDelta = (idx - pIdx + n) % n;
      const inFocus = fwdDelta <= 95 || fwdDelta >= n - 12;
      const lum = inFocus ? 1.0 : 0.42;

      const vTarget = rl.brakingSpeed[idx] * gripScale;
      const excess = vNow - vTarget;

      let r, g, b;
      if (excess <= 1.2) {
        r = 0.13 + apexFlash * 0.5;
        g = Math.min(1, 0.90 + apexFlash);
        b = 0.39 + apexFlash * 0.4;
      } else if (excess <= 6.8) {
        const t = (excess - 1.2) / 5.6;
        r = 0.13 + (0.99 - 0.13) * t;
        g = 0.90 + (0.80 - 0.90) * t;
        b = 0.39 * (1 - t) + 0.08 * t;
      } else {
        const t = Math.min(1, (excess - 6.8) / 7.5);
        r = 0.99 + (1.0 - 0.99) * t;
        g = 0.80 * (1 - t) + 0.16 * t;
        b = 0.08 + (0.12 - 0.08) * t;
      }

      const base = i * 6;
      const rr = r * lum;
      const gg = g * lum;
      const bb = b * lum;
      arr[base] = rr; arr[base + 1] = gg; arr[base + 2] = bb;
      arr[base + 3] = rr; arr[base + 4] = gg; arr[base + 5] = bb;
    }
    colorAttr.needsUpdate = true;
  }

  _buildLandscapeTerrain(group, track) {
    const W = 1640;
    const H = 1260;
    const segX = 124;
    const segZ = 96;
    const cellW = W / segX;
    const cellH = H / segZ;
    const geo = new THREE.PlaneGeometry(W, H, segX, segZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    // Exact bounding-box road clearance radii so NO terrain triangle can EVER poke through asphalt, curbs, or branches!
    const mainClearX = cellW + track.halfWidth + track.curbWidth + 2.5;
    const mainClearZ = cellH + track.halfWidth + track.curbWidth + 2.5;
    const pitMinX = track.pitSamples[0].x - 14 - cellW;
    const pitMaxX = track.pitSamples[track.pitSamples.length - 1].x + 14 + cellW;
    const pitMinZ = track.pitCenterPoint.z - 16 - cellH;
    const pitMaxZ = track.pitCenterPoint.z + 10 + cellH;

    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      let vy = getTerrainHeight(track, vx, vz);

      // Mathematical zero-poke-through clamp: every vertex of any terrain triangle touching a road stays >= 0.65m below!
      if (track.theme !== 'garage') {
        if (vx >= track.bounds.minX - mainClearX && vx <= track.bounds.maxX + mainClearX &&
            vz >= track.bounds.minZ - mainClearZ && vz <= track.bounds.maxZ + mainClearZ) {
          for (let sIdx = 0; sIdx < track.samples.length; sIdx += 2) {
            const s = track.samples[sIdx];
            if (Math.abs(vx - s.x) <= mainClearX && Math.abs(vz - s.z) <= mainClearZ) {
              const cap = (s.y || 0) - 0.65;
              if (vy > cap) vy = cap;
            }
          }
          if (track.branches && track.branches.length > 0) {
            for (const br of track.branches) {
              const brX = cellW + br.halfWidth + br.curbWidth + 2.5;
              const brZ = cellH + br.halfWidth + br.curbWidth + 2.5;
              for (let bIdx = 0; bIdx < br.samples.length; bIdx += 2) {
                const bs = br.samples[bIdx];
                if (Math.abs(vx - bs.x) <= brX && Math.abs(vz - bs.z) <= brZ) {
                  const cap = (bs.y || 0) - 0.65;
                  if (vy > cap) vy = cap;
                }
              }
            }
          }
        }
        if (vx >= pitMinX && vx <= pitMaxX && vz >= pitMinZ && vz <= pitMaxZ) {
          if (vy > -0.65) vy = -0.65;
        }
      }
      pos.setY(i, vy);

      // Rich elevation-graded biome coloring!
      const th = track.theme;
      if (track.isMountainPass) {
        if (vy > 30) col.setHex(0xf1f5f9);          // Crisp Alpine glacier snow!
        else if (vy > 21) col.setHex(0xcbd5e1);     // Snow-dusted high granite ridges
        else if (vy > 12) col.setHex(0x64748b);     // Rugged Alpine slate cliff rock
        else if (vy > 4) col.setHex(0x2f6b3a);      // Steep alpine pine forest slope
        else if (vy > -4) col.setHex(0x3f8842);     // Sunlit Swiss valley meadow
        else col.setHex(0x334155);                  // Deep glacial canyon slate
      } else if (th === 'classic') {
        if (vy > 21) col.setHex(0xe8eff5);          // Snow-dusted alpine peaks
        else if (vy > 13.5) col.setHex(0x7c857e);   // Rocky mountain ridge
        else if (vy > 5.5) col.setHex(0x529b42);    // Sunlit alpine meadow
        else if (vy > -1.5) col.setHex(0x438a3b);   // Valley grass
        else col.setHex(0x327034);                  // Deep valley green
      } else if (th === 'eifel') {
        if (vy > 22) col.setHex(0x48584c);          // Eifel volcanic basalt ridge (Hohe Acht!)
        else if (vy > 12) col.setHex(0x286032);     // Deep Eifel dark pine forest slopes
        else if (vy > 2) col.setHex(0x337738);      // Rich Green Hell forest floor
        else if (vy > -7) col.setHex(0x3d843c);     // Sunlit Eifel meadow
        else col.setHex(0x235229);                  // Deep Bergwerk / Dunlop valley shade
      } else if (th === 'park') {
        if (vy > 11) col.setHex(0x2f6b33);          // Deep park woodland ridge
        else if (vy > 4.5) col.setHex(0x458b3c);    // Royal park turf
        else if (vy > -1.5) col.setHex(0x4f9642);   // Manicured trackside lawn
        else col.setHex(0x3a7a34);
      } else if (th === 'sakura') {
        if (vy > 18) col.setHex(0x637d66);          // Misty Japanese mountain slopes
        else if (vy > 9) col.setHex(0x4b944a);      // Spring hillside
        else if (vy > -1.5) col.setHex(0x5aa64e);   // Bright Sakura park lawn
        else col.setHex(0x3f823d);
      } else if (th === 'brazil') {
        if (vy > 17) col.setHex(0x9b5a3c);          // Warm Paulista terracotta ridge
        else if (vy > 9) col.setHex(0x3f8f3b);      // Tropical green hillside
        else if (vy > -1.5) col.setHex(0x479e43);   // Vibrant Interlagos emerald turf
        else col.setHex(0x2e7535);
      } else if (th === 'california') {
        if (vy > 18) col.setHex(0x947043);          // Monterey dry ridge rock
        else if (vy > 9) col.setHex(0xc29e5e);      // Sun-baked golden hills
        else if (vy > -1.5) col.setHex(0xd4b672);   // California golden grass
        else col.setHex(0xa89258);
      } else if (th === 'harbor') {
        if (vy < -2.6) col.setHex(0x286787);        // Coastal seabed under harbor
        else if (vy > 11) col.setHex(0x5b8a57);     // Riviera green hillside
        else if (vy > 4.5) col.setHex(0x7a8580);    // Coastal terrace stone
        else col.setHex(0x69727f);                  // City boulevard concrete
      } else if (th === 'night') {
        if (vy < -2.6) col.setHex(0x071a33);        // Midnight Marina Bay water bed
        else if (vy > 5) col.setHex(0x22324c);      // Illuminated skyline terrace
        else col.setHex(0x162033);                  // Dark floodlit urban plaza
      } else if (th === 'garage') {
        if (vy > 18) col.setHex(0x3a4354);          // Upper parking deck concrete
        else if (vy > 6) col.setHex(0x2f3746);      // Mid parking deck concrete
        else col.setHex(0x1a202e);                  // Ground city concrete base
      } else if (th === 'volcano') {
        if (vy < -3.0) col.setHex(0xff4d0a);        // Glowing molten caldera lava floor!
        else if (vy < 1.5) col.setHex(0x2b1d1c);    // Charred volcanic basalt valley
        else if (vy < 14) col.setHex(0x3a2a28);     // Obsidian crater slopes
        else if (vy < 26) col.setHex(0x52372d);     // Ash-dusted basalt ridges
        else col.setHex(0x733a26);                  // High ember-lit caldera rim
      } else if (th === 'arctic') {
        if (vy < -2.4) col.setHex(0x0c6b8a);        // Deep turquoise arctic fjord seabed
        else if (vy < 3) col.setHex(0xe2f3ff);      // Packed polar snowfield
        else if (vy < 16) col.setHex(0xc4e3f8);     // Sunlit glacier ice slopes
        else if (vy < 28) col.setHex(0x7ba7c7);     // Polar blue-ice granite cliffs
        else col.setHex(0xf8fafc);                  // Pure alpine glacier peaks
      } else {
        // Dune Canyon GP (Bahrain)
        if (vy > 16) col.setHex(0xb85e2b);          // Red-ochre canyon mesa tops
        else if (vy > 8) col.setHex(0xd48e48);      // Warm sandstone ridge
        else if (vy > -2.0) col.setHex(0xe6be79);   // Golden desert sand
        else col.setHex(0x88b058);                  // Lush green oasis valley ring!
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    group.add(new THREE.Mesh(geo, mat));
  }

  _buildGravelTraps(group, track, colorHex) {
    // Clean, non-folding gravel beds on the OUTSIDE of corners for BOTH CW and CCW tracks (skipping pit lane!)
    const inner = track.halfWidth + track.curbWidth + 3.8;
    const samples = track.samples;
    const n = samples.length;
    const pitMinX = track.pitSamples[0].x - 20;
    const pitMaxX = track.pitSamples[track.pitSamples.length - 1].x + 20;
    const pitZ = track.pitCenterPoint.z;
    const positions = [];
    const indices = [];
    let vBase = 0;

    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const s0 = samples[i];
        const s1 = samples[(i + 1) % n];
        const out0 = (side > 0 ? (s0.wallOffPos ?? track.wallOffset) : (s0.wallOffNeg ?? track.wallOffset)) - 0.35;
        const out1 = (side > 0 ? (s1.wallOffPos ?? track.wallOffset) : (s1.wallOffNeg ?? track.wallOffset)) - 0.35;
        if (out0 <= inner + 0.9 || out1 <= inner + 0.9) continue;

        // Place gravel only on the true outside of corners (or gentle outer shoulder), never inside the pit corridor!
        const k = s0.smoothCurvature ?? s0.curvature ?? 0;
        if (side * k > -0.005) continue;

        const mx = (s0.x + s1.x) * 0.5 + s0.nx * side * ((inner + out0) * 0.5);
        const mz = (s0.z + s1.z) * 0.5 + s0.nz * side * ((inner + out0) * 0.5);
        if (side < 0 && mx > pitMinX && mx < pitMaxX && Math.abs(mz - pitZ) < 28) continue;

        const e0 = (s0.y || 0) - 0.04;
        const e1 = (s1.y || 0) - 0.04;
        if (side > 0) {
          positions.push(
            s0.x + s0.nx * inner, e0, s0.z + s0.nz * inner,
            s0.x + s0.nx * out0,  e0, s0.z + s0.nz * out0,
            s1.x + s1.nx * inner, e1, s1.z + s1.nz * inner,
            s1.x + s1.nx * out1,  e1, s1.z + s1.nz * out1
          );
        } else {
          positions.push(
            s0.x - s0.nx * out0,  e0, s0.z - s0.nz * out0,
            s0.x - s0.nx * inner, e0, s0.z - s0.nz * inner,
            s1.x - s1.nx * out1,  e1, s1.z - s1.nz * out1,
            s1.x - s1.nx * inner, e1, s1.z - s1.nz * inner
          );
        }
        indices.push(vBase, vBase + 1, vBase + 2, vBase + 1, vBase + 3, vBase + 2);
        vBase += 4;
      }
    }

    if (vBase > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      group.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: colorHex })));
    }
  }

  /**
   * Builds a genuine Formula 1 Pit Complex:
   * - Wide fast lane + north working apron
   * - Glowing pit entry chevrons & speed-limit line
   * - 8 color-coded Team Pit Boxes (one per driver!)
   * - 8 individual Team Garages with bays, signs & tire racks
   * - 8 Animated Pit Crews (6 mechanics per team box!)
   */
  _buildFormula1PitLane(group, track) {
    // 5. Seamless Pit Lane Asphalt (y = 0.044: cleanly above curb 0.025 -> ZERO z-fighting, 6mm below main asphalt 0.05!)
    const pitAsphaltTex = createAsphaltTexture(track.env.asphaltColor || '#282d35', true);
    this.trackResources.textures.push(pitAsphaltTex);
    const pitAsphaltMat = new THREE.MeshPhongMaterial({
      map: pitAsphaltTex,
      color: 0xffffff,
      specular: 0x0f172a,
      shininess: 10
    });
    this.roadAsphaltMats.push(pitAsphaltMat);
    const pitGeo = createPitRibbonGeometry(
      track.pitSamples,
      track.pitHalfWidth,
      track.pitApronWidth,
      0.032,
      10
    );
    group.add(new THREE.Mesh(pitGeo, pitAsphaltMat));

    // Pit Entry Glowing Green Chevrons leading cleanly off the main straight
    const arrowTex = createChevronTexture();
    this.trackResources.textures.push(arrowTex);
    const arrowIndices = [2, 6, 10, 14, 18];
    for (let i = 0; i < arrowIndices.length; i++) {
      const pt = track.pitSamples[arrowIndices[i]];
      const mat = new THREE.MeshBasicMaterial({
        map: arrowTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false
      });
      this.pitArrowMaterials.push(mat);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), mat);
      plane.rotation.x = -Math.PI / 2;
      plane.rotation.z = Math.atan2(-pt.tz, pt.tx);
      plane.position.set(pt.x, 0.058, pt.z);
      group.add(plane);
    }

    // Yellow speed-limit entry & exit lines across pit lane
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (const idx of [20, track.pitSamples.length - 21]) {
      const pt = track.pitSamples[idx];
      const line = new THREE.Mesh(new THREE.PlaneGeometry(track.pitHalfWidth * 2 + track.pitApronWidth, 0.65), lineMat);
      line.rotation.x = -Math.PI / 2;
      line.rotation.z = Math.atan2(-pt.tx, -pt.tz);
      line.position.set(pt.x + pt.nx * (-track.pitApronWidth * 0.5), 0.054, pt.z + pt.nz * (-track.pitApronWidth * 0.5));
      group.add(line);
    }

    // Low Solid Pit Wall + F1 Pit-Wall Team Engineering Command Stands + Entry/Exit Bollards!
    const pw = track.pitWallSpec;
    const pitWall = new THREE.Mesh(
      new THREE.BoxGeometry(pw.len, 1.05, pw.thickness),
      new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
    );
    pitWall.position.set(pw.x, 0.52, pw.z);
    group.add(pitWall);

    // Sleek low F1 Pit-Wall Engineering Consoles with glowing telemetry monitors (zero occlusion!)
    const standFrameMat = new THREE.MeshLambertMaterial({ color: 0x1e2430 });
    const screenMatA = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const screenMatB = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (const offset of [-52, 0, 52]) {
      if (Math.abs(offset) > pw.len * 0.42) continue;
      const consoleGroup = new THREE.Group();
      consoleGroup.position.set(pw.x + offset, 1.05, pw.z - 0.15);
      const desk = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.65, 1.35), standFrameMat);
      desk.position.y = 0.32;
      const mon1 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 0.12), screenMatA);
      mon1.position.set(-2.3, 0.78, -0.45);
      const mon2 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 0.12), screenMatB);
      mon2.position.set(0, 0.78, -0.45);
      const mon3 = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 0.12), screenMatA);
      mon3.position.set(2.3, 0.78, -0.45);
      consoleGroup.add(desk, mon1, mon2, mon3);
      group.add(consoleGroup);
    }

    const bollardMat = new THREE.MeshLambertMaterial({ color: 0xff6b00 });
    const wallStart = track.pitSamples[20];
    const wallEnd = track.pitSamples[track.pitSamples.length - 21];
    for (const bx of [wallStart.x, wallEnd.x]) {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 1.55, 10), bollardMat);
      bollard.position.set(bx, 0.78, pw.z);
      group.add(bollard);
    }

    // Build all 8 individual Team Pit Boxes, Garages, Overhead F1 Gantries & 12-Mechanic Pit Crews!
    const isNight = track.theme === 'night' || track.theme === 'garage';
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x151a24 });
    const carbonTrussMat = new THREE.MeshLambertMaterial({ color: 0x1e2533 });
    const hoseYellowMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    const fuelHoseMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
    const metalMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const doorMat = isNight
      ? new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
      : new THREE.MeshLambertMaterial({ color: 0x0f172a });
    const garageWallMat = new THREE.MeshLambertMaterial({
      color: track.theme === 'dune' || track.theme === 'california' ? 0xf5e5c8 : isNight ? 0x1e293b : 0x263142
    });
    const gunMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const tireRubberMat = new THREE.MeshLambertMaterial({ color: 0x14171c });
    const garageLightMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });

    // Shared lightweight geometries across all 8 crews (keeps iPhone 13 mini rock-solid 60 FPS!)
    const mechLegsGeo = new THREE.BoxGeometry(0.36, 0.48, 0.24);
    const mechTorsoGeo = new THREE.BoxGeometry(0.42, 0.50, 0.28);
    const mechArmGeo = new THREE.BoxGeometry(0.13, 0.42, 0.13);
    const mechHeadGeo = new THREE.SphereGeometry(0.22, 8, 8);
    const mechVisorGeo = new THREE.BoxGeometry(0.26, 0.10, 0.14);
    const carryTireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.42, 12);
    carryTireGeo.rotateZ(Math.PI / 2);
    const carryRingGeo = new THREE.RingGeometry(0.22, 0.29, 12);
    carryRingGeo.rotateY(Math.PI / 2);

    for (let slot = 0; slot < 8; slot++) {
      const box = track.pitBoxes[slot];
      const driver = DRIVERS.find((d) => d.pitSlot === slot) || DRIVERS[slot];
      const teamColorHex = new THREE.Color(driver.color);
      const teamMat = new THREE.MeshLambertMaterial({ color: teamColorHex });
      const fasciaMat = isNight ? new THREE.MeshBasicMaterial({ color: teamColorHex }) : teamMat;
      const accentMat = new THREE.MeshLambertMaterial({ color: driver.accent });
      const helmetMat = new THREE.MeshLambertMaterial({ color: driver.helmet });
      const tireRingMat = new THREE.MeshBasicMaterial({ color: driver.tireRing || driver.accent, side: THREE.DoubleSide });

      // 1) Realistic Painted F1 Team Pit Box (with tire-approach rubber & wheel marks!)
      const boxTex = createTeamPitBoxTexture(driver);
      this.trackResources.textures.push(boxTex);
      const boxPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(12.2, 5.2),
        new THREE.MeshBasicMaterial({ map: boxTex, transparent: true, depthWrite: false })
      );
      boxPlane.rotation.x = -Math.PI / 2;
      boxPlane.rotation.z = Math.atan2(-box.tz, box.tx);
      boxPlane.position.set(box.boxX, 0.052, box.boxZ);
      group.add(boxPlane);

      // Extra glowing indicator arrow hovering behind player's OWN pit box (#1 APEX)!
      if (driver.isPlayer) {
        const beacon = new THREE.Mesh(
          new THREE.ConeGeometry(1.15, 2.2, 4),
          new THREE.MeshBasicMaterial({ color: 0x22e564 })
        );
        beacon.rotation.x = Math.PI;
        beacon.position.set(box.boxX, 5.8, box.boxZ - 2.9);
        group.add(beacon);
        this.playerPitBeacon = beacon;
      }

      // 2) Detailed Individual Team Pit Garage (north of pit box -> scenic backdrop, zero occlusion!)
      const garageGroup = new THREE.Group();
      garageGroup.position.set(box.garageX, 0, box.garageZ);

      const shell = new THREE.Mesh(new THREE.BoxGeometry(15.2, 4.4, 6.4), garageWallMat);
      shell.position.y = 2.2;
      const door = new THREE.Mesh(new THREE.BoxGeometry(11.4, 3.1, 0.35), doorMat);
      door.position.set(0, 1.55, 3.22);
      const bayLight = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.16, 0.22), garageLightMat);
      bayLight.position.set(0, 3.22, 3.35);
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.95, 7.6), fasciaMat);
      fascia.position.set(0, 4.65, 0.55);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(15.45, 0.25, 0.25), accentMat);
      trim.position.set(0, 4.22, 4.32);

      // Stacked fresh Pirelli-ringed slick tires + spare front wing outside each garage!
      for (const sx of [-6.4, 6.4]) {
        for (let st = 0; st < 3; st++) {
          const tMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.30, 10), tireRubberMat);
          tMesh.position.set(sx, 0.16 + st * 0.31, 3.85);
          garageGroup.add(tMesh);
        }
        const topRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.34, 10).rotateX(-Math.PI / 2), tireRingMat);
        topRing.position.set(sx, 0.95, 3.85);
        garageGroup.add(topRing);
      }
      const spareWing = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.52), teamMat);
      spareWing.position.set(-4.6, 0.52, 3.65);
      spareWing.rotation.x = 0.55;
      garageGroup.add(shell, door, bayLight, fascia, trim, spareWing);
      group.add(garageGroup);

      // 3) Authentic Overhead F1 Pit Gantry Rig, Air Hoses, Fuel Hose & Live Overhead Traffic Light!
      // Static gantry frame & coiled air hoses go into a static group so they batch cleanly into trackGroup!
      const staticGantry = new THREE.Group();
      staticGantry.position.set(box.boxX, 0.08, box.boxZ);
      staticGantry.rotation.y = Math.atan2(box.tx, box.tz);
      group.add(staticGantry);

      // Local space of crewGroup: +Z = forward (+X world), +X = garage/north (-Z world), -X = fast lane/south (+Z world)
      const crewGroup = new THREE.Group();
      crewGroup.position.set(box.boxX, 0.08, box.boxZ);
      crewGroup.rotation.y = Math.atan2(box.tx, box.tz);
      group.add(crewGroup);

      // Sleek open cantilevered overhead gantry anchored at garage wall (x=+3.8) reaching over car (x=0.1)
      const gantrySpine = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 5.4), carbonTrussMat);
      gantrySpine.position.set(0.15, 3.55, 0.15);
      const armF = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.20, 0.20), carbonTrussMat);
      armF.position.set(2.05, 3.62, 2.35);
      const armR = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.20, 0.20), carbonTrussMat);
      armR.position.set(2.05, 3.62, -2.05);
      const gantryAccent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 5.2), teamMat);
      gantryAccent.position.set(0.15, 3.70, 0.15);
      staticGantry.add(gantrySpine, armF, armR, gantryAccent);

      // 4 coiled yellow pneumatic wheel-gun air hoses draping from the gantry overhead!
      for (const [hx, hz] of [[1.35, 1.35], [1.35, -1.28], [-1.25, 1.35], [-1.25, -1.28]]) {
        const hoseTop = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.65, 6), hoseYellowMat);
        hoseTop.position.set(hx * 0.55, 2.75, hz);
        hoseTop.rotation.z = hx > 0 ? 0.36 : -0.36;
        staticGantry.add(hoseTop);
      }

      // Live Overhead F1 Pit Traffic Light Box (RED -> AMBER -> GREEN!)
      const lightBox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.36), darkMat);
      lightBox.position.set(0.0, 3.22, 2.62);
      staticGantry.add(lightBox);
      const gantryRedMat = new THREE.MeshBasicMaterial({ color: 0x3f1212 });
      const gantryAmberMat = new THREE.MeshBasicMaterial({ color: 0x4a3408 });
      const gantryGreenMat = new THREE.MeshBasicMaterial({ color: 0x0b3a1b });
      const lampR = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), gantryRedMat);
      lampR.position.set(0.34, 3.16, 2.52);
      const lampA = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), gantryAmberMat);
      lampA.position.set(0.0, 3.16, 2.52);
      const lampG = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), gantryGreenMat);
      lampG.position.set(-0.34, 3.16, 2.52);
      // Upward-visible glow strip on top of light pod so it pops clearly from 58° overhead camera!
      const gantryTopGlowMat = new THREE.MeshBasicMaterial({ color: 0x475569 });
      const gantryTopGlow = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 0.34), gantryTopGlowMat);
      gantryTopGlow.position.set(0.0, 3.48, 2.62);
      crewGroup.add(lampR, lampA, lampG, gantryTopGlow);

      // Articulated Overhead Refueling Hose connecting garage boom to car sidepod during stop!
      const fuelHosePivot = new THREE.Group();
      fuelHosePivot.position.set(2.8, 2.55, -0.32);
      const fuelHoseCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 2.75, 6), fuelHoseMat);
      fuelHoseCyl.rotation.z = Math.PI / 2;
      fuelHoseCyl.position.set(-1.35, 0, 0);
      const fuelNozzle = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.22), metalMat);
      fuelNozzle.position.set(-2.65, 0, 0);
      fuelHosePivot.add(fuelHoseCyl, fuelNozzle);
      fuelHosePivot.rotation.z = 0.06; // Stowed cleanly up at overhead boom when idle
      crewGroup.add(fuelHosePivot);

      // Helper to build articulated F1 Pit Crew Mechanics (torso, legs, arms, helmet + role tool!)
      const makeMechanic = (idleX, idleZ, workX, workZ, role, sideSign = 1) => {
        const m = new THREE.Group();
        const body = new THREE.Group(); // Allows realistic crouching/kneeling during tire change!
        m.add(body);

        const legs = new THREE.Mesh(mechLegsGeo, darkMat);
        legs.position.y = 0.25;
        const torso = new THREE.Mesh(mechTorsoGeo, teamMat);
        torso.position.y = 0.74;
        const armL = new THREE.Mesh(mechArmGeo, teamMat);
        armL.position.set(0.27, 0.72, 0.14);
        armL.rotation.x = -0.65;
        const armR = new THREE.Mesh(mechArmGeo, teamMat);
        armR.position.set(-0.27, 0.72, 0.14);
        armR.rotation.x = -0.65;
        const head = new THREE.Mesh(mechHeadGeo, helmetMat);
        head.position.y = 1.18;
        const visor = new THREE.Mesh(mechVisorGeo, darkMat);
        visor.position.set(0, 1.19, 0.16);
        body.add(legs, torso, armL, armR, head, visor);

        let tool = null;
        let jackHandle = null;
        let carriedTire = null;

        if (role === 'gunner') {
          tool = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.50), gunMat);
          tool.position.set(0.0, 0.68, 0.36);
          const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.24, 6).rotateX(Math.PI / 2), metalMat);
          nozzle.position.set(0, 0, 0.30);
          tool.add(nozzle);
          body.add(tool);
        } else if (role === 'tire') {
          carriedTire = new THREE.Group();
          const tMesh = new THREE.Mesh(carryTireGeo, tireRubberMat);
          const r1 = new THREE.Mesh(carryRingGeo, tireRingMat);
          r1.position.x = 0.22;
          const r2 = new THREE.Mesh(carryRingGeo, tireRingMat);
          r2.position.x = -0.22;
          carriedTire.add(tMesh, r1, r2);
          carriedTire.position.set(0, 0.60, 0.44);
          body.add(carriedTire);
        } else if (role === 'front_jack' || role === 'rear_jack') {
          // Realistic F1 Quick-Jack Trolley + Hinged Lever Handle!
          const jackGroup = new THREE.Group();
          jackGroup.position.set(0, 0.12, 0.56);
          const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.10, 0.44), teamMat);
          const wheelAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.62, 8).rotateZ(Math.PI / 2), darkMat);
          wheelAxle.position.set(0, 0, -0.10);
          jackHandle = new THREE.Group();
          jackHandle.position.set(0, 0.05, -0.10);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 6), metalMat);
          pole.position.set(0, 0.48, -0.20);
          pole.rotation.x = -0.38;
          const tBar = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.06, 0.06), accentMat);
          tBar.position.set(0, 0.94, -0.38);
          jackHandle.add(pole, tBar);
          jackGroup.add(cradle, wheelAxle, jackHandle);
          m.add(jackGroup);
          tool = jackGroup;
        } else if (role === 'stabilizer') {
          armL.rotation.x = -1.15;
          armR.rotation.x = -1.15;
        }

        m.position.set(idleX, 0, idleZ);
        crewGroup.add(m);
        // Batch static mechanic limbs (legs+torso+arms+head+visor) -> ~3x fewer pit-crew draw calls!
        // Keep shared template geometries alive until all 8 boxes are constructed!
        const mechSkip = new Set();
        if (carriedTire) mechSkip.add(carriedTire);
        if (jackHandle) mechSkip.add(jackHandle);
        batchStaticMeshes(body, mechSkip, true, false);

        return { mesh: m, body, idleX, idleZ, workX, workZ, role, sideSign, tool, jackHandle, carriedTire };
      };

      // Full 12-Mechanic F1 Pit Crew Choreography!
      const activeMechanicsGroup = new THREE.Group();
      crewGroup.add(activeMechanicsGroup);
      const mechanics = [
        // 4 Wheel Gunners (FL, RL on garage +X; FR, RR on fast-lane -X)
        makeMechanic(2.65, 1.32, 1.62, 1.32, 'gunner', 1),
        makeMechanic(2.65, -1.28, 1.66, -1.28, 'gunner', 1),
        makeMechanic(-2.45, 1.32, -1.62, 1.32, 'gunner', -1),
        makeMechanic(-2.45, -1.28, -1.66, -1.28, 'gunner', -1),
        // 4 Tire Carriers holding visible fresh Pirelli slicks!
        makeMechanic(3.05, 2.05, 1.98, 1.78, 'tire', 1),
        makeMechanic(3.05, -2.02, 2.02, -1.74, 'tire', 1),
        makeMechanic(-2.85, 2.05, -1.98, 1.78, 'tire', -1),
        makeMechanic(-2.85, -2.02, -2.02, -1.74, 'tire', -1),
        // Front Quick-Jack Man & Rear Quick-Jack Man
        makeMechanic(2.15, 3.20, 0.0, 2.95, 'front_jack', 1),
        makeMechanic(1.95, -3.10, 0.0, -2.80, 'rear_jack', 1),
        // Fuel-Hose Operator (garage side) & Sidepod Stabilizer (fast-lane side)
        makeMechanic(2.60, -0.32, 1.56, -0.32, 'fuel', 1),
        makeMechanic(-2.40, -0.15, -1.42, -0.15, 'stabilizer', -1)
      ];
      for (let mi = 0; mi < mechanics.length; mi++) {
        const mc = mechanics[mi];
        mc.mesh.rotation.y =
          mc.role === 'front_jack' ? Math.PI : mc.role === 'rear_jack' ? 0 : mc.sideSign > 0 ? -Math.PI / 2 : Math.PI / 2;
        activeMechanicsGroup.add(mc.mesh);
      }

      // Create an ultra-fast merged static Idle Crew LOD (4 draw calls per idle box instead of 65!)
      // Swaps seamlessly to the full 12 animated mechanics whenever this box's car enters/services/exits!
      // disposeOriginals = false because idleMechanicsGroup clones share BufferGeometries with activeMechanicsGroup!
      const idleMechanicsGroup = activeMechanicsGroup.clone(true);
      batchStaticMeshes(idleMechanicsGroup, null, true, false);
      activeMechanicsGroup.visible = false;
      crewGroup.add(idleMechanicsGroup);

      this.pitCrewRigs.push({
        slot,
        driverId: driver.id,
        group: crewGroup,
        activeGroup: activeMechanicsGroup,
        idleGroup: idleMechanicsGroup,
        box,
        mechanics,
        gantryRedMat,
        gantryAmberMat,
        gantryGreenMat,
        gantryTopGlowMat,
        fuelHosePivot,
        engage: 0,
        settledIdle: false
      });
    }

    // Safely dispose any shared mechanic template geometries that were fully merged and are no longer referenced
    const liveCrewGeos = new Set();
    for (let i = 0; i < this.pitCrewRigs.length; i++) {
      this.pitCrewRigs[i].group.traverse((obj) => {
        if (obj.isMesh && obj.geometry) liveCrewGeos.add(obj.geometry);
      });
    }
    for (const g of [mechLegsGeo, mechTorsoGeo, mechArmGeo, mechHeadGeo, mechVisorGeo, carryTireGeo, carryRingGeo]) {
      if (!liveCrewGeos.has(g)) g.dispose();
    }
  }

  _buildStartFinish(group, track) {
    const s0 = track.samples[0];
    const heading = Math.atan2(s0.tx, s0.tz);

    // Crisp Checkered Finish Strip (y = 0.10)
    const checkTex = createCheckerTexture();
    this.trackResources.textures.push(checkTex);
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(track.halfWidth * 2, 3.4),
      new THREE.MeshBasicMaterial({ map: checkTex })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.rotation.z = Math.atan2(-s0.tx, -s0.tz);
    strip.position.set(s0.x, 0.066, s0.z);
    group.add(strip);

    // Sleek flanking F1 Start-Light Side Towers (NO overhead beam blocking view of grid/cars!)
    const towerOffset = track.halfWidth + track.curbWidth + 2.4;
    const towerMat = new THREE.MeshLambertMaterial({ color: 0x1e2430 });
    const accentMat = new THREE.MeshLambertMaterial({ color: track.accentColor });

    // North tower (behind track from camera -> taller) & South marker (very low -> zero occlusion!)
    const northTower = new THREE.Group();
    northTower.position.set(s0.x - s0.nx * towerOffset, 0, s0.z - s0.nz * towerOffset);
    northTower.rotation.y = heading;
    const postN = new THREE.Mesh(new THREE.BoxGeometry(1.2, 7.2, 1.2), towerMat);
    postN.position.y = 3.6;
    const bannerN = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.8, 3.2), accentMat);
    bannerN.position.y = 6.8;
    northTower.add(postN, bannerN);
    group.add(northTower);

    const southBollard = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 1.1), accentMat);
    southBollard.position.set(s0.x + s0.nx * towerOffset, 0.7, s0.z + s0.nz * towerOffset);
    group.add(southBollard);

    // Painted Starting Grid Boxes (synced 1:1 with getStartingGrid spacing!)
    const gridMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78 });
    const rowSpacing = 10.4;
    const stagger = 3.8;
    const latOff = Math.min(3.4, track.halfWidth * 0.45);
    for (let i = 0; i < 8; i++) {
      const row = Math.floor(i / 2);
      const isRight = i % 2 === 1;
      const pt = sampleTrackAtS(track, track.totalLength - (11 + row * rowSpacing + (isRight ? stagger : 0)));
      const lat = isRight ? latOff : -latOff;
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.42), gridMat);
      bar.rotation.x = -Math.PI / 2;
      bar.rotation.z = Math.atan2(-pt.tx, -pt.tz);
      bar.position.set(pt.x + pt.nx * lat + pt.tx * 2.2, 0.066, pt.z + pt.nz * lat + pt.tz * 2.2);
      group.add(bar);
    }
  }

  _buildThemeScenery(group, track) {
    this._buildBarriers(group, track);

    if (track.tunnelRange) {
      this._buildMonacoTunnel(group, track);
    }
    if (track.alpineBridge) {
      this._buildAlpineBridge(group, track);
    }
    if (track.alpineTunnel) {
      this._buildAlpineTunnel(group, track);
    }

    if (track.isMountainPass) {
      this._buildAlpineScenery(group, track);
    } else if (track.theme === 'classic') {
      this._buildClassicScenery(group, track);
    } else if (track.theme === 'eifel') {
      this._buildEifelScenery(group, track);
    } else if (track.theme === 'park') {
      this._buildParkScenery(group, track);
    } else if (track.theme === 'sakura') {
      this._buildSakuraScenery(group, track);
    } else if (track.theme === 'brazil') {
      this._buildBrazilScenery(group, track);
    } else if (track.theme === 'california') {
      this._buildCaliforniaScenery(group, track);
    } else if (track.theme === 'harbor') {
      this._buildHarborScenery(group, track);
    } else if (track.theme === 'night') {
      this._buildNightScenery(group, track);
    } else if (track.theme === 'garage') {
      this._buildGarageScenery(group, track);
    } else if (track.theme === 'volcano') {
      this._buildVolcanoScenery(group, track);
    } else if (track.theme === 'arctic') {
      this._buildArcticScenery(group, track);
    } else if (track.theme === 'dune') {
      this._buildDuneScenery(group, track);
    }
  }

  _buildBarriers(group, track) {
    // Seamless, solid 3-sided, non-folding, terrain-grounded 3D guardrail walls!
    const barrierTex = createCurbTexture(
      '#' + track.env.wallColorA.toString(16).padStart(6, '0'),
      '#' + track.env.wallColorB.toString(16).padStart(6, '0')
    );
    this.trackResources.textures.push(barrierTex);
    const isNight = track.theme === 'night' || track.theme === 'garage' || track.theme === 'volcano';
    const isStreet = track.theme === 'harbor' || track.theme === 'night' || track.theme === 'garage';
    const wallMat = new THREE.MeshLambertMaterial({
      map: barrierTex,
      side: THREE.DoubleSide,
      emissive:
        track.theme === 'volcano'
          ? 0x260c04
          : track.theme === 'garage'
          ? 0x1e1808
          : track.theme === 'arctic'
          ? 0x071d33
          : isNight
          ? 0x102845
          : 0x000000
    });
    const h = isStreet ? 1.55 : 1.25;

    // Outer & inner solid 3D walls (automatically open for Pit Lane & Branch Y-junctions, 1:1 with physics!)
    const wOut = createContinuousWallGeometry(track, 1, h, 0.95);
    const wIn = createContinuousWallGeometry(track, -1, h, 0.95);
    if (wOut) group.add(new THREE.Mesh(wOut, wallMat));
    if (wIn) group.add(new THREE.Mesh(wIn, wallMat));
  }

  /**
   * Strict 3D camera sightline check (south-facing ~58 deg camera):
   * Rejects ANY object that either sits near the road/pit OR whose 3D top could poke into
   * the camera's sightline cone to ANY road/pit point north of it!
   */
  _isSightlineClear(track, x, z, radius, height) {
    const baseY = getTerrainHeight(track, x, z);
    const topY = baseY + height;

    // 1. Direct horizontal clearance from main track, branches & pit complex!
    if (this._isNearTrack(track, x, z, track.wallOffset + radius + 3.5)) return false;
    for (let i = 0; i < track.pitSamples.length; i += 4) {
      const p = track.pitSamples[i];
      const dx = x - p.x;
      const dz = z - (p.z - 5);
      if (dx * dx + dz * dz < (18 + radius) * (18 + radius)) return false;
    }

    // 2. 3D camera-ray occlusion check against EVERY main track & branch sample located NORTH of this object!
    const samples = track.samples;
    for (let i = 0; i < samples.length; i += 3) {
      const s = samples[i];
      const dz = z - s.z; // Positive means object is SOUTH (between camera and road!)
      if (dz <= 0 || dz > 110) continue;
      if (Math.abs(x - s.x) > track.halfWidth + radius + 8) continue;
      const maxAllowedTopY = s.y + dz * 1.10 - 2.5;
      if (topY > maxAllowedTopY) return false;
    }
    if (track.branches && track.branches.length > 0) {
      for (const br of track.branches) {
        for (let i = 0; i < br.samples.length; i += 2) {
          const s = br.samples[i];
          const dz = z - s.z;
          if (dz <= 0 || dz > 110) continue;
          if (Math.abs(x - s.x) > br.halfWidth + radius + 8) continue;
          const maxAllowedTopY = s.y + dz * 1.10 - 2.5;
          if (topY > maxAllowedTopY) return false;
        }
      }
    }

    // 3. Same 3D ray check against Pit Lane!
    for (let i = 0; i < track.pitSamples.length; i += 4) {
      const p = track.pitSamples[i];
      const dz = z - p.z;
      if (dz <= 0 || dz > 95) continue;
      if (Math.abs(x - p.x) > 14 + radius) continue;
      if (topY > dz * 1.10 - 2.5) return false;
    }

    return true;
  }

  _buildClassicScenery(group, track) {
    const sb = track.sceneryBounds || {};
    const lakeX = sb.lakeX ?? -310;
    const lakeZ = sb.lakeZ ?? -18;
    const northBase = track.bounds.minZ;

    // Shimmering Alpine Mountain Lake tucked cleanly WEST of track bounds (ZERO road overlap!)
    const lake = new THREE.Mesh(
      new THREE.CircleGeometry(44, 20).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0x2492c4 })
    );
    lake.position.set(lakeX, -2.5, lakeZ);
    group.add(lake);

    // Scenic Snow-Capped Alpine Peaks rising dynamically NORTH of track bounds!
    const peakMat = new THREE.MeshLambertMaterial({ color: 0x707b84 });
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
    const peaks = [
      [-230, northBase - 120, 58, 48], [-110, northBase - 135, 72, 62], [30, northBase - 140, 78, 68],
      [165, northBase - 125, 68, 56], [285, northBase - 110, 56, 46]
    ];
    for (const [px, pz, pr, ph] of peaks) {
      const baseY = getTerrainHeight(track, px, pz) - 4;
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(pr, ph, 7), peakMat);
      mtn.position.set(px, baseY + ph * 0.5, pz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(pr * 0.36, ph * 0.36, 7), snowMat);
      cap.position.set(px, baseY + ph * 0.82, pz);
      group.add(mtn, cap);
    }

    // Grandstands placed dynamically NORTH of track bounds & far outer zones -> ZERO occlusion!
    const standSpots = [
      [110, northBase - 36, 0, 56, 0xe52521],
      [-65, northBase - 38, 0, 52, 0x1d6fe8],
      [track.bounds.maxX + 42, 32, -Math.PI / 2, 46, 0xf5c518]
    ];
    for (const [gx, gz, rot, w, col] of standSpots) {
      if (this._isSightlineClear(track, gx, gz, 10, 10)) {
        const gy = getTerrainHeight(track, gx, gz);
        this._addGrandstand(group, gx, gy, gz, rot, w, col);
        track.sceneryObstacles.push({ type: 'box', kind: 'building', x: gx, z: gz, hx: w * 0.5, hz: 5.25, rotY: rot });
      }
    }

    // Sightline-safe Alpine Pine Trees planted directly on 3D sloped terrain!
    const treeSpots = [];
    let seed = 109;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const spanW = Math.max(680, track.bounds.width + 240);
    const spanH = Math.max(460, track.bounds.height + 200);
    const centerX = (track.bounds.minX + track.bounds.maxX) * 0.5;
    const centerZ = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
    for (let i = 0; i < 340; i++) {
      const x = centerX + (rand() - 0.5) * spanW;
      const z = centerZ + (rand() - 0.5) * spanH;
      const sc = 0.8 + rand() * 0.7;
      if (!this._isSightlineClear(track, x, z, 5.5, 10 * sc)) continue;
      const ty = getTerrainHeight(track, x, z);
      if (ty > 22 || (Math.hypot(x - lakeX, z - lakeZ) < 52)) continue;
      treeSpots.push({ x, y: ty, z, scale: sc });
      track.sceneryObstacles.push({ type: 'circle', kind: 'tree', x, z, r: 1.0 * sc });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.45, 0.72, 3.2, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4423 });
    const crownGeo = new THREE.ConeGeometry(3.2, 7.2, 7);
    const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
    const greens = [new THREE.Color(0x2d7a36), new THREE.Color(0x3a9440), new THREE.Color(0x1f5c28)];

    treeSpots.forEach((t, idx) => {
      this._dummy.position.set(t.x, t.y + 1.5 * t.scale, t.z);
      this._dummy.rotation.set(0, idx * 0.7, 0);
      this._dummy.scale.set(t.scale, t.scale, t.scale);
      this._dummy.updateMatrix();
      trunks.setMatrixAt(idx, this._dummy.matrix);

      this._dummy.position.set(t.x, t.y + 5.8 * t.scale, t.z);
      this._dummy.updateMatrix();
      crowns.setMatrixAt(idx, this._dummy.matrix);
      crowns.setColorAt(idx, greens[idx % greens.length]);
    });
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    group.add(trunks, crowns);
  }

  // Nürburgring GP & Nordschleife 24h ("Grüne Hölle"): Dense Eifel Pine Forest, Burg Nürburg Castle & Red-White Grandstands!
  _buildEifelScenery(group, track) {
    const northBase = track.bounds.minZ;
    const centerX = (track.bounds.minX + track.bounds.maxX) * 0.5;
    const centerZ = (track.bounds.minZ + track.bounds.maxZ) * 0.5;

    // Rolling wooded Eifel mountain silhouettes far behind the northern track perimeter (ZERO occlusion!)
    const ridgeMat = new THREE.MeshLambertMaterial({ color: 0x2a5430 });
    const ridges = [
      [centerX - 310, northBase - 115, 76, 46],
      [centerX - 140, northBase - 135, 92, 56],
      [centerX + 30,  northBase - 145, 98, 62],
      [centerX + 210, northBase - 125, 86, 52],
      [centerX + 360, northBase - 105, 72, 44]
    ];
    for (const [rx, rz, rr, rh] of ridges) {
      const baseY = getTerrainHeight(track, rx, rz) - 4;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(rr, rh, 8), ridgeMat);
      hill.position.set(rx, baseY + rh * 0.45, rz);
      group.add(hill);
    }

    // Iconic Burg Nürburg hilltop medieval castle keep rising proudly on the northern Eifel summit!
    const castleX = centerX + 30;
    const castleZ = northBase - 145;
    const castleBaseY = getTerrainHeight(track, castleX, castleZ) + 26;
    const stoneMat = new THREE.MeshLambertMaterial({ color: 0x8a867e });
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x3b4252 });
    const castle = new THREE.Group();
    castle.position.set(castleX, castleBaseY, castleZ);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(28, 12, 22), stoneMat);
    wall.position.y = 6;
    const keep = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.2, 26, 10), stoneMat);
    keep.position.set(0, 15, 0);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(6.4, 9, 10), roofMat);
    spire.position.set(0, 32, 0);
    const turretL = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 17, 8), stoneMat);
    turretL.position.set(-12, 10, 6);
    const turretR = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 17, 8), stoneMat);
    turretR.position.set(12, 10, -6);
    castle.add(wall, keep, spire, turretL, turretR);
    group.add(castle);

    // Classic German Motorsport Red-White Grandstands strictly north & outer flanks (ZERO sightline block!)
    const standSpots = [
      [centerX - 110, northBase - 34, 0, 58, 0xdc2626],
      [centerX + 85,  northBase - 34, 0, 56, 0x16a34a],
      [track.bounds.maxX + 42, centerZ - 40, -Math.PI / 2, 48, 0xf8fafc],
      [track.bounds.minX - 42, centerZ - 40, Math.PI / 2, 48, 0xdc2626]
    ];
    for (const [gx, gz, rot, w, col] of standSpots) {
      if (this._isSightlineClear(track, gx, gz, 10, 10)) {
        const gy = getTerrainHeight(track, gx, gz);
        this._addGrandstand(group, gx, gy, gz, rot, w, col);
        track.sceneryObstacles.push({ type: 'box', kind: 'building', x: gx, z: gz, hx: w * 0.5, hz: 5.25, rotY: rot });
      }
    }

    // Dense "Grüne Hölle" Eifel Pine Forest (InstancedMesh -> 60 FPS on iPhone 13 mini!)
    const treeSpots = [];
    let seed = track.id === 'nordschleife' ? 777 : 514;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const spanW = track.bounds.width + 260;
    const spanH = track.bounds.height + 220;
    const attempts = track.id === 'nordschleife' ? 560 : 420;
    for (let i = 0; i < attempts; i++) {
      const x = centerX + (rand() - 0.5) * spanW;
      const z = centerZ + (rand() - 0.5) * spanH;
      const sc = 0.78 + rand() * 0.78;
      if (!this._isSightlineClear(track, x, z, 5.2, 10.5 * sc)) continue;
      const ty = getTerrainHeight(track, x, z);
      treeSpots.push({ x, y: ty, z, scale: sc });
      track.sceneryObstacles.push({ type: 'circle', kind: 'tree', x, z, r: 0.95 * sc });
    }

    if (treeSpots.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.42, 0.7, 3.6, 6);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4e3522 });
      const crownGeo = new THREE.ConeGeometry(3.1, 8.0, 7);
      const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
      const eifelGreens = [new THREE.Color(0x1b4d27), new THREE.Color(0x246331), new THREE.Color(0x2f7539), new THREE.Color(0x163d20)];

      treeSpots.forEach((t, idx) => {
        this._dummy.position.set(t.x, t.y + 1.4 * t.scale, t.z);
        this._dummy.rotation.set(0, idx * 0.9, 0);
        this._dummy.scale.set(t.scale, t.scale, t.scale);
        this._dummy.updateMatrix();
        trunks.setMatrixAt(idx, this._dummy.matrix);

        this._dummy.position.set(t.x, t.y + 6.0 * t.scale, t.z);
        this._dummy.updateMatrix();
        crowns.setMatrixAt(idx, this._dummy.matrix);
        crowns.setColorAt(idx, eifelGreens[idx % eifelGreens.length]);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      group.add(trunks, crowns);
    }
  }

  /**
   * High-Altitude Alpine Gorge Arch Bridge (connects Peak 1 -> Peak 2 over a 57m Turquoise Glacial Canyon!)
   * Features twin parabolic stone/concrete arch ribs, spandrel piers, sleek low steel guardrails & glacial river below.
   */
  _buildAlpineBridge(group, track) {
    const b = track.alpineBridge;
    const n = track.samples.length;
    const bridgePts = [];
    for (let i = 0; i < n; i++) {
      const s = track.samples[i];
      if (s.x >= b.minX && s.x <= b.maxX && Math.abs(s.z - b.z) < 16 && (s.y || 0) > 25) {
        bridgePts.push(s);
      }
    }
    if (bridgePts.length < 6) return;

    const stoneMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const archDarkMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    const railMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const deckUnderMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    const deckHalf = Math.max(track.halfWidth + track.curbWidth + 1.2, track.wallOffset + 0.55);
    const spanLen = b.maxX - b.minX;
    const midX = (b.minX + b.maxX) * 0.5;
    const deckY = bridgePts[Math.floor(bridgePts.length * 0.5)].y || 44.5;
    const archBaseY = b.floorY + 2;
    const archRise = deckY - 2.2 - archBaseY;

    // 1) Solid concrete bridge box girder directly beneath the road deck
    const girder = new THREE.Mesh(new THREE.BoxGeometry(spanLen + 14, 2.2, deckHalf * 2), deckUnderMat);
    girder.position.set(midX, deckY - 1.15, b.z);
    group.add(girder);

    // 2) Twin dramatic parabolic arch ribs + vertical viaduct spandrel piers dropping into the gorge!
    const archSegs = 16;
    for (const sideZ of [-deckHalf + 1.4, deckHalf - 1.4]) {
      for (let i = 0; i < archSegs; i++) {
        const t0 = i / archSegs;
        const t1 = (i + 1) / archSegs;
        const u0 = t0 * 2 - 1;
        const u1 = t1 * 2 - 1;
        const x0 = midX + u0 * (spanLen * 0.5);
        const x1 = midX + u1 * (spanLen * 0.5);
        const y0 = archBaseY + archRise * (1 - u0 * u0);
        const y1 = archBaseY + archRise * (1 - u1 * u1);
        const dx = x1 - x0;
        const dy = y1 - y0;
        const segL = Math.hypot(dx, dy);
        const rib = new THREE.Mesh(new THREE.BoxGeometry(segL + 0.5, 2.4, 2.0), stoneMat);
        rib.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, b.z + sideZ);
        rib.rotation.z = Math.atan2(dy, dx);
        group.add(rib);

        // Vertical spandrel columns connecting arch up to bridge deck
        if (i % 2 === 1 && i > 0 && i < archSegs) {
          const colH = Math.max(1.5, deckY - 1.8 - y0);
          const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, colH, 1.4), archDarkMat);
          col.position.set(x0, y0 + colH * 0.5, b.z + sideZ);
          group.add(col);
        }
      }

      // Massive Alpine stone bridge abutment towers at both canyon rims (solid!)
      for (const endX of [b.minX - 4, b.maxX + 4]) {
        const abutH = deckY - b.floorY + 2;
        const abut = new THREE.Mesh(new THREE.BoxGeometry(8.5, abutH, 3.6), stoneMat);
        abut.position.set(endX, b.floorY + abutH * 0.5, b.z + sideZ);
        group.add(abut);
        track.sceneryObstacles.push({ type: 'box', kind: 'building', x: endX, z: b.z + sideZ, hx: 4.25, hz: 1.8, rotY: 0 });
      }

      // Sleek low steel Alpine bridge handrail + warm amber deck beacons (ZERO overhead occlusion!)
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(spanLen + 10, 0.32, 0.32), railMat);
      railBar.position.set(midX, deckY + 1.05, b.z + sideZ * 1.04);
      group.add(railBar);
      for (let rx = b.minX; rx <= b.maxX; rx += 18) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.3, 0.36), archDarkMat);
        post.position.set(rx, deckY + 0.65, b.z + sideZ * 1.04);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 0.45), lampMat);
        lamp.position.set(rx, deckY + 1.40, b.z + sideZ * 1.04);
        group.add(post, lamp);
      }
    }

    // 3) Shimmering Turquoise Alpine Glacial River flowing deep at the bottom of the canyon (-11m)!
    const riverGeo = new THREE.PlaneGeometry(42, 118);
    riverGeo.rotateX(-Math.PI / 2);
    const riverMat = new THREE.MeshLambertMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.35 });
    const river = new THREE.Mesh(riverGeo, riverMat);
    river.position.set(midX, b.floorY + 1.6, b.z);
    group.add(river);
    this.waterMesh = river;
  }

  /**
   * Open-Top Alpine Rock Gallery Tunnel ("Lawinengalerie" along the West Cliff Face):
   * Rugged granite stone entry/exit portals, carved mountain walls, glowing warm amber LEDs & open-sky concrete ribs
   * -> Unmistakable Alpine tunnel experience with 100% clear sightline of the cars!
   */
  _buildAlpineTunnel(group, track) {
    const tun = track.alpineTunnel;
    const n = track.samples.length;
    const tunPts = [];
    for (let i = 0; i < n; i++) {
      const s = track.samples[i];
      if (s.x >= tun.minX && s.x <= tun.maxX && s.z >= tun.minZ && s.z <= tun.maxZ) {
        tunPts.push(s);
      }
    }
    if (tunPts.length < 4) return;

    const rockMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
    const ribMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const signMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    const step = Math.max(3, Math.floor(tunPts.length / 11));
    for (let idx = 0; idx < tunPts.length; idx += step) {
      const s = tunPts[idx];
      const isPortal = idx === 0 || idx + step >= tunPts.length;
      const rotY = Math.atan2(s.tx, s.tz);
      const offL = -(s.wallOffNeg ?? track.wallOffset) - 0.8;
      const offR = (s.wallOffPos ?? track.wallOffset) + 0.8;

      for (const off of [offL, offR]) {
        const px = s.x + s.nx * off;
        const pz = s.z + s.nz * off;
        const py = s.y || 0;
        const pillar = new THREE.Group();
        pillar.position.set(px, py, pz);
        pillar.rotation.y = rotY;

        const h = isPortal ? 7.2 : 4.8;
        const col = new THREE.Mesh(
          new THREE.BoxGeometry(isPortal ? 2.8 : 1.5, h, isPortal ? 3.2 : 1.8),
          isPortal ? rockMat : ribMat
        );
        col.position.y = h * 0.5;
        pillar.add(col);

        if (isPortal) {
          // Snow-dusted granite boulder crowning the tunnel entrance/exit portal!
          const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1, 0), snowMat);
          cap.position.set(0, h + 0.6, 0);
          cap.scale.set(1.2, 0.55, 1.1);
          const sign = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.7, 1.6), signMat);
          sign.position.set(off > 0 ? -1.45 : 1.45, 3.6, 0);
          pillar.add(cap, sign);
        } else {
          // Warm amber Alpine tunnel LED strip facing the road
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 4.4), ledMat);
          lamp.position.set(off > 0 ? -0.82 : 0.82, 2.5, 0);
          pillar.add(lamp);
        }
        group.add(pillar);
        track.sceneryObstacles.push({
          type: 'box',
          kind: 'building',
          x: px,
          z: pz,
          hx: isPortal ? 1.45 : 0.80,
          hz: isPortal ? 1.65 : 0.95,
          rotY
        });
      }

      // Dramatic rugged mountain rock cliff rising on the outer WEST side of the gallery (solid!)
      const cliffX = s.x + s.nx * (offR + 7.5);
      const cliffZ = s.z + s.nz * (offR + 7.5);
      const cliff = new THREE.Mesh(new THREE.ConeGeometry(8.5, 18 + (idx % 3) * 4, 6), rockMat);
      cliff.position.set(cliffX, (s.y || 0) + 6, cliffZ);
      cliff.rotation.y = idx * 0.9;
      group.add(cliff);
      track.sceneryObstacles.push({ type: 'circle', kind: 'rock', x: cliffX, z: cliffZ, r: 6.2 });
    }
  }

  /**
   * High-Alpine Scenery for Two-Peak Stilfser Joch:
   * - Dramatic snow-capped jagged mountain spires inside BOTH Summit Loops ("Einmal um die Spitze!")
   * - Towering Dolomite/Alpine snow-capped background range along the northern skyline
   * - Dense Alpine pine forests, granite boulders & wooden Swiss chalets (100% sightline-clear!)
   */
  _buildAlpineScenery(group, track) {
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    const darkRockMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const pineMatA = new THREE.MeshLambertMaterial({ color: 0x1b4d3e });
    const pineMatB = new THREE.MeshLambertMaterial({ color: 0x255f44 });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c3a21 });
    const woodMat = new THREE.MeshLambertMaterial({ color: 0x854d27 });
    const roofMat = new THREE.MeshLambertMaterial({ color: 0x334155 });

    // Helper: faceted Alpine granite mountain spire with gleaming snow cap!
    const addAlpinePeak = (px, py, pz, r, h, rot = 0) => {
      const peak = new THREE.Group();
      peak.position.set(px, py, pz);
      peak.rotation.y = rot;
      const base = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rockMat);
      base.position.y = h * 0.5;
      const shoulder = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, h * 0.78, 6), darkRockMat);
      shoulder.position.set(r * 0.32, h * 0.36, -r * 0.16);
      const snowCap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.48, h * 0.48, 7), snowMat);
      snowCap.position.y = h * 0.77;
      peak.add(base, shoulder, snowCap);
      group.add(peak);
    };

    // 1) The TWO central Summit Peaks you literally loop AROUND (solid!)
    if (track.alpinePeaks) {
      track.alpinePeaks.forEach((pk, idx) => {
        addAlpinePeak(pk.x, pk.baseY - 14, pk.z, pk.r, pk.peakH + 14, idx * 1.1);
        track.sceneryObstacles.push({ type: 'circle', kind: 'rock', x: pk.x, z: pk.z, r: pk.r * 0.72 });
      });
    }

    // 2) Majestic snow-capped Alpine Panorama Range far to the North (100% backdrop, 0% occlusion!)
    const skylinePeaks = [
      [-280, -195, 62, 115],
      [-190, -210, 56, 128],
      [-92, -205, 64, 136],
      [8, -225, 74, 152],
      [112, -210, 62, 132],
      [212, -198, 58, 120],
      [298, -172, 54, 102],
      [-310, -110, 46, 92]
    ];
    for (let i = 0; i < skylinePeaks.length; i++) {
      const [sx, sz, sr, sh] = skylinePeaks[i];
      const sy = getTerrainHeight(track, sx, sz) - 10;
      addAlpinePeak(sx, sy, sz, sr, sh, i * 0.7);
    }

    // 3) Cozy Swiss Alpine Chalets in clear valley & mid-slope pockets
    const chalets = [
      [-32, 86, 0.1],
      [52, 88, -0.15],
      [165, 92, 0.3],
      [-245, 94, -0.25]
    ];
    for (const [cx, cz, crot] of chalets) {
      if (!this._isSightlineClear(track, cx, cz, 8, 8)) continue;
      const cy = getTerrainHeight(track, cx, cz);
      const chalet = new THREE.Group();
      chalet.position.set(cx, cy, cz);
      chalet.rotation.y = crot;
      const walls = new THREE.Mesh(new THREE.BoxGeometry(9.5, 4.2, 6.8), woodMat);
      walls.position.y = 2.1;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 3.2, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 5.7;
      const snowRoof = new THREE.Mesh(new THREE.ConeGeometry(6.5, 2.8, 4), snowMat);
      snowRoof.rotation.y = Math.PI / 4;
      snowRoof.position.y = 6.0;
      chalet.add(walls, roof, snowRoof);
      group.add(chalet);
      track.sceneryObstacles.push({ type: 'box', kind: 'building', x: cx, z: cz, hx: 4.8, hz: 3.45, rotY: crot });
    }

    // 4) Dense Alpine Pine Trees & Granite Boulders across slopes (100% solid & sightline-safe!)
    const pineGeoLow = new THREE.ConeGeometry(2.6, 5.2, 6);
    const pineGeoTop = new THREE.ConeGeometry(1.8, 4.0, 6);
    const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 2.0, 5);
    const boulderGeo = new THREE.DodecahedronGeometry(2.2, 0);

    for (let i = 0; i < 88; i++) {
      const ang = i * 2.39996;
      const rad = 85 + (i % 7) * 32;
      const tx = Math.cos(ang) * (rad * 1.12);
      const tz = Math.sin(ang) * (rad * 0.78) - 18;
      if (tz > track.bounds.maxZ - 14) continue;
      if (!this._isSightlineClear(track, tx, tz, 6, 8)) continue;
      // Keep gorge river center clean
      if (track.alpineGorge && Math.abs(tx - track.alpineGorge.centerX) < 34 && Math.abs(tz - track.alpineGorge.centerZ) < 42) continue;

      const ty = getTerrainHeight(track, tx, tz);
      if (ty > 24) {
        // High-altitude granite boulder above treeline!
        const rock = new THREE.Mesh(boulderGeo, i % 2 === 0 ? rockMat : darkRockMat);
        const sc = 0.75 + (i % 4) * 0.32;
        rock.scale.set(sc * 1.3, sc * 0.85, sc);
        rock.position.set(tx, ty + sc * 0.6, tz);
        rock.rotation.set(i * 0.4, i * 0.9, 0);
        group.add(rock);
        track.sceneryObstacles.push({ type: 'circle', kind: 'rock', x: tx, z: tz, r: 2.0 * sc });
      } else {
        // Multi-tiered Alpine conifer pine tree!
        const tree = new THREE.Group();
        tree.position.set(tx, ty, tz);
        const sc = 0.85 + (i % 3) * 0.25;
        tree.scale.setScalar(sc);
        const trk = new THREE.Mesh(trunkGeo, trunkMat);
        trk.position.y = 1.0;
        const c1 = new THREE.Mesh(pineGeoLow, i % 2 === 0 ? pineMatA : pineMatB);
        c1.position.y = 4.0;
        const c2 = new THREE.Mesh(pineGeoTop, i % 2 === 0 ? pineMatB : pineMatA);
        c2.position.y = 6.6;
        tree.add(trk, c1, c2);
        group.add(tree);
        track.sceneryObstacles.push({ type: 'circle', kind: 'tree', x: tx, z: tz, r: 1.05 * sc });
      }
    }
  }

  /**
   * Iconic Monaco Tunnel visual arcade: glowing warm-amber tunnel LED wall strips + sleek open-top portal ribs
   * -> Unmistakable Monaco Tunnel atmosphere with 100% UNOBSTRUCTED overhead camera view of the cars!
   */
  _buildMonacoTunnel(group, track) {
    const [uStart, uEnd] = track.tunnelRange;
    const n = track.samples.length;
    const iStart = Math.floor(uStart * n);
    const iEnd = Math.floor(uEnd * n);
    const isArctic = track.theme === 'arctic';
    const isNightTun = track.theme === 'night';
    const ribMat = new THREE.MeshLambertMaterial({ color: isArctic ? 0x7dd3fc : isNightTun ? 0x1e293b : 0x334155 });
    const ledMat = new THREE.MeshBasicMaterial({ color: isArctic ? 0x38bdf8 : isNightTun ? 0x22d3ee : 0xfde047 });
    const pillarMat = new THREE.MeshLambertMaterial({ color: isArctic ? 0xe0f2fe : isNightTun ? 0x475569 : 0xcbd5e1 });

    // Spaced slender side stanchions & glowing amber LED beacons along both tunnel walls (ZERO overhead roof blocker!)
    const step = Math.max(4, Math.floor((iEnd - iStart) / 14));
    for (let i = iStart; i <= iEnd; i += step) {
      const s = track.samples[i % n];
      const rotY = Math.atan2(s.tx, s.tz);
      const isPortal = i === iStart || i + step > iEnd;
      const offL = -(s.wallOffNeg ?? track.wallOffset) - 0.5;
      const offR = (s.wallOffPos ?? track.wallOffset) + 0.5;

      for (const off of [offL, offR]) {
        const px = s.x + s.nx * off;
        const pz = s.z + s.nz * off;
        const py = s.y || 0;
        const post = new THREE.Group();
        post.position.set(px, py, pz);
        post.rotation.y = rotY;

        const h = isPortal ? 4.6 : 3.2;
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.75, h, isPortal ? 1.4 : 0.65), isPortal ? pillarMat : ribMat);
        col.position.y = h * 0.5;
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.35, 3.8), ledMat);
        lamp.position.set(off > 0 ? -0.42 : 0.42, 2.0, 0);
        post.add(col, lamp);
        group.add(post);
        track.sceneryObstacles.push({
          type: 'box',
          kind: 'building',
          x: px,
          z: pz,
          hx: 0.45,
          hz: isPortal ? 0.75 : 0.42,
          rotY
        });
      }
    }
  }

  // Monza & Silverstone: Lush European Royal Park trees, grandstands & aviation/heritage hangars
  _buildParkScenery(group, track) {
    const isSilverstone = track.id === 'silverstone';
    const standSpots = [
      [115, -162, 0, 58, isSilverstone ? 0x2563eb : 0xdc2626],
      [-55, -162, 0, 54, isSilverstone ? 0x1e3a8a : 0x16a34a],
      [-298, -10, Math.PI / 2, 48, 0xffffff]
    ];
    for (const [gx, gz, rot, w, col] of standSpots) {
      if (this._isSightlineClear(track, gx, gz, 10, 10)) {
        const gy = getTerrainHeight(track, gx, gz);
        this._addGrandstand(group, gx, gy, gz, rot, w, col);
        track.sceneryObstacles.push({ type: 'box', kind: 'building', x: gx, z: gz, hx: w * 0.5, hz: 5.25, rotY: rot });
      }
    }

    // Iconic Silverstone Hangar / Monza Pavilion far in the northern backdrop (bounds-anchored -> NEVER overlaps road!)
    const northLandmarkZ = Math.min(-215, track.bounds.minZ - 58);
    if (isSilverstone) {
      const hangarMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
      const roofMat = new THREE.MeshLambertMaterial({ color: 0x1d4ed8 });
      for (const hx of [-135, 35]) {
        const hz = northLandmarkZ;
        const hy = getTerrainHeight(track, hx, hz);
        const body = new THREE.Mesh(new THREE.BoxGeometry(58, 12, 26), hangarMat);
        body.position.set(hx, hy + 6, hz);
        const roof = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 58, 10, 1, false, 0, Math.PI), roofMat);
        roof.rotation.z = Math.PI / 2;
        roof.position.set(hx, hy + 12, hz);
        group.add(body, roof);
        track.sceneryObstacles.push({ type: 'box', kind: 'building', x: hx, z: hz, hx: 29, hz: 13, rotY: 0 });
      }
    } else {
      // Royal Park Pavilion strictly north of track bounds
      const villaMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
      const roofMat = new THREE.MeshLambertMaterial({ color: 0xb91c1c });
      const vz = northLandmarkZ;
      const vy = getTerrainHeight(track, 10, vz);
      const villa = new THREE.Mesh(new THREE.BoxGeometry(74, 14, 24), villaMat);
      villa.position.set(10, vy + 7, vz);
      const vRoof = new THREE.Mesh(new THREE.BoxGeometry(78, 2.5, 27), roofMat);
      vRoof.position.set(10, vy + 15, vz);
      group.add(villa, vRoof);
      track.sceneryObstacles.push({ type: 'box', kind: 'building', x: 10, z: vz, hx: 37, hz: 12, rotY: 0 });
    }

    // Dense sightline-safe European Park deciduous trees
    const treeSpots = [];
    let seed = isSilverstone ? 419 : 211;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const parkSpanW = Math.max(690, track.bounds.width + 240);
    const parkSpanH = Math.max(440, track.bounds.height + 200);
    const parkCx = (track.bounds.minX + track.bounds.maxX) * 0.5;
    const parkCz = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
    for (let i = 0; i < 340; i++) {
      const x = parkCx + (rand() - 0.5) * parkSpanW;
      const z = parkCz + (rand() - 0.5) * parkSpanH;
      const sc = 0.85 + rand() * 0.72;
      if (!this._isSightlineClear(track, x, z, 5.8, 9.5 * sc)) continue;
      const ty = getTerrainHeight(track, x, z);
      treeSpots.push({ x, y: ty, z, scale: sc });
      track.sceneryObstacles.push({ type: 'circle', kind: 'tree', x, z, r: 1.0 * sc });
    }

    if (treeSpots.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.45, 0.7, 3.6, 6);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4a2b });
      const crownGeo = new THREE.DodecahedronGeometry(3.6, 0);
      const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
      const greens = [new THREE.Color(0x2e7d32), new THREE.Color(0x43a047), new THREE.Color(0x1b5e20), new THREE.Color(0x558b2f)];

      treeSpots.forEach((t, idx) => {
        this._dummy.position.set(t.x, t.y + 1.8 * t.scale, t.z);
        this._dummy.rotation.set(0, idx * 0.8, 0);
        this._dummy.scale.set(t.scale, t.scale, t.scale);
        this._dummy.updateMatrix();
        trunks.setMatrixAt(idx, this._dummy.matrix);
        this._dummy.position.set(t.x, t.y + 5.4 * t.scale, t.z);
        this._dummy.scale.set(t.scale * 1.05, t.scale * 0.92, t.scale * 1.05);
        this._dummy.updateMatrix();
        crowns.setMatrixAt(idx, this._dummy.matrix);
        crowns.setColorAt(idx, greens[idx % greens.length]);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      group.add(trunks, crowns);
    }
  }

  // Suzuka Circuit: Blossoming pink Sakura Cherry Trees + iconic spinning Suzuka Ferris Wheel!
  _buildSakuraScenery(group, track) {
    // Iconic Suzuka Amusement Park Ferris Wheel strictly north of track bounds (zero road overlap or occlusion!)
    const fx = -148, fz = Math.min(-215, track.bounds.minZ - 58);
    const fy = getTerrainHeight(track, fx, fz);
    const ferrisBase = new THREE.Group();
    ferrisBase.position.set(fx, fy, fz);
    track.sceneryObstacles.push({ type: 'box', kind: 'building', x: fx, z: fz, hx: 14, hz: 5, rotY: 0 });

    const steelMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const rimMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });
    const cabMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    const legL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 34, 2.2), steelMat);
    legL.position.set(-10, 16, 0);
    legL.rotation.z = -0.28;
    const legR = new THREE.Mesh(new THREE.BoxGeometry(2.2, 34, 2.2), steelMat);
    legR.position.set(10, 16, 0);
    legR.rotation.z = 0.28;
    ferrisBase.add(legL, legR);

    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(0, 32, 0);
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(22, 0.95, 8, 24), rimMat);
    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(14, 0.55, 6, 18), steelMat);
    wheelGroup.add(outerRim, innerRim);
    for (let s = 0; s < 12; s++) {
      const ang = (s / 12) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(44, 0.55, 0.55), steelMat);
      spoke.rotation.z = ang;
      if (s < 6) wheelGroup.add(spoke);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, 2.4), cabMat);
      cabin.position.set(Math.cos(ang) * 22, Math.sin(ang) * 22, 0);
      wheelGroup.add(cabin);
    }
    ferrisBase.add(wheelGroup);
    group.add(ferrisBase);
    this.ferrisWheel = wheelGroup;

    // Crimson-roofed Japanese Grandstands north of track
    const standSpots = [
      [102, -160, 0, 56, 0xe11d48],
      [-55, -160, 0, 50, 0xffffff]
    ];
    for (const [gx, gz, rot, w, col] of standSpots) {
      if (this._isSightlineClear(track, gx, gz, 10, 10)) {
        const gy = getTerrainHeight(track, gx, gz);
        this._addGrandstand(group, gx, gy, gz, rot, w, col);
        track.sceneryObstacles.push({ type: 'box', kind: 'building', x: gx, z: gz, hx: w * 0.5, hz: 5.25, rotY: rot });
      }
    }

    // Lush Pink Sakura Cherry Blossoms + Deep Japanese Cypress Trees!
    const treeSpots = [];
    let seed = 777;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const sakuraSpanW = Math.max(660, track.bounds.width + 240);
    const sakuraSpanH = Math.max(440, track.bounds.height + 200);
    const sakuraCx = (track.bounds.minX + track.bounds.maxX) * 0.5;
    const sakuraCz = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
    for (let i = 0; i < 320; i++) {
      const x = sakuraCx + (rand() - 0.5) * sakuraSpanW;
      const z = sakuraCz + (rand() - 0.5) * sakuraSpanH;
      const sc = 0.8 + rand() * 0.68;
      if (!this._isSightlineClear(track, x, z, 5.5, 9.2 * sc)) continue;
      const ty = getTerrainHeight(track, x, z);
      treeSpots.push({ x, y: ty, z, scale: sc, isSakura: rand() < 0.62 });
      track.sceneryObstacles.push({ type: 'circle', kind: 'tree', x, z, r: 0.95 * sc });
    }

    if (treeSpots.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.42, 0.68, 3.4, 6);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c3c28 });
      const crownGeo = new THREE.DodecahedronGeometry(3.5, 0);
      const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
      const pinks = [new THREE.Color(0xf9a8d4), new THREE.Color(0xf472b6), new THREE.Color(0xfbcfe8), new THREE.Color(0xfce7f3)];
      const greens = [new THREE.Color(0x2d7a3c), new THREE.Color(0x1f5f32)];

      treeSpots.forEach((t, idx) => {
        this._dummy.position.set(t.x, t.y + 1.7 * t.scale, t.z);
        this._dummy.rotation.set(0, idx * 0.9, 0);
        this._dummy.scale.set(t.scale, t.scale, t.scale);
        this._dummy.updateMatrix();
        trunks.setMatrixAt(idx, this._dummy.matrix);
        this._dummy.position.set(t.x, t.y + 5.2 * t.scale, t.z);
        this._dummy.scale.set(t.scale * 1.12, t.scale * 0.85, t.scale * 1.12);
        this._dummy.updateMatrix();
        crowns.setMatrixAt(idx, this._dummy.matrix);
        crowns.setColorAt(idx, t.isSakura ? pinks[idx % pinks.length] : greens[idx % greens.length]);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      group.add(trunks, crowns);
    }
  }

  // Interlagos GP: Brazilian Stadium Grandstands + Tropical Hillside Canopy
  _buildBrazilScenery(group, track) {
    const standSpots = [
      [110, -162, 0, 58, 0x16a34a],
      [-45, -158, 0, 54, 0xfacc15],
      [-285, 22, Math.PI / 2, 46, 0x2563eb]
    ];
    for (const [gx, gz, rot, w, col] of standSpots) {
      if (this._isSightlineClear(track, gx, gz, 10, 10)) {
        const gy = getTerrainHeight(track, gx, gz);
        this._addGrandstand(group, gx, gy, gz, rot, w, col);
        track.sceneryObstacles.push({ type: 'box', kind: 'building', x: gx, z: gz, hx: w * 0.5, hz: 5.25, rotY: rot });
      }
    }

    const treeSpots = [];
    let seed = 909;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 290; i++) {
      const x = (rand() - 0.5) * 650;
      const z = (rand() - 0.5) * 440;
      const sc = 0.82 + rand() * 0.72;
      if (!this._isSightlineClear(track, x, z, 5.5, 9.5 * sc)) continue;
      const ty = getTerrainHeight(track, x, z);
      treeSpots.push({ x, y: ty, z, scale: sc });
      track.sceneryObstacles.push({ type: 'circle', kind: 'tree', x, z, r: 0.95 * sc });
    }

    if (treeSpots.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.4, 0.68, 4.2, 6);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x714c2c });
      const crownGeo = new THREE.DodecahedronGeometry(3.8, 0);
      const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
      const cols = [new THREE.Color(0x16a34a), new THREE.Color(0x15803d), new THREE.Color(0x22c55e), new THREE.Color(0x65a30d)];

      treeSpots.forEach((t, idx) => {
        this._dummy.position.set(t.x, t.y + 2.0 * t.scale, t.z);
        this._dummy.rotation.set(0, idx * 0.7, 0);
        this._dummy.scale.set(t.scale, t.scale, t.scale);
        this._dummy.updateMatrix();
        trunks.setMatrixAt(idx, this._dummy.matrix);
        this._dummy.position.set(t.x, t.y + 5.7 * t.scale, t.z);
        this._dummy.scale.set(t.scale * 1.15, t.scale * 0.72, t.scale * 1.15);
        this._dummy.updateMatrix();
        crowns.setMatrixAt(idx, this._dummy.matrix);
        crowns.setColorAt(idx, cols[idx % cols.length]);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      group.add(trunks, crowns);
    }
  }

  // Laguna Seca: Golden Monterey Hills, Cypress Trees, Corkscrew Boulders & Red-White Grandstands
  _buildCaliforniaScenery(group, track) {
    const standSpots = [
      [112, -162, 0, 52, 0xdc2626],
      [-65, -158, 0, 48, 0xffffff]
    ];
    for (const [gx, gz, rot, w, col] of standSpots) {
      if (this._isSightlineClear(track, gx, gz, 10, 10)) {
        const gy = getTerrainHeight(track, gx, gz);
        this._addGrandstand(group, gx, gy, gz, rot, w, col);
        track.sceneryObstacles.push({ type: 'box', kind: 'building', x: gx, z: gz, hx: w * 0.5, hz: 5.25, rotY: rot });
      }
    }

    // Golden California hillside boulders
    const rockMat = new THREE.MeshLambertMaterial({ color: 0xa67c52 });
    const rocks = [
      [-115, -18, 14, 10], [-15, -24, 16, 11], [95, -28, 16, 12],
      [-260, -145, 24, 16], [265, -135, 26, 18], [175, -185, 28, 18]
    ];
    for (const [rx, rz, rw, rh] of rocks) {
      if (!this._isSightlineClear(track, rx, rz, rw * 0.6, rh)) continue;
      const ry = getTerrainHeight(track, rx, rz);
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rw * 0.7, 0), rockMat);
      rock.scale.set(1.2, rh / rw, 1.0);
      rock.position.set(rx, ry + rh * 0.35, rz);
      group.add(rock);
      track.sceneryObstacles.push({ type: 'circle', kind: 'rock', x: rx, z: rz, r: rw * 0.65 });
    }

    // Sightline-safe California Monterey Cypress & Oak Trees
    const treeSpots = [];
    let seed = 551;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const calSpanW = Math.max(650, track.bounds.width + 240);
    const calSpanH = Math.max(430, track.bounds.height + 200);
    const calCx = (track.bounds.minX + track.bounds.maxX) * 0.5;
    const calCz = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
    for (let i = 0; i < 270; i++) {
      const x = calCx + (rand() - 0.5) * calSpanW;
      const z = calCz + (rand() - 0.5) * calSpanH;
      const sc = 0.78 + rand() * 0.65;
      if (!this._isSightlineClear(track, x, z, 5.2, 9.2 * sc)) continue;
      const ty = getTerrainHeight(track, x, z);
      treeSpots.push({ x, y: ty, z, scale: sc });
      track.sceneryObstacles.push({ type: 'circle', kind: 'tree', x, z, r: 0.9 * sc });
    }

    if (treeSpots.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.4, 0.65, 3.2, 6);
      const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4f35 });
      const crownGeo = new THREE.ConeGeometry(2.8, 7.0, 7);
      const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
      const cols = [new THREE.Color(0x4d6b3b), new THREE.Color(0x617a43), new THREE.Color(0x3a542f)];

      treeSpots.forEach((t, idx) => {
        this._dummy.position.set(t.x, t.y + 1.6 * t.scale, t.z);
        this._dummy.rotation.set(0, idx * 0.6, 0);
        this._dummy.scale.set(t.scale, t.scale, t.scale);
        this._dummy.updateMatrix();
        trunks.setMatrixAt(idx, this._dummy.matrix);
        this._dummy.position.set(t.x, t.y + 5.4 * t.scale, t.z);
        this._dummy.updateMatrix();
        crowns.setMatrixAt(idx, this._dummy.matrix);
        crowns.setColorAt(idx, cols[idx % cols.length]);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      group.add(trunks, crowns);
    }
  }

  // Singapore Marina Bay & Neo-Tokyo Night: Dynamic Bounds-Safe Floodlight Pylons, Glowing Skyline & Yachts!
  _buildNightScenery(group, track) {
    const sb = track.sceneryBounds || {};
    const quayZ = sb.waterNorthZ ?? (track.bounds.minZ - 18);
    const eastX = sb.waterEastX ?? (track.bounds.maxX + 24);
    const westX = track.bounds.minX - 46;

    // Dark Midnight Shimmering Bay Water strictly NORTH & EAST of track bounds (ZERO road overlap!)
    const waterMat = new THREE.MeshLambertMaterial({ color: 0x071e3d });
    const nWaterW = Math.max(760, track.bounds.width + 440);
    const eWaterH = Math.max(620, track.bounds.height + 440);
    const cx = (track.bounds.minX + track.bounds.maxX) * 0.5;
    const cz = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
    const waterNorth = new THREE.Mesh(new THREE.PlaneGeometry(nWaterW, 280).rotateX(-Math.PI / 2), waterMat);
    waterNorth.position.set(cx + 20, -0.32, quayZ - 142);
    group.add(waterNorth);
    this.waterMesh = waterNorth;

    const waterEast = new THREE.Mesh(new THREE.PlaneGeometry(280, eWaterH).rotateX(-Math.PI / 2), waterMat);
    waterEast.position.set(eastX + 142, -0.32, cz);
    group.add(waterEast);

    // Illuminated Marina Quay Promenade + Cyan Neon Waterfront Strip cleanly north of road!
    const quayW = Math.max(460, track.bounds.width + 60);
    const quayNorth = new THREE.Mesh(
      new THREE.BoxGeometry(quayW, 2.4, 5.5),
      new THREE.MeshLambertMaterial({ color: 0x334155 })
    );
    quayNorth.position.set(cx, -0.35, quayZ);
    const neonQuay = new THREE.Mesh(
      new THREE.BoxGeometry(quayW, 0.35, 0.5),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    neonQuay.position.set(cx, 0.95, quayZ - 2.6);
    group.add(quayNorth, neonQuay);

    // Illuminated Luxury Yachts moored safely out in the bay!
    const hullMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const glowCabinMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const yachtCoords = [
      [-125, quayZ - 22, 0.1], [-45, quayZ - 26, -0.06], [40, quayZ - 23, 0.12],
      [130, quayZ - 22, -0.14], [eastX + 24, -35, 1.5], [eastX + 28, 40, 1.6]
    ];
    for (const [yx, yz, yrot] of yachtCoords) {
      const boat = new THREE.Group();
      boat.position.set(yx, 0.35, yz);
      boat.rotation.y = yrot;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(12.5, 1.6, 4.5), hullMat);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.6, 3.0), glowCabinMat);
      cabin.position.set(-0.5, 1.4, 0);
      boat.add(hull, cabin);
      group.add(boat);
    }

    // Iconic Illuminated Marina Bay Sands 3-Tower SkyPark across the North Bay (zero track occlusion!)
    const nightTex = createNightBuildingTexture();
    this.trackResources.textures.push(nightTex);
    const towerMat = new THREE.MeshBasicMaterial({ map: nightTex, color: 0xdbeafe });
    const skyParkMat = new THREE.MeshLambertMaterial({ color: 0x1e293b, emissive: 0x1d4ed8 });
    const mbsX = 18, mbsZ = quayZ - 118;
    for (const dx of [-32, 0, 32]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(16, 46, 18), towerMat);
      tower.position.set(mbsX + dx, 23, mbsZ);
      group.add(tower);
    }
    const skyBoat = new THREE.Mesh(new THREE.BoxGeometry(108, 4.8, 22), skyParkMat);
    skyBoat.position.set(mbsX, 47.5, mbsZ);
    const skyGlow = new THREE.Mesh(new THREE.BoxGeometry(106, 1.2, 22.6), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    skyGlow.position.set(mbsX, 45.2, mbsZ);
    group.add(skyBoat, skyGlow);

    // Glowing Nocturnal City Skyscrapers (strictly sightline- & branch-cleared + grounded plinth!)
    const tintPalette = [0xe0f2fe, 0xfef3c7, 0xf3e8ff, 0xcffafe];
    const blocks = [
      [-104, 14, 22, 14, 18], [-48, 12, 22, 16, 18], [8, 14, 24, 14, 18],
      [66, 12, 22, 15, 18], [120, 16, 22, 13, 18],
      [westX, -50, 28, 34, 28], [westX, 12, 26, 28, 26], [westX, 72, 26, 24, 24],
      [westX + 12, quayZ - 24, 30, 38, 28], [185, quayZ - 108, 32, 36, 28], [-155, quayZ - 112, 30, 34, 28]
    ];
    blocks.forEach(([bx, bz, bw, bh, bd], idx) => {
      if (!this._isSightlineClear(track, bx, bz, Math.max(bw, bd) * 0.6, bh)) return;
      const by = Math.max(-1, getTerrainHeight(track, bx, bz));
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh + 6, bd),
        new THREE.MeshBasicMaterial({ map: nightTex, color: tintPalette[idx % tintPalette.length] })
      );
      mesh.position.set(bx, by + (bh - 6) * 0.5, bz);
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.5, 0.7, bd + 0.5),
        new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? 0x38bdf8 : 0xf43f5e })
      );
      crown.position.set(bx, by + bh + 0.35, bz);
      group.add(mesh, crown);
      track.sceneryObstacles.push({ type: 'box', kind: 'building', x: bx, z: bz, hx: bw * 0.5, hz: bd * 0.5, rotY: 0 });
    });

    // F1 Stadium Floodlight Pylons dynamically along the northern quay perimeter (ZERO occlusion!)
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pylonZ = quayZ + 2;
    const pylonCoords = [
      [-150, pylonZ], [-80, pylonZ], [-10, pylonZ], [60, pylonZ], [130, pylonZ],
      [-115, 58], [-35, 58], [45, 58], [125, 58]
    ];
    for (const [px, pz] of pylonCoords) {
      if (!this._isSightlineClear(track, px, pz, 3.0, 13)) continue;
      const py = Math.max(-0.5, getTerrainHeight(track, px, pz));
      const pylon = new THREE.Group();
      pylon.position.set(px, py, pz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 14.5, 6), poleMat);
      pole.position.y = 5.25;
      const head = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.3, 0.9), lampMat);
      head.position.set(0, 12.6, 0.8);
      pylon.add(pole, head);
      group.add(pylon);
      track.sceneryObstacles.push({ type: 'circle', kind: 'bollard', x: px, z: pz, r: 0.75 });
    }
  }

  // Tokyo Drift Multi-Deck Parking Garage: Concrete Parking Decks, Parked JDM Tuner Cars, Hazard Pillars, Neon Signs & Shibuya Skyline!
  _buildGarageScenery(group, track) {
    const deckTex = createParkingDeckTexture();
    this.trackResources.textures.push(deckTex);
    const deckMat = new THREE.MeshLambertMaterial({ map: deckTex });
    const concreteMat = new THREE.MeshLambertMaterial({ color: 0x3b4454 });
    const hazardMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x181c24 });
    const fluorMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

    // 1. Stepped Multi-Story Concrete Parking Bay Slabs tucked right beside each deck (zero road overlap!)
    const parkingSlabs = [
      // Central Deck 2 / Atrium Parking Lot (between East switchback and West descent!)
      { x: -34, z: 22, y: 7.4, w: 170, d: 52, rot: 0 },
      // Rooftop Deck 4 North Parking Apron behind the top straight!
      { x: -16, z: -172, y: 24.4, w: 320, d: 34, rot: 0 },
      // Ground Deck 1 South Visitor Parking Strip (low level y=0 -> zero occlusion!)
      { x: 0, z: 144, y: -0.2, w: 280, d: 30, rot: 0 }
    ];
    for (const sl of parkingSlabs) {
      const slabH = Math.max(2, sl.y + 4);
      const base = new THREE.Mesh(new THREE.BoxGeometry(sl.w, slabH, sl.d), concreteMat);
      base.position.set(sl.x, sl.y - slabH * 0.5, sl.z);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(sl.w, sl.d).rotateX(-Math.PI / 2), deckMat);
      top.position.set(sl.x, sl.y + 0.04, sl.z);
      group.add(base, top);
    }

    // 2. Iconic Parked JDM Drift & Tuner Cars in the parking bays! (RX-7 Orange, Skyline Blue, Silvia White, Evo Red, 350Z Grey, Supra Yellow!)
    const jdmColors = [
      { body: 0xff6b00, roof: 0x111827 }, // VeilSide Orange/Black RX-7
      { body: 0x2563eb, roof: 0x1e3a8a }, // Bayside Blue GT-R
      { body: 0xf8fafc, roof: 0x18181b }, // Pearl White Silvia S15
      { body: 0xdc2626, roof: 0x111827 }, // Evo Crimson
      { body: 0xfacc15, roof: 0x18181b }, // Championship Yellow Supra
      { body: 0x475569, roof: 0x0f172a }, // DK Gunmetal 350Z
      { body: 0x22c55e, roof: 0x14532d }, // Emerald Drift Coupé
      { body: 0xec4899, roof: 0x111827 }  // Shibuya Pink Tuner
    ];
    const parkedRows = [
      // Rooftop Deck 4 North Bays (facing south toward the rooftop straight!)
      ...[-130, -108, -86, -54, -32, -10, 22, 44, 66, 98, 120].map((px, i) => ({ x: px, y: 24.45, z: -168, rot: 0, col: jdmColors[i % jdmColors.length] })),
      // Central Deck 2 Atrium Bays (facing north/south safely inside the open parking bay!)
      ...[-96, -74, -52, -30, -8, 14, 36].map((px, i) => ({ x: px, y: 7.45, z: 10, rot: Math.PI, col: jdmColors[(i + 2) % jdmColors.length] })),
      ...[-96, -74, -52, -30, -8, 14, 36].map((px, i) => ({ x: px, y: 7.45, z: 34, rot: 0, col: jdmColors[(i + 5) % jdmColors.length] })),
      // Ground Deck 1 South Bays (far south of start straight, very low -> zero occlusion!)
      ...[-100, -78, -56, -24, -2, 20, 52, 74, 96].map((px, i) => ({ x: px, y: -0.15, z: 144, rot: Math.PI, col: jdmColors[(i + 3) % jdmColors.length] }))
    ];
    for (const pc of parkedRows) {
      if (!this._isSightlineClear(track, pc.x, pc.z, 3.0, 2.2)) continue;
      this._addParkedJdmCar(group, pc.x, pc.y, pc.z, pc.rot, pc.col.body, pc.col.roof);
      track.sceneryObstacles.push({ type: 'box', kind: 'building', x: pc.x, z: pc.z, hx: 1.5, hz: 2.6, rotY: pc.rot });
    }

    // 3. Concrete Garage Support Columns with Yellow-Black Hazard Stripes + Glowing Fluorescent Tubes (strictly north edges!)
    const pillarSpots = [
      [-145, -162, 24.4], [-95, -162, 24.4], [-45, -162, 24.4], [5, -162, 24.4], [55, -162, 24.4], [105, -162, 24.4], [155, -162, 24.4],
      [-105, 22, 7.4], [-55, 22, 7.4], [-5, 22, 7.4], [45, 22, 7.4]
    ];
    for (const [px, pz, py] of pillarSpots) {
      if (!this._isSightlineClear(track, px, pz, 2.5, 9)) continue;
      const colGroup = new THREE.Group();
      colGroup.position.set(px, py, pz);
      const colMesh = new THREE.Mesh(new THREE.BoxGeometry(2.2, 8.2, 2.2), concreteMat);
      colMesh.position.y = 4.1;
      const stripe1 = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.9, 2.35), hazardMat);
      stripe1.position.y = 1.4;
      const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.7, 2.35), darkMat);
      stripe2.position.y = 2.2;
      const lightTube = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.35, 0.55), fluorMat);
      lightTube.position.set(0, 8.1, 0.4);
      colGroup.add(colMesh, stripe1, stripe2, lightTube);
      group.add(colGroup);
      track.sceneryObstacles.push({ type: 'box', kind: 'building', x: px, z: pz, hx: 1.2, hz: 1.2, rotY: 0 });
    }

    // 4. Glowing Tokyo Drift Neon Signboards along the northern walls & rooftop!
    const neonSigns = [
      { text: 'TOKYO DRIFT · ROOFTOP P4', color: '#f43f5e', x: 20, y: 31.5, z: -186, w: 46, h: 8.5 },
      { text: 'SHIBUYA SPIRAL · P3', color: '#38bdf8', x: -120, y: 30.5, z: -186, w: 36, h: 7.5 },
      { text: 'DRIFT ZONE · DECK 2', color: '#facc15', x: -30, y: 14.5, z: -2, w: 28, h: 5.5 },
      { text: 'TUNER PIT · DECK 1', color: '#22e564', x: 155, y: 30.0, z: -182, w: 34, h: 7.5 }
    ];
    for (const sign of neonSigns) {
      if (!this._isSightlineClear(track, sign.x, sign.z, sign.w * 0.35, sign.h + 4)) continue;
      const tex = createNeonSignTexture(sign.text, sign.color);
      this.trackResources.textures.push(tex);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(sign.w, sign.h, 1.2),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      board.position.set(sign.x, sign.y, sign.z);
      group.add(board);
      track.sceneryObstacles.push({ type: 'box', kind: 'building', x: sign.x, z: sign.z, hx: sign.w * 0.5, hz: 0.85, rotY: 0 });
    }

    // 5. Midnight Shibuya Neon Skyscrapers rising dramatically behind Rooftop Deck 4 & far East/West!
    const nightTex = createNightBuildingTexture();
    this.trackResources.textures.push(nightTex);
    const tints = [0xfce7f3, 0xe0f2fe, 0xfef3c7, 0xf3e8ff];
    const towers = [
      [-235, -225, 36, 68, 30], [-165, -235, 34, 78, 30], [-90, -238, 38, 86, 32],
      [-12, -242, 42, 92, 34], [68, -238, 38, 82, 32], [148, -232, 36, 74, 30], [225, -222, 36, 66, 30],
      [-310, -80, 34, 62, 34], [-310, 20, 34, 54, 34], [312, -75, 34, 64, 34], [312, 24, 34, 56, 34]
    ];
    towers.forEach(([bx, bz, bw, bh, bd], idx) => {
      const bldg = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bd),
        new THREE.MeshBasicMaterial({ map: nightTex, color: tints[idx % tints.length] })
      );
      bldg.position.set(bx, bh * 0.5 - 4, bz);
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.8, 1.1, bd + 0.8),
        new THREE.MeshBasicMaterial({ color: idx % 3 === 0 ? 0xf43f5e : idx % 3 === 1 ? 0x38bdf8 : 0xfacc15 })
      );
      crown.position.set(bx, bh - 3.4, bz);
      group.add(bldg, crown);
    });
  }

  _addParkedJdmCar(group, x, y, z, rotY, bodyHex, roofHex) {
    const car = new THREE.Group();
    car.position.set(x, y, z);
    car.rotation.y = rotY;
    const bodyMat = new THREE.MeshLambertMaterial({ color: bodyHex });
    const roofMat = new THREE.MeshLambertMaterial({ color: roofHex });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x11151d });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.72, 4.45), bodyMat);
    chassis.position.y = 0.52;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.55, 2.05), roofMat);
    cabin.position.set(0, 1.08, -0.15);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.10, 0.34), darkMat);
    wing.position.set(0, 1.16, -2.02);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 0.08), headMat);
    hl.position.set(0, 0.60, 2.24);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.16, 0.08), tailMat);
    tl.position.set(0, 0.62, -2.24);

    car.add(chassis, cabin, wing, hl, tl);
    group.add(car);
  }

  _addGrandstand(group, x, y, z, rotY, width, roofColor) {
    const stand = new THREE.Group();
    stand.position.set(x, y, z);
    stand.rotation.y = rotY;

    // Solid subterranean foundation plinth so grandstands NEVER float on sloped hills!
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.6, 6.2, 10.9),
      new THREE.MeshLambertMaterial({ color: 0x475569 })
    );
    plinth.position.set(0, -3.0, 0);
    stand.add(plinth);

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(width, 4.2, 10.5),
      new THREE.MeshLambertMaterial({ color: 0xd1d5db })
    );
    base.position.set(0, 2.1, 0);
    stand.add(base);

    const specColors = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xf97316, 0xffffff];
    for (let r = 0; r < 3; r++) {
      const stepMesh = new THREE.Mesh(
        new THREE.BoxGeometry(width - 1.5, 1.1, 2.4),
        new THREE.MeshLambertMaterial({ color: 0x64748b })
      );
      stepMesh.position.set(0, 2.0 + r * 1.3, 2.8 - r * 2.6);
      stand.add(stepMesh);

      const count = Math.floor((width - 4) / 2.8);
      for (let c = 0; c < count; c++) {
        const dot = new THREE.Mesh(
          new THREE.BoxGeometry(1.05, 1.1, 1.05),
          new THREE.MeshLambertMaterial({ color: specColors[(c * 3 + r) % specColors.length] })
        );
        dot.position.set(-width * 0.5 + 3 + c * 2.8, 3.0 + r * 1.3, 2.8 - r * 2.6);
        stand.add(dot);
      }
    }

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(width + 2, 0.7, 11.5),
      new THREE.MeshLambertMaterial({ color: roofColor })
    );
    canopy.position.set(0, 8.2, -0.3);
    stand.add(canopy);
    group.add(stand);
  }

  _buildHarborScenery(group, track) {
    const sb = track.sceneryBounds || {};
    const quayZ = sb.waterNorthZ ?? -108;
    const southZ = sb.waterSouthZ ?? 260;
    const eastX = sb.waterEastX ?? 224;
    const cx = (track.bounds.minX + track.bounds.maxX) * 0.5;
    const cz = (track.bounds.minZ + track.bounds.maxZ) * 0.5;

    const waterMat = new THREE.MeshLambertMaterial({ color: 0x0e87b8 });
    const quayMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const hullMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const deckMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });

    if (track.harborSouth) {
      // Authentic Circuit de Monaco Mediterranean Port Hercule cleanly SOUTH & EAST of track bounds (ZERO road/garage overlap!)
      const waterSouth = new THREE.Mesh(new THREE.PlaneGeometry(1100, 320).rotateX(-Math.PI / 2), waterMat);
      waterSouth.position.set(cx + 60, -0.32, southZ + 162);
      group.add(waterSouth);
      this.waterMesh = waterSouth;

      const waterEast = new THREE.Mesh(new THREE.PlaneGeometry(320, 900).rotateX(-Math.PI / 2), waterMat);
      waterEast.position.set(eastX + 162, -0.32, cz + 60);
      group.add(waterEast);

      const quaySouth = new THREE.Mesh(new THREE.BoxGeometry(620, 2.2, 5.5), quayMat);
      quaySouth.position.set(cx, -0.35, southZ);
      group.add(quaySouth);

      const yachtCoords = [
        [cx - 160, southZ + 24, 0.12], [cx - 70, southZ + 28, -0.08], [cx + 25, southZ + 24, 0.1],
        [cx + 125, southZ + 26, -0.15], [cx + 210, southZ + 22, 0.2],
        [eastX + 26, cz - 90, 1.52], [eastX + 28, cz + 15, 1.62], [eastX + 24, cz + 120, 1.48]
      ];
      for (const [yx, yz, yrot] of yachtCoords) {
        const boat = new THREE.Group();
        boat.position.set(yx, 0.35, yz);
        boat.rotation.y = yrot;
        const hull = new THREE.Mesh(new THREE.BoxGeometry(13, 1.6, 4.6), hullMat);
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.7, 3.2), deckMat);
        cabin.position.set(-0.6, 1.45, 0);
        boat.add(hull, cabin);
        group.add(boat);
      }
    } else {
      // Sparkling Harbor Water strictly NORTH & EAST of track bounds (ZERO road overlap!)
      const hWaterW = Math.max(720, track.bounds.width + 440);
      const hWaterH = Math.max(560, track.bounds.height + 440);
      const waterNorth = new THREE.Mesh(new THREE.PlaneGeometry(hWaterW, 280).rotateX(-Math.PI / 2), waterMat);
      waterNorth.position.set(cx + 20, -0.32, quayZ - 142);
      group.add(waterNorth);
      this.waterMesh = waterNorth;

      const waterEast = new THREE.Mesh(new THREE.PlaneGeometry(280, hWaterH).rotateX(-Math.PI / 2), waterMat);
      waterEast.position.set(eastX + 142, -0.32, cz);
      group.add(waterEast);

      // Harbor Quay Wall cleanly north of track
      const hQuayW = Math.max(480, track.bounds.width + 60);
      const quayNorth = new THREE.Mesh(new THREE.BoxGeometry(hQuayW, 2.4, 5.5), quayMat);
      quayNorth.position.set(cx, -0.35, quayZ);
      group.add(quayNorth);

      // Yachts moored along the waterfront
      const yachtCoords = [
        [-120, quayZ - 20, 0.12], [-55, quayZ - 24, -0.08], [15, quayZ - 22, 0.1],
        [90, quayZ - 20, -0.15], [165, quayZ - 22, 0.2], [eastX + 20, -40, 1.48], [eastX + 24, 36, 1.6]
      ];
      for (const [yx, yz, yrot] of yachtCoords) {
        const boat = new THREE.Group();
        boat.position.set(yx, 0.35, yz);
        boat.rotation.y = yrot;
        const hull = new THREE.Mesh(new THREE.BoxGeometry(12, 1.6, 4.4), hullMat);
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.7, 3.1), deckMat);
        cabin.position.set(-0.6, 1.45, 0);
        boat.add(hull, cabin);
        group.add(boat);
      }
    }

    // Stylized Urban Buildings placed strictly where sightline stays 100% open + grounded foundation!
    const bldgTex = createBuildingTexture();
    this.trackResources.textures.push(bldgTex);
    const bldgColors = [0xdbeafe, 0xfef3c7, 0xe2e8f0, 0xfde2e4, 0xcffafe, 0xd1d5db];
    const candidateBlocks = [
      [-105, 10, 24, 14, 20], [-52, 8, 22, 16, 18], [4, 10, 26, 13, 20],
      [62, 8, 24, 15, 20], [116, 12, 22, 14, 20],
      [track.bounds.minX - 42, -45, 28, 22, 28], [track.bounds.minX - 42, 14, 26, 18, 26], [track.bounds.minX - 42, 68, 26, 16, 24],
      [-100, 146, 36, 8, 20], [-20, 146, 36, 8, 20], [65, 146, 36, 8, 20]
    ];
    candidateBlocks.forEach(([bx, bz, bw, bh, bd], idx) => {
      if (!this._isSightlineClear(track, bx, bz, Math.max(bw, bd) * 0.6, bh)) return;
      const by = getTerrainHeight(track, bx, bz);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh + 6, bd),
        new THREE.MeshLambertMaterial({ color: bldgColors[idx % bldgColors.length], map: bldgTex })
      );
      mesh.position.set(bx, by + (bh - 6) * 0.5, bz);
      group.add(mesh);
      track.sceneryObstacles.push({ type: 'box', kind: 'building', x: bx, z: bz, hx: bw * 0.5, hz: bd * 0.5, rotY: 0 });
    });

    // Palm Trees along the northern waterfront & central plazas (planted on 3D terrain & sightline checked!)
    const palmSpots = [
      [-155, quayZ + 6], [-105, quayZ + 6], [-40, quayZ + 6], [45, quayZ + 6], [110, quayZ + 6], [170, quayZ + 6],
      [-76, 36], [-18, 36], [36, 36], [92, 36]
    ];
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8b6239 });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x22a648 });
    for (const [px, pz] of palmSpots) {
      if (!this._isSightlineClear(track, px, pz, 4, 9)) continue;
      const py = Math.max(-0.5, getTerrainHeight(track, px, pz));
      const palm = new THREE.Group();
      palm.position.set(px, py, pz);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 9.2, 6), trunkMat);
      trunk.position.y = 3.0;
      palm.add(trunk);
      for (let f = 0; f < 5; f++) {
        const frond = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 1.25), leafMat);
        const ang = (f / 5) * Math.PI * 2;
        frond.position.set(Math.cos(ang) * 2.0, 7.5, Math.sin(ang) * 2.0);
        frond.rotation.y = -ang;
        frond.rotation.z = -0.25;
        palm.add(frond);
      }
      group.add(palm);
      track.sceneryObstacles.push({ type: 'circle', kind: 'tree', x: px, z: pz, r: 0.95 });
    }
  }

  _buildDuneScenery(group, track) {
    const sb = track.sceneryBounds || {};
    const ox = sb.oasisX ?? -75;
    const oz = sb.oasisZ ?? (track.bounds.minZ - 48);
    const northBase = track.bounds.minZ;
    const rockMat = new THREE.MeshLambertMaterial({ color: 0xba6b32 });
    const mesaMat = new THREE.MeshLambertMaterial({ color: 0xa15524 });

    // Shimmering Emerald Desert Oasis Pond strictly NORTH of track bounds (ZERO road flooding!)
    const oasis = new THREE.Mesh(
      new THREE.CircleGeometry(30, 20).rotateX(-Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: 0x1aa6b7 })
    );
    oasis.position.set(ox, -4.0, oz);
    group.add(oasis);

    // Palm Trees ringing the Desert Oasis!
    const pTrunkMat = new THREE.MeshLambertMaterial({ color: 0x8b6239 });
    const pLeafMat = new THREE.MeshLambertMaterial({ color: 0x28a745 });
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const px = ox + Math.cos(ang) * 35;
      const pz = oz + Math.sin(ang) * 32;
      if (!this._isSightlineClear(track, px, pz, 4.5, 9)) continue;
      const py = getTerrainHeight(track, px, pz);
      const palm = new THREE.Group();
      palm.position.set(px, py, pz);
      const trk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 9.2, 6), pTrunkMat);
      trk.position.y = 3.0;
      palm.add(trk);
      for (let f = 0; f < 5; f++) {
        const fr = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.32, 1.25), pLeafMat);
        const fa = (f / 5) * Math.PI * 2;
        fr.position.set(Math.cos(fa) * 2.0, 7.5, Math.sin(fa) * 2.0);
        fr.rotation.y = -fa;
        fr.rotation.z = -0.25;
        palm.add(fr);
      }
      group.add(palm);
      track.sceneryObstacles.push({ type: 'circle', kind: 'tree', x: px, z: pz, r: 0.95 });
    }

    // Dramatic Red-Ochre Canyon Mesas dynamically NORTH & EAST of track bounds!
    const mesas = [
      [-235, northBase - 95, 42, 24], [85, northBase - 105, 52, 28],
      [240, northBase - 90, 48, 26], [track.bounds.maxX + 65, -85, 44, 22]
    ];
    for (const [mx, mz, mr, mh] of mesas) {
      const my = getTerrainHeight(track, mx, mz) - 4;
      const mesa = new THREE.Mesh(new THREE.CylinderGeometry(mr * 0.65, mr, mh + 6, 7), mesaMat);
      mesa.position.set(mx, my + mh * 0.5, mz);
      group.add(mesa);
    }

    // Sightline-safe Desert Rocks planted cleanly on 3D terrain (grounded deep!)
    const rockSpots = [
      [-145, -12, 14, 10], [-58, -18, 15, 11], [46, -12, 15, 11], [140, -6, 15, 12],
      [track.bounds.minX - 42, northBase - 15, 24, 16], [track.bounds.maxX + 42, northBase - 15, 24, 16],
      [130, northBase - 48, 24, 15]
    ];
    for (const [rx, rz, rw, rh] of rockSpots) {
      if (!this._isSightlineClear(track, rx, rz, rw * 0.7, rh)) continue;
      const ry = getTerrainHeight(track, rx, rz);
      const rock = new THREE.Mesh(new THREE.ConeGeometry(rw, rh + 4, 6), rockMat);
      rock.position.set(rx, ry + rh * 0.32, rz);
      rock.rotation.y = rx * 0.1;
      group.add(rock);
      track.sceneryObstacles.push({ type: 'circle', kind: 'rock', x: rx, z: rz, r: rw * 0.72 });
    }

    // Desert Hospitality Tents safely in the open infield & north perimeter (grounded base!)
    const tentSpots = [[-95, 28], [-32, 28], [32, 28], [95, 28], [-150, northBase - 46], [42, northBase - 46]];
    const tentMat = new THREE.MeshLambertMaterial({ color: 0xfff8eb });
    const stripeMat = new THREE.MeshLambertMaterial({ color: 0xea580c });
    const baseMat = new THREE.MeshLambertMaterial({ color: 0x78716c });
    for (const [tx, tz] of tentSpots) {
      if (!this._isSightlineClear(track, tx, tz, 9, 8)) continue;
      const ty = getTerrainHeight(track, tx, tz);
      const tent = new THREE.Group();
      tent.position.set(tx, ty, tz);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(10.4, 4.0, 10.4), baseMat);
      pad.position.y = -1.8;
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(7.0, 4.8, 4), tentMat);
      canopy.position.y = 4.4;
      canopy.rotation.y = Math.PI / 4;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.65, 10.2), stripeMat);
      trim.position.y = 2.1;
      tent.add(pad, canopy, trim);
      group.add(tent);
      track.sceneryObstacles.push({ type: 'box', kind: 'tent', x: tx, z: tz, hx: 5.1, hz: 5.1, rotY: 0 });
    }
  }

  // Vulkan-Kaldera GP: Glowing molten magma caldera pool, smoking volcanic cones with fiery craters & obsidian spires!
  _buildVolcanoScenery(group, track) {
    const northBase = track.bounds.minZ;
    const basaltMat = new THREE.MeshLambertMaterial({ color: 0x272226 });
    const ashMat = new THREE.MeshLambertMaterial({ color: 0x3d302e });
    const lavaOuterMat = new THREE.MeshBasicMaterial({ color: 0xea3c0c });
    const lavaCoreMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });

    // Glowing Molten Magma Pool inside the sunken central caldera floor!
    const magmaLake = new THREE.Mesh(new THREE.CircleGeometry(46, 26).rotateX(-Math.PI / 2), lavaOuterMat);
    magmaLake.position.set(-85, -4.6, -175);
    const magmaCore = new THREE.Mesh(new THREE.CircleGeometry(24, 20).rotateX(-Math.PI / 2), lavaCoreMat);
    magmaCore.position.set(-85, -4.3, -175);
    group.add(magmaLake, magmaCore);

    // Towering Volcanic Cones crowned with glowing fiery lava craters along the northern & side horizons!
    const volcanoPeaks = [
      [-310, northBase - 115, 76, 62],
      [-55, northBase - 135, 92, 78],
      [225, northBase - 120, 84, 68],
      [track.bounds.maxX + 95, -145, 72, 58],
      [track.bounds.minX - 95, -155, 70, 56]
    ];
    for (const [vx, vz, vr, vh] of volcanoPeaks) {
      const vy = getTerrainHeight(track, vx, vz) - 8;
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(vr * 0.28, vr, vh, 9), basaltMat);
      cone.position.set(vx, vy + vh * 0.5, vz);
      const crater = new THREE.Mesh(new THREE.CircleGeometry(vr * 0.26, 12).rotateX(-Math.PI / 2), lavaCoreMat);
      crater.position.set(vx, vy + vh + 0.4, vz);
      const rimGlow = new THREE.Mesh(new THREE.TorusGeometry(vr * 0.28, 2.2, 6, 14).rotateX(Math.PI / 2), lavaOuterMat);
      rimGlow.position.set(vx, vy + vh - 0.5, vz);
      group.add(cone, crater, rimGlow);
    }

    // Jagged Obsidian Rock Spires & Glowing Ember Beacons (sightline-safe & solid colliders!)
    const spireSpots = [
      [125, -40, 14, 22], [175, -155, 16, 26], [-245, -145, 16, 24],
      [-140, 55, 14, 20], [55, 65, 15, 22], [240, 145, 14, 19],
      [-30, -30, 15, 21], [105, -200, 14, 22], [-275, 45, 14, 20]
    ];
    for (const [sx, sz, sr, sh] of spireSpots) {
      if (!this._isSightlineClear(track, sx, sz, sr * 0.72, sh)) continue;
      const sy = getTerrainHeight(track, sx, sz);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(sr * 0.65, sh + 4, 5), ashMat);
      spire.position.set(sx, sy + sh * 0.42, sz);
      spire.rotation.y = sx * 0.13;
      const seam = new THREE.Mesh(new THREE.BoxGeometry(sr * 0.22, sh * 0.55, sr * 0.22), emberMat);
      seam.position.set(sx, sy + sh * 0.28, sz + sr * 0.25);
      group.add(spire, seam);
      track.sceneryObstacles.push({ type: 'circle', kind: 'rock', x: sx, z: sz, r: sr * 0.62 });
    }
  }

  // Gletscher-Ring (Arktis): Aurora Borealis sky ribbons, glacier lake, turquoise icebergs & frosted Arctic pines!
  _buildArcticScenery(group, track) {
    const northBase = track.bounds.minZ;
    const iceMat = new THREE.MeshLambertMaterial({ color: 0xbae6fd });
    const deepIceMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    const lakeMat = new THREE.MeshLambertMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.82 });

    // Shimmering Emerald-Cyan-Violet Aurora Borealis Ribbons arching across the northern polar sky!
    const auroraDefs = [
      { z: northBase - 140, y: 112, col: 0x34d399, op: 0.34, w: 680, h: 42, phase: 0 },
      { z: northBase - 175, y: 130, col: 0x22d3ee, op: 0.26, w: 760, h: 48, phase: 1.4 },
      { z: northBase - 205, y: 146, col: 0xa855f7, op: 0.18, w: 720, h: 38, phase: 2.8 }
    ];
    for (const a of auroraDefs) {
      const geo = new THREE.PlaneGeometry(a.w, a.h, 28, 1);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i);
        p.setZ(i, Math.sin(px * 0.014 + a.phase) * 32);
        p.setY(i, p.getY(i) + Math.cos(px * 0.011 + a.phase) * 10);
      }
      const ribbon = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ color: a.col, transparent: true, opacity: a.op, side: THREE.DoubleSide, depthWrite: false })
      );
      ribbon.position.set(0, a.y, a.z);
      group.add(ribbon);
    }

    // Frozen Azure Glacier Lake safely north of the circuit
    const iceLake = new THREE.Mesh(new THREE.CircleGeometry(54, 24).rotateX(-Math.PI / 2), lakeMat);
    iceLake.position.set(40, -3.6, northBase - 55);
    group.add(iceLake);

    // Towering Faceted Glacier Peaks & Turquoise Icebergs outside track bounds
    const bergs = [
      [-320, northBase - 95, 58, 56],
      [-70, northBase - 125, 74, 68],
      [195, northBase - 110, 68, 62],
      [track.bounds.maxX + 85, -110, 56, 52],
      [track.bounds.minX - 85, -135, 54, 48]
    ];
    for (const [bx, bz, br, bh] of bergs) {
      const by = getTerrainHeight(track, bx, bz) - 6;
      const mainPeak = new THREE.Mesh(new THREE.ConeGeometry(br * 0.72, bh, 5), iceMat);
      mainPeak.position.set(bx, by + bh * 0.5, bz);
      mainPeak.rotation.y = bx * 0.07;
      const crystal = new THREE.Mesh(new THREE.ConeGeometry(br * 0.42, bh * 0.72, 4), deepIceMat);
      crystal.position.set(bx + br * 0.35, by + bh * 0.36, bz + br * 0.2);
      group.add(mainPeak, crystal);
    }

    // Frosted Snow-Capped Pines & Ice Spires in sightline-safe infield & perimeter zones
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5c4033 });
    const pineMat = new THREE.MeshLambertMaterial({ color: 0x1e5645 });
    const spots = [
      [145, 70], [210, 145], [65, 85], [-45, 75], [-145, 65],
      [175, -185], [35, -185], [-105, -185], [270, -25], [-260, -185],
      [115, -55], [-20, -105], [250, 75], [-195, 195]
    ];
    for (let i = 0; i < spots.length; i++) {
      const [px, pz] = spots[i];
      if (!this._isSightlineClear(track, px, pz, 7.5, 15)) continue;
      const py = getTerrainHeight(track, px, pz);
      if (i % 3 === 0) {
        // Faceted ice crystal cluster
        const shard = new THREE.Mesh(new THREE.ConeGeometry(5.5, 14, 5), i % 2 === 0 ? iceMat : deepIceMat);
        shard.position.set(px, py + 6.5, pz);
        group.add(shard);
        track.sceneryObstacles.push({ type: 'circle', kind: 'rock', x: px, z: pz, r: 4.4 });
      } else {
        // Frosted Arctic pine tree
        const tree = new THREE.Group();
        tree.position.set(px, py, pz);
        const trk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 3.2, 5), trunkMat);
        trk.position.y = 1.6;
        const c1 = new THREE.Mesh(new THREE.ConeGeometry(3.4, 5.4, 6), pineMat);
        c1.position.y = 5.0;
        const c2 = new THREE.Mesh(new THREE.ConeGeometry(2.5, 4.4, 6), snowMat);
        c2.position.y = 8.2;
        tree.add(trk, c1, c2);
        group.add(tree);
        track.sceneryObstacles.push({ type: 'circle', kind: 'tree', x: px, z: pz, r: 1.2 });
      }
    }

    // Polar Research Outpost Geodesic Domes with warm beacon windows in open infield
    const domeSpots = [[25, 115], [140, -10]];
    const glowWinMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    for (const [dx, dz] of domeSpots) {
      if (!this._isSightlineClear(track, dx, dz, 10, 9)) continue;
      const dy = getTerrainHeight(track, dx, dz);
      const dome = new THREE.Group();
      dome.position.set(dx, dy, dz);
      const shell = new THREE.Mesh(new THREE.SphereGeometry(7.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), snowMat);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(7.3, 7.3, 1.1, 12), deepIceMat);
      ring.position.y = 0.55;
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6), glowWinMat);
      beacon.position.y = 7.4;
      dome.add(shell, ring, beacon);
      group.add(dome);
      track.sceneryObstacles.push({ type: 'circle', kind: 'building', x: dx, z: dz, r: 7.2 });
    }
  }

  _buildBranchRoutes(group, track, env, skirtMat, curbMat, asphaltMat) {
    const isNight = track.theme === 'night' || track.theme === 'garage';
    const isStreet = track.theme === 'harbor' || isNight;
    const wallH = isStreet ? 1.5 : 1.2;
    const brSkirtDepth = track.theme === 'garage' ? 24 : 9;

    // Neutral natural guardrail matching authentic side roads (zero neon branch coloring!)
    const wallTex = createCurbTexture('#475569', '#cbd5e1');
    this.trackResources.textures.push(wallTex);
    const wallMat = new THREE.MeshLambertMaterial({
      map: wallTex,
      side: THREE.DoubleSide
    });
    const bollardBaseMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const bollardCapMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });

    for (const br of track.branches) {
      // Natural road asphalt matching the main circuit (no colored stripes or glowing arrows!)
      // Render 8mm beneath main asphalt (0.042 vs 0.05) at coplanar Y-junction mouths -> ZERO z-fighting flicker!
      const brRoadGeo = createRibbonGeometry(br.samples, false, -br.halfWidth, br.halfWidth, 0.042, 14);
      group.add(new THREE.Mesh(brRoadGeo, asphaltMat));

      // Curbs only where separated from main track asphalt (so NO curb cuts across the Y-junction!)
      const leftCurb = createBranchFilteredRibbonGeometry(
        track, br.samples, -(br.halfWidth + br.curbWidth), -br.halfWidth + 0.15, 0.02, 5.0
      );
      const rightCurb = createBranchFilteredRibbonGeometry(
        track, br.samples, br.halfWidth - 0.15, br.halfWidth + br.curbWidth, 0.02, 5.0
      );
      if (leftCurb) group.add(new THREE.Mesh(leftCurb, curbMat));
      if (rightCurb) group.add(new THREE.Mesh(rightCurb, curbMat));

      // Embankment skirts beneath elevated branch segments (skipping Y-junction mouths cleanly!)
      const outerSpan = br.halfWidth + br.curbWidth + (isStreet ? 1.2 : 2.0);
      const bSkirtL = createEmbankmentGeometry(track, br.samples, -outerSpan, brSkirtDepth, false, br);
      const bSkirtR = createEmbankmentGeometry(track, br.samples, outerSpan, brSkirtDepth, false, br);
      if (bSkirtL) group.add(new THREE.Mesh(bSkirtL, skirtMat));
      if (bSkirtR) group.add(new THREE.Mesh(bSkirtR, skirtMat));

      // Solid 3-sided, non-folding, grounded natural guardrails (open at fork & merge mouths!)
      for (const side of [-1, 1]) {
        const wGeo = createBranchWallGeometry(track, br, side, wallH, 0.88);
        if (wGeo) group.add(new THREE.Mesh(wGeo, wallMat));
      }

      // Subtle natural concrete divider bollard at the fork island tip (no neon color!)
      if (br.forkNoseSample) {
        const ns = br.forkNoseSample;
        const noseSide = -(br.side || -1);
        const nx = ns.x + ns.nx * noseSide * (br.halfWidth + br.curbWidth + 2.4);
        const nz = ns.z + ns.nz * noseSide * (br.halfWidth + br.curbWidth + 2.4);
        const ny = ns.y || 0;
        const marker = new THREE.Group();
        marker.position.set(nx, ny, nz);
        marker.rotation.y = Math.atan2(ns.tx, ns.tz);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.80, 1.0, 8), bollardBaseMat);
        base.position.y = 0.50;
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.70, 0.70, 0.30, 8), bollardCapMat);
        cap.position.y = 1.15;
        marker.add(base, cap);
        group.add(marker);
      }
    }
  }

  _isNearTrack(track, x, z, minClearance) {
    const c2 = minClearance * minClearance;
    for (let i = 0; i < track.samples.length; i += 4) {
      const s = track.samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      if (dx * dx + dz * dz < c2) return true;
    }
    if (track.branches && track.branches.length > 0) {
      for (const br of track.branches) {
        const bc = Math.max(br.wallOffset + 6, minClearance * 0.8);
        const bc2 = bc * bc;
        for (let i = 0; i < br.samples.length; i += 2) {
          const s = br.samples[i];
          const dx = x - s.x;
          const dz = z - s.z;
          if (dx * dx + dz * dz < bc2) return true;
        }
      }
    }
    return false;
  }

  buildCars(cars) {
    this.disposeCars();
    for (const car of cars) {
      const rig = this._createFormulaCarMesh(car.driver);
      rig.root.position.set(car.x, (car.y || 0) + 0.02, car.z);
      rig.root.rotation.y = car.heading;
      this.carGroup.add(rig.root);
      this.carMeshes.set(car.id, rig);
    }
  }

  /**
   * Completely rebuilt, sleek, non-overlapping Low-Poly Formula 1 Car!
   * Local +Z = Nose/Front, +Y = Up, clean F1 proportions & Pirelli-style wheel rings.
   */
  _createFormulaCarMesh(driver) {
    const root = new THREE.Group();
    const chassisPivot = new THREE.Group(); // Allows visual drift yaw, roll, curb rumble & pit jack lift
    root.add(chassisPivot);

    const primaryMat = new THREE.MeshLambertMaterial({ color: driver.color });
    const accentMat = new THREE.MeshLambertMaterial({ color: driver.accent });
    const carbonMat = new THREE.MeshLambertMaterial({ color: 0x191d26 });
    const tireMat = new THREE.MeshLambertMaterial({ color: 0x15171c });
    const rimMat = new THREE.MeshLambertMaterial({ color: 0xc8d2df });
    const ringMat = new THREE.MeshBasicMaterial({ color: driver.tireRing || driver.accent, side: THREE.DoubleSide });
    const helmetMat = new THREE.MeshLambertMaterial({ color: driver.helmet });
    const visorMat = new THREE.MeshLambertMaterial({ color: 0x0b1220 });

    // Soft ground contact shadow (mounted on chassisPivot slope plane so it NEVER clips into steep hills!)
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 5.2),
      new THREE.MeshBasicMaterial({
        map: this.shadowTexture,
        transparent: true,
        opacity: 0.54,
        depthWrite: false
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    root.add(shadow);

    // 1. Carbon Underbody Floor Plank (y = 0.16..0.24)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.08, 2.95), carbonMat);
    floor.position.set(0, 0.20, -0.25);
    chassisPivot.add(floor);

    // 2. Central Monocoque Tub (y = 0.24..0.64, x = -0.44..+0.44, z = -0.55..+0.75)
    const tub = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.40, 1.30), primaryMat);
    tub.position.set(0, 0.44, 0.10);
    chassisPivot.add(tub);

    // 3. Tapered Sculpted F1 Nose Cone (smoothly extends from tub z=0.75 to z=2.20!)
    const noseGeo = new THREE.CylinderGeometry(0.16, 0.44, 1.48, 8);
    noseGeo.rotateX(Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, primaryMat);
    nose.scale.set(1.0, 0.54, 1.0);
    nose.position.set(0, 0.38, 1.48);
    chassisPivot.add(nose);

    // Clean raised nose livery stripe (no z-fighting!)
    const noseStripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 1.25), accentMat);
    noseStripe.position.set(0, 0.54, 1.25);
    noseStripe.rotation.x = 0.12;
    chassisPivot.add(noseStripe);

    // 4. Sculpted Aero Sidepods (flush outside tub at x = ±0.66, ZERO overlap!)
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 1.48), primaryMat);
      pod.position.set(side * 0.65, 0.41, -0.32);
      const podTop = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 1.30), accentMat);
      podTop.position.set(side * 0.65, 0.60, -0.34);
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.06), carbonMat);
      intake.position.set(side * 0.65, 0.41, 0.44);
      chassisPivot.add(pod, podTop, intake);
    }

    // 5. Rear Engine Cover, Airbox & Shark Fin (z = -0.55..-1.68)
    const engineCover = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.38, 1.12), primaryMat);
    engineCover.position.set(0, 0.43, -1.12);
    const airbox = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.32, 0.65), primaryMat);
    airbox.position.set(0, 0.78, -0.66);
    const airIntake = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.20, 0.06), carbonMat);
    airIntake.position.set(0, 0.80, -0.32);
    const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.30, 0.88), accentMat);
    sharkFin.position.set(0, 0.76, -1.24);
    chassisPivot.add(engineCover, airbox, airIntake, sharkFin);

    // 6. Cockpit Recess, Driver Helmet & Modern F1 Halo!
    const cockpitRecess = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.08, 0.82), carbonMat);
    cockpitRecess.position.set(0, 0.66, 0.06);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 10), helmetMat);
    helmet.position.set(0, 0.86, -0.02);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.16), visorMat);
    visor.position.set(0, 0.88, 0.17);

    // Sleek dark carbon Halo hoop around cockpit
    const haloArc = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 6, 12, Math.PI), carbonMat);
    haloArc.rotation.x = Math.PI / 2;
    haloArc.rotation.z = Math.PI;
    haloArc.position.set(0, 0.86, 0.14);
    const haloPillar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.08), carbonMat);
    haloPillar.position.set(0, 0.76, 0.50);
    haloPillar.rotation.x = -0.35;
    chassisPivot.add(cockpitRecess, helmet, visor, haloArc, haloPillar);

    // 7. Multi-Element Front Wing (z = 2.16)
    const fwMain = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.07, 0.42), primaryMat);
    fwMain.position.set(0, 0.22, 2.18);
    const fwFlap = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.06, 0.22), accentMat);
    fwFlap.position.set(0, 0.29, 2.04);
    fwFlap.rotation.x = -0.18;
    const fwEndL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.54), accentMat);
    fwEndL.position.set(1.08, 0.30, 2.14);
    const fwEndR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.54), accentMat);
    fwEndR.position.set(-1.08, 0.30, 2.14);
    chassisPivot.add(fwMain, fwFlap, fwEndL, fwEndR);

    // 8. Rear Wing + Swan-Neck Pylon + Rear Rain LED (z = -1.90)
    const rwPylon = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.58, 0.24), carbonMat);
    rwPylon.position.set(0, 0.62, -1.78);
    const rwMain = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.08, 0.38), carbonMat);
    rwMain.position.set(0, 0.92, -1.92);
    const rwDrs = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.07, 0.24), accentMat);
    rwDrs.position.set(0, 1.02, -1.98);
    rwDrs.rotation.x = -0.22;
    const rwEndL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 0.54), primaryMat);
    rwEndL.position.set(0.89, 0.72, -1.90);
    const rwEndR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 0.54), primaryMat);
    rwEndR.position.set(-0.89, 0.72, -1.90);
    const tailLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.22, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xff2d20 })
    );
    tailLight.position.set(0, 0.36, -1.86);

    // Glowing Rear Exhaust Boost Flame Cone (lights up on Drift Boost & Slipstream Slingshot!)
    const flameGeo = new THREE.ConeGeometry(0.32, 1.65, 8);
    flameGeo.rotateX(-Math.PI / 2);
    const boostFlameMat = new THREE.MeshBasicMaterial({
      color: 0xff9f1c,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    const boostFlame = new THREE.Mesh(flameGeo, boostFlameMat);
    boostFlame.position.set(0, 0.38, -2.55);
    boostFlame.visible = false;

    chassisPivot.add(rwPylon, rwMain, rwDrs, rwEndL, rwEndR, tailLight, boostFlame);

    // 9. Exposed Open-Wheel Suspension Wishbones
    const frontSusp = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.06, 0.14), carbonMat);
    frontSusp.position.set(0, 0.36, 1.32);
    const rearSusp = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.07, 0.16), carbonMat);
    rearSusp.position.set(0, 0.38, -1.28);
    chassisPivot.add(frontSusp, rearSusp);

    // 10. 4 Authentic F1 Slick Tires with Pirelli-style Sidewall Rings, Steering/Spin & Brake Glow!
    const brakeGlowMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide
    });

    const makeWheel = (x, z, radius, width, isFront) => {
      const steerPivot = new THREE.Group();
      steerPivot.position.set(x, radius, z);
      const spinGroup = new THREE.Group();
      steerPivot.add(spinGroup);

      const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
      tireGeo.rotateZ(Math.PI / 2);
      const tire = new THREE.Mesh(tireGeo, tireMat);

      const hubGeo = new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width + 0.03, 10);
      hubGeo.rotateZ(Math.PI / 2);
      const hub = new THREE.Mesh(hubGeo, rimMat);

      // Colored F1 sidewall tire ring on outer face!
      const sideSign = x > 0 ? 1 : -1;
      const ringGeo = new THREE.RingGeometry(radius * 0.62, radius * 0.76, 16);
      ringGeo.rotateY(Math.PI / 2);
      const sideRing = new THREE.Mesh(ringGeo, ringMat);
      sideRing.position.x = sideSign * (width * 0.5 + 0.015);

      spinGroup.add(tire, hub, sideRing);
      // Merge static tire + metallic rim hub into 1 vertex-colored draw call (keeps dynamic sideRing separate!)
      batchStaticMeshes(spinGroup, new Set([sideRing]), true);

      // Glowing carbon brake disc visible under heavy braking!
      let brakeDisc = null;
      if (isFront) {
        const discGeo = new THREE.RingGeometry(radius * 0.28, radius * 0.52, 12);
        discGeo.rotateY(Math.PI / 2);
        brakeDisc = new THREE.Mesh(discGeo, brakeGlowMat);
        brakeDisc.position.x = -sideSign * (width * 0.5 + 0.02);
        brakeDisc.visible = false;
        steerPivot.add(brakeDisc);
      }

      chassisPivot.add(steerPivot);
      return { steerPivot, spinGroup, isFront, baseX: x, sideSign, brakeDisc };
    };

    const wheels = [
      makeWheel(1.06, 1.32, 0.37, 0.42, true),
      makeWheel(-1.06, 1.32, 0.37, 0.42, true),
      makeWheel(1.12, -1.28, 0.40, 0.54, false),
      makeWheel(-1.12, -1.28, 0.40, 0.54, false)
    ];

    // Batch all ~26 static F1 chassis parts per car by material -> cuts 8-car draw calls by >50%!
    const carSkip = new Set([rwDrs, fwFlap, tailLight, boostFlame]);
    for (let wi = 0; wi < wheels.length; wi++) carSkip.add(wheels[wi].steerPivot);
    batchStaticMeshes(chassisPivot, carSkip, true);

    const brakeDiscs = wheels.filter((w) => w.brakeDisc).map((w) => w.brakeDisc);
    return { root, chassisPivot, shadow, wheels, brakeDiscs, ringMat, tailLight, boostFlame, boostFlameMat, brakeGlowMat, fwFlap, rwDrs };
  }

  /**
   * Low-Poly F1 Safety/Recovery Tow Truck with flashing amber beacons, crane boom & dynamic tow bar!
   */
  _getOrCreateTowRig(carId) {
    if (this.towMeshes.has(carId)) return this.towMeshes.get(carId);

    const root = new THREE.Group();
    root.visible = false;

    const yellowMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    const orangeMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e2430 });
    const glassMat = new THREE.MeshLambertMaterial({ color: 0x1e3a5f });
    const tireMat = new THREE.MeshLambertMaterial({ color: 0x14171c });
    const rimMat = new THREE.MeshLambertMaterial({ color: 0xd1d5db });

    // Soft shadow
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 5.4),
      new THREE.MeshBasicMaterial({
        map: this.shadowTexture,
        transparent: true,
        opacity: 0.56,
        depthWrite: false
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.08;
    root.add(shadow);

    // Truck Chassis Frame (+Z forward)
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.52, 4.45), darkMat);
    chassis.position.set(0, 0.58, 0);
    root.add(chassis);

    // Front Yellow Recovery Cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.32, 1.85), yellowMat);
    cab.position.set(0, 1.38, 1.15);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.62, 0.14), glassMat);
    windshield.position.set(0, 1.54, 2.04);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.34, 0.28), orangeMat);
    bumper.position.set(0, 0.52, 2.24);
    root.add(cab, windshield, bumper);

    // Rear Flatbed Deck + Orange Safety Side Rails
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.24, 2.45), yellowMat);
    bed.position.set(0, 0.92, -1.02);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 2.35), orangeMat);
    railL.position.set(0.98, 1.14, -1.02);
    const railR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.36, 2.35), orangeMat);
    railR.position.set(-0.98, 1.14, -1.02);
    root.add(bed, railL, railR);

    // Angled Rear Tow Crane Boom & Hook!
    const boom = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.30, 2.15), orangeMat);
    boom.position.set(0, 1.56, -1.45);
    boom.rotation.x = 0.38;
    const cranePost = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, 0.42), darkMat);
    cranePost.position.set(0, 1.35, -0.58);
    root.add(boom, cranePost);

    // Roof Lightbar with Twin Alternating Flashing Amber Beacons!
    const lightBar = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 0.34), darkMat);
    lightBar.position.set(0, 2.10, 1.15);
    const beaconLMat = new THREE.MeshBasicMaterial({ color: 0xff9f0a });
    const beaconRMat = new THREE.MeshBasicMaterial({ color: 0xff9f0a });
    const beaconL = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.30), beaconLMat);
    beaconL.position.set(0.46, 2.24, 1.15);
    const beaconR = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.30), beaconRMat);
    beaconR.position.set(-0.46, 2.24, 1.15);
    root.add(lightBar, beaconL, beaconR);

    // 4 Chunky Recovery Truck Wheels
    const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.42, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.45, 8);
    hubGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[1.06, 1.35], [-1.06, 1.35], [1.06, -1.35], [-1.06, -1.35]]) {
      const tire = new THREE.Mesh(wheelGeo, tireMat);
      tire.position.set(wx, 0.48, wz);
      const hub = new THREE.Mesh(hubGeo, rimMat);
      hub.position.set(wx, 0.48, wz);
      root.add(tire, hub);
    }

    // Separate Dynamic Tow Bar / Cable mesh connecting Truck Rear Crane -> Car Front Nose
    const ropeGeo = new THREE.CylinderGeometry(0.08, 0.08, 1, 6);
    ropeGeo.rotateX(Math.PI / 2);
    const ropeMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    const towBar = new THREE.Mesh(ropeGeo, ropeMat);
    towBar.visible = false;

    this.carGroup.add(root, towBar);
    const rig = { root, towBar, beaconLMat, beaconRMat };
    this.towMeshes.set(carId, rig);
    return rig;
  }

  snapCameraToCar(car) {
    this.camTarget.set(car.x, car.y || 0, car.z);
    this.camLookAhead.set(0, 0, 0);
    this.camZoomExtra = 0;
    this.camFovExtra = 0;
    this.camShake = 0;
    this.camSwingYaw = 0;
    this.camAngleShift = 0;
    this.camVistaZ = 0;
    this._applyCameraTransform();
  }

  updateVisuals(cars, playerCar, track, dt, alpha = 1, extras = {}) {
    this.animTime += dt;
    const tAlpha = Math.max(0, Math.min(1, alpha));
    const weather = extras.weather || null;
    const wetness = Math.max(0, Math.min(1, weather?.wetness || 0));
    const rivalDriverId = extras.rivalDriverId || null;

    // Pulse pit-entry ground arrows sequentially
    for (let i = 0; i < this.pitArrowMaterials.length; i++) {
      const wave = 0.42 + 0.58 * Math.sin(this.animTime * 6.5 - i * 1.15);
      this.pitArrowMaterials[i].opacity = wave;
    }

    // Bobbing green beacon above player's own APEX pit box (hidden on the Final Lap!)
    if (this.playerPitBeacon) {
      this.playerPitBeacon.position.y = 5.4 + Math.sin(this.animTime * 5.2) * 0.55;
      this.playerPitBeacon.rotation.y = this.animTime * 2.2;
      const showBeacon =
        !extras.isFinalLap &&
        (!playerCar ||
          playerCar.pitState !== 'none' ||
          playerCar.tireHealth < 45 ||
          playerCar.fuel < 45);
      this.playerPitBeacon.visible = showBeacon;
    }

    if (this.waterMesh) {
      this.waterMesh.position.y = -0.32 + Math.sin(this.animTime * 2.1) * 0.06;
    }
    if (this.ferrisWheel) {
      this.ferrisWheel.rotation.z = this.animTime * 0.22;
    }

    // Update all 8 cars with silky 3D sub-frame interpolation (zero per-frame Map/Object allocations!)
    const carById = this._carById;
    const renderPosById = this._renderPosById;
    carById.clear();
    let playerRenderX = playerCar ? playerCar.x : 0;
    let playerRenderY = playerCar ? (playerCar.y || 0) : 0;
    let playerRenderZ = playerCar ? playerCar.z : 0;

    for (let ci = 0; ci < cars.length; ci++) {
      const car = cars[ci];
      carById.set(car.id, car);
      const rig = this.carMeshes.get(car.id);
      if (!rig) continue;

      const rx = car.prevX + (car.x - car.prevX) * tAlpha;
      const ry = (car.prevY || 0) + ((car.y || 0) - (car.prevY || 0)) * tAlpha;
      const rz = car.prevZ + (car.z - car.prevZ) * tAlpha;
      let dHead = car.heading - car.prevHeading;
      while (dHead > Math.PI) dHead -= Math.PI * 2;
      while (dHead < -Math.PI) dHead += Math.PI * 2;
      const rHeading = car.prevHeading + dHead * tAlpha;
      const rPitch = (car.prevPitch || 0) + ((car.pitch || 0) - (car.prevPitch || 0)) * tAlpha;
      const rRoadRoll = (car.prevRoadRoll || 0) + ((car.roadRoll || 0) - (car.prevRoadRoll || 0)) * tAlpha;
      const rAccelPitch = (car.prevAccelPitch || 0) + ((car.accelPitch || 0) - (car.prevAccelPitch || 0)) * tAlpha;
      const rBodyRoll = (car.prevBodyRoll || 0) + ((car.bodyRoll || 0) - (car.prevBodyRoll || 0)) * tAlpha;
      const rDrift = car.prevDriftVisualAngle + (car.driftVisualAngle - car.prevDriftVisualAngle) * tAlpha;
      const rVisSteer = (car.prevVisualSteerAngle ?? car.steerAngle) + ((car.visualSteerAngle ?? car.steerAngle) - (car.prevVisualSteerAngle ?? car.steerAngle)) * tAlpha;
      const rLift = car.prevPitLift + (car.pitLift - car.prevPitLift) * tAlpha;
      const rWheelPull = (car.prevPitWheelPull || 0) + ((car.pitWheelPull || 0) - (car.prevPitWheelPull || 0)) * tAlpha;

      let posSlot = renderPosById.get(car.id);
      if (!posSlot) {
        posSlot = { x: rx, y: ry, z: rz, heading: rHeading };
        renderPosById.set(car.id, posSlot);
      } else {
        posSlot.x = rx; posSlot.y = ry; posSlot.z = rz; posSlot.heading = rHeading;
      }

      if (car === playerCar) {
        playerRenderX = rx;
        playerRenderY = ry;
        playerRenderZ = rz;
      }

      // Exact 4-wheel road height ry already matches the GPU road triangles to 0.000m!
      // Add 5cm tire-tread contact base + dynamic braking/roll clearance so NO tire or wing EVER clips into tarmac!
      const tiltLift = Math.abs(rAccelPitch) * 1.45 + Math.abs(rBodyRoll) * 1.20;
      rig.root.position.set(rx, ry + 0.05, rz);
      rig.root.rotation.y = rHeading;

      // Align ground contact shadow cleanly with exact 3D road slope & camber!
      if (rig.shadow) {
        rig.shadow.rotation.x = -Math.PI / 2 + rPitch;
        rig.shadow.rotation.y = rRoadRoll;
      }

      // 3D hill slope + cross-camber + braking nose-dive/squat + drift yaw + body roll + pit jack lift!
      rig.chassisPivot.rotation.x = rPitch + rAccelPitch;
      rig.chassisPivot.rotation.y = rDrift;
      rig.chassisPivot.rotation.z = rRoadRoll + rBodyRoll;
      const subtleCurb = car.curbRumble > 0 ? Math.abs(Math.sin(this.animTime * 32)) * 0.016 * car.curbRumble : 0;
      rig.chassisPivot.position.y = tiltLift + subtleCurb + Math.max(0, rLift) * 0.26;

      // Hot glowing carbon brake rotors under heavy braking (hidden when cold -> zero idle transparent draw calls!)
      if (rig.brakeGlowMat) {
        const brakeHeat = car.brakeInput > 0.22 && car.speed > 14 ? Math.min(0.95, car.brakeInput * (car.speed / 40)) : 0;
        rig.brakeGlowMat.opacity = brakeHeat;
        const showDisc = brakeHeat > 0.02;
        if (rig.brakeDiscs) {
          for (let bi = 0; bi < rig.brakeDiscs.length; bi++) rig.brakeDiscs[bi].visible = showDisc;
        }
      }

      // Live tire-compound Pirelli sidewall color (cached so zero per-frame hex string parsing!)
      if (rig.ringMat && car.tireCompound && car.tireCompound !== rig.lastCompound && TIRE_COMPOUNDS[car.tireCompound]) {
        rig.lastCompound = car.tireCompound;
        rig.ringMat.color.set(TIRE_COMPOUNDS[car.tireCompound].color);
      }

      // Open Rear Wing DRS Flap visibly when manual DRS/Boost is active!
      if (rig.rwDrs) {
        const targetDrsRot = car.drsActiveTimer > 0 ? 0.02 : -0.22;
        rig.rwDrs.rotation.x += (targetDrsRot - rig.rwDrs.rotation.x) * Math.min(1, dt * 16);
      }

      // Exhaust Boost Flame VFX (DRS Boost / Launch Control / Drift Boost / Slipstream / Blue Braking Backfire!)
      const hasDriftBoost = car.driftBoostTimer > 0;
      const hasSlipBoost = car.slipstreamBoostTimer > 0;
      const hasDrsBoost = (car.drsActiveTimer || 0) > 0;
      const hasLaunchBoost = (car.launchBoostTimer || 0) > 0;
      const hasBackfire = (car.backfireTimer || 0) > 0;
      if (hasDrsBoost || hasLaunchBoost || hasDriftBoost || hasSlipBoost) {
        rig.boostFlame.visible = true;
        const flicker = 0.85 + 0.35 * Math.sin(this.animTime * 52 + car.gridIndex);
        const boostScale =
          hasDriftBoost && car.driftBoostTier >= 3
            ? 1.78
            : hasDrsBoost || (hasDriftBoost && car.driftBoostTier >= 2)
            ? 1.48
            : hasLaunchBoost
            ? 1.32
            : hasDriftBoost
            ? 1.18
            : 0.95;
        rig.boostFlame.scale.set(boostScale * 0.95, boostScale * 0.95, boostScale * flicker);
        rig.boostFlameMat.color.setHex(
          hasDriftBoost && car.driftBoostTier >= 3
            ? 0xc084fc
            : hasDrsBoost
            ? 0x22d3ee
            : hasLaunchBoost
            ? 0x22e564
            : hasDriftBoost && car.driftBoostTier >= 2
            ? 0x38bdf8
            : hasDriftBoost
            ? 0xff9500
            : 0x7dd3fc
        );
        // Trail boost sparks/energy puffs
        if (car.isPlayer && Math.random() < (car.driftBoostTier >= 3 ? 0.85 : 0.65)) {
          const fwdX = Math.sin(rHeading);
          const fwdZ = Math.cos(rHeading);
          this.spawnParticle(
            rx - fwdX * 2.2 + (Math.random() - 0.5) * 0.5,
            ry + 0.45,
            rz - fwdZ * 2.2 + (Math.random() - 0.5) * 0.5,
            -fwdX * 8,
            0.8 + Math.random(),
            -fwdZ * 8,
            hasDriftBoost && car.driftBoostTier >= 3 ? 0xc084fc : hasDrsBoost ? 0x22d3ee : hasLaunchBoost ? 0x4ade80 : hasDriftBoost && car.driftBoostTier >= 2 ? 0x38bdf8 : hasDriftBoost ? 0xffb020 : 0xbae6fd,
            0.26,
            car.driftBoostTier >= 3 ? 0.95 : 0.78
          );
        }
      } else if (hasBackfire) {
        // Crisp blue downshift exhaust flame pop during hard corner braking!
        rig.boostFlame.visible = true;
        const popScale = 0.52 + 0.32 * Math.sin(this.animTime * 90);
        rig.boostFlame.scale.set(0.68, 0.68, popScale);
        rig.boostFlameMat.color.setHex(0x60a5fa);
      } else {
        rig.boostFlame.visible = false;
      }

      // Front steering (with authentic counter-steer during 4-wheel drifts!) + wheel spin + pit-stop wheel pull!
      for (const w of rig.wheels) {
        if (w.isFront) w.steerPivot.rotation.y = -rVisSteer;
        w.steerPivot.position.x = w.baseX + w.sideSign * rWheelPull * 0.62;
        w.spinGroup.rotation.x = car.wheelSpin;
      }

      // Rear LED: bright solid glow under braking, rapid blink in slipstream/boost/limp!
      const hardBraking = car.brakeInput > 0.2 && car.speed > 5;
      rig.tailLight.scale.set(hardBraking ? 1.55 : 1, hardBraking ? 1.45 : 1, 1);
      rig.tailLight.visible =
        hardBraking
          ? true
          : car.inSlipstream || car.inLimpMode || hasDriftBoost || hasSlipBoost
          ? Math.floor(this.animTime * 14) % 2 === 0
          : true;

      // Crisp launch tire smoke right as the car fires out of its F1 pit box!
      if (car.pitEvent === 'service_done') {
        const fwdX = Math.sin(rHeading);
        const fwdZ = Math.cos(rHeading);
        for (let k = 0; k < 6; k++) {
          this.spawnParticle(
            rx - fwdX * 1.4 + (Math.random() - 0.5) * 2.0,
            ry + 0.35,
            rz - fwdZ * 1.4 + (Math.random() - 0.5) * 2.0,
            -fwdX * (4 + Math.random() * 4),
            1.4 + Math.random() * 1.2,
            -fwdZ * (4 + Math.random() * 4),
            0xe2e8f0,
            0.48,
            1.25
          );
        }
      }

      // Skip offscreen skid marks & particles for distant AI cars (> 165u away from player!)
      const dxP = rx - playerRenderX;
      const dzP = rz - playerRenderZ;
      const nearCamera = car.isPlayer || (dxP * dxP + dzP * dzP < 27225);

      // Skid marks & drift smoke behind rear wheels — AND front wheels once 4-wheel slide engages!
      if (nearCamera && car.skidding && Math.abs(car.speed) > 10 && Math.random() < (car.isDrifting ? 0.92 : 0.72)) {
        const effHeading = rHeading + rDrift;
        const fwdX = Math.sin(effHeading);
        const fwdZ = Math.cos(effHeading);
        const rightX = -Math.cos(effHeading);
        const rightZ = Math.sin(effHeading);
        const rearX = rx - fwdX * 1.28;
        const rearZ = rz - fwdZ * 1.28;
        this.addSkidMark(rearX + rightX * 1.05, ry, rearZ + rightZ * 1.05, effHeading, rPitch);
        this.addSkidMark(rearX - rightX * 1.05, ry, rearZ - rightZ * 1.05, effHeading, rPitch);

        const frontSlide = car.frontSlideAmount || 0;
        if ((frontSlide > 0.24 || car.brakeLockup) && Math.abs(car.speed) > 12) {
          const frontX = rx + fwdX * 1.32;
          const frontZ = rz + fwdZ * 1.32;
          this.addSkidMark(frontX + rightX * 0.98, ry, frontZ + rightZ * 0.98, effHeading, rPitch);
          this.addSkidMark(frontX - rightX * 0.98, ry, frontZ - rightZ * 0.98, effHeading, rPitch);

          // Crisp front-tire scrub / brake-lockup smoke when braking too late ("Verbremser") or 4-wheel sliding!
          if ((car.brakeLockup && Math.random() < 0.72) || (frontSlide > 0.42 && Math.random() < frontSlide * 0.55)) {
            const outerSide = (car.driftSlipAngle || 0) < 0 ? -1 : 1; // outside front wheel bears peak load
            this.spawnParticle(
              frontX + rightX * (0.98 * outerSide) + (Math.random() - 0.5) * 0.35,
              ry + 0.30,
              frontZ + rightZ * (0.98 * outerSide) + (Math.random() - 0.5) * 0.35,
              -fwdX * 2.4 + (Math.random() - 0.5) * 2.0,
              1.15 + Math.random() * 0.95,
              -fwdZ * 2.4 + (Math.random() - 0.5) * 2.0,
              car.brakeLockup ? 0xf8fafc : 0xe2e8f0,
              car.brakeLockup ? 0.42 : 0.32,
              car.brakeLockup ? 1.05 : 0.78
            );
          }
        }

        if (car.isDrifting || car.slipAmount > 0.34 || car.tireHealth < 25) {
          // Charged drift sparks escalate Gold (Mini) -> Cyan (Super) -> Electric Purple (Ultra)!
          const smokeCol =
            car.isDrifting && car.driftCharge >= 1.85
              ? 0xc084fc
              : car.isDrifting && car.driftCharge >= 0.95
              ? 0x38bdf8
              : car.isDrifting && car.driftCharge >= 0.22
              ? 0xfbbf24
              : 0xe2e8f0;
          this.spawnParticle(
            rearX + (Math.random() - 0.5) * 1.8,
            ry + 0.38,
            rearZ + (Math.random() - 0.5) * 1.8,
            -fwdX * 3.5 + (Math.random() - 0.5) * 3,
            1.8 + Math.random() * 1.6,
            -fwdZ * 3.5 + (Math.random() - 0.5) * 3,
            smokeCol,
            0.46,
            car.isDrifting ? 1.35 : 1.0
          );
        }
      }

      // Offroad dust/sand/grass particles
      const isOffroad = car.surface === 'sand' || car.surface === 'grass' || car.surface === 'gravel';
      if (nearCamera && isOffroad && Math.abs(car.speed) > 6 && Math.random() < (car.surface === 'sand' ? 0.85 : 0.58)) {
        const fwdX = Math.sin(rHeading);
        const fwdZ = Math.cos(rHeading);
        const color =
          car.surface === 'sand'
            ? 0xe8be78
            : car.surface === 'gravel'
            ? 0xd2be96
            : 0x5ca13e;
        this.spawnParticle(
          rx - fwdX * 1.4 + (Math.random() - 0.5) * 1.8,
          ry + 0.38,
          rz - fwdZ * 1.4 + (Math.random() - 0.5) * 1.8,
          -fwdX * 4 + (Math.random() - 0.5) * 4,
          2.2 + Math.random() * 2.5,
          -fwdZ * 4 + (Math.random() - 0.5) * 4,
          color,
          car.surface === 'sand' ? 0.62 : 0.45,
          car.surface === 'sand' ? 1.45 : 1.0
        );
      }

      // Crisp emerald spark celebration burst when player nails a clean Apex-Hit!
      if (car.isPlayer && car.apexHitEvent) {
        const fwdX = Math.sin(rHeading);
        const fwdZ = Math.cos(rHeading);
        for (let ap = 0; ap < 5; ap++) {
          this.spawnParticle(
            rx - fwdX * 1.1 + (Math.random() - 0.5) * 1.4,
            ry + 0.36,
            rz - fwdZ * 1.1 + (Math.random() - 0.5) * 1.4,
            -fwdX * (6 + Math.random() * 5) + (Math.random() - 0.5) * 4,
            1.5 + Math.random() * 1.8,
            -fwdZ * (6 + Math.random() * 5) + (Math.random() - 0.5) * 4,
            ap % 2 === 0 ? 0x22e564 : 0x86efac,
            0.30,
            0.55
          );
        }
      }

      // Underbody titanium floor sparks on high-speed kerbs!
      if (nearCamera && car.kerbSparks && Math.random() < 0.72) {
        const fwdX = Math.sin(rHeading);
        const fwdZ = Math.cos(rHeading);
        for (let sp = 0; sp < 2; sp++) {
          this.spawnParticle(
            rx - fwdX * 0.8 + (Math.random() - 0.5) * 1.1,
            ry + 0.22,
            rz - fwdZ * 0.8 + (Math.random() - 0.5) * 1.1,
            -fwdX * (10 + Math.random() * 6) + (Math.random() - 0.5) * 5,
            1.6 + Math.random() * 2.2,
            -fwdZ * (10 + Math.random() * 6) + (Math.random() - 0.5) * 5,
            sp === 0 ? 0xffb703 : 0xfff3b0,
            0.22,
            0.42
          );
        }
      }

      // Subtle engine/aero damage smoke puffs when light damage > 25%!
      if (nearCamera && (car.damage || 0) > 0.25 && car.pitState === 'none' && Math.random() < car.damage * 0.48) {
        const fwdX = Math.sin(rHeading);
        const fwdZ = Math.cos(rHeading);
        this.spawnParticle(
          rx - fwdX * 1.2 + (Math.random() - 0.5) * 0.5,
          ry + 0.72,
          rz - fwdZ * 1.2 + (Math.random() - 0.5) * 0.5,
          -fwdX * 2.5 + (Math.random() - 0.5) * 1.8,
          2.6 + Math.random() * 1.4,
          -fwdZ * 2.5 + (Math.random() - 0.5) * 1.8,
          car.damage > 0.65 ? 0x475569 : 0x94a3b8,
          0.52,
          0.95
        );
      }

      // Realistic wet-weather tire spray rooster-tail mist!
      if (nearCamera && wetness > 0.25 && !isOffroad && Math.abs(car.speed) > 14 && car.pitState === 'none' && Math.random() < wetness * 0.65) {
        const fwdX = Math.sin(rHeading);
        const fwdZ = Math.cos(rHeading);
        this.spawnParticle(
          rx - fwdX * 1.7 + (Math.random() - 0.5) * 1.7,
          ry + 0.42,
          rz - fwdZ * 1.7 + (Math.random() - 0.5) * 1.7,
          -fwdX * 5 + (Math.random() - 0.5) * 2.5,
          1.6 + Math.random() * 1.5,
          -fwdZ * 5 + (Math.random() - 0.5) * 2.5,
          0xdbeafe,
          0.36,
          1.15
        );
      }

      // Impact sparks (only on genuine hard hits!)
      if (car.wallImpact > 0.25 || car.carImpact > 0.25) {
        for (let s = 0; s < 4; s++) {
          this.spawnParticle(
            rx + (Math.random() - 0.5) * 1.5,
            ry + 0.65,
            rz + (Math.random() - 0.5) * 1.5,
            (Math.random() - 0.5) * 14,
            3.5 + Math.random() * 4,
            (Math.random() - 0.5) * 14,
            0xffd43b,
            0.28,
            0.65
          );
        }
      }

      // Render 3D F1 Recovery Tow Truck + Flashing Amber Beacons + Tow Bar when out of fuel!
      const showTruck = car.towState === 'arriving' || car.towState === 'towing' || car.towState === 'pit_towing';
      if (showTruck) {
        const towRig = this._getOrCreateTowRig(car.id);
        towRig.root.visible = true;

        const tx = car.prevTowX + (car.towX - car.prevTowX) * tAlpha;
        const ty = car.prevTowY + (car.towY - car.prevTowY) * tAlpha;
        const tz = car.prevTowZ + (car.towZ - car.prevTowZ) * tAlpha;
        let dTowH = car.towHeading - car.prevTowHeading;
        while (dTowH > Math.PI) dTowH -= Math.PI * 2;
        while (dTowH < -Math.PI) dTowH += Math.PI * 2;
        const rTowH = car.prevTowHeading + dTowH * tAlpha;

        towRig.root.position.set(tx, ty + 0.03, tz);
        towRig.root.rotation.y = rTowH;

        // Alternating flashing amber warning beacons!
        const flashPhase = Math.floor(this.animTime * 9) % 2 === 0;
        towRig.beaconLMat.color.setHex(flashPhase ? 0xffbe0b : 0x5c3a00);
        towRig.beaconRMat.color.setHex(flashPhase ? 0x5c3a00 : 0xffbe0b);

        // Dynamic tow bar spanning from truck rear hitch to F1 car front nose
        const hooked = car.towState === 'towing' || car.towState === 'pit_towing';
        if (hooked) {
          const hitchX = tx - Math.sin(rTowH) * 2.15;
          const hitchY = ty + 0.88;
          const hitchZ = tz - Math.cos(rTowH) * 2.15;
          const noseX = rx + Math.sin(rHeading) * 2.1;
          const noseY = ry + 0.42;
          const noseZ = rz + Math.cos(rHeading) * 2.1;
          const dx = hitchX - noseX;
          const dy = hitchY - noseY;
          const dz = hitchZ - noseZ;
          const len = Math.hypot(dx, dy, dz);
          towRig.towBar.visible = len > 0.2;
          towRig.towBar.position.set((hitchX + noseX) * 0.5, (hitchY + noseY) * 0.5, (hitchZ + noseZ) * 0.5);
          towRig.towBar.scale.set(1, 1, len);
          towRig.towBar.lookAt(hitchX, hitchY, hitchZ);
        } else {
          towRig.towBar.visible = false;
        }
      } else if (this.towMeshes.has(car.id)) {
        const towRig = this.towMeshes.get(car.id);
        towRig.root.visible = false;
        towRig.towBar.visible = false;
      }
    }

    // Update 6 Fine Animated Aerodynamic Slipstream Air Lines streaming past the player car!
    if (playerCar && playerCar.inSlipstream && playerCar.slipstreamTargetId) {
      const targetPos = renderPosById.get(playerCar.slipstreamTargetId);
      const pPos = renderPosById.get(playerCar.id);
      if (targetPos && pPos) {
        const dx = targetPos.x - pPos.x;
        const dy = targetPos.y - pPos.y;
        const dz = targetPos.z - pPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 3.5) {
          this.slipstreamGroup.visible = true;
          const ang = Math.atan2(dx, dz);
          const dirX = dx / dist;
          const dirZ = dz / dist;
          const rightX = -dirZ;
          const rightZ = dirX;
          const span = Math.max(2.2, dist - 2.6);
          const charge = Math.max(0.25, playerCar.slipstreamCharge || 0);
          this.slipstreamMat.opacity = (0.34 + 0.36 * charge);

          for (let i = 0; i < this.slipStreams.length; i++) {
            const st = this.slipStreams[i];
            const flow = (this.animTime * 2.85 + st.phase) % 1;
            const along = (1 - flow) * span + 1.2;
            const segLen = Math.max(1.4, span * st.lenFrac);
            const sx = pPos.x + dirX * along + rightX * st.lat;
            const sz = pPos.z + dirZ * along + rightZ * st.lat;
            const sy = pPos.y + dy * (along / Math.max(1, dist)) + st.y;
            st.mesh.position.set(sx, sy, sz);
            st.mesh.rotation.set(0, ang, 0);
            st.mesh.scale.set(1, 1, segLen);
          }
        } else {
          this.slipstreamGroup.visible = false;
        }
      } else {
        this.slipstreamGroup.visible = false;
      }
    } else {
      this.slipstreamGroup.visible = false;
    }

    // Update Dynamic Speed-Adaptive Racing Line (Green / Yellow / Red)
    this._updateRacingLineColors(playerCar, track, extras.showRacingLine !== false, wetness);

    // Upload batched skid-mark GPU matrix buffer AT MOST ONCE per frame!
    if (this._skidsDirty) {
      this.skidMesh.instanceMatrix.needsUpdate = true;
      this._skidsDirty = false;
    }

    // Distance-cull & sleep all 8 F1 Pit Crews when player camera is far from the pit straight & nobody is pitting!
    const pitC = track && track.pitCenterPoint;
    const pitDx = pitC ? (playerRenderX - pitC.x) : 0;
    const pitDz = pitC ? (playerRenderZ - pitC.z) : 0;
    const nearPitLane = !pitC || (pitDx * pitDx + pitDz * pitDz < 145 * 145);
    let anyCarPitting = false;
    for (let ci = 0; ci < cars.length; ci++) {
      if (cars[ci].pitState !== 'none') { anyCarPitting = true; break; }
    }
    const showPitCrews = nearPitLane || anyCarPitting;

    // Animate all 8 Realistic 12-Mechanic Formula 1 Pit Crews (uses merged 4-call Idle LOD when box is idle!)
    for (let ri = 0; ri < this.pitCrewRigs.length; ri++) {
      const crew = this.pitCrewRigs[ri];
      if (crew.group) crew.group.visible = showPitCrews;
      if (!showPitCrews) continue;

      const car = carById.get(crew.driverId);
      const isEntering = car && car.pitState === 'entering' && Math.abs(car.pitS - crew.box.pitS) < 18;
      const isServicing = car && car.pitState === 'servicing';
      const isExiting = car && car.pitState === 'exiting' && Math.abs(car.pitS - crew.box.pitS) < 16;
      const isActive = Boolean(isEntering || isServicing || isExiting);
      const useAnimatedCrew = isActive || crew.engage >= 0.005;
      if (crew.activeGroup && crew.idleGroup) {
        crew.activeGroup.visible = useAnimatedCrew;
        crew.idleGroup.visible = !useAnimatedCrew;
      }
      if (!useAnimatedCrew && crew.settledIdle) continue;
      crew.settledIdle = !useAnimatedCrew;

      const targetEngage = isServicing ? 1 : isEntering ? 0.62 : 0;
      crew.engage += (targetEngage - crew.engage) * Math.min(1, dt * 9.5);

      const prog = isServicing ? Math.min(1, car.pitTimer / (car.pitDuration || PHYSICS.pitStopDuration)) : 0;
      const gunning = isServicing && ((prog >= 0.14 && prog <= 0.32) || (prog >= 0.62 && prog <= 0.78));
      const tireSwap = isServicing && prog >= 0.22 && prog <= 0.68;
      const jackDown = isServicing && prog >= 0.08 && prog <= 0.81;
      const clearFrontForGo = isExiting || (isServicing && prog >= 0.82);

      // Overhead F1 Pit Gantry Traffic Light (RED while servicing -> AMBER at 76% -> BRIGHT GREEN at 86%!)
      if (crew.gantryRedMat) {
        if (isExiting || (isServicing && prog >= 0.86)) {
          crew.gantryRedMat.color.setHex(0x3f1212);
          crew.gantryAmberMat.color.setHex(0x4a3408);
          crew.gantryGreenMat.color.setHex(0x22e564);
          crew.gantryTopGlowMat.color.setHex(0x22e564);
        } else if (isServicing && prog >= 0.76) {
          crew.gantryRedMat.color.setHex(0x3f1212);
          crew.gantryAmberMat.color.setHex(0xfacc15);
          crew.gantryGreenMat.color.setHex(0x0b3a1b);
          crew.gantryTopGlowMat.color.setHex(0xfacc15);
        } else if (isServicing || isEntering) {
          crew.gantryRedMat.color.setHex(0xff2d20);
          crew.gantryAmberMat.color.setHex(0x4a3408);
          crew.gantryGreenMat.color.setHex(0x0b3a1b);
          crew.gantryTopGlowMat.color.setHex(0xff2d20);
        } else {
          crew.gantryRedMat.color.setHex(0x3f1212);
          crew.gantryAmberMat.color.setHex(0x4a3408);
          crew.gantryGreenMat.color.setHex(0x0b3a1b);
          crew.gantryTopGlowMat.color.setHex(0x334155);
        }
      }

      // Dynamic Overhead Refueling Hose connecting to car sidepod during servicing!
      if (crew.fuelHosePivot) {
        const fuelConnected = isServicing && prog >= 0.14 && prog <= 0.80;
        const targetHoseZ = fuelConnected ? 0.82 : 0.06;
        crew.fuelHosePivot.rotation.z += (targetHoseZ - crew.fuelHosePivot.rotation.z) * Math.min(1, dt * 11);
      }

      for (let i = 0; i < crew.mechanics.length; i++) {
        const m = crew.mechanics[i];
        let e = crew.engage;

        // Front jack sprints clear out of the car's launch lane right at drop/green!
        if (m.role === 'front_jack') {
          if (clearFrontForGo) {
            e = 0;
          } else if (isEntering) {
            e = 0.88; // Steps into position as nose arrives
          }
        }
        // Tire carriers lunge inward specifically during the wheel swap window!
        if (m.role === 'tire') {
          e = tireSwap ? 1.0 : isServicing ? 0.58 : isEntering ? 0.45 : 0;
        }

        let mx = m.idleX + (m.workX - m.idleX) * e;
        let mz = m.idleZ + (m.workZ - m.idleZ) * e;

        // Subtle realistic wheel-gun recoil & mechanic crouch!
        let crouchY = 0;
        if (m.role === 'gunner') {
          crouchY = isServicing ? -0.22 : isEntering ? -0.10 : 0;
          if (gunning) {
            mx += Math.sin(this.animTime * 48 + i * 1.7) * 0.08;
          }
          m.mesh.rotation.y = m.sideSign > 0 ? -Math.PI / 2 : Math.PI / 2;
        } else if (m.role === 'tire') {
          crouchY = tireSwap ? -0.16 : 0;
          m.mesh.rotation.y = m.sideSign > 0 ? -Math.PI / 2 : Math.PI / 2;
          if (m.carriedTire) {
            // Visually hold tire tight while waiting, swing forward during mount!
            m.carriedTire.position.z = tireSwap ? 0.56 : 0.40;
            m.carriedTire.visible = !(isServicing && prog > 0.68); // Mounted on car after 68%!
          }
        } else if (m.role === 'front_jack') {
          m.mesh.rotation.y = Math.PI;
          if (m.jackHandle) {
            const targetLever = jackDown ? 0.58 : 0.0;
            m.jackHandle.rotation.x += (targetLever - m.jackHandle.rotation.x) * Math.min(1, dt * 14);
          }
        } else if (m.role === 'rear_jack') {
          m.mesh.rotation.y = 0;
          if (m.jackHandle) {
            const targetLever = jackDown ? 0.58 : 0.0;
            m.jackHandle.rotation.x += (targetLever - m.jackHandle.rotation.x) * Math.min(1, dt * 14);
          }
        } else {
          m.mesh.rotation.y = m.sideSign > 0 ? -Math.PI / 2 : Math.PI / 2;
        }

        m.mesh.position.set(mx, 0, mz);
        m.body.position.y = crouchY;
      }

      // Focused compressed-air bursts right at the 4 wheel hubs during Unbolt & Bolt-On!
      if (gunning && Math.random() < 0.52) {
        const corners = [[1.25, 1.32], [1.25, -1.28], [-1.25, 1.32], [-1.25, -1.28]];
        const [cx, cz] = corners[Math.floor(Math.random() * 4)];
        const wx = crew.box.boxX + cz; // local +Z = +X world
        const wz = crew.box.boxZ - cx; // local +X = -Z world
        this.spawnParticle(
          wx + (Math.random() - 0.5) * 0.3,
          0.45,
          wz + (Math.random() - 0.5) * 0.3,
          (Math.random() - 0.5) * 2.4,
          1.9 + Math.random() * 1.1,
          -cx * 1.6,
          0xf8fafc,
          0.32,
          0.85
        );
      }
    }

    this.updateParticles(dt);

    // Update Ghost-Car pose (Time Trial)
    if (extras.ghostPose !== undefined) {
      this.updateGhostCar(extras.ghostPose);
    }

    // Update bobbing Golden Rival Marker above the Rival AI car!
    if (this.rivalMarker) {
      const rPos = rivalDriverId ? renderPosById.get(rivalDriverId) : null;
      const rCar = rivalDriverId ? carById.get(rivalDriverId) : null;
      if (rPos && rCar && !rCar.finished) {
        this.rivalMarker.visible = true;
        this.rivalMarker.position.set(rPos.x, rPos.y + 2.65 + Math.sin(this.animTime * 5.8) * 0.32, rPos.z);
        this.rivalMarker.rotation.y = this.animTime * 2.4;
      } else {
        this.rivalMarker.visible = false;
      }
    }

    // Dynamic Weather lighting, shiny wet asphalt & pooled 3D rain streaks!
    this._updateWeatherVisuals(weather, dt);

    // Smooth 3D World-Space Follow Camera tracking the interpolated player car elevation & boost rush!
    if (playerCar) {
      const isCompactPhone = Math.min(window.innerWidth, window.innerHeight) <= 500;
      const followAlpha = 1 - Math.exp(-7.5 * dt);
      const aheadAlpha = 1 - Math.exp(-3.8 * dt);

      const distScale = this.cameraDistanceScale || 1.0;
      const aheadScale = (isCompactPhone ? 0.82 : 1.0) * Math.max(0.55, Math.min(1.25, distScale));
      const desiredAheadX = Math.max(-18, Math.min(18, playerCar.vx * 0.36)) * aheadScale;
      const desiredAheadZ = Math.max(-14, Math.min(14, playerCar.vz * 0.32)) * aheadScale;
      this.camLookAhead.x += (desiredAheadX - this.camLookAhead.x) * aheadAlpha;
      this.camLookAhead.z += (desiredAheadZ - this.camLookAhead.z) * aheadAlpha;

      const targetX = playerRenderX + this.camLookAhead.x;
      const targetZ = playerRenderZ + this.camLookAhead.z;
      this.camTarget.x += (targetX - this.camTarget.x) * followAlpha;
      this.camTarget.y += (playerRenderY - this.camTarget.y) * followAlpha;
      this.camTarget.z += (targetZ - this.camTarget.z) * followAlpha;

      // Smooth continuous pit-lane camera zoom (glides gracefully into your team box & gently back out on exit!)
      const speedRatio = Math.min(1, Math.abs(playerCar.speed) / PHYSICS.maxSpeed);
      const inPit = playerCar.pitState !== 'none';
      const isMountain = !!(track && track.isMountainPass);
      const altNorm = Math.max(0, Math.min(1, (playerRenderY - 12) / 30));
      const summitVistaZoom = isMountain && !inPit ? altNorm * (isCompactPhone ? 6.5 : 8.5) : 0;

      const pitCloseTarget = isCompactPhone ? -12 : -18;
      let targetZoom = speedRatio * (isCompactPhone ? 7.5 : 10.0) + summitVistaZoom;
      if (playerCar.pitState === 'servicing') {
        targetZoom = pitCloseTarget;
      } else if (playerCar.pitState === 'entering') {
        const pBox = track.pitBoxes[playerCar.pitSlot] || track.pitBoxes[0];
        const approach = Math.max(0, Math.min(1, 1 - Math.max(0, pBox.pitS - playerCar.pitS) / Math.max(40, pBox.pitS)));
        const sApp = approach * approach * (3 - 2 * approach);
        targetZoom = pitCloseTarget * (0.28 + 0.72 * sApp);
      } else if (playerCar.pitState === 'exiting') {
        const pBox = track.pitBoxes[playerCar.pitSlot] || track.pitBoxes[0];
        const remSpan = Math.max(30, track.pitLength - pBox.pitS);
        const exitProg = Math.max(0, Math.min(1, (playerCar.pitS - pBox.pitS) / remSpan));
        const sExit = exitProg * exitProg * (3 - 2 * exitProg);
        targetZoom = pitCloseTarget * (1 - sExit) + (speedRatio * (isCompactPhone ? 7.5 : 10.0)) * sExit;
      }
      const zoomRate = inPit ? 2.6 : 3.2;
      this.camZoomExtra += (targetZoom - this.camZoomExtra) * (1 - Math.exp(-zoomRate * dt));

      // Smooth Dynamic Gimbal Camera Swing (horizontal arc swing + uphill/downhill elevation angle tilt!)
      let targetSwingYaw = 0;
      let targetAngleShift = 0;
      let targetVistaZ = 0;
      if (!inPit) {
        const absSpd = Math.abs(playerCar.speed);
        const moveFactor = Math.min(1, absSpd / 20);
        const vxNorm = playerCar.vx / Math.max(14, absSpd);
        const maxYaw = isMountain ? 0.25 : 0.13; // ±14.3° silky mountain swing, ±7.5° subtle flow on flat tracks
        targetSwingYaw = Math.max(-maxYaw, Math.min(maxYaw, (-vxNorm * 0.85 - (playerCar.steerAngle || 0) * 0.35) * maxYaw * moveFactor));

        const sSample = track && track.samples && track.samples[playerCar.trackIndex];
        const slope = sSample ? (sSample.slope || 0) : 0;
        const fwdX = Math.sin(playerCar.heading);
        const fwdZ = Math.cos(playerCar.heading);
        const slopeAlong = sSample ? slope * (fwdX * sSample.tx + fwdZ * sSample.tz) : 0;
        // Climbing uphill -> slightly lower heroic pitch; descending / high summit -> steeper panoramic vista over cars below!
        const slopeShift = Math.max(-0.11, Math.min(0.12, slopeAlong * 0.85));
        targetAngleShift = slopeShift - (isMountain ? altNorm * 0.055 : 0);
        targetVistaZ = isMountain ? -altNorm * 8.5 : 0;
      }
      const swingAlpha = 1 - Math.exp(-1.75 * dt);
      const tiltAlpha = 1 - Math.exp(-1.95 * dt);
      this.camSwingYaw += (targetSwingYaw - this.camSwingYaw) * swingAlpha;
      this.camAngleShift += (targetAngleShift - this.camAngleShift) * tiltAlpha;
      this.camVistaZ += (targetVistaZ - this.camVistaZ) * tiltAlpha;

      // Gently reduce look-ahead in pit lane so camera centers peacefully on car & pit crew
      if (inPit) {
        this.camLookAhead.x *= Math.exp(-3.2 * dt);
        this.camLookAhead.z *= Math.exp(-3.2 * dt);
      }

      // Subtle dynamic FOV rush when Drift Boost, DRS, Launch or Slipstream Slingshot fires!
      const boostActive =
        playerCar.driftBoostTimer > 0 ||
        playerCar.slipstreamBoostTimer > 0 ||
        (playerCar.drsActiveTimer || 0) > 0 ||
        (playerCar.launchBoostTimer || 0) > 0;
      const targetFovExtra =
        playerCar.driftBoostTimer > 0 && playerCar.driftBoostTier >= 3
          ? 6.2
          : (playerCar.driftBoostTimer > 0 && playerCar.driftBoostTier >= 2) || (playerCar.drsActiveTimer || 0) > 0
          ? 4.6
          : boostActive
          ? 3.2
          : 0;
      this.camFovExtra += (targetFovExtra - this.camFovExtra) * (1 - Math.exp(-5.0 * dt));
      const desiredFov = 44 + this.camFovExtra;
      if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
        this.camera.fov = desiredFov;
        this.camera.updateProjectionMatrix();
      }

      const impact = Math.max(playerCar.wallImpact, playerCar.carImpact * 0.7);
      if (impact > 0.38) {
        this.camShake = Math.max(this.camShake, (impact - 0.3) * 0.65);
      }
      this.camShake *= Math.exp(-14 * dt);

      this._applyCameraTransform();
    }
  }

  _updateWeatherVisuals(weather, dt) {
    if (!this._baseEnvColors || this.garageActive) return;
    const w = Math.max(0, Math.min(1, weather?.wetness || 0));
    const cloud = Math.max(w, weather?.state === 'warning' ? 0.38 : 0);

    // Update sky/fog/asphalt materials ONLY when weather changes (avoids 60Hz material state churn on dry races!)
    if (Math.abs(w - this._lastWetVisual) > 0.004 || Math.abs(cloud - this._lastCloudVisual) > 0.004) {
      this._lastWetVisual = w;
      this._lastCloudVisual = cloud;
      const stormSky = this._baseEnvColors.isNight ? 0x060b18 : 0x3b4d63;
      const stormFog = this._baseEnvColors.isNight ? 0x0a1326 : 0x4b6078;
      this._tempColor.setHex(stormSky);
      if (this.scene.background && this.scene.background.isColor) {
        this.scene.background.copy(this._baseEnvColors.sky).lerp(this._tempColor, cloud * 0.72);
      }
      if (this.scene.fog) {
        this._tempColor.setHex(stormFog);
        this.scene.fog.color.copy(this._baseEnvColors.fog).lerp(this._tempColor, cloud * 0.75);
      }
      this.hemiLight.intensity = this._baseEnvColors.hemiInt * (1 - cloud * 0.24);
      this.dirLight.intensity = this._baseEnvColors.dirInt * (1 - cloud * 0.38);

      // Slick reflective wet-asphalt sheen!
      for (let i = 0; i < this.roadAsphaltMats.length; i++) {
        const mat = this.roadAsphaltMats[i];
        mat.shininess = 10 + w * 86;
        mat.specular.setRGB(0.06 + w * 0.42, 0.09 + w * 0.54, 0.16 + w * 0.72);
        const shade = 1 - w * 0.22;
        mat.color.setRGB(shade, shade, shade + w * 0.05);
      }
    }

    // Recycled 3D Rain streaks around the camera target (zero GC allocations -> 60 FPS on iPhone!)
    if (this.rainMesh) {
      const isRaining = weather && (weather.state === 'rain' || (weather.state === 'drying' && w > 0.35));
      this.rainMesh.visible = !!isRaining;
      if (isRaining) {
        this.rainMesh.material.opacity = Math.min(0.55, 0.20 + w * 0.38);
        const cx = this.camTarget.x;
        const cy = this.camTarget.y;
        const cz = this.camTarget.z;
        for (let i = 0; i < this.rainDrops.length; i++) {
          const d = this.rainDrops[i];
          d.y -= d.spd * dt;
          if (d.y < -2) {
            d.y = 66 + Math.random() * 8;
            d.ox = (Math.random() - 0.5) * 135;
            d.oz = (Math.random() - 0.5) * 95;
          }
          this._dummy.position.set(cx + d.ox, cy + d.y, cz + d.oz);
          this._dummy.rotation.set(0.12, 0, 0.06);
          this._dummy.scale.set(1, 1, 1);
          this._dummy.updateMatrix();
          this.rainMesh.setMatrixAt(i, this._dummy.matrix);
        }
        this.rainMesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  setCameraDistanceScale(scale) {
    const s = Number.isFinite(scale) ? Math.max(0.55, Math.min(1.35, scale)) : 1.0;
    this.cameraDistanceScale = s;
    if (!this.garageActive && !this.flyoverActive) {
      this._applyCameraTransform();
    }
  }

  _applyCameraTransform() {
    // Dynamic smoothly-swinging Gimbal Camera (~58° base angle, user-adjustable close/far distance!)
    const isCompactPhone = Math.min(window.innerWidth, window.innerHeight) <= 500;
    const distScale = this.cameraDistanceScale || 1.0;
    const baseHeight = (isCompactPhone ? 44 : 60) * distScale;
    const height = Math.max(18, baseHeight + this.camZoomExtra * distScale);
    const angleRatio = Math.max(0.48, Math.min(0.76, 0.6176 + (this.camAngleShift || 0)));
    const horizDist = height * angleRatio;
    const swing = this.camSwingYaw || 0;
    const offX = Math.sin(swing) * horizDist;
    const offZ = Math.cos(swing) * horizDist;
    const shakeX = this.camShake > 0.01 ? Math.sin(this.animTime * 46) * this.camShake : 0;
    const shakeZ = this.camShake > 0.01 ? Math.cos(this.animTime * 39) * this.camShake * 0.6 : 0;
    const vistaZ = this.camVistaZ || 0;

    this.camera.position.set(
      this.camTarget.x + offX + shakeX,
      this.camTarget.y + height,
      this.camTarget.z + offZ + shakeZ
    );
    this.camera.lookAt(this.camTarget.x, this.camTarget.y, this.camTarget.z + vistaZ);
  }

  renderMenuBackdrop(track, dt) {
    if (this.racingLineMesh) this.racingLineMesh.visible = false;
    this.animTime += dt;
    if (this.ferrisWheel) {
      this.ferrisWheel.rotation.z = this.animTime * 0.22;
    }
    const cx = (track.bounds.minX + track.bounds.maxX) * 0.5;
    const cz = (track.bounds.minZ + track.bounds.maxZ) * 0.5;
    const span = Math.max(440, track.bounds.width * 0.72, track.bounds.height * 0.95);
    const camH = Math.max(168, span * 0.42);
    const camZ = Math.max(118, span * 0.30);
    const angle = this.animTime * 0.10;
    this.camera.position.set(cx + Math.sin(angle) * 58, camH, cz + camZ + Math.cos(angle) * 26);
    this.camera.lookAt(cx, 0, cz);
    this.render();
  }

  // ==================== CINEMATIC 3D TRACK CAMERA FLYOVER ====================
  enterFlyoverMode(options = {}) {
    const showCars = Boolean(options.showCars);
    if (this.racingLineMesh) this.racingLineMesh.visible = false;
    this.flyoverActive = true;
    this._flyInitialized = false;
    if (this.trackGroup) this.trackGroup.visible = true;
    this.carGroup.visible = showCars;
    this.skidMesh.visible = showCars;
    this.particleMesh.visible = showCars;
    this.slipstreamGroup.visible = false;
    if (this.rainMesh) this.rainMesh.visible = false;
    if (this.rivalMarker) this.rivalMarker.visible = false;
    if (this.playerPitBeacon) this.playerPitBeacon.visible = false;
    if (this.scene.fog && !this._savedFlyFog) {
      this._savedFlyFog = { near: this.scene.fog.near, far: this.scene.fog.far };
      this.scene.fog.near = 520;
      this.scene.fog.far = 1620;
    }
    this.camera.far = 1750;
    this.camera.updateProjectionMatrix();
  }

  /**
   * Builds 3 Mario-Kart-style WIDE, FAR-AWAY scenic hero shots showcasing ONLY the best-looking
   * signature sections & landmarks of this specific circuit (plus the Starting Grid finale!).
   */
  prepareRaceIntroShots(track, playerCar) {
    this._introShots = [];
    if (!track || !track.samples || track.samples.length === 0) return 8.6;

    const samples = track.samples;
    const n = samples.length;
    const isGarage = track.theme === 'garage';

    const makeSafeCamPos = (x, y, z, minAboveRoad, roadY) => {
      const gY = isGarage ? -1.6 : getTerrainHeight(track, x, z);
      const safeY = Math.max(y, roadY + minAboveRoad, gY + 26);
      return new THREE.Vector3(x, safeY, z);
    };

    // Helper: pick highest-drama scenic sample on the track (elevation, hairpins, tunnels, branches!)
    const scoreSample = (idx) => {
      const s = samples[idx];
      if (s.u < 0.11 || s.u > 0.89) return -999; // reserve start straight for Shot 3!
      let sc = (s.y || 0) * 2.1 + Math.abs(s.slope || 0) * 48 + Math.abs(s.smoothCurvature ?? s.curvature ?? 0) * 720;
      if (track.tunnelRange && s.u >= track.tunnelRange[0] && s.u <= track.tunnelRange[1]) sc += 32;
      if (track.branches && track.branches.length > 0) {
        for (const br of track.branches) {
          if (Math.abs(s.u - br.startU) < 0.05 || Math.abs(s.u - br.endU) < 0.05) sc += 26;
        }
      }
      return sc;
    };

    let bestA = Math.floor(n * 0.35);
    let bestScoreA = -Infinity;
    for (let i = 0; i < n; i += 4) {
      const sc = scoreSample(i);
      if (sc > bestScoreA) {
        bestScoreA = sc;
        bestA = i;
      }
    }
    const pA = samples[bestA];

    let bestB = Math.floor(n * 0.66);
    let bestScoreB = -Infinity;
    for (let i = 0; i < n; i += 4) {
      const s = samples[i];
      if (Math.hypot(s.x - pA.x, s.z - pA.z) < 165) continue;
      const sc = scoreSample(i);
      if (sc > bestScoreB) {
        bestScoreB = sc;
        bestB = i;
      }
    }
    const pB = samples[bestB];

    // Hand-curated signature showpiece centers for flagship circuits (fall back to auto-scored peaks!)
    const heroCatalog = {
      stelvio: [
        { label: 'SCHLUCHTBRÜCKE & ZWEI GIPFEL', look: [0, 44, -62], dist: 145, h: 74, az0: 0.45, az1: -0.35 },
        { label: 'ALPEN-SERPENTINEN & TUNNEL', look: [-150, 18, 25], dist: 135, h: 68, az0: -0.55, az1: 0.25 }
      ],
      volcano_caldera: [
        { label: 'GLÜHENDE MAGMA-KALDERA', look: [-85, 10, -175], dist: 165, h: 86, az0: 0.55, az1: -0.40 },
        { label: 'KRATERRAND & OBSIDIAN-ESSES', look: [265, 26, -75], dist: 150, h: 78, az0: 0.15, az1: -0.60 }
      ],
      arctic_glacier: [
        { label: 'POLARLICHT & EISTUNNEL', look: [-90, 28, -265], dist: 165, h: 66, az0: 0.48, az1: -0.42 },
        { label: '200° GLETSCHER-DRIFT-BOWL', look: [335, 14, 75], dist: 150, h: 76, az0: -0.20, az1: 0.55 }
      ],
      hyper_speedway: [
        { label: 'NACHT-STADION & INFIELD', look: [35, 6, -95], dist: 175, h: 92, az0: -0.52, az1: 0.45 },
        { label: 'HIGH-SPEED STEILKURVE', look: [380, 14, 45], dist: 155, h: 78, az0: -0.15, az1: 0.55 }
      ],
      mt_fuji_touge: [
        { label: 'FUJI-GIPFELKAMM & KIRSCHBLÜTEN', look: [45, 34, -230], dist: 160, h: 82, az0: 0.50, az1: -0.45 },
        { label: 'TOUGE-SERPENTINEN', look: [-310, 14, 10], dist: 145, h: 74, az0: -0.55, az1: 0.25 }
      ],
      dubai_skybridge: [
        { label: 'SKYLINE-VIADUKT & NEON-TUNNEL', look: [30, 18, -210], dist: 160, h: 80, az0: 0.48, az1: -0.42 },
        { label: 'MARINA-HAFEN & SCHIKANEN', look: [285, 14, 75], dist: 145, h: 74, az0: -0.15, az1: 0.55 }
      ],
      grand_canyon_mega: [
        { label: 'OASEN-SCHLUCHT & MESA-GRAT', look: [-75, 8, -175], dist: 168, h: 86, az0: 0.52, az1: -0.42 },
        { label: 'RED-ROCK-PLATEAU', look: [320, 26, -30], dist: 152, h: 78, az0: 0.15, az1: -0.55 }
      ],
      monaco: [
        { label: 'CASINO-BERG & FAIRMONT-KEHRE', look: [pA.x, pA.y, pA.z], dist: 132, h: 72, az0: 0.48, az1: -0.38 },
        { label: 'MONACO-TUNNEL & HAFEN', look: [pB.x, pB.y, pB.z], dist: 136, h: 70, az0: -0.42, az1: 0.36 }
      ],
      spa: [
        { label: 'EAU ROUGE & RAIDILLON', look: [pA.x, pA.y, pA.z], dist: 148, h: 76, az0: 0.45, az1: -0.40 },
        { label: 'ARDENNEN-PANORAMA', look: [pB.x, pB.y, pB.z], dist: 148, h: 76, az0: -0.45, az1: 0.38 }
      ],
      tokyo_garage: [
        { label: 'NEON-SPIRALRAMPE & PARKHAUS', look: [pA.x, pA.y, pA.z], dist: 118, h: 66, az0: 0.55, az1: -0.45 },
        { label: 'OBERDECK-DRIFTKURVEN', look: [pB.x, pB.y, pB.z], dist: 118, h: 64, az0: -0.45, az1: 0.45 }
      ]
    };

    const spec = heroCatalog[track.id] || [
      { label: 'SCHLÜSSEL-KURVEN & PANORAMA', look: [pA.x, pA.y || 0, pA.z], dist: 140, h: 76, az0: 0.50, az1: -0.40 },
      { label: 'HIGHLIGHT-SEKTOR', look: [pB.x, pB.y || 0, pB.z], dist: 138, h: 74, az0: -0.45, az1: 0.40 }
    ];

    // Build Shots 1 & 2: Wide, far-away Mario-Kart sweeping crane pans over the two best sections!
    for (let i = 0; i < 2; i++) {
      const h = spec[i];
      const lx = h.look[0];
      const ly = h.look[1] || 0;
      const lz = h.look[2];
      // Orbit smoothly along the southern hemisphere (az around 0 -> camera south looking north over landmarks!)
      const p0x = lx + Math.sin(h.az0) * h.dist;
      const p0z = lz + Math.cos(h.az0) * h.dist;
      const p1x = lx + Math.sin(h.az1) * h.dist;
      const p1z = lz + Math.cos(h.az1) * h.dist;
      const startPos = makeSafeCamPos(p0x, ly + h.h, p0z, 46, ly);
      const endPos = makeSafeCamPos(p1x, ly + h.h * 0.92, p1z, 42, ly);
      const lookStart = new THREE.Vector3(lx + Math.sin(h.az0) * -14, ly + 2.5, lz);
      const lookEnd = new THREE.Vector3(lx + Math.sin(h.az1) * -14, ly + 2.5, lz);
      this._introShots.push({
        label: h.label,
        duration: 2.9,
        fov: 42,
        startPos,
        endPos,
        lookStart,
        lookEnd
      });
    }

    // Build Shot 3: Wide Mario-Kart Starting-Grid Showcase sweeping gracefully across all 8 F1 cars!
    const gx = playerCar ? playerCar.x : samples[0].x;
    const gy = playerCar ? (playerCar.y || 0) : (samples[0].y || 0);
    const gz = playerCar ? playerCar.z : samples[0].z;
    const gridStartPos = makeSafeCamPos(gx + 88, gy + 66, gz + 94, 42, gy);
    const gridEndPos = makeSafeCamPos(gx - 28, gy + 58, gz + 62, 38, gy);
    this._introShots.push({
      label: 'STARTAUFSTELLUNG',
      duration: 2.8,
      fov: 43,
      startPos: gridStartPos,
      endPos: gridEndPos,
      lookStart: new THREE.Vector3(gx + 18, gy + 1.2, gz),
      lookEnd: new THREE.Vector3(gx, gy + 0.8, gz)
    });

    this._introTotalDur = this._introShots.reduce((acc, s) => acc + s.duration, 0);
    return this._introTotalDur;
  }

  /**
   * Renders the Mario-Kart-style 3-shot wide panoramic Pre-Race Intro!
   */
  renderRaceIntroShowcase(track, elapsedSec, dt) {
    if (!track || this._introShots.length === 0) return null;
    this.animTime += dt;
    if (this.waterMesh) {
      this.waterMesh.position.y = -0.32 + Math.sin(this.animTime * 2.1) * 0.06;
    }
    if (this.ferrisWheel) {
      this.ferrisWheel.rotation.z = this.animTime * 0.22;
    }
    for (let i = 0; i < this.pitArrowMaterials.length; i++) {
      this.pitArrowMaterials[i].opacity = 0.42 + 0.58 * Math.sin(this.animTime * 6.5 - i * 1.15);
    }

    let accum = 0;
    let shotIdx = this._introShots.length - 1;
    let localT = 1;
    for (let i = 0; i < this._introShots.length; i++) {
      const sh = this._introShots[i];
      if (elapsedSec <= accum + sh.duration || i === this._introShots.length - 1) {
        shotIdx = i;
        localT = Math.max(0, Math.min(1, (elapsedSec - accum) / Math.max(0.1, sh.duration)));
        break;
      }
      accum += sh.duration;
    }

    const shot = this._introShots[shotIdx];
    // Silky sine-smoothed crane dolly pan (glides gracefully without harsh starts/stops!)
    const ease = 0.5 - 0.5 * Math.cos(localT * Math.PI);
    const smoothT = localT * 0.55 + ease * 0.45;

    this._flyPos.lerpVectors(shot.startPos, shot.endPos, smoothT);
    this._flyLook.lerpVectors(shot.lookStart, shot.lookEnd, smoothT);

    if (Math.abs(this.camera.fov - shot.fov) > 0.06) {
      this.camera.fov = shot.fov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this._flyPos);
    this.camera.lookAt(this._flyLook);
    this.render();

    return {
      shotIndex: shotIdx,
      shotCount: this._introShots.length,
      shotLabel: shot.label,
      progress: Math.max(0, Math.min(1, elapsedSec / Math.max(0.1, this._introTotalDur)))
    };
  }

  startFlyoverToGridTransition(playerCar) {
    if (!playerCar) return;
    this._transStartPos.copy(this.camera.position);
    this._transStartLook.copy(this._flyLook);
    this._transStartFov = this.camera.fov;

    const isCompactPhone = Math.min(window.innerWidth, window.innerHeight) <= 500;
    const distScale = this.cameraDistanceScale || 1.0;
    const baseHeight = (isCompactPhone ? 44 : 60) * distScale;
    const horizDist = baseHeight * 0.6176;
    const cy = playerCar.y || 0;
    this._transEndPos.set(playerCar.x, cy + baseHeight, playerCar.z + horizDist);
    this._transEndLook.set(playerCar.x, cy, playerCar.z);

    const dist = this._transStartPos.distanceTo(this._transEndPos);
    this._transArcLift = Math.min(38, dist * 0.09);
    this.carGroup.visible = true;
    this.skidMesh.visible = true;
    this.particleMesh.visible = true;
  }

  renderFlyoverToGridTransition(track, rawProgress, dt) {
    this.animTime += dt;
    if (this.waterMesh) {
      this.waterMesh.position.y = -0.32 + Math.sin(this.animTime * 2.1) * 0.06;
    }
    if (this.ferrisWheel) {
      this.ferrisWheel.rotation.z = this.animTime * 0.22;
    }
    const t = Math.max(0, Math.min(1, rawProgress));
    // Silky cubic ease-in-out swoop straight down onto the starting grid!
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    this._flyPos.lerpVectors(this._transStartPos, this._transEndPos, e);
    this._flyPos.y += Math.sin(t * Math.PI) * this._transArcLift;
    if (track && track.theme !== 'garage') {
      const gY = getTerrainHeight(track, this._flyPos.x, this._flyPos.z);
      if (this._flyPos.y < gY + 8) this._flyPos.y = gY + 8;
    }
    this._flyLook.lerpVectors(this._transStartLook, this._transEndLook, e);

    const nextFov = this._transStartFov + (44 - this._transStartFov) * e;
    if (Math.abs(this.camera.fov - nextFov) > 0.04) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.copy(this._flyPos);
    this.camera.lookAt(this._flyLook);
    this.render();
  }

  resetFlyoverCamera() {
    this._flyInitialized = false;
  }

  exitFlyoverMode() {
    if (!this.flyoverActive) return;
    this.flyoverActive = false;
    this._flyInitialized = false;
    this.carGroup.visible = true;
    this.skidMesh.visible = true;
    this.particleMesh.visible = true;
    if (this.scene.fog && this._savedFlyFog) {
      this.scene.fog.near = this._savedFlyFog.near;
      this.scene.fog.far = this._savedFlyFog.far;
      this._savedFlyFog = null;
    }
    this.camera.fov = 44;
    this.camera.far = 850;
    this.camera.updateProjectionMatrix();
  }

  _sampleFlyoverSpline(track, rawU, includeBranch) {
    const u = ((rawU % 1) + 1) % 1;
    if (includeBranch && track.branches && track.branches.length > 0) {
      for (let i = 0; i < track.branches.length; i++) {
        const br = track.branches[i];
        const sU = br.startU;
        const eU = br.endU;
        let inside = false;
        let frac = 0;
        if (sU < eU) {
          if (u >= sU && u <= eU) {
            inside = true;
            frac = (u - sU) / Math.max(1e-4, eU - sU);
          }
        } else if (u >= sU || u <= eU) {
          inside = true;
          const span = (1 - sU) + eU;
          const dist = u >= sU ? u - sU : (1 - sU) + u;
          frac = dist / Math.max(1e-4, span);
        }
        if (inside) {
          const pt = sampleBranchAtS(br, frac * br.totalLength);
          pt.activeBranch = br;
          return pt;
        }
      }
    }
    const pt = sampleTrackAtS(track, u * track.totalLength);
    pt.activeBranch = null;
    return pt;
  }

  renderTrackFlyover(track, flyState, dt) {
    if (!track) return null;
    this.animTime += dt;

    // Keep track landmarks & ambient scenery alive during the flyover!
    if (this.waterMesh) {
      this.waterMesh.position.y = -0.32 + Math.sin(this.animTime * 2.1) * 0.06;
    }
    if (this.ferrisWheel) {
      this.ferrisWheel.rotation.z = this.animTime * 0.22;
    }
    for (let i = 0; i < this.pitArrowMaterials.length; i++) {
      this.pitArrowMaterials[i].opacity = 0.42 + 0.58 * Math.sin(this.animTime * 6.5 - i * 1.15);
    }

    const u = ((flyState.u % 1) + 1) % 1;
    const mode = flyState.cameraMode || 'heli';
    const useBranch = Boolean(flyState.includeBranch);
    const len = Math.max(100, track.totalLength);

    const pt = this._sampleFlyoverSpline(track, u, useBranch);
    const isGarage = track.theme === 'garage';
    const isMountain = Boolean(track.isMountainPass);

    let desiredFov = 48;
    if (mode === 'low') {
      // Thrilling low-altitude Track Drone / Onboard skim right over the racing line!
      desiredFov = 56;
      const ptAhead = this._sampleFlyoverSpline(track, u + 28 / len, useBranch);
      const apexShift = Math.max(-3.0, Math.min(3.0, -pt.curvature * 58));
      const camX = pt.x + pt.nx * apexShift;
      const camZ = pt.z + pt.nz * apexShift;
      const camY = (pt.y || 0) + 4.4 + Math.max(0, (ptAhead.y || 0) - (pt.y || 0)) * 0.25;
      this._flyDesiredPos.set(camX, camY, camZ);
      this._flyDesiredLook.set(ptAhead.x, (ptAhead.y || 0) + 1.9, ptAhead.z);
    } else if (mode === 'pano') {
      // Sweeping High-Altitude Grand Prix Broadcast Panorama!
      desiredFov = 44;
      const ptBehind = this._sampleFlyoverSpline(track, u - 42 / len, useBranch);
      const ptAhead = this._sampleFlyoverSpline(track, u + 40 / len, useBranch);
      const sweep = Math.sin(u * Math.PI * 4) * 28;
      const camX = ptBehind.x + ptBehind.nx * sweep;
      const camZ = ptBehind.z + ptBehind.nz * sweep;
      const groundY = getTerrainHeight(track, camX, camZ);
      const baseH = isMountain ? 68 : isGarage ? 56 : 64;
      const camY = Math.max((ptBehind.y || 0) + baseH, (pt.y || 0) + baseH * 0.9, groundY + 24);
      this._flyDesiredPos.set(camX, camY, camZ);
      this._flyDesiredLook.set(ptAhead.x, (ptAhead.y || 0) + 2.0, ptAhead.z);
    } else {
      // 'heli': Dynamic Broadcast Helicopter banking gracefully around every corner & ridge!
      desiredFov = 49;
      const ptBehind = this._sampleFlyoverSpline(track, u - 23 / len, useBranch);
      const ptAhead = this._sampleFlyoverSpline(track, u + 32 / len, useBranch);
      const curveSwing = Math.max(-1, Math.min(1, (pt.curvature || 0) * 26));
      const sideOff = Math.sin(u * Math.PI * 6) * 12.5 - curveSwing * 13.5;
      const camX = ptBehind.x + ptBehind.nx * sideOff;
      const camZ = ptBehind.z + ptBehind.nz * sideOff;
      const groundY = getTerrainHeight(track, camX, camZ);
      const baseH = isMountain ? 25 : isGarage ? 19 : 21;
      const bob = Math.sin(u * Math.PI * 8) * 2.6;
      const camY = Math.max((ptBehind.y || 0) + baseH + bob, (pt.y || 0) + baseH * 0.78, groundY + 11);
      this._flyDesiredPos.set(camX, camY, camZ);
      this._flyDesiredLook.set(ptAhead.x, (ptAhead.y || 0) + 2.0, ptAhead.z);
    }

    if (Math.abs(this.camera.fov - desiredFov) > 0.08) {
      this.camera.fov += (desiredFov - this.camera.fov) * (1 - Math.exp(-5.5 * dt));
      this.camera.updateProjectionMatrix();
    }

    if (!this._flyInitialized) {
      this._flyPos.copy(this._flyDesiredPos);
      this._flyLook.copy(this._flyDesiredLook);
      this._flyInitialized = true;
    } else {
      const posRate = mode === 'low' ? 9.5 : 4.2;
      const lookRate = mode === 'low' ? 11.0 : 5.8;
      this._flyPos.lerp(this._flyDesiredPos, 1 - Math.exp(-posRate * dt));
      this._flyLook.lerp(this._flyDesiredLook, 1 - Math.exp(-lookRate * dt));
    }

    this.camera.position.copy(this._flyPos);
    this.camera.lookAt(this._flyLook);
    this.render();

    return {
      y: pt.y || 0,
      activeBranch: pt.activeBranch || null
    };
  }

  // ==================== LIVE 3D GARAGE SHOWROOM ====================
  enterGarageMode(driver, setup = {}) {
    if (!this.garageActive) {
      this._savedSceneEnv = {
        background: this.scene.background ? this.scene.background.clone() : new THREE.Color(0x0b101b),
        fog: this.scene.fog,
        hemiColor: this.hemiLight.color.clone(),
        hemiGround: this.hemiLight.groundColor.clone(),
        hemiInt: this.hemiLight.intensity,
        dirColor: this.dirLight.color.clone(),
        dirInt: this.dirLight.intensity,
        fillColor: this.fillLight.color.clone(),
        fillInt: this.fillLight.intensity,
        fov: this.camera.fov
      };
      this.garageActive = true;
    }

    if (this.trackGroup) this.trackGroup.visible = false;
    this.carGroup.visible = false;
    this.skidMesh.visible = false;
    this.particleMesh.visible = false;
    this.slipstreamGroup.visible = false;

    this.scene.background = new THREE.Color(0x0b1222);
    this.scene.fog = null;
    this.hemiLight.color.setHex(0xeef6ff);
    this.hemiLight.groundColor.setHex(0x162238);
    this.hemiLight.intensity = 1.05;
    this.dirLight.color.setHex(0xffffff);
    this.dirLight.intensity = 1.35;
    this.fillLight.color.setHex(0x7dd3fc);
    this.fillLight.intensity = 0.55;

    if (!this.garageGroup) {
      this.garageGroup = new THREE.Group();
      this.scene.add(this.garageGroup);

      // Dark polished showroom floor
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(28, 36).rotateX(-Math.PI / 2),
        new THREE.MeshLambertMaterial({ color: 0x10192b })
      );
      floor.position.y = -0.02;
      this.garageGroup.add(floor);

      // Sleek circular F1 Showroom Turntable Pedestal
      const turntable = new THREE.Group();
      this.garageTurntable = turntable;
      this.garageGroup.add(turntable);

      const deck = new THREE.Mesh(
        new THREE.CylinderGeometry(3.45, 3.65, 0.22, 40),
        new THREE.MeshLambertMaterial({ color: 0x1e293b })
      );
      deck.position.y = 0.11;
      const innerPad = new THREE.Mesh(
        new THREE.CylinderGeometry(3.05, 3.05, 0.24, 36),
        new THREE.MeshLambertMaterial({ color: 0x131b2b })
      );
      innerPad.position.y = 0.12;

      this.garageRimMat = new THREE.MeshBasicMaterial({ color: driver.color || '#e52521' });
      const rim = new THREE.Mesh(new THREE.TorusGeometry(3.46, 0.06, 8, 48).rotateX(Math.PI / 2), this.garageRimMat);
      rim.position.y = 0.23;

      const crossA = new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 0.08).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x334155 })
      );
      crossA.position.y = 0.245;
      const crossB = new THREE.Mesh(
        new THREE.PlaneGeometry(0.08, 5.6).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x334155 })
      );
      crossB.position.y = 0.245;

      turntable.add(deck, innerPad, rim, crossA, crossB);
    }

    this.garageGroup.visible = true;
    this.updateGaragePreview(driver, setup);
  }

  updateGaragePreview(driver, setup = {}) {
    if (!this.garageTurntable) return;
    if (this.garageCarRig) {
      this.garageTurntable.remove(this.garageCarRig.root);
      disposeObjectTree(this.garageCarRig.root);
      this.garageCarRig = null;
    }
    if (this.garageRimMat) {
      this.garageRimMat.color.set(driver.color || '#e52521');
    }

    const rig = this._createFormulaCarMesh(driver);
    rig.root.position.set(0, 0.22, 0);
    // Live visual reflection of Downforce wing angles & Suspension ride height!
    const df = (setup.downforce || 0) / 5;   // -1..+1
    const susp = (setup.suspension || 0) / 5; // -1..+1
    if (rig.rwDrs) rig.rwDrs.rotation.x = -0.22 - df * 0.28;
    if (rig.fwFlap) rig.fwFlap.rotation.x = -0.18 - df * 0.20;
    rig.chassisPivot.position.y = -susp * 0.04;

    this.garageTurntable.add(rig.root);
    this.garageCarRig = rig;
  }

  rotateGarageBy(deltaYaw) {
    this.garageYaw += deltaYaw;
  }

  renderGarageShowroom(dt, autoRotate = true) {
    this.animTime += dt;
    if (autoRotate) {
      this.garageYaw += dt * 0.36;
    }
    if (this.garageTurntable) {
      this.garageTurntable.rotation.y = this.garageYaw;
    }
    if (this.garageCarRig) {
      // Gentle steering display sweep on front tires for showroom flair
      const steerShow = Math.sin(this.animTime * 0.7) * 0.16;
      for (const w of this.garageCarRig.wheels) {
        if (w.isFront) w.steerPivot.rotation.y = steerShow;
      }
    }

    if (Math.abs(this.camera.fov - 40) > 0.1) {
      this.camera.fov = 40;
      this.camera.updateProjectionMatrix();
    }

    // Center the 3D F1 car cleanly inside the open left ~38% showcase stage on landscape displays!
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const dist = 8.4;
    const visH = 2 * dist * Math.tan((this.camera.fov * Math.PI) / 360);
    const visW = visH * (w / Math.max(1, h));
    const xShift = w >= 640 ? visW * 0.29 : 0;
    const yLook = w >= 640 ? 0.22 : -0.35;

    this.camera.position.set(xShift, 2.75, dist);
    this.camera.lookAt(xShift, yLook, 0);
    this.render();
  }

  exitGarageMode() {
    if (!this.garageActive) return;
    this.garageActive = false;

    if (this.garageCarRig && this.garageTurntable) {
      this.garageTurntable.remove(this.garageCarRig.root);
      disposeObjectTree(this.garageCarRig.root);
      this.garageCarRig = null;
    }
    if (this.garageGroup) this.garageGroup.visible = false;

    if (this.trackGroup) this.trackGroup.visible = true;
    this.carGroup.visible = true;
    this.skidMesh.visible = true;
    this.particleMesh.visible = true;

    if (this._savedSceneEnv) {
      const e = this._savedSceneEnv;
      this.scene.background = e.background;
      this.scene.fog = e.fog;
      this.hemiLight.color.copy(e.hemiColor);
      this.hemiLight.groundColor.copy(e.hemiGround);
      this.hemiLight.intensity = e.hemiInt;
      this.dirLight.color.copy(e.dirColor);
      this.dirLight.intensity = e.dirInt;
      this.fillLight.color.copy(e.fillColor);
      this.fillLight.intensity = e.fillInt;
      this.camera.fov = e.fov;
      this.camera.updateProjectionMatrix();
      this._savedSceneEnv = null;
    }
  }

  projectToScreen(x, y, z) {
    this._projVec.set(x, y, z).project(this.camera);
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    return {
      x: (this._projVec.x * 0.5 + 0.5) * w,
      y: (-this._projVec.y * 0.5 + 0.5) * h
    };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

/* ==================== Procedural Geometry & Texture Helpers ==================== */

/**
 * Generates an upward-facing quad ribbon along a spline, automatically clamping
 * inner corner offsets so tight bends NEVER fold or overlap!
 */
function createRibbonGeometry(samples, closed, leftOffset, rightOffset, yOffset, uvTileLength, clampToWall = false) {
  const n = samples.length;
  const segCount = closed ? n : n - 1;
  const leftIsFn = typeof leftOffset === 'function';
  const rightIsFn = typeof rightOffset === 'function';
  const positions = new Float32Array((segCount + 1) * 2 * 3);
  const uvs = new Float32Array((segCount + 1) * 2 * 2);
  const indices = [];

  for (let i = 0; i <= segCount; i++) {
    const s = samples[i % n];
    const dist = i === n ? samples[n - 1].s + 2 : s.s;
    const vCoord = dist / uvTileLength;
    const elevL = (s.yLeft ?? s.y ?? 0) + yOffset;
    const elevR = (s.yRight ?? s.y ?? 0) + yOffset;

    let lo = leftIsFn ? leftOffset(s) : leftOffset;
    let ro = rightIsFn ? rightOffset(s) : rightOffset;
    if (clampToWall) {
      if (s.wallOffPos !== undefined && ro > s.wallOffPos - 0.1) ro = s.wallOffPos - 0.1;
      if (s.wallOffNeg !== undefined && lo < -(s.wallOffNeg - 0.1)) lo = -(s.wallOffNeg - 0.1);
    }
    const k = s.smoothCurvature ?? s.curvature ?? 0;
    if (Math.abs(k) > 0.002) {
      const maxInner = 0.72 / Math.abs(k);
      if (k > 0 && ro > maxInner) ro = Math.max(lo + 0.25, maxInner);
      if (k < 0 && lo < -maxInner) lo = Math.min(ro - 0.25, -maxInner);
    }
    if (ro < lo + 0.2) {
      const mid = (lo + ro) * 0.5;
      lo = mid - 0.1;
      ro = mid + 0.1;
    }

    const lx = s.x + s.nx * lo;
    const lz = s.z + s.nz * lo;
    const rx = s.x + s.nx * ro;
    const rz = s.z + s.nz * ro;

    const vi = i * 2;
    positions[vi * 3] = lx;
    positions[vi * 3 + 1] = elevL;
    positions[vi * 3 + 2] = lz;

    positions[(vi + 1) * 3] = rx;
    positions[(vi + 1) * 3 + 1] = elevR;
    positions[(vi + 1) * 3 + 2] = rz;

    uvs[vi * 2] = 0;
    uvs[vi * 2 + 1] = vCoord;
    uvs[(vi + 1) * 2] = 1;
    uvs[(vi + 1) * 2 + 1] = vCoord;

    if (i < segCount) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals(); // Sloped hills & valleys catch directional sun naturally!
  return geo;
}

/**
 * Pit lane ribbon whose north working apron smoothly tapers to 0 at pit entry & exit
 */
function createPitRibbonGeometry(samples, halfWidth, apronWidth, yOffset, uvTileLength) {
  const n = samples.length;
  const segCount = n - 1;
  const positions = new Float32Array((segCount + 1) * 2 * 3);
  const uvs = new Float32Array((segCount + 1) * 2 * 2);
  const indices = [];

  for (let i = 0; i <= segCount; i++) {
    const s = samples[i];
    const u = s.u;
    // Taper working apron cleanly into fast lane before pit entry (u<0.16) & after pit exit (u>0.84)
    let apronFactor = 1;
    if (u < 0.17) apronFactor = Math.max(0, u / 0.17);
    else if (u > 0.83) apronFactor = Math.max(0, (1 - u) / 0.17);
    const smoothApron = apronFactor * apronFactor * (3 - 2 * apronFactor);

    const lo = -(halfWidth + apronWidth * smoothApron);
    const ro = halfWidth;
    const elev = (s.y || 0) + yOffset;
    const vCoord = s.s / uvTileLength;

    const vi = i * 2;
    positions[vi * 3] = s.x + s.nx * lo;
    positions[vi * 3 + 1] = elev;
    positions[vi * 3 + 2] = s.z + s.nz * lo;

    positions[(vi + 1) * 3] = s.x + s.nx * ro;
    positions[(vi + 1) * 3 + 1] = elev;
    positions[(vi + 1) * 3 + 2] = s.z + s.nz * ro;

    uvs[vi * 2] = 0;
    uvs[vi * 2 + 1] = vCoord;
    uvs[(vi + 1) * 2] = 1;
    uvs[(vi + 1) * 2 + 1] = vCoord;

    if (i < segCount) {
      const a = vi, b = vi + 1, c = vi + 2, d = vi + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Unified, rock-solid, self-intersection-free, terrain-grounded 3-sided 3D Barrier Builder!
 * Eliminates ALL inner-corner folding, zero-thickness pinching, floating bases & road encroachments!
 */
function buildSolidBarrierGeometry(track, samples, closed, side, minRoadClear, height, thickness, isPointOpen) {
  const n = samples.length;
  const pts = new Array(n);

  // 1) Initial smooth offset polyline directly from 1:1 physics-synced wallOffPos/wallOffNeg!
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    const baseOff = side > 0 ? (s.wallOffPos ?? track.wallOffset) : (s.wallOffNeg ?? track.wallOffset);
    // Exact 1:1 visual alignment with physics wall limit (sideWallOff - carRadius) -> ZERO air gap!
    const d = baseOff;
    pts[i] = {
      x: s.x + s.nx * side * d,
      z: s.z + s.nz * side * d,
      y: s.y || 0,
      sDist: s.s
    };
  }

  // 2) Micro-fold safety ONLY if an actual fold occurs (never pulls uniform corner barriers inward!)
  const startIdx = closed ? 0 : 1;
  const endIdx = closed ? n : n - 1;
  for (let pass = 0; pass < 8; pass++) {
    let anyFold = false;
    const nextPts = pts.map((p) => ({ ...p }));
    for (let i = startIdx; i < endIdx; i++) {
      const iPrev = closed ? (i - 1 + n) % n : i - 1;
      const iNext = closed ? (i + 1) % n : i + 1;
      const prev = pts[iPrev];
      const curr = pts[i];
      const next = pts[iNext];
      const s = samples[i];

      const d1 = (curr.x - prev.x) * s.tx + (curr.z - prev.z) * s.tz;
      const d2 = (next.x - curr.x) * s.tx + (next.z - curr.z) * s.tz;
      if (d1 < 0.18 || d2 < 0.18) {
        anyFold = true;
        const blend = d1 < 0.08 || d2 < 0.08 ? 0.48 : 0.24;
        let rx = curr.x * (1 - blend) + (prev.x + next.x) * 0.5 * blend;
        let rz = curr.z * (1 - blend) + (prev.z + next.z) * 0.5 * blend;

        const lat = (rx - s.x) * s.nx + (rz - s.z) * s.nz;
        if (lat * side < minRoadClear) {
          const push = minRoadClear - lat * side;
          rx += s.nx * side * push;
          rz += s.nz * side * push;
        }
        nextPts[i].x = rx;
        nextPts[i].z = rz;
      }
    }
    if (!anyFold) break;
    for (let i = 0; i < n; i++) pts[i] = nextPts[i];
  }

  // 3) Compute outer wall edge uniformly from the smoothed polyline's OWN normal -> ZERO pinching!
  const outerPts = new Array(n);
  const yBots = new Float32Array(n);
  const isGarage = track.theme === 'garage';

  for (let i = 0; i < n; i++) {
    const iPrev = closed ? (i - 1 + n) % n : Math.max(0, i - 1);
    const iNext = closed ? (i + 1) % n : Math.min(n - 1, i + 1);
    let dx = pts[iNext].x - pts[iPrev].x;
    let dz = pts[iNext].z - pts[iPrev].z;
    let len = Math.hypot(dx, dz);
    let wnx, wnz;
    if (len > 1e-4) {
      dx /= len; dz /= len;
      wnx = -dz * side;
      wnz = dx * side;
    } else {
      wnx = samples[i].nx * side;
      wnz = samples[i].nz * side;
    }
    const ox = pts[i].x + wnx * thickness;
    const oz = pts[i].z + wnz * thickness;
    outerPts[i] = { x: ox, z: oz };

    // Ground wall bottom cleanly into the 3D sloped terrain (or thick concrete parapet on parking decks!)
    const tIn = getTerrainHeight(track, pts[i].x, pts[i].z);
    const tOut = getTerrainHeight(track, ox, oz);
    const minGround = Math.min(tIn, tOut) - 1.1;
    const minParapet = pts[i].y - (isGarage ? 2.6 : 0.65);
    yBots[i] = Math.min(minParapet, minGround);
  }

  // 4) Determine open/closed state per vertex & emit ALL 3 SOLID FACES + clean End Caps!
  const openFlags = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    openFlags[i] = isPointOpen(pts[i].x, pts[i].z, i) ? 1 : 0;
  }

  const positions = [];
  const uvs = [];
  const indices = [];
  let vBase = 0;

  const pushQuad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, u0, u1) => {
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    uvs.push(0, u0, 1, u0, 0, u1, 1, u1);
    indices.push(vBase, vBase + 1, vBase + 2, vBase + 1, vBase + 3, vBase + 2);
    vBase += 4;
  };

  const segCount = closed ? n : n - 1;
  const activeSeg = new Uint8Array(segCount);

  for (let i = 0; i < segCount; i++) {
    const iNext = (i + 1) % n;
    if (openFlags[i] || openFlags[iNext]) continue;
    const p0 = pts[i], p1 = pts[iNext];
    // Final micro-safety: never emit a zero-length or backward-folded quad
    const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
    if (segLen < 0.05) continue;
    activeSeg[i] = 1;

    const o0 = outerPts[i], o1 = outerPts[iNext];
    const y0t = p0.y + height, y1t = p1.y + height;
    const y0b = yBots[i], y1b = yBots[iNext];
    const u0 = p0.sDist / 11;
    const u1 = (i === n - 1 ? p0.sDist + segLen : p1.sDist) / 11;

    // Top Cap (upward normal +Y)
    if (side > 0) {
      pushQuad(p0.x, y0t, p0.z, o0.x, y0t, o0.z, p1.x, y1t, p1.z, o1.x, y1t, o1.z, u0, u1);
    } else {
      pushQuad(o0.x, y0t, o0.z, p0.x, y0t, p0.z, o1.x, y1t, o1.z, p1.x, y1t, p1.z, u0, u1);
    }
    // Inner Track-Facing Vertical Wall
    pushQuad(p0.x, y0b, p0.z, p0.x, y0t, p0.z, p1.x, y1b, p1.z, p1.x, y1t, p1.z, u0, u1);
    // Outer Back-Facing Vertical Wall (eliminates hollow/floating paper-thin backside!)
    pushQuad(o0.x, y0t, o0.z, o0.x, y0b, o0.z, o1.x, y1t, o1.z, o1.x, y1b, o1.z, u0, u1);
  }

  // Solid End Caps wherever a continuous wall opens for Pit Lane or Branch Y-junction!
  // Also register solid colliders at every open wall tip so you NEVER clip through a barrier end like air!
  for (let i = 0; i < segCount; i++) {
    if (!activeSeg[i]) continue;
    const prevIdx = closed ? (i - 1 + segCount) % segCount : i - 1;
    const nextIdx = closed ? (i + 1) % segCount : i + 1;
    if (prevIdx < 0 || !activeSeg[prevIdx]) {
      const p = pts[i], o = outerPts[i];
      pushQuad(p.x, yBots[i], p.z, o.x, yBots[i], o.z, p.x, p.y + height, p.z, o.x, p.y + height, o.z, 0, 0.2);
      track.sceneryObstacles.push({ type: 'circle', kind: 'bollard', x: (p.x + o.x) * 0.5, z: (p.z + o.z) * 0.5, r: thickness * 0.55 });
    }
    if (nextIdx >= segCount || !activeSeg[nextIdx]) {
      const idxE = (i + 1) % n;
      const p = pts[idxE], o = outerPts[idxE];
      pushQuad(o.x, yBots[idxE], o.z, p.x, yBots[idxE], p.z, o.x, p.y + height, o.z, p.x, p.y + height, p.z, 0, 0.2);
      track.sceneryObstacles.push({ type: 'circle', kind: 'bollard', x: (p.x + o.x) * 0.5, z: (p.z + o.z) * 0.5, r: thickness * 0.55 });
    }
  }

  if (vBase === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createContinuousWallGeometry(track, side, height, thickness) {
  const n = track.samples.length;
  const pitMinX = track.pitSamples[0].x - 18;
  const pitMaxX = track.pitSamples[track.pitSamples.length - 1].x + 18;
  const roadSafe2 = (track.halfWidth + track.curbWidth + 0.55) ** 2;

  const isPointOpen = (bx, bz, sampleIdx) => {
    if (side === -1 && Math.abs(bz - track.pitCenterPoint.z) < 25 && bx > pitMinX && bx < pitMaxX) {
      return true;
    }
    if (track.branches && track.branches.length > 0) {
      for (const br of track.branches) {
        const clear2 = (br.halfWidth + br.curbWidth + 2.8) ** 2;
        for (let bi = 0; bi < br.samples.length; bi += 2) {
          const bp = br.samples[bi];
          const dx = bx - bp.x, dz = bz - bp.z;
          if (dx * dx + dz * dz < clear2) return true;
        }
      }
    }
    // Never let a barrier encroach onto any other non-adjacent part of the road/curb!
    for (let m = 0; m < n; m += 2) {
      const diff = Math.min(Math.abs(m - sampleIdx), n - Math.abs(m - sampleIdx));
      if (diff < 12) continue;
      const ms = track.samples[m];
      const dx = bx - ms.x, dz = bz - ms.z;
      if (dx * dx + dz * dz < roadSafe2) return true;
    }
    return false;
  };

  return buildSolidBarrierGeometry(
    track,
    track.samples,
    true,
    side,
    track.halfWidth + track.curbWidth + 1.0,
    height,
    thickness,
    isPointOpen
  );
}

/**
 * Vertical embankment retaining skirts under elevated track sections:
 * Snugly hugs road edge, NEVER folds on tight corners, and skips Pit Lane & Branch Y-junction mouths!
 */
function createEmbankmentGeometry(track, samples, sideOffset, depth = 10, closed = true, selfBranch = null) {
  const n = samples.length;
  const segCount = closed ? n : n - 1;
  const positions = [];
  const indices = [];
  let vBase = 0;

  const pitMinX = track.pitSamples[0].x - 20;
  const pitMaxX = track.pitSamples[track.pitSamples.length - 1].x + 20;
  const mainClear2 = (track.halfWidth + track.curbWidth + 2.2) ** 2;

  const isSkirtOpen = (px, pz) => {
    if (!selfBranch) {
      // Skip solid dirt embankment over the High Alpine Arch Bridge so the open canyon & arches shine underneath!
      if (track.alpineBridge && px >= track.alpineBridge.minX && px <= track.alpineBridge.maxX && Math.abs(pz - track.alpineBridge.z) < 20) {
        return true;
      }
      // Skip main track embankment along the Pit Lane side so it never slices across pit entry/exit!
      if (sideOffset < 0 && Math.abs(pz - track.pitCenterPoint.z) < 26 && px > pitMinX && px < pitMaxX) {
        return true;
      }
      // Skip main embankment wherever a branch Y-junction merges/forks!
      if (track.branches && track.branches.length > 0) {
        for (const br of track.branches) {
          const brClear2 = (br.halfWidth + br.curbWidth + 2.2) ** 2;
          for (let bi = 0; bi < br.samples.length; bi += 2) {
            const bp = br.samples[bi];
            const dx = px - bp.x, dz = pz - bp.z;
            if (dx * dx + dz * dz < brClear2) return true;
          }
        }
      }
    } else {
      // Skip branch embankment where branch overlaps the main track Y-junction mouth!
      for (let m = 0; m < track.samples.length; m += 2) {
        const ms = track.samples[m];
        const dx = px - ms.x, dz = pz - ms.z;
        if (dx * dx + dz * dz < mainClear2) return true;
      }
    }
    return false;
  };

  const getPt = (s) => {
    let off = sideOffset;
    if (off > 0 && s.wallOffPos !== undefined) off = s.wallOffPos - 0.12;
    if (off < 0 && s.wallOffNeg !== undefined) off = -(s.wallOffNeg - 0.12);
    return {
      x: s.x + s.nx * off,
      z: s.z + s.nz * off,
      topY: (s.y || 0) - 0.16,
      botY: (s.y || 0) - 0.16 - depth
    };
  };

  for (let i = 0; i < segCount; i++) {
    const p0 = getPt(samples[i]);
    const p1 = getPt(samples[(i + 1) % n]);
    if (isSkirtOpen(p0.x, p0.z) || isSkirtOpen(p1.x, p1.z)) continue;
    positions.push(
      p0.x, p0.topY, p0.z,
      p0.x, p0.botY, p0.z,
      p1.x, p1.topY, p1.z,
      p1.x, p1.botY, p1.z
    );
    indices.push(vBase, vBase + 1, vBase + 2, vBase + 1, vBase + 3, vBase + 2);
    vBase += 4;
  }

  if (vBase === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Filtered curb ribbon for branches: skips segments whose midpoint falls inside the main road asphalt!
 */
function createBranchFilteredRibbonGeometry(track, samples, leftOffset, rightOffset, yOffset, uvTileLength) {
  const n = samples.length;
  const positions = [];
  const uvs = [];
  const indices = [];
  const mainClear2 = (track.halfWidth + 0.6) * (track.halfWidth + 0.6);

  const isInsideMain = (x, z) => {
    for (let i = 0; i < track.samples.length; i += 2) {
      const ms = track.samples[i];
      const dx = x - ms.x;
      const dz = z - ms.z;
      if (dx * dx + dz * dz < mainClear2) return true;
    }
    return false;
  };

  let vBase = 0;
  const midOff = (leftOffset + rightOffset) * 0.5;
  for (let i = 0; i < n - 1; i++) {
    const s0 = samples[i];
    const s1 = samples[i + 1];
    const mx0 = s0.x + s0.nx * midOff, mz0 = s0.z + s0.nz * midOff;
    const mx1 = s1.x + s1.nx * midOff, mz1 = s1.z + s1.nz * midOff;
    if (isInsideMain(mx0, mz0) || isInsideMain(mx1, mz1)) continue;

    const e0 = (s0.y || 0) + yOffset;
    const e1 = (s1.y || 0) + yOffset;
    const v0 = s0.s / uvTileLength;
    const v1 = s1.s / uvTileLength;

    positions.push(
      s0.x + s0.nx * leftOffset, e0, s0.z + s0.nz * leftOffset,
      s0.x + s0.nx * rightOffset, e0, s0.z + s0.nz * rightOffset,
      s1.x + s1.nx * leftOffset, e1, s1.z + s1.nz * leftOffset,
      s1.x + s1.nx * rightOffset, e1, s1.z + s1.nz * rightOffset
    );
    uvs.push(0, v0, 1, v0, 0, v1, 1, v1);
    indices.push(vBase, vBase + 1, vBase + 2, vBase + 1, vBase + 3, vBase + 2);
    vBase += 4;
  }

  if (vBase === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Solid 3-sided, non-folding, grounded guardrail along a branching route ("Abzweigung"),
 * automatically leaving Y-junction mouths wide open!
 */
function createBranchWallGeometry(track, branch, side, height, thickness) {
  const mainClear2 = (track.halfWidth + track.curbWidth + 2.8) ** 2;
  const isPointOpen = (bx, bz) => {
    for (let i = 0; i < track.samples.length; i += 2) {
      const ms = track.samples[i];
      const dx = bx - ms.x;
      const dz = bz - ms.z;
      if (dx * dx + dz * dz < mainClear2) return true;
    }
    return false;
  };

  return buildSolidBarrierGeometry(
    track,
    branch.samples,
    false,
    side,
    branch.halfWidth + branch.curbWidth + 0.9,
    height,
    thickness,
    isPointOpen
  );
}

function createSoftShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 6, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.40)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRacingLineTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 128);

  // Subtle glowing center ribbon with sleek forward directional chevrons
  const grad = ctx.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.48)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.92)');
  grad.addColorStop(0.78, 'rgba(255,255,255,0.48)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(14, 14, 36, 92);

  // Forward-pointing racing chevron inside each tile
  ctx.strokeStyle = 'rgba(255,255,255,0.96)';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(14, 86);
  ctx.lineTo(32, 34);
  ctx.lineTo(50, 86);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAsphaltTexture(baseHex, isPit = false, edgeColor = null) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }

  if (isPit) {
    // Divider line between working pit boxes (left/north) and fast lane (right/south)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fillRect(62, 0, 4, 128);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.78)';
    ctx.fillRect(122, 0, 4, 128);
  } else if (edgeColor) {
    // Colored glowing edge lines + dashed center guide for alternate branching routes ("Abzweigungen")!
    ctx.fillStyle = edgeColor;
    ctx.fillRect(2, 0, 6, 128);
    ctx.fillRect(120, 0, 6, 128);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(62, 16, 4, 44);
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(3, 0, 4, 128);
    ctx.fillRect(121, 0, 4, 128);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCurbTexture(colorA, colorB) {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, 32, 32);
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 32, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGroundTexture(theme, baseHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#' + baseHex.toString(16).padStart(6, '0');
  ctx.fillRect(0, 0, 128, 128);

  if (theme === 'classic') {
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fillRect(0, 0, 64, 128);
  } else if (theme === 'dune') {
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let y = 0; y < 128; y += 16) ctx.fillRect(0, y, 128, 4);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 126, 126);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 34);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCheckerTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  const sq = 16;
  for (let y = 0; y < 64; y += sq) {
    for (let x = 0; x < 256; x += sq) {
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#ffffff' : '#111827';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronTexture(colorHex = '#22e564') {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(18, 12);
  ctx.lineTo(46, 32);
  ctx.lineTo(18, 52);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTeamPitBoxTexture(driver) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  // Subtle dark rubber tire marks baked into the asphalt of the pit bay!
  ctx.strokeStyle = 'rgba(10, 12, 16, 0.48)';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(14, 118);
  ctx.quadraticCurveTo(56, 86, 198, 86);
  ctx.moveTo(14, 72);
  ctx.quadraticCurveTo(56, 42, 198, 42);
  ctx.stroke();

  // Subtle team-tinted bay pad
  ctx.fillStyle = driver.isPlayer ? 'rgba(229, 37, 33, 0.22)' : 'rgba(15, 23, 42, 0.24)';
  ctx.fillRect(10, 10, 236, 108);

  // Crisp F1 pit box perimeter in team livery color
  ctx.strokeStyle = driver.color;
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 236, 108);

  // 4 Authentic yellow F1 wheel-alignment L-brackets (front & rear tire targets!)
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 5;
  const brackets = [
    [186, 28, 16, 16], [186, 84, 16, 16],
    [76, 28, 16, 16], [76, 84, 16, 16]
  ];
  for (const [bx, by, bw, bh] of brackets) {
    ctx.strokeRect(bx, by, bw, bh);
  }

  // White front-wing stop T-line
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(216, 22, 6, 84);
  ctx.fillRect(204, 61, 18, 6);

  // Team label & car number (reflects player's custom tag & start number!)
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(driver.isPlayer ? `★ ${driver.short} #${driver.number}` : `${driver.short} #${driver.number}`, 134, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBuildingTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = 'rgba(30, 58, 95, 0.42)';
  for (let y = 6; y < 60; y += 14) {
    for (let x = 6; x < 60; x += 14) {
      ctx.fillRect(x, y, 8, 8);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGarageConcreteTexture(baseHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle polished concrete grain & expansion seams
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 3, 2);
  }
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.fillRect(0, 62, 128, 2);

  // Iconic Tokyo Parking Garage yellow hazard edge stripes + dashed center lane
  ctx.fillStyle = '#facc15';
  ctx.fillRect(3, 0, 5, 128);
  ctx.fillRect(120, 0, 5, 128);
  ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.fillRect(62, 14, 4, 42);
  ctx.fillRect(62, 78, 4, 42);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createParkingDeckTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#333b48';
  ctx.fillRect(0, 0, 128, 128);
  // Crisp white parking stall bays
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
  ctx.lineWidth = 4;
  for (let x = 0; x <= 128; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x, 54);
    ctx.moveTo(x, 74);
    ctx.lineTo(x, 120);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.fillRect(0, 61, 128, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNeonSignTexture(label, accentHex) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 84);
  ctx.fillStyle = accentHex;
  ctx.font = '900 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 49);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNightBuildingTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 64, 64);
  const litColors = ['#fef08a', '#7dd3fc', '#fde68a', '#f9a8d4', '#1e293b', '#1e293b'];
  let s = 42;
  for (let y = 5; y < 60; y += 10) {
    for (let x = 5; x < 60; x += 10) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      ctx.fillStyle = litColors[s % litColors.length];
      ctx.fillRect(x, y, 6, 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObjectTree(obj) {
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) m.dispose();
    }
  });
}

/**
 * Lossless Zero-Dependency Static Mesh Batcher:
 * Merges static THREE.Meshes sharing identical material & vertex-attribute schemas into a single
 * BufferGeometry per material bucket -> cuts 1,700+ WebGL draw calls down to ~100-150 for silky 60/120 FPS!
 */
function batchStaticMeshes(rootGroup, skipSet = null, freezeMatrix = true, disposeOriginals = true) {
  if (!rootGroup) return;
  rootGroup.updateMatrixWorld(true);
  const invRoot = rootGroup.matrixWorld.clone().invert();
  const localMat = new THREE.Matrix4();
  const normalMat = new THREE.Matrix3();
  const tmpVec = new THREE.Vector3();

  const buckets = new Map();
  const meshesToRemove = [];

  const walk = (node) => {
    if ((skipSet && skipSet.has(node)) || !node.visible) return;
    if (node.isMesh && !node.isInstancedMesh && node.geometry && node.material && !Array.isArray(node.material)) {
      const geo = node.geometry;
      const posAttr = geo.attributes && geo.attributes.position;
      if (posAttr && posAttr.count > 0) {
        const mat = node.material;
        const hasNorm = Boolean(geo.attributes.normal);
        const hasUv = Boolean(geo.attributes.uv);
        const hasCol = Boolean(geo.attributes.color);
        // Plain untextured opaque Lambert/Basic materials can safely bake mat.color into vertex colors
        // -> collapses dozens of colored scenery/garage/car meshes into 1 single draw call with identical shading!
        const canBakeColor =
          (mat.type === 'MeshLambertMaterial' || mat.type === 'MeshBasicMaterial') &&
          !mat.map &&
          !mat.transparent &&
          !mat.vertexColors &&
          !hasCol &&
          (!mat.emissive || mat.emissive.getHex() === 0) &&
          !mat.wireframe &&
          !(mat.alphaTest > 0) &&
          !mat.polygonOffset;

        const key = canBakeColor
          ? [
              'VC',
              mat.type,
              mat.flatShading ? 1 : 0,
              mat.side,
              mat.blending,
              mat.depthTest === false ? 0 : 1,
              mat.depthWrite ? 1 : 0,
              node.renderOrder || 0,
              mat.type === 'MeshLambertMaterial' ? (hasNorm ? 1 : 0) : 0
            ].join('|')
          : [
              mat.type,
              mat.color ? mat.color.getHexString() : '',
              mat.emissive ? mat.emissive.getHexString() : '',
              mat.emissiveIntensity ?? 1,
              mat.shininess ?? 0,
              mat.specular ? mat.specular.getHexString() : '',
              mat.roughness ?? '',
              mat.metalness ?? '',
              mat.flatShading ? 1 : 0,
              mat.wireframe ? 1 : 0,
              mat.side,
              mat.blending,
              mat.transparent ? 1 : 0,
              (mat.opacity ?? 1).toFixed(3),
              mat.alphaTest ?? 0,
              mat.depthTest === false ? 0 : 1,
              mat.depthWrite ? 1 : 0,
              mat.polygonOffset ? `${mat.polygonOffsetFactor}:${mat.polygonOffsetUnits}` : '0',
              mat.vertexColors ? 1 : 0,
              mat.map ? mat.map.uuid : '',
              node.renderOrder || 0,
              hasNorm ? 1 : 0,
              hasUv ? 1 : 0,
              hasCol ? 1 : 0
            ].join('|');

        let b = buckets.get(key);
        if (!b) {
          b = {
            mat,
            bakeColor: canBakeColor,
            renderOrder: node.renderOrder || 0,
            hasNorm: canBakeColor ? (mat.type === 'MeshLambertMaterial' && hasNorm) : hasNorm,
            hasUv: canBakeColor ? false : hasUv,
            hasCol: canBakeColor ? true : hasCol,
            items: [],
            vertTotal: 0,
            idxTotal: 0
          };
          buckets.set(key, b);
        }
        const idxCount = geo.index ? geo.index.count : posAttr.count;
        b.items.push(node);
        b.vertTotal += posAttr.count;
        b.idxTotal += idxCount;
      }
    }
    const ch = node.children;
    for (let i = 0; i < ch.length; i++) walk(ch[i]);
  };

  walk(rootGroup);

  for (const b of buckets.values()) {
    if (b.items.length < 2) continue; // Single mesh already optimal (still freeze matrix below!)

    const positions = new Float32Array(b.vertTotal * 3);
    const normals = b.hasNorm ? new Float32Array(b.vertTotal * 3) : null;
    const uvs = b.hasUv ? new Float32Array(b.vertTotal * 2) : null;
    const colors = b.hasCol ? new Float32Array(b.vertTotal * 3) : null;
    const indices = b.vertTotal > 65535 ? new Uint32Array(b.idxTotal) : new Uint16Array(b.idxTotal);

    let vOff = 0;
    let iOff = 0;

    for (let mIdx = 0; mIdx < b.items.length; mIdx++) {
      const mesh = b.items[mIdx];
      const geo = mesh.geometry;
      const posAttr = geo.attributes.position;
      const normAttr = b.hasNorm ? geo.attributes.normal : null;
      const uvAttr = b.hasUv ? geo.attributes.uv : null;
      const colAttr = b.hasCol ? geo.attributes.color : null;
      const vCount = posAttr.count;

      localMat.multiplyMatrices(invRoot, mesh.matrixWorld);
      if (normals) normalMat.getNormalMatrix(localMat);
      const flip = localMat.determinant() < 0;
      const bakeR = b.bakeColor && mesh.material.color ? mesh.material.color.r : 1;
      const bakeG = b.bakeColor && mesh.material.color ? mesh.material.color.g : 1;
      const bakeB = b.bakeColor && mesh.material.color ? mesh.material.color.b : 1;

      for (let v = 0; v < vCount; v++) {
        const dst3 = (vOff + v) * 3;
        tmpVec.fromBufferAttribute(posAttr, v).applyMatrix4(localMat);
        positions[dst3] = tmpVec.x;
        positions[dst3 + 1] = tmpVec.y;
        positions[dst3 + 2] = tmpVec.z;

        if (normals && normAttr) {
          tmpVec.fromBufferAttribute(normAttr, v).applyMatrix3(normalMat).normalize();
          normals[dst3] = tmpVec.x;
          normals[dst3 + 1] = tmpVec.y;
          normals[dst3 + 2] = tmpVec.z;
        }
        if (uvs && uvAttr) {
          const dst2 = (vOff + v) * 2;
          uvs[dst2] = uvAttr.getX(v);
          uvs[dst2 + 1] = uvAttr.getY(v);
        }
        if (colors) {
          if (b.bakeColor) {
            colors[dst3] = bakeR;
            colors[dst3 + 1] = bakeG;
            colors[dst3 + 2] = bakeB;
          } else if (colAttr) {
            colors[dst3] = colAttr.getX(v);
            colors[dst3 + 1] = colAttr.getY(v);
            colors[dst3 + 2] = colAttr.getZ(v);
          }
        }
      }

      if (geo.index) {
        const srcIdx = geo.index.array;
        const cnt = geo.index.count;
        for (let k = 0; k < cnt; k += 3) {
          indices[iOff++] = srcIdx[k] + vOff;
          indices[iOff++] = srcIdx[flip ? k + 2 : k + 1] + vOff;
          indices[iOff++] = srcIdx[flip ? k + 1 : k + 2] + vOff;
        }
      } else {
        for (let k = 0; k < vCount; k += 3) {
          indices[iOff++] = k + vOff;
          indices[iOff++] = (flip ? k + 2 : k + 1) + vOff;
          indices[iOff++] = (flip ? k + 1 : k + 2) + vOff;
        }
      }

      vOff += vCount;
      meshesToRemove.push(mesh);
    }

    const mergedGeo = new THREE.BufferGeometry();
    mergedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    if (normals) mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    if (uvs) mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    if (colors) mergedGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    mergedGeo.setIndex(new THREE.BufferAttribute(indices, 1));
    mergedGeo.computeBoundingSphere();

    let mergedMat = b.mat;
    if (b.bakeColor) {
      const vcOpts = {
        color: 0xffffff,
        vertexColors: true,
        side: b.mat.side,
        blending: b.mat.blending,
        depthTest: b.mat.depthTest,
        depthWrite: b.mat.depthWrite
      };
      if (b.mat.type === 'MeshLambertMaterial') {
        if (b.mat.flatShading) vcOpts.flatShading = true;
        mergedMat = new THREE.MeshLambertMaterial(vcOpts);
      } else {
        mergedMat = new THREE.MeshBasicMaterial(vcOpts);
      }
    }

    const mergedMesh = new THREE.Mesh(mergedGeo, mergedMat);
    if (b.renderOrder) mergedMesh.renderOrder = b.renderOrder;
    if (freezeMatrix) {
      mergedMesh.matrixAutoUpdate = false;
      mergedMesh.updateMatrix();
    }
    rootGroup.add(mergedMesh);
  }

  // Before removing merged meshes, preserve any unmerged child objects at their exact world transform!
  for (let i = 0; i < meshesToRemove.length; i++) {
    const m = meshesToRemove[i];
    while (m.children.length > 0) {
      rootGroup.attach(m.children[0]);
    }
    if (m.parent) m.parent.remove(m);
  }

  // Only dispose geometries that are no longer referenced anywhere inside rootGroup (protects shared geos!)
  if (disposeOriginals && meshesToRemove.length > 0) {
    const stillUsedGeos = new Set();
    rootGroup.traverse((obj) => {
      if (obj.isMesh && obj.geometry) stillUsedGeos.add(obj.geometry);
    });
    const disposed = new Set();
    for (let i = 0; i < meshesToRemove.length; i++) {
      const g = meshesToRemove[i].geometry;
      if (g && !stillUsedGeos.has(g) && !disposed.has(g)) {
        disposed.add(g);
        g.dispose();
      }
    }
  }

  // Prune empty static helper groups & freeze remaining single static meshes
  const pruneEmpty = (node) => {
    for (let i = node.children.length - 1; i >= 0; i--) {
      const ch = node.children[i];
      if (skipSet && skipSet.has(ch)) continue;
      if (ch.isGroup && ch.children.length > 0) pruneEmpty(ch);
      if (ch.isGroup && ch.children.length === 0) {
        node.remove(ch);
      } else if (freezeMatrix && ch.isMesh && !ch.isInstancedMesh) {
        ch.matrixAutoUpdate = false;
        ch.updateMatrix();
      }
    }
  };
  pruneEmpty(rootGroup);
}
