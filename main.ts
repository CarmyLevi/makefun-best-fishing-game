// Tide & Timber — a fishing day (Node 22, standard library only).
// Copies game/ and screenshots/ beside this file into the output directory and writes
// dossier.json with the vendored make.fun library. Before building the dossier it validates
// every screenshot locally: PNG or JPEG, long side at most 1280 px, short side at least 480 px,
// at most 256 KiB — failing loudly with the offending file and measurement instead of handing
// the scorer an entry it would refuse.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const MAX_LONG_SIDE = 1280;
const MIN_SHORT_SIDE = 480;
const MAX_SHOT_BYTES = 262144;

interface ImageSize { width: number; height: number; format: 'png' | 'jpeg' }

/** Read a PNG's IHDR dimensions (bytes 16..24, big-endian width then height). */
function pngSize(buf: Buffer): ImageSize | null {
  const magic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length < 24 || !magic.every((b, i) => buf[i] === b)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), format: 'png' };
}

/** Walk JPEG segments to the first start-of-frame marker and read its dimensions. */
function jpegSize(buf: Buffer): ImageSize | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1]!;
    // Standalone markers carry no length field.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7), format: 'jpeg' };
    }
    i += 2 + len;
  }
  return null;
}

function imageSize(buf: Buffer): ImageSize | null {
  return pngSize(buf) ?? jpegSize(buf);
}

/** Every screenshot problem in dir, one line each; empty when all shots pass the gate. */
function screenshotProblems(dir: string): string[] {
  const problems: string[] = [];
  if (!existsSync(dir)) return ['screenshots/: missing (3 or 4 PNG/JPEG renders required)'];
  const names = readdirSync(dir).filter((n) => !n.startsWith('.')).sort();
  if (names.length < 3) problems.push(`screenshots/: only ${names.length} image(s), need 3 or 4`);
  if (names.length > 4) problems.push(`screenshots/: ${names.length} images, max 4`);
  for (const name of names) {
    const path = join(dir, name);
    const bytes = statSync(path).size;
    if (bytes > MAX_SHOT_BYTES) problems.push(`screenshots/${name}: ${bytes} bytes, over the ${MAX_SHOT_BYTES} cap`);
    const size = imageSize(readFileSync(path));
    if (!size) {
      problems.push(`screenshots/${name}: not a readable PNG or JPEG`);
      continue;
    }
    const longSide = Math.max(size.width, size.height);
    const shortSide = Math.min(size.width, size.height);
    if (longSide > MAX_LONG_SIDE) problems.push(`screenshots/${name}: ${size.width}x${size.height}, long side ${longSide} over ${MAX_LONG_SIDE}`);
    if (shortSide < MIN_SHORT_SIDE) problems.push(`screenshots/${name}: ${size.width}x${size.height}, short side ${shortSide} under ${MIN_SHORT_SIDE}`);
  }
  return problems;
}

const problems = screenshotProblems(join(here, 'screenshots'));
if (problems.length > 0) {
  console.error('main.ts: screenshot validation failed:');
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
for (const name of readdirSync(join(here, 'screenshots')).filter((n) => !n.startsWith('.')).sort()) {
  const buf = readFileSync(join(here, 'screenshots', name));
  const size = imageSize(buf);
  console.log(`main.ts: screenshots/${name} ${size ? `${size.width}x${size.height} ${size.format}` : '?'} ${buf.length} bytes OK`);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's caps: text_max_bytes shapes the dossier text; the rest refuse what the scorer refuses.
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
  console.log(`main.ts: dossier.json written (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
