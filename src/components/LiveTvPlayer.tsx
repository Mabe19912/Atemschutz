import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Maximize2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Save,
  Settings2,
  SkipForward,
  Tv,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RpUser } from './RpLoginModal';
import { isOwnerRole } from '../types/sg1AndExams';
import {
  DEFAULT_LIVE_TV_ROTATION_MINUTES,
  DEFAULT_NTV_FALLBACK_TITLE,
  DEFAULT_NTV_FALLBACK_URL,
  type LiveTvAutoStatus,
  type LiveTvConfig,
} from '../types/liveTv';

interface LiveTvPlayerProps {
  rpToken: string;
  rpUser: RpUser;
  refreshSignal: number;
}

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const LiveTvPlayer: React.FC<LiveTvPlayerProps> = ({
  rpToken,
  rpUser,
  refreshSignal,
}) => {
  const isOwner = isOwnerRole(rpUser.role) && !rpUser.isTemporary;

  const [config, setConfig] = useState<LiveTvConfig | null>(null);
  const [autoStatus, setAutoStatus] = useState<LiveTvAutoStatus | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Player-Zustand
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [userPaused, setUserPaused] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [showLiveList, setShowLiveList] = useState(false);
  const [rotatingNext, setRotatingNext] = useState(false);

  // Inhaber-Einstellungen
  const [showEditor, setShowEditor] = useState(false);
  const [draftEnabled, setDraftEnabled] = useState(true);
  const [draftBannerTitle, setDraftBannerTitle] = useState('');
  const [draftRotationMinutes, setDraftRotationMinutes] = useState(DEFAULT_LIVE_TV_ROTATION_MINUTES);
  const [draftFallbackTitle, setDraftFallbackTitle] = useState(DEFAULT_NTV_FALLBACK_TITLE);
  const [draftFallbackUrl, setDraftFallbackUrl] = useState(DEFAULT_NTV_FALLBACK_URL);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const rotationTriggerGuardRef = useRef<number>(0);

  const showTempFeedback = useCallback((type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  }, []);

  const loadLiveTv = useCallback(
    async (silent = false, forceRefresh = false) => {
      if (!rpToken) return;
      if (!silent) setLoading(true);
      try {
        const res = await fetch(forceRefresh ? '/api/live-tv?refresh=1' : '/api/live-tv', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          liveTv?: LiveTvConfig;
          autoStatus?: LiveTvAutoStatus;
          canEdit?: boolean;
        };
        if (data.liveTv) setConfig(data.liveTv);
        if (data.autoStatus) setAutoStatus(data.autoStatus);
        setCanEdit(Boolean(data.canEdit) && isOwner);
      } catch {
        // ignore transient network errors
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rpToken, isOwner]
  );

  useEffect(() => {
    void loadLiveTv(false, false);
  }, [loadLiveTv]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void loadLiveTv(true, false);
    }
  }, [refreshSignal, loadLiveTv]);

  // Jede Sekunde Countdown aktualisieren + alle 45 Sek Live-Status prüfen (erkennt Stream-Ende oder neu gestartete GTA NRW RP Streams!)
  useEffect(() => {
    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    const poll = window.setInterval(() => {
      void loadLiveTv(true, true);
    }, 45 * 1000);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(poll);
    };
  }, [loadLiveTv]);

  // Automatischer Wechsel genau wenn das 45-Minuten-Fenster abläuft
  useEffect(() => {
    if (!autoStatus || autoStatus.mode !== 'nrw_rp') return;
    if (nowMs >= autoStatus.nextRotationAtMs) {
      if (nowMs - rotationTriggerGuardRef.current > 15_000) {
        rotationTriggerGuardRef.current = nowMs;
        void loadLiveTv(true, true);
      }
    }
  }, [nowMs, autoStatus, loadLiveTv]);

  const activeMode = autoStatus?.mode ?? 'ntv_fallback';
  const activeNrwStream = activeMode === 'nrw_rp' ? autoStatus?.activeStream ?? null : null;

  const fallbackUrl = useMemo(() => {
    const raw = autoStatus?.fallbackUrl || config?.fallbackUrl || DEFAULT_NTV_FALLBACK_URL;
    return isSafeHttpsUrl(raw) ? raw : DEFAULT_NTV_FALLBACK_URL;
  }, [autoStatus?.fallbackUrl, config?.fallbackUrl]);

  const fallbackTitle = autoStatus?.fallbackTitle || config?.fallbackTitle || DEFAULT_NTV_FALLBACK_TITLE;

  const twitchEmbedUrl = useMemo(() => {
    if (!activeNrwStream) return '';
    const parent =
      typeof window !== 'undefined' && window.location.hostname
        ? window.location.hostname
        : 'localhost';
    return `https://player.twitch.tv/?channel=${encodeURIComponent(
      activeNrwStream.login
    )}&parent=${encodeURIComponent(parent)}&autoplay=true&muted=true`;
  }, [activeNrwStream]);

  const isHlsFallback = useMemo(() => {
    if (activeNrwStream) return false;
    const lower = fallbackUrl.toLowerCase();
    return lower.includes('.m3u8');
  }, [activeNrwStream, fallbackUrl]);

  const isVideoFallback = useMemo(() => {
    if (activeNrwStream) return false;
    return /\.(mp4|webm|ogg|mov)(\?|$)/i.test(fallbackUrl);
  }, [activeNrwStream, fallbackUrl]);

  const isNativeVideo = !activeNrwStream && (isHlsFallback || isVideoFallback);

  // HLS / Native Video Engine für n-tv Fallback
  useEffect(() => {
    if (collapsed || !config?.enabled || !isNativeVideo) return;
    const video = videoRef.current;
    if (!video) return;

    setStreamError(null);
    let cancelled = false;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const attemptAutoPlay = async () => {
      if (cancelled || !video || userPaused) return;
      try {
        video.muted = false;
        await video.play();
        if (!cancelled) {
          setIsMuted(false);
          setIsPlaying(true);
        }
      } catch {
        if (cancelled) return;
        try {
          video.muted = true;
          await video.play();
          if (!cancelled) {
            setIsMuted(true);
            setIsPlaying(true);
          }
        } catch {
          if (!cancelled) {
            setIsPlaying(false);
          }
        }
      }
    };

    if (isHlsFallback) {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          backBufferLength: 30,
        });
        hlsRef.current = hls;
        hls.loadSource(fallbackUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          void attemptAutoPlay();
        });
        hls.on(Hls.Events.ERROR, (_ev, data) => {
          if (data.fatal && !cancelled) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hls.startLoad();
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError();
            } else {
              setStreamError('n-tv Live-Stream konnte kurzzeitig nicht geladen werden.');
            }
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = fallbackUrl;
        void attemptAutoPlay();
      } else {
        setStreamError('Dieser Browser unterstützt die direkte HLS-Wiedergabe nicht.');
      }
    } else {
      video.src = fallbackUrl;
      void attemptAutoPlay();
    }

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [collapsed, config?.enabled, isNativeVideo, isHlsFallback, fallbackUrl, reloadNonce, userPaused]);

  const handleTogglePlay = async () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      setUserPaused(false);
      try {
        await video.play();
        setIsPlaying(true);
      } catch {
        video.muted = true;
        setIsMuted(true);
        await video.play().catch(() => {});
      }
    } else {
      setUserPaused(true);
      video.pause();
      setIsPlaying(false);
    }
  };

  const handleToggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
    if (!video.muted && video.paused) {
      void video.play().catch(() => {});
    }
  };

  const handleFullscreen = () => {
    const el = playerContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void el.requestFullscreen?.().catch(() => {});
    }
  };

  const handleForceNextStream = async () => {
    if (!canEdit || !rpToken || rotatingNext) return;
    setRotatingNext(true);
    try {
      const res = await fetch('/api/live-tv/next', {
        method: 'POST',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as {
        liveTv?: LiveTvConfig;
        autoStatus?: LiveTvAutoStatus;
        error?: string;
      };
      if (!res.ok) {
        showTempFeedback('err', data.error || 'Stream-Wechsel fehlgeschlagen.');
        return;
      }
      if (data.liveTv) setConfig(data.liveTv);
      if (data.autoStatus) setAutoStatus(data.autoStatus);
      setReloadNonce((n) => n + 1);
      showTempFeedback(
        'ok',
        data.autoStatus?.mode === 'nrw_rp' && data.autoStatus.activeStream
          ? `Gewechselt zu ${data.autoStatus.activeStream.displayName} (GTA NRW RP)`
          : 'Aktuell kein weiterer GTA NRW RP Stream live – n-tv läuft.'
      );
    } catch {
      showTempFeedback('err', 'Verbindungsfehler beim Stream-Wechsel.');
    } finally {
      setRotatingNext(false);
    }
  };

  const openEditor = () => {
    if (!config) return;
    setDraftEnabled(config.enabled);
    setDraftBannerTitle(config.stationBannerTitle);
    setDraftRotationMinutes(config.rotationMinutes || DEFAULT_LIVE_TV_ROTATION_MINUTES);
    setDraftFallbackTitle(config.fallbackTitle || DEFAULT_NTV_FALLBACK_TITLE);
    setDraftFallbackUrl(config.fallbackUrl || DEFAULT_NTV_FALLBACK_URL);
    setShowEditor((v) => !v);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !rpToken || saving) return;
    if (!isSafeHttpsUrl(draftFallbackUrl)) {
      showTempFeedback('err', 'Bitte gib für den Fallback-Sender (n-tv) einen gültigen HTTPS-Link ein.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/live-tv', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          enabled: draftEnabled,
          stationBannerTitle: draftBannerTitle.trim(),
          rotationMinutes: Number(draftRotationMinutes) || 45,
          fallbackTitle: draftFallbackTitle.trim(),
          fallbackUrl: draftFallbackUrl.trim(),
        }),
      });
      const data = (await res.json()) as {
        liveTv?: LiveTvConfig;
        autoStatus?: LiveTvAutoStatus;
        error?: string;
      };
      if (!res.ok || !data.liveTv) {
        showTempFeedback('err', data.error || 'Einstellungen konnten nicht gespeichert werden.');
        return;
      }
      setConfig(data.liveTv);
      if (data.autoStatus) setAutoStatus(data.autoStatus);
      setShowEditor(false);
      showTempFeedback('ok', 'Wach-TV Einstellungen gespeichert und live synchronisiert!');
    } catch {
      showTempFeedback('err', 'Verbindungsfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-300 px-4 py-3 text-xs flex items-center gap-2">
        <Tv className="w-4 h-4 text-red-500 animate-pulse" />
        <span>Wach-TV sucht laufende GTA NRW RP Streams…</span>
      </section>
    );
  }

  if (!config) return null;

  if (!config.enabled && !canEdit) {
    return null;
  }

  const remainingMs = autoStatus ? Math.max(0, autoStatus.nextRotationAtMs - nowMs) : 0;
  const availableCount = autoStatus?.availableStreams.length || 0;
  const activeTitle = activeNrwStream
    ? `${activeNrwStream.displayName} — ${activeNrwStream.title}`
    : fallbackTitle;
  const activeExternalUrl = activeNrwStream ? activeNrwStream.streamUrl : fallbackUrl;

  return (
    <section
      className="rounded-xl border border-slate-800 bg-slate-950 text-white shadow-xl overflow-hidden"
      aria-label="Wach-TV GTA NRW RP Live"
    >
      {/* Kopfzeile */}
      <div className="px-4 py-3 bg-gradient-to-r from-slate-950 via-slate-900 to-red-950/75 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="w-9 h-9 rounded-lg bg-red-600/20 border border-red-500/45 text-red-400 flex items-center justify-center shrink-0">
            <Tv className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-400 shrink-0">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span>LIVE</span>
              </span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
                {config.stationBannerTitle || 'BF & UKK Wach-TV · GTA NRW RP Live'}
              </h2>
            </div>

            {/* Ruhige ungerahmte Metadaten */}
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300">
              <span className="font-semibold text-amber-300 truncate max-w-[340px] sm:max-w-[480px]">
                {activeTitle}
              </span>
              {activeNrwStream ? (
                <>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-slate-300 font-mono tabular-nums">
                    <Users className="w-3 h-3 text-slate-400" />
                    {activeNrwStream.viewersCount} Zuschauer
                  </span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-slate-300 font-mono tabular-nums">
                    <Clock className="w-3 h-3 text-amber-400" />
                    Wechsel in {formatCountdown(remainingMs)}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-slate-400">
                    Kein GTA NRW RP Stream live · n-tv Fallback aktiv
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Steuerbuttons */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {availableCount > 0 && (
            <button
              type="button"
              onClick={() => setShowLiveList((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-xs font-medium text-slate-200 transition-colors"
            >
              <Radio className="w-3.5 h-3.5 text-red-400" />
              <span className="hidden sm:inline">
                {availableCount} NRW RP live
              </span>
            </button>
          )}

          {isNativeVideo && !collapsed && (
            <>
              <button
                type="button"
                onClick={() => void handleTogglePlay()}
                title={isPlaying ? 'Pausieren' : 'Abspielen'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-white transition-colors"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                title={isMuted ? 'Ton einschalten' : 'Stummschalten'}
                className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border text-xs font-semibold transition-colors ${
                  isMuted
                    ? 'bg-amber-500 hover:bg-amber-400 border-amber-400 text-slate-950'
                    : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-emerald-300'
                }`}
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{isMuted ? 'Ton an' : 'Ton'}</span>
              </button>
            </>
          )}

          {!collapsed && (
            <>
              <button
                type="button"
                onClick={() => {
                  setReloadNonce((n) => n + 1);
                  void loadLiveTv(true, true);
                }}
                title="Live-Status aktualisieren"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleFullscreen}
                title="Vollbild"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {canEdit && (
            <>
              <button
                type="button"
                disabled={rotatingNext}
                onClick={() => void handleForceNextStream()}
                title="Sofort zum nächsten laufenden GTA NRW RP Stream wechseln (nur Inhaber)"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-500 text-white text-xs font-semibold disabled:opacity-60 transition-colors"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Nächster Stream</span>
              </button>
              <button
                type="button"
                onClick={openEditor}
                title="Wach-TV Einstellungen (nur Inhaber)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                  showEditor
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-800/90 hover:bg-slate-700 border-slate-700 text-amber-300'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Einstellungen</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Wach-TV einblenden' : 'Wach-TV einklappen'}
            aria-label={collapsed ? 'Wach-TV einblenden' : 'Wach-TV einklappen'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
          >
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2 text-xs font-medium flex items-center justify-between gap-2 border-b ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/80 border-emerald-800 text-emerald-200'
              : 'bg-red-950/80 border-red-800 text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            OK
          </button>
        </div>
      )}

      {!config.enabled && canEdit && (
        <div className="px-4 py-2.5 bg-amber-950/50 border-b border-amber-800/60 text-xs text-amber-200">
          Wach-TV ist aktuell für Mitarbeiter ausgeblendet (nur du als Inhaber siehst diese Leiste).
        </div>
      )}

      {/* Video-Bühne */}
      {!collapsed && config.enabled && (
        <div ref={playerContainerRef} className="relative bg-black">
          {activeNrwStream ? (
            <div className="relative w-full aspect-video max-h-[430px] bg-black">
              <iframe
                key={`${activeNrwStream.login}_${reloadNonce}`}
                src={twitchEmbedUrl}
                title={`GTA NRW RP Live: ${activeNrwStream.displayName}`}
                className="w-full h-full border-0 bg-black"
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                allowFullScreen
                referrerPolicy="no-referrer"
              />
              {isSafeHttpsUrl(activeExternalUrl) && (
                <a
                  href={activeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-900 border border-white/20 text-[11px] font-semibold text-white transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Auf Twitch öffnen</span>
                </a>
              )}
            </div>
          ) : isNativeVideo ? (
            <div className="relative w-full aspect-video max-h-[430px] bg-black flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted={isMuted}
                controls
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onEnded={() => void loadLiveTv(true, true)}
                onVolumeChange={(e) => setIsMuted(e.currentTarget.muted)}
                className="w-full h-full object-contain bg-black"
                aria-label={fallbackTitle}
              />

              {isPlaying && isMuted && !streamError && (
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-lg transition-colors"
                >
                  <VolumeX className="w-4 h-4" />
                  <span>Ton einschalten</span>
                </button>
              )}

              {streamError && (
                <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
                  <p className="text-xs sm:text-sm font-semibold text-red-300 max-w-md">
                    {streamError}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setStreamError(null);
                      setUserPaused(false);
                      setReloadNonce((n) => n + 1);
                      void loadLiveTv(true, true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Erneut verbinden</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="relative w-full aspect-video max-h-[430px] bg-black">
              <iframe
                key={`${fallbackUrl}_${reloadNonce}`}
                src={fallbackUrl}
                title={fallbackTitle}
                className="w-full h-full border-0 bg-black"
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                allowFullScreen
                referrerPolicy="no-referrer"
              />
            </div>
          )}
        </div>
      )}

      {/* Aktuell erkannte GTA NRW RP Live-Streams */}
      {showLiveList && autoStatus && autoStatus.availableStreams.length > 0 && (
        <div className="px-4 py-3 bg-slate-900/95 border-t border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <span className="font-semibold text-white">
              Aktuell laufende GTA NRW RP Streams (automatischer Wechsel alle {config.rotationMinutes} Min oder bei Stream-Ende)
            </span>
            <span className="text-slate-400">Fallback bei 0 Streams: {fallbackTitle}</span>
          </div>
          <div className="divide-y divide-slate-800/80">
            {autoStatus.availableStreams.map((item) => {
              const isCurrent = activeNrwStream?.login === item.login;
              return (
                <div
                  key={item.login}
                  className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isCurrent ? 'bg-emerald-400' : 'bg-red-500/70'
                      }`}
                    />
                    <span className="font-semibold text-white shrink-0">{item.displayName}</span>
                    <span className="text-slate-400 truncate max-w-[440px]">{item.title}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-400 font-mono tabular-nums shrink-0">
                    <span>{item.viewersCount} Zuschauer</span>
                    {isCurrent && (
                      <span className="font-sans font-semibold text-emerald-400">Läuft gerade</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Exklusiver Inhaber-Editor */}
      {canEdit && showEditor && (
        <form
          onSubmit={(e) => void handleSaveConfig(e)}
          className="p-4 sm:p-5 bg-slate-900 border-t border-amber-500/40 space-y-4 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-amber-300">
                Wach-TV Einstellungen (nur Inhaber · Werner Prinz)
              </h3>
              <p className="text-[11px] text-slate-400">
                Wach-TV spielt automatisch laufende GTA NRW RP Live-Streams ab, wechselt alle{' '}
                {draftRotationMinutes} Minuten (oder sofort bei Stream-Ende) und schaltet auf n-tv um,
                wenn kein GTA NRW RP Stream aktiv ist.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={draftEnabled}
                onChange={(e) => setDraftEnabled(e.target.checked)}
                className="rounded border-slate-600 bg-slate-800 text-amber-500"
              />
              <span>Wach-TV aktiv</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5 space-y-1">
              <label className="block text-[11px] font-semibold text-slate-300">
                Überschrift Wach-TV
              </label>
              <input
                type="text"
                maxLength={80}
                value={draftBannerTitle}
                onChange={(e) => setDraftBannerTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="block text-[11px] font-semibold text-slate-300">
                Wechsel-Intervall (Minuten)
              </label>
              <input
                type="number"
                min={10}
                max={180}
                value={draftRotationMinutes}
                onChange={(e) => setDraftRotationMinutes(Number(e.target.value) || 45)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white font-mono"
              />
            </div>
            <div className="md:col-span-4 space-y-1">
              <label className="block text-[11px] font-semibold text-slate-300">
                Fallback-Sender (wenn kein NRW RP live)
              </label>
              <input
                type="text"
                maxLength={80}
                value={draftFallbackTitle}
                onChange={(e) => setDraftFallbackTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] font-semibold text-slate-300">
              Fallback Stream-Link (Standard: n-tv Live)
            </label>
            <input
              type="url"
              required
              maxLength={500}
              value={draftFallbackUrl}
              onChange={(e) => setDraftFallbackUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Speichere…' : 'Speichern'}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
