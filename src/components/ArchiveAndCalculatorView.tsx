import React, { useState } from 'react';
import { Calculator, Check, Copy, FileText, Printer } from 'lucide-react';
import type { ArchivedIncidentRecord, ScbaType, WorkloadLevel } from '../types/asu';
import { buildDiscordReport } from '../utils/reportExport';
import { SCBA_SPECS, WORKLOAD_SPECS } from '../utils/scbaPhysics';

interface ArchiveAndCalculatorViewProps {
  archive: ArchivedIncidentRecord[];
}

export const ArchiveAndCalculatorView: React.FC<ArchiveAndCalculatorViewProps> = ({
  archive,
}) => {
  const [selectedId, setSelectedId] = useState<string>(archive[0]?.incident.id || '');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Interactive FwDV 7 Calculator State
  const [calcScba, setCalcScba] = useState<ScbaType>('300_6L');
  const [calcStartBar, setCalcStartBar] = useState<number>(300);
  const [calcWorkload, setCalcWorkload] = useState<WorkloadLevel>('normal');
  const [calcApproachMin, setCalcApproachMin] = useState<number>(7);

  const spec = SCBA_SPECS[calcScba];
  const workload = WORKLOAD_SPECS[calcWorkload];
  const usableLiters = Math.max(0, (calcStartBar - spec.warningBar) * spec.volumeLiters);
  const totalMinutes = usableLiters / workload.amvLitersPerMin;
  const barPerMin = workload.amvLitersPerMin / spec.volumeLiters;

  // FwDV 7 — 1/3- und 2/3-Regel
  const oneThirdBar = Math.round((calcStartBar * 2) / 3); // 1/3 verbraucht -> 2/3 Restdruck (z. B. 200 bar)
  const twoThirdsBar = Math.round(calcStartBar / 3); // 2/3 verbraucht -> 1/3 Restdruck (z. B. 100 bar)
  const approachDropBar = Math.round(calcApproachMin * barPerMin);
  const doubleApproachBar = 2 * approachDropBar; // FwDV 7: Rückweg = doppelter Hinweg
  const retreatBar = Math.min(
    calcStartBar,
    Math.max(twoThirdsBar, spec.warningBar + 45, doubleApproachBar + spec.warningBar)
  );
  const pressureAtTarget = Math.max(0, calcStartBar - approachDropBar);
  const maxWorkAtTargetMin = Math.max(0, (pressureAtTarget - retreatBar) / barPerMin);
  const exceedsOneThirdRule = pressureAtTarget <= oneThirdBar;

  const selectedRecord = archive.find((r) => r.incident.id === selectedId) || archive[0] || null;

  const handleCopyArchive = async (rec: ArchivedIncidentRecord) => {
    const text = buildDiscordReport(rec.incident, rec.squads, rec.logs);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(rec.incident.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left 7 Cols: Einsatz-Archiv */}
      <section className="xl:col-span-7 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Einsatz-Archiv & Protokolle
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Abgeschlossene Atemschutzüberwachungen für Leitstelle und Discord-Export
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Drucken / PDF</span>
          </button>
        </div>

        {archive.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <FileText className="w-7 h-7 text-slate-500 mx-auto" />
            <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Noch keine archivierten Einsätze
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Sobald du einen aktiven Einsatz in der Überwachung beendest und archivierst, erscheint das vollständige Protokoll hier.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {archive.map((rec) => {
                const isSelected = selectedRecord?.incident.id === rec.incident.id;
                return (
                  <button
                    key={rec.incident.id}
                    type="button"
                    onClick={() => setSelectedId(rec.incident.id)}
                    className={`text-left rounded-xl border p-4 transition-colors ${
                      isSelected
                        ? 'border-amber-500/80 bg-white dark:bg-slate-900'
                        : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                        {rec.incident.incidentNumber}
                      </span>
                      <span className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                        {new Date(rec.incident.startedAtIso).toLocaleDateString('de-DE')}
                      </span>
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {rec.incident.keyword}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 truncate">
                      {rec.incident.location} · {rec.squads.length} Trupps
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedRecord && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div>
                    <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
                      {selectedRecord.incident.incidentNumber} · {selectedRecord.incident.radioChannel}
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                      {selectedRecord.incident.keyword}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {selectedRecord.incident.location} · ASÜ: {selectedRecord.incident.supervisor}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyArchive(selectedRecord)}
                    className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                  >
                    {copiedId === selectedRecord.incident.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {copiedId === selectedRecord.incident.id ? 'Kopiert' : 'Discord-Export'}
                    </span>
                  </button>
                </div>

                <pre className="whitespace-pre-wrap text-xs font-mono text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 p-4 max-h-96 overflow-y-auto leading-relaxed">
                  {buildDiscordReport(
                    selectedRecord.incident,
                    selectedRecord.squads,
                    selectedRecord.logs
                  )}
                </pre>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Right 5 Cols: FwDV 7 Luftvorrats- & Rückzugs-Rechner */}
      <section className="xl:col-span-5 space-y-4 no-print">
        <div className="flex items-center gap-2">
          <Calculator className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              FwDV 7 Luftvorrats- & 1/3–2/3-Rechner
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              1/3-Anmarschgrenze, 2/3-Marke und Rückzugsdruck (doppelter Hinweg + Reserve) berechnen
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Gerätetyp</label>
              <select
                value={calcScba}
                onChange={(e) => {
                  const next = e.target.value as ScbaType;
                  setCalcScba(next);
                  setCalcStartBar(SCBA_SPECS[next].nominalBar);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {Object.values(SCBA_SPECS).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Belastung (AMV)</label>
              <select
                value={calcWorkload}
                onChange={(e) => setCalcWorkload(e.target.value as WorkloadLevel)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {Object.values(WORKLOAD_SPECS).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Anfangsdruck (bar)
              </label>
              <input
                type="number"
                min={100}
                max={320}
                value={calcStartBar}
                onChange={(e) => setCalcStartBar(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Anmarschzeit zum Ziel (min)
              </label>
              <input
                type="number"
                min={1}
                max={45}
                value={calcApproachMin}
                onChange={(e) => setCalcApproachMin(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 grid grid-cols-2 gap-4">
            <div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">1/3-Regel (Anmarsch-Limit)</div>
              <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-sky-600 dark:text-sky-400">
                {oneThirdBar} bar
              </div>
              <div className="text-[10px] text-slate-500">1/3 verbraucht · 2/3 Rest</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">2/3-Regel (Standard-Rückzug)</div>
              <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-amber-800 dark:text-amber-300">
                {twoThirdsBar} bar
              </div>
              <div className="text-[10px] text-slate-500">2/3 verbraucht · 1/3 Rest</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">Nutzbare Luft (bis {spec.warningBar} bar)</div>
              <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                {Math.round(usableLiters)} L ({totalMinutes.toFixed(1)} min)
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400">Spätester Umkehrdruck (FwDV 7)</div>
              <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-amber-600 dark:text-amber-400">
                {retreatBar} bar
              </div>
              <div className="text-[10px] text-slate-500">
                {barPerMin.toFixed(1)} bar/min Verbrauch
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs text-slate-700 dark:text-slate-300 space-y-1">
            <div>
              <span className="text-slate-600 dark:text-slate-400">Hinweg-Verbrauch ({calcApproachMin} min):</span>{' '}
              <span className="font-mono text-slate-900 dark:text-white">
                {approachDropBar} bar (Rest am Ziel: {pressureAtTarget} bar)
              </span>
            </div>
            <div>
              <span className="text-slate-600 dark:text-slate-400">Rückweg-Reserve (doppelter Hinweg):</span>{' '}
              <span className="font-mono text-amber-800 dark:text-amber-300">
                {doubleApproachBar} bar + {spec.warningBar} bar Warnsignal
              </span>
            </div>
            <div>
              <span className="text-slate-600 dark:text-slate-400">Verbleibende Arbeitszeit am Ziel:</span>{' '}
              <span className="font-mono text-slate-900 dark:text-white">{maxWorkAtTargetMin.toFixed(1)} min</span>
            </div>
            {exceedsOneThirdRule && (
              <p className="text-[11px] text-red-800 dark:text-red-300 font-semibold pt-1">
                Achtung (1/3-Regel überschritten): Hinweg verbraucht mehr als 1/3 des Anfangsdrucks — sofortigen Rückzug einleiten!
              </p>
            )}
            <p className="text-[11px] text-slate-600 dark:text-slate-400 pt-1">
              Nach FwDV 7 darf für den Hinweg maximal 1/3 verbraucht werden (2/3 bleiben für den doppelten Rückweg inkl. Restdruckwarner {spec.warningBar} bar).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
