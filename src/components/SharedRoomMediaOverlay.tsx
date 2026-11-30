import React, { useEffect, useRef, useState } from 'react';
import { MicOff, ChevronDown, ChevronUp, X, Circle } from 'lucide-react';
import { useTaskContext } from '../context/TaskContext';
import type { NavTab } from './Sidebar';

interface MediaStreamVideoProps {
  stream: MediaStream | null;
  muted?: boolean;
  mirrored?: boolean;
  style?: React.CSSProperties;
}

export const MediaStreamVideo: React.FC<MediaStreamVideoProps> = ({
  stream,
  muted = false,
  mirrored = false,
  style,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted={muted}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        display: 'block',
        transform: mirrored ? 'scaleX(-1)' : undefined,
        ...style,
      }}
    />
  );
};

const RemoteAudioPlayer: React.FC<{ stream: MediaStream; muted: boolean }> = ({
  stream,
  muted,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
  }, [stream]);

  useEffect(() => {
    const el = audioRef.current;
    if (el) {
      el.muted = muted;
    }
  }, [muted]);

  return <audio ref={audioRef} autoPlay playsInline muted={muted} />;
};

interface SharedRoomMediaOverlayProps {
  currentTab: NavTab;
}

export const SharedRoomMediaOverlay: React.FC<SharedRoomMediaOverlayProps> = ({
  currentTab,
}) => {
  const {
    isSharedSessionActive,
    sharedRoomCode,
    sharedParticipants,
    sharedParticipantId,
    sharedCamEnabled,
    sharedMicEnabled,
    sharedLocalStream,
    sharedRemoteStreams,
  } = useTaskContext();

  const [isPipCollapsed, setIsPipCollapsed] = useState(false);
  const [isPipDismissed, setIsPipDismissed] = useState(false);

  // Reset dismiss state when leaving room or switching back to shared tab
  useEffect(() => {
    if (!isSharedSessionActive || currentTab === 'shared') {
      setIsPipDismissed(false);
    }
  }, [isSharedSessionActive, currentTab]);

  if (!isSharedSessionActive) return null;

  const peerFeeds = sharedParticipants.map(p => {
    const isSelf = p.id === sharedParticipantId;
    const stream = isSelf
      ? sharedCamEnabled
        ? sharedLocalStream
        : null
      : p.camEnabled
        ? sharedRemoteStreams[p.id] ?? null
        : null;
    const hasVideo = Boolean(stream && stream.getVideoTracks().length > 0);
    const micOn = isSelf ? sharedMicEnabled : Boolean(p.micEnabled);
    return { participant: p, isSelf, stream, hasVideo, micOn };
  });

  const remoteEntries = Object.entries(sharedRemoteStreams);
  const shouldShowPip =
    (currentTab === 'focus' || currentTab === 'today') &&
    peerFeeds.length > 0 &&
    !isPipDismissed;

  return (
    <>
      {/* Persistent Remote Audio Elements */}
      {remoteEntries.map(([peerId, stream]) => (
        <RemoteAudioPlayer
          key={peerId}
          stream={stream}
          muted={false}
        />
      ))}

      {/* Global Floating Mini-PIP over Focus Timer or Today View */}
      {shouldShowPip && (
        <div
          role="region"
          aria-label="Co-worker body doubling presence"
          style={{
            position: 'fixed',
            top: '20px',
            right: '24px',
            width: '196px',
            zIndex: 'var(--z-floating)',
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            borderRadius: '12px',
            boxShadow: 'var(--shadow-elevation)',
            overflow: 'hidden',
          }}
        >
          {/* PIP Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '7px 10px',
              background: 'var(--bg-surface-elevated)',
              borderBottom: isPipCollapsed ? 'none' : '1px solid var(--border-subtle)',
            }}
          >
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 600,
                color: 'var(--text-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              <Circle size={7} fill="var(--status-success)" color="var(--status-success)" />
              {sharedRoomCode} · {peerFeeds.length}
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <button
                type="button"
                onClick={() => setIsPipCollapsed(prev => !prev)}
                title={isPipCollapsed ? 'Expand peers' : 'Collapse peers'}
                aria-label={isPipCollapsed ? 'Expand peers' : 'Collapse peers'}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '2px',
                  cursor: 'pointer',
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                {isPipCollapsed ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
              <button
                type="button"
                onClick={() => setIsPipDismissed(true)}
                title="Hide PIP"
                aria-label="Hide PIP"
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: '2px',
                  cursor: 'pointer',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={12} />
              </button>
            </div>
          </div>

          {/* PIP Peer List & Tasks */}
          {!isPipCollapsed && (
            <div
              style={{
                padding: '8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                maxHeight: '280px',
                overflowY: 'auto',
              }}
            >
              {peerFeeds.map(({ participant, isSelf, stream, hasVideo, micOn }) => (
                <div
                  key={participant.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    padding: '6px',
                    borderRadius: '8px',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {hasVideo && (
                    <div
                      style={{
                        position: 'relative',
                        width: '100%',
                        height: '80px',
                        borderRadius: '6px',
                        overflow: 'hidden',
                        background: 'var(--bg-canvas)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <MediaStreamVideo
                        stream={stream}
                        muted={true}
                        mirrored={isSelf}
                      />
                      {!micOn && (
                        <span
                          style={{
                            position: 'absolute',
                            right: '4px',
                            bottom: '4px',
                            width: '16px',
                            height: '16px',
                            borderRadius: '4px',
                            background: 'var(--bg-surface)',
                            opacity: 0.9,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <MicOff size={10} />
                        </span>
                      )}
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {participant.avatar} {isSelf ? 'You' : participant.name}
                    </span>
                    <span
                      style={{
                        fontSize: '0.64rem',
                        fontWeight: 600,
                        color: participant.status === 'focusing' ? 'var(--accent-primary)' : 'var(--status-success)',
                        flexShrink: 0,
                      }}
                    >
                      {participant.status === 'focusing' ? 'Focusing' : 'Break'}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: '0.68rem',
                      color: participant.isPrivate ? 'var(--text-muted)' : 'var(--text-secondary)',
                      fontStyle: participant.isPrivate ? 'italic' : 'normal',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={participant.taskDisplay}
                  >
                    {participant.taskDisplay}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
};
