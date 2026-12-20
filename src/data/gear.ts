import type {
  AmpTypeId,
  FrequencyBands,
  GuitarTypeId,
  PedalCategoryId,
} from '../types';

export interface GuitarOption {
  id: GuitarTypeId;
  name: string;
  shortName: string;
  pickupFamily: 'single-coil' | 'humbucker' | 'p90' | 'active' | 'piezo';
  baselineBands: FrequencyBands;
  outputGainOffset: number;
  description: string;
}

export interface AmpOption {
  id: AmpTypeId;
  name: string;
  shortName: string;
  speakerInches: 8 | 10 | 12;
  maxGainCapability: number; // 0 - 100
  nativeCharacter: FrequencyBands;
  voicingHint: string;
  description: string;
}

export interface PedalOption {
  id: PedalCategoryId;
  name: string;
  shortName: string;
  roleSummary: string;
}

export const GUITAR_OPTIONS: GuitarOption[] = [
  {
    id: 'strat-sss',
    name: 'S-Style Single Coils (SSS)',
    shortName: 'Strat SSS',
    pickupFamily: 'single-coil',
    baselineBands: {
      subBass: 36,
      lows: 48,
      lowMids: 54,
      highMids: 68,
      presence: 78,
      airFizz: 62,
    },
    outputGainOffset: -8,
    description: 'Bright, glassy upper-mids and snappy attack; lower output and 60-cycle hum under high gain.',
  },
  {
    id: 'strat-hss',
    name: 'HSS Superstrat (Bridge Humbucker + Single Coils)',
    shortName: 'Superstrat HSS',
    pickupFamily: 'humbucker',
    baselineBands: {
      subBass: 48,
      lows: 58,
      lowMids: 62,
      highMids: 70,
      presence: 70,
      airFizz: 55,
    },
    outputGainOffset: 2,
    description: 'Versatile bridge humbucker for rock/metal plus single-coil neck/middle for clean sparkle.',
  },
  {
    id: 'tele-ss',
    name: 'T-Style Single Coils (Telecaster)',
    shortName: 'Tele SS',
    pickupFamily: 'single-coil',
    baselineBands: {
      subBass: 38,
      lows: 50,
      lowMids: 58,
      highMids: 74,
      presence: 82,
      airFizz: 64,
    },
    outputGainOffset: -5,
    description: 'Punchy midrange twang and sharp bridge bite; great for classic rock, indie, and country.',
  },
  {
    id: 'lp-hh',
    name: 'Dual Humbuckers (Les Paul / SG / 335)',
    shortName: 'Dual Humbucker',
    pickupFamily: 'humbucker',
    baselineBands: {
      subBass: 60,
      lows: 70,
      lowMids: 74,
      highMids: 66,
      presence: 58,
      airFizz: 44,
    },
    outputGainOffset: 10,
    description: 'Thick low-mids, creamy sustain, and higher output that drives amps into crunch easily.',
  },
  {
    id: 'p90',
    name: 'P-90 Single Coils',
    shortName: 'P-90',
    pickupFamily: 'p90',
    baselineBands: {
      subBass: 52,
      lows: 62,
      lowMids: 70,
      highMids: 74,
      presence: 66,
      airFizz: 50,
    },
    outputGainOffset: 5,
    description: 'Raw midrange grit between a Strat single-coil and a humbucker.',
  },
  {
    id: 'active-hh',
    name: 'Active Humbuckers (EMG / Modern Metal)',
    shortName: 'Active HH',
    pickupFamily: 'active',
    baselineBands: {
      subBass: 62,
      lows: 60,
      lowMids: 56,
      highMids: 76,
      presence: 78,
      airFizz: 56,
    },
    outputGainOffset: 16,
    description: 'Tight, compressed low end and high output built for precision modern metal.',
  },
  {
    id: 'acoustic-electric',
    name: 'Acoustic-Electric / Piezo',
    shortName: 'Acoustic-Elec',
    pickupFamily: 'piezo',
    baselineBands: {
      subBass: 44,
      lows: 58,
      lowMids: 52,
      highMids: 62,
      presence: 76,
      airFizz: 80,
    },
    outputGainOffset: -18,
    description: 'Natural acoustic resonance with bright top-end shimmer; prone to feedback under heavy gain.',
  },
];

export const AMP_OPTIONS: AmpOption[] = [
  {
    id: 'practice-8',
    name: 'Small 8" Practice Solid-State Combo (10–20W)',
    shortName: '8" Practice Amp',
    speakerInches: 8,
    maxGainCapability: 72,
    nativeCharacter: {
      subBass: 26,
      lows: 42,
      lowMids: 66,
      highMids: 74,
      presence: 68,
      airFizz: 66,
    },
    voicingHint: 'Boxy 8" cone naturally rolls off deep sub-bass and can sound fizzy at high gain.',
    description: 'Entry-level bedroom combos (Fender Frontman 10G, Marshall MG10, Squier SP-10).',
  },
  {
    id: 'modeling-combo',
    name: 'Digital Modeling Combo (Katana / Spark / Mustang)',
    shortName: 'Modeling Combo',
    speakerInches: 12,
    maxGainCapability: 95,
    nativeCharacter: {
      subBass: 54,
      lows: 60,
      lowMids: 62,
      highMids: 66,
      presence: 66,
      airFizz: 52,
    },
    voicingHint: 'Built-in amp models and effects can emulate nearly any chain when dialed carefully.',
    description: 'Flexible DSP combos with built-in overdrive, modulation, delay, and reverb.',
  },
  {
    id: 'american-clean',
    name: 'American Clean Tube Combo (Fender Twin / Deluxe / Blues Jr)',
    shortName: 'American Clean',
    speakerInches: 12,
    maxGainCapability: 45,
    nativeCharacter: {
      subBass: 58,
      lows: 64,
      lowMids: 48,
      highMids: 58,
      presence: 74,
      airFizz: 58,
    },
    voicingHint: 'Scooped midrange and huge clean headroom — relies on pedals for heavy distortion.',
    description: 'Sparkly cleans, scooped mids, deep spring reverb, great pedal platform.',
  },
  {
    id: 'british-crunch',
    name: 'British Crunch Amp (Marshall DSL / JCM / Plexi)',
    shortName: 'British Crunch',
    speakerInches: 12,
    maxGainCapability: 82,
    nativeCharacter: {
      subBass: 50,
      lows: 58,
      lowMids: 66,
      highMids: 78,
      presence: 72,
      airFizz: 54,
    },
    voicingHint: 'Signature upper-mid bark and tight rock crunch; needs EQ or boost for modern scooped metal.',
    description: 'Classic rock crunch with assertive upper-midrange punch.',
  },
  {
    id: 'modern-high-gain',
    name: 'Modern High-Gain Amp (Mesa Recto / 5150 / 6505)',
    shortName: 'Modern High-Gain',
    speakerInches: 12,
    maxGainCapability: 100,
    nativeCharacter: {
      subBass: 72,
      lows: 68,
      lowMids: 54,
      highMids: 72,
      presence: 74,
      airFizz: 58,
    },
    voicingHint: 'Massive low-end thump and saturation built-in; keep Bass moderate to avoid mud.',
    description: 'Heavy multi-stage preamp saturation built for metal and hard rock.',
  },
  {
    id: 'chime-class-a',
    name: 'Chimey Class-A Combo (Vox AC15 / AC30)',
    shortName: 'Class-A Chime',
    speakerInches: 12,
    maxGainCapability: 62,
    nativeCharacter: {
      subBass: 42,
      lows: 50,
      lowMids: 60,
      highMids: 76,
      presence: 80,
      airFizz: 62,
    },
    voicingHint: 'Bell-like upper chime and compressed breakup; Top Boost treble interacts strongly with mids.',
    description: 'Rich harmonic chime, jangle, and sweet edge-of-breakup.',
  },
  {
    id: 'direct-sim',
    name: 'Audio Interface + Amp Sim / Studio Monitors',
    shortName: 'Interface / Sim',
    speakerInches: 12,
    maxGainCapability: 100,
    nativeCharacter: {
      subBass: 56,
      lows: 60,
      lowMids: 60,
      highMids: 64,
      presence: 66,
      airFizz: 50,
    },
    voicingHint: 'Impulse Responses (IRs) give full control over any virtual cabinet, mic, and EQ curve.',
    description: 'Direct guitar into DAW/plugins or FRFR monitors.',
  },
];

export const PEDAL_OPTIONS: PedalOption[] = [
  {
    id: 'overdrive',
    name: 'Overdrive (TS9 / SD-1 / Klon)',
    shortName: 'Overdrive',
    roleSummary: 'Tightens bass & pushes amp mids into singing crunch',
  },
  {
    id: 'distortion',
    name: 'Distortion (DS-1 / RAT / Crunch Box)',
    shortName: 'Distortion',
    roleSummary: 'Adds hard-clipped rock/grunge grit onto a clean amp',
  },
  {
    id: 'fuzz',
    name: 'Fuzz (Big Muff / Fuzz Face)',
    shortName: 'Fuzz',
    roleSummary: 'Thick square-wave sustain for Hendrix, Floyd & Sabbath',
  },
  {
    id: 'eq',
    name: 'Graphic / Parametric EQ',
    shortName: 'EQ Pedal',
    roleSummary: 'Sculpts mid-scoops, removes mud, or fixes pickup mismatch',
  },
  {
    id: 'compressor',
    name: 'Compressor',
    shortName: 'Compressor',
    roleSummary: 'Evens out clean picking dynamics and boosts sustain',
  },
  {
    id: 'modulation',
    name: 'Chorus / Phaser / Flanger',
    shortName: 'Modulation',
    roleSummary: 'Shimmering movement for 80s rock, grunge cleans & solos',
  },
  {
    id: 'delay',
    name: 'Delay (Analog / Digital)',
    shortName: 'Delay',
    roleSummary: 'Echoes for lead depth, slapback, or rhythmic U2 repeats',
  },
  {
    id: 'reverb',
    name: 'Reverb (Spring / Hall / Plate)',
    shortName: 'Reverb',
    roleSummary: 'Adds room space if your amp lacks built-in reverb',
  },
  {
    id: 'wah',
    name: 'Wah / Envelope Filter',
    shortName: 'Wah',
    roleSummary: 'Expressive vocal sweep or "cocked wah" midrange focus',
  },
  {
    id: 'noise-gate',
    name: 'Noise Gate',
    shortName: 'Noise Gate',
    roleSummary: 'Silences hum and tightens staccato high-gain chugs',
  },
];
