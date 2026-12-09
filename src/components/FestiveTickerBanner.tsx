import React from 'react';

function SantaHatIcon({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 36 32"
      className={`w-6 h-5 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] ${
        flip ? '-scale-x-100' : ''
      }`}
      aria-hidden="true"
    >
      {/* Red hat body */}
      <path
        d="M5 23 C7 10, 16 3, 27 6 C30 7, 32 10, 31 13 C27 11, 24 12, 23 15 C22 18, 23 21, 24 23 Z"
        fill="#dc2626"
        stroke="#991b1b"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Highlight */}
      <path
        d="M10 20 C11 12, 16 7, 23 7.5"
        fill="none"
        stroke="#fca5a5"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.6"
      />
      {/* White pom-pom */}
      <circle cx="31" cy="13.5" r="3.4" fill="#ffffff" stroke="#e2e8f0" strokeWidth="0.9" />
      {/* White fur brim */}
      <rect
        x="3"
        y="21.5"
        width="23"
        height="6.2"
        rx="3.1"
        fill="#ffffff"
        stroke="#e2e8f0"
        strokeWidth="1"
      />
    </svg>
  );
}

function TickerSegment() {
  return (
    <div className="inline-flex items-center gap-3 px-8 shrink-0">
      <span className="inline-flex items-center gap-1.5" aria-hidden="true">
        <SantaHatIcon />
        <SantaHatIcon flip />
        <SantaHatIcon />
      </span>

      <span className="font-display text-xs sm:text-sm font-extrabold tracking-[0.14em] text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] whitespace-nowrap">
        DER WERNER WÜNSCHT EUCH EIN FROHES WEIHNACHTSFEST
      </span>

      <span className="inline-flex items-center gap-1.5" aria-hidden="true">
        <SantaHatIcon flip />
        <SantaHatIcon />
        <SantaHatIcon flip />
      </span>

      <span className="text-amber-300/60 px-2 select-none" aria-hidden="true">
        ✦
      </span>
    </div>
  );
}

export const FestiveTickerBanner: React.FC = () => {
  return (
    <div
      className="no-print sticky top-0 z-50 w-full h-9 overflow-hidden border-b border-amber-400/35 bg-gradient-to-r from-red-950 via-red-800 to-red-950 shadow-[0_2px_12px_rgba(127,29,29,0.45)] flex items-center select-none"
      role="region"
      aria-label="Weihnachtsgruß"
    >
      <div className="festive-marquee-track flex items-center w-max">
        <div className="flex items-center shrink-0">
          <TickerSegment />
          <TickerSegment />
          <TickerSegment />
        </div>
        <div className="flex items-center shrink-0" aria-hidden="true">
          <TickerSegment />
          <TickerSegment />
          <TickerSegment />
        </div>
      </div>
    </div>
  );
};
