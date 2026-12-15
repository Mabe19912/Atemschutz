import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  PhoneCall,
  Radio,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Truck,
  Users,
  Volume2,
} from 'lucide-react';
import { COLOGNE_LOCATION_PRESETS } from '../data/gtaPresets';
import type { DispatchAlarm, DispatchPriority } from '../types/dispatch';
import { NotrufabfrageView, type TriageTransferPayload } from './NotrufabfrageView';
import type { VehicleRecord } from './VehiclesView';

interface LeitstelleViewProps {
  vehicles: VehicleRecord[];
  alarms: DispatchAlarm[];
  loading: boolean;
  currentUserName: string;
  pendingDraft?: TriageTransferPayload | null;
  onConsumePendingDraft?: () => void;
  onDispatchAlarm: (payload: {
    keyword: string;
    location: string;
    details: string;
    radioChannel: string;
    priority: DispatchPriority;
    vehicleIds: string[];
    setVehiclesToInUse: boolean;
  }) => Promise<{ ok: boolean; error?: string; deliveredOnlineCount?: number; recipientCount?: number }>;
  onCloseAlarm: (alarmId: string, resetVehiclesToFree: boolean) => Promise<void>;
  onDeleteAlarm: (alarmId: string) => Promise<void>;
  onAdoptIntoMonitor: (alarm: DispatchAlarm) => void;
  onTriggerTestPager: (preview: {
    keyword: string;
    location: string;
    details: string;
    radioChannel: string;
    priority: DispatchPriority;
    vehicleCallsigns: string[];
  }) => void;
  onRefresh: () => void;
}

const QUICK_KEYWORDS = [
  'Feuer 1 · Kleinbrand',
  'Feuer 2 · Zimmer-/Wohnungsbrand',
  'Feuer 3 · Gebäudebrand / Menschenleben in Gefahr',
  'Feuer 4 · Großbrand / Vollbrand',
  'BMA · Brandmeldeanlage',
  'TH 1 · Technische Hilfeleistung',
  'TH VU · Verkehrsunfall eingeklemmt',
  'ABC 1 · Gefahrstoff / Gasgeruch',
];

const VEHICLE_STATUS_TEXT: Record<VehicleRecord['status'], { label: string; color: string }> = {
  einsatzbereit: { label: 'S2 Frei', color: 'text-emerald-600 dark:text-emerald-400' },
  im_einsatz: { label: 'S4 Einsatz', color: 'text-amber-600 dark:text-amber-400' },
  ausser_dienst: { label: 'S6 a. D.', color: 'text-slate-600 dark:text-slate-400' },
};

export const LeitstelleView: React.FC<LeitstelleViewProps> = ({
  vehicles,
  alarms,
  loading,
  currentUserName,
  pendingDraft,
  onConsumePendingDraft,
  onDispatchAlarm,
  onCloseAlarm,
  onDeleteAlarm,
  onAdoptIntoMonitor,
  onTriggerTestPager,
  onRefresh,
}) => {
  const [keyword, setKeyword] = useState('');
  const [location, setLocation] = useState('');
  const [details, setDetails] = useState('');
  const [radioChannel, setRadioChannel] = useState('TMO Köln 1 / DMO 310');
  const [priority, setPriority] = useState<DispatchPriority>('sosi');
  const [selectedVehicleIds, setSelectedVehicleIds] = useState<string[]>([]);
  const [setVehiclesToInUse, setSetVehiclesToInUse] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [alarmFilter, setAlarmFilter] = useState<'active' | 'all'>('active');
  const [busyAlarmId, setBusyAlarmId] = useState<string | null>(null);
  const [showTriagePopup, setShowTriagePopup] = useState(false);

  const applyTriagePayload = (payload: TriageTransferPayload) => {
    setKeyword(payload.keyword);
    if (payload.location) {
      setLocation(payload.location);
    }
    setDetails(payload.details);
    if (payload.radioChannel) {
      setRadioChannel(payload.radioChannel);
    }
    setPriority(payload.priority);
    if (payload.vehicleIds.length > 0) {
      setSelectedVehicleIds(payload.vehicleIds);
    }
    setFeedback({
      type: 'ok',
      text: `Alarmvorschlag aus der Notrufabfrage übernommen (${payload.keyword}) — Einsatzort prüfen und FME-Alarm auslösen.`,
    });
  };

  useEffect(() => {
    if (!pendingDraft) return;
    applyTriagePayload(pendingDraft);
    onConsumePendingDraft?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDraft]);

  const toggleVehicle = (vehicleId: string) => {
    setSelectedVehicleIds((prev) =>
      prev.includes(vehicleId) ? prev.filter((id) => id !== vehicleId) : [...prev, vehicleId]
    );
  };

  const selectAllFreeVehicles = () => {
    const freeIds = vehicles
      .filter((v) => v.status === 'einsatzbereit')
      .map((v) => v.id);
    setSelectedVehicleIds(freeIds);
  };

  const selectedVehicles = useMemo(
    () => vehicles.filter((v) => selectedVehicleIds.includes(v.id)),
    [vehicles, selectedVehicleIds]
  );

  const totalTargetedCrew = useMemo(() => {
    const seen = new Set<string>();
    for (const v of selectedVehicles) {
      for (const m of v.crew ?? []) {
        seen.add(m.userId || m.name.toLowerCase());
      }
    }
    return seen.size;
  }, [selectedVehicles]);

  const activeAlarms = useMemo(
    () => alarms.filter((a) => a.status === 'active'),
    [alarms]
  );

  const visibleAlarms = alarmFilter === 'active' ? activeAlarms : alarms;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (keyword.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Bitte ein Einsatzstichwort eingeben.' });
      return;
    }
    if (location.trim().length < 2) {
      setFeedback({ type: 'error', text: 'Bitte einen Einsatzort bzw. ein Objekt angeben.' });
      return;
    }
    if (selectedVehicleIds.length === 0) {
      setFeedback({
        type: 'error',
        text: 'Bitte mindestens ein Fahrzeug für die Alarmierung auswählen.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const result = await onDispatchAlarm({
        keyword: keyword.trim(),
        location: location.trim(),
        details: details.trim(),
        radioChannel: radioChannel.trim() || 'TMO Köln 1 / DMO 310',
        priority,
        vehicleIds: selectedVehicleIds,
        setVehiclesToInUse,
      });

      if (!result.ok) {
        setFeedback({
          type: 'error',
          text: result.error || 'Alarmierung konnte nicht ausgelöst werden.',
        });
        return;
      }

      const recipientCount = result.recipientCount ?? totalTargetedCrew;
      const onlineCount = result.deliveredOnlineCount ?? 0;
      setFeedback({
        type: 'ok',
        text:
          recipientCount > 0
            ? `Alarm ausgelöst für ${selectedVehicles.length} Fahrzeug(e). ${onlineCount} von ${recipientCount} aufgesessenen Einsatzkräften sofort per Funkmeldeempfänger erreicht.`
            : `Alarm ausgelöst für ${selectedVehicles.length} Fahrzeug(e). Hinweis: Auf den gewählten Fahrzeugen saß aktuell niemand auf.`,
      });
      setKeyword('');
      setLocation('');
      setDetails('');
      setSelectedVehicleIds([]);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePresetLocation = (presetName: string) => {
    const preset = COLOGNE_LOCATION_PRESETS.find((p) => p.name === presetName);
    if (!preset) return;
    setLocation(`${preset.name} (${preset.district})`);
  };

  const handleTestFme = () => {
    onTriggerTestPager({
      keyword: keyword.trim() || 'Feuer 2 · Zimmer-/Wohnungsbrand',
      location: location.trim() || 'Uniklinik Köln · Bettenhaus (Köln-Lindenthal)',
      details:
        details.trim() || 'Probealarmierung der Leitstelle — bitte auf Vollständigkeit prüfen.',
      radioChannel: radioChannel.trim() || 'TMO Köln 1 / DMO 310',
      priority,
      vehicleCallsigns:
        selectedVehicles.length > 0
          ? selectedVehicles.map((v) => v.callsign)
          : vehicles.slice(0, 1).map((v) => v.callsign),
    });
  };

  return (
    <div className="space-y-6">
      {/* Kopfzeile Leitstelle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Leitstelle & FME-Alarmierung
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Disponent: {currentUserName} · Einsatz anlegen, Fahrzeuge auswählen und Besatzungen direkt über den Funkmeldeempfänger alarmieren.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowTriagePopup(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>Notrufabfrage öffnen</span>
          </button>
          <button
            type="button"
            onClick={handleTestFme}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <Volume2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>FME-Melder testen</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Aktualisieren</span>
          </button>
        </div>
      </div>

      {/* Hauptbereich: Links Alarmierungsmaske, Rechts Aktive Einsätze & Quittierungen */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Linke Spalte: Einsatz anlegen & Fahrzeuge disponieren */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Neuen Einsatz disponieren & alarmieren
              </h2>
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
              {selectedVehicles.length} Kfz · {totalTargetedCrew} Kräfte
            </span>
          </div>

          {feedback && (
            <div
              className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                feedback.type === 'ok'
                  ? 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                  : 'border-red-300 dark:border-red-700/60 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Stichwort & Schnellauswahl */}
          <div className="space-y-2">
            <label
              htmlFor="lst-keyword"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Einsatzstichwort
            </label>
            <input
              id="lst-keyword"
              type="text"
              required
              maxLength={120}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="z. B. Feuer 2 · Wohnungsbrand"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {QUICK_KEYWORDS.map((kw) => {
                const active = keyword === kw;
                return (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => setKeyword(kw)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-500/20 text-amber-800 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-700 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {kw.split(' · ')[0]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Einsatzort + Kölner Objekt-Vorlage */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="lst-location"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Einsatzort / Straße / Objekt
              </label>
              <input
                id="lst-location"
                type="text"
                required
                maxLength={160}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="z. B. Venloer Straße 240, Köln-Ehrenfeld"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="lst-preset"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Kölner Objekt-Vorlage (optional)
              </label>
              <select
                id="lst-preset"
                value=""
                onChange={(e) => handlePresetLocation(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="">Objekt auswählen...</option>
                {COLOGNE_LOCATION_PRESETS.map((p) => (
                  <option key={p.name} value={p.name}>
                    {p.name} ({p.district})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Sondersignal & Funkkanal */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Alarmierungsart / Sondersignal
              </div>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setPriority('sosi')}
                  className={`py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    priority === 'sosi'
                      ? 'bg-red-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Mit Sonderrechten (SoSi)
                </button>
                <button
                  type="button"
                  onClick={() => setPriority('info')}
                  className={`py-1.5 px-2.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    priority === 'info'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  Ohne SoSi / Info
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="lst-radio"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Funkgruppe / Kanal
              </label>
              <input
                id="lst-radio"
                type="text"
                maxLength={64}
                value={radioChannel}
                onChange={(e) => setRadioChannel(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Lagemeldung / Zusatzinfo */}
          <div className="space-y-1.5">
            <label
              htmlFor="lst-details"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Lagemeldung / Zusatzinfos für den Melder (optional)
            </label>
            <textarea
              id="lst-details"
              rows={2}
              maxLength={500}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="z. B. Starke Rauchentwicklung im 2. OG, Anrufer meldet vermisste Person, Zufahrt über Hinterhof."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Fahrzeugauswahl mit live aufgesessener Besatzung */}
          <div className="space-y-2.5 pt-1 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Fahrzeuge auswählen — alle aufgesessenen Kräfte erhalten den FME-Alarm
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={selectAllFreeVehicles}
                  className="text-amber-600 dark:text-amber-400 hover:text-amber-300 font-medium"
                >
                  Alle freien (S2) wählen
                </button>
                {selectedVehicleIds.length > 0 && (
                  <>
                    <span className="text-slate-600">·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedVehicleIds([])}
                      className="text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                    >
                      Auswahl leeren
                    </button>
                  </>
                )}
              </div>
            </div>

            {vehicles.length === 0 ? (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs text-slate-600 dark:text-slate-400">
                Noch keine Fahrzeuge angelegt. Lege zuerst ein Fahrzeug unter „Kfz anlegen“ an.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {vehicles.map((veh) => {
                  const selected = selectedVehicleIds.includes(veh.id);
                  const st = VEHICLE_STATUS_TEXT[veh.status] || VEHICLE_STATUS_TEXT.einsatzbereit;
                  return (
                    <button
                      key={veh.id}
                      type="button"
                      onClick={() => toggleVehicle(veh.id)}
                      className={`text-left rounded-lg border p-3 transition-colors space-y-1.5 ${
                        selected
                          ? 'border-red-500 bg-red-50 dark:bg-red-950/30 ring-1 ring-red-500/40'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-300 hover:dark:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Truck
                              className={`w-3.5 h-3.5 shrink-0 ${
                                selected ? 'text-red-600 dark:text-red-400' : 'text-slate-600 dark:text-slate-400'
                              }`}
                            />
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {veh.callsign}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                            <span>{veh.vehicleType || 'Einsatzfahrzeug'}</span>
                            <span aria-hidden="true">·</span>
                            <span className={st.color}>{st.label}</span>
                          </div>
                        </div>

                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            selected
                              ? 'border-red-500 bg-red-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      </div>

                      {(() => {
                        const crewList = veh.crew ?? [];
                        const maxSeats = veh.maxCrew ?? 6;
                        return (
                          <div className="pt-1 border-t border-slate-200/80 dark:border-slate-800/80 flex items-start gap-1.5 text-[11px]">
                            <Users className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              {crewList.length === 0 ? (
                                <span className="text-slate-500">
                                  Unbesetzt (0/{maxSeats})
                                </span>
                              ) : (
                                <span className="text-slate-800 dark:text-slate-200 leading-snug block truncate">
                                  <span className="font-mono tabular-nums text-amber-800 dark:text-amber-300 mr-1">
                                    {crewList.length}/{maxSeats}
                                  </span>
                                  {crewList.map((m) => m.name).join(', ')}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Option + Auslöse-Button */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={setVehiclesToInUse}
                onChange={(e) => setSetVehiclesToInUse(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-950 text-amber-500 focus:ring-amber-500"
              />
              <span>Alarmierte Fahrzeuge automatisch auf S4 (Im Einsatz) setzen</span>
            </label>

            <button
              type="submit"
              disabled={submitting || selectedVehicleIds.length === 0}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-45 disabled:hover:bg-red-600 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Alarmiere...'
                  : `FME-Alarm auslösen (${selectedVehicles.length} Kfz · ${totalTargetedCrew} Kräfte)`}
              </span>
            </button>
          </div>
        </form>

        {/* Rechte Spalte: Laufende Einsätze & FME-Quittierungen */}
        <section className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Einsatzliste & Quittierungen
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setAlarmFilter('active')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  alarmFilter === 'active'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Aktiv ({activeAlarms.length})
              </button>
              <button
                type="button"
                onClick={() => setAlarmFilter('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                  alarmFilter === 'all'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                Alle ({alarms.length})
              </button>
            </div>
          </div>

          {visibleAlarms.length === 0 ? (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-6 text-center space-y-2">
              <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                {alarmFilter === 'active'
                  ? 'Aktuell keine offenen Leitstellen-Einsätze'
                  : 'Noch keine Einsätze alarmiert'}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Wähle links Stichwort, Einsatzort und Fahrzeuge aus und löse die Alarmierung aus.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[760px] overflow-y-auto pr-1">
              {visibleAlarms.map((alarm) => {
                const isActive = alarm.status === 'active';
                const timeStr = new Date(alarm.createdAt).toLocaleTimeString('de-DE', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                });
                const ackedNamesLower = new Set(alarm.acks.map((a) => a.name.toLowerCase()));
                const ackedUserIds = new Set(alarm.acks.map((a) => a.userId));
                const isBusy = busyAlarmId === alarm.id;

                return (
                  <div
                    key={alarm.id}
                    className={`rounded-lg border p-3.5 space-y-2.5 ${
                      isActive
                        ? alarm.priority === 'sosi'
                          ? 'border-red-300 dark:border-red-700/60 bg-slate-50 dark:bg-slate-950'
                          : 'border-amber-300 dark:border-amber-700/60 bg-slate-50 dark:bg-slate-950'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/60 opacity-80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">{alarm.alarmNumber}</span>
                          <span aria-hidden="true">·</span>
                          <span>{timeStr}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              isActive
                                ? alarm.priority === 'sosi'
                                  ? 'text-red-600 dark:text-red-400 font-semibold'
                                  : 'text-amber-800 dark:text-amber-300 font-semibold'
                                : 'text-slate-500'
                            }
                          >
                            {isActive
                              ? alarm.priority === 'sosi'
                                ? 'Aktiv · SoSi'
                                : 'Aktiv · Info'
                              : 'Beendet'}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 break-words">
                          {alarm.keyword}
                        </div>
                      </div>

                      {!isActive && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyAlarmId(alarm.id);
                            try {
                              await onDeleteAlarm(alarm.id);
                            } finally {
                              setBusyAlarmId(null);
                            }
                          }}
                          title="Eintrag entfernen"
                          aria-label="Einsatz aus Liste entfernen"
                          className="p-1.5 rounded border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-red-400 hover:border-red-900 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="text-xs text-slate-700 dark:text-slate-300 flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                      <span className="break-words">{alarm.location}</span>
                    </div>

                    {alarm.details && (
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed break-words">
                        {alarm.details}
                      </p>
                    )}

                    {/* Alarmierte Fahrzeuge */}
                    <div className="text-[11px] text-slate-700 dark:text-slate-300">
                      <span className="text-slate-500">Kfz: </span>
                      <span className="font-medium">
                        {alarm.vehicles.map((v) => v.callsign).join(' · ')}
                      </span>
                    </div>

                    {/* Aufgesessene Empfänger & Quittierungsstatus */}
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800/80 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-600 dark:text-slate-400">
                          FME-Empfänger ({alarm.acks.length}/{alarm.recipients.length} quittiert)
                        </span>
                        <span className="text-slate-500">Disponent: {alarm.dispatchedByName}</span>
                      </div>

                      {alarm.recipients.length === 0 ? (
                        <div className="text-[11px] text-slate-500">
                          Keine aufgesessene Besatzung zum Alarmierungszeitpunkt.
                        </div>
                      ) : (
                        <div className="space-y-1">
                          {alarm.recipients.map((rec, idx) => {
                            const acked =
                              (rec.userId && ackedUserIds.has(rec.userId)) ||
                              ackedNamesLower.has(rec.name.toLowerCase());
                            const ackRecord = alarm.acks.find(
                              (a) =>
                                (rec.userId && a.userId === rec.userId) ||
                                a.name.toLowerCase() === rec.name.toLowerCase()
                            );
                            return (
                              <div
                                key={`${rec.vehicleId}_${rec.name}_${idx}`}
                                className="flex items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="text-slate-800 dark:text-slate-200 truncate">
                                  {rec.rank ? `${rec.rank} ` : ''}
                                  {rec.name}{' '}
                                  <span className="text-slate-500">({rec.vehicleCallsign})</span>
                                </span>
                                {acked ? (
                                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-mono tabular-nums shrink-0">
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>
                                      {ackRecord
                                        ? new Date(ackRecord.ackedAt).toLocaleTimeString('de-DE', {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })
                                        : 'Quittiert'}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 shrink-0">
                                    <Clock className="w-3 h-3" />
                                    <span>Offen</span>
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Aktionen für laufende Einsätze */}
                    {isActive && (
                      <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onAdoptIntoMonitor(alarm)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-[11px] font-semibold text-amber-800 dark:text-amber-300 transition-colors"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>In ASÜ übernehmen</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            setBusyAlarmId(alarm.id);
                            try {
                              await onCloseAlarm(alarm.id, true);
                            } finally {
                              setBusyAlarmId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-800 dark:text-slate-200 transition-colors disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>Einsatz beenden (Kfz S2)</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Aufploppendes Notrufabfrage-Modal direkt in der Leitstellenansicht */}
      {showTriagePopup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Standardisierte Notrufabfrage"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-4xl my-6 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-5 md:p-6 shadow-2xl">
            <NotrufabfrageView
              vehicles={vehicles}
              initialLocation={location}
              isPopup
              onClosePopup={() => setShowTriagePopup(false)}
              onApplyToLeitstelle={(payload) => {
                applyTriagePayload(payload);
                setShowTriagePopup(false);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
