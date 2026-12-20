import type { StringTarget } from '../types';

/**
 * Clean minimal electric guitar headstock emblem replacing generic disc icon.
 */
export function GuitarMark({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {/* Guitar body & neck silhouette */}
      <path d="M16.8 3.2l3.8 3.8-2.2 2.2-1.4-.5-4.7 4.7c.9 1.6.6 3.7-.9 5.2-1.9 1.9-5 2-6.8.2s-1.7-4.9.2-6.8c1.5-1.5 3.6-1.8 5.2-.9l4.7-4.7-.5-1.4 2.6-1.8z" />
      <circle cx="8.2" cy="15.8" r="1.4" />
      <line x1="10.2" y1="13.8" x2="17.2" y2="6.8" />
    </svg>
  );
}

interface GuitarHeadstockProps {
  strings: StringTarget[];
  activeStringNum: number | null;
  lockedStringNum: number | null;
  tunedStrings: Record<number, boolean>;
  isInTuneNow: boolean;
  onSelectString: (stringNum: number) => void;
  onPlayNote: (freqHz: number) => void;
}

/**
 * Tactile 3+3 guitar headstock with interactive tuning pegs and vibrating strings.
 */
export function GuitarHeadstock({
  strings,
  activeStringNum,
  lockedStringNum,
  tunedStrings,
  isInTuneNow,
  onSelectString,
  onPlayNote,
}: GuitarHeadstockProps) {
  // Left side pegs (bottom-to-top on headstock): 6 (lowest), 5, 4
  // Right side pegs (top-to-bottom): 3, 2, 1 (highest)
  const leftStrings = [strings[2], strings[1], strings[0]]; // 4, 5, 6 (top to bottom)
  const rightStrings = [strings[3], strings[4], strings[5]]; // 3, 2, 1 (top to bottom)

  const renderPeg = (s: StringTarget, side: 'left' | 'right') => {
    const isSelected = lockedStringNum === s.stringNum || activeStringNum === s.stringNum;
    const isTuned = Boolean(tunedStrings[s.stringNum]);
    const isLock = lockedStringNum === s.stringNum;
    const stateClass = isTuned ? 'tuned' : isSelected ? 'active' : '';

    return (
      <div key={s.stringNum} className={`peg-row ${side}`}>
        <button
          type="button"
          className={`peg-btn ${stateClass}`}
          onClick={() => onSelectString(s.stringNum)}
          aria-label={`String ${s.stringNum}: ${s.note}, ${s.freqHz} Hz${isLock ? ' (locked)' : ''}`}
          aria-pressed={isLock}
        >
          <span className="peg-note">{s.note}</span>
          <span className="peg-meta">
            #{s.stringNum} · {s.freqHz} Hz
          </span>
        </button>

        <button
          type="button"
          className="peg-ear-btn"
          onClick={() => onPlayNote(s.freqHz)}
          aria-label={`Play reference tone for ${s.note}`}
          title={`Hear ${s.note} (${s.freqHz} Hz)`}
        >
          Hear
        </button>
      </div>
    );
  };

  return (
    <div className="headstock-stage">
      <div className="peg-column left">
        {leftStrings.map((s) => renderPeg(s, 'left'))}
      </div>

      {/* Central Vector Guitar Headstock + Strings */}
      <div className="headstock-center" aria-hidden="true">
        <svg viewBox="0 0 160 220" className="headstock-svg">
          <defs>
            <linearGradient id="woodNeck" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="var(--wood-top)" />
              <stop offset="100%" stopColor="var(--wood-bottom)" />
            </linearGradient>
          </defs>

          {/* Peg shafts sticking out */}
          {[46, 92, 138].map((y, idx) => {
            const leftNum = [4, 5, 6][idx];
            const rightNum = [3, 2, 1][idx];
            const leftActive = activeStringNum === leftNum || lockedStringNum === leftNum;
            const rightActive = activeStringNum === rightNum || lockedStringNum === rightNum;
            return (
              <g key={y}>
                <line
                  x1="14"
                  y1={y}
                  x2="44"
                  y2={y}
                  stroke={leftActive ? 'var(--accent)' : 'var(--peg-metal)'}
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <line
                  x1="116"
                  y1={y}
                  x2="146"
                  y2={y}
                  stroke={rightActive ? 'var(--accent)' : 'var(--peg-metal)'}
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </g>
            );
          })}

          {/* Classic 3+3 Headstock Shape */}
          <path
            d="M44 26 Q80 14 116 26 L124 146 Q124 166 106 174 L106 218 L54 218 L54 174 Q36 166 36 146 Z"
            fill="url(#woodNeck)"
            stroke="var(--wood-edge)"
            strokeWidth="2"
          />

          {/* Tuning Posts (6 posts) */}
          {[
            { num: 4, cx: 52, cy: 46 },
            { num: 5, cx: 50, cy: 92 },
            { num: 6, cx: 48, cy: 138 },
            { num: 3, cx: 108, cy: 46 },
            { num: 2, cx: 110, cy: 92 },
            { num: 1, cx: 112, cy: 138 },
          ].map((post) => {
            const tuned = Boolean(tunedStrings[post.num]);
            const active = activeStringNum === post.num || lockedStringNum === post.num;
            const postFill = tuned
              ? '#30d158'
              : active
                ? 'var(--accent)'
                : 'var(--peg-metal)';
            const haloOpacity = isInTuneNow && active ? 0.5 : active || tuned ? 0.28 : 0.14;
            return (
              <g key={post.num}>
                <circle cx={post.cx} cy={post.cy} r="7" fill={postFill} opacity={haloOpacity} />
                <circle cx={post.cx} cy={post.cy} r="4.2" fill={postFill} />
              </g>
            );
          })}

          {/* Nut at base of headstock */}
          <rect x="52" y="176" width="56" height="6" rx="2" fill="var(--nut-ivory)" />

          {/* 6 Strings converging from posts through nut down neck */}
          {[
            { num: 6, px: 48, py: 138, nx: 60, w: 2.2 },
            { num: 5, px: 50, py: 92, nx: 68, w: 1.9 },
            { num: 4, px: 52, py: 46, nx: 76, w: 1.6 },
            { num: 3, px: 108, py: 46, nx: 84, w: 1.35 },
            { num: 2, px: 110, py: 92, nx: 92, w: 1.15 },
            { num: 1, px: 112, py: 138, nx: 100, w: 0.95 },
          ].map((st) => {
            const active = activeStringNum === st.num || lockedStringNum === st.num;
            const tuned = Boolean(tunedStrings[st.num]);
            const color = tuned
              ? '#30d158'
              : active
                ? 'var(--accent)'
                : 'var(--string-silver)';
            return (
              <path
                key={st.num}
                d={`M ${st.px} ${st.py} L ${st.nx} 179 L ${st.nx} 218`}
                fill="none"
                stroke={color}
                strokeWidth={active ? st.w + 0.9 : st.w}
                opacity={active || tuned ? 1 : 0.62}
              />
            );
          })}
        </svg>
      </div>

      <div className="peg-column right">
        {rightStrings.map((s) => renderPeg(s, 'right'))}
      </div>
    </div>
  );
}
