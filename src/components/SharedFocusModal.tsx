import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  LogOut,
  Shield,
  ShieldOff,
  Circle,
  Copy,
  Check,
  RefreshCw,
  Wifi,
  WifiOff,
  Loader2,
  Plus,
  Coffee,
  Play,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Calendar,
  Pencil,
} from 'lucide-react';
import { useTaskContext } from '../context/TaskContext';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { MediaStreamVideo } from './SharedRoomMediaOverlay';
import { AddFocusSessionModal } from './AddFocusSessionModal';

const AVATAR_OPTIONS = ['⭐', '🎯', '⚡', '🧠', '🌿', '🚀'];
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

interface ActiveRoom {
  roomCode: string;
  participantCount: number;
  maxParticipants: number;
  focusingCount: number;
}

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i += 1) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

export const SharedFocusModal: React.FC = () => {
  const { user } = useAuth();
  const {
    activeTask,
    sharedParticipants,
    isSharedSessionActive,
    sharedRoomCode,
    sharedParticipantId,
    sharedConnectionState,
    sharedConnectionError,
    sharedIsPrivate,
    sharedStatus,
    joinSharedSession,
    leaveSharedSession,
    toggleSharedPrivacy,
    updateSharedStatus,
    updateSharedTaskDisplay,
    sharedCamEnabled,
    sharedMicEnabled,
    sharedMediaError,
    sharedLocalStream,
    sharedRemoteStreams,
    toggleSharedCam,
    toggleSharedMic,
    setSharedMicActive,
  } = useTaskContext();

  const pttTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPttHoldRef = React.useRef(false);
  const suppressMicClickRef = React.useRef(false);

  // Lobby form state
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState(user?.name || '');
  const [selectedAvatar, setSelectedAvatar] = useState('⭐');
  const [joinPrivate, setJoinPrivate] = useState(false);
  const [isAvatarPopoverOpen, setIsAvatarPopoverOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);

  // Active room UI state
  const [copiedCode, setCopiedCode] = useState(false);
  const [taskDraft, setTaskDraft] = useState('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Live rooms list from backend
  const [activeRooms, setActiveRooms] = useState<ActiveRoom[]>([]);
  const [isLoadingRooms, setIsLoadingRooms] = useState(false);
  const [roomsError, setRoomsError] = useState<string | null>(null);

  const fetchActiveRooms = useCallback(async () => {
    setIsLoadingRooms(true);
    try {
      const res = await api.focusRooms.list();
      const rooms = Array.isArray(res) ? res : ((res as any)?.data && Array.isArray((res as any).data) ? (res as any).data : []);
      setActiveRooms(rooms);
      setRoomsError(null);
    } catch {
      setRoomsError('Could not load live rooms. Make sure the backend server is running.');
    } finally {
      setIsLoadingRooms(false);
    }
  }, []);

  // Poll active rooms while in the lobby
  useEffect(() => {
    if (isSharedSessionActive) return;
    let active = true;

    const load = async () => {
      try {
        const res = await api.focusRooms.list();
        if (active) {
          const rooms = Array.isArray(res) ? res : ((res as any)?.data && Array.isArray((res as any).data) ? (res as any).data : []);
          setActiveRooms(rooms);
          setRoomsError(null);
        }
      } catch {
        if (active) {
          setRoomsError('Could not load live rooms. Make sure the backend server is running.');
        }
      }
    };

    void load();
    const interval = setInterval(() => {
      void load();
    }, 15_000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [isSharedSessionActive]);

  // Update elapsed minute display smoothly while in a room
  useEffect(() => {
    if (!isSharedSessionActive) return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(interval);
  }, [isSharedSessionActive]);

  const effectiveName = displayNameInput.trim() || user?.name || 'Focus Guest';

  const handleCreateRoom = () => {
    const newCode = generateRoomCode();
    joinSharedSession(newCode, joinPrivate, {
      displayName: effectiveName,
      avatar: selectedAvatar,
    });
  };

  const handleJoinRoom = (codeToJoin?: string) => {
    const target = (codeToJoin ?? joinCodeInput).trim().toUpperCase();
    if (!target) return;
    joinSharedSession(target, joinPrivate, {
      displayName: effectiveName,
      avatar: selectedAvatar,
    });
  };

  const handleCopyCode = async () => {
    if (!sharedRoomCode) return;
    try {
      await navigator.clipboard.writeText(sharedRoomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleTaskDraftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateSharedTaskDisplay(taskDraft);
  };

  const handleMicPointerDown = () => {
    if (sharedIsPrivate || sharedMicEnabled) return;
    isPttHoldRef.current = false;
    suppressMicClickRef.current = false;
    if (pttTimerRef.current) clearTimeout(pttTimerRef.current);
    pttTimerRef.current = setTimeout(() => {
      isPttHoldRef.current = true;
      suppressMicClickRef.current = true;
      void setSharedMicActive(true);
    }, 220);
  };

  const handleMicPointerEnd = () => {
    if (pttTimerRef.current) {
      clearTimeout(pttTimerRef.current);
      pttTimerRef.current = null;
    }
    if (isPttHoldRef.current) {
      isPttHoldRef.current = false;
      void setSharedMicActive(false);
    }
  };

  const handleMicClick = () => {
    if (suppressMicClickRef.current) {
      suppressMicClickRef.current = false;
      return;
    }
    toggleSharedMic();
  };

  const getElapsedMinutes = (elapsedMinutes: number, joinedAt?: number): number => {
    if (!joinedAt) return elapsedMinutes;
    return Math.max(0, Math.floor((nowMs - joinedAt) / 60_000));
  };

  const connectionBadge = (() => {
    switch (sharedConnectionState) {
      case 'connected':
        return {
          label: 'Live',
          color: 'var(--status-success)',
          bg: 'var(--success-tint)',
          border: 'var(--success-border)',
          icon: <Wifi size={13} color="var(--status-success)" />,
        };
      case 'connecting':
        return {
          label: 'Connecting…',
          color: 'var(--accent-priority)',
          bg: 'var(--priority-tint)',
          border: 'var(--priority-border)',
          icon: <Loader2 size={13} className="animate-spin" />,
        };
      case 'reconnecting':
        return {
          label: 'Reconnecting…',
          color: 'var(--status-warning)',
          bg: 'var(--warning-tint)',
          border: 'var(--warning-border)',
          icon: <Loader2 size={13} className="animate-spin" />,
        };
      default:
        return {
          label: 'Offline',
          color: 'var(--text-muted)',
          bg: 'var(--bg-surface-elevated)',
          border: 'var(--border-subtle)',
          icon: <WifiOff size={13} />,
        };
    }
  })();

  const statusMeta = (status: 'focusing' | 'paused' | 'break') => {
    if (status === 'focusing') return { label: 'Focusing', color: 'var(--accent-primary)' };
    return { label: 'Break', color: 'var(--status-success)' };
  };

  const roomsList = Array.isArray(activeRooms) ? activeRooms : [];
  const participantsList = Array.isArray(sharedParticipants) ? sharedParticipants : [];

  return (
    <div className="page-shell animate-fade-in">
      {!isSharedSessionActive ? (
        <div className="shared-lobby-page">
          {/* 1. Header Row (With Inline Schedule Button) */}
          <div className="shared-lobby-header">
            <div>
              <h1 className="shared-lobby-title">Shared Focus</h1>
              <p className="shared-lobby-subtitle">
                Silent body doubling. Work side-by-side with live presence.
              </p>
            </div>
            <button
              id="schedule-shared-focus-btn"
              type="button"
              onClick={() => setIsScheduleModalOpen(true)}
              className="shared-lobby-schedule-btn"
            >
              <Calendar size={15} /> Schedule Shared Focus
            </button>
          </div>

          <div className="shared-lobby-stack">
            {/* 2. Card 1: Lobby Setup (Full-Width 2-Column Internal Grid) */}
            <div className="shared-lobby-card">
              <div className="shared-lobby-card-header">
                <h2 className="shared-lobby-card-title">Lobby Setup</h2>
              </div>

              <div className="shared-lobby-grid">
                {/* Left Column: Identity & Primary Action */}
                <div className="shared-lobby-col">
                  <div className="shared-lobby-identity-row">
                    <div className="shared-lobby-avatar-wrap">
                      <button
                        id="shared-avatar-picker-btn"
                        type="button"
                        onClick={() => setIsAvatarPopoverOpen(prev => !prev)}
                        aria-label="Choose avatar"
                        className="shared-lobby-avatar-btn"
                      >
                        <span>{selectedAvatar}</span>
                        <span className="shared-lobby-avatar-edit-badge">
                          <Pencil size={10} />
                        </span>
                      </button>

                      {isAvatarPopoverOpen && (
                        <div className="shared-lobby-avatar-popover" role="listbox" aria-label="Avatar options">
                          {AVATAR_OPTIONS.map(emoji => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => {
                                setSelectedAvatar(emoji);
                                setIsAvatarPopoverOpen(false);
                              }}
                              aria-label={`Select avatar ${emoji}`}
                              className={`shared-lobby-avatar-option ${selectedAvatar === emoji ? 'is-selected' : ''}`}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <label htmlFor="shared-display-name-input" className="shared-lobby-label">
                        Display Name
                      </label>
                      <input
                        id="shared-display-name-input"
                        type="text"
                        className="shared-lobby-input"
                        value={displayNameInput}
                        onChange={e => setDisplayNameInput(e.target.value)}
                        placeholder={user?.name || 'Focus Guest'}
                        maxLength={40}
                      />
                    </div>
                  </div>

                  <button
                    id="create-shared-room-btn"
                    type="button"
                    onClick={handleCreateRoom}
                    className="shared-lobby-primary-btn"
                  >
                    <Plus size={16} /> Start Focus Room
                  </button>
                </div>

                {/* Right Column: Privacy & Join by Code */}
                <div className="shared-lobby-col">
                  <div className="shared-lobby-stealth-row">
                    <div>
                      <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--lobby-text)' }}>
                        Stealth Mode
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--lobby-text-secondary)', marginTop: '2px' }}>
                        Hide your active task from others
                      </div>
                    </div>
                    <button
                      id="shared-join-private-checkbox"
                      type="button"
                      role="switch"
                      aria-checked={joinPrivate}
                      aria-label="Toggle Stealth Mode"
                      onClick={() => setJoinPrivate(prev => !prev)}
                      className={`shared-lobby-switch ${joinPrivate ? 'is-on' : ''}`}
                    >
                      <span className="shared-lobby-switch-thumb" />
                    </button>
                  </div>

                  <div className="shared-lobby-divider">OR JOIN WITH CODE</div>

                  <form
                    onSubmit={e => {
                      e.preventDefault();
                      handleJoinRoom();
                    }}
                    className="shared-lobby-code-form"
                  >
                    <input
                      id="shared-room-code-input"
                      type="text"
                      className="shared-lobby-code-input"
                      value={joinCodeInput}
                      onChange={e =>
                        setJoinCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))
                      }
                      placeholder="ENTER 4-CHAR CODE"
                      maxLength={4}
                    />
                    <button
                      id="join-shared-room-btn"
                      type="submit"
                      disabled={!joinCodeInput.trim()}
                      className="shared-lobby-join-btn"
                    >
                      Join Room
                    </button>
                  </form>
                </div>
              </div>
            </div>

            {/* 3. Card 2: Live Active Rooms (Full-Width Stacked Below) */}
            <div className="shared-lobby-card">
              <div className="shared-lobby-card-header">
                <h2 className="shared-lobby-card-title">Live Active Rooms</h2>
                <button
                  id="refresh-active-rooms-btn"
                  type="button"
                  onClick={() => void fetchActiveRooms()}
                  disabled={isLoadingRooms}
                  aria-label="Refresh active rooms"
                  title="Refresh active rooms"
                  className="shared-lobby-refresh-btn"
                >
                  <RefreshCw size={15} className={isLoadingRooms ? 'animate-spin' : ''} />
                </button>
              </div>

              {roomsError && (
                <div
                  style={{
                    padding: '12px 16px',
                    marginBottom: '14px',
                    borderRadius: '10px',
                    border: '1px solid var(--warning-border)',
                    background: 'var(--warning-tint)',
                    color: 'var(--status-warning)',
                    fontSize: '0.84rem',
                  }}
                >
                  {roomsError}
                </div>
              )}

              {roomsList.length === 0 ? (
                <div className="shared-lobby-empty">
                  <div className="shared-lobby-empty-icon">
                    <Users size={26} />
                  </div>
                  <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--lobby-text)', margin: '0 0 6px 0' }}>
                    No live rooms active
                  </h3>
                  <p style={{ fontSize: '0.86rem', color: 'var(--lobby-text-secondary)', margin: 0, maxWidth: '420px' }}>
                    Start a room above and share the code to start focusing together!
                  </p>
                </div>
              ) : (
                <div className="shared-lobby-room-list">
                  {roomsList.map(room => {
                    const isFull = room.participantCount >= room.maxParticipants;
                    return (
                      <div key={room.roomCode} className="shared-lobby-room-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                          <span
                            style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '9999px',
                              background: 'var(--lobby-blue-tint)',
                              border: '1px solid var(--lobby-blue-border)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '1rem',
                              flexShrink: 0,
                            }}
                          >
                            👥
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <div
                              style={{
                                fontSize: '0.95rem',
                                fontWeight: 600,
                                color: 'var(--lobby-text)',
                                fontFamily: 'var(--font-mono)',
                                letterSpacing: '0.05em',
                              }}
                            >
                              {room.roomCode}
                            </div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--lobby-text-secondary)' }}>
                              {room.participantCount}/{room.maxParticipants} focusing
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleJoinRoom(room.roomCode)}
                          disabled={isFull}
                          className="shared-lobby-join-btn"
                        >
                          {isFull ? 'Full' : 'Join'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <AddFocusSessionModal
            isOpen={isScheduleModalOpen}
            onClose={() => setIsScheduleModalOpen(false)}
          />
        </div>
      ) : (
        /* Active Live WebSocket Room View */
        <div className="white-card" style={{ padding: '28px' }}>
          {/* Top Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '14px',
              marginBottom: '20px',
              borderBottom: '1px solid var(--border-subtle)',
              paddingBottom: '18px',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: connectionBadge.bg,
                    border: `1px solid ${connectionBadge.border}`,
                    color: connectionBadge.color,
                    fontSize: '0.76rem',
                    fontWeight: 600,
                  }}
                >
                  {connectionBadge.icon}
                  {connectionBadge.label}
                </span>

                <button
                  id="copy-room-code-btn"
                  onClick={() => void handleCopyCode()}
                  title="Copy room code to invite co-workers"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    letterSpacing: '0.06em',
                    cursor: 'pointer',
                  }}
                >
                  {copiedCode ? (
                    <>
                      <span style={{ color: 'var(--status-success)' }}>Copied</span>
                      <Check size={13} color="var(--status-success)" />
                    </>
                  ) : (
                    <>
                      ROOM: {sharedRoomCode}
                      <Copy size={13} />
                    </>
                  )}
                </button>

                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                  {participantsList.length} / 8 Active
                </span>
              </div>

              <h3 style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                Silent Body Doubling Room
              </h3>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                id="toggle-shared-cam-btn"
                type="button"
                className="btn btn-secondary"
                disabled={sharedIsPrivate}
                onClick={toggleSharedCam}
                title={
                  sharedIsPrivate
                    ? 'Disable Stealth Mode to use camera'
                    : sharedCamEnabled
                      ? 'Turn camera off'
                      : 'Turn camera on (optional)'
                }
                style={{
                  fontSize: '0.8rem',
                  padding: '7px 12px',
                  borderRadius: '999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderColor: sharedCamEnabled ? 'var(--accent-primary)' : undefined,
                  background: sharedCamEnabled ? 'var(--primary-tint)' : undefined,
                  color: sharedCamEnabled ? 'var(--accent-primary)' : undefined,
                  opacity: sharedIsPrivate ? 0.55 : 1,
                }}
              >
                {sharedCamEnabled ? <Video size={14} /> : <VideoOff size={14} />}
                {sharedCamEnabled ? 'Cam On' : 'Cam Off'}
              </button>

              <button
                id="toggle-shared-mic-btn"
                type="button"
                className="btn btn-secondary"
                disabled={sharedIsPrivate}
                onPointerDown={handleMicPointerDown}
                onPointerUp={handleMicPointerEnd}
                onPointerCancel={handleMicPointerEnd}
                onPointerLeave={handleMicPointerEnd}
                onClick={handleMicClick}
                title={
                  sharedIsPrivate
                    ? 'Disable Stealth Mode to use microphone'
                    : 'Click to toggle mic, or press & hold for Push-to-Talk'
                }
                style={{
                  fontSize: '0.8rem',
                  padding: '7px 12px',
                  borderRadius: '999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderColor: sharedMicEnabled ? 'var(--accent-primary)' : undefined,
                  background: sharedMicEnabled ? 'var(--primary-tint)' : undefined,
                  color: sharedMicEnabled ? 'var(--accent-primary)' : undefined,
                  opacity: sharedIsPrivate ? 0.55 : 1,
                }}
              >
                {sharedMicEnabled ? <Mic size={14} /> : <MicOff size={14} />}
                {sharedMicEnabled ? 'Mic On' : 'Mic Off'}
              </button>

              <button
                id="leave-shared-room-btn"
                className="btn btn-danger"
                onClick={leaveSharedSession}
                style={{ fontSize: '0.8rem', padding: '7px 14px', borderRadius: '999px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <LogOut size={14} /> Leave
              </button>
            </div>
          </div>

          {/* Connection Error Alert */}
          {sharedConnectionError && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: '10px',
                background: 'var(--warning-tint)',
                border: '1px solid var(--warning-border)',
                color: 'var(--status-warning)',
                fontSize: '0.84rem',
                fontWeight: 500,
                marginBottom: '18px',
              }}
            >
              {sharedConnectionError}
            </div>
          )}

          {/* Media Permission / Device Alert */}
          {sharedMediaError && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: '10px',
                background: 'var(--warning-tint)',
                border: '1px solid var(--warning-border)',
                color: 'var(--status-warning)',
                fontSize: '0.82rem',
                fontWeight: 500,
                marginBottom: '16px',
              }}
            >
              {sharedMediaError}
            </div>
          )}

          {/* Your Presence Controls */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '14px',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 16px',
              borderRadius: '12px',
              background: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)',
              marginBottom: '22px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginRight: '4px' }}>
                Your Status:
              </span>
              {(
                [
                  { id: 'focusing', label: 'Focusing', icon: <Play size={12} /> },
                  { id: 'break', label: 'Break', icon: <Coffee size={12} /> },
                ] as const
              ).map(opt => {
                const isActive =
                  opt.id === 'focusing'
                    ? sharedStatus === 'focusing'
                    : sharedStatus === 'break' || sharedStatus === 'paused';
                return (
                  <button
                    key={opt.id}
                    id={`shared-status-${opt.id}-btn`}
                    type="button"
                    onClick={() => updateSharedStatus(opt.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: isActive ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      background: isActive ? 'var(--primary-tint)' : 'var(--bg-surface)',
                      color: isActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {opt.icon}
                    {opt.label}
                  </button>
                );
              })}

              <button
                id="toggle-shared-privacy-btn"
                type="button"
                className="btn btn-secondary"
                onClick={toggleSharedPrivacy}
                style={{ fontSize: '0.78rem', padding: '6px 11px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                {sharedIsPrivate ? <Shield size={13} color="var(--status-success)" /> : <ShieldOff size={13} />}
                {sharedIsPrivate ? 'Stealth: ON' : 'Stealth: OFF'}
              </button>
            </div>

            <form onSubmit={handleTaskDraftSubmit} style={{ display: 'flex', gap: '8px', flex: '1 1 260px', maxWidth: '420px' }}>
              <input
                id="shared-task-display-input"
                type="text"
                className="input-text"
                value={taskDraft}
                onChange={e => setTaskDraft(e.target.value)}
                placeholder={
                  sharedIsPrivate
                    ? 'Hidden (Stealth Mode active)'
                    : activeTask?.title || 'Share what you are working on…'
                }
                disabled={sharedIsPrivate}
                maxLength={100}
                style={{
                  flex: 1,
                  padding: '7px 12px',
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  opacity: sharedIsPrivate ? 0.6 : 1,
                }}
              />
              <button
                id="update-shared-task-btn"
                type="submit"
                disabled={sharedIsPrivate}
                className="btn btn-secondary"
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                }}
              >
                Update
              </button>
            </form>
          </div>

          {/* Live Participants Grid */}
          {participantsList.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Loader2 size={24} className="animate-spin" style={{ marginBottom: '10px', opacity: 0.7 }} />
              <p style={{ fontSize: '0.88rem', margin: 0 }}>
                {sharedConnectionState === 'connected'
                  ? 'Syncing room roster…'
                  : 'Connecting to live focus room…'}
              </p>
            </div>
          ) : (
            <div className="shared-room-grid">
              {participantsList.map(participant => {
                const isSelf = participant.id === sharedParticipantId;
                const sMeta = statusMeta(participant.status);
                const mins = getElapsedMinutes(participant.elapsedMinutes, participant.joinedAt);
                const camOn = isSelf ? sharedCamEnabled : Boolean(participant.camEnabled);
                const micOn = isSelf ? sharedMicEnabled : Boolean(participant.micEnabled);
                const videoStream = isSelf
                  ? sharedCamEnabled
                    ? sharedLocalStream
                    : null
                  : participant.camEnabled
                    ? sharedRemoteStreams[participant.id] ?? null
                    : null;
                const hasVideo = Boolean(
                  camOn && videoStream && videoStream.getVideoTracks().length > 0
                );

                return (
                  <div
                    key={participant.id}
                    style={{
                      padding: '16px',
                      background: 'var(--bg-surface-elevated)',
                      border: isSelf ? '1px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    {hasVideo && (
                      <div
                        style={{
                          position: 'relative',
                          width: '120px',
                          height: '80px',
                          borderRadius: '10px',
                          overflow: 'hidden',
                          background: 'var(--bg-canvas)',
                          border: '1px solid var(--border-subtle)',
                          alignSelf: 'flex-start',
                        }}
                      >
                        <MediaStreamVideo
                          stream={videoStream}
                          muted={true}
                          mirrored={isSelf}
                        />
                        {!micOn && (
                          <span
                            title="Microphone muted"
                            style={{
                              position: 'absolute',
                              right: '6px',
                              bottom: '6px',
                              width: '20px',
                              height: '20px',
                              borderRadius: '6px',
                              background: 'var(--bg-surface)',
                              opacity: 0.9,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'var(--text-muted)',
                            }}
                          >
                            <MicOff size={11} />
                          </span>
                        )}
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ fontSize: '1.8rem', lineHeight: 1 }}>{participant.avatar}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '3px' }}>
                          <strong
                            style={{
                              fontSize: '0.9rem',
                              color: 'var(--text-primary)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            {participant.name}
                            {isSelf && (
                              <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--accent-primary)', marginLeft: '2px' }}>
                                (You)
                              </span>
                            )}
                            {micOn && (
                              <span title="Microphone active" style={{ display: 'inline-flex', alignItems: 'center' }}>
                                <Mic size={11} color="var(--accent-primary)" />
                              </span>
                            )}
                          </strong>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 600,
                              color: sMeta.color,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              flexShrink: 0,
                            }}
                          >
                            <Circle size={8} fill="currentColor" /> {sMeta.label}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: '0.8rem',
                            color: participant.isPrivate ? 'var(--text-muted)' : 'var(--text-secondary)',
                            fontStyle: participant.isPrivate ? 'italic' : 'normal',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {participant.taskDisplay}
                        </div>
                        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                          {mins === 0 ? 'Just joined' : `In room for ${mins}m`}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Subtle tip */}
          <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '20px', marginBottom: 0 }}>
            Tip: Your room connection stays live if you switch tabs to your Focus Timer, and your active task &amp; pause state sync automatically.
          </p>
        </div>
      )}
    </div>
  );
};
