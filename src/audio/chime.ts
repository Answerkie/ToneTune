/**
 * Plays crisp Web Audio harmonic bell chimes for tuning lock ("ding")
 * and full tune/tone alignment match ("ding-ding-ding").
 */
export function playLockChime(kind: 'string' | 'match', muted = false): void {
  if (muted || typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes =
      kind === 'string'
        ? [{ freq: 880, offset: 0, dur: 0.28 }]
        : [
            { freq: 1046.5, offset: 0, dur: 0.24 }, // C6
            { freq: 1318.51, offset: 0.12, dur: 0.26 }, // E6
            { freq: 1567.98, offset: 0.24, dur: 0.44 }, // G6
          ];

    for (const n of notes) {
      const start = now + n.offset;
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      const harmonicGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, start);

      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(n.freq * 2, start);
      harmonicGain.gain.setValueAtTime(0.18, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);

      osc.connect(gain);
      harmonic.connect(harmonicGain);
      harmonicGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      harmonic.start(start);
      osc.stop(start + n.dur + 0.02);
      harmonic.stop(start + n.dur + 0.02);
    }

    window.setTimeout(() => {
      void ctx.close();
    }, 950);
  } catch {
    // Ignore autoplay restrictions before user gesture
  }
}
