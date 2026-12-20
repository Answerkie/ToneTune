let sharedCtx: AudioContext | null = null;
let lastChimeTimestamp = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new AudioCtx();
  }
  return sharedCtx;
}

/**
 * Unlocks/resumes the shared Web Audio context during a user gesture
 * so later async tuner/match lock chimes are never blocked by autoplay policies.
 */
export function unlockAudioContext(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    // Schedule an inaudible 1-sample buffer to unlock iOS Safari Web Audio cleanly
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // Ignore environments without Web Audio support
  }
}

export function resetChimeCooldownForTest(): void {
  lastChimeTimestamp = 0;
}

/**
 * Plays a clean, subtle Web Audio "ding" chime when locking onto pitch or tone.
 * Enforces a cooldown (default 1.8s) so pitch jitter around target never spams.
 */
export function playLockChime(
  kind: 'string' | 'match',
  muted = false,
  cooldownMs = 1800,
): boolean {
  if (muted || typeof window === 'undefined') return false;

  const nowMs = Date.now();
  if (nowMs - lastChimeTimestamp < cooldownMs) {
    return false;
  }

  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    lastChimeTimestamp = nowMs;

    const now = ctx.currentTime;
    const notes =
      kind === 'string'
        ? [{ freq: 880, offset: 0, dur: 0.34 }] // Clean A5 bell ding
        : [
            { freq: 1046.5, offset: 0, dur: 0.24 }, // C6
            { freq: 1318.51, offset: 0.1, dur: 0.36 }, // E6
          ];

    for (const n of notes) {
      const start = now + n.offset;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      const overtoneGain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, start);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(n.freq * 2, start);
      overtoneGain.gain.setValueAtTime(0.14, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.15, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.dur);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + n.dur + 0.02);
      overtone.stop(start + n.dur + 0.02);
    }

    return true;
  } catch {
    return false;
  }
}
