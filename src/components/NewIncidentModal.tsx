import React, { useState } from 'react';
import { X } from 'lucide-react';
import { COLOGNE_KEYWORDS } from '../data/gtaPresets';

import type { DutyUser } from './RpLoginModal';

interface NewIncidentModalProps {
  rpUserLabel?: string;
  registeredUsers?: Array<DutyUser & { clockedIn?: boolean }>;
  onClose: () => void;
  onCreate: (data: {
    incidentNumber: string;
    keyword: string;
    location: string;
    supervisor: string;
    radioChannel: string;
  }) => void;
}

export const NewIncidentModal: React.FC<NewIncidentModalProps> = ({
  rpUserLabel,
  registeredUsers = [],
  onClose,
  onCreate,
}) => {
  const [incidentNumber, setIncidentNumber] = useState('');
  const [location, setLocation] = useState('');
  const [keyword, setKeyword] = useState(COLOGNE_KEYWORDS[0]);
  const [supervisor, setSupervisor] = useState('');
  const [radioChannel, setRadioChannel] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim() || !keyword.trim() || !incidentNumber.trim() || !supervisor.trim() || !radioChannel.trim()) {
      return;
    }
    onCreate({
      incidentNumber: incidentNumber.trim(),
      keyword: keyword.trim(),
      location: location.trim(),
      supervisor: supervisor.trim(),
      radioChannel: radioChannel.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Neuen Atemschutzeinsatz anlegen
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Einsatzdaten für die Berufsfeuerwehr Köln manuell erfassen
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
                Einsatzadresse / Objekt
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="z. B. Uniklinik Köln, Bettenhaus 2. OG"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Einsatzstichwort
              </label>
              <select
                required
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {COLOGNE_KEYWORDS.map((kw) => (
                  <option key={kw} value={kw}>
                    {kw}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Einsatznummer
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={incidentNumber}
                onChange={(e) => setIncidentNumber(e.target.value)}
                placeholder="z. B. BFK-2026-0412"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  ASÜ-Verantwortlicher
                </label>
                {rpUserLabel && !supervisor && (
                  <button
                    type="button"
                    onClick={() => setSupervisor(rpUserLabel)}
                    className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    RP-Name
                  </button>
                )}
              </div>
              <input
                type="text"
                required
                maxLength={80}
                list="rp-supervisors"
                value={supervisor}
                onChange={(e) => setSupervisor(e.target.value)}
                placeholder="z. B. BM Lukas Brenner"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <datalist id="rp-supervisors">
                {registeredUsers.map((u) => {
                  const full = `${u.rank ? `${u.rank} ` : ''}${u.rpName}`;
                  return (
                    <option key={u.id} value={full}>
                      {u.clockedIn ? 'Im Dienst' : 'Registriert'} {u.station ? `· ${u.station}` : ''}
                    </option>
                  );
                })}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Funkkanal / TMO
              </label>
              <input
                type="text"
                required
                maxLength={48}
                value={radioChannel}
                onChange={(e) => setRadioChannel(e.target.value)}
                placeholder="z. B. TMO 312"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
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
              Einsatz eröffnen
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
