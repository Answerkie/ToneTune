import { useEffect } from 'react';
import type { AudioActivityState } from '../types';
import { GuitarMark } from './GuitarHeadstock';

interface SplashIntroOverlayProps {
  onComplete: () => void;
}

/**
 * Option A: ~2.9s full-screen dark splash overlay played automatically once on launch.
 * Respects prefers-reduced-motion (shorter calm opacity fade without sweeping/scaling)
 * and never blocks clicks once completed.
 */
export function SplashIntroOverlay({ onComplete }: SplashIntroOverlayProps) {
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const durationMs = prefersReduced ? 850 : 2950;

    const timer = window.setTimeout(onComplete, durationMs);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onComplete();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [onComplete]);

  const ticks = [-48, -32, -16, 0, 16, 32, 48];

  return (
    <div
      className="splash-overlay"
      role="status"
      aria-label="ToneTune startup animation"
      onClick={onComplete}
    >
      <div className="splash-stage">
        <svg viewBox="0 0 220 220" className="splash-svg" aria-hidden="true">
          <defs>
            <filter id="amberGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <circle cx="110" cy="110" r="56" fill="none" className="splash-wave-ring splash-wave-1" />
          <circle cx="110" cy="110" r="56" fill="none" className="splash-wave-ring splash-wave-2" />

          <path
            d="M 42 82 A 74 74 0 0 1 178 82"
            fill="none"
            stroke="rgba(255, 255, 255, 0.16)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />

          {ticks.map((deg) => {
            const isCenter = deg === 0;
            return (
              <line
                key={deg}
                x1="110"
                y1={isCenter ? '29' : '33'}
                x2="110"
                y2={isCenter ? '43' : '41'}
                transform={`rotate(${deg} 110 110)`}
                className={isCenter ? 'splash-center-tick' : 'splash-tick'}
                strokeWidth={isCenter ? '3' : '1.8'}
                strokeLinecap="round"
              />
            );
          })}

          <g className="splash-needle-arm" filter="url(#amberGlow)">
            <line
              x1="110"
              y1="82"
              x2="110"
              y2="40"
              className="splash-needle-stroke"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <circle cx="110" cy="40" r="3.6" className="splash-needle-tip" />
          </g>
        </svg>

        <div className="splash-emblem">
          <div className="splash-guitar-badge">
            <GuitarMark size={38} />
          </div>
          <div className="splash-wordmark">ToneTune</div>
        </div>
      </div>
    </div>
  );
}

interface HeaderGuitarBadgeProps {
  animateEntrance: boolean;
  audioState: AudioActivityState;
}

/**
 * Repurposed Option B live header emblem:
 * - Default resting state is warm amber/orange (#f59e0b)
 * - Sweeps needle & pulses orange while listening in Tune or Match
 * - Smoothly transitions to crisp green (#22c55e) and locks needle at 0° when in tune / tone matched
 */
export function HeaderGuitarBadge({ animateEntrance, audioState }: HeaderGuitarBadgeProps) {
  const isListening = audioState.listening;
  const isMatched = audioState.matched;
  const showOverlayArc = animateEntrance || isListening || isMatched;

  const badgeClass = isMatched
    ? 'brand-mark brand-mark-matched'
    : isListening
      ? 'brand-mark brand-mark-listening'
      : animateEntrance
        ? 'brand-mark brand-mark-intro'
        : 'brand-mark';

  const needleDeg =
    isMatched
      ? 0
      : typeof audioState.liveCents === 'number' && isListening
        ? Math.max(-44, Math.min(44, audioState.liveCents))
        : null;

  return (
    <div className={badgeClass}>
      <GuitarMark size={19} />
      {showOverlayArc && (
        <svg
          viewBox="0 0 48 48"
          className={`header-tuner-sweep ${isListening || isMatched ? 'persistent' : ''}`}
          aria-hidden="true"
        >
          <path
            d="M 9 16 A 19 19 0 0 1 39 16"
            fill="none"
            stroke={isMatched ? 'rgba(34, 197, 94, 0.7)' : 'rgba(245, 158, 11, 0.55)'}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <line
            x1="24"
            y1="3.5"
            x2="24"
            y2="7.5"
            stroke="#22c55e"
            strokeWidth="2"
            strokeLinecap="round"
            className={isMatched ? 'header-lock-tick locked' : 'header-lock-tick'}
          />
          <g
            className={
              isMatched
                ? 'header-needle-locked'
                : isListening && needleDeg === null
                  ? 'header-needle-loop'
                  : needleDeg !== null
                    ? 'header-needle-live'
                    : 'header-needle-arm'
            }
            style={
              needleDeg !== null && !isMatched
                ? { transform: `rotate(${needleDeg}deg)` }
                : undefined
            }
          >
            <line
              x1="24"
              y1="14"
              x2="24"
              y2="4.5"
              stroke={isMatched ? '#22c55e' : '#f59e0b'}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="24" cy="4.5" r="1.8" fill={isMatched ? '#22c55e' : '#fbbf24'} />
          </g>
        </svg>
      )}
    </div>
  );
}
