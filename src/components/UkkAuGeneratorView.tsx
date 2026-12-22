import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileText,
  Printer,
  RotateCcw,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import type { RpUser } from './RpLoginModal';
import {
  downloadAuCertificatePdf,
  formatGermanDateDisplay,
  toSixDateDigits,
  type AuCertificateData,
} from '../utils/auCertificatePdf';

interface UkkAuGeneratorViewProps {
  rpUser: RpUser | null;
}

function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(isoDate: string, days: number): string {
  const base = isoDate ? new Date(`${isoDate}T12:00:00`) : new Date();
  if (Number.isNaN(base.getTime())) return getTodayIso();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createInitialForm(rpUser: RpUser | null): AuCertificateData {
  const today = getTodayIso();
  return {
    patientName: '',
    birthDate: '',
    address: '',
    employerOrNote: '',
    issueDate: today,
    isInitial: true,
    isFollowUp: false,
    isWorkAccident: false,
    isReferredToDArzt: false,
    unfitSince: today,
    unfitUntil: addDaysIso(today, 3),
    diagnosedOn: today,
    clinicLine1: 'Unfallkliniken Köln (UKK)',
    clinicLine2: 'Zentrale Notaufnahme · Ambulanz',
    doctorName: rpUser?.rpName || '',
    doctorTitle: rpUser?.rank || 'Arzt vom Dienst',
    signatureText: rpUser?.rpName || '',
  };
}

export const UkkAuGeneratorView: React.FC<UkkAuGeneratorViewProps> = ({ rpUser }) => {
  const [form, setForm] = useState<AuCertificateData>(() => createInitialForm(rpUser));
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!rpUser) return;
    setForm((prev) => {
      const nextDoctorName = prev.doctorName || rpUser.rpName || '';
      const nextDoctorTitle =
        prev.doctorTitle === 'Arzt vom Dienst' && rpUser.rank ? rpUser.rank : prev.doctorTitle;
      const nextSignature = prev.signatureText || rpUser.rpName || '';
      if (
        nextDoctorName === prev.doctorName &&
        nextDoctorTitle === prev.doctorTitle &&
        nextSignature === prev.signatureText
      ) {
        return prev;
      }
      return {
        ...prev,
        doctorName: nextDoctorName,
        doctorTitle: nextDoctorTitle,
        signatureText: nextSignature,
      };
    });
  }, [rpUser?.rpName, rpUser?.rank]);

  const sinceDigits = useMemo(() => toSixDateDigits(form.unfitSince), [form.unfitSince]);
  const untilDigits = useMemo(() => toSixDateDigits(form.unfitUntil), [form.unfitUntil]);
  const diagnosedDigits = useMemo(() => toSixDateDigits(form.diagnosedOn), [form.diagnosedOn]);

  const updateField = <K extends keyof AuCertificateData>(key: K, value: AuCertificateData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (downloadNotice) setDownloadNotice(null);
  };

  const handleReset = () => {
    const today = getTodayIso();
    setForm({
      patientName: '',
      birthDate: '',
      address: '',
      employerOrNote: '',
      issueDate: today,
      isInitial: true,
      isFollowUp: false,
      isWorkAccident: false,
      isReferredToDArzt: false,
      unfitSince: '',
      unfitUntil: '',
      diagnosedOn: today,
      clinicLine1: 'Unfallkliniken Köln (UKK)',
      clinicLine2: 'Zentrale Notaufnahme · Ambulanz',
      doctorName: rpUser?.rpName || '',
      doctorTitle: rpUser?.rank || 'Arzt vom Dienst',
      signatureText: rpUser?.rpName || '',
    });
    setDownloadNotice(null);
  };

  const handleFillSelfDoctor = () => {
    if (!rpUser) return;
    setForm((prev) => ({
      ...prev,
      doctorName: rpUser.rpName,
      doctorTitle: rpUser.rank || prev.doctorTitle,
      signatureText: rpUser.rpName,
    }));
  };

  const handleDownloadPdf = () => {
    downloadAuCertificatePdf(form);
    setDownloadNotice('AU-Bescheinigung wurde als PDF heruntergeladen.');
  };

  const renderDigitRow = (digits: [string, string, string, string, string, string]) => (
    <div className="grid grid-cols-6 w-[144px] sm:w-[162px] h-8 bg-[#fafaf8] border border-[#c4242c] shrink-0">
      {digits.map((digit, idx) => {
        const isGroupBorder = idx === 1 || idx === 3;
        return (
          <div
            key={idx}
            className="relative flex items-center justify-center font-mono text-sm font-bold text-slate-900 tabular-nums"
          >
            <span>{digit}</span>
            {idx < 5 && (
              <span
                aria-hidden="true"
                className={`absolute right-0 bottom-0 w-px bg-[#c4242c] ${
                  isGroupBorder ? 'h-3' : 'h-1.5'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="no-print rounded-xl border border-rose-300/70 dark:border-rose-900/60 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono text-rose-600 dark:text-rose-400">
            <Stethoscope className="w-4 h-4" />
            <span>Unfallkliniken Köln (UKK) · Fiktiv für GTA Roleplay</span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            AU-Generator (Arbeitsunfähigkeitsbescheinigung)
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
            Erstelle eine fiktive Arbeitsunfähigkeitsbescheinigung im klassischen gelben Stil für das GTA Roleplay (ohne Krankenkassenangaben, mit sichtbarem RP-Hinweis) und lade sie direkt als PDF herunter.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Felder leeren</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Drucken</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Als PDF herunterladen</span>
          </button>
        </div>
      </section>

      {downloadNotice && (
        <div className="no-print rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {downloadNotice}
        </div>
      )}

      {/* Main Split: Form Inputs (Left) + Live AU Slip Preview (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-[380px_minmax(0,1fr)] gap-5 items-start">
        {/* Eingabeformular */}
        <section className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Angaben zur Bescheinigung
              </h2>
            </div>
            {rpUser && (
              <button
                type="button"
                onClick={handleFillSelfDoctor}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap shrink-0"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Mich als Arzt</span>
              </button>
            )}
          </div>

          {/* Patient */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Patientendaten (ohne Krankenkasse)
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Name, Vorname des Patienten
              </label>
              <input
                type="text"
                maxLength={80}
                value={form.patientName}
                onChange={(e) => updateField('patientName', e.target.value)}
                placeholder="z. B. Mustermann, Max"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Geboren am
                </label>
                <input
                  type="date"
                  value={form.birthDate}
                  onChange={(e) => updateField('birthDate', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Ausstellungsdatum
                </label>
                <input
                  type="date"
                  value={form.issueDate}
                  onChange={(e) => updateField('issueDate', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Anschrift / Ort (optional)
                </label>
                <input
                  type="text"
                  maxLength={90}
                  value={form.address}
                  onChange={(e) => updateField('address', e.target.value)}
                  placeholder="z. B. Domstadt Köln"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Arbeitgeber / Bereich (optional)
                </label>
                <input
                  type="text"
                  maxLength={70}
                  value={form.employerOrNote}
                  onChange={(e) => updateField('employerOrNote', e.target.value)}
                  placeholder="z. B. Berufsfeuerwehr Köln"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>
          </div>

          {/* Art der Bescheinigung */}
          <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Art der Bescheinigung
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isInitial}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm((prev) => ({
                      ...prev,
                      isInitial: checked,
                      isFollowUp: checked ? false : prev.isFollowUp,
                    }));
                  }}
                  className="accent-rose-600"
                />
                <span className="text-slate-800 dark:text-slate-200">Erstbescheinigung</span>
              </label>

              <label className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isFollowUp}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm((prev) => ({
                      ...prev,
                      isFollowUp: checked,
                      isInitial: checked ? false : prev.isInitial,
                    }));
                  }}
                  className="accent-rose-600"
                />
                <span className="text-slate-800 dark:text-slate-200">Folgebescheinigung</span>
              </label>

              <label className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isWorkAccident}
                  onChange={(e) => updateField('isWorkAccident', e.target.checked)}
                  className="accent-rose-600"
                />
                <span className="text-slate-800 dark:text-slate-200">Arbeitsunfall / BK</span>
              </label>

              <label className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isReferredToDArzt}
                  onChange={(e) => updateField('isReferredToDArzt', e.target.checked)}
                  className="accent-rose-600"
                />
                <span className="text-slate-800 dark:text-slate-200">Durchgangsarzt</span>
              </label>
            </div>
          </div>

          {/* Zeitraum */}
          <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Zeitraum der Arbeitsunfähigkeit
              </div>
              <div className="flex items-center gap-1 text-[11px]">
                {[3, 5, 7].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => {
                      const base = form.unfitSince || getTodayIso();
                      setForm((prev) => ({
                        ...prev,
                        unfitSince: base,
                        unfitUntil: addDaysIso(base, days),
                      }));
                    }}
                    className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 hover:border-rose-500 text-slate-700 dark:text-slate-300"
                  >
                    +{days} T
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  AU seit
                </label>
                <input
                  type="date"
                  value={form.unfitSince}
                  onChange={(e) => updateField('unfitSince', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Bis einschl.
                </label>
                <input
                  type="date"
                  value={form.unfitUntil}
                  onChange={(e) => updateField('unfitUntil', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Festgestellt am
                </label>
                <input
                  type="date"
                  value={form.diagnosedOn}
                  onChange={(e) => updateField('diagnosedOn', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>
          </div>

          {/* Arztstempel & Unterschrift */}
          <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Klinikstempel &amp; Unterschrift
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Klinik
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={form.clinicLine1}
                  onChange={(e) => updateField('clinicLine1', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Abteilung
                </label>
                <input
                  type="text"
                  maxLength={48}
                  value={form.clinicLine2}
                  onChange={(e) => updateField('clinicLine2', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Behandelnder Arzt
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={form.doctorName}
                  onChange={(e) => updateField('doctorName', e.target.value)}
                  placeholder="z. B. Dr. med. Raiko Kiesel"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Funktion / Titel
                </label>
                <input
                  type="text"
                  maxLength={44}
                  value={form.doctorTitle}
                  onChange={(e) => updateField('doctorTitle', e.target.value)}
                  placeholder="z. B. Oberarzt · Notaufnahme"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                Unterschrift (Schreibschrift-Darstellung)
              </label>
              <input
                type="text"
                maxLength={40}
                value={form.signatureText}
                onChange={(e) => updateField('signatureText', e.target.value)}
                placeholder="z. B. Dr. R. Kiesel"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>
          </div>
        </section>

        {/* Live-Vorschau des gelben AU-Scheins */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 space-y-3 overflow-x-auto">
          <div className="no-print flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Live-Vorschau · DIN A5 Querformat (PDF-Ansicht)</span>
            <span className="font-mono text-[11px] text-rose-600 dark:text-rose-400">
              Fiktiv für GTA Roleplay
            </span>
          </div>

          {/* Classic yellow AU slip card */}
          <div className="relative mx-auto w-full min-w-[660px] max-w-[820px] rounded-sm border border-[#d6cc76] bg-[#f6f2a2] text-[#c4242c] shadow-md overflow-hidden select-none">
            {/* Subtle diagonal RP watermark */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
            >
              <span className="rotate-[-20deg] text-3xl sm:text-4xl font-bold tracking-widest text-[#d4c86a]/65 whitespace-nowrap">
                FIKTIV FÜR GTA ROLEPLAY
              </span>
            </div>

            <div className="relative z-10 flex p-4 sm:p-5 gap-3">
              {/* Linker Lochrand + vertikaler Hinweistext */}
              <div className="w-6 shrink-0 flex flex-col items-center justify-between py-5">
                <span className="w-3 h-3 rounded-full bg-[#c4242c]" aria-hidden="true" />
                <div className="flex-1 flex items-center justify-center">
                  <span className="[writing-mode:vertical-rl] rotate-180 text-[12px] font-bold tracking-tight text-[#c4242c] whitespace-nowrap">
                    Bitte sofort dem Arbeitgeber vorlegen !
                  </span>
                </div>
                <span className="w-3 h-3 rounded-full bg-[#c4242c]" aria-hidden="true" />
              </div>

              {/* Hauptbereich (2 Spalten wie Vorlage) */}
              <div className="flex-1 min-w-0 space-y-4">
                {/* Obere Reihe: Patientenkasten (links, ohne Krankenkasse) + Titel & RP-Hinweis (rechts) */}
                <div className="grid grid-cols-[1.45fr_1fr] gap-5 items-stretch">
                  {/* Patientenkasten */}
                  <div className="bg-[#f9fafb] border border-[#c4242c] flex flex-col justify-between">
                    {/* Kopfzeile statt Krankenkassen-Auswahl */}
                    <div className="border-b border-[#c4242c] bg-[#fdf2f2] px-2.5 py-1.5 text-center text-[10px] font-bold tracking-wide text-[#c4242c]">
                      UNFALLKLINIKEN KÖLN (UKK) · FIKTIV FÜR GTA ROLEPLAY
                    </div>

                    {/* Name, Anschrift, Geburtsdatum */}
                    <div className="p-2.5 flex-1 min-h-[104px] flex flex-col justify-between">
                      <div>
                        <div className="text-[10px] text-[#c4242c]">Name, Vorname des Patienten</div>
                        <div className="mt-1 text-base font-bold text-slate-900 leading-snug break-words">
                          {form.patientName.trim() || '—'}
                        </div>
                        {form.address.trim() && (
                          <div className="mt-1 text-xs text-slate-700 leading-snug break-words">
                            {form.address.trim()}
                          </div>
                        )}
                      </div>

                      <div className="flex justify-end items-baseline gap-2 pt-2">
                        <span className="text-[10px] text-[#c4242c]">geb. am</span>
                        <span className="font-mono text-xs font-bold text-slate-900 tabular-nums min-w-[78px] text-right">
                          {formatGermanDateDisplay(form.birthDate) || '—'}
                        </span>
                      </div>
                    </div>

                    {/* Untere Zeile: Arbeitgeber + Ausstellungsdatum */}
                    <div className="grid grid-cols-[1.7fr_1fr] border-t border-[#c4242c]">
                      <div className="p-2 border-r border-[#c4242c]">
                        <div className="text-[9px] text-[#c4242c]">
                          Arbeitgeber / Bereich (optional)
                        </div>
                        <div className="text-xs font-medium text-slate-900 truncate mt-0.5">
                          {form.employerOrNote.trim() || '—'}
                        </div>
                      </div>
                      <div className="p-2">
                        <div className="text-[9px] text-[#c4242c]">Ausstellungsdatum</div>
                        <div className="font-mono text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                          {formatGermanDateDisplay(form.issueDate) || '—'}
                        </div>
                      </div>
                    </div>

                    {/* RP-Hinweis-Leiste */}
                    <div className="border-t border-[#c4242c] px-2.5 py-1 text-[9.5px] font-semibold text-[#a5222a]">
                      Fiktiv für GTA Roleplay · Keine amtliche oder rechtlich gültige Bescheinigung
                    </div>
                  </div>

                  {/* Rechte Kopfhälfte: Titel + RP-Hinweis */}
                  <div className="flex flex-col justify-between py-0.5">
                    <div>
                      <h2 className="text-[22px] font-extrabold leading-[1.1] text-[#c4242c] tracking-tight">
                        Arbeitsunfähigkeits-
                        <br />
                        bescheinigung
                      </h2>
                      <div className="mt-1.5 text-sm font-bold text-[#c4242c]">
                        zur Vorlage beim Arbeitgeber
                      </div>
                    </div>

                    <p className="text-[11px] leading-relaxed text-[#c4242c] mt-4">
                      Ausgestellt durch die Unfallkliniken Köln (UKK) im Rahmen des GTA Roleplay. Ohne Krankenkassenangabe.{' '}
                      <strong>Fiktiv für GTA Roleplay</strong> – kein rechtsgültiges Dokument.
                    </p>
                  </div>
                </div>

                {/* Untere Hälfte: Checkboxen & Datumsfelder (links) + Arztstempel (rechts) */}
                <div className="grid grid-cols-[1.45fr_1fr] gap-5 items-end">
                  <div className="space-y-3.5">
                    {/* 2x2 Checkboxen */}
                    <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 bg-[#fafaf8] border border-[#c4242c] flex items-center justify-center font-mono text-base font-bold text-slate-900 shrink-0">
                          {form.isInitial ? 'X' : ''}
                        </div>
                        <span className="text-xs font-bold text-[#c4242c]">Erstbescheinigung</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 bg-[#fafaf8] border border-[#c4242c] flex items-center justify-center font-mono text-base font-bold text-slate-900 shrink-0">
                          {form.isFollowUp ? 'X' : ''}
                        </div>
                        <span className="text-xs font-bold text-[#c4242c]">Folgebescheinigung</span>
                      </div>

                      <div className="flex items-start gap-2">
                        <div className="w-6 h-6 bg-[#fafaf8] border border-[#c4242c] flex items-center justify-center font-mono text-base font-bold text-slate-900 shrink-0">
                          {form.isWorkAccident ? 'X' : ''}
                        </div>
                        <span className="text-[11px] font-bold leading-tight text-[#c4242c]">
                          Arbeitsunfall, Arbeitsunfallfolgen, Berufskrankheit
                        </span>
                      </div>

                      <div className="flex items-start gap-2">
                        <div className="w-6 h-6 bg-[#fafaf8] border border-[#c4242c] flex items-center justify-center font-mono text-base font-bold text-slate-900 shrink-0">
                          {form.isReferredToDArzt ? 'X' : ''}
                        </div>
                        <span className="text-[11px] font-bold leading-tight text-[#c4242c]">
                          Dem Durchgangsarzt zugewiesen
                        </span>
                      </div>
                    </div>

                    {/* 3 Datumszeilen mit 6er Kästchen */}
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#c4242c]">Arbeitsunfähig seit</span>
                        {renderDigitRow(sinceDigits)}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold leading-tight text-[#c4242c]">
                          Voraussichtlich arbeitsunfähig
                          <br />
                          bis einschließlich
                        </span>
                        {renderDigitRow(untilDigits)}
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#c4242c]">Festgestellt am</span>
                        {renderDigitRow(diagnosedDigits)}
                      </div>
                    </div>
                  </div>

                  {/* Rechts unten: Klinikstempel & Unterschrift */}
                  <div className="space-y-1">
                    <div className="bg-[#f9fafb] border border-[#c4242c] p-3 h-[186px] flex flex-col justify-between">
                      {/* Blauer Klinikstempel */}
                      <div className="border border-[#264e91] px-2.5 py-2 text-center text-[#204484] space-y-0.5">
                        <div className="text-xs font-bold leading-tight truncate">
                          {form.clinicLine1.trim() || 'Unfallkliniken Köln (UKK)'}
                        </div>
                        <div className="text-[10px] leading-tight truncate">
                          {form.clinicLine2.trim() || 'Zentrale Notaufnahme · Ambulanz'}
                        </div>
                        <div className="text-[10.5px] font-semibold leading-tight truncate pt-0.5">
                          {[form.doctorTitle.trim(), form.doctorName.trim()]
                            .filter(Boolean)
                            .join(' · ') || 'Behandelnder Arzt UKK'}
                        </div>
                        <div className="text-[9px] tracking-wide opacity-80">
                          Fiktiv für GTA Roleplay
                        </div>
                      </div>

                      {/* Schreibschrift-Unterschrift */}
                      <div className="text-center py-1">
                        <span className="font-serif italic text-xl text-[#192a56] tracking-wide">
                          {form.signatureText.trim() || form.doctorName.trim() || ''}
                        </span>
                      </div>

                      <div className="text-[9.5px] text-[#c4242c]">
                        Klinikstempel / Unterschrift des Arztes
                      </div>
                    </div>

                    <div className="text-right text-[10px] font-bold text-[#c4242c]">
                      Fiktiv für GTA Roleplay · UKK Köln
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
