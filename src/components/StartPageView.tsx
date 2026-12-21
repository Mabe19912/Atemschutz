import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowRight,
  Award,
  BadgeCheck,
  BellRing,
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Clock,
  Cloud,
  Droplets,
  FileArchive,
  FileCheck2,
  FileSignature,
  FileText,
  FolderOpen,
  FolderPlus,
  Gauge,
  GitFork,
  GraduationCap,
  HeartPulse,
  LogIn,
  LogOut,
  Map as MapIcon,
  Medal,
  Megaphone,
  Network,
  Pencil,
  PhoneCall,
  Plus,
  Radio,
  RefreshCw,
  Shield,
  ShieldCheck,
  StopCircle,
  Table2,
  Thermometer,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  Wind,
} from 'lucide-react';
import type {
  ArchivedIncidentRecord,
  Firefighter,
  Incident,
  OpenIncidentSession,
  Squad,
} from '../types/asu';
import {
  getSgMembershipLabel,
  getUserRoleLabel,
  hasApplicantReviewAccess,
  hasExamArchiveAccess,
  hasSg1Access,
  hasSg2Access,
  isAdminOrHigher,
} from '../types/sg1AndExams';
import { DiscordButton } from './DiscordButton';
import { PWAInstallButton } from './PWAInstallButton';
import type { DutyUser, RpUser } from './RpLoginModal';
import { StartPageVehicleTabs } from './StartPageVehicleTabs';
import type { VehicleRecord, VehicleStatus } from './VehiclesView';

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

interface StartPageViewProps {
  nowMs: number;
  incident: Incident | null;
  openIncidents?: OpenIncidentSession[];
  squads: Squad[];
  firefighters: Firefighter[];
  vehicles: VehicleRecord[];
  registeredUsers: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  archive: ArchivedIncidentRecord[];
  isCloudMode: boolean;
  userEmail?: string | null;
  rpUser?: RpUser | null;
  isDutyClockedIn?: boolean;
  dutyClockedInAt?: string;
  clockedInUsers?: DutyUser[];
  allClockedInUsers?: DutyUser[];
  dutyLoading?: boolean;
  onClockIn?: (originEl?: HTMLElement | null) => void;
  onClockOut?: () => void;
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
  onSetVehicleStatus: (vehicleId: string, status: VehicleStatus) => Promise<string | null>;
  onJoinVehicle: (vehicleId: string) => Promise<string | null>;
  onLeaveVehicle: (vehicleId: string) => Promise<string | null>;
  onAssignVehicleCrew: (
    vehicleId: string,
    payload: { name: string; rank?: string; userId?: string }
  ) => Promise<string | null>;
  onRemoveVehicleCrew: (vehicleId: string, memberId: string) => Promise<string | null>;
  onNavigate: (
    tab:
      | 'home'
      | 'manual'
      | 'dispatch'
      | 'notrufabfrage'
      | 'lagekarte_fw'
      | 'lagekarte_rd'
      | 'gefahrgut'
      | 'monitor'
      | 'logs'
      | 'personnel'
      | 'organigramm'
      | 'vehicles'
      | 'watch_roster'
      | 'watch_roster_rd'
      | 'todesfeststellung'
      | 'duty_times'
      | 'create_personnel'
      | 'create_vehicle'
      | 'create_user'
      | 'pruefungen'
      | 'pruefungen_bearbeiten'
      | 'einstellungstest_bearbeiten'
      | 'einstellungstest_bewerten'
      | 'pruefungsablage'
      | 'sg1_ablage'
      | 'sg1_listen'
      | 'sg1_protokoll'
      | 'sg1_ticker'
      | 'urkundengenerator'
      | 'sg2_temp_accounts'
      | 'befoerderungsurkunden'
      | 'verleihungsurkunden'
      | 'verdienstabzeichen'
      | 'zulassungen'
      | 'archive'
      | 'admin'
  ) => void;
  onSelectOpenIncident?: (incidentId: string) => void;
  onOpenNewIncident: () => void;
  onLoadDemoIncident: () => void;
  onOpenLogin: () => void;
}

export const StartPageView: React.FC<StartPageViewProps> = ({
  nowMs,
  incident,
  openIncidents = [],
  squads,
  firefighters,
  vehicles,
  registeredUsers,
  archive,
  isCloudMode,
  userEmail,
  rpUser,
  isDutyClockedIn,
  dutyClockedInAt,
  clockedInUsers = [],
  allClockedInUsers,
  dutyLoading = false,
  onClockIn,
  onClockOut,
  onClockOutUser,
  onForceLogoutUser,
  onSetVehicleStatus,
  onJoinVehicle,
  onLeaveVehicle,
  onAssignVehicleCrew,
  onRemoveVehicleCrew,
  onNavigate,
  onSelectOpenIncident,
  onOpenNewIncident,
  onLoadDemoIncident,
  onOpenLogin,
}) => {
  const [busyLogoutId, setBusyLogoutId] = useState<string | null>(null);
  const [logoutFeedback, setLogoutFeedback] = useState<string | null>(null);
  const [quickArea, setQuickArea] = useState<
    'core' | 'einsatz' | 'wache' | 'fachbereiche' | 'verwaltung'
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
  const [showAllOrgsClockedIn, setShowAllOrgsClockedIn] = useState(false);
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

  const activeSquadCount = squads.filter((s) => s.status !== 'finished').length;
  const readyCrewCount = firefighters.filter((f) => f.status === 'ready').length;
  const lockedCrewCount = firefighters.filter((f) => f.status === 'locked').length;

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

  const clockedIn = isDutyClockedIn ?? Boolean(rpUser?.clockedIn);
  const clockedInIso = dutyClockedInAt || rpUser?.clockedInAt || '';
  const clockedInTime =
    clockedIn && clockedInIso
      ? new Date(clockedInIso).toLocaleTimeString('de-DE', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : '';

  return (
    <div className="space-y-6">
      {/* Top Leitstellen-Kopf: BF Köln Logo + Aktuelle Uhrzeit/Datum + Live-Wetterdaten Köln */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:p-6 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* Logo & Dienststellen-Identität */}
          <div className="lg:col-span-5 flex items-center gap-4">
            <img
              src="/assets/aistudio/ElevenLabs_Background_removal_c995a961.png"
              alt="Wappen Berufsfeuerwehr Domstadt Köln"
              className="w-20 h-24 object-contain shrink-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
            />
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-mono text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                Berufsfeuerwehr Domstadt Köln
              </div>
              <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white tracking-tight leading-snug">
                BF Verwaltung
              </h1>
              <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                {rpUser
                  ? (() => {
                      const rolePart =
                        rpUser.role !== 'user' ? getUserRoleLabel(rpUser.role) : '';
                      const extraSgs = Array.isArray(rpUser.sgMemberships)
                        ? rpUser.sgMemberships
                            .filter((sg) => sg !== rpUser.role)
                            .map((sg) => getSgMembershipLabel(sg))
                        : [];
                      const suffix = [rolePart, ...extraSgs].filter(Boolean).join(' · ');
                      return `${rpUser.rank ? `${rpUser.rank} ` : ''}${rpUser.rpName}${
                        suffix ? ` · ${suffix}` : ''
                      }`;
                    })()
                  : isCloudMode
                  ? `Cloud-Sync (${userEmail})`
                  : 'Lokalbetrieb'}
              </div>
            </div>
          </div>

          {/* Aktuelle Uhrzeit & Datum */}
          <div className="lg:col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 px-4 py-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>Aktuelle Uhrzeit & Datum</span>
            </div>
            <div className="font-mono tabular-nums text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              {currentTimeStr}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
              <CalendarDays className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">{currentDateStr}</span>
            </div>
          </div>

          {/* Live-Wetterdaten Stadt Köln (koeln-wetter.app) */}
          <div className="lg:col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 px-4 py-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                <Cloud className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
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
                    <Thermometer className="w-4 h-4 text-amber-600 dark:text-amber-400 self-center shrink-0" />
                    <span className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
                      {weather.temperature}
                    </span>
                    <span className="text-xs text-slate-700 dark:text-slate-300">{weather.condition}</span>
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
                    <span>Feuchte {weather.humidity} · {weather.rainRate}</span>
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
              <div className="text-xs text-slate-600 dark:text-slate-400">Lade Wetterdaten aus Köln...</div>
            )}
          </div>
        </div>

        {/* Schnellaktionen (1-Klick-Start & Dienststempel) */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
          {incident ? (
            <button
              type="button"
              onClick={() => onNavigate('monitor')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-sm font-semibold text-slate-950 transition-colors"
            >
              <Activity className="w-4 h-4" />
              <span>Zur laufenden Überwachung ({incident.incidentNumber})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenNewIncident}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-sm font-semibold text-slate-950 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Neuen Einsatz eröffnen</span>
            </button>
          )}

          {!incident && (
            <button
              type="button"
              onClick={onLoadDemoIncident}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100 transition-colors"
            >
              <Radio className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Demo-Einsatz laden</span>
            </button>
          )}

          {(rpUser || isCloudMode) && (
            clockedIn ? (
              <button
                type="button"
                disabled={dutyLoading}
                onClick={onClockOut}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 disabled:opacity-60 text-sm font-medium text-emerald-800 dark:text-emerald-200 transition-colors"
              >
                <LogOut className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Ausstempeln{clockedInTime ? ` (seit ${clockedInTime})` : ''}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={dutyLoading}
                onClick={(e) => onClockIn?.(e.currentTarget)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-amber-600/70 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 disabled:opacity-60 text-sm font-medium text-amber-800 dark:text-amber-200 transition-colors"
              >
                <LogIn className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Jetzt Einstempeln</span>
              </button>
            )
          )}

          {!rpUser && !isCloudMode && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors"
            >
              <span>RP-Login</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('manual')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Benutzerhandbuch</span>
          </button>

          <DiscordButton label="Discord" />

          <PWAInstallButton variant="hero" label="App herunterladen" />
        </div>

        {/* Offene Atemschutzeinsätze (Live für alle Kollegen sichtbar) */}
        {openIncidents.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-300">
                <Activity className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>Offene Atemschutzeinsätze ({openIncidents.length})</span>
              </div>
              <span className="text-[11px] text-slate-600 dark:text-slate-400">
                Für alle angemeldeten Kollegen live sichtbar
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {openIncidents.map((item) => {
                const activeCount = item.squads.filter(
                  (s) => s.status !== 'finished' && s.status !== 'ready'
                ).length;
                const hasItemMayday = item.squads.some((s) => s.status === 'mayday');
                return (
                  <div
                    key={item.incident.id}
                    className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                      hasItemMayday
                        ? 'border-red-500/80 bg-red-50 dark:bg-red-950/35'
                        : 'border-amber-500/35 bg-slate-50/90 dark:bg-slate-950/90'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                          {item.incident.incidentNumber}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span
                          className={`font-mono tabular-nums ${
                            hasItemMayday ? 'text-red-600 dark:text-red-400 font-bold' : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {hasItemMayday
                            ? 'MAYDAY AKTIV'
                            : `${activeCount} aktive Trupps (${item.squads.length} ges.)`}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                        {item.incident.keyword}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                        {item.incident.location} · ASÜ: {item.incident.supervisor}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onSelectOpenIncident
                          ? onSelectOpenIncident(item.incident.id)
                          : onNavigate('monitor')
                      }
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
                    >
                      Zur Tafel
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Aktuell im Dienst – für Admins mit direktem „Dienstzeit beenden“-Button */}
        {rpUser && (
          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="inline-flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  Aktuell im Dienst eingestempelt ({showAllOrgsClockedIn ? 'BF & UKK' : 'BF Köln'}):{' '}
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
                    {showAllOrgsClockedIn ? 'Nur BF anzeigen' : 'Auch UKK anzeigen'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="text-[11px] text-amber-800 dark:text-amber-300 hover:text-amber-500 underline underline-offset-2"
                  >
                    Benutzerverwaltung →
                  </button>
                </div>
              )}
            </div>

            {visibleClockedInUsers.length === 0 ? (
              <div className="text-xs text-slate-500">
                Aktuell ist niemand im Dienst eingestempelt.
                {isAdmin
                  ? ' Sobald Spieler eingestempelt sind, kannst du hier oder unter Benutzerverwaltung ihre Dienstzeit beenden.'
                  : ''}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {visibleClockedInUsers.map((u) => {
                  const isSelf = u.id === rpUser.id;
                  const running = formatRunningShift(u.clockedInAt);
                  const isUkk = u.org === 'ukk';
                  return (
                    <div
                      key={u.id}
                      className="inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/90 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                      <span className="font-medium text-slate-900 dark:text-white">{u.rpName}</span>
                      {isAdmin && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                            isUkk
                              ? 'bg-rose-500/15 text-rose-800 dark:text-rose-200 border-rose-500/35'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border-amber-500/35'
                          }`}
                        >
                          {isUkk ? 'UKK' : 'BF'}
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
                          <span>
                            {busyLogoutId === u.id ? '...' : 'Dienstzeit beenden'}
                          </span>
                        </button>
                      )}
                      {isAdmin && !isSelf && onForceLogoutUser && (
                        <button
                          type="button"
                          disabled={busyLogoutId === u.id}
                          onClick={() => void handleForceLogout(u)}
                          title={`${u.rpName} komplett abmelden (inkl. Sitzung beenden)`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-500/60 hover:text-amber-200 text-[10px] text-slate-700 dark:text-slate-300 transition-colors disabled:opacity-50"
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

      {/* Ruhiger Einstiegs-Leitfaden für Neueinsteiger (ein- und ausblendbar) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={toggleOnboardingGuide}
            aria-expanded={showOnboardingGuide}
            className="inline-flex items-center gap-2 text-left text-sm font-semibold text-slate-900 dark:text-white hover:text-amber-700 dark:hover:text-amber-400 transition-colors"
          >
            <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>Neu hier? So findest du dich in 3 Schritten zurecht</span>
            {showOnboardingGuide ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('manual')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
          >
            <span>Vollständiges Benutzerhandbuch öffnen</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {showOnboardingGuide && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="space-y-1">
              <div className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
                01. Dienst starten
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Einstempeln nicht vergessen
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Klicke oben auf „Jetzt Einstempeln“. So läuft deine Dienstzeit mit und alle sehen, wer im Dienst ist.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
                02. Fahrzeug besetzen
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Aufsitzen für FME-Alarme
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Wähle direkt hier drunter dein Fahrzeug und klicke auf „Aufsitzen“ – oder trage dich in der Wacheinteilung ein.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
                03. Klarer Aufbau
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Links Einsatz · Rechts Verwaltung
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Links findest du Leitstelle, ASÜ &amp; Lagekarten. Rechts liegen Prüfungen, Sachgebiete (SG 1 BF – SG 3 BF) &amp; Personal.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Fahrzeug-Reiter (1-Klick Einsatzbereit & Besatzung) */}
      <StartPageVehicleTabs
        vehicles={vehicles}
        firefighters={firefighters}
        clockedInUsers={clockedInUsers}
        registeredUsers={registeredUsers}
        rpUser={rpUser || null}
        userEmail={userEmail}
        onSetVehicleStatus={onSetVehicleStatus}
        onJoinVehicle={onJoinVehicle}
        onLeaveVehicle={onLeaveVehicle}
        onAssignCrew={onAssignVehicleCrew}
        onRemoveCrew={onRemoveVehicleCrew}
        onOpenCreateVehicle={() => onNavigate('create_vehicle')}
      />

      {/* Live Status-Überblick */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-600 dark:text-slate-400">Aktueller Einsatzstatus</div>
          <div className="mt-1.5 font-display text-xl font-semibold text-slate-900 dark:text-white">
            {incident ? incident.incidentNumber : 'Kein Einsatz aktiv'}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400 truncate">
            {incident ? incident.location : 'Bereit für Einsatzübernahme'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-600 dark:text-slate-400">Aktive Trupps in Überwachung</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {activeSquadCount}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {squads.length} Trupps gesamt im Einsatz
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-600 dark:text-slate-400">AGT-Personalstamm (G26.3)</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {readyCrewCount}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Einsatzbereit · {lockedCrewCount} gesperrt
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-600 dark:text-slate-400">Archivierte Protokolle</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white">
            {archive.length}
          </div>
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Mit Export & Druckansicht
          </div>
        </div>
      </section>

      {/* Übersichtlicher Schnellzugriff nach Aufgabe (statt überladener 20-Karten-Wand) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-0.5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Was möchtest du gerade tun?
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Wähle einen Aufgabenbereich – alle weiteren Funktionen findest du jederzeit in den Seitenleisten oder im Handbuch.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'core', label: 'Wichtigste' },
                { id: 'einsatz', label: 'Einsatz & Lage' },
                { id: 'wache', label: 'Wache & Personal' },
                { id: 'fachbereiche', label: 'SG 1–3 BF' },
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
                onClick={() => onNavigate('dispatch')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Leitstelle &amp; FME-Alarmierung</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Einsätze anlegen, Fahrzeuge disponieren und alle aufgesessenen Kräfte live alarmieren.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('monitor')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Atemschutztafel (ASÜ)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Trupps im Innenangriff mit Zeit, Druckabfragen und Mayday live für alle Kollegen überwachen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('notrufabfrage')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <PhoneCall className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Notrufabfrage (112)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Strukturierte Klick-Abfrage mit automatischem Stichwort- und Fahrzeugvorschlag.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('watch_roster')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Network className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Wacheinteilung BF</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Funktionen und Einsatzfahrzeuge der Wachabteilung gemeinsam in Echtzeit besetzen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('pruefungen')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <GraduationCap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Prüfungen ablegen</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Theorieprüfungen online schreiben (mit Ausbilder-Angabe) und eigene Ergebnisse ansehen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('manual')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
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

          {quickArea === 'einsatz' && (
            <>
              <button
                type="button"
                onClick={onOpenNewIncident}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Plus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Neuen ASÜ-Einsatz eröffnen</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Einsatznummer, Stichwort und Funkkanal erfassen und die Überwachungstafel starten.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('lagekarte_fw')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <MapIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Lagekarte Feuerwehr</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Taktische Zeichen nach DV 102, Fahrzeuge und Einsatzabschnitte gemeinsam skizzieren.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('lagekarte_rd')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <HeartPulse className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Lagekarte Rettungsdienst</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    mSTaRT-Sichtung (SK I–IV), BHP, Patientenablage und Rettungsmittel für LNA/OrgL.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('gefahrgut')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Gefahrgutdatenbank (UN / ADR)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    2.350 BAM UN-Stoffe nachschlagen inkl. Gefahrzetteln, Tunnelcodes und GAMS-Regel.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('logs')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <ClipboardList className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Einsatz-Logbuch &amp; Funk</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Alle Druckmeldungen, Statuswechsel und Funksprüche chronologisch dokumentieren.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('archive')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Archive className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Archiv &amp; FwDV-7-Rechner</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Abgeschlossene Einsatzprotokolle ansehen/drucken und Atemluft-Umkehrdruck berechnen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>
            </>
          )}

          {quickArea === 'wache' && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('watch_roster')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Network className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Wacheinteilung BF</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Löschzug und Sonderfahrzeuge der Wachabteilung strukturiert besetzen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('watch_roster_rd')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <HeartPulse className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Wacheinteilung RD (FW 2)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Florian Köln 2 RTW 1–4, 2 NEF 1–2, 2 ITW 1 und 2 KTW 1 direkt besetzen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('vehicles')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Truck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Fahrzeuge ({vehicles.length})</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Alle Einsatzfahrzeuge der Wache verwalten, bearbeiten und Status pflegen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('personnel')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Personal &amp; Geräte (G26.3)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Personalstamm, Atemschutztauglichkeit (G26.3) und Einsatzkräfte verwalten.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('organigramm')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <GitFork className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Organigramm &amp; Kontakte</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Ansprechpartner in Amtsleitung, Höherem Dienst und Sachgebieten SG 1 BF – SG 3 BF finden.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('duty_times')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Dienstplanung &amp; Dienstzeiten BF</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    BF-Wachabteilungen (Mo–So), eingestempelte BF-Kräfte und Wochen- &amp; Atemschutzzeiten.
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
                onClick={() => onNavigate('pruefungen')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <GraduationCap className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Prüfungen (Alle)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Online-Prüfungen ablegen (Ausbilder-Pflichtfeld) und eigene Ergebnisse einsehen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              {hasSg1Access(rpUser?.role, rpUser?.sgMemberships) && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('sg1_ticker')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <Megaphone className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                        <span>Update-Ticker SG 1 BF</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Interne SG 1 BF Updates posten, anpinnen und verwalten (Inhaber, Superadmin, Admin, SG 1 BF).
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('pruefungen_bearbeiten')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <Pencil className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>Prüfungen bearbeiten (SG 1 BF)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Fragen, Mehrfachauswahl, Punkteverteilung, Google-Forms-Import und Auswertung.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('sg1_ablage')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <FolderOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>Dateiablage SG 1 BF</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Geschützte Ordner für Lehrgangs-PDFs und Google-Links der Feuerwehrschule.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('sg1_listen')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <Table2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Listen (SG 1 BF)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Google-Drive-Listen per Link importieren und direkt in der App bearbeiten.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('sg1_protokoll')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-red-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <FileText className="w-4 h-4 text-red-600 dark:text-red-400" />
                        <span>Protokollgenerator (SG 1 BF)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Brandschutztechnische Begehungsprotokolle ausfüllen, unterschreiben und als PDF herunterladen.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('urkundengenerator')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>Urkundengenerator (SG 1 BF)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Lehrgangsurkunden ausfüllen und als PDF oder PNG exportieren.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>
                </>
              )}

              {hasExamArchiveAccess(rpUser?.role, rpUser?.rpName) && (
                <button
                  type="button"
                  onClick={() => onNavigate('pruefungsablage')}
                  className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                      <FileArchive className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                      <span>Prüfungsablage &amp; PDF</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Exklusiv Inhaber &amp; Superadmin: Ergebnisse prüfen, Korrektur bearbeiten &amp; PDF laden.
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                </button>
              )}

              {hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships) && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('einstellungstest_bewerten')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Einstellungstest bewerten (SG 1–3 BF)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Abgegebene Einstellungstests kontrollieren &amp; bewerten (inkl. Übergabe in die Prüfungsablage).
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('einstellungstest_bearbeiten')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <Pencil className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>Einstellungstest bearbeiten (SG 1–3 BF)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Fragen, Antworten, Punkte und Bestehensgrenze des Bewerber-Einstellungstests anpassen.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('sg2_temp_accounts')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <UserCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                        <span>Temporäre Konten &amp; Dienstnummern (SG 1–3 BF)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Einstellungstest-Konten mit Dienstnummer vollwertig freischalten und Dienstnummern pflegen.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>
                </>
              )}

              {hasSg2Access(rpUser?.role, rpUser?.sgMemberships) && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('befoerderungsurkunden')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <BadgeCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                        <span>Beförderungsurkunden (SG 2 BF)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Offizielle Beförderungsurkunden der Berufsfeuerwehr Köln als PDF &amp; PNG erstellen.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('verleihungsurkunden')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>Verleihungsurkunden (SG 2 BF)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Urkunden für besondere Leistungen in der Berufsfeuerwehr als PDF &amp; PNG erstellen.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('verdienstabzeichen')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <Medal className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>Verdienstabzeichen (SG 2 BF)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Urkunden für Verdienstabzeichen (Bronze, Silber, Gold) direkt ausstellen.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('zulassungen')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <FileSignature className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Zulassungen (SG 2 BF)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Zulassungsbescheinigungen und offizielle SG 2 Dokumente erstellen &amp; drucken.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  {!hasSg1Access(rpUser?.role, rpUser?.sgMemberships) && (
                    <button
                      type="button"
                      onClick={() => onNavigate('urkundengenerator')}
                      className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                          <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          <span>Urkundengenerator (SG 2 BF)</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          Lehrgangs- und allgemeine Urkunden ausfüllen und als PDF oder PNG exportieren.
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() => onNavigate('todesfeststellung')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <FileCheck2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    <span>SG 3 BF · Todesfeststellung &amp; RD</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Rettungsdienst-Checkliste, Todeszeichen-Regeln und SG 3 BF Dokumente auf der BF-Seite.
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
                onClick={() => onNavigate('manual')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Benutzerhandbuch (inkl. PDF)</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Komplette Erklärung aller Funktionen, Rollen-Übersicht und DIN-A4-PDF-Export.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('create_personnel')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <UserPlus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Personal anlegen</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Neue Einsatzkräfte (AGT) mit Dienstgrad, Wache und G26.3-Datum anlegen.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('create_vehicle')}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <FolderPlus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Kfz anlegen</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Neue Einsatzfahrzeuge erstellen – erscheinen sofort auf der Startseite &amp; ASÜ-Tafel.
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>

              {isAdminOrHigher(rpUser?.role) && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('create_user')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <UserPlus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>Benutzer anlegen (Admin)</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Neue RP-Benutzerkonten anlegen und direkt Rollen (SG 1–3 BF, Admin) zuweisen.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/70 p-5 transition-colors flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>Benutzerverwaltung</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        Konten, Rollen, Passwörter und vergessene Dienstzeiten zentral verwalten.
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
};
