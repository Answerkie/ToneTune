# ToneTune

**Song-specific guitar tuner, live tone analyzer, and physical rig coach.**

ToneTune listens to your real guitar and amp in the room (or via audio interface), locks onto the exact tuning and pitch reference of any song (`E Standard`, `Eb Standard`, `Drop D`, `Drop C`, `Open G`, `A=432 Hz`), measures your guitar's 6-band frequency curve and harmonic saturation, and tells you **which knobs to turn and which pedals you actually need** based on the gear you already own.

---

## Features

- **Songs & Global Search:** Curated studio profiles (classic rock, 90s grunge/alt, modern hits, heavy metal), live chart feeds, worldwide search via the iTunes Search API & MusicBrainz CC0, plus **Sample Any Song** (5-second room mic or audio clip profiling).
- **Guitar Headstock Tuner:** Real-time YIN pitch detection, ±50¢ meter, interactive 3+3 guitar headstock pegs, ear-reference playback (`Hear`), and 1-tap alternate tuning overrides.
- **Live Tone Align & 5s Analyzer:** Real-time spectral curve (`65 Hz – 8 kHz`), 6-band EQ balance, dynamic crest factor, odd/even harmonic ratio, and sustain/tail cues.
- **Physical Rig Coach & Physics Reality Check:** Recommends amp dial targets (`Gain`, `Bass`, `Mid`, `Treble`, `Presence`, `Reverb`), pickup/tone-knob tweaks, and pedals you already own before suggesting purchases—paired with honest speaker, pickup, bedroom volume (Fletcher-Munson), and mic-placement checks.
- **Installable PWA:** Hosted over HTTPS on Vercel so mobile Safari/Chrome microphone access works anywhere and can be added to your phone's Home Screen.

---

## Local Development

```bash
npm install
npm run dev
```

Run checks:

```bash
npm run lint
npm run build
npm run test:dsp
```

---

## Contributing Song Tone Profiles (Community)

Want to add a song tuning, amp/pedal recipe, or tone request?
See [CONTRIBUTING.md](CONTRIBUTING.md) or open a **Song / Tone Request** issue using the GitHub template.
