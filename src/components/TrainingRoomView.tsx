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
  getUserOrgShortLabel,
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

type PresentationStreamMode = 'relay' | 'webrtc';

const BF_LOGO_SRC = '/assets/aistudio/ElevenLabs_Background_removal_c995a961.png';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
  iceCandidatePoolSize: 4,
};

function getVideoEncodingLimits(viewerCount: number): {
  maxBitrate: number;
  maxFramerate: number;
} {
  if (viewerCount <= 2) return { maxBitrate: 1_200_000, maxFramerate: 15 };
  if (viewerCount <= 5) return { maxBitrate: 800_000, maxFramerate: 12 };
  if (viewerCount <= 10) return { maxBitrate: 500_000, maxFramerate: 10 };
  return { maxBitrate: 350_000, maxFramerate: 8 };
}

async function applySenderEncodingLimits(
  pc: RTCPeerConnection,
  viewerCount: number
): Promise<void> {
  if (pc.connectionState === 'closed' || pc.signalingState === 'closed') return;
  const { maxBitrate, maxFramerate } = getVideoEncodingLimits(viewerCount);
  const senders = pc.getSenders();
  for (const sender of senders) {
    if (!sender.track || sender.track.kind !== 'video') continue;
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      params.encodings[0] = {
        ...params.encodings[0],
        maxBitrate,
        maxFramerate,
      };
      (params as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference =
        'maintain-resolution';
      await sender.setParameters(params);
    } catch {
      // Some browsers restrict setParameters depending on negotiation state
    }
  }
}

async function capturePresentationDisplay(
  includeSystemAudio: boolean,
  mode: PresentationStreamMode
): Promise<MediaStream> {
  const videoConstraints: MediaTrackConstraints =
    mode === 'webrtc'
      ? {
          frameRate: { ideal: 15, max: 20 },
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
        }
      : {
          frameRate: { ideal: 10, max: 15 },
          width: { ideal: 1280, max: 1920 },
          height: { ideal: 720, max: 1080 },
        };

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: videoConstraints,
      audio: includeSystemAudio,
    });
  } catch (err) {
    const errName = err instanceof Error ? err.name : '';
    if (errName === 'NotAllowedError' || errName === 'AbortError') {
      throw err;
    }
    if (includeSystemAudio) {
      // Retry without system/tab audio in case Windows WASAPI loopback rejects capture
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: videoConstraints,
        audio: false,
      });
    } else {
      throw err;
    }
  }

  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack) {
    try {
      if ('contentHint' in videoTrack) {
        videoTrack.contentHint = 'detail';
      }
    } catch {
      // ignore unsupported contentHint
    }
  }
  return stream;
}

function encodeCanvasFrame(canvas: HTMLCanvasElement, quality: number): string | null {
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp;base64,')) {
      return webp;
    }
  } catch {
    // fallback to jpeg below
  }
  try {
    const jpeg = canvas.toDataURL('image/jpeg', quality);
    if (jpeg.startsWith('data:image/jpeg;base64,')) {
      return jpeg;
    }
  } catch {
    // ignore
  }
  return null;
}

function computeFastCanvasSignature(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): string {
  try {
    // Sample a tiny 16x9 patch across the frame using cheap getImageData on a 1px strip or sparse reads
    // To avoid GPU readback overhead, read a tiny downscaled signature from a 16x9 scratch canvas
    const data = ctx.getImageData(0, 0, width, height).data;
    const stepX = Math.max(1, Math.floor(width / 16));
    const stepY = Math.max(1, Math.floor(height / 9));
    let hash1 = 2166136261;
    let hash2 = 0;
    for (let y = 0; y < height; y += stepY) {
      for (let x = 0; x < width; x += stepX) {
        const idx = (y * width + x) * 4;
        // Quantize to 16-level buckets to ignore minor subpixel noise
        const r = data[idx] >> 4;
        const g = data[idx + 1] >> 4;
        const b = data[idx + 2] >> 4;
        const v = (r << 8) | (g << 4) | b;
        hash1 = Math.imul(hash1 ^ v, 16777619);
        hash2 = (hash2 + v) | 0;
      }
    }
    return `${width}x${height}:${hash1 >>> 0}:${hash2}`;
  } catch {
    return `${Date.now()}`;
  }
}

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
  const allowedRoomIdsKey = allowedRoomIds ? allowedRoomIds.join(',') : '';
  const switchableRooms = useMemo(() => {
    const allowedSet = allowedRoomIdsKey ? new Set(allowedRoomIdsKey.split(',')) : null;
    const base = allowedSet
      ? TRAINING_ROOMS.filter((r) => allowedSet.has(r.id))
      : TRAINING_ROOMS.filter((r) => r.category === roomMeta.category);
    return base.length > 0 ? base : [roomMeta];
  }, [allowedRoomIdsKey, roomMeta]);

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
  const [streamMode, setStreamMode] = useState<PresentationStreamMode>('relay');
  const [includeSystemAudio, setIncludeSystemAudio] = useState(false);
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
  const [remoteVideoReady, setRemoteVideoReady] = useState(false);
  const [remoteHasAudio, setRemoteHasAudio] = useState(false);
  const [remoteRelayFrame, setRemoteRelayFrame] = useState<string | null>(null);
  const [viewerMuted, setViewerMuted] = useState(false);
  const [viewerVolume, setViewerVolume] = useState(1);
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);
  const [streamStatusText, setStreamStatusText] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Side panel state
  const [sideTab, setSideTab] = useState<'participants' | 'chat'>('participants');
  const [chatDraft, setChatDraft] = useState('');
  const [unreadChat, setUnreadChat] = useState(0);

  // Refs for WebSocket & WebRTC (kept stable so WS never tears down on UI state changes)
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const keepaliveTimerRef = useRef<number | null>(null);
  const myPeerIdRef = useRef<string | null>(null);
  const activeRoomIdRef = useRef<TrainingRoomId>(roomId);
  const isPresentingRef = useRef(false);
  const onRoomSummariesChangeRef = useRef(onRoomSummariesChange);
  const sideTabRef = useRef(sideTab);
  const snapshotRef = useRef<TrainingRoomSnapshot>(snapshot);
  const topicDraftRef = useRef(topicDraft);
  const streamModeRef = useRef<PresentationStreamMode>(streamMode);
  const viewerMutedRef = useRef(viewerMuted);
  const viewerVolumeRef = useRef(viewerVolume);
  const localScreenActiveRef = useRef(localScreenActive);
  const localMicActiveRef = useRef(localMicActive);
  const localMicMutedRef = useRef(localMicMuted);
  const viewerOfferEpochRef = useRef(0);
  const viewerReconnectAttemptsRef = useRef(0);
  const viewerRecoveryTimerRef = useRef<number | null>(null);
  const offerStaggerTimersRef = useRef<number[]>([]);

  // Offscreen canvas frame-relay refs (CPU-lightweight, GPU-safe, NAT-proof)
  const relayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const relayTimerRef = useRef<number | null>(null);
  const lastFrameSignatureRef = useRef<string>('');
  const lastFrameSentAtRef = useRef<number>(0);

  // Media streams & Audio mixing refs
  const screenStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const mixedAudioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const outgoingRtcStreamRef = useRef<MediaStream | null>(null);
  const localPreviewTrackIdRef = useRef<string | null>(null);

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
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const canModerate = Boolean(
    rpUser &&
      !rpUser.isTemporary &&
      (isAdminOrHigher(rpUser.role) ||
        hasSg1Access(rpUser.role, rpUser.sgMemberships) ||
        (roomId === 'raum_sg2' && hasSg2Access(rpUser.role, rpUser.sgMemberships)) ||
        (roomId === 'raum_sg3' && hasSg3Access(rpUser.role, rpUser.sgMemberships)))
  );

  // Prevent background PWA / Service Worker / App-Version auto-reloads while user is in a room
  useEffect(() => {
    const win = window as Window & { __bfActiveTrainingRoomCount?: number };
    win.__bfActiveTrainingRoomCount = (win.__bfActiveTrainingRoomCount || 0) + 1;
    return () => {
      win.__bfActiveTrainingRoomCount = Math.max(0, (win.__bfActiveTrainingRoomCount || 1) - 1);
    };
  }, []);

  useEffect(() => {
    onRoomSummariesChangeRef.current = onRoomSummariesChange;
  }, [onRoomSummariesChange]);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    topicDraftRef.current = topicDraft;
  }, [topicDraft]);

  useEffect(() => {
    streamModeRef.current = streamMode;
  }, [streamMode]);

  useEffect(() => {
    viewerMutedRef.current = viewerMuted;
  }, [viewerMuted]);

  useEffect(() => {
    viewerVolumeRef.current = viewerVolume;
  }, [viewerVolume]);

  useEffect(() => {
    localScreenActiveRef.current = localScreenActive;
  }, [localScreenActive]);

  useEffect(() => {
    localMicActiveRef.current = localMicActive;
  }, [localMicActive]);

  useEffect(() => {
    localMicMutedRef.current = localMicMuted;
  }, [localMicMuted]);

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
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // ignore transient socket errors
      }
    }
  }, []);

  const stopMicMeter = useCallback(() => {
    if (analyserRafRef.current !== null) {
      window.cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const stopScreenRelayLoop = useCallback(() => {
    if (relayTimerRef.current !== null) {
      window.clearInterval(relayTimerRef.current);
      relayTimerRef.current = null;
    }
    lastFrameSignatureRef.current = '';
    lastFrameSentAtRef.current = 0;
  }, []);

  const clearOfferStaggerTimers = useCallback(() => {
    for (const timerId of offerStaggerTimersRef.current) {
      window.clearTimeout(timerId);
    }
    offerStaggerTimersRef.current = [];
  }, []);

  const captureAndSendRelayFrame = useCallback(
    (forceSend = false) => {
      if (!isPresentingRef.current || !localScreenActiveRef.current) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      // Backpressure protection: skip frame if upload socket buffer is busy
      if (ws.bufferedAmount > 400_000) return;

      const videoEl = localVideoRef.current;
      if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
        return;
      }

      const maxW = streamModeRef.current === 'relay' ? 1280 : 960;
      const maxH = streamModeRef.current === 'relay' ? 720 : 540;
      const srcW = videoEl.videoWidth;
      const srcH = videoEl.videoHeight;
      const scale = Math.min(1, maxW / srcW, maxH / srcH);
      const targetW = Math.max(2, Math.round((srcW * scale) / 2) * 2);
      const targetH = Math.max(2, Math.round((srcH * scale) / 2) * 2);

      let canvas = relayCanvasRef.current;
      if (!canvas) {
        canvas = document.createElement('canvas');
        relayCanvasRef.current = canvas;
      }
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
      if (!ctx) return;
      ctx.drawImage(videoEl, 0, 0, targetW, targetH);

      const now = Date.now();
      const sig = computeFastCanvasSignature(ctx, targetW, targetH);
      const isStatic = sig === lastFrameSignatureRef.current;
      const msSinceLast = now - lastFrameSentAtRef.current;
      if (!forceSend && isStatic && msSinceLast < 4000) {
        return;
      }

      const quality = streamModeRef.current === 'relay' ? 0.72 : 0.62;
      let frameDataUrl = encodeCanvasFrame(canvas, quality);
      if (!frameDataUrl) return;
      // If a complex photo exceeds size budget, re-encode slightly smaller
      if (frameDataUrl.length > 520_000) {
        frameDataUrl = encodeCanvasFrame(canvas, 0.5);
        if (!frameDataUrl || frameDataUrl.length > 850_000) return;
      }

      lastFrameSignatureRef.current = sig;
      lastFrameSentAtRef.current = now;
      sendWs({
        type: 'training:screen_frame',
        frameDataUrl,
      });
    },
    [sendWs]
  );

  const startScreenRelayLoop = useCallback(() => {
    stopScreenRelayLoop();
    // In default 'relay' mode: adaptive ~3.3 fps (fast & razor-sharp for presentations, minimal CPU/GPU)
    // In 'webrtc' mode: lightweight 0.8 fps server backup for viewers behind strict NAT/firewalls
    const intervalMs = streamModeRef.current === 'relay' ? 300 : 1200;
    window.setTimeout(() => {
      captureAndSendRelayFrame(true);
    }, 250);
    relayTimerRef.current = window.setInterval(() => {
      captureAndSendRelayFrame(false);
    }, intervalMs);
  }, [captureAndSendRelayFrame, stopScreenRelayLoop]);

  const closeViewerPc = useCallback((clearRelay = true) => {
    viewerOfferEpochRef.current += 1;
    if (viewerRecoveryTimerRef.current !== null) {
      window.clearTimeout(viewerRecoveryTimerRef.current);
      viewerRecoveryTimerRef.current = null;
    }
    if (viewerPcRef.current) {
      try {
        viewerPcRef.current.ontrack = null;
        viewerPcRef.current.onicecandidate = null;
        viewerPcRef.current.onconnectionstatechange = null;
        viewerPcRef.current.oniceconnectionstatechange = null;
        viewerPcRef.current.close();
      } catch {
        // ignore
      }
      viewerPcRef.current = null;
    }
    viewerPresenterPeerIdRef.current = null;
    viewerPendingIceRef.current = [];
    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => {
        track.onended = null;
        track.onmute = null;
        track.onunmute = null;
      });
      remoteStreamRef.current = null;
    }
    if (remoteVideoRef.current) {
      try {
        remoteVideoRef.current.pause();
      } catch {
        // ignore
      }
      remoteVideoRef.current.srcObject = null;
    }
    if (remoteAudioRef.current) {
      try {
        remoteAudioRef.current.pause();
      } catch {
        // ignore
      }
      remoteAudioRef.current.srcObject = null;
    }
    setHasRemoteStream(false);
    setRemoteHasVideo(false);
    setRemoteVideoReady(false);
    setRemoteHasAudio(false);
    setNeedsAudioUnlock(false);
    if (clearRelay) {
      setRemoteRelayFrame(null);
      setStreamStatusText('');
    }
  }, []);

  const closeAllPresenterPcs = useCallback(() => {
    clearOfferStaggerTimers();
    for (const pc of presenterPcsRef.current.values()) {
      try {
        pc.onicecandidate = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        pc.close();
      } catch {
        // ignore
      }
    }
    presenterPcsRef.current.clear();
    presenterPendingIceRef.current.clear();
  }, [clearOfferStaggerTimers]);

  const stopLocalMediaResources = useCallback(() => {
    stopMicMeter();
    stopScreenRelayLoop();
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
    outgoingRtcStreamRef.current = null;
    localPreviewTrackIdRef.current = null;
    if (localVideoRef.current) {
      try {
        localVideoRef.current.pause();
      } catch {
        // ignore
      }
      localVideoRef.current.srcObject = null;
    }
    isPresentingRef.current = false;
    setIsPresentingLocal(false);
    setLocalScreenActive(false);
    setLocalMicActive(false);
    setLocalMicMuted(false);
  }, [stopMicMeter, stopScreenRelayLoop]);

  const attachLocalPreviewTrack = useCallback((videoTrack: MediaStreamTrack | null) => {
    const el = localVideoRef.current;
    if (!el) return;
    if (!videoTrack || videoTrack.readyState !== 'live') {
      localPreviewTrackIdRef.current = null;
      if (el.srcObject) {
        el.srcObject = null;
      }
      return;
    }
    if (localPreviewTrackIdRef.current !== videoTrack.id || !el.srcObject) {
      localPreviewTrackIdRef.current = videoTrack.id;
      el.srcObject = new MediaStream([videoTrack]);
    }
    void el.play().catch(() => {});
  }, []);

  const rebuildOutgoingStream = useCallback(
    (modeOverride?: PresentationStreamMode) => {
      stopMicMeter();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      mixedAudioDestRef.current = null;

      const activeMode = modeOverride || streamModeRef.current;
      const screenStream = screenStreamRef.current;
      const micStream = micStreamRef.current;
      const videoTrack = screenStream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
      const screenAudioTracks =
        screenStream?.getAudioTracks().filter((t) => t.readyState === 'live') || [];
      const micAudioTracks = micStream?.getAudioTracks().filter((t) => t.readyState === 'live') || [];

      const rtcStream = new MediaStream();
      // Only send video through WebRTC when explicitly in 'webrtc' video mode.
      // In default 'relay' mode, video travels 100% via server-relayed frames (zero GPU encoder load!).
      if (videoTrack && activeMode === 'webrtc') {
        rtcStream.addTrack(videoTrack);
      }

      if (micAudioTracks.length > 0 || screenAudioTracks.length > 0) {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx && (micAudioTracks.length > 0 || screenAudioTracks.length > 1)) {
            const ctx = new AudioCtx();
            if (ctx.state === 'suspended') {
              void ctx.resume().catch(() => {});
            }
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

            dest.stream.getAudioTracks().forEach((t) => rtcStream.addTrack(t));
          } else {
            const firstAudio = micAudioTracks[0] || screenAudioTracks[0];
            if (firstAudio) rtcStream.addTrack(firstAudio);
          }
        } catch {
          const firstAudio = micAudioTracks[0] || screenAudioTracks[0];
          if (firstAudio) rtcStream.addTrack(firstAudio);
        }
      }

      outgoingRtcStreamRef.current = rtcStream;
      attachLocalPreviewTrack(videoTrack);

      return {
        rtcStream,
        hasRtcTracks: rtcStream.getTracks().length > 0,
        hasVideo: Boolean(videoTrack),
        hasAudio: micAudioTracks.some((t) => t.enabled) || screenAudioTracks.length > 0,
        hasMic: micAudioTracks.length > 0,
      };
    },
    [attachLocalPreviewTrack, stopMicMeter]
  );

  const rescaleAllPresenterEncodings = useCallback(() => {
    if (streamModeRef.current !== 'webrtc') return;
    const count = Math.max(1, presenterPcsRef.current.size);
    for (const pc of presenterPcsRef.current.values()) {
      if (pc.connectionState !== 'closed') {
        void applySenderEncodingLimits(pc, count);
      }
    }
  }, []);

  const sendOfferToViewer = useCallback(
    async (viewerPeerId: string) => {
      if (!isPresentingRef.current || !outgoingRtcStreamRef.current) return;
      const liveTracks = outgoingRtcStreamRef.current
        .getTracks()
        .filter((t) => t.readyState === 'live');
      if (liveTracks.length === 0) {
        // Screen-only in Server-Relay mode needs zero WebRTC peer connections!
        return;
      }

      const existing = presenterPcsRef.current.get(viewerPeerId);
      if (existing) {
        try {
          existing.onicecandidate = null;
          existing.onconnectionstatechange = null;
          existing.oniceconnectionstatechange = null;
          existing.close();
        } catch {
          // ignore
        }
        presenterPcsRef.current.delete(viewerPeerId);
      }
      presenterPendingIceRef.current.delete(viewerPeerId);

      const pc = new RTCPeerConnection(RTC_CONFIG);
      presenterPcsRef.current.set(viewerPeerId, pc);

      const stream = outgoingRtcStreamRef.current;
      liveTracks.forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.onicecandidate = (event) => {
        if (event.candidate && presenterPcsRef.current.get(viewerPeerId) === pc) {
          sendWs({
            type: 'training:rtc_ice',
            targetPeerId: viewerPeerId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'connected') {
          if (streamModeRef.current === 'webrtc') {
            void applySenderEncodingLimits(pc, Math.max(1, presenterPcsRef.current.size));
          }
        } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          if (presenterPcsRef.current.get(viewerPeerId) === pc) {
            presenterPcsRef.current.delete(viewerPeerId);
            presenterPendingIceRef.current.delete(viewerPeerId);
            rescaleAllPresenterEncodings();
          }
        }
      };

      try {
        const offer = await pc.createOffer();
        if (presenterPcsRef.current.get(viewerPeerId) !== pc) return;
        await pc.setLocalDescription(offer);
        if (presenterPcsRef.current.get(viewerPeerId) !== pc) return;
        sendWs({
          type: 'training:rtc_offer',
          targetPeerId: viewerPeerId,
          sdp: pc.localDescription,
        });
        if (streamModeRef.current === 'webrtc') {
          const estimatedViewers = Math.max(
            presenterPcsRef.current.size,
            Math.max(1, snapshotRef.current.participants.length - 1)
          );
          void applySenderEncodingLimits(pc, estimatedViewers);
          rescaleAllPresenterEncodings();
        }
      } catch (err) {
        console.error('Failed to create offer for viewer:', err);
      }
    },
    [rescaleAllPresenterEncodings, sendWs]
  );

  const scheduleStaggeredOffers = useCallback(
    (viewerIds: string[]) => {
      clearOfferStaggerTimers();
      if (!outgoingRtcStreamRef.current || outgoingRtcStreamRef.current.getTracks().length === 0) {
        return;
      }
      viewerIds.forEach((viewerId, idx) => {
        const delayMs = idx * 140;
        if (delayMs === 0) {
          void sendOfferToViewer(viewerId);
        } else {
          const id = window.setTimeout(() => {
            if (isPresentingRef.current) {
              void sendOfferToViewer(viewerId);
            }
          }, delayMs);
          offerStaggerTimersRef.current.push(id);
        }
      });
    },
    [clearOfferStaggerTimers, sendOfferToViewer]
  );

  const renegotiateAllViewers = useCallback(() => {
    const hasRtcTracks = Boolean(
      outgoingRtcStreamRef.current?.getTracks().some((t) => t.readyState === 'live')
    );
    if (!hasRtcTracks) {
      closeAllPresenterPcs();
      return;
    }
    const roomViewerIds = snapshotRef.current.participants
      .map((p) => p.peerId)
      .filter((id) => id && id !== myPeerIdRef.current);
    const activePcIds = Array.from(presenterPcsRef.current.keys());
    const allViewerIds = Array.from(new Set([...roomViewerIds, ...activePcIds]));
    scheduleStaggeredOffers(allViewerIds);
  }, [closeAllPresenterPcs, scheduleStaggeredOffers]);

  const stopPresentation = useCallback(() => {
    const wasPresenting = isPresentingRef.current;
    closeAllPresenterPcs();
    stopLocalMediaResources();
    if (wasPresenting) {
      sendWs({ type: 'training:stop_present' });
    }
  }, [closeAllPresenterPcs, sendWs, stopLocalMediaResources]);

  const handleScreenTrackEnded = useCallback(() => {
    stopScreenRelayLoop();
    screenStreamRef.current = null;
    localScreenActiveRef.current = false;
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
      micActive: localMicActiveRef.current && !localMicMutedRef.current,
      streamMode: streamModeRef.current,
    });
    renegotiateAllViewers();
  }, [rebuildOutgoingStream, renegotiateAllViewers, sendWs, stopPresentation, stopScreenRelayLoop]);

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
        const wantTabAudio = mode === 'screen_and_mic' && includeSystemAudio;
        capturedScreen = await capturePresentationDisplay(wantTabAudio, streamModeRef.current);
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
      closeViewerPc(true);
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
      localScreenActiveRef.current = built.hasVideo;
      localMicActiveRef.current = built.hasMic;
      localMicMutedRef.current = false;

      setIsPresentingLocal(true);
      setShowPresentationOptions(false);
      setLocalScreenActive(built.hasVideo);
      setLocalMicActive(built.hasMic);
      setLocalMicMuted(false);

      if (built.hasVideo) {
        startScreenRelayLoop();
      }

      sendWs({
        type: 'training:start_present',
        topic: topicDraftRef.current.trim(),
        screenActive: built.hasVideo,
        micActive: built.hasMic,
        streamMode: streamModeRef.current,
        takeover: false,
      });
    } catch (err) {
      capturedScreen?.getTracks().forEach((t) => t.stop());
      capturedMic?.getTracks().forEach((t) => t.stop());
      const message =
        err instanceof Error && (err.name === 'NotAllowedError' || err.name === 'AbortError')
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
      stopScreenRelayLoop();
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
      localScreenActiveRef.current = false;
      setLocalScreenActive(false);
      if (!micStreamRef.current) {
        stopPresentation();
        return;
      }
      rebuildOutgoingStream();
      sendWs({
        type: 'training:update_media',
        screenActive: false,
        micActive: localMicActiveRef.current && !localMicMutedRef.current,
        streamMode: streamModeRef.current,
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
      const nextScreen = await capturePresentationDisplay(includeSystemAudio, streamModeRef.current);
      screenStreamRef.current?.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = nextScreen;
      const vt = nextScreen.getVideoTracks()[0];
      if (vt) {
        vt.onended = () => handleScreenTrackEnded();
      }
      localScreenActiveRef.current = true;
      setLocalScreenActive(true);
      rebuildOutgoingStream();
      startScreenRelayLoop();
      sendWs({
        type: 'training:update_media',
        screenActive: true,
        micActive: localMicActiveRef.current && !localMicMutedRef.current,
        streamMode: streamModeRef.current,
      });
      renegotiateAllViewers();
    } catch (err) {
      if (err instanceof Error && err.name !== 'NotAllowedError' && err.name !== 'AbortError') {
        setErrorMsg('Bildschirm konnte nicht geteilt werden.');
      }
    }
  };

  const handleSwitchStreamModeLive = (nextMode: PresentationStreamMode) => {
    if (nextMode === streamModeRef.current) return;
    streamModeRef.current = nextMode;
    setStreamMode(nextMode);
    if (!isPresentingRef.current) return;
    rebuildOutgoingStream(nextMode);
    if (localScreenActiveRef.current) {
      startScreenRelayLoop();
    }
    sendWs({
      type: 'training:update_media',
      screenActive: localScreenActiveRef.current,
      micActive: localMicActiveRef.current && !localMicMutedRef.current,
      streamMode: nextMode,
    });
    renegotiateAllViewers();
  };

  const handleToggleMicWhileLive = async () => {
    if (!isPresentingRef.current) return;
    setErrorMsg(null);

    if (micStreamRef.current && micStreamRef.current.getAudioTracks().length > 0) {
      const nextMuted = !localMicMuted;
      micStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
      localMicMutedRef.current = nextMuted;
      setLocalMicMuted(nextMuted);
      sendWs({
        type: 'training:update_media',
        screenActive: localScreenActiveRef.current,
        micActive: !nextMuted,
        streamMode: streamModeRef.current,
      });
      return;
    }

    // Microphone wasn't enabled initially -> capture and add live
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
      localMicActiveRef.current = true;
      localMicMutedRef.current = false;
      setLocalMicActive(true);
      setLocalMicMuted(false);
      rebuildOutgoingStream();
      sendWs({
        type: 'training:update_media',
        screenActive: localScreenActiveRef.current,
        micActive: true,
        streamMode: streamModeRef.current,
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

  const tryPlayRemoteMedia = useCallback(() => {
    const stream = remoteStreamRef.current;
    if (!stream) return;

    const liveVideoTracks = stream.getVideoTracks().filter((t) => t.readyState === 'live');
    const liveAudioTracks = stream.getAudioTracks().filter((t) => t.readyState === 'live');

    if (liveVideoTracks.length > 0 && remoteVideoRef.current) {
      const videoEl = remoteVideoRef.current;
      if (videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }
      // Pause separate audio element to prevent double audio playback
      if (remoteAudioRef.current && remoteAudioRef.current.srcObject) {
        remoteAudioRef.current.srcObject = null;
      }
      videoEl.volume = viewerVolumeRef.current;
      videoEl.muted = viewerMutedRef.current;
      void videoEl
        .play()
        .then(() => {
          setNeedsAudioUnlock(false);
        })
        .catch(() => {
          videoEl.muted = true;
          setNeedsAudioUnlock(true);
          void videoEl.play().catch(() => {});
        });
    } else if (liveAudioTracks.length > 0 && remoteAudioRef.current) {
      const audioEl = remoteAudioRef.current;
      if (audioEl.srcObject !== stream) {
        audioEl.srcObject = stream;
      }
      audioEl.volume = viewerVolumeRef.current;
      audioEl.muted = viewerMutedRef.current;
      void audioEl
        .play()
        .then(() => {
          setNeedsAudioUnlock(false);
        })
        .catch(() => {
          setNeedsAudioUnlock(true);
        });
    }
  }, []);

  const handleReceiveOffer = useCallback(
    async (fromPeerId: string, sdp: RTCSessionDescriptionInit) => {
      if (isPresentingRef.current) return;
      // Keep any existing server-relay screen frame visible while WebRTC negotiates!
      closeViewerPc(false);
      const offerEpoch = viewerOfferEpochRef.current;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      viewerPcRef.current = pc;
      viewerPresenterPeerIdRef.current = fromPeerId;
      viewerPendingIceRef.current = [];
      const incomingStream = new MediaStream();
      remoteStreamRef.current = incomingStream;

      const syncRemoteTracks = () => {
        if (viewerPcRef.current !== pc) return;
        const liveVideoTracks = incomingStream
          .getVideoTracks()
          .filter((t) => t.readyState === 'live');
        const liveAudioTracks = incomingStream
          .getAudioTracks()
          .filter((t) => t.readyState === 'live');
        const hasV = liveVideoTracks.length > 0;
        const hasA = liveAudioTracks.length > 0;
        setHasRemoteStream(hasV || hasA);
        setRemoteHasVideo(hasV);
        setRemoteHasAudio(hasA);
        if (!hasV) {
          setRemoteVideoReady(false);
        }
        tryPlayRemoteMedia();
      };

      pc.ontrack = (event) => {
        if (viewerPcRef.current !== pc) return;
        const tracksToAdd =
          event.streams && event.streams[0]
            ? event.streams[0].getTracks()
            : [event.track];

        for (const track of tracksToAdd) {
          if (!incomingStream.getTracks().some((t) => t.id === track.id)) {
            incomingStream.addTrack(track);
          }
          track.onunmute = () => {
            if (viewerPcRef.current !== pc) return;
            syncRemoteTracks();
          };
          track.onended = () => {
            if (viewerPcRef.current !== pc) return;
            incomingStream.removeTrack(track);
            syncRemoteTracks();
          };
        }

        setStreamStatusText('');
        syncRemoteTracks();
      };

      pc.onicecandidate = (event) => {
        if (event.candidate && viewerPcRef.current === pc) {
          sendWs({
            type: 'training:rtc_ice',
            targetPeerId: fromPeerId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      const scheduleViewerRecovery = () => {
        if (viewerPcRef.current !== pc || isPresentingRef.current) return;
        if (viewerRecoveryTimerRef.current !== null) return;
        if (viewerReconnectAttemptsRef.current >= 2) {
          // Don't show scary disconnect error if Server-Relay screen is already displaying fine!
          return;
        }
        viewerReconnectAttemptsRef.current += 1;
        viewerRecoveryTimerRef.current = window.setTimeout(() => {
          viewerRecoveryTimerRef.current = null;
          if (!isPresentingRef.current && snapshotRef.current.presenterPeerId) {
            sendWs({ type: 'training:watch_request' });
          }
        }, 2000 * viewerReconnectAttemptsRef.current);
      };

      pc.onconnectionstatechange = () => {
        if (viewerPcRef.current !== pc) return;
        if (pc.connectionState === 'connected') {
          viewerReconnectAttemptsRef.current = 0;
          setStreamStatusText('');
          tryPlayRemoteMedia();
        } else if (pc.connectionState === 'failed') {
          scheduleViewerRecovery();
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (viewerPcRef.current !== pc) return;
        if (pc.iceConnectionState === 'failed') {
          scheduleViewerRecovery();
        }
      };

      try {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        if (viewerOfferEpochRef.current !== offerEpoch || viewerPcRef.current !== pc) return;

        for (const cand of viewerPendingIceRef.current) {
          await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
        }
        viewerPendingIceRef.current = [];

        const answer = await pc.createAnswer();
        if (viewerOfferEpochRef.current !== offerEpoch || viewerPcRef.current !== pc) return;
        await pc.setLocalDescription(answer);
        sendWs({
          type: 'training:rtc_answer',
          targetPeerId: fromPeerId,
          sdp: pc.localDescription,
        });
      } catch (err) {
        if (viewerOfferEpochRef.current === offerEpoch) {
          console.error('Error answering WebRTC offer:', err);
        }
      }
    },
    [closeViewerPc, sendWs, tryPlayRemoteMedia]
  );

  // Keep latest handlers in refs so WebSocket lifecycle NEVER tears down on state changes
  const handleReceiveOfferRef = useRef(handleReceiveOffer);
  const sendOfferToViewerRef = useRef(sendOfferToViewer);
  const scheduleStaggeredOffersRef = useRef(scheduleStaggeredOffers);
  const rescaleAllPresenterEncodingsRef = useRef(rescaleAllPresenterEncodings);
  const captureAndSendRelayFrameRef = useRef(captureAndSendRelayFrame);

  useEffect(() => {
    handleReceiveOfferRef.current = handleReceiveOffer;
  }, [handleReceiveOffer]);

  useEffect(() => {
    sendOfferToViewerRef.current = sendOfferToViewer;
  }, [sendOfferToViewer]);

  useEffect(() => {
    scheduleStaggeredOffersRef.current = scheduleStaggeredOffers;
  }, [scheduleStaggeredOffers]);

  useEffect(() => {
    rescaleAllPresenterEncodingsRef.current = rescaleAllPresenterEncodings;
  }, [rescaleAllPresenterEncodings]);

  useEffect(() => {
    captureAndSendRelayFrameRef.current = captureAndSendRelayFrame;
  }, [captureAndSendRelayFrame]);

  // Keep local preview video bound when screen track is active
  useEffect(() => {
    if (isPresentingLocal && localScreenActive && screenStreamRef.current) {
      const vt = screenStreamRef.current.getVideoTracks().find((t) => t.readyState === 'live') || null;
      attachLocalPreviewTrack(vt);
    } else if (!localScreenActive) {
      attachLocalPreviewTrack(null);
    }
  }, [isPresentingLocal, localScreenActive, attachLocalPreviewTrack]);

  // Ensure remote media plays cleanly after state settles
  useEffect(() => {
    if (!isPresentingLocal && hasRemoteStream && remoteStreamRef.current) {
      tryPlayRemoteMedia();
    }
  }, [isPresentingLocal, hasRemoteStream, remoteHasVideo, remoteHasAudio, tryPlayRemoteMedia]);

  // Sync viewer audio volume & mute directly onto both video & audio elements
  useEffect(() => {
    const mediaEls: Array<HTMLMediaElement | null> = [
      remoteVideoRef.current,
      remoteAudioRef.current,
    ];
    for (const el of mediaEls) {
      if (!el) continue;
      el.volume = viewerVolume;
      if (!needsAudioUnlock) {
        el.muted = viewerMuted;
      }
    }
  }, [viewerMuted, viewerVolume, needsAudioUnlock]);

  const handleUnlockAudio = () => {
    const nextVol = viewerVolume > 0 ? viewerVolume : 1;
    setViewerVolume(nextVol);
    setViewerMuted(false);
    setNeedsAudioUnlock(false);
    const mediaEls: Array<HTMLMediaElement | null> = [
      remoteVideoRef.current,
      remoteAudioRef.current,
    ];
    for (const el of mediaEls) {
      if (!el || !el.srcObject) continue;
      el.muted = false;
      el.volume = nextVol;
      void el.play().catch(() => {});
    }
  };

  // Connect & maintain /ws/training signaling & live relay socket
  useEffect(() => {
    activeRoomIdRef.current = roomId;
    if (!rpToken || !rpUser) {
      setWsConnected(false);
      return;
    }

    let disposed = false;

    const clearKeepalive = () => {
      if (keepaliveTimerRef.current !== null) {
        window.clearInterval(keepaliveTimerRef.current);
        keepaliveTimerRef.current = null;
      }
    };

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/training`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token: rpToken }));
        clearKeepalive();
        keepaliveTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'training:ping' }));
            } catch {
              // ignore
            }
          }
        }, 25000);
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
            frameDataUrl?: string;
            message?: TrainingRoomChatMessage;
            error?: string;
            reason?: string;
          };

          if (payload.type === 'training:pong') {
            return;
          } else if (payload.type === 'training:authed' && payload.peerId) {
            myPeerIdRef.current = payload.peerId;
            setMyPeerId(payload.peerId);
            setWsConnected(true);
            setErrorMsg(null);
            if (Array.isArray(payload.rooms)) {
              onRoomSummariesChangeRef.current?.(payload.rooms);
            }
            ws.send(JSON.stringify({ type: 'training:join', roomId: activeRoomIdRef.current }));

            // Seamless presenter recovery after a transient WebSocket reconnect
            if (isPresentingRef.current) {
              const hasLiveScreen = Boolean(
                screenStreamRef.current?.getVideoTracks().some((t) => t.readyState === 'live')
              );
              const hasLiveMic = Boolean(
                micStreamRef.current?.getAudioTracks().some((t) => t.readyState === 'live')
              );
              if (hasLiveScreen || hasLiveMic) {
                ws.send(
                  JSON.stringify({
                    type: 'training:start_present',
                    topic: topicDraftRef.current.trim(),
                    screenActive: hasLiveScreen,
                    micActive: hasLiveMic && !localMicMutedRef.current,
                    streamMode: streamModeRef.current,
                    takeover: false,
                  })
                );
                if (hasLiveScreen) {
                  window.setTimeout(() => {
                    captureAndSendRelayFrameRef.current(true);
                  }, 300);
                }
              } else {
                closeAllPresenterPcs();
                stopLocalMediaResources();
              }
            }
          } else if (payload.type === 'training:rooms:updated' && Array.isArray(payload.rooms)) {
            onRoomSummariesChangeRef.current?.(payload.rooms);
          } else if (payload.type === 'training:room_state' && payload.snapshot) {
            if (payload.snapshot.roomId === activeRoomIdRef.current) {
              setSnapshot(payload.snapshot);
              if (!isPresentingRef.current) {
                setTopicDraft(payload.snapshot.topic || '');
                const presenterNow = payload.snapshot.participants.find(
                  (p) => p.peerId === payload.snapshot?.presenterPeerId
                );
                if (!presenterNow || !presenterNow.screenActive) {
                  setRemoteVideoReady(false);
                  setRemoteRelayFrame(null);
                }
              }
            }
          } else if (
            payload.type === 'training:screen_frame' &&
            payload.roomId === activeRoomIdRef.current &&
            typeof payload.frameDataUrl === 'string' &&
            payload.frameDataUrl.startsWith('data:image/')
          ) {
            if (!isPresentingRef.current) {
              setRemoteRelayFrame(payload.frameDataUrl);
              setStreamStatusText('');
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
            scheduleStaggeredOffersRef.current(payload.viewerPeerIds);
            if (localScreenActiveRef.current) {
              window.setTimeout(() => {
                captureAndSendRelayFrameRef.current(true);
              }, 200);
            }
          } else if (payload.type === 'training:viewer_joined' && payload.viewerPeerId) {
            if (isPresentingRef.current) {
              void sendOfferToViewerRef.current(payload.viewerPeerId);
              if (localScreenActiveRef.current) {
                captureAndSendRelayFrameRef.current(true);
              }
            }
          } else if (payload.type === 'training:peer_left' && payload.peerId) {
            const pc = presenterPcsRef.current.get(payload.peerId);
            if (pc) {
              try {
                pc.onicecandidate = null;
                pc.onconnectionstatechange = null;
                pc.oniceconnectionstatechange = null;
                pc.close();
              } catch {
                // ignore
              }
              presenterPcsRef.current.delete(payload.peerId);
              presenterPendingIceRef.current.delete(payload.peerId);
              rescaleAllPresenterEncodingsRef.current();
            }
            if (viewerPresenterPeerIdRef.current === payload.peerId) {
              closeViewerPc(true);
            }
          } else if (payload.type === 'training:present_stopped') {
            if (isPresentingRef.current) {
              closeAllPresenterPcs();
              stopLocalMediaResources();
              if (payload.reason === 'takeover' || payload.reason === 'moderated') {
                setErrorMsg('Die Live-Übertragung wurde von der Moderation beendet.');
              }
            } else {
              closeViewerPc(true);
            }
          } else if (
            payload.type === 'training:rtc_offer' &&
            payload.fromPeerId &&
            payload.sdp
          ) {
            void handleReceiveOfferRef.current(payload.fromPeerId, payload.sdp);
          } else if (
            payload.type === 'training:rtc_answer' &&
            payload.fromPeerId &&
            payload.sdp
          ) {
            const pc = presenterPcsRef.current.get(payload.fromPeerId);
            if (pc && pc.signalingState === 'have-local-offer') {
              void pc
                .setRemoteDescription(new RTCSessionDescription(payload.sdp))
                .then(async () => {
                  const queued = presenterPendingIceRef.current.get(payload.fromPeerId!) || [];
                  presenterPendingIceRef.current.delete(payload.fromPeerId!);
                  for (const cand of queued) {
                    await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                  }
                  if (streamModeRef.current === 'webrtc') {
                    void applySenderEncodingLimits(pc, Math.max(1, presenterPcsRef.current.size));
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
        clearKeepalive();
        setWsConnected(false);
        wsRef.current = null;
        if (!disposed) {
          reconnectTimerRef.current = window.setTimeout(connect, 2200);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };
    };

    connect();

    return () => {
      disposed = true;
      clearKeepalive();
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      closeViewerPc(true);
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
      closeViewerPc(true);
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

  // Viewer has an active visual presentation when either WebRTC video is decoded OR Server-Relay image is present
  const viewerHasVisualScreen = Boolean(
    !isPresentingLocal &&
      activePresenter?.screenActive &&
      ((hasRemoteStream && remoteHasVideo && remoteVideoReady) || Boolean(remoteRelayFrame))
  );
  const viewerUsingWebRtcVideo = Boolean(
    !isPresentingLocal &&
      activePresenter?.screenActive &&
      hasRemoteStream &&
      remoteHasVideo &&
      remoteVideoReady
  );

  // Gentle auto-request if presenter is sharing screen and viewer hasn't received ANY visual frame yet
  useEffect(() => {
    if (!wsConnected || isPresentingLocal || !activePresenter || !activePresenter.screenActive) {
      return;
    }
    if (viewerHasVisualScreen) {
      viewerReconnectAttemptsRef.current = 0;
      return;
    }
    const timer = window.setTimeout(() => {
      if (
        !isPresentingRef.current &&
        snapshotRef.current.presenterPeerId &&
        viewerReconnectAttemptsRef.current < 3
      ) {
        viewerReconnectAttemptsRef.current += 1;
        setStreamStatusText('Fordere Bildschirm-Übertragung erneut an…');
        sendWs({ type: 'training:watch_request' });
      }
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [wsConnected, isPresentingLocal, activePresenter, viewerHasVisualScreen, sendWs]);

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
                {snapshot.participants.length} Teilnehmer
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
          {/* Hidden dedicated audio element for audio-only & server-relay screen presentations */}
          <audio ref={remoteAudioRef} autoPlay playsInline className="sr-only" />

          {/* Video / Presentation Canvas */}
          <div
            ref={stageContainerRef}
            className="relative aspect-video w-full bg-slate-950 flex items-center justify-center overflow-hidden"
          >
            {/* Local Presenter Video Preview (never display:none so canvas capture & preview stay live) */}
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              onLoadedMetadata={() => {
                if (localVideoRef.current && isPresentingLocal && localScreenActive) {
                  void localVideoRef.current.play().catch(() => {});
                  window.setTimeout(() => {
                    captureAndSendRelayFrameRef.current(true);
                  }, 150);
                }
              }}
              className={`w-full h-full object-contain transition-opacity duration-150 ${
                isPresentingLocal && localScreenActive
                  ? 'opacity-100 relative z-0'
                  : 'opacity-0 pointer-events-none absolute inset-0'
              }`}
            />

            {/* Remote Viewer WebRTC Video Element (active when in WebRTC video mode and frames decoded) */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              onLoadedMetadata={() => {
                const el = remoteVideoRef.current;
                if (!el) return;
                if (el.videoWidth > 0 && el.videoHeight > 0) {
                  setRemoteVideoReady(true);
                }
                tryPlayRemoteMedia();
              }}
              onLoadedData={() => {
                const el = remoteVideoRef.current;
                if (el && el.videoWidth > 0 && el.videoHeight > 0) {
                  setRemoteVideoReady(true);
                }
              }}
              onPlaying={() => {
                const el = remoteVideoRef.current;
                if (el && el.videoWidth > 0 && el.videoHeight > 0) {
                  setRemoteVideoReady(true);
                }
              }}
              onResize={() => {
                const el = remoteVideoRef.current;
                if (el && el.videoWidth > 0 && el.videoHeight > 0) {
                  setRemoteVideoReady(true);
                }
              }}
              className={`w-full h-full object-contain transition-opacity duration-150 ${
                viewerUsingWebRtcVideo
                  ? 'opacity-100 relative z-0'
                  : 'opacity-0 pointer-events-none absolute inset-0'
              }`}
            />

            {/* Remote Viewer Server-Relayed Live Presentation Image (NAT/Firewall/GPU-crash proof!) */}
            {!isPresentingLocal &&
              activePresenter?.screenActive &&
              remoteRelayFrame &&
              !viewerUsingWebRtcVideo && (
                <img
                  src={remoteRelayFrame}
                  alt="Live-Bildschirmpräsentation"
                  className="w-full h-full object-contain relative z-0 select-none"
                />
              )}

            {/* Local Presenter: Audio-Only Stage (kein Bildschirm -> BF-Logo sichtbar) */}
            {isPresentingLocal && !localScreenActive && (
              <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 py-8 max-w-md space-y-4">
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

            {/* Viewer: Audio-Only or Waiting for First Frame Stage */}
            {!isPresentingLocal && activePresenter && !viewerHasVisualScreen && (
              <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 py-8 max-w-md space-y-4">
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
                {(activePresenter.screenActive || !hasRemoteStream) && (
                  <button
                    type="button"
                    disabled={!wsConnected}
                    onClick={() => {
                      viewerReconnectAttemptsRef.current = 0;
                      setStreamStatusText('Fordere Übertragung neu an…');
                      sendWs({ type: 'training:watch_request' });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Bild neu laden</span>
                  </button>
                )}
              </div>
            )}

            {/* Standby State: Berufsfeuerwehr-Logo + Button "Präsentation starten" (für alle Räume) */}
            {!isPresentingLocal && !activePresenter && (
              <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 py-8 max-w-lg space-y-5">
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
                    <div className="w-full max-w-md space-y-3 rounded-xl border border-slate-800 bg-slate-900/95 p-4 text-left">
                      <input
                        type="text"
                        value={topicDraft}
                        onChange={(e) => setTopicDraft(e.target.value)}
                        maxLength={120}
                        placeholder="Thema (optional, z. B. FwDV 7 oder Dienstbesprechung)"
                        aria-label="Präsentationsthema"
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />

                      {/* Transport Mode Selector */}
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800">
                        <button
                          type="button"
                          onClick={() => setStreamMode('relay')}
                          className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                            streamMode === 'relay'
                              ? 'bg-amber-500 text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Präsentation (Stabil)
                        </button>
                        <button
                          type="button"
                          onClick={() => setStreamMode('webrtc')}
                          className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                            streamMode === 'webrtc'
                              ? 'bg-amber-500 text-slate-950'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Video-Modus (Direkt)
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {streamMode === 'relay'
                          ? 'Empfohlen für Folien, PDFs & Browser: läuft über den Server, schont die Grafikkarte neben GTA und funktioniert bei jedem Kollegen.'
                          : 'Direkt-Stream (WebRTC) für bewegte Videos – mit automatischem Server-Fallback bei strengem Router/NAT.'}
                      </p>

                      <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={includeSystemAudio}
                          onChange={(e) => setIncludeSystemAudio(e.target.checked)}
                          className="rounded border-slate-600 bg-slate-950 text-amber-500 focus:ring-amber-500"
                        />
                        <span>Browser-Tab-/Systemton zusätzlich freigeben (optional)</span>
                      </label>

                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={!wsConnected || startingMedia}
                          onClick={() => void startPresentation('screen_only')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Monitor className="w-3.5 h-3.5" />
                          <span>{startingMedia ? 'Startet…' : 'Nur Bildschirm'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={!wsConnected || startingMedia}
                          onClick={() => void startPresentation('screen_and_mic')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>Bildschirm + Mikro</span>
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

            {/* Viewer Autoplay Unlock Overlay (only when remote audio track exists and browser blocked autoplay) */}
            {!isPresentingLocal && hasRemoteStream && remoteHasAudio && needsAudioUnlock && (
              <div className="absolute inset-x-0 bottom-4 z-20 flex justify-center px-4 pointer-events-none">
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

            {/* Live Scrim Overlay (Top-Left Presenter Info when Screen is Running) */}
            {((isPresentingLocal && localScreenActive) || viewerHasVisualScreen) && (
              <div className="absolute top-0 inset-x-0 z-10 bg-gradient-to-b from-black/75 via-black/30 to-transparent px-4 py-3 flex items-center justify-between gap-2 pointer-events-none">
                <div className="flex items-center gap-2 text-xs text-white min-w-0">
                  <span className="inline-flex items-center gap-1 font-bold text-red-400 shrink-0">
                    <Radio className="w-3.5 h-3.5" />
                    <span>LIVE</span>
                  </span>
                  <span className="text-white/50">·</span>
                  <span className="truncate font-medium">
                    {isPresentingLocal
                      ? `Deine Übertragung (${streamMode === 'relay' ? 'Stabil-Modus' : 'Video-Modus'})`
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

                  {localScreenActive && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSwitchStreamModeLive(streamMode === 'relay' ? 'webrtc' : 'relay')
                      }
                      title="Zwischen GPU-schonendem Stabil-Modus und Direkt-Video umschalten"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 whitespace-nowrap"
                    >
                      <span>{streamMode === 'relay' ? 'Modus: Stabil' : 'Modus: Direkt-Video'}</span>
                    </button>
                  )}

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
                      disabled={!wsConnected}
                      onClick={() => {
                        viewerReconnectAttemptsRef.current = 0;
                        setStreamStatusText('Fordere Übertragung neu an…');
                        sendWs({ type: 'training:watch_request' });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap"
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
                          {getUserOrgShortLabel(p.org)}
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
