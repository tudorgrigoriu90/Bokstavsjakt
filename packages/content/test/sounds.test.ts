import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  LICENCE_ENTRIES,
  SOUND_BUDGET_BYTES,
  SOUND_IDS,
  SOUND_SAMPLE_RATE,
  decodeWav,
  encodeWav,
  soundFileName,
  synthesizeSound,
} from '../src';

const SOUNDS_DIR = join(__dirname, '../sounds');

describe('sound effects (BJ-333)', () => {
  it('covers the app SoundId set', () => {
    expect(SOUND_IDS).toEqual(['letterReveal', 'stop', 'podium', 'tick', 'success']);
    expect(soundFileName('letterReveal')).toBe('letter-reveal.wav');
    expect(soundFileName('stop')).toBe('stop.wav');
  });

  it.each(SOUND_IDS.map((id) => [id]))('%s is short, audible and never clips', (id) => {
    const samples = synthesizeSound(id);
    const seconds = samples.length / SOUND_SAMPLE_RATE;
    expect(seconds).toBeGreaterThan(0.02);
    expect(seconds).toBeLessThanOrEqual(1.5);
    let peak = 0;
    for (const s of samples) peak = Math.max(peak, Math.abs(s));
    expect(peak).toBeGreaterThan(20_000);
    expect(peak).toBeLessThanOrEqual(Math.round(0.8 * 32767));
    // Fades in and out, so there is no click at either end.
    expect(Math.abs(samples[0] ?? 1)).toBeLessThan(500);
    expect(Math.abs(samples[samples.length - 1] ?? 1)).toBeLessThan(500);
  });

  it('is deterministic', () => {
    expect(synthesizeSound('podium')).toEqual(synthesizeSound('podium'));
  });

  it('round-trips through a 16-bit mono PCM WAV', () => {
    const samples = Int16Array.from([0, 1, -1, 32767, -32768, 1234]);
    const wav = encodeWav(samples, 22050);
    expect(wav.length).toBe(44 + samples.length * 2);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 16))).toBe('WAVEfmt ');
    expect(decodeWav(wav)).toEqual({ sampleRate: 22050, samples });
  });

  it('rejects files that are not 16-bit mono PCM WAV', () => {
    const wav = encodeWav(Int16Array.from([1, 2]), 22050);
    const bad = wav.slice();
    bad[0] = 0x58;
    expect(() => decodeWav(bad)).toThrow('not a 16-bit mono PCM WAV');
    const stereo = wav.slice();
    stereo[22] = 2;
    expect(() => decodeWav(stereo)).toThrow('not a 16-bit mono PCM WAV');
    expect(() => decodeWav(wav.slice(0, 20))).toThrow('not a 16-bit mono PCM WAV');
  });

  it('ships files that match the generator (run `npm run sounds -w @bokstavsjakt/content`)', () => {
    for (const id of SOUND_IDS) {
      const shipped = decodeWav(new Uint8Array(readFileSync(join(SOUNDS_DIR, soundFileName(id)))));
      const fresh = synthesizeSound(id);
      expect(shipped.sampleRate).toBe(SOUND_SAMPLE_RATE);
      expect(shipped.samples.length).toBe(fresh.length);
      let maxDiff = 0;
      fresh.forEach((s, i) => {
        maxDiff = Math.max(maxDiff, Math.abs(s - (shipped.samples[i] ?? 0)));
      });
      expect(maxDiff).toBeLessThanOrEqual(1); // tolerate libm rounding between platforms
    }
  });

  it('keeps all audio within the 1 MB budget (AC3)', () => {
    const total = SOUND_IDS.reduce(
      (sum, id) => sum + statSync(join(SOUNDS_DIR, soundFileName(id))).size,
      0,
    );
    expect(SOUND_BUDGET_BYTES).toBe(1_000_000);
    expect(total).toBeLessThanOrEqual(SOUND_BUDGET_BYTES);
  });

  it('is listed as original CC0 work, planned until the app bundles it in the licence data (AC1)', () => {
    const entry = LICENCE_ENTRIES.find((e) => e.id === 'sounds.effects');
    expect(entry).toMatchObject({
      kind: 'sound',
      licence: 'CC0-1.0',
      status: 'planned',
      count: SOUND_IDS.length,
    });
  });
});
