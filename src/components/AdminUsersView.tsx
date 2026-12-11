import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Download,
  HardDrive,
  HeartPulse,
  Pencil,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import type { RpUser, UserOrg } from './RpLoginModal';

interface AdminUserRow extends RpUser {
  org: UserOrg;
  createdAt: string;
  deletedAt?: string;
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

  const [orgFilter, setOrgFilter] = useState<'all' | UserOrg>('all');
  const [search, setSearch] = useState('');

  // Create form
  const [rpName, setRpName] = useState('');
  const [password, setPassword] = useState('');
  const [org, setOrg] = useState<UserOrg>(currentUser.org === 'ukk' ? 'ukk' : 'bf');
  const [rank, setRank] = useState('');
  const [station, setStation] = useState('');
  const [role, setRole] = useState<'user' | 'admin'>('user');

  // Edit modal state (for any existing employee, editable by all BF & UKK admins)
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editRpName, setEditRpName] = useState('');
  const [editOrg, setEditOrg] = useState<UserOrg>('bf');
  const [editRank, setEditRank] = useState('');
  const [editStation, setEditStation] = useState('');
  const [editRole, setEditRole] = useState<'user' | 'admin'>('user');
  const [editPassword, setEditPassword] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const backupFileInputRef = useRef<HTMLInputElement | null>(null);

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
          org: u.org === 'ukk' ? 'ukk' : 'bf',
        }))
      );
      setDeletedUsers(
        Array.isArray(data.deletedUsers)
          ? data.deletedUsers.map((u) => ({
              ...u,
              org: u.org === 'ukk' ? 'ukk' : 'bf',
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

  const bfCount = useMemo(() => users.filter((u) => u.org !== 'ukk').length, [users]);
  const ukkCount = useMemo(() => users.filter((u) => u.org === 'ukk').length, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const normalizedOrg: UserOrg = u.org === 'ukk' ? 'ukk' : 'bf';
      if (orgFilter !== 'all' && normalizedOrg !== orgFilter) return false;
      if (!q) return true;
      return (
        u.rpName.toLowerCase().includes(q) ||
        (u.rank || '').toLowerCase().includes(q) ||
        (u.station || '').toLowerCase().includes(q)
      );
    });
  }, [users, orgFilter, search]);

  const openEditModal = (u: AdminUserRow) => {
    setEditingUser(u);
    setEditRpName(u.rpName);
    setEditOrg(u.org === 'ukk' ? 'ukk' : 'bf');
    setEditRank(u.rank || '');
    setEditStation(u.station || '');
    setEditRole(u.role === 'admin' ? 'admin' : 'user');
    setEditPassword('');
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);
    setError(null);
    setNotice(null);

    if (editRpName.trim().length < 2) {
      setEditError('RP-Name muss mindestens 2 Zeichen lang sein.');
      return;
    }
    if (editPassword.length > 0 && editPassword.length < 6) {
      setEditError('Ein neues Passwort muss mindestens 6 Zeichen lang sein.');
      return;
    }

    setEditSaving(true);
    try {
      const payload: Record<string, unknown> = {
        rpName: editRpName.trim(),
        org: editOrg,
        rank: editRank.trim(),
        station: editStation.trim(),
        role: editRole,
      };
      if (editPassword.length >= 6) {
        payload.password = editPassword;
      }

      const res = await fetch(`/api/admin/users/${encodeURIComponent(editingUser.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok?: boolean; user?: AdminUserRow; error?: string };
      if (!res.ok || !data.user) {
        setEditError(data.error || 'Änderungen konnten nicht gespeichert werden.');
        return;
      }

      const updated: AdminUserRow = {
        ...data.user,
        org: data.user.org === 'ukk' ? 'ukk' : 'bf',
      };
      setUsers((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditingUser(null);
      setNotice(
        `Mitarbeiter „${updated.rpName}“ (${updated.org === 'ukk' ? 'Unfallklinikum Köln' : 'Berufsfeuerwehr Köln'}) wurde aktualisiert.`
      );
      onUsersChanged?.();
    } catch {
      setEditError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setEditSaving(false);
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
          password,
          org,
          rank: rank.trim(),
          station: station.trim(),
          role,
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
        org: data.user.org === 'ukk' ? 'ukk' : 'bf',
      };
      setUsers((prev) => [...prev, created]);
      setRpName('');
      setPassword('');
      setRank('');
      setStation('');
      setRole('user');
      setNotice(
        `Benutzer „${created.rpName}“ (${created.org === 'ukk' ? 'UKK Köln' : 'BF Köln'}) wurde angelegt und steht sofort zur Verfügung.`
      );
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRole = async (target: AdminUserRow) => {
    setError(null);
    setNotice(null);
    const nextRole = target.role === 'admin' ? 'user' : 'admin';
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.id)}/role`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Rolle konnte nicht geändert werden.');
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, role: nextRole } : u))
      );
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="text-xs font-mono text-amber-400">
            Administratorbereich · Berufsfeuerwehr Köln & Unfallklinikum Köln
          </div>
          <h2 className="font-display text-xl font-semibold text-white mt-0.5">
            Personal- & Benutzerverwaltung (BF & UKK)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Alle Administratoren (BF Köln und UKK Köln) können bestehende Mitarbeiter bearbeiten, der richtigen Organisation (BF oder UKK) zuordnen sowie Dienstgrad, Wache und Rolle anpassen.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadUsers(false)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Aktualisieren</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-800/70 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
          {error}
        </div>
      )}

      {notice && (
        <div className="rounded-lg border border-emerald-800/70 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-200">
          {notice}
        </div>
      )}

      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <UserPlus className="w-4 h-4 text-amber-400" />
          <span>Neuen RP-Zugang anlegen</span>
        </div>

        <form
          onSubmit={(e) => void handleCreateUser(e)}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
        >
          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Organisation</label>
            <select
              value={org}
              onChange={(e) => setOrg(e.target.value === 'ukk' ? 'ukk' : 'bf')}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="bf">BF Köln</option>
              <option value="ukk">UKK Köln</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">RP-Name</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={64}
              value={rpName}
              onChange={(e) => setRpName(e.target.value)}
              placeholder="Vorname Nachname"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Passwort</label>
            <input
              type="password"
              required
              minLength={6}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mind. 6 Zeichen"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Dienstgrad (optional)</label>
            <input
              type="text"
              maxLength={48}
              value={rank}
              onChange={(e) => setRank(e.target.value)}
              placeholder={org === 'ukk' ? 'z. B. NotSan / NA' : 'z. B. Brandmeister'}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">
              {org === 'ukk' ? 'Standort (optional)' : 'Wache (optional)'}
            </label>
            <input
              type="text"
              maxLength={64}
              value={station}
              onChange={(e) => setStation(e.target.value)}
              placeholder={org === 'ukk' ? 'Unfallklinikum Köln' : 'Feuerwache 2'}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Rolle</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value === 'admin' ? 'admin' : 'user')}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="user">Einsatzkraft</option>
              <option value="admin">Administrator</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-6 flex justify-end pt-1">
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

      <section className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Shield className="w-4 h-4 text-amber-400" />
            <span className="text-sm font-semibold text-white">
              Aktive RP-Konten ({filteredUsers.length} / {users.length})
            </span>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-950 border border-slate-800 ml-1">
              <button
                type="button"
                onClick={() => setOrgFilter('all')}
                className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  orgFilter === 'all'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Alle ({users.length})
              </button>
              <button
                type="button"
                onClick={() => setOrgFilter('bf')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  orgFilter === 'bf'
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                    : 'text-slate-400 hover:text-amber-300'
                }`}
              >
                <Building2 className="w-3 h-3" />
                <span>BF Köln ({bfCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setOrgFilter('ukk')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition-colors ${
                  orgFilter === 'ukk'
                    ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                    : 'text-slate-400 hover:text-rose-300'
                }`}
              >
                <HeartPulse className="w-3 h-3" />
                <span>UKK Köln ({ukkCount})</span>
              </button>
            </div>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, Dienstgrad oder Wache..."
              className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-400">Benutzerkonten werden geladen...</div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-6 text-xs text-slate-400">
            Keine Mitarbeiter für diesen Filter gefunden.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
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
              <tbody className="divide-y divide-slate-800">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const isConfirming = confirmDeactivateId === u.id;
                  const isUkk = u.org === 'ukk';
                  return (
                    <tr key={u.id} className="hover:bg-slate-800/30">
                      <td className="px-5 py-3 font-medium text-white">
                        {u.rpName}
                        {isSelf && (
                          <span className="ml-2 text-[10px] font-mono text-amber-400">(Du)</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${
                            isUkk
                              ? 'bg-rose-500/15 text-rose-200 border-rose-500/35'
                              : 'bg-amber-500/15 text-amber-200 border-amber-500/35'
                          }`}
                        >
                          {isUkk ? (
                            <HeartPulse className="w-3 h-3 shrink-0 text-rose-400" />
                          ) : (
                            <Building2 className="w-3 h-3 shrink-0 text-amber-400" />
                          )}
                          <span>{isUkk ? 'UKK Köln' : 'BF Köln'}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {[u.rank, u.station].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={
                            u.clockedIn
                              ? 'text-emerald-400 font-medium'
                              : 'text-slate-500'
                          }
                        >
                          {u.clockedIn ? 'Eingestempelt' : 'Nicht im Dienst'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                            u.role === 'admin'
                              ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {u.role === 'admin' ? 'Administrator' : 'Einsatzkraft'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-400">
                        {new Date(u.createdAt).toLocaleDateString('de-DE')}
                      </td>
                      <td className="px-5 py-3 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-sky-700/60 bg-sky-950/40 hover:bg-sky-900/60 text-[11px] font-medium text-sky-200 transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Bearbeiten</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleRole(u)}
                          disabled={isSelf}
                          className="px-2.5 py-1 rounded border border-slate-700 bg-slate-950 hover:bg-slate-800 disabled:opacity-40 text-[11px] text-slate-200 transition-colors"
                        >
                          {u.role === 'admin' ? 'Zu Einsatzkraft' : 'Zum Admin'}
                        </button>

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
                              className="px-2 py-1 rounded border border-slate-700 bg-slate-900 text-[11px] text-slate-300"
                            >
                              Abbrechen
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeactivateId(u.id)}
                            disabled={isSelf}
                            title={
                              isSelf
                                ? 'Eigenes Konto geschützt'
                                : 'Konto sicher deaktivieren (wiederherstellbar)'
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-900/60 bg-red-950/30 hover:bg-red-900/50 disabled:opacity-40 text-[11px] text-red-200 transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Deaktivieren</span>
                          </button>
                        )}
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
        <section className="rounded-xl border border-amber-700/50 bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-300">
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
          <div className="divide-y divide-slate-800">
            {deletedUsers.map((u) => (
              <div
                key={u.id}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-medium text-white">
                    {u.rpName}{' '}
                    <span className="text-[10px] font-mono text-slate-400">
                      ({u.org === 'ukk' ? 'UKK Köln' : 'BF Köln'})
                    </span>
                  </div>
                  <div className="text-slate-400">
                    {[u.rank, u.station].filter(Boolean).join(' · ') || 'Keine Zusatzdaten'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRestoreUser(u)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700/70 bg-emerald-950/40 hover:bg-emerald-900/50 text-xs font-medium text-emerald-200 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Wiederherstellen</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Benutzer-Backup (Nur Admin) */}
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <HardDrive className="w-4 h-4 text-amber-400" />
            <span>Benutzer-Backup</span>
          </div>
          <p className="text-xs text-slate-400">
            Alle Konten inkl. BF/UKK-Zuordnung dauerhaft gespeichert · optional zusätzlich als JSON exportieren oder einspielen.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>Backup speichern (JSON)</span>
          </button>
          <button
            type="button"
            onClick={() => backupFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700/70 bg-emerald-950/40 hover:bg-emerald-900/50 text-xs font-medium text-emerald-200 transition-colors"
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

      {/* Mitarbeiter bearbeiten Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-sky-400">
                  Mitarbeiter bearbeiten · BF & UKK Admin-Zugriff
                </div>
                <h3 className="font-display text-lg font-semibold text-white mt-0.5">
                  {editingUser.rpName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="rounded-lg border border-red-800/70 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                {editError}
              </div>
            )}

            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Organisation
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditOrg('bf')}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      editOrg === 'bf'
                        ? 'border-amber-500 bg-amber-950/50 text-amber-100 ring-1 ring-amber-500/60'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <Building2
                      className={`w-4 h-4 shrink-0 ${
                        editOrg === 'bf' ? 'text-amber-400' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <div className="text-xs font-semibold">BF Köln</div>
                      <div className="text-[10px] text-slate-400">Berufsfeuerwehr Köln</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditOrg('ukk')}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                      editOrg === 'ukk'
                        ? 'border-rose-500 bg-rose-950/50 text-rose-100 ring-1 ring-rose-500/60'
                        : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <HeartPulse
                      className={`w-4 h-4 shrink-0 ${
                        editOrg === 'ukk' ? 'text-rose-400' : 'text-slate-400'
                      }`}
                    />
                    <div>
                      <div className="text-xs font-semibold">UKK Köln</div>
                      <div className="text-[10px] text-slate-400">Unfallklinikum Köln</div>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  RP-Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={64}
                  value={editRpName}
                  onChange={(e) => setEditRpName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Dienstgrad
                  </label>
                  <input
                    type="text"
                    maxLength={48}
                    value={editRank}
                    onChange={(e) => setEditRank(e.target.value)}
                    placeholder={editOrg === 'ukk' ? 'z. B. NotSan / Notarzt' : 'z. B. Brandmeister'}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    {editOrg === 'ukk' ? 'Standort / Wache' : 'Wache'}
                  </label>
                  <input
                    type="text"
                    maxLength={64}
                    value={editStation}
                    onChange={(e) => setEditStation(e.target.value)}
                    placeholder={editOrg === 'ukk' ? 'Unfallklinikum Köln' : 'Feuerwache 2'}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Funktion / Rolle
                  </label>
                  <select
                    value={editRole}
                    disabled={editingUser.id === currentUser.id}
                    onChange={(e) => setEditRole(e.target.value === 'admin' ? 'admin' : 'user')}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  >
                    <option value="user">Einsatzkraft</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Neues Passwort (optional)
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    maxLength={128}
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Leer lassen = unverändert"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editSaving ? 'Speichert...' : 'Änderungen speichern'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

