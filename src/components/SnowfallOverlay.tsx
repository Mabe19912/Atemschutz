import React from 'react';

interface SnowflakeSpec {
  id: number;
  leftPct: number;
  sizePx: number;
  opacity: number;
  durationSec: number;
  delaySec: number;
  driftPx: number;
}

// Deterministische, dezente Verteilung (28 kleine Schneeflocken) – ruhig & nicht störend
const SNOWFLAKES: SnowflakeSpec[] = Array.from({ length: 28 }, (_, i) => {
  const leftPct = Number((((i * 37.3 + 5.7) % 98) + 1).toFixed(2));
  const sizePx = Number((2.2 + ((i * 1.13) % 2.4)).toFixed(1)); // 2.2px – 4.6px
  const opacity = Number((0.2 + ((i * 0.09) % 0.24)).toFixed(2)); // 0.20 – 0.44
  const durationSec = Number((15 + ((i * 3.7) % 14)).toFixed(1)); // 15s – 29s langsam
  const delaySec = Number((-((i * 2.9) % 26)).toFixed(1)); // sofort verteilt im Bild
  const driftPx = Math.round(((i % 2 === 0 ? 1 : -1) * (12 + ((i * 5) % 16))));
  return { id: i, leftPct, sizePx, opacity, durationSec, delaySec, driftPx };
});

export const SnowfallOverlay: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="no-print gentle-snow-layer fixed inset-0 z-30 pointer-events-none overflow-hidden select-none"
    >
      {SNOWFLAKES.map((flake) => (
        <span
          key={flake.id}
          className="gentle-snowflake block absolute -top-3 rounded-full bg-sky-400/55 dark:bg-white shadow-[0_0_4px_rgba(255,255,255,0.45)]"
          style={
            {
              left: `${flake.leftPct}%`,
              width: `${flake.sizePx}px`,
              height: `${flake.sizePx}px`,
              opacity: flake.opacity,
              animationDuration: `${flake.durationSec}s`,
              animationDelay: `${flake.delaySec}s`,
              '--snow-drift': `${flake.driftPx}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
