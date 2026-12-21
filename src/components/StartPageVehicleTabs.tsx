import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  LogIn,
  LogOut,
  Plus,
  Truck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Firefighter } from '../types/asu';
import type { DutyUser, RpUser } from './RpLoginModal';
import {
  parseMaxCrew,
  type VehicleRecord,
  type VehicleStatus,
} from './VehiclesView';
import { getVehicleGraphic } from '../utils/vehicleGraphics';

interface StartPageVehicleTabsProps {
  vehicles: VehicleRecord[];
  firefighters: Firefighter[];
  clockedInUsers: DutyUser[];
  registeredUsers: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  rpUser: RpUser | null;
  userEmail?: string | null;
  onSetVehicleStatus: (vehicleId: string, status: VehicleStatus) => Promise<string | null>;
  onJoinVehicle: (vehicleId: string) => Promise<string | null>;
  onLeaveVehicle: (vehicleId: string) => Promise<string | null>;
  onAssignCrew: (
    vehicleId: string,
    payload: { name: string; rank?: string; userId?: string }
  ) => Promise<string | null>;
  onRemoveCrew: (vehicleId: string, memberId: string) => Promise<string | null>;
  onOpenCreateVehicle: () => void;
}

const STATUS_META: Record<
  VehicleStatus,
  { label: string; short: string; cardBorder: string; activeBtn: string; textTone: string }
> = {
  einsatzbereit: {
    label: 'Einsatzbereit (S2)',
    short: 'S2 Frei',
    cardBorder: 'border-emerald-500/35 dark:border-emerald-500/30',
    activeBtn: 'bg-emerald-600 border-emerald-500 text-white',
    textTone: 'text-emerald-700 dark:text-emerald-400',
  },
  im_einsatz: {
    label: 'Im Einsatz (S4)',
    short: 'S4 Einsatz',
    cardBorder: 'border-amber-500/45 dark:border-amber-500/40',
    activeBtn: 'bg-amber-500 border-amber-400 text-slate-950',
    textTone: 'text-amber-700 dark:text-amber-400',
  },
  ausser_dienst: {
    label: 'Außer Dienst (S6)',
    short: 'S6 a. D.',
    cardBorder: 'border-slate-200 dark:border-slate-800',
    activeBtn: 'bg-slate-200 dark:bg-slate-700 border-slate-500 text-slate-900 dark:text-white',
    textTone: 'text-slate-500 dark:text-slate-400',
  },
};

export type OrganigrammSlotKey =
  | 'chef'
  | 'elw1'
  | 'hlf'
  | 'dlk'
  | 'lf'
  | 'gwl'
  | 'tlf3000'
  | 'elw3'
  | 'other';

export function classifyVehicleOrganigrammSlot(v: VehicleRecord): OrganigrammSlotKey {
  const combined = `${v.callsign || ''} ${v.vehicleType || ''}`
    .replace(/\s+/g, ' ')
    .trim();
  const src = v.graphicSrc || '';

  // 1. Auto vom Chef / Amtsleitung / KdoW Leitung
  if (
    src.includes('CHEF_sein_AUTO') ||
    src.includes('KDOW_Leitung') ||
    (!/\b(lna|orgl)\b/i.test(combined) &&
      (/\b(bergrettung|bergwacht|gw[\s-]*berg|amarok|pick[\s-]*up|chef[\s-]*auto|chef|direktor|amtsleiter|kdow|kommandowagen|kdo[\s-]*w|fw[\s-]*leitung|feuerwehr[\s-]*leitung|amtsleitung|direktionsdienst|a[\s-]*dienst)\b/i.test(
        combined
      ) ||
        (/\bleitung\b/i.test(combined) && !/\b(einsatzleit|elw)\b/i.test(combined))))
  ) {
    return 'chef';
  }

  // 2. ELW 3 (explizit vor ELW 1 prüfen)
  if (
    /\b(elw[\s.-]*3(?:\b|[.\s/-]\d)|elw3\b|einsatzleitwagen[\s.-]*3(?:\b|[.\s/-]\d))/i.test(
      combined
    )
  ) {
    return 'elw3';
  }

  // 3. ELW 1
  if (
    src.includes('Einsatzleitwagen_1') ||
    /\b(elw[\s.-]*1(?:\b|[.\s/-]\d)|elw1\b|einsatzleitwagen[\s.-]*1(?:\b|[.\s/-]\d))/i.test(
      combined
    )
  ) {
    return 'elw1';
  }

  // 4. HLF
  if (
    src.includes('HLF20') ||
    /\b(hlf[\s-]*\d*|hilfeleistungsl[öo]schgruppenfahrzeug|hilfeleistungsl[öo]schfahrzeug)\b/i.test(
      combined
    )
  ) {
    return 'hlf';
  }

  // 5. DLK
  if (
    src.includes('Drehleiter') ||
    /\b(dlk[\s-]*\d*|dlak[\s-]*\d*|dla\(?k\)?|drehleiter)\b/i.test(combined)
  ) {
    return 'dlk';
  }

  // 6. GW-L
  if (
    src.includes('GWL_') ||
    /\b(gw[\s-]*l[\s-]*\d*|gwl[\s-]*\d*|gw[\s-]*logistik|ger[äa]tewagen[\s-]*logistik)\b/i.test(
      combined
    )
  ) {
    return 'gwl';
  }

  // 7. TLF 3000
  if (
    src.includes('TLF3000') ||
    /\b(tlf[\s-]*\d*|tankl[öo]schfahrzeug)\b/i.test(combined)
  ) {
    return 'tlf3000';
  }

  // 8. LF (kein HLF/TLF)
  if (
    src.includes('L_schgruppenfahrzeug') ||
    /\b(lf[\s-]*\d*|lf[\s-]*kats|l[öo]schgruppenfahrzeug)\b/i.test(combined)
  ) {
    return 'lf';
  }

  return 'other';
}

export const StartPageVehicleTabs: React.FC<StartPageVehicleTabsProps> = ({
  vehicles,
  firefighters,
  clockedInUsers,
  registeredUsers,
  rpUser,
  userEmail,
  onSetVehicleStatus,
  onJoinVehicle,
  onLeaveVehicle,
  onAssignCrew,
  onRemoveCrew,
  onOpenCreateVehicle,
}) => {
  const [busyVehicleId, setBusyVehicleId] = useState<string | null>(null);
  const [assignOpenId, setAssignOpenId] = useState<string | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState('');
  const [manualName, setManualName] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const readyCount = vehicles.filter((v) => v.status === 'einsatzbereit').length;
  const selfName = rpUser?.rpName || userEmail || '';
  const selfId = rpUser?.id;
  const clockedInIds = new Set(clockedInUsers.map((u) => u.id));

  const organigrammBuckets = useMemo(() => {
    const buckets: Record<OrganigrammSlotKey, VehicleRecord[]> = {
      chef: [],
      elw1: [],
      hlf: [],
      dlk: [],
      lf: [],
      gwl: [],
      tlf3000: [],
      elw3: [],
      other: [],
    };
    for (const v of vehicles) {
      const slot = classifyVehicleOrganigrammSlot(v);
      buckets[slot].push(v);
    }
    // Chef-Fahrzeug ganz vorne innerhalb der Führungsebene halten
    buckets.chef.sort((a, b) => {
      const aChef = /chef|amarok|bergrettung/i.test(`${a.callsign} ${a.vehicleType}`) ||
        Boolean(a.graphicSrc?.includes('CHEF_sein_AUTO'));
      const bChef = /chef|amarok|bergrettung/i.test(`${b.callsign} ${b.vehicleType}`) ||
        Boolean(b.graphicSrc?.includes('CHEF_sein_AUTO'));
      if (aChef && !bChef) return -1;
      if (!aChef && bChef) return 1;
      return a.callsign.localeCompare(b.callsign, 'de');
    });
    return buckets;
  }, [vehicles]);

  const runAction = async (vehicleId: string, fn: () => Promise<string | null>) => {
    setFeedbackError(null);
    setBusyVehicleId(vehicleId);
    try {
      const err = await fn();
      if (err) setFeedbackError(err);
    } finally {
      setBusyVehicleId(null);
    }
  };

  const handleAssignSubmit = async (
    e: React.FormEvent,
    vehicle: VehicleRecord,
    isFull: boolean
  ) => {
    e.preventDefault();
    if (isFull) return;

    if (selectedCandidate === '__manual__') {
      const clean = manualName.trim();
      if (clean.length < 2) {
        setFeedbackError('Bitte einen Namen (mind. 2 Zeichen) eingeben.');
        return;
      }
      await runAction(vehicle.id, async () => {
        const err = await onAssignCrew(vehicle.id, { name: clean });
        if (!err) {
          setManualName('');
          setSelectedCandidate('');
        }
        return err;
      });
      return;
    }

    if (!selectedCandidate) return;

    const [kind, rawId] = selectedCandidate.split('::');
    let payload: { name: string; rank?: string; userId?: string } | null = null;
    if (kind === 'user') {
      const found =
        clockedInUsers.find((u) => u.id === rawId) ||
        registeredUsers.find((u) => u.id === rawId);
      if (found) {
        payload = { name: found.rpName, rank: found.rank, userId: found.id };
      }
    } else if (kind === 'ff') {
      const found = firefighters.find((f) => f.id === rawId);
      if (found) {
        payload = { name: found.name, rank: found.rank };
      }
    }

    if (!payload) return;
    await runAction(vehicle.id, async () => {
      const err = await onAssignCrew(vehicle.id, payload!);
      if (!err) setSelectedCandidate('');
      return err;
    });
  };

  const renderVehicleCard = (v: VehicleRecord, roleLabel?: string) => {
    const meta = STATUS_META[v.status] || STATUS_META.einsatzbereit;
    const crew = v.crew ?? [];
    const maxCrew = v.maxCrew ?? parseMaxCrew(v.crewSize);
    const isFull = maxCrew > 0 && crew.length >= maxCrew;
    const isBusy = busyVehicleId === v.id;
    const isAssignOpen = assignOpenId === v.id;

    const isSelfOnBoard = Boolean(
      crew.some(
        (m) =>
          (selfId && m.userId && m.userId === selfId) ||
          (selfName && m.name.toLowerCase() === selfName.toLowerCase())
      )
    );

    const seatedNamesLower = new Set(crew.map((m) => m.name.toLowerCase()));
    const availableClockedIn = clockedInUsers.filter(
      (u) => !seatedNamesLower.has(u.rpName.toLowerCase())
    );
    const otherRegistered = registeredUsers.filter(
      (u) => !clockedInIds.has(u.id) && !seatedNamesLower.has(u.rpName.toLowerCase())
    );
    const availableRoster = firefighters.filter(
      (f) => f.status !== 'locked' && !seatedNamesLower.has(f.name.toLowerCase())
    );

    const vehicleGraphic = getVehicleGraphic(v);

    return (
      <div
        key={v.id}
        className={`group rounded-xl border bg-slate-50/85 dark:bg-slate-950/85 p-3.5 flex flex-col justify-between gap-3 transition-colors ${meta.cardBorder}`}
      >
        {/* Top: Callsign + Occupancy */}
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {roleLabel && (
                <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400 truncate">
                  {roleLabel}
                </div>
              )}
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                {v.callsign}
              </h3>
              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-400 truncate mt-0.5">
                {v.vehicleType || 'Kfz'} · {v.station} · {v.crewSize}
              </div>
            </div>

            <div className="flex flex-col items-end shrink-0">
              <span
                className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold tabular-nums ${
                  isFull
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-800 dark:text-slate-200'
                }`}
              >
                <Users className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                <span>
                  {crew.length}/{maxCrew}
                </span>
              </span>
              <span className={`text-[10px] font-medium ${meta.textTone}`}>
                {meta.short}
              </span>
            </div>
          </div>

          {/* Fahrzeuggrafik */}
          {vehicleGraphic && (
            <div className="relative h-24 sm:h-28 w-full rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-gradient-to-b from-slate-100/80 via-white/75 to-slate-200/55 dark:from-slate-900/90 dark:via-slate-900/65 dark:to-slate-950/90 px-3 py-2 flex items-center justify-center overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 bottom-2 h-px bg-gradient-to-r from-transparent via-slate-400/45 dark:via-slate-600/45 to-transparent"
              />
              <img
                src={vehicleGraphic.src}
                alt={`${v.callsign} – ${vehicleGraphic.label}`}
                referrerPolicy="no-referrer"
                loading="lazy"
                decoding="async"
                className="relative z-10 max-h-full max-w-full w-auto object-contain select-none drop-shadow-[0_3px_6px_rgba(15,23,42,0.22)] dark:drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] transition-transform duration-200 group-hover:scale-[1.03]"
              />
            </div>
          )}

          {/* 1-Click Status Buttons */}
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['einsatzbereit', 'S2 Frei'],
                ['im_einsatz', 'S4 Einsatz'],
                ['ausser_dienst', 'S6 a. D.'],
              ] as const
            ).map(([st, label]) => {
              const isCurrent = v.status === st;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={isBusy}
                  onClick={() => void runAction(v.id, () => onSetVehicleStatus(v.id, st))}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-55 ${
                    isCurrent
                      ? STATUS_META[st].activeBtn
                      : st === 'einsatzbereit'
                      ? 'border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {st === 'einsatzbereit' && isCurrent && (
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                  )}
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Occupancy Progress Bar */}
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                isFull ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
              style={{
                width: `${Math.min(100, Math.round((crew.length / Math.max(1, maxCrew)) * 100))}%`,
              }}
            />
          </div>

          {/* Seated Crew List */}
          <div className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/60 p-2 min-h-[52px]">
            {crew.length === 0 ? (
              <div className="text-[11px] text-slate-500 py-1.5 text-center">
                Noch keine Besatzung eingeteilt
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {crew.map((member, idx) => (
                  <span
                    key={member.id}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300/80 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-[11px] text-slate-900 dark:text-slate-100 max-w-full"
                  >
                    <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400 font-bold tabular-nums">
                      #{idx + 1}
                    </span>
                    <span className="truncate max-w-[130px]" title={member.name}>
                      {member.name}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(v.id, () => onRemoveCrew(v.id, member.id))
                      }
                      title={`${member.name} entfernen`}
                      aria-label={`${member.name} entfernen`}
                      className="text-slate-500 hover:text-red-400 transition-colors shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Actions: Self-Board + Assign Toggle */}
        <div className="space-y-2 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
          <div className="grid grid-cols-2 gap-1.5">
            {selfName ? (
              isSelfOnBoard ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void runAction(v.id, () => onLeaveVehicle(v.id))}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-900 dark:text-slate-100 transition-colors disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="truncate">Aussteigen</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isBusy || isFull}
                  onClick={() => void runAction(v.id, () => onJoinVehicle(v.id))}
                  className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-[11px] font-semibold text-slate-950 transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{isFull ? 'Voll besetzt' : 'Zusteigen'}</span>
                </button>
              )
            ) : (
              <div />
            )}

            <button
              type="button"
              disabled={isFull && !isAssignOpen}
              onClick={() => {
                if (isAssignOpen) {
                  setAssignOpenId(null);
                } else {
                  setAssignOpenId(v.id);
                  setSelectedCandidate('');
                  setManualName('');
                }
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors disabled:opacity-45 ${
                isAssignOpen
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">{isAssignOpen ? 'Schließen' : 'Zuordnen'}</span>
            </button>
          </div>

          {/* Inline Personnel Assign Form */}
          {isAssignOpen && !isFull && (
            <form
              onSubmit={(e) => void handleAssignSubmit(e, v, isFull)}
              className="space-y-1.5 pt-1"
            >
              <select
                disabled={isBusy}
                value={selectedCandidate}
                onChange={(e) => setSelectedCandidate(e.target.value)}
                aria-label={`Personal für ${v.callsign} auswählen`}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="">Personal auswählen...</option>
                {availableClockedIn.length > 0 && (
                  <optgroup label="Im Dienst (Eingestempelt)">
                    {availableClockedIn.map((u) => (
                      <option key={`ci-${u.id}`} value={`user::${u.id}`}>
                        {u.rpName} {u.rank ? `(${u.rank})` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
                {otherRegistered.length > 0 && (
                  <optgroup label="Registrierte Kollegen">
                    {otherRegistered.map((u) => (
                      <option key={`reg-${u.id}`} value={`user::${u.id}`}>
                        {u.rpName} {u.rank ? `(${u.rank})` : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
                {availableRoster.length > 0 && (
                  <optgroup label="AGT-Personalstamm">
                    {availableRoster.map((f) => (
                      <option key={`ff-${f.id}`} value={`ff::${f.id}`}>
                        {f.name} · {f.rank}
                      </option>
                    ))}
                  </optgroup>
                )}
                <option value="__manual__">Name manuell eingeben...</option>
              </select>

              {selectedCandidate === '__manual__' && (
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Name der Einsatzkraft..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              )}

              <button
                type="submit"
                disabled={
                  isBusy ||
                  !selectedCandidate ||
                  (selectedCandidate === '__manual__' && manualName.trim().length < 2)
                }
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 disabled:opacity-45 text-xs font-semibold text-slate-900 dark:text-white transition-colors"
              >
                <UserPlus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Auf {v.callsign} einteilen</span>
              </button>
            </form>
          )}
        </div>
      </div>
    );
  };

  const renderEmptySlot = (slotTitle: string, subtitle: string) => (
    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700/80 bg-slate-50/40 dark:bg-slate-950/35 px-4 py-7 flex flex-col items-center justify-center text-center gap-2 min-h-[150px]">
      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
        {slotTitle}
      </div>
      <div className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</div>
      <button
        type="button"
        onClick={onOpenCreateVehicle}
        className="mt-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors"
      >
        <Plus className="w-3 h-3 text-amber-600 dark:text-amber-400" />
        <span>Fahrzeug anlegen</span>
      </button>
    </div>
  );

  const renderThreeColumnTier = (
    columns: Array<{
      key: OrganigrammSlotKey;
      label: string;
      emptyHint: string;
    }>
  ) => (
    <div className="relative">
      {/* Organigramm-Verteilerlinie (Desktop 3-Spalten-Brücke) */}
      <div className="hidden lg:block relative h-6" aria-hidden="true">
        {/* Obere Verbindung von darüberliegender Ebene zur Brücke */}
        <div className="absolute left-1/2 top-0 h-3 w-px -translate-x-1/2 bg-slate-300 dark:bg-slate-700" />
        {/* Horizontale Brücke über die Mittelpunkte von Spalte 1 bis Spalte 3 */}
        <div className="absolute top-3 left-[16.6667%] right-[16.6667%] h-px bg-slate-300 dark:bg-slate-700" />
        {/* Drei vertikale Abzweige zu Spalte 1, 2 und 3 */}
        <div className="absolute top-3 left-[16.6667%] h-3 w-px bg-slate-300 dark:bg-slate-700" />
        <div className="absolute top-3 left-1/2 h-3 w-px -translate-x-1/2 bg-slate-300 dark:bg-slate-700" />
        <div className="absolute top-3 right-[16.6667%] h-3 w-px bg-slate-300 dark:bg-slate-700" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {columns.map((col) => {
          const items = organigrammBuckets[col.key];
          return (
            <div key={col.key} className="flex flex-col gap-3">
              {items.length > 0
                ? items.map((v) => renderVehicleCard(v, col.label))
                : renderEmptySlot(col.label, col.emptyHint)}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 overflow-hidden">
      {/* Section Header */}
      <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Truck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Fahrzeug-Organigramm &amp; Besatzung
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Mit 1 Klick Status setzen · Direkt auf jedem Fahrzeug selbst zusteigen oder Personal zuordnen
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
            <strong className="text-emerald-600 dark:text-emerald-400">{readyCount}</strong> /{' '}
            {vehicles.length} Einsatzbereit
          </span>
          <button
            type="button"
            onClick={onOpenCreateVehicle}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Kfz anlegen</span>
          </button>
        </div>
      </div>

      {feedbackError && (
        <div className="mx-4 mt-4 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3.5 py-2 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-2">
          <span>{feedbackError}</span>
          <button
            type="button"
            onClick={() => setFeedbackError(null)}
            className="text-red-800 dark:text-red-300 hover:text-slate-950 dark:hover:text-white"
            aria-label="Fehler schließen"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {vehicles.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-600 dark:text-slate-400 space-y-2">
          <p>Noch keine Fahrzeuge angelegt.</p>
          <button
            type="button"
            onClick={onOpenCreateVehicle}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Erstes Fahrzeug anlegen</span>
          </button>
        </div>
      ) : (
        <div className="p-4 sm:p-5 space-y-0">
          {/* EBENE 1: Auto vom Chef (ganz oben, zentriert) */}
          <div className="flex flex-col items-center">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
              Leitung
            </div>
            <div
              className={`w-full ${
                organigrammBuckets.chef.length > 1
                  ? 'max-w-3xl grid grid-cols-1 md:grid-cols-2 gap-4'
                  : 'max-w-md'
              }`}
            >
              {organigrammBuckets.chef.length > 0
                ? organigrammBuckets.chef.map((v) => renderVehicleCard(v, 'Chef-Fahrzeug'))
                : renderEmptySlot('Auto vom Chef', 'Noch kein Chef-Fahrzeug hinterlegt')}
            </div>
          </div>

          {/* Vertikale Verbindung Ebene 1 -> Ebene 2 */}
          <div className="flex justify-center" aria-hidden="true">
            <div className="h-6 w-px bg-slate-300 dark:bg-slate-700" />
          </div>

          {/* EBENE 2: ELW 1 (darunter, zentriert) */}
          <div className="flex flex-col items-center">
            <div
              className={`w-full ${
                organigrammBuckets.elw1.length > 1
                  ? 'max-w-3xl grid grid-cols-1 md:grid-cols-2 gap-4'
                  : 'max-w-md'
              }`}
            >
              {organigrammBuckets.elw1.length > 0
                ? organigrammBuckets.elw1.map((v) => renderVehicleCard(v, 'ELW 1'))
                : renderEmptySlot('ELW 1', 'Noch kein ELW 1 hinterlegt')}
            </div>
          </div>

          {/* Vertikale Verbindung Ebene 2 -> Ebene 3 */}
          <div className="flex justify-center lg:hidden" aria-hidden="true">
            <div className="h-5 w-px bg-slate-300 dark:bg-slate-700" />
          </div>

          {/* EBENE 3: HLF | DLK | LF in einer Linie */}
          {renderThreeColumnTier([
            { key: 'hlf', label: 'HLF', emptyHint: 'Noch kein HLF hinterlegt' },
            { key: 'dlk', label: 'DLK', emptyHint: 'Noch keine DLK hinterlegt' },
            { key: 'lf', label: 'LF', emptyHint: 'Noch kein LF hinterlegt' },
          ])}

          {/* Vertikale Verbindung Ebene 3 -> Ebene 4 */}
          <div className="flex justify-center" aria-hidden="true">
            <div className="h-6 w-px bg-slate-300 dark:bg-slate-700" />
          </div>

          {/* EBENE 4: GW-L | TLF 3000 | ELW 3 in einer Linie */}
          {renderThreeColumnTier([
            { key: 'gwl', label: 'GW-L', emptyHint: 'Noch kein GW-L hinterlegt' },
            { key: 'tlf3000', label: 'TLF 3000', emptyHint: 'Noch kein TLF 3000 hinterlegt' },
            { key: 'elw3', label: 'ELW 3', emptyHint: 'Noch kein ELW 3 hinterlegt' },
          ])}

          {/* Weitere Fahrzeuge (falls darüber hinaus zusätzliche Fahrzeuge im Fuhrpark existieren) */}
          {organigrammBuckets.other.length > 0 && (
            <div className="pt-6 mt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Weitere Fahrzeuge
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {organigrammBuckets.other.length} Fahrzeug(e)
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-start">
                {organigrammBuckets.other.map((v) => renderVehicleCard(v))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
