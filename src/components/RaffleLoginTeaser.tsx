import React, { useEffect, useState } from 'react';
import { Gift, ShieldCheck, Sparkles, UserPlus, Video } from 'lucide-react';

interface PublicRaffleTeaserData {
  title: string;
  subtitle: string;
  status: 'open' | 'closed' | 'drawn';
  endsAtLabel: string;
  topPrize: string;
  secondPrize?: string;
  secondPrizeImage?: string;
  participantCount: number;
  clipCount: number;
}

function isSafeImageSrc(src?: string): boolean {
  if (!src) return false;
  if (src.startsWith('/assets/') && !src.includes('..')) return true;
  try {
    return new URL(src).protocol === 'https:';
  } catch {
    return false;
  }
}

export const RaffleLoginTeaser: React.FC = () => {
  const [teaser, setTeaser] = useState<PublicRaffleTeaserData | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/raffle/public-teaser', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicRaffleTeaserData | null) => {
        if (!cancelled && data) {
          setTeaser(data);
        }
      })
      .catch(() => {
        // ignore transient network issue
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!teaser || teaser.status === 'drawn') return null;

  const hasSecondPrizeImg = isSafeImageSrc(teaser.secondPrizeImage);

  return (
    <section
      className="rounded-xl border border-indigo-400/60 bg-gradient-to-r from-indigo-950 via-purple-950/95 to-amber-950/85 text-white px-4 py-3 shadow-lg"
      aria-label="Gewinnspiel-Hinweis"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="w-9 h-9 rounded-lg bg-indigo-500/30 border border-indigo-300/45 flex items-center justify-center shrink-0 mt-0.5">
            <Gift className="w-5 h-5 text-amber-300" />
          </span>
          <div className="min-w-0 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Community-Gewinnspiel 2026 · Neue Kollegen willkommen!</span>
            </div>
            <div className="text-xs sm:text-sm font-bold text-white leading-snug">
              1. Platz: <span className="text-amber-300">{teaser.topPrize}</span>
              {teaser.secondPrize && (
                <>
                  {' '}
                  · 2. Platz: <span className="text-sky-300">{teaser.secondPrize}</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-indigo-200/90">
              <span className="inline-flex items-center gap-1 text-emerald-200">
                <UserPlus className="w-3 h-3" />
                Neu hier? Jetzt registrieren &amp; mit deinem Werber durchstarten!
              </span>
              <span className="inline-flex items-center gap-1">
                <Video className="w-3 h-3 text-amber-300" />
                Neuen Kollegen (Name + Dienstnr.) angeben &amp; Clip-Link 2026 senden
              </span>
              <span className="inline-flex items-center gap-1 text-indigo-200">
                <ShieldCheck className="w-3 h-3" />
                Clips privat (nur Inhaber sichtbar)
              </span>
            </div>
          </div>
        </div>

        {hasSecondPrizeImg && (
          <div className="hidden sm:flex items-center gap-2 rounded-lg border border-white/20 bg-slate-950/45 p-1.5 shrink-0">
            <img
              src={teaser.secondPrizeImage}
              alt={teaser.secondPrize || 'Platz 2 FiveM Fahrzeug'}
              className="w-20 h-12 rounded object-cover"
              loading="lazy"
            />
            <div className="pr-1.5 text-left max-w-[140px]">
              <div className="text-[10px] font-extrabold uppercase tracking-wide text-sky-300">
                2. Platz
              </div>
              <div className="text-[11px] font-bold text-white leading-tight truncate">
                {teaser.secondPrize || 'Gewinn Platz 2'}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
