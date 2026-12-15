import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Coffee, Flame, RotateCcw } from 'lucide-react';

interface CoffeeCounterMugProps {
  storageScope?: string;
}

const TRUCK_IMAGE_SRC =
  '/assets/aistudio/Screenshot_2026-06-02_104412-removebg-preview_7e12e9b2.png';
const EXPLOSION_AUDIO_SRC = '/assets/aistudio/arbeitszeitbetrug_cd906385.mp3';

const FLASH_DURATION_MS = 1000;
const EXPLOSION_MIN_DISPLAY_MS = 2800;
const EXPLOSION_FALLBACK_MS = 7800;
const MILESTONE_CLICK_LOCK_MS = 650;
const EXPLOSION_MILESTONES = new Set([50, 100]);
const COUNTER_SYNC_EVENT = 'bf-coffee-counter-sync';

interface ExplosionParticle {
  id: string;
  tx: string;
  ty: string;
  rot: string;
  kind: 'porcelain' | 'coffee' | 'ember' | 'handle';
  sizeClass: string;
}

const EXPLOSION_PARTICLES: ExplosionParticle[] = [
  { id: 'p1', tx: '-64px', ty: '-48px', rot: '-165deg', kind: 'porcelain', sizeClass: 'w-4 h-3 rounded-sm' },
  { id: 'p2', tx: '68px', ty: '-42px', rot: '185deg', kind: 'handle', sizeClass: 'w-4 h-6 rounded-r-full border-[3px] border-l-0 border-slate-100 bg-transparent' },
  { id: 'p3', tx: '-54px', ty: '36px', rot: '-210deg', kind: 'porcelain', sizeClass: 'w-3.5 h-2.5 rounded-sm' },
  { id: 'p4', tx: '56px', ty: '38px', rot: '140deg', kind: 'porcelain', sizeClass: 'w-3 h-3 rounded-sm' },
  { id: 'p5', tx: '-16px', ty: '-66px', rot: '-95deg', kind: 'porcelain', sizeClass: 'w-3 h-2.5 rounded-sm' },
  { id: 'p6', tx: '26px', ty: '-62px', rot: '125deg', kind: 'coffee', sizeClass: 'w-2.5 h-2.5 rounded-full' },
  { id: 'p7', tx: '-72px', ty: '-4px', rot: '-120deg', kind: 'coffee', sizeClass: 'w-3 h-2 rounded-full' },
  { id: 'p8', tx: '74px', ty: '4px', rot: '90deg', kind: 'coffee', sizeClass: 'w-2.5 h-2.5 rounded-full' },
  { id: 'p9', tx: '-30px', ty: '52px', rot: '-75deg', kind: 'ember', sizeClass: 'w-2 h-2 rounded-full' },
  { id: 'p10', tx: '34px', ty: '-26px', rot: '150deg', kind: 'ember', sizeClass: 'w-2 h-2 rounded-full' },
  { id: 'p11', tx: '-38px', ty: '-30px', rot: '-140deg', kind: 'ember', sizeClass: 'w-1.5 h-1.5 rounded-full' },
  { id: 'p12', tx: '12px', ty: '56px', rot: '110deg', kind: 'coffee', sizeClass: 'w-2.5 h-2 rounded-full' },
];

const OVERLAY_SHARDS: ExplosionParticle[] = [
  { id: 'o1', tx: '-150px', ty: '-115px', rot: '-175deg', kind: 'porcelain', sizeClass: 'w-8 h-5 rounded-sm' },
  { id: 'o2', tx: '160px', ty: '-95px', rot: '195deg', kind: 'handle', sizeClass: 'w-7 h-11 rounded-r-full border-[5px] border-l-0 border-slate-100 bg-transparent' },
  { id: 'o3', tx: '-135px', ty: '95px', rot: '-220deg', kind: 'porcelain', sizeClass: 'w-7 h-5 rounded-sm' },
  { id: 'o4', tx: '140px', ty: '100px', rot: '155deg', kind: 'porcelain', sizeClass: 'w-6 h-6 rounded-sm' },
  { id: 'o5', tx: '-40px', ty: '-155px', rot: '-110deg', kind: 'porcelain', sizeClass: 'w-6 h-4 rounded-sm' },
  { id: 'o6', tx: '65px', ty: '-145px', rot: '130deg', kind: 'coffee', sizeClass: 'w-5 h-5 rounded-full' },
  { id: 'o7', tx: '-175px', ty: '-12px', rot: '-120deg', kind: 'coffee', sizeClass: 'w-6 h-4 rounded-full' },
  { id: 'o8', tx: '180px', ty: '14px', rot: '95deg', kind: 'coffee', sizeClass: 'w-5 h-5 rounded-full' },
  { id: 'o9', tx: '-80px', ty: '135px', rot: '-85deg', kind: 'ember', sizeClass: 'w-3.5 h-3.5 rounded-full' },
  { id: 'o10', tx: '95px', ty: '-70px', rot: '150deg', kind: 'ember', sizeClass: 'w-3.5 h-3.5 rounded-full' },
  { id: 'o11', tx: '-105px', ty: '-65px', rot: '-145deg', kind: 'ember', sizeClass: 'w-3 h-3 rounded-full' },
  { id: 'o12', tx: '35px', ty: '140px', rot: '115deg', kind: 'coffee', sizeClass: 'w-5 h-4 rounded-full' },
];

function readStoredCount(storageKey: string): number {
  try {
    const raw = window.localStorage.getItem(storageKey);
    const parsed = raw !== null ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export const CoffeeCounterMug: React.FC<CoffeeCounterMugProps> = ({
  storageScope = 'default',
}) => {
  const storageKey = `bf_koeln_coffee_counter_v1_${storageScope}`;

  const [count, setCount] = useState<number>(() => readStoredCount(storageKey));
  const countRef = useRef<number>(count);
  const milestoneLockUntilRef = useRef<number>(0);

  const [flashBurstId, setFlashBurstId] = useState(0);
  const [isFlashing, setIsFlashing] = useState(false);
  const [explosionBurstId, setExplosionBurstId] = useState(0);
  const [explosionMilestone, setExplosionMilestone] = useState<number | null>(null);
  const [explosionFadingOut, setExplosionFadingOut] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const flashTimerRef = useRef<number | null>(null);
  const explosionFallbackTimerRef = useRef<number | null>(null);
  const explosionFadeTimerRef = useRef<number | null>(null);
  const explosionMinTimerRef = useRef<number | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);

  const isExploding = explosionMilestone !== null;

  useEffect(() => {
    countRef.current = count;
  }, [count]);

  // Preload the MP3 audio once so playback starts instantaneously on cup 50 & 100
  useEffect(() => {
    try {
      const preload = new Audio(EXPLOSION_AUDIO_SRC);
      preload.preload = 'auto';
      preload.load();
      preloadAudioRef.current = preload;
    } catch {
      preloadAudioRef.current = null;
    }
    return () => {
      preloadAudioRef.current = null;
    };
  }, []);

  // Sync counter when user switches account or another mounted mug (mobile/desktop) updates it
  useEffect(() => {
    const initial = readStoredCount(storageKey);
    countRef.current = initial;
    setCount(initial);

    const handleSync = (event: Event) => {
      const detail = (event as CustomEvent<{ storageKey: string; count: number }>).detail;
      if (!detail || detail.storageKey !== storageKey) return;
      countRef.current = detail.count;
      setCount(detail.count);
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== storageKey) return;
      const next = readStoredCount(storageKey);
      countRef.current = next;
      setCount(next);
    };

    window.addEventListener(COUNTER_SYNC_EVENT, handleSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(COUNTER_SYNC_EVENT, handleSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, [storageKey]);

  const clearExplosionTimers = () => {
    if (explosionFallbackTimerRef.current !== null) {
      window.clearTimeout(explosionFallbackTimerRef.current);
      explosionFallbackTimerRef.current = null;
    }
    if (explosionFadeTimerRef.current !== null) {
      window.clearTimeout(explosionFadeTimerRef.current);
      explosionFadeTimerRef.current = null;
    }
    if (explosionMinTimerRef.current !== null) {
      window.clearTimeout(explosionMinTimerRef.current);
      explosionMinTimerRef.current = null;
    }
  };

  const stopActiveAudio = () => {
    const cur = activeAudioRef.current;
    if (!cur) return;
    activeAudioRef.current = null;
    try {
      cur.pause();
      cur.currentTime = 0;
    } catch {
      // ignore audio stop errors
    }
  };

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      clearExplosionTimers();
      stopActiveAudio();
    };
  }, []);

  const persistCount = (next: number) => {
    try {
      window.localStorage.setItem(storageKey, String(next));
    } catch {
      // ignore storage quota issues
    }
    window.dispatchEvent(
      new CustomEvent(COUNTER_SYNC_EVENT, {
        detail: { storageKey, count: next },
      })
    );
  };

  const triggerMugExplosion = (milestone: number) => {
    clearExplosionTimers();
    stopActiveAudio();

    const startedAt = Date.now();
    let finished = false;

    setExplosionFadingOut(false);
    setExplosionMilestone(milestone);
    setExplosionBurstId((prev) => prev + 1);

    const beginFadeOut = () => {
      if (finished) return;
      const elapsed = Date.now() - startedAt;
      if (elapsed < EXPLOSION_MIN_DISPLAY_MS) {
        explosionMinTimerRef.current = window.setTimeout(() => {
          beginFadeOut();
        }, EXPLOSION_MIN_DISPLAY_MS - elapsed);
        return;
      }
      finished = true;
      setExplosionFadingOut(true);
      explosionFadeTimerRef.current = window.setTimeout(() => {
        setExplosionMilestone(null);
        setExplosionFadingOut(false);
        explosionFadeTimerRef.current = null;
      }, 550);
    };

    // Start MP3 directly inside the click user-gesture so browsers never block autoplay
    try {
      const audio = new Audio(EXPLOSION_AUDIO_SRC);
      audio.volume = 0.95;
      activeAudioRef.current = audio;

      const handleEnded = () => {
        audio.removeEventListener('ended', handleEnded);
        audio.removeEventListener('error', handleError);
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
        }
        beginFadeOut();
      };

      const handleError = () => {
        audio.removeEventListener('ended', handleEnded);
        audio.removeEventListener('error', handleError);
        if (activeAudioRef.current === audio) {
          activeAudioRef.current = null;
        }
      };

      audio.addEventListener('ended', handleEnded);
      audio.addEventListener('error', handleError);

      void audio.play().catch(() => {
        // Fallback timer below ensures the visual explosion finishes cleanly even if audio is muted/blocked
      });
    } catch {
      // Fallback timer below handles cleanup
    }

    explosionFallbackTimerRef.current = window.setTimeout(() => {
      beginFadeOut();
    }, EXPLOSION_FALLBACK_MS);
  };

  const handleSipClick = () => {
    const now = Date.now();
    if (now < milestoneLockUntilRef.current) {
      return;
    }

    const next = countRef.current + 1;
    countRef.current = next;
    setCount(next);
    persistCount(next);

    if (EXPLOSION_MILESTONES.has(next)) {
      milestoneLockUntilRef.current = now + MILESTONE_CLICK_LOCK_MS;
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
      setIsFlashing(false);
      triggerMugExplosion(next);
      return;
    }

    setFlashBurstId((prev) => prev + 1);
    setIsFlashing(true);

    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setIsFlashing(false);
      flashTimerRef.current = null;
    }, FLASH_DURATION_MS);
  };

  const handleReset = (e: React.MouseEvent) => {
    e.stopPropagation();
    milestoneLockUntilRef.current = 0;
    countRef.current = 0;
    setCount(0);
    persistCount(0);
    clearExplosionTimers();
    stopActiveAudio();
    setExplosionFadingOut(false);
    setExplosionMilestone(null);
  };

  const renderParticleBg = (kind: ExplosionParticle['kind']) => {
    if (kind === 'porcelain') {
      return 'bg-gradient-to-br from-white to-slate-300 border border-slate-400/80 shadow-sm';
    }
    if (kind === 'coffee') {
      return 'bg-amber-950 shadow-[0_0_6px_rgba(120,53,15,0.85)]';
    }
    if (kind === 'ember') {
      return 'bg-amber-300 shadow-[0_0_10px_3px_rgba(249,115,22,0.95)]';
    }
    return 'shadow-sm';
  };

  const explosionOverlay =
    isExploding && typeof document !== 'undefined'
      ? createPortal(
          <div
            aria-live="assertive"
            role="status"
            className={`no-print fixed inset-0 z-[80] pointer-events-none select-none flex flex-col items-center justify-center px-4 transition-all duration-500 ease-out ${
              explosionFadingOut ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
            }`}
          >
            {/* Kurzer warmer Blitz-Hintergrund */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(239,68,68,0.24)_0%,rgba(15,23,42,0.45)_55%,rgba(2,6,23,0.68)_100%)]" />

            {/* Zentrierte Explosions-Bühne */}
            <div
              key={`overlay-boom-${explosionBurstId}`}
              className="relative flex flex-col items-center justify-center"
            >
              <div className="relative w-56 h-44 flex items-center justify-center overflow-visible">
                {/* Druckwellen */}
                <span className="coffee-explosion-shockwave absolute left-1/2 top-1/2 w-36 h-36 rounded-full border-4 border-solid border-orange-400/95 shadow-[0_0_24px_rgba(249,115,22,0.85)]" />
                <span
                  className="coffee-explosion-shockwave absolute left-1/2 top-1/2 w-24 h-24 rounded-full border-4 border-solid border-amber-300/90"
                  style={{ animationDelay: '0.12s' }}
                />

                {/* Feuerball */}
                <span className="coffee-explosion-flash absolute left-1/2 top-1/2 w-48 h-48 rounded-full bg-[radial-gradient(circle,#fffbeb_0%,#facc15_28%,#f97316_58%,#dc2626_80%,transparent_100%)] blur-[2px]" />

                {/* Rauchwolke */}
                <span className="coffee-explosion-smoke absolute left-1/2 top-1/2 w-44 h-36 rounded-full bg-[radial-gradient(circle,rgba(71,85,105,0.85)_0%,rgba(30,41,59,0.58)_54%,transparent_100%)] blur-[5px]" />

                {/* Zerspringende große Porzellan-Scherben, Henkel, Kaffeespritzer & Funken */}
                {OVERLAY_SHARDS.map((p) => (
                  <span
                    key={p.id}
                    style={
                      {
                        '--tx': p.tx,
                        '--ty': p.ty,
                        '--rot': p.rot,
                      } as React.CSSProperties
                    }
                    className={`coffee-explosion-shard absolute left-1/2 top-1/2 ${p.sizeClass} ${renderParticleBg(
                      p.kind
                    )}`}
                  />
                ))}

                {/* Explodiertes Tassen-Emblem im Zentrum */}
                <div className="coffee-explosion-banner relative z-10 flex flex-col items-center">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-amber-400 via-orange-500 to-red-600 p-1 shadow-[0_0_40px_rgba(249,115,22,0.9)] ring-4 ring-amber-200/80">
                    <div className="w-full h-full rounded-full bg-slate-950/95 flex items-center justify-center">
                      <Flame className="w-10 h-10 text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,0.9)]" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Deutliche Meldung unter der Explosion (auch bei reduzierter Bewegung sichtbar) */}
              <div className="relative z-10 mt-2 max-w-md w-full rounded-2xl border-2 border-amber-400 bg-slate-950/95 px-6 py-4 text-center shadow-[0_18px_50px_rgba(0,0,0,0.85)]">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-red-600 text-white font-mono text-xs font-black tracking-wider uppercase shadow border border-amber-300/80">
                  <Flame className="w-3.5 h-3.5" />
                  <span>BOOM! {explosionMilestone} Tassen Kaffee</span>
                </div>
                <div className="mt-2 font-display text-lg font-extrabold tracking-tight text-amber-300">
                  Kaffeetasse explodiert · Arbeitszeitbetrug!
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  {explosionMilestone === 100
                    ? '100 Tassen erreicht – die Porzellantasse hat die maximale Koffein-Belastungsgrenze gesprengt!'
                    : '50 Tassen erreicht – die Kaffeetasse hat der Dauerbelastung nicht mehr standgehalten!'}
                </p>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div className="px-3.5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/90 select-none overflow-visible">
      <div
        className={`transition-transform ${isExploding ? 'coffee-explosion-shake' : ''}`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="inline-flex items-center gap-1.5 min-w-0">
            <Coffee className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 tracking-tight truncate">
              Kaffeezähler
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className="font-mono tabular-nums text-xs font-bold text-amber-600 dark:text-amber-400"
              aria-live="polite"
              title={`${count} ${count === 1 ? 'Tasse' : 'Tassen'} Kaffee`}
            >
              {count} {count === 1 ? 'Tasse' : 'Tassen'}
            </span>
            {count > 0 && (
              <button
                type="button"
                onClick={handleReset}
                title="Kaffeezähler auf 0 zurücksetzen"
                aria-label="Kaffeezähler zurücksetzen"
                className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Interaktive kleine Porzellantasse mit Feuerwehrfahrzeug, Blaulicht & Explosion bei 50/100 */}
          <button
            type="button"
            onClick={handleSipClick}
            title="Klicken für +1 Tasse Kaffee (Blaulicht blinkt kurz auf · Explosion bei 50 & 100)"
            aria-label={`Kaffeezähler: aktuell ${count} ${
              count === 1 ? 'Tasse' : 'Tassen'
            }. Klicken zum Hochzählen.`}
            className="group relative flex items-center justify-center pt-2.5 pb-1 pr-3 pl-0.5 rounded-lg transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 shrink-0 cursor-pointer overflow-visible"
          >
            {/* Sanfter blauer Umgebungsschein beim Blaulicht-Auslösen */}
            {isFlashing && !isExploding && (
              <span
                key={`halo-${flashBurstId}`}
                aria-hidden="true"
                className="coffee-blaulicht-halo pointer-events-none absolute -inset-1 rounded-xl bg-[radial-gradient(circle_at_35%_32%,rgba(56,189,248,0.48),rgba(37,99,235,0.22)_46%,transparent_74%)] blur-[3px]"
              />
            )}

            {/* Kurzer Dampf & +1 Pop-Hinweis beim Klick */}
            {isFlashing && !isExploding && (
              <>
                <span
                  key={`plus-${flashBurstId}`}
                  aria-hidden="true"
                  className="coffee-plus-one-pop pointer-events-none absolute -top-0.5 right-0 font-mono text-[11px] font-bold text-amber-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
                >
                  +1
                </span>
                <svg
                  key={`steam-${flashBurstId}`}
                  aria-hidden="true"
                  viewBox="0 0 36 16"
                  className="coffee-steam-puff pointer-events-none absolute top-0 left-6 w-8 h-3.5 text-amber-100/70"
                  fill="none"
                >
                  <path
                    d="M8 14C6 10 10 7 8 2M18 14C16 10 20 6 18 1M28 14C26 10 30 7 28 2"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </>
            )}

            {/* Direkter Explosions-Effekt an der Tasse bei 50 & 100 Tassen */}
            {isExploding && (
              <span
                key={`boom-${explosionBurstId}`}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-30 overflow-visible"
              >
                {/* Druckwelle */}
                <span className="coffee-explosion-shockwave absolute left-1/2 top-1/2 w-16 h-16 rounded-full border-4 border-solid border-orange-400/95" />

                {/* Feuerball */}
                <span className="coffee-explosion-flash absolute left-1/2 top-1/2 w-24 h-24 rounded-full bg-[radial-gradient(circle,#fffbeb_0%,#facc15_28%,#f97316_58%,#dc2626_80%,transparent_100%)] blur-[1px]" />

                {/* Rauchwolke */}
                <span className="coffee-explosion-smoke absolute left-1/2 top-1/2 w-24 h-20 rounded-full bg-[radial-gradient(circle,rgba(71,85,105,0.8)_0%,rgba(30,41,59,0.55)_52%,transparent_100%)] blur-[3px]" />

                {/* Fliegende Porzellanscherben, Henkel, Kaffeespritzer & Funken */}
                {EXPLOSION_PARTICLES.map((p) => (
                  <span
                    key={p.id}
                    style={
                      {
                        '--tx': p.tx,
                        '--ty': p.ty,
                        '--rot': p.rot,
                      } as React.CSSProperties
                    }
                    className={`coffee-explosion-shard absolute left-1/2 top-1/2 ${p.sizeClass} ${renderParticleBg(
                      p.kind
                    )}`}
                  />
                ))}

                {/* Explodiert-Hinweis */}
                <span className="coffee-explosion-banner absolute inset-0 flex flex-col items-center justify-center">
                  <span className="px-2 py-0.5 rounded bg-red-600 text-white font-mono text-[10px] font-black tracking-wider uppercase shadow-[0_2px_10px_rgba(220,38,38,0.85)] border border-amber-300/80 whitespace-nowrap">
                    BOOM! {explosionMilestone}
                  </span>
                </span>
              </span>
            )}

            {/* Tassenkörper + Henkel */}
            <span
              className={`relative block w-[86px] h-[60px] transition-all duration-200 ${
                isExploding ? 'opacity-0 scale-125' : 'opacity-100 scale-100'
              }`}
            >
              {/* Porzellan-Henkel rechts */}
              <span
                aria-hidden="true"
                className="absolute top-[11px] -right-[13px] w-[17px] h-[34px] rounded-r-full border-[4.5px] border-l-0 border-slate-200 shadow-[inset_-1px_1px_2px_rgba(15,23,42,0.28),0_2px_4px_rgba(0,0,0,0.45)] group-hover:border-white transition-colors"
              />

              {/* Oberer Kaffeerand (Kaffee-Oberfläche in der Tasse) */}
              <span
                aria-hidden="true"
                className="absolute -top-[5px] left-0 right-0 h-[11px] rounded-[50%] border-[2px] border-slate-200 bg-[radial-gradient(ellipse_at_50%_62%,#5c2e14_0%,#3b1b0c_65%,#241006_100%)] shadow-[inset_0_1px_2px_rgba(251,191,36,0.28)] z-10"
              />

              {/* Weißer Porzellan-Becher mit zylindrischer Schattierung */}
              <span className="relative flex items-center justify-center w-full h-full rounded-b-[13px] rounded-t-[3px] bg-[linear-gradient(90deg,#cbd5e1_0%,#f8fafc_18%,#ffffff_52%,#f1f5f9_82%,#94a3b8_100%)] border border-slate-300/90 shadow-[0_5px_12px_rgba(0,0,0,0.55),inset_0_-3px_6px_rgba(15,23,42,0.16)] overflow-hidden">
                {/* Aufdruck: Feuerwehrfahrzeug inkl. Blaulicht-Overlay an den exakten Dachleuchten */}
                <span className="relative block w-[74px] aspect-[643/388] mt-1">
                  {!imgFailed ? (
                    <img
                      src={TRUCK_IMAGE_SRC}
                      alt="Feuerwehrfahrzeug auf der Kaffeetasse"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      onError={() => setImgFailed(true)}
                      className="w-full h-full object-contain drop-shadow-[0_1px_1px_rgba(15,23,42,0.28)]"
                    />
                  ) : (
                    <span className="w-full h-full flex items-center justify-center text-[9px] font-bold text-red-700">
                      BF 112
                    </span>
                  )}

                  {/* Linkes Dach-Blaulicht (exakt bei 10.6% / 27.4%) */}
                  {isFlashing && !isExploding && (
                    <span
                      key={`bl-l-${flashBurstId}`}
                      aria-hidden="true"
                      className="coffee-blaulicht-left pointer-events-none absolute left-[10.6%] top-[27.4%] w-[22px] h-[22px] rounded-full bg-[radial-gradient(circle,#ffffff_0%,#38bdf8_26%,#2563eb_55%,rgba(29,78,216,0.35)_76%,transparent_100%)] shadow-[0_0_10px_3px_rgba(37,99,235,0.95)]"
                    />
                  )}

                  {/* Rechtes Dach-Blaulicht (exakt bei 23.3% / 19.9%) */}
                  {isFlashing && !isExploding && (
                    <span
                      key={`bl-r-${flashBurstId}`}
                      aria-hidden="true"
                      className="coffee-blaulicht-right pointer-events-none absolute left-[23.3%] top-[19.9%] w-[24px] h-[24px] rounded-full bg-[radial-gradient(circle,#ffffff_0%,#38bdf8_26%,#1d4ed8_56%,rgba(37,99,235,0.4)_76%,transparent_100%)] shadow-[0_0_12px_4px_rgba(37,99,235,0.98)]"
                    />
                  )}
                </span>

                {/* Zylindrischer Porzellan-Glanzstreifen */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-[10%] w-[10%] bg-gradient-to-r from-white/55 via-white/20 to-transparent"
                />
              </span>

              {/* Dezenter Untersetzer-Schatten */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-[4px] left-[6px] right-[6px] h-[5px] rounded-full bg-black/55 blur-[2px]"
              />
            </span>
          </button>

          {/* Rechte Info-Spalte: großer Zähler + klarer Hinweis */}
          <div className="min-w-0 flex-1 flex flex-col items-start justify-center">
            <div
              className={`font-mono tabular-nums text-2xl font-bold leading-none transition-colors ${
                isExploding
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-900 dark:text-white'
              }`}
            >
              {count}
            </div>
            <div className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-400">
              {isExploding ? (
                <span className="text-red-600 dark:text-red-400 font-semibold">
                  Tasse explodiert!
                </span>
              ) : (
                <>
                  Tasse klicken für{' '}
                  <span className="text-amber-600 dark:text-amber-300 font-medium">+1 Kaffee</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {explosionOverlay}
    </div>
  );
};
