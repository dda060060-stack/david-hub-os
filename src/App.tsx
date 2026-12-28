import React, { useState } from 'react';
import { TabId } from './types';
import { ThemeProvider } from './context/ThemeContext';
import { HubProvider } from './context/HubContext';
import { TimerProvider } from './context/TimerContext';
import { Layout } from './components/Layout';
import { Preloader } from './components/Preloader';
import { Dashboard } from './components/Dashboard';
import { AcademicModule } from './components/AcademicModule';
import { NotebookModule } from './components/NotebookModule';
import { CgeModule } from './components/CgeModule';
import { FocusModule } from './components/FocusModule';

const AppShell: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab}>
      {activeTab === 'dashboard' && <Dashboard onNavigate={setActiveTab} />}
      {activeTab === 'academic' && <AcademicModule />}
      {activeTab === 'notebook' && <NotebookModule />}
      {activeTab === 'cge' && <CgeModule />}
      {activeTab === 'focus' && <FocusModule />}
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
