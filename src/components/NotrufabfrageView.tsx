import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Droplets,
  Flame,
  HeartPulse,
  PhoneCall,
  RotateCcw,
  Send,
  ShieldAlert,
  Truck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { COLOGNE_LOCATION_PRESETS } from '../data/gtaPresets';
import {
  EMERGENCY_CATEGORIES,
  matchRecommendedVehicles,
  TRIAGE_STEPS,
  type EmergencyCategory,
  type EmergencyCategoryId,
  type TriageOption,
  type TriageRecommendation,
} from '../data/notrufabfrageTree';
import type { DispatchPriority } from '../types/dispatch';
import type { VehicleRecord } from './VehiclesView';

export interface TriageTransferPayload {
  keyword: string;
  location: string;
  details: string;
  radioChannel: string;
  priority: DispatchPriority;
  vehicleIds: string[];
}

interface NotrufabfrageViewProps {
  vehicles: VehicleRecord[];
  initialLocation?: string;
  isPopup?: boolean;
  onApplyToLeitstelle: (payload: TriageTransferPayload) => void;
  onClosePopup?: () => void;
}

interface AnswerHistoryEntry {
  stepId: string;
  question: string;
  optionLabel: string;
  answerSummary: string;
}

const CATEGORY_ICONS: Record<
  EmergencyCategoryId,
  React.ComponentType<{ className?: string }>
> = {
  fire: Flame,
  th: Wrench,
  abc: AlertTriangle,
  rd: HeartPulse,
  water: Droplets,
  special: ShieldAlert,
};

export const NotrufabfrageView: React.FC<NotrufabfrageViewProps> = ({
  vehicles,
  initialLocation = '',
  isPopup = false,
  onApplyToLeitstelle,
  onClosePopup,
}) => {
  const [location, setLocation] = useState(initialLocation);
  const [callerInfo, setCallerInfo] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<EmergencyCategory | null>(null);
  const [currentStepId, setCurrentStepId] = useState<string | null>(null);
  const [history, setHistory] = useState<AnswerHistoryEntry[]>([]);
  const [result, setResult] = useState<TriageRecommendation | null>(null);
  const [selectedVehicleIds, setSelectedVehicleIds] = useState<string[]>([]);

  const matchedVehicles = useMemo(() => {
    if (!result) return [];
    return matchRecommendedVehicles(result.requiredVehicles, vehicles);
  }, [result, vehicles]);

  // Automatisch passende Fahrzeuge vorselektieren, sobald ein Ergebnis feststeht
  useEffect(() => {
    if (result) {
      setSelectedVehicleIds(matchedVehicles.map((v) => v.id));
    } else {
      setSelectedVehicleIds([]);
    }
  }, [result, matchedVehicles]);

  const handleSelectCategory = (cat: EmergencyCategory) => {
    setSelectedCategory(cat);
    setCurrentStepId(cat.firstStepId);
    setHistory([]);
    setResult(null);
  };

  const handleSelectOption = (option: TriageOption) => {
    if (!currentStepId) return;
    const step = TRIAGE_STEPS[currentStepId];
    const nextHistory: AnswerHistoryEntry[] = [
      ...history,
      {
        stepId: currentStepId,
        question: step ? step.question : '',
        optionLabel: option.label,
        answerSummary: option.answerSummary,
      },
    ];
    setHistory(nextHistory);

    if (option.result) {
      setResult(option.result);
      setCurrentStepId(null);
    } else if (option.nextStepId && TRIAGE_STEPS[option.nextStepId]) {
      setCurrentStepId(option.nextStepId);
    }
  };

  const handleStepBack = () => {
    if (result) {
      const prev = history[history.length - 1];
      setResult(null);
      if (prev) {
        setHistory((h) => h.slice(0, -1));
        setCurrentStepId(prev.stepId);
      } else {
        setSelectedCategory(null);
        setCurrentStepId(null);
      }
      return;
    }

    if (history.length > 0) {
      const prev = history[history.length - 1];
      setHistory((h) => h.slice(0, -1));
      setCurrentStepId(prev.stepId);
      return;
    }

    setSelectedCategory(null);
    setCurrentStepId(null);
  };

  const handleReset = () => {
    setSelectedCategory(null);
    setCurrentStepId(null);
    setHistory([]);
    setResult(null);
    setSelectedVehicleIds([]);
  };

  const toggleVehicleId = (id: string) => {
    setSelectedVehicleIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const generatedDetails = useMemo(() => {
    if (!result) return '';
    const pathParts = history.map((h) => h.answerSummary).filter(Boolean);
    const segments: string[] = [];
    if (selectedCategory) {
      segments.push(`SNA (${selectedCategory.title}): ${pathParts.join(' · ')}`);
    } else if (pathParts.length > 0) {
      segments.push(`SNA: ${pathParts.join(' · ')}`);
    }
    if (result.summary) {
      segments.push(result.summary);
    }
    if (callerInfo.trim()) {
      segments.push(`Anrufer/Hinweis: ${callerInfo.trim()}`);
    }
    return segments.join(' | ').slice(0, 500);
  }, [result, history, selectedCategory, callerInfo]);

  const handleTransfer = () => {
    if (!result) return;
    onApplyToLeitstelle({
      keyword: result.keyword,
      location: location.trim(),
      details: generatedDetails,
      radioChannel: result.radioChannel,
      priority: result.priority,
      vehicleIds: selectedVehicleIds,
    });
  };

  const activeStep = currentStepId ? TRIAGE_STEPS[currentStepId] : null;

  return (
    <div className={isPopup ? 'space-y-4' : 'space-y-6'}>
      {/* Kopfzeile */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <h1
              className={`font-display font-semibold text-slate-900 dark:text-white tracking-tight ${
                isPopup ? 'text-lg' : 'text-2xl'
              }`}
            >
              Standardisierte Notrufabfrage (112)
            </h1>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Klicke das Notfallbild und die gezielten Abfragepunkte durch — am Ende erhältst du den passenden Alarmvorschlag samt Fahrzeugempfehlung.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {(selectedCategory || result) && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Neu starten</span>
            </button>
          )}
          {isPopup && onClosePopup && (
            <button
              type="button"
              onClick={onClosePopup}
              aria-label="Notrufabfrage schließen"
              className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 5-W Kopfdaten (optional direkt während des Gesprächs eintragen) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 space-y-1">
          <label
            htmlFor={isPopup ? 'sna-loc-popup' : 'sna-loc'}
            className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
          >
            Wo ist der Notfall? (Einsatzort / Straße · optional)
          </label>
          <input
            id={isPopup ? 'sna-loc-popup' : 'sna-loc'}
            type="text"
            maxLength={160}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="z. B. Aachener Straße 88, Köln-Braunsfeld"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="md:col-span-3 space-y-1">
          <label
            htmlFor={isPopup ? 'sna-preset-popup' : 'sna-preset'}
            className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
          >
            Kölner Objekt-Vorlage
          </label>
          <select
            id={isPopup ? 'sna-preset-popup' : 'sna-preset'}
            value=""
            onChange={(e) => {
              const p = COLOGNE_LOCATION_PRESETS.find((x) => x.name === e.target.value);
              if (p) setLocation(`${p.name} (${p.district})`);
            }}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="">Schnellwahl...</option>
            {COLOGNE_LOCATION_PRESETS.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-4 space-y-1">
          <label
            htmlFor={isPopup ? 'sna-caller-popup' : 'sna-caller'}
            className="block text-[11px] font-medium text-slate-700 dark:text-slate-300"
          >
            Anrufer / Rückruf / Besonderheit (optional)
          </label>
          <input
            id={isPopup ? 'sna-caller-popup' : 'sna-caller'}
            type="text"
            maxLength={140}
            value={callerInfo}
            onChange={(e) => setCallerInfo(e.target.value)}
            placeholder="z. B. Herr Müller · 2. OG links · Zufahrt Hof"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      {/* Bisheriger Abfrage-Verlauf (Brotkrumen) */}
      {(selectedCategory || history.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={handleReset}
              className="hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              Kategorien
            </button>
            {selectedCategory && (
              <>
                <span aria-hidden="true">/</span>
                <span className="text-amber-800 dark:text-amber-300 font-medium">{selectedCategory.title}</span>
              </>
            )}
            {history.map((item, idx) => (
              <React.Fragment key={`${item.stepId}_${idx}`}>
                <span aria-hidden="true">/</span>
                <span className="text-slate-800 dark:text-slate-200">{item.answerSummary}</span>
              </React.Fragment>
            ))}
          </div>

          <button
            type="button"
            onClick={handleStepBack}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Schritt zurück</span>
          </button>
        </div>
      )}

      {/* PHASE 1: Hauptkategorie auswählen */}
      {!selectedCategory && !result && (
        <section className="space-y-3">
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            1. Was ist passiert? — Notfallkategorie wählen
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {EMERGENCY_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.id];
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  className={`text-left rounded-xl border bg-white dark:bg-slate-900 p-4 transition-colors flex items-start justify-between gap-3 ${cat.accentClass}`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{cat.title}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {cat.subtitle}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0 mt-0.5 opacity-80" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* PHASE 2: Gezielte Klick-Frage */}
      {activeStep && !result && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="space-y-1">
            <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
              Abfrageschritt {history.length + 2}
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {activeStep.question}
            </h2>
            {activeStep.hint && (
              <p className="text-xs text-slate-600 dark:text-slate-400">{activeStep.hint}</p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeStep.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectOption(opt)}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-amber-500/70 hover:bg-slate-100/90 dark:hover:bg-slate-900/90 p-4 transition-colors flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                    {opt.label}
                  </div>
                  {opt.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {opt.description}
                    </p>
                  )}
                </div>
                <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* PHASE 3: Ergebnis — Passender Alarmvorschlag + AAO-Fahrzeuge */}
      {result && (
        <section
          className={`rounded-xl border p-5 space-y-5 ${
            result.urgency === 'critical'
              ? 'border-red-600/70 bg-white dark:bg-slate-900'
              : result.urgency === 'urgent'
              ? 'border-amber-600/70 bg-white dark:bg-slate-900'
              : 'border-emerald-300 dark:border-emerald-700/60 bg-white dark:bg-slate-900'
          }`}
        >
          {/* Ergebnis-Kopf */}
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono">
                <span
                  className={
                    result.urgency === 'critical'
                      ? 'text-red-600 dark:text-red-400 font-bold'
                      : result.urgency === 'urgent'
                      ? 'text-amber-600 dark:text-amber-400 font-semibold'
                      : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                  }
                >
                  Alarmvorschlag · {result.urgencyLabel}
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-700 dark:text-slate-300">
                  {result.priority === 'sosi' ? 'Mit Sonderrechten (SoSi)' : 'Ohne SoSi / Info'}
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-600 dark:text-slate-400">{result.radioChannel}</span>
              </div>

              <h2 className="font-display text-xl md:text-2xl font-bold text-slate-900 dark:text-white">
                {result.keyword}
              </h2>

              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {result.summary}
              </p>
            </div>

            <button
              type="button"
              onClick={handleTransfer}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Alarmvorschlag in Leitstelle übernehmen</span>
            </button>
          </div>

          {/* Zwei Spalten: Links Fahrzeug-AAO (klickbar), Rechts Anrufer-Soforthinweise */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Fahrzeug-AAO */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Empfohlene AAO:{' '}
                  <span className="font-mono text-amber-800 dark:text-amber-300">
                    {result.requiredVehicles.map((r) => r.label).join(' · ')}
                  </span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-400">
                  {selectedVehicleIds.length} Kfz ausgewählt
                </span>
              </div>

              {vehicles.length === 0 ? (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-600 dark:text-slate-400">
                  Noch keine Fahrzeuge im Fuhrpark angelegt.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {vehicles.map((veh) => {
                    const checked = selectedVehicleIds.includes(veh.id);
                    const isRecommended = matchedVehicles.some((m) => m.id === veh.id);
                    const crewList = veh.crew ?? [];
                    const maxSeats = veh.maxCrew ?? 6;
                    return (
                      <button
                        key={veh.id}
                        type="button"
                        onClick={() => toggleVehicleId(veh.id)}
                        className={`text-left rounded-lg border p-2.5 transition-colors flex items-start justify-between gap-2 ${
                          checked
                            ? 'border-red-500 bg-red-50 dark:bg-red-950/30'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-300 hover:dark:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <Truck
                              className={`w-3.5 h-3.5 shrink-0 ${
                                checked ? 'text-red-600 dark:text-red-400' : 'text-slate-500'
                              }`}
                            />
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {veh.callsign}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                            <span>
                              {veh.status === 'einsatzbereit'
                                ? 'S2 Frei'
                                : veh.status === 'im_einsatz'
                                ? 'S4 Einsatz'
                                : 'S6 a. D.'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Users className="w-3 h-3 text-slate-500" />
                              {crewList.length}/{maxSeats}
                            </span>
                            {isRecommended && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-800 dark:text-amber-300 font-medium">AAO</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 mt-0.5 ${
                            checked
                              ? 'border-red-500 bg-red-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Disponenten-Soforthinweise & Lagemeldung */}
            <div className="lg:col-span-5 space-y-3">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2">
                <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Soforthinweise an den Anrufer (Leitfaden)
                </div>
                <ul className="space-y-1.5 text-xs text-slate-800 dark:text-slate-200">
                  {result.callerInstructions.map((tip, idx) => (
                    <li key={idx} className="flex items-start gap-2 leading-snug">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1">
                <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Automatische Lagemeldung für den Melder
                </div>
                <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed break-words">
                  {generatedDetails}
                </p>
              </div>
            </div>
          </div>

          {/* Fußleiste mit Aktionen */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleStepBack}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Letzte Antwort ändern</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Neue Abfrage</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleTransfer}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white transition-colors whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>In Leitstelle übernehmen ({selectedVehicleIds.length} Kfz)</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
