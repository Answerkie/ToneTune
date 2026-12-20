import { ArrowDown, ArrowUp, CheckCircle2, Mic, MicOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { playLockChime, unlockAudioContext } from '../audio/chime';
import {
  centsBetween,
  detectPitchYIN,
  frequencyToChromaticLabel,
  matchClosestString,
  playReferenceNote,
} from '../audio/pitchDetector';
import { TUNING_PRESETS } from '../data/songs';
import type { AudioActivityState, SongProfile, StringTarget } from '../types';
import { GuitarHeadstock } from './GuitarHeadstock';

interface SongTunerProps {
  song: SongProfile;
  muted: boolean;
  onChangeTuning: (tuningId: string) => void;
  onAudioStateChange: (state: AudioActivityState) => void;
  onGoToMatch: () => void;
}

interface LivePitchState {
  freqHz: number | null;
  chromaticNote: string;
  targetString: StringTarget;
  cents: number;
  rms: number;
}

export function SongTuner({
  song,
  muted,
  onChangeTuning,
  onAudioStateChange,
  onGoToMatch,
}: SongTunerProps) {
  const [listening, setListening] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockedStringNum, setLockedStringNum] = useState<number | null>(null);
  const [tunedStrings, setTunedStrings] = useState<Record<number, boolean>>({});
  const [pitchState, setPitchState] = useState<LivePitchState>({
    freqHz: null,
    chromaticNote: '--',
    targetString: song.tuning.strings[0],
    cents: 0,
    rms: 0,
  });

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const smoothCentsRef = useRef<number>(0);
  const holdCountRef = useRef<number>(0);
  const lockedStringRef = useRef<number | null>(null);
  const tunedStringsRef = useRef<Record<number, boolean>>({});
  const mutedRef = useRef(muted);
  const flashTimerRef = useRef<number | null>(null);
  const lastHeaderEmitRef = useRef<number>(0);
  const wasInTuneRef = useRef(false);
  const lastPitchTimeRef = useRef(0);

  useEffect(() => {
    lockedStringRef.current = lockedStringNum;
  }, [lockedStringNum]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const stopTuner = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setListening(false);
    onAudioStateChange({ listening: false, matched: false, mode: null });
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
      if (audioCtxRef.current) void audioCtxRef.current.close();
      onAudioStateChange({ listening: false, matched: false, mode: null });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startTuner = async () => {
    setErrorMsg(null);
    unlockAudioContext();
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Microphone input is unavailable in this browser.');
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
      source.connect(analyser);

      streamRef.current = stream;
      audioCtxRef.current = ctx;
      setListening(true);
      onAudioStateChange({ listening: true, matched: false, mode: 'tune' });

      const timeBuf = new Float32Array(analyser.fftSize);

      const tick = () => {
        analyser.getFloatTimeDomainData(timeBuf);
        const result = detectPitchYIN(timeBuf, ctx.sampleRate, 55, 650, 0.16);
        const nowMs = performance.now();

        if (result.frequencyHz && result.clarity > 0.52) {
          const chromatic = frequencyToChromaticLabel(result.frequencyHz, song.tuning.referenceHz);
          let target: StringTarget;
          let rawCents: number;

          const activeLock = lockedStringRef.current;
          if (activeLock !== null) {
            target =
              song.tuning.strings.find((s) => s.stringNum === activeLock) ??
              song.tuning.strings[0];
            rawCents = centsBetween(result.frequencyHz, target.freqHz);
          } else {
            const matched = matchClosestString(result.frequencyHz, song.tuning.strings);
            target = matched.stringTarget;
            rawCents = matched.cents;
          }

          smoothCentsRef.current = smoothCentsRef.current * 0.65 + rawCents * 0.35;
          const clampedCents = Math.max(-50, Math.min(50, smoothCentsRef.current));
          lastPitchTimeRef.current = nowMs;

          // Hysteresis prevents flickering right on the ±4¢ border
          const inTuneStrict = Math.abs(rawCents) <= 4.0;
          const outOfTuneClear = Math.abs(rawCents) > 6.5;

          if (inTuneStrict) {
            holdCountRef.current += 1;
            if (holdCountRef.current >= 6 && !wasInTuneRef.current) {
              wasInTuneRef.current = true;
              const nextTuned = tunedStringsRef.current[target.stringNum]
                ? tunedStringsRef.current
                : { ...tunedStringsRef.current, [target.stringNum]: true };
              if (nextTuned !== tunedStringsRef.current) {
                tunedStringsRef.current = nextTuned;
                setTunedStrings(nextTuned);
              }

              const allSixDone = Object.values(nextTuned).filter(Boolean).length >= 6;
              playLockChime(allSixDone ? 'match' : 'string', mutedRef.current, 1800);

              onAudioStateChange({
                listening: true,
                matched: true,
                mode: 'tune',
                liveCents: 0,
              });
            }
          } else if (outOfTuneClear) {
            holdCountRef.current = 0;
            if (wasInTuneRef.current) {
              wasInTuneRef.current = false;
              onAudioStateChange({
                listening: true,
                matched: false,
                mode: 'tune',
                liveCents: Number(clampedCents.toFixed(1)),
              });
            }
          }

          if (nowMs - lastHeaderEmitRef.current > 85) {
            lastHeaderEmitRef.current = nowMs;
            onAudioStateChange({
              listening: true,
              matched: wasInTuneRef.current,
              mode: 'tune',
              liveCents: wasInTuneRef.current ? 0 : Number(clampedCents.toFixed(1)),
            });
          }

          setPitchState({
            freqHz: Number(result.frequencyHz.toFixed(2)),
            chromaticNote: chromatic.note,
            targetString: target,
            cents: Number(clampedCents.toFixed(1)),
            rms: result.rms,
          });
        } else {
          if (wasInTuneRef.current && nowMs - lastPitchTimeRef.current > 450) {
            wasInTuneRef.current = false;
            holdCountRef.current = 0;
          }
          if (nowMs - lastHeaderEmitRef.current > 180) {
            lastHeaderEmitRef.current = nowMs;
            onAudioStateChange({
              listening: true,
              matched: wasInTuneRef.current,
              mode: 'tune',
            });
          }
          setPitchState((prev) => ({
            ...prev,
            freqHz: null,
            rms: result.rms,
          }));
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Microphone permission denied.');
      stopTuner();
    }
  };

  const hasSignal = pitchState.freqHz !== null;
  const isInTune = hasSignal && Math.abs(pitchState.cents) <= 4.0;
  const isFlat = hasSignal && pitchState.cents < -4.0;
  const needlePercent = hasSignal ? Math.max(3, Math.min(97, 50 + pitchState.cents)) : 50;
  const statusColor = !hasSignal
    ? 'var(--text-tertiary)'
    : isInTune
      ? 'var(--green)'
      : Math.abs(pitchState.cents) <= 14
        ? 'var(--accent)'
        : 'var(--red)';

  const tunedCount = Object.values(tunedStrings).filter(Boolean).length;

  return (
    <div className="page-stage">
      <div className="page-header">
        <div>
          <h2 className="page-title">{song.tuning.shortName}</h2>
          <p className="page-caption">
            {song.title} · {song.tuning.name} ·{' '}
            <span className="mono">A4 = {song.tuning.referenceHz} Hz</span>
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="setting-select"
            style={{ maxWidth: 'none', minHeight: 40, borderRadius: 999 }}
            aria-label="Override guitar tuning"
            value={song.tuning.id}
            onChange={(e) => onChangeTuning(e.target.value)}
          >
            {TUNING_PRESETS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.shortName}
              </option>
            ))}
          </select>

          {!listening ? (
            <button type="button" className="btn btn-primary" onClick={() => void startTuner()}>
              <Mic size={16} /> Start Tuner
            </button>
          ) : (
            <button type="button" className="btn btn-destructive" onClick={stopTuner}>
              <MicOff size={16} /> Stop
            </button>
          )}
          <button type="button" className="btn" onClick={onGoToMatch}>
            Tone Match →
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="grouped-card grouped-pad" style={{ marginBottom: 14, color: 'var(--red)' }}>
          Microphone unavailable: {errorMsg}
        </div>
      )}

      <div className="grouped-card">
        <div className="tuner-hero">
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            <span className="pill-tag">
              String #{pitchState.targetString.stringNum} ({pitchState.targetString.freqHz} Hz)
            </span>
            <span className={`pill-tag ${tunedCount === 6 ? 'green' : ''}`}>
              {tunedCount}/6 Tuned
            </span>
          </div>

          <div className="tuner-big-note" style={{ color: statusColor }}>
            {pitchState.targetString.note}
          </div>

          <div className="tuner-sub-hz">
            {hasSignal
              ? `${pitchState.freqHz} Hz (${pitchState.chromaticNote}) · ${pitchState.cents > 0 ? '+' : ''}${pitchState.cents}¢`
              : listening
                ? 'Pluck a string clearly'
                : 'Tap Start Tuner or tap Hear on any peg'}
          </div>

          <div className="cents-track" aria-label="Tuning cents meter">
            <div className="cents-center-band" />
            <div className="cents-center-tick" />
            <div
              className="cents-needle"
              style={{ left: `${needlePercent}%`, background: statusColor }}
            />
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              marginTop: 8,
              fontSize: '0.92rem',
              fontWeight: 600,
              color: statusColor,
            }}
          >
            {hasSignal ? (
              isInTune ? (
                <>
                  <CheckCircle2 size={16} /> In Tune
                </>
              ) : isFlat ? (
                <>
                  <ArrowUp size={16} /> Tune Up (Tighten)
                </>
              ) : (
                <>
                  <ArrowDown size={16} /> Tune Down (Loosen)
                </>
              )
            ) : (
              <span className="quiet">Tap a peg below to lock a string</span>
            )}
          </div>
        </div>

        <GuitarHeadstock
          strings={song.tuning.strings}
          activeStringNum={hasSignal ? pitchState.targetString.stringNum : null}
          lockedStringNum={lockedStringNum}
          tunedStrings={tunedStrings}
          isInTuneNow={isInTune}
          onSelectString={(num) => setLockedStringNum((prev) => (prev === num ? null : num))}
          onPlayNote={(hz) => playReferenceNote(hz)}
        />
      </div>
    </div>
  );
}
