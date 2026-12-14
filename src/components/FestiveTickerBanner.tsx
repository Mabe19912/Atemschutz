import React from 'react';

const BANNER_TRUCK_IMAGE = '/assets/aistudio/image_ef00eabf-Photoroom_ce26bd76.png';

function FireTruckGraphic() {
  return (
    <img
      src={BANNER_TRUCK_IMAGE}
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      className="h-7 sm:h-8 w-auto object-contain shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)] select-none pointer-events-none"
    />
  );
}

function TickerSegment() {
  return (
    <div className="inline-flex items-center gap-4 px-8 shrink-0">
      <FireTruckGraphic />

      <span className="font-display text-xs sm:text-sm font-extrabold tracking-[0.08em] text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] whitespace-nowrap">
        Ist jetzt Lage oder is ernst?
      </span>

      <FireTruckGraphic />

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
      aria-label="Einsatz-Banner"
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
