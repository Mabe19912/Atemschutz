import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Music,
  Pause,
  Play,
  Power,
  Repeat,
} from 'lucide-react';

const SPOTIFY_PLAYLIST_ID = '0cy6DJ0CIg050McHHtRldr';
const SPOTIFY_PLAYLIST_URI = `spotify:playlist:${SPOTIFY_PLAYLIST_ID}`;
const SPOTIFY_PLAYLIST_URL = `https://open.spotify.com/playlist/${SPOTIFY_PLAYLIST_ID}`;
const SPOTIFY_EMBED_URL = `https://open.spotify.com/embed/playlist/${SPOTIFY_PLAYLIST_ID}?utm_source=generator&theme=0`;
const SPOTIFY_USER_PAUSED_KEY = 'bf_koeln_xmas2026_spotify_paused_v1';

function readPersistedUserPaused(): boolean {
  try {
    return localStorage.getItem(SPOTIFY_USER_PAUSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writePersistedUserPaused(paused: boolean): void {
  try {
    if (paused) {
      localStorage.setItem(SPOTIFY_USER_PAUSED_KEY, '1');
    } else {
      localStorage.removeItem(SPOTIFY_USER_PAUSED_KEY);
    }
  } catch {
    // ignore storage quota/privacy restrictions
  }
}

interface SpotifyPlaybackUpdateEvent {
  data?: {
    isPaused?: boolean;
    isBuffering?: boolean;
    duration?: number;
    position?: number;
    playingURI?: string;
  };
}

interface SpotifyEmbedController {
  loadUri: (uri: string) => void;
  play: () => void;
  pause: () => void;
  resume: () => void;
  togglePlay: () => void;
  restart: () => void;
  destroy: () => void;
  addListener: (event: string, cb: (e: SpotifyPlaybackUpdateEvent) => void) => void;
}

interface SpotifyIframeApi {
  createController: (
    element: HTMLElement,
    options: { uri: string; width?: string | number; height?: string | number },
    callback: (controller: SpotifyEmbedController) => void
  ) => void;
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIframeApi) => void;
    __spotifyIframeApi?: SpotifyIframeApi;
  }
}

type AppViewMode = 'login' | 'portal';

export const SpotifyPlaylistPlayer: React.FC = () => {
  const initialUserPaused = readPersistedUserPaused();
  const hostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SpotifyEmbedController | null>(null);
  const userPausedRef = useRef<boolean>(initialUserPaused);
  const hasPlayedOnceRef = useRef(false);
  const loopRestartTimerRef = useRef<number | null>(null);
  const retryTimersRef = useRef<number[]>([]);

  const [appView, setAppView] = useState<AppViewMode>(() =>
    typeof document !== 'undefined' && document.body.dataset.appView === 'portal'
      ? 'portal'
      : 'login'
  );
  const [isWideViewport, setIsWideViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1120 : true
  );
  const [expanded, setExpanded] = useState<boolean>(() =>
    initialUserPaused
      ? false
      : typeof document !== 'undefined'
      ? document.body.dataset.appView !== 'portal'
      : true
  );
  const [apiReady, setApiReady] = useState(false);
  const [fallbackEmbed, setFallbackEmbed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [userStopped, setUserStopped] = useState<boolean>(initialUserPaused);
  const [needsGesture, setNeedsGesture] = useState(false);

  const clearScheduledTimers = () => {
    if (loopRestartTimerRef.current !== null) {
      window.clearTimeout(loopRestartTimerRef.current);
      loopRestartTimerRef.current = null;
    }
    retryTimersRef.current.forEach((id) => window.clearTimeout(id));
    retryTimersRef.current = [];
  };

  // Sync mit Startseite vs. eingeloggtem Portal (ohne den Player neu zu mounten)
  useEffect(() => {
    const onViewChange = (e: Event) => {
      const detail = (e as CustomEvent<{ mode?: AppViewMode }>).detail;
      if (detail?.mode === 'login' || detail?.mode === 'portal') {
        setAppView(detail.mode);
        if (!userPausedRef.current) {
          setExpanded(detail.mode === 'login');
        }
      }
    };

    const mq = window.matchMedia('(min-width: 1120px)');
    const onMqChange = (ev: MediaQueryListEvent) => {
      setIsWideViewport(ev.matches);
    };
    setIsWideViewport(mq.matches);

    window.addEventListener('app:view-change', onViewChange);
    mq.addEventListener('change', onMqChange);
    return () => {
      window.removeEventListener('app:view-change', onViewChange);
      mq.removeEventListener('change', onMqChange);
    };
  }, []);

  useEffect(() => {
    // Nach dem Login (Portal-Ansicht) ist der Spotify-Player komplett entfernt und pausiert
    if (appView === 'portal') {
      clearScheduledTimers();
      setIsPlaying(false);
      setApiReady(false);
      setFallbackEmbed(false);
      setNeedsGesture(false);
      if (controllerRef.current) {
        try {
          controllerRef.current.pause();
          controllerRef.current.destroy();
        } catch {
          // ignore cleanup errors
        }
        controllerRef.current = null;
      }
      return;
    }

    let cancelled = false;

    const tryAutoPlay = (controller: SpotifyEmbedController | null) => {
      if (cancelled || !controller || userPausedRef.current || hasPlayedOnceRef.current) return;
      try {
        controller.play();
      } catch {
        setNeedsGesture(true);
      }
    };

    const mountController = (api: SpotifyIframeApi) => {
      if (cancelled || !hostRef.current || controllerRef.current) return;
      hostRef.current.innerHTML = '';
      const target = document.createElement('div');
      hostRef.current.appendChild(target);

      api.createController(
        target,
        {
          uri: SPOTIFY_PLAYLIST_URI,
          width: '100%',
          height: 152,
        },
        (controller) => {
          if (cancelled) {
            try {
              controller.destroy();
            } catch {
              // ignore cleanup errors
            }
            return;
          }
          controllerRef.current = controller;

          controller.addListener('ready', () => {
            if (cancelled) return;
            setApiReady(true);
            setFallbackEmbed(false);

            // Wenn der Nutzer den Player vorher pausiert/abgeschaltet hat, bleibt er strikt aus!
            if (userPausedRef.current) return;

            // Sofortiger Auto-Start beim Aufruf der Seite + kurze Wiederholungen
            tryAutoPlay(controller);
            retryTimersRef.current.push(
              window.setTimeout(() => tryAutoPlay(controller), 350),
              window.setTimeout(() => tryAutoPlay(controller), 950),
              window.setTimeout(() => {
                if (!cancelled && !hasPlayedOnceRef.current && !userPausedRef.current) {
                  setNeedsGesture(true);
                }
              }, 1600)
            );
          });

          controller.addListener('playback_update', (event) => {
            if (cancelled) return;
            const data = event?.data;
            if (!data) return;
            const paused = Boolean(data.isPaused);
            const duration = typeof data.duration === 'number' ? data.duration : 0;
            const position = typeof data.position === 'number' ? data.position : 0;

            if (!paused) {
              hasPlayedOnceRef.current = true;
              userPausedRef.current = false;
              writePersistedUserPaused(false);
              setUserStopped(false);
              setIsPlaying(true);
              setNeedsGesture(false);
              clearScheduledTimers();
              return;
            }

            setIsPlaying(false);

            const reachedTrackEnd = duration > 0 && position >= duration - 1200;

            // Nutzer hat direkt im Spotify-Iframe pausiert -> dauerhaft pausiert merken, nicht wieder anlaufen!
            if (hasPlayedOnceRef.current && !reachedTrackEnd) {
              userPausedRef.current = true;
              writePersistedUserPaused(true);
              setUserStopped(true);
              setNeedsGesture(false);
              clearScheduledTimers();
              return;
            }

            // Endlosschleife: Nur wenn die Playlist am Ende angekommen ist und NICHT manuell pausiert wurde
            if (hasPlayedOnceRef.current && !userPausedRef.current && reachedTrackEnd) {
              if (loopRestartTimerRef.current !== null) {
                window.clearTimeout(loopRestartTimerRef.current);
              }
              loopRestartTimerRef.current = window.setTimeout(() => {
                if (cancelled || userPausedRef.current || !controllerRef.current) return;
                try {
                  controllerRef.current.loadUri(SPOTIFY_PLAYLIST_URI);
                  window.setTimeout(() => {
                    if (!cancelled && !userPausedRef.current) {
                      controllerRef.current?.play();
                    }
                  }, 350);
                } catch {
                  // ignore
                }
              }, 1800);
            }
          });
        }
      );
    };

    // Fallback-Timer, falls Spotify IFrame API im Browser blockiert oder langsam ist
    const fallbackTimer = window.setTimeout(() => {
      if (!cancelled && !controllerRef.current) {
        setFallbackEmbed(true);
      }
    }, 5500);

    // Falls der Browser Autoplay erst nach erstem Klick/Tastendruck freigibt: nur starten, wenn NICHT pausiert/abgeschaltet
    const onFirstGesture = () => {
      if (userPausedRef.current || hasPlayedOnceRef.current) return;
      tryAutoPlay(controllerRef.current);
    };
    const onVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        !userPausedRef.current &&
        !hasPlayedOnceRef.current
      ) {
        tryAutoPlay(controllerRef.current);
      }
    };
    window.addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('mousedown', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('click', onFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    if (window.__spotifyIframeApi) {
      mountController(window.__spotifyIframeApi);
    } else {
      const prevReady = window.onSpotifyIframeApiReady;
      window.onSpotifyIframeApiReady = (api: SpotifyIframeApi) => {
        window.__spotifyIframeApi = api;
        if (typeof prevReady === 'function') {
          try {
            prevReady(api);
          } catch {
            // ignore
          }
        }
        mountController(api);
      };

      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[src="https://open.spotify.com/embed/iframe-api/v1"]'
      );
      if (!existingScript) {
        const script = document.createElement('script');
        script.src = 'https://open.spotify.com/embed/iframe-api/v1';
        script.async = true;
        script.onerror = () => {
          if (!cancelled) setFallbackEmbed(true);
        };
        document.body.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      clearScheduledTimers();
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('mousedown', onFirstGesture, true);
      window.removeEventListener('touchstart', onFirstGesture, true);
      window.removeEventListener('click', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
      document.removeEventListener('visibilitychange', onVisibility);
      if (controllerRef.current) {
        try {
          controllerRef.current.destroy();
        } catch {
          // ignore
        }
        controllerRef.current = null;
      }
    };
  }, [appView]);

  const handlePausePermanently = (collapseAfter = false) => {
    userPausedRef.current = true;
    writePersistedUserPaused(true);
    setUserStopped(true);
    setNeedsGesture(false);
    setIsPlaying(false);
    clearScheduledTimers();
    try {
      controllerRef.current?.pause();
    } catch {
      // ignore
    }
    if (collapseAfter) {
      setExpanded(false);
    }
  };

  const handleTogglePlay = () => {
    const ctrl = controllerRef.current;
    if (isPlaying) {
      handlePausePermanently(false);
      return;
    }
    userPausedRef.current = false;
    writePersistedUserPaused(false);
    setUserStopped(false);
    setNeedsGesture(false);
    if (!ctrl || !apiReady) {
      setExpanded(true);
      return;
    }
    ctrl.play();
  };

  const handleRestartLoop = () => {
    const ctrl = controllerRef.current;
    userPausedRef.current = false;
    writePersistedUserPaused(false);
    setUserStopped(false);
    setNeedsGesture(false);
    if (!ctrl) {
      setExpanded(true);
      return;
    }
    try {
      ctrl.loadUri(SPOTIFY_PLAYLIST_URI);
      window.setTimeout(() => {
        if (!userPausedRef.current) {
          ctrl.play();
        }
      }, 300);
    } catch {
      ctrl.play();
    }
  };

  // Nach dem Login wird der Spotify-Player vollständig ausgeblendet (dort läuft der Live-TV Player)
  if (appView === 'portal') {
    return null;
  }

  // Ursprungsgröße: 360px breit (eingeklappt 270px), 152px Spotify-Embed.
  // Auf der Startseite vor dem Login oben links (Desktop) bzw. unten links (schmale Fenster).
  const isLoginWideLeft = isWideViewport;

  const containerPositionClass = isLoginWideLeft
    ? `no-print fixed top-[96px] left-4 z-40 transition-all duration-200 ${
        expanded ? 'w-[min(360px,calc(50vw-276px))]' : 'w-[min(270px,calc(50vw-276px))]'
      }`
    : `no-print fixed bottom-3 left-3 z-40 transition-all duration-200 ${
        expanded ? 'w-[min(360px,calc(100vw-1.5rem))]' : 'w-[min(270px,calc(100vw-1.5rem))]'
      }`;

  return (
    <div
      className={containerPositionClass}
      role="region"
      aria-label="Weihnachts-Playlist (Spotify Dauerschleife)"
    >
      <div className="rounded-xl border border-amber-500/45 bg-slate-900/95 text-slate-100 shadow-2xl backdrop-blur-md overflow-hidden">
        {/* Steuerleiste in Ursprungsgröße */}
        <div className="px-3 py-2 flex items-center justify-between gap-2 bg-gradient-to-r from-red-950/90 via-slate-900 to-slate-900 border-b border-slate-800/80">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                isPlaying
                  ? 'bg-emerald-500/20 text-emerald-400'
                  : userStopped
                  ? 'bg-slate-700/80 text-slate-400'
                  : 'bg-amber-500/20 text-amber-400'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-white truncate leading-tight">
                Weihnachts-Playlist
              </div>
              <div className="text-[10px] text-amber-300/90 flex items-center gap-1 leading-tight">
                <Repeat className="w-2.5 h-2.5 shrink-0" />
                <span className="truncate">
                  {isPlaying
                    ? 'Läuft in Dauerschleife'
                    : userStopped
                    ? 'Ausgeschaltet (bleibt aus)'
                    : needsGesture
                    ? 'Klicken zum Starten'
                    : 'Dauerschleife aktiv'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleTogglePlay}
              title={isPlaying ? 'Pausieren (bleibt aus)' : 'Abspielen'}
              aria-label={isPlaying ? 'Playlist pausieren' : 'Playlist abspielen'}
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            >
              {isPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5 ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handlePausePermanently(true)}
              title="Player abschalten (bleibt dauerhaft aus)"
              aria-label="Player abschalten"
              className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition-colors ${
                userStopped
                  ? 'border-red-500/60 bg-red-950/80 text-red-300 hover:bg-red-900/80'
                  : 'border-slate-700 bg-slate-800/80 hover:bg-red-950/70 hover:border-red-500/50 text-slate-300 hover:text-red-300'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
            </button>
            {apiReady && (
              <button
                type="button"
                onClick={handleRestartLoop}
                title="Playlist von vorn starten"
                aria-label="Playlist von vorn starten"
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 transition-colors"
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>
            )}
            <a
              href={SPOTIFY_PLAYLIST_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="In Spotify öffnen"
              aria-label="Playlist in Spotify öffnen"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? 'Player minimieren' : 'Player einblenden'}
              aria-label={expanded ? 'Player minimieren' : 'Player einblenden'}
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors"
            >
              {expanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Eingebetteter Spotify-Player in Ursprungsgröße (152px, bleibt beim Minimieren gemountet!) */}
        <div
          className={`transition-all duration-200 overflow-hidden bg-[#121212] ${
            expanded ? 'h-[152px] opacity-100' : 'h-0 opacity-0 pointer-events-none'
          }`}
        >
          {fallbackEmbed ? (
            <iframe
              title="Spotify Weihnachts-Playlist"
              src={SPOTIFY_EMBED_URL}
              width="100%"
              height="152"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="eager"
              className="border-0 block"
            />
          ) : (
            <div ref={hostRef} className="w-full h-[152px]" />
          )}
        </div>
      </div>
    </div>
  );
};
