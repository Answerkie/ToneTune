import { AMP_OPTIONS, GUITAR_OPTIONS } from '../data/gear';
import type {
  AmpDialSettings,
  BandDelta,
  BandKey,
  CapturedToneProfile,
  FrequencyBands,
  PedalActionItem,
  PhysicsCheckItem,
  RigCoachingPlan,
  SongProfile,
  UserGear,
} from '../types';

const BAND_META: Array<{ key: BandKey; label: string; rangeHz: string }> = [
  { key: 'subBass', label: 'Sub Bass', rangeHz: '60–140 Hz' },
  { key: 'lows', label: 'Lows / Body', rangeHz: '140–300 Hz' },
  { key: 'lowMids', label: 'Low Mids', rangeHz: '300–700 Hz' },
  { key: 'highMids', label: 'High Mids', rangeHz: '700–2.2k Hz' },
  { key: 'presence', label: 'Presence', rangeHz: '2.2–5k Hz' },
  { key: 'airFizz', label: 'Air / Fizz', rangeHz: '5–9k Hz' },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function roundHalf(v: number): number {
  return Math.round(v * 2) / 2;
}

function computeToneSimilarityPct(
  measured: FrequencyBands,
  measuredGain: number,
  target: SongProfile,
): number {
  const weights: Record<BandKey, number> = {
    subBass: 1.0,
    lows: 1.1,
    lowMids: 1.25,
    highMids: 1.35,
    presence: 1.2,
    airFizz: 0.9,
  };
  let weightedErr = 0;
  let totalWeight = 0;
  for (const b of BAND_META) {
    const diff = Math.abs(measured[b.key] - target.bands[b.key]);
    weightedErr += diff * weights[b.key];
    totalWeight += weights[b.key];
  }
  const avgBandErr = weightedErr / totalWeight;
  const gainErr = Math.abs(measuredGain - target.gainLevel);
  const rawScore = 100 - avgBandErr * 1.35 - gainErr * 0.42;
  return Math.round(clamp(rawScore, 18, 99));
}

function buildPickupAdvice(song: SongProfile, guitarId: UserGear['guitarType']): string {
  const ideal = song.idealRig.pickup;

  if (guitarId === 'acoustic-electric') {
    return `Acoustic-electric alert: This song uses ${ideal} on a solid-body electric. Keep your acoustic Tone/Presence neutral and avoid heavy distortion pedals (they cause screeching feedback).`;
  }

  if (ideal.includes('Bridge Humbucker')) {
    switch (guitarId) {
      case 'strat-hss':
      case 'lp-hh':
      case 'active-hh':
        return 'Switch to your Bridge Humbucker, Volume 10, Tone 8–10 (roll Tone back to 6–7 only if harsh).';
      case 'p90':
        return 'Use your Bridge P-90 (it gets ~85% of the humbucker bark). Keep guitar Tone around 7.5 to tame single-coil edge.';
      case 'strat-sss':
      case 'tele-ss':
        return 'Switch to your Bridge Single-Coil and roll your guitar Tone knob back to 5–6.5 to thicken the midrange toward a humbucker.';
    }
  }

  if (ideal.includes('Neck Humbucker')) {
    switch (guitarId) {
      case 'lp-hh':
      case 'active-hh':
        return 'Switch to your Neck Humbucker and roll your guitar Tone down to ~6–7 for that syrupy vocal lead sound.';
      case 'strat-hss':
      case 'strat-sss':
        return 'Switch to your Neck Single-Coil and roll Tone to ~5.5–6.5 so single notes stay fat and rounded instead of glassy.';
      case 'tele-ss':
        return 'Use your Neck pickup with Tone around 6 to get close to the warm neck-humbucker thickness.';
      case 'p90':
        return 'Use your Neck P-90 with Tone at 6.5 — P-90s nail this creamy midrange weight really well.';
    }
  }

  if (ideal.includes('Single-Coil') || ideal === 'P90') {
    if (guitarId === 'strat-sss' || guitarId === 'tele-ss') {
      return `Use your ${ideal} position directly — your pickups naturally match this song’s chime and snap.`;
    }
    if (guitarId === 'strat-hss') {
      return ideal.includes('Bridge')
        ? 'If you have a coil-split, split the bridge or use Position 2 (Bridge+Mid); otherwise roll guitar Volume down to 8 to brighten up.'
        : 'Switch to your Neck or Position 4 (Neck+Middle) single-coil — it’s a near-exact match.';
    }
    if (guitarId === 'lp-hh' || guitarId === 'active-hh') {
      const pos = ideal.includes('Neck') ? 'Neck' : 'Bridge';
      return `Select your ${pos} Humbucker (coil-split if available), keep guitar Tone at 10, and lower Volume to ~7.5–8 to clear out thick low-mids.`;
    }
    return `Use your ${ideal.includes('Neck') ? 'Neck' : 'Bridge'} P-90 and back off guitar Volume slightly if it feels too thick.`;
  }

  return `Use ${ideal} with guitar Tone around 7–9.`;
}

function buildAmpDials(
  song: SongProfile,
  userGear: UserGear,
  captured: CapturedToneProfile | null,
): { dials: AmpDialSettings; adjustments: string[] } {
  const amp = AMP_OPTIONS.find((a) => a.id === userGear.ampType) ?? AMP_OPTIONS[0];
  const guitar = GUITAR_OPTIONS.find((g) => g.id === userGear.guitarType) ?? GUITAR_OPTIONS[0];

  // Calculate baseline desired offsets relative to user's amp voicing
  const bassDiff = (song.bands.subBass + song.bands.lows) / 2 - (amp.nativeCharacter.subBass + amp.nativeCharacter.lows) / 2;
  const midDiff = (song.bands.lowMids + song.bands.highMids) / 2 - (amp.nativeCharacter.lowMids + amp.nativeCharacter.highMids) / 2;
  const trebDiff = (song.bands.presence + song.bands.airFizz) / 2 - (amp.nativeCharacter.presence + amp.nativeCharacter.airFizz) / 2;

  let bass = clamp(5 + bassDiff / 13, 1.5, 9);
  let mid = clamp(5.5 + midDiff / 12, 1.5, 9.5);
  let treble = clamp(5.5 + trebDiff / 13, 2, 9);
  let presence = clamp(5 + (song.bands.presence - 65) / 14, 2, 9);

  // Compensate slightly for pickup brightness/thickness
  if (guitar.pickupFamily === 'single-coil' && song.idealRig.pickup.includes('Humbucker')) {
    bass += 0.8;
    mid += 0.7;
    treble -= 0.8;
  } else if (guitar.pickupFamily === 'humbucker' && song.idealRig.pickup.includes('Single-Coil')) {
    bass -= 0.8;
    treble += 0.8;
  }

  // Compensate for 8" small speakers (don't crank bass to 10 or it farts out)
  if (amp.speakerInches === 8 && bass > 7) {
    bass = 7;
  }

  // Bedroom Fletcher-Munson nudge
  if (userGear.practiceVolume === 'bedroom') {
    bass = clamp(bass + 0.5, 1.5, 8.5);
    treble = clamp(treble + 0.5, 2, 9);
  }

  // Gain staging relative to amp capability & whether user has drive pedals
  const hasDrivePedal =
    userGear.ownedPedals.includes('overdrive') ||
    userGear.ownedPedals.includes('distortion') ||
    userGear.ownedPedals.includes('fuzz');

  let channel = 'Clean / Edge';
  let gain = clamp(song.gainLevel / 10, 1.5, 9.5);

  if (amp.id === 'american-clean') {
    channel = 'Normal / Clean';
    gain = song.gainLevel > 50 && hasDrivePedal ? 4.0 : clamp(song.gainLevel / 8.5, 2, 8.5);
  } else if (amp.id === 'modeling-combo' || amp.id === 'direct-sim') {
    channel =
      song.gainClass === 'clean'
        ? 'Clean Model (Blackface / Twin)'
        : song.gainClass === 'edge'
          ? 'Edge / Tweed / AC Crunch'
          : song.gainClass === 'crunch'
            ? 'British Crunch (Plexi / JCM)'
            : 'High-Gain Lead / Modern Stack';
    gain = clamp(song.gainLevel / 10, 1.5, 9);
  } else if (amp.id === 'british-crunch') {
    channel = song.gainLevel >= 42 ? 'Crunch / Lead' : 'Clean';
    gain = clamp(song.gainLevel / 9.5, 1.5, 9.5);
  } else if (amp.id === 'modern-high-gain') {
    channel = song.gainLevel >= 55 ? 'Modern Red / Lead' : song.gainLevel >= 28 ? 'Crunch / Orange' : 'Clean';
    gain = clamp(song.gainLevel / 10.5, 1.5, 8.5);
  } else if (amp.id === 'chime-class-a') {
    channel = 'Top Boost';
    gain = clamp(song.gainLevel / 8.5, 2, 9);
  } else {
    channel = song.gainLevel >= 40 ? 'Overdrive Channel' : 'Clean Channel';
    gain = clamp(song.gainLevel / 9.5, 2, 9);
  }

  const reverbMap: Record<SongProfile['effects']['reverb'], number> = {
    Dry: 0,
    'Light Room': 2,
    Spring: 4.5,
    'Plate / Hall': 5.5,
    'Ambient Wash': 7.5,
  };

  const adjustments: string[] = [];

  if (captured) {
    const lowDelta = (captured.bands.subBass + captured.bands.lows) / 2 - (song.bands.subBass + song.bands.lows) / 2;
    const midDelta = (captured.bands.lowMids + captured.bands.highMids) / 2 - (song.bands.lowMids + song.bands.highMids) / 2;
    const highDelta = (captured.bands.presence + captured.bands.airFizz) / 2 - (song.bands.presence + song.bands.airFizz) / 2;
    const gainDelta = captured.gainScore - song.gainLevel;

    if (lowDelta > 9) {
      bass = clamp(bass - 1.5, 1, 9);
      adjustments.push(`Your 5s capture has heavy low-end (+${Math.round(lowDelta)} pts above target) — cut Amp Bass down ~1.5–2 notches.`);
    } else if (lowDelta < -9) {
      bass = clamp(bass + 1.5, 1, 9);
      adjustments.push(`Your 5s capture sounds thin in the lows (${Math.round(lowDelta)} pts below target) — nudge Bass up ~1.5 notches (or stand closer to a wall).`);
    }

    if (midDelta > 9) {
      mid = clamp(mid - 1.5, 1, 9.5);
      adjustments.push(`Measured Mids are ${Math.round(midDelta)} pts thicker/boxier than the track — scoop Amp Mids down ~1.5–2 notches.`);
    } else if (midDelta < -9) {
      mid = clamp(mid + 1.5, 1, 9.5);
      adjustments.push(`Measured Mids are ${Math.round(Math.abs(midDelta))} pts too scooped — push Amp Mids up ~1.5–2 notches so notes cut through.`);
    }

    if (highDelta > 9) {
      treble = clamp(treble - 1.5, 1, 9);
      presence = clamp(presence - 1.5, 1, 9);
      adjustments.push(`Measured top-end is bright/fizzy (+${Math.round(highDelta)} pts) — cut Treble/Presence ~1.5 notches and roll guitar Tone down slightly.`);
    } else if (highDelta < -9) {
      treble = clamp(treble + 1.5, 1, 9.5);
      presence = clamp(presence + 1.0, 1, 9.5);
      adjustments.push(`Measured top-end is dark (${Math.round(highDelta)} pts) — raise Treble/Presence ~1.5 notches for pick attack.`);
    }

    if (gainDelta > 15) {
      gain = clamp(gain - 1.5, 1, 9.5);
      adjustments.push(`Your guitar signal is noticeably more distorted (+${Math.round(gainDelta)} gain score) than the song — back off Gain ~1.5–2 notches so chords stay clear.`);
    } else if (gainDelta < -15) {
      gain = clamp(gain + 1.5, 1, 9.5);
      adjustments.push(`Your tone is ${Math.round(Math.abs(gainDelta))} pts cleaner than the song — push Gain higher or engage an Overdrive/Distortion pedal.`);
    }

    if (adjustments.length === 0) {
      adjustments.push('Your measured frequency curve and gain saturation are already very close to the song — fine-tune ±0.5 on your amp dials.');
    }
  } else {
    adjustments.push(`Preset starting point calculated for your ${amp.shortName}. Run the 5-second Mic Analyzer so ToneTune can measure your exact room sound and refine these knobs.`);
  }

  return {
    dials: {
      channel,
      gain: roundHalf(gain),
      bass: roundHalf(bass),
      mid: roundHalf(mid),
      treble: roundHalf(treble),
      presence: roundHalf(presence),
      reverb: roundHalf(reverbMap[song.effects.reverb]),
    },
    adjustments,
  };
}

function formatSettings(settings: Record<string, string>): string {
  return Object.entries(settings)
    .map(([k, v]) => `${k}: ${v}`)
    .join(' · ');
}

function buildPedalActions(
  song: SongProfile,
  userGear: UserGear,
  captured: CapturedToneProfile | null,
): { actions: PedalActionItem[]; noNewGearNeeded: boolean } {
  const actions: PedalActionItem[] = [];
  const isModelingOrSim =
    userGear.ampType === 'modeling-combo' || userGear.ampType === 'direct-sim';
  let hasBuyGap = false;

  for (const spec of song.idealRig.pedals) {
    const owned = userGear.ownedPedals.includes(spec.pedalCategory);

    if (owned) {
      actions.push({
        role: spec.role,
        status: 'use-owned',
        title: `Use your ${spec.pedalCategory.toUpperCase()} pedal`,
        settingsText: formatSettings(spec.settings),
        explanation: spec.why,
      });
      continue;
    }

    if (isModelingOrSim) {
      actions.push({
        role: spec.role,
        status: 'use-owned',
        title: `Enable built-in ${spec.pedalCategory} block in your ${userGear.ampType === 'modeling-combo' ? 'modeling amp' : 'amp sim'}`,
        settingsText: formatSettings(spec.settings),
        explanation: `${spec.why} (No external pedal purchase needed — your rig already simulates this circuit!)`,
      });
      continue;
    }

    // Check if another owned drive/pedal can cover it before recommending any purchase
    const hasOverdrive = userGear.ownedPedals.includes('overdrive');
    const hasDistortion = userGear.ownedPedals.includes('distortion');
    const hasFuzz = userGear.ownedPedals.includes('fuzz');

    if (
      (spec.pedalCategory === 'distortion' && (hasOverdrive || hasFuzz)) ||
      (spec.pedalCategory === 'overdrive' && hasDistortion) ||
      (spec.pedalCategory === 'fuzz' && hasDistortion)
    ) {
      const subName = hasOverdrive ? 'Overdrive' : hasDistortion ? 'Distortion' : 'Fuzz';
      actions.push({
        role: spec.role,
        status: 'use-owned',
        title: `Substitute your ${subName} pedal before buying anything`,
        settingsText: formatSettings(spec.settings),
        explanation: `You don't own a dedicated ${spec.pedalCategory}, but your ${subName} + amp gain gets ~80% there. (${spec.why})`,
      });
      continue;
    }

    // If amp already handles gain natively (e.g. modern-high-gain or british-crunch), skip suggesting drive/EQ buy unless strictly required
    if (
      !spec.requiredForSignature ||
      (spec.pedalCategory === 'overdrive' &&
        (userGear.ampType === 'british-crunch' || userGear.ampType === 'modern-high-gain'))
    ) {
      actions.push({
        role: spec.role,
        status: 'optional-upgrade',
        title: `Optional: ${spec.pedalCategory} (${spec.examplePedals.budget})`,
        settingsText: formatSettings(spec.settings),
        explanation: `Not required — your amp can handle most of this without buying a pedal. ${spec.why}`,
        examples: spec.examplePedals,
      });
      continue;
    }

    hasBuyGap = true;
    actions.push({
      role: spec.role,
      status: 'buy-gap',
      title: `Missing signature pedal: ${spec.pedalCategory}`,
      settingsText: formatSettings(spec.settings),
      explanation: `Your current setup lacks this signature effect: ${spec.why}`,
      examples: spec.examplePedals,
    });
  }

  // Special check: clean amp trying high-gain song with zero drive pedals
  if (
    userGear.ampType === 'american-clean' &&
    song.gainLevel >= 62 &&
    !userGear.ownedPedals.includes('overdrive') &&
    !userGear.ownedPedals.includes('distortion') &&
    !userGear.ownedPedals.includes('fuzz')
  ) {
    hasBuyGap = true;
    actions.unshift({
      role: 'Core Gain Source',
      status: 'buy-gap',
      title: 'Add a Distortion or Overdrive pedal (clean amp headroom limit)',
      settingsText: 'Drive: 7/10 · Tone: 5.5/10 · Level: 6/10',
      explanation:
        'American clean tube combos stay clean at normal volumes. Rather than buying a whole new metal amp, one $40–$100 distortion/overdrive pedal turns your clean amp into a rock rig.',
      examples: {
        budget: 'ProCo RAT 2 / Boss DS-1 / Joyo UZI',
        classic: 'Friedman BE-OD / Revv G3 / Boss SD-1 + DS-1',
      },
    });
  }

  // Check if captured tone shows excessive reverb/delay on a dry riff song
  if (
    captured &&
    song.effects.reverb === 'Dry' &&
    captured.sustainDecayScore > 74 &&
    (userGear.ownedPedals.includes('reverb') || userGear.ownedPedals.includes('delay'))
  ) {
    actions.push({
      role: 'Tighten Riff Definition',
      status: 'turn-off',
      title: 'Bypass Reverb / Delay pedals for this track',
      settingsText: 'Reverb: OFF · Delay: OFF',
      explanation:
        'Your 5s capture showed a long reverberant decay tail, whereas this song is studio-dry for punchy palm-muted stops.',
    });
  }

  return { actions, noNewGearNeeded: !hasBuyGap };
}

function buildPhysicsChecks(
  song: SongProfile,
  userGear: UserGear,
  captured: CapturedToneProfile | null,
): PhysicsCheckItem[] {
  const checks: PhysicsCheckItem[] = [];
  const amp = AMP_OPTIONS.find((a) => a.id === userGear.ampType) ?? AMP_OPTIONS[0];
  const guitar = GUITAR_OPTIONS.find((g) => g.id === userGear.guitarType) ?? GUITAR_OPTIONS[0];

  // 1. Small 8" Speaker / Bedroom Physics
  if (amp.speakerInches === 8 && (song.bands.subBass >= 58 || song.idealRig.speakerCount >= 4)) {
    checks.push({
      severity: 'limit',
      title: '8" Practice Speaker vs. 4×12 Cabinet Physics',
      detail: `Your 8" speaker cone physically rolls off below ~110 Hz and lacks the air push and wooden resonance of ${song.artist}’s ${song.idealRig.speakerCab}. Cranking Bass past 7 will make it boxy/flubby rather than heavier.`,
      mitigation: 'Place the amp near a wall (raises low-end coupling ~3 dB) or tilt it up toward your ears so you hear true midrange instead of floor bounce.',
    });
  }

  // 2. Pickup Topology Mismatch
  const songWantsHumbucker = song.idealRig.pickup.includes('Humbucker');
  const songWantsSingle = song.idealRig.pickup.includes('Single-Coil');

  if (guitar.pickupFamily === 'single-coil' && songWantsHumbucker) {
    checks.push({
      severity: song.gainLevel >= 70 ? 'warning' : 'info',
      title: 'Single-Coil vs. Humbucker Midrange & Hum',
      detail: 'Single coils have narrower aperture and higher resonant peak (~4–5 kHz) than humbuckers, plus 60-cycle hum under high gain.',
      mitigation: 'Roll your guitar Tone knob down to ~5–6 (cuts that extra high peak), use Position 2 or 4 if noiseless hum-canceling, or stack an Overdrive/EQ pedal to thicken low-mids.',
    });
  } else if (guitar.pickupFamily === 'humbucker' && songWantsSingle) {
    checks.push({
      severity: 'info',
      title: 'Humbucker vs. Single-Coil Glassiness',
      detail: 'Dual coils naturally cancel high-frequency air and compress pick snap compared to a Strat/Tele single coil.',
      mitigation: 'If your guitar has coil-split, pull it! Otherwise back your guitar Volume down to ~7.5–8 to reduce pickup inductance load and brighten the transient.',
    });
  } else if (guitar.pickupFamily === 'piezo') {
    checks.push({
      severity: 'limit',
      title: 'Acoustic-Electric Piezo Feedback Ceiling',
      detail: 'Hollow acoustic bodies resonate with room sound and shriek with feedback if pushed into high-gain amp saturation.',
      mitigation: 'Stick to clean or very light edge-of-breakup tones, face away from your amp speaker, and cut 200–300 Hz body boom.',
    });
  }

  // 3. Bedroom Fletcher-Munson Equal-Loudness Curve
  if (userGear.practiceVolume === 'bedroom') {
    checks.push({
      severity: 'info',
      title: 'Bedroom Volume & Fletcher-Munson Ear Curve',
      detail: 'At quiet bedroom volumes (~65–75 dB), human ears naturally perceive less sub-bass and sparkle, and your amp’s speaker & power tubes aren’t compressing.',
      mitigation: 'Nudge Bass and Treble up ~0.5–1 notch at quiet volume, and don’t judge a tone too harshly until you’re a few feet in front of the speaker.',
    });
  }

  // 4. Room / Phone Mic Coloration + Clipping Warning
  if (userGear.inputMethod === 'phone-mic') {
    checks.push({
      severity: captured?.clippingDetected ? 'warning' : 'info',
      title: captured?.clippingDetected
        ? 'Microphone Clipping Detected During Capture!'
        : 'Room Mic Placement Matters (Off-Axis Rule)',
      detail: captured?.clippingDetected
        ? 'Your guitar amp overloaded your mic capsule on peaks, which artificially inflates measured distortion/fizz.'
        : 'Pointing a phone mic dead-center at the speaker dust cap captures harsh 5–8 kHz cone fizz that you don’t actually hear standing up.',
      mitigation: captured?.clippingDetected
        ? 'Move the phone/mic 3–4 feet away or lower amp Master volume slightly and re-run the 5s capture.'
        : 'Place your phone 2–3 feet away angled ~30° off-center from the speaker cone for the truest reading.',
    });
  }

  return checks;
}

export function generateCoachingPlan(
  song: SongProfile,
  userGear: UserGear,
  captured: CapturedToneProfile | null,
): RigCoachingPlan {
  const amp = AMP_OPTIONS.find((a) => a.id === userGear.ampType) ?? AMP_OPTIONS[0];
  const guitar = GUITAR_OPTIONS.find((g) => g.id === userGear.guitarType) ?? GUITAR_OPTIONS[0];

  const comparisonBands: FrequencyBands = captured
    ? captured.bands
    : {
        subBass: Math.round((guitar.baselineBands.subBass + amp.nativeCharacter.subBass) / 2),
        lows: Math.round((guitar.baselineBands.lows + amp.nativeCharacter.lows) / 2),
        lowMids: Math.round((guitar.baselineBands.lowMids + amp.nativeCharacter.lowMids) / 2),
        highMids: Math.round((guitar.baselineBands.highMids + amp.nativeCharacter.highMids) / 2),
        presence: Math.round((guitar.baselineBands.presence + amp.nativeCharacter.presence) / 2),
        airFizz: Math.round((guitar.baselineBands.airFizz + amp.nativeCharacter.airFizz) / 2),
      };

  const bandDeltas: BandDelta[] = BAND_META.map(({ key, label, rangeHz }) => {
    const you = comparisonBands[key];
    const target = song.bands[key];
    const diff = you - target;
    let advice = 'On target';
    if (diff >= 12) advice = `Cut (~${Math.round(diff)} pts too hot)`;
    else if (diff >= 6) advice = 'Trim slightly';
    else if (diff <= -12) advice = `Boost (~${Math.abs(Math.round(diff))} pts shy)`;
    else if (diff <= -6) advice = 'Add slight boost';

    return { key, label, rangeHz, you, target, diff, advice };
  });

  const currentMatchPct = captured
    ? computeToneSimilarityPct(captured.bands, captured.gainScore, song)
    : null;

  // Estimate achievable match honestly given physical rig ceiling
  let ceiling = 96;
  if (amp.speakerInches === 8 && song.bands.subBass >= 55) ceiling -= 11;
  if (guitar.pickupFamily === 'piezo' && song.gainLevel >= 45) ceiling -= 28;
  else if (
    (guitar.pickupFamily === 'single-coil' && song.idealRig.pickup.includes('Humbucker')) ||
    (guitar.pickupFamily === 'humbucker' && song.idealRig.pickup.includes('Single-Coil'))
  ) {
    ceiling -= 7;
  }

  const { actions: pedalActions, noNewGearNeeded } = buildPedalActions(song, userGear, captured);
  if (!noNewGearNeeded) {
    ceiling -= 8;
  }
  if (amp.id === 'modeling-combo' || amp.id === 'direct-sim') {
    ceiling = Math.max(ceiling, 92);
  }
  const achievableMatchPct = Math.round(
    clamp(Math.max(currentMatchPct ? currentMatchPct + 4 : 0, ceiling), 52, 97),
  );

  const pickupAdvice = buildPickupAdvice(song, userGear.guitarType);
  const { dials: ampDials, adjustments: ampKnobAdjustments } = buildAmpDials(
    song,
    userGear,
    captured,
  );
  const physicsChecks = buildPhysicsChecks(song, userGear, captured);

  const summaryHeadline = noNewGearNeeded
    ? `You can hit ~${achievableMatchPct}% of "${song.title}" with the gear you already own — no new pedals required.`
    : `Your current rig can reach ~${achievableMatchPct}% with EQ tweaks; one signature pedal bridges the final gap.`;

  return {
    currentMatchPct,
    achievableMatchPct,
    summaryHeadline,
    pickupAdvice,
    ampDials,
    ampKnobAdjustments,
    bandDeltas,
    pedalActions,
    physicsChecks,
    noNewGearNeeded,
  };
}
