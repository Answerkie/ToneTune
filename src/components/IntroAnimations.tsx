import { useEffect } from 'react';
import type { AudioActivityState } from '../types';
import { GuitarMark } from './GuitarHeadstock';

interface SplashIntroOverlayProps {
  onComplete: () => void;
}

/**
 * Option A: ~3-second full-screen dark splash overlay played automatically on launch.
 * Guitar emblem scales in, glowing amber tuner needle sweeps the pitch arc and locks
 * onto the center tick (turning green/gold), and soundwave rings pulse outward.
 */
export function SplashIntroOverlay({ onComplete }: SplashIntroOverlayProps) {
  useEffect(() => {
    const timer = window.setTimeout(onComplete, 3050);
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
 * Option B live header emblem:
 * - Plays startup sweep & pulse when entering the app
 * - Pulses continuously in orange with a live sweeping needle whenever listening
 * - Transitions from orange to green and locks upright when tuned / tone-matched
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
            stroke={isMatched ? 'rgba(48, 209, 88, 0.65)' : 'rgba(255, 159, 10, 0.5)'}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <line
            x1="24"
            y1="3.5"
            x2="24"
            y2="7.5"
            stroke="#30d158"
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
              stroke={isMatched ? '#30d158' : '#ff9f0a'}
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="24" cy="4.5" r="1.8" fill={isMatched ? '#30d158' : '#fbbf24'} />
          </g>
        </svg>
      )}
    </div>
  );
}
