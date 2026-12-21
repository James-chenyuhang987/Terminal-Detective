import React from 'react';
import { createRoot } from 'react-dom/client';
import '@/index.css';
import { LangProvider } from '@/lib/lang.jsx';
import { SettingsProvider } from '@/lib/settings.jsx';
import LandingPreview from '@/components/game/LandingPreview.jsx';
import DetectiveHome from '@/components/game/DetectiveHome.jsx';

function Home() {
  return <DetectiveHome onEnterLobby={() => {}} onOpenCases={() => {}} onRegister={() => {}} />;
}

function App() {
  const page = new URLSearchParams(window.location.search).get('page') || 'landing';
  const content = page === 'home' ? <Home /> : <LandingPreview />;
  return (
    <SettingsProvider>
      <LangProvider>{content}</LangProvider>
    </SettingsProvider>
  );
}

createRoot(document.getElementById('root')).render(<App />);
