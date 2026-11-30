import React, { useState } from 'react';
import { Pause, Square, CheckCircle2, Circle, Clock, ListTodo, Play, Target, Plus, Trash2, RotateCcw, Calendar, X, Folder } from 'lucide-react';
import { useTaskContext } from '../context/TaskContext';
import { AddFocusSessionModal } from './AddFocusSessionModal';
import { StuckRecoveryModal } from './StuckRecoveryModal';

export const FocusSessionDashboard: React.FC = () => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleTitle, setScheduleTitle] = useState('');
  const [scheduleDate, setScheduleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scheduleTime, setScheduleTime] = useState('09:00');
  const [scheduleDuration, setScheduleDuration] = useState(25);
  const [scheduleNotes, setScheduleNotes] = useState('');
  const [sessionFilter, setSessionFilter] = useState<'all' | 'project' | 'regular' | 'scheduled'>('all');
  const [newStepText, setNewStepText] = useState('');

  const {
    tasks,
    projects,
    activeTask,
    activeSession,
    sessionHistory,
    createTask,
    startFocusSession,
    pauseFocusSession,
    resumeFocusSession,
    completeTransition,
    endFocusSessionWithoutCompleting,
    deleteSessionHistoryItem,
    triggerStalled,
    requestNextStepHelp,
    toggleStepCompletion,
    addCustomStep,
    deleteCustomStep,
    createFocusSession,
  } = useTaskContext();

  const handleStartAnotherSession = () => {
    completeTransition(); // Safely clear active state without reverting task
    setIsAddModalOpen(true);
  };

  const handleAddStepInline = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeTask || !newStepText.trim()) return;
    addCustomStep(activeTask.id, newStepText.trim());
    setNewStepText('');
  };

  const handleFocusAgain = (title: string, durationMinutes: number) => {
    createFocusSession(title, durationMinutes || 25);
  };

  const formatSessionTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      const now = new Date();
      const isToday = d.toDateString() === now.toDateString();
      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return isToday ? `Today at ${timeStr}` : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${timeStr}`;
    } catch {
      return 'Recently';
    }
  };

  const handleScheduleSessionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTitle.trim()) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    const isToday = scheduleDate === todayStr;
    const created = await createTask(
      scheduleTitle.trim(),
      scheduleNotes.trim() || undefined,
      isToday,
      undefined,
      {
        plannedMinutes: Math.max(5, Number(scheduleDuration) || 25),
        priority: 'medium',
      }
    );
    try {
      localStorage.setItem(
        `adhd_scheduled_focus_${created.id}`,
        JSON.stringify({ date: scheduleDate, time: scheduleTime })
      );
    } catch {
      // Ignore storage errors
    }
    setScheduleTitle('');
    setScheduleNotes('');
    setScheduleDuration(25);
    setIsScheduleModalOpen(false);
  };

  const getScheduledInfo = (taskId: string): { date: string; time: string } | null => {
    try {
      const raw = localStorage.getItem(`adhd_scheduled_focus_${taskId}`);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const completedTaskIds = new Set(sessionHistory.filter(s => s.completed).map(s => s.taskId));
  const baseExistingSessions = tasks.filter(
    t => t.state !== 'COMPLETED' && !completedTaskIds.has(t.id)
  );
  const existingSessions = baseExistingSessions.filter(t => {
    const isScheduled = Boolean(getScheduledInfo(t.id));
    if (sessionFilter === 'project') return Boolean(t.projectId);
    if (sessionFilter === 'scheduled') return !t.projectId && isScheduled;
    if (sessionFilter === 'regular') return !t.projectId && !isScheduled;
    return true;
  });

  const renderScheduleModal = () => {
    if (!isScheduleModalOpen) return null;
    return (
      <div
        className="modal-overlay"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 1200,
          background: 'rgba(10, 14, 23, 0.72)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 'var(--space-4)',
        }}
        onClick={() => setIsScheduleModalOpen(false)}
      >
        <div
          className="card"
          onClick={e => e.stopPropagation()}
          style={{
            width: '100%',
            maxWidth: '460px',
            padding: 'var(--space-6)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--space-4)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Calendar size={18} color="var(--accent-primary)" />
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600, margin: 0, color: 'var(--text-primary)' }}>
                Schedule Focus Session
              </h3>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setIsScheduleModalOpen(false)}
              aria-label="Close schedule modal"
            >
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleScheduleSessionSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Session Name
              </label>
              <input
                type="text"
                className="input-text"
                placeholder="e.g. Deep work on literature review"
                value={scheduleTitle}
                onChange={e => setScheduleTitle(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                  Date
                </label>
                <input
                  type="date"
                  className="input-text"
                  value={scheduleDate}
                  onChange={e => setScheduleDate(e.target.value)}
                  style={{ height: '40px', boxSizing: 'border-box', padding: '0 8px' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                  Time
                </label>
                <input
                  type="time"
                  className="input-text"
                  value={scheduleTime}
                  onChange={e => setScheduleTime(e.target.value)}
                  style={{ height: '40px', boxSizing: 'border-box', padding: '0 8px' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                  Duration (min)
                </label>
                <input
                  type="number"
                  min={5}
                  max={240}
                  className="input-text"
                  value={scheduleDuration}
                  onChange={e => setScheduleDuration(Number(e.target.value))}
                  style={{ height: '40px', boxSizing: 'border-box', padding: '0 8px' }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Notes (optional)
              </label>
              <textarea
                className="input-text"
                rows={2}
                placeholder="What do you want to accomplish?"
                value={scheduleNotes}
                onChange={e => setScheduleNotes(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setIsScheduleModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!scheduleTitle.trim()}>
                <Calendar size={14} /> Save Schedule
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // Existing Sessions Component
  const renderExistingSessions = () => (
    <div className="white-card" style={{ padding: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Target size={18} color="var(--accent-primary)" />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
            Existing Sessions
          </h3>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            {existingSessions.length} {existingSessions.length === 1 ? 'session' : 'sessions'}
          </span>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="btn btn-secondary btn-sm"
            style={{
              padding: '4px 10px',
              fontSize: '0.78rem',
              borderRadius: '6px',
            }}
            title="Create a new focus session"
          >
            <Plus size={13} /> New
          </button>
        </div>
      </div>

      {/* Toggle: All / Project / Regular / Scheduled */}
      <div
        style={{
          display: 'inline-flex',
          gap: '4px',
          padding: '4px',
          borderRadius: '8px',
          background: 'var(--bg-surface-elevated)',
          border: '1px solid var(--border-subtle)',
          marginBottom: '14px',
          flexWrap: 'wrap',
        }}
      >
        {(
          [
            { key: 'all', label: 'All' },
            { key: 'project', label: 'Project' },
            { key: 'regular', label: 'Regular' },
            { key: 'scheduled', label: 'Scheduled' },
          ] as const
        ).map(opt => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setSessionFilter(opt.key)}
            style={{
              padding: '5px 12px',
              fontSize: '0.76rem',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: sessionFilter === opt.key ? 'var(--color-primary)' : 'transparent',
              color: sessionFilter === opt.key ? '#ffffff' : 'var(--text-secondary)',
              transition: 'all 0.15s ease',
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {existingSessions.length === 0 ? (
        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-surface-elevated)', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
          <p style={{ fontSize: '0.88rem', margin: 0 }}>
            {sessionFilter === 'project'
              ? 'No project focus sessions pending.'
              : sessionFilter === 'scheduled'
                ? 'No scheduled focus sessions. Click "Schedule Focus Session" to add one.'
                : sessionFilter === 'regular'
                  ? 'No regular focus sessions pending.'
                  : 'No existing sessions. Click "+ New" to create a focus session.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '360px', overflowY: 'auto' }}>
          {existingSessions.map(task => {
            const isCurrentActive = activeTask?.id === task.id && (task.state === 'FOCUSING' || task.state === 'PAUSED');
            const completedSteps = task.steps.filter(s => s.isCompleted).length;
            const project = task.projectId ? projects.find(p => p.id === task.projectId) : null;
            const sched = getScheduledInfo(task.id);
            return (
              <div
                key={task.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  background: 'var(--bg-surface-elevated)',
                  border: isCurrentActive ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                  borderRadius: '10px',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{
                      fontWeight: 600,
                      color: 'var(--text-primary)',
                      fontSize: '0.9rem',
                      textOverflow: 'ellipsis',
                      overflow: 'hidden',
                      whiteSpace: 'nowrap'
                    }}>
                      {task.title}
                    </span>
                    {project && (
                      <span className="badge badge-ready" style={{ fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                        <Folder size={10} /> {project.name}
                      </span>
                    )}
                    {isCurrentActive && (
                      <span className={`badge ${task.state === 'PAUSED' ? 'badge-paused' : 'badge-focusing'}`} style={{ flexShrink: 0 }}>
                        {task.state === 'PAUSED' ? 'Paused' : 'Active'}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '3px', fontSize: '0.78rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                    <span>{task.plannedMinutes || 25} min</span>
                    {task.steps.length > 0 && (
                      <span>• {completedSteps}/{task.steps.length} steps</span>
                    )}
                    {task.priority && (
                      <span style={{ textTransform: 'capitalize' }}>• {task.priority}</span>
                    )}
                    {sched && (
                      <span>• {sched.date} {sched.time}</span>
                    )}
                  </div>
                </div>

                <div style={{ marginLeft: '10px', flexShrink: 0 }}>
                  {isCurrentActive ? (
                    <span style={{ fontSize: '0.78rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
                      Focusing
                    </span>
                  ) : (
                    <button
                      onClick={() => startFocusSession(task.id, task.plannedMinutes)}
                      className="btn btn-list-action btn-sm"
                      style={{
                        padding: '5px 11px',
                        fontSize: '0.78rem',
                        borderRadius: '6px',
                      }}
                      title="Start focusing on this session"
                    >
                      <Play size={12} fill="currentColor" /> Start
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  // Recent Sessions Component to reuse in active and idle screens
  const renderRecentSessions = () => (
    <div className="white-card" style={{ padding: '24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Clock size={18} color="var(--accent-primary)" />
          <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
            Ended & Completed Sessions
          </h3>
        </div>
        <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
          {sessionHistory.length} {sessionHistory.length === 1 ? 'session' : 'sessions'}
        </span>
      </div>

      {sessionHistory.length === 0 ? (
        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-surface-elevated)', borderRadius: '12px', border: '1px solid var(--border-subtle)' }}>
          <p style={{ fontSize: '0.88rem', margin: 0 }}>No ended sessions yet. Completed or ended focus blocks will appear here automatically.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '360px', overflowY: 'auto' }}>
          {sessionHistory.map(session => (
            <div
              key={session.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: '10px',
                transition: 'all 0.15s ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: 0 }}>
                <div style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: session.completed ? 'var(--success-tint)' : 'var(--bg-surface)',
                  color: session.completed ? 'var(--status-success)' : 'var(--text-secondary)',
                  border: session.completed ? '1px solid var(--success-border)' : '1px solid var(--border-subtle)',
                  flexShrink: 0
                }}>
                  {session.completed ? <CheckCircle2 size={16} /> : <Clock size={16} />}
                </div>

                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9rem', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                      {session.taskTitle}
                    </span>
                    <span className={`badge ${session.completed ? 'badge-completed' : 'badge-captured'}`}>
                      {session.completed ? 'Completed' : 'Ended'}
                    </span>
                  </div>
                  
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '3px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    <span>{session.durationMinutes}m spent ({session.plannedMinutes}m planned)</span>
                    {session.totalStepsCount > 0 && (
                      <span>• {session.completedStepsCount}/{session.totalStepsCount} steps done</span>
                    )}
                    <span>• {formatSessionTime(session.endedAt)}</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: '10px', flexShrink: 0 }}>
                <button
                  onClick={() => handleFocusAgain(session.taskTitle, session.plannedMinutes)}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                  title="Start another focus session for this task"
                >
                  <RotateCcw size={12} /> Focus Again
                </button>
                <button
                  onClick={() => deleteSessionHistoryItem(session.id)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    padding: '4px',
                    borderRadius: '6px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  title="Remove from history"
                  onMouseOver={(e) => (e.currentTarget.style.color = 'var(--status-danger)')}
                  onMouseOut={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (activeTask && activeTask.state === 'COMPLETED') {
    return (
      <div className="page-shell animate-fade-in">
        <AddFocusSessionModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} />
        <StuckRecoveryModal />
        {renderScheduleModal()}

        {/* Header */}
        <div className="page-header">
          <div>
            <h1 className="page-title">Focus Session</h1>
            <p className="page-subtitle">Focus on one thing at a time.</p>
          </div>
        </div>

        {/* Row 1: Full-Width Completed Card */}
        <div
          className="card"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 'var(--space-12) var(--space-6)',
            gap: 'var(--space-4)',
            marginBottom: 'var(--space-5)',
          }}
        >
          <CheckCircle2 size={56} color="var(--status-success)" />
          <h2 style={{ fontSize: 'var(--text-xl)', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Session Completed</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-base)', textAlign: 'center', margin: 0 }}>
            Great job focusing on &quot;{activeTask.title}&quot;.
          </p>
          <div className="badge badge-completed" style={{ padding: 'var(--space-2) var(--space-4)', fontSize: 'var(--text-sm)' }}>
            {activeTask.actualMinutes} minutes completed
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap', justifyContent: 'center', marginTop: 'var(--space-2)' }}>
            <button
              className="btn btn-primary"
              onClick={handleStartAnotherSession}
            >
              <Plus size={16} /> Make Focus Session
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => setIsScheduleModalOpen(true)}
            >
              <Calendar size={16} /> Schedule Focus Session
            </button>
          </div>
        </div>

        {/* Row 2: Existing Sessions beside Ended & Completed Sessions */}
        <div className="two-col-grid-balanced">
          <div>
            {renderExistingSessions()}
          </div>
          <div>
            {renderRecentSessions()}
          </div>
        </div>
      </div>
    );
  }

  if (!activeTask || !activeSession || activeTask.state === 'READY_TO_START') {
    return (
      <div className="page-shell animate-fade-in">
        <AddFocusSessionModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} />
        <StuckRecoveryModal />
        {renderScheduleModal()}

        {/* Header */}
        <div className="page-header">
          <div>
            <h1 className="page-title">Focus Session</h1>
            <p className="page-subtitle">Focus on one thing at a time.</p>
          </div>
        </div>

        {/* Row 1: Full-Width Ready to Focus Card */}
        <div
          className="card"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 'var(--space-12) var(--space-6)',
            color: 'var(--text-secondary)',
            gap: 'var(--space-4)',
            marginBottom: 'var(--space-5)',
          }}
        >
          <div style={{ padding: 'var(--space-5)', background: 'var(--primary-tint)', border: '1px solid var(--primary-border)', borderRadius: 'var(--radius-full)' }}>
            <Target size={48} color="var(--accent-primary)" />
          </div>
          <h2 style={{ fontSize: 'var(--text-xl)', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Ready to focus?</h2>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', textAlign: 'center', margin: 0 }}>
            Start a focused work session to concentrate on a single task without distractions, or pick an existing session below.
          </p>
          <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap', justifyContent: 'center', marginTop: 'var(--space-2)' }}>
            <button
              className="btn btn-primary"
              onClick={() => setIsAddModalOpen(true)}
            >
              <Plus size={16} /> Make Focus Session
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => setIsScheduleModalOpen(true)}
            >
              <Calendar size={16} /> Schedule Focus Session
            </button>
          </div>
        </div>

        {/* Row 2: Existing Sessions beside Ended & Completed Sessions */}
        <div className="two-col-grid-balanced">
          <div>
            {renderExistingSessions()}
          </div>
          <div>
            {renderRecentSessions()}
          </div>
        </div>
      </div>
    );
  }

  const isPaused = activeTask.state === 'PAUSED';
  const elapsed = activeSession.elapsedSeconds;
  const plannedSecs = (activeTask.plannedMinutes || 25) * 60;
  const remainingSecs = Math.max(0, plannedSecs - elapsed);

  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const progressPercent = Math.min(100, (elapsed / plannedSecs) * 100);
  const strokeDashoffset = ((100 - progressPercent) / 100) * 534;
  const completedStepsCount = activeTask.steps.filter(s => s.isCompleted).length;

  return (
    <div className="page-shell animate-fade-in">
      <AddFocusSessionModal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} />
      <StuckRecoveryModal />
      {renderScheduleModal()}

      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Focus Session</h1>
          <p className="page-subtitle">Focus on one thing at a time.</p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          <span className={`badge ${isPaused ? 'badge-paused' : 'badge-focusing'}`} style={{ padding: '6px 12px' }}>
            {isPaused ? 'Paused' : 'Focusing'}
          </span>
        </div>
      </div>

      {/* Row 1: Single Major Focus Session Box (Clock + Current Step together) */}
      <div
        className="white-card"
        style={{
          padding: '28px 32px',
          background: 'var(--bg-canvas)',
          marginBottom: 'var(--space-5)',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '32px',
            alignItems: 'start',
          }}
        >
          {/* Left Side: Task Info, Circular Timer & Controls */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
            <div>
              <h2 style={{ fontSize: '1.3rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
                {activeTask.title}
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginBottom: '16px' }}>
                {activeTask.notes || 'No description provided.'}
              </p>
              <div style={{ display: 'flex', gap: '20px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <ListTodo size={16} />
                  <span>Step {completedStepsCount} of {activeTask.steps.length || 1}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Clock size={16} />
                  <span>{activeTask.plannedMinutes} min (planned)</span>
                </div>
              </div>
            </div>

            {/* Circular Timer */}
            <div style={{ display: 'flex', justifyContent: 'center', margin: '8px 0' }}>
              <div style={{ position: 'relative', width: '200px', height: '200px' }}>
                <svg width="200" height="200" viewBox="0 0 200 200" style={{ transform: 'rotate(-90deg)' }}>
                  {/* Background Ring */}
                  <circle
                    cx="100"
                    cy="100"
                    r="85"
                    fill="none"
                    stroke="var(--border-subtle)"
                    strokeWidth="16"
                  />
                  {/* Progress Ring — always uses --accent-primary */}
                  <circle
                    cx="100"
                    cy="100"
                    r="85"
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth="16"
                    strokeLinecap="round"
                    strokeDasharray="534"
                    strokeDashoffset={strokeDashoffset} 
                    style={{ transition: 'stroke-dashoffset 0.5s ease' }}
                  />
                </svg>
                {/* Timer Text — uses --text-primary */}
                <div style={{
                  position: 'absolute',
                  top: '0',
                  left: '0',
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <span style={{ fontSize: '2.5rem', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>
                    {formatTime(remainingSecs)}
                  </span>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                    Focus time
                  </span>
                </div>
              </div>
            </div>

            {/* Controls — Pause/Resume is the single --accent-primary button */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '16px' }}>
              <button 
                onClick={isPaused ? resumeFocusSession : pauseFocusSession}
                className="btn btn-primary"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '12px 24px',
                  borderRadius: '999px',
                  fontWeight: 600,
                  fontSize: '0.95rem',
                }}
              >
                {isPaused ? <Play size={18} fill="currentColor" /> : <Pause size={18} fill="currentColor" />}
                {isPaused ? 'Resume' : 'Pause'}
              </button>
              <button 
                onClick={endFocusSessionWithoutCompleting}
                className="btn btn-secondary"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '12px 24px',
                  borderRadius: '999px',
                  fontWeight: 600,
                  fontSize: '0.95rem',
                }}
              >
                <Square size={18} fill="currentColor" />
                End Session
              </button>
            </div>
          </div>

          {/* Right Side: Current Step & Breakdown */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              paddingLeft: '16px',
              borderLeft: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                Current Step
              </h3>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {completedStepsCount}/{activeTask.steps.length} completed
              </span>
            </div>
            
            {/* Steps list */}
            <div style={{ display: 'flex', flexDirection: 'column', maxHeight: '280px', overflowY: 'auto' }}>
              {activeTask.steps.length === 0 ? (
                <div style={{ padding: '20px 12px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem', background: 'var(--bg-surface-elevated)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  No steps defined yet. Add your first step below to stay on track!
                </div>
              ) : (
                activeTask.steps.map((step, index) => (
                  <div key={step.id} style={{ display: 'flex', flexDirection: 'column' }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 10px',
                        background: step.isCompleted ? 'var(--bg-surface-elevated)' : 'transparent',
                        borderRadius: '8px',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseOver={(e) => { if (!step.isCompleted) e.currentTarget.style.background = 'var(--bg-surface-elevated)' }}
                      onMouseOut={(e) => { if (!step.isCompleted) e.currentTarget.style.background = 'transparent' }}
                    >
                      <button
                        onClick={() => toggleStepCompletion(activeTask.id, step.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '10px',
                          background: 'none',
                          border: 'none',
                          textAlign: 'left',
                          flex: 1,
                          cursor: 'pointer',
                          padding: 0
                        }}
                      >
                        {step.isCompleted ? (
                          <CheckCircle2 size={20} color="var(--status-success)" fill="var(--success-tint)" />
                        ) : (
                          <Circle size={20} color="var(--border-subtle)" />
                        )}
                        <span style={{ 
                          fontSize: '0.92rem', 
                          color: step.isCompleted ? 'var(--text-muted)' : 'var(--text-primary)',
                          textDecoration: step.isCompleted ? 'line-through' : 'none',
                          fontWeight: 500
                        }}>
                          {step.title}
                        </span>
                      </button>

                      <button
                        onClick={() => deleteCustomStep(activeTask.id, step.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--text-muted)',
                          cursor: 'pointer',
                          padding: '4px',
                          display: 'flex',
                          alignItems: 'center'
                        }}
                        title="Delete step"
                        onMouseOver={(e) => (e.currentTarget.style.color = 'var(--status-danger)')}
                        onMouseOut={(e) => (e.currentTarget.style.color = 'var(--text-muted)')}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    {index < activeTask.steps.length - 1 && (
                      <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '2px 8px' }} />
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Add Step Input with '+' button */}
            <form onSubmit={handleAddStepInline} style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              <input
                type="text"
                className="input-text"
                placeholder="Add a step (e.g. Read docs)..."
                value={newStepText}
                onChange={e => setNewStepText(e.target.value)}
                style={{ fontSize: '0.88rem', padding: '8px 12px' }}
              />
              <button
                type="submit"
                className="btn btn-secondary"
                disabled={!newStepText.trim()}
                style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}
                title="Add step"
              >
                <Plus size={16} />
              </button>
            </form>

            {/* Support Actions */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
              <button 
                onClick={() => triggerStalled()}
                className="btn btn-warning"
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '10px',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                }}
              >
                I'm Stuck
              </button>
              <button 
                onClick={() => requestNextStepHelp()}
                className="btn btn-secondary"
                style={{
                  width: '100%',
                  padding: '12px',
                  borderRadius: '10px',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                }}
              >
                Get Next Step Help
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Existing Sessions beside Ended & Completed Sessions */}
      <div className="two-col-grid-balanced">
        <div>
          {renderExistingSessions()}
        </div>
        <div>
          {renderRecentSessions()}
        </div>
      </div>
    </div>
  );
};
