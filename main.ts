// Cinder Oath Tactics — make.fun build entry (Node 22).
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json through the vendored make.fun kit.

import { cpSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

mkdirSync(outputDir, { recursive: true });

const gameSrc = join(here, "game");
const gameDst = join(outputDir, "game");
cpSync(gameSrc, gameDst, { recursive: true });
console.log(`copied game/ -> ${gameDst}`);

const shotsSrc = join(here, "screenshots");
const shotsDst = join(outputDir, "screenshots");
if (existsSync(shotsSrc)) {
  cpSync(shotsSrc, shotsDst, { recursive: true });
  console.log(`copied screenshots/ -> ${shotsDst}`);
} else {
  mkdirSync(shotsDst, { recursive: true });
  console.log("no screenshots/ yet; created empty output folder");
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 4 * 1024 * 1024,
  screenshots: { max: 8, max_bytes: 256 * 1024 },
  game_max_files: 128,
  game_max_bytes: 16 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
const dossierPath = join(outputDir, "dossier.json");
writeFileSync(dossierPath, dossier);
console.log(`wrote ${dossierPath} (${dossier.byteLength} bytes)`);
