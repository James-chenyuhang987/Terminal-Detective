import React, { useState } from 'react';
import GameLanding from './GameLanding';
import StoryModeChooser from './theater/StoryModeChooser';
import SaveLibrary from './SaveLibrary';
import NarrativeOverlay from './theater/NarrativeOverlay';
import { worldNarrative } from '@/game/theaterNarrative';
import { useLang } from '@/lib/lang.jsx';

// Exercise the same entry screens without fetching a profile or opening a run.
export default function LandingPreview() {
  const { lang } = useLang();
  const [screen, setScreen] = useState('landing');
  const back = () => setScreen('landing');
  if (screen === 'saves') return <SaveLibrary readOnly onBack={back} onNewGame={null} onResume={null} onRefresh={null} />;
  return (
    <>
      <GameLanding obscured={screen === 'letter'} narrating={screen === 'story'}
        onStart={() => setScreen('letter')} onOpenSaves={() => setScreen('saves')} />
      {screen === 'letter' && <StoryModeChooser preview onConfirm={() => setScreen('story')} onCancel={back} />}
      {screen === 'story' && <NarrativeOverlay inOffice {...worldNarrative(lang)} lang={lang} onComplete={back} onCancel={back} />}
    </>
  );
}
