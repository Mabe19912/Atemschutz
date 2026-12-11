import React, { useState } from 'react';
import {
  Building2,
  HeartPulse,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import type { Firefighter, FirefighterStatus, ScbaType } from '../types/asu';
import { SCBA_SPECS } from '../utils/scbaPhysics';
import { EditRpUserModal, type EditableRpUser } from './EditRpUserModal';
import type { DutyUser, RpUser, UserOrg } from './RpLoginModal';

interface PersonnelRosterViewProps {
  firefighters: Firefighter[];
  registeredUsers?: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  rpToken?: string | null;
  rpUser?: RpUser | null;
  onUsersChanged?: () => void;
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
  rpToken = null,
  rpUser = null,
  onUsersChanged,
  onSaveFirefighter,
  onDeleteFirefighter,
  onClearAllFirefighters,
  onResetDemoRoster,
}) => {
  const isAdmin = rpUser?.role === 'admin' && Boolean(rpToken);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FirefighterStatus>('all');
  const [showAddForm, setShowAddForm] = useState(true);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const [org, setOrg] = useState<UserOrg>('bf');
  const [name, setName] = useState('');
  const [rank, setRank] = useState('Brandmeister');
  const [station, setStation] = useState('Feuerwache 2');
  const [g263ValidUntil, setG263ValidUntil] = useState('2027-12-31');
  const [lastDrillDate, setLastDrillDate] = useState('2026-10-01');
  const [defaultScbaType, setDefaultScbaType] = useState<ScbaType>('300_6L');

  // Edit modals
  const [editingFf, setEditingFf] = useState<Firefighter | null>(null);
  const [eName, setEName] = useState('');
  const [eOrg, setEOrg] = useState<UserOrg>('bf');
  const [eRank, setERank] = useState('');
  const [eStation, setEStation] = useState('');
  const [eG263, setEG263] = useState('2027-12-31');
  const [eDrill, setEDrill] = useState('2026-10-01');
  const [eScba, setEScba] = useState<ScbaType>('300_6L');
  const [eStatus, setEStatus] = useState<FirefighterStatus>('ready');

  const [editingRpUser, setEditingRpUser] = useState<EditableRpUser | null>(null);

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
        org,
        rank: rank.trim() || (org === 'ukk' ? 'NotSan' : 'Feuerwehrmann'),
        station: station.trim() || (org === 'ukk' ? 'Unfallklinikum Köln' : 'Feuerwache 2'),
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

  const openEditFf = (ff: Firefighter) => {
    setEditingFf(ff);
    setEName(ff.name);
    setEOrg(ff.org === 'ukk' ? 'ukk' : 'bf');
    setERank(ff.rank);
    setEStation(ff.station);
    setEG263(ff.g263ValidUntil);
    setEDrill(ff.lastDrillDate);
    setEScba(ff.defaultScbaType);
    setEStatus(ff.status);
  };

  const handleSaveEditFf = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFf || eName.trim().length < 2) return;
    onSaveFirefighter(
      {
        ...editingFf,
        name: eName.trim(),
        org: eOrg,
        rank: eRank.trim() || (eOrg === 'ukk' ? 'NotSan' : 'Feuerwehrmann'),
        station: eStation.trim() || (eOrg === 'ukk' ? 'Unfallklinikum Köln' : 'Feuerwache 2'),
        g263ValidUntil: eG263,
        lastDrillDate: eDrill,
        defaultScbaType: eScba,
        status: eStatus,
      },
      false
    );
    setEditingFf(null);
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
            AGT-Personalstamm & G26.3 Überwachung (BF Köln)
          </h2>
          <p className="text-xs text-slate-400">
            Atemschutzgeräteträger & Personal der Berufsfeuerwehr Köln · G26.3-Tauglichkeit, Standardgeräte und Mitarbeiterdaten verwalten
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
                <span>
                  {confirmClearAll ? 'Wirklich gesamten Kader löschen?' : 'Kader komplett löschen'}
                </span>
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Personal hinzufügen</span>
          </button>
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-slate-800 bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div>
            <label className="block text-xs text-slate-400 mb-1">Organisation</label>
            <select
              value={org}
              onChange={(e) => {
                const nextOrg = e.target.value === 'ukk' ? 'ukk' : 'bf';
                setOrg(nextOrg);
                if (nextOrg === 'ukk' && station === 'Feuerwache 2') setStation('Unfallklinikum Köln');
                else if (nextOrg === 'bf' && station === 'Unfallklinikum Köln') setStation('Feuerwache 2');
                if (nextOrg === 'ukk' && rank === 'Brandmeister') setRank('NotSan');
                else if (nextOrg === 'bf' && rank === 'NotSan') setRank('Brandmeister');
              }}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="bf">BF Köln</option>
              <option value="ukk">UKK Köln</option>
            </select>
          </div>
          <div>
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
            <label className="block text-xs text-slate-400 mb-1">Wache / Standort</label>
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
                          onClick={() => openEditFf(ff)}
                          title="Mitarbeiter bearbeiten"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-sky-700/60 bg-sky-950/40 hover:bg-sky-900/60 text-[11px] font-medium text-sky-200 transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Bearbeiten</span>
                        </button>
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

      {/* Registrierte BF RP-Nutzer (sofort in Einsätzen & Tafel verfügbar) */}
      {registeredUsers.length > 0 && (
        <section className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Registrierte Mitarbeiter · Berufsfeuerwehr Köln ({registeredUsers.length})
              </h3>
              <p className="text-[11px] text-slate-400">
                Alle registrierten BF-Konten sind direkt in Einsätzen & auf der DRAGER REGIS 300 Tafel verfügbar. Administratoren können jeden Mitarbeiter direkt bearbeiten oder dem UKK zuordnen.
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
                  {isAdmin && <th className="py-2.5 px-4 text-right">Aktion</th>}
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
                    {isAdmin && (
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingRpUser(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-sky-700/60 bg-sky-950/40 hover:bg-sky-900/60 text-[11px] font-medium text-sky-200 transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Bearbeiten</span>
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Edit Firefighter Modal */}
      {editingFf && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-sky-400">Einsatzkraft bearbeiten</div>
                <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                  {editingFf.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingFf(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditFf} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Organisation
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEOrg('bf')}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      eOrg === 'bf'
                        ? 'border-amber-500 bg-amber-950/50 text-amber-100'
                        : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>BF Köln</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEOrg('ukk')}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      eOrg === 'ukk'
                        ? 'border-rose-500 bg-rose-950/50 text-rose-100'
                        : 'border-slate-700 bg-slate-950 text-slate-300'
                    }`}
                  >
                    <HeartPulse className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>UKK Köln</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={eName}
                  onChange={(e) => setEName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Dienstgrad</label>
                  <input
                    type="text"
                    required
                    maxLength={48}
                    value={eRank}
                    onChange={(e) => setERank(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Wache / Standort
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={64}
                    value={eStation}
                    onChange={(e) => setEStation(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    G26.3 gültig bis
                  </label>
                  <input
                    type="date"
                    value={eG263}
                    onChange={(e) => setEG263(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Letzte Übung
                  </label>
                  <input
                    type="date"
                    value={eDrill}
                    onChange={(e) => setEDrill(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Standard-Gerät
                  </label>
                  <select
                    value={eScba}
                    onChange={(e) => setEScba(e.target.value as ScbaType)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  >
                    {Object.values(SCBA_SPECS).map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Status</label>
                  <select
                    value={eStatus}
                    onChange={(e) => setEStatus(e.target.value as FirefighterStatus)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
                  >
                    <option value="ready">Einsatzbereit</option>
                    <option value="training">In Übung</option>
                    <option value="locked">Gesperrt (G26.3)</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingFf(null)}
                  className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-800 text-xs text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Speichern</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Registered RP User Modal (Admin) */}
      {editingRpUser && rpToken && (
        <EditRpUserModal
          token={rpToken}
          currentUserId={rpUser?.id}
          user={editingRpUser}
          onClose={() => setEditingRpUser(null)}
          onSaved={() => {
            setEditingRpUser(null);
            onUsersChanged?.();
          }}
        />
      )}
    </div>
  );
};

