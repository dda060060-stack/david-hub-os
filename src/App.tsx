import React, { Suspense, lazy, useState } from 'react';
import { TabId } from './types';
import { ThemeProvider } from './context/ThemeContext';
import { HubProvider } from './context/HubContext';
import { TimerProvider } from './context/TimerContext';
import { Layout } from './components/Layout';
import { Preloader } from './components/Preloader';
import { Dashboard } from './components/Dashboard';

const AcademicModule = lazy(() =>
  import('./components/AcademicModule').then((m) => ({ default: m.AcademicModule }))
);
const ResourcesModule = lazy(() =>
  import('./components/ResourcesModule').then((m) => ({ default: m.ResourcesModule }))
);
const AnnouncementsModule = lazy(() =>
  import('./components/AnnouncementsModule').then((m) => ({ default: m.AnnouncementsModule }))
);
const NotebookModule = lazy(() =>
  import('./components/NotebookModule').then((m) => ({ default: m.NotebookModule }))
);
const CgeModule = lazy(() =>
  import('./components/CgeModule').then((m) => ({ default: m.CgeModule }))
);
const SyncModule = lazy(() =>
  import('./components/SyncModule').then((m) => ({ default: m.SyncModule }))
);
const FocusModule = lazy(() =>
  import('./components/FocusModule').then((m) => ({ default: m.FocusModule }))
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
  const initialSyncCode =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('sync')?.trim().toUpperCase() || null
      : null;

  const [activeTab, setActiveTab] = useState<TabId>(() =>
    initialSyncCode ? 'sync' : 'dashboard'
  );
  const [syncRoomCode, setSyncRoomCode] = useState<string | null>(initialSyncCode);

  const handleTabChange = (tab: TabId) => {
    setActiveTab(tab);
    if (tab !== 'sync' && typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('sync')) {
        url.searchParams.delete('sync');
        window.history.replaceState({}, '', url.toString());
      }
      setSyncRoomCode(null);
    }
  };

  return (
    <Layout activeTab={activeTab} onTabChange={handleTabChange}>
      {activeTab === 'dashboard' && <Dashboard onNavigate={handleTabChange} />}
      {activeTab !== 'dashboard' && (
        <Suspense fallback={<TabFallback />}>
          {activeTab === 'academic' && <AcademicModule />}
          {activeTab === 'resources' && <ResourcesModule />}
          {activeTab === 'announcements' && <AnnouncementsModule />}
          {activeTab === 'notebook' && <NotebookModule />}
          {activeTab === 'cge' && <CgeModule />}
          {activeTab === 'sync' && (
            <SyncModule initialRoomCode={syncRoomCode} onRoomCodeChange={setSyncRoomCode} />
          )}
          {activeTab === 'focus' && <FocusModule />}
        </Suspense>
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
