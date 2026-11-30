import React, { useState, useEffect } from 'react';
import {
  Check,
  User as UserIcon,
  LogOut,
  LogIn,
  Palette,
  Keyboard,
  Puzzle,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from './AuthModal';
import { applyTheme, getStoredTheme, resolveTheme, THEME_CHANGE_EVENT, type ThemePreference } from '../utils/theme';

type SettingsTab = 'profile' | 'appearance' | 'keybindings' | 'extensions';

export const SettingsPage: React.FC = () => {
  const { user, isAuthenticated, updateUserPreferences, logout } = useAuth();

  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Theme State
  const [localTheme, setLocalTheme] = useState<ThemePreference>(() => user?.preferences?.theme ?? getStoredTheme());

  useEffect(() => {
    const syncTheme = () => {
      setLocalTheme(getStoredTheme());
    };
    window.addEventListener(THEME_CHANGE_EVENT, syncTheme);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, syncTheme);
  }, []);

  const theme: ThemePreference = localTheme;

  const handleThemeChange = (nextTheme: ThemePreference) => {
    setLocalTheme(nextTheme);
    applyTheme(nextTheme);
    if (isAuthenticated) {
      void updateUserPreferences({ theme: nextTheme });
    }
  };

  // Keybindings State
  const shortcuts = [
    { action: 'Start Focus', key: '⌘ 1' },
    { action: 'Pause / Resume', key: '⌘ 2' },
    { action: 'Complete Task', key: '⌘ 3' },
    { action: "I'm Stuck", key: '⌘ 4' },
    { action: 'Quick Capture', key: '⌘ K' },
    { action: 'AI Focus Coach', key: '⌘ /' },
  ];

  // Extensions State
  const [aiHelperEnabled, setAiHelperEnabled] = useState<boolean>(true);
  const [visualizerEnabled, setVisualizerEnabled] = useState<boolean>(true);

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: 'profile', label: 'Profile' },
    { id: 'appearance', label: 'Appearance' },
    { id: 'keybindings', label: 'Keybindings' },
    { id: 'extensions', label: 'Extensions' },
  ];

  const resolvedTheme = resolveTheme(theme);

  const cardStyle: React.CSSProperties = {
    background: 'var(--bg-surface)',
    border: '1px solid var(--border-subtle)',
    borderRadius: '12px',
    padding: '22px 24px',
    boxShadow: 'var(--shadow-subtle)',
  };

  return (
    <div id="settings-page" className="page-shell animate-fade-in">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 id="settings-heading" className="page-title">
            Settings
          </h1>
          <p id="settings-subtitle" className="page-subtitle">
            Customize your experience.
          </p>
        </div>
      </div>

      {/* Horizontal Tabs Navigation */}
      <div id="settings-tab-bar" className="tabs-bar">
        {tabs.map(tab => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`settings-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`tab-btn ${isSelected ? 'active' : ''}`}
            >
              {tab.label}
              {isSelected && <span id={`tab-indicator-${tab.id}`} />}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROFILE */}
      {activeTab === 'profile' && (
        <div id="profile-settings-panel" className="animate-fade-in" style={{ maxWidth: '640px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={cardStyle}>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <UserIcon size={18} color="var(--accent-primary)" /> Profile
            </h3>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap', paddingBottom: '18px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '50%',
                    background: 'var(--primary-tint)',
                    border: '1px solid var(--primary-border)',
                    color: 'var(--accent-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.15rem',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {(user?.name?.charAt(0) || 'G').toUpperCase()}
                </div>
                <div>
                  <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {user?.name || 'Guest'}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    {user?.email || 'Using FocusCoach locally on this device'}
                  </div>
                </div>
              </div>

              <span className={`badge ${isAuthenticated ? 'badge-completed' : 'badge-captured'}`}>
                {isAuthenticated ? 'Signed In' : 'Guest Mode'}
              </span>
            </div>

            <div style={{ paddingTop: '18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                {isAuthenticated
                  ? 'Your preferences and focus sessions are linked to your account.'
                  : 'Sign in or create an account to sync your focus profile.'}
              </div>
              {isAuthenticated ? (
                <button
                  id="profile-sign-out-btn"
                  type="button"
                  className="btn btn-secondary"
                  onClick={logout}
                  style={{ fontSize: '0.84rem', padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <LogOut size={14} /> Sign Out
                </button>
              ) : (
                <button
                  id="profile-sign-in-btn"
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setIsAuthModalOpen(true)}
                  style={{ fontSize: '0.84rem', padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <LogIn size={14} /> Sign In / Sign Up
                </button>
              )}
            </div>
          </div>

          <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
        </div>
      )}

      {/* TAB 2: APPEARANCE */}
      {activeTab === 'appearance' && (
        <div className="animate-fade-in" style={{ maxWidth: '640px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '12px', flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Palette size={18} color="var(--accent-primary)" /> Theme & Dark Mode
              </h3>
              <span
                id="active-theme-badge"
                className="badge badge-ready"
              >
                Active: {resolvedTheme === 'dark' ? 'Dark' : 'Light'}
                {theme === 'System' ? ' (System)' : ''}
              </span>
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '20px' }}>
              Switch between warm grounded Light mode, low-stimulation Dark mode, or follow your operating system automatically.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
              {(
                [
                  { value: 'Light', icon: <Sun size={18} />, desc: 'Warm & grounded' },
                  { value: 'Dark', icon: <Moon size={18} />, desc: 'Low-stimulation deep' },
                  { value: 'System', icon: <Monitor size={18} />, desc: 'Match OS' },
                ] as const
              ).map(option => {
                const isActive = theme === option.value;
                return (
                  <button
                    key={option.value}
                    id={`appearance-theme-${option.value.toLowerCase()}`}
                    type="button"
                    onClick={() => handleThemeChange(option.value)}
                    style={{
                      padding: '16px 12px',
                      borderRadius: '10px',
                      border: isActive ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      background: isActive ? 'var(--primary-tint)' : 'var(--bg-surface-elevated)',
                      color: isActive ? 'var(--accent-primary)' : 'var(--text-primary)',
                      fontWeight: 600,
                      fontSize: '0.9rem',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {option.icon}
                      <span>{option.value}</span>
                      {isActive && <Check size={15} />}
                    </div>
                    <span style={{ fontSize: '0.74rem', fontWeight: 500, color: 'var(--text-secondary)' }}>
                      {option.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: KEYBINDINGS */}
      {activeTab === 'keybindings' && (
        <div className="animate-fade-in" style={{ maxWidth: '680px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Keyboard size={18} color="var(--accent-primary)" /> Global Hotkeys
              </h3>
              <span className="badge badge-completed">
                Active & Listening
              </span>
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '20px' }}>
              Control your focus flow directly from anywhere without leaving the keyboard. Works globally with ⌘ on macOS and Ctrl on Windows/Linux.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {shortcuts.map((s, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                  <span style={{ fontSize: '0.92rem', fontWeight: 500, color: 'var(--text-primary)' }}>{s.action}</span>
                  <span style={{ background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '4px 10px', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                    {s.key}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EXTENSIONS */}
      {activeTab === 'extensions' && (
        <div className="animate-fade-in" style={{ maxWidth: '680px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={cardStyle}>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Puzzle size={18} color="var(--accent-primary)" /> Installed Focus Modules
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border-subtle)' }}>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.92rem' }}>AI Task Breakdown Assistant</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Generates small 2-minute micro-actions when stuck.</div>
                </div>
                <button
                  onClick={() => setAiHelperEnabled(!aiHelperEnabled)}
                  style={{
                    background: aiHelperEnabled ? 'var(--success-tint)' : 'var(--bg-surface-elevated)',
                    color: aiHelperEnabled ? 'var(--status-success)' : 'var(--text-secondary)',
                    border: '1px solid',
                    borderColor: aiHelperEnabled ? 'var(--success-border)' : 'var(--border-subtle)',
                    padding: '4px 12px',
                    borderRadius: '6px',
                    fontWeight: 600,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  {aiHelperEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 0' }}>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.92rem' }}>Project Visualizer</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Interactive milestone dependency graph mapping.</div>
                </div>
                <button
                  onClick={() => setVisualizerEnabled(!visualizerEnabled)}
                  style={{
                    background: visualizerEnabled ? 'var(--success-tint)' : 'var(--bg-surface-elevated)',
                    color: visualizerEnabled ? 'var(--status-success)' : 'var(--text-secondary)',
                    border: '1px solid',
                    borderColor: visualizerEnabled ? 'var(--success-border)' : 'var(--border-subtle)',
                    padding: '4px 12px',
                    borderRadius: '6px',
                    fontWeight: 600,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  {visualizerEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default SettingsPage;
