// Regenerates sounds/*.wav from src/sounds.ts (BJ-333).
// Usage: npm run sounds -w @bokstavsjakt/content
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  SOUND_IDS,
  SOUND_SAMPLE_RATE,
  encodeWav,
  soundFileName,
  synthesizeSound,
} from '../src/sounds';

const dir = join(__dirname, '../sounds');
mkdirSync(dir, { recursive: true });
let total = 0;
for (const id of SOUND_IDS) {
  const wav = encodeWav(synthesizeSound(id), SOUND_SAMPLE_RATE);
  writeFileSync(join(dir, soundFileName(id)), wav);
  total += wav.length;
}
process.stdout.write(`wrote ${SOUND_IDS.length} sounds to ${dir} (${total} bytes)\n`);
