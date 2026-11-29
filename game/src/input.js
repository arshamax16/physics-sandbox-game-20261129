// input.js — mouse + keyboard. Drag between joints to span a beam, drag
// empty space to orbit, wheel to zoom. All screen→world maths lives here.
import * as THREE from '../vendor/three.module.min.js';
import { WORLD } from './config.js';

export class Input {
  constructor(canvas, renderer, handlers) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.handlers = handlers;
    this.dragging = null;   // {kind: 'build'|'orbit'|'ball'|'erase', sx, sy, wx, wy}
    this.orbitOn = false;
    // V3: one shared raycaster for screen→world. The old hand-rolled
    // inversion divided by the wrong matrix element, so the ray pointed
    // ~5x too steep off-centre: drags landed metres from the cursor, the
    // ball could not be grabbed, and beams "vanished" into the canyon.
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.hitPoint = new THREE.Vector3();
    this.bind();
  }

  // Screen pixel -> world metres on the z=0 build plane.
  toWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    return this.raycast(nx, ny);
  }

  raycast(nx, ny) {
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.renderer.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.hitPoint);
    if (!hit) return { x: 0, y: 0 };
    return { x: this.hitPoint.x, y: this.hitPoint.y };
  }

  snap(v) {
    return Math.round(v / WORLD.snap) * WORLD.snap;
  }

  bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (ev) => {
      this.handlers.onPointerDown(ev);
      const w = this.toWorld(ev.clientX, ev.clientY);
      const tool = this.handlers.currentTool();
      if (this.handlers.ballNear(w.x, w.y)) {
        this.dragging = { kind: 'ball' };
        return;
      }
      if (this.orbitOn || ev.button === 2 || tool === 'orbit') {
        this.dragging = { kind: 'orbit', sx: ev.clientX, sy: ev.clientY };
        return;
      }
      if (tool === 'eraser') {
        // V3: the eraser works by dragging across parts, not by one click.
        this.dragging = { kind: 'erase' };
        this.handlers.onErase(this.snap(w.x), this.snap(w.y));
        return;
      }
      if (tool === 'wheel' || tool === 'stone' || tool === 'tnt') {
        // Click-to-place tools: press starts the placement click.
        this.dragging = { kind: 'build', sx: this.snap(w.x), sy: this.snap(w.y), wx: w.x, wy: w.y };
        return;
      }
      // V3: beam/rope drags start on a joint or a bank — dragging empty
      // space orbits instead of silently spending money on a beam to
      // nowhere. The footer says so, and now the code does it too.
      // The anchor is the joint's particle index: the beam attaches to the
      // joint you grabbed, wherever it has swayed to by release time.
      // A bare bank point has no joint yet — it founds one (anchor null).
      const anchor = this.handlers.anchorNode(w.x, w.y);
      if (anchor === null && !this.handlers.onBank(w.x, w.y)) {
        this.dragging = { kind: 'orbit', sx: ev.clientX, sy: ev.clientY };
        return;
      }
      this.dragging = { kind: 'build', sx: this.snap(w.x), sy: this.snap(w.y), wx: w.x, wy: w.y, anchor };
    });
    c.addEventListener('pointermove', (ev) => {
      const d = this.dragging;
      if (!d) {
        // Hover: joint highlight + eraser ring follow the cursor.
        const w = this.toWorld(ev.clientX, ev.clientY);
        this.handlers.onHover(w.x, w.y);
        return;
      }
      if (d.kind === 'orbit') {
        const o = this.renderer.orbit;
        o.yaw -= (ev.clientX - d.sx) * 0.005;
        o.pitch = Math.max(0.05, Math.min(1.2, o.pitch + (ev.clientY - d.sy) * 0.005));
        d.sx = ev.clientX;
        d.sy = ev.clientY;
        return;
      }
      if (d.kind === 'ball') {
        const w = this.toWorld(ev.clientX, ev.clientY);
        this.handlers.onBallDrag(w.x, w.y);
        return;
      }
      if (d.kind === 'erase') {
        const w = this.toWorld(ev.clientX, ev.clientY);
        this.handlers.onErase(this.snap(w.x), this.snap(w.y));
        this.handlers.onHover(w.x, w.y);
        return;
      }
      const w = this.toWorld(ev.clientX, ev.clientY);
      this.handlers.onBuildHover(this.snap(w.x), this.snap(w.y), d.sx, d.sy, d.anchor);
    });
    const up = (ev) => {
      const d = this.dragging;
      this.dragging = null;
      if (!d) return;
      if (d.kind === 'build') {
        const w = this.toWorld(ev.clientX, ev.clientY);
        this.handlers.onBuild(this.snap(w.x), this.snap(w.y), d.sx, d.sy, d.anchor);
      }
      if (d.kind === 'ball') this.handlers.onBallRelease();
      this.handlers.onBuildEnd();
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointerleave', () => {
      this.dragging = null;
      this.handlers.onBuildEnd();
      this.handlers.onHover(null, null);
    });
    c.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      const o = this.renderer.orbit;
      o.dist = Math.max(12, Math.min(60, o.dist * (1 + Math.sign(ev.deltaY) * 0.08)));
    }, { passive: false });
    c.addEventListener('contextmenu', (ev) => ev.preventDefault());

    window.addEventListener('keydown', (ev) => {
      if (ev.repeat) return;
      const k = ev.key.toLowerCase();
      const toolKeys = { 1: 'wood', 2: 'steel', 3: 'wheel', 4: 'stone', 5: 'tnt', 6: 'rope', 7: 'eraser' };
      if (toolKeys[k]) this.handlers.onTool(toolKeys[k]);
      else if (k === 't') this.handlers.onAction('truck');
      else if (k === 'g') this.handlers.onAction('ball');
      else if (k === 'q') this.handlers.onAction('quake');
      else if (k === 'w') this.handlers.onAction('wind');
      else if (k === 'x') this.handlers.onAction('tnt');
      else if (k === 'd') this.handlers.onAction('showcase');
      else if (k === 'r') this.handlers.onAction('reset');
      else if (k === '0') { this.orbitOn = !this.orbitOn; }
      else if (k === ' ') { ev.preventDefault(); this.handlers.onAction('truck'); }
      else if (k === 'escape') this.handlers.onCloseResult();
    });
  }
}
