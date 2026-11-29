// main.ts — Girder Yard entrypoint (Node 22, stdlib only).
// Copies game/ + screenshots/ into the output dir and writes dossier.json
// via the kit's vendor/makefun-game.ts. Deterministic: same repo, same bytes.
// NEVER deletes the output dir itself — it only sweeps its CONTENTS, because
// the grader runs with a read-only /bot and an output dir it owns.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function sweepContents(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    return;
  }
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function main(): void {
  const gameDir = join(repoRoot, 'game');
  const shotsDir = join(repoRoot, 'screenshots');
  if (!existsSync(gameDir)) throw new Error('game/: no such directory');
  if (!existsSync(shotsDir)) throw new Error('screenshots/: no such directory');

  sweepContents(outDir);
  // Skip editor/OS dotfiles: a stray .DS_Store or backup must never ship.
  const noDotfiles = (src: string): boolean => !src.split('/').pop()?.startsWith('.');
  cpSync(gameDir, join(outDir, 'game'), { recursive: true, filter: noDotfiles });
  cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true, filter: noDotfiles });

  const dossier = buildDossier(outDir, {
    text_max_bytes: 1500000,
    screenshots: { max: 4, max_bytes: 262144 },
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  const shotFiles = readdirSync(join(outDir, 'screenshots')).sort();
  console.log(`Girder Yard v2: wrote ${outDir}`);
  console.log(`  screenshots: ${shotFiles.join(', ')}`);
  console.log(`  dossier.json: ${dossier.length} bytes`);
}

main();
