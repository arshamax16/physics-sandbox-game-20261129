// world.js — the dusk yard. Golden-hour sky, skyline, cranes, containers,
// floodlights, a ground you can read as a construction yard, and the canyon
// with its river. Everything procedural: canvas textures, no downloads.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD, PALETTE } from './config.js';
import { makeRng } from './rng.js';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function skyTexture() {
  return canvasTex(1024, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, PALETTE.skyTop);
    grad.addColorStop(0.45, PALETTE.skyMid);
    grad.addColorStop(0.75, '#c97e56');
    grad.addColorStop(1.0, PALETTE.skyLow);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    // A few early stars up high.
    g.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % w, y = (i * 53) % 140;
      g.fillRect(x, y, 1.5, 1.5);
    }
  });
}

function glowTexture(inner, outer) {
  return canvasTex(256, 256, (g, w, h) => {
    const grad = g.createRadialGradient(128, 128, 8, 128, 128, 128);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.35, outer);
    grad.addColorStop(1, 'rgba(255,140,60,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
}

function windowTexture(rng, litRatio) {
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#232a3d';
    g.fillRect(0, 0, w, h);
    const cols = 6, rows = 14;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = rng.next() < litRatio;
        g.fillStyle = lit
          ? (rng.next() < 0.7 ? '#ffd27a' : '#9fd8ff')
          : '#10151f';
        g.fillRect(8 + c * 19, 10 + r * 17, 12, 10);
      }
    }
  });
}

function ribbedTexture(base, rib) {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    g.fillStyle = rib;
    for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 5, h);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(0, h - 10, w, 10);
  });
}

function groundTexture(rng, side) {
  // One 1024x1024 concrete slab: joints, stains, tyre tracks, and — near
  // the canyon edge — hazard chevrons plus the yard name painted big.
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#6f7278';
    g.fillRect(0, 0, w, h);
    // Concrete mottling.
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = rng.next() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
      g.fillRect(rng.next() * w, rng.next() * h, 2 + rng.next() * 5, 2 + rng.next() * 5);
    }
    // Expansion joints.
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 3;
    for (let x = 0; x <= w; x += 128) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke();
    }
    for (let y = 0; y <= h; y += 128) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    }
    // Oil stains.
    for (let i = 0; i < 14; i++) {
      const x = rng.next() * w, y = rng.next() * h, r = 20 + rng.next() * 55;
      const grad = g.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, 'rgba(20,20,22,0.35)');
      grad.addColorStop(1, 'rgba(20,20,22,0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    // Tyre tracks: pairs of dark arcs sweeping across the slab.
    g.strokeStyle = 'rgba(25,25,28,0.28)';
    for (let i = 0; i < 9; i++) {
      const y0 = rng.next() * h;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(0, y0);
      g.bezierCurveTo(w * 0.3, y0 + 60 - rng.next() * 120, w * 0.7, y0 + 60 - rng.next() * 120, w, y0 + 40 - rng.next() * 80);
      g.stroke();
      g.beginPath();
      g.moveTo(0, y0 + 26);
      g.bezierCurveTo(w * 0.3, y0 + 86 - rng.next() * 120, w * 0.7, y0 + 86 - rng.next() * 120, w, y0 + 66 - rng.next() * 80);
      g.stroke();
    }
    // Hazard chevrons along the canyon edge (top edge for the left bank,
    // bottom edge for the right bank — the texture is mirrored per side).
    const edgeY = side < 0 ? 0 : h - 64;
    for (let x = 0; x < w; x += 64) {
      g.fillStyle = (x / 64) % 2 === 0 ? PALETTE.hazardYellow : PALETTE.hazardBlack;
      g.beginPath();
      g.moveTo(x, edgeY + 64); g.lineTo(x + 32, edgeY); g.lineTo(x + 64, edgeY + 64);
      g.lineTo(x + 64, edgeY + 64); g.lineTo(x + 32, edgeY + 64); g.closePath();
      g.fill();
    }
    // Painted yard name.
    g.save();
    g.translate(w / 2, h / 2);
    g.rotate(side < 0 ? -0.06 : 0.06);
    g.font = 'bold 92px Arial, sans-serif';
    g.textAlign = 'center';
    g.fillStyle = 'rgba(242,194,0,0.55)';
    g.fillText('GIRDER YARD', 0, 0);
    g.font = 'bold 34px Arial, sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillText('BUILD IT · TEST IT · SMASH IT', 0, 52);
    g.restore();
    // Puddles: dark glossy ellipses.
    for (let i = 0; i < 6; i++) {
      const x = rng.next() * w, y = rng.next() * h;
      g.fillStyle = 'rgba(30,42,66,0.5)';
      g.beginPath(); g.ellipse(x, y, 40 + rng.next() * 60, 14 + rng.next() * 18, 0, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,170,90,0.25)';
      g.beginPath(); g.ellipse(x, y - 3, 30 + rng.next() * 40, 6, 0, 0, 7); g.fill();
    }
  });
}

function rockTexture(rng) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#4a4238';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rng.next() < 0.5 ? 'rgba(0,0,0,0.16)' : 'rgba(255,235,200,0.07)';
      const s = 3 + rng.next() * 14;
      g.fillRect(rng.next() * w, rng.next() * h, s, s * 0.6);
    }
    g.strokeStyle = 'rgba(0,0,0,0.4)';
    g.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const x = rng.next() * w;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 20 - rng.next() * 40, h); g.stroke();
    }
  });
}

export function buildEnvironment(scene, seed = 20261129) {
  const rng = makeRng(seed);
  const animated = { clouds: [], beacons: [], sock: null, riverTex: null, flags: [] };

  // Sky dome + sun. The camera orbits inside the dome.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(180, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, fog: false }),
  );
  scene.add(sky);

  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(9, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd9a0, fog: false }),
  );
  sun.position.set(-52, 26, -120);
  sun.lookAt(0, 8, 0);
  scene.add(sun);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,220,160,0.95)', 'rgba(255,150,70,0.55)'),
    transparent: true, depthWrite: false, fog: false,
  }));
  glow.scale.set(70, 70, 1);
  glow.position.copy(sun.position);
  scene.add(glow);

  // Drifting clouds: flattened puffs of spheres.
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffd9c2, transparent: true, opacity: 0.55, fog: false });
  for (let i = 0; i < 7; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + rng.int(0, 3);
    for (let p = 0; p < puffs; p++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(3 + rng.next() * 4, 10, 8), cloudMat);
      s.position.set(p * 5 - puffs * 2.2, rng.next() * 1.5, rng.next() * 2 - 1);
      s.scale.y = 0.45;
      cloud.add(s);
    }
    cloud.position.set(-90 + rng.next() * 180, 34 + rng.next() * 22, -70 - rng.next() * 40);
    cloud.userData.speed = 0.4 + rng.next() * 0.5;
    scene.add(cloud);
    animated.clouds.push(cloud);
  }

  // Mountain silhouettes, far behind the skyline.
  const mtnMat = new THREE.MeshBasicMaterial({ color: 0x2c3a5e, fog: false });
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(18 + rng.next() * 16, 22 + rng.next() * 20, 5), mtnMat);
    m.position.set(-110 + i * 42 + rng.next() * 10, 4, -95 - rng.next() * 15);
    m.scale.z = 0.4;
    scene.add(m);
  }

  // City skyline: varied towers with lit windows, two depth rows.
  const winTexA = windowTexture(makeRng(seed + 1), 0.55);
  const winTexB = windowTexture(makeRng(seed + 2), 0.35);
  const winTexC = windowTexture(makeRng(seed + 3), 0.7);
  const texes = [winTexA, winTexB, winTexC];
  for (let row = 0; row < 2; row++) {
    const z = row === 0 ? -38 : -52;
    let x = -95;
    while (x < 95) {
      const w = 5 + rng.next() * 6;
      const h = 9 + rng.next() * (row === 0 ? 16 : 26);
      const mat = new THREE.MeshBasicMaterial({ map: texes[rng.int(0, 2)] });
      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, 5), mat);
      tower.position.set(x + w / 2, h / 2 - 1, z - rng.next() * 4);
      scene.add(tower);
      // Rooftop beacon on the tallest towers.
      if (h > 24) {
        const b = new THREE.Mesh(
          new THREE.SphereGeometry(0.35, 8, 8),
          new THREE.MeshBasicMaterial({ color: 0xff2222 }),
        );
        b.position.set(tower.position.x, h - 0.6, z);
        scene.add(b);
        animated.beacons.push(b);
      }
      x += w + 1.5 + rng.next() * 4;
    }
  }

  // Tower cranes: lattice mast, jib, counter-jib, hook cable, blinking beacon.
  const cranePositions = [[-21, -13], [23, -15]];
  const latticeTex = ribbedTexture('#3d4450', '#232830');
  for (const [cx, cz] of cranePositions) {
    const crane = new THREE.Group();
    const mastMat = new THREE.MeshStandardMaterial({ map: latticeTex, roughness: 0.8 });
    const mast = new THREE.Mesh(new THREE.BoxGeometry(1.4, 26, 1.4), mastMat);
    mast.position.y = 13;
    crane.add(mast);
    const jibMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.6 });
    const jib = new THREE.Mesh(new THREE.BoxGeometry(20, 0.9, 0.9), jibMat);
    jib.position.set(8, 25.4, 0);
    crane.add(jib);
    const cjib = new THREE.Mesh(new THREE.BoxGeometry(7, 0.9, 0.9), jibMat);
    cjib.position.set(-4.5, 25.4, 0);
    crane.add(cjib);
    const weight = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 1.6),
      new THREE.MeshStandardMaterial({ color: 0x333a45, roughness: 0.8 }));
    weight.position.set(-7.4, 24, 0);
    crane.add(weight);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 12, 6),
      new THREE.MeshBasicMaterial({ color: 0x111111 }));
    cable.position.set(13, 19, 0);
    crane.add(cable);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 }));
    hook.position.set(13, 12.6, 0);
    crane.add(hook);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.4, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2222 }),
    );
    beacon.position.set(0, 26.6, 0);
    crane.add(beacon);
    animated.beacons.push(beacon);
    crane.position.set(cx, 0, cz);
    crane.rotation.y = cx < 0 ? 0.35 : -0.3;
    scene.add(crane);
  }

  // Container stacks in yard colours.
  const containerCols = ['#b3402e', '#2e7f7a', '#c98f2e', '#4a6b8a', '#7a4a6e'];
  const ribTexes = containerCols.map((c) => ribbedTexture(c, 'rgba(0,0,0,0.35)'));
  const stacks = [[-27, -8, 3], [-15, -11, 2], [17, -9, 3], [28, -7, 2]];
  for (const [sx, sz, n] of stacks) {
    for (let i = 0; i < n; i++) {
      const c = new THREE.Mesh(
        new THREE.BoxGeometry(6, 2.5, 2.6),
        new THREE.MeshStandardMaterial({ map: ribTexes[rng.int(0, ribTexes.length - 1)], roughness: 0.75 }),
      );
      c.position.set(sx + (i % 2) * 0.4, 1.25 + Math.floor(i / 2) * 2.55, sz);
      c.rotation.y = (rng.next() - 0.5) * 0.12;
      scene.add(c);
    }
  }

  // Scaffolding frame near the left bank.
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xc7ccd4, roughness: 0.5, metalness: 0.6 });
  const scaffold = new THREE.Group();
  for (const [px, pz] of [[-11, -7], [-8.5, -7], [-11, -4.5], [-8.5, -4.5]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 7, 8), poleMat);
    pole.position.set(px, 3.5, pz);
    scaffold.add(pole);
  }
  for (const y of [2.2, 4.4, 6.6]) {
    for (const z of [-7, -4.5]) {
      const led = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.5, 6), poleMat);
      led.rotation.z = Math.PI / 2;
      led.position.set(-9.75, y, z);
      scaffold.add(led);
    }
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 2.8),
      new THREE.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 0.9 }));
    plank.position.set(-9.75, y + 0.1, -5.75);
    scaffold.add(plank);
  }
  scene.add(scaffold);

  // Floodlight poles: cone of light + pool on the ground.
  const floodPositions = [[-11, 3], [11, 3], [-24, 2], [24, 2]];
  for (const [fx, fz] of floodPositions) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.7 }));
    pole.position.set(fx, 4, fz);
    scene.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.5),
      new THREE.MeshBasicMaterial({ color: 0xfff2c0 }));
    head.position.set(fx, 8.1, fz);
    head.lookAt(fx * 0.4, 0, fz * 0.2);
    scene.add(head);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(4.2, 8, 20, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffe9a8, transparent: true, opacity: 0.10,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    cone.position.set(fx * 0.7, 4, fz * 0.6);
    cone.rotation.z = fx < 0 ? 0.35 : -0.35;
    scene.add(cone);
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(4.4, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffe9a8, transparent: true, opacity: 0.10,
        depthWrite: false, blending: THREE.AdditiveBlending,
      }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(fx * 0.4, 0.02, fz * 0.2);
    scene.add(pool);
  }

  // Ground: two bank slabs with the painted concrete texture, cliff faces
  // down into the canyon, and a river at the bottom.
  const rockTex = rockTexture(makeRng(seed + 9));
  const groundMatL = new THREE.MeshStandardMaterial({ map: groundTexture(makeRng(seed + 5), -1), roughness: 0.95 });
  const groundMatR = new THREE.MeshStandardMaterial({ map: groundTexture(makeRng(seed + 6), 1), roughness: 0.95 });
  const bankGeo = new THREE.PlaneGeometry(WORLD.yardHalf - WORLD.gapHalf, 46);
  const leftBank = new THREE.Mesh(bankGeo, groundMatL);
  leftBank.rotation.x = -Math.PI / 2;
  leftBank.position.set(-(WORLD.gapHalf + (WORLD.yardHalf - WORLD.gapHalf) / 2), 0, 0);
  scene.add(leftBank);
  const rightBank = new THREE.Mesh(bankGeo, groundMatR);
  rightBank.rotation.x = -Math.PI / 2;
  rightBank.position.set(WORLD.gapHalf + (WORLD.yardHalf - WORLD.gapHalf) / 2, 0, 0);
  scene.add(rightBank);

  const cliffMat = new THREE.MeshStandardMaterial({ map: rockTex, roughness: 1 });
  for (const side of [-1, 1]) {
    const cliff = new THREE.Mesh(new THREE.PlaneGeometry(46, WORLD.canyonDepth), cliffMat);
    cliff.position.set(side * WORLD.gapHalf, -WORLD.canyonDepth / 2, 0);
    cliff.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    scene.add(cliff);
  }
  const riverTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = PALETTE.river;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,190,110,0.35)';
    g.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const y = (i * 37) % h;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(80, y + 8, 170, y - 8, 256, y);
      g.stroke();
    }
  });
  riverTex.wrapS = riverTex.wrapT = THREE.RepeatWrapping;
  riverTex.repeat.set(2, 6);
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.gapHalf * 2, 46),
    new THREE.MeshStandardMaterial({ map: riverTex, roughness: 0.25, metalness: 0.4 }),
  );
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, -WORLD.canyonDepth, 0);
  scene.add(river);
  animated.riverTex = riverTex;

  // Windsock on a pole + pennant flags along the back fence.
  const sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6, 8), poleMat);
  sockPole.position.set(-14, 3, 4);
  scene.add(sockPole);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.6, 10),
    new THREE.MeshStandardMaterial({ color: 0xe8590c, roughness: 0.8 }));
  sock.rotation.z = -Math.PI / 2;
  sock.position.set(-13.1, 5.9, 4);
  scene.add(sock);
  animated.sock = sock;
  for (let i = 0; i < 8; i++) {
    const flag = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.9, 4),
      new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf2c200 : 0xc1121f, roughness: 0.8 }),
    );
    flag.rotation.z = -Math.PI / 2;
    flag.position.set(-20 + i * 5.5, 4.6, -3.5);
    const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4.6, 6), poleMat);
    fp.position.set(-20 + i * 5.5, 2.3, -3.5);
    scene.add(fp);
    scene.add(flag);
    animated.flags.push(flag);
  }

  return {
    update(dt, t) {
      for (const c of animated.clouds) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > 110) c.position.x = -110;
      }
      const blink = (Math.sin(t * 2.4) > 0.2) ? 1 : 0.15;
      for (const b of animated.beacons) b.material.color.setHex(blink > 0.5 ? 0xff2222 : 0x551111);
      if (animated.riverTex) animated.riverTex.offset.y = (t * 0.02) % 1;
      if (animated.sock) animated.sock.rotation.y = Math.sin(t * 0.9) * 0.35;
      animated.flags.forEach((f, i) => { f.rotation.y = Math.sin(t * 3 + i) * 0.3; });
    },
  };
}
