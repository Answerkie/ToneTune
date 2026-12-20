# Contributing to ToneTune

ToneTune is built for guitarists who want to nail real song tones with the gear they already own. Community-tested song profiles, alternate tunings, and gear heuristics make the catalog better for everyone!

## Ways to Contribute

1. **Request a Song or Tone Profile:** Open a GitHub Issue using the **Song / Tone Request** template with the song title, artist, tuning, and your rig notes.
2. **Submit a Verified Song Profile (PR):**
   - Studio song profiles live in `src/data/songs.ts` and `src/data/recentSongs.ts`.
   - Use the **5s Tone Analyzer** or **Upload Audio Clip** inside ToneTune to inspect frequency bands (`subBass`, `lows`, `lowMids`, `highMids`, `presence`, `airFizz`) and `gainLevel` (`0–100`).
   - Run `npm run lint && npm run build && npm run test:dsp` before opening your Pull Request.
3. **Improve DSP or UI:** Bug fixes in `src/audio/` (YIN pitch detection, FFT tone extraction) and `src/engine/rigCoach.ts` are always welcome.
