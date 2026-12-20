import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Mic,
  MicOff,
  Radio,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { playLockChime, unlockAudioContext } from '../audio/chime';
import {
  analyzeAudioFile,
  extractToneProfileFromFrames,
  simulateCaptureFromGear,
  type FrameSnapshot,
} from '../audio/toneAnalyzer';
import { generateCoachingPlan } from '../engine/rigCoach';
import type {
  AudioActivityState,
  BandKey,
  CapturedToneProfile,
  RigCoachingPlan,
  SongProfile,
  UserGear,
} from '../types';

interface MatchPageProps {
  song: SongProfile;
  userGear: UserGear;
  capturedTone: CapturedToneProfile | null;
  plan: RigCoachingPlan;
  muted: boolean;
  onCaptureComplete: (profile: CapturedToneProfile) => void;
  onAudioStateChange: (state: AudioActivityState) => void;
  onGoToRig: () => void;
}

const BAND_LABELS: Array<{ key: BandKey; label: string; range: string }> = [
  { key: 'subBass', label: 'Sub Bass', range: '60–140 Hz' },
  { key: 'lows', label: 'Lows', range: '140–300 Hz' },
  { key: 'lowMids', label: 'Low Mids', range: '300–700 Hz' },
  { key: 'highMids', label: 'High Mids', range: '700–2.2k' },
  { key: 'presence', label: 'Presence', range: '2.2–5k' },
  { key: 'airFizz', label: 'Air / Fizz', range: '5–9k' },
];

function AmpDial({ label, value }: { label: string; value: number }) {
  const clamped = Math.max(0, Math.min(10, value));
  const deg = -135 + (clamped / 10) * 270;
  return (
    <div className="dial-item">
      <div className="dial-ring" title={`${label}: ${clamped}/10`}>
        <div className="dial-hand" style={{ transform: `rotate(${deg}deg)` }} />
      </div>
      <span className="dial-num">{clamped}</span>
      <span className="dial-lbl">{label}</span>
    </div>
  );
}

function SpectrumPlot({
  curve,
  targetBands,
}: {
  curve: { hz: number; db: number }[];
  targetBands: SongProfile['bands'];
}) {
  const width = 620;
  const height = 185;
  const padL = 34;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const minLog = Math.log10(65);
  const maxLog = Math.log10(8000);
  const xForHz = (hz: number) =>
    padL + ((Math.log10(Math.max(65, Math.min(8000, hz))) - minLog) / (maxLog - minLog)) * plotW;
  const yForDb = (db: number) => {
    const clamped = Math.max(-85, Math.min(0, db));
    return padT + ((0 - clamped) / 85) * plotH;
  };

  const linePath = `M ${curve
    .map((p) => `${xForHz(p.hz).toFixed(1)},${yForDb(p.db).toFixed(1)}`)
    .join(' L ')}`;

  const targetCenters = [
    { hz: 95, val: targetBands.subBass },
    { hz: 210, val: targetBands.lows },
    { hz: 480, val: targetBands.lowMids },
    { hz: 1300, val: targetBands.highMids },
    { hz: 3300, val: targetBands.presence },
    { hz: 6800, val: targetBands.airFizz },
  ];
  const targetPath = `M ${targetCenters
    .map((pt) => `${xForHz(pt.hz).toFixed(1)},${yForDb(-58 + pt.val * 0.42).toFixed(1)}`)
    .join(' L ')}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: '100%', height: 'auto', display: 'block' }}
      role="img"
      aria-label="Frequency curve comparing your guitar to the song"
    >
      {[-20, -40, -60].map((db) => (
        <g key={db}>
          <line
            x1={padL}
            y1={yForDb(db)}
            x2={width - padR}
            y2={yForDb(db)}
            stroke="var(--separator)"
            strokeDasharray="3 4"
          />
          <text x={2} y={yForDb(db) + 4} fill="var(--text-tertiary)" fontSize="10" fontFamily="monospace">
            {db}
          </text>
        </g>
      ))}

      {[100, 300, 1000, 3000, 6000].map((hz) => (
        <text
          key={hz}
          x={xForHz(hz)}
          y={height - 6}
          textAnchor="middle"
          fill="var(--text-tertiary)"
          fontSize="10"
          fontFamily="monospace"
        >
          {hz >= 1000 ? `${hz / 1000}k` : hz}
        </text>
      ))}

      <path d={targetPath} fill="none" stroke="var(--accent-fill)" strokeWidth="2" strokeDasharray="5 4" />
      <path d={linePath} fill="none" stroke="var(--text-primary)" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}

export function MatchPage({
  song,
  userGear,
  capturedTone,
  plan,
  muted,
  onCaptureComplete,
  onAudioStateChange,
  onGoToRig,
}: MatchPageProps) {
  const [capturing, setCapturing] = useState(false);
  const [liveAligning, setLiveAligning] = useState(false);
  const [liveAlignedMatched, setLiveAlignedMatched] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(5.0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSpectrum, setShowSpectrum] = useState(false);
  const [showPhysics, setShowPhysics] = useState(true);

  const timerRef = useRef<number | null>(null);
  const liveEvalTimerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const songRef = useRef(song);
  const gearRef = useRef(userGear);
  const mutedRef = useRef(muted);
  const wasMatchedRef = useRef(false);
  const matchStreakRef = useRef(0);

  useEffect(() => {
    songRef.current = song;
  }, [song]);

  useEffect(() => {
    gearRef.current = userGear;
  }, [userGear]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const cleanupAudio = (resetGlobalState = true) => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (liveEvalTimerRef.current !== null) {
      window.clearInterval(liveEvalTimerRef.current);
      liveEvalTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (ctxRef.current) {
      void ctxRef.current.close();
      ctxRef.current = null;
    }
    setCapturing(false);
    setLiveAligning(false);
    setLiveAlignedMatched(false);
    wasMatchedRef.current = false;
    matchStreakRef.current = 0;
    if (resetGlobalState) {
      onAudioStateChange({ listening: false, matched: false, mode: null });
    }
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (liveEvalTimerRef.current !== null) window.clearInterval(liveEvalTimerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (ctxRef.current) void ctxRef.current.close();
      onAudioStateChange({ listening: false, matched: false, mode: null });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const targetMatchThreshold = Math.min(82, Math.max(70, plan.achievableMatchPct - 6));

  const startLiveToneAlign = async () => {
    cleanupAudio();
    unlockAudioContext();
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Microphone capture is unavailable in this browser.');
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
      analyser.smoothingTimeConstant = 0.2;
      source.connect(analyser);

      streamRef.current = stream;
      ctxRef.current = ctx;
      setLiveAligning(true);
      setLiveAlignedMatched(false);
      wasMatchedRef.current = false;
      matchStreakRef.current = 0;
      onAudioStateChange({ listening: true, matched: false, mode: 'match' });

      const rollingFrames: FrameSnapshot[] = [];

      timerRef.current = window.setInterval(() => {
        const specBuf = new Float32Array(analyser.frequencyBinCount);
        const timeBuf = new Float32Array(analyser.fftSize);
        analyser.getFloatFrequencyData(specBuf);
        analyser.getFloatTimeDomainData(timeBuf);

        rollingFrames.push({
          spectrumDb: specBuf,
          timeDomain: timeBuf,
          sampleRate: ctx.sampleRate,
          fftSize: analyser.fftSize,
        });
        if (rollingFrames.length > 55) {
          rollingFrames.shift();
        }
      }, 45);

      liveEvalTimerRef.current = window.setInterval(() => {
        if (rollingFrames.length < 8) return;

        // Require meaningful guitar signal in recent frames before scoring
        const recent = rollingFrames.slice(-12);
        const hasPlaying = recent.some((frame) => {
          let sumSq = 0;
          for (let i = 0; i < frame.timeDomain.length; i++) {
            sumSq += frame.timeDomain[i] * frame.timeDomain[i];
          }
          return Math.sqrt(sumSq / frame.timeDomain.length) >= 0.006;
        });

        if (!hasPlaying) return;

        const profile = extractToneProfileFromFrames(rollingFrames, 'mic', 2.5);
        onCaptureComplete(profile);

        const livePlan = generateCoachingPlan(songRef.current, gearRef.current, profile);
        const threshold = Math.min(82, Math.max(70, livePlan.achievableMatchPct - 6));
        const pct = livePlan.currentMatchPct ?? 0;

        if (pct >= threshold) {
          matchStreakRef.current += 1;
        } else {
          matchStreakRef.current = 0;
          wasMatchedRef.current = false;
          setLiveAlignedMatched(false);
        }

        const isAlignedNow = matchStreakRef.current >= 2;
        if (isAlignedNow && !wasMatchedRef.current) {
          wasMatchedRef.current = true;
          setLiveAlignedMatched(true);
          playLockChime('match', mutedRef.current, 1800);
        } else if (!isAlignedNow && wasMatchedRef.current) {
          wasMatchedRef.current = false;
          setLiveAlignedMatched(false);
        }

        onAudioStateChange({
          listening: true,
          matched: isAlignedNow,
          mode: 'match',
          liveMatchPct: pct,
        });
      }, 480);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Microphone permission denied.');
      cleanupAudio();
    }
  };

  const emitSnapshotResult = (profile: CapturedToneProfile) => {
    onCaptureComplete(profile);
    const resultPlan = generateCoachingPlan(songRef.current, gearRef.current, profile);
    const threshold = Math.min(82, Math.max(70, resultPlan.achievableMatchPct - 6));
    const locked = (resultPlan.currentMatchPct ?? 0) >= threshold;
    if (locked) {
      playLockChime('match', mutedRef.current, 1800);
      onAudioStateChange({
        listening: false,
        matched: true,
        mode: 'match',
        liveMatchPct: resultPlan.currentMatchPct,
      });
    } else {
      onAudioStateChange({
        listening: false,
        matched: false,
        mode: 'match',
        liveMatchPct: resultPlan.currentMatchPct,
      });
    }
  };

  const startFiveSecondCapture = async () => {
    cleanupAudio();
    unlockAudioContext();
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Microphone capture is unavailable in this browser.');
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

      streamRef.current = stream;
      ctxRef.current = ctx;
      setCapturing(true);
      setProgressPct(0);
      setSecondsLeft(5.0);
      onAudioStateChange({ listening: true, matched: false, mode: 'match' });

      const frames: FrameSnapshot[] = [];
      const durationMs = 5000;
      const startedAt = performance.now();

      timerRef.current = window.setInterval(() => {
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

        setProgressPct(Math.min(100, (elapsed / durationMs) * 100));
        setSecondsLeft(Math.max(0, Number(((durationMs - elapsed) / 1000).toFixed(1))));

        if (elapsed >= durationMs) {
          cleanupAudio(false);
          try {
            const profile = extractToneProfileFromFrames(frames, 'mic', 5.0);
            emitSnapshotResult(profile);
          } catch (extractErr) {
            setErrorMsg(extractErr instanceof Error ? extractErr.message : 'Capture failed.');
            onAudioStateChange({ listening: false, matched: false, mode: null });
          }
        }
      }, 45);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Microphone permission denied.');
      cleanupAudio();
    }
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    unlockAudioContext();
    setErrorMsg(null);
    try {
      const profile = await analyzeAudioFile(file);
      emitSnapshotResult(profile);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not decode audio file.');
    }
  };

  const handleSimulate = () => {
    unlockAudioContext();
    setErrorMsg(null);
    emitSnapshotResult(simulateCaptureFromGear(userGear));
  };

  const isMatchedNow =
    liveAlignedMatched ||
    (plan.currentMatchPct !== null && plan.currentMatchPct >= targetMatchThreshold);

  return (
    <div className="page-stage" style={{ display: 'grid', gap: 18 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h2 className="page-title">Tone Match</h2>
          <p className="page-caption">
            {song.title} — {song.artist}
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!liveAligning ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={capturing}
              onClick={() => void startLiveToneAlign()}
            >
              <Radio size={16} /> Live Tone Align
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-destructive"
              onClick={() => cleanupAudio()}
            >
              <MicOff size={16} /> Stop Aligning
            </button>
          )}

          <button
            type="button"
            className="btn"
            disabled={capturing || liveAligning}
            onClick={() => void startFiveSecondCapture()}
          >
            <Mic size={16} />
            {capturing ? `Listening ${secondsLeft.toFixed(1)}s` : 'Capture 5s'}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            style={{ display: 'none' }}
            onChange={(e) => void handleFileUpload(e.target.files?.[0])}
          />
          <button
            type="button"
            className="btn"
            disabled={capturing || liveAligning}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} /> Audio Clip
          </button>

          <button
            type="button"
            className="btn"
            disabled={capturing || liveAligning}
            onClick={handleSimulate}
          >
            <Sparkles size={15} /> Simulate
          </button>
        </div>
      </div>

      {liveAligning && (
        <div className="grouped-card grouped-pad">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <strong style={{ fontSize: '0.94rem', color: isMatchedNow ? 'var(--green)' : 'var(--accent)' }}>
                {isMatchedNow
                  ? 'Tone Aligned — Locked On!'
                  : 'Listening live — adjust your amp & pedal knobs while playing...'}
              </strong>
              <div className="quiet">
                Target lock threshold: {targetMatchThreshold}%+ (header turns green &amp; chimes when matched)
              </div>
            </div>
            <span className={`pill-tag ${isMatchedNow ? 'green' : 'accent'}`}>
              {plan.currentMatchPct !== null ? `${plan.currentMatchPct}% Match` : 'Listening...'}
            </span>
          </div>
        </div>
      )}

      {capturing && (
        <div className="grouped-card grouped-pad">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <strong style={{ fontSize: '0.92rem' }}>Play chords or riffs into your mic...</strong>
            <span className="mono quiet">{secondsLeft.toFixed(1)}s</span>
          </div>
          <div className="progress-rail">
            <div className="progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="grouped-card grouped-pad" style={{ color: 'var(--red)' }}>
          {errorMsg}
        </div>
      )}

      {/* Clean Verdict Summary */}
      <div className="grouped-card grouped-pad">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
          <div style={{ maxWidth: 600 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              <span className={`pill-tag ${isMatchedNow ? 'green' : plan.noNewGearNeeded ? 'green' : 'accent'}`}>
                {isMatchedNow ? (
                  <>
                    <CheckCircle2 size={13} /> Tone Matched
                  </>
                ) : plan.noNewGearNeeded ? (
                  <>
                    <CheckCircle2 size={13} /> Zero New Gear Needed
                  </>
                ) : (
                  '1 Signature Pedal Gap'
                )}
              </span>
              {capturedTone && (
                <span className="pill-tag">
                  {capturedTone.gainScore}/100 Gain · {capturedTone.gainLabel}
                </span>
              )}
              {song.isEstimatedProfile && (
                <span className="pill-tag">Genre Estimate ({song.genre})</span>
              )}
            </div>
            <div style={{ fontSize: '1.08rem', fontWeight: 650, lineHeight: 1.35 }}>
              {plan.summaryHeadline}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 20, alignItems: 'baseline' }}>
            <div>
              <div className="quiet">Measured</div>
              <div
                className="mono"
                style={{
                  fontSize: '1.6rem',
                  fontWeight: 700,
                  color: isMatchedNow ? 'var(--green)' : 'var(--text-primary)',
                }}
              >
                {plan.currentMatchPct !== null ? `${plan.currentMatchPct}%` : '—'}
              </div>
            </div>
            <div>
              <div className="quiet">Rig Ceiling</div>
              <div className="mono" style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--green)' }}>
                {plan.achievableMatchPct}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Recommended Amp Dials & Pickup Guidance */}
      <div className="grid-2">
        <section>
          <p className="section-label">Amp Dials ({plan.ampDials.channel})</p>
          <div className="grouped-card grouped-pad">
            <div className="knobs-row">
              <AmpDial label="Gain" value={plan.ampDials.gain} />
              <AmpDial label="Bass" value={plan.ampDials.bass} />
              <AmpDial label="Mid" value={plan.ampDials.mid} />
              <AmpDial label="Treble" value={plan.ampDials.treble} />
              <AmpDial label="Pres" value={plan.ampDials.presence} />
              <AmpDial label="Reverb" value={plan.ampDials.reverb} />
            </div>

            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--separator)' }}>
              {plan.ampKnobAdjustments.map((adj, idx) => (
                <p key={idx} className="quiet" style={{ margin: idx === 0 ? 0 : '6px 0 0', color: 'var(--text-primary)' }}>
                  {adj}
                </p>
              ))}
            </div>
          </div>
        </section>

        <section>
          <p className="section-label">Guitar &amp; Pedals</p>
          <div className="grouped-card">
            <div className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
              <div className="row-title">Pickup &amp; Guitar Knobs</div>
              <div className="quiet" style={{ color: 'var(--text-primary)' }}>{plan.pickupAdvice}</div>
              <div className="quiet">{song.playingTip}</div>
            </div>

            {plan.pedalActions.map((pedal, idx) => (
              <div key={idx} className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 8 }}>
                  <span className="row-title">{pedal.title}</span>
                  <span className={`pill-tag ${pedal.status === 'use-owned' ? 'green' : pedal.status === 'buy-gap' ? 'red' : ''}`}>
                    {pedal.status === 'use-owned'
                      ? 'Your Rig'
                      : pedal.status === 'buy-gap'
                        ? 'Missing'
                        : pedal.status === 'turn-off'
                          ? 'Bypass'
                          : 'Optional'}
                  </span>
                </div>
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--accent)' }}>
                  {pedal.settingsText}
                </div>
                <div className="quiet">{pedal.explanation}</div>
              </div>
            ))}

            <div className="setting-row">
              <span className="quiet">Wrong guitar or amp listed?</span>
              <button type="button" className="btn btn-sm" onClick={onGoToRig}>
                Edit My Rig
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Progressive Disclosure: Spectrum & Harmonic Breakdown */}
      <div className="grouped-card">
        <button
          type="button"
          className="disclosure-btn"
          aria-expanded={showSpectrum}
          onClick={() => setShowSpectrum((v) => !v)}
        >
          <span>Frequency &amp; Harmonic Profile</span>
          {showSpectrum ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {showSpectrum && (
          <div className="grouped-pad" style={{ borderTop: '1px solid var(--separator)' }}>
            {capturedTone && (
              <div style={{ marginBottom: 16 }}>
                <div className="quiet" style={{ marginBottom: 6 }}>
                  65 Hz – 8 kHz Curve (Solid = You · Dashed Orange = {song.title})
                </div>
                <SpectrumPlot curve={capturedTone.spectrumCurve} targetBands={song.bands} />
              </div>
            )}

            <div>
              {BAND_LABELS.map((b, idx) => {
                const delta = plan.bandDeltas[idx];
                const diffStr = delta.diff > 0 ? `+${Math.round(delta.diff)}` : `${Math.round(delta.diff)}`;
                return (
                  <div key={b.key} className="eq-row">
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>{b.label}</div>
                      <div className="quiet" style={{ fontSize: '0.72rem' }}>{b.range}</div>
                    </div>
                    <div className="eq-track">
                      <div className="eq-you" style={{ width: `${delta.you}%` }} />
                      <div className="eq-song" style={{ width: `${delta.target}%` }} />
                    </div>
                    <div className="mono" style={{ fontSize: '0.78rem', textAlign: 'right', color: Math.abs(delta.diff) >= 12 ? 'var(--red)' : 'var(--text-secondary)' }}>
                      {diffStr} ({delta.you}/{delta.target})
                    </div>
                  </div>
                );
              })}
            </div>

            {capturedTone && (
              <div className="quiet" style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--separator)' }}>
                <strong>Harmonics:</strong> {capturedTone.harmonicBalanceLabel} (Odd/Even {capturedTone.oddEvenRatio}) ·{' '}
                <strong>Crest:</strong> {capturedTone.crestFactorDb} dB ·{' '}
                <strong>Brightness:</strong> {capturedTone.spectralCentroidHz} Hz ·{' '}
                <strong>Decay:</strong> {capturedTone.tailHint}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Progressive Disclosure: Important Physics Reality Check */}
      <div className="grouped-card">
        <button
          type="button"
          className="disclosure-btn"
          aria-expanded={showPhysics}
          onClick={() => setShowPhysics((v) => !v)}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={16} color="var(--accent)" />
            Important Physics Reality Check ({plan.physicsChecks.length})
          </span>
          {showPhysics ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {showPhysics && (
          <div style={{ borderTop: '1px solid var(--separator)' }}>
            {plan.physicsChecks.map((check, idx) => (
              <div key={idx} className="setting-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className={`pill-tag ${check.severity === 'limit' ? 'red' : check.severity === 'warning' ? 'accent' : ''}`}>
                    {check.severity === 'limit' ? 'Hardware Limit' : check.severity === 'warning' ? 'Heads Up' : 'Physics'}
                  </span>
                  <span className="row-title">{check.title}</span>
                </div>
                <div className="quiet" style={{ color: 'var(--text-primary)' }}>{check.detail}</div>
                <div className="quiet">
                  <strong>Fix:</strong> {check.mitigation}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
