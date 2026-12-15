import React from 'react';
import { Award, Check, Stethoscope } from 'lucide-react';
import {
  UKK_PRIMARY_QUALIFICATIONS,
  UKK_TRAINING_CERTIFICATES,
} from '../data/ukkQualifications';

interface UkkQualificationsEditorProps {
  primaryQualification: string;
  onChangePrimaryQualification: (val: string) => void;
  qualifications: string[];
  onChangeQualifications: (next: string[]) => void;
  rdTrainingValidUntil: string;
  onChangeRdTrainingValidUntil: (val: string) => void;
  lastRdTrainingDate: string;
  onChangeLastRdTrainingDate: (val: string) => void;
  compact?: boolean;
}

export const UkkQualificationsEditor: React.FC<UkkQualificationsEditorProps> = ({
  primaryQualification,
  onChangePrimaryQualification,
  qualifications,
  onChangeQualifications,
  rdTrainingValidUntil,
  onChangeRdTrainingValidUntil,
  lastRdTrainingDate,
  onChangeLastRdTrainingDate,
  compact = false,
}) => {
  const toggleCert = (cert: string) => {
    if (qualifications.includes(cert)) {
      onChangeQualifications(qualifications.filter((c) => c !== cert));
    } else {
      onChangeQualifications([...qualifications, cert]);
    }
  };

  return (
    <div className="rounded-lg border border-rose-300 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/15 p-3.5 space-y-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-rose-800 dark:text-rose-200">
        <Stethoscope className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
        <span>Rettungsdienstliche Ausbildungen & Qualifikationen (UKK)</span>
      </div>

      <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-3' : 'sm:grid-cols-3'} gap-2.5`}>
        <div>
          <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
            RD-Grundausbildung
          </label>
          <select
            value={primaryQualification}
            onChange={(e) => onChangePrimaryQualification(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
          >
            <option value="">— Bitte wählen —</option>
            {UKK_PRIMARY_QUALIFICATIONS.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
            RD-Fortbildung gültig bis
          </label>
          <input
            type="date"
            value={rdTrainingValidUntil}
            onChange={(e) => onChangeRdTrainingValidUntil(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
            Letzte RD-Fortbildung
          </label>
          <input
            type="date"
            value={lastRdTrainingDate}
            onChange={(e) => onChangeLastRdTrainingDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-700 dark:text-slate-300">
            <Award className="w-3 h-3 text-rose-600 dark:text-rose-400" />
            <span>Zusatz- & Fachausbildungen ({qualifications.length} gewählt)</span>
          </span>
          {qualifications.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeQualifications([])}
              className="text-[10px] text-slate-600 dark:text-slate-400 hover:text-rose-300"
            >
              Auswahl leeren
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {UKK_TRAINING_CERTIFICATES.map((cert) => {
            const active = qualifications.includes(cert);
            return (
              <button
                key={cert}
                type="button"
                onClick={() => toggleCert(cert)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-rose-500 bg-rose-500/20 text-rose-800 dark:text-rose-100'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 hover:dark:border-slate-600'
                }`}
              >
                {active && <Check className="w-3 h-3 text-rose-800 dark:text-rose-300 shrink-0" />}
                <span>{cert}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
