import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Headphones,
  Music,
  Pause,
  Play,
  Repeat,
} from 'lucide-react';

const SPOTIFY_PLAYLIST_ID = '0cy6DJ0CIg050McHHtRldr';
const SPOTIFY_PLAYLIST_URI = `spotify:playlist:${SPOTIFY_PLAYLIST_ID}`;
const SPOTIFY_PLAYLIST_URL = `https://open.spotify.com/playlist/${SPOTIFY_PLAYLIST_ID}`;
const SPOTIFY_EMBED_URL = `https://open.spotify.com/embed/playlist/${SPOTIFY_PLAYLIST_ID}?utm_source=generator&theme=0`;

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
  const hostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SpotifyEmbedController | null>(null);
  const userPausedRef = useRef(false);
  const hasPlayedOnceRef = useRef(false);
  const loopRestartTimerRef = useRef<number | null>(null);

  const [appView, setAppView] = useState<AppViewMode>(() =>
    typeof document !== 'undefined' && document.body.dataset.appView === 'portal'
      ? 'portal'
      : 'login'
  );
  const [isWideViewport, setIsWideViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1160 : true
  );
  const [expanded, setExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.innerWidth >= 1160 && document.body.dataset.appView !== 'portal'
      : true
  );
  const [apiReady, setApiReady] = useState(false);
  const [fallbackEmbed, setFallbackEmbed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [needsGesture, setNeedsGesture] = useState(false);

  // Sync mit Login-Startseite vs. eingeloggtem Portal (ohne den Player neu zu mounten)
  useEffect(() => {
    const syncView = (mode: AppViewMode) => {
      setAppView(mode);
      setExpanded(mode === 'login' && window.innerWidth >= 1160);
    };

    const onViewChange = (e: Event) => {
      const detail = (e as CustomEvent<{ mode?: AppViewMode }>).detail;
      if (detail?.mode === 'login' || detail?.mode === 'portal') {
        syncView(detail.mode);
      }
    };

    const mq = window.matchMedia('(min-width: 1160px)');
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
    let cancelled = false;
    const retryTimers: number[] = [];

    const clearLoopTimer = () => {
      if (loopRestartTimerRef.current !== null) {
        window.clearTimeout(loopRestartTimerRef.current);
        loopRestartTimerRef.current = null;
      }
    };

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

            // Sofortiger Auto-Start beim Aufruf der Seite + kurze Wiederholungen
            tryAutoPlay(controller);
            retryTimers.push(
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
              setIsPlaying(true);
              setNeedsGesture(false);
              clearLoopTimer();
              return;
            }

            setIsPlaying(false);

            // Endlosschleife: Wenn die Playlist am Ende angekommen ist und nicht manuell pausiert wurde, neu starten
            const reachedTrackEnd = duration > 0 && position >= duration - 1200;
            if (hasPlayedOnceRef.current && !userPausedRef.current && reachedTrackEnd) {
              clearLoopTimer();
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

    // Falls der Browser Autoplay erst nach erstem Klick/Tastendruck freigibt: sofort beim ersten Kontakt starten
    const onFirstGesture = () => {
      if (userPausedRef.current || hasPlayedOnceRef.current) return;
      tryAutoPlay(controllerRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !userPausedRef.current && !hasPlayedOnceRef.current) {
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
      retryTimers.forEach((id) => window.clearTimeout(id));
      clearLoopTimer();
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
  }, []);

  const handleTogglePlay = () => {
    const ctrl = controllerRef.current;
    if (!ctrl || !apiReady) {
      setExpanded(true);
      return;
    }
    if (isPlaying) {
      userPausedRef.current = true;
      ctrl.pause();
      setIsPlaying(false);
    } else {
      userPausedRef.current = false;
      setNeedsGesture(false);
      ctrl.play();
    }
  };

  const handleRestartLoop = () => {
    const ctrl = controllerRef.current;
    userPausedRef.current = false;
    setNeedsGesture(false);
    if (!ctrl) {
      setExpanded(true);
      return;
    }
    try {
      ctrl.loadUri(SPOTIFY_PLAYLIST_URI);
      window.setTimeout(() => {
        ctrl.play();
      }, 300);
    } catch {
      ctrl.play();
    }
  };

  // Auf der Startseite (Desktop) sitzt der Player groß & fest oben links direkt neben dem Weihnachtsbild.
  // Nach dem Login (oder auf schmalen Bildschirmen) dockt er schlank oben rechts an – ohne Unterbrechung der Musik.
  const isHeroLeftSlot = appView === 'login' && isWideViewport;

  return (
    <div
      className={
        isHeroLeftSlot
          ? 'no-print fixed top-[96px] left-4 z-40 w-[min(430px,calc(50vw-285px))] flex flex-col'
          : 'no-print fixed top-0.5 right-2 z-[60] flex flex-col items-end'
      }
      role="region"
      aria-label="Weihnachts-Playlist (Spotify Dauerschleife)"
    >
      <div
        className={
          isHeroLeftSlot
            ? 'w-full rounded-xl border border-amber-400/55 bg-slate-950/95 text-slate-100 shadow-2xl backdrop-blur-md overflow-hidden'
            : 'flex flex-col items-end'
        }
      >
        {/* Steuerleiste */}
        <div
          className={
            isHeroLeftSlot
              ? 'px-3 py-2 flex items-center justify-between gap-2 bg-gradient-to-r from-red-950/90 via-slate-900 to-slate-900 border-b border-slate-800/80'
              : 'h-8 px-2 rounded-lg border border-amber-400/55 bg-slate-950/95 text-slate-100 shadow-lg backdrop-blur-md flex items-center gap-1.5'
          }
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`rounded-full flex items-center justify-center shrink-0 ${
                isHeroLeftSlot ? 'w-6 h-6' : 'w-5 h-5'
              } ${
                isPlaying
                  ? 'bg-emerald-500/25 text-emerald-400'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              <Music className={isHeroLeftSlot ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
            </span>

            {isHeroLeftSlot ? (
              <div className="min-w-0">
                <div className="text-xs font-semibold text-amber-50 truncate leading-tight">
                  Weihnachts-Playlist
                </div>
                <div className="text-[10px] text-amber-300/90 flex items-center gap-1 leading-tight">
                  <Repeat className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate">
                    {isPlaying
                      ? 'Läuft in Dauerschleife'
                      : needsGesture
                      ? 'Kurz klicken zum Starten (Browser-Autoplay)'
                      : 'Startet automatisch in Dauerschleife'}
                  </span>
                </div>
              </div>
            ) : (
              <span className="hidden sm:inline text-[11px] font-semibold text-amber-50 whitespace-nowrap select-none">
                Weihnachts-Playlist
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleTogglePlay}
              title={isPlaying ? 'Playlist pausieren' : 'Playlist abspielen (Dauerschleife)'}
              aria-label={isPlaying ? 'Playlist pausieren' : 'Playlist abspielen'}
              className={`inline-flex items-center justify-center rounded-md bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shrink-0 ${
                isHeroLeftSlot ? 'w-7 h-7' : 'w-6 h-6'
              }`}
            >
              {isPlaying ? (
                <Pause className={isHeroLeftSlot ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
              ) : (
                <Play className={isHeroLeftSlot ? 'w-3.5 h-3.5 ml-0.5' : 'w-3 h-3 ml-0.5'} />
              )}
            </button>

            {apiReady && (
              <button
                type="button"
                onClick={handleRestartLoop}
                title="Playlist von vorn starten (Dauerschleife)"
                aria-label="Playlist von vorn starten"
                className={`inline-flex items-center justify-center rounded-md border border-slate-700 bg-slate-800/90 hover:bg-slate-700 text-slate-200 transition-colors shrink-0 ${
                  isHeroLeftSlot ? 'w-7 h-7' : 'w-6 h-6'
                }`}
              >
                <Repeat className={isHeroLeftSlot ? 'w-3.5 h-3.5' : 'w-3 h-3'} />
              </button>
            )}

            <a
              href={SPOTIFY_PLAYLIST_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="Playlist in Spotify öffnen"
              aria-label="Playlist in Spotify öffnen"
              className={`inline-flex items-center justify-center rounded-md border border-slate-700 bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors shrink-0 ${
                isHeroLeftSlot ? 'w-7 h-7' : 'w-6 h-6'
              }`}
            >
              <ExternalLink className="w-3 h-3" />
            </a>

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? 'Player einklappen (läuft weiter)' : 'Spotify-Player ausklappen'}
              aria-label={expanded ? 'Player einklappen' : 'Spotify-Player ausklappen'}
              className={`inline-flex items-center justify-center rounded-md border border-slate-700 bg-slate-800/90 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors shrink-0 ${
                isHeroLeftSlot ? 'w-7 h-7' : 'w-6 h-6'
              }`}
            >
              {expanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Eingebetteter Spotify-Player (bleibt immer gemountet, damit die Musik beim Wechsel/Einklappen weiterläuft!) */}
        <div
          className={
            isHeroLeftSlot
              ? `overflow-hidden transition-all duration-200 ${
                  expanded
                    ? 'max-h-[240px] opacity-100 pointer-events-auto'
                    : 'max-h-0 opacity-0 pointer-events-none'
                }`
              : `mt-1.5 w-[min(340px,calc(100vw-1rem))] rounded-xl border border-amber-500/45 bg-slate-950/95 shadow-2xl overflow-hidden transition-all duration-200 ${
                  expanded
                    ? 'max-h-[240px] opacity-100 pointer-events-auto'
                    : 'max-h-0 opacity-0 border-transparent shadow-none pointer-events-none'
                }`
          }
        >
          <div className="h-[152px] bg-[#121212]">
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
          <div className="px-2.5 py-1.5 bg-slate-900/95 border-t border-slate-800 flex items-center gap-1.5 text-[10px] text-amber-200/85 leading-snug">
            <Headphones className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>
              Headset-Tipp: Lautstärke im Browser-/Windows-Mixer oder in Spotify anpassen.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
