import React from 'react';

interface UkkLogoProps {
  /** 'full' = Kreuz-Stethoskop + UKK | UNFALLKLINIKEN KÖLN, 'mark' = nur das Emblem */
  variant?: 'full' | 'mark';
  className?: string;
}

/**
 * Offizielles UKK Unfallkliniken Köln Logo (vektorisiert nach Originalvorlage):
 * Zweifarbiges medizinisches Kreuz (Karmesinrot + Anthrazit/Weiß im Dark Mode)
 * mit integriertem Stethoskop + Wortmarke "UKK | UNFALLKLINIKEN KÖLN".
 */
export const UkkLogo: React.FC<UkkLogoProps> = ({ variant = 'full', className = '' }) => {
  if (variant === 'mark') {
    return (
      <svg
        viewBox="0 0 112 112"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="UKK Unfallkliniken Köln Emblem"
        className={className || 'w-10 h-10'}
      >
        {/* Roter oberer & rechter Kreuzarm (abgerundet) */}
        <path
          d="M42 42V24C42 15.16 49.16 8 58 8C66.84 8 74 15.16 74 24V42H92C100.84 42 108 49.16 108 58C108 66.84 100.84 74 92 74H79"
          stroke="#C8102E"
          strokeWidth="12"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Schwarzer/Heller linker & unterer Kreuzarm */}
        <path
          d="M24 42C15.16 42 8 49.16 8 58C8 66.84 15.16 74 24 74H42V92C42 100.84 49.16 108 58 108C66.84 108 74 100.84 74 92V74"
          className="stroke-slate-950 dark:stroke-slate-100"
          strokeWidth="12"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Stethoskop-Bügel links oben & Schlauch quer durch das Kreuz */}
        <path
          d="M22 25C15 29 14 40 20 47C26 54 36 53 41 46C45 40 43 30 37 26"
          className="stroke-slate-950 dark:stroke-slate-100"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="24" r="3.4" className="fill-slate-950 dark:fill-slate-100" />
        <circle cx="35" cy="25" r="3.4" className="fill-slate-950 dark:fill-slate-100" />
        {/* Stethoskop-Schlauch zur Bruststück-Membran rechts */}
        <path
          d="M29 53C33 65 44 68 55 62C65 57 74 56 84 62C90 66 90 73 84 76"
          className="stroke-slate-950 dark:stroke-slate-100"
          strokeWidth="5.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx="82"
          cy="76"
          r="5.5"
          className="fill-white dark:fill-slate-950 stroke-slate-950 dark:stroke-slate-100"
          strokeWidth="4"
        />
      </svg>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-3.5 select-none ${className}`}
      aria-label="UKK Unfallkliniken Köln"
    >
      <UkkLogo variant="mark" className="w-14 h-14 sm:w-16 sm:h-16 shrink-0" />
      <div className="flex items-center gap-3 min-w-0">
        <span className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 dark:text-white leading-none">
          UKK
        </span>
        <span
          aria-hidden="true"
          className="w-[3px] h-10 sm:h-11 rounded-full bg-[#C8102E] shrink-0"
        />
        <div className="flex flex-col leading-[1.06] font-display font-extrabold tracking-tight text-slate-950 dark:text-white uppercase text-[13px] sm:text-[15px]">
          <span>UNFALLKLINIKEN</span>
          <span>KÖLN</span>
        </div>
      </div>
    </div>
  );
};
