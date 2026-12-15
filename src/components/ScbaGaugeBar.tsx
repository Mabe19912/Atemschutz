import React from 'react';
import { SCBA_SPECS } from '../utils/scbaPhysics';
import type { ScbaType } from '../types/asu';

interface ScbaGaugeBarProps {
  scbaType: ScbaType;
  estimatedBar: number;
  retreatThresholdBar: number;
}

export const ScbaGaugeBar: React.FC<ScbaGaugeBarProps> = ({
  scbaType,
  estimatedBar,
  retreatThresholdBar,
}) => {
  const spec = SCBA_SPECS[scbaType] || SCBA_SPECS['300_6L'];
  const pct = Math.min(100, Math.max(0, (estimatedBar / spec.nominalBar) * 100));
  const warnPct = Math.min(100, Math.max(0, (spec.warningBar / spec.nominalBar) * 100));
  const retreatPct = Math.min(100, Math.max(0, (retreatThresholdBar / spec.nominalBar) * 100));

  let fillClass = 'bg-emerald-500';
  if (estimatedBar <= spec.warningBar + 5) {
    fillClass = 'bg-red-500';
  } else if (estimatedBar <= retreatThresholdBar) {
    fillClass = 'bg-amber-500';
  }

  return (
    <div className="relative h-2.5 w-full rounded-sm bg-slate-100 dark:bg-slate-800 overflow-hidden">
      <div
        className={`h-full transition-all duration-300 ${fillClass}`}
        style={{ width: `${pct}%` }}
      />
      <div
        title={`Restdruckwarner (${spec.warningBar} bar)`}
        className="absolute top-0 bottom-0 w-0.5 bg-red-300/80"
        style={{ left: `${warnPct}%` }}
      />
      <div
        title={`Umkehrdruck (${retreatThresholdBar} bar)`}
        className="absolute top-0 bottom-0 w-0.5 bg-amber-300/70"
        style={{ left: `${retreatPct}%` }}
      />
    </div>
  );
};
