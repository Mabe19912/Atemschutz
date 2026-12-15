import React, { useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, Truck, X } from 'lucide-react';

export type VehicleStatus = 'einsatzbereit' | 'im_einsatz' | 'ausser_dienst';

export interface VehicleCrewMember {
  id: string;
  userId?: string;
  name: string;
  rank: string;
  source: 'self' | 'assigned';
  joinedAt: string;
}

export interface VehicleRecord {
  id: string;
  callsign: string;
  vehicleType: string;
  station: string;
  crewSize: string;
  maxCrew?: number;
  status: VehicleStatus;
  crew?: VehicleCrewMember[];
  createdAt: string;
}

export function parseMaxCrew(crewSize: string): number {
  const clean = (crewSize || '').trim();
  const slashMatch = clean.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (slashMatch) {
    return Math.min(20, Math.max(1, Number(slashMatch[1]) + Number(slashMatch[2])));
  }
  const numMatch = clean.match(/\d+/);
  if (numMatch) {
    return Math.min(20, Math.max(1, Number(numMatch[0])));
  }
  return 6;
}

interface VehiclesViewProps {
  vehicles: VehicleRecord[];
  loading?: boolean;
  onAddVehicle: (payload: {
    callsign: string;
    vehicleType: string;
    station: string;
    crewSize: string;
    status: VehicleStatus;
  }) => Promise<string | null>;
  onUpdateVehicle: (
    id: string,
    payload: {
      callsign: string;
      vehicleType: string;
      station: string;
      crewSize: string;
      status: VehicleStatus;
    }
  ) => Promise<string | null>;
  onDeleteVehicle: (id: string) => Promise<string | null>;
}

const STATUS_LABELS: Record<VehicleStatus, string> = {
  einsatzbereit: 'Einsatzbereit (Status 2)',
  im_einsatz: 'Im Einsatz (Status 4)',
  ausser_dienst: 'Außer Dienst (Status 6)',
};

export const VehiclesView: React.FC<VehiclesViewProps> = ({
  vehicles,
  loading = false,
  onAddVehicle,
  onUpdateVehicle,
  onDeleteVehicle,
}) => {
  const [search, setSearch] = useState('');
  const [callsign, setCallsign] = useState('');
  const [vehicleType, setVehicleType] = useState('HLF');
  const [station, setStation] = useState('Feuerwache 2');
  const [crewSize, setCrewSize] = useState('1/5');
  const [status, setStatus] = useState<VehicleStatus>('einsatzbereit');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCallsign, setEditCallsign] = useState('');
  const [editType, setEditType] = useState('');
  const [editStation, setEditStation] = useState('');
  const [editCrew, setEditCrew] = useState('');
  const [editStatus, setEditStatus] = useState<VehicleStatus>('einsatzbereit');

  const filtered = vehicles.filter((v) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      v.callsign.toLowerCase().includes(q) ||
      v.vehicleType.toLowerCase().includes(q) ||
      v.station.toLowerCase().includes(q)
    );
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!callsign.trim()) return;
    setError(null);
    setSubmitting(true);
    try {
      const err = await onAddVehicle({
        callsign: callsign.trim(),
        vehicleType: vehicleType.trim() || 'Einsatzfahrzeug',
        station: station.trim() || 'Feuerwache 2',
        crewSize: crewSize.trim() || '1/5',
        status,
      });
      if (err) {
        setError(err);
        return;
      }
      setCallsign('');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (v: VehicleRecord) => {
    setError(null);
    setEditingId(v.id);
    setEditCallsign(v.callsign);
    setEditType(v.vehicleType);
    setEditStation(v.station);
    setEditCrew(v.crewSize);
    setEditStatus(v.status);
  };

  const saveEdit = async (id: string) => {
    setError(null);
    const err = await onUpdateVehicle(id, {
      callsign: editCallsign.trim(),
      vehicleType: editType.trim(),
      station: editStation.trim(),
      crewSize: editCrew.trim(),
      status: editStatus,
    });
    if (err) {
      setError(err);
      return;
    }
    setEditingId(null);
  };

  const handleDelete = async (id: string) => {
    setError(null);
    const err = await onDeleteVehicle(id);
    if (err) setError(err);
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
          Fuhrpark · Berufsfeuerwehr Domstadt Köln
        </div>
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
          Fahrzeuge selbst anlegen & verwalten
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
          Alle hier angelegten Fahrzeuge erscheinen sofort im Dropdown-Menü der DRAGER REGIS 300 Tafel und bei der Trupp-Anmeldung.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-800 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Neues Fahrzeug anlegen */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Plus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>Neues Fahrzeug anlegen</span>
        </div>

        <form
          onSubmit={(e) => void handleCreate(e)}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div className="lg:col-span-2">
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
              Funkrufname / Fahrzeugname
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={64}
              value={callsign}
              onChange={(e) => setCallsign(e.target.value)}
              placeholder="z. B. Florian Köln 2 HLF 3"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Fahrzeugtyp</label>
            <input
              type="text"
              maxLength={48}
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value)}
              placeholder="HLF, TLF, DLK, ELW..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Wache</label>
            <input
              type="text"
              maxLength={64}
              value={station}
              onChange={(e) => setStation(e.target.value)}
              placeholder="Feuerwache 2"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Besatzung</label>
            <input
              type="text"
              maxLength={16}
              value={crewSize}
              onChange={(e) => setCrewSize(e.target.value)}
              placeholder="1/5"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as VehicleStatus)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="einsatzbereit">Einsatzbereit</option>
              <option value="im_einsatz">Im Einsatz</option>
              <option value="ausser_dienst">Außer Dienst</option>
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-6 flex justify-end pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{submitting ? 'Wird gespeichert...' : 'Fahrzeug anlegen'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Suche & Fahrzeugliste */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-sm">
          <Search className="w-4 h-4 text-slate-600 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Funkrufname, Typ oder Wache suchen..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
        <div className="text-xs text-slate-600 dark:text-slate-400 font-mono">
          {vehicles.length} Fahrzeug(e) im Fuhrpark
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Truck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>Hinterlegte Fahrzeuge ({filtered.length})</span>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-600 dark:text-slate-400">Fahrzeuge werden geladen...</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-600 dark:text-slate-400">
            Keine Fahrzeuge gefunden. Lege oben dein erstes Fahrzeug an.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50/60 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-5 font-medium">Funkrufname</th>
                  <th className="py-3 px-4 font-medium">Typ</th>
                  <th className="py-3 px-4 font-medium">Wache</th>
                  <th className="py-3 px-4 font-medium">Besatzung</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Aktionen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((v) => {
                  const isEditing = editingId === v.id;
                  return (
                    <tr key={v.id} className="hover:bg-slate-200/30 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-5 font-medium text-slate-900 dark:text-white">
                        {isEditing ? (
                          <input
                            type="text"
                            maxLength={64}
                            value={editCallsign}
                            onChange={(e) => setEditCallsign(e.target.value)}
                            className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-white"
                          />
                        ) : (
                          v.callsign
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                        {isEditing ? (
                          <input
                            type="text"
                            maxLength={48}
                            value={editType}
                            onChange={(e) => setEditType(e.target.value)}
                            className="w-28 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-white"
                          />
                        ) : (
                          v.vehicleType || '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                        {isEditing ? (
                          <input
                            type="text"
                            maxLength={64}
                            value={editStation}
                            onChange={(e) => setEditStation(e.target.value)}
                            className="w-36 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-white"
                          />
                        ) : (
                          v.station || '—'
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                        {isEditing ? (
                          <input
                            type="text"
                            maxLength={16}
                            value={editCrew}
                            onChange={(e) => setEditCrew(e.target.value)}
                            className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        ) : (
                          v.crewSize || '—'
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {isEditing ? (
                          <select
                            value={editStatus}
                            onChange={(e) => setEditStatus(e.target.value as VehicleStatus)}
                            className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="einsatzbereit">Einsatzbereit</option>
                            <option value="im_einsatz">Im Einsatz</option>
                            <option value="ausser_dienst">Außer Dienst</option>
                          </select>
                        ) : (
                          <span
                            className={
                              v.status === 'einsatzbereit'
                                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                : v.status === 'im_einsatz'
                                ? 'text-amber-600 dark:text-amber-400 font-medium'
                                : 'text-red-600 dark:text-red-400 font-medium'
                            }
                          >
                            {STATUS_LABELS[v.status] || v.status}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap space-x-1.5">
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void saveEdit(v.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-[11px] font-semibold text-white"
                            >
                              <Check className="w-3 h-3" />
                              <span>Speichern</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-300"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => startEdit(v)}
                              title="Fahrzeug bearbeiten"
                              className="p-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(v.id)}
                              title="Fahrzeug entfernen"
                              className="p-1.5 rounded border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-800 dark:text-red-300 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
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
    </div>
  );
};
