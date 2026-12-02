// LINGKAR SENJA — hand-in program.
//
// Copies game/ and screenshots/ from this repository into the output
// directory and writes /output/dossier.json with buildDossier from the
// kit's vendor/makefun-game.ts (copied unchanged from the kit).
// Runs on Node 22 with the standard library only; no network, no install.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The grader runs it twice; both runs write the same bytes.
import { chmodSync, cpSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

if (outDir === '/' || outDir === repoRoot) {
  throw new Error(`main.ts: refusing to write the output into ${outDir}`);
}

// Clear only the entries inside the output directory, never the
// directory itself: in the grader /output is a mount point the program
// may write inside but may not remove, rename or chmod.
mkdirSync(outDir, { recursive: true });
for (const entry of readdirSync(outDir)) {
  rmSync(join(outDir, entry), { recursive: true, force: true });
}
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

// Leave every file world-readable and every directory world-enterable
// (and writable by us, so a second run can clear them again): copies
// keep their source modes, which may be read-only.
const makePublic = (dir) => {
  chmodSync(dir, 0o755);
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) {
      chmodSync(p, 0o755);
      makePublic(p);
    } else {
      chmodSync(p, 0o644);
    }
  }
};
makePublic(join(outDir, 'game'));
makePublic(join(outDir, 'screenshots'));

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
const dossierPath = join(outDir, 'dossier.json');
writeFileSync(dossierPath, dossier);
chmodSync(dossierPath, 0o644);
console.log(`wrote ${dossierPath} (${dossier.length} bytes)`);
