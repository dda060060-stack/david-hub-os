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
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab}>
      {activeTab === 'dashboard' && <Dashboard onNavigate={setActiveTab} />}
      {activeTab !== 'dashboard' && (
        <Suspense fallback={<TabFallback />}>
          {activeTab === 'academic' && <AcademicModule />}
          {activeTab === 'resources' && <ResourcesModule />}
          {activeTab === 'announcements' && <AnnouncementsModule />}
          {activeTab === 'notebook' && <NotebookModule />}
          {activeTab === 'cge' && <CgeModule />}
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
