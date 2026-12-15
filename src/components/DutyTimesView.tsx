import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Clock,
  Flame,
  LogOut,
  RefreshCw,
  Search,
  Shield,
  StopCircle,
  Users,
} from 'lucide-react';
import type { Squad } from '../types/asu';

import {
  getUserRoleLabel,
  isAdminOrHigher,
  type UserRole,
} from '../types/sg1AndExams';

export interface WeeklyDutyEntry {
  id: string;
  rpName: string;
  rank: string;
  station: string;
  role: UserRole;
  org?: 'bf' | 'ukk';
  clockedIn: boolean;
  clockedInAt: string;
  dutySeconds: number;
  recordedDutySeconds?: number;
  dutySessions: number;
  scbaSeconds: number;
  scbaSessions: number;
  updatedAt: string;
}

export interface WeeklyDutySummary {
  weekKey: string;
  weekLabel: string;
  nextResetLabel: string;
  nextResetMs?: number;
  nextResetIso?: string;
  entries: WeeklyDutyEntry[];
}

interface DutyTimesViewProps {
  data: WeeklyDutySummary | null;
  loading: boolean;
  squads: Squad[];
  nowMs: number;
  currentUserId?: string;
  isAdmin?: boolean;
  orgFilter?: 'bf' | 'ukk';
  onClockOutUser?: (userId: string) => Promise<{
    ok: boolean;
    error?: string;
    rpName?: string;
    wasClockedIn?: boolean;
    removedFromVehicles?: boolean;
  }>;
  onForceLogoutUser?: (userId: string) => Promise<{
    ok: boolean;
    error?: string;
    rpName?: string;
    wasClockedIn?: boolean;
    removedFromVehicles?: boolean;
  }>;
  onRefresh: () => void;
}

function toSafeSeconds(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function formatHms(totalSeconds: number): string {
  const safe = toSafeSeconds(totalSeconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatResetCountdown(targetMs: number, nowMs: number): string {
  if (!Number.isFinite(targetMs) || !Number.isFinite(nowMs)) return '';
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `in ${days} T ${hours} Std ${mins} Min`;
  if (hours > 0) return `in ${hours} Std ${mins} Min`;
  return `in ${mins} Min`;
}

export const DutyTimesView: React.FC<DutyTimesViewProps> = ({
  data,
  loading,
  squads,
  nowMs,
  currentUserId,
  isAdmin = false,
  orgFilter,
  onClockOutUser,
  onForceLogoutUser,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'scba'>('all');
  const [busyLogoutId, setBusyLogoutId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const canForceLogout = Boolean(isAdmin && (onClockOutUser || onForceLogoutUser));

  const handleClockOut = async (entry: WeeklyDutyEntry) => {
    if (!onClockOutUser) return;
    setActionNotice(null);
    setActionError(null);
    setBusyLogoutId(entry.id);
    try {
      const result = await onClockOutUser(entry.id);
      if (!result.ok) {
        setActionError(result.error || 'Dienstzeit konnte nicht beendet werden.');
        return;
      }
      setActionNotice(
        `Die Dienstzeit von „${entry.rpName}“ wurde beendet und verbucht${
          result.removedFromVehicles ? ' (inkl. Fahrzeug-Abmeldung)' : ''
        }.`
      );
    } finally {
      setBusyLogoutId(null);
    }
  };

  const handleForceLogout = async (entry: WeeklyDutyEntry) => {
    if (!onForceLogoutUser) return;
    setActionNotice(null);
    setActionError(null);
    setBusyLogoutId(entry.id);
    try {
      const result = await onForceLogoutUser(entry.id);
      if (!result.ok) {
        setActionError(result.error || 'Spieler konnte nicht abgemeldet werden.');
        return;
      }
      setActionNotice(
        `„${entry.rpName}“ wurde vollständig abgemeldet${
          result.wasClockedIn ? ', ausgestempelt' : ''
        }${result.removedFromVehicles ? ' und aus Fahrzeugbesatzungen entfernt' : ''}.`
      );
    } finally {
      setBusyLogoutId(null);
    }
  };

  const activeScbaByName = useMemo(() => {
    const map = new Map<string, { seconds: number; callsign: string }>();
    for (const sq of squads) {
      if (sq.status === 'ready' || sq.status === 'finished' || !sq.startTimeMs) continue;
      const elapsedSec = Math.max(0, Math.floor((nowMs - sq.startTimeMs) / 1000));
      for (const member of sq.members) {
        const key = member.name.trim().toLowerCase();
        if (!key) continue;
        map.set(key, { seconds: elapsedSec, callsign: sq.callsign });
      }
    }
    return map;
  }, [squads, nowMs]);

  const enrichedEntries = useMemo(() => {
    const rawList = data?.entries ?? [];
    const list = orgFilter
      ? rawList.filter((e) => (e.org === 'ukk' ? 'ukk' : 'bf') === orgFilter)
      : rawList;
    return list.map((entry) => {
      let liveDutySec = 0;
      if (entry.clockedIn && entry.clockedInAt) {
        const startMs = new Date(entry.clockedInAt).getTime();
        if (Number.isFinite(startMs)) {
          liveDutySec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
        }
      }

      const nameLower = entry.rpName.trim().toLowerCase();
      let activeScba = activeScbaByName.get(nameLower);
      if (!activeScba) {
        for (const [memberKey, val] of activeScbaByName.entries()) {
          if (memberKey.includes(nameLower) || nameLower.includes(memberKey)) {
            activeScba = val;
            break;
          }
        }
      }
      const liveScbaSec = toSafeSeconds(activeScba?.seconds);
      const baseDutySec = toSafeSeconds(entry.dutySeconds ?? entry.recordedDutySeconds);
      const baseScbaSec = toSafeSeconds(entry.scbaSeconds);
      const safeDutySessions = toSafeSeconds(entry.dutySessions);
      const safeScbaSessions = toSafeSeconds(entry.scbaSessions);

      return {
        ...entry,
        dutySeconds: baseDutySec,
        dutySessions: safeDutySessions,
        scbaSeconds: baseScbaSec,
        scbaSessions: safeScbaSessions,
        liveDutySec,
        totalDutySec: baseDutySec + liveDutySec,
        liveScbaSec,
        totalScbaSec: baseScbaSec + liveScbaSec,
        activeScbaCallsign: activeScba?.callsign || '',
      };
    });
  }, [data, nowMs, activeScbaByName]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedEntries
      .filter((e) => {
        if (filterMode === 'active' && !e.clockedIn) return false;
        if (filterMode === 'scba' && e.totalScbaSec <= 0) return false;
        if (!q) return true;
        return (
          e.rpName.toLowerCase().includes(q) ||
          e.rank.toLowerCase().includes(q) ||
          e.station.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.clockedIn !== b.clockedIn) return a.clockedIn ? -1 : 1;
        if (b.totalDutySec !== a.totalDutySec) return b.totalDutySec - a.totalDutySec;
        if (b.totalScbaSec !== a.totalScbaSec) return b.totalScbaSec - a.totalScbaSec;
        return a.rpName.localeCompare(b.rpName, 'de');
      });
  }, [enrichedEntries, search, filterMode]);

  const totals = useMemo(() => {
    let dutySec = 0;
    let scbaSec = 0;
    let clockedInCount = 0;
    let activeScbaCount = 0;
    for (const e of enrichedEntries) {
      dutySec += e.totalDutySec;
      scbaSec += e.totalScbaSec;
      if (e.clockedIn) clockedInCount += 1;
      if (e.liveScbaSec > 0) activeScbaCount += 1;
    }
    return {
      totalUsers: enrichedEntries.length,
      clockedInCount,
      activeScbaCount,
      dutySec,
      scbaSec,
    };
  }, [enrichedEntries]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              {orgFilter === 'ukk'
                ? 'Wöchentliche Dienstzeiten · Unfallklinikum Köln'
                : 'Wöchentliche Dienst- & Atemschutzzeiten'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {orgFilter === 'ukk'
              ? 'Alle registrierten Kollegen des Unfallklinikums Köln · Automatischer Reset jeden Sonntag um 23:59 Uhr (deutsche Zeit)'
              : 'Alle registrierten Kollegen der Berufsfeuerwehr Köln · Automatischer Reset jeden Sonntag um 23:59 Uhr (deutsche Zeit)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data?.weekLabel && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono text-slate-800 dark:text-slate-200">
              <CalendarClock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Woche: {data.weekLabel}</span>
            </div>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Aktualisieren</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-800 dark:text-red-200">
          {actionError}
        </div>
      )}

      {actionNotice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {actionNotice}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>Registrierte Kollegen</span>
            <Users className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {totals.totalUsers}
            </span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              {totals.clockedInCount} im Dienst
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>Gesamte Dienstzeit (Woche)</span>
            <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
            {formatHms(totals.dutySec)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Inkl. aktuell laufender Schichten
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>Atemschutzzeit (Woche)</span>
            <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-800 dark:text-amber-300">
            {formatHms(totals.scbaSec)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {totals.activeScbaCount > 0
              ? `${totals.activeScbaCount} AGT aktuell unter PA`
              : 'Automatisch aus der ASÜ-Tafel erfasst'}
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/30 bg-amber-50 dark:bg-amber-950/20 p-4">
          <div className="flex items-center justify-between text-xs text-amber-800 dark:text-amber-300/90">
            <span>Nächster Auto-Reset</span>
            <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
            {data?.nextResetLabel || 'Sonntag · 23:59 Uhr'}
          </div>
          {(() => {
            const resolvedResetMs =
              typeof data?.nextResetMs === 'number' && Number.isFinite(data.nextResetMs)
                ? data.nextResetMs
                : data?.nextResetIso
                ? new Date(data.nextResetIso).getTime()
                : NaN;
            if (!Number.isFinite(resolvedResetMs)) return null;
            return (
              <div className="text-[11px] font-mono tabular-nums text-amber-800 dark:text-amber-300 mt-1">
                Reset {formatResetCountdown(resolvedResetMs, nowMs)}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-sm">
          <Search className="w-4 h-4 text-slate-600 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kollege, Dienstgrad oder Wache suchen..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              ['all', 'Alle Kollegen'],
              ['active', 'Im Dienst'],
              ['scba', 'Mit Atemschutz'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterMode(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                filterMode === key
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Colleagues Weekly Duty & SCBA Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {!data && loading ? (
          <div className="p-10 text-center text-sm text-slate-600 dark:text-slate-400">
            Lade wöchentliche Dienstzeiten...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600 dark:text-slate-400">
            {enrichedEntries.length === 0
              ? 'Noch keine registrierten Kollegen gefunden. Sobald sich Einsatzkräfte registrieren und anmelden, erscheinen sie automatisch hier.'
              : 'Keine Kollegen passen zu deiner Suche oder Filterauswahl.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-950/60">
                  <th className="py-3 px-4">Kollege</th>
                  <th className="py-3 px-4">Dienstgrad & Wache</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Dienstzeit (Woche)</th>
                  <th className="py-3 px-4">Atemschutzzeit (Woche)</th>
                  {canForceLogout && (
                    <th className="py-3 px-4 text-right">Admin-Aktion</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
                {filtered.map((entry) => {
                  const isMe = currentUserId && entry.id === currentUserId;
                  return (
                    <tr
                      key={entry.id}
                      className={`hover:bg-slate-200/40 dark:hover:bg-slate-800/40 transition-colors ${
                        isMe ? 'bg-amber-500/5' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">{entry.rpName}</span>
                          {isMe && (
                            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                              Du
                            </span>
                          )}
                          {isAdminOrHigher(entry.role) && (
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded border ${
                                entry.role === 'owner'
                                  ? 'bg-amber-400/20 text-amber-800 dark:text-amber-200 border-amber-400/50'
                                  : entry.role === 'superadmin'
                                  ? 'bg-violet-500/20 text-violet-800 dark:text-violet-200 border-violet-500/45'
                                  : 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/30'
                              }`}
                            >
                              <Shield className="w-2.5 h-2.5" />
                              {getUserRoleLabel(entry.role)}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                        <div>{entry.rank || '—'}</div>
                        <div className="text-[11px] text-slate-500">
                          {entry.station || 'Feuerwache 2'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          {entry.clockedIn ? (
                            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                              <span>Im Dienst ({formatHms(entry.liveDutySec)})</span>
                            </span>
                          ) : (
                            <span className="text-slate-600 dark:text-slate-400">Außer Dienst</span>
                          )}
                          {entry.liveScbaSec > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                              <Flame className="w-3 h-3 text-amber-600 dark:text-amber-400 animate-pulse" />
                              <span>
                                AGT aktiv ({entry.activeScbaCallsign} · {formatHms(entry.liveScbaSec)})
                              </span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-mono text-sm font-semibold tabular-nums text-emerald-800 dark:text-emerald-300">
                          {formatHms(entry.totalDutySec)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {entry.dutySessions + (entry.clockedIn ? 1 : 0)}{' '}
                          {entry.dutySessions + (entry.clockedIn ? 1 : 0) === 1
                            ? 'Schicht'
                            : 'Schichten'}{' '}
                          diese Woche
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            entry.totalScbaSec > 0 ? 'text-amber-800 dark:text-amber-300' : 'text-slate-500'
                          }`}
                        >
                          {formatHms(entry.totalScbaSec)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {entry.scbaSessions + (entry.liveScbaSec > 0 ? 1 : 0)}{' '}
                          {entry.scbaSessions + (entry.liveScbaSec > 0 ? 1 : 0) === 1
                            ? 'AGT-Einsatz'
                            : 'AGT-Einsätze'}
                        </div>
                      </td>

                      {canForceLogout && (
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {entry.clockedIn && onClockOutUser && (
                              <button
                                type="button"
                                disabled={busyLogoutId === entry.id}
                                onClick={() => void handleClockOut(entry)}
                                title="Dienstzeit sofort beenden und verbuchen"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[11px] font-semibold text-slate-950 transition-colors disabled:opacity-50"
                              >
                                <StopCircle className="w-3.5 h-3.5" />
                                <span>
                                  {busyLogoutId === entry.id
                                    ? 'Beendet...'
                                    : 'Dienstzeit beenden'}
                                </span>
                              </button>
                            )}
                            {!isMe && onForceLogoutUser && (
                              <button
                                type="button"
                                disabled={busyLogoutId === entry.id}
                                onClick={() => void handleForceLogout(entry)}
                                title="Spieler komplett abmelden (inkl. Sitzung beenden)"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-600/50 hover:bg-amber-100 dark:hover:bg-amber-950/40 hover:text-amber-200 text-slate-700 dark:text-slate-300 text-[11px] font-medium transition-colors disabled:opacity-50"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>Abmelden</span>
                              </button>
                            )}
                            {isMe && !entry.clockedIn && (
                              <span className="text-[11px] text-slate-600">—</span>
                            )}
                          </div>
                        </td>
                      )}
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
