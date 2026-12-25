import React, { useState } from 'react';
import {
  Building2,
  HeartPulse,
  LogOut,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  DEFAULT_UKK_TRAINING_VALID_UNTIL,
  getDefaultLastRdTrainingDate,
} from '../data/ukkQualifications';
import type { Firefighter, FirefighterStatus, ScbaType } from '../types/asu';
import {
  USER_ORG_OPTIONS,
  getSgMembershipLabel,
  getUserOrgBadgeClasses,
  getUserOrgLabel,
  getUserOrgShortLabel,
  getUserRoleLabel,
  hasApplicantReviewAccess,
  isAdminOrHigher,
  isBfPortalOrg,
  isRdOrg,
  normalizeUserOrg,
  parseStrictUserOrg,
  type SgMembership,
} from '../types/sg1AndExams';
import { SCBA_SPECS } from '../utils/scbaPhysics';
import { EditRpUserModal, type EditableRpUser } from './EditRpUserModal';
import type { DutyUser, RpUser, UserOrg } from './RpLoginModal';
import { UkkQualificationsEditor } from './UkkQualificationsEditor';

interface PersonnelRosterViewProps {
  firefighters: Firefighter[];
  registeredUsers?: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  rpToken?: string | null;
  rpUser?: RpUser | null;
  onUsersChanged?: () => void;
  onForceLogoutUser?: (userId: string) => Promise<{
    ok: boolean;
    error?: string;
    rpName?: string;
    wasClockedIn?: boolean;
    removedFromVehicles?: boolean;
  }>;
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
  onForceLogoutUser,
  onSaveFirefighter,
  onDeleteFirefighter,
  onClearAllFirefighters,
  onResetDemoRoster,
}) => {
  const isAdmin = isAdminOrHigher(rpUser?.role) && Boolean(rpToken);
  const canEditOrg =
    hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships) && Boolean(rpToken);
  const canEditFirefighters = canEditOrg;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FirefighterStatus>('all');
  const [orgSubFilter, setOrgSubFilter] = useState<'all' | 'bf' | 'bf_rd'>('all');
  const [showAddForm, setShowAddForm] = useState(true);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [confirmDeleteFfId, setConfirmDeleteFfId] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleForceLogoutRpUser = async (
    u: DutyUser & { clockedIn?: boolean; role?: string }
  ) => {
    if (!onForceLogoutUser) return;
    setError(null);
    setNotice(null);
    setBusyUserId(u.id);
    try {
      const result = await onForceLogoutUser(u.id);
      if (!result.ok) {
        setError(result.error || 'Spieler konnte nicht abgemeldet werden.');
        return;
      }
      setNotice(
        `„${u.rpName}“ wurde vollständig abgemeldet${
          result.wasClockedIn ? ', ausgestempelt' : ''
        }${result.removedFromVehicles ? ' und aus Fahrzeugbesatzungen entfernt' : ''}.`
      );
    } finally {
      setBusyUserId(null);
    }
  };

  // Add form state (BF keeps G26.3/PA; switching to UKK switches to RD Ausbildungen)
  const [org, setOrg] = useState<UserOrg>('bf');
  const [name, setName] = useState('');
  const [rank, setRank] = useState('Brandmeister');
  const [station, setStation] = useState('Feuerwache 2');
  const [sachgebiet, setSachgebiet] = useState<'' | SgMembership>('');
  const [g263ValidUntil, setG263ValidUntil] = useState('2027-12-31');
  const [lastDrillDate, setLastDrillDate] = useState('2026-10-01');
  const [defaultScbaType, setDefaultScbaType] = useState<ScbaType>('300_6L');
  const [rdPrimary, setRdPrimary] = useState('Notfallsanitäter (NotSan)');
  const [rdQuals, setRdQuals] = useState<string[]>(['PHTLS / ITLS', 'ACLS / ALS']);
  const [rdValidUntil, setRdValidUntil] = useState(DEFAULT_UKK_TRAINING_VALID_UNTIL);
  const [lastRdTraining, setLastRdTraining] = useState(getDefaultLastRdTrainingDate());

  // Edit modals
  const [editingFf, setEditingFf] = useState<Firefighter | null>(null);
  const [eName, setEName] = useState('');
  const [eOrg, setEOrg] = useState<UserOrg>('bf');
  const [eRank, setERank] = useState('');
  const [eStation, setEStation] = useState('');
  const [eSachgebiet, setESachgebiet] = useState<'' | SgMembership>('');
  const [eG263, setEG263] = useState('2027-12-31');
  const [eDrill, setEDrill] = useState('2026-10-01');
  const [eScba, setEScba] = useState<ScbaType>('300_6L');
  const [eStatus, setEStatus] = useState<FirefighterStatus>('ready');
  const [eRdPrimary, setERdPrimary] = useState('');
  const [eRdQuals, setERdQuals] = useState<string[]>([]);
  const [eRdValidUntil, setERdValidUntil] = useState(DEFAULT_UKK_TRAINING_VALID_UNTIL);
  const [eLastRdTraining, setELastRdTraining] = useState(getDefaultLastRdTrainingDate());

  const [editingRpUser, setEditingRpUser] = useState<EditableRpUser | null>(null);

  const filtered = firefighters.filter((f) => {
    const fOrg = normalizeUserOrg(f.org);
    const matchesOrg = orgSubFilter === 'all' || fOrg === orgSubFilter;
    const matchesStatus = statusFilter === 'all' || f.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      f.name.toLowerCase().includes(q) ||
      f.rank.toLowerCase().includes(q) ||
      f.station.toLowerCase().includes(q) ||
      getUserOrgLabel(fOrg).toLowerCase().includes(q);
    return matchesOrg && matchesStatus && matchesSearch;
  });

  const filteredRegisteredUsers = registeredUsers.filter((u) => {
    const uOrg = normalizeUserOrg(u.org);
    return orgSubFilter === 'all' || uOrg === orgSubFilter;
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const newId = `ff_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const rd = isRdOrg(org);
    onSaveFirefighter(
      {
        id: newId,
        ownerId: firefighters[0]?.ownerId || 'shared',
        name: name.trim(),
        org,
        sachgebiet: isBfPortalOrg(org) ? sachgebiet : '',
        rank: rank.trim() || (rd ? rdPrimary || 'NotSan' : 'Feuerwehrmann'),
        station: station.trim() || (org === 'ukk' ? 'Unfallklinikum Köln (UKK)' : 'Feuerwache 2'),
        g263ValidUntil: rd ? rdValidUntil : g263ValidUntil,
        lastDrillDate: rd ? lastRdTraining : lastDrillDate,
        status: 'ready',
        defaultScbaType,
        rdPrimaryQualification: rd ? rdPrimary : '',
        rdQualifications: rd ? rdQuals : [],
        rdTrainingValidUntil: rd ? rdValidUntil : DEFAULT_UKK_TRAINING_VALID_UNTIL,
        lastRdTrainingDate: rd ? lastRdTraining : '',
      },
      true
    );
    setNotice(`„${name.trim()}“ wurde als ${getUserOrgLabel(org)} gespeichert.`);
    setName('');
    setSachgebiet('');
    setShowAddForm(false);
  };

  const openEditFf = (ff: Firefighter) => {
    setEditingFf(ff);
    setEName(ff.name);
    setEOrg(normalizeUserOrg(ff.org));
    setERank(ff.rank);
    setEStation(ff.station);
    setESachgebiet(ff.sachgebiet || '');
    setEG263(ff.g263ValidUntil);
    setEDrill(ff.lastDrillDate);
    setEScba(ff.defaultScbaType);
    setEStatus(ff.status);
    setERdPrimary(ff.rdPrimaryQualification || '');
    setERdQuals(Array.isArray(ff.rdQualifications) ? ff.rdQualifications : []);
    setERdValidUntil(ff.rdTrainingValidUntil || DEFAULT_UKK_TRAINING_VALID_UNTIL);
    setELastRdTraining(ff.lastRdTrainingDate || getDefaultLastRdTrainingDate());
  };

  const handleSaveEditFf = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFf || eName.trim().length < 2) return;
    const rd = isRdOrg(eOrg);
    onSaveFirefighter(
      {
        ...editingFf,
        name: eName.trim(),
        org: eOrg,
        sachgebiet: isBfPortalOrg(eOrg) ? eSachgebiet : '',
        rank: eRank.trim() || (rd ? eRdPrimary || 'NotSan' : 'Feuerwehrmann'),
        station: eStation.trim() || (eOrg === 'ukk' ? 'Unfallklinikum Köln (UKK)' : 'Feuerwache 2'),
        g263ValidUntil: eG263,
        lastDrillDate: eDrill,
        defaultScbaType: eScba,
        status: eStatus,
        rdPrimaryQualification: rd ? eRdPrimary : editingFf.rdPrimaryQualification,
        rdQualifications: rd ? eRdQuals : editingFf.rdQualifications,
        rdTrainingValidUntil: rd ? eRdValidUntil : editingFf.rdTrainingValidUntil,
        lastRdTrainingDate: rd ? eLastRdTraining : editingFf.lastRdTrainingDate,
      },
      false
    );
    setNotice(`„${eName.trim()}“ (${getUserOrgLabel(eOrg)}) wurde aktualisiert.`);
    setEditingFf(null);
  };

  const handleQuickChangeFfOrg = (ff: Firefighter, nextOrg: UserOrg) => {
    if (!canEditFirefighters || normalizeUserOrg(ff.org) === nextOrg) return;
    onSaveFirefighter(
      {
        ...ff,
        org: nextOrg,
        station:
          nextOrg === 'ukk' && ff.station.startsWith('Feuerwache')
            ? 'Unfallklinikum Köln (UKK)'
            : nextOrg !== 'ukk' && ff.station.toLowerCase().includes('unfallklinikum')
            ? 'Feuerwache 2'
            : ff.station,
      },
      false
    );
    setNotice(`„${ff.name}“ wurde als ${getUserOrgLabel(nextOrg)} zugeordnet.`);
  };

  const handleQuickChangeRpUserOrg = async (
    u: DutyUser & { role?: string },
    nextOrg: UserOrg
  ) => {
    if (!canEditOrg || !rpToken || normalizeUserOrg(u.org) === nextOrg) return;
    setError(null);
    setNotice(null);
    setBusyUserId(u.id);
    try {
      const nextStation =
        nextOrg === 'ukk' && (!u.station || u.station.startsWith('Feuerwache'))
          ? 'Unfallklinikum Köln (UKK)'
          : nextOrg !== 'ukk' && u.station?.toLowerCase().includes('unfallklinikum')
          ? 'Feuerwache 2'
          : undefined;
      const res = await fetch(`/api/sg2/accounts/${encodeURIComponent(u.id)}/org`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          org: nextOrg,
          ...(nextStation ? { station: nextStation } : {}),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Zuordnung konnte nicht gespeichert werden.');
        return;
      }
      setNotice(`„${u.rpName}“ wurde als ${getUserOrgLabel(nextOrg)} zugeordnet.`);
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteRpUser = async (u: DutyUser) => {
    if (!isAdmin || !rpToken || u.id === rpUser?.id) return;
    setError(null);
    setNotice(null);
    setBusyUserId(u.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(u.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Mitarbeiter konnte nicht gelöscht werden.');
        return;
      }
      setConfirmDeleteUserId(null);
      setNotice(`Mitarbeiter „${u.rpName}“ wurde gelöscht / deaktiviert.`);
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setBusyUserId(null);
    }
  };

  const toggleStatus = (ff: Firefighter) => {
    if (!canEditFirefighters) return;
    const next: FirefighterStatus =
      ff.status === 'ready' ? 'locked' : ff.status === 'locked' ? 'ready' : 'ready';
    onSaveFirefighter({ ...ff, status: next }, false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            AGT-Personalstamm & G26.3 Überwachung (BF Köln)
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Mitarbeiter BF (Dual: Feuerwehr &amp; RD) und Mitarbeiter BF-Rettungsdienst · SG 1–3 BF sowie Administratoren können Zuordnungen (Mitarbeiter BF / BF-Rettungsdienst / UKK) bearbeiten
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {firefighters.length === 0 ? (
            <button
              type="button"
              onClick={onResetDemoRoster}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
            >
              BF-Köln-Beispielkader laden
            </button>
          ) : (
            isAdmin &&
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
                    : 'border-red-500/40 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/60'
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

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-800 dark:text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Zuordnung</label>
              <select
                value={org}
                onChange={(e) => {
                  const nextOrg = normalizeUserOrg(e.target.value);
                  setOrg(nextOrg);
                  if (nextOrg === 'ukk' && station === 'Feuerwache 2') {
                    setStation('Unfallklinikum Köln (UKK)');
                  } else if (nextOrg !== 'ukk' && station.toLowerCase().includes('unfallklinikum')) {
                    setStation('Feuerwache 2');
                  }
                  if (isRdOrg(nextOrg) && rank === 'Brandmeister') {
                    setRank('Notfallsanitäter (NotSan)');
                  } else if (nextOrg === 'bf' && rank.includes('NotSan')) {
                    setRank('Brandmeister');
                  }
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {USER_ORG_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Name (Einsatzkraft)</label>
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="z. B. Max Mustermann"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                {isRdOrg(org) ? 'RD-Funktion / Rang' : 'Dienstgrad'}
              </label>
              <input
                type="text"
                required
                maxLength={48}
                value={rank}
                onChange={(e) => setRank(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Wache / Standort</label>
              <input
                type="text"
                required
                maxLength={64}
                value={station}
                onChange={(e) => setStation(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {isBfPortalOrg(org) && (
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                Sachgebiet-Zuordnung (optional · erteilt automatisch SG-Berechtigungen in Echtzeit)
              </label>
              <select
                value={sachgebiet}
                onChange={(e) => setSachgebiet(e.target.value as '' | SgMembership)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="">Kein Sachgebiet (Standard)</option>
                <option value="sg1">SG 1 BF – Ausbildung &amp; Feuerwehrschule</option>
                <option value="sg2">SG 2 BF – Personal, Urkunden &amp; Zulassungen</option>
                <option value="sg3">SG 3 BF – Rettungsdienst &amp; Technik</option>
              </select>
            </div>
          )}

          {org === 'bf' ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">G26.3 gültig bis</label>
                <input
                  type="date"
                  required
                  value={g263ValidUntil}
                  onChange={(e) => setG263ValidUntil(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Letzte Belastungsübung</label>
                <input
                  type="date"
                  value={lastDrillDate}
                  onChange={(e) => setLastDrillDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Standard-Gerät</label>
                <select
                  value={defaultScbaType}
                  onChange={(e) => setDefaultScbaType(e.target.value as ScbaType)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {Object.values(SCBA_SPECS).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <UkkQualificationsEditor
              primaryQualification={rdPrimary}
              onChangePrimaryQualification={(val) => {
                setRdPrimary(val);
                if (val) setRank(val);
              }}
              qualifications={rdQuals}
              onChangeQualifications={setRdQuals}
              rdTrainingValidUntil={rdValidUntil}
              onChangeRdTrainingValidUntil={setRdValidUntil}
              lastRdTrainingDate={lastRdTraining}
              onChangeLastRdTrainingDate={setLastRdTraining}
            />
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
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
        </form>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-sm">
          <Search className="w-4 h-4 text-slate-600 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, Dienstgrad oder Wache suchen..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(
              [
                ['all', 'Alle BF'],
                ['bf', 'Mitarbeiter BF'],
                ['bf_rd', 'BF-Rettungsdienst'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setOrgSubFilter(k)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  orgSubFilter === k
                    ? k === 'bf_rd'
                      ? 'bg-sky-500/20 text-sky-900 dark:text-sky-200'
                      : 'bg-amber-500/20 text-amber-900 dark:text-amber-200'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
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
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* BF Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600 dark:text-slate-400">
            Keine BF-Einsatzkräfte gefunden. Füge oben neue Atemschutzgeräteträger hinzu.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-950/60">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Dienstgrad</th>
                  <th className="py-3 px-4">Wache</th>
                  <th className="py-3 px-4">G26.3 bis</th>
                  <th className="py-3 px-4">Letzte Übung</th>
                  <th className="py-3 px-4">Gerät</th>
                  <th className="py-3 px-4">Status</th>
                  {canEditFirefighters && <th className="py-3 px-4 text-right">Aktionen</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
                {filtered.map((ff) => {
                  const ffOrg = normalizeUserOrg(ff.org);
                  return (
                  <tr key={ff.id} className="hover:bg-slate-200/40 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{ff.name}</span>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono border ${getUserOrgBadgeClasses(
                            ffOrg
                          )}`}
                        >
                          {getUserOrgShortLabel(ffOrg)}
                        </span>
                        {ff.sachgebiet && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono border bg-sky-500/15 text-sky-800 dark:text-sky-200 border-sky-500/35">
                            {getSgMembershipLabel(ff.sachgebiet)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{ff.rank}</td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{ff.station}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {ff.g263ValidUntil}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {ff.lastDrillDate}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {SCBA_SPECS[ff.defaultScbaType]?.shortLabel || ff.defaultScbaType}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={
                          ff.status === 'ready'
                            ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                            : ff.status === 'locked'
                            ? 'text-red-600 dark:text-red-400 font-medium'
                            : 'text-amber-600 dark:text-amber-400 font-medium'
                        }
                      >
                        {STATUS_TEXT[ff.status]}
                      </span>
                    </td>
                    {canEditFirefighters && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <select
                            aria-label={`Zuordnung für ${ff.name} ändern`}
                            value={ffOrg}
                            onChange={(e) => {
                              const parsed = parseStrictUserOrg(e.target.value);
                              if (parsed) handleQuickChangeFfOrg(ff, parsed);
                            }}
                            className="px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                          >
                            {USER_ORG_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => openEditFf(ff)}
                            title="Mitarbeiter bearbeiten"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-[11px] font-medium text-sky-800 dark:text-sky-200 transition-colors"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Bearbeiten</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleStatus(ff)}
                            title={ff.status === 'ready' ? 'Sperren' : 'Freigeben'}
                            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors"
                          >
                            {ff.status === 'ready' ? (
                              <UserX className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            ) : (
                              <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            )}
                          </button>
                          {isAdmin &&
                            (confirmDeleteFfId === ff.id ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteFirefighter(ff.id);
                                    setConfirmDeleteFfId(null);
                                    setNotice(`„${ff.name}“ wurde entfernt.`);
                                  }}
                                  className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-[11px] font-semibold text-white"
                                >
                                  Löschen?
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteFfId(null)}
                                  className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300"
                                >
                                  Nein
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteFfId(ff.id)}
                                title="Entfernen"
                                className="p-1.5 rounded-md border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-800 dark:text-red-300 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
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

      {/* Registrierte BF RP-Nutzer */}
      {registeredUsers.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Registrierte Mitarbeiter · Berufsfeuerwehr Köln ({filteredRegisteredUsers.length})
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  Mitarbeiter BF (Dual) und Mitarbeiter BF-Rettungsdienst · SG 1–3 BF sowie Administratoren können die Zuordnung direkt anpassen.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-950/60">
                    <th className="py-2.5 px-4">RP-Name</th>
                    <th className="py-2.5 px-4">Zuordnung</th>
                    <th className="py-2.5 px-4">Dienstgrad</th>
                    <th className="py-2.5 px-4">Wache</th>
                    <th className="py-2.5 px-4">Dienststatus</th>
                    {canEditOrg && <th className="py-2.5 px-4 text-right">Aktionen</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {filteredRegisteredUsers.map((u) => {
                    const isSelf = u.id === rpUser?.id;
                    const uOrg = normalizeUserOrg(u.org);
                    return (
                      <tr key={u.id} className="hover:bg-slate-200/30 dark:hover:bg-slate-800/30">
                        <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                          {u.rpName}
                          {isAdminOrHigher(u.role) && (
                            <span
                              className={`ml-1.5 text-[10px] font-mono ${
                                u.role === 'superadmin' ? 'text-violet-800 dark:text-violet-300' : 'text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              ({getUserRoleLabel(u.role)})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium border ${getUserOrgBadgeClasses(
                              uOrg
                            )}`}
                          >
                            {getUserOrgLabel(uOrg)}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">{u.rank || '—'}</td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">{u.station || 'Feuerwache 2'}</td>
                        <td className="py-2.5 px-4">
                          <span
                            className={
                              u.clockedIn ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-600 dark:text-slate-400'
                            }
                          >
                            {u.clockedIn ? 'Eingestempelt (Im Dienst)' : 'Registriert (Verfügbar)'}
                          </span>
                        </td>
                        {canEditOrg && (
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <select
                                aria-label={`Zuordnung für ${u.rpName} ändern`}
                                value={uOrg}
                                disabled={busyUserId === u.id}
                                onChange={(e) => {
                                  const parsed = parseStrictUserOrg(e.target.value);
                                  if (parsed) void handleQuickChangeRpUserOrg(u, parsed);
                                }}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 disabled:opacity-50 text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                              >
                                {USER_ORG_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setEditingRpUser(u)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-[11px] font-medium text-sky-800 dark:text-sky-200 transition-colors"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Bearbeiten</span>
                                </button>
                              )}
                            {isAdmin && !isSelf && onForceLogoutUser && (
                              <button
                                type="button"
                                disabled={busyUserId === u.id}
                                onClick={() => void handleForceLogoutRpUser(u)}
                                title="Spieler ausstempeln, aus Fahrzeugen entfernen und sofort abmelden"
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors disabled:opacity-50 ${
                                  u.clockedIn
                                    ? 'border-amber-500/60 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/70 text-amber-800 dark:text-amber-200'
                                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-600/50 hover:bg-amber-100 dark:hover:bg-amber-950/40 hover:text-amber-200 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                <LogOut className="w-3 h-3" />
                                <span>Abmelden</span>
                              </button>
                            )}
                            {isAdmin && !isSelf &&
                              (confirmDeleteUserId === u.id ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busyUserId === u.id}
                                    onClick={() => void handleDeleteRpUser(u)}
                                    className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-[11px] font-semibold text-white"
                                  >
                                    Löschen?
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUserId(null)}
                                    className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300"
                                  >
                                    Nein
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(u.id)}
                                  title="Mitarbeiter löschen"
                                  className="p-1.5 rounded border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-800 dark:text-red-300 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ))}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Edit Firefighter Modal (BF fields or UKK RD Ausbildungen when switched) */}
      {editingFf && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-sky-600 dark:text-sky-400">
                  Einsatzkraft vollständig bearbeiten
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  {editingFf.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingFf(null)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditFf} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Zuordnung
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setEOrg('bf')}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      eOrg === 'bf'
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-100'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Mitarbeiter BF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEOrg('bf_rd')}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      eOrg === 'bf_rd'
                        ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-100'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <HeartPulse className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span>Mitarbeiter BF-RD</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEOrg('ukk')}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      eOrg === 'ukk'
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-100'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <HeartPulse className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>Mitarbeiter UKK</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={eName}
                  onChange={(e) => setEName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {isRdOrg(eOrg) ? 'RD-Funktion / Rang' : 'Dienstgrad'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={48}
                    value={eRank}
                    onChange={(e) => setERank(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Wache / Standort
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={64}
                    value={eStation}
                    onChange={(e) => setEStation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
              </div>

              {isBfPortalOrg(eOrg) && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Sachgebiet-Zuordnung (erteilt automatisch SG-Berechtigungen in Echtzeit)
                  </label>
                  <select
                    value={eSachgebiet}
                    onChange={(e) => setESachgebiet(e.target.value as '' | SgMembership)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Kein Sachgebiet (Standard)</option>
                    <option value="sg1">SG 1 BF – Ausbildung &amp; Feuerwehrschule</option>
                    <option value="sg2">SG 2 BF – Personal, Urkunden &amp; Zulassungen</option>
                    <option value="sg3">SG 3 BF – Rettungsdienst &amp; Technik</option>
                  </select>
                </div>
              )}

              {eOrg === 'bf' ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        G26.3 gültig bis
                      </label>
                      <input
                        type="date"
                        value={eG263}
                        onChange={(e) => setEG263(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Letzte Übung
                      </label>
                      <input
                        type="date"
                        value={eDrill}
                        onChange={(e) => setEDrill(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Standard-Gerät
                      </label>
                      <select
                        value={eScba}
                        onChange={(e) => setEScba(e.target.value as ScbaType)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                      >
                        {Object.values(SCBA_SPECS).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.shortLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Status</label>
                      <select
                        value={eStatus}
                        onChange={(e) => setEStatus(e.target.value as FirefighterStatus)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                      >
                        <option value="ready">Einsatzbereit</option>
                        <option value="training">In Übung</option>
                        <option value="locked">Gesperrt (G26.3)</option>
                      </select>
                    </div>
                  </div>
                </>
              ) : (
                <UkkQualificationsEditor
                  primaryQualification={eRdPrimary}
                  onChangePrimaryQualification={(val) => {
                    setERdPrimary(val);
                    if (val) setERank(val);
                  }}
                  qualifications={eRdQuals}
                  onChangeQualifications={setERdQuals}
                  rdTrainingValidUntil={eRdValidUntil}
                  onChangeRdTrainingValidUntil={setERdValidUntil}
                  lastRdTrainingDate={eLastRdTraining}
                  onChangeLastRdTrainingDate={setELastRdTraining}
                />
              )}

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteFirefighter(editingFf.id);
                        setNotice(`„${editingFf.name}“ wurde entfernt.`);
                        setEditingFf(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/60 text-xs font-medium text-red-800 dark:text-red-200 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Löschen</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingFf(null)}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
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
          currentUserRole={rpUser?.role}
          user={editingRpUser}
          onClose={() => setEditingRpUser(null)}
          onSaved={(updated) => {
            setEditingRpUser(null);
            setNotice(
              `„${updated.rpName}“ (${getUserOrgLabel(updated.org)}) wurde aktualisiert.`
            );
            onUsersChanged?.();
          }}
          onDeleted={(deleted) => {
            setEditingRpUser(null);
            setNotice(`Mitarbeiter „${deleted.rpName}“ wurde gelöscht / deaktiviert.`);
            onUsersChanged?.();
          }}
        />
      )}
    </div>
  );
};
