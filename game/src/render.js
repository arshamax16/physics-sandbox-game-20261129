// render.js — the three.js scene: dusk light, part meshes, dust, sparks,
// screen shake and the orbit camera. The yard environment lives in world.js.
import * as THREE from '../vendor/three.module.min.js';
import { buildEnvironment } from './world.js';
import { makeRng } from './rng.js';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function woodTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#9a6b3f';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,55,25,0.55)';
    for (let i = 0; i < 14; i++) {
      const y = (i * 37) % h;
      g.lineWidth = 1 + (i % 3);
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(40, y + 6, 90, y - 6, w, y + 3);
      g.stroke();
    }
    g.fillStyle = 'rgba(60,35,15,0.5)';
    g.beginPath(); g.arc(30, 40, 4, 0, 7); g.fill();
    g.beginPath(); g.arc(95, 90, 3, 0, 7); g.fill();
  });
}

function steelTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#8d99ae';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 2, h);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let x = 3; x < w; x += 12) g.fillRect(x, 0, 2, h);
  });
}

function stoneTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#7d8597';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)';
      g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 2 + Math.random() * 4);
    }
  });
}

function tntTexture() {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#c1121f';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2c200';
    g.fillRect(0, 8, w, 10);
    g.fillRect(0, h - 18, w, 10);
    g.fillStyle = '#ffffff';
    g.font = 'bold 44px Arial, sans-serif';
    g.textAlign = 'center';
    g.fillText('TNT', w / 2, h / 2 + 16);
  });
}

function dustTexture() {
  return canvasTex(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(214,196,170,0.85)');
    grad.addColorStop(1, 'rgba(214,196,170,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
}

const KIND_MAT = {};
function kindMaterial(kind) {
  if (KIND_MAT[kind]) return KIND_MAT[kind];
  const tex = { wood: woodTexture, steel: steelTexture, stone: stoneTexture, tnt: tntTexture }[kind];
  const mat = new THREE.MeshStandardMaterial({
    map: tex ? tex() : null,
    color: kind === 'rope' ? 0xd9c9a3 : 0xffffff,
    roughness: kind === 'steel' ? 0.45 : 0.85,
    metalness: kind === 'steel' ? 0.55 : 0.05,
    // V3: TNT glows dull red so the crate reads on the yard at a glance.
    emissive: kind === 'tnt' ? 0x7a0a12 : 0x000000,
    emissiveIntensity: kind === 'tnt' ? 0.8 : 0,
  });
  KIND_MAT[kind] = mat;
  return mat;
}

export class Renderer {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0x2c3a5e, 60, 170);
    this.camera = new THREE.PerspectiveCamera(50, 16 / 10, 0.1, 400);

    // Dusk light: warm low sun + cool indigo sky fill.
    const hemi = new THREE.HemisphereLight(0x8fa3d9, 0x8a6a4a, 0.75);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight(0xffb066, 1.6);
    this.sun.position.set(-40, 22, -60);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -40;
    this.sun.shadow.camera.right = 40;
    this.sun.shadow.camera.top = 30;
    this.sun.shadow.camera.bottom = -20;
    this.sun.shadow.camera.far = 200;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.env = buildEnvironment(this.scene);

    // FIX ROUND 5 — shot-local "build" lighting rig. The build shot looks
    // across the canyon at deck level, so the camera-facing (+z) faces of
    // the truss are the shadow side (the sun sits behind the scene) and
    // the canyon floor reads as a black void. This rig — warm front light
    // + glow pools — exists ONLY for the build stage: created once,
    // visible=false, toggled by setBuildLights(). shots.js turns it on for
    // 'build' and off for every other stage (all four stages share one
    // page in shots.mjs, so the toggle must be explicit). Never on during
    // interactive play.
    this.buildLights = new THREE.Group();
    const bDir = new THREE.DirectionalLight(0xffd9a8, 1.5);
    bDir.position.set(8, 12, 30);
    this.buildLights.add(bDir);
    this.scene.add(bDir.target); // target defaults to (0,0,0) = the bridge
    for (const sx of [-1, 1]) {
      const pt = new THREE.PointLight(0xffc27a, 60, 26, 2);
      pt.position.set(5 * sx, 3.5, 4.5);
      this.buildLights.add(pt);
    }
    // Warm light pools: one on the deck under the truss, two on the bank
    // floor at the canyon edge, one on the river so the canyon bottom is
    // lit water, not a black void. Additive, low opacity — light, not
    // geometry.
    const poolMat = (color, opacity) => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const deckPool = new THREE.Mesh(new THREE.CircleGeometry(4.5, 24), poolMat(0xffe9a8, 0.20));
    deckPool.rotation.x = -Math.PI / 2;
    deckPool.position.set(0, 0.12, 0.2);
    this.buildLights.add(deckPool);
    for (const sx of [-1, 1]) {
      const bankPool = new THREE.Mesh(new THREE.CircleGeometry(3.5, 24), poolMat(0xffe9a8, 0.30));
      bankPool.rotation.x = -Math.PI / 2;
      bankPool.position.set(7.5 * sx, 0.03, 2.0);
      this.buildLights.add(bankPool);
    }
    const riverGlow = new THREE.Mesh(new THREE.CircleGeometry(5.5, 24), poolMat(0xff9e57, 0.30));
    riverGlow.rotation.x = -Math.PI / 2;
    riverGlow.position.set(0, -6.85, 0);
    this.buildLights.add(riverGlow);
    // V3: the rig is ON during interactive play too (shots.js still turns
    // it off for staged scenes that don't want it). The v2 canyon read as
    // a black void in play, so fallen parts and the truck vanished.
    this.buildLights.visible = true;
    this.scene.add(this.buildLights);

    this.partsGroup = new THREE.Group();
    this.scene.add(this.partsGroup);
    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    this.meshByPart = new Map();
    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.cylGeo = new THREE.CylinderGeometry(1, 1, 1, 20);
    this.sphereGeo = new THREE.SphereGeometry(1, 14, 10);
    this.dustTex = dustTexture();
    this.puffs = [];
    this.sparks = [];
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkPos = new Float32Array(600 * 3);
    this.sparkVel = [];
    this.sparkLife = new Float32Array(600);
    this.sparkPts = new THREE.Points(this.sparkGeo, new THREE.PointsMaterial({
      color: 0xffc46b, size: 0.22, transparent: true, opacity: 0.95, depthWrite: false,
    }));
    this.sparkPts.frustumCulled = false;
    this.fxGroup.add(this.sparkPts);
    this.shake = 0;
    this.rng = makeRng(77);

    // Orbit camera state.
    this.orbit = { yaw: -0.62, pitch: 0.30, dist: 31, tx: 0, ty: 4.5, tz: 0 };
    this.ghost = null;
    this.ballMesh = null;
    this.truckMeshes = [];

    // V3: joint markers — every build joint gets a warm glowing dot, so a
    // first-time player can SEE where beams attach. The v2 yard showed no
    // joints at all, which is why manual building felt impossible.
    this.jointMax = 600;
    this.jointGeo = new THREE.BufferGeometry();
    this.jointPos = new Float32Array(this.jointMax * 3);
    this.jointGeo.setAttribute('position', new THREE.BufferAttribute(this.jointPos, 3));
    this.jointPts = new THREE.Points(this.jointGeo, new THREE.PointsMaterial({
      color: 0xffe9a8, size: 0.45, sizeAttenuation: true,
      transparent: true, opacity: 0.95, depthWrite: false,
    }));
    this.jointPts.frustumCulled = false;
    this.scene.add(this.jointPts);
    // Hover highlight: a bright ring around the joint under the cursor.
    this.hoverMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.07, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.95, depthWrite: false }),
    );
    this.hoverMarker.visible = false;
    this.scene.add(this.hoverMarker);
    // Eraser ring: shows the erase radius at the cursor.
    this.eraseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 32),
      new THREE.MeshBasicMaterial({ color: 0xff4444, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.eraseRing.visible = false;
    this.scene.add(this.eraseRing);
    // Blast flashes: expanding orange spheres, one per explosion.
    this.flashes = [];
  }

  // Full reset: drop every part mesh so a fresh yard starts clean.
  resetMeshes() {
    for (const mesh of this.meshByPart.values()) this.partsGroup.remove(mesh);
    this.meshByPart.clear();
    for (const m of this.truckMeshes) this.partsGroup.remove(m);
    this.truckMeshes = [];
    if (this.ballMesh) { this.partsGroup.remove(this.ballMesh); this.ballMesh = null; }
    if (this.ghost) { this.partsGroup.remove(this.ghost); this.ghost = null; }
    for (const p of this.puffs) this.fxGroup.remove(p);
    this.puffs = [];
    for (const f of this.flashes) this.fxGroup.remove(f);
    this.flashes = [];
    this.sparkLife.fill(0);
    this.shake = 0;
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setBuildLights(on) { this.buildLights.visible = !!on; }

  setView(name) {
    // Low, level cameras that look across the yard toward the dusk skyline
    // and the sun — never down at the concrete. The tower (x=-13) and the
    // bridge must both be in the cover frame.
    const views = {
      cover: { yaw: -0.10, pitch: 0.19, dist: 25, tx: -10, ty: 4.5, tz: 0 },
      build: { yaw: -0.25, pitch: 0.18, dist: 20, tx: -2, ty: 2, tz: 0 },
      truck: { yaw: -0.35, pitch: 0.18, dist: 26, tx: 0, ty: 3, tz: 0 },
      result: { yaw: -0.25, pitch: 0.20, dist: 30, tx: 2, ty: 3.5, tz: 0 },
      // V3: higher and further back (was dist 28, pitch 0.24, tx -2) — the
      // v2 opening framed the canyon too tight and low to read its shape.
      play: { yaw: -0.28, pitch: 0.30, dist: 32, tx: 0, ty: 3.5, tz: 0 },
    };
    Object.assign(this.orbit, views[name] || views.play);
  }

  updateCamera(dt) {
    const o = this.orbit;
    const sh = this.shake;
    const sx = (this.rng.next() - 0.5) * sh;
    const sy = (this.rng.next() - 0.5) * sh;
    const cp = Math.cos(o.pitch), sp = Math.sin(o.pitch);
    const cy = Math.cos(o.yaw), syaw = Math.sin(o.yaw);
    this.camera.position.set(
      o.tx + o.dist * cp * syaw + sx,
      o.ty + o.dist * sp + sy,
      o.tz + o.dist * cp * cy,
    );
    this.camera.lookAt(o.tx, o.ty, o.tz);
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }

  // One mesh per part, reused across frames; positioned from live particles.
  syncParts(engine, yard) {
    const seen = new Set();
    for (let pi = 0; pi < yard.parts.length; pi++) {
      const part = yard.parts[pi];
      if (part.gone) continue;
      seen.add(pi);
      let mesh = this.meshByPart.get(pi);
      if (!mesh) {
        mesh = this.makePartMesh(part);
        this.meshByPart.set(pi, mesh);
        this.partsGroup.add(mesh);
      }
      this.placePartMesh(mesh, part, engine);
    }
    for (const [pi, mesh] of this.meshByPart) {
      if (!seen.has(pi)) {
        this.partsGroup.remove(mesh);
        this.meshByPart.delete(pi);
      }
    }
  }

  makePartMesh(part) {
    const g = new THREE.Group();
    if (part.kind === 'wheel') {
      const tyre = new THREE.Mesh(this.cylGeo, new THREE.MeshStandardMaterial({ color: 0x22242a, roughness: 0.9 }));
      tyre.rotation.x = Math.PI / 2;
      tyre.scale.set(0.55, 0.28, 0.55);
      tyre.castShadow = true;
      const hub = new THREE.Mesh(this.cylGeo, new THREE.MeshStandardMaterial({ color: 0xd9d9d9, roughness: 0.35, metalness: 0.7 }));
      hub.rotation.x = Math.PI / 2;
      hub.scale.set(0.22, 0.34, 0.22);
      g.add(tyre, hub);
      g.userData.isWheel = true;
      return g;
    }
    if (part.kind === 'rope') {
      const line = new THREE.Mesh(this.cylGeo, kindMaterial('rope'));
      line.rotation.z = Math.PI / 2;
      line.scale.set(0.05, 1, 0.05);
      g.add(line);
      g.userData.isBeam = true;
      return g;
    }
    // Boxes (stone / TNT) get a solid block; beams get a stretched box.
    if (part.nodes.length === 4) {
      const block = new THREE.Mesh(this.boxGeo, kindMaterial(part.kind));
      block.castShadow = true;
      block.receiveShadow = true;
      g.add(block);
      g.userData.isBlock = true;
      return g;
    }
    const beam = new THREE.Mesh(this.boxGeo, kindMaterial(part.kind));
    beam.castShadow = true;
    g.add(beam);
    g.userData.isBeam = true;
    return g;
  }

  placePartMesh(mesh, part, engine) {
    const e = engine;
    if (mesh.userData.isWheel) {
      const n = part.nodes[0];
      mesh.position.set(e.px[n], e.py[n], 0);
      return;
    }
    if (mesh.userData.isBlock) {
      // Centre + size from the four corner particles.
      let cx = 0, cy = 0;
      for (const n of part.nodes) { cx += e.px[n]; cy += e.py[n]; }
      cx /= 4; cy /= 4;
      const w = Math.hypot(e.px[part.nodes[1]] - e.px[part.nodes[0]], e.py[part.nodes[1]] - e.py[part.nodes[0]]);
      const h = Math.hypot(e.px[part.nodes[3]] - e.px[part.nodes[0]], e.py[part.nodes[3]] - e.py[part.nodes[0]]);
      const ang = Math.atan2(e.py[part.nodes[1]] - e.py[part.nodes[0]], e.px[part.nodes[1]] - e.px[part.nodes[0]]);
      mesh.position.set(cx, cy, 0);
      mesh.rotation.z = ang;
      mesh.children[0].scale.set(Math.max(w, 0.05), Math.max(h, 0.05), 0.5);
      return;
    }
    // Beam: stretch a unit box between the two joints.
    const [a, b] = part.nodes;
    const ax = e.px[a], ay = e.py[a], bx = e.px[b], by = e.py[b];
    const len = Math.hypot(bx - ax, by - ay);
    mesh.position.set((ax + bx) / 2, (ay + by) / 2, 0);
    mesh.rotation.z = Math.atan2(by - ay, bx - ax);
    const thick = part.kind === 'rope' ? 0.05 : (part.kind === 'steel' ? 0.16 : 0.22);
    mesh.children[0].scale.set(Math.max(len, 0.05), thick, thick);
  }

  // The truck: chassis + cab boxes from the body nodes, wheels at the nodes.
  syncTruck(truck, engine) {
    if (!truck) {
      for (const m of this.truckMeshes) this.partsGroup.remove(m);
      this.truckMeshes = [];
      return;
    }
    if (this.truckMeshes.length === 0) {
      // FIX ROUND 2 (truck still unclear): the shadow side of the chassis
      // faces the camera — the sun sits behind the scene, so plain orange
      // renders dark maroon, a plank, not a vehicle. Self-lit (emissive)
      // materials keep the whole body bright from every angle, and the cab
      // gets a pale side-glass panel so it reads as a cab, not a grey box.
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.45, metalness: 0.15, emissive: 0xff5a00, emissiveIntensity: 0.6 });
      const cabMat = new THREE.MeshStandardMaterial({ color: 0x2f7fe0, roughness: 0.4, metalness: 0.2, emissive: 0x0a4da0, emissiveIntensity: 0.5 });
      const chassis = new THREE.Mesh(this.boxGeo, bodyMat);
      chassis.castShadow = true;
      const cab = new THREE.Mesh(this.boxGeo, cabMat);
      cab.castShadow = true;
      // Side glass: pale unlit panel on the camera-facing (+z) face of the
      // cab — the front windshield is edge-on from this camera and invisible.
      const glassMat = new THREE.MeshBasicMaterial({ color: 0xd6ecff });
      const glass = new THREE.Mesh(this.boxGeo, glassMat);
      const lightMat = new THREE.MeshBasicMaterial({ color: 0xfffbe0 });
      const lampL = new THREE.Mesh(this.boxGeo, lightMat);
      const lampR = new THREE.Mesh(this.boxGeo, lightMat);
      // FIX (truck visibility): the truck's wheels were engine particles with
      // no meshes at all — the truck read as a plank. Draw them, same style
      // as player-placed wheels, so the truck reads as a truck.
      const tyreMat = new THREE.MeshStandardMaterial({ color: 0x22242a, roughness: 0.9 });
      // FIX ROUND 2: the hub was a small grey dot on a black tyre against a
      // dark bridge — invisible. Big near-white hub discs read at any range.
      const hubMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.3, metalness: 0.3 });
      const wheelL = new THREE.Group();
      const tyreL = new THREE.Mesh(this.cylGeo, tyreMat);
      tyreL.rotation.x = Math.PI / 2;
      tyreL.scale.set(0.60, 0.30, 0.60);
      tyreL.castShadow = true;
      const hubL = new THREE.Mesh(this.cylGeo, hubMat);
      hubL.rotation.x = Math.PI / 2;
      hubL.scale.set(0.34, 0.38, 0.34);
      wheelL.add(tyreL, hubL);
      const wheelR = wheelL.clone();
      this.truckMeshes = [chassis, cab, glass, lampL, lampR, wheelL, wheelR];
      for (const m of this.truckMeshes) this.partsGroup.add(m);
    }
    const e = engine;
    const [b0, b1, b2, b3] = truck.body;
    const cx = (e.px[b0] + e.px[b1] + e.px[b2] + e.px[b3]) / 4;
    const cy = (e.py[b0] + e.py[b1] + e.py[b2] + e.py[b3]) / 4;
    const ang = Math.atan2(e.py[b1] - e.py[b0], e.px[b1] - e.px[b0]);
    const [chassis, cab, glass, lampL, lampR, wheelL, wheelR] = this.truckMeshes;
    chassis.position.set(cx, cy, 0);
    chassis.rotation.z = ang;
    chassis.scale.set(2.9, 0.85, 1.1);
    const dir = truck.dir;
    // FIX ROUND 2: bigger cab (was 1.0 wide, lost behind the canyon edge),
    // riding clearly on top of the chassis with a pale side-glass panel.
    const cabX = cx + Math.cos(ang) * 0.72 * dir;
    const cabY = cy + Math.sin(ang) * 0.72 * dir + 0.68;
    cab.position.set(cabX, cabY, 0);
    cab.rotation.z = ang;
    cab.scale.set(1.25, 1.05, 1.15);
    glass.position.set(cabX, cabY, 0.60);
    glass.rotation.z = ang;
    glass.scale.set(0.85, 0.6, 0.06);
    const lx = cx + Math.cos(ang) * 1.48 * dir;
    const ly = cy + Math.sin(ang) * 1.48 * dir + 0.1;
    // FIX ROUND 2: the old lamps sat flush at the front tip, edge-on to the
    // camera — invisible. The near lamp now stands proud of the camera-facing
    // (+z) flank, big and unlit-bright, so it reads as a headlight. Aligned
    // to the body angle so it does not float axis-aligned off a tilted nose.
    lampL.position.set(lx, ly, 0.62);
    lampR.position.set(lx, ly, -0.45);
    lampL.rotation.z = ang;
    lampR.rotation.z = ang;
    lampL.scale.set(0.30, 0.30, 0.14);
    lampR.scale.set(0.22, 0.22, 0.12);
    wheelL.position.set(e.px[truck.wheels[0]], e.py[truck.wheels[0]], 0);
    wheelR.position.set(e.px[truck.wheels[1]], e.py[truck.wheels[1]], 0);
  }

  // Wrecking ball: sphere + chain from the crane pivot.
  syncBall(ball, engine) {
    if (!ball) {
      if (this.ballMesh) { this.partsGroup.remove(this.ballMesh); this.ballMesh = null; }
      return;
    }
    if (!this.ballMesh) {
      const g = new THREE.Group();
      const sphere = new THREE.Mesh(this.sphereGeo, new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.4, metalness: 0.8 }));
      sphere.scale.setScalar(0.8);
      sphere.castShadow = true;
      // V3: the chain was a 0.05 black thread — invisible, so the ball
      // looked like it floated. Thicker, pale steel now, plus a housing
      // block at the crane pivot so the rig has something to hang from.
      const chain = new THREE.Mesh(this.cylGeo, new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.4, metalness: 0.7 }));
      chain.scale.set(0.09, 1, 0.09);
      const housing = new THREE.Mesh(this.boxGeo, new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.6, metalness: 0.5 }));
      housing.scale.set(1.1, 0.8, 0.8);
      housing.castShadow = true;
      g.add(sphere, chain, housing);
      g.userData = { sphere, chain, housing };
      this.ballMesh = g;
      this.partsGroup.add(g);
    }
    const e = engine;
    const n = ball.node;
    this.ballMesh.position.set(e.px[n], e.py[n], 0);
    const chain = this.ballMesh.userData.chain;
    const dx = ball.pivotX - e.px[n], dy = ball.pivotY - e.py[n];
    const len = Math.hypot(dx, dy);
    chain.position.set(dx / 2, dy / 2, 0);
    chain.scale.y = len;
    chain.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
    this.ballMesh.userData.housing.position.set(dx, dy, 0);
  }

  // V3: refresh the joint dots from the live yard — one dot per joint
  // (beam endpoint or pinned founded node). Called every frame.
  syncJoints(engine, yard) {
    const seen = new Set();
    for (const b of engine.beams) {
      if (!b.alive) continue;
      seen.add(b.a); seen.add(b.b);
    }
    let n = 0;
    for (let i = 0; i < engine.px.length && n < this.jointMax; i++) {
      if (engine.dead[i]) continue;
      if (engine.inv[i] !== 0 && !seen.has(i)) continue;
      this.jointPos[n * 3] = engine.px[i];
      this.jointPos[n * 3 + 1] = engine.py[i];
      this.jointPos[n * 3 + 2] = 0.35;
      n++;
    }
    this.jointGeo.setDrawRange(0, n);
    this.jointGeo.attributes.position.needsUpdate = true;
  }

  // V3: ring around the joint under the cursor (null hides it).
  setHoverJoint(j) {
    if (!j) { this.hoverMarker.visible = false; return; }
    this.hoverMarker.visible = true;
    this.hoverMarker.position.set(j.x, j.y, 0.35);
  }

  // V3: red ring showing the eraser radius (null hides it).
  showEraseRing(x, y) {
    if (x === null || x === undefined) { this.eraseRing.visible = false; return; }
    this.eraseRing.visible = true;
    this.eraseRing.position.set(x, y, 0.35);
  }

  // V3: a real explosion — an expanding orange flash plus sparks and dust.
  // The v2 blast was 60 sparks that faded in under a second and read as nothing.
  spawnBlast(x, y) {
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffb347, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    );
    flash.position.set(x, y, 0.4);
    flash.scale.setScalar(0.6);
    flash.userData = { life: 1 };
    this.fxGroup.add(flash);
    this.flashes.push(flash);
    this.spawnSparks(x, y, 90);
    this.spawnDust(x, y, 16, 2.5);
    this.spawnDust(x, y, 8, 1.2);
  }

  showGhost(x1, y1, x2, y2, ok) {
    if (!this.ghost) {
      this.ghost = new THREE.Mesh(this.boxGeo, new THREE.MeshBasicMaterial({
        color: 0x7CFC00, transparent: true, opacity: 0.45, depthWrite: false,
      }));
      this.partsGroup.add(this.ghost);
    }
    const len = Math.hypot(x2 - x1, y2 - y1);
    this.ghost.visible = len > 0.2;
    this.ghost.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0.1);
    this.ghost.rotation.z = Math.atan2(y2 - y1, x2 - x1);
    this.ghost.scale.set(Math.max(len, 0.05), 0.22, 0.22);
    this.ghost.material.color.setHex(ok ? 0x7CFC00 : 0xff3333);
  }

  hideGhost() { if (this.ghost) this.ghost.visible = false; }

  spawnDust(x, y, n = 6, spread = 1.2) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.dustTex, transparent: true, opacity: 0.7, depthWrite: false,
      }));
      s.position.set(x + (this.rng.next() - 0.5) * spread, y + (this.rng.next() - 0.5) * spread * 0.5, 0.3);
      s.scale.setScalar(0.8 + this.rng.next() * 1.2);
      s.userData = { life: 1, vx: (this.rng.next() - 0.5) * 1.4, vy: 0.4 + this.rng.next() * 0.8, grow: 1.6 + this.rng.next() };
      this.fxGroup.add(s);
      this.puffs.push(s);
    }
  }

  spawnSparks(x, y, n = 40) {
    let placed = 0;
    for (let i = 0; i < 600 && placed < n; i++) {
      if (this.sparkLife[i] > 0) continue;
      this.sparkLife[i] = 1;
      this.sparkPos[i * 3] = x;
      this.sparkPos[i * 3 + 1] = y;
      this.sparkPos[i * 3 + 2] = 0.2;
      const a = this.rng.next() * Math.PI * 2;
      const sp = 4 + this.rng.next() * 9;
      this.sparkVel[i] = [Math.cos(a) * sp, Math.sin(a) * sp + 3, 0];
      placed++;
    }
  }

  updateFx(dt) {
    // Blast flashes expand and fade over ~1.1 s, then leave the scene.
    // (V3 fix: the first pass faded at 1.7/s, so under a slow renderer the
    // flash lived only ~2 frames and was never seen.)
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.userData.life -= dt * 0.9;
      if (f.userData.life <= 0) {
        this.fxGroup.remove(f);
        this.flashes.splice(i, 1);
        continue;
      }
      f.scale.setScalar(0.6 + (1 - f.userData.life) * 7.5);
      f.material.opacity = 0.95 * f.userData.life;
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.userData.life -= dt * 0.9;
      if (p.userData.life <= 0) {
        this.fxGroup.remove(p);
        this.puffs.splice(i, 1);
        continue;
      }
      p.position.x += p.userData.vx * dt;
      p.position.y += p.userData.vy * dt;
      p.scale.setScalar(p.scale.x + p.userData.grow * dt);
      p.material.opacity = 0.7 * p.userData.life;
    }
    let any = false;
    for (let i = 0; i < 600; i++) {
      if (this.sparkLife[i] <= 0) continue;
      any = true;
      this.sparkLife[i] -= dt * 1.4;
      this.sparkVel[i][1] -= 16 * dt;
      this.sparkPos[i * 3] += this.sparkVel[i][0] * dt;
      this.sparkPos[i * 3 + 1] += this.sparkVel[i][1] * dt;
      if (this.sparkPos[i * 3 + 1] < 0.05) this.sparkPos[i * 3 + 1] = 0.05;
    }
    if (any) {
      this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
      this.sparkGeo.attributes.position.needsUpdate = true;
    }
    this.sparkPts.material.opacity = 0.95;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
