import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { Squad, WorkloadLevel } from '../types/asu';
import { computeSquadTelemetry, WORKLOAD_SPECS } from '../utils/scbaPhysics';

interface PressureCheckModalProps {
  squad: Squad;
  nowMs: number;
  onClose: () => void;
  onSave: (
    squadId: string,
    updatedBars: Record<string, number>,
    location: string,
    workload: WorkloadLevel
  ) => void;
}

const LOCATION_QUICK_TAGS = [
  'Treppenhaus EG',
  '1. OG Flur · verraucht',
  '2. OG Brandraum',
  'Dachgeschoss',
  'Tiefgarage',
  'Auf dem Rückweg zum Ausgang',
];

export const PressureCheckModal: React.FC<PressureCheckModalProps> = ({
  squad,
  nowMs,
  onClose,
  onSave,
}) => {
  const telemetry = computeSquadTelemetry(squad, nowMs);
  const [bars, setBars] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    telemetry.memberTelemetry.forEach((m) => {
      initial[m.id] = m.estimatedBar;
    });
    return initial;
  });
  const [location, setLocation] = useState(squad.lastKnownLocation || '');
  const [workload, setWorkload] = useState<WorkloadLevel>(squad.workload);

  const adjustBar = (memberId: string, delta: number) => {
    setBars((prev) => ({
      ...prev,
      [memberId]: Math.max(0, Math.min(350, (prev[memberId] ?? 0) + delta)),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(squad.id, bars, location.trim(), workload);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Druckabfrage · {squad.callsign}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Gemeldete Flaschendrücke über Funk erfassen (Einsatzzeit {telemetry.elapsedFormatted})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            aria-label="Schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-3">
            {squad.members.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 dark:text-white truncate">{m.name}</div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    {m.roleLabel} · Vorher {m.lastBar} bar
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => adjustBar(m.id, -10)}
                    className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200"
                  >
                    -10
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={350}
                    required
                    value={bars[m.id] ?? 0}
                    onChange={(e) =>
                      setBars((prev) => ({
                        ...prev,
                        [m.id]: Math.max(0, Math.min(350, Number(e.target.value))),
                      }))
                    }
                    className="w-20 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-center font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <button
                    type="button"
                    onClick={() => adjustBar(m.id, 10)}
                    className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200"
                  >
                    +10
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Aktueller Standort / Lagemeldung
            </label>
            <input
              type="text"
              maxLength={120}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="z. B. 2. OG Treppenhaus West, leichte Verrauchung"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {LOCATION_QUICK_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setLocation(tag)}
                  className="px-2.5 py-1 rounded-md border border-slate-300/80 dark:border-slate-700/80 bg-slate-100/70 dark:bg-slate-800/70 hover:bg-slate-200 dark:hover:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300 transition-colors"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Belastungsstufe aktualisieren
            </label>
            <select
              value={workload}
              onChange={(e) => setWorkload(e.target.value as WorkloadLevel)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              {Object.values(WORKLOAD_SPECS).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label} — {w.description}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors"
            >
              Druckmeldung speichern
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
