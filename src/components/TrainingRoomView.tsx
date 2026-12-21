import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Hand,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RpUser } from './RpLoginModal';
import {
  hasSg1Access,
  hasSg2Access,
  hasSg3Access,
  isAdminOrHigher,
} from '../types/sg1AndExams';
import {
  TRAINING_ROOMS,
  type TrainingRoomChatMessage,
  type TrainingRoomId,
  type TrainingRoomSnapshot,
  type TrainingRoomSummary,
} from '../types/trainingRooms';

interface TrainingRoomViewProps {
  roomId: TrainingRoomId;
  rpToken: string | null;
  rpUser: RpUser | null;
  nowMs: number;
  roomSummaries: TrainingRoomSummary[];
  allowedRoomIds?: TrainingRoomId[];
  onRoomSummariesChange?: (rooms: TrainingRoomSummary[]) => void;
  onSelectRoom: (roomId: TrainingRoomId) => void;
  onRequireLogin?: () => void;
}

const BF_LOGO_SRC = '/assets/aistudio/ElevenLabs_Background_removal_c995a961.png';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function formatElapsed(startedAt: string | null, nowMs: number): string {
  if (!startedAt) return '00:00';
  const start = Date.parse(startedAt);
  if (!Number.isFinite(start)) return '00:00';
  const totalSec = Math.max(0, Math.floor((nowMs - start) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TrainingRoomView: React.FC<TrainingRoomViewProps> = ({
  roomId,
  rpToken,
  rpUser,
  nowMs,
  roomSummaries,
  allowedRoomIds,
  onRoomSummariesChange,
  onSelectRoom,
  onRequireLogin,
}) => {
  const roomMeta = useMemo(
    () => TRAINING_ROOMS.find((r) => r.id === roomId) || TRAINING_ROOMS[0],
    [roomId]
  );
  const isTrainingCategory = roomMeta.category === 'ausbildung';
  const switchableRooms = useMemo(() => {
    const base = allowedRoomIds
      ? TRAINING_ROOMS.filter((r) => allowedRoomIds.includes(r.id))
      : TRAINING_ROOMS.filter((r) => r.category === roomMeta.category);
    return base.length > 0 ? base : [roomMeta];
  }, [allowedRoomIds, roomMeta]);

  const [wsConnected, setWsConnected] = useState(false);
  const [myPeerId, setMyPeerId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<TrainingRoomSnapshot>({
    roomId,
    topic: '',
    presenterPeerId: null,
    startedAt: null,
    participants: [],
    messages: [],
  });
  const [topicDraft, setTopicDraft] = useState('');
  const [showPresentationOptions, setShowPresentationOptions] = useState(false);
  const [logoLoadError, setLogoLoadError] = useState(false);
  const [isPresentingLocal, setIsPresentingLocal] = useState(false);
  const [localScreenActive, setLocalScreenActive] = useState(false);
  const [localMicActive, setLocalMicActive] = useState(false);
  const [localMicMuted, setLocalMicMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [startingMedia, setStartingMedia] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Viewer playback state
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [remoteHasVideo, setRemoteHasVideo] = useState(false);
  const [remoteHasAudio, setRemoteHasAudio] = useState(false);
  const [viewerMuted, setViewerMuted] = useState(false);
  const [viewerVolume, setViewerVolume] = useState(1);
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);
  const [streamStatusText, setStreamStatusText] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Side panel state
  const [sideTab, setSideTab] = useState<'participants' | 'chat'>('participants');
  const [chatDraft, setChatDraft] = useState('');
  const [unreadChat, setUnreadChat] = useState(0);

  // Refs for WebSocket & WebRTC
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const myPeerIdRef = useRef<string | null>(null);
  const activeRoomIdRef = useRef<TrainingRoomId>(roomId);
  const isPresentingRef = useRef(false);
  const onRoomSummariesChangeRef = useRef(onRoomSummariesChange);
  const sideTabRef = useRef(sideTab);

  // Media streams & Audio mixing refs
  const screenStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mixedAudioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const outgoingStreamRef = useRef<MediaStream | null>(null);

  // PeerConnections
  const presenterPcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const presenterPendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const viewerPresenterPeerIdRef = useRef<string | null>(null);
  const viewerPendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteStreamRef = useRef<MediaStream | null>(null);

  // DOM refs
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const canModerate = Boolean(
    rpUser &&
      !rpUser.isTemporary &&
      (isAdminOrHigher(rpUser.role) ||
        hasSg1Access(rpUser.role, rpUser.sgMemberships) ||
        (roomId === 'raum_sg2' && hasSg2Access(rpUser.role, rpUser.sgMemberships)) ||
        (roomId === 'raum_sg3' && hasSg3Access(rpUser.role, rpUser.sgMemberships)))
  );

  useEffect(() => {
    onRoomSummariesChangeRef.current = onRoomSummariesChange;
  }, [onRoomSummariesChange]);

  useEffect(() => {
    sideTabRef.current = sideTab;
    if (sideTab === 'chat') {
      setUnreadChat(0);
    }
  }, [sideTab]);

  useEffect(() => {
    if (sideTab === 'chat' && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [snapshot.messages, sideTab]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const stopMicMeter = useCallback(() => {
    if (analyserRafRef.current !== null) {
      window.cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const closeViewerPc = useCallback(() => {
    if (viewerPcRef.current) {
      try {
        viewerPcRef.current.ontrack = null;
        viewerPcRef.current.onicecandidate = null;
        viewerPcRef.current.onconnectionstatechange = null;
        viewerPcRef.current.close();
      } catch {
        // ignore
      }
      viewerPcRef.current = null;
    }
    viewerPresenterPeerIdRef.current = null;
    viewerPendingIceRef.current = [];
    remoteStreamRef.current = null;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    setHasRemoteStream(false);
    setRemoteHasVideo(false);
    setRemoteHasAudio(false);
    setNeedsAudioUnlock(false);
    setStreamStatusText('');
  }, []);

  const closeAllPresenterPcs = useCallback(() => {
    for (const pc of presenterPcsRef.current.values()) {
      try {
        pc.onicecandidate = null;
        pc.onconnectionstatechange = null;
        pc.close();
      } catch {
        // ignore
      }
    }
    presenterPcsRef.current.clear();
    presenterPendingIceRef.current.clear();
  }, []);

  const stopLocalMediaResources = useCallback(() => {
    stopMicMeter();
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      micStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    mixedAudioDestRef.current = null;
    outgoingStreamRef.current = null;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    isPresentingRef.current = false;
    setIsPresentingLocal(false);
    setLocalScreenActive(false);
    setLocalMicActive(false);
    setLocalMicMuted(false);
  }, [stopMicMeter]);

  const rebuildOutgoingStream = useCallback(() => {
    stopMicMeter();
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    mixedAudioDestRef.current = null;

    const screenStream = screenStreamRef.current;
    const micStream = micStreamRef.current;
    const videoTrack = screenStream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
    const screenAudioTracks =
      screenStream?.getAudioTracks().filter((t) => t.readyState === 'live') || [];
    const micAudioTracks = micStream?.getAudioTracks().filter((t) => t.readyState === 'live') || [];

    const combined = new MediaStream();
    if (videoTrack) {
      combined.addTrack(videoTrack);
    }

    // Mix microphone + optional screen/tab audio cleanly into a single outgoing track,
    // and drive the live presenter microphone meter via AnalyserNode.
    if (micAudioTracks.length > 0 || screenAudioTracks.length > 0) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx && (micAudioTracks.length > 0 || screenAudioTracks.length > 1)) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const dest = ctx.createMediaStreamDestination();
          mixedAudioDestRef.current = dest;

          if (screenAudioTracks.length > 0) {
            const screenAudioSrc = ctx.createMediaStreamSource(new MediaStream(screenAudioTracks));
            screenAudioSrc.connect(dest);
          }

          if (micAudioTracks.length > 0) {
            const micOnlyStream = new MediaStream(micAudioTracks);
            const micSrc = ctx.createMediaStreamSource(micOnlyStream);
            const analyser = ctx.createAnalyser();
            analyser.fftSize = 256;
            micSrc.connect(analyser);
            micSrc.connect(dest);

            const samples = new Uint8Array(analyser.frequencyBinCount);
            const tickMeter = () => {
              if (!audioCtxRef.current) return;
              analyser.getByteTimeDomainData(samples);
              let sum = 0;
              for (let i = 0; i < samples.length; i++) {
                const v = (samples[i] - 128) / 128;
                sum += v * v;
              }
              const rms = Math.sqrt(sum / samples.length);
              const micLiveEnabled = micAudioTracks.some((t) => t.enabled);
              setMicLevel(micLiveEnabled ? Math.min(100, Math.round(rms * 280)) : 0);
              analyserRafRef.current = window.requestAnimationFrame(tickMeter);
            };
            analyserRafRef.current = window.requestAnimationFrame(tickMeter);
          }

          dest.stream.getAudioTracks().forEach((t) => combined.addTrack(t));
        } else {
          // Fallback without AudioContext
          const firstAudio = micAudioTracks[0] || screenAudioTracks[0];
          if (firstAudio) combined.addTrack(firstAudio);
        }
      } catch {
        const firstAudio = micAudioTracks[0] || screenAudioTracks[0];
        if (firstAudio) combined.addTrack(firstAudio);
      }
    }

    outgoingStreamRef.current = combined;
    if (localVideoRef.current) {
      if (videoTrack) {
        localVideoRef.current.srcObject = new MediaStream([videoTrack]);
        void localVideoRef.current.play().catch(() => {});
      } else {
        localVideoRef.current.srcObject = null;
      }
    }

    return {
      stream: combined,
      hasVideo: Boolean(videoTrack),
      hasAudio: micAudioTracks.some((t) => t.enabled) || screenAudioTracks.length > 0,
      hasMic: micAudioTracks.length > 0,
    };
  }, [stopMicMeter]);

  const sendOfferToViewer = useCallback(
    async (viewerPeerId: string) => {
      if (!isPresentingRef.current || !outgoingStreamRef.current) return;
      const existing = presenterPcsRef.current.get(viewerPeerId);
      if (existing) {
        try {
          existing.onicecandidate = null;
          existing.onconnectionstatechange = null;
          existing.close();
        } catch {
          // ignore
        }
        presenterPcsRef.current.delete(viewerPeerId);
      }
      presenterPendingIceRef.current.delete(viewerPeerId);

      const pc = new RTCPeerConnection(RTC_CONFIG);
      presenterPcsRef.current.set(viewerPeerId, pc);

      const stream = outgoingStreamRef.current;
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'training:rtc_ice',
            targetPeerId: viewerPeerId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          if (presenterPcsRef.current.get(viewerPeerId) === pc) {
            presenterPcsRef.current.delete(viewerPeerId);
          }
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendWs({
          type: 'training:rtc_offer',
          targetPeerId: viewerPeerId,
          sdp: pc.localDescription,
        });
      } catch (err) {
        console.error('Failed to create offer for viewer:', err);
      }
    },
    [sendWs]
  );

  const renegotiateAllViewers = useCallback(() => {
    const viewerIds = Array.from(presenterPcsRef.current.keys());
    for (const viewerId of viewerIds) {
      void sendOfferToViewer(viewerId);
    }
  }, [sendOfferToViewer]);

  const stopPresentation = useCallback(() => {
    const wasPresenting = isPresentingRef.current;
    closeAllPresenterPcs();
    stopLocalMediaResources();
    if (wasPresenting) {
      sendWs({ type: 'training:stop_present' });
    }
  }, [closeAllPresenterPcs, sendWs, stopLocalMediaResources]);

  const handleScreenTrackEnded = useCallback(() => {
    screenStreamRef.current = null;
    setLocalScreenActive(false);
    const hasMic = Boolean(
      micStreamRef.current?.getAudioTracks().some((t) => t.readyState === 'live')
    );
    if (!hasMic) {
      stopPresentation();
      return;
    }
    rebuildOutgoingStream();
    sendWs({
      type: 'training:update_media',
      screenActive: false,
      micActive: !localMicMuted,
    });
    renegotiateAllViewers();
  }, [localMicMuted, rebuildOutgoingStream, renegotiateAllViewers, sendWs, stopPresentation]);

  const startPresentation = async (mode: 'screen_and_mic' | 'screen_only' | 'mic_only') => {
    if (!wsConnected || startingMedia) return;
    setErrorMsg(null);
    setStartingMedia(true);

    let capturedScreen: MediaStream | null = null;
    let capturedMic: MediaStream | null = null;

    try {
      if (mode === 'screen_and_mic' || mode === 'screen_only') {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
          throw new Error(
            'Bildschirmfreigabe wird von diesem Browser oder Gerät nicht unterstützt. Nutze alternativ „Nur Mikrofon“ oder öffne die Seite am Desktop.'
          );
        }
        capturedScreen = await navigator.mediaDevices.getDisplayMedia({
          video: {
            frameRate: { ideal: 24, max: 30 },
            width: { ideal: 1920, max: 1920 },
            height: { ideal: 1080, max: 1080 },
          },
          audio: true,
        });
      }

      if (mode === 'screen_and_mic' || mode === 'mic_only') {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          if (!capturedScreen) {
            throw new Error('Mikrofonzugriff wird von diesem Browser nicht unterstützt.');
          }
        } else {
          try {
            capturedMic = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
              video: false,
            });
          } catch (micErr) {
            if (mode === 'mic_only') {
              throw micErr;
            }
            // Screen capture succeeded, microphone denied -> proceed with screen only & inform user
            setErrorMsg(
              'Mikrofon konnte nicht aktiviert werden – die Bildschirmpräsentation läuft ohne Mikrofon weiter.'
            );
          }
        }
      }

      if (!capturedScreen && !capturedMic) {
        throw new Error('Weder Bildschirm noch Mikrofon wurden freigegeben.');
      }

      // Tear down any previous viewer/presenter session cleanly
      closeViewerPc();
      closeAllPresenterPcs();
      stopLocalMediaResources();

      screenStreamRef.current = capturedScreen;
      micStreamRef.current = capturedMic;

      if (capturedScreen) {
        const videoTrack = capturedScreen.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            handleScreenTrackEnded();
          };
        }
      }

      const built = rebuildOutgoingStream();
      isPresentingRef.current = true;
      setIsPresentingLocal(true);
      setShowPresentationOptions(false);
      setLocalScreenActive(built.hasVideo);
      setLocalMicActive(built.hasMic);
      setLocalMicMuted(false);

      sendWs({
        type: 'training:start_present',
        topic: topicDraft.trim(),
        screenActive: built.hasVideo,
        micActive: built.hasMic,
        takeover: false,
      });
    } catch (err) {
      capturedScreen?.getTracks().forEach((t) => t.stop());
      capturedMic?.getTracks().forEach((t) => t.stop());
      const message =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Freigabe abgebrochen oder vom Browser blockiert. Bitte erlaube Bildschirm- bzw. Mikrofonzugriff.'
          : err instanceof Error
          ? err.message
          : 'Übertragung konnte nicht gestartet werden.';
      setErrorMsg(message);
    } finally {
      setStartingMedia(false);
    }
  };

  const handleToggleScreenWhileLive = async () => {
    if (!isPresentingRef.current) return;
    setErrorMsg(null);
    if (localScreenActive && screenStreamRef.current) {
      // Stop screen share, keep mic if active
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
      setLocalScreenActive(false);
      if (!micStreamRef.current) {
        stopPresentation();
        return;
      }
      rebuildOutgoingStream();
      sendWs({
        type: 'training:update_media',
        screenActive: false,
        micActive: localMicActive && !localMicMuted,
      });
      renegotiateAllViewers();
      return;
    }

    // Start or replace screen share
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setErrorMsg('Bildschirmfreigabe wird von diesem Browser nicht unterstützt.');
        return;
      }
      const nextScreen = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 24, max: 30 } },
        audio: true,
      });
      screenStreamRef.current?.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = nextScreen;
      const vt = nextScreen.getVideoTracks()[0];
      if (vt) {
        vt.onended = () => handleScreenTrackEnded();
      }
      setLocalScreenActive(true);
      rebuildOutgoingStream();
      sendWs({
        type: 'training:update_media',
        screenActive: true,
        micActive: localMicActive && !localMicMuted,
      });
      renegotiateAllViewers();
    } catch (err) {
      if (err instanceof Error && err.name !== 'NotAllowedError') {
        setErrorMsg('Bildschirm konnte nicht geteilt werden.');
      }
    }
  };

  const handleToggleMicWhileLive = async () => {
    if (!isPresentingRef.current) return;
    setErrorMsg(null);

    if (micStreamRef.current && micStreamRef.current.getAudioTracks().length > 0) {
      const nextMuted = !localMicMuted;
      micStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
      setLocalMicMuted(nextMuted);
      sendWs({
        type: 'training:update_media',
        screenActive: localScreenActive,
        micActive: !nextMuted,
      });
      return;
    }

    // Microphone wasn't enabled initially -> capture and add live!
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg('Mikrofon wird von diesem Browser nicht unterstützt.');
        return;
      }
      const nextMic = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      micStreamRef.current = nextMic;
      setLocalMicActive(true);
      setLocalMicMuted(false);
      rebuildOutgoingStream();
      sendWs({
        type: 'training:update_media',
        screenActive: localScreenActive,
        micActive: true,
      });
      renegotiateAllViewers();
    } catch {
      setErrorMsg('Mikrofonzugriff wurde verweigert.');
    }
  };

  const handleUpdateTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPresentingRef.current) return;
    sendWs({
      type: 'training:update_media',
      topic: topicDraft.trim(),
    });
  };

  const handleReceiveOffer = useCallback(
    async (fromPeerId: string, sdp: RTCSessionDescriptionInit) => {
      if (isPresentingRef.current) return;
      closeViewerPc();

      const pc = new RTCPeerConnection(RTC_CONFIG);
      viewerPcRef.current = pc;
      viewerPresenterPeerIdRef.current = fromPeerId;
      viewerPendingIceRef.current = [];
      const incomingStream = new MediaStream();
      remoteStreamRef.current = incomingStream;
      setStreamStatusText('Verbinde mit Live-Übertragung…');

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          event.streams[0].getTracks().forEach((track) => {
            if (!incomingStream.getTracks().some((t) => t.id === track.id)) {
              incomingStream.addTrack(track);
            }
          });
        } else if (!incomingStream.getTracks().some((t) => t.id === event.track.id)) {
          incomingStream.addTrack(event.track);
        }

        const hasV = incomingStream.getVideoTracks().length > 0;
        const hasA = incomingStream.getAudioTracks().length > 0;
        setHasRemoteStream(true);
        setRemoteHasVideo(hasV);
        setRemoteHasAudio(hasA);
        setStreamStatusText('');

        const videoEl = remoteVideoRef.current;
        if (videoEl) {
          if (videoEl.srcObject !== incomingStream) {
            videoEl.srcObject = incomingStream;
          }
          videoEl.volume = viewerVolume;
          videoEl.muted = viewerMuted;
          void videoEl
            .play()
            .then(() => {
              setNeedsAudioUnlock(false);
            })
            .catch(() => {
              // Autoplay blocked with sound -> start muted so video renders and prompt user to unmute
              videoEl.muted = true;
              setNeedsAudioUnlock(true);
              void videoEl.play().catch(() => {});
            });
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'training:rtc_ice',
            targetPeerId: fromPeerId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          setStreamStatusText('');
        } else if (pc.connectionState === 'connecting') {
          setStreamStatusText('Verbinde mit Live-Übertragung…');
        } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
          setStreamStatusText('Verbindung unterbrochen – klicke auf „Stream neu verbinden“.');
        }
      };

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        for (const cand of viewerPendingIceRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        viewerPendingIceRef.current = [];

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        sendWs({
          type: 'training:rtc_answer',
          targetPeerId: fromPeerId,
          sdp: pc.localDescription,
        });
      } catch (err) {
        console.error('Error answering WebRTC offer:', err);
        setStreamStatusText('Stream konnte nicht aufgebaut werden.');
      }
    },
    [closeViewerPc, sendWs, viewerMuted, viewerVolume]
  );

  // Sync viewer audio volume & mute directly onto the video element
  useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el) return;
    el.volume = viewerVolume;
    if (!needsAudioUnlock) {
      el.muted = viewerMuted;
    }
  }, [viewerMuted, viewerVolume, needsAudioUnlock]);

  const handleUnlockAudio = () => {
    const el = remoteVideoRef.current;
    if (!el) return;
    el.muted = false;
    el.volume = viewerVolume > 0 ? viewerVolume : 1;
    setViewerMuted(false);
    setNeedsAudioUnlock(false);
    void el.play().catch(() => {});
  };

  // Connect & maintain /ws/training signaling socket
  useEffect(() => {
    activeRoomIdRef.current = roomId;
    if (!rpToken || !rpUser) {
      setWsConnected(false);
      return;
    }

    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/training`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token: rpToken }));
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data)) as {
            type?: string;
            peerId?: string;
            rooms?: TrainingRoomSummary[];
            snapshot?: TrainingRoomSnapshot;
            roomId?: TrainingRoomId;
            viewerPeerId?: string;
            viewerPeerIds?: string[];
            fromPeerId?: string;
            sdp?: RTCSessionDescriptionInit;
            candidate?: RTCIceCandidateInit;
            message?: TrainingRoomChatMessage;
            error?: string;
            reason?: string;
          };

          if (payload.type === 'training:authed' && payload.peerId) {
            myPeerIdRef.current = payload.peerId;
            setMyPeerId(payload.peerId);
            setWsConnected(true);
            setErrorMsg(null);
            if (Array.isArray(payload.rooms)) {
              onRoomSummariesChangeRef.current?.(payload.rooms);
            }
            ws.send(JSON.stringify({ type: 'training:join', roomId: activeRoomIdRef.current }));
          } else if (payload.type === 'training:rooms:updated' && Array.isArray(payload.rooms)) {
            onRoomSummariesChangeRef.current?.(payload.rooms);
          } else if (payload.type === 'training:room_state' && payload.snapshot) {
            if (payload.snapshot.roomId === activeRoomIdRef.current) {
              setSnapshot(payload.snapshot);
              if (!isPresentingRef.current) {
                setTopicDraft(payload.snapshot.topic || '');
              }
            }
          } else if (payload.type === 'training:chat_message' && payload.message) {
            if (payload.roomId === activeRoomIdRef.current) {
              const incoming = payload.message;
              setSnapshot((prev) => {
                if (prev.messages.some((m) => m.id === incoming.id)) return prev;
                return { ...prev, messages: [...prev.messages, incoming].slice(-60) };
              });
              if (sideTabRef.current !== 'chat') {
                setUnreadChat((c) => c + 1);
              }
            }
          } else if (
            payload.type === 'training:present_started' &&
            Array.isArray(payload.viewerPeerIds)
          ) {
            for (const viewerId of payload.viewerPeerIds) {
              void sendOfferToViewer(viewerId);
            }
          } else if (payload.type === 'training:viewer_joined' && payload.viewerPeerId) {
            if (isPresentingRef.current) {
              void sendOfferToViewer(payload.viewerPeerId);
            }
          } else if (payload.type === 'training:peer_left' && payload.peerId) {
            const pc = presenterPcsRef.current.get(payload.peerId);
            if (pc) {
              try {
                pc.close();
              } catch {
                // ignore
              }
              presenterPcsRef.current.delete(payload.peerId);
              presenterPendingIceRef.current.delete(payload.peerId);
            }
            if (viewerPresenterPeerIdRef.current === payload.peerId) {
              closeViewerPc();
            }
          } else if (payload.type === 'training:present_stopped') {
            if (isPresentingRef.current) {
              closeAllPresenterPcs();
              stopLocalMediaResources();
              if (payload.reason === 'takeover' || payload.reason === 'moderated') {
                setErrorMsg('Die Live-Übertragung wurde von der Moderation beendet.');
              }
            } else {
              closeViewerPc();
            }
          } else if (
            payload.type === 'training:rtc_offer' &&
            payload.fromPeerId &&
            payload.sdp
          ) {
            void handleReceiveOffer(payload.fromPeerId, payload.sdp);
          } else if (
            payload.type === 'training:rtc_answer' &&
            payload.fromPeerId &&
            payload.sdp
          ) {
            const pc = presenterPcsRef.current.get(payload.fromPeerId);
            if (pc) {
              void pc
                .setRemoteDescription(new RTCSessionDescription(payload.sdp))
                .then(async () => {
                  const queued = presenterPendingIceRef.current.get(payload.fromPeerId!) || [];
                  presenterPendingIceRef.current.delete(payload.fromPeerId!);
                  for (const cand of queued) {
                    await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                  }
                })
                .catch(() => {});
            }
          } else if (
            payload.type === 'training:rtc_ice' &&
            payload.fromPeerId &&
            payload.candidate
          ) {
            if (isPresentingRef.current) {
              const pc = presenterPcsRef.current.get(payload.fromPeerId);
              if (pc) {
                if (pc.remoteDescription) {
                  void pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
                } else {
                  const list = presenterPendingIceRef.current.get(payload.fromPeerId) || [];
                  list.push(payload.candidate);
                  presenterPendingIceRef.current.set(payload.fromPeerId, list);
                }
              }
            } else if (
              viewerPcRef.current &&
              viewerPresenterPeerIdRef.current === payload.fromPeerId
            ) {
              if (viewerPcRef.current.remoteDescription) {
                void viewerPcRef.current
                  .addIceCandidate(new RTCIceCandidate(payload.candidate))
                  .catch(() => {});
              } else {
                viewerPendingIceRef.current.push(payload.candidate);
              }
            }
          } else if (payload.type === 'training:error' && payload.error) {
            setErrorMsg(payload.error);
            if (isPresentingRef.current) {
              closeAllPresenterPcs();
              stopLocalMediaResources();
            }
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        wsRef.current = null;
        if (!disposed) {
          reconnectTimerRef.current = window.setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      closeViewerPc();
      closeAllPresenterPcs();
      stopLocalMediaResources();
      if (wsRef.current) {
        try {
          if (wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'training:leave' }));
          }
          wsRef.current.close();
        } catch {
          // ignore
        }
        wsRef.current = null;
      }
    };
  }, [
    rpToken,
    rpUser?.id,
    rpUser?.isTemporary,
    closeAllPresenterPcs,
    closeViewerPc,
    handleReceiveOffer,
    sendOfferToViewer,
    stopLocalMediaResources,
  ]);

  // Handle seamless room switch ("Reinseppen") without dropping WebSocket auth
  useEffect(() => {
    const prev = activeRoomIdRef.current;
    activeRoomIdRef.current = roomId;
    if (prev !== roomId) {
      if (isPresentingRef.current) {
        closeAllPresenterPcs();
        stopLocalMediaResources();
      }
      closeViewerPc();
      setErrorMsg(null);
      setShowPresentationOptions(false);
      setUnreadChat(0);
      setSnapshot({
        roomId,
        topic: '',
        presenterPeerId: null,
        startedAt: null,
        participants: [],
        messages: [],
      });
      sendWs({ type: 'training:join', roomId });
    }
  }, [roomId, closeAllPresenterPcs, closeViewerPc, sendWs, stopLocalMediaResources]);

  const activePresenter = useMemo(
    () => snapshot.participants.find((p) => p.peerId === snapshot.presenterPeerId) || null,
    [snapshot.participants, snapshot.presenterPeerId]
  );

  const myParticipant = useMemo(
    () => snapshot.participants.find((p) => p.peerId === myPeerId) || null,
    [snapshot.participants, myPeerId]
  );

  const sortedParticipants = useMemo(() => {
    return [...snapshot.participants].sort((a, b) => {
      if (a.isPresenting !== b.isPresenting) return a.isPresenting ? -1 : 1;
      if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
      return a.rpName.localeCompare(b.rpName, 'de');
    });
  }, [snapshot.participants]);

  const raisedHandsCount = useMemo(
    () => snapshot.participants.filter((p) => p.handRaised).length,
    [snapshot.participants]
  );

  const handleToggleHand = () => {
    if (!wsConnected) return;
    sendWs({ type: 'training:hand', raised: !myParticipant?.handRaised });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatDraft.trim();
    if (!clean || !wsConnected) return;
    sendWs({ type: 'training:chat', text: clean });
    setChatDraft('');
  };

  const handleClearChat = () => {
    sendWs({ type: 'training:chat_clear' });
  };

  const handleToggleFullscreen = () => {
    const el = stageContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen().catch(() => {});
    }
  };

  if (!rpToken || !rpUser) {
    return (
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
        <Monitor className="w-9 h-9 mx-auto text-slate-400" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          {roomMeta.label} · Anmeldung erforderlich
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          Bitte melde dich mit deinem Mitarbeiter-Konto an, um an Live-Ausbildungen teilzunehmen oder eine Präsentation zu übertragen.
        </p>
        {onRequireLogin && (
          <button
            type="button"
            onClick={onRequireLogin}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors"
          >
            <span>Jetzt anmelden</span>
          </button>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Quick Room Switcher ("Reinseppen") */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                {roomMeta.label}
              </h2>
              {activePresenter && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
                  <Radio className="w-3.5 h-3.5" />
                  <span>LIVE</span>
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{roomMeta.subtitle}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {snapshot.participants.length}{' '}
                {snapshot.participants.length === 1 ? 'Teilnehmer' : 'Teilnehmer'}
              </span>
              {activePresenter && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isTrainingCategory ? 'Ausbilder' : 'Sprecher'}:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {activePresenter.rank ? `${activePresenter.rank} ` : ''}
                      {activePresenter.rpName}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatElapsed(snapshot.startedAt, nowMs)}
                  </span>
                </>
              )}
              {!wsConnected && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                    Verbinde mit Raum-Server…
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Room Segmented Switcher */}
          <div
            role="tablist"
            aria-label="Raum wechseln"
            className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shrink-0 self-start lg:self-auto"
          >
            {switchableRooms.map((room) => {
              const summary = roomSummaries.find((s) => s.roomId === room.id);
              const isCurrent = room.id === roomId;
              return (
                <button
                  key={room.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => onSelectRoom(room.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    isCurrent
                      ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span>{room.shortLabel}</span>
                  {summary?.isLive ? (
                    <span className="font-mono text-[10px] font-bold text-red-600 dark:text-red-400 tabular-nums">
                      LIVE · {summary.participantCount}
                    </span>
                  ) : summary && summary.participantCount > 0 ? (
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {summary.participantCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {snapshot.topic && (
          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Aktuelles Thema:{' '}
              <strong className="text-slate-900 dark:text-white font-semibold">
                {snapshot.topic}
              </strong>
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-3">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="font-medium underline shrink-0"
            >
              Schließen
            </button>
          </div>
        )}
      </section>

      {/* Main Split Workspace: Stage + Participants/Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-stretch">
        {/* Left: Live Presentation Stage & Controls */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          {/* Video / Presentation Canvas */}
          <div
            ref={stageContainerRef}
            className="relative aspect-video w-full bg-slate-950 flex items-center justify-center overflow-hidden"
          >
            {/* Local Presenter Video Preview */}
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-contain ${
                isPresentingLocal && localScreenActive ? 'block' : 'hidden'
              }`}
            />

            {/* Remote Viewer Video/Audio Element */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className={`w-full h-full object-contain ${
                !isPresentingLocal && hasRemoteStream && remoteHasVideo ? 'block' : 'hidden'
              }`}
            />

            {/* Local Presenter: Audio-Only Stage (kein Bildschirm -> BF-Logo sichtbar) */}
            {isPresentingLocal && !localScreenActive && (
              <div className="flex flex-col items-center justify-center text-center px-6 py-8 max-w-md space-y-4">
                {!logoLoadError ? (
                  <img
                    src={BF_LOGO_SRC}
                    alt="Wappen Berufsfeuerwehr Domstadt Köln"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoLoadError(true)}
                    className="h-24 sm:h-32 w-auto object-contain select-none drop-shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-amber-400">
                    {localMicMuted ? <MicOff className="w-7 h-7 text-red-400" /> : <Mic className="w-7 h-7" />}
                  </div>
                )}
                <div className="space-y-1">
                  <div className="text-base font-semibold text-white">
                    {roomMeta.label} · Sprachrunde aktiv
                  </div>
                  <p className="text-xs text-slate-400">
                    Alle im Raum hören dich live – ohne Präsentation. Du kannst jederzeit eine Bildschirmpräsentation starten.
                  </p>
                </div>
                <div className="w-52 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-transform duration-75 origin-left"
                    style={{ transform: `scaleX(${Math.max(0.03, micLevel / 100)})` }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleScreenWhileLive()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs sm:text-sm font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
                >
                  <Monitor className="w-4 h-4" />
                  <span>Präsentation starten</span>
                </button>
              </div>
            )}

            {/* Viewer: Audio-Only Stage (Sprecher ohne Bildschirm -> BF-Logo sichtbar) */}
            {!isPresentingLocal && activePresenter && (!hasRemoteStream || !remoteHasVideo) && (
              <div className="flex flex-col items-center justify-center text-center px-6 py-8 max-w-md space-y-4">
                {!logoLoadError ? (
                  <img
                    src={BF_LOGO_SRC}
                    alt="Wappen Berufsfeuerwehr Domstadt Köln"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoLoadError(true)}
                    className="h-24 sm:h-32 w-auto object-contain select-none drop-shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-amber-400">
                    {activePresenter.screenActive ? (
                      <Monitor className="w-7 h-7" />
                    ) : (
                      <Volume2 className="w-7 h-7" />
                    )}
                  </div>
                )}
                <div className="space-y-1">
                  <div className="text-base font-semibold text-white">
                    {activePresenter.rank ? `${activePresenter.rank} ` : ''}
                    {activePresenter.rpName}{' '}
                    {activePresenter.screenActive ? 'überträgt live' : 'spricht im Raum'}
                  </div>
                  <p className="text-xs text-slate-400">
                    {streamStatusText ||
                      (activePresenter.screenActive
                        ? 'Bildschirmpräsentation wird geladen…'
                        : 'Gesprächsrunde aktiv (ohne Bildschirmpräsentation).')}
                  </p>
                </div>
                {!hasRemoteStream && (
                  <button
                    type="button"
                    onClick={() => sendWs({ type: 'training:watch_request' })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Stream neu anfordern</span>
                  </button>
                )}
              </div>
            )}

            {/* Standby State: Berufsfeuerwehr-Logo + Button "Präsentation starten" (für alle Räume) */}
            {!isPresentingLocal && !activePresenter && (
              <div className="flex flex-col items-center justify-center text-center px-6 py-8 max-w-lg space-y-5">
                {!logoLoadError ? (
                  <img
                    src={BF_LOGO_SRC}
                    alt="Wappen Berufsfeuerwehr Domstadt Köln"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoLoadError(true)}
                    className="h-28 sm:h-36 w-auto object-contain select-none drop-shadow-[0_12px_30px_rgba(0,0,0,0.6)]"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-amber-400">
                    <Monitor className="w-7 h-7" />
                  </div>
                )}

                <div className="space-y-1">
                  <h3 className="text-lg font-semibold text-white">
                    {roomMeta.label}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-400">
                    Berufsfeuerwehr Domstadt Köln · Offener Raum zum Quatschen &amp; Austauschen
                  </p>
                </div>

                {!rpUser.isTemporary && (
                  showPresentationOptions ? (
                    <div className="w-full max-w-md space-y-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4">
                      <input
                        type="text"
                        value={topicDraft}
                        onChange={(e) => setTopicDraft(e.target.value)}
                        maxLength={120}
                        placeholder="Thema (optional, z. B. FwDV 7 oder Dienstbesprechung)"
                        aria-label="Präsentationsthema"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={!wsConnected || startingMedia}
                          onClick={() => void startPresentation('screen_and_mic')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                        >
                          <Monitor className="w-3.5 h-3.5" />
                          <span>{startingMedia ? 'Startet…' : 'Bildschirm + Ton'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={!wsConnected || startingMedia}
                          onClick={() => void startPresentation('screen_only')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Monitor className="w-3.5 h-3.5" />
                          <span>Nur Bildschirm</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowPresentationOptions(false)}
                          className="px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-white transition-colors whitespace-nowrap shrink-0"
                        >
                          Abbrechen
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        disabled={!wsConnected || startingMedia}
                        onClick={() => setShowPresentationOptions(true)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs sm:text-sm font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Monitor className="w-4 h-4" />
                        <span>Präsentation starten</span>
                      </button>
                      <button
                        type="button"
                        disabled={!wsConnected || startingMedia}
                        onClick={() => void startPresentation('mic_only')}
                        className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-xs sm:text-sm font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Mic className="w-4 h-4" />
                        <span>{startingMedia ? 'Verbindet…' : 'Nur Mikrofon'}</span>
                      </button>
                    </div>
                  )
                )}
              </div>
            )}

            {/* Viewer Autoplay Unlock Overlay */}
            {!isPresentingLocal && hasRemoteStream && needsAudioUnlock && (
              <div className="absolute inset-x-0 bottom-4 flex justify-center px-4 pointer-events-none">
                <button
                  type="button"
                  onClick={handleUnlockAudio}
                  className="pointer-events-auto inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-semibold shadow-lg transition-colors"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Ton aktivieren</span>
                </button>
              </div>
            )}

            {/* Live Scrim Overlay (Top-Left Presenter Info when Video is Running) */}
            {(isPresentingLocal || (hasRemoteStream && remoteHasVideo)) && (
              <div className="absolute top-0 inset-x-0 bg-gradient-to-b from-black/75 via-black/30 to-transparent px-4 py-3 flex items-center justify-between gap-2 pointer-events-none">
                <div className="flex items-center gap-2 text-xs text-white min-w-0">
                  <span className="inline-flex items-center gap-1 font-bold text-red-400 shrink-0">
                    <Radio className="w-3.5 h-3.5" />
                    <span>LIVE</span>
                  </span>
                  <span className="text-white/50">·</span>
                  <span className="truncate font-medium">
                    {isPresentingLocal
                      ? 'Deine Übertragung (Vorschau stummgeschaltet)'
                      : `${activePresenter?.rank ? `${activePresenter.rank} ` : ''}${activePresenter?.rpName || 'Ausbilder'}`}
                  </span>
                </div>
                <span className="font-mono text-xs text-white/90 tabular-nums shrink-0">
                  {formatElapsed(snapshot.startedAt, nowMs)}
                </span>
              </div>
            )}
          </div>

          {/* Bottom Stage Control Bar */}
          <div className="p-3.5 sm:px-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
            {isPresentingLocal ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleScreenWhileLive()}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      localScreenActive
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200 hover:bg-amber-500/25'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {localScreenActive ? (
                      <>
                        <MonitorOff className="w-3.5 h-3.5" />
                        <span>Bildschirm stoppen</span>
                      </>
                    ) : (
                      <>
                        <Monitor className="w-3.5 h-3.5" />
                        <span>Bildschirm teilen</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleMicWhileLive()}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      localMicActive && !localMicMuted
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/25'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {localMicActive && !localMicMuted ? (
                      <>
                        <Mic className="w-3.5 h-3.5" />
                        <span>Mikrofon aktiv</span>
                      </>
                    ) : (
                      <>
                        <MicOff className="w-3.5 h-3.5 text-red-500" />
                        <span>{localMicActive ? 'Stummgeschaltet' : 'Mikrofon einschalten'}</span>
                      </>
                    )}
                  </button>

                  {localMicActive && !localMicMuted && (
                    <div
                      title="Mikrofonpegel"
                      className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                    >
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">Pegel</span>
                      <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-transform duration-75 origin-left"
                          style={{ transform: `scaleX(${Math.max(0.05, micLevel / 100)})` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <form onSubmit={handleUpdateTopic} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={topicDraft}
                      onChange={(e) => setTopicDraft(e.target.value)}
                      maxLength={120}
                      placeholder="Thema ändern…"
                      aria-label="Thema aktualisieren"
                      className="w-40 sm:w-48 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
                    >
                      Setzen
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={stopPresentation}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <span>Übertragung beenden</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  {/* Viewer Volume Controls */}
                  <button
                    type="button"
                    disabled={!hasRemoteStream && !activePresenter}
                    onClick={() => {
                      if (needsAudioUnlock) {
                        handleUnlockAudio();
                      } else {
                        setViewerMuted((m) => !m);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
                  >
                    {viewerMuted || needsAudioUnlock ? (
                      <>
                        <VolumeX className="w-3.5 h-3.5 text-red-500" />
                        <span>Ton aus</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Ton an</span>
                      </>
                    )}
                  </button>

                  {activePresenter && (
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={viewerMuted ? 0 : viewerVolume}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setViewerVolume(val);
                        setViewerMuted(val === 0);
                        setNeedsAudioUnlock(false);
                      }}
                      aria-label="Lautstärke"
                      className="w-24 accent-amber-500"
                    />
                  )}

                  <button
                    type="button"
                    disabled={!wsConnected}
                    onClick={handleToggleHand}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      myParticipant?.handRaised
                        ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Hand className="w-3.5 h-3.5" />
                    <span>{myParticipant?.handRaised ? 'Hand senken' : 'Melden'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activePresenter && (
                    <button
                      type="button"
                      onClick={() => sendWs({ type: 'training:watch_request' })}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Neu verbinden</span>
                    </button>
                  )}

                  {activePresenter && canModerate && (
                    <button
                      type="button"
                      onClick={() => sendWs({ type: 'training:stop_present' })}
                      title="Laufende Übertragung als Moderation beenden"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 text-xs font-medium text-red-700 dark:text-red-300 whitespace-nowrap"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>Moderation: Stopp</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleToggleFullscreen}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
                  >
                    {isFullscreen ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>Verkleinern</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Vollbild</span>
                      </>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Right: Participants & Room Q&A Chat */}
        <aside className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[380px] max-h-[560px] lg:max-h-none overflow-hidden">
          <div className="p-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setSideTab('participants')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  sideTab === 'participants'
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Teilnehmer ({snapshot.participants.length})</span>
                {raisedHandsCount > 0 && (
                  <span className="font-mono text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                    · {raisedHandsCount}✋
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSideTab('chat')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  sideTab === 'chat'
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Raum-Chat</span>
                {unreadChat > 0 && (
                  <span className="font-mono text-[10px] font-bold text-red-600 dark:text-red-400 tabular-nums">
                    ({unreadChat})
                  </span>
                )}
              </button>
            </div>
          </div>

          {sideTab === 'participants' ? (
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
              {sortedParticipants.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Verbinde mit {roomMeta.label}…
                </div>
              ) : (
                sortedParticipants.map((p) => {
                  const isMe = p.peerId === myPeerId;
                  return (
                    <div
                      key={p.peerId}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {p.rpName}
                          {isMe ? ' (Du)' : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {p.rank ? `${p.rank} · ` : ''}
                          {p.org === 'ukk' ? 'UKK' : 'BF'}
                          {p.isPresenting ? ' · Überträgt' : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {p.handRaised && (
                          <span
                            title="Hat sich gemeldet"
                            className="text-amber-600 dark:text-amber-400"
                          >
                            <Hand className="w-3.5 h-3.5" />
                          </span>
                        )}
                        {p.isPresenting && p.screenActive && (
                          <span title="Teilt Bildschirm" className="text-red-600 dark:text-red-400">
                            <Monitor className="w-3.5 h-3.5" />
                          </span>
                        )}
                        {p.isPresenting && p.micActive && (
                          <span title="Mikrofon aktiv" className="text-emerald-600 dark:text-emerald-400">
                            <Mic className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {snapshot.messages.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    Noch keine Nachrichten in {roomMeta.shortLabel}. Schreib eine Nachricht an alle im Raum.
                  </div>
                ) : (
                  snapshot.messages.map((msg) => {
                    const timeStr = new Date(msg.createdAt).toLocaleTimeString('de-DE', {
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    return (
                      <div
                        key={msg.id}
                        className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 px-3 py-2 space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {msg.senderRank ? `${msg.senderRank} ` : ''}
                            {msg.senderName}
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                            {timeStr}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <form
                onSubmit={handleSendChat}
                className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  maxLength={500}
                  placeholder="Frage oder Hinweis schreiben…"
                  aria-label="Nachricht im Ausbildungsraum"
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="submit"
                  disabled={!chatDraft.trim() || !wsConnected}
                  title="Senden"
                  aria-label="Nachricht senden"
                  className="p-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 transition-colors shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
                {(isPresentingLocal || canModerate) && snapshot.messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearChat}
                    title="Raum-Chat leeren"
                    aria-label="Raum-Chat leeren"
                    className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
