import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Ambulance,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Droplets,
  FileCheck2,
  FileText,
  FolderOpen,
  Gauge,
  GitFork,
  GraduationCap,
  HeartPulse,
  Lock,
  LogIn,
  LogOut,
  Network,
  PhoneCall,
  RefreshCw,
  Settings,
  Shield,
  Stethoscope,
  StopCircle,
  Thermometer,
  Users,
  Wind,
} from 'lucide-react';
import {
  ALL_RD_SLOT_IDS,
  RD_LEVEL_1_LEITUNG,
  RD_LEVEL_3_NOTARZT_UNITS,
  RD_LEVEL_4_RTW_UNITS,
  type RdRosterState,
} from '../data/rdRosterStructure';
import {
  createDefaultUkkOrganigrammState,
  type UkkOrganigrammState,
} from '../data/ukkOrganigrammData';
import {
  getUserRoleLabel,
  hasApplicantReviewAccess,
  isAdminOrHigher,
} from '../types/sg1AndExams';
import { DiscordButton } from './DiscordButton';
import { PWAInstallButton } from './PWAInstallButton';
import type { DutyUser, RpUser } from './RpLoginModal';
import { UkkLogo } from './UkkLogo';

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
  | 'ukk_manual'
  | 'ukk_lagekarte_rd'
  | 'ukk_roster'
  | 'ukk_personnel'
  | 'ukk_organigramm'
  | 'ukk_dept_klinikleitung'
  | 'ukk_dept_verwaltungsdirektion'
  | 'ukk_dept_aerztliche_direktion'
  | 'ukk_dept_rettungsdienst'
  | 'ukk_dept_personalabteilung'
  | 'ukk_dept_schulleitung'
  | 'ukk_notruf'
  | 'ukk_gefahrgut'
  | 'ukk_todesfeststellung'
  | 'ukk_dokumente'
  | 'ukk_au_generator'
  | 'ukk_ausbildungsraum_1'
  | 'ukk_ausbildungsraum_2'
  | 'ukk_ausbildungsraum_3'
  | 'ukk_raum_quatschecke'
  | 'ukk_duty_times'
  | 'ukk_training_ticker'
  | 'ukk_feedback_inbox'
  | 'ukk_admin_vehicles'
  | 'ukk_admin';

interface UkkStartPageViewProps {
  nowMs: number;
  rpUser: RpUser | null;
  isCloudMode: boolean;
  userEmail?: string | null;
  isDutyClockedIn: boolean;
  dutyClockedInAt?: string;
  clockedInUsers: DutyUser[];
  allClockedInUsers?: DutyUser[];
  dutyLoading: boolean;
  rdRoster: RdRosterState;
  ukkOrganigramm?: UkkOrganigrammState;
  documentsCount: number;
  onClockIn: (originEl?: HTMLElement | null) => void;
  onClockOut: () => void;
  onClockOutUser?: (userId: string) => Promise<{
    ok: boolean;
    error?: string;
    rpName?: string;
    wasClockedIn?: boolean;
    removedFromVehicles?: boolean;
  }>;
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
  allClockedInUsers,
  dutyLoading,
  rdRoster,
  ukkOrganigramm,
  documentsCount,
  onClockIn,
  onClockOut,
  onClockOutUser,
  onForceLogoutUser,
  onNavigate,
  onSwitchToBf,
}) => {
  const effectiveOrg = ukkOrganigramm || createDefaultUkkOrganigrammState();
  const [busyLogoutId, setBusyLogoutId] = useState<string | null>(null);
  const [logoutFeedback, setLogoutFeedback] = useState<string | null>(null);
  const [showAllOrgsClockedIn, setShowAllOrgsClockedIn] = useState(false);
  const [ukkTopicTab, setUkkTopicTab] = useState<'rettungsmittel' | 'organigramm' | 'klinik'>(
    'rettungsmittel'
  );
  const [quickArea, setQuickArea] = useState<
    'core' | 'klinik' | 'organisation' | 'fachbereiche' | 'verwaltung'
  >('core');
  const [showOnboardingGuide, setShowOnboardingGuide] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('bf_koeln_hide_start_guide_v1') !== '1';
    } catch {
      return true;
    }
  });

  const toggleOnboardingGuide = () => {
    setShowOnboardingGuide((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('bf_koeln_hide_start_guide_v1', next ? '0' : '1');
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  const isAdmin = isAdminOrHigher(rpUser?.role) && Boolean(onClockOutUser || onForceLogoutUser);
  const visibleClockedInUsers =
    isAdmin && showAllOrgsClockedIn && Array.isArray(allClockedInUsers)
      ? allClockedInUsers
      : clockedInUsers;

  const formatRunningShift = (clockedInAt?: string): string => {
    if (!clockedInAt) return '';
    const startMs = new Date(clockedInAt).getTime();
    if (!Number.isFinite(startMs)) return '';
    const sec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleAdminClockOut = async (u: DutyUser) => {
    if (!onClockOutUser) return;
    setLogoutFeedback(null);
    setBusyLogoutId(u.id);
    try {
      const res = await onClockOutUser(u.id);
      setLogoutFeedback(
        res.ok
          ? `Dienstzeit von „${u.rpName}“ wurde beendet und verbucht.`
          : res.error || 'Dienstzeit konnte nicht beendet werden.'
      );
    } finally {
      setBusyLogoutId(null);
    }
  };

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
  const allPreviewUnits = [...RD_LEVEL_3_NOTARZT_UNITS, ...RD_LEVEL_4_RTW_UNITS];

  return (
    <div className="space-y-6">
      {/* Weihnachtsgruß-Banner (kompakt & zentriert, ohne Beschnitt) */}
      <section className="max-w-lg mx-auto rounded-xl border border-amber-500/35 bg-white dark:bg-slate-900 overflow-hidden shadow-md">
        <img
          src="/assets/aistudio/image_ee7c89e3_cb7852ca.jpg"
          alt="Frohe Weihnachten wünscht Werner – Feuerwehr Stadt Köln"
          referrerPolicy="no-referrer"
          className="w-full h-auto block object-contain"
        />
      </section>

      {/* Top UKK-Kopf: Identisch zur BF Startseite — UKK Logo + Uhrzeit/Datum + Live-Wetter Köln */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Logo & UKK-Identität */}
          <div className="lg:col-span-5 flex items-center gap-4">
            <UkkLogo variant="mark" className="w-16 h-16 sm:w-20 sm:h-20 shrink-0" />
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-mono text-[#C8102E] dark:text-rose-400 uppercase tracking-wider font-semibold">
                UKK · Unfallkliniken Köln
              </div>
              <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white tracking-tight leading-snug">
                UKK Verwaltung
              </h1>
              <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                {rpUser
                  ? `${rpUser.rank ? `${rpUser.rank} ` : ''}${rpUser.rpName}${
                      rpUser.role !== 'user' ? ` · ${getUserRoleLabel(rpUser.role)}` : ''
                    }`
                  : isCloudMode
                  ? `Cloud-Sync (${userEmail})`
                  : 'Lokalbetrieb'}
              </div>
            </div>
          </div>

          {/* Aktuelle Uhrzeit & Datum */}
          <div className="lg:col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 px-4 py-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <Clock className="w-3.5 h-3.5 text-[#C8102E] dark:text-rose-400" />
              <span>Aktuelle Uhrzeit &amp; Datum</span>
            </div>
            <div className="font-mono tabular-nums text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              {currentTimeStr}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
              <CalendarDays className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">{currentDateStr}</span>
            </div>
          </div>

          {/* Live-Wetterdaten Stadt Köln */}
          <div className="lg:col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                <Cloud className="w-3.5 h-3.5 text-[#C8102E] dark:text-rose-400" />
                <span>Wetter Stadt Köln (koeln-wetter.app)</span>
              </div>
              <button
                type="button"
                onClick={() => void loadWeather(true)}
                disabled={weatherLoading}
                title="Kölner Wetterdaten aktualisieren"
                className="p-1 rounded border border-slate-200 dark:border-slate-800 hover:border-slate-300 hover:dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white transition-colors disabled:opacity-50"
                aria-label="Wetter aktualisieren"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {weatherError && !weather ? (
              <div className="text-xs text-red-800 dark:text-red-300">{weatherError}</div>
            ) : weather ? (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-2">
                    <Thermometer className="w-4 h-4 text-[#C8102E] dark:text-rose-400 self-center shrink-0" />
                    <span className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                      {weather.temperature}
                    </span>
                    <span className="text-xs text-slate-700 dark:text-slate-300">
                      {weather.condition}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
                    Gefühlt {weather.feelsLike}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-700 dark:text-slate-300 pt-1 border-t border-slate-200/80 dark:border-slate-800/80">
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
                  <div className="text-slate-500 truncate text-right">Böen {weather.windGust}</div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Lade Wetterdaten aus Köln...
              </div>
            )}
          </div>
        </div>

        {/* Schnellaktionen (identische Button-Hierarchie zur BF Startseite) */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('ukk_notruf')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C8102E] hover:bg-rose-600 text-sm font-semibold text-white transition-colors whitespace-nowrap"
          >
            <PhoneCall className="w-4 h-4" />
            <span>Notrufabfrage RD starten</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ukk_organigramm')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap"
          >
            <GitFork className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
            <span>UKK Organigramm</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ukk_au_generator')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-amber-400/70 dark:border-amber-500/50 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-sm font-semibold text-amber-900 dark:text-amber-200 transition-colors whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>AU-Generator</span>
          </button>

          {(rpUser || isCloudMode) &&
            (isDutyClockedIn ? (
              <button
                type="button"
                disabled={dutyLoading}
                onClick={onClockOut}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-60 text-sm font-medium text-emerald-800 dark:text-emerald-200 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Ausstempeln{clockedInTime ? ` (seit ${clockedInTime})` : ''}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={dutyLoading}
                onClick={(e) => onClockIn(e.currentTarget)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#C8102E]/60 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 disabled:opacity-60 text-sm font-medium text-rose-800 dark:text-rose-200 transition-colors whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                <span>Jetzt Einstempeln</span>
              </button>
            ))}

          <button
            type="button"
            onClick={() => onNavigate('ukk_manual')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
            <span>Benutzerhandbuch</span>
          </button>

          <button
            type="button"
            onClick={onSwitchToBf}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-amber-600/50 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-amber-800 dark:text-amber-300 transition-colors whitespace-nowrap"
          >
            <Building2 className="w-4 h-4" />
            <span>Zur BF Verwaltung</span>
          </button>

          <DiscordButton label="Discord" />

          <PWAInstallButton variant="hero" label="App herunterladen" />
        </div>

        {/* Aktuell im UKK-Dienst eingestempelt (getrennt von BF Köln!) */}
        {rpUser && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  Aktuell im Dienst eingestempelt ({showAllOrgsClockedIn ? 'UKK & BF' : 'UKK'}):{' '}
                  <strong className="text-slate-900 dark:text-white font-mono tabular-nums">
                    {visibleClockedInUsers.length}
                  </strong>
                </span>
              </div>
              {isAdmin && (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAllOrgsClockedIn((v) => !v)}
                    className="text-[11px] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white underline underline-offset-2"
                  >
                    {showAllOrgsClockedIn ? 'Nur UKK anzeigen' : 'Auch BF anzeigen'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('ukk_admin')}
                    className="text-[11px] text-rose-700 dark:text-rose-300 hover:text-rose-500 underline underline-offset-2"
                  >
                    Benutzerverwaltung →
                  </button>
                </div>
              )}
            </div>

            {visibleClockedInUsers.length === 0 ? (
              <div className="text-xs text-slate-500">
                Aktuell ist niemand im UKK-Dienst eingestempelt.
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {visibleClockedInUsers.map((u) => {
                  const isSelf = u.id === rpUser.id;
                  const running = formatRunningShift(u.clockedInAt);
                  const isUkkUser = u.org === 'ukk';
                  return (
                    <div
                      key={u.id}
                      className="inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/90 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                      <span className="font-medium text-slate-900 dark:text-white">{u.rpName}</span>
                      {showAllOrgsClockedIn && (
                        <span className="text-[10px] font-mono text-slate-500">
                          {isUkkUser ? 'UKK' : 'BF'}
                        </span>
                      )}
                      {running && (
                        <span className="font-mono tabular-nums text-[11px] text-emerald-800 dark:text-emerald-300">
                          {running}
                        </span>
                      )}
                      {isAdmin && onClockOutUser && (
                        <button
                          type="button"
                          disabled={busyLogoutId === u.id}
                          onClick={() => void handleAdminClockOut(u)}
                          title={`Dienstzeit von ${u.rpName} beenden & verbuchen`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500 hover:bg-amber-400 text-[11px] font-semibold text-slate-950 transition-colors disabled:opacity-50"
                        >
                          <StopCircle className="w-3 h-3" />
                          <span>{busyLogoutId === u.id ? '...' : 'Dienstzeit beenden'}</span>
                        </button>
                      )}
                      {isAdmin && !isSelf && onForceLogoutUser && (
                        <button
                          type="button"
                          disabled={busyLogoutId === u.id}
                          onClick={() => void handleForceLogout(u)}
                          title={`${u.rpName} komplett abmelden (inkl. Sitzung beenden)`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10px] text-slate-700 dark:text-slate-300 transition-colors disabled:opacity-50"
                        >
                          <LogOut className="w-2.5 h-2.5" />
                          <span>Abmelden</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {logoutFeedback && (
              <div className="rounded-lg border border-amber-300 dark:border-amber-700/50 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                {logoutFeedback}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Ruhiger 3-Schritte-Einstieg (identisch zur BF Startseite) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={toggleOnboardingGuide}
            aria-expanded={showOnboardingGuide}
            className="inline-flex items-center gap-2 text-left text-sm font-semibold text-slate-900 dark:text-white hover:text-[#C8102E] dark:hover:text-rose-400 transition-colors"
          >
            <BookOpen className="w-4 h-4 text-[#C8102E] dark:text-rose-400 shrink-0" />
            <span>Neu im UKK-Portal? So findest du dich in 3 Schritten zurecht</span>
            {showOnboardingGuide ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ukk_manual')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C8102E] dark:text-rose-400 hover:underline whitespace-nowrap"
          >
            <span>Vollständiges Benutzerhandbuch öffnen</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        {showOnboardingGuide && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="space-y-1">
              <div className="font-mono text-xs font-semibold text-[#C8102E] dark:text-rose-400">
                01. UKK-Dienst starten
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Einstempeln &amp; Dienstplan prüfen
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Klicke oben auf „Jetzt Einstempeln“ und trage deine Früh-, Spät- oder Nachtschicht
                im eigenen UKK-Dienstplan ein.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono text-xs font-semibold text-[#C8102E] dark:text-rose-400">
                02. Rettungsmittel besetzen
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                NEF, ITW, RTW &amp; Klinik-Dienst
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Prüfe hier drunter alle UKK-Rettungsmittel oder trage dich direkt in der
                Fahrzeugeinteilung RD ein.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono text-xs font-semibold text-[#C8102E] dark:text-rose-400">
                03. Ansprechpartner &amp; Themen
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                UKK Organigramm &amp; Fachbereiche
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Im UKK Organigramm findest du Klinikleitung, Ärztliche Direktion, Rettungsdienst,
                Personalabteilung &amp; Schulleitung.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* UKK Themen- & Live-Reiter (spiegelt den Fahrzeug-Reiter der BF Startseite mit UKK-Themen!) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              UKK Themen &amp; Live-Übersicht
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Rettungsmittel-Besetzung, UKK-Leitungsstruktur (Organigramm) und Klinik-Schwerpunkte auf einen Blick.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'rettungsmittel', label: 'Rettungsmittel RD' },
                { id: 'organigramm', label: 'UKK Organigramm' },
                { id: 'klinik', label: 'Klinik & Dienstplan' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setUkkTopicTab(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  ukkTopicTab === t.id
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5">
          {ukkTopicTab === 'rettungsmittel' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {allPreviewUnits.slice(0, 8).map((unit) => {
                  const crewNames = unit.slots
                    .map((s) => rdRoster.assignments[s.slotId]?.name)
                    .filter(Boolean) as string[];
                  const isStaffed = crewNames.length > 0;
                  return (
                    <button
                      key={unit.unitId}
                      type="button"
                      onClick={() => onNavigate('ukk_roster')}
                      className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-[#C8102E]/60 p-3.5 transition-colors space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {unit.callsign}
                        </span>
                        <span
                          className={`text-[10px] font-mono font-semibold ${
                            isStaffed
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {crewNames.length}/{unit.slots.length}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{unit.unitType}</div>
                      <div className="text-[11px] text-slate-700 dark:text-slate-300 truncate">
                        {isStaffed ? crewNames.join(' · ') : 'Noch nicht besetzt'}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onNavigate('ukk_roster')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8102E] dark:text-rose-400 hover:underline"
                >
                  <span>Zur vollständigen UKK Fahrzeugeinteilung RD</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {ukkTopicTab === 'organigramm' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {[
                  effectiveOrg.klinikleitung,
                  effectiveOrg.verwaltung,
                  ...effectiveOrg.fachbereiche,
                  effectiveOrg.schulleitung,
                ].map((block) => (
                  <button
                    key={block.id}
                    type="button"
                    onClick={() => onNavigate('ukk_organigramm')}
                    className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-[#C8102E]/60 overflow-hidden transition-colors"
                  >
                    <div className="bg-gradient-to-r from-[#9E0B1D] to-[#5B0611] px-3.5 py-2 text-[11px] font-bold tracking-wider uppercase text-white">
                      {block.title}
                    </div>
                    <div className="p-3 space-y-1">
                      {block.slots.map((s) => (
                        <div key={s.id} className="text-xs text-slate-800 dark:text-slate-200 truncate">
                          <span className="font-mono font-bold text-[#C8102E] dark:text-rose-400">
                            {s.code}
                          </span>{' '}
                          · {s.name}
                        </div>
                      ))}
                    </div>
                  </button>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onNavigate('ukk_organigramm')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8102E] dark:text-rose-400 hover:underline"
                >
                  <span>Vollständiges UKK Organigramm &amp; Kontakte öffnen</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {ukkTopicTab === 'klinik' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => onNavigate('ukk_au_generator')}
                className="text-left rounded-lg border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/25 hover:border-amber-500 p-4 space-y-1.5 transition-colors"
              >
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>AU-Generator (Krankmeldung)</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Arbeitsunfähigkeitsbescheinigung im gelben Stil mit Live-Vorschau &amp; PDF-Download.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_duty_times')}
                className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-[#C8102E]/60 p-4 space-y-1.5 transition-colors"
              >
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <CalendarDays className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                  <span>UKK Dienstplanung (Früh / Spät / Nacht)</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Getrennter Schichtplan für Klinik, Notaufnahme, Notarzt &amp; Rettungsdienst sowie UKK-Wochenstunden.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_dokumente')}
                className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-[#C8102E]/60 p-4 space-y-1.5 transition-colors"
              >
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <FolderOpen className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                  <span>SOPs, Leitlinien &amp; Klinik-Dokumente ({documentsCount})</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Medikamentenlisten, Schockraum-Abläufe, Übergabeschemata (ABCDE / SAMPLER) und Hygienepläne.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_todesfeststellung')}
                className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-[#C8102E]/60 p-4 space-y-1.5 transition-colors"
              >
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <FileCheck2 className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                  <span>Regeln der Todesfeststellung</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Sichere Todeszeichen, Arztvorbehalt, rechtlicher Rahmen für NotSan und Einsatz-Checkliste.
                </p>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Live UKK Status-Überblick (4-Spalten-KPI-Raster identisch zur BF Startseite) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-600 dark:text-slate-400">RD-Besetzung (UKK)</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {filledRdSlots} / {ALL_RD_SLOT_IDS.length}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400 truncate">
            {rdRoster.shiftName}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-600 dark:text-slate-400">Einsatzleitung RD (LNA / OrgL)</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-[#C8102E] dark:text-rose-400">
            {filledLeadership} / {RD_LEVEL_1_LEITUNG.length}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            MANV- &amp; Großlagenführung
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-600 dark:text-slate-400">Besetzte Rettungsmittel</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {activeNotarztUnits + activeRtwUnits}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {activeNotarztUnits} NEF/ITW · {activeRtwUnits} RTW/KTW
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-600 dark:text-slate-400">UKK Dokumente &amp; SOPs</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {documentsCount}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Klinik-SOPs, Checklisten &amp; Ablage
          </div>
        </div>
      </section>

      {/* Übersichtlicher Schnellzugriff nach Aufgabe (identisch zur BF Startseite!) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Was möchtest du gerade tun?
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Wähle einen Aufgabenbereich – alle weiteren Funktionen findest du in den Seitenleisten oder im Handbuch.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'core', label: 'Wichtigste' },
                { id: 'klinik', label: 'Klinik & Einsatz' },
                { id: 'organisation', label: 'Organisation & Dienst' },
                { id: 'fachbereiche', label: 'UKK Bereiche' },
                { id: 'verwaltung', label: 'Verwaltung & Hilfe' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQuickArea(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  quickArea === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {quickArea === 'core' && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('ukk_notruf')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <PhoneCall className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Notrufabfrage RD</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Strukturierte Klick-Abfrage mit automatischem Alarmvorschlag für RD &amp; Feuerwehr.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_roster')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Ambulance className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Fahrzeugeinteilung RD</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    LNA, OrgL RD, NEF 1–2, ITW 1, RTW 1–4 &amp; KTW 1 gemeinsam in Echtzeit besetzen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_organigramm')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <GitFork className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>UKK Organigramm</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Klinikleitung, Verwaltungsdirektor, Ärztliche Direktion, RD, Personal &amp; Schulleitung.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_duty_times')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <CalendarDays className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Dienstplanung &amp; Dienstzeiten UKK</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Eigener UKK-Schichtplan (Früh/Spät/Nacht/Notarzt) und wöchentliche UKK-Dienststunden.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_dokumente')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <FolderOpen className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Wichtige Dokumente &amp; SOPs</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Klinik-SOPs, Medikamentenlisten, Übergabeschemata und MANV-Unterlagen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_au_generator')}
                className="text-left rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-white dark:bg-slate-900 hover:border-amber-500 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>AU-Generator (Krankmeldung)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Arbeitsunfähigkeitsbescheinigung im gelben Stil erstellen, drucken &amp; als PDF laden.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_manual')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <BookOpen className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Benutzerhandbuch &amp; Rollen</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Alle Funktionen Schritt für Schritt erklärt – mit Suche, Direktsprung und PDF-Download.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>
            </>
          )}

          {quickArea === 'klinik' && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('ukk_lagekarte_rd')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <HeartPulse className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Lagekarte Rettungsdienst</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    mSTaRT-Sichtung (SK I–IV), BHP, Patientenablage &amp; Rettungsmittel für MANV-Lagen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_todesfeststellung')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <FileCheck2 className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Regeln der Todesfeststellung</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Sichere Todeszeichen, Arztvorbehalt, NotSan-Rahmen und Einsatz-Checkliste.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_dokumente')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <FolderOpen className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Wichtige Dokumente ({documentsCount})</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    SOPs, Medikamentenlisten, Übergabeschemata &amp; MANV-Unterlagen der Klinik.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_au_generator')}
                className="text-left rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-white dark:bg-slate-900 hover:border-amber-500 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>AU-Generator (Krankmeldung)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Fiktive Arbeitsunfähigkeitsbescheinigung mit Klinikstempel, Unterschrift &amp; PDF-Export.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_gefahrgut')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <AlertTriangle className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Gefahrgutdatenbank (UN / ADR)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Gefahrstoffe nach UN-Nummer oder Stoffnamen für Dekon &amp; Vergiftungen prüfen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>
            </>
          )}

          {quickArea === 'organisation' && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('ukk_organigramm')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <GitFork className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>UKK Organigramm &amp; Ansprechpartner</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Alle Leitungspositionen (01–31) mit Kontaktdaten und Admin-Pflege.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_duty_times')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Activity className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>UKK Dienstplanung &amp; Dienstzeiten</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Wochen-Dienstplan (Früh/Spät/Nacht/Notarzt) &amp; wöchentliche UKK-Dienststunden.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_personnel')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Users className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Personal UKK &amp; Qualifikationen</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    UKK-Personalstamm, medizinische Qualifikationen und Rollen verwalten.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_roster')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Network className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Fahrzeugeinteilung RD</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Aktuelle Fahrzeugbesatzung aller UKK-Rettungsmittel live einteilen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>
            </>
          )}

          {quickArea === 'fachbereiche' && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('ukk_dept_klinikleitung')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Building2 className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Klinikleitung</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Grundgerüst · Gesamtleitung der Unfallkliniken Köln (01–02).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_dept_verwaltungsdirektion')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Settings className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Verwaltungsdirektion</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Grundgerüst · Kaufmännische &amp; organisatorische Leitung (03).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_dept_aerztliche_direktion')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Stethoscope className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Ärztliche Direktion</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Grundgerüst · Medizinische Leitung &amp; Qualitätssicherung (04–05).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_dept_rettungsdienst')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Ambulance className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Rettungsdienst</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Grundgerüst · Einsatzorganisation, Notarzt &amp; Rettungsmittel (06–07).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_dept_personalabteilung')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Users className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Personalabteilung</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Grundgerüst · Personalwesen, Bewerbungen &amp; Dienstbetrieb (08–09).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('ukk_dept_schulleitung')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <GraduationCap className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Schulleitung</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Grundgerüst · Aus- und Fortbildung, Lehrgänge &amp; Prüfungen UKK (30–31).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>
            </>
          )}

          {quickArea === 'verwaltung' && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('ukk_manual')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <BookOpen className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>Benutzerhandbuch (inkl. PDF)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Alle Funktionen, Rollen-Übersicht und Schritt-für-Schritt-Anleitungen zum Herunterladen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              {isAdminOrHigher(rpUser?.role) && (
                <button
                  type="button"
                  onClick={() => onNavigate('ukk_admin')}
                  className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <Shield className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                      <span>Benutzerverwaltung</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      UKK- und BF-Konten, Rollen, Passwörter und Dienstzeiten zentral verwalten.
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                </button>
              )}

              {hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships) && (
                <button
                  type="button"
                  onClick={() => onNavigate('ukk_training_ticker')}
                  className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <CalendarClock className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                      <span>Terminticker Ausbildung</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Ausbildungstermine für die Anmeldeseite erstellen und verwalten.
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('ukk_feedback_inbox')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Lock className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                    <span>Feedback-Auswertung</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Geschützte Auswertung aller Kollegen-Rückmeldungen (Inhaber-Zugang).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>
            </>
          )}
        </div>
      </section>

      {/* Offizielle UKK Fußleiste mit Logo & Leitspruch */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/70 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
        <div className="inline-flex items-center gap-2.5">
          <Stethoscope className="w-4 h-4 text-[#C8102E] dark:text-rose-400 shrink-0" />
          <span>
            <strong className="text-slate-900 dark:text-white">Gemeinsam für Köln.</strong> | Für die
            Stadt, die uns verbindet.
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-500">UKK Verwaltung · Unfallkliniken Köln</span>
      </div>
    </div>
  );
};
