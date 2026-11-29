# Girder Yard — Build it. Test it. Smash it.

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/tuyullsxx1-cmd/physics-sandbox-game-20261129/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/tuyullsxx1-cmd/physics-sandbox-game-20261129/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

An original 3D construction-yard physics sandbox for the make.fun competition
**"Make the best physics sandbox game"**. It runs in a desktop browser from
static files with no network request, played with keyboard and mouse.

## The game

Build structures and vehicles from parts — wood and steel beams, wheels, stone
blocks, TNT crates, ropes — then test them until they hold or collapse, and
rebuild better. A 2.5D verlet physics engine drives it all: bridges sag,
towers fold, trucks launch off ramps, and the wrecking ball smashes what you
love.

- **Build tools:** wood beam $5, steel beam $12, wheel $20, stone block $8,
  TNT crate $15, rope $3, eraser — drag between joints to span a beam
  (snap grid, ghost preview), orbit camera, precise placement.
- **Test & smash:** Run truck (T), wrecking ball (G, drag and release),
  Earthquake (Q), Wind gust (W), Detonate TNT (X), Showcase smash (D),
  Reset yard (R).
- **Signature hook — TREMOR METER:** every placed part feeds it; a full meter
  triggers an automatic quake. Building itself is risky.
- **3 challenges:** Bridge the Gap (span the canyon, truck must cross, budget
  $500), Quake Tower (build 12 m, survive quake level 3), Free Build.
- **The yard at dusk:** golden-hour sky, low sun, drifting clouds, a lit
  city skyline, tower cranes, container stacks, floodlights, and a concrete
  yard you can read — hazard chevrons, tyre tracks, oil stains, puddles.

## Play it

Serve `game/` with any static HTTP server and open `game/index.html` in
desktop Chrome. No build step, no network requests, all assets vendored.

## Build the entry

`main.ts` (Node 22, stdlib only) copies `game/` + `screenshots/` to the
output dir and writes `dossier.json` via `vendor/makefun-game.ts`:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT
