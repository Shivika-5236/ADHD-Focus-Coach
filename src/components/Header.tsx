import React, { useState } from 'react';
import { Sparkles, Plus, BarChart3, Map, CheckCircle2, Users, RotateCcw, User as UserIcon } from 'lucide-react';
import { useTaskContext } from '../context/TaskContext';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from './AuthModal';

interface HeaderProps {
  currentTab: 'today' | 'projects' | 'insights' | 'shared';
  setCurrentTab: (tab: 'today' | 'projects' | 'insights' | 'shared') => void;
  onOpenQuickCapture: () => void;
}

export const Header: React.FC<HeaderProps> = ({ currentTab, setCurrentTab, onOpenQuickCapture }) => {
  const { isSharedSessionActive, resetToDefaults } = useTaskContext();
  const { user, isAuthenticated } = useAuth();
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  return (
    <>
      <header className="app-header glass-panel" style={{ marginBottom: '24px', padding: '14px 20px', background: 'var(--bg-sidebar)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          {/* Brand */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'var(--accent-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-on-primary)',
                boxShadow: 'var(--shadow-subtle)',
              }}
            >
              <Sparkles size={22} />
            </div>
            <div>
              <h1 style={{ fontSize: '1.2rem', fontWeight: 600, letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: '8px' }}>
                ADHD Focus Coach
              </h1>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Low cognitive friction · One thing at a time</p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--bg-surface)', padding: '4px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
            <button
              id="nav-tab-today"
              className={`btn btn-ghost ${currentTab === 'today' ? 'tab-active' : ''}`}
              onClick={() => setCurrentTab('today')}
              style={{
                padding: '6px 14px',
                fontSize: '0.85rem',
                background: currentTab === 'today' ? 'var(--bg-surface-elevated)' : 'transparent',
                color: currentTab === 'today' ? 'var(--text-primary)' : 'var(--text-secondary)',
                border: currentTab === 'today' ? '1px solid var(--border-subtle)' : '1px solid transparent',
                boxShadow: currentTab === 'today' ? 'var(--shadow-subtle)' : 'none',
              }}
            >
              <CheckCircle2 size={16} color={currentTab === 'today' ? 'var(--accent-primary)' : 'currentColor'} /> Today's Focus
            </button>
            <button
              id="nav-tab-projects"
              className={`btn btn-ghost ${currentTab === 'projects' ? 'tab-active' : ''}`}
              onClick={() => setCurrentTab('projects')}
              style={{
                padding: '6px 14px',
                fontSize: '0.85rem',
                background: currentTab === 'projects' ? 'var(--bg-surface-elevated)' : 'transparent',
                color: currentTab === 'projects' ? 'var(--text-primary)' : 'var(--text-secondary)',
                border: currentTab === 'projects' ? '1px solid var(--border-subtle)' : '1px solid transparent',
                boxShadow: currentTab === 'projects' ? 'var(--shadow-subtle)' : 'none',
              }}
            >
              <Map size={16} color={currentTab === 'projects' ? 'var(--accent-primary)' : 'currentColor'} /> Project Map
            </button>
            <button
              id="nav-tab-insights"
              className={`btn btn-ghost ${currentTab === 'insights' ? 'tab-active' : ''}`}
              onClick={() => setCurrentTab('insights')}
              style={{
                padding: '6px 14px',
                fontSize: '0.85rem',
                background: currentTab === 'insights' ? 'var(--bg-surface-elevated)' : 'transparent',
                color: currentTab === 'insights' ? 'var(--text-primary)' : 'var(--text-secondary)',
                border: currentTab === 'insights' ? '1px solid var(--border-subtle)' : '1px solid transparent',
                boxShadow: currentTab === 'insights' ? 'var(--shadow-subtle)' : 'none',
              }}
            >
              <BarChart3 size={16} color={currentTab === 'insights' ? 'var(--accent-primary)' : 'currentColor'} /> Work Insights
            </button>
            <button
              id="nav-tab-shared"
              className={`btn btn-ghost ${currentTab === 'shared' ? 'tab-active' : ''}`}
              onClick={() => setCurrentTab('shared')}
              style={{
                padding: '6px 14px',
                fontSize: '0.85rem',
                background: currentTab === 'shared' ? 'var(--bg-surface-elevated)' : 'transparent',
                color: currentTab === 'shared' ? 'var(--text-primary)' : 'var(--text-secondary)',
                border: currentTab === 'shared' ? '1px solid var(--border-subtle)' : '1px solid transparent',
                boxShadow: currentTab === 'shared' ? 'var(--shadow-subtle)' : 'none',
                position: 'relative',
              }}
            >
              <Users size={16} color={currentTab === 'shared' ? 'var(--accent-primary)' : 'currentColor'} /> Shared Focus
              {isSharedSessionActive && (
                <span
                  style={{
                    width: '7px',
                    height: '7px',
                    borderRadius: '50%',
                    background: 'var(--status-success)',
                    position: 'absolute',
                    top: '6px',
                    right: '6px',
                  }}
                />
              )}
            </button>
          </nav>

          {/* Action Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {/* User Account / Auth Modal Trigger */}
            <button
              id="auth-modal-btn"
              className="btn btn-secondary"
              onClick={() => setIsAuthModalOpen(true)}
              style={{
                padding: '8px 12px',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                borderColor: isAuthenticated ? 'var(--success-border)' : undefined,
                background: isAuthenticated ? 'var(--success-tint)' : undefined,
              }}
            >
              <UserIcon size={15} color={isAuthenticated ? 'var(--status-success)' : 'var(--text-secondary)'} />
              <span>{isAuthenticated && user ? user.name.split(' ')[0] : 'Account'}</span>
            </button>

            {/* Quick Capture Trigger */}
            <button
              id="header-quick-capture-btn"
              className="btn btn-primary"
              onClick={onOpenQuickCapture}
              style={{ padding: '8px 14px', fontSize: '0.85rem' }}
            >
              <Plus size={16} /> Quick Capture
            </button>

            {/* Reset Demo Data Button */}
            <button
              id="reset-demo-data-btn"
              className="btn btn-ghost"
              onClick={() => {
                if (window.confirm('Reset all tasks and data to default sample state?')) {
                  resetToDefaults();
                }
              }}
              title="Reset Data"
              style={{ padding: '8px', color: 'var(--text-muted)' }}
            >
              <RotateCcw size={16} />
            </button>
          </div>
        </div>
      </header>

      <AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} />
    </>
  );
};
