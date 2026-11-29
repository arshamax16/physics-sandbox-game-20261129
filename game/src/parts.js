// parts.js — the part factory. Beams, wheels, blocks, TNT, ropes, the truck
// and the showcase presets. One diagonal per panel, always: a box with both
// diagonals is over-constrained and the solver shakes it apart.
import { PARTS, WORLD, TRUCK } from './config.js';

export class Yard {
  constructor(engine) {
    this.e = engine;
    this.parts = [];   // {kind, nodes, beams, cost, tnt?}
    this.spent = 0;
  }

  nodeAt(x, y) {
    const e = this.e;
    for (let i = 0; i < e.px.length; i++) {
      if (e.dead[i]) continue;
      const dx = e.px[i] - x, dy = e.py[i] - y;
      if (dx * dx + dy * dy < 0.09) return i;   // reuse a joint within 0.3 m
    }
    // A joint set down on solid ground is bolted to it: bridge abutments,
    // tower foundations, anything founded on a bank stays founded. Without
    // this a bridge deck is a free-floating chain and falls into the canyon
    // as one rigid piece the moment the truck reaches it.
    const founded = Math.abs(x) >= WORLD.gapHalf && Math.abs(y) <= 0.26;
    return e.addParticle(x, y, { pinned: founded });
  }

  beamBetween(kind, ax, ay, bx, by, opts = {}) {
    const a = this.nodeAt(ax, ay);
    const b = this.nodeAt(bx, by);
    if (a === b) return null;
    const spec = PARTS[kind];
    const id = this.e.addBeam(a, b, {
      breakStrain: spec.breakStrain,
      kind,
      vehicle: !!opts.vehicle,
    });
    const part = { kind, nodes: [a, b], beams: [id], cost: spec.cost };
    this.parts.push(part);
    this.spent += spec.cost;
    return part;
  }

  // A rigid box: 4 edge beams + ONE diagonal. Never two.
  box(kind, x, y, w, h, opts = {}) {
    const n = [
      this.nodeAt(x, y), this.nodeAt(x + w, y),
      this.nodeAt(x + w, y + h), this.nodeAt(x, y + h),
    ];
    const spec = PARTS[kind];
    const beams = [];
    const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]];
    for (const [a, b] of edges) {
      beams.push(this.e.addBeam(n[a], n[b], {
        breakStrain: spec.breakStrain, kind, vehicle: !!opts.vehicle,
      }));
    }
    const part = { kind, nodes: n, beams, cost: spec.cost };
    this.parts.push(part);
    this.spent += spec.cost;
    return part;
  }

  addWheel(x, y) {
    const i = this.e.addParticle(x, y, { wheel: true, mass: 2 });
    const part = { kind: 'wheel', nodes: [i], beams: [], cost: PARTS.wheel.cost };
    this.parts.push(part);
    this.spent += PARTS.wheel.cost;
    return part;
  }

  addTnt(x, y) {
    // V3: a 1.0 m crate (was 0.8) so the TNT reads on the yard at a glance.
    const part = this.box('tnt', x - 0.5, y - 0.5, 1.0, 1.0);
    part.tnt = true;
    part.cx = x; part.cy = y;
    return part;
  }

  addRope(ax, ay, bx, by) {
    const a = this.nodeAt(ax, ay);
    const b = this.nodeAt(bx, by);
    if (a === b) return null;
    const id = this.e.addBeam(a, b, {
      breakStrain: PARTS.rope.breakStrain, kind: 'rope', rope: true,
    });
    const part = { kind: 'rope', nodes: [a, b], beams: [id], cost: PARTS.rope.cost };
    this.parts.push(part);
    this.spent += PARTS.rope.cost;
    return part;
  }

  // Bolt an existing joint to the ground (inverse mass 0). The launch ramp's
  // crest gets this: a ski-jump lip must not fold under the truck.
  pinAt(x, y) {
    const e = this.e;
    for (let i = 0; i < e.px.length; i++) {
      if (e.dead[i]) continue;
      const dx = e.px[i] - x, dy = e.py[i] - y;
      if (dx * dx + dy * dy < 0.09) {
        e.inv[i] = 0;
        return i;
      }
    }
    return -1;
  }

  eraseAt(x, y, r = 1.2) {
    // V3: erase by distance to the beam SEGMENT, not just its endpoints.
    // The v2 test only hit near a joint, so clicking the middle of a long
    // beam erased nothing and the eraser read as broken.
    let removed = 0;
    for (const p of this.parts) {
      if (p.gone) continue;
      let hit = false;
      if (p.nodes.length === 4) {
        // Block (stone / TNT): centre test, or any edge segment.
        let cx = 0, cy = 0;
        for (const n of p.nodes) { cx += this.e.px[n]; cy += this.e.py[n]; }
        cx /= 4; cy /= 4;
        if (Math.hypot(cx - x, cy - y) < 1.0) hit = true;
      }
      if (!hit) {
        for (const b of p.beams) {
          const beam = this.e.beams[b];
          if (!beam.alive) continue;
          if (this.segDist(x, y, beam) < 0.7) { hit = true; break; }
        }
      }
      if (!hit) continue;
      p.gone = true;
      for (const b of p.beams) this.e.beams[b].alive = false;
      removed++;
    }
    this.parts = this.parts.filter((p) => !p.gone);
    return removed;
  }

  // Distance from a point to a beam's segment.
  segDist(x, y, beam) {
    const e = this.e;
    const ax = e.px[beam.a], ay = e.py[beam.a];
    const bx = e.px[beam.b], by = e.py[beam.b];
    const abx = bx - ax, aby = by - ay;
    const len2 = abx * abx + aby * aby || 1e-9;
    let t = ((x - ax) * abx + (y - ay) * aby) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(x - (ax + abx * t), y - (ay + aby * t));
  }

  clear() {
    this.parts = [];
    this.spent = 0;
  }

  // The test truck: a steel chassis on two wheels. Each wheel hangs from TWO
  // body points (A-arms) so the body stays level under acceleration — one
  // strut per wheel lets it squat nose-down. All truck beams are flagged
  // vehicle so the wheels never collide with their own chassis.
  buildTruck(x, y, dir = 1) {
    const e = this.e;
    const s = TRUCK.wheelRadius;
    const body = [
      e.addParticle(x - 1.3, y + 0.7, { mass: 7 }),
      e.addParticle(x + 1.3, y + 0.7, { mass: 7 }),
      e.addParticle(x + 1.3, y + 1.4, { mass: 4 }),
      e.addParticle(x - 1.3, y + 1.4, { mass: 4 }),
    ];
    const beams = [];
    // The truck is the test vehicle, not the test subject: its own beams get
    // a generous break strain so the truck survives its own driving. Only the
    // player's structure is supposed to break.
    const tough = 0.25;
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]]) {
      beams.push(e.addBeam(body[a], body[b], { breakStrain: tough, kind: 'steel', vehicle: true }));
    }
    const wheels = [];
    for (const wx of [x - 0.85, x + 0.85]) {
      const w = e.addParticle(wx, y + s, { wheel: true, mass: 4 });
      wheels.push(w);
      // A-arms: two steel links from the body down to each wheel.
      const near = wx < x ? [0, 3] : [1, 2];
      for (const bi of near) {
        beams.push(e.addBeam(body[bi], w, { breakStrain: tough, kind: 'steel', vehicle: true }));
      }
    }
    return { body, wheels, beams, dir, x, y };
  }

  // Showcase presets — one click, a yard that reads instantly.
  demoTower(cx, baseY = 0, floors = 5) {
    const made = [];
    for (let f = 0; f < floors; f++) {
      const w = 2.4 - f * 0.2;
      const kind = f % 2 === 0 ? 'stone' : 'wood';
      made.push(this.box(kind, cx - w / 2, baseY + f * 1.2, w, 1.2));
    }
    return made;
  }

  // A proper bridge: deck beams on top, truss triangles hanging UNDER the
  // road — a truss above the deck puts verticals in the driving line.
  // The deck sits flush at y=0 so its end joints found on the banks (pinned
  // by nodeAt) and a wheel rolling on the ground meets no step at all.
  demoBridge(deckY = 0) {
    const made = [];
    const step = 2;
    for (let x = -WORLD.gapHalf; x < WORLD.gapHalf; x += step) {
      made.push(this.beamBetween('steel', x, deckY, x + step, deckY));
      // Under-truss: triangle below each deck panel, one diagonal each.
      made.push(this.beamBetween('wood', x, deckY, x + step / 2, deckY - 1.6));
      made.push(this.beamBetween('wood', x + step, deckY, x + step / 2, deckY - 1.6));
    }
    // Bank anchors so the deck cannot slide off.
    made.push(this.beamBetween('steel', -WORLD.gapHalf - 2, 0, -WORLD.gapHalf, deckY));
    made.push(this.beamBetween('steel', WORLD.gapHalf, deckY, WORLD.gapHalf + 2, 0));
    return made;
  }

  // Probe bridges: a steel deck + under-truss on 2 m panels (strong) vs a
  // bare wood deck on 3 m panels (weak). The weak one fails by geometry, not
  // by fudged material numbers: a long unsupported span sags until it snaps.
  probeBridge(strong, deckY = 0) {
    const made = [];
    const kind = strong ? 'steel' : 'wood';
    const step = strong ? 2 : 3;
    for (let x = -WORLD.gapHalf; x < WORLD.gapHalf; x += step) {
      made.push(this.beamBetween(kind, x, deckY, x + step, deckY));
      if (strong) {
        made.push(this.beamBetween('wood', x, deckY, x + step / 2, deckY - 1.6));
        made.push(this.beamBetween('wood', x + step, deckY, x + step / 2, deckY - 1.6));
      }
    }
    return made;
  }
}
