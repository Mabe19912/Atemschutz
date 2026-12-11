import React, { useMemo, useState } from 'react';
import {
  Building2,
  HeartPulse,
  Pencil,
  Plus,
  Save,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { Firefighter } from '../types/asu';
import { EditRpUserModal, type EditableRpUser } from './EditRpUserModal';
import type { DutyUser, RpUser, UserOrg } from './RpLoginModal';

interface UkkPersonnelViewProps {
  ukkUsers: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  ukkStaff?: Firefighter[];
  rpToken?: string | null;
  rpUser: RpUser | null;
  onUsersChanged?: () => void;
  onSaveFirefighter?: (ff: Firefighter, isNew: boolean) => void;
  onDeleteFirefighter?: (id: string) => void;
  onOpenAdmin?: () => void;
}

export const UkkPersonnelView: React.FC<UkkPersonnelViewProps> = ({
  ukkUsers,
  ukkStaff = [],
  rpToken = null,
  rpUser,
  onUsersChanged,
  onSaveFirefighter,
  onDeleteFirefighter,
  onOpenAdmin,
}) => {
  const isAdmin = rpUser?.role === 'admin' && Boolean(rpToken);

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active'>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  const [newOrg, setNewOrg] = useState<UserOrg>('ukk');
  const [newName, setNewName] = useState('');
  const [newRank, setNewRank] = useState('NotSan');
  const [newStation, setNewStation] = useState('Unfallklinikum Köln');

  const [editingRpUser, setEditingRpUser] = useState<EditableRpUser | null>(null);
  const [editingStaff, setEditingStaff] = useState<Firefighter | null>(null);
  const [eName, setEName] = useState('');
  const [eOrg, setEOrg] = useState<UserOrg>('ukk');
  const [eRank, setERank] = useState('');
  const [eStation, setEStation] = useState('');

  const activeCount = useMemo(
    () => ukkUsers.filter((u) => u.clockedIn).length,
    [ukkUsers]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ukkUsers
      .filter((u) => {
        if (filterStatus === 'active' && !u.clockedIn) return false;
        if (!q) return true;
        return (
          u.rpName.toLowerCase().includes(q) ||
          (u.rank || '').toLowerCase().includes(q) ||
          (u.station || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (Boolean(a.clockedIn) !== Boolean(b.clockedIn)) return a.clockedIn ? -1 : 1;
        return a.rpName.localeCompare(b.rpName, 'de');
      });
  }, [ukkUsers, search, filterStatus]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ukkStaff.filter((f) => {
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.rank.toLowerCase().includes(q) ||
        f.station.toLowerCase().includes(q)
      );
    });
  }, [ukkStaff, search]);

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveFirefighter || newName.trim().length < 2) return;
    const newId = `ff_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    onSaveFirefighter(
      {
        id: newId,
        ownerId: 'shared',
        name: newName.trim(),
        org: newOrg,
        rank: newRank.trim() || (newOrg === 'ukk' ? 'NotSan' : 'Brandmeister'),
        station: newStation.trim() || (newOrg === 'ukk' ? 'Unfallklinikum Köln' : 'Feuerwache 2'),
        g263ValidUntil: '2027-12-31',
        lastDrillDate: new Date().toISOString().slice(0, 10),
        status: 'ready',
        defaultScbaType: '300_6L',
      },
      true
    );
    setNewName('');
    setShowAddForm(false);
  };

  const openEditStaff = (ff: Firefighter) => {
    setEditingStaff(ff);
    setEName(ff.name);
    setEOrg(ff.org === 'ukk' ? 'ukk' : 'bf');
    setERank(ff.rank);
    setEStation(ff.station);
  };

  const handleSaveEditStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff || !onSaveFirefighter || eName.trim().length < 2) return;
    onSaveFirefighter(
      {
        ...editingStaff,
        name: eName.trim(),
        org: eOrg,
        rank: eRank.trim() || (eOrg === 'ukk' ? 'NotSan' : 'Feuerwehrmann'),
        station: eStation.trim() || (eOrg === 'ukk' ? 'Unfallklinikum Köln' : 'Feuerwache 2'),
      },
      false
    );
    setEditingStaff(null);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-rose-900/50 bg-slate-900 p-5 md:p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-rose-400">
            <HeartPulse className="w-3.5 h-3.5 shrink-0" />
            <span>Unfallklinikum Köln · Rettungsdienst</span>
          </div>
          <h1 className="font-display text-xl md:text-2xl font-semibold text-white">
            Personal Unfallklinikum Köln
          </h1>
          <p className="text-xs text-slate-400 max-w-2xl">
            Getrennte Personalübersicht ausschließlich für Mitarbeiter des Unfallklinikums Köln (LNA, NA, NotSan, RettSan, Disponenten). Administratoren können Mitarbeiter direkt bearbeiten oder zwischen UKK und BF umhängen.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onSaveFirefighter && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Personal anlegen</span>
            </button>
          )}
          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-500/60 bg-amber-950/40 hover:bg-amber-900/50 text-xs font-semibold text-amber-200 transition-colors"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Alle Konten verwalten (BF & UKK)</span>
            </button>
          )}
        </div>
      </section>

      {showAddForm && onSaveFirefighter && (
        <form
          onSubmit={handleAddStaff}
          className="rounded-xl border border-rose-800/60 bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-xs text-slate-400 mb-1">Organisation</label>
            <select
              value={newOrg}
              onChange={(e) => {
                const next = e.target.value === 'bf' ? 'bf' : 'ukk';
                setNewOrg(next);
                if (next === 'bf' && newStation === 'Unfallklinikum Köln') setNewStation('Feuerwache 2');
                else if (next === 'ukk' && newStation === 'Feuerwache 2') setNewStation('Unfallklinikum Köln');
                if (next === 'bf' && newRank === 'NotSan') setNewRank('Brandmeister');
                else if (next === 'ukk' && newRank === 'Brandmeister') setNewRank('NotSan');
              }}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
            >
              <option value="ukk">Unfallklinikum Köln (UKK)</option>
              <option value="bf">Berufsfeuerwehr Köln (BF)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="z. B. Dr. Anna Weber"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Qualifikation / Dienstgrad</label>
            <input
              type="text"
              required
              maxLength={48}
              value={newRank}
              onChange={(e) => setNewRank(e.target.value)}
              placeholder="z. B. NotSan / Notarzt / LNA"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Standort / Wache</label>
            <input
              type="text"
              required
              maxLength={64}
              value={newStation}
              onChange={(e) => setNewStation(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-4 flex justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 text-xs text-slate-200"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
            >
              Speichern
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-rose-400" />
            <span>UKK-Personal gesamt</span>
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-white">
            {ukkUsers.length + ukkStaff.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Aktuell eingestempelt</span>
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-emerald-400">
            {activeCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            <span>UKK-Administratoren</span>
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-amber-300">
            {ukkUsers.filter((u) => u.role === 'admin').length}
          </div>
        </div>
      </div>

      {/* Registrierte UKK-Konten */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterStatus('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filterStatus === 'all'
                  ? 'bg-rose-950/70 text-rose-100 border border-rose-700/60'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Registrierte Konten ({ukkUsers.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('active')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filterStatus === 'active'
                  ? 'bg-emerald-950/70 text-emerald-100 border border-emerald-700/60'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Im Dienst ({activeCount})
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Mitarbeiter suchen..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <div className="text-sm font-medium text-slate-200">
              {ukkUsers.length === 0
                ? 'Noch kein registriertes UKK-Konto zugeordnet'
                : 'Keine passenden UKK-Mitarbeiter gefunden'}
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {ukkUsers.length === 0
                ? 'Neue Kollegen wählen bei der Registrierung „Unfallklinikum Köln“ aus. Bestehende Mitarbeiter können von jedem Administrator direkt bearbeitet und dem UKK zugeordnet werden.'
                : 'Passe den Suchbegriff oder Filter an.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Qualifikation / Dienstgrad</th>
                  <th className="px-4 py-3 font-medium">Standort / Wache</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Funktion</th>
                  {isAdmin && <th className="px-5 py-3 font-medium text-right">Aktion</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3 font-medium text-white">{u.rpName}</td>
                    <td className="px-4 py-3 text-slate-300">{u.rank || '—'}</td>
                    <td className="px-4 py-3 text-slate-300">
                      {u.station || 'Unfallklinikum Köln'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          u.clockedIn ? 'text-emerald-400' : 'text-slate-500'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            u.clockedIn ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                        <span>{u.clockedIn ? 'Eingestempelt' : 'Nicht im Dienst'}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                          u.role === 'admin'
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            : 'bg-rose-500/15 text-rose-200 border border-rose-500/30'
                        }`}
                      >
                        {u.role === 'admin' ? 'Administrator' : 'UKK Personal'}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3 text-right whitespace-nowrap">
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
        )}
      </section>

      {/* Manuell angelegtes UKK-Personal */}
      {filteredStaff.length > 0 && (
        <section className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800">
            <h3 className="text-sm font-semibold text-white">
              Angelegtes UKK-Personal ({filteredStaff.length})
            </h3>
            <p className="text-[11px] text-slate-400">
              Über „Personal anlegen“ hinzugefügte Mitarbeiter des Unfallklinikums Köln.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Qualifikation / Dienstgrad</th>
                  <th className="px-4 py-3 font-medium">Standort / Wache</th>
                  <th className="px-5 py-3 font-medium text-right">Aktionen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filteredStaff.map((ff) => (
                  <tr key={ff.id} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3 font-medium text-white">{ff.name}</td>
                    <td className="px-4 py-3 text-slate-300">{ff.rank}</td>
                    <td className="px-4 py-3 text-slate-300">{ff.station}</td>
                    <td className="px-5 py-3 text-right whitespace-nowrap space-x-1.5">
                      {onSaveFirefighter && (
                        <button
                          type="button"
                          onClick={() => openEditStaff(ff)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-sky-700/60 bg-sky-950/40 hover:bg-sky-900/60 text-[11px] font-medium text-sky-200 transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Bearbeiten</span>
                        </button>
                      )}
                      {onDeleteFirefighter && (
                        <button
                          type="button"
                          onClick={() => onDeleteFirefighter(ff.id)}
                          title="Entfernen"
                          className="p-1.5 rounded border border-slate-700 bg-slate-800 hover:bg-red-950/60 text-slate-400 hover:text-red-400 transition-colors align-middle"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Edit Manual UKK Staff Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-rose-400">UKK-Personal bearbeiten</div>
                <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                  {editingStaff.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditStaff} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Organisation
                </label>
                <div className="grid grid-cols-2 gap-2">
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
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Qualifikation / Dienstgrad
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={48}
                    value={eRank}
                    onChange={(e) => setERank(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Standort / Wache
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={64}
                    value={eStation}
                    onChange={(e) => setEStation(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-800 text-xs text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Speichern</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Registered UKK RP User Modal (Admin) */}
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

