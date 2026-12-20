import { Check, ChevronRight, Mic, Pause, Play, Plus, RefreshCw, Search, Upload, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCustomSongProfileFromAudio,
  searchGlobalSongCatalog,
} from '../api/songCatalogApi';
import {
  analyzeAudioFile,
  extractToneProfileFromFrames,
  type FrameSnapshot,
} from '../audio/toneAnalyzer';
import { SONG_CATEGORIES, SONG_PROFILES, TUNING_PRESETS } from '../data/songs';
import type { SongCategory, SongProfile } from '../types';

interface SongsPageProps {
  selectedSong: SongProfile;
  customSongs: SongProfile[];
  chartSongs: SongProfile[];
  loadingCharts: boolean;
  onRefreshCharts: () => void;
  onSelectSong: (song: SongProfile) => void;
  onAddCustomSong: (song: SongProfile) => void;
  onDeleteCustomSong: (id: string) => void;
  onTuneNow: () => void;
  onMatchNow: () => void;
}

const PAGE_BATCH_SIZE = 80;

export function SongsPage({
  selectedSong,
  customSongs,
  chartSongs,
  loadingCharts,
  onRefreshCharts,
  onSelectSong,
  onAddCustomSong,
  onDeleteCustomSong,
  onTuneNow,
  onMatchNow,
}: SongsPageProps) {
  const [category, setCategory] = useState<SongCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_BATCH_SIZE);

  // Live Global Catalog search state
  const [globalResults, setGlobalResults] = useState<SongProfile[]>([]);
  const [globalProvider, setGlobalProvider] = useState<'itunes' | 'musicbrainz' | null>(null);
  const [searchingGlobal, setSearchingGlobal] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Streaming preview audio state (iTunes 30s preview stream)
  const [playingPreviewId, setPlayingPreviewId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Custom Song Sampler ("Sample Any Song") panel
  const [showSampler, setShowSampler] = useState(false);
  const [sampleTitle, setSampleTitle] = useState('');
  const [sampleArtist, setSampleArtist] = useState('');
  const [sampleTuningId, setSampleTuningId] = useState('e-std');
  const [sampleIsFullMix, setSampleIsFullMix] = useState(true);
  const [samplingMic, setSamplingMic] = useState(false);
  const [sampleSecondsLeft, setSampleSecondsLeft] = useState(5.0);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sampleTimerRef = useRef<number | null>(null);
  const sampleStreamRef = useRef<MediaStream | null>(null);
  const sampleCtxRef = useRef<AudioContext | null>(null);

  const cleanupSamplerMic = () => {
    if (sampleTimerRef.current !== null) {
      window.clearInterval(sampleTimerRef.current);
      sampleTimerRef.current = null;
    }
    if (sampleStreamRef.current) {
      sampleStreamRef.current.getTracks().forEach((t) => t.stop());
      sampleStreamRef.current = null;
    }
    if (sampleCtxRef.current) {
      void sampleCtxRef.current.close();
      sampleCtxRef.current = null;
    }
    setSamplingMic(false);
  };

  useEffect(() => {
    return () => {
      cleanupSamplerMic();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  // Debounced live query to iTunes Search API / MusicBrainz when typing >= 2 chars
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      setSearchingGlobal(true);
      setGlobalError(null);
      void searchGlobalSongCatalog(trimmed, controller.signal)
        .then((res) => {
          setGlobalResults(res.songs);
          setGlobalProvider(res.provider);
          setSearchingGlobal(false);
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setGlobalError(err instanceof Error ? err.message : 'Global search temporarily unavailable.');
          setSearchingGlobal(false);
        });
    }, 420);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleQueryChange = (next: string) => {
    setQuery(next);
    setVisibleCount(PAGE_BATCH_SIZE);
    if (next.trim().length < 2) {
      setGlobalResults([]);
      setGlobalProvider(null);
      setGlobalError(null);
      setSearchingGlobal(false);
    }
  };

  const handleCategoryChange = (nextCat: SongCategory | 'all') => {
    setCategory(nextCat);
    setVisibleCount(PAGE_BATCH_SIZE);
  };

  const allLocalSongs = useMemo(() => {
    const seen = new Set<string>();
    const combined: SongProfile[] = [];
    for (const s of [...customSongs, ...SONG_PROFILES, ...chartSongs]) {
      const key = `${s.title.toLowerCase()}::${s.artist.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(s);
    }
    return combined;
  }, [customSongs, chartSongs]);

  const filteredLocalSongs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allLocalSongs.filter((song) => {
      if (category !== 'all' && song.category !== category) return false;
      if (!q) return true;
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        song.genre.toLowerCase().includes(q) ||
        song.tuning.name.toLowerCase().includes(q)
      );
    });
  }, [allLocalSongs, category, query]);

  const togglePreview = (song: SongProfile, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!song.previewUrl) return;

    if (playingPreviewId === song.id && audioRef.current) {
      audioRef.current.pause();
      setPlayingPreviewId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }

    const audio = new Audio(song.previewUrl);
    audioRef.current = audio;
    setPlayingPreviewId(song.id);
    audio.onended = () => setPlayingPreviewId(null);
    audio.onerror = () => setPlayingPreviewId(null);
    void audio.play().catch(() => setPlayingPreviewId(null));
  };

  const handleListenToSong = async () => {
    setSampleError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setSampleError('Live microphone access is unavailable in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0.18;
      source.connect(analyser);

      sampleStreamRef.current = stream;
      sampleCtxRef.current = ctx;
      setSamplingMic(true);
      setSampleSecondsLeft(5.0);

      const frames: FrameSnapshot[] = [];
      const durationMs = 5000;
      const startedAt = performance.now();

      sampleTimerRef.current = window.setInterval(() => {
        const elapsed = performance.now() - startedAt;
        const specBuf = new Float32Array(analyser.frequencyBinCount);
        const timeBuf = new Float32Array(analyser.fftSize);
        analyser.getFloatFrequencyData(specBuf);
        analyser.getFloatTimeDomainData(timeBuf);

        frames.push({
          spectrumDb: specBuf,
          timeDomain: timeBuf,
          sampleRate: ctx.sampleRate,
          fftSize: analyser.fftSize,
        });

        setSampleSecondsLeft(Math.max(0, Number(((durationMs - elapsed) / 1000).toFixed(1))));

        if (elapsed >= durationMs) {
          cleanupSamplerMic();
          try {
            const captured = extractToneProfileFromFrames(frames, 'mic', 5.0);
            const newProfile = buildCustomSongProfileFromAudio({
              title: sampleTitle || query || 'Room Song Sample',
              artist: sampleArtist || 'Live Audio',
              tuningId: sampleTuningId,
              captured,
              isFullMix: sampleIsFullMix,
            });
            onAddCustomSong(newProfile);
            onSelectSong(newProfile);
            setShowSampler(false);
            setSampleTitle('');
            setSampleArtist('');
          } catch (err) {
            setSampleError(err instanceof Error ? err.message : 'Sampling failed.');
          }
        }
      }, 45);
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : 'Microphone permission denied.');
      cleanupSamplerMic();
    }
  };

  const handleSampleFile = async (file: File | undefined) => {
    if (!file) return;
    setSampleError(null);
    try {
      const captured = await analyzeAudioFile(file);
      const cleanName = file.name.replace(/\.[^/.]+$/, '');
      const newProfile = buildCustomSongProfileFromAudio({
        title: sampleTitle || cleanName,
        artist: sampleArtist || 'Audio File',
        tuningId: sampleTuningId,
        captured,
        isFullMix: sampleIsFullMix,
      });
      onAddCustomSong(newProfile);
      onSelectSong(newProfile);
      setShowSampler(false);
      setSampleTitle('');
      setSampleArtist('');
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : 'Could not decode audio file.');
    }
  };

  const renderSongRow = (song: SongProfile) => {
    const isSelected = song.id === selectedSong.id;
    const isPlaying = playingPreviewId === song.id;

    return (
      <div
        key={song.id}
        className={`list-row ${isSelected ? 'selected' : ''}`}
        role="button"
        tabIndex={0}
        onClick={() => onSelectSong(song)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectSong(song);
          }
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          {song.artworkUrl && (
            <img
              src={song.artworkUrl}
              alt=""
              width={40}
              height={40}
              style={{ borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
            />
          )}
          <div style={{ minWidth: 0 }}>
            <div className="row-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {song.title}{' '}
              <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>
                — {song.artist}
              </span>
            </div>
            <div className="row-sub">
              {song.genre} · {song.idealRig.pickup} · {song.year}
              {song.isEstimatedProfile ? ' · Est. tone' : ''}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {song.previewUrl && (
            <button
              type="button"
              className="btn btn-sm"
              aria-label={isPlaying ? `Pause preview of ${song.title}` : `Play 30s preview of ${song.title}`}
              onClick={(e) => togglePreview(song, e)}
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            </button>
          )}
          {song.category === 'popular-recent' && <span className="pill-tag accent">2026</span>}
          {song.category === 'custom' && (
            <button
              type="button"
              className="btn btn-sm"
              aria-label={`Delete custom song ${song.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onDeleteCustomSong(song.id);
              }}
            >
              <X size={13} />
            </button>
          )}
          <span className="pill-tag">{song.tuning.shortName}</span>
          {isSelected && <Check size={16} color="var(--accent)" aria-label="Selected" />}
        </div>
      </div>
    );
  };

  return (
    <div className="page-stage">
      <div className="page-header">
        <div>
          <h2 className="page-title">Songs</h2>
          <p className="page-caption">
            Search millions of tracks, browse curated profiles, or sample any song playing nearby.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            onClick={() => setShowSampler((v) => !v)}
          >
            <Plus size={16} /> Sample Any Song
          </button>
          <button type="button" className="btn" onClick={onTuneNow}>
            Tune ({selectedSong.tuning.shortName})
          </button>
          <button type="button" className="btn btn-primary" onClick={onMatchNow}>
            Match Tone <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Optional Inline "Sample Any Song" Creator (Chordify-style live audio capture) */}
      {showSampler && (
        <div className="grouped-card grouped-pad" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <strong style={{ fontSize: '0.96rem' }}>Create Tone Target from Any Song</strong>
            <button type="button" className="btn btn-sm" onClick={() => setShowSampler(false)}>
              Close
            </button>
          </div>
          <p className="quiet" style={{ marginTop: 0, marginBottom: 12 }}>
            Play any song out loud from Spotify/YouTube/Apple Music for 5 seconds or upload an audio clip to turn it into a playable ToneTune target.
          </p>

          <div className="grid-2" style={{ gap: 10, marginBottom: 10 }}>
            <input
              className="search-input"
              style={{ paddingLeft: 12 }}
              placeholder="Song title (e.g. Hotel California)"
              value={sampleTitle}
              onChange={(e) => setSampleTitle(e.target.value)}
            />
            <input
              className="search-input"
              style={{ paddingLeft: 12 }}
              placeholder="Artist (e.g. Eagles)"
              value={sampleArtist}
              onChange={(e) => setSampleArtist(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
            <select
              className="setting-select"
              style={{ maxWidth: 'none' }}
              value={sampleTuningId}
              onChange={(e) => setSampleTuningId(e.target.value)}
              aria-label="Target tuning for custom song"
            >
              {TUNING_PRESETS.map((t) => (
                <option key={t.id} value={t.id}>
                  Tuning: {t.name}
                </option>
              ))}
            </select>

            <label className="quiet" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={sampleIsFullMix}
                onChange={(e) => setSampleIsFullMix(e.target.checked)}
              />
              Full song mix (filter drums/bass rumble)
            </label>
          </div>

          {sampleError && (
            <p className="quiet" style={{ color: 'var(--red)', marginBottom: 10 }}>
              {sampleError}
            </p>
          )}

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={samplingMic}
              onClick={() => void handleListenToSong()}
            >
              <Mic size={16} />
              {samplingMic ? `Sampling Song... ${sampleSecondsLeft.toFixed(1)}s` : 'Listen to Song (5s)'}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              style={{ display: 'none' }}
              onChange={(e) => void handleSampleFile(e.target.files?.[0])}
            />
            <button
              type="button"
              className="btn"
              disabled={samplingMic}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} /> Upload Song Audio
            </button>
          </div>
        </div>
      )}

      <div className="filter-bar">
        <div className="search-wrap">
          <Search size={16} className="search-icon" />
          <input
            className="search-input"
            placeholder="Search any song or artist worldwide..."
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            aria-label="Search songs worldwide"
          />
        </div>

        <div className="category-strip" role="tablist" aria-label="Song categories">
          {SONG_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={category === cat.id}
              className={`cat-chip ${category === cat.id ? 'active' : ''}`}
              onClick={() => handleCategoryChange(cat.id)}
            >
              {cat.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Studio, Live Charts & Saved Matches */}
      {(filteredLocalSongs.length > 0 || query.trim().length < 2) && (
        <div style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <p className="section-label" style={{ marginBottom: 0 }}>
              {SONG_CATEGORIES.find((c) => c.id === category)?.label} ({filteredLocalSongs.length}
              {loadingCharts ? ' · fetching live...' : ''})
            </p>
            <button
              type="button"
              className="btn btn-sm"
              disabled={loadingCharts}
              onClick={onRefreshCharts}
            >
              <RefreshCw size={12} /> {loadingCharts ? 'Fetching...' : 'Fetch Live'}
            </button>
          </div>
          <div className="grouped-card">
            {filteredLocalSongs.slice(0, visibleCount).map(renderSongRow)}
            {filteredLocalSongs.length === 0 && (
              <div className="grouped-pad quiet" style={{ textAlign: 'center' }}>
                {category === 'custom'
                  ? 'No saved song samples yet. Click "Sample Any Song" above to profile any track.'
                  : 'No studio presets in this view — type 2+ letters above to search the global catalog.'}
              </div>
            )}
          </div>
          {filteredLocalSongs.length > visibleCount && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setVisibleCount((c) => c + PAGE_BATCH_SIZE)}
              >
                Show More ({filteredLocalSongs.length - visibleCount} more loaded)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Global Catalog Results (iTunes Search API + MusicBrainz CC0 fallback) */}
      {query.trim().length >= 2 && (
        <div>
          <p className="section-label">
            Global Catalog{' '}
            {searchingGlobal
              ? '— Searching millions of tracks...'
              : globalProvider
                ? `(${globalResults.length} via ${globalProvider === 'itunes' ? 'Apple iTunes Catalog' : 'MusicBrainz CC0'})`
                : ''}
          </p>
          <div className="grouped-card">
            {searchingGlobal && globalResults.length === 0 && (
              <div className="grouped-pad quiet">Searching worldwide music catalog...</div>
            )}

            {globalError && (
              <div className="grouped-pad quiet" style={{ color: 'var(--red)' }}>
                {globalError}
              </div>
            )}

            {!searchingGlobal && !globalError && globalResults.length === 0 && (
              <div className="grouped-pad quiet">
                No catalog matches found for &ldquo;{query}&rdquo;. Use &ldquo;Sample Any Song&rdquo; above to capture it from your speaker or file.
              </div>
            )}

            {globalResults.map(renderSongRow)}
          </div>

          {globalProvider === 'itunes' && globalResults.length > 0 && (
            <p className="quiet" style={{ marginTop: 8, fontSize: '0.75rem' }}>
              30-second song previews provided courtesy of iTunes. Tapping a global track builds an instant genre &amp; era tone blueprint — use Tune to pick alternate tunings or Sample Any Song to measure the exact recording.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
