import type { StringTarget } from '../types';

export interface PitchResult {
  frequencyHz: number | null;
  clarity: number; // 0 - 1 (higher = cleaner periodicity)
  rms: number;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

/**
 * YIN fundamental frequency estimator tuned for guitar range (55 Hz - 650 Hz).
 * Avoids octave-jumping on strong 2nd harmonics compared to naive peak-picking.
 */
export function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number,
  minHz = 55,
  maxHz = 650,
  threshold = 0.15,
): PitchResult {
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    sumSq += buffer[i] * buffer[i];
  }
  const rms = Math.sqrt(sumSq / buffer.length);

  // Noise gate: ignore quiet room hiss
  if (rms < 0.008) {
    return { frequencyHz: null, clarity: 0, rms };
  }

  const maxLag = Math.min(Math.floor(sampleRate / minHz), Math.floor(buffer.length / 2));
  const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
  if (maxLag <= minLag) {
    return { frequencyHz: null, clarity: 0, rms };
  }

  const yinBuffer = new Float32Array(maxLag + 1);

  // Step 1 & 2: Difference function d(tau)
  for (let tau = 1; tau <= maxLag; tau++) {
    let diff = 0;
    const limit = buffer.length - maxLag;
    for (let i = 0; i < limit; i++) {
      const delta = buffer[i] - buffer[i + tau];
      diff += delta * delta;
    }
    yinBuffer[tau] = diff;
  }

  // Step 3: Cumulative mean normalized difference d'(tau)
  yinBuffer[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    runningSum += yinBuffer[tau];
    yinBuffer[tau] = runningSum > 0 ? (yinBuffer[tau] * tau) / runningSum : 1;
  }

  // Step 4: Absolute threshold search in valid guitar lag window
  let bestTau = -1;
  for (let tau = minLag; tau <= maxLag; tau++) {
    if (yinBuffer[tau] < threshold) {
      while (tau + 1 <= maxLag && yinBuffer[tau + 1] < yinBuffer[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  // Fallback to global minimum if nothing fell strictly below threshold
  if (bestTau === -1) {
    let minVal = 1;
    for (let tau = minLag; tau <= maxLag; tau++) {
      if (yinBuffer[tau] < minVal) {
        minVal = yinBuffer[tau];
        bestTau = tau;
      }
    }
    if (bestTau === -1 || minVal > 0.38) {
      return { frequencyHz: null, clarity: 0, rms };
    }
  }

  // Step 5: Parabolic interpolation around bestTau for sub-sample precision
  let betterTau = bestTau;
  if (bestTau > minLag && bestTau < maxLag) {
    const s0 = yinBuffer[bestTau - 1];
    const s1 = yinBuffer[bestTau];
    const s2 = yinBuffer[bestTau + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-6) {
      betterTau = bestTau + (s2 - s0) / denom;
    }
  }

  const frequencyHz = sampleRate / betterTau;
  const clarity = Math.max(0, Math.min(1, 1 - yinBuffer[bestTau]));

  if (!Number.isFinite(frequencyHz) || frequencyHz < minHz || frequencyHz > maxHz) {
    return { frequencyHz: null, clarity: 0, rms };
  }

  return { frequencyHz, clarity, rms };
}

export function centsBetween(detectedHz: number, targetHz: number): number {
  return 1200 * Math.log2(detectedHz / targetHz);
}

export function matchClosestString(
  detectedHz: number,
  strings: StringTarget[],
): { stringTarget: StringTarget; cents: number } {
  let best = strings[0];
  let bestAbsCents = Infinity;
  let signedCents = 0;

  for (const s of strings) {
    const cents = centsBetween(detectedHz, s.freqHz);
    const abs = Math.abs(cents);
    if (abs < bestAbsCents) {
      bestAbsCents = abs;
      best = s;
      signedCents = cents;
    }
  }

  return { stringTarget: best, cents: signedCents };
}

export function frequencyToChromaticLabel(freqHz: number, referenceHz = 440): {
  note: string;
  cents: number;
} {
  const midiFloat = 69 + 12 * Math.log2(freqHz / referenceHz);
  const nearestMidi = Math.round(midiFloat);
  const cents = (midiFloat - nearestMidi) * 100;
  const noteName = NOTE_NAMES[((nearestMidi % 12) + 12) % 12];
  const octave = Math.floor(nearestMidi / 12) - 1;
  return { note: `${noteName}${octave}`, cents };
}

/**
 * Plays a warm guitar-like reference tone at the exact song target frequency
 * so players can tune by ear as well as visually.
 */
export function playReferenceNote(freqHz: number, durationSec = 1.8): void {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const now = ctx.currentTime;

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc1.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freqHz, now);

  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freqHz * 2, now);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.min(2800, freqHz * 7), now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(240, freqHz * 2.2), now + durationSec);

  const osc2Gain = ctx.createGain();
  osc2Gain.gain.setValueAtTime(0.25, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

  osc1.connect(filter);
  osc2.connect(osc2Gain);
  osc2Gain.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc1.start(now);
  osc2.start(now);
  osc1.stop(now + durationSec + 0.05);
  osc2.stop(now + durationSec + 0.05);

  window.setTimeout(() => {
    void ctx.close();
  }, (durationSec + 0.2) * 1000);
}
