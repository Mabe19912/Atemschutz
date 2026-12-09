import React, { useEffect, useState } from 'react';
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
  { label: string; short: string; dot: string; activeBtn: string }
> = {
  einsatzbereit: {
    label: 'Einsatzbereit (Status 2)',
    short: 'S2 · Frei',
    dot: 'bg-emerald-400',
    activeBtn: 'bg-emerald-600 border-emerald-500 text-white',
  },
  im_einsatz: {
    label: 'Im Einsatz (Status 4)',
    short: 'S4 · Einsatz',
    dot: 'bg-amber-400',
    activeBtn: 'bg-amber-500 border-amber-400 text-slate-950',
  },
  ausser_dienst: {
    label: 'Außer Dienst (Status 6)',
    short: 'S6 · a. D.',
    dot: 'bg-slate-500',
    activeBtn: 'bg-slate-700 border-slate-500 text-white',
  },
};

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
  const [selectedId, setSelectedId] = useState<string>(vehicles[0]?.id || '');
  const [busyAction, setBusyAction] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState('');
  const [manualName, setManualName] = useState('');

  useEffect(() => {
    if (vehicles.length === 0) {
      setSelectedId('');
      return;
    }
    if (!vehicles.some((v) => v.id === selectedId)) {
      setSelectedId(vehicles[0].id);
    }
  }, [vehicles, selectedId]);

  const selectedVehicle =
    vehicles.find((v) => v.id === selectedId) || vehicles[0] || null;

  const readyCount = vehicles.filter((v) => v.status === 'einsatzbereit').length;
  const selfName = rpUser?.rpName || userEmail || '';
  const selfId = rpUser?.id;

  const crew = selectedVehicle?.crew ?? [];
  const maxCrew = selectedVehicle
    ? selectedVehicle.maxCrew ?? parseMaxCrew(selectedVehicle.crewSize)
    : 0;
  const isFull = maxCrew > 0 && crew.length >= maxCrew;

  const isSelfOnBoard = Boolean(
    selectedVehicle &&
      crew.some(
        (m) =>
          (selfId && m.userId && m.userId === selfId) ||
          (selfName && m.name.toLowerCase() === selfName.toLowerCase())
      )
  );

  const seatedNamesLower = new Set(crew.map((m) => m.name.toLowerCase()));
  const clockedInIds = new Set(clockedInUsers.map((u) => u.id));
  const otherRegistered = registeredUsers.filter(
    (u) => !clockedInIds.has(u.id) && !seatedNamesLower.has(u.rpName.toLowerCase())
  );
  const availableClockedIn = clockedInUsers.filter(
    (u) => !seatedNamesLower.has(u.rpName.toLowerCase())
  );
  const availableRoster = firefighters.filter(
    (f) => f.status !== 'locked' && !seatedNamesLower.has(f.name.toLowerCase())
  );

  const runAction = async (fn: () => Promise<string | null>) => {
    setFeedbackError(null);
    setBusyAction(true);
    try {
      const err = await fn();
      if (err) setFeedbackError(err);
    } finally {
      setBusyAction(false);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle || isFull) return;

    if (selectedCandidate === '__manual__') {
      const clean = manualName.trim();
      if (clean.length < 2) {
        setFeedbackError('Bitte einen Namen (mind. 2 Zeichen) eingeben.');
        return;
      }
      await runAction(async () => {
        const err = await onAssignCrew(selectedVehicle.id, { name: clean });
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
    await runAction(async () => {
      const err = await onAssignCrew(selectedVehicle.id, payload!);
      if (!err) setSelectedCandidate('');
      return err;
    });
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
      {/* Section Header */}
      <div className="px-5 py-3.5 border-b border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Truck className="w-4 h-4 text-amber-400 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Fahrzeug-Status & Besatzung (Wache)
            </h2>
            <p className="text-[11px] text-slate-400">
              Fahrzeug-Reiter wählen · Mit 1 Klick einsatzbereit melden · Selbst zusteigen oder Personal zuordnen
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-slate-300">
            <strong className="text-emerald-400">{readyCount}</strong> / {vehicles.length} Einsatzbereit
          </span>
          <button
            type="button"
            onClick={onOpenCreateVehicle}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-amber-400" />
            <span>Fahrzeug anlegen</span>
          </button>
        </div>
      </div>

      {vehicles.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-400 space-y-2">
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
        <>
          {/* Vehicle Tabs (Reiter) — automatically includes every newly created vehicle */}
          <div
            role="tablist"
            aria-label="Fahrzeuge der Wache"
            className="flex items-stretch gap-1 px-3 pt-2.5 bg-slate-950/40 border-b border-slate-800 overflow-x-auto"
          >
            {vehicles.map((v) => {
              const isSelected = selectedVehicle?.id === v.id;
              const vCrew = v.crew ?? [];
              const vMax = v.maxCrew ?? parseMaxCrew(v.crewSize);
              const meta = STATUS_META[v.status] || STATUS_META.einsatzbereit;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setSelectedId(v.id);
                    setFeedbackError(null);
                    setSelectedCandidate('');
                    setManualName('');
                  }}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-t-lg border-x border-t text-xs font-medium transition-colors whitespace-nowrap shrink-0 -mb-px ${
                    isSelected
                      ? 'bg-slate-900 border-slate-700 text-white font-semibold'
                      : 'bg-slate-950/50 border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dot}`} />
                  <span className="font-mono">{v.callsign}</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                      vCrew.length >= vMax
                        ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/60'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {vCrew.length}/{vMax}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Vehicle Panel */}
          {selectedVehicle && (
            <div className="p-5 space-y-5">
              {feedbackError && (
                <div className="rounded-lg border border-red-800 bg-red-950/50 px-3.5 py-2 text-xs text-red-200 flex items-center justify-between gap-2">
                  <span>{feedbackError}</span>
                  <button
                    type="button"
                    onClick={() => setFeedbackError(null)}
                    className="text-red-300 hover:text-white"
                    aria-label="Fehler schließen"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Row 1: Vehicle Details + 1-Click Status Controls */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="font-display text-lg font-semibold text-white">
                      {selectedVehicle.callsign}
                    </h3>
                    <span className="text-xs font-mono text-slate-400">
                      {selectedVehicle.vehicleType} · {selectedVehicle.station} · Stärke {selectedVehicle.crewSize}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        STATUS_META[selectedVehicle.status].dot
                      }`}
                    />
                    <span className="text-slate-300">
                      Aktueller Status:{' '}
                      <strong className="text-white">
                        {STATUS_META[selectedVehicle.status].label}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* 1-Click Status Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ['einsatzbereit', 'Einsatzbereit (S2)'],
                      ['im_einsatz', 'Im Einsatz (S4)'],
                      ['ausser_dienst', 'Außer Dienst (S6)'],
                    ] as const
                  ).map(([st, label]) => {
                    const isCurrent = selectedVehicle.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          void runAction(() => onSetVehicleStatus(selectedVehicle.id, st))
                        }
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-60 ${
                          isCurrent
                            ? STATUS_META[st].activeBtn
                            : st === 'einsatzbereit'
                            ? 'border-emerald-700/70 bg-emerald-950/40 hover:bg-emerald-900/60 text-emerald-200'
                            : 'border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-300'
                        }`}
                      >
                        {st === 'einsatzbereit' && <CheckCircle2 className="w-3.5 h-3.5" />}
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 2: Crew Occupancy & Boarding / Assignment */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-semibold text-white">
                      <Users className="w-4 h-4 text-amber-400" />
                      <span>
                        Fahrzeugbesatzung: {crew.length} / {maxCrew} Plätze belegt
                      </span>
                      {isFull && (
                        <span className="text-[11px] font-mono text-emerald-400">
                          · Voll besetzt
                        </span>
                      )}
                    </div>
                    <div className="w-56 max-w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isFull ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                        style={{
                          width: `${Math.min(100, Math.round((crew.length / Math.max(1, maxCrew)) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>

                  {/* Self-Boarding Button ("Selbst zusteigen" / "Aussteigen") */}
                  {selfName && (
                    isSelfOnBoard ? (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          void runAction(() => onLeaveVehicle(selectedVehicle.id))
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors disabled:opacity-50"
                      >
                        <LogOut className="w-3.5 h-3.5 text-amber-400" />
                        <span>Aussteigen ({selfName})</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction || isFull}
                        onClick={() =>
                          void runAction(() => onJoinVehicle(selectedVehicle.id))
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-xs font-semibold text-slate-950 transition-colors"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>
                          {isFull ? `Besatzung voll (${crew.length}/${maxCrew})` : 'Selbst zusteigen'}
                        </span>
                      </button>
                    )
                  )}
                </div>

                {/* Seated Crew Grid */}
                {crew.length === 0 ? (
                  <div className="text-xs text-slate-500 py-2">
                    Noch kein Personal auf diesem Fahrzeug eingeteilt. Steige selbst zu oder ordne Einsatzkräfte zu.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {crew.map((member, idx) => (
                      <div
                        key={member.id}
                        className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] text-amber-400 font-bold shrink-0">
                              #{idx + 1}
                            </span>
                            <span className="text-xs font-medium text-white truncate">
                              {member.name}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {member.rank ? `${member.rank} · ` : ''}
                            {member.source === 'self' ? 'Selbst zugestiegen' : 'Zugeordnet'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void runAction(() =>
                              onRemoveCrew(selectedVehicle.id, member.id)
                            )
                          }
                          title={`${member.name} vom Fahrzeug absteigen lassen`}
                          aria-label={`${member.name} entfernen`}
                          className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-slate-800 transition-colors shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Assign Personnel Form */}
                <form
                  onSubmit={(e) => void handleAssignSubmit(e)}
                  className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                >
                  <select
                    disabled={isFull || busyAction}
                    value={selectedCandidate}
                    onChange={(e) => setSelectedCandidate(e.target.value)}
                    aria-label="Personal für Fahrzeug auswählen"
                    className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="">
                      {isFull
                        ? 'Maximale Besatzung erreicht'
                        : 'Personal diesem Fahrzeug zuordnen...'}
                    </option>
                    {availableClockedIn.length > 0 && (
                      <optgroup label="Eingestempelte RP-Benutzer (Im Dienst)">
                        {availableClockedIn.map((u) => (
                          <option key={`ci-${u.id}`} value={`user::${u.id}`}>
                            {u.rpName} {u.rank ? `(${u.rank})` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {otherRegistered.length > 0 && (
                      <optgroup label="Registrierte RP-Benutzer">
                        {otherRegistered.map((u) => (
                          <option key={`reg-${u.id}`} value={`user::${u.id}`}>
                            {u.rpName} {u.rank ? `(${u.rank})` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {availableRoster.length > 0 && (
                      <optgroup label="Personalstamm BF Köln">
                        {availableRoster.map((f) => (
                          <option key={`ff-${f.id}`} value={`ff::${f.id}`}>
                            {f.name} · {f.rank}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="__manual__">Anderen Namen manuell eintragen...</option>
                  </select>

                  {selectedCandidate === '__manual__' && !isFull && (
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={manualName}
                      onChange={(e) => setManualName(e.target.value)}
                      placeholder="Name der Einsatzkraft..."
                      className="sm:w-56 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  )}

                  <button
                    type="submit"
                    disabled={
                      isFull ||
                      busyAction ||
                      !selectedCandidate ||
                      (selectedCandidate === '__manual__' && manualName.trim().length < 2)
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold text-white transition-colors shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-amber-400" />
                    <span>Zuordnen</span>
                  </button>
                </form>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};
