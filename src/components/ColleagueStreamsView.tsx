import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  CheckSquare,
  ExternalLink,
  Link2,
  MessageSquare,
  Radio,
  RefreshCw,
  Square,
  Trash2,
  Tv,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RpUser } from './RpLoginModal';
import {
  getUserOrgLabel,
  getUserOrgShortLabel,
  isAdminOrHigher,
  normalizeUserOrg,
  type UserOrg,
} from '../types/sg1AndExams';
import {
  detectColleagueStreamMeta,
  getColleagueStreamPlatformLabel,
  type ColleagueStreamEntry,
} from '../types/colleagueStreams';

interface ColleagueStreamsViewProps {
  rpToken: string;
  rpUser: RpUser;
  refreshSignal: number;
  onStreamsCountChange?: (count: number) => void;
}

type PlatformFilterKey = 'all' | 'twitch' | 'youtube' | 'kick' | 'tiktok' | 'other';

type ResolvedEmbed =
  | { kind: 'hls'; src: string }
  | { kind: 'video'; src: string }
  | { kind: 'twitch'; embedUrl: string; chatUrl: string; channel: string; rawUrl: string }
  | { kind: 'youtube'; embedUrl: string; rawUrl: string }
  | { kind: 'youtube_channel'; rawUrl: string; channelLabel: string }
  | { kind: 'kick'; embedUrl: string; rawUrl: string }
  | { kind: 'tiktok_video'; embedUrl: string; rawUrl: string }
  | { kind: 'tiktok_live'; rawUrl: string; channelLabel: string }
  | { kind: 'trovo'; embedUrl: string; rawUrl: string }
  | { kind: 'facebook'; embedUrl: string; rawUrl: string }
  | { kind: 'iframe'; embedUrl: string; rawUrl: string }
  | { kind: 'invalid' };

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

function resolveColleagueEmbed(rawUrl: string): ResolvedEmbed {
  const trimmed = rawUrl.trim();
  if (!trimmed || !isSafeHttpsUrl(trimmed)) return { kind: 'invalid' };

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;
    const lowerPath = pathname.toLowerCase();

    // 1. HLS-Livestream (.m3u8)
    if (lowerPath.includes('.m3u8') || parsed.search.toLowerCase().includes('.m3u8')) {
      return { kind: 'hls', src: trimmed };
    }

    // 2. Direkte Videodatei
    if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(lowerPath)) {
      return { kind: 'video', src: trimmed };
    }

    // 3. Twitch Kanal
    if (host === 'twitch.tv' || host === 'www.twitch.tv' || host === 'm.twitch.tv') {
      const channel = pathname.replace(/^\/+/, '').split('/')[0];
      if (channel && /^[a-zA-Z0-9_]{2,32}$/.test(channel)) {
        const parent =
          typeof window !== 'undefined' && window.location.hostname
            ? window.location.hostname
            : 'localhost';
        return {
          kind: 'twitch',
          channel,
          embedUrl: `https://player.twitch.tv/?channel=${encodeURIComponent(
            channel
          )}&parent=${encodeURIComponent(parent)}&autoplay=true&muted=true`,
          chatUrl: `https://www.twitch.tv/embed/${encodeURIComponent(
            channel
          )}/chat?parent=${encodeURIComponent(parent)}&darkpopout`,
          rawUrl: trimmed,
        };
      }
    }

    // 4. YouTube / YouTube Live / Shorts / Kanal-Live
    if (
      host === 'youtu.be' ||
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com' ||
      host === 'www.youtube-nocookie.com'
    ) {
      let videoId: string | null = null;
      if (host === 'youtu.be') {
        const seg = pathname.replace(/^\/+/, '').split('/')[0];
        if (/^[a-zA-Z0-9_-]{11}$/.test(seg)) videoId = seg;
      } else {
        const vParam = parsed.searchParams.get('v');
        if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
          videoId = vParam;
        } else {
          const pathMatch = pathname.match(/^\/(?:live|shorts|embed)\/([a-zA-Z0-9_-]{11})/);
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
      const handleMatch = pathname.match(/^\/(@[a-zA-Z0-9._-]+)/);
      return {
        kind: 'youtube_channel',
        rawUrl: trimmed,
        channelLabel: handleMatch ? `YouTube ${handleMatch[1]}` : 'YouTube Live',
      };
    }

    // 5. Kick Kanal
    if (host === 'kick.com' || host === 'www.kick.com' || host === 'player.kick.com') {
      const channel = pathname.replace(/^\/+/, '').split('/')[0];
      if (channel && /^[a-zA-Z0-9_-]{2,40}$/.test(channel)) {
        return {
          kind: 'kick',
          embedUrl: `https://player.kick.com/${encodeURIComponent(
            channel
          )}?autoplay=true&muted=true`,
          rawUrl: trimmed,
        };
      }
    }

    // 6. TikTok Live & TikTok Videos
    if (
      host === 'tiktok.com' ||
      host === 'www.tiktok.com' ||
      host === 'm.tiktok.com' ||
      host === 'vm.tiktok.com' ||
      host === 'vt.tiktok.com'
    ) {
      const videoMatch = pathname.match(/\/video\/(\d{6,25})/i);
      if (videoMatch) {
        return {
          kind: 'tiktok_video',
          embedUrl: `https://www.tiktok.com/embed/v2/${videoMatch[1]}`,
          rawUrl: trimmed,
        };
      }
      const handleMatch = pathname.match(/^\/(@[a-zA-Z0-9._-]+)/);
      return {
        kind: 'tiktok_live',
        rawUrl: trimmed,
        channelLabel: handleMatch ? `TikTok ${handleMatch[1]}` : 'TikTok Live',
      };
    }

    // 7. Trovo Kanal
    if (host === 'trovo.live' || host === 'www.trovo.live' || host === 'player.trovo.live') {
      const segments = pathname.replace(/^\/+/, '').split('/').filter((s) => s !== 's' && s !== 'embed');
      const streamer = parsed.searchParams.get('streamername') || segments[0] || '';
      if (streamer && /^[a-zA-Z0-9._-]{2,40}$/.test(streamer)) {
        return {
          kind: 'trovo',
          embedUrl: `https://player.trovo.live/embed/player?streamername=${encodeURIComponent(
            streamer
          )}`,
          rawUrl: trimmed,
        };
      }
    }

    // 8. Facebook Live / Gaming
    if (
      host === 'facebook.com' ||
      host === 'www.facebook.com' ||
      host === 'm.facebook.com' ||
      host === 'fb.gg' ||
      host === 'fb.watch'
    ) {
      return {
        kind: 'facebook',
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(
          trimmed
        )}&show_text=false&autoplay=true&mute=true`,
        rawUrl: trimmed,
      };
    }

    // 9. Allgemeiner HTTPS-Embed
    return { kind: 'iframe', embedUrl: trimmed, rawUrl: trimmed };
  } catch {
    return { kind: 'invalid' };
  }
}

function formatUpdatedTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Berlin',
    });
  } catch {
    return '';
  }
}

const StreamTilePlayer: React.FC<{
  entry: ColleagueStreamEntry;
  singleMode: boolean;
  canDelete: boolean;
  deleting: boolean;
  onDelete: (id: string) => void;
}> = ({ entry, singleMode, canDelete, deleting, onDelete }) => {
  const embed = useMemo(() => resolveColleagueEmbed(entry.streamUrl), [entry.streamUrl]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [showTwitchChat, setShowTwitchChat] = useState(false);

  useEffect(() => {
    if (embed.kind !== 'hls' && embed.kind !== 'video') return;
    const video = videoRef.current;
    if (!video) return;

    setStreamError(null);
    let cancelled = false;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const startPlayback = async () => {
      if (cancelled || !video) return;
      video.muted = true;
      setIsMuted(true);
      try {
        await video.play();
      } catch {
        // Browser erfordert ggf. direkten Klick auf Play
      }
    };

    if (embed.kind === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          backBufferLength: 30,
        });
        hlsRef.current = hls;
        hls.loadSource(embed.src);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          void startPlayback();
        });
        hls.on(Hls.Events.ERROR, (_ev, data) => {
          if (data.fatal && !cancelled) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hls.startLoad();
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError();
            } else {
              setStreamError('Live-Stream ist aktuell offline oder nicht erreichbar.');
            }
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = embed.src;
        void startPlayback();
      } else {
        setStreamError('Dieser Browser unterstützt keine direkte HLS-Wiedergabe.');
      }
    } else {
      video.src = embed.src;
      void startPlayback();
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
  }, [embed, reloadNonce]);

  const handleToggleMute = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setIsMuted(v.muted);
  };

  const timeLabel = formatUpdatedTime(entry.updatedAt);

  return (
    <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
      {/* Kopfzeile mit ruhigen, ungerahmten Metadaten */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" aria-hidden="true" />
            <h3 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
              {entry.rpName}
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
              — {entry.title}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span>{getUserOrgLabel(entry.org)}</span>
            {entry.rank && (
              <>
                <span aria-hidden="true">·</span>
                <span>{entry.rank}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{getColleagueStreamPlatformLabel(entry.platform)}</span>
            {timeLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">Aktiv seit {timeLabel} Uhr</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {singleMode && embed.kind === 'twitch' && (
            <button
              type="button"
              onClick={() => setShowTwitchChat((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                showTwitchChat
                  ? 'border-red-500/70 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat</span>
            </button>
          )}
          {(embed.kind === 'hls' || embed.kind === 'video') && (
            <button
              type="button"
              onClick={handleToggleMute}
              title={isMuted ? 'Ton einschalten' : 'Stummschalten'}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isMuted ? 'Ton an' : 'Stumm'}</span>
            </button>
          )}
          {embed.kind !== 'tiktok_live' && embed.kind !== 'youtube_channel' && (
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              title="Stream neu laden"
              aria-label="Stream neu laden"
              className="inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
          {isSafeHttpsUrl(entry.streamUrl) && (
            <a
              href={entry.streamUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Stream in neuem Tab öffnen"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Öffnen</span>
            </a>
          )}
          {canDelete && (
            <button
              type="button"
              disabled={deleting}
              onClick={() => onDelete(entry.id)}
              title="Stream entfernen"
              aria-label="Stream entfernen"
              className="inline-flex items-center justify-center p-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-700 dark:text-red-300 disabled:opacity-50 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Video-Bühne */}
      <div
        className={`bg-black ${
          singleMode && showTwitchChat && embed.kind === 'twitch'
            ? 'grid grid-cols-1 lg:grid-cols-12'
            : ''
        }`}
      >
        <div
          className={`relative w-full aspect-video ${
            singleMode ? 'max-h-[560px]' : 'max-h-[380px]'
          } ${
            singleMode && showTwitchChat && embed.kind === 'twitch' ? 'lg:col-span-9' : ''
          } bg-black`}
        >
          {embed.kind === 'invalid' ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400 p-4 text-center">
              <Tv className="w-7 h-7 text-slate-600" />
              <p className="text-xs">Dieser Stream-Link konnte nicht geladen werden.</p>
            </div>
          ) : embed.kind === 'tiktok_live' ? (
            <div className="w-full h-full bg-gradient-to-br from-slate-950 via-slate-900 to-red-950/70 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span>{embed.channelLabel}</span>
              </div>
              <h4 className="font-display text-lg font-semibold text-white max-w-md">
                {entry.rpName} — {entry.title}
              </h4>
              <p className="text-xs text-slate-300 max-w-md">
                TikTok erlaubt keine direkte Live-Einbettung in fremde Seiten – öffne den Stream mit
                einem Klick direkt auf TikTok.
              </p>
              {isSafeHttpsUrl(embed.rawUrl) && (
                <a
                  href={embed.rawUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-semibold shadow-lg transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>TikTok Live direkt öffnen</span>
                </a>
              )}
            </div>
          ) : embed.kind === 'youtube_channel' ? (
            <div className="w-full h-full bg-gradient-to-br from-slate-950 via-slate-900 to-red-950/70 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span>{embed.channelLabel}</span>
              </div>
              <h4 className="font-display text-lg font-semibold text-white max-w-md">
                {entry.rpName} — {entry.title}
              </h4>
              <p className="text-xs text-slate-300 max-w-md">
                Für direkte Einbettung auf dieser Seite kann der genaue YouTube-Link
                (youtube.com/watch?v=... oder /live/...) eingetragen werden – oder öffne den Kanal
                direkt hier:
              </p>
              {isSafeHttpsUrl(embed.rawUrl) && (
                <a
                  href={embed.rawUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-semibold shadow-lg transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>YouTube Live direkt öffnen</span>
                </a>
              )}
            </div>
          ) : embed.kind === 'hls' || embed.kind === 'video' ? (
            <>
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted={isMuted}
                controls
                onVolumeChange={(e) => setIsMuted(e.currentTarget.muted)}
                className="w-full h-full object-contain bg-black"
                aria-label={`${entry.rpName} – ${entry.title}`}
              />
              {streamError && (
                <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center gap-2.5 p-4 text-center">
                  <p className="text-xs text-red-300 max-w-sm">{streamError}</p>
                  <button
                    type="button"
                    onClick={() => setReloadNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Erneut versuchen</span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <iframe
              key={`${embed.embedUrl}_${reloadNonce}`}
              src={embed.embedUrl}
              title={`${entry.rpName} – ${entry.title}`}
              className="w-full h-full border-0 bg-black"
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              referrerPolicy="no-referrer"
            />
          )}
        </div>

        {singleMode && showTwitchChat && embed.kind === 'twitch' && (
          <div className="lg:col-span-3 h-[340px] lg:h-auto border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-950">
            <iframe
              key={`${embed.chatUrl}_${reloadNonce}`}
              src={embed.chatUrl}
              title={`Twitch-Chat von ${entry.rpName}`}
              className="w-full h-full border-0"
              referrerPolicy="no-referrer"
            />
          </div>
        )}
      </div>
    </article>
  );
};

export const ColleagueStreamsView: React.FC<ColleagueStreamsViewProps> = ({
  rpToken,
  rpUser,
  refreshSignal,
  onStreamsCountChange,
}) => {
  const isAdmin = isAdminOrHigher(rpUser.role) && !rpUser.isTemporary;
  const canPostStream = !rpUser.isTemporary;

  const [streams, setStreams] = useState<ColleagueStreamEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [streamUrlInput, setStreamUrlInput] = useState('');
  const [streamTitleInput, setStreamTitleInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Auswahlfelder: Wer welchen Stream gucken möchte
  const [orgFilter, setOrgFilter] = useState<'all' | UserOrg>('all');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilterKey>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const hasInitializedSelectionRef = useRef(false);

  const showTempFeedback = useCallback((type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  }, []);

  const loadStreams = useCallback(
    async (silent = false) => {
      if (!rpToken) return;
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/colleague-streams', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { streams?: ColleagueStreamEntry[] };
        if (Array.isArray(data.streams)) {
          setStreams(data.streams);
          onStreamsCountChange?.(data.streams.length);

          const own = data.streams.find((s) => s.userId === rpUser.id);
          if (own) {
            setStreamUrlInput((prev) => (prev === '' ? own.streamUrl : prev));
            setStreamTitleInput((prev) => (prev === '' ? own.title : prev));
          }

          setSelectedIds((prev) => {
            const validIds = new Set(data.streams!.map((s) => s.id));
            const kept = prev.filter((id) => validIds.has(id));
            if (kept.length > 0) {
              hasInitializedSelectionRef.current = true;
              return kept;
            }
            if (!hasInitializedSelectionRef.current && data.streams!.length > 0) {
              hasInitializedSelectionRef.current = true;
              return [data.streams![0].id];
            }
            return kept;
          });
        }
      } catch {
        // ignore transient errors
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rpToken, rpUser.id, onStreamsCountChange]
  );

  useEffect(() => {
    void loadStreams(false);
  }, [loadStreams]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void loadStreams(true);
    }
  }, [refreshSignal, loadStreams]);

  const myStream = useMemo(
    () => streams.find((s) => s.userId === rpUser.id) ?? null,
    [streams, rpUser.id]
  );

  const detectedInputPreview = useMemo(() => {
    const trimmed = streamUrlInput.trim();
    if (!trimmed || !isSafeHttpsUrl(trimmed)) return null;
    return detectColleagueStreamMeta(trimmed);
  }, [streamUrlInput]);

  const filteredStreams = useMemo(() => {
    return streams.filter((s) => {
      if (orgFilter !== 'all' && normalizeUserOrg(s.org) !== orgFilter) return false;
      if (platformFilter === 'all') return true;
      if (platformFilter === 'other') {
        return !['twitch', 'youtube', 'kick', 'tiktok'].includes(s.platform);
      }
      return s.platform === platformFilter;
    });
  }, [streams, orgFilter, platformFilter]);

  const activeWatchStreams = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    return filteredStreams.filter((s) => selectedSet.has(s.id));
  }, [filteredStreams, selectedIds]);

  const dropdownValue = useMemo(() => {
    if (activeWatchStreams.length === 0) return 'none';
    if (activeWatchStreams.length === 1) return activeWatchStreams[0].id;
    if (
      filteredStreams.length > 1 &&
      activeWatchStreams.length === filteredStreams.length
    ) {
      return 'all';
    }
    return 'custom';
  }, [activeWatchStreams, filteredStreams.length]);

  const handleDropdownChange = (val: string) => {
    if (val === 'none') {
      setSelectedIds([]);
      return;
    }
    if (val === 'all') {
      setSelectedIds(filteredStreams.map((s) => s.id));
      return;
    }
    if (val === 'custom') return;
    setSelectedIds([val]);
  };

  const toggleStreamSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSaveMyStream = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rpToken || !canPostStream || saving) return;

    const trimmedUrl = streamUrlInput.trim();
    if (!trimmedUrl || !isSafeHttpsUrl(trimmedUrl)) {
      showTempFeedback(
        'err',
        'Bitte kopiere einen gültigen HTTPS-Link ein (z. B. Twitch, YouTube, TikTok, Kick oder Trovo).'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/colleague-streams', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          streamUrl: trimmedUrl,
          title: streamTitleInput.trim(),
        }),
      });
      const data = (await res.json()) as { streams?: ColleagueStreamEntry[]; error?: string };
      if (!res.ok || !Array.isArray(data.streams)) {
        showTempFeedback('err', data.error || 'Stream konnte nicht eingetragen werden.');
        return;
      }
      setStreams(data.streams);
      onStreamsCountChange?.(data.streams.length);
      const savedOwn = data.streams.find((s) => s.userId === rpUser.id);
      if (savedOwn) {
        setSelectedIds((prev) => (prev.includes(savedOwn.id) ? prev : [savedOwn.id, ...prev]));
      }
      showTempFeedback(
        'ok',
        myStream
          ? 'Dein Stream-Link wurde aktualisiert.'
          : 'Dein Stream ist jetzt für alle BF- & UKK-Kollegen sichtbar!'
      );
    } catch {
      showTempFeedback('err', 'Verbindungsfehler beim Speichern.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStream = async (streamId: string) => {
    if (!rpToken || deletingId) return;
    setDeletingId(streamId);
    try {
      const res = await fetch(`/api/colleague-streams/${encodeURIComponent(streamId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { streams?: ColleagueStreamEntry[]; error?: string };
      if (!res.ok || !Array.isArray(data.streams)) {
        showTempFeedback('err', data.error || 'Stream konnte nicht entfernt werden.');
        return;
      }
      setStreams(data.streams);
      onStreamsCountChange?.(data.streams.length);
      setSelectedIds((prev) => prev.filter((id) => id !== streamId));
      if (myStream?.id === streamId) {
        setStreamUrlInput('');
        setStreamTitleInput('');
      }
      showTempFeedback('ok', 'Stream wurde aus der Übersicht entfernt.');
    } catch {
      showTempFeedback('err', 'Verbindungsfehler beim Entfernen.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Kopfzeile + Link-Eingabe */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-red-600 dark:text-red-400">
              <Radio className="w-3.5 h-3.5" />
              <span>BF Köln &amp; UKK Köln · Multi-Plattform Live-Übersicht</span>
            </div>
            <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
              Stream
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              Kopiere hier deinen Stream-Link von Twitch, YouTube, TikTok, Kick, Trovo, Facebook
              oder einem anderen Web-Stream ein und wähle unten genau aus, welchen Kollegen du
              zuschauen möchtest.
            </p>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
            {streams.length === 0
              ? 'Aktuell keine Streams eingetragen'
              : streams.length === 1
              ? '1 Stream aktiv'
              : `${streams.length} Streams aktiv`}
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-lg px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-3 border ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="underline shrink-0"
            >
              OK
            </button>
          </div>
        )}

        {/* Eigenen Stream-Link einkopieren */}
        {canPostStream ? (
          <form onSubmit={(e) => void handleSaveMyStream(e)} className="space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-6 space-y-1.5">
                <label
                  htmlFor="colleague-stream-url"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Deinen Stream-Link einkopieren *
                </label>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="colleague-stream-url"
                    type="url"
                    required
                    maxLength={500}
                    value={streamUrlInput}
                    onChange={(e) => setStreamUrlInput(e.target.value)}
                    placeholder="Twitch, YouTube, TikTok, Kick, Trovo, Facebook … (https://...)"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/40 focus:border-red-500"
                  />
                </div>
              </div>

              <div className="lg:col-span-4 space-y-1.5">
                <label
                  htmlFor="colleague-stream-title"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Titel / Was zeigst du? (optional)
                </label>
                <input
                  id="colleague-stream-title"
                  type="text"
                  maxLength={110}
                  value={streamTitleInput}
                  onChange={(e) => setStreamTitleInput(e.target.value)}
                  placeholder="z. B. GTA NRW RP · Nachtschicht Wache 1"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/40 focus:border-red-500"
                />
              </div>

              <div className="lg:col-span-2 flex items-center gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-semibold shadow-sm disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  <Radio className="w-4 h-4 shrink-0" />
                  <span>{saving ? 'Speichere…' : myStream ? 'Aktualisieren' : 'Stream teilen'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {detectedInputPreview
                  ? `Erkannt: ${getColleagueStreamPlatformLabel(detectedInputPreview.platform)} · ${detectedInputPreview.channelLabel}`
                  : 'Unterstützt Twitch, YouTube / YouTube Live, TikTok / TikTok Live, Kick, Trovo, Facebook Live, HLS (.m3u8), MP4 & HTTPS-Streams.'}
              </span>
              {myStream && (
                <button
                  type="button"
                  disabled={deletingId === myStream.id}
                  onClick={() => void handleDeleteStream(myStream.id)}
                  className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline font-medium disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Meinen Stream offline nehmen</span>
                </button>
              )}
            </div>
          </form>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Mit einem regulären BF- oder UKK-Konto kannst du hier auch deinen eigenen Stream-Link
            teilen.
          </p>
        )}
      </section>

      {/* Auswahlfelder: Wer welchen Stream gucken möchte */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Auswahl: Welchen Stream möchtest du gucken?
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Bereichs-Filter */}
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {(
                  [
                    { key: 'all', label: 'Alle' },
                    { key: 'bf', label: 'Mitarbeiter BF' },
                    { key: 'bf_rd', label: 'BF-Rettungsdienst' },
                    { key: 'ukk', label: 'Mitarbeiter UKK' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setOrgFilter(opt.key)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                      orgFilter === opt.key
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {filteredStreams.length > 0 && (
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(filteredStreams.map((s) => s.id))}
                    className="text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 underline underline-offset-2"
                  >
                    Alle ansehen
                  </button>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 underline underline-offset-2"
                  >
                    Auswahl leeren
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Plattform-Filter */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500 dark:text-slate-400 mr-1">Plattform:</span>
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(
                [
                  { key: 'all', label: 'Alle' },
                  { key: 'twitch', label: 'Twitch' },
                  { key: 'youtube', label: 'YouTube' },
                  { key: 'kick', label: 'Kick' },
                  { key: 'tiktok', label: 'TikTok' },
                  { key: 'other', label: 'Weitere' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setPlatformFilter(opt.key)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    platformFilter === opt.key
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            Lade Kollegen-Streams…
          </div>
        ) : filteredStreams.length === 0 ? (
          <div className="py-8 text-center space-y-2 border-t border-slate-100 dark:border-slate-800">
            <Tv className="w-8 h-8 text-slate-400 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {streams.length === 0
                ? 'Noch kein Kollege hat einen Stream eingetragen.'
                : 'Für diese Filterauswahl ist aktuell kein Stream aktiv.'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {streams.length === 0
                ? 'Kopiere oben deinen Twitch-, YouTube-, TikTok-, Kick- oder Trovo-Link hinein, um den Anfang zu machen.'
                : 'Setze oben Bereich oder Plattform auf „Alle“, um alle laufenden Streams zu sehen.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Direktes Dropdown-Auswahlfeld */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
              <label
                htmlFor="stream-quick-select"
                className="md:col-span-4 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Schnellauswahl (Einzel- oder Mehrfachansicht):
              </label>
              <div className="md:col-span-8">
                <select
                  id="stream-quick-select"
                  value={dropdownValue}
                  onChange={(e) => handleDropdownChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500/40 focus:border-red-500"
                >
                  <option value="none">— Bitte einen Kollegen-Stream auswählen —</option>
                  {filteredStreams.length > 1 && (
                    <option value="all">
                      Alle {filteredStreams.length} Streams gleichzeitig ansehen (Raster)
                    </option>
                  )}
                  {dropdownValue === 'custom' && (
                    <option value="custom">
                      Eigene Mehrfachauswahl ({activeWatchStreams.length} Streams ausgewählt)
                    </option>
                  )}
                  {filteredStreams.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.rpName} ({getUserOrgShortLabel(s.org)} ·{' '}
                      {getColleagueStreamPlatformLabel(s.platform)}) — {s.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Checkbox-Auswahlfelder für jeden einzelnen Kollegen */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              {filteredStreams.map((entry) => {
                const isChecked = selectedIds.includes(entry.id);
                const canDelete = entry.userId === rpUser.id || isAdmin;
                return (
                  <div
                    key={entry.id}
                    className={`rounded-lg border px-3 py-2.5 flex items-start justify-between gap-2 transition-colors ${
                      isChecked
                        ? 'border-red-500 bg-red-50/70 dark:bg-red-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleStreamSelection(entry.id)}
                      aria-pressed={isChecked}
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                    >
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {entry.rpName}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                          {entry.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {getUserOrgLabel(entry.org)} ·{' '}
                          {getColleagueStreamPlatformLabel(entry.platform)}
                        </div>
                      </div>
                    </button>

                    {canDelete && (
                      <button
                        type="button"
                        disabled={deletingId === entry.id}
                        onClick={() => void handleDeleteStream(entry.id)}
                        title="Stream entfernen"
                        aria-label={`Stream von ${entry.rpName} entfernen`}
                        className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-50 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Aktive Stream-Player Bühne */}
      {activeWatchStreams.length > 0 && (
        <section
          aria-label="Ausgewählte Kollegen-Streams"
          className={
            activeWatchStreams.length === 1
              ? 'space-y-4'
              : 'grid grid-cols-1 xl:grid-cols-2 gap-4'
          }
        >
          {activeWatchStreams.map((entry) => (
            <StreamTilePlayer
              key={entry.id}
              entry={entry}
              singleMode={activeWatchStreams.length === 1}
              canDelete={entry.userId === rpUser.id || isAdmin}
              deleting={deletingId === entry.id}
              onDelete={(id) => void handleDeleteStream(id)}
            />
          ))}
        </section>
      )}
    </div>
  );
};
