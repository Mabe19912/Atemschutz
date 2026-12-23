import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Images,
  Maximize2,
  Pause,
  Play,
  X,
} from 'lucide-react';
import { YEAR_2026_GALLERY_ITEMS } from '../data/year2026Gallery';

const SLIDE_INTERVAL_MS = 4000;

export const Year2026GalleryCard: React.FC = () => {
  const items = YEAR_2026_GALLERY_ITEMS;
  const total = items.length;

  const [index, setIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const goNext = useCallback(() => {
    setIndex((prev) => (prev + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    setIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  // Automatisches Durchlaufen der Bildergalerie
  useEffect(() => {
    if (!isPlaying || lightboxOpen || total <= 1) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % total);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, lightboxOpen, total]);

  // Nächstes Bild vorladen für fließende Übergänge
  useEffect(() => {
    if (total <= 1) return;
    const nextItem = items[(index + 1) % total];
    if (nextItem) {
      const preload = new Image();
      preload.src = nextItem.src;
    }
  }, [index, items, total]);

  // Tastatursteuerung in der Großansicht
  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, goNext, goPrev]);

  if (total === 0) return null;
  const current = items[index] ?? items[0];

  return (
    <>
      <aside
        className="no-print max-w-lg mx-auto w-full min-[1120px]:max-w-none min-[1120px]:fixed min-[1120px]:top-[96px] min-[1120px]:right-4 min-[1120px]:z-40 min-[1120px]:w-[min(360px,calc(50vw-276px))]"
        aria-label="Bildergalerie Unser Jahr 2026"
      >
        <div className="w-full rounded-xl border border-amber-500/45 bg-slate-900/95 text-slate-100 shadow-2xl backdrop-blur-md overflow-hidden">
          {/* Kopfzeile – exakt gespiegelt zum linken Spotify-Player */}
          <div className="px-3 py-2 flex items-center justify-between gap-2 bg-gradient-to-r from-red-950/90 via-slate-900 to-slate-900 border-b border-slate-800/80">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                <Images className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-white truncate leading-tight">
                  Unser Jahr 2026
                </div>
                <div className="text-[10px] text-amber-300/90 leading-tight tabular-nums truncate">
                  {current.date} · Bild {index + 1} / {total}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={goPrev}
                title="Vorheriges Bild"
                aria-label="Vorheriges Bild"
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 transition-colors shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setIsPlaying((v) => !v)}
                title={isPlaying ? 'Diashow pausieren' : 'Diashow fortsetzen'}
                aria-label={isPlaying ? 'Diashow pausieren' : 'Diashow fortsetzen'}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors shrink-0"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5 ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={goNext}
                title="Nächstes Bild"
                aria-label="Nächstes Bild"
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-200 transition-colors shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                title="Bild groß anzeigen"
                aria-label="Bild groß anzeigen"
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors shrink-0"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Bildbereich – exakt dieselbe Höhe (152px) wie der Spotify-Player links */}
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            title="Klicken für Großansicht"
            className="group relative w-full h-[152px] bg-[#121212] overflow-hidden block focus:outline-none"
          >
            {/* Sanft weichgezeichneter Hintergrund, damit hoch- und querformatige Fotos nahtlos wirken */}
            <img
              src={current.src}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover scale-110 blur-md opacity-30 pointer-events-none select-none"
            />
            <img
              key={current.src}
              src={current.src}
              alt={`Unser Jahr 2026 – Aufnahme vom ${current.date}`}
              className="relative z-10 w-full h-full object-contain transition-opacity duration-500"
            />
          </button>
        </div>
      </aside>

      {/* Großansicht (Lightbox) beim Anklicken */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Unser Jahr 2026 – Großansicht"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative max-w-4xl w-full rounded-2xl border border-amber-400/50 bg-slate-900 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 flex items-center justify-between gap-3 bg-gradient-to-r from-red-950/90 via-slate-900 to-slate-900 border-b border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <Images className="w-4 h-4 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">Unser Jahr 2026</div>
                  <div className="text-xs text-amber-300/90 tabular-nums">
                    {current.date} · Bild {index + 1} von {total}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Großansicht schließen"
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative bg-slate-950 flex items-center justify-center min-h-[300px] max-h-[75vh] p-2">
              <img
                src={current.src}
                alt={`Unser Jahr 2026 – Aufnahme vom ${current.date}`}
                className="max-h-[72vh] max-w-full object-contain rounded"
              />
              <button
                type="button"
                onClick={goPrev}
                aria-label="Vorheriges Bild"
                className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-white flex items-center justify-center shadow-lg transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label="Nächstes Bild"
                className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-white flex items-center justify-center shadow-lg transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
