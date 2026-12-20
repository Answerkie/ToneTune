import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { simulateCaptureFromGear } from '../src/audio/toneAnalyzer';
import { playLockChime, resetChimeCooldownForTest } from '../src/audio/chime';
import App from '../src/App';
import {
  HeaderGuitarBadge,
  SplashIntroOverlay,
} from '../src/components/IntroAnimations';
import { MatchPage } from '../src/components/MatchPage';
import { RigPage } from '../src/components/RigPage';
import { SongsPage } from '../src/components/SongsPage';
import { SongTuner } from '../src/components/SongTuner';
import { SONG_PROFILES } from '../src/data/songs';
import { generateCoachingPlan } from '../src/engine/rigCoach';
import type { UserGear } from '../src/types';

test('All four ToneTune pages render cleanly across all 34 studio songs', () => {
  const gear: UserGear = {
    guitarType: 'strat-sss',
    ampType: 'practice-8',
    ownedPedals: ['overdrive'],
    inputMethod: 'phone-mic',
    practiceVolume: 'bedroom',
  };

  const captured = simulateCaptureFromGear(gear);

  const rigHtml = renderToStaticMarkup(
    <RigPage userGear={gear} onUpdateGear={() => {}} onDone={() => {}} />,
  );
  assert.ok(rigHtml.includes('My Rig'));
  assert.ok(rigHtml.includes('Owned Pedals'));

  for (const song of SONG_PROFILES) {
    const plan = generateCoachingPlan(song, gear, captured);

    const songsHtml = renderToStaticMarkup(
      <SongsPage
        selectedSong={song}
        customSongs={[]}
        chartSongs={[]}
        loadingCharts={false}
        onRefreshCharts={() => {}}
        onSelectSong={() => {}}
        onAddCustomSong={() => {}}
        onDeleteCustomSong={() => {}}
        onTuneNow={() => {}}
        onMatchNow={() => {}}
      />,
    );
    assert.ok(songsHtml.replaceAll('&#x27;', "'").includes(song.title));
    assert.ok(songsHtml.includes('Top Charts'));

    const tunerHtml = renderToStaticMarkup(
      <SongTuner
        song={song}
        muted={false}
        onChangeTuning={() => {}}
        onAudioStateChange={() => {}}
        onGoToMatch={() => {}}
      />,
    );
    assert.ok(tunerHtml.includes(song.tuning.shortName));
    assert.ok(tunerHtml.includes(`A4 = ${song.tuning.referenceHz} Hz`));
    assert.ok(tunerHtml.includes('headstock-svg'));

    const matchHtml = renderToStaticMarkup(
      <MatchPage
        song={song}
        userGear={gear}
        capturedTone={captured}
        plan={plan}
        muted={false}
        onCaptureComplete={() => {}}
        onAudioStateChange={() => {}}
        onGoToRig={() => {}}
      />,
    );
    assert.ok(matchHtml.includes('Live Tone Align'));
    assert.ok(matchHtml.includes('Important Physics Reality Check'));
  }
});

test('App launches with Option A splash, no preview bar, and HeaderGuitarBadge reacts to state', () => {
  const appHtml = renderToStaticMarkup(<App />);
  assert.ok(appHtml.includes('splash-overlay'));
  assert.ok(appHtml.includes('splash-needle-arm'));
  assert.ok(appHtml.includes('splash-wave-ring'));
  assert.ok(!appHtml.includes('Intro Preview'));
  assert.ok(!appHtml.includes('Preview Option A'));
  assert.ok(!appHtml.includes('Preview Option B'));

  const splashHtml = renderToStaticMarkup(<SplashIntroOverlay onComplete={() => {}} />);
  assert.ok(splashHtml.includes('ToneTune'));

  const listeningHtml = renderToStaticMarkup(
    <HeaderGuitarBadge
      animateEntrance={false}
      audioState={{ listening: true, matched: false, mode: 'match' }}
    />,
  );
  assert.ok(listeningHtml.includes('brand-mark-listening'));
  assert.ok(listeningHtml.includes('header-needle-loop'));

  const matchedHtml = renderToStaticMarkup(
    <HeaderGuitarBadge
      animateEntrance={false}
      audioState={{ listening: true, matched: true, mode: 'match' }}
    />,
  );
  assert.ok(matchedHtml.includes('brand-mark-matched'));
  assert.ok(matchedHtml.includes('header-needle-locked'));

  // Verify chime cooldown helper executes cleanly under Node and mocked AudioContext
  resetChimeCooldownForTest();
  assert.equal(playLockChime('string', false), false);
});
