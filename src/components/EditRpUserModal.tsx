import React, { useState } from 'react';
import { Building2, HeartPulse, Save, Trash2, X } from 'lucide-react';
import {
  DEFAULT_UKK_TRAINING_VALID_UNTIL,
  getDefaultLastRdTrainingDate,
} from '../data/ukkQualifications';
import {
  canManageAdminRoles,
  getAssignableRoleOptions,
  getRoleTier,
  getSgMembershipLabel,
  isAdminOrHigher,
  isRdOrg,
  normalizeUserOrg,
  normalizeUserRole,
  type SgMembership,
  type UserRole,
} from '../types/sg1AndExams';
import type { DutyUser, UserOrg } from './RpLoginModal';
import { UkkQualificationsEditor } from './UkkQualificationsEditor';

export interface EditableRpUser extends DutyUser {
  role?: string;
  clockedIn?: boolean;
  sgMemberships?: SgMembership[];
  explicitSgMemberships?: SgMembership[];
}

interface EditRpUserModalProps {
  token: string;
  currentUserId?: string;
  currentUserRole?: UserRole;
  user: EditableRpUser;
  onClose: () => void;
  onSaved: (updated: EditableRpUser) => void;
  onDeleted?: (deletedUser: EditableRpUser) => void;
}

export const EditRpUserModal: React.FC<EditRpUserModalProps> = ({
  token,
  currentUserId,
  currentUserRole = 'admin',
  user,
  onClose,
  onSaved,
  onDeleted,
}) => {
  const [rpName, setRpName] = useState(user.rpName);
  const [serviceNumber, setServiceNumber] = useState(user.serviceNumber || '');
  const [convertToRegular, setConvertToRegular] = useState(false);
  const [org, setOrg] = useState<UserOrg>(normalizeUserOrg(user.org));
  const [rank, setRank] = useState(user.rank || '');
  const [station, setStation] = useState(user.station || '');
  const [role, setRole] = useState<UserRole>(normalizeUserRole(user.role));
  const [sgMemberships, setSgMemberships] = useState<SgMembership[]>(() => {
    const initial = Array.isArray(user.explicitSgMemberships)
      ? user.explicitSgMemberships
      : Array.isArray(user.sgMemberships)
      ? user.sgMemberships
      : [];
    return Array.from(new Set(initial));
  });
  const [password, setPassword] = useState('');

  const toggleSgMembership = (sg: SgMembership) => {
    setSgMemberships((prev) =>
      prev.includes(sg) ? prev.filter((item) => item !== sg) : [...prev, sg]
    );
  };

  // UKK Rettungsdienstliche Ausbildungen
  const [rdPrimaryQualification, setRdPrimaryQualification] = useState(
    user.rdPrimaryQualification || ''
  );
  const [rdQualifications, setRdQualifications] = useState<string[]>(
    Array.isArray(user.rdQualifications) ? user.rdQualifications : []
  );
  const [rdTrainingValidUntil, setRdTrainingValidUntil] = useState(
    user.rdTrainingValidUntil || DEFAULT_UKK_TRAINING_VALID_UNTIL
  );
  const [lastRdTrainingDate, setLastRdTrainingDate] = useState(
    user.lastRdTrainingDate || getDefaultLastRdTrainingDate()
  );

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSelf = Boolean(currentUserId && user.id === currentUserId);
  const initialTargetRole = normalizeUserRole(user.role);
  const actorTier = getRoleTier(currentUserRole);
  const targetTier = getRoleTier(initialTargetRole);
  const canEditRole =
    !isSelf &&
    initialTargetRole !== 'owner' &&
    targetTier <= actorTier &&
    (canManageAdminRoles(currentUserRole) || !isAdminOrHigher(initialTargetRole));
  const canDeleteTarget =
    Boolean(onDeleted) &&
    !isSelf &&
    initialTargetRole !== 'owner' &&
    targetTier <= actorTier &&
    (canManageAdminRoles(currentUserRole) || !isAdminOrHigher(initialTargetRole));
  const roleOptions = getAssignableRoleOptions(currentUserRole, initialTargetRole);

  const handleSwitchOrg = (nextOrg: UserOrg) => {
    setOrg(nextOrg);
    if (nextOrg === 'ukk' && (!station || station === 'Feuerwache 2')) {
      setStation('Unfallklinikum Köln (UKK)');
    } else if (nextOrg !== 'ukk' && station.toLowerCase().includes('unfallklinikum')) {
      setStation('Feuerwache 2');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (rpName.trim().length < 2) {
      setError('RP-Name muss mindestens 2 Zeichen lang sein.');
      return;
    }
    if (user.isTemporary && convertToRegular && serviceNumber.trim().length < 2) {
      setError('Bitte eine Dienstnummer (mind. 2 Zeichen) angeben, um das temporäre Konto umzuwandeln.');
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
        serviceNumber: serviceNumber.trim(),
        org,
        rank: rank.trim(),
        station: station.trim(),
        role,
        sgMemberships,
      };
      if (user.isTemporary && convertToRegular) {
        payload.isTemporary = false;
      }
      if (password.length >= 6) {
        payload.password = password;
      }
      if (isRdOrg(org)) {
        payload.rdPrimaryQualification = rdPrimaryQualification.trim();
        payload.rdQualifications = rdQualifications;
        payload.rdTrainingValidUntil = rdTrainingValidUntil;
        payload.lastRdTrainingDate = lastRdTrainingDate;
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
        org: normalizeUserOrg(data.user.org),
      });
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isSelf) return;
    setError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Mitarbeiter konnte nicht gelöscht werden.');
        setConfirmDelete(false);
        return;
      }
      onDeleted?.(user);
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-xl rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <div className="text-[11px] font-mono text-sky-600 dark:text-sky-400">
              Mitarbeiter vollständig bearbeiten · BF & UKK Admin-Zugriff
            </div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
              {user.rpName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
            aria-label="Schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Zuordnung (Mitarbeiter BF / Mitarbeiter BF-Rettungsdienst / Mitarbeiter UKK)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleSwitchOrg('bf')}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  org === 'bf'
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-100 ring-1 ring-amber-500/60'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-600'
                }`}
              >
                <Building2
                  className={`w-4 h-4 shrink-0 ${
                    org === 'bf' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold">Mitarbeiter BF</div>
                  <div className="text-[10px] text-slate-600 dark:text-slate-400">Dual: FW &amp; RD</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchOrg('bf_rd')}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  org === 'bf_rd'
                    ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-100 ring-1 ring-sky-500/60'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-600'
                }`}
              >
                <HeartPulse
                  className={`w-4 h-4 shrink-0 ${
                    org === 'bf_rd' ? 'text-sky-600 dark:text-sky-400' : 'text-slate-600 dark:text-slate-400'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold">Mitarbeiter BF-Rettungsdienst</div>
                  <div className="text-[10px] text-slate-600 dark:text-slate-400">BF · Nur Rettungsdienst</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchOrg('ukk')}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  org === 'ukk'
                    ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-100 ring-1 ring-rose-500/60'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-600'
                }`}
              >
                <HeartPulse
                  className={`w-4 h-4 shrink-0 ${
                    org === 'ukk' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold">Mitarbeiter UKK</div>
                  <div className="text-[10px] text-slate-600 dark:text-slate-400">Unfallklinikum Köln</div>
                </div>
              </button>
            </div>
          </div>

          {user.isTemporary && (
            <div className="rounded-lg border border-sky-300 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/35 p-3 space-y-2">
              <div className="text-xs font-semibold text-sky-900 dark:text-sky-200">
                Temporäres Einstellungstest-Konto
              </div>
              <p className="text-[11px] text-sky-800 dark:text-sky-300">
                Dieses Konto hat aktuell nur Zugriff auf Online-Prüfungen. Mit Vergabe einer Dienstnummer kann es hier oder im Bereich SG 2 BF zu einem vollwertigen Mitarbeiterkonto umgewandelt werden.
              </p>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-900 dark:text-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={convertToRegular}
                  onChange={(e) => setConvertToRegular(e.target.checked)}
                  className="rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span>Beim Speichern in vollwertiges Mitarbeiterkonto umwandeln</span>
              </label>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                RP-Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={64}
                value={rpName}
                onChange={(e) => setRpName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Dienstnummer {user.isTemporary && convertToRegular ? '*' : ''}
              </label>
              <input
                type="text"
                required={Boolean(user.isTemporary && convertToRegular)}
                maxLength={32}
                value={serviceNumber}
                onChange={(e) => setServiceNumber(e.target.value)}
                placeholder="z. B. BF-1042"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {isRdOrg(org) ? 'Dienstgrad / RD-Funktion' : 'Dienstgrad'}
              </label>
              <input
                type="text"
                maxLength={48}
                value={rank}
                onChange={(e) => setRank(e.target.value)}
                placeholder={isRdOrg(org) ? 'z. B. NotSan / Notarzt / LNA' : 'z. B. Brandmeister'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {org === 'ukk' ? 'Standort / Bereich UKK' : org === 'bf_rd' ? 'Rettungswache / Wache' : 'Wache'}
              </label>
              <input
                type="text"
                maxLength={64}
                value={station}
                onChange={(e) => setStation(e.target.value)}
                placeholder={org === 'ukk' ? 'Unfallklinikum Köln (UKK)' : 'Feuerwache 2'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          {isRdOrg(org) && (
            <UkkQualificationsEditor
              primaryQualification={rdPrimaryQualification}
              onChangePrimaryQualification={(val) => {
                setRdPrimaryQualification(val);
                if (!rank.trim() && val) setRank(val);
              }}
              qualifications={rdQualifications}
              onChangeQualifications={setRdQualifications}
              rdTrainingValidUntil={rdTrainingValidUntil}
              onChangeRdTrainingValidUntil={setRdTrainingValidUntil}
              lastRdTrainingDate={lastRdTrainingDate}
              onChangeLastRdTrainingDate={setLastRdTrainingDate}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Funktion / Rolle
              </label>
              <select
                value={role}
                disabled={!canEditRole}
                onChange={(e) => setRole(normalizeUserRole(e.target.value))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                {roleOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Neues Passwort (optional)
              </label>
              <input
                type="password"
                minLength={6}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Leer lassen = unverändert"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          </div>

          {!user.isTemporary && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Zusätzliche Sachgebiets-Freigaben (ohne Admin-Rolle)
                </label>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  Greift sofort nach dem Speichern (auch parallel zu Organigramm & Personalstamm)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(['sg1', 'sg2', 'sg3'] as SgMembership[]).map((sg) => {
                  const checked = sgMemberships.includes(sg);
                  const subtitle =
                    sg === 'sg1'
                      ? 'Feuerwehrschule & Prüfungen'
                      : sg === 'sg2'
                      ? 'Personal, Urkunden & Bewerber'
                      : 'Rettungsdienst & Einstellungstest';
                  return (
                    <label
                      key={sg}
                      className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 cursor-pointer transition-colors ${
                        checked
                          ? sg === 'sg1'
                            ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                            : sg === 'sg2'
                            ? 'border-sky-500/60 bg-sky-500/10 text-sky-900 dark:text-sky-200'
                            : 'border-rose-500/60 bg-rose-500/10 text-rose-900 dark:text-rose-200'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!canEditRole && !isSelf}
                        onChange={() => toggleSgMembership(sg)}
                        className="mt-0.5 rounded border-slate-400 text-amber-600 focus:ring-amber-500"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold">
                          {getSgMembershipLabel(sg)}
                        </span>
                        <span className="block text-[10px] text-slate-600 dark:text-slate-400">
                          {subtitle}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div>
              {canDeleteTarget && (
                confirmDelete ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDelete()}
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-60 text-xs font-semibold text-white"
                    >
                      {deleting ? 'Löscht...' : 'Wirklich löschen?'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300"
                    >
                      Nein
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-xs font-medium text-red-800 dark:text-red-200 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Mitarbeiter löschen</span>
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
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
          </div>
        </form>
      </div>
    </div>
  );
};
