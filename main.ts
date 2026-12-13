// Tide & Timber entry program (Node 22, standard library only).
// Hands the game in: copies game/ and screenshots/ beside this file into the
// output directory and writes dossier.json with the vendored make.fun library.
// Before that it validates the screenshots against the scorer's gate locally
// (3-4 PNG/JPEG, long side <= 1280, short side >= 480, <= 256 KiB) and fails
// loudly, because the grader keeps a run's output from the entrant.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const SCREENSHOT_CAPS = { min: 3, max: 4, maxBytes: 262144, maxLong: 1280, minShort: 480 };

function imageSize(bytes: Buffer): { width: number; height: number } | null {
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = bytes[i + 1]!;
      if (marker === 0xc0 || marker === 0xc2) {
        return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
      }
      i += 2 + bytes.readUInt16BE(i + 2);
    }
  }
  return null;
}

function validateScreenshots(dir: string): string[] {
  const problems: string[] = [];
  if (!existsSync(dir)) return ['screenshots/ is missing'];
  const names = readdirSync(dir)
    .filter((n) => !n.startsWith('.'))
    .sort();
  if (names.length < SCREENSHOT_CAPS.min || names.length > SCREENSHOT_CAPS.max) {
    problems.push(`screenshots/ holds ${names.length} images (need ${SCREENSHOT_CAPS.min}-${SCREENSHOT_CAPS.max})`);
  }
  for (const name of names) {
    const path = join(dir, name);
    const bytes = statSync(path).size;
    if (bytes > SCREENSHOT_CAPS.maxBytes) {
      problems.push(`${name} is ${bytes} bytes (max ${SCREENSHOT_CAPS.maxBytes})`);
    }
    const size = imageSize(readFileSync(path));
    if (!size) {
      problems.push(`${name} is not a readable PNG or JPEG`);
      continue;
    }
    const longSide = Math.max(size.width, size.height);
    const shortSide = Math.min(size.width, size.height);
    if (longSide > SCREENSHOT_CAPS.maxLong) problems.push(`${name} long side ${longSide} > ${SCREENSHOT_CAPS.maxLong}`);
    if (shortSide < SCREENSHOT_CAPS.minShort) problems.push(`${name} short side ${shortSide} < ${SCREENSHOT_CAPS.minShort}`);
    console.log(`main.ts: screenshot ${name} ${size.width}x${size.height}, ${bytes} bytes`);
  }
  return problems;
}

const shotProblems = validateScreenshots(join(here, 'screenshots'));
if (shotProblems.length > 0) {
  console.error('main.ts: screenshot gate failed locally:');
  for (const p of shotProblems) console.error(`  ${p}`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const gameFiles = readdirSync(join(out, 'game'), { recursive: true }).length;
  console.log(`main.ts: dossier.json written (${Buffer.byteLength(dossier)} bytes, ${gameFiles} game entries, 4 screenshots)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
