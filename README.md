# ToneTune

**Match your real guitar and amp to the tone and tuning of any song — without guessing or buying unnecessary gear.**

Live Web App / PWA: **https://tonetune-psi.vercel.app**

---

## What ToneTune Is Used For

- **Tune Your Guitar to Any Song's Exact Pitch:** Real-time microphone tuner with an interactive 3+3 guitar headstock (`E Standard`, `Eb Standard`, `Drop D`, `D Standard`, `Drop C`, `Open G`, plus vintage `A=432 Hz` / `A=434 Hz` recordings) and ear-reference note playback.
- **Search Millions of Songs or Sample Any Track Live:** Browse curated studio profiles and live top charts, search the global catalog (iTunes Search API + MusicBrainz CC0), or play any song out loud / upload an audio clip for 5 seconds to build a custom tone target.
- **Analyze Your Real Guitar & Amp Sound:** Measures your live mic or USB audio interface over 5 seconds (or continuously with **Live Tone Align**) to plot a `65 Hz – 8 kHz` spectral curve, 6 EQ frequency bands, gain/distortion saturation, dynamic crest factor, and odd-vs-even harmonic character.
- **Get Exact Amp Knob & Pedal Settings for Your Gear:** Select the guitar pickups, amp, and pedals you already own in **My Rig**, and ToneTune calculates `1–10` amp dial targets, pickup/tone-knob tweaks, and pedal settings using your existing gear first — only flagging a pedal if a signature effect is truly missing.
- **Hear Instant Lock-In Feedback:** Visual amber-to-green header indicator and subtle Web Audio chime let you know hands-free when your guitar locks onto pitch or tone.
- **See Honest Acoustic Limits (Physics Reality Check):** Explains real physical trade-offs like `8"` practice speakers vs. `4×12` cabinets, single-coil vs. humbucker hum, quiet bedroom Fletcher-Munson volume perception, and off-axis mic placement so you never waste time chasing impossible tweaks.
- **Use Anywhere for Free:** Runs directly in desktop and mobile browsers over HTTPS and can be added to your iPhone or Android Home Screen as a standalone PWA.

---

## Local Development

```bash
npm install
npm run dev
```

Verify lint, build, and DSP/UI tests:

```bash
npm run lint
npm run build
npm run test:dsp
```

---

## Contributing Song Tone Profiles (Community)

Want to add a song tuning, amp/pedal recipe, or tone request?
See [CONTRIBUTING.md](CONTRIBUTING.md) or open a **Song / Tone Request** issue using the GitHub template.
