import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Shield,
  Truck,
  UserPlus,
} from 'lucide-react';
import type { DutyUser, RpUser } from './RpLoginModal';
import type { VehicleRecord, VehicleStatus } from './VehiclesView';

interface CreateEntitiesViewProps {
  mode: 'user' | 'vehicle';
  rpToken: string | null;
  rpUser: RpUser | null;
  registeredUsers: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  vehicles: VehicleRecord[];
  onUserCreated: () => void;
  onAddVehicle: (payload: {
    callsign: string;
    vehicleType: string;
    station: string;
    crewSize: string;
    status: VehicleStatus;
  }) => Promise<string | null>;
  onNavigateToVehicles: () => void;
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
  'Sonstiges',
];

export const CreateEntitiesView: React.FC<CreateEntitiesViewProps> = ({
  mode,
  rpToken,
  rpUser,
  registeredUsers,
  vehicles,
  onUserCreated,
  onAddVehicle,
  onNavigateToVehicles,
  onNavigateToAdmin,
}) => {
  const isAdmin = rpUser?.role === 'admin' && Boolean(rpToken);

  // User form state
  const [uName, setUName] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRank, setURank] = useState('Brandmeister');
  const [uStation, setUStation] = useState('Feuerwache 2');
  const [uRole, setURole] = useState<'user' | 'admin'>('user');
  const [uBusy, setUBusy] = useState(false);
  const [uError, setUError] = useState<string | null>(null);
  const [uSuccess, setUSuccess] = useState<string | null>(null);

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
          rank: uRank.trim(),
          station: uStation.trim(),
          role: uRole,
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

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="font-display text-2xl font-semibold text-white">
          {mode === 'user' ? 'Benutzer anlegen' : 'Kfz anlegen'}
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          {mode === 'user'
            ? 'Nur für Administratoren · Neue RP-Benutzer stehen sofort in Einsätzen, Dienstzeiten, Tafel und Benutzerverwaltung bereit.'
            : 'Neues Einsatzfahrzeug anlegen · Erscheint sofort in den Startseiten-Reitern und im Dropdown der DRAGER REGIS 300 Tafel.'}
        </p>
      </div>

      <div>
        {/* Card: Benutzer anlegen (nur Admin) */}
        {mode === 'user' && (
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 md:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <UserPlus className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Neuen Benutzer anlegen
                </h2>
                <p className="text-xs text-slate-400">
                  Neue Benutzer sind direkt in allen Einsätzen, der Tafel und der Benutzerverwaltung verfügbar.
                </p>
              </div>
            </div>
            {isAdmin && onNavigateToAdmin && (
              <button
                type="button"
                onClick={onNavigateToAdmin}
                className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 shrink-0"
              >
                <span>Alle ({registeredUsers.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!isAdmin ? (
            <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-4 space-y-2 text-xs text-slate-300">
              <div className="flex items-center gap-2 font-semibold text-amber-300">
                <Shield className="w-4 h-4 shrink-0" />
                <span>Administratorrechte erforderlich</span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                Das direkte Anlegen von RP-Konten auf dieser Seite ist Administratoren vorbehalten. Neue Einsatzkräfte können sich jederzeit selbst über den Login-Dialog registrieren und stehen sofort danach in allen Einsätzen bereit.
              </p>
            </div>
          ) : (
            <form onSubmit={(e) => void handleCreateUser(e)} className="space-y-3.5">
              {uError && (
                <div className="rounded-lg border border-red-800 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                  {uError}
                </div>
              )}
              {uSuccess && (
                <div className="rounded-lg border border-emerald-800 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{uSuccess}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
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
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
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
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Dienstgrad
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={uRank}
                    onChange={(e) => setURank(e.target.value)}
                    placeholder="z. B. BM / HBM"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Wache
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={uStation}
                    onChange={(e) => setUStation(e.target.value)}
                    placeholder="Feuerwache 2"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Rolle
                  </label>
                  <select
                    value={uRole}
                    onChange={(e) => setURole(e.target.value as 'user' | 'admin')}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="user">Benutzer</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
              </div>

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
          <div className="border-t border-slate-800 pt-3.5 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              Aktive RP-Benutzer ({registeredUsers.length})
            </div>
            {registeredUsers.length === 0 ? (
              <div className="text-xs text-slate-500">Noch keine RP-Benutzer geladen.</div>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-slate-950/60">
                {registeredUsers.map((u) => (
                  <div
                    key={u.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-medium text-slate-100">{u.rpName}</span>
                      {(u.rank || u.station) && (
                        <span className="text-slate-400 ml-1.5">
                          · {[u.rank, u.station].filter(Boolean).join(' / ')}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-mono shrink-0 ${
                        u.clockedIn ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {u.clockedIn ? 'Im Dienst' : 'Bereit'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
        )}

        {/* Card: Fahrzeug anlegen */}
        {mode === 'vehicle' && (
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5 md:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <Truck className="w-5 h-5 text-amber-400 shrink-0" />
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Neues Fahrzeug anlegen
                </h2>
                <p className="text-xs text-slate-400">
                  Angelegte Fahrzeuge erscheinen unmittelbar im Dropdown der ASÜ-Tafel.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onNavigateToVehicles}
              className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 shrink-0"
            >
              <span>Fuhrpark ({vehicles.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <form onSubmit={(e) => void handleCreateVehicle(e)} className="space-y-3.5">
            {vError && (
              <div className="rounded-lg border border-red-800 bg-red-950/50 px-3 py-2 text-xs text-red-200">
                {vError}
              </div>
            )}
            {vSuccess && (
              <div className="rounded-lg border border-emerald-800 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{vSuccess}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">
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
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Fahrzeugtyp
                </label>
                <select
                  value={vType}
                  onChange={(e) => setVType(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {VEHICLE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Wache / Standort
                </label>
                <input
                  type="text"
                  maxLength={48}
                  value={vStation}
                  onChange={(e) => setVStation(e.target.value)}
                  placeholder="Feuerwache 2"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Besatzung
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={vCrewSize}
                  onChange={(e) => setVCrewSize(e.target.value)}
                  placeholder="z. B. 1/5"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-mono text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Status
                </label>
                <select
                  value={vStatus}
                  onChange={(e) => setVStatus(e.target.value as VehicleStatus)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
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
          <div className="border-t border-slate-800 pt-3.5 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
              Aktueller Fuhrpark ({vehicles.length})
            </div>
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-slate-950/60">
              {vehicles.map((v) => (
                <div
                  key={v.id}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-semibold text-slate-100">{v.callsign}</span>
                    <span className="text-slate-400 ml-1.5">· {v.vehicleType}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                    {v.station}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
        )}
      </div>
    </div>
  );
};
