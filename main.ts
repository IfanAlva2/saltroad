// SALTROAD entrypoint: stage the game and its screenshots into the output
// folder, then let the vendored builder describe that staged copy as
// dossier.json for the judges.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const entryDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(outputDir, { recursive: true });
for (const part of ['game', 'screenshots']) {
  const from = join(entryDir, part);
  if (existsSync(from)) cpSync(from, join(outputDir, part), { recursive: true });
}

// The scorer's limits for this bounty: a 160 KiB text outline, at most four
// screenshots of 256 KiB each, and a game tree under 993 files / 48 MiB.
const limits = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(outputDir, limits);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`SALTROAD dossier written: ${dossier.length} bytes -> ${join(outputDir, 'dossier.json')}`);
} catch (err) {
  console.error(`SALTROAD dossier refused: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
