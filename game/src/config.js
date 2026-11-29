// config.js — every number that defines Girder Yard in one place.
// Costs, sizes, colours, challenge rules. Nothing here touches the DOM.
export const WORLD = {
  groundY: 0,
  gapHalf: 6,          // canyon runs x in [-6, +6]; banks are solid ground outside it
  bankTop: 0,
  canyonDepth: 7,      // river surface at y = -7
  yardHalf: 34,        // playable ground extends x in [-34, +34]
  gravity: -16,        // m/s^2, chunkier than Earth so collapses read fast
  snap: 0.5,           // build grid, metres
  maxParts: 220,
};

export const PARTS = {
  wood:  { cost: 5,  breakStrain: 0.04, colour: 0x9a6b3f, name: 'Wood beam' },
  steel: { cost: 12, breakStrain: 0.045, colour: 0x8d99ae, name: 'Steel beam' },
  wheel: { cost: 20, breakStrain: 0.12, colour: 0x22242a, name: 'Wheel' },
  stone: { cost: 8,  breakStrain: 0.03, colour: 0x7d8597, name: 'Stone block' },
  tnt:   { cost: 15, breakStrain: 0.05, colour: 0xc1121f, name: 'TNT crate' },
  rope:  { cost: 3,  breakStrain: 0.25, colour: 0xd9c9a3, name: 'Rope' },
};

export const CHALLENGES = {
  bridge: {
    id: 'bridge', title: 'Bridge the Gap', budget: 500,
    goal: 'Span the canyon and get the truck across. One diagonal per panel — an X-brace tears itself apart.',
    targetSpan: 100,
  },
  tower: {
    id: 'tower', title: 'Quake Tower', budget: 400,
    goal: 'Build 12 m tall, then survive quake level 3. Wide base, light top.',
    targetHeight: 12,
  },
  free: {
    id: 'free', title: 'Free Build', budget: 9999,
    goal: 'No budget that matters. Build anything, then smash it.',
    targetSpan: 0,
  },
};

export const TREMOR = {
  perPart: 7,        // meter fill per placed part (0-100)
  decayPerSec: 0.4,  // V3: slow bleed (was 1.2) — the meter must visibly
                      // accumulate while a player builds, or it reads as dead
  autoQuakeLevel: 2, // level fired when the meter fills
  resetTo: 30,       // meter after an automatic quake
};

export const TRUCK = {
  driveSpeed: 8,     // m/s
  wheelRadius: 0.55,
  bodyCost: 0,       // the truck itself is free; only parts cost money
};

export const PALETTE = {
  skyTop: '#1b2a52',
  skyMid: '#4a5d8f',
  skyLow: '#e8905a',
  sunCore: '#ffd9a0',
  sunGlow: '#ff9e57',
  ground: '#6b6f75',
  concreteDark: '#54575c',
  hazardYellow: '#f2c200',
  hazardBlack: '#1c1c1e',
  river: '#16324a',
  wood: '#9a6b3f',
  woodDark: '#7a5230',
  steel: '#8d99ae',
  steelDark: '#5d6b82',
  stone: '#7d8597',
  tntRed: '#c1121f',
  rope: '#d9c9a3',
};
