import React, { useEffect, useRef, useState } from 'react';
import { Coffee, RotateCcw } from 'lucide-react';

interface CoffeeCounterMugProps {
  storageScope?: string;
}

const TRUCK_IMAGE_SRC =
  '/assets/aistudio/Screenshot_2026-06-02_104412-removebg-preview_7e12e9b2.png';
const EXPLOSION_AUDIO_SRC = '/assets/aistudio/arbeitszeitbetrug_cd906385.mp3';

const FLASH_DURATION_MS = 1000;
const EXPLOSION_DURATION_MS = 4200;
const EXPLOSION_MILESTONES = new Set([50, 100]);

interface ExplosionParticle {
  id: string;
  tx: string;
  ty: string;
  rot: string;
  kind: 'porcelain' | 'coffee' | 'ember' | 'handle';
  sizeClass: string;
}

const EXPLOSION_PARTICLES: ExplosionParticle[] = [
  { id: 'p1', tx: '-54px', ty: '-42px', rot: '-165deg', kind: 'porcelain', sizeClass: 'w-4 h-3 rounded-sm' },
  { id: 'p2', tx: '58px', ty: '-38px', rot: '185deg', kind: 'handle', sizeClass: 'w-4 h-6 rounded-r-full border-[3px] border-l-0 border-slate-100 bg-transparent' },
  { id: 'p3', tx: '-46px', ty: '32px', rot: '-210deg', kind: 'porcelain', sizeClass: 'w-3.5 h-2.5 rounded-sm' },
  { id: 'p4', tx: '48px', ty: '34px', rot: '140deg', kind: 'porcelain', sizeClass: 'w-3 h-3 rounded-sm' },
  { id: 'p5', tx: '-14px', ty: '-58px', rot: '-95deg', kind: 'porcelain', sizeClass: 'w-3 h-2.5 rounded-sm' },
  { id: 'p6', tx: '22px', ty: '-54px', rot: '125deg', kind: 'coffee', sizeClass: 'w-2.5 h-2.5 rounded-full' },
  { id: 'p7', tx: '-62px', ty: '-4px', rot: '-120deg', kind: 'coffee', sizeClass: 'w-3 h-2 rounded-full' },
  { id: 'p8', tx: '64px', ty: '4px', rot: '90deg', kind: 'coffee', sizeClass: 'w-2.5 h-2.5 rounded-full' },
  { id: 'p9', tx: '-26px', ty: '46px', rot: '-75deg', kind: 'ember', sizeClass: 'w-2 h-2 rounded-full' },
  { id: 'p10', tx: '30px', ty: '-22px', rot: '150deg', kind: 'ember', sizeClass: 'w-2 h-2 rounded-full' },
  { id: 'p11', tx: '-34px', ty: '-26px', rot: '-140deg', kind: 'ember', sizeClass: 'w-1.5 h-1.5 rounded-full' },
  { id: 'p12', tx: '10px', ty: '48px', rot: '110deg', kind: 'coffee', sizeClass: 'w-2.5 h-2 rounded-full' },
];

export const CoffeeCounterMug: React.FC<CoffeeCounterMugProps> = ({
  storageScope = 'default',
}) => {
  const storageKey = `bf_koeln_coffee_counter_v1_${storageScope}`;

  const [count, setCount] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw !== null ? Number.parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    } catch {
      return 0;
    }
  });

  const [flashBurstId, setFlashBurstId] = useState(0);
  const [isFlashing, setIsFlashing] = useState(false);
  const [explosionBurstId, setExplosionBurstId] = useState(0);
  const [explosionMilestone, setExplosionMilestone] = useState<number | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const flashTimerRef = useRef<number | null>(null);
  const explosionTimerRef = useRef<number | null>(null);
  const explosionAudioRef = useRef<HTMLAudioElement | null>(null);

  const isExploding = explosionMilestone !== null;

  // Sync counter when user switches account
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw !== null ? Number.parseInt(raw, 10) : 0;
      setCount(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
    } catch {
      setCount(0);
    }
  }, [storageKey]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      if (explosionTimerRef.current !== null) {
        window.clearTimeout(explosionTimerRef.current);
      }
      if (explosionAudioRef.current) {
        explosionAudioRef.current.pause();
        explosionAudioRef.current.currentTime = 0;
        explosionAudioRef.current = null;
      }
    };
  }, []);

  const persistCount = (next: number) => {
    try {
      window.localStorage.setItem(storageKey, String(next));
    } catch {
      // ignore storage quota issues
    }
  };

  const triggerMugExplosion = (milestone: number) => {
    setExplosionMilestone(milestone);
    setExplosionBurstId((prev) => prev + 1);

    if (explosionTimerRef.current !== null) {
      window.clearTimeout(explosionTimerRef.current);
    }
    explosionTimerRef.current = window.setTimeout(() => {
      setExplosionMilestone(null);
      explosionTimerRef.current = null;
    }, EXPLOSION_DURATION_MS);

    try {
      if (!explosionAudioRef.current) {
        explosionAudioRef.current = new Audio(EXPLOSION_AUDIO_SRC);
        explosionAudioRef.current.preload = 'auto';
      }
      const audio = explosionAudioRef.current;
      audio.pause();
      audio.currentTime = 0;
      audio.volume = 0.9;
      void audio.play().catch(() => {
        // ignore browser autoplay rejection if any
      });
    } catch {
      // ignore audio playback errors
    }
  };

  const handleSipClick = () => {
    const next = count + 1;
    setCount(next);
    persistCount(next);

    if (EXPLOSION_MILESTONES.has(next)) {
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
    setCount(0);
    persistCount(0);
    setExplosionMilestone(null);
    if (explosionTimerRef.current !== null) {
      window.clearTimeout(explosionTimerRef.current);
      explosionTimerRef.current = null;
    }
    if (explosionAudioRef.current) {
      explosionAudioRef.current.pause();
      explosionAudioRef.current.currentTime = 0;
    }
  };

  return (
    <div
      key={isExploding ? `shake-${explosionBurstId}` : 'idle'}
      className={`px-3.5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/90 select-none overflow-visible ${
        isExploding ? 'coffee-explosion-shake' : ''
      }`}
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
          title="Klicken für +1 Tasse Kaffee (Blaulicht blinkt kurz auf)"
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

          {/* Explosions-Effekt bei 50 & 100 Tassen */}
          {isExploding && (
            <span
              key={`boom-${explosionBurstId}`}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 overflow-visible"
            >
              {/* Druckwelle */}
              <span className="coffee-explosion-shockwave absolute left-1/2 top-1/2 w-16 h-16 rounded-full border-orange-400/90" />

              {/* Feuerball */}
              <span className="coffee-explosion-flash absolute left-1/2 top-1/2 w-20 h-20 rounded-full bg-[radial-gradient(circle,#fffbeb_0%,#facc15_28%,#f97316_58%,#dc2626_80%,transparent_100%)] blur-[1px]" />

              {/* Rauchwolke */}
              <span className="coffee-explosion-smoke absolute left-1/2 top-1/2 w-20 h-16 rounded-full bg-[radial-gradient(circle,rgba(71,85,105,0.8)_0%,rgba(30,41,59,0.55)_52%,transparent_100%)] blur-[3px]" />

              {/* Fliegende Porzellanscherben, Henkel, Kaffeespritzer & Funken */}
              {EXPLOSION_PARTICLES.map((p) => {
                const bgClass =
                  p.kind === 'porcelain'
                    ? 'bg-gradient-to-br from-white to-slate-300 border border-slate-400/80 shadow-sm'
                    : p.kind === 'coffee'
                    ? 'bg-amber-950 shadow-[0_0_4px_rgba(120,53,15,0.8)]'
                    : p.kind === 'ember'
                    ? 'bg-amber-300 shadow-[0_0_8px_2px_rgba(249,115,22,0.95)]'
                    : 'shadow-sm';
                return (
                  <span
                    key={p.id}
                    style={
                      {
                        '--tx': p.tx,
                        '--ty': p.ty,
                        '--rot': p.rot,
                      } as React.CSSProperties
                    }
                    className={`coffee-explosion-shard absolute left-1/2 top-1/2 ${p.sizeClass} ${bgClass}`}
                  />
                );
              })}

              {/* Explodiert-Hinweis */}
              <span className="coffee-explosion-banner absolute inset-0 flex flex-col items-center justify-center">
                <span className="px-2 py-0.5 rounded bg-red-600 text-white font-mono text-[10px] font-black tracking-wider uppercase shadow-[0_2px_10px_rgba(220,38,38,0.85)] border border-amber-300/80 whitespace-nowrap">
                  BOOM! {explosionMilestone}
                </span>
                <span className="mt-1 px-1.5 py-0.5 rounded bg-slate-950/90 text-amber-300 font-mono text-[8.5px] font-bold tracking-tight uppercase border border-amber-500/50 whitespace-nowrap shadow">
                  Arbeitszeitbetrug!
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
  );
};
