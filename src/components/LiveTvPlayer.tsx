import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Maximize2,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Settings2,
  Trash2,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RpUser } from './RpLoginModal';
import { isOwnerRole } from '../types/sg1AndExams';
import {
  LIVE_TV_CHANNEL_PRESETS,
  WEEKDAY_LABELS,
  resolveActiveLiveTvProgram,
  type LiveTvConfig,
  type LiveTvScheduleSlot,
} from '../types/liveTv';

interface LiveTvPlayerProps {
  rpToken: string;
  rpUser: RpUser;
  refreshSignal: number;
}

type StreamKind =
  | { kind: 'hls'; src: string }
  | { kind: 'video'; src: string }
  | { kind: 'youtube'; embedUrl: string; rawUrl: string }
  | { kind: 'twitch'; embedUrl: string; rawUrl: string }
  | { kind: 'iframe'; embedUrl: string; rawUrl: string }
  | { kind: 'empty' };

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

function classifyStreamUrl(rawUrl: string): StreamKind {
  const trimmed = rawUrl.trim();
  if (!trimmed || !isSafeHttpsUrl(trimmed)) return { kind: 'empty' };

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    // 1. HLS-Livestream (.m3u8 – z. B. ARD, ZDF, WDR, tagesschau24, Phoenix, 3sat)
    if (pathname.includes('.m3u8') || parsed.search.toLowerCase().includes('.m3u8')) {
      return { kind: 'hls', src: trimmed };
    }

    // 2. Direkte Videodatei (MP4 / WebM / OGG / MOV)
    if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(pathname)) {
      return { kind: 'video', src: trimmed };
    }

    // 3. YouTube / YouTube Live / Shorts
    if (host === 'youtu.be' || host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      let videoId: string | null = null;
      if (host === 'youtu.be') {
        const seg = parsed.pathname.replace(/^\/+/, '').split('/')[0];
        if (/^[a-zA-Z0-9_-]{11}$/.test(seg)) videoId = seg;
      } else {
        const vParam = parsed.searchParams.get('v');
        if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
          videoId = vParam;
        } else {
          const pathMatch = parsed.pathname.match(/^\/(?:live|shorts|embed)\/([a-zA-Z0-9_-]{11})/);
          if (pathMatch) videoId = pathMatch[1];
        }
      }
      if (videoId) {
        return {
          kind: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1&rel=0`,
          rawUrl: trimmed,
        };
      }
    }

    // 4. Twitch Kanal
    if (host === 'twitch.tv' || host === 'www.twitch.tv') {
      const channel = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      if (channel && /^[a-zA-Z0-9_]{2,32}$/.test(channel)) {
        const parent =
          typeof window !== 'undefined' && window.location.hostname
            ? window.location.hostname
            : 'localhost';
        return {
          kind: 'twitch',
          embedUrl: `https://player.twitch.tv/?channel=${encodeURIComponent(
            channel
          )}&parent=${encodeURIComponent(parent)}&autoplay=true&muted=true`,
          rawUrl: trimmed,
        };
      }
    }

    // 5. Allgemeiner HTTPS-Embed / Mediathek-Link
    return { kind: 'iframe', embedUrl: trimmed, rawUrl: trimmed };
  } catch {
    return { kind: 'empty' };
  }
}

function formatDaysSummary(days: number[]): string {
  if (!days || days.length === 0 || days.length >= 7) return 'Täglich';
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.length === 5 && sorted.every((d, i) => d === i + 1)) return 'Mo–Fr';
  if (sorted.length === 2 && sorted[0] === 0 && sorted[1] === 6) return 'Sa–So';
  const map: Record<number, string> = {
    0: 'So',
    1: 'Mo',
    2: 'Di',
    3: 'Mi',
    4: 'Do',
    5: 'Fr',
    6: 'Sa',
  };
  return WEEKDAY_LABELS.filter((w) => sorted.includes(w.day))
    .map((w) => map[w.day])
    .join(', ');
}

export const LiveTvPlayer: React.FC<LiveTvPlayerProps> = ({
  rpToken,
  rpUser,
  refreshSignal,
}) => {
  const isOwner = isOwnerRole(rpUser.role) && !rpUser.isTemporary;

  const [config, setConfig] = useState<LiveTvConfig | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [nowDate, setNowDate] = useState<Date>(() => new Date());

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
  const [showScheduleList, setShowScheduleList] = useState(false);

  // Inhaber-Editor-Zustand
  const [showEditor, setShowEditor] = useState(false);
  const [draftEnabled, setDraftEnabled] = useState(true);
  const [draftBannerTitle, setDraftBannerTitle] = useState('');
  const [draftDefaultTitle, setDraftDefaultTitle] = useState('');
  const [draftDefaultUrl, setDraftDefaultUrl] = useState('');
  const [draftScheduleEnabled, setDraftScheduleEnabled] = useState(true);
  const [draftSchedule, setDraftSchedule] = useState<LiveTvScheduleSlot[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const showTempFeedback = useCallback((type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  }, []);

  const loadConfig = useCallback(
    async (silent = false) => {
      if (!rpToken) return;
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/live-tv', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { liveTv?: LiveTvConfig; canEdit?: boolean };
        if (data.liveTv) {
          setConfig(data.liveTv);
          setCanEdit(Boolean(data.canEdit) && isOwner);
        }
      } catch {
        // ignore transient network errors
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rpToken, isOwner]
  );

  useEffect(() => {
    void loadConfig(false);
  }, [loadConfig]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void loadConfig(true);
    }
  }, [refreshSignal, loadConfig]);

  // Uhrzeit-Ticker alle 15 Sekunden für automatische Umschaltung der zeitgesteuerten Playlist
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowDate(new Date());
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  const resolvedProgram = useMemo(() => {
    if (!config) return null;
    return resolveActiveLiveTvProgram(config, nowDate);
  }, [config, nowDate]);

  const activeUrl = resolvedProgram?.activeUrl || '';
  const stream = useMemo(() => classifyStreamUrl(activeUrl), [activeUrl]);

  // HLS / Native Video Attachment & Autoplay
  useEffect(() => {
    const video = videoRef.current;
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    setStreamError(null);

    if (!config?.enabled || collapsed || !video) return;
    if (stream.kind !== 'hls' && stream.kind !== 'video') return;

    let cancelled = false;

    const startPlayback = async () => {
      if (cancelled || userPaused) return;
      // Erst versuchen mit Ton, bei Browser-Autoplay-Block automatisch stumm starten (sofort laufendes Bild!)
      try {
        video.muted = false;
        await video.play();
        if (!cancelled) {
          setIsMuted(false);
          setIsPlaying(true);
        }
      } catch {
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

    if (stream.kind === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          backBufferLength: 30,
        });
        hlsRef.current = hls;
        hls.loadSource(stream.src);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          void startPlayback();
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!cancelled && data.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hls.startLoad();
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError();
            } else {
              setStreamError(
                'Der Live-Stream konnte nicht geladen werden (evtl. Geoblocking oder Sender-Link prüfen).'
              );
              hls.destroy();
              hlsRef.current = null;
            }
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = stream.src;
        video.load();
        void startPlayback();
      } else {
        setStreamError('Dieser Browser unterstützt keine HLS-Livestreams.');
      }
    } else if (stream.kind === 'video') {
      video.src = stream.src;
      video.load();
      void startPlayback();
    }

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [config?.enabled, collapsed, stream, userPaused, reloadNonce]);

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
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && video.paused) {
      setUserPaused(false);
      void video.play().catch(() => {});
    }
  };

  const handleFullscreen = () => {
    const el = videoRef.current || playerContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {});
    }
  };

  const openEditor = () => {
    if (!config || !canEdit) return;
    setDraftEnabled(config.enabled);
    setDraftBannerTitle(config.stationBannerTitle);
    setDraftDefaultTitle(config.defaultTitle);
    setDraftDefaultUrl(config.defaultUrl);
    setDraftScheduleEnabled(config.scheduleEnabled);
    setDraftSchedule(config.schedule.map((s) => ({ ...s, daysOfWeek: [...s.daysOfWeek] })));
    setShowEditor((v) => !v);
  };

  const handleAddSlot = () => {
    setDraftSchedule((prev) => [
      ...prev,
      {
        id: `slot_${Date.now()}`,
        title: 'Neue Sendung (ARD)',
        url: LIVE_TV_CHANNEL_PRESETS[0].url,
        startTime: '20:15',
        endTime: '21:45',
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        enabled: true,
      },
    ]);
  };

  const toggleSlotDay = (slotIdx: number, day: number) => {
    setDraftSchedule((prev) =>
      prev.map((slot, idx) => {
        if (idx !== slotIdx) return slot;
        const exists = slot.daysOfWeek.includes(day);
        const nextDays = exists
          ? slot.daysOfWeek.filter((d) => d !== day)
          : [...slot.daysOfWeek, day].sort((a, b) => a - b);
        return { ...slot, daysOfWeek: nextDays.length > 0 ? nextDays : [day] };
      })
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rpToken || !canEdit || saving) return;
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
          defaultTitle: draftDefaultTitle.trim(),
          defaultUrl: draftDefaultUrl.trim(),
          scheduleEnabled: draftScheduleEnabled,
          schedule: draftSchedule,
        }),
      });
      const data = (await res.json()) as { liveTv?: LiveTvConfig; error?: string };
      if (!res.ok || !data.liveTv) {
        showTempFeedback('err', data.error || 'Einstellungen konnten nicht gespeichert werden.');
        return;
      }
      setConfig(data.liveTv);
      setShowEditor(false);
      setUserPaused(false);
      setReloadNonce((n) => n + 1);
      showTempFeedback('ok', 'Live-TV & Uhrzeit-Playlist gespeichert und für alle live geschaltet!');
    } catch {
      showTempFeedback('err', 'Verbindungsfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !config || !resolvedProgram) {
    return null;
  }

  // Wenn deaktiviert: für normale Nutzer komplett ausblenden, Inhaber sieht kompakte Aktivierungsleiste
  if (!config.enabled && !canEdit) {
    return null;
  }

  const isNativeVideo = stream.kind === 'hls' || stream.kind === 'video';
  const sortedSchedulePreview = [...config.schedule]
    .filter((s) => s.enabled)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <section
      className="rounded-xl border border-slate-700/80 dark:border-slate-700 bg-slate-950 text-white shadow-xl overflow-hidden"
      aria-label="Live-TV Player"
    >
      {/* Broadcast-Kopfzeile */}
      <div className="px-4 py-2.5 bg-gradient-to-r from-slate-900 via-red-950/80 to-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-lg bg-red-600/25 border border-red-500/50 flex items-center justify-center shrink-0">
            <Tv className="w-4 h-4 text-red-400" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-sm font-bold tracking-tight text-white truncate">
                {config.stationBannerTitle}
              </span>
              {config.enabled && stream.kind !== 'empty' ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                  <Radio className="w-3 h-3 animate-pulse" />
                  <span>LIVE</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-700 text-slate-200 text-[10px] font-bold uppercase tracking-wider shrink-0">
                  Pausiert
                </span>
              )}
              <span className="text-xs font-semibold text-amber-300 truncate">
                {resolvedProgram.activeTitle}
              </span>
              {resolvedProgram.isScheduled && resolvedProgram.activeSlot && (
                <span className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10px] font-semibold">
                  <CalendarClock className="w-3 h-3" />
                  {resolvedProgram.activeSlot.startTime}–{resolvedProgram.activeSlot.endTime} Uhr
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-300/90">
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock className="w-3 h-3 text-slate-400" />
                {resolvedProgram.berlinTimeStr} Uhr
              </span>
              {resolvedProgram.nextSlot && (
                <span className="truncate text-slate-300">
                  Als Nächstes ({resolvedProgram.nextSlot.startTime} Uhr):{' '}
                  <strong className="text-white">{resolvedProgram.nextSlot.title}</strong>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Rechte Steuerleiste */}
        <div className="flex items-center gap-1.5 shrink-0">
          {config.enabled && !collapsed && isNativeVideo && (
            <>
              <button
                type="button"
                onClick={() => void handleTogglePlay()}
                title={isPlaying ? 'Pausieren' : 'Abspielen'}
                aria-label={isPlaying ? 'Stream pausieren' : 'Stream starten'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white transition-colors"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleToggleMute}
                title={isMuted ? 'Ton einschalten' : 'Stummschalten'}
                aria-label={isMuted ? 'Ton einschalten' : 'Stummschalten'}
                className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border text-xs font-bold transition-colors ${
                  isMuted
                    ? 'bg-amber-500 hover:bg-amber-400 border-amber-400 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
                }`}
              >
                {isMuted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Ton an</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="hidden sm:inline">Ton</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setUserPaused(false);
                  setReloadNonce((n) => n + 1);
                }}
                title="Stream neu laden"
                aria-label="Stream neu laden"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleFullscreen}
                title="Vollbild"
                aria-label="Vollbild"
                className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {sortedSchedulePreview.length > 0 && (
            <button
              type="button"
              onClick={() => setShowScheduleList((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 transition-colors"
            >
              <CalendarClock className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Sendeplan ({sortedSchedulePreview.length})</span>
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-xs font-bold text-amber-200 transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{showEditor ? 'Schließen' : 'TV & Playlist bearbeiten'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? 'Live-TV anzeigen' : 'Live-TV minimieren'}
            aria-label={collapsed ? 'Live-TV anzeigen' : 'Live-TV minimieren'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 transition-colors"
          >
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-2 text-xs font-medium flex items-center justify-between gap-2 border-b ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/80 border-emerald-700 text-emerald-200'
              : 'bg-red-950/80 border-red-700 text-red-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline shrink-0">
            OK
          </button>
        </div>
      )}

      {/* Video-Bühne */}
      {!collapsed && config.enabled && (
        <div ref={playerContainerRef} className="relative bg-black">
          {stream.kind === 'empty' ? (
            <div className="h-56 sm:h-72 flex flex-col items-center justify-center gap-2 text-slate-400 px-4 text-center">
              <Tv className="w-8 h-8 text-slate-600" />
              <p className="text-sm font-semibold text-slate-300">Aktuell kein Live-Stream hinterlegt</p>
              {canEdit && (
                <button
                  type="button"
                  onClick={openEditor}
                  className="mt-1 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                >
                  Stream-Link oder Playlist jetzt einrichten
                </button>
              )}
            </div>
          ) : isNativeVideo ? (
            <div className="relative w-full aspect-video max-h-[420px] bg-black flex items-center justify-center">
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted={isMuted}
                controls
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onVolumeChange={(e) => setIsMuted(e.currentTarget.muted)}
                className="w-full h-full object-contain bg-black"
                aria-label={resolvedProgram.activeTitle}
              />

              {/* Prominenter 1-Klick-Ton-an-Hinweis, wenn Browser nur stummes Autoplay erlaubt hat */}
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
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setStreamError(null);
                        setUserPaused(false);
                        setReloadNonce((n) => n + 1);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Erneut verbinden</span>
                    </button>
                    {isSafeHttpsUrl(activeUrl) && (
                      <a
                        href={activeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-600 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Direktlink öffnen</span>
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="relative w-full aspect-video max-h-[420px] bg-black">
              <iframe
                key={stream.embedUrl}
                src={stream.embedUrl}
                title={resolvedProgram.activeTitle}
                className="w-full h-full border-0 bg-black"
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
                allowFullScreen
                referrerPolicy="no-referrer"
              />
              {isSafeHttpsUrl(stream.rawUrl) && (
                <a
                  href={stream.rawUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/80 hover:bg-slate-900 border border-white/20 text-[11px] font-semibold text-white transition-colors"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Extern öffnen</span>
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {/* Kompakter Sendeplan (ausklappbar für alle Kollegen) */}
      {showScheduleList && sortedSchedulePreview.length > 0 && (
        <div className="px-4 py-3 bg-slate-900/95 border-t border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-amber-300">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4" />
              <span>Uhrzeitgesteuerte TV-Playlist (deutsche Zeit · automatischer Wechsel)</span>
            </span>
            <span className="text-[11px] text-slate-400 font-normal">
              Standard sonst: {config.defaultTitle}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {sortedSchedulePreview.map((slot) => {
              const isActive = resolvedProgram.activeSlot?.id === slot.id;
              return (
                <div
                  key={slot.id}
                  className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                    isActive
                      ? 'border-red-500 bg-red-950/40 text-white'
                      : 'border-slate-800 bg-slate-950/80 text-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate flex items-center gap-1.5">
                      {isActive && (
                        <span className="inline-block w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                      )}
                      <span className="truncate">{slot.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {slot.startTime} – {slot.endTime} Uhr · {formatDaysSummary(slot.daysOfWeek)}
                    </div>
                  </div>
                  {isActive && (
                    <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-extrabold shrink-0">
                      JETZT
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* EXKLUSIVER INHABER-EDITOR (NUR FÜR WERNER PRINZ) */}
      {canEdit && showEditor && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="p-4 sm:p-5 bg-slate-900 border-t border-amber-500/40 space-y-4 text-slate-100"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
            <div>
              <h3 className="font-display text-sm font-bold text-amber-300">
                Live-TV &amp; Uhrzeitgesteuerte Playlist bearbeiten (Nur Inhaber)
              </h3>
              <p className="text-[11px] text-slate-400">
                Unterstützt ARD/ZDF/WDR HLS-Links (.m3u8), YouTube Live, Twitch, direkte MP4/WebM-Videos und HTTPS-Embeds.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={draftEnabled}
                onChange={(e) => setDraftEnabled(e.target.checked)}
                className="rounded border-slate-600"
              />
              <span>Live-TV Player aktiv</span>
            </label>
          </div>

          {/* Standard-Stream + 1-Klick-Sender-Vorlagen */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">
                Standard-Sender / Haupt-Link (läuft immer, wenn kein Zeitplan-Slot aktiv ist)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-400 mr-1">Schnellwahl:</span>
              {LIVE_TV_CHANNEL_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setDraftDefaultTitle(preset.label);
                    setDraftDefaultUrl(preset.url);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-bold border transition-colors ${
                    draftDefaultUrl === preset.url
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-slate-900 border-slate-700 text-slate-200 hover:border-amber-400'
                  }`}
                >
                  {preset.shortLabel}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-4 space-y-1">
                <label className="block text-[11px] font-semibold text-slate-300">
                  Kopfzeilen-Titel
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={draftBannerTitle}
                  onChange={(e) => setDraftBannerTitle(e.target.value)}
                  placeholder="BF & UKK Wach-TV · Live"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                />
              </div>
              <div className="sm:col-span-4 space-y-1">
                <label className="block text-[11px] font-semibold text-slate-300">
                  Sender- / Videoname
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={draftDefaultTitle}
                  onChange={(e) => setDraftDefaultTitle(e.target.value)}
                  placeholder="z. B. ARD Das Erste HD"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                />
              </div>
              <div className="sm:col-span-4 space-y-1">
                <label className="block text-[11px] font-semibold text-slate-300">
                  Standard Stream- / Video-Link (HTTPS)
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={draftDefaultUrl}
                  onChange={(e) => setDraftDefaultUrl(e.target.value)}
                  placeholder="https://... (.m3u8, YouTube, Twitch, MP4)"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* Uhrzeitgesteuerte Playlist */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftScheduleEnabled}
                  onChange={(e) => setDraftScheduleEnabled(e.target.checked)}
                  className="rounded border-slate-600"
                />
                <CalendarClock className="w-4 h-4 text-amber-400" />
                <span>Uhrzeitgesteuerte Playlist aktivieren (automatischer Senderwechsel)</span>
              </label>

              {draftSchedule.length < 48 && (
                <button
                  type="button"
                  onClick={handleAddSlot}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Uhrzeit-Eintrag hinzufügen</span>
                </button>
              )}
            </div>

            {draftSchedule.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
                Noch keine uhrzeitgesteuerten Sendungen angelegt – klicke oben auf „Uhrzeit-Eintrag hinzufügen“.
              </div>
            ) : (
              <div className="space-y-2.5">
                {draftSchedule.map((slot, idx) => (
                  <div
                    key={slot.id}
                    className="rounded-lg border border-slate-800 bg-slate-900/90 p-3 space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-4 space-y-1">
                        <label className="block text-[10px] font-semibold text-slate-400">
                          Titel / Sendung
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={100}
                          value={slot.title}
                          onChange={(e) =>
                            setDraftSchedule((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s))
                            )
                          }
                          placeholder="z. B. Tagesschau (ARD)"
                          className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="block text-[10px] font-semibold text-slate-400">
                          Von (Uhrzeit)
                        </label>
                        <input
                          type="time"
                          required
                          value={slot.startTime}
                          onChange={(e) =>
                            setDraftSchedule((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, startTime: e.target.value } : s
                              )
                            )
                          }
                          className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white font-mono"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="block text-[10px] font-semibold text-slate-400">
                          Bis (Uhrzeit)
                        </label>
                        <input
                          type="time"
                          required
                          value={slot.endTime}
                          onChange={(e) =>
                            setDraftSchedule((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, endTime: e.target.value } : s
                              )
                            )
                          }
                          className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white font-mono"
                        />
                      </div>

                      <div className="sm:col-span-3 space-y-1">
                        <label className="block text-[10px] font-semibold text-slate-400">
                          Schnell-Sender einfügen
                        </label>
                        <select
                          value=""
                          onChange={(e) => {
                            const found = LIVE_TV_CHANNEL_PRESETS.find(
                              (p) => p.id === e.target.value
                            );
                            if (!found) return;
                            setDraftSchedule((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, title: found.label, url: found.url } : s
                              )
                            );
                          }}
                          className="w-full rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
                        >
                          <option value="">Sender wählen…</option>
                          {LIVE_TV_CHANNEL_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-1 flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSchedule((prev) => prev.filter((_, i) => i !== idx))
                          }
                          title="Eintrag löschen"
                          aria-label="Sendung entfernen"
                          className="p-1.5 rounded text-slate-400 hover:text-red-400 hover:bg-red-950/50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[10px] font-semibold text-slate-400">
                        Stream- / Video-Link (HTTPS: ARD/ZDF .m3u8, YouTube Live, Twitch, MP4 …)
                      </label>
                      <input
                        type="url"
                        required
                        maxLength={500}
                        value={slot.url}
                        onChange={(e) =>
                          setDraftSchedule((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, url: e.target.value } : s))
                          )
                        }
                        placeholder="https://..."
                        className="w-full rounded border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white font-mono"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1">
                        {WEEKDAY_LABELS.map((wd) => {
                          const active = slot.daysOfWeek.includes(wd.day);
                          return (
                            <button
                              key={wd.day}
                              type="button"
                              onClick={() => toggleSlotDay(idx, wd.day)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                                active
                                  ? 'bg-indigo-600 border-indigo-500 text-white'
                                  : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-white'
                              }`}
                            >
                              {wd.short}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSchedule((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, daysOfWeek: [0, 1, 2, 3, 4, 5, 6] } : s
                              )
                            )
                          }
                          className="ml-1 text-[10px] text-amber-300 hover:underline"
                        >
                          Alle
                        </button>
                      </div>

                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={slot.enabled}
                          onChange={(e) =>
                            setDraftSchedule((prev) =>
                              prev.map((s, i) =>
                                i === idx ? { ...s, enabled: e.target.checked } : s
                              )
                            )
                          }
                          className="rounded border-slate-600"
                        />
                        <span>Aktiv</span>
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow disabled:opacity-60"
            >
              {saving ? (
                <span>Speichere…</span>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Speichern &amp; Live schalten</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
