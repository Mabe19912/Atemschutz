import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, HardDrive, RefreshCw, RotateCcw, Shield, Trash2, Upload, UserPlus } from 'lucide-react';
import type { RpUser } from './RpLoginModal';

interface AdminUserRow extends RpUser {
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

  const [rpName, setRpName] = useState('');
  const [password, setPassword] = useState('');
  const [rank, setRank] = useState('');
  const [station, setStation] = useState('');
  const [role, setRole] = useState<'user' | 'admin'>('user');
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
      setUsers(data.users);
      setDeletedUsers(Array.isArray(data.deletedUsers) ? data.deletedUsers : []);
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadUsers(false);
  }, [loadUsers, refreshSignal]);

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
      a.download = `bf-koeln-benutzer-backup-${new Date().toISOString().slice(0, 10)}.json`;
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

  useEffect(() => {
    const timer = window.setInterval(() => {
      void loadUsers(true);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [loadUsers]);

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
      setUsers((prev) => [...prev, data.user!]);
      setRpName('');
      setPassword('');
      setRank('');
      setStation('');
      setRole('user');
      setNotice(`Benutzer "${data.user.rpName}" wurde angelegt und steht sofort im Einsatz zur Verfügung.`);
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
        { ...target, clockedIn: false, clockedInAt: '', deletedAt: data.deletedAt || new Date().toISOString() },
      ]);
      setNotice(`Benutzer "${target.rpName}" wurde sicher deaktiviert und kann jederzeit wiederhergestellt werden.`);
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
      setNotice(`Benutzer "${target.rpName}" wurde vollständig wiederhergestellt.`);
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
            Administratorbereich · BF Köln ASÜ
          </div>
          <h2 className="font-display text-xl font-semibold text-white mt-0.5">
            RP-Benutzerverwaltung
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Neu registrierte Nutzer erscheinen hier sofort automatisch und sind direkt in Einsätzen & der Tafel auswählbar. Konten werden niemals unwiderruflich gelöscht.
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

        <form onSubmit={(e) => void handleCreateUser(e)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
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
              placeholder="z. B. Brandmeister"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Wache (optional)</label>
            <input
              type="text"
              maxLength={64}
              value={station}
              onChange={(e) => setStation(e.target.value)}
              placeholder="z. B. Feuerwache 2"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex flex-col justify-between">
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
          </div>

          <div className="sm:col-span-2 lg:col-span-5 flex justify-end pt-1">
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
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Shield className="w-4 h-4 text-amber-400" />
            <span>Aktive RP-Konten ({users.length})</span>
          </div>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-400">Benutzerkonten werden geladen...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950/60 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="px-5 py-3 font-medium">RP-Name</th>
                  <th className="px-4 py-3 font-medium">Dienstgrad / Wache</th>
                  <th className="px-4 py-3 font-medium">Dienststatus</th>
                  <th className="px-4 py-3 font-medium">Funktion</th>
                  <th className="px-4 py-3 font-medium">Erstellt</th>
                  <th className="px-5 py-3 font-medium text-right">Aktionen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const isConfirming = confirmDeactivateId === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-800/30">
                      <td className="px-5 py-3 font-medium text-white">
                        {u.rpName}
                        {isSelf && (
                          <span className="ml-2 text-[10px] font-mono text-amber-400">(Du)</span>
                        )}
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
                            title={isSelf ? 'Eigenes Konto geschützt' : 'Konto sicher deaktivieren (wiederherstellbar)'}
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
                  <div className="font-medium text-white">{u.rpName}</div>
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
            Alle Konten dauerhaft in der Datenbank gespeichert · optional zusätzlich als JSON exportieren oder einspielen.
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
    </div>
  );
};
