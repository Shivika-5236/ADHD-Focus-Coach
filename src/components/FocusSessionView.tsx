import React from 'react';
import { Play, Pause, AlertCircle, CheckCircle2, ArrowRight, Minimize2, Sparkles } from 'lucide-react';
import { useTaskContext } from '../context/TaskContext';
import { StuckRecoveryModal } from './StuckRecoveryModal';
import { TransitionModal } from './TransitionModal';

export const FocusSessionView: React.FC = () => {
  const {
    activeTask,
    activeSession,
    isFocusModeActive,
    pauseFocusSession,
    resumeFocusSession,
    completeActiveTask,
    endFocusSessionWithoutCompleting,
    triggerStalled,
    triggerTransitionFlow,
    toggleStepCompletion,
  } = useTaskContext();

  if (!isFocusModeActive || !activeTask || !activeSession) return null;

  const isPaused = activeTask.state === 'PAUSED';
  const elapsed = activeSession.elapsedSeconds;
  const plannedSecs = activeSession.plannedSeconds || 1500;
  const remainingSecs = Math.max(0, plannedSecs - elapsed);

  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const progressPercent = Math.min(100, Math.round((elapsed / plannedSecs) * 100));
  const strokeDashoffset = ((100 - progressPercent) / 100) * 534;

  const activeStep = activeTask.steps.find(s => !s.isCompleted);

  return (
    <div
      id="focus-session-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 'var(--z-modal)',
        background: 'var(--bg-canvas)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 'var(--space-6)',
        color: 'var(--text-primary)',
        animation: 'fadeIn 180ms ease-out',
      }}
    >
      {/* Modals inside focus view */}
      <StuckRecoveryModal />
      <TransitionModal />

      {/* Top Header Controls */}
      <header style={{ width: '100%', maxWidth: '850px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span
            id="focus-state-badge"
            className={`badge ${isPaused ? 'badge-paused' : 'badge-focusing'}`}
          >
            {isPaused ? 'Session Paused' : 'Active Focus Block'}
          </span>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Single Task Mode
          </span>
        </div>

        {/* Exit */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            id="minimize-focus-btn"
            className="btn btn-ghost"
            onClick={() => endFocusSessionWithoutCompleting()}
            title="Return to dashboard (session stays ready)"
            style={{ padding: '8px', color: 'var(--text-secondary)' }}
          >
            <Minimize2 size={18} />
          </button>
        </div>
      </header>

      {/* Dominant Center: Single Task & Focus Timer */}
      <main
        style={{
          width: '100%',
          maxWidth: '700px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: '24px',
        }}
      >
        {/* Task Title (Dominant Element) */}
        <div>
          <span style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--accent-priority)', fontWeight: 600 }}>
            Current Focus Task
          </span>
          <h1
            id="focus-active-task-title"
            style={{
              fontSize: '2.2rem',
              fontWeight: 700,
              letterSpacing: '-0.03em',
              marginTop: '6px',
              maxWidth: '650px',
              lineHeight: 1.25,
              color: 'var(--text-primary)',
            }}
          >
            {activeTask.title}
          </h1>
        </div>

        {/* Micro-Step in focus */}
        {activeStep ? (
          <div
            id="focus-current-step-box"
            style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-lg)',
              padding: '14px 20px',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              maxWidth: '520px',
              width: '100%',
            }}
          >
            <div style={{ color: 'var(--accent-priority)' }}>
              <Sparkles size={18} />
            </div>
            <div style={{ textAlign: 'left', flex: 1 }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Current Sub-Step
              </div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-primary)' }}>{activeStep.title}</div>
            </div>
            <button
              id="complete-current-step-btn"
              className="btn btn-secondary"
              onClick={() => toggleStepCompletion(activeTask.id, activeStep.id)}
              style={{ fontSize: '0.78rem', padding: '6px 12px' }}
            >
              Done <CheckCircle2 size={14} color="var(--status-success)" />
            </button>
          </div>
        ) : (
          <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            All planned sub-steps complete! Finish the task or continue deep work.
          </div>
        )}

        {/* Circular Progress Ring & Timer Display */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <div style={{ position: 'relative', width: '216px', height: '216px' }}>
            <svg width="216" height="216" viewBox="0 0 200 200" style={{ transform: 'rotate(-90deg)' }}>
              <circle
                cx="100"
                cy="100"
                r="85"
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="12"
              />
              <circle
                cx="100"
                cy="100"
                r="85"
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray="534"
                strokeDashoffset={strokeDashoffset}
                style={{ transition: 'stroke-dashoffset 0.5s ease' }}
              />
            </svg>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <div
                id="focus-timer-display"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '2.75rem',
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  letterSpacing: '-0.03em',
                  color: 'var(--text-primary)',
                  lineHeight: 1,
                }}
              >
                {formatTime(remainingSecs)}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '6px' }}>
                {progressPercent}% complete
              </div>
            </div>
          </div>

          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Elapsed: {formatTime(elapsed)} · Planned: {activeTask.plannedMinutes}m
          </div>
        </div>

        {/* Primary Controls — Pause/Resume is the only --accent-primary filled button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', justifyContent: 'center' }}>
          {isPaused ? (
            <button
              id="resume-focus-session-btn"
              className="btn btn-primary"
              onClick={resumeFocusSession}
              style={{ padding: '14px 28px', fontSize: '1.05rem', minWidth: '170px' }}
            >
              <Play size={20} /> Resume Focus
            </button>
          ) : (
            <button
              id="pause-focus-session-btn"
              className="btn btn-primary"
              onClick={pauseFocusSession}
              style={{ padding: '14px 28px', fontSize: '1.05rem', minWidth: '170px' }}
            >
              <Pause size={20} /> Pause Session
            </button>
          )}

          {/* US-006: "I'm Stuck" Button */}
          <button
            id="im-stuck-btn"
            className="btn btn-outline-amber"
            onClick={() => triggerStalled()}
            style={{ padding: '14px 24px', fontSize: '0.98rem' }}
          >
            <AlertCircle size={18} /> I'm Stuck
          </button>

          {/* Task Completion Button */}
          <button
            id="complete-task-btn"
            className="btn btn-secondary"
            onClick={completeActiveTask}
            style={{
              padding: '14px 26px',
              fontSize: '0.98rem',
            }}
          >
            <CheckCircle2 size={18} color="var(--status-success)" /> Complete Task
          </button>
        </div>
      </main>

      {/* Bottom Footer Controls */}
      <footer style={{ width: '100%', maxWidth: '850px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
        <div>
          FocusCoach · Distraction-Free Flow
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button
            id="transition-flow-btn"
            className="btn btn-ghost"
            onClick={() => triggerTransitionFlow()}
            style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}
          >
            Finish Block / Transition <ArrowRight size={14} />
          </button>
          <button
            id="exit-focus-session-btn"
            className="btn btn-ghost"
            onClick={() => endFocusSessionWithoutCompleting()}
            style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}
          >
            End Session
          </button>
        </div>
      </footer>
    </div>
  );
};
