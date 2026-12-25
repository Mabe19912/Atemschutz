import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  HeartPulse,
  Pencil,
  Save,
  Shield,
  Trash2,
  Truck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_UKK_TRAINING_VALID_UNTIL,
  getDefaultLastRdTrainingDate,
} from '../data/ukkQualifications';
import type { Firefighter, FirefighterStatus, ScbaType } from '../types/asu';
import { SCBA_SPECS } from '../utils/scbaPhysics';
import { EditRpUserModal, type EditableRpUser } from './EditRpUserModal';
import {
  USER_ORG_OPTIONS,
  getAssignableRoleOptions,
  getSgMembershipLabel,
  getUserOrgBadgeClasses,
  getUserOrgLabel,
  getUserOrgShortLabel,
  hasApplicantReviewAccess,
  isAdminOrHigher,
  isBfPortalOrg,
  isRdOrg,
  normalizeUserOrg,
  normalizeUserRole,
  parseStrictUserOrg,
  type SgMembership,
  type UserRole,
} from '../types/sg1AndExams';
import type { DutyUser, RpUser, UserOrg } from './RpLoginModal';
import { UkkQualificationsEditor } from './UkkQualificationsEditor';
import type { VehicleRecord, VehicleStatus } from './VehiclesView';

interface CreateEntitiesViewProps {
  mode: 'user' | 'vehicle' | 'personnel';
  rpToken: string | null;
  rpUser: RpUser | null;
  registeredUsers: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  firefighters?: Firefighter[];
  vehicles: VehicleRecord[];
  onUserCreated: () => void;
  onSaveFirefighter?: (ff: Firefighter, isNew: boolean) => Promise<void> | void;
  onDeleteFirefighter?: (id: string) => void;
  onAddVehicle: (payload: {
    callsign: string;
    vehicleType: string;
    station: string;
    crewSize: string;
    status: VehicleStatus;
  }) => Promise<string | null>;
  onNavigateToVehicles: () => void;
  onNavigateToPersonnel?: () => void;
  onNavigateToAdmin?: () => void;
}

const VEHICLE_TYPES = [
  'HLF',
  'TLF 3000',
  'ELW 1',
  'ELW 2',
  'DLK 23/12',
  'RW',
  'GW-A',
  'LF',
  'KdoW',
  'RTW',
  'NEF',
  'KTW',
  'NAW',
  'RTH',
  'GW-San',
  'ELW-RD',
  'LNA / OrgL',
  'AB-MANV',
  'Sonstiges',
];

export const CreateEntitiesView: React.FC<CreateEntitiesViewProps> = ({
  mode,
  rpToken,
  rpUser,
  registeredUsers,
  firefighters = [],
  vehicles,
  onUserCreated,
  onSaveFirefighter,
  onDeleteFirefighter,
  onAddVehicle,
  onNavigateToVehicles,
  onNavigateToPersonnel,
  onNavigateToAdmin,
}) => {
  const isAdmin = isAdminOrHigher(rpUser?.role) && Boolean(rpToken);
  const canEditOrg =
    hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships) && Boolean(rpToken);

  // User form state
  const [uName, setUName] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uOrg, setUOrg] = useState<UserOrg>('bf');
  const [uRank, setURank] = useState('Brandmeister');
  const [uStation, setUStation] = useState('Feuerwache 2');
  const [uRole, setURole] = useState<UserRole>('user');
  const [uRdPrimary, setURdPrimary] = useState('Notfallsanitäter (NotSan)');
  const [uRdQuals, setURdQuals] = useState<string[]>(['PHTLS / ITLS', 'ACLS / ALS']);
  const [uRdValidUntil, setURdValidUntil] = useState(DEFAULT_UKK_TRAINING_VALID_UNTIL);
  const [uLastRdTraining, setULastRdTraining] = useState(getDefaultLastRdTrainingDate());
  const [uBusy, setUBusy] = useState(false);
  const [uError, setUError] = useState<string | null>(null);
  const [uSuccess, setUSuccess] = useState<string | null>(null);

  // Personnel (BF / BF-RD / UKK) form state
  const [pOrg, setPOrg] = useState<UserOrg>(normalizeUserOrg(rpUser?.org));
  const [pName, setPName] = useState('');
  const [pRank, setPRank] = useState(
    isRdOrg(rpUser?.org) ? 'Notfallsanitäter (NotSan)' : 'Brandmeister'
  );
  const [pStation, setPStation] = useState(
    rpUser?.org === 'ukk' ? 'Unfallklinikum Köln (UKK)' : 'Feuerwache 2'
  );
  const [pSachgebiet, setPSachgebiet] = useState<'' | SgMembership>('');
  const [pG263, setPG263] = useState('2027-12-31');
  const [pLastDrill, setPLastDrill] = useState('2026-10-01');
  const [pScbaType, setPScbaType] = useState<ScbaType>('300_6L');
  const [pRdPrimary, setPRdPrimary] = useState('Notfallsanitäter (NotSan)');
  const [pRdQuals, setPRdQuals] = useState<string[]>(['PHTLS / ITLS', 'ACLS / ALS']);
  const [pRdValidUntil, setPRdValidUntil] = useState(DEFAULT_UKK_TRAINING_VALID_UNTIL);
  const [pLastRdTraining, setPLastRdTraining] = useState(getDefaultLastRdTrainingDate());
  const [pBusy, setPBusy] = useState(false);
  const [pError, setPError] = useState<string | null>(null);
  const [pSuccess, setPSuccess] = useState<string | null>(null);

  // Edit modals & quick actions for existing employees
  const [editingRpUser, setEditingRpUser] = useState<EditableRpUser | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [confirmDeleteFfId, setConfirmDeleteFfId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [editingFf, setEditingFf] = useState<Firefighter | null>(null);
  const [eFfName, setEFfName] = useState('');
  const [eFfOrg, setEFfOrg] = useState<UserOrg>('bf');
  const [eFfRank, setEFfRank] = useState('');
  const [eFfStation, setEFfStation] = useState('');
  const [eFfSachgebiet, setEFfSachgebiet] = useState<'' | SgMembership>('');
  const [eFfG263, setEFfG263] = useState('2027-12-31');
  const [eFfLastDrill, setEFfLastDrill] = useState('2026-10-01');
  const [eFfScba, setEFfScba] = useState<ScbaType>('300_6L');
  const [eFfStatus, setEFfStatus] = useState<FirefighterStatus>('ready');
  const [eFfRdPrimary, setEFfRdPrimary] = useState('');
  const [eFfRdQuals, setEFfRdQuals] = useState<string[]>([]);
  const [eFfRdValidUntil, setEFfRdValidUntil] = useState(DEFAULT_UKK_TRAINING_VALID_UNTIL);
  const [eFfLastRdTraining, setEFfLastRdTraining] = useState(getDefaultLastRdTrainingDate());

  // Vehicle form state
  const [vCallsign, setVCallsign] = useState('');
  const [vType, setVType] = useState('HLF');
  const [vStation, setVStation] = useState('Feuerwache 2');
  const [vCrewSize, setVCrewSize] = useState('1/5');
  const [vStatus, setVStatus] = useState<VehicleStatus>('einsatzbereit');
  const [vBusy, setVBusy] = useState(false);
  const [vError, setVError] = useState<string | null>(null);
  const [vSuccess, setVSuccess] = useState<string | null>(null);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !rpToken) return;
    setUError(null);
    setUSuccess(null);
    if (!uName.trim() || uPassword.length < 6) {
      setUError('Bitte einen RP-Namen und ein Passwort mit mindestens 6 Zeichen eingeben.');
      return;
    }
    setUBusy(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          rpName: uName.trim(),
          password: uPassword,
          org: uOrg,
          rank: uRank.trim(),
          station: uStation.trim(),
          role: uRole,
          ...(isRdOrg(uOrg)
            ? {
                rdPrimaryQualification: uRdPrimary,
                rdQualifications: uRdQuals,
                rdTrainingValidUntil: uRdValidUntil,
                lastRdTrainingDate: uLastRdTraining,
              }
            : {}),
        }),
      });
      const rawText = await res.text();
      let data: { user?: { rpName: string }; error?: string } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as { user?: { rpName: string }; error?: string };
        } catch {
          data = {};
        }
      }
      if (!res.ok) {
        setUError(
          data.error ||
            (res.status >= 500
              ? 'Server kurzzeitig nicht bereit – bitte kurz warten und erneut versuchen.'
              : 'Benutzer konnte nicht angelegt werden.')
        );
        return;
      }
      const createdName = data.user?.rpName || uName.trim();
      setUName('');
      setUPassword('');
      setURole('user');
      setUSuccess(
        `Benutzer „${createdName}“ wurde angelegt und steht sofort für Einsätze, Tafel & Benutzerverwaltung bereit.`
      );
      onUserCreated();
    } catch {
      setUError('Netzwerkfehler beim Anlegen des Benutzers.');
    } finally {
      setUBusy(false);
    }
  };

  const handleCreateVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setVError(null);
    setVSuccess(null);
    if (!vCallsign.trim()) {
      setVError('Bitte einen Funkrufnamen eingeben (z. B. Florian Köln 2 HLF 3).');
      return;
    }
    setVBusy(true);
    try {
      const err = await onAddVehicle({
        callsign: vCallsign.trim(),
        vehicleType: vType,
        station: vStation.trim() || 'Feuerwache 2',
        crewSize: vCrewSize.trim() || '1/5',
        status: vStatus,
      });
      if (err) {
        setVError(err);
      } else {
        const createdCallsign = vCallsign.trim();
        setVCallsign('');
        setVSuccess(
          `Fahrzeug „${createdCallsign}“ wurde angelegt und erscheint sofort im Dropdown der DRAGER REGIS 300 Tafel.`
        );
      }
    } finally {
      setVBusy(false);
    }
  };

  const handleCreatePersonnel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveFirefighter) return;
    setPError(null);
    setPSuccess(null);
    const trimmed = pName.trim();
    if (trimmed.length < 2) {
      setPError('Bitte einen Namen für die Einsatzkraft eingeben.');
      return;
    }
    setPBusy(true);
    try {
      const newId = `ff_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const rd = isRdOrg(pOrg);
      await onSaveFirefighter(
        {
          id: newId,
          ownerId: firefighters[0]?.ownerId || 'shared',
          name: trimmed,
          org: pOrg,
          sachgebiet: isBfPortalOrg(pOrg) ? pSachgebiet : '',
          rank: pRank.trim() || (rd ? pRdPrimary || 'NotSan' : 'Feuerwehrmann'),
          station: pStation.trim() || (pOrg === 'ukk' ? 'Unfallklinikum Köln (UKK)' : 'Feuerwache 2'),
          g263ValidUntil: rd ? pRdValidUntil : pG263 || '2027-12-31',
          lastDrillDate: rd ? pLastRdTraining : pLastDrill || '2026-10-01',
          status: 'ready',
          defaultScbaType: pScbaType,
          rdPrimaryQualification: rd ? pRdPrimary : '',
          rdQualifications: rd ? pRdQuals : [],
          rdTrainingValidUntil: rd ? pRdValidUntil : DEFAULT_UKK_TRAINING_VALID_UNTIL,
          lastRdTrainingDate: rd ? pLastRdTraining : '',
        },
        true
      );
      setPName('');
      setPSachgebiet('');
      setPSuccess(
        `Mitarbeiter „${trimmed}“ (${getUserOrgLabel(pOrg)}) wurde angelegt und steht sofort im Personalstamm bereit.`
      );
    } catch {
      setPError('Personal konnte nicht gespeichert werden. Bitte erneut versuchen.');
    } finally {
      setPBusy(false);
    }
  };

  const handleQuickReassignRpUser = async (
    target: DutyUser & { role?: string },
    targetOrg: UserOrg
  ) => {
    if (!canEditOrg || !rpToken || normalizeUserOrg(target.org) === targetOrg) return;
    setUError(null);
    setUSuccess(null);
    setBusyUserId(target.id);
    try {
      const res = await fetch(`/api/sg2/accounts/${encodeURIComponent(target.id)}/org`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ org: targetOrg }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setUError(data.error || 'Zuordnung konnte nicht geändert werden.');
        return;
      }
      setUSuccess(`„${target.rpName}“ wurde als ${getUserOrgLabel(targetOrg)} zugeordnet.`);
      onUserCreated();
    } catch {
      setUError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteRpUser = async (target: DutyUser) => {
    if (!isAdmin || !rpToken || target.id === rpUser?.id) return;
    setUError(null);
    setUSuccess(null);
    setBusyUserId(target.id);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setUError(data.error || 'Benutzer konnte nicht gelöscht werden.');
        return;
      }
      setConfirmDeleteUserId(null);
      setUSuccess(`Mitarbeiter „${target.rpName}“ wurde gelöscht / deaktiviert.`);
      onUserCreated();
    } catch {
      setUError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setBusyUserId(null);
    }
  };

  const openEditFf = (ff: Firefighter) => {
    setEditingFf(ff);
    setEFfName(ff.name);
    setEFfOrg(normalizeUserOrg(ff.org));
    setEFfRank(ff.rank || '');
    setEFfStation(ff.station || '');
    setEFfSachgebiet(ff.sachgebiet || '');
    setEFfG263(ff.g263ValidUntil || '2027-12-31');
    setEFfLastDrill(ff.lastDrillDate || '2026-10-01');
    setEFfScba(ff.defaultScbaType || '300_6L');
    setEFfStatus(ff.status || 'ready');
    setEFfRdPrimary(ff.rdPrimaryQualification || '');
    setEFfRdQuals(Array.isArray(ff.rdQualifications) ? ff.rdQualifications : []);
    setEFfRdValidUntil(ff.rdTrainingValidUntil || DEFAULT_UKK_TRAINING_VALID_UNTIL);
    setEFfLastRdTraining(ff.lastRdTrainingDate || getDefaultLastRdTrainingDate());
  };

  const handleSaveEditFf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFf || !onSaveFirefighter || eFfName.trim().length < 2) return;
    const rd = isRdOrg(eFfOrg);
    await onSaveFirefighter(
      {
        ...editingFf,
        name: eFfName.trim(),
        org: eFfOrg,
        sachgebiet: isBfPortalOrg(eFfOrg) ? eFfSachgebiet : '',
        rank: eFfRank.trim() || (rd ? eFfRdPrimary || 'NotSan' : 'Feuerwehrmann'),
        station:
          eFfStation.trim() ||
          (eFfOrg === 'ukk' ? 'Unfallklinikum Köln (UKK)' : 'Feuerwache 2'),
        g263ValidUntil: eFfG263 || editingFf.g263ValidUntil,
        lastDrillDate: eFfLastDrill || editingFf.lastDrillDate,
        defaultScbaType: eFfScba,
        status: eFfStatus,
        rdPrimaryQualification: rd ? eFfRdPrimary : editingFf.rdPrimaryQualification,
        rdQualifications: rd ? eFfRdQuals : editingFf.rdQualifications,
        rdTrainingValidUntil: rd ? eFfRdValidUntil : editingFf.rdTrainingValidUntil,
        lastRdTrainingDate: rd ? eFfLastRdTraining : editingFf.lastRdTrainingDate,
      },
      false
    );
    setPSuccess(
      `Mitarbeiter „${eFfName.trim()}“ (${getUserOrgLabel(eFfOrg)}) wurde aktualisiert.`
    );
    setEditingFf(null);
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
          {mode === 'user'
            ? 'Benutzer anlegen'
            : mode === 'personnel'
            ? 'Personal anlegen'
            : 'Kfz anlegen'}
        </h1>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
          {mode === 'user'
            ? 'Nur für Administratoren · Neue RP-Benutzer stehen sofort in Einsätzen, Dienstzeiten, Tafel und Benutzerverwaltung bereit.'
            : mode === 'personnel'
            ? 'Neue Einsatzkräfte (AGT) anlegen · Erscheinen sofort im Personalstamm, bei G26.3 und auf der DRAGER REGIS 300 Tafel.'
            : 'Neues Einsatzfahrzeug anlegen · Erscheint sofort in den Startseiten-Reitern und im Dropdown der DRAGER REGIS 300 Tafel.'}
        </p>
      </div>

      <div>
        {/* Card: Benutzer anlegen (nur Admin) */}
        {mode === 'user' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <UserPlus className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Neuen Benutzer anlegen
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Neue Benutzer sind direkt in allen Einsätzen, der Tafel und der Benutzerverwaltung verfügbar.
                </p>
              </div>
            </div>
            {isAdmin && onNavigateToAdmin && (
              <button
                type="button"
                onClick={onNavigateToAdmin}
                className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 hover:text-amber-300 shrink-0"
              >
                <span>Alle ({registeredUsers.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!isAdmin ? (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-4 space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <div className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
                <Shield className="w-4 h-4 shrink-0" />
                <span>Administratorrechte erforderlich</span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Das direkte Anlegen von RP-Konten auf dieser Seite ist Administratoren vorbehalten. Neue Einsatzkräfte können sich jederzeit selbst über den Login-Dialog registrieren und stehen sofort danach in allen Einsätzen bereit.
              </p>
            </div>
          ) : (
            <form onSubmit={(e) => void handleCreateUser(e)} className="space-y-3.5">
              {uError && (
                <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                  {uError}
                </div>
              )}
              {uSuccess && (
                <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{uSuccess}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  RP-Name (Vor- und Nachname)
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={uName}
                  onChange={(e) => setUName(e.target.value)}
                  placeholder="z. B. Max Mustermann"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Startpasswort (mind. 6 Zeichen)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  maxLength={100}
                  value={uPassword}
                  onChange={(e) => setUPassword(e.target.value)}
                  placeholder="Mindestens 6 Zeichen"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Zuordnung <span className="text-red-600 dark:text-red-400">*</span>
                  </label>
                  <select
                    value={uOrg}
                    onChange={(e) => {
                      const nextOrg = normalizeUserOrg(e.target.value);
                      setUOrg(nextOrg);
                      if (nextOrg === 'ukk' && uStation === 'Feuerwache 2') {
                        setUStation('Unfallklinikum Köln');
                      } else if (nextOrg !== 'ukk' && uStation === 'Unfallklinikum Köln') {
                        setUStation('Feuerwache 2');
                      }
                      if (isRdOrg(nextOrg) && uRank === 'Brandmeister') {
                        setURank('NotSan');
                      } else if (nextOrg === 'bf' && uRank === 'NotSan') {
                        setURank('Brandmeister');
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
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Rolle
                  </label>
                  <select
                    value={uRole}
                    onChange={(e) => setURole(normalizeUserRole(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    {getAssignableRoleOptions(rpUser?.role).map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Dienstgrad
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={uRank}
                    onChange={(e) => setURank(e.target.value)}
                    placeholder={isRdOrg(uOrg) ? 'z. B. NotSan / Notarzt' : 'z. B. BM / HBM'}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {uOrg === 'ukk' ? 'Standort / Wache' : 'Wache'}
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={uStation}
                    onChange={(e) => setUStation(e.target.value)}
                    placeholder={uOrg === 'ukk' ? 'Unfallklinikum Köln' : 'Feuerwache 2'}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              {isRdOrg(uOrg) && (
                <UkkQualificationsEditor
                  primaryQualification={uRdPrimary}
                  onChangePrimaryQualification={(val) => {
                    setURdPrimary(val);
                    if (val) setURank(val);
                  }}
                  qualifications={uRdQuals}
                  onChangeQualifications={setURdQuals}
                  rdTrainingValidUntil={uRdValidUntil}
                  onChangeRdTrainingValidUntil={setURdValidUntil}
                  lastRdTrainingDate={uLastRdTraining}
                  onChangeLastRdTrainingDate={setULastRdTraining}
                />
              )}

              <button
                type="submit"
                disabled={uBusy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-semibold text-slate-950 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>{uBusy ? 'Wird angelegt...' : 'Benutzer jetzt anlegen'}</span>
              </button>
            </form>
          )}

          {/* Compact overview of existing registered users */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-3.5 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Aktive RP-Benutzer ({registeredUsers.length})
            </div>
            {registeredUsers.length === 0 ? (
              <div className="text-xs text-slate-500">Noch keine RP-Benutzer geladen.</div>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60">
                {registeredUsers.map((u) => {
                  const uOrgVal = normalizeUserOrg(u.org);
                  return (
                    <div
                      key={u.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex items-center gap-2 truncate">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0 border ${getUserOrgBadgeClasses(
                            uOrgVal
                          )}`}
                        >
                          {getUserOrgShortLabel(uOrgVal)}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100 truncate">{u.rpName}</span>
                        {(u.rank || u.station) && (
                          <span className="text-slate-600 dark:text-slate-400 truncate">
                            · {[u.rank, u.station].filter(Boolean).join(' / ')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-[10px] font-mono ${
                            u.clockedIn ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {u.clockedIn ? 'Im Dienst' : 'Bereit'}
                        </span>
                        {canEditOrg && (
                          <select
                            aria-label={`Zuordnung für ${u.rpName} ändern`}
                            value={uOrgVal}
                            disabled={busyUserId === u.id}
                            onChange={(e) => {
                              const parsed = parseStrictUserOrg(e.target.value);
                              if (parsed) void handleQuickReassignRpUser(u, parsed);
                            }}
                            className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[10px] text-slate-800 dark:text-slate-200 disabled:opacity-50"
                          >
                            {USER_ORG_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        )}
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingRpUser(u)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-[10px] font-medium text-sky-800 dark:text-sky-200 transition-colors"
                            >
                              <Pencil className="w-2.5 h-2.5" />
                              <span>Bearbeiten</span>
                            </button>
                            {u.id !== rpUser?.id &&
                              (confirmDeleteUserId === u.id ? (
                                <button
                                  type="button"
                                  disabled={busyUserId === u.id}
                                  onClick={() => void handleDeleteRpUser(u)}
                                  className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-[10px] font-semibold text-white"
                                >
                                  Löschen?
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteUserId(u.id)}
                                  title="Löschen"
                                  className="p-1 rounded border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-800 dark:text-red-300"
                                >
                                  <Trash2 className="w-2.5 h-2.5" />
                                </button>
                              ))}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
        )}

        {/* Card: Fahrzeug anlegen */}
        {mode === 'vehicle' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <Truck className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Neues Fahrzeug anlegen
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Angelegte Fahrzeuge erscheinen unmittelbar im Dropdown der ASÜ-Tafel.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onNavigateToVehicles}
              className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 hover:text-amber-300 shrink-0"
            >
              <span>Fuhrpark ({vehicles.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={(e) => void handleCreateVehicle(e)} className="space-y-3.5">
            {vError && (
              <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                {vError}
              </div>
            )}
            {vSuccess && (
              <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{vSuccess}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Funkrufname / Fahrzeugname
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={vCallsign}
                onChange={(e) => setVCallsign(e.target.value)}
                placeholder="z. B. Florian Köln 2 HLF 3"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Fahrzeugtyp
                </label>
                <select
                  value={vType}
                  onChange={(e) => setVType(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {VEHICLE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Wache / Standort
                </label>
                <input
                  type="text"
                  maxLength={48}
                  value={vStation}
                  onChange={(e) => setVStation(e.target.value)}
                  placeholder="Feuerwache 2"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Besatzung
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={vCrewSize}
                  onChange={(e) => setVCrewSize(e.target.value)}
                  placeholder="z. B. 1/5"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Status
                </label>
                <select
                  value={vStatus}
                  onChange={(e) => setVStatus(e.target.value as VehicleStatus)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="einsatzbereit">Einsatzbereit (Status 2)</option>
                  <option value="im_einsatz">Im Einsatz (Status 4)</option>
                  <option value="ausser_dienst">Außer Dienst (Status 6)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={vBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-semibold text-slate-950 transition-colors"
            >
              <Truck className="w-4 h-4" />
              <span>{vBusy ? 'Wird angelegt...' : 'Fahrzeug jetzt anlegen'}</span>
            </button>
          </form>

          {/* Compact overview of current fleet */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-3.5 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Aktueller Fuhrpark ({vehicles.length})
            </div>
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60">
              {vehicles.map((v) => (
                <div
                  key={v.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{v.callsign}</span>
                    <span className="text-slate-600 dark:text-slate-400 ml-1.5">· {v.vehicleType}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-600 dark:text-slate-400 shrink-0">
                    {v.station}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
        )}

        {/* Card: Personal anlegen */}
        {mode === 'personnel' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <Users className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Neues Personal anlegen (BF / BF-Rettungsdienst / UKK)
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Wähle zwischen Mitarbeiter BF (Dual), Mitarbeiter BF-Rettungsdienst und Mitarbeiter UKK · Bestehendes Personal kannst du direkt unten bearbeiten.
                </p>
              </div>
            </div>
            {onNavigateToPersonnel && (
              <button
                type="button"
                onClick={onNavigateToPersonnel}
                className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 hover:text-amber-300 shrink-0"
              >
                <span>Personalstamm ({firefighters.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <form onSubmit={(e) => void handleCreatePersonnel(e)} className="space-y-3.5">
            {pError && (
              <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                {pError}
              </div>
            )}
            {pSuccess && (
              <div className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>{pSuccess}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Zuordnung <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setPOrg('bf');
                    if (pStation.toLowerCase().includes('unfallklinikum')) setPStation('Feuerwache 2');
                    if (pRank === 'NotSan' || pRank.includes('NotSan')) setPRank('Brandmeister');
                  }}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    pOrg === 'bf'
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-100 ring-1 ring-amber-500/60'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-600'
                  }`}
                >
                  <Building2
                    className={`w-4 h-4 shrink-0 ${
                      pOrg === 'bf' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">Mitarbeiter BF</div>
                    <div className="text-[10px] text-slate-600 dark:text-slate-400">Dual: FW &amp; RD (AGT)</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPOrg('bf_rd');
                    if (pStation.toLowerCase().includes('unfallklinikum')) setPStation('Feuerwache 2');
                    if (pRank === 'Brandmeister') setPRank('Notfallsanitäter (NotSan)');
                  }}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    pOrg === 'bf_rd'
                      ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-100 ring-1 ring-sky-500/60'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-600'
                  }`}
                >
                  <HeartPulse
                    className={`w-4 h-4 shrink-0 ${
                      pOrg === 'bf_rd' ? 'text-sky-600 dark:text-sky-400' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">Mitarbeiter BF-Rettungsdienst</div>
                    <div className="text-[10px] text-slate-600 dark:text-slate-400">BF · Nur Rettungsdienst</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPOrg('ukk');
                    if (pStation === 'Feuerwache 2') setPStation('Unfallklinikum Köln (UKK)');
                    if (pRank === 'Brandmeister') setPRank('Notfallsanitäter (NotSan)');
                  }}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    pOrg === 'ukk'
                      ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-100 ring-1 ring-rose-500/60'
                      : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-600'
                  }`}
                >
                  <HeartPulse
                    className={`w-4 h-4 shrink-0 ${
                      pOrg === 'ukk' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">Mitarbeiter UKK</div>
                    <div className="text-[10px] text-slate-600 dark:text-slate-400">Unfallklinikum Köln</div>
                  </div>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Name (Vor- und Nachname)
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="z. B. Max Mustermann"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {isRdOrg(pOrg) ? 'Qualifikation / Dienstgrad' : 'Dienstgrad'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={48}
                  value={pRank}
                  onChange={(e) => setPRank(e.target.value)}
                  placeholder={isRdOrg(pOrg) ? 'z. B. NotSan / Notarzt / LNA' : 'z. B. Brandmeister'}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {pOrg === 'ukk' ? 'Standort / Wache' : 'Wache / Standort'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={pStation}
                  onChange={(e) => setPStation(e.target.value)}
                  placeholder={pOrg === 'ukk' ? 'Unfallklinikum Köln' : 'Feuerwache 2'}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            {isBfPortalOrg(pOrg) && (
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Sachgebiet-Zuordnung (optional · erteilt automatisch SG-Berechtigungen in Echtzeit)
                </label>
                <select
                  value={pSachgebiet}
                  onChange={(e) => setPSachgebiet(e.target.value as '' | SgMembership)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="">Kein Sachgebiet (Standard)</option>
                  <option value="sg1">SG 1 BF – Ausbildung &amp; Feuerwehrschule</option>
                  <option value="sg2">SG 2 BF – Personal, Urkunden &amp; Zulassungen</option>
                  <option value="sg3">SG 3 BF – Rettungsdienst &amp; Technik</option>
                </select>
              </div>
            )}

            {pOrg === 'bf' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      G26.3 gültig bis
                    </label>
                    <input
                      type="date"
                      required
                      value={pG263}
                      onChange={(e) => setPG263(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Letzte Belastungsübung
                    </label>
                    <input
                      type="date"
                      value={pLastDrill}
                      onChange={(e) => setPLastDrill(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Standard-Gerät
                    </label>
                    <select
                      value={pScbaType}
                      onChange={(e) => setPScbaType(e.target.value as ScbaType)}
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
              </div>
            ) : (
              <UkkQualificationsEditor
                primaryQualification={pRdPrimary}
                onChangePrimaryQualification={(val) => {
                  setPRdPrimary(val);
                  if (val) setPRank(val);
                }}
                qualifications={pRdQuals}
                onChangeQualifications={setPRdQuals}
                rdTrainingValidUntil={pRdValidUntil}
                onChangeRdTrainingValidUntil={setPRdValidUntil}
                lastRdTrainingDate={pLastRdTraining}
                onChangeLastRdTrainingDate={setPLastRdTraining}
              />
            )}

            <button
              type="submit"
              disabled={pBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-semibold text-slate-950 transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>{pBusy ? 'Wird gespeichert...' : 'Personal jetzt anlegen'}</span>
            </button>
          </form>

          {/* Compact overview of current personnel */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-3.5 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Angelegtes Personal ({firefighters.length})
            </div>
            {firefighters.length === 0 ? (
              <div className="text-xs text-slate-500">
                Noch kein eigenes Personal angelegt. Lege oben den ersten Mitarbeiter an.
              </div>
            ) : (
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60">
                {firefighters.map((ff) => {
                  const ffOrg = normalizeUserOrg(ff.org);
                  return (
                    <div
                      key={ff.id}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex items-center gap-2 truncate">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0 border ${getUserOrgBadgeClasses(
                            ffOrg
                          )}`}
                        >
                          {getUserOrgShortLabel(ffOrg)}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100 truncate">{ff.name}</span>
                        {ff.sachgebiet && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono shrink-0 border bg-sky-500/15 text-sky-800 dark:text-sky-200 border-sky-500/35">
                            {getSgMembershipLabel(ff.sachgebiet)}
                          </span>
                        )}
                        <span className="text-slate-600 dark:text-slate-400 truncate">
                          · {ff.rank} / {ff.station}
                        </span>
                      </div>
                      {canEditOrg && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onSaveFirefighter && (
                            <select
                              aria-label={`Zuordnung für ${ff.name} ändern`}
                              value={ffOrg}
                              onChange={(e) => {
                                const parsed = parseStrictUserOrg(e.target.value);
                                if (parsed && parsed !== ffOrg) {
                                  void onSaveFirefighter({ ...ff, org: parsed }, false);
                                }
                              }}
                              className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[10px] text-slate-800 dark:text-slate-200"
                            >
                              {USER_ORG_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditFf(ff)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-sky-300 dark:border-sky-700/60 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-[10px] font-medium text-sky-800 dark:text-sky-200 transition-colors"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                            <span>Bearbeiten</span>
                          </button>
                          {isAdmin && onDeleteFirefighter &&
                            (confirmDeleteFfId === ff.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteFirefighter(ff.id);
                                  setConfirmDeleteFfId(null);
                                  setPSuccess(`Mitarbeiter „${ff.name}“ wurde gelöscht.`);
                                }}
                                className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-[10px] font-semibold text-white"
                              >
                                Löschen?
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteFfId(ff.id)}
                                title="Löschen"
                                className="p-1 rounded border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-800 dark:text-red-300"
                              >
                                <Trash2 className="w-2.5 h-2.5" />
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
        )}
      </div>

      {editingRpUser && rpToken && (
        <EditRpUserModal
          token={rpToken}
          currentUserId={rpUser?.id}
          currentUserRole={rpUser?.role}
          user={editingRpUser}
          onClose={() => setEditingRpUser(null)}
          onSaved={(updated) => {
            setEditingRpUser(null);
            setUSuccess(
              `Mitarbeiter „${updated.rpName}“ (${getUserOrgLabel(updated.org)}) wurde aktualisiert.`
            );
            onUserCreated();
          }}
          onDeleted={(deleted) => {
            setEditingRpUser(null);
            setUSuccess(`Mitarbeiter „${deleted.rpName}“ wurde gelöscht / deaktiviert.`);
            onUserCreated();
          }}
        />
      )}

      {editingFf && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <div className="text-[11px] font-mono text-sky-600 dark:text-sky-400">
                  Personal vollständig bearbeiten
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

            <form onSubmit={(e) => void handleSaveEditFf(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Zuordnung
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setEFfOrg('bf')}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      eFfOrg === 'bf'
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-100'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>Mitarbeiter BF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEFfOrg('bf_rd')}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      eFfOrg === 'bf_rd'
                        ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-100'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <HeartPulse className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    <span>Mitarbeiter BF-RD</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEFfOrg('ukk')}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      eFfOrg === 'ukk'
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
                  value={eFfName}
                  onChange={(e) => setEFfName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {isRdOrg(eFfOrg) ? 'RD-Funktion / Rang' : 'Dienstgrad'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={48}
                    value={eFfRank}
                    onChange={(e) => setEFfRank(e.target.value)}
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
                    value={eFfStation}
                    onChange={(e) => setEFfStation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Status</label>
                  <select
                    value={eFfStatus}
                    onChange={(e) => setEFfStatus(e.target.value as FirefighterStatus)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="ready">Einsatzbereit</option>
                    <option value="training">
                      {isRdOrg(eFfOrg) ? 'In Fortbildung' : 'In Übung'}
                    </option>
                    <option value="locked">
                      {isRdOrg(eFfOrg) ? 'Fortbildung fällig' : 'Gesperrt (G26.3)'}
                    </option>
                  </select>
                </div>
              </div>

              {isBfPortalOrg(eFfOrg) && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Sachgebiet-Zuordnung (erteilt automatisch SG-Berechtigungen in Echtzeit)
                  </label>
                  <select
                    value={eFfSachgebiet}
                    onChange={(e) => setEFfSachgebiet(e.target.value as '' | SgMembership)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="">Kein Sachgebiet (Standard)</option>
                    <option value="sg1">SG 1 BF – Ausbildung &amp; Feuerwehrschule</option>
                    <option value="sg2">SG 2 BF – Personal, Urkunden &amp; Zulassungen</option>
                    <option value="sg3">SG 3 BF – Rettungsdienst &amp; Technik</option>
                  </select>
                </div>
              )}

              {eFfOrg === 'bf' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        G26.3 gültig bis
                      </label>
                      <input
                        type="date"
                        value={eFfG263}
                        onChange={(e) => setEFfG263(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Letzte Übung
                      </label>
                      <input
                        type="date"
                        value={eFfLastDrill}
                        onChange={(e) => setEFfLastDrill(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Standard-Gerät
                      </label>
                      <select
                        value={eFfScba}
                        onChange={(e) => setEFfScba(e.target.value as ScbaType)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                      >
                        {Object.values(SCBA_SPECS).map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.shortLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              ) : (
                <UkkQualificationsEditor
                  primaryQualification={eFfRdPrimary}
                  onChangePrimaryQualification={(val) => {
                    setEFfRdPrimary(val);
                    if (val) setEFfRank(val);
                  }}
                  qualifications={eFfRdQuals}
                  onChangeQualifications={setEFfRdQuals}
                  rdTrainingValidUntil={eFfRdValidUntil}
                  onChangeRdTrainingValidUntil={setEFfRdValidUntil}
                  lastRdTrainingDate={eFfLastRdTraining}
                  onChangeLastRdTrainingDate={setEFfLastRdTraining}
                />
              )}

              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  {isAdmin && onDeleteFirefighter && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteFirefighter(editingFf.id);
                        setPSuccess(`Mitarbeiter „${editingFf.name}“ wurde gelöscht.`);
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
    </div>
  );
};
