import React, { useState } from 'react';
import { Plus, Search, Trash2, UserCheck, UserX } from 'lucide-react';
import type { Firefighter, FirefighterStatus, ScbaType } from '../types/asu';
import { SCBA_SPECS } from '../utils/scbaPhysics';
import type { DutyUser } from './RpLoginModal';

interface PersonnelRosterViewProps {
  firefighters: Firefighter[];
  registeredUsers?: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  onSaveFirefighter: (ff: Firefighter, isNew: boolean) => void;
  onDeleteFirefighter: (id: string) => void;
  onClearAllFirefighters?: () => void;
  onResetDemoRoster: () => void;
}

const STATUS_TEXT: Record<FirefighterStatus, string> = {
  ready: 'Einsatzbereit',
  training: 'In Übung',
  locked: 'Gesperrt (G26.3)',
};

export const PersonnelRosterView: React.FC<PersonnelRosterViewProps> = ({
  firefighters,
  registeredUsers = [],
  onSaveFirefighter,
  onDeleteFirefighter,
  onClearAllFirefighters,
  onResetDemoRoster,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FirefighterStatus>('all');
  const [showAddForm, setShowAddForm] = useState(true);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const [name, setName] = useState('');
  const [rank, setRank] = useState('Brandmeister');
  const [station, setStation] = useState('Feuerwache 2');
  const [g263ValidUntil, setG263ValidUntil] = useState('2027-12-31');
  const [lastDrillDate, setLastDrillDate] = useState('2026-10-01');
  const [defaultScbaType, setDefaultScbaType] = useState<ScbaType>('300_6L');

  const filtered = firefighters.filter((f) => {
    const matchesStatus = statusFilter === 'all' || f.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      f.name.toLowerCase().includes(q) ||
      f.rank.toLowerCase().includes(q) ||
      f.station.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const newId = `ff_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    onSaveFirefighter(
      {
        id: newId,
        ownerId: firefighters[0]?.ownerId || 'local',
        name: name.trim(),
        rank: rank.trim() || 'Feuerwehrmann',
        station: station.trim() || 'FRW 1 · Innenstadt',
        g263ValidUntil,
        lastDrillDate,
        status: 'ready',
        defaultScbaType,
      },
      true
    );
    setName('');
    setShowAddForm(false);
  };

  const toggleStatus = (ff: Firefighter) => {
    const next: FirefighterStatus =
      ff.status === 'ready' ? 'locked' : ff.status === 'locked' ? 'ready' : 'ready';
    onSaveFirefighter({ ...ff, status: next }, false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">
            AGT-Personalstamm & G26.3 Überwachung
          </h2>
          <p className="text-xs text-slate-400">
            Atemschutzgeräteträger der Berufsfeuerwehr Köln · G26.3-Tauglichkeit und Standardgeräte prüfen
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {firefighters.length === 0 ? (
            <button
              type="button"
              onClick={onResetDemoRoster}
              className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
            >
              BF-Köln-Beispielkader laden
            </button>
          ) : (
            onClearAllFirefighters && (
              <button
                type="button"
                onClick={() => {
                  if (!confirmClearAll) {
                    setConfirmClearAll(true);
                    window.setTimeout(() => setConfirmClearAll(false), 5000);
                    return;
                  }
                  setConfirmClearAll(false);
                  onClearAllFirefighters();
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  confirmClearAll
                    ? 'border-red-500 bg-red-600 text-white hover:bg-red-500'
                    : 'border-red-500/40 bg-red-950/30 text-red-300 hover:bg-red-950/60'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{confirmClearAll ? 'Wirklich gesamten Kader löschen?' : 'Kader komplett löschen'}</span>
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>AGT hinzufügen</span>
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-slate-800 bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div className="lg:col-span-2">
            <label className="block text-xs text-slate-400 mb-1">Name (Einsatzkraft)</label>
            <input
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z. B. Max Mustermann"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Dienstgrad</label>
            <input
              type="text"
              required
              maxLength={48}
              value={rank}
              onChange={(e) => setRank(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Wache</label>
            <input
              type="text"
              required
              maxLength={64}
              value={station}
              onChange={(e) => setStation(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">G26.3 gültig bis</label>
            <input
              type="date"
              required
              value={g263ValidUntil}
              onChange={(e) => setG263ValidUntil(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Standard-Gerät</label>
            <select
              value={defaultScbaType}
              onChange={(e) => setDefaultScbaType(e.target.value as ScbaType)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              {Object.values(SCBA_SPECS).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortLabel}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-6 flex items-center justify-between pt-2 border-t border-slate-800">
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span>Letzte Belastungsübung:</span>
              <input
                type="date"
                value={lastDrillDate}
                onChange={(e) => setLastDrillDate(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-mono text-slate-100"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 text-xs text-slate-200"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950"
              >
                Speichern
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, Dienstgrad oder Wache suchen..."
            className="w-full rounded-lg border border-slate-800 bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
          {(
            [
              ['all', 'Alle'],
              ['ready', 'Einsatzbereit'],
              ['locked', 'Gesperrt'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setStatusFilter(k)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                statusFilter === k
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            Keine Einsatzkräfte gefunden. Füge oben neue Atemschutzgeräteträger hinzu.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-slate-950/60">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Dienstgrad</th>
                  <th className="py-3 px-4">Wache</th>
                  <th className="py-3 px-4">G26.3 bis</th>
                  <th className="py-3 px-4">Letzte Übung</th>
                  <th className="py-3 px-4">Gerät</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aktionen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {filtered.map((ff) => (
                  <tr key={ff.id} className="hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-medium text-white">{ff.name}</td>
                    <td className="py-3 px-4 text-slate-300">{ff.rank}</td>
                    <td className="py-3 px-4 text-slate-300">{ff.station}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-300">
                      {ff.g263ValidUntil}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-400">
                      {ff.lastDrillDate}
                    </td>
                    <td className="py-3 px-4 text-slate-300">
                      {SCBA_SPECS[ff.defaultScbaType]?.shortLabel || ff.defaultScbaType}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          ff.status === 'ready'
                            ? 'text-emerald-400 font-medium'
                            : ff.status === 'locked'
                            ? 'text-red-400 font-medium'
                            : 'text-amber-400 font-medium'
                        }
                      >
                        {STATUS_TEXT[ff.status]}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleStatus(ff)}
                          title={ff.status === 'ready' ? 'Sperren' : 'Freigeben'}
                          className="p-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                        >
                          {ff.status === 'ready' ? (
                            <UserX className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFirefighter(ff.id)}
                          title="Entfernen"
                          className="p-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-red-950/60 text-slate-400 hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Registrierte RP-Nutzer (sofort in Einsätzen & Tafel verfügbar) */}
      {registeredUsers.length > 0 && (
        <section className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Registrierte RP-Benutzer ({registeredUsers.length})
              </h3>
              <p className="text-[11px] text-slate-400">
                Alle registrierten Konten können direkt in Einsätzen und auf der DRAGER REGIS 300 Tafel als Truppführer, Truppmann oder ASÜ ausgewählt werden.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-slate-950/60">
                  <th className="py-2.5 px-4">RP-Name</th>
                  <th className="py-2.5 px-4">Dienstgrad</th>
                  <th className="py-2.5 px-4">Wache</th>
                  <th className="py-2.5 px-4">Dienststatus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {registeredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-4 font-medium text-white">{u.rpName}</td>
                    <td className="py-2.5 px-4 text-slate-300">{u.rank || '—'}</td>
                    <td className="py-2.5 px-4 text-slate-300">{u.station || 'Feuerwache 2'}</td>
                    <td className="py-2.5 px-4">
                      <span className={u.clockedIn ? 'text-emerald-400 font-medium' : 'text-slate-400'}>
                        {u.clockedIn ? 'Eingestempelt (Im Dienst)' : 'Registriert (Verfügbar)'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
