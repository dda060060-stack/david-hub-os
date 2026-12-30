import React, { Suspense, lazy, useEffect, useState } from 'react';
import { TabId } from './types';
import { ThemeProvider } from './context/ThemeContext';
import { HubProvider } from './context/HubContext';
import { TimerProvider } from './context/TimerContext';
import { Layout } from './components/Layout';
import { Preloader } from './components/Preloader';
import { Dashboard } from './components/Dashboard';
import { PrivacyPolicy } from './components/PrivacyPolicy';
import { ErrorBoundary } from './components/ErrorBoundary';

/*
 * Modules personnels volontairement désactivés du routage public pour le moment
 * (fichiers conservés pour réactivation ultérieure réservée à dda060060@gmail.com) :
 * - src/components/AcademicModule.tsx
 * - src/components/NotebookModule.tsx
 * - src/components/FocusModule.tsx
 * - src/context/TimerContext.tsx
 */
const ACTIVE_TABS: ReadonlySet<TabId> = new Set([
  'dashboard',
  'resources',
  'announcements',
  'sync',
  'cge',
]);

const ResourcesModule = lazy(() =>
  import('./components/ResourcesModule').then((m) => ({ default: m.ResourcesModule }))
);
const AnnouncementsModule = lazy(() =>
  import('./components/AnnouncementsModule').then((m) => ({ default: m.AnnouncementsModule }))
);
const CgeModule = lazy(() =>
  import('./components/CgeModule').then((m) => ({ default: m.CgeModule }))
);
const SyncModule = lazy(() =>
  import('./components/SyncModule').then((m) => ({ default: m.SyncModule }))
);

const TabFallback: React.FC = () => (
  <div
    className="flex min-h-[40vh] items-center justify-center rounded-2xl border border-line bg-surface/60"
    role="status"
    aria-label="Chargement du module"
  >
    <span className="font-mono text-xs uppercase tracking-widest text-fg-subtle">
      Chargement…
    </span>
  </div>
);

const AppShell: React.FC = () => {
  const [isPrivacyRoute, setIsPrivacyRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.location.pathname === '/confidentialite'
  );

  const initialSyncCode =
    typeof window !== 'undefined' && !isPrivacyRoute
      ? new URLSearchParams(window.location.search).get('sync')?.trim().toUpperCase() || null
      : null;

  const [activeTab, setActiveTab] = useState<TabId>(() =>
    initialSyncCode ? 'sync' : 'dashboard'
  );
  const [syncRoomCode, setSyncRoomCode] = useState<string | null>(initialSyncCode);

  useEffect(() => {
    const onPopState = () => {
      setIsPrivacyRoute(window.location.pathname === '/confidentialite');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const goHomeFromPrivacy = () => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
    setIsPrivacyRoute(false);
    setActiveTab('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTabChange = (tab: TabId) => {
    const safeTab: TabId = ACTIVE_TABS.has(tab) ? tab : 'dashboard';
    if (isPrivacyRoute && typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
      setIsPrivacyRoute(false);
    }
    setActiveTab(safeTab);
    if (safeTab !== 'sync' && typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('sync')) {
        url.searchParams.delete('sync');
        window.history.replaceState({}, '', url.toString());
      }
      setSyncRoomCode(null);
    }
  };

  const renderedTab: TabId = ACTIVE_TABS.has(activeTab) ? activeTab : 'dashboard';

  return (
    <Layout activeTab={renderedTab} onTabChange={handleTabChange}>
      {isPrivacyRoute ? (
        <PrivacyPolicy onBackHome={goHomeFromPrivacy} />
      ) : (
        <ErrorBoundary resetKey={renderedTab}>
          {renderedTab === 'dashboard' && <Dashboard onNavigate={handleTabChange} />}
          {renderedTab !== 'dashboard' && (
            <Suspense fallback={<TabFallback />}>
              {renderedTab === 'resources' && <ResourcesModule />}
              {renderedTab === 'announcements' && <AnnouncementsModule />}
              {renderedTab === 'cge' && <CgeModule />}
              {renderedTab === 'sync' && (
                <SyncModule initialRoomCode={syncRoomCode} onRoomCodeChange={setSyncRoomCode} />
              )}
            </Suspense>
          )}
        </ErrorBoundary>
      )}
    </Layout>
  );
};

export function App() {
  return (
    <ThemeProvider>
      <HubProvider>
        <TimerProvider>
          <Preloader />
          <AppShell />
        </TimerProvider>
      </HubProvider>
    </ThemeProvider>
  );
}

export default App;
