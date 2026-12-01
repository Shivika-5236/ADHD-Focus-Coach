import React, { useState, useEffect } from 'react';
import { AuthProvider } from './context/AuthContext';
import { TaskProvider, useTaskContext } from './context/TaskContext';
import { Sidebar, type NavTab } from './components/Sidebar';
import { TodayDashboard } from './components/TodayDashboard';
import { BrainDumpView } from './components/BrainDumpView';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { TaskDetailDrawer } from './components/TaskDetailDrawer';
import { ProjectMap } from './components/ProjectMap';
import { WorkInsights } from './components/WorkInsights';
import { SharedFocusModal } from './components/SharedFocusModal';
import { SharedRoomMediaOverlay } from './components/SharedRoomMediaOverlay';
import { FocusSessionDashboard } from './components/FocusSessionDashboard';
import { SettingsPage } from './components/SettingsPage';
import { FocusCoachChat } from './components/FocusCoachChat';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { api } from './services/api';
import { Bot, WifiOff, X } from 'lucide-react';

const MainLayout: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<NavTab>('focus');
  const [isQuickCaptureOpen, setIsQuickCaptureOpen] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isDbOffline, setIsDbOffline] = useState(false);
  const [isOfflineBannerDismissed, setIsOfflineBannerDismissed] = useState(false);
  const { selectedDrawerTaskId, openTaskDrawer } = useTaskContext();

  useEffect(() => {
    let active = true;
    api
      .health()
      .then(res => {
        if (active && res?.database !== 'connected') {
          setIsDbOffline(true);
        }
      })
      .catch(() => {
        if (active) setIsDbOffline(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const { hud } = useGlobalShortcuts({
    onOpenQuickCapture: () => setIsQuickCaptureOpen(prev => !prev),
    onToggleChat: () => setIsChatOpen(prev => !prev),
    onSwitchTab: tab => setCurrentTab(tab as NavTab),
  });

  return (
    <div className="layout-wrapper relative">
      {/* Global Keyboard Shortcut Feedback HUD */}
      {hud && (
        <div className="global-shortcut-hud" role="status">
          <span className="global-shortcut-hud-icon">{hud.icon}</span>
          <div className="global-shortcut-hud-text">
            <strong>{hud.label}</strong>
            {hud.sub && <span>{hud.sub}</span>}
          </div>
        </div>
      )}

      {/* Sidebar with Navigation and Account State */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        onOpenQuickCapture={() => setIsQuickCaptureOpen(true)}
      />

      {/* Main Content Area */}
      <main className="main-content-container">
        {isDbOffline && !isOfflineBannerDismissed && (
          <div
            role="status"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '10px 14px',
              marginBottom: '16px',
              borderRadius: '12px',
              background: 'var(--warning-tint)',
              border: '1px solid var(--warning-border)',
              color: 'var(--status-warning)',
              fontSize: '0.82rem',
              fontWeight: 500,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <WifiOff size={14} />
              Cloud database is currently offline — your tasks and sessions are safely saved locally on this device.
            </span>
            <button
              type="button"
              onClick={() => setIsOfflineBannerDismissed(true)}
              aria-label="Dismiss offline notice"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--status-warning)',
                cursor: 'pointer',
                display: 'inline-flex',
                padding: '2px',
              }}
            >
              <X size={14} />
            </button>
          </div>
        )}
        {currentTab === 'today' && (
          <TodayDashboard
            onOpenTaskDetail={id => openTaskDrawer(id)}
            onOpenQuickCapture={() => setIsQuickCaptureOpen(true)}
            onStartFocus={() => setCurrentTab('focus')}
          />
        )}

        {currentTab === 'brain-dump' && (
          <BrainDumpView onOpenTaskDetail={id => openTaskDrawer(id)} />
        )}

        {currentTab === 'projects' && (
          <ProjectMap onOpenTaskDetail={id => openTaskDrawer(id)} />
        )}

        {currentTab === 'focus' && (
          <FocusSessionDashboard />
        )}

        {currentTab === 'insights' && (
          <WorkInsights onStartFocus={() => setCurrentTab('focus')} />
        )}

        {currentTab === 'shared' && (
          <SharedFocusModal />
        )}

        {currentTab === 'settings' && (
          <SettingsPage />
        )}
      </main>

      {/* Quick Task Capture Modal */}
      <QuickCaptureModal
        isOpen={isQuickCaptureOpen}
        onClose={() => setIsQuickCaptureOpen(false)}
        onTaskCreated={id => openTaskDrawer(id)}
      />

      {/* Task Inspection & Step Drawer */}
      <TaskDetailDrawer
        taskId={selectedDrawerTaskId}
        onClose={() => openTaskDrawer(null)}
        onStartFocus={() => setCurrentTab('focus')}
      />

      {/* AI Chatbot Floating Button & Panel */}
      {!isChatOpen && (
        <button
          onClick={() => setIsChatOpen(true)}
          className="floating-coach-btn"
          aria-label="Open Focus Coach"
          title="AI Focus Coach"
        >
          <Bot size={22} />
        </button>
      )}
      <FocusCoachChat isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} />

      {/* Persistent Shared Room Audio & Focus Timer Floating PIP */}
      <SharedRoomMediaOverlay currentTab={currentTab} />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <TaskProvider>
        <MainLayout />
      </TaskProvider>
    </AuthProvider>
  );
};

export default App;
