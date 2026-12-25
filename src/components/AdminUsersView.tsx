import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Clock,
  Download,
  HardDrive,
  HeartPulse,
  LogOut,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  StopCircle,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import {
  DEFAULT_UKK_TRAINING_VALID_UNTIL,
  getDefaultLastRdTrainingDate,
} from '../data/ukkQualifications';
import {
  canManageAdminRoles,
  getAssignableRoleOptions,
  getRoleTier,
  getSgMembershipLabel,
  getUserOrgBadgeClasses,
  getUserOrgLabel,
  getUserRoleLabel,
  isAdminOrHigher,
  isRdOrg,
  MAX_SUPERADMINS,
  normalizeUserOrg,
  normalizeUserRole,
  parseStrictUserOrg,
  USER_ORG_OPTIONS,
  type SgMembership,
  type UserRole,
} from '../types/sg1AndExams';
import { EditRpUserModal } from './EditRpUserModal';
import type { RpUser, UserOrg } from './RpLoginModal';
import { UkkQualificationsEditor } from './UkkQualificationsEditor';

interface AdminUserRow extends RpUser {
  org: UserOrg;
  createdAt: string;
  deletedAt?: string;
  effectiveRole?: UserRole;
  explicitSgMemberships?: SgMembership[];
}

interface AdminUsersViewProps {
  token: string;
  currentUser: RpUser;
  refreshSignal?: number;
  onUsersChanged?: () => void;
}

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  token,
  currentUser,
  refreshSignal = 0,
  onUsersChanged,
}) => {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [deletedUsers, setDeletedUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeactivateId, setConfirmDeactivateId] = useState<string | null>(null);
  const [confirmPermanentDeleteId, setConfirmPermanentDeleteId] = useState<string | null>(null);
  const [permanentDeleteBusyId, setPermanentDeleteBusyId] = useState<string | null>(null);

  const [orgFilter, setOrgFilter] = useState<'all' | UserOrg>('all');
  const [search, setSearch] = useState('');

  // Create form
  const [rpName, setRpName] = useState('');
  const [serviceNumber, setServiceNumber] = useState('');
  const [password, setPassword] = useState('');
  const [org, setOrg] = useState<UserOrg>(normalizeUserOrg(currentUser.org));
  const [rank, setRank] = useState('');
  const [station, setStation] = useState('');
  const [role, setRole] = useState<UserRole>('user');
  const [createRdPrimary, setCreateRdPrimary] = useState('Notfallsanitäter (NotSan)');
  const [createRdQuals, setCreateRdQuals] = useState<string[]>(['PHTLS / ITLS', 'ACLS / ALS']);
  const [createRdValidUntil, setCreateRdValidUntil] = useState(DEFAULT_UKK_TRAINING_VALID_UNTIL);
  const [createLastRdTraining, setCreateLastRdTraining] = useState(getDefaultLastRdTrainingDate());

  // Edit modal & quick org toggle state
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [quickOrgBusyId, setQuickOrgBusyId] = useState<string | null>(null);
  const [clockOutBusyId, setClockOutBusyId] = useState<string | null>(null);
  const [forceLogoutBusyId, setForceLogoutBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const errorBannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (error && errorBannerRef.current) {
      errorBannerRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [error]);

  const loadUsers = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        users?: AdminUserRow[];
        deletedUsers?: AdminUserRow[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.users)) {
        setError(data.error || 'Benutzerliste konnte nicht geladen werden.');
        return;
      }
      setUsers(
        data.users.map((u) => ({
          ...u,
          org: normalizeUserOrg(u.org),
        }))
      );
      setDeletedUsers(
        Array.isArray(data.deletedUsers)
          ? data.deletedUsers.map((u) => ({
              ...u,
              org: normalizeUserOrg(u.org),
            }))
          : []
      );
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadUsers(false);
  }, [loadUsers, refreshSignal]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadUsers(true);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [loadUsers]);

  useEffect(() => {
    const tick = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  const bfCount = useMemo(() => users.filter((u) => normalizeUserOrg(u.org) === 'bf').length, [users]);
  const bfRdCount = useMemo(() => users.filter((u) => normalizeUserOrg(u.org) === 'bf_rd').length, [users]);
  const ukkCount = useMemo(() => users.filter((u) => normalizeUserOrg(u.org) === 'ukk').length, [users]);
  const clockedInUsers = useMemo(
    () =>
      users
        .filter((u) => u.clockedIn)
        .sort((a, b) => a.rpName.localeCompare(b.rpName, 'de')),
    [users]
  );

  const formatShiftDuration = (clockedInAt?: string): string => {
    if (!clockedInAt) return '00:00:00';
    const startMs = new Date(clockedInAt).getTime();
    if (!Number.isFinite(startMs)) return '00:00:00';
    const sec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const normalizedOrg: UserOrg = normalizeUserOrg(u.org);
      if (orgFilter !== 'all' && normalizedOrg !== orgFilter) return false;
      if (!q) return true;
      return (
        u.rpName.toLowerCase().includes(q) ||
        (u.serviceNumber || '').toLowerCase().includes(q) ||
        (u.rank || '').toLowerCase().includes(q) ||
        (u.station || '').toLowerCase().includes(q) ||
        getUserOrgLabel(normalizedOrg).toLowerCase().includes(q)
      );
    });
  }, [users, orgFilter, search]);

  const handleQuickSwitchOrg = async (target: AdminUserRow, nextOrg: UserOrg) => {
    if (normalizeUserOrg(target.org) === nextOrg) return;
    setError(null);
    setNotice(null);
    setQuickOrgBusyId(target.id);
    try {
      const nextStation =
        nextOrg === 'ukk' && (!target.station || target.station.startsWith('Feuerwache'))
          ? 'Unfallklinikum Köln (UKK)'
          : nextOrg !== 'ukk' && target.station?.toLowerCase().includes('unfallklinikum')
          ? 'Feuerwache 2'
          : target.station;
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ org: nextOrg, station: nextStation }),
      });
      const data = (await res.json()) as { user?: AdminUserRow; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || 'Zuordnung konnte nicht aktualisiert werden.');
        return;
      }
      const updated: AdminUserRow = {
        ...data.user,
        org: normalizeUserOrg(data.user.org),
      };
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      setNotice(`„${updated.rpName}“ wurde als ${getUserOrgLabel(updated.org)} zugeordnet.`);
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setQuickOrgBusyId(null);
    }
  };

  const handleClockOutUser = async (target: AdminUserRow) => {
    setError(null);
    setNotice(null);
    setClockOutBusyId(target.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.id)}/clock-out`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        wasClockedIn?: boolean;
        removedFromVehicles?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Dienstzeit konnte nicht beendet werden.');
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id ? { ...u, clockedIn: false, clockedInAt: '' } : u
        )
      );
      setNotice(
        `Die Dienstzeit von „${target.rpName}“ wurde beendet und verbucht${
          data.removedFromVehicles ? ' (inkl. Fahrzeug-Abmeldung)' : ''
        }.`
      );
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setClockOutBusyId(null);
    }
  };

  const handleForceLogoutUser = async (target: AdminUserRow) => {
    setError(null);
    setNotice(null);
    setForceLogoutBusyId(target.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.id)}/force-logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        wasClockedIn?: boolean;
        removedFromVehicles?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || 'Spieler konnte nicht abgemeldet werden.');
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id ? { ...u, clockedIn: false, clockedInAt: '' } : u
        )
      );
      setNotice(
        `„${target.rpName}“ wurde vollständig abgemeldet${
          data.wasClockedIn ? ', ausgestempelt' : ''
        }${data.removedFromVehicles ? ' und aus Fahrzeugbesatzungen entfernt' : ''}.`
      );
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setForceLogoutBusyId(null);
    }
  };

  const handleExportBackup = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/users/backup', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setError('Backup konnte nicht erstellt werden.');
        return;
      }
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bf-ukk-koeln-benutzer-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice('Benutzer-Backup wurde als JSON-Datei heruntergeladen.');
    } catch {
      setError('Backup-Download fehlgeschlagen.');
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { users?: unknown };
      const res = await fetch('/api/admin/users/restore-backup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ users: parsed.users }),
      });
      const data = (await res.json()) as { restoredCount?: number; error?: string };
      if (!res.ok) {
        setError(data.error || 'Backup konnte nicht eingespielt werden.');
        return;
      }
      setNotice(`${data.restoredCount ?? 0} Benutzer aus dem Backup wiederhergestellt.`);
      void loadUsers(false);
      onUsersChanged?.();
    } catch {
      setError('Ungültige Backup-Datei.');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          rpName: rpName.trim(),
          serviceNumber: serviceNumber.trim(),
          password,
          org,
          rank: rank.trim(),
          station: station.trim(),
          role,
          ...(isRdOrg(org)
            ? {
                rdPrimaryQualification: createRdPrimary,
                rdQualifications: createRdQuals,
                rdTrainingValidUntil: createRdValidUntil,
                lastRdTrainingDate: createLastRdTraining,
              }
            : {}),
        }),
      });
      const rawText = await res.text();
      let data: { user?: AdminUserRow; error?: string } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as { user?: AdminUserRow; error?: string };
        } catch {
          data = {};
        }
      }
      if (!res.ok || !data.user) {
        setError(
          data.error ||
            (res.status >= 500
              ? 'Server kurzzeitig nicht bereit – bitte kurz warten und erneut versuchen.'
              : 'Benutzer konnte nicht erstellt werden.')
        );
        return;
      }
      const created: AdminUserRow = {
        ...data.user,
        org: normalizeUserOrg(data.user.org),
      };
      setUsers((prev) => [...prev, created]);
      setRpName('');
      setServiceNumber('');
      setPassword('');
      setRank('');
      setStation('');
      setRole('user');
      setNotice(
        `Benutzer „${created.rpName}“ (${getUserOrgLabel(created.org)}) wurde angelegt und steht sofort zur Verfügung.`
      );
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangeRole = async (target: AdminUserRow, nextRole: UserRole) => {
    if (nextRole === target.role) return;
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.id)}/role`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        effectiveRole?: UserRole;
        sgMemberships?: SgMembership[];
        explicitSgMemberships?: SgMembership[];
      };
      if (!res.ok) {
        setError(data.error || 'Rolle konnte nicht geändert werden.');
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === target.id
            ? {
                ...u,
                role: nextRole,
                effectiveRole: data.effectiveRole || nextRole,
                sgMemberships: Array.isArray(data.sgMemberships)
                  ? data.sgMemberships
                  : u.sgMemberships,
                explicitSgMemberships: Array.isArray(data.explicitSgMemberships)
                  ? data.explicitSgMemberships
                  : u.explicitSgMemberships,
              }
            : u
        )
      );
      setNotice(`Rolle von „${target.rpName}“ auf ${getUserRoleLabel(nextRole)} geändert.`);
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    }
  };

  const handleDeactivateUser = async (target: AdminUserRow) => {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { ok?: boolean; deletedAt?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'Benutzer konnte nicht deaktiviert werden.');
        return;
      }
      setConfirmDeactivateId(null);
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      setDeletedUsers((prev) => [
        ...prev,
        {
          ...target,
          clockedIn: false,
          clockedInAt: '',
          deletedAt: data.deletedAt || new Date().toISOString(),
        },
      ]);
      setNotice(
        `Benutzer „${target.rpName}“ wurde sicher deaktiviert und kann jederzeit wiederhergestellt werden.`
      );
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    }
  };

  const handleRestoreUser = async (target: AdminUserRow) => {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.id)}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Benutzer konnte nicht wiederhergestellt werden.');
        return;
      }
      setDeletedUsers((prev) => prev.filter((u) => u.id !== target.id));
      setUsers((prev) => [...prev, { ...target, deletedAt: '' }]);
      setNotice(`Benutzer „${target.rpName}“ wurde vollständig wiederhergestellt.`);
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    }
  };

  const handleRestoreAll = async () => {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/users/restore-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { ok?: boolean; restoredCount?: number; error?: string };
      if (!res.ok) {
        setError(data.error || 'Wiederherstellung fehlgeschlagen.');
        return;
      }
      await loadUsers(true);
      setNotice(`${data.restoredCount ?? 0} gelöschte Benutzer wurden wiederhergestellt.`);
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    }
  };

  const handlePermanentDeleteUser = async (target: AdminUserRow) => {
    setError(null);
    setNotice(null);
    setPermanentDeleteBusyId(target.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.id)}/permanent`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Benutzer konnte nicht endgültig gelöscht werden.');
        return;
      }
      setConfirmPermanentDeleteId(null);
      setDeletedUsers((prev) => prev.filter((u) => u.id !== target.id));
      setNotice(`Benutzer „${target.rpName}“ wurde endgültig gelöscht.`);
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setPermanentDeleteBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
            Administratorbereich · Berufsfeuerwehr Köln & Unfallklinikum Köln
          </div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
            Personal- & Benutzerverwaltung (BF & UKK)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Alle Administratoren (BF Köln und UKK Köln) können bestehende Mitarbeiter bearbeiten, der richtigen Organisation (BF oder UKK) zuordnen sowie Dienstgrad, Wache und Rolle anpassen.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadUsers(false)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Aktualisieren</span>
        </button>
      </div>

      {error && (
        <div
          ref={errorBannerRef}
          className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-800 dark:text-red-200"
        >
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Aktuell im Dienst – Dienstzeit direkt beenden */}
      <section className="rounded-xl border border-amber-500/35 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-amber-50 dark:bg-amber-950/15">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              Aktuell im Dienst – Dienstzeit beenden ({clockedInUsers.length})
            </span>
          </div>
          <span className="text-[11px] text-slate-600 dark:text-slate-400">
            Vergessene Schichten hier mit 1 Klick beenden & verbuchen
          </span>
        </div>
        {clockedInUsers.length === 0 ? (
          <div className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-400">
            Aktuell ist kein Mitarbeiter im Dienst eingestempelt. Sobald Spieler eingestempelt sind, kannst du hier ihre Dienstzeit direkt beenden.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {clockedInUsers.map((u) => {
              const isSelf = u.id === currentUser.id;
              const uOrg = normalizeUserOrg(u.org);
              const sinceLabel = u.clockedInAt
                ? new Date(u.clockedInAt).toLocaleTimeString('de-DE', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';
              return (
                <div
                  key={u.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-slate-200/30 dark:hover:bg-slate-800/30"
                >
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    <span className="font-semibold text-slate-900 dark:text-white">{u.rpName}</span>
                    {isSelf && (
                      <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">(Du)</span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border ${getUserOrgBadgeClasses(
                        uOrg
                      )}`}
                    >
                      {getUserOrgLabel(uOrg)}
                    </span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {[u.rank, u.station].filter(Boolean).join(' · ')}
                    </span>
                    <span className="font-mono tabular-nums text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/40 px-2 py-0.5 rounded">
                      {sinceLabel ? `seit ${sinceLabel} · ` : ''}
                      {formatShiftDuration(u.clockedInAt)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={clockOutBusyId === u.id}
                      onClick={() => void handleClockOutUser(u)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-semibold text-slate-950 transition-colors"
                    >
                      <StopCircle className="w-3.5 h-3.5" />
                      <span>
                        {clockOutBusyId === u.id ? 'Wird beendet...' : 'Dienstzeit beenden'}
                      </span>
                    </button>

                    {!isSelf && (
                      <button
                        type="button"
                        disabled={forceLogoutBusyId === u.id}
                        onClick={() => void handleForceLogoutUser(u)}
                        title="Dienstzeit beenden UND Spielersitzung komplett abmelden"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-50 text-[11px] font-medium text-slate-800 dark:text-slate-200 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>
                          {forceLogoutBusyId === u.id ? 'Meldet ab...' : 'Komplett abmelden'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <UserPlus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>Neuen RP-Zugang anlegen</span>
        </div>

        <form
          onSubmit={(e) => void handleCreateUser(e)}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3"
        >
          <div>
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Zuordnung</label>
            <select
              value={org}
              onChange={(e) => setOrg(normalizeUserOrg(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              {USER_ORG_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">RP-Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={64}
              value={rpName}
              onChange={(e) => setRpName(e.target.value)}
              placeholder="Vorname Nachname"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Dienstnummer</label>
            <input
              type="text"
              maxLength={32}
              value={serviceNumber}
              onChange={(e) => setServiceNumber(e.target.value)}
              placeholder="z. B. BF-1042"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Passwort</label>
            <input
              type="password"
              required
              minLength={6}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mind. 6 Zeichen"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Dienstgrad (optional)</label>
            <input
              type="text"
              maxLength={48}
              value={rank}
              onChange={(e) => setRank(e.target.value)}
              placeholder={isRdOrg(org) ? 'z. B. NotSan / NA' : 'z. B. Brandmeister'}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
              {org === 'ukk' ? 'Standort (optional)' : 'Wache (optional)'}
            </label>
            <input
              type="text"
              maxLength={64}
              value={station}
              onChange={(e) => setStation(e.target.value)}
              placeholder={org === 'ukk' ? 'Unfallklinikum Köln' : 'Feuerwache 2'}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
              Rolle
              {canManageAdminRoles(currentUser.role) && (
                <span className="ml-1.5 text-[10px] font-mono text-violet-800 dark:text-violet-300">
                  ({users.filter((x) => normalizeUserRole(x.role) === 'superadmin').length}/{MAX_SUPERADMINS} Superadmins)
                </span>
              )}
            </label>
            <select
              value={role}
              onChange={(e) => setRole(normalizeUserRole(e.target.value))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              {getAssignableRoleOptions(currentUser.role).map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {isRdOrg(org) && (
            <div className="sm:col-span-2 lg:col-span-7">
              <UkkQualificationsEditor
                primaryQualification={createRdPrimary}
                onChangePrimaryQualification={(val) => {
                  setCreateRdPrimary(val);
                  if (!rank.trim() && val) setRank(val);
                }}
                qualifications={createRdQuals}
                onChangeQualifications={setCreateRdQuals}
                rdTrainingValidUntil={createRdValidUntil}
                onChangeRdTrainingValidUntil={setCreateRdValidUntil}
                lastRdTrainingDate={createLastRdTraining}
                onChangeLastRdTrainingDate={setCreateLastRdTraining}
                compact
              />
            </div>
          )}

          <div className="sm:col-span-2 lg:col-span-7 flex justify-end pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{submitting ? 'Wird angelegt...' : 'Benutzer anlegen'}</span>
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              Aktive RP-Konten ({filteredUsers.length} / {users.length})
            </span>

            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 ml-1">
              <button
                type="button"
                onClick={() => setOrgFilter('all')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  orgFilter === 'all'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Alle ({users.length})
              </button>
              <button
                type="button"
                onClick={() => setOrgFilter('bf')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  orgFilter === 'bf'
                    ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40'
                    : 'text-slate-600 dark:text-slate-400 hover:text-amber-300'
                }`}
              >
                <Building2 className="w-3 h-3" />
                <span>Mitarbeiter BF ({bfCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setOrgFilter('bf_rd')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  orgFilter === 'bf_rd'
                    ? 'bg-sky-500/20 text-sky-900 dark:text-sky-200 border border-sky-500/40'
                    : 'text-slate-600 dark:text-slate-400 hover:text-sky-300'
                }`}
              >
                <HeartPulse className="w-3 h-3" />
                <span>Mitarbeiter BF-RD ({bfRdCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setOrgFilter('ukk')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  orgFilter === 'ukk'
                    ? 'bg-rose-500/20 text-rose-800 dark:text-rose-200 border border-rose-500/40'
                    : 'text-slate-600 dark:text-slate-400 hover:text-rose-300'
                }`}
              >
                <HeartPulse className="w-3 h-3" />
                <span>Mitarbeiter UKK ({ukkCount})</span>
              </button>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, Dienstnr., Dienstgrad oder Wache..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-600 dark:text-slate-400">Benutzerkonten werden geladen...</div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-6 text-xs text-slate-600 dark:text-slate-400">
            Keine Mitarbeiter für diesen Filter gefunden.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/60 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">RP-Name</th>
                  <th className="px-4 py-3 font-medium">Organisation</th>
                  <th className="px-4 py-3 font-medium">Dienstgrad / Wache</th>
                  <th className="px-4 py-3 font-medium">Dienststatus</th>
                  <th className="px-4 py-3 font-medium">Funktion</th>
                  <th className="px-4 py-3 font-medium">Erstellt</th>
                  <th className="px-5 py-3 font-medium text-right">Aktionen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const isConfirming = confirmDeactivateId === u.id;
                  const uOrg = normalizeUserOrg(u.org);
                  const normalizedTargetRole = normalizeUserRole(u.role);
                  const actorTier = getRoleTier(currentUser.role);
                  const targetTier = getRoleTier(normalizedTargetRole);
                  const isProtectedHigher =
                    !isSelf && (normalizedTargetRole === 'owner' || targetTier > actorTier);
                  const canEditRole =
                    !isSelf &&
                    normalizedTargetRole !== 'owner' &&
                    targetTier <= actorTier &&
                    (canManageAdminRoles(currentUser.role) || !isAdminOrHigher(normalizedTargetRole));
                  const canDeactivate =
                    !isSelf &&
                    normalizedTargetRole !== 'owner' &&
                    targetTier <= actorTier &&
                    (canManageAdminRoles(currentUser.role) || !isAdminOrHigher(normalizedTargetRole));
                  const rowRoleOptions = getAssignableRoleOptions(
                    currentUser.role,
                    normalizedTargetRole
                  );
                  return (
                    <tr key={u.id} className="hover:bg-slate-200/30 dark:hover:bg-slate-800/30">
                      <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{u.rpName}</span>
                          {isSelf && (
                            <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">(Du)</span>
                          )}
                          {u.isTemporary && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-[10px] font-mono text-sky-700 dark:text-sky-300">
                              TEMPORÄR
                            </span>
                          )}
                        </div>
                        {u.serviceNumber && (
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                            DNr. {u.serviceNumber}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${getUserOrgBadgeClasses(
                            uOrg
                          )}`}
                        >
                          {isRdOrg(uOrg) ? (
                            <HeartPulse className="w-3 h-3 shrink-0" />
                          ) : (
                            <Building2 className="w-3 h-3 shrink-0" />
                          )}
                          <span>{getUserOrgLabel(uOrg)}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        <div>{[u.rank, u.station].filter(Boolean).join(' · ') || '—'}</div>
                        {isRdOrg(uOrg) && u.rdQualifications && u.rdQualifications.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {u.rdQualifications.slice(0, 4).map((q) => (
                              <span
                                key={q}
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-[10px] text-rose-800 dark:text-rose-200"
                              >
                                {q}
                              </span>
                            ))}
                            {u.rdQualifications.length > 4 && (
                              <span className="text-[10px] text-slate-600 dark:text-slate-400">
                                +{u.rdQualifications.length - 4}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {u.clockedIn ? (
                          <div className="flex flex-col items-start gap-1.5">
                            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              <span>
                                Eingestempelt ({formatShiftDuration(u.clockedInAt)})
                              </span>
                            </span>
                            <button
                              type="button"
                              disabled={clockOutBusyId === u.id}
                              onClick={() => void handleClockOutUser(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[11px] font-semibold text-slate-950 transition-colors whitespace-nowrap"
                            >
                              <StopCircle className="w-3 h-3" />
                              <span>
                                {clockOutBusyId === u.id
                                  ? 'Beendet...'
                                  : 'Dienstzeit beenden'}
                              </span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-500">Nicht im Dienst</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                              normalizedTargetRole === 'owner'
                                ? 'bg-amber-400/20 text-amber-800 dark:text-amber-200 border border-amber-400/50 font-semibold'
                                : normalizedTargetRole === 'superadmin'
                                ? 'bg-violet-500/20 text-violet-800 dark:text-violet-200 border border-violet-500/45 font-semibold'
                                : normalizedTargetRole === 'admin'
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                                : normalizedTargetRole === 'sg1'
                                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
                                : normalizedTargetRole === 'sg2'
                                ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border border-sky-500/30'
                                : normalizedTargetRole === 'sg3'
                                ? 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-500/30'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {getUserRoleLabel(u.role)}
                          </span>
                          {!isAdminOrHigher(normalizedTargetRole) &&
                            Array.isArray(u.sgMemberships) &&
                            u.sgMemberships
                              .filter((sg) => sg !== normalizedTargetRole)
                              .map((sg) => (
                                <span
                                  key={sg}
                                  title="Aktive Sachgebiets-Freigabe (Organigramm / Personalstamm / Benutzerverwaltung)"
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                                    sg === 'sg1'
                                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                                      : sg === 'sg2'
                                      ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/30'
                                      : 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30'
                                  }`}
                                >
                                  +{getSgMembershipLabel(sg)}
                                </span>
                              ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600 dark:text-slate-400">
                        {new Date(u.createdAt).toLocaleDateString('de-DE')}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <select
                          aria-label={`Zuordnung für ${u.rpName} ändern`}
                          value={uOrg}
                          disabled={quickOrgBusyId === u.id || isProtectedHigher}
                          title={
                            isProtectedHigher
                              ? 'Geschütztes Konto höherer Berechtigungsstufe'
                              : 'Mitarbeiter-Zuordnung direkt ändern'
                          }
                          onChange={(e) => {
                            const parsed = parseStrictUserOrg(e.target.value);
                            if (parsed) void handleQuickSwitchOrg(u, parsed);
                          }}
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-slate-400 dark:hover:border-slate-600 disabled:opacity-40 text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        >
                          {USER_ORG_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={isProtectedHigher}
                          onClick={() => setEditingUser(u)}
                          title={
                            isProtectedHigher
                              ? 'Geschütztes Konto höherer Berechtigungsstufe'
                              : 'Mitarbeiter bearbeiten'
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/60 disabled:opacity-40 text-[11px] font-medium text-sky-800 dark:text-sky-200 transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Bearbeiten</span>
                        </button>

                        {!isSelf && !isProtectedHigher && (
                          <button
                            type="button"
                            disabled={forceLogoutBusyId === u.id}
                            onClick={() => void handleForceLogoutUser(u)}
                            title="Spieler ausstempeln, aus Fahrzeugen entfernen und Sitzung komplett abmelden"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-600/50 hover:bg-amber-100 dark:hover:bg-amber-950/40 hover:text-amber-200 text-slate-700 dark:text-slate-300 text-[11px] font-medium transition-colors disabled:opacity-50"
                          >
                            <LogOut className="w-3 h-3" />
                            <span>
                              {forceLogoutBusyId === u.id ? 'Meldet ab...' : 'Sitzung abmelden'}
                            </span>
                          </button>
                        )}

                        <select
                          aria-label={`Rolle für ${u.rpName} ändern`}
                          value={normalizedTargetRole}
                          disabled={!canEditRole}
                          title={
                            !canEditRole
                              ? isSelf
                                ? 'Eigene Rolle geschützt'
                                : normalizedTargetRole === 'owner'
                                ? 'Inhaber-Rolle geschützt'
                                : 'Nur Inhaber und Superadmins dürfen Admin-/Superadmin-Rollen ändern'
                              : 'Rolle ändern'
                          }
                          onChange={(e) =>
                            void handleChangeRole(u, normalizeUserRole(e.target.value))
                          }
                          className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-slate-300 hover:dark:border-slate-600 disabled:opacity-40 text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        >
                          {rowRoleOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.shortLabel}
                            </option>
                          ))}
                        </select>

                        {isConfirming ? (
                          <span className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleDeactivateUser(u)}
                              className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-[11px] font-semibold text-white"
                            >
                              Wirklich deaktivieren?
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeactivateId(null)}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-300"
                            >
                              Abbrechen
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeactivateId(u.id)}
                            disabled={!canDeactivate}
                            title={
                              isSelf
                                ? 'Eigenes Konto geschützt'
                                : !canDeactivate
                                ? 'Konto durch Berechtigungsstufe geschützt'
                                : 'Konto sicher deaktivieren (wiederherstellbar)'
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/50 disabled:opacity-40 text-[11px] text-red-800 dark:text-red-200 transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Deaktivieren</span>
                          </button>
                        )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Deaktivierte / Gelöschte Benutzer -> Wiederherstellen */}
      {deletedUsers.length > 0 && (
        <section className="rounded-xl border border-amber-300 dark:border-amber-700/50 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
              <RotateCcw className="w-4 h-4" />
              <span>Deaktivierte / Gelöschte Benutzer ({deletedUsers.length})</span>
            </div>
            <button
              type="button"
              onClick={() => void handleRestoreAll()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Alle wiederherstellen</span>
            </button>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {deletedUsers.map((u) => {
              const normalizedTargetRole = normalizeUserRole(u.role);
              const actorTier = getRoleTier(currentUser.role);
              const targetTier = getRoleTier(normalizedTargetRole);
              const canPermanentDelete =
                u.id !== currentUser.id &&
                normalizedTargetRole !== 'owner' &&
                targetTier <= actorTier &&
                (canManageAdminRoles(currentUser.role) || !isAdminOrHigher(normalizedTargetRole));
              const isConfirmingPerm = confirmPermanentDeleteId === u.id;
              const isBusyPerm = permanentDeleteBusyId === u.id;

              return (
                <div
                  key={u.id}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">
                      {u.rpName}{' '}
                      <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400">
                        ({getUserOrgLabel(u.org)})
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-400">
                      {[u.rank, u.station].filter(Boolean).join(' · ') || 'Keine Zusatzdaten'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusyPerm}
                      onClick={() => void handleRestoreUser(u)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 text-xs font-medium text-emerald-800 dark:text-emerald-200 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Wiederherstellen</span>
                    </button>

                    {isConfirmingPerm ? (
                      <span className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusyPerm}
                          onClick={() => void handlePermanentDeleteUser(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-xs font-semibold text-white transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{isBusyPerm ? 'Wird gelöscht...' : 'Wirklich endgültig löschen?'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusyPerm}
                          onClick={() => setConfirmPermanentDeleteId(null)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 transition-colors"
                        >
                          Abbrechen
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canPermanentDelete}
                        onClick={() => setConfirmPermanentDeleteId(u.id)}
                        title={
                          canPermanentDelete
                            ? 'Benutzer unwiderruflich aus der Datenbank entfernen'
                            : 'Konto durch Berechtigungsstufe geschützt'
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/60 disabled:opacity-40 text-xs font-medium text-red-800 dark:text-red-200 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Endgültig löschen</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Benutzer-Backup (Nur Admin) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <HardDrive className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Benutzer-Backup</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Alle Konten inkl. BF/UKK-Zuordnung dauerhaft gespeichert · optional zusätzlich als JSON exportieren oder einspielen.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Backup speichern (JSON)</span>
          </button>
          <button
            type="button"
            onClick={() => backupFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-xs font-medium text-emerald-800 dark:text-emerald-200 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Backup einspielen</span>
          </button>
          <input
            ref={backupFileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportBackup(e)}
            className="hidden"
          />
        </div>
      </section>

      {/* Mitarbeiter vollständig bearbeiten Modal (inkl. BF/UKK-Zuweisung & UKK RD-Ausbildungen) */}
      {editingUser && (
        <EditRpUserModal
          token={token}
          currentUserId={currentUser.id}
          currentUserRole={currentUser.role}
          user={{
            ...editingUser,
            clockedInAt: editingUser.clockedInAt || '',
          }}
          onClose={() => setEditingUser(null)}
          onSaved={(updated) => {
            const normalized: AdminUserRow = {
              ...editingUser,
              ...updated,
              role: normalizeUserRole(updated.role),
              org: normalizeUserOrg(updated.org),
            };
            setUsers((prev) => prev.map((item) => (item.id === normalized.id ? normalized : item)));
            setEditingUser(null);
            setNotice(
              `Mitarbeiter „${normalized.rpName}“ (${getUserOrgLabel(normalized.org)}) wurde aktualisiert.`
            );
            onUsersChanged?.();
          }}
          onDeleted={(deleted) => {
            setUsers((prev) => prev.filter((item) => item.id !== deleted.id));
            setEditingUser(null);
            setNotice(
              `Mitarbeiter „${deleted.rpName}“ wurde deaktiviert / gelöscht und kann unten jederzeit wiederhergestellt werden.`
            );
            void loadUsers(true);
            onUsersChanged?.();
          }}
        />
      )}
    </div>
  );
};

