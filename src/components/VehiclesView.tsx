import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Truck,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  getAutoVehicleGraphic,
  getVehicleGraphic,
  VEHICLE_GRAPHIC_PRESETS,
  type VehicleGraphicMode,
} from '../utils/vehicleGraphics';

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
  graphicMode?: VehicleGraphicMode;
  graphicSrc?: string;
  graphicLabel?: string;
  category?: string;
  chassis?: string;
  waterTankLiters?: string;
  equipment?: string;
  notes?: string;
}

export interface VehicleUpsertPayload {
  callsign: string;
  vehicleType: string;
  station: string;
  crewSize: string;
  status: VehicleStatus;
  graphicMode?: VehicleGraphicMode;
  graphicSrc?: string;
  graphicLabel?: string;
  category?: string;
  chassis?: string;
  waterTankLiters?: string;
  equipment?: string;
  notes?: string;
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
  adminContext?: boolean;
  onAddVehicle: (payload: VehicleUpsertPayload) => Promise<string | null>;
  onUpdateVehicle: (id: string, payload: VehicleUpsertPayload) => Promise<string | null>;
  onDeleteVehicle: (id: string) => Promise<string | null>;
}

const STATUS_LABELS: Record<VehicleStatus, string> = {
  einsatzbereit: 'Einsatzbereit (S2)',
  im_einsatz: 'Im Einsatz (S4)',
  ausser_dienst: 'Außer Dienst (S6)',
};

const VEHICLE_CATEGORIES = [
  'Löschzug',
  'Führung / Einsatzleitung',
  'Drehleiter / Hubrettung',
  'Rüst- & Sonderfahrzeug',
  'Logistik / Nachschub',
  'Rettungsdienst',
  'Umwelt / Gefahrgut',
  'Sonstiges',
];

const GRAPHIC_MODE_LABELS: Record<VehicleGraphicMode, string> = {
  auto: 'Automatisch',
  preset: 'Vorlage',
  custom: 'Eigene Grafik',
  none: 'Keine Grafik',
};

interface VehicleEditorForm {
  callsign: string;
  vehicleType: string;
  station: string;
  crewSize: string;
  status: VehicleStatus;
  graphicMode: VehicleGraphicMode;
  graphicSrc: string;
  graphicLabel: string;
  category: string;
  chassis: string;
  waterTankLiters: string;
  equipment: string;
  notes: string;
}

function createEmptyForm(): VehicleEditorForm {
  return {
    callsign: '',
    vehicleType: 'HLF 20',
    station: 'Feuerwache 2',
    crewSize: '1/5',
    status: 'einsatzbereit',
    graphicMode: 'auto',
    graphicSrc: '',
    graphicLabel: '',
    category: 'Löschzug',
    chassis: '',
    waterTankLiters: '',
    equipment: '',
    notes: '',
  };
}

function vehicleToForm(v: VehicleRecord): VehicleEditorForm {
  return {
    callsign: v.callsign || '',
    vehicleType: v.vehicleType || '',
    station: v.station || 'Feuerwache 2',
    crewSize: v.crewSize || '1/5',
    status: v.status || 'einsatzbereit',
    graphicMode: v.graphicMode || 'auto',
    graphicSrc: v.graphicSrc || '',
    graphicLabel: v.graphicLabel || '',
    category: v.category || '',
    chassis: v.chassis || '',
    waterTankLiters: v.waterTankLiters || '',
    equipment: v.equipment || '',
    notes: v.notes || '',
  };
}

/**
 * Skaliert eine hochgeladene Fahrzeuggrafik clientseitig sauber herunter
 * (Transparenz bei PNG/WebP bleibt erhalten), damit sie sicher und schnell
 * gespeichert und synchronisiert werden kann.
 */
async function processUploadedVehicleGraphic(file: File): Promise<string> {
  const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
  if (!allowedTypes.has(file.type)) {
    throw new Error('Bitte eine PNG-, JPG-, WebP- oder GIF-Bilddatei auswählen.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Die Bilddatei ist zu groß (maximal 10 MB vor Komprimierung).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Bilddatei konnte nicht gelesen werden.'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'image/gif' && dataUrl.length <= 450_000) {
    return dataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Bilddatei konnte nicht dekodiert werden.'));
    el.src = dataUrl;
  });

  const maxW = 720;
  const maxH = 380;
  const ratio = Math.min(1, maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
  const targetW = Math.max(1, Math.round(img.width * ratio));
  const targetH = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Bildverarbeitung im Browser nicht verfügbar.');
  }
  ctx.clearRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // WebP erhält Transparenz und erzeugt sehr kompakte Dateien; Fallback auf PNG/JPEG
  let result = canvas.toDataURL('image/webp', 0.88);
  if (!result.startsWith('data:image/webp')) {
    result = canvas.toDataURL('image/png');
  }
  if (result.length > 520_000) {
    result = canvas.toDataURL('image/webp', 0.72);
  }
  if (result.length > 560_000) {
    result = canvas.toDataURL('image/jpeg', 0.82);
  }
  if (result.length > 580_000) {
    throw new Error('Die Grafik ist auch nach Komprimierung zu groß. Bitte ein kleineres Bild nutzen.');
  }
  return result;
}

export const VehiclesView: React.FC<VehiclesViewProps> = ({
  vehicles,
  loading = false,
  adminContext = false,
  onAddVehicle,
  onUpdateVehicle,
  onDeleteVehicle,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | VehicleStatus>('all');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<string | null>(null);
  const [form, setForm] = useState<VehicleEditorForm>(createEmptyForm);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [quickStatusBusyId, setQuickStatusBusyId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stats = useMemo(() => {
    const ready = vehicles.filter((v) => v.status === 'einsatzbereit').length;
    const active = vehicles.filter((v) => v.status === 'im_einsatz').length;
    const withGraphic = vehicles.filter((v) => Boolean(getVehicleGraphic(v))).length;
    return { total: vehicles.length, ready, active, withGraphic };
  }, [vehicles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (!q) return true;
      return (
        v.callsign.toLowerCase().includes(q) ||
        v.vehicleType.toLowerCase().includes(q) ||
        v.station.toLowerCase().includes(q) ||
        (v.category || '').toLowerCase().includes(q) ||
        (v.chassis || '').toLowerCase().includes(q) ||
        (v.equipment || '').toLowerCase().includes(q)
      );
    });
  }, [vehicles, search, statusFilter]);

  const openCreateModal = () => {
    setError(null);
    setUploadError(null);
    setEditingVehicleId(null);
    setForm(createEmptyForm());
    setEditorOpen(true);
  };

  const openEditModal = (v: VehicleRecord) => {
    setError(null);
    setUploadError(null);
    setEditingVehicleId(v.id);
    setForm(vehicleToForm(v));
    setEditorOpen(true);
  };

  const closeEditor = () => {
    if (saving) return;
    setEditorOpen(false);
    setEditingVehicleId(null);
    setUploadError(null);
  };

  const updateField = <K extends keyof VehicleEditorForm>(
    key: K,
    value: VehicleEditorForm[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    setUploadingImage(true);
    try {
      const processed = await processUploadedVehicleGraphic(file);
      setForm((prev) => ({
        ...prev,
        graphicMode: 'custom',
        graphicSrc: processed,
        graphicLabel: prev.graphicLabel || file.name.replace(/\.[^.]+$/, '').slice(0, 60),
      }));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Grafik konnte nicht geladen werden.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmitEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCallsign = form.callsign.trim();
    if (cleanCallsign.length < 2) {
      setError('Der Funkrufname muss mindestens 2 Zeichen lang sein.');
      return;
    }
    if (form.graphicMode === 'preset' && !form.graphicSrc.trim()) {
      setError('Bitte eine Fahrzeuggrafik-Vorlage auswählen oder den Modus wechseln.');
      return;
    }
    if (form.graphicMode === 'custom' && !form.graphicSrc.trim()) {
      setError('Bitte eine eigene Fahrzeuggrafik hochladen oder eine Bild-URL angeben.');
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      const payload: VehicleUpsertPayload = {
        callsign: cleanCallsign,
        vehicleType: form.vehicleType.trim() || 'Einsatzfahrzeug',
        station: form.station.trim() || 'Feuerwache 2',
        crewSize: form.crewSize.trim() || '1/5',
        status: form.status,
        graphicMode: form.graphicMode,
        graphicSrc:
          form.graphicMode === 'preset' || form.graphicMode === 'custom'
            ? form.graphicSrc.trim()
            : '',
        graphicLabel:
          form.graphicMode === 'preset' || form.graphicMode === 'custom'
            ? form.graphicLabel.trim()
            : '',
        category: form.category.trim(),
        chassis: form.chassis.trim(),
        waterTankLiters: form.waterTankLiters.trim(),
        equipment: form.equipment.trim(),
        notes: form.notes.trim(),
      };

      const err = editingVehicleId
        ? await onUpdateVehicle(editingVehicleId, payload)
        : await onAddVehicle(payload);

      if (err) {
        setError(err);
        return;
      }

      setSuccessMsg(
        editingVehicleId
          ? `Fahrzeug „${cleanCallsign}“ wurde aktualisiert.`
          : `Fahrzeug „${cleanCallsign}“ wurde im Fuhrpark angelegt.`
      );
      setEditorOpen(false);
      setEditingVehicleId(null);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusChange = async (v: VehicleRecord, nextStatus: VehicleStatus) => {
    if (v.status === nextStatus) return;
    setError(null);
    setQuickStatusBusyId(v.id);
    try {
      const err = await onUpdateVehicle(v.id, {
        callsign: v.callsign,
        vehicleType: v.vehicleType,
        station: v.station,
        crewSize: v.crewSize,
        status: nextStatus,
      });
      if (err) setError(err);
    } finally {
      setQuickStatusBusyId(null);
    }
  };

  const handleConfirmDelete = async (id: string, callsign: string) => {
    setError(null);
    setSuccessMsg(null);
    const err = await onDeleteVehicle(id);
    if (err) {
      setError(err);
      return;
    }
    setConfirmDeleteId(null);
    setSuccessMsg(`Fahrzeug „${callsign}“ wurde entfernt.`);
  };

  const previewGraphic = getVehicleGraphic({
    callsign: form.callsign,
    vehicleType: form.vehicleType,
    graphicMode: form.graphicMode,
    graphicSrc: form.graphicSrc,
    graphicLabel: form.graphicLabel,
  });
  const autoDetectedGraphic = getAutoVehicleGraphic({
    callsign: form.callsign,
    vehicleType: form.vehicleType,
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
            {adminContext
              ? 'Administrative Verwaltung · Fuhrpark & Grafiken'
              : 'Fuhrpark · Berufsfeuerwehr Domstadt Köln'}
          </div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white mt-0.5">
            Fahrzeugverwaltung
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Funkrufnamen, Fahrzeuggrafiken (Vorlagen &amp; eigener Upload), Wache, Besatzung,
            Status, Modell, Tankvolumen und Beladung zentral pflegen. Änderungen erscheinen sofort
            auf der Startseite, in der Leitstelle und an der ASÜ-Tafel.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>Neues Fahrzeug anlegen</span>
        </button>
      </div>

      {/* Feedback banners */}
      {error && (
        <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-800 dark:text-red-200 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Fehlermeldung schließen"
            className="text-red-700 dark:text-red-300 hover:text-red-950 dark:hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            aria-label="Meldung schließen"
            className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-950 dark:hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4-column hairline summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Fahrzeuge gesamt</div>
          <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
            {stats.total}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Einsatzbereit (S2)</div>
          <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {stats.ready}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Im Einsatz (S4)</div>
          <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {stats.active}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Mit Fahrzeuggrafik</div>
          <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
            {stats.withGraphic} / {stats.total}
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Funkrufname, Typ, Wache oder Kategorie suchen..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              ['all', 'Alle'],
              ['einsatzbereit', 'S2 Frei'],
              ['im_einsatz', 'S4 Einsatz'],
              ['ausser_dienst', 'S6 a. D.'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === key
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Fleet Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Truck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Fuhrpark-Bestand</span>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {filtered.length} von {vehicles.length} Fahrzeugen
          </span>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-slate-600 dark:text-slate-400">
            Fahrzeuge werden geladen...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {vehicles.length === 0
                ? 'Noch keine Fahrzeuge im Fuhrpark hinterlegt.'
                : 'Keine Fahrzeuge entsprechen dem aktuellen Filter.'}
            </p>
            {vehicles.length === 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Erstes Fahrzeug anlegen</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50/70 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 pl-5 pr-3 font-medium w-32">Grafik</th>
                  <th className="py-3 px-3 font-medium">Funkrufname</th>
                  <th className="py-3 px-3 font-medium">Typ &amp; Wache</th>
                  <th className="py-3 px-3 font-medium">Besatzung</th>
                  <th className="py-3 px-3 font-medium">Ausstattung &amp; Hinweise</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 pl-3 pr-5 font-medium text-right">Aktionen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filtered.map((v) => {
                  const graphic = getVehicleGraphic(v);
                  const crewCount = v.crew?.length ?? 0;
                  const maxCrew = v.maxCrew ?? parseMaxCrew(v.crewSize);
                  const graphicMode: VehicleGraphicMode = v.graphicMode || 'auto';
                  const isConfirmingDelete = confirmDeleteId === v.id;

                  return (
                    <tr
                      key={v.id}
                      className="hover:bg-slate-50/90 dark:hover:bg-slate-800/35 transition-colors align-middle"
                    >
                      {/* Thumbnail */}
                      <td className="py-2.5 pl-5 pr-3">
                        <button
                          type="button"
                          onClick={() => openEditModal(v)}
                          title="Grafik & Fahrzeugdaten bearbeiten"
                          className="group relative h-14 w-28 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2 py-1 flex items-center justify-center overflow-hidden hover:border-amber-500/60 transition-colors"
                        >
                          {graphic ? (
                            <img
                              src={graphic.src}
                              alt={`${v.callsign} – ${graphic.label}`}
                              referrerPolicy="no-referrer"
                              className="max-h-full max-w-full w-auto object-contain transition-transform duration-200 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center gap-0.5 text-slate-400 dark:text-slate-600">
                              <ImageIcon className="w-4 h-4" />
                              <span className="text-[10px]">
                                {graphicMode === 'none' ? 'Aus' : 'Keine'}
                              </span>
                            </div>
                          )}
                        </button>
                      </td>

                      {/* Callsign & graphic mode */}
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {v.callsign}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Grafik: {GRAPHIC_MODE_LABELS[graphicMode]}
                        </div>
                      </td>

                      {/* Type & Station */}
                      <td className="py-2.5 px-3">
                        <div className="text-slate-800 dark:text-slate-200 font-medium">
                          {v.vehicleType || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {v.station || '—'}
                          {v.category ? ` · ${v.category}` : ''}
                        </div>
                      </td>

                      {/* Crew */}
                      <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                        <div className="text-slate-900 dark:text-slate-100 font-medium">
                          {crewCount} / {maxCrew}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Soll {v.crewSize || '—'}
                        </div>
                      </td>

                      {/* Equipment / Details summary */}
                      <td className="py-2.5 px-3 max-w-[230px]">
                        <div className="text-[11px] text-slate-700 dark:text-slate-300 truncate">
                          {v.chassis || v.waterTankLiters || '—'}
                        </div>
                        <div
                          className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5"
                          title={v.equipment || v.notes || ''}
                        >
                          {v.equipment || v.notes || 'Keine Zusatzinfos'}
                        </div>
                      </td>

                      {/* Quick Status select */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <select
                          aria-label={`Status für ${v.callsign}`}
                          disabled={quickStatusBusyId === v.id}
                          value={v.status}
                          onChange={(e) =>
                            void handleQuickStatusChange(v, e.target.value as VehicleStatus)
                          }
                          className={`rounded-md border px-2 py-1 text-[11px] font-medium bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-amber-500 ${
                            v.status === 'einsatzbereit'
                              ? 'border-emerald-300 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300'
                              : v.status === 'im_einsatz'
                              ? 'border-amber-300 dark:border-amber-800/70 text-amber-700 dark:text-amber-300'
                              : 'border-red-300 dark:border-red-900/70 text-red-700 dark:text-red-300'
                          }`}
                        >
                          <option value="einsatzbereit">{STATUS_LABELS.einsatzbereit}</option>
                          <option value="im_einsatz">{STATUS_LABELS.im_einsatz}</option>
                          <option value="ausser_dienst">{STATUS_LABELS.ausser_dienst}</option>
                        </select>
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleConfirmDelete(v.id, v.callsign)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-red-600 hover:bg-red-500 text-[11px] font-semibold text-white transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Endgültig löschen</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-300"
                            >
                              Abbrechen
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(v)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200/80 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-800 dark:text-slate-200 transition-colors"
                            >
                              <Pencil className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                              <span>Bearbeiten</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(v.id)}
                              title="Fahrzeug entfernen"
                              aria-label={`${v.callsign} entfernen`}
                              className="p-1.5 rounded-md border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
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

      {/* Full Vehicle & Graphic Editor Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vehicle-editor-title"
        >
          <div className="w-full max-w-4xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3
                  id="vehicle-editor-title"
                  className="font-display text-lg font-semibold text-slate-900 dark:text-white"
                >
                  {editingVehicleId ? 'Fahrzeug & Grafik bearbeiten' : 'Neues Fahrzeug anlegen'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pflege hier die Fahrzeuggrafik sowie alle operativen und technischen Fahrzeugdaten.
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditor}
                aria-label="Dialog schließen"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form
              onSubmit={(e) => void handleSubmitEditor(e)}
              className="flex-1 overflow-y-auto px-6 py-5 space-y-6"
            >
              {/* Section 1: Fahrzeuggrafik & Live-Vorschau */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <ImageIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>01. Fahrzeuggrafik &amp; Vorschau</span>
                  </div>

                  {/* Mode Segmented Control */}
                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    {(
                      [
                        ['auto', 'Automatisch'],
                        ['preset', 'Vorlage wählen'],
                        ['custom', 'Eigene Grafik'],
                        ['none', 'Keine Grafik'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setUploadError(null);
                          setForm((prev) => {
                            if (mode === 'preset' && !VEHICLE_GRAPHIC_PRESETS.some((p) => p.src === prev.graphicSrc)) {
                              const fallback = autoDetectedGraphic || VEHICLE_GRAPHIC_PRESETS[0];
                              return {
                                ...prev,
                                graphicMode: mode,
                                graphicSrc: fallback.src,
                                graphicLabel: fallback.label,
                              };
                            }
                            return { ...prev, graphicMode: mode };
                          });
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          form.graphicMode === mode
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Preview Box */}
                <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-stretch">
                  <div className="md:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 flex flex-col justify-between gap-3">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Live-Vorschau Startseite
                    </div>
                    <div className="relative h-28 w-full rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-gradient-to-b from-slate-100/80 via-white/75 to-slate-200/55 dark:from-slate-900/90 dark:via-slate-900/65 dark:to-slate-950/90 px-3 py-2 flex items-center justify-center overflow-hidden">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-4 bottom-2 h-px bg-gradient-to-r from-transparent via-slate-400/45 dark:via-slate-600/45 to-transparent"
                      />
                      {previewGraphic ? (
                        <img
                          src={previewGraphic.src}
                          alt={previewGraphic.label}
                          referrerPolicy="no-referrer"
                          className="relative z-10 max-h-full max-w-full w-auto object-contain select-none drop-shadow-[0_3px_6px_rgba(15,23,42,0.22)] dark:drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
                        />
                      ) : (
                        <div className="text-center text-xs text-slate-400 dark:text-slate-500">
                          {form.graphicMode === 'none'
                            ? 'Grafik deaktiviert'
                            : 'Keine Grafik zugeordnet'}
                        </div>
                      )}
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {form.callsign.trim() || 'Neuer Funkrufname'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {form.vehicleType || 'Typ'} · {form.station || 'Wache'} · {form.crewSize || '1/5'}
                      </div>
                    </div>
                  </div>

                  {/* Mode-specific controls */}
                  <div className="md:col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 p-4 flex flex-col justify-center">
                    {form.graphicMode === 'auto' && (
                      <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-white">
                          <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                          <span>Automatische Erkennung aktiv</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          Die passende Feuerwehr-Köln-Grafik wird automatisch anhand von Funkrufname
                          und Fahrzeugtyp gewählt (z. B. HLF, LF, TLF, DLK, ELW 1, GW-L, KdoW,
                          Chef/Bergrettung).
                        </p>
                        <div className="pt-1 text-[11px] text-slate-700 dark:text-slate-300">
                          Erkannte Grafik:{' '}
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {autoDetectedGraphic ? autoDetectedGraphic.label : 'Keine automatische Vorlage gefunden'}
                          </span>
                        </div>
                      </div>
                    )}

                    {form.graphicMode === 'preset' && (
                      <div className="space-y-2.5">
                        <div className="text-xs font-medium text-slate-900 dark:text-white">
                          Feuerwehr-Köln-Vorlage auswählen
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {VEHICLE_GRAPHIC_PRESETS.map((preset) => {
                            const selected = form.graphicSrc === preset.src;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() =>
                                  setForm((prev) => ({
                                    ...prev,
                                    graphicMode: 'preset',
                                    graphicSrc: preset.src,
                                    graphicLabel: preset.label,
                                  }))
                                }
                                className={`rounded-lg border p-2 text-left transition-colors flex flex-col items-center gap-1.5 ${
                                  selected
                                    ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 ring-1 ring-amber-500'
                                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600'
                                }`}
                              >
                                <div className="h-11 w-full flex items-center justify-center">
                                  <img
                                    src={preset.src}
                                    alt={preset.label}
                                    referrerPolicy="no-referrer"
                                    className="max-h-full max-w-full object-contain"
                                  />
                                </div>
                                <span className="text-[10px] font-medium text-slate-800 dark:text-slate-200 truncate w-full text-center">
                                  {preset.shortLabel}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {form.graphicMode === 'custom' && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-900 dark:text-white">
                            Eigene Fahrzeuggrafik hochladen oder verlinken
                          </span>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => void handleFileUpload(e)}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={uploadingImage}
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>{uploadingImage ? 'Wird verarbeitet...' : 'Bilddatei hochladen'}</span>
                          </button>
                        </div>

                        {uploadError && (
                          <div className="text-[11px] text-red-600 dark:text-red-400">
                            {uploadError}
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                              Bild-URL (optional statt Upload)
                            </label>
                            <input
                              type="text"
                              value={form.graphicSrc.startsWith('data:') ? '' : form.graphicSrc}
                              onChange={(e) => updateField('graphicSrc', e.target.value)}
                              placeholder="https://... oder /assets/..."
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                            {form.graphicSrc.startsWith('data:') && (
                              <div className="mt-1 flex items-center justify-between text-[10px] text-emerald-600 dark:text-emerald-400">
                                <span>Hochgeladene Datei gespeichert</span>
                                <button
                                  type="button"
                                  onClick={() => updateField('graphicSrc', '')}
                                  className="text-red-600 dark:text-red-400 hover:underline"
                                >
                                  Bild entfernen
                                </button>
                              </div>
                            )}
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                              Bezeichnung der Grafik
                            </label>
                            <input
                              type="text"
                              maxLength={80}
                              value={form.graphicLabel}
                              onChange={(e) => updateField('graphicLabel', e.target.value)}
                              placeholder="z. B. HLF 20 Wache 2 (freigestellt)"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                            />
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Tipp: Freigestellte PNG- oder WebP-Seitenansichten sehen auf der Startseite
                          besonders sauber aus.
                        </p>
                      </div>
                    )}

                    {form.graphicMode === 'none' && (
                      <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                        <div className="font-medium text-slate-900 dark:text-white">
                          Ohne Fahrzeuggrafik
                        </div>
                        <p className="text-[11px] leading-relaxed">
                          Für dieses Fahrzeug wird auf der Startseite bewusst keine Grafik eingeblendet.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <hr className="border-slate-200 dark:border-slate-800" />

              {/* Section 2: Stammdaten */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Truck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>02. Stammdaten &amp; Besatzung</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Funkrufname *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={64}
                      value={form.callsign}
                      onChange={(e) => updateField('callsign', e.target.value)}
                      placeholder="z. B. Florian Köln 2 HLF 20-1"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Fahrzeugtyp *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={48}
                      value={form.vehicleType}
                      onChange={(e) => updateField('vehicleType', e.target.value)}
                      placeholder="HLF 20, TLF 3000, DLK 23/12, ELW 1..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Wache / Standort *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={64}
                      value={form.station}
                      onChange={(e) => updateField('station', e.target.value)}
                      placeholder="Feuerwache 2"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Kategorie / Fachbereich
                    </label>
                    <select
                      value={
                        VEHICLE_CATEGORIES.includes(form.category) ? form.category : '__custom__'
                      }
                      onChange={(e) => {
                        if (e.target.value === '__custom__') {
                          updateField('category', '');
                        } else {
                          updateField('category', e.target.value);
                        }
                      }}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    >
                      <option value="__custom__">Keine / Frei</option>
                      {VEHICLE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Soll-Besatzung (z. B. 1/5, 1/2, 1/8)
                    </label>
                    <input
                      type="text"
                      maxLength={16}
                      value={form.crewSize}
                      onChange={(e) => updateField('crewSize', e.target.value)}
                      placeholder="1/5"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Einsatzstatus
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) => updateField('status', e.target.value as VehicleStatus)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    >
                      <option value="einsatzbereit">Einsatzbereit (Status 2)</option>
                      <option value="im_einsatz">Im Einsatz (Status 4)</option>
                      <option value="ausser_dienst">Außer Dienst (Status 6)</option>
                    </select>
                  </div>
                </div>
              </div>

              <hr className="border-slate-200 dark:border-slate-800" />

              {/* Section 3: Modell, Ausstattung & Hinweise */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>03. Modell, Beladung &amp; Hinweise</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Fahrzeugmodell / Aufbau
                    </label>
                    <input
                      type="text"
                      maxLength={96}
                      value={form.chassis}
                      onChange={(e) => updateField('chassis', e.target.value)}
                      placeholder="z. B. MAN TGM · Rosenbauer AT"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Löschmittel / Tankvolumen
                    </label>
                    <input
                      type="text"
                      maxLength={64}
                      value={form.waterTankLiters}
                      onChange={(e) => updateField('waterTankLiters', e.target.value)}
                      placeholder="z. B. 2.000 L Wasser / 120 L Schaum"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Wichtige Beladung / Sonderausstattung
                    </label>
                    <textarea
                      rows={3}
                      maxLength={400}
                      value={form.equipment}
                      onChange={(e) => updateField('equipment', e.target.value)}
                      placeholder="z. B. 4x PA, Wärmebildkamera, Hydraulischer Rettungssatz, Schiebleiter..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500 resize-y"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                      Interne Hinweise / Besonderheiten
                    </label>
                    <textarea
                      rows={3}
                      maxLength={500}
                      value={form.notes}
                      onChange={(e) => updateField('notes', e.target.value)}
                      placeholder="z. B. Hinweise zur Besetzung, AAO oder Besonderheiten im Dienst..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500 resize-y"
                    />
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeEditor}
                  disabled={saving}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingImage}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {saving
                      ? 'Wird gespeichert...'
                      : editingVehicleId
                      ? 'Änderungen speichern'
                      : 'Fahrzeug anlegen'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
