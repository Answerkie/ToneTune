import { Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchLiveChartSongs } from './api/songCatalogApi';
import { unlockAudioContext } from './audio/chime';
import {
  HeaderGuitarBadge,
  SplashIntroOverlay,
} from './components/IntroAnimations';
import { MatchPage } from './components/MatchPage';
import { RigPage } from './components/RigPage';
import { SongsPage } from './components/SongsPage';
import { SongTuner } from './components/SongTuner';
import { SONG_PROFILES, TUNING_PRESETS } from './data/songs';
import { generateCoachingPlan } from './engine/rigCoach';
import type {
  AudioActivityState,
  CapturedToneProfile,
  SongProfile,
  UserGear,
} from './types';

type ActivePage = 'songs' | 'tune' | 'match' | 'rig';

const PAGES: Array<{ id: ActivePage; label: string }> = [
  { id: 'songs', label: 'Songs' },
  { id: 'tune', label: 'Tune' },
  { id: 'match', label: 'Match' },
  { id: 'rig', label: 'My Rig' },
];

const DEFAULT_GEAR: UserGear = {
  guitarType: 'strat-hss',
  ampType: 'practice-8',
  ownedPedals: ['overdrive'],
  inputMethod: 'phone-mic',
  practiceVolume: 'bedroom',
};

const STORAGE_GEAR_KEY = 'tonetune.userGear.v1';
const STORAGE_SONG_KEY = 'tonetune.selectedSongObj.v1';
const STORAGE_CUSTOM_SONGS_KEY = 'tonetune.customSongs.v1';
const STORAGE_TUNING_OVERRIDES_KEY = 'tonetune.tuningOverrides.v1';

export function App() {
  const [activePage, setActivePage] = useState<ActivePage>('songs');

  // Option A splash plays automatically on launch
  const [showSplash, setShowSplash] = useState(true);
  const [headerEntranceRunId, setHeaderEntranceRunId] = useState(0);
  const [headerEntranceActive, setHeaderEntranceActive] = useState(false);
  const headerEntranceTimerRef = useRef<number | null>(null);

  // Live audio listening & matching state shared across Tune & Match -> drives HeaderGuitarBadge
  const [audioState, setAudioState] = useState<AudioActivityState>({
    listening: false,
    matched: false,
    mode: null,
  });
  const [muted, setMuted] = useState(false);

  // Live Top Charts catalog (loaded on startup from public Apple RSS feeds)
  const [chartSongs, setChartSongs] = useState<SongProfile[]>([]);
  const [loadingCharts, setLoadingCharts] = useState(true);

  const loadLiveCharts = useCallback((forceRefresh = false) => {
    setLoadingCharts(true);
    void fetchLiveChartSongs(forceRefresh)
      .then((songs) => {
        setChartSongs(songs);
        setLoadingCharts(false);
      })
      .catch(() => {
        setLoadingCharts(false);
      });
  }, []);

  useEffect(() => {
    void fetchLiveChartSongs(false)
      .then((songs) => {
        setChartSongs(songs);
        setLoadingCharts(false);
      })
      .catch(() => {
        setLoadingCharts(false);
      });
  }, []);

  useEffect(() => {
    const unlockOnce = () => unlockAudioContext();
    window.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
    window.addEventListener('keydown', unlockOnce, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
      if (headerEntranceTimerRef.current !== null) {
        window.clearTimeout(headerEntranceTimerRef.current);
      }
    };
  }, []);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
    setHeaderEntranceRunId((n) => n + 1);
    setHeaderEntranceActive(true);
    if (headerEntranceTimerRef.current !== null) {
      window.clearTimeout(headerEntranceTimerRef.current);
    }
    headerEntranceTimerRef.current = window.setTimeout(() => {
      setHeaderEntranceActive(false);
    }, 2050);
  }, []);

  const [customSongs, setCustomSongs] = useState<SongProfile[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_CUSTOM_SONGS_KEY);
      if (saved) return JSON.parse(saved) as SongProfile[];
    } catch {
      // ignore
    }
    return [];
  });

  const [selectedSongBase, setSelectedSongBase] = useState<SongProfile>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SONG_KEY);
      if (saved) return JSON.parse(saved) as SongProfile;
    } catch {
      // ignore
    }
    return SONG_PROFILES[0];
  });

  const [tuningOverrides, setTuningOverrides] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TUNING_OVERRIDES_KEY);
      if (saved) return JSON.parse(saved) as Record<string, string>;
    } catch {
      // ignore
    }
    return {};
  });

  const [userGear, setUserGear] = useState<UserGear>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_GEAR_KEY);
      if (saved) return JSON.parse(saved) as UserGear;
    } catch {
      // ignore storage failures
    }
    return DEFAULT_GEAR;
  });

  const [capturedTone, setCapturedTone] = useState<CapturedToneProfile | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SONG_KEY, JSON.stringify(selectedSongBase));
    } catch {
      // ignore
    }
  }, [selectedSongBase]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM_SONGS_KEY, JSON.stringify(customSongs));
    } catch {
      // ignore
    }
  }, [customSongs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TUNING_OVERRIDES_KEY, JSON.stringify(tuningOverrides));
    } catch {
      // ignore
    }
  }, [tuningOverrides]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_GEAR_KEY, JSON.stringify(userGear));
    } catch {
      // ignore
    }
  }, [userGear]);

  const selectedSong: SongProfile = useMemo(() => {
    const overrideId = tuningOverrides[selectedSongBase.id];
    if (!overrideId) return selectedSongBase;
    const preset = TUNING_PRESETS.find((t) => t.id === overrideId);
    return preset ? { ...selectedSongBase, tuning: preset } : selectedSongBase;
  }, [selectedSongBase, tuningOverrides]);

  const coachingPlan = useMemo(
    () => generateCoachingPlan(selectedSong, userGear, capturedTone),
    [selectedSong, userGear, capturedTone],
  );

  const activeIndex = Math.max(0, PAGES.findIndex((p) => p.id === activePage));

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;

    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      if (dx < 0 && activeIndex < PAGES.length - 1) {
        handleChangePage(PAGES[activeIndex + 1].id);
      } else if (dx > 0 && activeIndex > 0) {
        handleChangePage(PAGES[activeIndex - 1].id);
      }
    }
  };

  const handleSelectSong = (song: SongProfile) => {
    setSelectedSongBase(song);
    setCapturedTone(null);
    setAudioState({ listening: false, matched: false, mode: null });
  };

  const handleChangePage = (nextPage: ActivePage) => {
    if (nextPage !== activePage) {
      setAudioState({ listening: false, matched: false, mode: null });
    }
    setActivePage(nextPage);
  };

  const handleDeleteCustomSong = (id: string) => {
    setCustomSongs((prev) => prev.filter((s) => s.id !== id));
    if (selectedSongBase.id === id) {
      handleSelectSong(SONG_PROFILES[0]);
    }
  };

  const subtitleText = audioState.matched
    ? audioState.mode === 'tune'
      ? `In Tune — ${selectedSong.tuning.shortName}`
      : `Tone Matched — ${selectedSong.title}`
    : audioState.listening
      ? audioState.mode === 'tune'
        ? `Listening · Tuning to ${selectedSong.tuning.shortName}`
        : `Listening · Aligning to ${selectedSong.title}`
      : `${selectedSong.title} · ${selectedSong.tuning.shortName}`;

  return (
    <div
      className="app-shell"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {showSplash && <SplashIntroOverlay onComplete={handleSplashComplete} />}

      <header className="floating-nav">
        <div className="brand">
          <HeaderGuitarBadge
            key={headerEntranceRunId}
            animateEntrance={headerEntranceActive}
            audioState={audioState}
          />
          <div style={{ minWidth: 0 }}>
            <h1 className="brand-title">ToneTune</h1>
            <p
              className="brand-subtitle"
              style={
                audioState.matched
                  ? { color: 'var(--green)', fontWeight: 600 }
                  : audioState.listening
                    ? { color: 'var(--accent)', fontWeight: 600 }
                    : undefined
              }
            >
              {subtitleText}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="btn btn-sm"
            aria-label={muted ? 'Unmute lock chimes' : 'Mute lock chimes'}
            title={muted ? 'Lock chimes muted' : 'Lock chimes active (ding-ding-ding)'}
            onClick={() => setMuted((m) => !m)}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>

          <nav className="segmented-nav" aria-label="ToneTune pages">
            <div
              className="segmented-indicator"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            />
            {PAGES.map((page) => (
              <button
                key={page.id}
                type="button"
                className={`segmented-btn ${activePage === page.id ? 'active' : ''}`}
                aria-current={activePage === page.id ? 'page' : undefined}
                onClick={() => handleChangePage(page.id)}
              >
                {page.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main
        key={`${activePage}-${headerEntranceRunId}`}
        className={headerEntranceActive ? 'header-entrance-main' : undefined}
      >
        {activePage === 'songs' && (
          <SongsPage
            selectedSong={selectedSong}
            customSongs={customSongs}
            chartSongs={chartSongs}
            loadingCharts={loadingCharts}
            onRefreshCharts={() => loadLiveCharts(true)}
            onSelectSong={handleSelectSong}
            onAddCustomSong={(song) => setCustomSongs((prev) => [song, ...prev])}
            onDeleteCustomSong={handleDeleteCustomSong}
            onTuneNow={() => handleChangePage('tune')}
            onMatchNow={() => handleChangePage('match')}
          />
        )}

        {activePage === 'tune' && (
          <SongTuner
            key={`${selectedSong.id}-${selectedSong.tuning.id}`}
            song={selectedSong}
            muted={muted}
            onChangeTuning={(tuningId) => {
              setAudioState({ listening: false, matched: false, mode: null });
              setTuningOverrides((prev) => ({ ...prev, [selectedSong.id]: tuningId }));
            }}
            onAudioStateChange={setAudioState}
            onGoToMatch={() => handleChangePage('match')}
          />
        )}

        {activePage === 'match' && (
          <MatchPage
            song={selectedSong}
            userGear={userGear}
            capturedTone={capturedTone}
            plan={coachingPlan}
            muted={muted}
            onCaptureComplete={(profile) => setCapturedTone(profile)}
            onAudioStateChange={setAudioState}
            onGoToRig={() => handleChangePage('rig')}
          />
        )}

        {activePage === 'rig' && (
          <RigPage
            userGear={userGear}
            onUpdateGear={(next) => {
              setUserGear(next);
              setAudioState({ listening: false, matched: false, mode: null });
            }}
            onDone={() => handleChangePage('match')}
          />
        )}
      </main>
    </div>
  );
}

export default App;
