import React, { useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  Eraser,
  FileText,
  PenTool,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Type,
  UserCheck,
} from 'lucide-react';
import type { RpUser } from './RpLoginModal';
import type { Firefighter } from '../types/asu';
import {
  BF_KOELN_CREST_URL,
  createEmptyInspectionProtocol,
  downloadInspectionProtocolPdf,
  type InspectionProtocolData,
} from '../utils/inspectionProtocolPdf';

interface Sg1ProtocolGeneratorViewProps {
  rpUser?: RpUser | null;
  registeredUsers?: Array<{ rpName: string; rank?: string; serviceNumber?: string }>;
  firefighters?: Firefighter[];
  vehicleCallsigns?: string[];
}

function getTodayGermanDate(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  return `${d}.${m}.${y}`;
}

export const Sg1ProtocolGeneratorView: React.FC<Sg1ProtocolGeneratorViewProps> = ({
  rpUser = null,
  registeredUsers = [],
  firefighters = [],
  vehicleCallsigns = [],
}) => {
  // All user-editable fields start completely empty as requested
  const [data, setData] = useState<InspectionProtocolData>(() => createEmptyInspectionProtocol());
  const [signatureMode, setSignatureMode] = useState<'typed' | 'drawn'>('typed');
  const [downloading, setDownloading] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Signature drawing canvas
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);

  const staffNameOptions = useMemo(() => {
    const names = new Set<string>();
    for (const u of registeredUsers) {
      if (u.rpName) names.add(u.rpName);
    }
    for (const ff of firefighters) {
      if (ff.name) names.add(ff.name);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'de-DE'));
  }, [registeredUsers, firefighters]);

  const updateInfoRow = (id: string, field: 'label' | 'value', val: string) => {
    setData((prev) => ({
      ...prev,
      infoRows: prev.infoRows.map((row) => (row.id === id ? { ...row, [field]: val } : row)),
    }));
  };

  const addInfoRow = () => {
    setData((prev) => ({
      ...prev,
      infoRows: [
        ...prev.infoRows,
        { id: `info_custom_${Date.now().toString(36)}`, label: '', value: '' },
      ],
    }));
  };

  const removeInfoRow = (id: string) => {
    setData((prev) => ({
      ...prev,
      infoRows: prev.infoRows.filter((row) => row.id !== id),
    }));
  };

  const updatePersonnelRow = (
    id: string,
    field: 'funktion' | 'name' | 'fahrzeug' | 'dienstnummer',
    val: string
  ) => {
    setData((prev) => ({
      ...prev,
      personnelRows: prev.personnelRows.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, [field]: val };
        // Convenience: if user selects a registered colleague by name and serviceNumber is empty, auto-fill serviceNumber
        if (field === 'name' && !row.dienstnummer.trim()) {
          const matched = registeredUsers.find(
            (u) => u.rpName.toLowerCase() === val.trim().toLowerCase()
          );
          if (matched?.serviceNumber) {
            next.dienstnummer = matched.serviceNumber;
          }
        }
        return next;
      }),
    }));
  };

  const addPersonnelRow = () => {
    setData((prev) => ({
      ...prev,
      personnelRows: [
        ...prev.personnelRows,
        {
          id: `pers_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
          funktion: '',
          name: '',
          fahrzeug: '',
          dienstnummer: '',
        },
      ],
    }));
  };

  const removePersonnelRow = (id: string) => {
    setData((prev) => {
      if (prev.personnelRows.length <= 1) return prev;
      return {
        ...prev,
        personnelRows: prev.personnelRows.filter((row) => row.id !== id),
      };
    });
  };

  const handleInsertTodayDate = () => {
    updateInfoRow('info_datum', 'value', getTodayGermanDate());
  };

  const handleFillMyAuthorData = () => {
    if (!rpUser) return;
    const displayName = rpUser.serviceNumber
      ? `${rpUser.rpName} (${rpUser.serviceNumber})`
      : rpUser.rpName;
    const initialsSig = (() => {
      const parts = rpUser.rpName.trim().split(/\s+/);
      if (parts.length >= 2) {
        return `${parts[0][0]}.${parts.slice(1).join(' ')}`;
      }
      return rpUser.rpName;
    })();
    setData((prev) => ({
      ...prev,
      authorNameAndNumber: displayName,
      authorRank: rpUser.rank || prev.authorRank,
      signatureText: signatureMode === 'typed' ? initialsSig : prev.signatureText,
    }));
  };

  const handleResetAll = () => {
    setData(createEmptyInspectionProtocol());
    clearSignatureCanvas();
    setConfirmReset(false);
    setNotice('Alle Felder wurden vollständig geleert.');
  };

  // Signature pad pointer handlers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleSigPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    isDrawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handleSigPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handleSigPointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    setData((prev) => ({ ...prev, signatureDataUrl: dataUrl }));
  };

  const clearSignatureCanvas = () => {
    const canvas = sigCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setData((prev) => ({ ...prev, signatureDataUrl: '' }));
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setNotice(null);
    try {
      await downloadInspectionProtocolPdf(data);
      setNotice('Begehungsprotokoll wurde als PDF heruntergeladen.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
            Sachgebiet 1 · Vorbeugende Gefahrenabwehr &amp; Feuerwehrschule
          </div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
            Protokollgenerator · Brandschutztechnische Begehung
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-3xl">
            Offizielle 2-seitige Protokollvorlage der Berufsfeuerwehr Domstadt Köln. Alle Eingabefelder starten leer, lassen sich komplett in der App ausfüllen und direkt als druckfertiges PDF herunterladen.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {confirmReset ? (
            <span className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleResetAll}
                className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white"
              >
                Alles leeren?
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300"
              >
                Nein
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Alle Felder leeren</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Drucken</span>
          </button>

          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadPdf()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-xs font-semibold text-white transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>{downloading ? 'Erstellt PDF…' : 'Als PDF herunterladen'}</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3 print:hidden">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="underline shrink-0">
            OK
          </button>
        </div>
      )}

      {/* Datalists for optional quick autocomplete */}
      <datalist id="sg1-protocol-staff-list">
        {staffNameOptions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id="sg1-protocol-vehicle-list">
        {vehicleCallsigns.map((cs) => (
          <option key={cs} value={cs} />
        ))}
      </datalist>

      {/* Main Split Workspace: Left Form Editor, Right Live 2-Page A4 Preview */}
      <div className="grid grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_560px] gap-6 items-start">
        {/* LEFT: Editable Form */}
        <div className="space-y-5 print:hidden">
          {/* Section 1: Informationen */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  1. Informationen (Seite 1)
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleInsertTodayDate}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                >
                  <Calendar className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  <span>Heutiges Datum</span>
                </button>
                <button
                  type="button"
                  onClick={addInfoRow}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                >
                  <Plus className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>Zeile</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {data.infoRows.map((row, idx) => (
                <div
                  key={row.id}
                  className="grid grid-cols-1 sm:grid-cols-[200px_minmax(0,1fr)_auto] gap-2 items-center"
                >
                  <input
                    type="text"
                    value={row.label}
                    onChange={(e) => updateInfoRow(row.id, 'label', e.target.value)}
                    placeholder={`Zusatzfeld ${idx + 1} (Bezeichnung)`}
                    aria-label={`Feldbezeichnung ${idx + 1}`}
                    className={`w-full rounded-lg border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                      row.lockedLabel
                        ? 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 font-semibold text-slate-900 dark:text-slate-100'
                        : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-medium text-slate-800 dark:text-slate-200'
                    }`}
                  />
                  <input
                    type="text"
                    value={row.value}
                    onChange={(e) => updateInfoRow(row.id, 'value', e.target.value)}
                    placeholder={
                      row.id === 'info_firma'
                        ? 'Firmenname eingeben...'
                        : row.id === 'info_gebaeude'
                        ? 'Gebäude / Nutzung eingeben...'
                        : row.id === 'info_datum'
                        ? 'z. B. 20.12.2026'
                        : row.id === 'info_ansprechpartner'
                        ? 'Ansprechpartner vor Ort...'
                        : row.id === 'info_begehungsgrund'
                        ? 'z. B. BSK / Brandschutzschau...'
                        : 'Wert eingeben (leer = freie Tabellenzeile im PDF)'
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  {!row.lockedLabel ? (
                    <button
                      type="button"
                      onClick={() => removeInfoRow(row.id)}
                      title="Zusatzzeile entfernen"
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <span className="hidden sm:block w-8" />
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Section 2: Eingesetztes Personal und Fahrzeuge */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                2. Eingesetztes Personal und Fahrzeuge (Seite 2)
              </h3>
              <button
                type="button"
                onClick={addPersonnelRow}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300"
              >
                <Plus className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>Zeile hinzufügen</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                    <th className="py-2 pr-2 font-semibold">Funktion</th>
                    <th className="py-2 px-2 font-semibold">Name</th>
                    <th className="py-2 px-2 font-semibold">Fahrzeug</th>
                    <th className="py-2 px-2 font-semibold">Dienstnummer</th>
                    <th className="py-2 pl-1 w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {data.personnelRows.map((row) => (
                    <tr key={row.id}>
                      <td className="py-1.5 pr-2">
                        <input
                          type="text"
                          value={row.funktion}
                          onChange={(e) =>
                            updatePersonnelRow(row.id, 'funktion', e.target.value)
                          }
                          placeholder="z. B. Brandschutzkontrolleur"
                          className="w-full min-w-[130px] rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          list="sg1-protocol-staff-list"
                          value={row.name}
                          onChange={(e) => updatePersonnelRow(row.id, 'name', e.target.value)}
                          placeholder="Name"
                          className="w-full min-w-[130px] rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          list="sg1-protocol-vehicle-list"
                          value={row.fahrzeug}
                          onChange={(e) =>
                            updatePersonnelRow(row.id, 'fahrzeug', e.target.value)
                          }
                          placeholder="z. B. MZF / KdoW"
                          className="w-full min-w-[100px] rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="text"
                          value={row.dienstnummer}
                          onChange={(e) =>
                            updatePersonnelRow(row.id, 'dienstnummer', e.target.value)
                          }
                          placeholder="DNr."
                          className="w-full min-w-[80px] rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </td>
                      <td className="py-1.5 pl-1 text-right">
                        {data.personnelRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removePersonnelRow(row.id)}
                            title="Zeile entfernen"
                            className="p-1.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 3: Bericht */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-3">
              3. Bericht (Seite 2)
            </h3>
            <textarea
              rows={8}
              value={data.bericht}
              onChange={(e) => setData((prev) => ({ ...prev, bericht: e.target.value }))}
              placeholder="Begehungsbericht, Feststellungen (Feuerlöscher, Sprinkleranlagen, Flucht- & Rettungswege, Sammelplatz, Mängel, Auflagen) hier eintragen..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </section>

          {/* Section 4: Abschluss & Unterschrift */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Abschluss, Verfasser &amp; Unterschrift
              </h3>
              {rpUser && (
                <button
                  type="button"
                  onClick={handleFillMyAuthorData}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-[11px] font-medium text-emerald-800 dark:text-emerald-200"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Eigene Daten eintragen</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Name &amp; Dienstnummer
                </label>
                <input
                  type="text"
                  value={data.authorNameAndNumber}
                  onChange={(e) =>
                    setData((prev) => ({ ...prev, authorNameAndNumber: e.target.value }))
                  }
                  placeholder="z. B. Max Mustermann (103)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Dienstgrad
                </label>
                <input
                  type="text"
                  value={data.authorRank}
                  onChange={(e) => setData((prev) => ({ ...prev, authorRank: e.target.value }))}
                  placeholder="z. B. Brandoberinspektor Anwärter"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Grußformel
                </label>
                <input
                  type="text"
                  value={data.greetingLine}
                  onChange={(e) => setData((prev) => ({ ...prev, greetingLine: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Sachgebiet (Zeile 1)
                </label>
                <input
                  type="text"
                  value={data.departmentLine1}
                  onChange={(e) =>
                    setData((prev) => ({ ...prev, departmentLine1: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Sachgebiet (Zeile 2)
              </label>
              <input
                type="text"
                value={data.departmentLine2}
                onChange={(e) =>
                  setData((prev) => ({ ...prev, departmentLine2: e.target.value }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            {/* Signature Mode Toggle: Typed Cursive or Drawn Canvas */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Unterschrift (rechts neben dem Verfasser)
                </span>
                <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setSignatureMode('typed');
                      clearSignatureCanvas();
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                      signatureMode === 'typed'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Type className="w-3 h-3" />
                    <span>Tippen</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSignatureMode('drawn')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium transition-colors ${
                      signatureMode === 'drawn'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <PenTool className="w-3 h-3" />
                    <span>Zeichnen</span>
                  </button>
                </div>
              </div>

              {signatureMode === 'typed' ? (
                <input
                  type="text"
                  value={data.signatureText}
                  onChange={(e) =>
                    setData((prev) => ({
                      ...prev,
                      signatureText: e.target.value,
                      signatureDataUrl: '',
                    }))
                  }
                  placeholder="Unterschrift eintippen (z. B. M. Mustermann) – erscheint handschriftlich im PDF"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              ) : (
                <div className="space-y-1.5">
                  <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white overflow-hidden">
                    <canvas
                      ref={sigCanvasRef}
                      width={520}
                      height={140}
                      onPointerDown={handleSigPointerDown}
                      onPointerMove={handleSigPointerMove}
                      onPointerUp={handleSigPointerUp}
                      onPointerCancel={handleSigPointerUp}
                      className="w-full h-28 touch-none cursor-crosshair block"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Mit Maus oder Finger unterschreiben</span>
                    <button
                      type="button"
                      onClick={clearSignatureCanvas}
                      className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:underline"
                    >
                      <Eraser className="w-3 h-3" />
                      <span>Unterschrift löschen</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* RIGHT: Live 2-Page A4 Document Preview (Faithful to Attached PDF) */}
        <div className="space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 print:hidden">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Live-Vorschau (Original-Layout · 2 Seiten A4)
            </span>
            <span className="font-mono text-[11px]">PDF-Download = exakt diese Vorlage</span>
          </div>

          {/* PAGE 1 PREVIEW */}
          <article className="bg-white text-slate-950 rounded-lg border border-slate-300 shadow-lg p-7 sm:p-9 aspect-[210/297] flex flex-col font-serif text-[11px] leading-snug print:shadow-none print:border-0 print:break-after-page">
            {/* Top-left header */}
            <div className="space-y-1">
              <img
                src={BF_KOELN_CREST_URL}
                alt="Wappen Berufsfeuerwehr Domstadt Köln"
                className="w-11 h-13 object-contain"
              />
              <div className="text-[10.5px] leading-tight text-slate-900">
                <div>Berufsfeuerwehr Domstadt Köln</div>
                <div>Protokoll Brandschutztechnische Begehung</div>
              </div>
            </div>

            {/* Large centered crest */}
            <div className="flex justify-center mt-2">
              <img
                src={BF_KOELN_CREST_URL}
                alt="Wappen Berufsfeuerwehr Domstadt Köln"
                className="w-24 h-28 object-contain"
              />
            </div>

            {/* Title + Blue Divider + Subtitle */}
            <div className="mt-4 text-center">
              <h1 className="font-sans text-[22px] font-normal tracking-tight text-[#1F4E79]">
                Begehungsprotokoll
              </h1>
              <div className="h-[1.5px] bg-[#5B9BD5] my-2" />
              <div className="text-[10.5px] text-slate-900 space-y-0.5 mt-2">
                <div>
                  Protokoll über eine Brandschutztechnische Begehung der Berufsfeuerwehr Köln
                </div>
                <div>Bericht zur Ablage Berufsfeuerwehr und Inhaber</div>
              </div>
            </div>

            {/* 1. Informationen */}
            <div className="mt-6">
              <h2 className="font-sans text-[12px] font-bold text-[#8B1E1E] mb-1">
                1. Informationen
              </h2>
              <table className="w-full border-collapse border border-slate-800 text-[10.5px]">
                <tbody>
                  {data.infoRows.map((row) => (
                    <tr key={row.id}>
                      <td className="w-[48%] border border-slate-800 px-2 py-1.5 font-bold align-top min-h-[24px] h-6">
                        {row.label || '\u00A0'}
                      </td>
                      <td className="w-[52%] border border-slate-800 px-2 py-1.5 align-top break-words h-6">
                        {row.value || '\u00A0'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          {/* PAGE 2 PREVIEW */}
          <article className="bg-white text-slate-950 rounded-lg border border-slate-300 shadow-lg p-7 sm:p-9 aspect-[210/297] flex flex-col font-serif text-[11px] leading-snug print:shadow-none print:border-0">
            {/* Top-left header */}
            <div className="space-y-1">
              <img
                src={BF_KOELN_CREST_URL}
                alt="Wappen Berufsfeuerwehr Domstadt Köln"
                className="w-11 h-13 object-contain"
              />
              <div className="text-[10.5px] leading-tight text-slate-900">
                <div>Berufsfeuerwehr Domstadt Köln</div>
                <div>Protokoll Brandschutztechnische Begehung</div>
              </div>
            </div>

            {/* 2. Eingesetztes Personal und Fahrzeuge */}
            <div className="mt-4">
              <h2 className="font-sans text-[12px] font-bold text-[#8B1E1E] mb-1">
                2. Eingesetztes Personal und Fahrzeuge
              </h2>
              <table className="w-full border-collapse border border-slate-800 text-[10.5px]">
                <thead>
                  <tr>
                    <th className="w-[25%] border border-slate-800 px-2 py-1.5 text-left font-bold">
                      Funktion
                    </th>
                    <th className="w-[26%] border border-slate-800 px-2 py-1.5 text-left font-bold">
                      Name
                    </th>
                    <th className="w-[24%] border border-slate-800 px-2 py-1.5 text-left font-bold">
                      Fahrzeug
                    </th>
                    <th className="w-[25%] border border-slate-800 px-2 py-1.5 text-left font-bold">
                      Dienstnummer
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.personnelRows.map((row) => (
                    <tr key={row.id}>
                      <td className="border border-slate-800 px-2 py-1.5 h-6 break-words">
                        {row.funktion || '\u00A0'}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 h-6 break-words">
                        {row.name || '\u00A0'}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 h-6 break-words">
                        {row.fahrzeug || '\u00A0'}
                      </td>
                      <td className="border border-slate-800 px-2 py-1.5 h-6 break-words">
                        {row.dienstnummer || '\u00A0'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 3. Bericht */}
            <div className="mt-7 flex-1 min-h-[120px]">
              <h2 className="font-sans text-[12px] font-bold text-[#8B1E1E] mb-1.5">
                3. Bericht
              </h2>
              <div className="text-[10.5px] whitespace-pre-wrap break-words text-slate-900 leading-relaxed">
                {data.bericht || '\u00A0'}
              </div>
            </div>

            {/* Closing & Signature Block */}
            <div className="mt-6 pt-2 grid grid-cols-[minmax(0,1fr)_160px] gap-4 items-start text-[10.5px] text-slate-900">
              <div className="space-y-1.5">
                <div>{data.greetingLine || '\u00A0'}</div>
                <div className="pt-1">{data.authorNameAndNumber || '\u00A0'}</div>
                <div>{data.authorRank || '\u00A0'}</div>
                <div className="pt-1 leading-tight">
                  <div>{data.departmentLine1 || '\u00A0'}</div>
                  <div>{data.departmentLine2 || '\u00A0'}</div>
                </div>
              </div>
              <div className="pt-5 flex items-center justify-start min-h-[48px]">
                {data.signatureDataUrl ? (
                  <img
                    src={data.signatureDataUrl}
                    alt="Unterschrift"
                    className="max-h-12 max-w-[150px] object-contain"
                  />
                ) : data.signatureText.trim() ? (
                  <span className="text-xl italic text-slate-900 leading-none select-none font-['Segoe_Script','Bradley_Hand','Brush_Script_MT','Apple_Chancery',Georgia,cursive]">
                    {data.signatureText}
                  </span>
                ) : null}
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};
