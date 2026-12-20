import { TUNING_PRESETS } from '../data/songs';
import type {
  CapturedToneProfile,
  FrequencyBands,
  GainClass,
  HarmonicCharacter,
  PedalSpec,
  SongProfile,
} from '../types';

interface ITunesResultItem {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName?: string;
  primaryGenreName?: string;
  releaseDate?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  artworkUrl60?: string;
}

interface ITunesResponse {
  resultCount: number;
  results: ITunesResultItem[];
}

interface MusicBrainzRecording {
  id: string;
  title: string;
  'first-release-date'?: string;
  'artist-credit'?: Array<{ name?: string; artist?: { name?: string } }>;
  tags?: Array<{ name: string; count?: number }>;
}

interface MusicBrainzResponse {
  recordings?: MusicBrainzRecording[];
}

interface RssFeedEntry {
  id?: { attributes?: { 'im:id'?: string } };
  'im:name'?: { label?: string };
  'im:artist'?: { label?: string };
  'im:image'?: Array<{ label?: string }>;
  'im:releaseDate'?: { label?: string };
  category?: { attributes?: { label?: string } };
  link?: Array<{ attributes?: { rel?: string; href?: string } }>;
}

interface RssFeedResponse {
  feed?: {
    entry?: RssFeedEntry | RssFeedEntry[];
  };
}

export interface GlobalSearchOutcome {
  songs: SongProfile[];
  provider: 'itunes' | 'musicbrainz';
}

const searchCache = new Map<string, GlobalSearchOutcome>();
let cachedChartSongs: SongProfile[] | null = null;

interface GenreBlueprint {
  bands: FrequencyBands;
  gainLevel: number;
  gainClass: GainClass;
  harmonicCharacter: HarmonicCharacter;
  brightnessHz: number;
  crestFactorDb: number;
  defaultTuningId: string;
  pickup: SongProfile['idealRig']['pickup'];
  ampArchetype: string;
  speakerCab: string;
  reverb: SongProfile['effects']['reverb'];
  modulation: string;
  delayMs: number | null;
  pedals: PedalSpec[];
  playingTip: string;
}

export function buildGenreBlueprint(genreRaw: string, year: number, title = ''): GenreBlueprint {
  const g = `${genreRaw} ${title}`.toLowerCase();

  if (g.includes('metal') || g.includes('hardcore') || g.includes('djent') || g.includes('thrash')) {
    return {
      bands: { subBass: 74, lows: 62, lowMids: 36, highMids: 64, presence: 80, airFizz: 56 },
      gainLevel: 86,
      gainClass: 'high-gain',
      harmonicCharacter: 'tight-aggressive',
      brightnessHz: 2220,
      crestFactorDb: 5.1,
      defaultTuningId: g.includes('metal') && year >= 1998 ? 'drop-d' : 'e-std',
      pickup: 'Bridge Humbucker',
      ampArchetype: 'High-Gain Modern Stack (Mesa / 5150 style)',
      speakerCab: '4x12 Closed-Back Vintage 30',
      reverb: 'Dry',
      modulation: 'None',
      delayMs: null,
      pedals: [
        {
          role: 'Tighten Low End',
          pedalCategory: 'overdrive',
          examplePedals: { budget: 'Ibanez TS Mini', classic: 'Maxon OD808 / Precision Drive' },
          settings: { Drive: '1/10', Tone: '6.5/10', Level: '8.5/10' },
          why: 'Cuts muddy sub-80 Hz before distortion so fast riffs stay percussive.',
          requiredForSignature: false,
        },
        {
          role: 'Mid-Scoop Clarity',
          pedalCategory: 'eq',
          examplePedals: { budget: 'Behringer EQ700', classic: 'MXR 10-Band EQ' },
          settings: { '750Hz': '-5 dB', '2.2kHz': '+2 dB' },
          why: 'Shapes modern metal scoop without burying pick attack.',
          requiredForSignature: false,
        },
      ],
      playingTip: 'Keep preamp gain around 7/10 and palm-mute near the bridge so heavy chords stay articulate.',
    };
  }

  if (g.includes('grunge') || g.includes('punk') || g.includes('alternative')) {
    return {
      bands: { subBass: 58, lows: 66, lowMids: 62, highMids: 76, presence: 78, airFizz: 60 },
      gainLevel: 72,
      gainClass: 'high-gain',
      harmonicCharacter: 'tight-aggressive',
      brightnessHz: 2140,
      crestFactorDb: 6.4,
      defaultTuningId: 'e-std',
      pickup: 'Bridge Humbucker',
      ampArchetype: 'Clean/Crunch Amp pushed by Distortion',
      speakerCab: '4x12 Closed-Back',
      reverb: 'Light Room',
      modulation: 'Light Chorus on clean verses',
      delayMs: null,
      pedals: [
        {
          role: '90s Alt Clipping',
          pedalCategory: 'distortion',
          examplePedals: { budget: 'Boss DS-1 / Joyo Splinter', classic: 'ProCo RAT / Boss DS-1' },
          settings: { Dist: '6.5/10', Tone: '5/10', Level: '7/10' },
          why: 'Delivers raw crunchy alternative-rock harmonic edge.',
          requiredForSignature: false,
        },
      ],
      playingTip: 'Keep Distortion Tone near noon so rhythms stay thick instead of brittle.',
    };
  }

  if (g.includes('blues') || g.includes('soul') || g.includes('r&b')) {
    return {
      bands: { subBass: 50, lows: 62, lowMids: 68, highMids: 70, presence: 72, airFizz: 48 },
      gainLevel: 38,
      gainClass: 'edge',
      harmonicCharacter: 'warm-even',
      brightnessHz: 1780,
      crestFactorDb: 10.6,
      defaultTuningId: 'e-std',
      pickup: 'Neck Single-Coil',
      ampArchetype: 'Warm American Tube Combo on edge of breakup',
      speakerCab: '1x12 / 2x12 Open-Back',
      reverb: 'Spring',
      modulation: 'None',
      delayMs: null,
      pedals: [
        {
          role: 'Warm Mid-Push',
          pedalCategory: 'overdrive',
          examplePedals: { budget: 'Joyo Vintage Overdrive', classic: 'Ibanez TS9 / Blues Driver' },
          settings: { Drive: '3/10', Tone: '5.5/10', Level: '7/10' },
          why: 'Thickens single-note bends with smooth, dynamic tube warmth.',
          requiredForSignature: false,
        },
      ],
      playingTip: 'Pick softly for clean verses and dig in hard on bends to trigger natural breakup.',
    };
  }

  if (g.includes('country') || g.includes('americana') || g.includes('folk')) {
    return {
      bands: { subBass: 40, lows: 54, lowMids: 60, highMids: 72, presence: 82, airFizz: 60 },
      gainLevel: 24,
      gainClass: 'edge',
      harmonicCharacter: 'warm-even',
      brightnessHz: 2150,
      crestFactorDb: 12.2,
      defaultTuningId: 'e-std',
      pickup: 'Bridge Single-Coil',
      ampArchetype: 'Clean Fender / Tweed Combo with crisp headroom',
      speakerCab: '1x12 Open-Back',
      reverb: 'Spring',
      modulation: 'None',
      delayMs: 110,
      pedals: [
        {
          role: 'Tele Snap Compression',
          pedalCategory: 'compressor',
          examplePedals: { budget: 'Mooer Yellow Comp', classic: 'Keeley Compressor Plus' },
          settings: { Sustain: '4/10', Blend: '5/10' },
          why: 'Pops country chicken-pickin’ riffs and keeps open strums balanced.',
          requiredForSignature: false,
        },
      ],
      playingTip: 'Pick closer to the bridge for twangy bite, or over the neck pickup for warm acoustic-like chords.',
    };
  }

  if (g.includes('jazz')) {
    return {
      bands: { subBass: 54, lows: 68, lowMids: 74, highMids: 58, presence: 42, airFizz: 26 },
      gainLevel: 12,
      gainClass: 'clean',
      harmonicCharacter: 'pure-clean',
      brightnessHz: 1180,
      crestFactorDb: 14.2,
      defaultTuningId: 'e-std',
      pickup: 'Neck Humbucker',
      ampArchetype: 'Ultra-Clean Solid-State / Fender Twin (flat warm EQ)',
      speakerCab: '1x12 / 1x15 Clean Speaker',
      reverb: 'Light Room',
      modulation: 'None',
      delayMs: null,
      pedals: [],
      playingTip: 'Switch to your Neck pickup and roll your guitar Tone knob down to 4–6 for warm, bell-like chord voicings.',
    };
  }

  if (g.includes('rock') || g.includes('classic')) {
    const isVintage = year > 0 && year < 1986;
    return {
      bands: { subBass: 52, lows: 62, lowMids: 68, highMids: 78, presence: 74, airFizz: 48 },
      gainLevel: isVintage ? 56 : 64,
      gainClass: 'crunch',
      harmonicCharacter: 'balanced-tube',
      brightnessHz: 1880,
      crestFactorDb: 8.2,
      defaultTuningId: 'e-std',
      pickup: 'Bridge Humbucker',
      ampArchetype: isVintage ? 'Vintage British Plexi Crunch' : 'British JCM Crunch',
      speakerCab: '4x12 Greenbacks / Vintage 30',
      reverb: 'Light Room',
      modulation: 'None',
      delayMs: null,
      pedals: [
        {
          role: 'Crunch Boost (if needed)',
          pedalCategory: 'overdrive',
          examplePedals: { budget: 'Boss SD-1', classic: 'Fulltone OCD / Boss BD-2' },
          settings: { Drive: '3.5/10', Tone: '6/10', Level: '7/10' },
          why: 'Adds classic rock harmonic sustain without turning chords blurry.',
          requiredForSignature: false,
        },
      ],
      playingTip: 'Keep guitar mids strong (6–8/10) — classic rock guitars cut through a band via midrange bark, not fizz.',
    };
  }

  // Pop / Indie / Funk / Electronic crossover default
  return {
    bands: { subBass: 46, lows: 58, lowMids: 58, highMids: 66, presence: 76, airFizz: 58 },
    gainLevel: 20,
    gainClass: 'clean',
    harmonicCharacter: 'pure-clean',
    brightnessHz: 2080,
    crestFactorDb: 13.0,
    defaultTuningId: 'e-std',
    pickup: 'Neck/Mid Single-Coil',
    ampArchetype: 'Clean American / Modeling Clean Platform',
    speakerCab: '2x12 Open-Back',
    reverb: 'Spring',
    modulation: 'Subtle Chorus',
    delayMs: null,
    pedals: [
      {
        role: 'Clean Polish & Pop',
        pedalCategory: 'compressor',
        examplePedals: { budget: 'Mooer Yellow Comp', classic: 'MXR Dyna Comp / Ego' },
        settings: { Sustain: '5/10', Level: '6/10' },
        why: 'Gives pop/funk rhythm parts tight studio snap.',
        requiredForSignature: false,
      },
    ],
    playingTip: 'Use light, snappy wrist strums and Position 2/4 on Strat-style pickups for shimmering radio-ready clarity.',
  };
}

function mapITunesItemToProfile(item: ITunesResultItem): SongProfile {
  const year = item.releaseDate ? new Date(item.releaseDate).getFullYear() : 2024;
  const genre = item.primaryGenreName || 'Rock / Pop';
  const blueprint = buildGenreBlueprint(genre, year, item.trackName);
  const tuning = TUNING_PRESETS.find((t) => t.id === blueprint.defaultTuningId) ?? TUNING_PRESETS[0];

  return {
    id: `itunes-${item.trackId}`,
    title: item.trackName,
    artist: item.artistName,
    year: Number.isFinite(year) ? year : 2024,
    genre,
    category: 'global',
    source: 'itunes',
    isEstimatedProfile: true,
    previewUrl: item.previewUrl,
    storeUrl: item.trackViewUrl,
    artworkUrl: item.artworkUrl60,
    tuning,
    bands: blueprint.bands,
    gainLevel: blueprint.gainLevel,
    gainClass: blueprint.gainClass,
    harmonicCharacter: blueprint.harmonicCharacter,
    brightnessHz: blueprint.brightnessHz,
    crestFactorDb: blueprint.crestFactorDb,
    effects: {
      modulation: blueprint.modulation,
      delayMs: blueprint.delayMs,
      reverb: blueprint.reverb,
    },
    idealRig: {
      pickup: blueprint.pickup,
      guitarNote: `Estimated from "${genre}" (${year}) studio conventions — capture 5s of the track or match your guitar to refine.`,
      ampArchetype: blueprint.ampArchetype,
      speakerCab: blueprint.speakerCab,
      cabSizeInches: 12,
      speakerCount: 2,
      pedals: blueprint.pedals,
    },
    playingTip: blueprint.playingTip,
  };
}

function mapMusicBrainzItemToProfile(rec: MusicBrainzRecording): SongProfile {
  const artist =
    rec['artist-credit']?.map((a) => a.name || a.artist?.name).filter(Boolean).join(', ') ||
    'Unknown Artist';
  const yearStr = rec['first-release-date']?.slice(0, 4);
  const year = yearStr ? Number(yearStr) : 2020;
  const topTag = rec.tags?.sort((a, b) => (b.count ?? 0) - (a.count ?? 0))[0]?.name || 'Rock';
  const blueprint = buildGenreBlueprint(topTag, Number.isFinite(year) ? year : 2020, rec.title);
  const tuning = TUNING_PRESETS.find((t) => t.id === blueprint.defaultTuningId) ?? TUNING_PRESETS[0];

  return {
    id: `mb-${rec.id}`,
    title: rec.title,
    artist,
    year: Number.isFinite(year) ? year : 2020,
    genre: topTag,
    category: 'global',
    source: 'musicbrainz',
    isEstimatedProfile: true,
    tuning,
    bands: blueprint.bands,
    gainLevel: blueprint.gainLevel,
    gainClass: blueprint.gainClass,
    harmonicCharacter: blueprint.harmonicCharacter,
    brightnessHz: blueprint.brightnessHz,
    crestFactorDb: blueprint.crestFactorDb,
    effects: {
      modulation: blueprint.modulation,
      delayMs: blueprint.delayMs,
      reverb: blueprint.reverb,
    },
    idealRig: {
      pickup: blueprint.pickup,
      guitarNote: `Built from MusicBrainz open-source CC0 metadata (${topTag}).`,
      ampArchetype: blueprint.ampArchetype,
      speakerCab: blueprint.speakerCab,
      cabSizeInches: 12,
      speakerCount: 2,
      pedals: blueprint.pedals,
    },
    playingTip: blueprint.playingTip,
  };
}

/**
 * Searches tens of millions of commercial & open-source tracks via Apple iTunes Search API
 * (CORS-enabled, zero key) with automatic fallback to MusicBrainz CC0 open-source catalog.
 */
export async function searchGlobalSongCatalog(
  rawQuery: string,
  signal?: AbortSignal,
): Promise<GlobalSearchOutcome> {
  const query = rawQuery.trim();
  const cacheKey = query.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  // 1. Primary: iTunes Search API (supports browser CORS directly, rich genre + year + 30s stream preview)
  try {
    const url = `https://itunes.apple.com/search?media=music&entity=song&limit=15&term=${encodeURIComponent(query)}`;
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = (await res.json()) as ITunesResponse;
      const seen = new Set<string>();
      const songs: SongProfile[] = [];
      for (const item of data.results) {
        const dedup = `${item.trackName.toLowerCase()}::${item.artistName.toLowerCase()}`;
        if (seen.has(dedup)) continue;
        seen.add(dedup);
        songs.push(mapITunesItemToProfile(item));
      }
      const outcome: GlobalSearchOutcome = { songs, provider: 'itunes' };
      searchCache.set(cacheKey, outcome);
      return outcome;
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
  }

  // 2. Fallback: MusicBrainz Open-Source CC0 Catalog
  const mbUrl = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(query)}&fmt=json&limit=12`;
  const mbRes = await fetch(mbUrl, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!mbRes.ok) {
    throw new Error(`Catalog lookup returned HTTP ${mbRes.status}`);
  }
  const mbData = (await mbRes.json()) as MusicBrainzResponse;
  const songs = (mbData.recordings ?? []).map(mapMusicBrainzItemToProfile);
  const outcome: GlobalSearchOutcome = { songs, provider: 'musicbrainz' };
  searchCache.set(cacheKey, outcome);
  return outcome;
}

function mapRssEntryToProfile(entry: RssFeedEntry, idx: number): SongProfile | null {
  const title = entry['im:name']?.label?.trim();
  const artist = entry['im:artist']?.label?.trim();
  if (!title || !artist) return null;

  const idAttr = entry.id?.attributes?.['im:id'] || `${idx}`;
  const genre = entry.category?.attributes?.label || 'Rock / Pop';
  const yearStr = entry['im:releaseDate']?.label?.slice(0, 4);
  const year = yearStr ? Number(yearStr) : 2026;
  const safeYear = Number.isFinite(year) && year > 1940 ? year : 2026;

  const links = Array.isArray(entry.link) ? entry.link : [];
  const previewUrl = links.find((l) => l.attributes?.rel === 'enclosure')?.attributes?.href;
  const storeUrl = links.find((l) => l.attributes?.rel === 'alternate')?.attributes?.href;
  const artworkUrl = entry['im:image']?.[1]?.label ?? entry['im:image']?.[0]?.label;

  const blueprint = buildGenreBlueprint(genre, safeYear, title);
  const tuning = TUNING_PRESETS.find((t) => t.id === blueprint.defaultTuningId) ?? TUNING_PRESETS[0];

  return {
    id: `chart-${idAttr}`,
    title,
    artist,
    year: safeYear,
    genre,
    category: 'charts',
    source: 'itunes',
    isEstimatedProfile: true,
    previewUrl,
    storeUrl,
    artworkUrl,
    tuning,
    bands: blueprint.bands,
    gainLevel: blueprint.gainLevel,
    gainClass: blueprint.gainClass,
    harmonicCharacter: blueprint.harmonicCharacter,
    brightnessHz: blueprint.brightnessHz,
    crestFactorDb: blueprint.crestFactorDb,
    effects: {
      modulation: blueprint.modulation,
      delayMs: blueprint.delayMs,
      reverb: blueprint.reverb,
    },
    idealRig: {
      pickup: blueprint.pickup,
      guitarNote: `Live Top Chart track (${genre}) — genre-matched baseline ready; run Live Align or Sample Any Song to fine-tune.`,
      ampArchetype: blueprint.ampArchetype,
      speakerCab: blueprint.speakerCab,
      cabSizeInches: 12,
      speakerCount: 2,
      pedals: blueprint.pedals,
    },
    playingTip: blueprint.playingTip,
  };
}

/**
 * Fetches live charting songs across 10 Apple public CORS-enabled RSS feeds
 * (Overall, Rock, Alternative, Pop, Country, Blues, Metal, R&B, Singer/Songwriter, Jazz)
 * yielding ~850+ unique real-time songs with zero API keys.
 */
export async function fetchLiveChartSongs(forceRefresh = false): Promise<SongProfile[]> {
  if (cachedChartSongs && !forceRefresh) return cachedChartSongs;

  const feedUrls = [
    'https://itunes.apple.com/us/rss/topsongs/limit=100/genre=21/json', // Rock
    'https://itunes.apple.com/us/rss/topsongs/limit=100/genre=20/json', // Alternative
    'https://itunes.apple.com/us/rss/topsongs/limit=100/genre=1153/json', // Metal
    'https://itunes.apple.com/us/rss/topsongs/limit=100/genre=2/json', // Blues
    'https://itunes.apple.com/us/rss/topsongs/limit=100/genre=6/json', // Country
    'https://itunes.apple.com/us/rss/topsongs/limit=100/json', // Overall Top Songs
    'https://itunes.apple.com/us/rss/topsongs/limit=100/genre=14/json', // Pop
    'https://itunes.apple.com/us/rss/topsongs/limit=100/genre=10/json', // Singer/Songwriter
    'https://itunes.apple.com/us/rss/topsongs/limit=100/genre=15/json', // R&B/Soul
    'https://itunes.apple.com/us/rss/topsongs/limit=100/genre=11/json', // Jazz
  ];

  const results = await Promise.allSettled(
    feedUrls.map(async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as RssFeedResponse;
    }),
  );

  const seen = new Set<string>();
  const combined: SongProfile[] = [];

  for (const outcome of results) {
    if (outcome.status !== 'fulfilled') continue;
    const rawEntry = outcome.value.feed?.entry;
    const entries = Array.isArray(rawEntry) ? rawEntry : rawEntry ? [rawEntry] : [];
    entries.forEach((entry, idx) => {
      const mapped = mapRssEntryToProfile(entry, idx);
      if (!mapped) return;
      const key = `${mapped.title.toLowerCase()}::${mapped.artist.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      combined.push(mapped);
    });
  }

  cachedChartSongs = combined;
  return combined;
}

/**
 * Turns any 5-second audio capture (mic listening to a song or uploaded audio file)
 * into a reusable SongProfile saved in the user's library.
 */
export function buildCustomSongProfileFromAudio(params: {
  title: string;
  artist: string;
  tuningId: string;
  captured: CapturedToneProfile;
  isFullMix: boolean;
}): SongProfile {
  const { title, artist, tuningId, captured, isFullMix } = params;
  const tuning = TUNING_PRESETS.find((t) => t.id === tuningId) ?? TUNING_PRESETS[0];

  // If captured from a full song mix (drums/bass/cymbals present), softly attenuate
  // sub-bass kick rumble and cymbal air fizz to isolate guitar-centric midrange cues.
  const bands: FrequencyBands = isFullMix
    ? {
        subBass: Math.max(22, Math.round(captured.bands.subBass * 0.78)),
        lows: Math.round(captured.bands.lows * 0.92),
        lowMids: Math.min(92, Math.round(captured.bands.lowMids * 1.06)),
        highMids: Math.min(94, Math.round(captured.bands.highMids * 1.08)),
        presence: Math.min(92, Math.round(captured.bands.presence * 1.02)),
        airFizz: Math.max(20, Math.round(captured.bands.airFizz * 0.74)),
      }
    : { ...captured.bands };

  const gainLevel = captured.gainScore;
  let gainClass: GainClass = 'clean';
  if (gainLevel >= 78) gainClass = captured.oddEvenRatio >= 1.3 ? 'fuzz' : 'high-gain';
  else if (gainLevel >= 45) gainClass = 'crunch';
  else if (gainLevel >= 22) gainClass = 'edge';

  const pickup: SongProfile['idealRig']['pickup'] =
    bands.highMids > bands.lowMids + 10 && bands.presence > 68
      ? 'Bridge Single-Coil'
      : gainLevel >= 55
        ? 'Bridge Humbucker'
        : 'Neck Single-Coil';

  return {
    id: `custom-${Date.now()}`,
    title: title.trim() || 'Untitled Song Sample',
    artist: artist.trim() || 'Custom Audio Sample',
    year: new Date().getFullYear(),
    genre: isFullMix ? 'Sampled Track (Full Mix)' : 'Sampled Guitar Track',
    category: 'custom',
    source: 'custom-audio',
    isEstimatedProfile: isFullMix,
    tuning,
    bands,
    gainLevel,
    gainClass,
    harmonicCharacter:
      captured.oddEvenRatio >= 1.25
        ? 'tight-aggressive'
        : captured.oddEvenRatio <= 0.85
          ? 'warm-even'
          : 'balanced-tube',
    brightnessHz: captured.spectralCentroidHz,
    crestFactorDb: captured.crestFactorDb,
    effects: {
      modulation: 'Match by ear',
      delayMs: captured.sustainDecayScore > 74 ? 350 : null,
      reverb: captured.sustainDecayScore > 74 ? 'Plate / Hall' : captured.sustainDecayScore > 48 ? 'Light Room' : 'Dry',
    },
    idealRig: {
      pickup,
      guitarNote: isFullMix
        ? 'Sampled from a full song mix (kick/cymbal energy weighted out toward guitar range).'
        : 'Sampled directly from an isolated guitar clip.',
      ampArchetype:
        gainClass === 'clean'
          ? 'Clean American / Modeling Clean'
          : gainClass === 'crunch'
            ? 'Classic Crunch Amp'
            : 'High-Gain Amp / Distortion',
      speakerCab: '1x12 / 4x12 Guitar Cab',
      cabSizeInches: 12,
      speakerCount: 2,
      pedals: [],
    },
    playingTip: isFullMix
      ? 'Note: Full song mixes contain drums and vocals; use the Match tab to dial your guitar in alongside the track.'
      : 'Captured directly from isolated guitar audio — Match tab compares your rig 1:1 against this profile.',
  };
}
