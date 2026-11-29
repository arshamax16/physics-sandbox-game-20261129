// main.js — boot + wiring. Owns the game object, the fixed-timestep loop,
// every toolbar action, and the __girder hook the screenshot harness uses.
import { Engine } from './physics.js';
import { Yard } from './parts.js';
import { Tools } from './tools.js';
import { Renderer } from './render.js';
import { createUI } from './ui.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { stageShot } from './shots.js';
import { PARTS, WORLD } from './config.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const audio = new SoundBank();

let engine = new Engine();
let yard = new Yard(engine);
let tools = new Tools(engine, yard);

const game = {
  get engine() { return engine; },
  get yard() { return yard; },
  get tools() { return tools; },
  renderer,
  audio,
  ui: null,
  reset() {
    engine = new Engine();
    yard = new Yard(engine);
    tools.bind(engine, yard);
    renderer.resetMeshes();
    game.frozen = false;
    if (game.ui) game.ui.showResult(null);
  },
  frozen: false,
};

const ui = createUI({
  onTool(id) {
    ui.setTool(id);
    audio.click();
  },
  onChallenge(id) {
    tools.selectChallenge(id);
    ui.setChallenge(id);
    // V3: the tower challenge is judged at quake level 3.
    quakeLevel = id === 'tower' ? 3 : 2;
    ui.setQuakeLevel(quakeLevel);
    // V3: a fresh yard + budget per challenge. The v2 yard (bridge,
    // budget, span) leaked across tabs and misled the player.
    game.reset();
    audio.click();
  },
  onQuakeLevel(level) {
    quakeLevel = level;
    ui.setQuakeLevel(level);
    audio.click();
  },
  onAction(id) { doAction(id); },
  onPreset(id) {
    const before = yard.parts.length;
    if (id === 'tower') yard.demoTower(-13, 0, 10); // V3: 10 floors = 12 m, the tower target
    if (id === 'bridge') yard.demoBridge();
    tools.addTremor(yard.parts.length - before);
    audio.place();
  },
});
game.ui = ui;

// V3: the quake level the Q key / Quake button fires. Tower defaults to 3.
let quakeLevel = 2;

function canAfford(cost) {
  return yard.spent + cost <= tools.challenge.budget;
}

// V3: the nearest build joint (a beam endpoint or a pinned founded node)
// within 1 m of a point, as a particle INDEX, or null. Joints are what
// beams attach to.
function nearestJointIndex(x, y) {
  const ends = new Set();
  for (const b of engine.beams) {
    if (!b.alive) continue;
    ends.add(b.a); ends.add(b.b);
  }
  let best = null, bestD = 1.0;
  for (let i = 0; i < engine.px.length; i++) {
    if (engine.dead[i]) continue;
    if (engine.inv[i] !== 0 && !ends.has(i)) continue;
    const d = Math.hypot(engine.px[i] - x, engine.py[i] - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

function nearestJoint(x, y) {
  const i = nearestJointIndex(x, y);
  return i === null ? null : { x: engine.px[i], y: engine.py[i] };
}

// V3: the LIVE position of a grabbed joint. A beam attaches to the joint
// you grabbed, wherever it has swayed to by release time — the v3
// playtest showed a press-point anchor going stale while an unbraced beam
// toppled, so the drag silently became an orbit instead of a beam.
function anchorPos(idx) {
  if (idx === null || idx === undefined) return null;
  if (engine.dead[idx]) return null;
  return { x: engine.px[idx], y: engine.py[idx] };
}

// V3: a valid build anchor — an existing joint, or a point on a bank, which
// founds a new joint on the ground line. Anything else is not an anchor:
// a beam from mid-air to mid-air is a beam to nowhere.
function anchorAt(x, y) {
  const j = nearestJoint(x, y);
  if (j) return j;
  if (Math.abs(x) >= WORLD.gapHalf && Math.abs(y) <= 0.5) return { x, y: 0 };
  return null;
}

function placeBeam(kind, x1, y1, x2, y2) {
  if (Math.hypot(x2 - x1, y2 - y1) < 0.5) return;
  // V3: a beam must START at a joint or a bank. The far end may be a
  // joint (it snaps to it) or a free point, which becomes a new joint —
  // that is how a structure grows upward. The v2 game charged $5 for a
  // drag that started in empty space and ended in the canyon; now such a
  // drag orbits instead and places nothing.
  const a = anchorAt(x1, y1);
  if (!a) {
    ui.toast('Beams start at a glowing joint — drag from a joint, not from empty space.');
    return;
  }
  const b = nearestJoint(x2, y2) || { x: x2, y: y2 };
  if (!canAfford(PARTS[kind].cost)) {
    ui.toast('Not enough budget left for that beam.');
    return;
  }
  const part = yard.beamBetween(kind, a.x, a.y, b.x, b.y);
  if (part) {
    tools.notePlaced(PARTS[kind].cost);
    audio.place();
  }
}

function doAction(id) {
  audio.ensure();
  if (id === 'truck') {
    if (!tools.truck) tools.spawnTruck();
    audio.click();
  } else if (id === 'ball') {
    tools.spawnBall();
    audio.click();
  } else if (id === 'quake') {
    tools.fireQuake(quakeLevel);
    renderer.shake = 1.0;
    audio.quake();
  } else if (id === 'wind') {
    tools.gust();
    audio.click();
  } else if (id === 'tnt') {
    if (tools.detonateAllTnt() > 0) {
      renderer.shake = 1.4;
      audio.boom();
    }
  } else if (id === 'showcase') {
    // V3: a showcase that actually smashes. Ten-floor tower, bridge, TNT
    // at the tower base, the ball swung in, quake level 3 — and the TNT
    // detonated at once, so the tower visibly comes down. The v2 version
    // placed the TNT but never lit it, and the tower stood there.
    game.reset();
    yard.demoTower(-13, 0, 10);
    yard.demoBridge();
    yard.addTnt(-13, 1.2);
    yard.addTnt(-11.5, 1.2);
    tools.spawnBall();
    tools.dragBall(6, 12);
    tools.releaseBall();
    tools.fireQuake(3);
    tools.detonateAllTnt();
    renderer.shake = 1.6;
    audio.boom();
  } else if (id === 'reset') {
    game.reset();
    audio.click();
  }
}

new Input(canvas, renderer, {
  currentTool: () => ui.tool,
  anchorNode(x, y) { return nearestJointIndex(x, y); },
  anchorPos(idx) { return anchorPos(idx); },
  onBank(x, y) { return Math.abs(x) >= WORLD.gapHalf && Math.abs(y) <= 0.5; },
  ballNear(x, y) {
    if (!tools.ball) return false;
    const e = engine;
    const dx = e.px[tools.ball.node] - x;
    const dy = e.py[tools.ball.node] - y;
    return dx * dx + dy * dy < 4.0;   // V3: generous 2 m grab radius
  },
  onPointerDown() { audio.ensure(); },
  onHover(x, y) {
    if (x === null || x === undefined) {
      renderer.setHoverJoint(null);
      renderer.showEraseRing(null);
      return;
    }
    const tool = ui.tool;
    if (tool === 'eraser') {
      renderer.setHoverJoint(null);
      renderer.showEraseRing(x, y);
      return;
    }
    renderer.showEraseRing(null);
    const j = nearestJoint(x, y);
    renderer.setHoverJoint(j);
  },
  onErase(x, y) {
    const n = yard.eraseAt(x, y);
    if (n > 0) {
      renderer.spawnDust(x, y, 3, 1);
      audio.click();
    }
  },
  onCloseResult() { ui.showResult(null); },
  onBuild(x2, y2, x1, y1, anchor) {
    const tool = ui.tool;
    // V3: the beam starts at the LIVE position of the joint grabbed at
    // press time — the joint may have swayed while the drag ran.
    if (anchor !== null && anchor !== undefined && (tool === 'wood' || tool === 'steel' || tool === 'rope')) {
      const p = anchorPos(anchor);
      if (p) { x1 = p.x; y1 = p.y; }
    }
    if (tool === 'wood' || tool === 'steel') placeBeam(tool, x1, y1, x2, y2);
    else if (tool === 'rope') {
      if (Math.hypot(x2 - x1, y2 - y1) < 0.5 || !canAfford(PARTS.rope.cost)) return;
      if (yard.addRope(x1, y1, x2, y2)) { tools.notePlaced(PARTS.rope.cost); audio.place(); }
    } else if (tool === 'wheel') {
      if (!canAfford(PARTS.wheel.cost)) return;
      yard.addWheel(x1, y1);
      tools.notePlaced(PARTS.wheel.cost);
      audio.place();
    } else if (tool === 'stone') {
      if (!canAfford(PARTS.stone.cost)) return;
      yard.box('stone', x1 - 0.6, y1 - 0.6, 1.2, 1.2);
      tools.notePlaced(PARTS.stone.cost);
      audio.place();
    } else if (tool === 'tnt') {
      if (!canAfford(PARTS.tnt.cost)) return;
      yard.addTnt(x1, y1);
      tools.notePlaced(PARTS.tnt.cost);
      audio.place();
    }
    // V3: the eraser works by dragging (onErase) — nothing to do on release.
  },
  onBuildHover(x2, y2, x1, y1, anchor) {
    const tool = ui.tool;
    if (tool === 'wood' || tool === 'steel' || tool === 'rope') {
      // V3: the ghost seats on the LIVE start anchor and snaps its far end
      // to a joint when one is near — green only when the drag started on
      // a joint and the budget covers it, red otherwise.
      if (anchor !== null && anchor !== undefined) {
        const p = anchorPos(anchor);
        if (p) { x1 = p.x; y1 = p.y; }
      }
      const a = anchorAt(x1, y1);
      const b = nearestJoint(x2, y2) || { x: x2, y: y2 };
      const ok = !!a && canAfford(PARTS[tool].cost);
      renderer.showGhost(a ? a.x : x1, a ? a.y : y1, b.x, b.y, ok);
    }
  },
  onBuildEnd() { renderer.hideGhost(); },
  onBallDrag(x, y) { tools.dragBall(x, y); },
  onBallRelease() { tools.releaseBall(); },
  onTool(id) { ui.setTool(id); audio.click(); },
  onAction(id) { doAction(id); },
});

function consumeEvents() {
  for (const ev of tools.takeEvents()) {
    if (ev.type === 'break') {
      renderer.spawnDust(ev.x, ev.y, Math.min(ev.n, 4) * 2, 1.5);
      audio.breakBeam();
    } else if (ev.type === 'tnt') {
      // V3: a real explosion — flash, sparks, dust, shake — not a puff.
      renderer.spawnBlast(ev.x, ev.y);
      renderer.shake = 1.4;
      audio.boom();
    } else if (ev.type === 'quake' || ev.type === 'tremor-quake') {
      renderer.shake = 1.0;
      audio.quake();
      if (ev.type === 'tremor-quake') ui.toast('⚠ TREMOR! The ground shakes on its own!');
    } else if (ev.type === 'wind') {
      ui.toast('≫ Wind gust!');
    } else if (ev.type === 'quake-verdict') {
      ui.showResult(tools.result);
      audio.quake();
    } else if (ev.type === 'quake-note') {
      ui.toast(ev.text);
    } else if (ev.type === 'failed') {
      // V3: the truck fell — say so, instead of letting it vanish silently.
      ui.showResult(tools.result);
      audio.breakBeam();
    } else if (ev.type === 'crossed') {
      ui.showResult(tools.result);
      audio.win();
    }
  }
}

function resize() {
  renderer.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);
resize();
renderer.setView('play');

let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  const step = 1 / 60;
  let n = 0;
  // Frozen while a staged screenshot sits: render, don't simulate.
  while (!game.frozen && acc >= step && n < 5) {
    engine.step(step);
    tools.step(step);
    acc -= step;
    n++;
  }
  if (game.frozen) acc = 0;
  consumeEvents();
  renderer.env.update(dt, now / 1000);
  renderer.syncParts(engine, yard);
  renderer.syncJoints(engine, yard);
  renderer.syncTruck(tools.truck, engine);
  renderer.syncBall(tools.ball, engine);
  renderer.updateFx(dt);
  renderer.updateCamera(dt);
  ui.update({
    spent: yard.spent,
    budget: tools.challenge.budget,
    parts: yard.parts.length,
    span: tools.spanPercent(),
    height: tools.maxHeight(),
    tremor: tools.tremor,
  });
  renderer.render();
}
requestAnimationFrame(frame);

// Screenshot harness hook: stage(name) runs a deterministic scene, then the
// harness screenshots the canvas. No network, no wall clock in the staging.
window.__girder = {
  stage(name) { return stageShot(name, game); },
  game,
};
window.__girderReady = true;
