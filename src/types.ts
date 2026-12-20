export type BandKey =
  | 'subBass'
  | 'lows'
  | 'lowMids'
  | 'highMids'
  | 'presence'
  | 'airFizz';

export interface FrequencyBands {
  /** 60 - 140 Hz: sub weight, drop-tuning thump, palm-mute chest punch */
  subBass: number;
  /** 140 - 300 Hz: body warmth vs muddiness */
  lows: number;
  /** 300 - 700 Hz: fullness, woody warmth vs boxiness */
  lowMids: number;
  /** 700 - 2200 Hz: guitar bark, midrange cut, vocal presence */
  highMids: number;
  /** 2200 - 5000 Hz: pick attack, edge, string chime */
  presence: number;
  /** 5000 - 9000 Hz: air, sizzle vs harsh solid-state fizz */
  airFizz: number;
}

export interface StringTarget {
  stringNum: 6 | 5 | 4 | 3 | 2 | 1;
  note: string;
  freqHz: number;
}

export interface TuningSpec {
  id: string;
  name: string;
  shortName: string;
  referenceHz: number;
  tuningNote?: string;
  strings: StringTarget[];
}

export type GainClass =
  | 'clean'
  | 'edge'
  | 'crunch'
  | 'high-gain'
  | 'fuzz';

export type HarmonicCharacter =
  | 'pure-clean'
  | 'warm-even'
  | 'balanced-tube'
  | 'tight-aggressive'
  | 'thick-fuzz';

export interface PedalSpec {
  role: string;
  pedalCategory: PedalCategoryId;
  examplePedals: { budget: string; classic: string };
  settings: Record<string, string>;
  why: string;
  requiredForSignature: boolean;
}

export type SongCategory =
  | 'popular-recent'
  | 'charts'
  | 'classic-rock'
  | 'grunge-alt'
  | 'metal-drop'
  | 'custom'
  | 'global';

export interface AudioActivityState {
  listening: boolean;
  matched: boolean;
  mode: 'tune' | 'match' | null;
  liveCents?: number;
  liveMatchPct?: number | null;
}

export interface SongProfile {
  id: string;
  title: string;
  artist: string;
  year: number;
  genre: string;
  category: SongCategory;
  source?: 'curated' | 'itunes' | 'musicbrainz' | 'custom-audio';
  isEstimatedProfile?: boolean;
  previewUrl?: string;
  storeUrl?: string;
  artworkUrl?: string;
  tuning: TuningSpec;
  bands: FrequencyBands;
  gainLevel: number; // 0 - 100
  gainClass: GainClass;
  harmonicCharacter: HarmonicCharacter;
  brightnessHz: number;
  crestFactorDb: number; // higher = cleaner dynamic transients, lower = compressed/saturated
  effects: {
    modulation: string;
    delayMs: number | null;
    reverb: 'Dry' | 'Light Room' | 'Spring' | 'Plate / Hall' | 'Ambient Wash';
  };
  idealRig: {
    pickup: 'Neck Single-Coil' | 'Neck/Mid Single-Coil' | 'Bridge Single-Coil' | 'Neck Humbucker' | 'Bridge Humbucker' | 'P90';
    guitarNote: string;
    ampArchetype: string;
    speakerCab: string;
    cabSizeInches: 10 | 12;
    speakerCount: 1 | 2 | 4;
    pedals: PedalSpec[];
  };
  playingTip: string;
}

export type GuitarTypeId =
  | 'strat-sss'
  | 'strat-hss'
  | 'tele-ss'
  | 'lp-hh'
  | 'p90'
  | 'active-hh'
  | 'acoustic-electric';

export type AmpTypeId =
  | 'practice-8'
  | 'modeling-combo'
  | 'american-clean'
  | 'british-crunch'
  | 'modern-high-gain'
  | 'chime-class-a'
  | 'direct-sim';

export type PedalCategoryId =
  | 'overdrive'
  | 'distortion'
  | 'fuzz'
  | 'eq'
  | 'compressor'
  | 'modulation'
  | 'delay'
  | 'reverb'
  | 'wah'
  | 'noise-gate';

export type InputMethodId = 'phone-mic' | 'usb-interface';

export interface UserGear {
  guitarType: GuitarTypeId;
  ampType: AmpTypeId;
  ownedPedals: PedalCategoryId[];
  inputMethod: InputMethodId;
  practiceVolume: 'bedroom' | 'rehearsal';
}

export interface CapturedToneProfile {
  capturedAt: string;
  source: 'mic' | 'file' | 'simulator';
  durationSec: number;
  activeFrames: number;
  avgRmsDb: number;
  bands: FrequencyBands;
  gainScore: number; // 0 - 100 estimated saturation
  gainLabel: string;
  crestFactorDb: number;
  oddEvenRatio: number; // > 1 means odd harmonics dominate (hard clip / fuzz), < 1 even/warm
  harmonicBalanceLabel: string;
  spectralCentroidHz: number;
  spectralFlatness: number; // 0 - 1
  sustainDecayScore: number; // 0 - 100
  tailHint: string;
  spectrumCurve: { hz: number; db: number }[];
  clippingDetected: boolean;
}

export interface BandDelta {
  key: BandKey;
  label: string;
  rangeHz: string;
  you: number;
  target: number;
  diff: number; // you - target
  advice: string;
}

export interface AmpDialSettings {
  channel: string;
  gain: number; // 1 - 10
  bass: number; // 1 - 10
  mid: number; // 1 - 10
  treble: number; // 1 - 10
  presence: number; // 1 - 10
  reverb: number; // 0 - 10
}

export interface PedalActionItem {
  role: string;
  status: 'use-owned' | 'optional-upgrade' | 'buy-gap' | 'turn-off';
  title: string;
  settingsText: string;
  explanation: string;
  examples?: { budget: string; classic: string };
}

export interface PhysicsCheckItem {
  severity: 'info' | 'warning' | 'limit';
  title: string;
  detail: string;
  mitigation: string;
}

export interface RigCoachingPlan {
  currentMatchPct: number | null;
  achievableMatchPct: number;
  summaryHeadline: string;
  pickupAdvice: string;
  ampDials: AmpDialSettings;
  ampKnobAdjustments: string[];
  bandDeltas: BandDelta[];
  pedalActions: PedalActionItem[];
  physicsChecks: PhysicsCheckItem[];
  noNewGearNeeded: boolean;
}
