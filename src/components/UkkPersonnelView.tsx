import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Award,
  Building2,
  HeartPulse,
  LogOut,
  Pencil,
  Plus,
  Save,
  Search,
  Shield,
  Stethoscope,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_UKK_TRAINING_VALID_UNTIL,
  getDefaultLastRdTrainingDate,
  UKK_PRIMARY_QUALIFICATIONS,
  UKK_STATION_PRESETS,
} from '../data/ukkQualifications';
import type { Firefighter, FirefighterStatus } from '../types/asu';
import {
  USER_ORG_OPTIONS,
  getUserOrgBadgeClasses,
  getUserOrgLabel,
  getUserOrgShortLabel,
  getUserRoleLabel,
  hasApplicantReviewAccess,
  isAdminOrHigher,
  isRdOrg,
  normalizeUserOrg,
  parseStrictUserOrg,
} from '../types/sg1AndExams';
import { EditRpUserModal, type EditableRpUser } from './EditRpUserModal';
import type { DutyUser, RpUser, UserOrg } from './RpLoginModal';
import { UkkQualificationsEditor } from './UkkQualificationsEditor';

interface UkkPersonnelViewProps {
  ukkUsers: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  allUsers?: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  ukkStaff?: Firefighter[];
  allStaff?: Firefighter[];
  rpToken?: string | null;
  rpUser: RpUser | null;
  onUsersChanged?: () => void;
  onForceLogoutUser?: (userId: string) => Promise<{
    ok: boolean;
    error?: string;
    rpName?: string;
    wasClockedIn?: boolean;
    removedFromVehicles?: boolean;
  }>;
  onSaveFirefighter?: (ff: Firefighter, isNew: boolean) => void;
  onDeleteFirefighter?: (id: string) => void;
  onOpenAdmin?: () => void;
}

const UKK_STATUS_TEXT: Record<FirefighterStatus, string> = {
  ready: 'Einsatzbereit',
  training: 'In Fortbildung',
  locked: 'Fortbildung fällig',
};

export const UkkPersonnelView: React.FC<UkkPersonnelViewProps> = ({
  ukkUsers,
  allUsers = [],
  ukkStaff = [],
  allStaff = [],
  rpToken = null,
  rpUser,
  onUsersChanged,
  onForceLogoutUser,
  onSaveFirefighter,
  onDeleteFirefighter,
  onOpenAdmin,
}) => {
  const isAdmin = isAdminOrHigher(rpUser?.role) && Boolean(rpToken);
  const canEditOrg =
    hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships) && Boolean(rpToken);

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active'>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showAssignDrawer, setShowAssignDrawer] = useState(false);
  const [assignSearch, setAssignSearch] = useState('');
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [confirmDeleteStaffId, setConfirmDeleteStaffId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleForceLogoutRpUser = async (
    u: DutyUser & { clockedIn?: boolean; role?: string }
  ) => {
    if (!onForceLogoutUser) return;
    setError(null);
    setNotice(null);
    setBusyActionId(u.id);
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
      setBusyActionId(null);
    }
  };

  // Add new UKK staff form
  const [newOrg, setNewOrg] = useState<UserOrg>('ukk');
  const [newName, setNewName] = useState('');
  const [newRank, setNewRank] = useState('Notfallsanitäter (NotSan)');
  const [newStation, setNewStation] = useState<string>(UKK_STATION_PRESETS[0]);
  const [newRdPrimary, setNewRdPrimary] = useState<string>('Notfallsanitäter (NotSan)');
  const [newRdQuals, setNewRdQuals] = useState<string[]>(['PHTLS / ITLS', 'ACLS / ALS']);
  const [newRdValidUntil, setNewRdValidUntil] = useState<string>(DEFAULT_UKK_TRAINING_VALID_UNTIL);
  const [newLastRdTraining, setNewLastRdTraining] = useState<string>(getDefaultLastRdTrainingDate());

  // Edit modals
  const [editingRpUser, setEditingRpUser] = useState<EditableRpUser | null>(null);
  const [editingStaff, setEditingStaff] = useState<Firefighter | null>(null);
  const [eName, setEName] = useState('');
  const [eOrg, setEOrg] = useState<UserOrg>('ukk');
  const [eRank, setERank] = useState('');
  const [eStation, setEStation] = useState('');
  const [eStatus, setEStatus] = useState<FirefighterStatus>('ready');
  const [eRdPrimary, setERdPrimary] = useState('');
  const [eRdQuals, setERdQuals] = useState<string[]>([]);
  const [eRdValidUntil, setERdValidUntil] = useState(DEFAULT_UKK_TRAINING_VALID_UNTIL);
  const [eLastRdTraining, setELastRdTraining] = useState(getDefaultLastRdTrainingDate());

  const activeCount = useMemo(
    () => ukkUsers.filter((u) => u.clockedIn).length,
    [ukkUsers]
  );

  const totalCertCount = useMemo(() => {
    let count = 0;
    for (const u of ukkUsers) count += u.rdQualifications?.length || 0;
    for (const s of ukkStaff) count += s.rdQualifications?.length || 0;
    return count;
  }, [ukkUsers, ukkStaff]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ukkUsers
      .filter((u) => {
        if (filterStatus === 'active' && !u.clockedIn) return false;
        if (!q) return true;
        return (
          u.rpName.toLowerCase().includes(q) ||
          (u.rank || '').toLowerCase().includes(q) ||
          (u.station || '').toLowerCase().includes(q) ||
          (u.rdPrimaryQualification || '').toLowerCase().includes(q) ||
          (u.rdQualifications || []).some((c) => c.toLowerCase().includes(q))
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
        f.station.toLowerCase().includes(q) ||
        (f.rdPrimaryQualification || '').toLowerCase().includes(q) ||
        (f.rdQualifications || []).some((c) => c.toLowerCase().includes(q))
      );
    });
  }, [ukkStaff, search]);

  const bfCandidatesUsers = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    return allUsers
      .filter((u) => normalizeUserOrg(u.org) !== 'ukk')
      .filter((u) => {
        if (!q) return true;
        return (
          u.rpName.toLowerCase().includes(q) ||
          (u.rank || '').toLowerCase().includes(q) ||
          (u.station || '').toLowerCase().includes(q) ||
          getUserOrgLabel(u.org).toLowerCase().includes(q)
        );
      });
  }, [allUsers, assignSearch]);

  const bfCandidatesStaff = useMemo(() => {
    const q = assignSearch.trim().toLowerCase();
    return allStaff
      .filter((f) => normalizeUserOrg(f.org) !== 'ukk')
      .filter((f) => {
        if (!q) return true;
        return (
          f.name.toLowerCase().includes(q) ||
          f.rank.toLowerCase().includes(q) ||
          f.station.toLowerCase().includes(q) ||
          getUserOrgLabel(f.org).toLowerCase().includes(q)
        );
      });
  }, [allStaff, assignSearch]);

  const handleQuickReassignRpUser = async (
    target: DutyUser & { role?: string },
    targetOrg: UserOrg
  ) => {
    if (!canEditOrg || !rpToken || normalizeUserOrg(target.org) === targetOrg) return;
    setError(null);
    setNotice(null);
    setBusyActionId(target.id);
    try {
      const nextStation =
        targetOrg === 'ukk' && (!target.station || target.station.startsWith('Feuerwache'))
          ? 'Unfallklinikum Köln (UKK)'
          : targetOrg !== 'ukk' && target.station?.toLowerCase().includes('unfallklinikum')
          ? 'Feuerwache 2'
          : undefined;
      const res = await fetch(`/api/sg2/accounts/${encodeURIComponent(target.id)}/org`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          org: targetOrg,
          ...(nextStation ? { station: nextStation } : {}),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Zuordnung konnte nicht gespeichert werden.');
        return;
      }
      setNotice(`„${target.rpName}“ wurde als ${getUserOrgLabel(targetOrg)} zugeordnet.`);
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDeleteRpUser = async (target: DutyUser) => {
    if (!isAdmin || !rpToken || target.id === rpUser?.id) return;
    setError(null);
    setNotice(null);
    setBusyActionId(target.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Mitarbeiter konnte nicht gelöscht werden.');
        return;
      }
      setConfirmDeleteUserId(null);
      setNotice(`Mitarbeiter „${target.rpName}“ wurde gelöscht / deaktiviert.`);
      onUsersChanged?.();
    } catch {
      setError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleQuickReassignStaff = (ff: Firefighter, targetOrg: UserOrg) => {
    if (!canEditOrg || !onSaveFirefighter || normalizeUserOrg(ff.org) === targetOrg) return;
    onSaveFirefighter(
      {
        ...ff,
        org: targetOrg,
        station:
          targetOrg === 'ukk' && ff.station.startsWith('Feuerwache')
            ? 'Unfallklinikum Köln (UKK)'
            : targetOrg !== 'ukk' && ff.station.toLowerCase().includes('unfallklinikum')
            ? 'Feuerwache 2'
            : ff.station,
      },
      false
    );
    setNotice(`„${ff.name}“ wurde als ${getUserOrgLabel(targetOrg)} zugeordnet.`);
  };

  const handleAddStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveFirefighter || newName.trim().length < 2) return;
    const newId = `ff_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const rd = isRdOrg(newOrg);
    onSaveFirefighter(
      {
        id: newId,
        ownerId: 'shared',
        name: newName.trim(),
        org: newOrg,
        rank:
          newRank.trim() ||
          (rd ? newRdPrimary || 'Notfallsanitäter (NotSan)' : 'Brandmeister'),
        station:
          newStation.trim() ||
          (newOrg === 'ukk' ? 'Unfallklinikum Köln (UKK)' : 'Feuerwache 2'),
        g263ValidUntil: newRdValidUntil || DEFAULT_UKK_TRAINING_VALID_UNTIL,
        lastDrillDate: newLastRdTraining || getDefaultLastRdTrainingDate(),
        status: 'ready',
        defaultScbaType: '300_6L',
        rdPrimaryQualification: rd ? newRdPrimary : '',
        rdQualifications: rd ? newRdQuals : [],
        rdTrainingValidUntil: rd ? newRdValidUntil : DEFAULT_UKK_TRAINING_VALID_UNTIL,
        lastRdTrainingDate: rd ? newLastRdTraining : '',
      },
      true
    );
    setNotice(`„${newName.trim()}“ wurde als ${getUserOrgLabel(newOrg)} angelegt.`);
    setNewName('');
    setShowAddForm(false);
  };

  const openEditStaff = (ff: Firefighter) => {
    setEditingStaff(ff);
    setEName(ff.name);
    setEOrg(normalizeUserOrg(ff.org));
    setERank(ff.rank);
    setEStation(ff.station);
    setEStatus(ff.status || 'ready');
    setERdPrimary(ff.rdPrimaryQualification || '');
    setERdQuals(Array.isArray(ff.rdQualifications) ? ff.rdQualifications : []);
    setERdValidUntil(ff.rdTrainingValidUntil || ff.g263ValidUntil || DEFAULT_UKK_TRAINING_VALID_UNTIL);
    setELastRdTraining(ff.lastRdTrainingDate || ff.lastDrillDate || getDefaultLastRdTrainingDate());
  };

  const handleSaveEditStaff = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff || !onSaveFirefighter || eName.trim().length < 2) return;
    const rd = isRdOrg(eOrg);
    onSaveFirefighter(
      {
        ...editingStaff,
        name: eName.trim(),
        org: eOrg,
        rank: eRank.trim() || (rd ? eRdPrimary || 'NotSan' : 'Feuerwehrmann'),
        station: eStation.trim() || (eOrg === 'ukk' ? 'Unfallklinikum Köln (UKK)' : 'Feuerwache 2'),
        status: eStatus,
        rdPrimaryQualification: rd ? eRdPrimary : editingStaff.rdPrimaryQualification,
        rdQualifications: rd ? eRdQuals : editingStaff.rdQualifications,
        rdTrainingValidUntil: rd ? eRdValidUntil : editingStaff.rdTrainingValidUntil,
        lastRdTrainingDate: rd ? eLastRdTraining : editingStaff.lastRdTrainingDate,
      },
      false
    );
    setNotice(`„${eName.trim()}“ (${getUserOrgLabel(eOrg)}) wurde aktualisiert.`);
    setEditingStaff(null);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-rose-300 dark:border-rose-900/50 bg-white dark:bg-slate-900 p-5 md:p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-rose-600 dark:text-rose-400">
            <HeartPulse className="w-3.5 h-3.5 shrink-0" />
            <span>Unfallklinikum Köln · Rettungsdienstliche Ausbildungen & Personal</span>
          </div>
          <h1 className="font-display text-xl md:text-2xl font-semibold text-slate-900 dark:text-white">
            Personal & RD-Ausbildungen · Unfallklinikum Köln
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
            Eigene Personal- &amp; Qualifikationsübersicht für Mitarbeiter UKK. SG 1–3 BF sowie Administratoren können Zuordnungen (Mitarbeiter BF, Mitarbeiter BF-Rettungsdienst, Mitarbeiter UKK) jederzeit bearbeiten.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canEditOrg && (
            <button
              type="button"
              onClick={() => setShowAssignDrawer((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-sky-500/60 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-xs font-semibold text-sky-800 dark:text-sky-200 transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Mitarbeiter dem UKK zuweisen</span>
            </button>
          )}
          {onSaveFirefighter && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>UKK-Personal anlegen</span>
            </button>
          )}
          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-500/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-xs font-semibold text-amber-800 dark:text-amber-200 transition-colors"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Alle Konten (BF & UKK)</span>
            </button>
          )}
        </div>
      </section>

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

      {/* SG 1–3 & Admin quick-assign BF / BF-RD employees to UKK */}
      {showAssignDrawer && canEditOrg && (
        <section className="rounded-xl border border-sky-300 dark:border-sky-800/60 bg-white dark:bg-slate-900 p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 dark:text-sky-300">
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Mitarbeiter BF / BF-Rettungsdienst direkt dem UKK Köln zuweisen</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                Mit einem Klick wird der Mitarbeiter als Mitarbeiter UKK zugeordnet.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAssignDrawer(false)}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={assignSearch}
              onChange={(e) => setAssignSearch(e.target.value)}
              placeholder="Mitarbeiter BF / BF-RD suchen..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {bfCandidatesUsers.length === 0 && bfCandidatesStaff.length === 0 ? (
            <div className="text-xs text-slate-600 dark:text-slate-400 py-2">
              Keine passenden Mitarbeiter zur Zuweisung gefunden.
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60">
              {bfCandidatesUsers.map((u) => {
                const uOrg = normalizeUserOrg(u.org);
                return (
                <div
                  key={`u-${u.id}`}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 truncate">
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono border mr-2 ${getUserOrgBadgeClasses(
                        uOrg
                      )}`}
                    >
                      Konto · {getUserOrgShortLabel(uOrg)}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-white">{u.rpName}</span>
                    {(u.rank || u.station) && (
                      <span className="text-slate-600 dark:text-slate-400 ml-1.5">
                        · {[u.rank, u.station].filter(Boolean).join(' / ')}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={busyActionId === u.id}
                    onClick={() => void handleQuickReassignRpUser(u, 'ukk')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-500/60 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 disabled:opacity-50 text-[11px] font-semibold text-rose-800 dark:text-rose-100 shrink-0 transition-colors"
                  >
                    <HeartPulse className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                    <span>Zu UKK zuweisen</span>
                  </button>
                </div>
                );
              })}
              {bfCandidatesStaff.map((ff) => {
                const ffOrg = normalizeUserOrg(ff.org);
                return (
                <div
                  key={`f-${ff.id}`}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 truncate">
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono border mr-2 ${getUserOrgBadgeClasses(
                        ffOrg
                      )}`}
                    >
                      Personal · {getUserOrgShortLabel(ffOrg)}
                    </span>
                    <span className="font-medium text-slate-900 dark:text-white">{ff.name}</span>
                    <span className="text-slate-600 dark:text-slate-400 ml-1.5">
                      · {ff.rank} / {ff.station}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickReassignStaff(ff, 'ukk')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-rose-500/60 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-[11px] font-semibold text-rose-800 dark:text-rose-100 shrink-0 transition-colors"
                  >
                    <HeartPulse className="w-3 h-3 text-rose-600 dark:text-rose-400" />
                    <span>Zu UKK zuweisen</span>
                  </button>
                </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Add new UKK staff form with Rettungsdienstliche Ausbildungen */}
      {showAddForm && onSaveFirefighter && (
        <form
          onSubmit={handleAddStaff}
          className="rounded-xl border border-rose-300 dark:border-rose-800/60 bg-white dark:bg-slate-900 p-5 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Zuordnung</label>
              <select
                value={newOrg}
                onChange={(e) => {
                  const next = normalizeUserOrg(e.target.value);
                  setNewOrg(next);
                  if (next !== 'ukk' && newStation.toLowerCase().includes('unfallklinikum')) {
                    setNewStation('Feuerwache 2');
                  } else if (next === 'ukk' && newStation.startsWith('Feuerwache')) {
                    setNewStation(UKK_STATION_PRESETS[0]);
                  }
                  if (next === 'bf' && newRank.includes('NotSan')) setNewRank('Brandmeister');
                  else if (isRdOrg(next) && newRank === 'Brandmeister') {
                    setNewRank('Notfallsanitäter (NotSan)');
                  }
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
              >
                {USER_ORG_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Name</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="z. B. Dr. Anna Weber"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                {isRdOrg(newOrg) ? 'Funktion / Dienstgrad RD' : 'Dienstgrad'}
              </label>
              <input
                type="text"
                required
                maxLength={48}
                value={newRank}
                onChange={(e) => setNewRank(e.target.value)}
                list="ukk-rank-presets"
                placeholder="z. B. NotSan / Notarzt / LNA"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              <datalist id="ukk-rank-presets">
                {UKK_PRIMARY_QUALIFICATIONS.map((q) => (
                  <option key={q} value={q} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">Standort / Einsatzbereich</label>
              <input
                type="text"
                required
                maxLength={64}
                value={newStation}
                onChange={(e) => setNewStation(e.target.value)}
                list="ukk-station-presets"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
              <datalist id="ukk-station-presets">
                {UKK_STATION_PRESETS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
          </div>

          {isRdOrg(newOrg) && (
            <UkkQualificationsEditor
              primaryQualification={newRdPrimary}
              onChangePrimaryQualification={(val) => {
                setNewRdPrimary(val);
                if (val) setNewRank(val);
              }}
              qualifications={newRdQuals}
              onChangeQualifications={setNewRdQuals}
              rdTrainingValidUntil={newRdValidUntil}
              onChangeRdTrainingValidUntil={setNewRdValidUntil}
              lastRdTrainingDate={newLastRdTraining}
              onChangeLastRdTrainingDate={setNewLastRdTraining}
            />
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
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

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            <span>UKK-Personal gesamt</span>
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {ukkUsers.length + ukkStaff.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Aktuell eingestempelt (UKK)</span>
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {activeCount}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            <span>Hinterlegte RD-Zusatzausbildungen</span>
          </div>
          <div className="mt-1 font-mono tabular-nums text-2xl font-semibold text-rose-800 dark:text-rose-300">
            {totalCertCount}
          </div>
        </div>
      </div>

      {/* Registrierte UKK-Konten */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterStatus('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filterStatus === 'all'
                  ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-800 dark:text-rose-100 border border-rose-300 dark:border-rose-700/60'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Registrierte UKK-Konten ({ukkUsers.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('active')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filterStatus === 'active'
                  ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-100 border border-emerald-300 dark:border-emerald-700/60'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              Im Dienst ({activeCount})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, RD-Ausbildung oder Standort..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </div>

        {filteredUsers.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {ukkUsers.length === 0
                ? 'Noch kein registriertes UKK-Konto zugeordnet'
                : 'Keine passenden UKK-Mitarbeiter gefunden'}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              {ukkUsers.length === 0
                ? 'Über „Mitarbeiter dem UKK zuweisen“ oben können Administratoren bestehende Mitarbeiter direkt dem Unfallklinikum Köln zuordnen.'
                : 'Passe den Suchbegriff oder Filter an.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/60 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">RD-Grundausbildung / Rang</th>
                  <th className="px-4 py-3 font-medium">Rettungsdienstliche Ausbildungen</th>
                  <th className="px-4 py-3 font-medium">Fortbildung bis</th>
                  <th className="px-4 py-3 font-medium">Standort</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  {canEditOrg && <th className="px-4 py-3 font-medium text-right">Aktionen</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === rpUser?.id;
                  const quals = u.rdQualifications || [];
                  return (
                    <tr key={u.id} className="hover:bg-slate-200/30 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        <div>{u.rpName}</div>
                        {isAdminOrHigher(u.role) && (
                          <span
                            className={`text-[10px] font-mono ${
                              u.role === 'superadmin' ? 'text-violet-800 dark:text-violet-300' : 'text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {getUserRoleLabel(u.role)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-800 dark:text-slate-200">
                        <div>{u.rdPrimaryQualification || u.rank || '—'}</div>
                        {u.rdPrimaryQualification && u.rank && u.rdPrimaryQualification !== u.rank && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-400">{u.rank}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {quals.length === 0 ? (
                          <span className="text-slate-500 italic">Noch keine hinterlegt</span>
                        ) : (
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {quals.map((q) => (
                              <span
                                key={q}
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-[10px] font-medium text-rose-800 dark:text-rose-200"
                              >
                                {q}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {u.rdTrainingValidUntil || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                        {u.station || 'Unfallklinikum Köln (UKK)'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            u.clockedIn ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              u.clockedIn ? 'bg-emerald-400' : 'bg-slate-600'
                            }`}
                          />
                          <span>{u.clockedIn ? 'Eingestempelt' : 'Bereit'}</span>
                        </span>
                      </td>
                      {canEditOrg && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <select
                              aria-label={`Zuordnung für ${u.rpName} ändern`}
                              value={normalizeUserOrg(u.org)}
                              disabled={busyActionId === u.id}
                              onChange={(e) => {
                                const parsed = parseStrictUserOrg(e.target.value);
                                if (parsed) void handleQuickReassignRpUser(u, parsed);
                              }}
                              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 disabled:opacity-50 text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-rose-500"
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
                                disabled={busyActionId === u.id}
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
                                    disabled={busyActionId === u.id}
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
        )}
      </section>

      {/* Manuell angelegtes UKK-Personal (mit rettungsdienstlichen Ausbildungen) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>UKK-Personalstamm & RD-Qualifikationen ({filteredStaff.length})</span>
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Rettungsdienstliches Personal des Unfallklinikums Köln mit Grund- & Zusatzausbildungen sowie Jahresfortbildung.
            </p>
          </div>
        </div>

        {filteredStaff.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-600 dark:text-slate-400">
            Noch kein UKK-Personalstamm angelegt. Klicke oben auf „UKK-Personal anlegen“, um Einsatzkräfte mit rettungsdienstlichen Ausbildungen zu erfassen.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/60 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">RD-Grundausbildung / Rang</th>
                  <th className="px-4 py-3 font-medium">Zusatz- & Fachausbildungen</th>
                  <th className="px-4 py-3 font-medium">Fortbildung bis</th>
                  <th className="px-4 py-3 font-medium">Letzte Fortb.</th>
                  <th className="px-4 py-3 font-medium">Standort</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  {canEditOrg && <th className="px-4 py-3 font-medium text-right">Aktionen</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredStaff.map((ff) => {
                  const quals = ff.rdQualifications || [];
                  return (
                    <tr key={ff.id} className="hover:bg-slate-200/30 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">{ff.name}</td>
                      <td className="px-4 py-3 text-slate-800 dark:text-slate-200">
                        {ff.rdPrimaryQualification || ff.rank}
                      </td>
                      <td className="px-4 py-3">
                        {quals.length === 0 ? (
                          <span className="text-slate-500 italic">—</span>
                        ) : (
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {quals.map((q) => (
                              <span
                                key={q}
                                className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-500/30 text-[10px] font-medium text-rose-800 dark:text-rose-200"
                              >
                                {q}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {ff.rdTrainingValidUntil || ff.g263ValidUntil || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {ff.lastRdTrainingDate || ff.lastDrillDate || '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{ff.station}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={
                            ff.status === 'ready'
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : ff.status === 'locked'
                              ? 'text-red-600 dark:text-red-400 font-medium'
                              : 'text-amber-600 dark:text-amber-400 font-medium'
                          }
                        >
                          {UKK_STATUS_TEXT[ff.status] || 'Einsatzbereit'}
                        </span>
                      </td>
                      {canEditOrg && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {onSaveFirefighter && (
                              <select
                                aria-label={`Zuordnung für ${ff.name} ändern`}
                                value={normalizeUserOrg(ff.org)}
                                onChange={(e) => {
                                  const parsed = parseStrictUserOrg(e.target.value);
                                  if (parsed) handleQuickReassignStaff(ff, parsed);
                                }}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-rose-500"
                              >
                                {USER_ORG_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            )}
                            {onSaveFirefighter && (
                              <button
                                type="button"
                                onClick={() => openEditStaff(ff)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-[11px] font-medium text-sky-800 dark:text-sky-200 transition-colors"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Bearbeiten</span>
                              </button>
                            )}
                            {isAdmin && onDeleteFirefighter &&
                              (confirmDeleteStaffId === ff.id ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteFirefighter(ff.id);
                                      setConfirmDeleteStaffId(null);
                                      setNotice(`„${ff.name}“ wurde entfernt.`);
                                    }}
                                    className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-[11px] font-semibold text-white"
                                  >
                                    Löschen?
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteStaffId(null)}
                                    className="px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300"
                                  >
                                    Nein
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteStaffId(ff.id)}
                                  title="Entfernen"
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
        )}
      </section>

      {/* Edit Manual UKK Staff Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-rose-600 dark:text-rose-400">
                  UKK-Personal vollständig bearbeiten
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  {editingStaff.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditStaff} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Zuordnung
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Standort / Bereich
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={64}
                    value={eStation}
                    onChange={(e) => setEStation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Status</label>
                  <select
                    value={eStatus}
                    onChange={(e) => setEStatus(e.target.value as FirefighterStatus)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="ready">Einsatzbereit</option>
                    <option value="training">In Fortbildung</option>
                    <option value="locked">Fortbildung fällig</option>
                  </select>
                </div>
              </div>

              {isRdOrg(eOrg) && (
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
                  {isAdmin && onDeleteFirefighter && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteFirefighter(editingStaff.id);
                        setNotice(`„${editingStaff.name}“ wurde entfernt.`);
                        setEditingStaff(null);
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
                    onClick={() => setEditingStaff(null)}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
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
          currentUserRole={rpUser?.role}
          user={editingRpUser}
          onClose={() => setEditingRpUser(null)}
          onSaved={(updated) => {
            setEditingRpUser(null);
            setNotice(
              `„${updated.rpName}“ (${getUserOrgLabel(updated.org)}) wurde gespeichert.`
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
