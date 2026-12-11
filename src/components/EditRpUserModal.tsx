import React, { useState } from 'react';
import { Building2, HeartPulse, Save, X } from 'lucide-react';
import type { DutyUser, UserOrg } from './RpLoginModal';

export interface EditableRpUser extends DutyUser {
  role?: string;
  clockedIn?: boolean;
}

interface EditRpUserModalProps {
  token: string;
  currentUserId?: string;
  user: EditableRpUser;
  onClose: () => void;
  onSaved: (updated: EditableRpUser) => void;
}

export const EditRpUserModal: React.FC<EditRpUserModalProps> = ({
  token,
  currentUserId,
  user,
  onClose,
  onSaved,
}) => {
  const [rpName, setRpName] = useState(user.rpName);
  const [org, setOrg] = useState<UserOrg>(user.org === 'ukk' ? 'ukk' : 'bf');
  const [rank, setRank] = useState(user.rank || '');
  const [station, setStation] = useState(user.station || '');
  const [role, setRole] = useState<'user' | 'admin'>(user.role === 'admin' ? 'admin' : 'user');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSelf = Boolean(currentUserId && user.id === currentUserId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (rpName.trim().length < 2) {
      setError('RP-Name muss mindestens 2 Zeichen lang sein.');
      return;
    }
    if (password.length > 0 && password.length < 6) {
      setError('Ein neues Passwort muss mindestens 6 Zeichen lang sein.');
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        rpName: rpName.trim(),
        org,
        rank: rank.trim(),
        station: station.trim(),
        role,
      };
      if (password.length >= 6) {
        payload.password = password;
      }

      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        user?: EditableRpUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        setError(data.error || 'Änderungen konnten nicht gespeichert werden.');
        return;
      }
      onSaved({
        ...data.user,
        org: data.user.org === 'ukk' ? 'ukk' : 'bf',
      });
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <div className="text-[11px] font-mono text-sky-400">
              Mitarbeiter bearbeiten · BF & UKK Admin-Zugriff
            </div>
            <h3 className="font-display text-lg font-semibold text-white mt-0.5">
              {user.rpName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-800/70 bg-red-950/40 px-3 py-2 text-xs text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Organisation
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setOrg('bf')}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  org === 'bf'
                    ? 'border-amber-500 bg-amber-950/50 text-amber-100 ring-1 ring-amber-500/60'
                    : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                }`}
              >
                <Building2
                  className={`w-4 h-4 shrink-0 ${
                    org === 'bf' ? 'text-amber-400' : 'text-slate-400'
                  }`}
                />
                <div>
                  <div className="text-xs font-semibold">BF Köln</div>
                  <div className="text-[10px] text-slate-400">Berufsfeuerwehr Köln</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setOrg('ukk')}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  org === 'ukk'
                    ? 'border-rose-500 bg-rose-950/50 text-rose-100 ring-1 ring-rose-500/60'
                    : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-600'
                }`}
              >
                <HeartPulse
                  className={`w-4 h-4 shrink-0 ${
                    org === 'ukk' ? 'text-rose-400' : 'text-slate-400'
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
              value={rpName}
              onChange={(e) => setRpName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                Dienstgrad / Qualifikation
              </label>
              <input
                type="text"
                maxLength={48}
                value={rank}
                onChange={(e) => setRank(e.target.value)}
                placeholder={org === 'ukk' ? 'z. B. NotSan / Notarzt' : 'z. B. Brandmeister'}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
                {org === 'ukk' ? 'Standort / Wache' : 'Wache'}
              </label>
              <input
                type="text"
                maxLength={64}
                value={station}
                onChange={(e) => setStation(e.target.value)}
                placeholder={org === 'ukk' ? 'Unfallklinikum Köln' : 'Feuerwache 2'}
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
                value={role}
                disabled={isSelf}
                onChange={(e) => setRole(e.target.value === 'admin' ? 'admin' : 'user')}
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
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Leer lassen = unverändert"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Speichert...' : 'Änderungen speichern'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
