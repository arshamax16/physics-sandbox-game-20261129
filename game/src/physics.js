// physics.js — the verlet engine. Pure numbers, no DOM, no three.js:
// Node can import it directly to probe bridges, towers and trucks.
import { WORLD } from './config.js';

export class Engine {
  constructor() {
    this.px = []; this.py = [];   // positions
    this.ox = []; this.oy = [];   // previous positions
    this.inv = [];                // inverse mass (0 = pinned)
    this.wheel = [];              // wheel particles roll: no ground friction
    this.dead = [];
    this.beams = [];              // {a, b, rest, strain, rope, vehicle, kind, alive}
    this.broken = [];             // beams that snapped on the last step
    this.fallen = 0;              // particles lost into the canyon
    this.time = 0;
    this.quake = { amp: 0, freq: 1.6, until: 0 };
    this.wind = 0;                // horizontal acceleration while a gust blows
    this.drive = { on: false, dir: 1, speed: 8 };
    this.brake = false;           // when set, wheels roll to a stop
  }

  addParticle(x, y, opts = {}) {
    const i = this.px.length;
    this.px.push(x); this.py.push(y);
    this.ox.push(x); this.oy.push(y);
    this.inv.push(opts.pinned ? 0 : 1 / (opts.mass || 1));
    this.wheel.push(!!opts.wheel);
    this.dead.push(false);
    return i;
  }

  addBeam(a, b, opts = {}) {
    const dx = this.px[b] - this.px[a];
    const dy = this.py[b] - this.py[a];
    const beam = {
      a, b,
      rest: Math.hypot(dx, dy),
      strain: opts.breakStrain ?? 0.08,
      rope: !!opts.rope,
      vehicle: !!opts.vehicle,   // truck's own beams: wheels ignore them
      kind: opts.kind || 'wood',
      alive: true,
    };
    this.beams.push(beam);
    return this.beams.length - 1;
  }

  // One fixed frame: 2 substeps, 25 constraint passes each.
  step(dt) {
    this.broken.length = 0;
    const h = dt / 2;
    for (let s = 0; s < 2; s++) this.substep(h);
    this.time += dt;
  }

  substep(h) {
    const g = WORLD.gravity;
    const quakeA = this.time < this.quake.until
      ? this.quake.amp * Math.sin(2 * Math.PI * this.quake.freq * this.time)
      : 0;
    for (let i = 0; i < this.px.length; i++) {
      if (this.dead[i] || this.inv[i] === 0) continue;
      const vx = this.px[i] - this.ox[i];
      const vy = this.py[i] - this.oy[i];
      this.ox[i] = this.px[i];
      this.oy[i] = this.py[i];
      this.px[i] += vx + (quakeA + this.wind) * h * h;
      this.py[i] += vy + g * h * h;
    }
    this.driveWheels(h);
    for (let k = 0; k < 25; k++) this.solveConstraints();
    this.collideGround();
    this.collideWheels();
    this.checkBreaks();
    this.cullFallen();
  }

  // Wheels aim at the target speed using the SUBSTEP dt — reading velocity
  // with the frame dt double-scales the drive and caps it at half speed.
  // With the drive off and the brake on, wheels roll to a stop instead of
  // coasting forever (verlet wheels have no ground friction by design).
  driveWheels(h) {
    if (!this.drive.on && !this.brake) return;
    const target = this.drive.on ? this.drive.speed * this.drive.dir : 0;
    const accel = this.drive.on ? 40 : 20;
    for (let i = 0; i < this.px.length; i++) {
      if (this.dead[i] || !this.wheel[i]) continue;
      const vx = (this.px[i] - this.ox[i]) / h;
      const dv = Math.max(-accel * h, Math.min(accel * h, target - vx));
      this.ox[i] -= dv * h;
    }
  }

  solveConstraints() {
    for (const b of this.beams) {
      if (!b.alive) continue;
      const { a, c } = { a: b.a, c: b.b };
      if (this.dead[a] || this.dead[c]) continue;
      let dx = this.px[c] - this.px[a];
      let dy = this.py[c] - this.py[a];
      const d = Math.hypot(dx, dy) || 1e-6;
      const diff = (d - b.rest) / d;
      // Ropes only pull, never push.
      if (b.rope && diff < 0) continue;
      const wa = this.inv[a];
      const wc = this.inv[c];
      const sum = wa + wc;
      if (sum === 0) continue;
      dx *= diff; dy *= diff;
      this.px[a] += dx * (wa / sum);
      this.py[a] += dy * (wa / sum);
      this.px[c] -= dx * (wc / sum);
      this.py[c] -= dy * (wc / sum);
    }
  }

  // The floor exists only on the banks. A particle hanging under the deck
  // over the gap sits metres below y=0 — clamping it to the surface would
  // teleport it and shred the truss, so only clamp within 1 m of the floor.
  // Wheels rest on their rims: their centre sits one radius (0.55 m) up,
  // not on the ground line — clamping a wheel to y=0 sinks it halfway into
  // the floor and drags the chassis with it.
  collideGround() {
    for (let i = 0; i < this.px.length; i++) {
      if (this.dead[i] || this.inv[i] === 0) continue;
      const overBank = Math.abs(this.px[i]) >= WORLD.gapHalf;
      if (!overBank) continue;
      const floor = this.wheel[i] ? 0.55 : 0;
      if (this.py[i] > floor || this.py[i] < floor - 1.0) continue;
      this.py[i] = floor;
      if (!this.wheel[i]) {
        // Ground friction: bleed 18% of horizontal velocity per substep.
        this.ox[i] = this.px[i] - (this.px[i] - this.ox[i]) * 0.82;
        if (this.oy[i] < this.py[i]) this.oy[i] = this.py[i];
      }
    }
  }

  // Wheels bounce off STRUCTURE beams only (both ends placed nodes). A wheel
  // colliding with its own chassis beams would shove itself through the
  // floor and catapult the truck. The push is TWO-SIDED, weighted by inverse
  // mass: the wheel rides up AND the beam is pressed down — that is how the
  // truck's weight reaches the deck. A one-sided push lets the truck float
  // on the bridge without ever loading it, so weak decks never break.
  collideWheels() {
    const R = 0.55;
    for (let i = 0; i < this.px.length; i++) {
      if (this.dead[i] || !this.wheel[i]) continue;
      for (const b of this.beams) {
        if (!b.alive || b.vehicle) continue;
        const ax = this.px[b.a], ay = this.py[b.a];
        const bx = this.px[b.b], by = this.py[b.b];
        const abx = bx - ax, aby = by - ay;
        const len2 = abx * abx + aby * aby || 1e-9;
        let t = ((this.px[i] - ax) * abx + (this.py[i] - ay) * aby) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = ax + abx * t, cy = ay + aby * t;
        let dx = this.px[i] - cx, dy = this.py[i] - cy;
        const d = Math.hypot(dx, dy);
        if (d >= R || d < 1e-6) continue;
        const overlap = R - d;
        const nx = dx / d, ny = dy / d;
        const wInv = this.inv[i];
        const aInv = this.inv[b.a];
        const cInv = this.inv[b.b];
        const total = wInv + aInv + cInv;
        if (total === 0) continue;
        this.px[i] += nx * overlap * (wInv / total);
        this.py[i] += ny * overlap * (wInv / total);
        // The beam's joints take the rest of the push.
        this.px[b.a] -= nx * overlap * (aInv / total);
        this.py[b.a] -= ny * overlap * (aInv / total);
        this.px[b.b] -= nx * overlap * (cInv / total);
        this.py[b.b] -= ny * overlap * (cInv / total);
      }
    }
  }

  checkBreaks() {
    for (const b of this.beams) {
      if (!b.alive) continue;
      const dx = this.px[b.b] - this.px[b.a];
      const dy = this.py[b.b] - this.py[b.a];
      const d = Math.hypot(dx, dy);
      const strain = Math.abs(d - b.rest) / b.rest;
      if (strain > b.strain) {
        b.alive = false;
        this.broken.push(b);
      }
    }
  }

  cullFallen() {
    for (let i = 0; i < this.px.length; i++) {
      if (this.dead[i] || this.py[i] > -9.5) continue;
      this.dead[i] = true;
      this.fallen++;
      for (const b of this.beams) {
        if (b.alive && (b.a === i || b.b === i)) b.alive = false;
      }
    }
  }

  // TNT: radial impulse. Beams snap on their own from the strain.
  detonate(x, y, radius, power) {
    let hit = 0;
    for (let i = 0; i < this.px.length; i++) {
      if (this.dead[i] || this.inv[i] === 0) continue;
      const dx = this.px[i] - x, dy = this.py[i] - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 1e-6) continue;
      // V3: cap the kick (~14 m/s) so blast debris stays in the frame
      // instead of flying 100+ m up and breaking the height metric.
      const f = Math.min((1 - d / radius) * power, 14);
      this.px[i] += (dx / d) * f * 0.016;
      this.py[i] += (dy / d) * f * 0.016 + f * 0.012;
      hit++;
    }
    return hit;
  }

  startQuake(level, seconds = 3) {
    // V3: 5.0 * level (was 3.2) — a level-3 quake now peaks near gravity,
    // so it visibly shakes structures instead of only swinging the ball.
    this.quake.amp = 5.0 * level;
    this.quake.until = this.time + seconds;
  }

  aliveBeams() { return this.beams.filter((b) => b.alive).length; }
}
