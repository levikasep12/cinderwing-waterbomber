// Cinderwing hand-in program (Node 22+, standard library only).
// Copies this repository's game/ and screenshots/ beside this file to
// /output (MAKEFUN_OUTPUT_DIR outside the grader) and writes the
// dossier the judge reads with the kit's vendored library. Paths are
// resolved from this script's own directory, never process.cwd(), so
// the entry runs identically from any working directory.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
const dossier = buildDossier(out, caps);
if (dossier.length > 1572864) {
  throw new Error(`dossier is ${dossier.length} bytes, over the 1.5 MiB gate cap`);
}
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`Cinderwing: game, screenshots and a ${dossier.length}-byte dossier written to ${out}`);
