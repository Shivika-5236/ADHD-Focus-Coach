import { useState, useEffect, useRef, useCallback } from 'react';
import type { SharedParticipant } from '../types/task';
import type { SocketConnectionState, WebRtcInboundMsg } from './useFocusRoomSocket';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

interface PeerEntry {
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  isSettingRemoteAnswerPending: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  remoteStream: MediaStream;
}

export interface UseFocusRoomWebRTCOptions {
  roomCode: string | null;
  selfId: string;
  connectionState: SocketConnectionState;
  participants: SharedParticipant[];
  isStealth: boolean;
  sendWebRtcOffer: (peerId: string, sdp: RTCSessionDescriptionInit) => void;
  sendWebRtcAnswer: (peerId: string, sdp: RTCSessionDescriptionInit) => void;
  sendWebRtcIceCandidate: (peerId: string, candidate: RTCIceCandidateInit) => void;
  sendWebRtcMediaState: (camEnabled: boolean, micEnabled: boolean) => void;
  registerWebRtcHandler: (handler: ((msg: WebRtcInboundMsg) => void) | null) => void;
}

export function useFocusRoomWebRTC({
  roomCode,
  selfId,
  connectionState,
  participants,
  isStealth,
  sendWebRtcOffer,
  sendWebRtcAnswer,
  sendWebRtcIceCandidate,
  sendWebRtcMediaState,
  registerWebRtcHandler,
}: UseFocusRoomWebRTCOptions) {
  const [camEnabled, setCamEnabled] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  const peersRef = useRef<Map<string, PeerEntry>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const camEnabledRef = useRef(false);
  const micEnabledRef = useRef(false);
  const selfIdRef = useRef(selfId);

  useEffect(() => {
    selfIdRef.current = selfId;
  }, [selfId]);

  const syncLocalStreamState = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream || stream.getTracks().length === 0) {
      localStreamRef.current = null;
      setLocalStream(null);
    } else {
      setLocalStream(new MediaStream(stream.getTracks()));
    }
  }, []);

  const closePeer = useCallback((peerId: string) => {
    const entry = peersRef.current.get(peerId);
    if (!entry) return;
    entry.pc.onnegotiationneeded = null;
    entry.pc.onicecandidate = null;
    entry.pc.ontrack = null;
    entry.pc.onconnectionstatechange = null;
    entry.pc.close();
    peersRef.current.delete(peerId);
    setRemoteStreams(prev => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const stopAllLocalTracks = useCallback(() => {
    const stream = localStreamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
    }
    for (const entry of peersRef.current.values()) {
      for (const sender of entry.pc.getSenders()) {
        if (sender.track) {
          entry.pc.removeTrack(sender);
        }
      }
    }
    camEnabledRef.current = false;
    micEnabledRef.current = false;
    setCamEnabled(false);
    setMicEnabled(false);
    setLocalStream(null);
  }, []);

  const closeAllPeers = useCallback(() => {
    for (const peerId of Array.from(peersRef.current.keys())) {
      closePeer(peerId);
    }
  }, [closePeer]);

  const getOrCreatePeer = useCallback(
    (peerId: string): PeerEntry => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      const remoteStream = new MediaStream();
      const entry: PeerEntry = {
        pc,
        makingOffer: false,
        ignoreOffer: false,
        isSettingRemoteAnswerPending: false,
        pendingCandidates: [],
        remoteStream,
      };

      const stream = localStreamRef.current;
      if (stream) {
        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream);
        }
      }

      pc.onnegotiationneeded = async () => {
        try {
          entry.makingOffer = true;
          await pc.setLocalDescription();
          if (pc.localDescription) {
            sendWebRtcOffer(peerId, pc.localDescription);
          }
        } catch (err) {
          console.warn('[WebRTC] negotiation error:', err);
        } finally {
          entry.makingOffer = false;
        }
      };

      pc.onicecandidate = event => {
        if (event.candidate) {
          sendWebRtcIceCandidate(peerId, event.candidate.toJSON());
        }
      };

      pc.ontrack = event => {
        const incomingTrack = event.track;
        const alreadyHas = entry.remoteStream.getTracks().some(t => t.id === incomingTrack.id);
        if (!alreadyHas) {
          entry.remoteStream.addTrack(incomingTrack);
        }
        incomingTrack.onended = () => {
          entry.remoteStream.removeTrack(incomingTrack);
          setRemoteStreams(prev => ({
            ...prev,
            [peerId]: new MediaStream(entry.remoteStream.getTracks()),
          }));
        };
        setRemoteStreams(prev => ({
          ...prev,
          [peerId]: new MediaStream(entry.remoteStream.getTracks()),
        }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          if (pc.connectionState === 'failed') {
            pc.restartIce();
          }
        }
      };

      peersRef.current.set(peerId, entry);
      return entry;
    },
    [sendWebRtcOffer, sendWebRtcIceCandidate]
  );

  // Handle inbound WebRTC signaling frames synchronously via ref
  useEffect(() => {
    const handleSignal = async (msg: WebRtcInboundMsg) => {
      if (msg.type === 'webrtc:peer-left') {
        closePeer(msg.peerId);
        return;
      }

      if (msg.type === 'webrtc:media-state') {
        return;
      }

      const peerId = msg.peerId;
      if (!peerId || peerId === selfIdRef.current) return;

      const entry = getOrCreatePeer(peerId);
      const { pc } = entry;
      const polite = selfIdRef.current < peerId;

      if (msg.type === 'webrtc:offer') {
        try {
          const offerCollision =
            entry.makingOffer || pc.signalingState !== 'stable';
          entry.ignoreOffer = !polite && offerCollision;
          if (entry.ignoreOffer) return;

          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          for (const candidate of entry.pendingCandidates) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          }
          entry.pendingCandidates = [];

          await pc.setLocalDescription();
          if (pc.localDescription) {
            sendWebRtcAnswer(peerId, pc.localDescription);
          }
        } catch (err) {
          console.warn('[WebRTC] offer handling error:', err);
        }
      } else if (msg.type === 'webrtc:answer') {
        try {
          entry.isSettingRemoteAnswerPending = true;
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          for (const candidate of entry.pendingCandidates) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          }
          entry.pendingCandidates = [];
        } catch (err) {
          console.warn('[WebRTC] answer handling error:', err);
        } finally {
          entry.isSettingRemoteAnswerPending = false;
        }
      } else if (msg.type === 'webrtc:ice-candidate') {
        try {
          if (!pc.remoteDescription) {
            entry.pendingCandidates.push(msg.candidate);
          } else {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
          }
        } catch (err) {
          if (!entry.ignoreOffer) {
            console.warn('[WebRTC] ICE candidate error:', err);
          }
        }
      }
    };

    registerWebRtcHandler(msg => {
      void handleSignal(msg);
    });
    return () => {
      registerWebRtcHandler(null);
    };
  }, [registerWebRtcHandler, getOrCreatePeer, closePeer, sendWebRtcAnswer]);

  // Sync peer connections with active room participants
  useEffect(() => {
    if (!roomCode || connectionState !== 'connected') {
      return;
    }

    const activeRemoteIds = new Set(
      participants.filter(p => p.id !== selfId).map(p => p.id)
    );

    for (const existingId of Array.from(peersRef.current.keys())) {
      if (!activeRemoteIds.has(existingId)) {
        closePeer(existingId);
      }
    }

    // If we currently have active local tracks, ensure peers exist so they receive our stream
    if (localStreamRef.current && localStreamRef.current.getTracks().length > 0) {
      for (const remoteId of activeRemoteIds) {
        getOrCreatePeer(remoteId);
      }
    }
  }, [roomCode, connectionState, participants, selfId, closePeer, getOrCreatePeer]);

  // Re-broadcast media state on reconnect if cam or mic is active
  useEffect(() => {
    if (roomCode && connectionState === 'connected') {
      sendWebRtcMediaState(camEnabledRef.current, micEnabledRef.current);
    }
  }, [roomCode, connectionState, sendWebRtcMediaState]);

  // Clean up everything when leaving room
  useEffect(() => {
    if (!roomCode) {
      stopAllLocalTracks();
      closeAllPeers();
      setMediaError(null);
    }
  }, [roomCode, stopAllLocalTracks, closeAllPeers]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopAllLocalTracks();
      closeAllPeers();
    };
  }, [stopAllLocalTracks, closeAllPeers]);

  // Stealth Mode safeguard: disable cam & mic immediately when Stealth turns ON
  useEffect(() => {
    if (isStealth && (camEnabledRef.current || micEnabledRef.current)) {
      stopAllLocalTracks();
      if (roomCode && connectionState === 'connected') {
        sendWebRtcMediaState(false, false);
      }
    }
  }, [isStealth, roomCode, connectionState, stopAllLocalTracks, sendWebRtcMediaState]);

  const addLocalTrackToPeers = useCallback(
    (track: MediaStreamTrack, stream: MediaStream) => {
      if (roomCode && connectionState === 'connected') {
        for (const p of participants) {
          if (p.id === selfId) continue;
          const entry = getOrCreatePeer(p.id);
          const alreadySending = entry.pc
            .getSenders()
            .some(s => s.track && s.track.kind === track.kind);
          if (!alreadySending) {
            entry.pc.addTrack(track, stream);
          }
        }
      }
    },
    [roomCode, connectionState, participants, selfId, getOrCreatePeer]
  );

  const removeLocalKindFromPeers = useCallback((kind: 'video' | 'audio') => {
    const stream = localStreamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        if (track.kind === kind) {
          track.stop();
          stream.removeTrack(track);
        }
      }
    }
    for (const entry of peersRef.current.values()) {
      for (const sender of entry.pc.getSenders()) {
        if (sender.track && sender.track.kind === kind) {
          entry.pc.removeTrack(sender);
        }
      }
    }
  }, []);

  const setCamActive = useCallback(
    async (enable: boolean) => {
      if (enable && isStealth) return;
      setMediaError(null);

      if (!enable) {
        removeLocalKindFromPeers('video');
        camEnabledRef.current = false;
        setCamEnabled(false);
        syncLocalStreamState();
        if (roomCode && connectionState === 'connected') {
          sendWebRtcMediaState(false, micEnabledRef.current);
        }
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('Camera is not supported in this browser.');
        return;
      }

      try {
        const captured = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15 } },
          audio: false,
        });
        const videoTrack = captured.getVideoTracks()[0];
        if (!videoTrack) return;

        if (!localStreamRef.current) {
          localStreamRef.current = new MediaStream();
        }
        localStreamRef.current.addTrack(videoTrack);
        addLocalTrackToPeers(videoTrack, localStreamRef.current);

        camEnabledRef.current = true;
        setCamEnabled(true);
        syncLocalStreamState();
        if (roomCode && connectionState === 'connected') {
          sendWebRtcMediaState(true, micEnabledRef.current);
        }
      } catch {
        setMediaError('Camera permission denied or unavailable.');
      }
    },
    [
      isStealth,
      roomCode,
      connectionState,
      removeLocalKindFromPeers,
      syncLocalStreamState,
      addLocalTrackToPeers,
      sendWebRtcMediaState,
    ]
  );

  const setMicActive = useCallback(
    async (enable: boolean) => {
      if (enable && isStealth) return;
      setMediaError(null);

      if (!enable) {
        removeLocalKindFromPeers('audio');
        micEnabledRef.current = false;
        setMicEnabled(false);
        syncLocalStreamState();
        if (roomCode && connectionState === 'connected') {
          sendWebRtcMediaState(camEnabledRef.current, false);
        }
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('Microphone is not supported in this browser.');
        return;
      }

      try {
        const captured = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
          video: false,
        });
        const audioTrack = captured.getAudioTracks()[0];
        if (!audioTrack) return;

        if (!localStreamRef.current) {
          localStreamRef.current = new MediaStream();
        }
        localStreamRef.current.addTrack(audioTrack);
        addLocalTrackToPeers(audioTrack, localStreamRef.current);

        micEnabledRef.current = true;
        setMicEnabled(true);
        syncLocalStreamState();
        if (roomCode && connectionState === 'connected') {
          sendWebRtcMediaState(camEnabledRef.current, true);
        }
      } catch {
        setMediaError('Microphone permission denied or unavailable.');
      }
    },
    [
      isStealth,
      roomCode,
      connectionState,
      removeLocalKindFromPeers,
      syncLocalStreamState,
      addLocalTrackToPeers,
      sendWebRtcMediaState,
    ]
  );

  const toggleCam = useCallback(() => {
    void setCamActive(!camEnabledRef.current);
  }, [setCamActive]);

  const toggleMic = useCallback(() => {
    void setMicActive(!micEnabledRef.current);
  }, [setMicActive]);

  return {
    camEnabled,
    micEnabled,
    mediaError,
    localStream,
    remoteStreams,
    toggleCam,
    toggleMic,
    setMicActive,
  };
}
