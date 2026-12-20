import React, { useMemo, useState } from 'react';
import {
  Activity,
  BellRing,
  ChevronDown,
  ChevronUp,
  MapPin,
  Radio,
  Siren,
  Truck,
} from 'lucide-react';
import type { ArchivedIncidentRecord, Incident } from '../types/asu';
import type { DispatchAlarm } from '../types/dispatch';

interface LiveEinsatzTickerBoxProps {
  dispatchAlarms: DispatchAlarm[];
  activeIncident: Incident | null;
  archive: ArchivedIncidentRecord[];
  activeSquadCount: number;
  hasMayday: boolean;
  onOpenLeitstelle: () => void;
  onOpenMonitor: () => void;
  className?: string;
}

interface TickerEntry {
  id: string;
  kind: 'mayday' | 'asu_active' | 'alarm_active' | 'alarm_closed' | 'asu_archived';
  number: string;
  keyword: string;
  location: string;
  vehiclesLabel: string;
  timeIso: string;
  isSosi: boolean;
  targetTab: 'dispatch' | 'monitor';
}

const MAX_TICKER_MESSAGES = 4;

function shortenTickerText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatTickerTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '--:--';
  return date.toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const LiveEinsatzTickerBox: React.FC<LiveEinsatzTickerBoxProps> = ({
  dispatchAlarms,
  activeIncident,
  archive,
  activeSquadCount,
  hasMayday,
  onOpenLeitstelle,
  onOpenMonitor,
  className = '',
}) => {
  const [expanded, setExpanded] = useState(false);

  const entries = useMemo<TickerEntry[]>(() => {
    const list: TickerEntry[] = [];
    const seenNumbers = new Set<string>();

    // 1. Laufender ASÜ-Einsatz immer ganz oben (sofort sichtbar bei Neuanlage)
    if (activeIncident) {
      const numKey = activeIncident.incidentNumber.trim().toLowerCase();
      if (numKey) seenNumbers.add(numKey);
      list.push({
        id: `asu_${activeIncident.id}`,
        kind: hasMayday ? 'mayday' : 'asu_active',
        number: activeIncident.incidentNumber,
        keyword: activeIncident.keyword,
        location: activeIncident.location,
        vehiclesLabel:
          activeSquadCount > 0
            ? `${activeSquadCount} ${activeSquadCount === 1 ? 'Trupp' : 'Trupps'} im Einsatz`
            : activeIncident.radioChannel || 'ASÜ eröffnet',
        timeIso: activeIncident.startedAtIso,
        isSosi: true,
        targetTab: 'monitor',
      });
    }

    // 2. Aktive Leitstellen-Alarme (neueste zuerst)
    const sortedAlarms = [...dispatchAlarms].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    for (const alarm of sortedAlarms) {
      if (alarm.status !== 'active') continue;
      const numKey = alarm.alarmNumber.trim().toLowerCase();
      if (numKey && seenNumbers.has(numKey)) continue;
      if (numKey) seenNumbers.add(numKey);

      list.push({
        id: `alarm_${alarm.id}`,
        kind: 'alarm_active',
        number: alarm.alarmNumber,
        keyword: alarm.keyword,
        location: alarm.location,
        vehiclesLabel:
          alarm.vehicles.length > 0
            ? alarm.vehicles.map((v) => v.callsign).join(', ')
            : 'Kein Kfz zugewiesen',
        timeIso: alarm.createdAt,
        isSosi: alarm.priority === 'sosi',
        targetTab: 'dispatch',
      });
    }

    // 3. Kürzlich beendete Leitstellen-Alarme
    for (const alarm of sortedAlarms) {
      if (alarm.status === 'active') continue;
      const numKey = alarm.alarmNumber.trim().toLowerCase();
      if (numKey && seenNumbers.has(numKey)) continue;
      if (numKey) seenNumbers.add(numKey);

      list.push({
        id: `alarm_closed_${alarm.id}`,
        kind: 'alarm_closed',
        number: alarm.alarmNumber,
        keyword: alarm.keyword,
        location: alarm.location,
        vehiclesLabel:
          alarm.vehicles.length > 0
            ? alarm.vehicles.map((v) => v.callsign).join(', ')
            : 'Beendet',
        timeIso: alarm.closedAt || alarm.createdAt,
        isSosi: false,
        targetTab: 'dispatch',
      });
    }

    // 4. Kürzlich archivierte ASÜ-Einsätze als Ergänzung
    for (const rec of archive.slice(0, 4)) {
      const numKey = rec.incident.incidentNumber.trim().toLowerCase();
      if (numKey && seenNumbers.has(numKey)) continue;
      if (numKey) seenNumbers.add(numKey);

      list.push({
        id: `arch_${rec.incident.id}`,
        kind: 'asu_archived',
        number: rec.incident.incidentNumber,
        keyword: rec.incident.keyword,
        location: rec.incident.location,
        vehiclesLabel: `Archiv · ${rec.squads.length} Trupps`,
        timeIso: rec.incident.endedAtIso || rec.incident.startedAtIso,
        isSosi: false,
        targetTab: 'monitor',
      });
    }

    return list.slice(0, MAX_TICKER_MESSAGES);
  }, [dispatchAlarms, activeIncident, archive, activeSquadCount, hasMayday]);

  const activeCount = useMemo(
    () =>
      entries.filter(
        (e) => e.kind === 'mayday' || e.kind === 'asu_active' || e.kind === 'alarm_active'
      ).length,
    [entries]
  );

  const visibleEntries = entries.slice(0, expanded ? MAX_TICKER_MESSAGES : 2);

  return (
    <aside
      aria-label="Live-Einsatzticker Berufsfeuerwehr Köln"
      className={`no-print w-full border border-slate-300/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-900/95 shadow-lg shadow-black/30 overflow-hidden flex flex-col justify-between ${className}`}
    >
      {/* Header Bar */}
      <div
        className={`px-3 py-1.5 border-b flex items-center justify-between gap-2 ${
          hasMayday
            ? 'bg-red-800 border-red-400/50'
            : activeCount > 0
            ? 'bg-[#7f1d1d] border-red-400/30'
            : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              activeCount > 0 ? 'bg-red-400 animate-pulse' : 'bg-emerald-400'
            }`}
          />
          <span className="px-1.5 py-0.5 bg-amber-400 text-slate-950 font-display text-[10px] font-black tracking-wider leading-none shrink-0">
            LIVE
          </span>
          <div className="flex items-center gap-1.5 min-w-0">
            <Siren className="w-3.5 h-3.5 text-amber-800 dark:text-amber-300 shrink-0" />
            <span className="text-[11px] font-semibold text-slate-900 dark:text-white tracking-wide truncate">
              Einsatzticker · BF Köln
            </span>
          </div>
          {activeCount > 0 && (
            <span className="font-mono text-[10px] font-bold text-amber-800 dark:text-amber-200 bg-black/30 px-1.5 py-0.5 leading-none shrink-0">
              {activeCount} aktiv
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {entries.length > 2 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              title={expanded ? 'Weniger Einsätze anzeigen' : 'Alle Einsätze anzeigen'}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-100 hover:text-slate-950 dark:hover:text-white hover:bg-white/10 transition-colors"
            >
              <span>{expanded ? 'Weniger' : `Mehr (${entries.length})`}</span>
              {expanded ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Live Entries List */}
      <div
        className={`divide-y divide-slate-200/90 dark:divide-slate-800/90 flex-1 ${
          expanded ? 'max-h-56 overflow-y-auto' : ''
        }`}
      >
        {visibleEntries.length === 0 ? (
          <div className="px-3 py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span>Keine laufenden Einsätze — Wachbetrieb ruhig</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 truncate">
                Neu angelegte Alarme & ASÜ-Einsätze erscheinen hier sofort live.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenLeitstelle}
              className="px-2 py-1 border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-[10px] font-semibold text-amber-800 dark:text-amber-300 transition-colors shrink-0"
            >
              Alarmieren
            </button>
          </div>
        ) : (
          visibleEntries.map((entry) => {
            const isLive =
              entry.kind === 'mayday' ||
              entry.kind === 'asu_active' ||
              entry.kind === 'alarm_active';

            return (
              <button
                key={entry.id}
                type="button"
                onClick={() =>
                  entry.targetTab === 'monitor' ? onOpenMonitor() : onOpenLeitstelle()
                }
                className="w-full text-left group px-3 py-1.5 hover:bg-slate-200/80 dark:hover:bg-slate-800/80 transition-colors block"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] leading-tight mb-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                      {formatTickerTime(entry.timeIso)}
                    </span>
                    <span
                      className={`px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider leading-none shrink-0 ${
                        entry.kind === 'mayday'
                          ? 'bg-red-600 text-white'
                          : entry.kind === 'asu_active'
                          ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40'
                          : entry.kind === 'alarm_active'
                          ? 'bg-red-500/20 text-red-800 dark:text-red-300 border border-red-500/40'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {entry.kind === 'mayday'
                        ? 'MAYDAY'
                        : entry.kind === 'asu_active'
                        ? 'ASÜ LIVE'
                        : entry.kind === 'alarm_active'
                        ? entry.isSosi
                          ? 'ALARM · SoSi'
                          : 'ALARM'
                        : 'BEENDET'}
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-400 truncate">
                      {entry.number}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-400 group-hover:text-amber-300 truncate max-w-[45%] shrink-0">
                    <Truck className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">{shortenTickerText(entry.vehiclesLabel, 34)}</span>
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <p
                    className={`text-xs font-semibold truncate transition-colors ${
                      isLive
                        ? 'text-slate-900 dark:text-white group-hover:text-amber-300'
                        : 'text-slate-600 dark:text-slate-400 group-hover:text-slate-200'
                    }`}
                    title={entry.keyword}
                  >
                    {shortenTickerText(entry.keyword, 52)}
                  </p>
                  <span className="inline-flex items-center gap-1 text-[10px] text-slate-600 dark:text-slate-400 truncate max-w-[44%] shrink-0">
                    <MapPin className="w-2.5 h-2.5 shrink-0 text-slate-500" />
                    <span className="truncate">{shortenTickerText(entry.location, 32)}</span>
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Footer Bar */}
      <div className="px-3 py-1 bg-slate-50/80 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400">
        <span className="truncate">
          {activeCount > 0
            ? `${activeCount} laufend · Echtzeit-Sync aktiv`
            : 'Echtzeit-Ticker · BF Verwaltung'}
        </span>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenLeitstelle}
            className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:text-amber-300 font-medium transition-colors"
          >
            <BellRing className="w-2.5 h-2.5" />
            <span>Leitstelle</span>
          </button>
          <button
            type="button"
            onClick={onOpenMonitor}
            className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white font-medium transition-colors"
          >
            <Activity className="w-2.5 h-2.5" />
            <span>ASÜ</span>
          </button>
        </div>
      </div>
    </aside>
  );
};
