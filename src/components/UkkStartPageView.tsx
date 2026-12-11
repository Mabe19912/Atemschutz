import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarDays,
  Clock,
  Cloud,
  Droplets,
  FileCheck2,
  FolderOpen,
  Gauge,
  HeartPulse,
  Lock,
  LogIn,
  LogOut,
  Network,
  PhoneCall,
  RefreshCw,
  Stethoscope,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  ALL_RD_SLOT_IDS,
  RD_LEVEL_1_LEITUNG,
  RD_LEVEL_3_NOTARZT_UNITS,
  RD_LEVEL_4_RTW_UNITS,
  type RdRosterState,
} from '../data/rdRosterStructure';
import type { DutyUser, RpUser } from './RpLoginModal';

interface KoelnWeatherData {
  station: string;
  sourceUrl: string;
  condition: string;
  temperature: string;
  feelsLike: string;
  humidity: string;
  pressure: string;
  wind: string;
  windGust: string;
  windDirection: string;
  rainRate: string;
  fetchedAtIso: string;
}

export type UkkTab =
  | 'ukk_home'
  | 'ukk_lagekarte_rd'
  | 'ukk_roster'
  | 'ukk_personnel'
  | 'ukk_notruf'
  | 'ukk_todesfeststellung'
  | 'ukk_dokumente'
  | 'ukk_duty_times'
  | 'ukk_feedback_inbox'
  | 'ukk_admin';

interface UkkStartPageViewProps {
  nowMs: number;
  rpUser: RpUser | null;
  isCloudMode: boolean;
  userEmail?: string | null;
  isDutyClockedIn: boolean;
  dutyClockedInAt?: string;
  clockedInUsers: DutyUser[];
  dutyLoading: boolean;
  rdRoster: RdRosterState;
  documentsCount: number;
  onClockIn: () => void;
  onClockOut: () => void;
  onForceLogoutUser?: (userId: string) => Promise<{
    ok: boolean;
    error?: string;
    rpName?: string;
    wasClockedIn?: boolean;
    removedFromVehicles?: boolean;
  }>;
  onNavigate: (tab: UkkTab) => void;
  onSwitchToBf: () => void;
}

export const UkkStartPageView: React.FC<UkkStartPageViewProps> = ({
  nowMs,
  rpUser,
  isCloudMode,
  userEmail,
  isDutyClockedIn,
  dutyClockedInAt,
  clockedInUsers,
  dutyLoading,
  rdRoster,
  documentsCount,
  onClockIn,
  onClockOut,
  onForceLogoutUser,
  onNavigate,
  onSwitchToBf,
}) => {
  const [busyLogoutId, setBusyLogoutId] = useState<string | null>(null);
  const [logoutFeedback, setLogoutFeedback] = useState<string | null>(null);
  const isAdmin = rpUser?.role === 'admin' && Boolean(onForceLogoutUser);

  const handleForceLogout = async (u: DutyUser) => {
    if (!onForceLogoutUser) return;
    setLogoutFeedback(null);
    setBusyLogoutId(u.id);
    try {
      const res = await onForceLogoutUser(u.id);
      setLogoutFeedback(
        res.ok
          ? `„${u.rpName}“ wurde abgemeldet und ausgestempelt.`
          : res.error || 'Abmelden fehlgeschlagen.'
      );
    } finally {
      setBusyLogoutId(null);
    }
  };
  const [weather, setWeather] = useState<KoelnWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const loadWeather = useCallback(async (force = false) => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const res = await fetch(force ? '/api/weather/koeln?force=1' : '/api/weather/koeln');
      const data = (await res.json()) as { weather?: KoelnWeatherData; error?: string };
      if (!res.ok || !data.weather) {
        setWeatherError(data.error || 'Wetterdaten aktuell nicht verfügbar.');
      } else {
        setWeather(data.weather);
      }
    } catch {
      setWeatherError('Verbindung zu den Kölner Wetterdaten fehlgeschlagen.');
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWeather(false);
    const interval = window.setInterval(() => {
      void loadWeather(false);
    }, 2 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [loadWeather]);

  const currentTimeStr = new Date(nowMs).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const currentDateStr = new Date(nowMs).toLocaleDateString('de-DE', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const clockedInTime =
    isDutyClockedIn && dutyClockedInAt
      ? new Date(dutyClockedInAt).toLocaleTimeString('de-DE', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';

  const filledRdSlots = ALL_RD_SLOT_IDS.filter((id) => Boolean(rdRoster.assignments[id]?.name)).length;
  const filledLeadership = RD_LEVEL_1_LEITUNG.filter((s) =>
    Boolean(rdRoster.assignments[s.slotId]?.name)
  ).length;
  const activeNotarztUnits = RD_LEVEL_3_NOTARZT_UNITS.filter((u) =>
    u.slots.some((s) => Boolean(rdRoster.assignments[s.slotId]?.name))
  ).length;
  const activeRtwUnits = RD_LEVEL_4_RTW_UNITS.filter((u) =>
    u.slots.some((s) => Boolean(rdRoster.assignments[s.slotId]?.name))
  ).length;

  return (
    <div className="space-y-6">
      {/* UKK Header: Identität + Uhrzeit + Kölner Live-Wetter */}
      <section className="rounded-xl border border-rose-900/50 bg-slate-900 p-5 md:p-6 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-5 flex items-center gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-rose-500/40 bg-rose-950/50 flex items-center justify-center shrink-0 shadow-lg">
              <HeartPulse className="w-9 h-9 text-rose-400" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-mono text-rose-400 uppercase tracking-wider">
                Unfallklinikum Köln · Rettungsdienst
              </div>
              <h1 className="font-display text-2xl font-semibold text-white tracking-tight leading-snug">
                UKK Rettungsdienst & Disposition
              </h1>
              <div className="text-xs text-slate-400 truncate">
                {rpUser
                  ? `${rpUser.rank ? `${rpUser.rank} ` : ''}${rpUser.rpName}${
                      rpUser.role === 'admin' ? ' · Administrator' : ''
                    }`
                  : isCloudMode
                  ? `Cloud-Sync (${userEmail})`
                  : 'Lokalbetrieb'}
              </div>
            </div>
          </div>

          {/* Aktuelle Uhrzeit & Datum */}
          <div className="lg:col-span-3 rounded-lg border border-slate-800 bg-slate-950/80 px-4 py-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <Clock className="w-3.5 h-3.5 text-rose-400" />
              <span>Aktuelle Uhrzeit & Datum</span>
            </div>
            <div className="font-mono tabular-nums text-3xl font-bold text-white tracking-tight">
              {currentTimeStr}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-300">
              <CalendarDays className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">{currentDateStr}</span>
            </div>
          </div>

          {/* Live-Wetterdaten Stadt Köln */}
          <div className="lg:col-span-4 rounded-lg border border-slate-800 bg-slate-950/80 px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <Cloud className="w-3.5 h-3.5 text-rose-400" />
                <span>Wetter Stadt Köln (koeln-wetter.app)</span>
              </div>
              <button
                type="button"
                onClick={() => void loadWeather(true)}
                disabled={weatherLoading}
                title="Kölner Wetterdaten aktualisieren"
                className="p-1 rounded border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-white transition-colors disabled:opacity-50"
                aria-label="Wetter aktualisieren"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {weatherError && !weather ? (
              <div className="text-xs text-red-300">{weatherError}</div>
            ) : weather ? (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-2">
                    <Thermometer className="w-4 h-4 text-rose-400 self-center shrink-0" />
                    <span className="font-mono tabular-nums text-2xl font-bold text-white">
                      {weather.temperature}
                    </span>
                    <span className="text-xs text-slate-300">{weather.condition}</span>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    Gefühlt {weather.feelsLike}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-300 pt-1 border-t border-slate-800/80">
                  <div className="flex items-center gap-1.5 truncate">
                    <Wind className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">
                      {weather.wind} · {weather.windDirection}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <Droplets className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>
                      Feuchte {weather.humidity} · {weather.rainRate}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <Gauge className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Luftdruck {weather.pressure}</span>
                  </div>
                  <div className="text-slate-500 truncate text-right">
                    Böen {weather.windGust}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400">Lade Wetterdaten aus Köln...</div>
            )}
          </div>
        </div>

        {/* Schnellaktionen */}
        <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('ukk_notruf')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-sm font-semibold text-white transition-colors whitespace-nowrap"
          >
            <PhoneCall className="w-4 h-4" />
            <span>Notrufabfrage RD starten</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ukk_roster')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-sm font-medium text-slate-100 transition-colors whitespace-nowrap"
          >
            <Network className="w-4 h-4 text-rose-400" />
            <span>Fahrzeugeinteilung RD</span>
          </button>

          {(rpUser || isCloudMode) &&
            (isDutyClockedIn ? (
              <button
                type="button"
                disabled={dutyLoading}
                onClick={onClockOut}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-emerald-700/70 bg-emerald-950/50 hover:bg-emerald-900/60 disabled:opacity-60 text-sm font-medium text-emerald-200 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-4 h-4 text-emerald-400" />
                <span>Ausstempeln{clockedInTime ? ` (seit ${clockedInTime})` : ''}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={dutyLoading}
                onClick={onClockIn}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-rose-600/60 bg-rose-950/40 hover:bg-rose-900/50 disabled:opacity-60 text-sm font-medium text-rose-200 transition-colors whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 text-rose-400" />
                <span>Jetzt Einstempeln</span>
              </button>
            ))}

          <button
            type="button"
            onClick={onSwitchToBf}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-amber-600/50 bg-slate-950 hover:bg-slate-800 text-xs font-medium text-amber-300 transition-colors whitespace-nowrap"
          >
            <Building2 className="w-4 h-4" />
            <span>Zur Berufsfeuerwehr Köln</span>
          </button>

          {rpUser && (
            <div className="ml-auto flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>
                Eingestempelt im Dienst:{' '}
                <strong className="text-slate-200 font-mono tabular-nums">
                  {clockedInUsers.length}
                </strong>
              </span>
              {clockedInUsers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {clockedInUsers.map((u) => {
                    const isSelf = u.id === rpUser.id;
                    return (
                      <span
                        key={u.id}
                        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-slate-800 bg-slate-950 text-[11px] text-slate-200"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span>{u.rpName}</span>
                        {isAdmin && !isSelf && (
                          <button
                            type="button"
                            disabled={busyLogoutId === u.id}
                            onClick={() => void handleForceLogout(u)}
                            title={`${u.rpName} abmelden & ausstempeln`}
                            className="inline-flex items-center gap-0.5 ml-0.5 px-1.5 py-0.5 rounded border border-amber-600/50 bg-amber-950/50 hover:bg-amber-900/70 text-[10px] font-medium text-amber-200 transition-colors disabled:opacity-50"
                          >
                            <LogOut className="w-2.5 h-2.5" />
                            <span>{busyLogoutId === u.id ? '...' : 'Abmelden'}</span>
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
        {logoutFeedback && (
          <div className="mt-3 rounded-lg border border-amber-700/50 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
            {logoutFeedback}
          </div>
        )}
      </section>

      {/* Live RD-Status-Überblick */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="text-xs text-slate-400">RD-Besetzung (UKK)</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-white">
            {filledRdSlots} / {ALL_RD_SLOT_IDS.length}
          </div>
          <div className="mt-1 text-xs text-slate-400 truncate">
            {rdRoster.shiftName}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="text-xs text-slate-400">Einsatzleitung RD (LNA / OrgL)</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-amber-400">
            {filledLeadership} / {RD_LEVEL_1_LEITUNG.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            MANV- & Großlagenführung
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="text-xs text-slate-400">Besetzte Rettungsmittel</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-emerald-400">
            {activeNotarztUnits + activeRtwUnits}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {activeNotarztUnits} NEF/ITW · {activeRtwUnits} RTW/KTW
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="text-xs text-slate-400">Wichtige Dokumente</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-sky-400">
            {documentsCount}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            SOPs, Checklisten & Ablage
          </div>
        </div>
      </section>

      {/* Alle UKK Rettungsdienst-Module mit 1 Klick */}
      <section className="space-y-3">
        <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400">
          Unfallklinikum Köln — Direktzugriff Rettungsdienst
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('ukk_lagekarte_rd')}
            className="text-left rounded-xl border border-rose-600/50 bg-slate-900 hover:border-rose-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                <HeartPulse className="w-4 h-4 text-rose-400" />
                <span>Lagekarte Rettungsdienst</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Taktische Lagekarte für LNA, OrgL RD & Rettungsdienst mit mSTaRT-Sichtung (SK I–IV), BHP, Patientenablage & Rettungsmitteln.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-rose-400 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ukk_roster')}
            className="text-left rounded-xl border border-rose-600/40 bg-slate-900 hover:border-rose-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                <Network className="w-4 h-4 text-rose-400" />
                <span>Fahrzeugeinteilung RD</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Rang- & Fahrzeugpyramide von oben nach unten: LNA, OrgL RD, NA, NEF 1–2, ITW 1, RTW 1–4 & KTW 1 in Echtzeit besetzen.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-rose-400 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ukk_notruf')}
            className="text-left rounded-xl border border-amber-600/40 bg-slate-900 hover:border-amber-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                <PhoneCall className="w-4 h-4 text-amber-400" />
                <span>Notrufabfrage RD (Disponent)</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Strukturierte Notrufabfrage für UKK-Disponenten mit automatischen Alarmvorschlägen für Rettungsdienst & Feuerwehr (ohne Leitstellen-Anbindung).
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-amber-400 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ukk_todesfeststellung')}
            className="text-left rounded-xl border border-sky-600/40 bg-slate-900 hover:border-sky-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                <FileCheck2 className="w-4 h-4 text-sky-400" />
                <span>Regeln der Todesfeststellung</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Sichere vs. unsichere Todeszeichen, Arztvorbehalt, NotSan-Handlungsrahmen, Todesart & Polizei-Meldepflicht inkl. Einsatz-Checkliste.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-sky-400 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ukk_dokumente')}
            className="text-left rounded-xl border border-emerald-600/40 bg-slate-900 hover:border-emerald-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                <FolderOpen className="w-4 h-4 text-emerald-400" />
                <span>Wichtige Dokumente ({documentsCount})</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Zentrale Ablage für SOPs, Medikamentenlisten, Übergabeschemata, Hygiene- & MANV-Dokumente mit Upload und Download.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ukk_duty_times')}
            className="text-left rounded-xl border border-slate-800 bg-slate-900 hover:border-slate-700 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                <Activity className="w-4 h-4 text-rose-400" />
                <span>Dienstzeiten & Wochenübersicht</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Gemeinsame Dienstzeiterfassung mit Wochenstunden-Übersicht für alle eingestempelten Kräfte.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ukk_feedback_inbox')}
            className="text-left rounded-xl border border-slate-800 bg-slate-900 hover:border-slate-700 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-white">
                <Lock className="w-4 h-4 text-slate-400" />
                <span>Feedback-Auswertung</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Geschützte Auswertung aller Kollegen-Rückmeldungen (nur mit Inhaber-Zugangsdaten lesbar).
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
          </button>
        </div>
      </section>

      <div className="rounded-xl border border-slate-800/80 bg-slate-900/60 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
        <div className="inline-flex items-center gap-2">
          <Stethoscope className="w-4 h-4 text-rose-400 shrink-0" />
          <span>Berufsfeuerwehr Köln und Unfallklinikum Köln — WIR. GEMEINSAM. FÜR KÖLN.</span>
        </div>
        <span className="font-mono text-[11px] text-slate-500">UKK Portal · Rettungsdienst</span>
      </div>
    </div>
  );
};
