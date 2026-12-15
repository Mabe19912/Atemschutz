import React, { useState } from 'react';
import { Check, Copy, Send } from 'lucide-react';
import type { Incident, IncidentLog, LogCategory, Squad } from '../types/asu';
import { buildDiscordReport } from '../utils/reportExport';

interface IncidentLogPanelProps {
  incident: Incident;
  squads: Squad[];
  logs: IncidentLog[];
  onAddManualLog: (category: LogCategory, squadCallsign: string, message: string) => void;
}

const CATEGORY_LABELS: Record<LogCategory, string> = {
  system: 'System',
  pressure: 'Druckmeldung',
  status: 'Status',
  radio: 'Funkspruch',
  mayday: 'MAYDAY',
};

export const IncidentLogPanel: React.FC<IncidentLogPanelProps> = ({
  incident,
  squads,
  logs,
  onAddManualLog,
}) => {
  const [filter, setFilter] = useState<'all' | LogCategory>('all');
  const [category, setCategory] = useState<LogCategory>('radio');
  const [squadCallsign, setSquadCallsign] = useState('');
  const [message, setMessage] = useState('');
  const [copiedReport, setCopiedReport] = useState(false);

  const visibleLogs =
    filter === 'all' ? logs : logs.filter((entry) => entry.category === filter);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    onAddManualLog(category, squadCallsign, message.trim());
    setMessage('');
  };

  const handleCopyReport = async () => {
    const text = buildDiscordReport(incident, squads, logs);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {(
            [
              ['all', 'Alle Einträge'],
              ['pressure', 'Druck'],
              ['status', 'Status'],
              ['radio', 'Funk'],
              ['mayday', 'Mayday'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === key
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleCopyReport}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          {copiedReport ? (
            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          <span>{copiedReport ? 'Bericht kopiert' : 'Discord-Bericht kopieren'}</span>
        </button>
      </div>

      {/* Quick Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-2">
          <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Kategorie</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as LogCategory)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="radio">Funkspruch</option>
            <option value="status">Lagemeldung</option>
            <option value="pressure">Druck-Notiz</option>
            <option value="mayday">Notfall / Mayday</option>
          </select>
        </div>

        <div className="md:col-span-3">
          <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Trupp (optional)</label>
          <select
            value={squadCallsign}
            onChange={(e) => setSquadCallsign(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="">Allgemein / Einsatzleitung</option>
            {squads.map((s) => (
              <option key={s.id} value={s.callsign}>
                {s.callsign}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-5">
          <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Meldung / Funkspruch</label>
          <input
            type="text"
            maxLength={320}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="z. B. Person im 2. OG gefunden, Rettung über Fluchthaube eingeleitet"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="md:col-span-2">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Eintragen</span>
          </button>
        </div>
      </form>

      {/* Log Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {visibleLogs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600 dark:text-slate-400">
            Noch keine Protokolleinträge in dieser Kategorie vorhanden.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-950/60">
                  <th className="py-2.5 px-4">Uhrzeit</th>
                  <th className="py-2.5 px-4">Einsatzzeit</th>
                  <th className="py-2.5 px-4">Typ</th>
                  <th className="py-2.5 px-4">Trupp</th>
                  <th className="py-2.5 px-4">Ereignis / Funkmeldung</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
                {visibleLogs.map((entry) => {
                  const typeColor =
                    entry.category === 'mayday'
                      ? 'text-red-600 dark:text-red-400 font-semibold'
                      : entry.category === 'pressure'
                      ? 'text-amber-600 dark:text-amber-400'
                      : entry.category === 'status'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-700 dark:text-slate-300';
                  return (
                    <tr
                      key={entry.id}
                      className={
                        entry.category === 'mayday'
                          ? 'bg-red-50 dark:bg-red-950/25 hover:bg-red-100 dark:hover:bg-red-950/35'
                          : 'hover:bg-slate-200/40 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {new Date(entry.timestampIso).toLocaleTimeString('de-DE')}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {entry.elapsedLabel}
                      </td>
                      <td className={`py-2.5 px-4 whitespace-nowrap ${typeColor}`}>
                        {CATEGORY_LABELS[entry.category]}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {entry.squadCallsign || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">{entry.message}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
