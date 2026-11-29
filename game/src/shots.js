// shots.js — deterministic staged scenes for the four screenshots. Each stage
// rebuilds the yard from a fixed seed, plays the physics forward a fixed
// number of 1/60 s steps, and leaves the camera on the money shot. No
// wall-clock input anywhere: the same stage renders the same frame forever.
import { WORLD } from './config.js';

function stepMany(game, n) {
  for (let i = 0; i < n; i++) {
    game.engine.step(1 / 60);
    game.tools.step(1 / 60);
    drainEvents(game);
  }
}

function drainEvents(game) {
  for (const ev of game.tools.takeEvents()) {
    if (ev.type === 'break') game.renderer.spawnDust(ev.x, ev.y, 3, 1.5);
    if (ev.type === 'tnt') {
      game.renderer.spawnSparks(ev.x, ev.y, 60);
      game.renderer.spawnDust(ev.x, ev.y, 10, 2.5);
      game.renderer.shake = 1.2;
    }
    if (ev.type === 'quake') game.renderer.shake = 1.0;
    if (ev.type === 'crossed') game.audio.win();
  }
  game.renderer.updateFx(1 / 60);
}

function settle(game, n = 30) {
  stepMany(game, n);
  game.renderer.syncParts(game.engine, game.yard);
  game.renderer.syncTruck(game.tools.truck, game.engine);
  game.renderer.syncBall(game.tools.ball, game.engine);
  game.renderer.updateCamera(1 / 60);
  game.renderer.render();
  game.frozen = true;   // hold the staged moment for the screenshot
}

export function stageShot(name, game) {
  game.reset();
  const { engine, yard, tools, renderer } = game;
  // FIX ROUND 5: the build-light rig is shot-local — all four stages share
  // one page in shots.mjs, so it starts OFF for every stage and only the
  // build branch turns it on. Otherwise it would leak into truck/result.
  renderer.setBuildLights(false);

  if (name === 'cover') {
    // Tower mid-fold under quake at dusk, TNT going off at its base, the
    // crane ball swinging through — the wow shot.
    // FIX ROUND 3 (iter 2): the far tower at x=10 fell outside the ~39°
    // horizontal half-FOV — it was never in frame, so it is dropped. The
    // tower at -13 folded left and slid behind the toolbar at dist 17, so
    // the camera pulls back to dist 18 and aims at tx -8 (tower ~16° left
    // of centre). A higher pitch (0.32) looks down on the yard: the canyon
    // wall foreshortens to a thin band and the far-bank floor shows.
    // V3: the cover stays at 6 floors — the 10-floor tower was tried twice
    // (dist 18 and dist 22) and both times its collapse threw a dark slab
    // across the frame. The 12 m tower is the in-game Demo Tower preset;
    // the cover is a beauty shot and the 6-floor fold reads better.
    yard.demoTower(-13, 0, 6);
    yard.demoBridge();
    yard.addTnt(-13, 1.2);
    yard.addTnt(-11.5, 1.2);
    tools.spawnBall();
    tools.dragBall(4, 12);
    tools.releaseBall();
    tools.fireQuake(3);
    tools.tremor = 88;
    stepMany(game, 30);
    tools.detonateAllTnt();
    stepMany(game, 30);
    // Foreground props, placed after the blast so they are not detonated:
    // TNT crates by the bridge approach and the truck parked on the near
    // bank. buildTruck directly (no drive) so it sits still for the shot;
    // assigning it to tools.truck is what syncTruck renders.
    yard.addTnt(-4, 0.4);
    yard.addTnt(-2.6, 0.4);
    tools.truck = yard.buildTruck(-9.5, 0, 1);
    renderer.setView('cover');
    renderer.orbit.dist = 18;
    renderer.orbit.tx = -8;
    renderer.orbit.ty = 4.0;
    renderer.orbit.yaw = -0.16;
    renderer.orbit.pitch = 0.32;
    settle(game, 10);
    return { title: 'cover — tower folding under quake + TNT at dusk' };
  }

  if (name === 'build') {
    // Bridge going up from both banks, ghost beam showing the next span,
    // floodlights on, skyline behind.
    // FIX ROUND 3: shot 2 was mostly empty canyon wall + bare floor — the
    // build was a few thin beams. Build MORE of it (full under-truss both
    // sides, only the middle span left) and bring the camera in (dist 20
    // -> 12) so the bridge dominates the frame. A second wheel rests on
    // the deck for scale.
    for (let x = -WORLD.gapHalf; x < 0; x += 2) {
      yard.beamBetween('steel', x, 0, x + 2, 0);
      yard.beamBetween('wood', x, 0, x + 1, -1.6);
      yard.beamBetween('wood', x + 2, 0, x + 1, -1.6);
    }
    for (let x = 2; x < WORLD.gapHalf; x += 2) {
      yard.beamBetween('steel', x, 0, x + 2, 0);
      yard.beamBetween('wood', x, 0, x + 1, -1.6);
      yard.beamBetween('wood', x + 2, 0, x + 1, -1.6);
    }
    // FIX ROUND 4 (iter 2): the deck alone is a 0.16 m dark bar — nearly
    // invisible from any angle — and the 1.6 m under-truss is only ~20% of
    // the frame at dist 9. Build the bridge as a THROUGH-TRUSS: a steel
    // top chord at y=+1.8 with wood verticals + diagonals above the deck,
    // so the structure is 3.4 m tall (y -1.6..+1.8) and reads as a real
    // bridge under construction. The top chord leaves the same 0..2 gap as
    // the deck; the verticals at x=0 and x=2 frame the gap, and the
    // diagonals slope toward the gap, so the ghost beam seats visibly
    // between posts with structure above and below it. One diagonal per
    // panel, as always — a box with both diagonals shakes itself apart.
    for (let x = -WORLD.gapHalf; x < 0; x += 2) {
      yard.beamBetween('steel', x, 1.8, x + 2, 1.8);
      yard.beamBetween('wood', x, 0, x, 1.8);
      yard.beamBetween('wood', x, 0, x + 2, 1.8);
    }
    for (let x = 2; x < WORLD.gapHalf; x += 2) {
      yard.beamBetween('steel', x, 1.8, x + 2, 1.8);
      yard.beamBetween('wood', x + 2, 0, x + 2, 1.8);
      yard.beamBetween('wood', x + 2, 0, x, 1.8);
    }
    yard.beamBetween('wood', 0, 0, 0, 1.8);
    yard.beamBetween('wood', 2, 0, 2, 1.8);
    // FIX ROUND 6: the user asked "kok ada roda nya?" — the pinned prop
    // wheels read as wheels ON the bridge, which makes no story sense in a
    // "building a bridge" shot. Remove them and stage a PILE OF BEAMS on
    // the far bank instead: construction materials waiting to be placed.
    // The near bank is NOT an option — the probe (work-v2/probe-pile.mjs,
    // calibrated against the fix-5 render: wheels at (-2.5,0.55)->(411,449)
    // and (3.5,0.55)->(933,425)) shows the near bank (x<=-6) projects off
    // the left edge / behind the toolbar (x=-6.5 -> screen x=7), while the
    // far bank (x 6.4..7.6) lands at screen x ~1149..1240, y ~400..450,
    // clear of the toolbar and the frame edge. Four horizontal bars,
    // tapering, pinned (inv=0) so they sit still through the settle steps;
    // the bottom bar's nodes are founded anyway (|x|>=6, |y|<=0.26). No
    // shared nodes with the deck/truss (nearest truss node (6,0) is 0.5 m
    // away), so the pile loads nothing.
    // SPACING TRAP (found by probing, work-v2/probe-pile2.mjs): nodeAt
    // reuses any joint within 0.3 m. The first attempt stacked the bars
    // 0.28 m apart, so bars 1+2 collapsed onto the SAME two nodes [19,20]
    // and the render showed 3 bands with big gaps instead of a 4-bar pile.
    // Vertical spacing here is 0.35 m (endpoint distance 0.364 m > 0.3 m),
    // so every bar keeps its own nodes.
    const pile = [
      yard.beamBetween('wood', 6.5, 0.12, 7.7, 0.12),
      yard.beamBetween('wood', 6.6, 0.47, 7.6, 0.47),
      yard.beamBetween('steel', 6.7, 0.82, 7.5, 0.82),
      yard.beamBetween('wood', 6.9, 1.17, 7.3, 1.17),
    ];
    for (const p of pile) for (const n of p.nodes) engine.inv[n] = 0;
    yard.beamBetween('steel', -WORLD.gapHalf - 2, 0, -WORLD.gapHalf, 0);
    // FIX ROUND 4: the ghost beam must SEAT in the gap — overlap the deck
    // ends by 0.3 m each side so it reads as the next piece to place, not
    // a green plank floating over empty canyon.
    renderer.showGhost(-0.3, 0, 2.3, 0, true);
    tools.tremor = 55;
    stepMany(game, 20);
    // FIX ROUND 4 (iter 2): iter 1 (dist 4.5, pitch -0.06, camera inside
    // the canyon looking up) was WORSE — the deck sat edge-on against the
    // dark towers and vanished, the right wheel became a giant black donut
    // floating in the sky, and the wall still owned the right 40%. The
    // camera is NOT the main lever: the deck is a 0.16 m dark bar. With
    // the 3.4 m through-truss above, dist 7.5 frames the structure at
    // ~50% of frame height (top chord ~160px, truss apex ~568px) against
    // the skyline, the deck spans the full width, and the wheels read at
    // sane scale (~16% of frame height).
    // FIX ROUND 5: the user still cannot tell what shot 2 IS — "kosong
    // gelap gitu". The truss is there but the frame is dark: bottom ~35%
    // is the black river, right ~35% the dark cliff, the wood is dark
    // brown on dark buildings, the wheels black on dark. Two changes:
    // (1) the build-light rig (warm front light + glow pools, render.js
    // setBuildLights) — it lights the camera-facing shadow side and the
    // canyon bottom; (2) camera higher and looking down (dist 9.5,
    // ty 1.0, pitch 0.26 — like the cover shot's 0.32, which foreshortens
    // the wall to a thin band and shows lit bank floor at the bottom
    // instead of the river void). The truss is 3.4 m tall, so it still
    // reads at this pitch; the deck + ghost beam are seen slightly from
    // above, which seats the ghost beam visibly ON the deck line.
    renderer.setBuildLights(true);
    renderer.setView('build');
    renderer.orbit.dist = 9.5;
    renderer.orbit.tx = 0;
    renderer.orbit.ty = 1.0;
    renderer.orbit.yaw = -0.15;
    renderer.orbit.pitch = 0.26;
    settle(game, 10);
    return { title: 'build — bridge rising over the canyon, ghost beam, dusk' };
  }

  if (name === 'truck') {
    // Full bridge, truck launched off a ramp — caught mid-air over the
    // sagging deck, ball mid-swing behind it.
    yard.demoBridge();
    // Weak mid-deck: two wood panels that sag under the truck.
    yard.beamBetween('wood', -1, 0, 1, 0);
    // Ski-jump ramp on the left bank: a steep lip the truck launches off.
    // No down-slope and no support strut in the driving line — the truck
    // flies the gap instead of rolling down the other side. The crest is
    // bolted and both feet are founded, so the lip cannot fold. The lip is
    // 1.8 m, not 2.5: at 2.5 the truck stalls on the slope (gravity beats
    // the drive) and rolls back instead of launching.
    yard.beamBetween('steel', -10, 0, -7, 1.8);
    yard.pinAt(-7, 1.8);
    tools.spawnBall();
    tools.dragBall(8, 13);
    tools.releaseBall();
    const truck = tools.spawnTruck();
    void truck;
    // Drive until the truck is airborne over the gap, then freeze the moment.
    // FIX ROUND 2: the old freeze (cx in (-4,4), cy>2.2) caught the truck at
    // -30° and the 5 settle frames pushed it to ~-45° — a falling plank. The
    // probe (work-v2/probe-tilt.mjs) shows the truck pitches nose-down ~2°
    // per frame through the flight: it is level (ang ≈ 0°) only near the
    // apex, f135-141, cx ≈ -6.4..-5.7, cy ≈ 3.0. Freeze THERE — nose-up to
    // level — so after the 5 settle frames it lands at a gentle -10°..0° dive
    // instead of a 45° fall. Fall back to the old window if the level window
    // is somehow missed (it is ~6 frames wide; the loop checks every frame).
    let airborne = false;
    for (let i = 0; i < 600 && !airborne; i++) {
      engine.step(1 / 60);
      tools.step(1 / 60);
      drainEvents(game);
      const t = tools.truck;
      if (!t) break;
      const xs = t.body.map((n) => engine.px[n]);
      const ys = t.body.map((n) => engine.py[n]);
      const cx = xs.reduce((a, b) => a + b, 0) / xs.length;
      const cy = ys.reduce((a, b) => a + b, 0) / ys.length;
      const ang = Math.atan2(engine.py[t.body[1]] - engine.py[t.body[0]], engine.px[t.body[1]] - engine.px[t.body[0]]);
      if (cx > -6.6 && cx < -4.0 && cy > 2.7 && ang > -0.02 && ang < 0.21) airborne = true;
      else if (cx > -4 && cx < 4 && cy > 2.2) airborne = true;
    }
    // FIX ROUND 3: dist 5.5 made the truck ~50% of the frame — too big.
    // At dist 8 the 2.9 m truck fills ~30-35% of the frame: clearly a
    // truck, with the sagging bridge + canyon still in frame for context.
    // (FIX ROUND 2: frame the truck BIG — dist 11 made it ~19% of the frame
    // width. At dist 5.5 the 2.9 m truck fills ~50% of the frame. Aim the
    // orbit slightly below the truck centre so the sagging bridge stays in
    // the lower frame for context instead of being cropped out.)
    const t = tools.truck;
    const txs = t.body.map((n) => engine.px[n]);
    const tys = t.body.map((n) => engine.py[n]);
    const tcx = txs.reduce((a, b) => a + b, 0) / txs.length;
    const tcy = tys.reduce((a, b) => a + b, 0) / tys.length;
    // Dust trail behind the wheels — the truck just left the ramp at speed.
    renderer.spawnDust(tcx - 2.0, tcy - 0.6, 6, 1.5);
    renderer.spawnDust(tcx - 3.0, tcy - 0.9, 4, 1.2);
    renderer.setView('truck');
    renderer.orbit.tx = tcx + 0.4; // lead the truck: it keeps flying +x during settle
    renderer.orbit.ty = tcy - 0.4;
    renderer.orbit.dist = 8;
    settle(game, 5);
    return { title: 'truck — airborne off the ramp over the sagging bridge' };
  }

  // result
  yard.demoBridge();
  tools.spawnTruck();
  for (let i = 0; i < 600 && !tools.crossed; i++) {
    engine.step(1 / 60);
    tools.step(1 / 60);
    drainEvents(game);
  }
  game.ui.showResult(tools.result);
  // FIX (truck visibility): the old wide camera (dist 30) parked the truck
  // behind the centred TRUCK CROSSED panel. Aim left/above the truck so it
  // lands right-of-centre and below the panel, in clear frame.
  // FIX ROUND 2: tighten dist 14 -> 8.5 so the parked truck reads big too.
  const rt = tools.truck;
  const rxs = rt.body.map((n) => engine.px[n]);
  const rys = rt.body.map((n) => engine.py[n]);
  const rcx = rxs.reduce((a, b) => a + b, 0) / rxs.length;
  const rcy = rys.reduce((a, b) => a + b, 0) / rys.length;
  renderer.setView('result');
  renderer.orbit.tx = rcx - 3.2;
  renderer.orbit.ty = rcy + 1.0;
  renderer.orbit.dist = 8.5;
  settle(game, 10);
  return { title: 'result — TRUCK CROSSED, points panel, far bank at dusk' };
}
