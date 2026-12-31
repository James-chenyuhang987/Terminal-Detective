import { lazy, Suspense } from 'react';
import { GameAuthProvider, useAuth } from '@/lib/AuthContext';
import { LangProvider } from '@/lib/lang.jsx';
import { SettingsProvider } from '@/lib/settings.jsx';
import AuthGate from '@/components/AuthGate';
import AuthNotice from '@/components/AuthNotice';
import AppErrorBoundary from '@/components/AppErrorBoundary.jsx';
import GlobalClickEffects from '@/components/game/GlobalClickEffects.jsx';
import OpeningVariantShowcase from '@/components/game/OpeningVariantShowcase.jsx';
import HomeStyleShowcase from '@/components/game/HomeStyleShowcase.jsx';

const LandingPreview = lazy(() => import('@/components/game/LandingPreview.jsx'));
const ProfileAppShell = lazy(() => import('@/components/ProfileAppShell.jsx'));

function AppLoading() {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[#02060e]">
      <div className="w-8 h-8 border-4 border-cyan-200/20 border-t-cyan-400 rounded-full animate-spin" />
    </div>
  );
}

const AuthenticatedApp = () => {
  const { isLoadingAuth, isAuthenticated } = useAuth();

  if (isLoadingAuth) {
    return <AppLoading />;
  }

  if (!isAuthenticated) {
    return <AuthGate />;
  }

  return <ProfileAppShell />;
};

function App() {
  const preview = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('preview')
    : null;
  return (
    <AppErrorBoundary>
      <LangProvider>
        <SettingsProvider>
          {preview === 'opening' ? <OpeningVariantShowcase />
            : preview === 'home-styles' ? <HomeStyleShowcase />
            : preview === 'landing' ? <Suspense fallback={<AppLoading />}><LandingPreview /></Suspense> : (
            <>
              <GlobalClickEffects />
              <GameAuthProvider>
                <AuthNotice />
                <Suspense fallback={<AppLoading />}>
                  <AuthenticatedApp />
                </Suspense>
              </GameAuthProvider>
            </>
          )}
        </SettingsProvider>
      </LangProvider>
    </AppErrorBoundary>
  )
}

export default App
