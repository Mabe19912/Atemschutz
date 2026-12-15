import React, { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { CALLSIGN_PRESETS } from '../data/gtaPresets';
import type { Firefighter, ScbaType, SquadMember, SquadRole, WorkloadLevel } from '../types/asu';
import { ROLE_LABELS, SCBA_SPECS, WORKLOAD_SPECS } from '../utils/scbaPhysics';
import type { DutyUser } from './RpLoginModal';

interface AddSquadModalProps {
  firefighters: Firefighter[];
  clockedInUsers?: DutyUser[];
  registeredUsers?: Array<DutyUser & { clockedIn?: boolean }>;
  vehicleCallsigns?: string[];
  defaultRadioChannel: string;
  onClose: () => void;
  onAdd: (payload: {
    callsign: string;
    role: SquadRole;
    task: string;
    radioChannel: string;
    scbaType: ScbaType;
    workload: WorkloadLevel;
    members: SquadMember[];
    startImmediately: boolean;
  }) => void;
}

export const AddSquadModal: React.FC<AddSquadModalProps> = ({
  firefighters,
  clockedInUsers = [],
  registeredUsers = [],
  vehicleCallsigns,
  defaultRadioChannel,
  onClose,
  onAdd,
}) => {
  const vehicleOptions =
    vehicleCallsigns && vehicleCallsigns.length > 0 ? vehicleCallsigns : CALLSIGN_PRESETS;
  const [callsign, setCallsign] = useState(vehicleOptions[0] || '');
  const [customCallsign, setCustomCallsign] = useState(false);

  const clockedInIds = new Set(clockedInUsers.map((u) => u.id));
  const otherRegisteredUsers = registeredUsers.filter((u) => !clockedInIds.has(u.id));
  const allQuickUsers: Array<DutyUser & { isClockedIn: boolean }> = [
    ...clockedInUsers.map((u) => ({ ...u, isClockedIn: true })),
    ...otherRegisteredUsers.map((u) => ({ ...u, isClockedIn: Boolean(u.clockedIn) })),
  ];
  const [role, setRole] = useState<SquadRole>('angriffstrupp');
  const [task, setTask] = useState('');
  const [radioChannel, setRadioChannel] = useState(defaultRadioChannel);
  const [scbaType, setScbaType] = useState<ScbaType>('300_6L');
  const [workload, setWorkload] = useState<WorkloadLevel>('normal');
  const [memberCount, setMemberCount] = useState<2 | 3>(2);
  const [startImmediately, setStartImmediately] = useState(false);

  const defaultBar = SCBA_SPECS[scbaType].nominalBar;

  const [tfName, setTfName] = useState('');
  const [tfBar, setTfBar] = useState(defaultBar);
  const [tfDevice, setTfDevice] = useState('PA-101');

  const [tm1Name, setTm1Name] = useState('');
  const [tm1Bar, setTm1Bar] = useState(defaultBar);
  const [tm1Device, setTm1Device] = useState('PA-102');

  const [tm2Name, setTm2Name] = useState('');
  const [tm2Bar, setTm2Bar] = useState(defaultBar);
  const [tm2Device, setTm2Device] = useState('PA-103');

  const handleScbaChange = (nextType: ScbaType) => {
    setScbaType(nextType);
    const nom = SCBA_SPECS[nextType].nominalBar;
    setTfBar(nom);
    setTm1Bar(nom);
    setTm2Bar(nom);
  };

  const minBar = SCBA_SPECS[scbaType].minStartBar;
  const hasUnderpressure =
    tfBar < minBar || tm1Bar < minBar || (memberCount === 3 && tm2Bar < minBar);

  const lockedSelected = [tfName, tm1Name, memberCount === 3 ? tm2Name : ''].some((name) =>
    firefighters.some((f) => f.name === name && f.status === 'locked')
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const members: SquadMember[] = [
      {
        id: 'm1',
        name: tfName.trim() || 'Truppführer',
        roleLabel: 'TF',
        startBar: tfBar,
        lastBar: tfBar,
        deviceNumber: tfDevice.trim(),
      },
      {
        id: 'm2',
        name: tm1Name.trim() || 'Truppmann 1',
        roleLabel: 'TM1',
        startBar: tm1Bar,
        lastBar: tm1Bar,
        deviceNumber: tm1Device.trim(),
      },
    ];
    if (memberCount === 3) {
      members.push({
        id: 'm3',
        name: tm2Name.trim() || 'Truppmann 2',
        roleLabel: 'TM2',
        startBar: tm2Bar,
        lastBar: tm2Bar,
        deviceNumber: tm2Device.trim(),
      });
    }

    onAdd({
      callsign: callsign.trim() || 'Angriffstrupp',
      role,
      task: task.trim() || 'Innenangriff',
      radioChannel: radioChannel.trim() || defaultRadioChannel,
      scbaType,
      workload,
      members,
      startImmediately,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 my-8">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Atemschutztrupp anmelden
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Kurzprüfung nach FwDV 7 · Mindestdruck 90 % ({minBar} bar)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
            aria-label="Schließen"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Fahrzeug / Funkrufname
              </label>
              <select
                required={!customCallsign}
                value={customCallsign ? '__custom__' : callsign}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__custom__') {
                    setCustomCallsign(true);
                    setCallsign('');
                  } else {
                    setCustomCallsign(false);
                    setCallsign(val);
                  }
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="">Fahrzeug auswählen...</option>
                {vehicleOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__custom__">Eigenes Fahrzeug / Funkrufname...</option>
              </select>
              {customCallsign && (
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={callsign}
                  onChange={(e) => setCallsign(e.target.value)}
                  placeholder="Eigenen Funkrufnamen eingeben..."
                  className="mt-2 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Taktische Funktion
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as SquadRole)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {Object.entries(ROLE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Gerätetyp (PA)
              </label>
              <select
                value={scbaType}
                onChange={(e) => handleScbaChange(e.target.value as ScbaType)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {Object.values(SCBA_SPECS).map((spec) => (
                  <option key={spec.id} value={spec.id}>
                    {spec.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Erwartete Belastung
              </label>
              <select
                value={workload}
                onChange={(e) => setWorkload(e.target.value as WorkloadLevel)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {Object.values(WORKLOAD_SPECS).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Funkkanal
              </label>
              <input
                type="text"
                required
                maxLength={48}
                value={radioChannel}
                onChange={(e) => setRadioChannel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Einsatzauftrag / Abschnitt
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={task}
              onChange={(e) => setTask(e.target.value)}
              placeholder="z. B. Innenangriff 2. OG · Menschenrettung"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Squad Members */}
          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Truppbesatzung & Anfangsdruck
              </span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setMemberCount(2)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    memberCount === 2 ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  2er-Trupp
                </button>
                <button
                  type="button"
                  onClick={() => setMemberCount(3)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    memberCount === 3 ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  3er-Trupp
                </button>
              </div>
            </div>

            <datalist id="roster-names">
              {clockedInUsers.map((u) => (
                <option key={`duty-${u.id}`} value={u.rpName}>
                  Eingestempelt · {u.rank || 'Einsatzkraft'} {u.station}
                </option>
              ))}
              {otherRegisteredUsers.map((u) => (
                <option key={`reg-${u.id}`} value={u.rpName}>
                  Registriert · {u.rank || 'Einsatzkraft'} {u.station}
                </option>
              ))}
              {firefighters.map((f) => (
                <option key={f.id} value={f.name}>
                  {f.rank} · {f.station} ({f.status === 'locked' ? 'GESPERRT' : 'Bereit'})
                </option>
              ))}
            </datalist>

            <div className="space-y-1.5">
              <div className="grid grid-cols-12 gap-2 items-center">
                <span className="col-span-2 text-xs font-mono text-slate-600 dark:text-slate-400">TF</span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  list="roster-names"
                  value={tfName}
                  onChange={(e) => setTfName(e.target.value)}
                  placeholder="Name Truppführer"
                  className="col-span-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <input
                  type="text"
                  maxLength={32}
                  value={tfDevice}
                  onChange={(e) => setTfDevice(e.target.value)}
                  placeholder="Gerät-Nr."
                  className="col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <div className="col-span-3 flex items-center gap-1">
                  <input
                    type="number"
                    min={50}
                    max={350}
                    required
                    value={tfBar}
                    onChange={(e) => setTfBar(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-400">bar</span>
                </div>
              </div>
              {allQuickUsers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pl-12">
                  <span className="text-[11px] text-slate-500">Benutzer übernehmen:</span>
                  {allQuickUsers.map((u) => (
                    <button
                      key={`tf-${u.id}`}
                      type="button"
                      onClick={() => setTfName(u.rpName)}
                      className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                        u.isClockedIn
                          ? 'bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-700/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200'
                          : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {u.rpName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="grid grid-cols-12 gap-2 items-center">
                <span className="col-span-2 text-xs font-mono text-slate-600 dark:text-slate-400">TM1</span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  list="roster-names"
                  value={tm1Name}
                  onChange={(e) => setTm1Name(e.target.value)}
                  placeholder="Name Truppmann 1"
                  className="col-span-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <input
                  type="text"
                  maxLength={32}
                  value={tm1Device}
                  onChange={(e) => setTm1Device(e.target.value)}
                  placeholder="Gerät-Nr."
                  className="col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <div className="col-span-3 flex items-center gap-1">
                  <input
                    type="number"
                    min={50}
                    max={350}
                    required
                    value={tm1Bar}
                    onChange={(e) => setTm1Bar(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <span className="text-xs text-slate-600 dark:text-slate-400">bar</span>
                </div>
              </div>
              {allQuickUsers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pl-12">
                  <span className="text-[11px] text-slate-500">Benutzer übernehmen:</span>
                  {allQuickUsers.map((u) => (
                    <button
                      key={`tm1-${u.id}`}
                      type="button"
                      onClick={() => setTm1Name(u.rpName)}
                      className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                        u.isClockedIn
                          ? 'bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-700/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200'
                          : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {u.rpName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {memberCount === 3 && (
              <div className="space-y-1.5">
                <div className="grid grid-cols-12 gap-2 items-center">
                  <span className="col-span-2 text-xs font-mono text-slate-600 dark:text-slate-400">TM2</span>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    list="roster-names"
                    value={tm2Name}
                    onChange={(e) => setTm2Name(e.target.value)}
                    placeholder="Name Truppmann 2"
                    className="col-span-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <input
                    type="text"
                    maxLength={32}
                    value={tm2Device}
                    onChange={(e) => setTm2Device(e.target.value)}
                    placeholder="Gerät-Nr."
                    className="col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <div className="col-span-3 flex items-center gap-1">
                    <input
                      type="number"
                      min={50}
                      max={350}
                      required
                      value={tm2Bar}
                      onChange={(e) => setTm2Bar(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-400">bar</span>
                  </div>
                </div>
                {allQuickUsers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pl-12">
                    <span className="text-[11px] text-slate-500">Benutzer übernehmen:</span>
                    {allQuickUsers.map((u) => (
                      <button
                        key={`tm2-${u.id}`}
                        type="button"
                        onClick={() => setTm2Name(u.rpName)}
                        className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                          u.isClockedIn
                            ? 'bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-700/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200'
                            : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {u.rpName}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {(hasUnderpressure || lockedSelected) && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                {hasUnderpressure && (
                  <p>
                    Hinweis nach FwDV 7: Mindestens ein Gerät liegt unter 90 % Nenndruck ({minBar} bar). Flasche vor Vorgehen prüfen!
                  </p>
                )}
                {lockedSelected && (
                  <p>
                    Achtung: Ein gewähltes Mitglied ist im Personalstamm als gesperrt (G26.3 / Übung) markiert.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={startImmediately}
                onChange={(e) => setStartImmediately(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-amber-500 focus:ring-amber-500"
              />
              <span>Uhr sofort beim Anschließen starten</span>
            </label>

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
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors"
              >
                Trupp registrieren
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
