import React, { useState } from 'react';
import GameLanding from './GameLanding';
import StoryModeChooser from './theater/StoryModeChooser';
import SaveLibrary from './SaveLibrary';
import NarrativeOverlay from './theater/NarrativeOverlay';
import { worldNarrative } from '@/game/theaterNarrative';
import { useLang } from '@/lib/lang.jsx';

// Illustrative records for layout review, isolated from the profile provider.
const PREVIEW_SAVES = [
  { id: 'preview-01', case_id: 'Lvl_01', status: 'active', zone_id: 'zone_datacenter',
    turn_count: 6, action_points_left: 14, clue_count: 4, clue_total: 9, updated_at: '2026-12-21T14:32:00+08:00' },
  { id: 'preview-02', case_id: 'Lvl_02', status: 'active', zone_id: 'zone_lab_core',
    turn_count: 3, action_points_left: 16, clue_count: 2, clue_total: 9, updated_at: '2026-12-19T22:08:00+08:00' },
  { id: 'preview-03', case_id: 'Lvl_03', status: 'settled', zone_id: 'zone_booth3',
    turn_count: 12, action_points_left: 0, clue_count: 8, clue_total: 9, grade: 'A', updated_at: '2026-12-18T21:16:00+08:00' },
];

// Exercise the same entry screens without fetching a profile or opening a run.
export default function LandingPreview() {
  const { lang } = useLang();
  const [screen, setScreen] = useState('landing');
  const back = () => setScreen('landing');
  if (screen === 'saves') return <SaveLibrary preview readOnly saves={PREVIEW_SAVES}
    currentRunId={PREVIEW_SAVES[0].id} onBack={back} onNewGame={null} onResume={null} onRefresh={null} />;
  return (
    <>
      <GameLanding obscured={screen === 'letter'} narrating={screen === 'story'}
        onStart={() => setScreen('letter')} onOpenSaves={() => setScreen('saves')} />
      {screen === 'letter' && <StoryModeChooser preview onConfirm={() => setScreen('story')} onCancel={back} />}
      {screen === 'story' && <NarrativeOverlay inOffice {...worldNarrative(lang)} lang={lang} onComplete={back} onCancel={back} />}
    </>
  );
}
