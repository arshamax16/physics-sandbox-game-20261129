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
import { PARTS } from './config.js';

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
    audio.click();
  },
  onAction(id) { doAction(id); },
  onPreset(id) {
    if (id === 'tower') yard.demoTower(-13, 0, 5);
    if (id === 'bridge') yard.demoBridge();
    audio.place();
  },
});
game.ui = ui;

function canAfford(cost) {
  return yard.spent + cost <= tools.challenge.budget;
}

function placeBeam(kind, x1, y1, x2, y2) {
  if (Math.hypot(x2 - x1, y2 - y1) < 0.5) return;
  if (!canAfford(PARTS[kind].cost)) return;
  const part = yard.beamBetween(kind, x1, y1, x2, y2);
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
    tools.fireQuake(2);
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
    game.reset();
    yard.demoTower(-13, 0, 6);
    yard.demoBridge();
    yard.addTnt(-13, 1.2);
    tools.spawnBall();
    tools.fireQuake(3);
    audio.boom();
  } else if (id === 'reset') {
    game.reset();
    audio.click();
  }
}

new Input(canvas, renderer, {
  currentTool: () => ui.tool,
  ballNear(x, y) {
    if (!tools.ball) return false;
    const e = engine;
    const dx = e.px[tools.ball.node] - x;
    const dy = e.py[tools.ball.node] - y;
    return dx * dx + dy * dy < 2.25;
  },
  onPointerDown() { audio.ensure(); },
  onBuild(x2, y2, x1, y1) {
    const tool = ui.tool;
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
    } else if (tool === 'eraser') {
      yard.eraseAt(x1, y1);
      audio.click();
    }
  },
  onBuildHover(x2, y2, x1, y1) {
    const tool = ui.tool;
    if (tool === 'wood' || tool === 'steel' || tool === 'rope') {
      renderer.showGhost(x1, y1, x2, y2, canAfford(PARTS[tool].cost));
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
      renderer.spawnSparks(ev.x, ev.y, 60);
      renderer.spawnDust(ev.x, ev.y, 10, 2.5);
      renderer.shake = 1.2;
      audio.boom();
    } else if (ev.type === 'quake' || ev.type === 'tremor-quake') {
      renderer.shake = 1.0;
      audio.quake();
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
