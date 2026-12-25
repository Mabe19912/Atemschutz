import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Link2,
  Maximize2,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Settings2,
  SkipForward,
  Trash2,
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
  getNrwRpPlatformLabel,
  type LiveTvAutoStatus,
  type LiveTvConfig,
  type LiveTvWatchChannel,
  type NrwRpLiveStream,
} from '../types/liveTv';

interface LiveTvPlayerProps {
  rpToken: string;
  rpUser: RpUser;
  refreshSignal: number;
}

type ResolvedActiveStage =
  | { kind: 'hls'; src: string }
  | { kind: 'video'; src: string }
  | { kind: 'iframe'; embedUrl: string; rawUrl: string }
  | { kind: 'external_live'; rawUrl: string; platformLabel: string; note: string };

interface DraftCustomChannel {
  id: string;
  label: string;
  url: string;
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

function resolveNrwStreamStage(stream: NrwRpLiveStream): ResolvedActiveStage {
  const rawUrl = isSafeHttpsUrl(stream.streamUrl) ? stream.streamUrl.trim() : '';
  const parent =
    typeof window !== 'undefined' && window.location.hostname
      ? window.location.hostname
      : 'localhost';

  if (stream.platform === 'hls' && rawUrl) {
    return { kind: 'hls', src: rawUrl };
  }

  if (stream.platform === 'video' && rawUrl) {
    return { kind: 'video', src: rawUrl };
  }

  if (stream.platform === 'twitch') {
    const channel = stream.channelKey.trim();
    if (channel) {
      return {
        kind: 'iframe',
        embedUrl: `https://player.twitch.tv/?channel=${encodeURIComponent(
          channel
        )}&parent=${encodeURIComponent(parent)}&autoplay=true&muted=true`,
        rawUrl,
      };
    }
  }

  if (stream.platform === 'youtube') {
    if (stream.embedUrl && isSafeHttpsUrl(stream.embedUrl)) {
      return { kind: 'iframe', embedUrl: stream.embedUrl, rawUrl };
    }
    if (/^[a-zA-Z0-9_-]{11}$/.test(stream.channelKey)) {
      return {
        kind: 'iframe',
        embedUrl: `https://www.youtube-nocookie.com/embed/${stream.channelKey}?autoplay=1&mute=1&playsinline=1&rel=0`,
        rawUrl,
      };
    }
    if (rawUrl) {
      try {
        const parsed = new URL(rawUrl);
        const vParam = parsed.searchParams.get('v');
        const pathMatch = parsed.pathname.match(/^\/(?:live|shorts|embed)\/([a-zA-Z0-9_-]{11})/);
        const videoId =
          vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)
            ? vParam
            : pathMatch
            ? pathMatch[1]
            : null;
        if (videoId) {
          return {
            kind: 'iframe',
            embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1&rel=0`,
            rawUrl,
          };
        }
      } catch {
        // fallback below
      }
    }
    return {
      kind: 'external_live',
      rawUrl,
      platformLabel: 'YouTube Live',
      note: 'Dieser YouTube-Kanal-Link wird direkt auf YouTube abgespielt.',
    };
  }

  if (stream.platform === 'kick') {
    if (stream.embedUrl && isSafeHttpsUrl(stream.embedUrl)) {
      return { kind: 'iframe', embedUrl: stream.embedUrl, rawUrl };
    }
    const slug = stream.channelKey.trim();
    if (slug) {
      return {
        kind: 'iframe',
        embedUrl: `https://player.kick.com/${encodeURIComponent(slug)}?autoplay=true&muted=true`,
        rawUrl,
      };
    }
  }

  if (stream.platform === 'tiktok') {
    if (rawUrl) {
      const videoMatch = rawUrl.match(/\/video\/(\d{6,25})/i);
      if (videoMatch) {
        return {
          kind: 'iframe',
          embedUrl: `https://www.tiktok.com/embed/v2/${videoMatch[1]}`,
          rawUrl,
        };
      }
    }
    return {
      kind: 'external_live',
      rawUrl,
      platformLabel: 'TikTok Live',
      note: 'TikTok erlaubt keine direkte Live-Einbettung im Browser-Fenster – öffne den Stream mit einem Klick direkt auf TikTok.',
    };
  }

  if (stream.platform === 'trovo') {
    if (stream.embedUrl && isSafeHttpsUrl(stream.embedUrl)) {
      return { kind: 'iframe', embedUrl: stream.embedUrl, rawUrl };
    }
    const name = stream.channelKey.trim();
    if (name) {
      return {
        kind: 'iframe',
        embedUrl: `https://player.trovo.live/embed/player?streamername=${encodeURIComponent(name)}`,
        rawUrl,
      };
    }
  }

  if (stream.platform === 'facebook' && rawUrl) {
    return {
      kind: 'iframe',
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
        rawUrl
      )}&show_text=false&autoplay=true&mute=true`,
      rawUrl,
    };
  }

  if (stream.embedUrl && isSafeHttpsUrl(stream.embedUrl)) {
    return { kind: 'iframe', embedUrl: stream.embedUrl, rawUrl };
  }

  if (rawUrl) {
    return { kind: 'iframe', embedUrl: rawUrl, rawUrl };
  }

  return {
    kind: 'external_live',
    rawUrl,
    platformLabel: getNrwRpPlatformLabel(stream.platform),
    note: 'Stream-Quelle konnte nicht direkt eingebettet werden.',
  };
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
  const [draftCustomChannels, setDraftCustomChannels] = useState<DraftCustomChannel[]>([]);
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

  // Jede Sekunde Countdown aktualisieren + alle 45 Sek Live-Status prüfen (erkennt Stream-Ende oder neu gestartete GTA NRW RP Streams auf allen Plattformen)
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

  const fallbackTitle =
    autoStatus?.fallbackTitle || config?.fallbackTitle || DEFAULT_NTV_FALLBACK_TITLE;

  const activeStage = useMemo<ResolvedActiveStage>(() => {
    if (activeNrwStream) {
      return resolveNrwStreamStage(activeNrwStream);
    }
    const lower = fallbackUrl.toLowerCase();
    if (lower.includes('.m3u8')) {
      return { kind: 'hls', src: fallbackUrl };
    }
    if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(fallbackUrl)) {
      return { kind: 'video', src: fallbackUrl };
    }
    return { kind: 'iframe', embedUrl: fallbackUrl, rawUrl: fallbackUrl };
  }, [activeNrwStream, fallbackUrl]);

  const nativeMedia = useMemo(() => {
    if (activeStage.kind === 'hls' || activeStage.kind === 'video') {
      return activeStage;
    }
    return null;
  }, [activeStage]);

  const isNativeVideo = nativeMedia !== null;

  // HLS / Native Video Engine für n-tv Fallback oder direkte HLS/MP4 Streams
  useEffect(() => {
    if (collapsed || !config?.enabled || !nativeMedia) return;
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

    if (nativeMedia.kind === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          backBufferLength: 30,
        });
        hlsRef.current = hls;
        hls.loadSource(nativeMedia.src);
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
              setStreamError('Live-Stream konnte kurzzeitig nicht geladen werden.');
            }
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = nativeMedia.src;
        void attemptAutoPlay();
      } else {
        setStreamError('Dieser Browser unterstützt die direkte HLS-Wiedergabe nicht.');
      }
    } else {
      video.src = nativeMedia.src;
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
  }, [collapsed, config?.enabled, nativeMedia, reloadNonce, userPaused]);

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
          ? `Gewechselt zu ${data.autoStatus.activeStream.displayName} (${getNrwRpPlatformLabel(
              data.autoStatus.activeStream.platform
            )})`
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
    setDraftCustomChannels(
      (config.customChannels || []).map((c: LiveTvWatchChannel) => ({
        id: c.id,
        label: c.label,
        url: c.url,
      }))
    );
    setShowEditor((v) => !v);
  };

  const handleAddCustomChannel = () => {
    if (draftCustomChannels.length >= 30) return;
    setDraftCustomChannels((prev) => [
      ...prev,
      { id: `ch_${Date.now()}_${prev.length}`, label: '', url: '' },
    ]);
  };

  const handleUpdateCustomChannel = (
    id: string,
    field: 'label' | 'url',
    value: string
  ) => {
    setDraftCustomChannels((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveCustomChannel = (id: string) => {
    setDraftCustomChannels((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !rpToken || saving) return;
    if (!isSafeHttpsUrl(draftFallbackUrl)) {
      showTempFeedback(
        'err',
        'Bitte gib für den Fallback-Sender (n-tv) einen gültigen HTTPS-Link ein.'
      );
      return;
    }

    const cleanedChannels = draftCustomChannels
      .map((ch) => ({
        id: ch.id,
        label: ch.label.trim(),
        url: ch.url.trim(),
      }))
      .filter((ch) => ch.url.length > 0);

    for (const ch of cleanedChannels) {
      if (!isSafeHttpsUrl(ch.url)) {
        showTempFeedback(
          'err',
          `Ungültiger Kanal-Link („${ch.url}“). Bitte nur sichere HTTPS-Links eintragen.`
        );
        return;
      }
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
          customChannels: cleanedChannels,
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
        <span>Wach-TV sucht laufende GTA NRW RP Streams auf Twitch, YouTube, Kick &amp; TikTok…</span>
      </section>
    );
  }

  if (!config) return null;

  if (!config.enabled && !canEdit) {
    return null;
  }

  const remainingMs = autoStatus ? Math.max(0, autoStatus.nextRotationAtMs - nowMs) : 0;
  const availableCount = autoStatus?.availableStreams.length || 0;
  const activePlatformLabel = activeNrwStream
    ? getNrwRpPlatformLabel(activeNrwStream.platform)
    : null;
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
              <span className="font-semibold text-amber-300 truncate max-w-[300px] sm:max-w-[460px]">
                {activeTitle}
              </span>
              {activeNrwStream ? (
                <>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-slate-200 font-medium">{activePlatformLabel}</span>
                  {activeNrwStream.viewersCount > 0 && (
                    <>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-slate-300 font-mono tabular-nums">
                        <Users className="w-3 h-3 text-slate-400" />
                        {activeNrwStream.viewersCount} Zuschauer
                      </span>
                    </>
                  )}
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
              <span className="hidden sm:inline">{availableCount} NRW RP live</span>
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
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                )}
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
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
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
          {activeStage.kind === 'hls' || activeStage.kind === 'video' ? (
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
                aria-label={activeTitle}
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
          ) : activeStage.kind === 'external_live' ? (
            <div className="relative w-full aspect-video max-h-[430px] bg-gradient-to-br from-slate-950 via-slate-900 to-red-950/60 flex flex-col items-center justify-center p-6 text-center gap-3">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span>{activeStage.platformLabel} · GTA NRW RP</span>
              </div>
              <h3 className="font-display text-lg sm:text-xl font-bold text-white max-w-xl">
                {activeTitle}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 max-w-md">{activeStage.note}</p>
              {isSafeHttpsUrl(activeStage.rawUrl) && (
                <a
                  href={activeStage.rawUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-semibold shadow-lg transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>{activeStage.platformLabel} direkt öffnen</span>
                </a>
              )}
            </div>
          ) : (
            <div className="relative w-full aspect-video max-h-[430px] bg-black">
              <iframe
                key={`${activeNrwStream?.key || 'fallback'}_${activeStage.embedUrl}_${reloadNonce}`}
                src={activeStage.embedUrl}
                title={activeTitle}
                className="w-full h-full border-0 bg-black"
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                allowFullScreen
                referrerPolicy="no-referrer"
              />
              {activeNrwStream && isSafeHttpsUrl(activeExternalUrl) && (
                <a
                  href={activeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-900 border border-white/20 text-[11px] font-semibold text-white transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Auf {activePlatformLabel || 'Plattform'} öffnen</span>
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {/* Aktuell erkannte GTA NRW RP Live-Streams */}
      {showLiveList && autoStatus && autoStatus.availableStreams.length > 0 && (
        <div className="px-4 py-3 bg-slate-900/95 border-t border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <span className="font-semibold text-white">
              Aktuell laufende GTA NRW RP Streams (Twitch, YouTube, Kick, TikTok &amp; Stream-Seite ·
              Wechsel alle {config.rotationMinutes} Min oder bei Stream-Ende)
            </span>
            <span className="text-slate-400">Fallback bei 0 Streams: {fallbackTitle}</span>
          </div>
          <div className="divide-y divide-slate-800/80">
            {autoStatus.availableStreams.map((item) => {
              const isCurrent = activeNrwStream?.key === item.key;
              return (
                <div
                  key={item.key}
                  className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isCurrent ? 'bg-emerald-400' : 'bg-red-500/70'
                      }`}
                    />
                    <span className="font-semibold text-white shrink-0">{item.displayName}</span>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span className="text-amber-300/90 shrink-0">
                      {getNrwRpPlatformLabel(item.platform)}
                    </span>
                    <span className="text-slate-500" aria-hidden="true">·</span>
                    <span className="text-slate-400 truncate max-w-[380px]">{item.title}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-400 font-mono tabular-nums shrink-0">
                    {item.viewersCount > 0 && <span>{item.viewersCount} Zuschauer</span>}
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
                Wach-TV sucht automatisch GTA NRW RP Live-Streams auf Twitch, YouTube Live, Kick
                sowie passende Kollegen-Streams von der Stream-Seite, wechselt alle{' '}
                {draftRotationMinutes} Minuten (oder sofort bei Stream-Ende) und schaltet auf n-tv
                um, wenn kein GTA NRW RP Stream aktiv ist.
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

          {/* Zusätzliche Kanäle für TikTok, YouTube, Kick, Twitch, Trovo … */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-white">
                  Zusätzliche GTA NRW RP Kanäle (TikTok Live, YouTube, Kick, Twitch, Trovo …)
                </div>
                <p className="text-[11px] text-slate-400">
                  Hier kannst du feste Streamer-Links (z. B. https://tiktok.com/@name/live oder
                  https://youtube.com/@name/live) hinterlegen – sie werden automatisch geprüft und
                  in die Rotation aufgenommen, sobald sie live sind.
                </p>
              </div>
              <button
                type="button"
                disabled={draftCustomChannels.length >= 30}
                onClick={handleAddCustomChannel}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-semibold disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Kanal hinzufügen</span>
              </button>
            </div>

            {draftCustomChannels.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Noch keine zusätzlichen Kanäle hinterlegt. Automatische Suche auf Twitch, YouTube
                Live, Kick &amp; der Stream-Seite läuft bereits.
              </p>
            ) : (
              <div className="space-y-2">
                {draftCustomChannels.map((ch) => (
                  <div
                    key={ch.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      maxLength={80}
                      value={ch.label}
                      onChange={(e) => handleUpdateCustomChannel(ch.id, 'label', e.target.value)}
                      placeholder="Streamer-Name (z. B. Max TikTok)"
                      className="sm:col-span-4 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                    />
                    <div className="sm:col-span-7 relative">
                      <Link2 className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="url"
                        maxLength={500}
                        value={ch.url}
                        onChange={(e) => handleUpdateCustomChannel(ch.id, 'url', e.target.value)}
                        placeholder="https://www.tiktok.com/@name/live · https://youtube.com/@name/live · https://kick.com/..."
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-2.5 py-1.5 text-xs text-white"
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomChannel(ch.id)}
                        title="Kanal entfernen"
                        aria-label="Kanal entfernen"
                        className="p-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-red-950 hover:border-red-700 text-slate-300 hover:text-red-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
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
