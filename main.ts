// LINGKAR SENJA — entrypoint: copies game/ and screenshots/ into /output
// and writes /output/dossier.json with buildDossier from the kit's vendor
// library. It only ever clears the CONTENTS of the output directory: the
// directory itself is the grader's mount point and must never be removed,
// renamed or re-chmodded. Standard library only; runs on Node 22 as-is.

import { buildDossier } from './vendor/makefun-game.ts';
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync, chmodSync, statSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const root = new URL('.', import.meta.url).pathname;

// Empty the output directory's contents, leaving the directory itself.
mkdirSync(outDir, { recursive: true });
for (const entry of readdirSync(outDir)) {
  rmSync(join(outDir, entry), { recursive: true, force: true });
}

// Copy the game and its screenshots in.
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

// Readable modes, so the grader can read the copies and a second run can
// clear them again.
function chmodTree(dir) {
  chmodSync(dir, 0o755);
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) chmodTree(path);
    else chmodSync(path, 0o644);
  }
}
chmodTree(join(outDir, 'game'));
chmodTree(join(outDir, 'screenshots'));

// The dossier, byte for byte what the scorer rebuilds from the same files.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
chmodSync(join(outDir, 'dossier.json'), 0o644);
