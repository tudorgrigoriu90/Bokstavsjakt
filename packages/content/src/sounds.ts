/**
 * Original sound effects (BJ-333, PRD §9.2). Every effect is synthesised from the note lists below
 * by a deterministic generator, so the project owns the audio outright (`LicenseRef-Original`) and
 * no third-party pack is needed. `npm run sounds -w @bokstavsjakt/content` writes the WAV files
 * the app bundles (`packages/content/sounds/*.wav`); a test keeps them in sync with this code.
 */

/** Matches the app's `SoundId` (app/src/lib/feedback.ts). */
export const SOUND_IDS = ['letterReveal', 'stop', 'podium', 'tick', 'success'] as const;
export type SoundEffectId = (typeof SOUND_IDS)[number];

export const SOUND_SAMPLE_RATE = 22_050;
/** BJ-333 AC3: all bundled audio together. */
export const SOUND_BUDGET_BYTES = 1_000_000;

const PEAK = Math.round(0.8 * 32767);
const FADE_SECONDS = 0.004;

type Wave = 'bell' | 'square' | 'click';

interface Note {
  /** Start frequency in Hz. */
  readonly hz: number;
  /** Optional end frequency for a glide. */
  readonly toHz?: number;
  readonly seconds: number;
  readonly wave: Wave;
  /** Exponential decay rate per second. */
  readonly decay: number;
}

const note = (hz: number, seconds: number, wave: Wave, decay: number, toHz?: number): Note =>
  toHz === undefined ? { hz, seconds, wave, decay } : { hz, toHz, seconds, wave, decay };

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;

const SPECS: Record<SoundEffectId, readonly Note[]> = {
  letterReveal: [note(E5, 0.09, 'bell', 18), note(G5 * 1.125, 0.22, 'bell', 12)],
  stop: [note(220, 0.28, 'square', 6, 165)],
  podium: [
    note(C5, 0.12, 'bell', 10),
    note(E5, 0.12, 'bell', 10),
    note(G5, 0.12, 'bell', 10),
    note(C6, 0.45, 'bell', 5),
  ],
  tick: [note(1500, 0.035, 'click', 120)],
  success: [note(G5, 0.1, 'bell', 14), note(C6, 0.26, 'bell', 9)],
};

function waveSample(wave: Wave, phase: number): number {
  switch (wave) {
    case 'bell':
      return Math.sin(phase) + 0.35 * Math.sin(2 * phase) + 0.12 * Math.sin(3 * phase);
    case 'square':
      return Math.sin(phase) + Math.sin(3 * phase) / 3 + Math.sin(5 * phase) / 5;
    case 'click':
      return Math.sin(phase) + 0.5 * Math.sin(2.7 * phase);
  }
}

/** The effect as 16-bit mono samples at SOUND_SAMPLE_RATE, peak-normalised with soft edges. */
export function synthesizeSound(id: SoundEffectId): Int16Array {
  const raw: number[] = [];
  for (const n of SPECS[id]) {
    const count = Math.round(n.seconds * SOUND_SAMPLE_RATE);
    let phase = 0;
    for (let i = 0; i < count; i++) {
      const t = i / SOUND_SAMPLE_RATE;
      const hz = n.toHz === undefined ? n.hz : n.hz + ((n.toHz - n.hz) * i) / count;
      phase += (2 * Math.PI * hz) / SOUND_SAMPLE_RATE;
      raw.push(waveSample(n.wave, phase) * Math.exp(-n.decay * t));
    }
  }
  const fade = Math.round(FADE_SECONDS * SOUND_SAMPLE_RATE);
  const faded = raw.map((s, i) => s * Math.min(1, i / fade, (raw.length - 1 - i) / fade));
  const peak = faded.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
  return Int16Array.from(faded, (s) => Math.round((s / peak) * PEAK));
}

/** File name in `packages/content/sounds/`: kebab-case of the id. */
export function soundFileName(id: SoundEffectId): string {
  return `${id.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}.wav`;
}

/** A canonical 44-byte-header RIFF/WAVE file, 16-bit little-endian mono PCM. */
export function encodeWav(samples: Int16Array, sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, text: string): void => {
    for (let i = 0; i < text.length; i++) bytes[offset + i] = text.charCodeAt(i);
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, s, true));
  return bytes;
}

/** Reads a file written by encodeWav. */
export function decodeWav(bytes: Uint8Array): { sampleRate: number; samples: Int16Array } {
  const text = (offset: number, length: number): string =>
    String.fromCharCode(...bytes.slice(offset, offset + length));
  if (
    bytes.length < 44 ||
    text(0, 4) !== 'RIFF' ||
    text(8, 8) !== 'WAVEfmt ' ||
    text(36, 4) !== 'data'
  ) {
    throw new Error('not a 16-bit mono PCM WAV');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    view.getUint16(20, true) !== 1 ||
    view.getUint16(22, true) !== 1 ||
    view.getUint16(34, true) !== 16
  ) {
    throw new Error('not a 16-bit mono PCM WAV');
  }
  const count = view.getUint32(40, true) / 2;
  const samples = new Int16Array(count);
  for (let i = 0; i < count; i++) samples[i] = view.getInt16(44 + i * 2, true);
  return { sampleRate: view.getUint32(24, true), samples };
}
