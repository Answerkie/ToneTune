import { AMP_OPTIONS, GUITAR_OPTIONS } from '../data/gear';
import type { BandKey, CapturedToneProfile, FrequencyBands, UserGear } from '../types';
import { computeMagnitudeSpectrumDb } from './fft';
import { detectPitchYIN } from './pitchDetector';

export interface FrameSnapshot {
  spectrumDb: Float32Array;
  timeDomain: Float32Array;
  sampleRate: number;
  fftSize: number;
}

interface BandRange {
  key: BandKey;
  minHz: number;
  maxHz: number;
}

const BAND_RANGES: BandRange[] = [
  { key: 'subBass', minHz: 60, maxHz: 140 },
  { key: 'lows', minHz: 140, maxHz: 300 },
  { key: 'lowMids', minHz: 300, maxHz: 700 },
  { key: 'highMids', minHz: 700, maxHz: 2200 },
  { key: 'presence', minHz: 2200, maxHz: 5000 },
  { key: 'airFizz', minHz: 5000, maxHz: 9000 },
];

const CURVE_FREQS_HZ = [
  65, 82, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000,
  1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000,
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dbToLinearPower(db: number): number {
  return Math.pow(10, db / 10);
}

/**
 * Extracts perceptual 6-band balance, harmonic saturation, crest factor,
 * odd/even harmonic ratio, and sustain metrics from a list of captured FFT+PCM frames.
 */
export function extractToneProfileFromFrames(
  frames: FrameSnapshot[],
  source: 'mic' | 'file',
  durationSec: number,
): CapturedToneProfile {
  if (frames.length === 0) {
    throw new Error('No audio frames captured.');
  }

  const sampleRate = frames[0].sampleRate;
  const fftSize = frames[0].fftSize;
  const binHz = sampleRate / fftSize;
  const numBins = frames[0].spectrumDb.length;

  // Measure per-frame RMS and peak to isolate active guitar frames (ignore dead silence)
  const frameStats = frames.map((frame) => {
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < frame.timeDomain.length; i++) {
      const s = Math.abs(frame.timeDomain[i]);
      sumSq += s * s;
      if (s > peak) peak = s;
    }
    const rms = Math.sqrt(sumSq / frame.timeDomain.length);
    return { frame, rms, peak };
  });

  // Adaptive gate: ignore room silence while keeping quiet bedroom playing
  const maxFrameRms = Math.max(...frameStats.map((f) => f.rms), 0.0001);
  const activeThreshold = Math.max(0.0035, maxFrameRms * 0.14);
  let active = frameStats.filter((f) => f.rms >= activeThreshold);
  if (active.length === 0) {
    active = frameStats;
  }

  const clippingDetected = active.some((f) => f.peak >= 0.985);

  // Accumulate average power spectrum across active frames
  const avgLinearPower = new Float64Array(numBins);
  let rmsSum = 0;
  let crestDbSum = 0;
  let oddEvenSum = 0;
  let oddEvenCount = 0;

  for (const item of active) {
    rmsSum += item.rms;
    const safeRms = Math.max(item.rms, 1e-5);
    const crestDb = 20 * Math.log10(Math.max(item.peak, safeRms) / safeRms);
    crestDbSum += crestDb;

    const spec = item.frame.spectrumDb;
    for (let b = 0; b < numBins; b++) {
      avgLinearPower[b] += dbToLinearPower(clamp(spec[b], -110, 6));
    }

    // Estimate fundamental for odd vs even harmonic energy comparison
    const pitch = detectPitchYIN(item.frame.timeDomain, sampleRate, 70, 420, 0.18);
    if (pitch.frequencyHz && pitch.clarity > 0.65) {
      const f0 = pitch.frequencyHz;
      const sampleBandLinear = (targetHz: number) => {
        const centerBin = Math.round(targetHz / binHz);
        let bestPower = 0;
        for (let b = Math.max(1, centerBin - 2); b <= Math.min(numBins - 1, centerBin + 2); b++) {
          const p = dbToLinearPower(clamp(spec[b], -100, 0));
          if (p > bestPower) bestPower = p;
        }
        return bestPower;
      };
      const evenPower = sampleBandLinear(f0 * 2) + sampleBandLinear(f0 * 4);
      const oddPower = sampleBandLinear(f0 * 3) + sampleBandLinear(f0 * 5);
      if (evenPower + oddPower > 1e-9) {
        const ratio = (oddPower + 1e-8) / (evenPower + 1e-8);
        oddEvenSum += clamp(ratio, 0.25, 3.0);
        oddEvenCount++;
      }
    }
  }

  const avgSpectrumDb = new Float32Array(numBins);
  for (let b = 0; b < numBins; b++) {
    avgLinearPower[b] /= active.length;
    avgSpectrumDb[b] = 10 * Math.log10(Math.max(avgLinearPower[b], 1e-11));
  }

  // Compute raw band dB energies (mean power per band)
  const rawBandDb: Record<BandKey, number> = {
    subBass: -90,
    lows: -90,
    lowMids: -90,
    highMids: -90,
    presence: -90,
    airFizz: -90,
  };

  for (const band of BAND_RANGES) {
    const startBin = Math.max(1, Math.floor(band.minHz / binHz));
    const endBin = Math.min(numBins - 1, Math.ceil(band.maxHz / binHz));
    let sumPower = 0;
    let count = 0;
    for (let b = startBin; b <= endBin; b++) {
      sumPower += avgLinearPower[b];
      count++;
    }
    const meanPower = count > 0 ? sumPower / count : 1e-10;
    rawBandDb[band.key] = 10 * Math.log10(Math.max(meanPower, 1e-10));
  }

  // Normalize band levels relative to the guitar's own core mid energy
  // so loud vs quiet mic distance doesn't falsely look like "more bass/treble".
  const overallGuitarDb =
    (rawBandDb.lows + rawBandDb.lowMids + rawBandDb.highMids + rawBandDb.presence) / 4;

  // Perceptual slope offsets reflect how human ears + studio cabs weight 1/f guitar spectrum
  const slopeOffsets: Record<BandKey, number> = {
    subBass: 7,
    lows: 1,
    lowMids: -2,
    highMids: 1,
    presence: 7,
    airFizz: 13,
  };

  const bands = {} as FrequencyBands;
  for (const band of BAND_RANGES) {
    const relDb = rawBandDb[band.key] - overallGuitarDb + slopeOffsets[band.key];
    // Map approx [-16 dB .. +14 dB] -> [15 .. 96]
    bands[band.key] = Math.round(clamp(56 + relDb * 2.2, 10, 98));
  }

  // Spectral centroid and flatness across guitar range (70 Hz - 8000 Hz)
  const minGuitarBin = Math.max(1, Math.floor(70 / binHz));
  const maxGuitarBin = Math.min(numBins - 1, Math.ceil(8000 / binHz));
  let weightedFreqSum = 0;
  let magSum = 0;
  let logPowerSum = 0;
  let linPowerSum = 0;
  let guitarBinCount = 0;

  for (let b = minGuitarBin; b <= maxGuitarBin; b++) {
    const p = Math.max(avgLinearPower[b], 1e-11);
    const mag = Math.sqrt(p);
    weightedFreqSum += b * binHz * mag;
    magSum += mag;
    logPowerSum += Math.log(p);
    linPowerSum += p;
    guitarBinCount++;
  }

  const spectralCentroidHz = Math.round(magSum > 0 ? weightedFreqSum / magSum : 1600);
  const geomMean = Math.exp(logPowerSum / Math.max(1, guitarBinCount));
  const arithMean = linPowerSum / Math.max(1, guitarBinCount);
  const spectralFlatness = Number(clamp(geomMean / Math.max(arithMean, 1e-11), 0, 1).toFixed(3));

  const avgCrestDb = crestDbSum / active.length;
  const avgRms = rmsSum / active.length;
  const avgRmsDb = Number((20 * Math.log10(Math.max(avgRms, 1e-5))).toFixed(1));
  const maxActivePeak = Math.max(...active.map((f) => f.peak), 1e-5);
  const overallCrestDb = 20 * Math.log10(maxActivePeak / Math.max(avgRms, 1e-5));
  const effectiveCrestDb = Number(Math.max(avgCrestDb, overallCrestDb * 0.9).toFixed(1));

  const oddEvenRatio =
    oddEvenCount > 0 ? Number((oddEvenSum / oddEvenCount).toFixed(2)) : 0.95;

  // Measure upper-harmonic energy (650-5500 Hz) relative to fundamental body (75-500 Hz)
  const sumRangePower = (minHz: number, maxHz: number) => {
    const sBin = Math.max(1, Math.floor(minHz / binHz));
    const eBin = Math.min(numBins - 1, Math.ceil(maxHz / binHz));
    let sum = 0;
    for (let b = sBin; b <= eBin; b++) sum += avgLinearPower[b];
    return sum;
  };
  const fundamentalBodyPower = sumRangePower(75, 500);
  const upperHarmonicPower = sumRangePower(650, 5500);
  const upperHarmonicDb =
    10 * Math.log10((upperHarmonicPower + 1e-11) / (fundamentalBodyPower + 1e-11));

  // Combine dynamic compression (crest), upper-harmonic density, and odd-order clipping
  const crestSaturation = clamp(((13.5 - effectiveCrestDb) / 9.5) * 100, 0, 100);
  const harmonicSaturation = clamp(((upperHarmonicDb + 22) / 22) * 100, 0, 100);
  const oddClipAndFlatness = clamp(
    spectralFlatness * 140 + clamp((oddEvenRatio - 0.85) * 45, 0, 55),
    0,
    100,
  );
  const gainScore = Math.round(
    clamp(crestSaturation * 0.32 + harmonicSaturation * 0.46 + oddClipAndFlatness * 0.22, 5, 98),
  );

  let gainLabel = 'Crystal Clean';
  if (gainScore >= 80) gainLabel = 'High-Gain / Fuzz Saturation';
  else if (gainScore >= 60) gainLabel = 'Heavy Crunch / Distortion';
  else if (gainScore >= 38) gainLabel = 'Classic Crunch';
  else if (gainScore >= 22) gainLabel = 'Edge of Breakup';

  let harmonicBalanceLabel = 'Balanced Even & Odd Harmonics';
  if (oddEvenRatio >= 1.25) harmonicBalanceLabel = 'Odd-Harmonic Heavy (Hard Clip / Fuzz)';
  else if (oddEvenRatio <= 0.8) harmonicBalanceLabel = 'Even-Harmonic Warm (Clean / Soft Tube)';

  // Sustain / Tail decay cue across captured timeline
  const rmsSeries = frameStats.map((f) => f.rms);
  const sustainedRatio = active.length / Math.max(1, rmsSeries.length);
  const tailFrames = rmsSeries.slice(Math.floor(rmsSeries.length * 0.72));
  const tailAvg = tailFrames.reduce((a, b) => a + b, 0) / Math.max(1, tailFrames.length);
  const sustainDecayScore = Math.round(
    clamp(sustainedRatio * 65 + (tailAvg / maxFrameRms) * 45, 8, 98),
  );

  let tailHint = 'Dry / Fast Decay';
  if (sustainDecayScore > 74) tailHint = 'Long Sustain or Reverb/Delay Tail';
  else if (sustainDecayScore > 48) tailHint = 'Moderate Room / Natural Decay';

  // Sample 22 smooth log-spaced points for chart rendering
  const spectrumCurve = CURVE_FREQS_HZ.map((hz) => {
    const centerBin = Math.round(hz / binHz);
    let maxDb = -90;
    for (let b = Math.max(1, centerBin - 1); b <= Math.min(numBins - 1, centerBin + 1); b++) {
      if (avgSpectrumDb[b] > maxDb) maxDb = avgSpectrumDb[b];
    }
    return { hz, db: Number(clamp(maxDb, -85, 0).toFixed(1)) };
  });

  return {
    capturedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    source,
    durationSec,
    activeFrames: active.length,
    avgRmsDb,
    bands,
    gainScore,
    gainLabel,
    crestFactorDb: effectiveCrestDb,
    oddEvenRatio,
    harmonicBalanceLabel,
    spectralCentroidHz,
    spectralFlatness,
    sustainDecayScore,
    tailHint,
    spectrumCurve,
    clippingDetected,
  };
}

/**
 * Decodes an uploaded WAV/MP3/M4A guitar clip entirely offline in the browser
 * and extracts the tone profile using radix-2 FFT frames.
 */
export async function analyzeAudioFile(file: File): Promise<CapturedToneProfile> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const channelData = audioBuffer.getChannelData(0);
    const sampleRate = audioBuffer.sampleRate;
    const fftSize = 4096;
    const maxSamples = Math.min(channelData.length, sampleRate * 12);
    const hop = Math.floor(sampleRate * 0.08);
    const frames: FrameSnapshot[] = [];

    for (let offset = 0; offset + fftSize <= maxSamples; offset += hop) {
      const slice = channelData.subarray(offset, offset + fftSize);
      const spectrumDb = computeMagnitudeSpectrumDb(slice, fftSize);
      frames.push({
        spectrumDb,
        timeDomain: slice,
        sampleRate,
        fftSize,
      });
    }

    if (frames.length === 0) {
      throw new Error('Audio file is too short (needs at least 0.2 seconds).');
    }

    return extractToneProfileFromFrames(
      frames,
      'file',
      Number((maxSamples / sampleRate).toFixed(1)),
    );
  } finally {
    await ctx.close();
  }
}

/**
 * Simulates a realistic 5-second capture for a given user rig so players
 * can preview ToneTune's coaching flow even before plugging in a guitar.
 */
export function simulateCaptureFromGear(userGear: UserGear): CapturedToneProfile {
  const guitar = GUITAR_OPTIONS.find((g) => g.id === userGear.guitarType) ?? GUITAR_OPTIONS[0];
  const amp = AMP_OPTIONS.find((a) => a.id === userGear.ampType) ?? AMP_OPTIONS[0];

  const blend = (a: number, b: number) => Math.round(clamp(a * 0.48 + b * 0.52, 14, 94));
  const bands: FrequencyBands = {
    subBass: blend(guitar.baselineBands.subBass, amp.nativeCharacter.subBass),
    lows: blend(guitar.baselineBands.lows, amp.nativeCharacter.lows),
    lowMids: blend(guitar.baselineBands.lowMids, amp.nativeCharacter.lowMids),
    highMids: blend(guitar.baselineBands.highMids, amp.nativeCharacter.highMids),
    presence: blend(guitar.baselineBands.presence, amp.nativeCharacter.presence),
    airFizz: blend(guitar.baselineBands.airFizz, amp.nativeCharacter.airFizz),
  };

  if (userGear.practiceVolume === 'bedroom' && amp.speakerInches === 8) {
    bands.subBass = Math.max(15, bands.subBass - 8);
    bands.airFizz = Math.min(90, bands.airFizz + 6);
  }

  let baseGain = Math.min(amp.maxGainCapability * 0.65, 58) + guitar.outputGainOffset;
  if (userGear.ownedPedals.includes('distortion') || userGear.ownedPedals.includes('fuzz')) {
    baseGain += 14;
  } else if (userGear.ownedPedals.includes('overdrive')) {
    baseGain += 8;
  }
  const gainScore = Math.round(clamp(baseGain, 15, 86));
  const crestFactorDb = Number(clamp(14.5 - gainScore * 0.1, 4.8, 14.5).toFixed(1));
  const oddEvenRatio = Number(clamp(0.7 + gainScore / 110, 0.72, 1.55).toFixed(2));

  let gainLabel = 'Crystal Clean';
  if (gainScore >= 80) gainLabel = 'High-Gain / Fuzz Saturation';
  else if (gainScore >= 60) gainLabel = 'Heavy Crunch / Distortion';
  else if (gainScore >= 38) gainLabel = 'Classic Crunch';
  else if (gainScore >= 22) gainLabel = 'Edge of Breakup';

  const bandLevelToDb = (score: number) => -58 + score * 0.42;
  const spectrumCurve = CURVE_FREQS_HZ.map((hz) => {
    let targetScore = bands.lowMids;
    if (hz < 140) targetScore = bands.subBass;
    else if (hz < 300) targetScore = bands.lows;
    else if (hz < 700) targetScore = bands.lowMids;
    else if (hz < 2200) targetScore = bands.highMids;
    else if (hz < 5000) targetScore = bands.presence;
    else targetScore = bands.airFizz;
    return { hz, db: Number(bandLevelToDb(targetScore).toFixed(1)) };
  });

  const spectralCentroidHz = Math.round(
    1100 + bands.highMids * 7 + bands.presence * 9 - bands.subBass * 4,
  );

  return {
    capturedAt: `${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (Simulated)`,
    source: 'simulator',
    durationSec: 5.0,
    activeFrames: 112,
    avgRmsDb: -21.4,
    bands,
    gainScore,
    gainLabel,
    crestFactorDb,
    oddEvenRatio,
    harmonicBalanceLabel:
      oddEvenRatio >= 1.2
        ? 'Odd-Harmonic Heavy (Hard Clip)'
        : oddEvenRatio <= 0.85
          ? 'Even-Harmonic Warm'
          : 'Balanced Even & Odd Harmonics',
    spectralCentroidHz,
    spectralFlatness: Number((0.08 + gainScore * 0.0028).toFixed(3)),
    sustainDecayScore: Math.round(45 + gainScore * 0.35),
    tailHint: userGear.ownedPedals.includes('reverb') || userGear.ownedPedals.includes('delay')
      ? 'Moderate Room / Natural Decay'
      : 'Dry / Fast Decay',
    spectrumCurve,
    clippingDetected: false,
  };
}
