import assert from 'node:assert/strict';
import test from 'node:test';
import { computeMagnitudeSpectrumDb } from '../src/audio/fft';
import {
  centsBetween,
  detectPitchYIN,
  matchClosestString,
} from '../src/audio/pitchDetector';
import {
  extractToneProfileFromFrames,
  simulateCaptureFromGear,
} from '../src/audio/toneAnalyzer';
import {
  buildCustomSongProfileFromAudio,
  buildGenreBlueprint,
} from '../src/api/songCatalogApi';
import { SONG_PROFILES } from '../src/data/songs';
import { generateCoachingPlan } from '../src/engine/rigCoach';
import type { UserGear } from '../src/types';

function makeHarmonicSignal(
  freqHz: number,
  sampleRate: number,
  length: number,
  harmonics: Array<{ mult: number; amp: number }>,
  hardClipThreshold?: number,
): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    let val = 0;
    for (const h of harmonics) {
      val += h.amp * Math.sin(2 * Math.PI * freqHz * h.mult * t);
    }
    if (hardClipThreshold !== undefined) {
      val = Math.max(-hardClipThreshold, Math.min(hardClipThreshold, val)) / hardClipThreshold * 0.7;
    }
    buf[i] = val;
  }
  return buf;
}

test('Song catalog has 34 songs with >=10 late-2026 popular hits and >=10 classics', () => {
  assert.equal(SONG_PROFILES.length, 34);
  const ids = new Set(SONG_PROFILES.map((s) => s.id));
  assert.equal(ids.size, 34);

  const recent = SONG_PROFILES.filter((s) => s.category === 'popular-recent');
  const classics = SONG_PROFILES.filter((s) => s.category === 'classic-rock');
  assert.ok(recent.length >= 10, `Expected >= 10 recent popular songs, got ${recent.length}`);
  assert.ok(classics.length >= 10, `Expected >= 10 classic rock/blues songs, got ${classics.length}`);

  for (const song of SONG_PROFILES) {
    assert.equal(song.tuning.strings.length, 6, `${song.title} should have 6 strings`);
    for (const s of song.tuning.strings) {
      assert.ok(s.freqHz > 50 && s.freqHz < 500, `${song.title} string ${s.stringNum} invalid Hz`);
    }
  }
});

test('YIN pitch detector locks onto E2, Drop D, Eb@432Hz, and E4 without octave jumps', () => {
  const sampleRate = 44100;
  const cases = [
    { name: 'E2 (strong 2nd harmonic)', hz: 82.41 },
    { name: 'Drop D2', hz: 73.42 },
    { name: 'Eb2 @ 432 Hz', hz: 76.37 },
    { name: 'E4 high string', hz: 329.63 },
  ];

  for (const c of cases) {
    const signal = makeHarmonicSignal(c.hz, sampleRate, 4096, [
      { mult: 1, amp: 0.45 },
      { mult: 2, amp: 0.42 },
      { mult: 3, amp: 0.18 },
    ]);
    const res = detectPitchYIN(signal, sampleRate);
    assert.ok(res.frequencyHz !== null, `${c.name} should detect frequency`);
    const errCents = Math.abs(centsBetween(res.frequencyHz, c.hz));
    assert.ok(
      errCents < 4,
      `${c.name}: expected within 4 cents, got ${res.frequencyHz.toFixed(2)} Hz (${errCents.toFixed(2)} cents)`,
    );
  }

  const silence = new Float32Array(4096);
  assert.equal(detectPitchYIN(silence, sampleRate).frequencyHz, null);

  const dropDSong = SONG_PROFILES.find((s) => s.id === 'killing-in-the-name')!;
  const matched = matchClosestString(73.5, dropDSong.tuning.strings);
  assert.equal(matched.stringTarget.stringNum, 6);
  assert.equal(matched.stringTarget.note, 'D2');
});

test('FFT tone analyzer distinguishes clean warm guitar from hard-clipped fuzz/distortion', () => {
  const sampleRate = 44100;
  const fftSize = 4096;

  const cleanWave = makeHarmonicSignal(110, sampleRate, fftSize, [
    { mult: 1, amp: 0.55 },
    { mult: 2, amp: 0.25 },
  ]);
  // Modulate amplitude across frames to simulate realistic clean pluck decay
  const cleanFrames = Array.from({ length: 12 }, (_, idx) => {
    const scale = Math.max(0.2, 1 - idx * 0.06);
    const td = cleanWave.map((x) => x * scale);
    return {
      timeDomain: td,
      spectrumDb: computeMagnitudeSpectrumDb(td, fftSize),
      sampleRate,
      fftSize,
    };
  });

  const fuzzWave = makeHarmonicSignal(
    110,
    sampleRate,
    fftSize,
    [
      { mult: 1, amp: 1.4 },
      { mult: 3, amp: 0.7 },
      { mult: 5, amp: 0.35 },
    ],
    0.25,
  );
  const fuzzFrames = Array.from({ length: 12 }, () => ({
    timeDomain: fuzzWave,
    spectrumDb: computeMagnitudeSpectrumDb(fuzzWave, fftSize),
    sampleRate,
    fftSize,
  }));

  const cleanProfile = extractToneProfileFromFrames(cleanFrames, 'file', 5.0);
  const fuzzProfile = extractToneProfileFromFrames(fuzzFrames, 'file', 5.0);

  assert.ok(
    fuzzProfile.gainScore > cleanProfile.gainScore + 20,
    `Expected fuzz gain (${fuzzProfile.gainScore}) >> clean gain (${cleanProfile.gainScore})`,
  );
  assert.ok(
    fuzzProfile.oddEvenRatio > cleanProfile.oddEvenRatio,
    `Expected fuzz odd/even ratio (${fuzzProfile.oddEvenRatio}) > clean (${cleanProfile.oddEvenRatio})`,
  );
});

test('Rig coach surfaces physics checks, avoids unnecessary buys on modeling rigs, and reacts to captured deltas', () => {
  const sandman = SONG_PROFILES.find((s) => s.id === 'enter-sandman')!;
  const teenSpirit = SONG_PROFILES.find((s) => s.id === 'smells-like-teen-spirit')!;

  const starterGear: UserGear = {
    guitarType: 'strat-sss',
    ampType: 'practice-8',
    ownedPedals: [],
    inputMethod: 'phone-mic',
    practiceVolume: 'bedroom',
  };

  const starterPlan = generateCoachingPlan(sandman, starterGear, null);
  assert.ok(
    starterPlan.physicsChecks.some((c) => c.title.includes('8" Practice Speaker')),
    'Should warn about 8-inch practice speaker low-end limit',
  );
  assert.ok(
    starterPlan.physicsChecks.some((c) => c.title.includes('Single-Coil')),
    'Should warn about single-coil vs humbucker mismatch',
  );
  assert.ok(
    starterPlan.physicsChecks.some((c) => c.title.includes('Fletcher-Munson')),
    'Should explain bedroom Fletcher-Munson curve',
  );

  const modelingGear: UserGear = {
    guitarType: 'strat-hss',
    ampType: 'modeling-combo',
    ownedPedals: [],
    inputMethod: 'usb-interface',
    practiceVolume: 'rehearsal',
  };
  const modelingPlan = generateCoachingPlan(teenSpirit, modelingGear, null);
  assert.equal(modelingPlan.noNewGearNeeded, true, 'Modeling amp already covers DS-1 + Chorus blocks');

  const simCapture = simulateCaptureFromGear(starterGear);
  simCapture.bands.lows = 96;
  simCapture.bands.subBass = 94;
  const backInBlack = SONG_PROFILES.find((s) => s.id === 'back-in-black')!;
  const deltaPlan = generateCoachingPlan(backInBlack, starterGear, simCapture);
  assert.ok(
    deltaPlan.ampKnobAdjustments.some((a) => a.toLowerCase().includes('cut amp bass')),
    'Should react to measured excess low-end in captured tone',
  );
});

test('Genre tone builder and custom song profiler generate valid playable profiles', () => {
  const metalBlueprint = buildGenreBlueprint('Heavy Metal', 2005, 'Test Track');
  assert.equal(metalBlueprint.gainClass, 'high-gain');
  assert.equal(metalBlueprint.pickup, 'Bridge Humbucker');

  const jazzBlueprint = buildGenreBlueprint('Jazz', 1964, 'Autumn Leaves');
  assert.equal(jazzBlueprint.gainClass, 'clean');
  assert.equal(jazzBlueprint.pickup, 'Neck Humbucker');

  const sim = simulateCaptureFromGear({
    guitarType: 'lp-hh',
    ampType: 'british-crunch',
    ownedPedals: ['overdrive'],
    inputMethod: 'phone-mic',
    practiceVolume: 'bedroom',
  });
  const custom = buildCustomSongProfileFromAudio({
    title: 'Hotel California',
    artist: 'Eagles',
    tuningId: 'e-std',
    captured: sim,
    isFullMix: true,
  });
  assert.equal(custom.category, 'custom');
  assert.equal(custom.tuning.strings.length, 6);
  assert.ok(custom.bands.subBass <= sim.bands.subBass, 'Full-mix filter attenuates drum sub-bass');
});
