// input.js — mouse + keyboard. Drag between joints to span a beam, drag
// empty space to orbit, wheel to zoom. All screen→world maths lives here.
import { WORLD } from './config.js';

export class Input {
  constructor(canvas, renderer, handlers) {
    this.canvas = canvas;
    this.renderer = renderer;
    this.handlers = handlers;
    this.dragging = null;   // {kind: 'build'|'orbit'|'ball', sx, sy, wx, wy}
    this.orbitOn = false;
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
    const cam = this.renderer.camera;
    // Build the ray from NDC without importing three's Raycaster here:
    // invert the view-projection by hand through the camera matrices.
    const m = cam.matrixWorld.elements;
    const p = cam.projectionMatrixInverse.elements;
    // NDC point on the near plane, then into world space.
    const cx = nx, cy = ny;
    const vx = p[0] * cx + p[12];
    const vy = p[5] * cy + p[13];
    const vz = -1;
    const vw = p[15];
    let dx = vx / vw, dy = vy / vw, dz = vz;
    // Transform direction by the camera world matrix (rotation only).
    const ox = m[12], oy = m[13], oz = m[14];
    const rdx = m[0] * dx + m[4] * dy + m[8] * dz;
    const rdy = m[1] * dx + m[5] * dy + m[9] * dz;
    const rdz = m[2] * dx + m[6] * dy + m[10] * dz;
    if (Math.abs(rdz) < 1e-6) return { x: 0, y: 0 };
    const t = -oz / rdz;
    return { x: ox + rdx * t, y: oy + rdy * t };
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
      this.dragging = { kind: 'build', sx: this.snap(w.x), sy: this.snap(w.y), wx: w.x, wy: w.y };
    });
    c.addEventListener('pointermove', (ev) => {
      const d = this.dragging;
      if (!d) return;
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
      const w = this.toWorld(ev.clientX, ev.clientY);
      this.handlers.onBuildHover(this.snap(w.x), this.snap(w.y), d.sx, d.sy);
    });
    const up = (ev) => {
      const d = this.dragging;
      this.dragging = null;
      if (!d) return;
      if (d.kind === 'build') {
        const w = this.toWorld(ev.clientX, ev.clientY);
        this.handlers.onBuild(this.snap(w.x), this.snap(w.y), d.sx, d.sy);
      }
      if (d.kind === 'ball') this.handlers.onBallRelease();
      this.handlers.onBuildEnd();
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointerleave', () => {
      this.dragging = null;
      this.handlers.onBuildEnd();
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
    });
  }
}
