import React, { useMemo, useState } from 'react';
import { HeartPulse, Search, Shield, UserCheck, Users } from 'lucide-react';
import type { DutyUser, RpUser } from './RpLoginModal';

interface UkkPersonnelViewProps {
  ukkUsers: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  rpUser: RpUser | null;
  onOpenAdmin?: () => void;
}

export const UkkPersonnelView: React.FC<UkkPersonnelViewProps> = ({
  ukkUsers,
  rpUser,
  onOpenAdmin,
}) => {
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active'>('all');

  const activeCount = useMemo(
    () => ukkUsers.filter((u) => u.clockedIn).length,
    [ukkUsers]
  );

  const filtered = useMemo(() => {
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
            Getrennte Personalübersicht ausschließlich für Mitarbeiter des Unfallklinikums Köln (LNA, NA, NotSan, RettSan, Disponenten). Personal der Berufsfeuerwehr Köln wird separat im BF-Portal geführt.
          </p>
        </div>

        {rpUser?.role === 'admin' && onOpenAdmin && (
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-500/60 bg-amber-950/40 hover:bg-amber-900/50 text-xs font-semibold text-amber-200 transition-colors shrink-0"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Personal bearbeiten (Admin)</span>
          </button>
        )}
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-rose-400" />
            <span>UKK-Personal gesamt</span>
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-white">
            {ukkUsers.length}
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
              Alle ({ukkUsers.length})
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

        {filtered.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <div className="text-sm font-medium text-slate-200">
              {ukkUsers.length === 0
                ? 'Noch kein UKK-Personal zugeordnet'
                : 'Keine passenden UKK-Mitarbeiter gefunden'}
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              {ukkUsers.length === 0
                ? 'Neue Kollegen wählen bei der Registrierung „Unfallklinikum Köln“ aus. Bestehende Mitarbeiter können von jedem Administrator unter Benutzerverwaltung direkt dem UKK zugeordnet werden.'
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
                  <th className="px-5 py-3 font-medium text-right">Funktion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {filtered.map((u) => (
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
                    <td className="px-5 py-3 text-right">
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
