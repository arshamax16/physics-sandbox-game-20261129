// tools.js — the game itself: challenges, truck, wrecking ball, quake, wind,
// TNT, the Tremor Meter and scoring. Pure logic over the engine; the DOM and
// the renderer only listen to the events this emits.
import { CHALLENGES, TREMOR, WORLD, TRUCK } from './config.js';

export class Tools {
  constructor(engine, yard) {
    this.bind(engine, yard);
    this.challengeId = 'bridge';
    this.tremor = 0;
    this.truck = null;
    this.ball = null;
    this.events = [];
    this.result = null;
    this.crossed = false;
    this.windUntil = 0;
    this.stats = { placed: 0, broken: 0, detonated: 0 };
  }

  bind(engine, yard) {
    this.e = engine;
    this.yard = yard;
    this.truck = null;
    this.ball = null;
    this.result = null;
    this.crossed = false;
    this.failed = false;
    this.quakeEval = null;
    this.tremor = 0;
    this.stats = { placed: 0, broken: 0, detonated: 0 };
  }

  get challenge() { return CHALLENGES[this.challengeId]; }

  selectChallenge(id) {
    if (!CHALLENGES[id]) return;
    this.challengeId = id;
    this.result = null;
    this.crossed = false;
  }

  // Every placed part feeds the Tremor Meter. A full meter fires an
  // automatic quake — building itself is risky.
  notePlaced(cost) {
    this.stats.placed++;
    this.tremor = Math.min(100, this.tremor + TREMOR.perPart);
    if (this.tremor >= 100) {
      this.tremor = TREMOR.resetTo;
      this.fireQuake(TREMOR.autoQuakeLevel);
      this.events.push({ type: 'tremor-quake', level: TREMOR.autoQuakeLevel });
    }
  }

  spawnTruck() {
    if (this.truck) return this.truck;
    const startX = -WORLD.gapHalf - 14;
    // Spawn resting on the ground (base y=0 puts the wheel centres at one
    // radius up). Spawning in the air drops the truck and snaps its A-arms.
    this.truck = this.yard.buildTruck(startX, 0, 1);
    this.e.drive.on = true;
    this.e.brake = false;
    this.e.drive.dir = 1;
    this.e.drive.speed = TRUCK.driveSpeed;
    this.events.push({ type: 'truck-start' });
    return this.truck;
  }

  stopTruck() {
    this.e.drive.on = false;
    this.e.brake = true;
  }

  spawnBall() {
    if (this.ball) return this.ball;
    const pivotX = 12, pivotY = 17;
    const pivot = this.e.addParticle(pivotX, pivotY, { pinned: true });
    const node = this.e.addParticle(pivotX + 6, pivotY - 8, { mass: 8 });
    this.e.addBeam(pivot, node, { breakStrain: 1, kind: 'rope', rope: true });
    this.ball = { node, pivot, pivotX, pivotY, radius: 0.8, dragging: false };
    return this.ball;
  }

  dragBall(x, y) {
    if (!this.ball) return;
    this.ball.dragging = true;
    this.e.px[this.ball.node] = x;
    this.e.py[this.ball.node] = y;
    this.e.ox[this.ball.node] = x;
    this.e.oy[this.ball.node] = y;
  }

  releaseBall() {
    if (this.ball) this.ball.dragging = false;
  }

  fireQuake(level) {
    this.e.startQuake(level, 3);
    // V3: remember the yard before the shaking, so step() can judge the
    // quake once it ends — a tower challenge needs a pass/fail verdict.
    this.quakeEval = {
      challengeId: this.challengeId,
      level,
      heightBefore: this.maxHeight(),
      spanBefore: this.spanPercent(),
      until: this.e.time + 3,
    };
    this.events.push({ type: 'quake', level });
  }

  gust() {
    // V3: 14 m/s² for 2.5 s (was 9 for 2 s) — a gust must visibly push
    // light structures and loose parts, not just rustle the windsock.
    this.e.wind = 14;
    this.windUntil = this.e.time + 2.5;
    this.events.push({ type: 'wind' });
  }

  // V3: presets (Demo Tower / Demo Bridge) feed the Tremor Meter too, so
  // the meter moves whenever the yard grows. Staged screenshots call the
  // yard directly and never go through here, so their scenes stay fixed.
  addTremor(parts) {
    for (let i = 0; i < parts; i++) {
      this.tremor = Math.min(100, this.tremor + TREMOR.perPart);
      if (this.tremor >= 100) {
        this.tremor = TREMOR.resetTo;
        this.fireQuake(TREMOR.autoQuakeLevel);
        this.events.push({ type: 'tremor-quake', level: TREMOR.autoQuakeLevel });
      }
    }
  }

  detonateAllTnt() {
    let count = 0;
    for (const part of [...this.yard.parts]) {
      if (!part.tnt || part.gone) continue;
      const cx = part.cx ?? 0, cy = part.cy ?? 0;
      this.e.detonate(cx, cy, 5, 34);
      for (const b of part.beams) this.e.beams[b].alive = false;
      // V3: the blast itself breaks structure. The old code only flung
      // particles and trusted the strain solver to snap beams — but the
      // 25 constraint passes re-absorb the impulse before checkBreaks ever
      // sees it, so TNT visibly did nothing. Every non-vehicle beam whose
      // midpoint is inside the blast now snaps outright.
      for (const b of this.e.beams) {
        if (!b.alive || b.vehicle) continue;
        const mx = (this.e.px[b.a] + this.e.px[b.b]) / 2;
        const my = (this.e.py[b.a] + this.e.py[b.b]) / 2;
        if (Math.hypot(mx - cx, my - cy) <= 4.5) {
          b.alive = false;
          this.e.broken.push(b);
        }
      }
      part.gone = true;
      count++;
      this.events.push({ type: 'tnt', x: cx, y: cy });
    }
    this.yard.parts = this.yard.parts.filter((p) => !p.gone);
    this.stats.detonated += count;
    return count;
  }

  // The ball smashes: on contact it shoves the beam's joints apart with its
  // own velocity, so structures break instead of the ball bouncing off.
  collideBall() {
    const ball = this.ball;
    if (!ball || ball.dragging) return;
    const e = this.e;
    const bx = e.px[ball.node], by = e.py[ball.node];
    const bvx = bx - e.ox[ball.node], bvy = by - e.oy[ball.node];
    for (const beam of e.beams) {
      if (!beam.alive || beam.vehicle) continue;
      const ax = e.px[beam.a], ay = e.py[beam.a];
      const cx = e.px[beam.b], cy = e.py[beam.b];
      const abx = cx - ax, aby = cy - ay;
      const len2 = abx * abx + aby * aby || 1e-9;
      let t = ((bx - ax) * abx + (by - ay) * aby) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = ax + abx * t, py = ay + aby * t;
      let dx = bx - px, dy = by - py;
      const d = Math.hypot(dx, dy);
      if (d < ball.radius + 0.15 && d > 1e-6) {
        // V3: a harder shove (was 0.6 push / 0.35 velocity transfer) — the
        // ball must break beams on contact instead of nudging them.
        const push = (ball.radius + 0.15 - d) * 0.9;
        const nx = dx / d, ny = dy / d;
        for (const n of [beam.a, beam.b]) {
          if (e.inv[n] === 0) continue;
          e.px[n] -= nx * push;
          e.py[n] -= ny * push;
          e.ox[n] -= bvx * 0.5;
          e.oy[n] -= bvy * 0.5;
        }
        e.ox[ball.node] += bvx * 0.12;
        e.oy[ball.node] += bvy * 0.12;
      }
    }
  }

  // V3: the nodes of the standing structure — everything reachable from a
  // pinned (founded) joint through ALIVE, non-vehicle beams. Flung debris,
  // the truck and the ball are not structure, so they no longer inflate
  // the height or the span when a blast or a quake throws them across the
  // yard (the v3 playtest caught a showcase "height" of 141.7 m — debris).
  _structureNodes() {
    const e = this.e;
    const ballNode = this.ball ? this.ball.node : -1;
    const ballPivot = this.ball ? this.ball.pivot : -1;
    const seen = new Set();
    const queue = [];
    for (let i = 0; i < e.px.length; i++) {
      if (e.dead[i] || e.inv[i] !== 0) continue;
      if (i === ballPivot) continue; // the crane pivot hangs at 17 m
      seen.add(i);
      queue.push(i);
    }
    const adj = new Map();
    for (const b of e.beams) {
      if (!b.alive || b.vehicle) continue;
      if (b.a === ballNode || b.b === ballNode) continue;
      if (!adj.has(b.a)) adj.set(b.a, []);
      if (!adj.has(b.b)) adj.set(b.b, []);
      adj.get(b.a).push(b.b);
      adj.get(b.b).push(b.a);
    }
    while (queue.length) {
      const n = queue.pop();
      for (const m of adj.get(n) || []) {
        if (!seen.has(m)) { seen.add(m); queue.push(m); }
      }
    }
    return seen;
  }

  spanPercent() {
    let maxX = -WORLD.gapHalf;
    for (const n of this._structureNodes()) {
      if (this.e.px[n] > maxX) maxX = this.e.px[n];
    }
    return Math.max(0, Math.min(100, ((maxX + WORLD.gapHalf) / (WORLD.gapHalf * 2)) * 100));
  }

  maxHeight() {
    let h = 0;
    for (const n of this._structureNodes()) {
      if (this.e.py[n] > h) h = this.e.py[n];
    }
    return h;
  }

  step(dt) {
    if (this.e.wind !== 0 && this.e.time > this.windUntil) this.e.wind = 0;
    this.tremor = Math.max(0, this.tremor - TREMOR.decayPerSec * dt);
    this.collideBall();
    // V3: a part whose beams are all dead is gone — the yard forgets it,
    // so the part count, the HUD and the render all show the collapse.
    // Without this, TNT "destroyed" beams that still counted as standing
    // parts (the v3 playtest caught parts 10 -> 10 after a detonation).
    this.yard.parts = this.yard.parts.filter((p) => p.beams.some((bi) => this.e.beams[bi].alive));
    this.stats.broken += this.e.broken.length;
    if (this.e.broken.length > 0) {
      const b = this.e.broken[0];
      this.events.push({
        type: 'break',
        x: (this.e.px[b.a] + this.e.px[b.b]) / 2,
        y: (this.e.py[b.a] + this.e.py[b.b]) / 2,
        n: this.e.broken.length,
      });
    }
    // V3: judge a quake once the shaking stops. A tower challenge gets a
    // pass/fail panel; other challenges get a one-line verdict.
    if (this.quakeEval && this.e.time > this.quakeEval.until) {
      const q = this.quakeEval;
      this.quakeEval = null;
      const h = this.maxHeight();
      if (q.challengeId === 'tower') {
        const stood = h >= CHALLENGES.tower.targetHeight - 0.5;
        this.result = {
          title: stood ? '★ TOWER STOOD!' : '✖ TOWER FELL!',
          points: 0,
          lines: stood
            ? [`Still ${h.toFixed(1)} m after quake level ${q.level}.`, 'The tower survived.']
            : [`Only ${h.toFixed(1)} m left after quake level ${q.level}.`, 'Build wider at the base, lighter at the top.'],
        };
        this.events.push({ type: 'quake-verdict', stood });
      } else {
        const s = this.spanPercent();
        this.events.push({
          type: 'quake-note',
          text: s < q.spanBefore - 5
            ? `Quake level ${q.level} damaged the bridge — span ${Math.round(s)}%.`
            : `Quake level ${q.level} — the bridge held at ${Math.round(s)}% span.`,
        });
      }
    }
    // Truck crossed the far bank?
    if (this.truck && !this.crossed) {
      const xs = this.truck.body.map((n) => this.e.px[n]);
      const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
      if (cx > WORLD.gapHalf + 2.5) {
        this.crossed = true;
        this.stopTruck();
        const spent = this.yard.spent;
        const points = 1000 + 2 * Math.max(0, this.challenge.budget - spent);
        this.result = {
          title: '★ TRUCK CROSSED!',
          points,
          lines: [
            `${points} pts`,
            `${this.stats.broken} parts broken`,
            `$${spent} spent of $${this.challenge.budget}`,
            'The truck is parked on the far bank.',
          ],
        };
        this.events.push({ type: 'crossed', points });
      } else {
        // V3: the truck is lost — it fell into the canyon or was wrecked.
        // The v2 game let it vanish into the dark with no word at all.
        // The riverbed sits at y = -7, so "below -8" never fires: a truck
        // in the canyon is lost once its centre drops below deck level.
        const ys = this.truck.body.map((n) => this.e.py[n]);
        const cy = ys.reduce((a, b) => a + b, 0) / ys.length;
        const dead = this.truck.body.every((n) => this.e.dead[n]);
        const inCanyon = Math.abs(cx) < WORLD.gapHalf;
        if (!this.failed && (dead || (inCanyon && cy < -2))) {
          this.failed = true;
          this.stopTruck();
          this.result = {
            title: '✖ TRUCK LOST!',
            points: 0,
            lines: [
              'The bridge gave way under the truck.',
              'Brace it — one diagonal per panel — or build it in steel.',
            ],
          };
          this.events.push({ type: 'failed' });
        }
      }
    }
  }

  takeEvents() {
    const evs = this.events;
    this.events = [];
    return evs;
  }
}
