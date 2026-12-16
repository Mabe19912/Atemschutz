import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  ArrowRight,
  Award,
  BellRing,
  CalendarDays,
  ClipboardList,
  Clock,
  Cloud,
  Droplets,
  FileArchive,
  FolderOpen,
  FolderPlus,
  Gauge,
  GraduationCap,
  HeartPulse,
  LogIn,
  LogOut,
  Map as MapIcon,
  Megaphone,
  Pencil,
  PhoneCall,
  Plus,
  Radio,
  RefreshCw,
  Shield,
  ShieldCheck,
  StopCircle,
  Thermometer,
  Truck,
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
  getUserRoleLabel,
  hasExamArchiveAccess,
  hasSg1Access,
  isAdminOrHigher,
} from '../types/sg1AndExams';
import { DiscordButton } from './DiscordButton';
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
      | 'dispatch'
      | 'notrufabfrage'
      | 'lagekarte_fw'
      | 'lagekarte_rd'
      | 'monitor'
      | 'logs'
      | 'personnel'
      | 'vehicles'
      | 'duty_times'
      | 'create_personnel'
      | 'create_vehicle'
      | 'create_user'
      | 'pruefungen'
      | 'pruefungen_bearbeiten'
      | 'pruefungsablage'
      | 'sg1_ablage'
      | 'sg1_ticker'
      | 'urkundengenerator'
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
  const isAdmin = isAdminOrHigher(rpUser?.role) && Boolean(onClockOutUser || onForceLogoutUser);
  const visibleClockedInUsers =
    isAdmin && Array.isArray(allClockedInUsers) ? allClockedInUsers : clockedInUsers;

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
                Leitstelle & ASÜ-Zentrale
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
            onClick={() => onNavigate('pruefungen')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-sky-600/70 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sm font-semibold text-sky-800 dark:text-sky-100 transition-colors"
          >
            <GraduationCap className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <span>Prüfungen</span>
          </button>

          <DiscordButton label="Discord" />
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
                  Aktuell im Dienst eingestempelt:{' '}
                  <strong className="text-slate-900 dark:text-white font-mono tabular-nums">
                    {visibleClockedInUsers.length}
                  </strong>
                </span>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="text-[11px] text-amber-800 dark:text-amber-300 hover:text-amber-200 underline underline-offset-2"
                >
                  Alle in Benutzerverwaltung verwalten →
                </button>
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

      {/* Alle Funktionen mit einem Klick */}
      <section className="space-y-3">
        <h2 className="text-xs font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400">
          Alle Funktionen — Direktzugriff mit einem Klick
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('dispatch')}
            className="text-left rounded-xl border border-red-600/50 bg-white dark:bg-slate-900 hover:border-red-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <BellRing className="w-4 h-4 text-red-600 dark:text-red-400" />
                <span>Leitstelle & FME-Alarmierung</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Einsätze anlegen, Fahrzeuge disponieren und alle aufgesessenen Kräfte live per Funkmeldeempfänger alarmieren.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('notrufabfrage')}
            className="text-left rounded-xl border border-red-600/40 bg-white dark:bg-slate-900 hover:border-red-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <PhoneCall className="w-4 h-4 text-red-600 dark:text-red-400" />
                <span>Notrufabfrage (112)</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Standardisierte Notrufabfrage mit Klick-Fragen für alle Notfallbilder samt automatischem Alarm- und Fahrzeugvorschlag.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('pruefungen')}
            className="text-left rounded-xl border border-sky-600/50 bg-white dark:bg-slate-900 hover:border-sky-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <GraduationCap className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>Prüfungen & Theorie-Abnahme</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Theorieprüfungen wie BF-B4 Zugführer direkt online ablegen. Auswertung durch Admins und Sachgebiet 1.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-1" />
          </button>

          {hasSg1Access(rpUser?.role) && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('sg1_ticker')}
                className="text-left rounded-xl border border-sky-500/60 bg-white dark:bg-slate-900 hover:border-sky-400 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Megaphone className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>Update-Ticker SG 1</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Interne Live-Updates, Termine &amp; wichtige Hinweise für Sachgebiet 1 erstellen, anpinnen &amp; verwalten (Inhaber, Superadmin, Admin &amp; SG 1).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('pruefungen_bearbeiten')}
                className="text-left rounded-xl border border-indigo-500/50 bg-white dark:bg-slate-900 hover:border-indigo-400 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Pencil className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Prüfungen bearbeiten</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Prüfungen, Antworten (Einzel-/Mehrfachauswahl), Punkteverteilung &amp; Google-Forms-Import direkt verwalten (Admins &amp; SG 1).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('sg1_ablage')}
                className="text-left rounded-xl border border-emerald-600/50 bg-white dark:bg-slate-900 hover:border-emerald-500 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <FolderOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Dateiablage SG 1</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Geschützte Ordnerstruktur für PDFs und Google-Links der Feuerwehrschule (nur Admins &amp; Mitarbeiter SG 1).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('urkundengenerator')}
                className="text-left rounded-xl border border-amber-500/50 bg-white dark:bg-slate-900 hover:border-amber-400 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Urkundengenerator</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Lehrgangsurkunden der Feuerwehrschule direkt auf der Blanko-Vorlage ausfüllen &amp; exportieren (Admins &amp; Mitarbeiter SG 1).
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-1" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onOpenNewIncident}
            className="text-left rounded-xl border border-amber-600/40 bg-white dark:bg-slate-900 hover:border-amber-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Plus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Neuen Einsatz eröffnen</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Einsatznummer, Stichwort (Feuer 1–5), Einsatzort und Funkkanal erfassen und DRAGER REGIS 300 Tafel starten.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('lagekarte_fw')}
            className="text-left rounded-xl border border-amber-600/40 bg-white dark:bg-slate-900 hover:border-amber-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <MapIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Lagekarte FW</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Weiße taktische Lagekarte für Führungsdienst & Feuerwehr mit DV-102-Zeichen, Fahrzeugen und Zeichenwerkzeugen.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('lagekarte_rd')}
            className="text-left rounded-xl border border-red-600/40 bg-white dark:bg-slate-900 hover:border-red-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <HeartPulse className="w-4 h-4 text-red-600 dark:text-red-400" />
                <span>Lagekarte RD</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Weiße Lagekarte für Rettungsdienst, LNA & OrgL mit mSTaRT-Triage (SK I–IV), BHP, Patientenablage und Rettungsmitteln.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('monitor')}
            className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 hover:dark:border-slate-700 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>DRAGER REGIS 300 Tafel</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Echtzeit-Überwachungstafel für bis zu 3 Trupps mit START-Timer, Trupp-Wechsel, Druckabfragen und Mayday-Alarm.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('logs')}
            className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 hover:dark:border-slate-700 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <ClipboardList className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Einsatz-Logbuch & Funk</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Zeitleiste aller Druckmeldungen, Statuswechsel und Funksprüche inklusive Protokoll-Export.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('personnel')}
            className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 hover:dark:border-slate-700 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Personal & Geräte (G26.3)</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Eigenes Personal anlegen, G26.3-Tauglichkeit pflegen und registrierte RP-Einsatzkräfte einsehen.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('create_personnel')}
            className="text-left rounded-xl border border-amber-600/40 bg-white dark:bg-slate-900 hover:border-amber-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <UserPlus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Personal anlegen</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Neue Einsatzkräfte (AGT) mit Dienstgrad, Wache und G26.3 direkt anlegen.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('create_vehicle')}
            className="text-left rounded-xl border border-amber-600/40 bg-white dark:bg-slate-900 hover:border-amber-500 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <FolderPlus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Kfz anlegen</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Neue Einsatzfahrzeuge anlegen — erscheinen direkt als Reiter auf der Startseite und in der ASÜ-Tafel.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-1" />
          </button>

          {hasExamArchiveAccess(rpUser?.role) && (
            <button
              type="button"
              onClick={() => onNavigate('pruefungsablage')}
              className="text-left rounded-xl border border-violet-500/45 bg-white dark:bg-slate-900 hover:border-violet-400 p-5 transition-colors flex items-start justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <FileArchive className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  <span>Prüfungsablage</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Exklusiv für Inhaber &amp; Superadmins: Alle abgelegten Prüfungen mit Namen und Ergebnis verwalten.
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0 mt-1" />
            </button>
          )}

          {isAdminOrHigher(rpUser?.role) && (
            <button
              type="button"
              onClick={() => onNavigate('create_user')}
              className="text-left rounded-xl border border-amber-600/40 bg-white dark:bg-slate-900 hover:border-amber-500 p-5 transition-colors flex items-start justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <UserPlus className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Benutzer anlegen (Admin)</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Nur für Administratoren: Neue RP-Benutzerkonten direkt anlegen und Rollen zuweisen.
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-1" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('vehicles')}
            className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 hover:dark:border-slate-700 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Truck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Fahrzeuge ({vehicles.length})</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Eigene Fahrzeuge der Feuerwache anlegen, bearbeiten und direkt im Dropdown der ASÜ-Tafel nutzen.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('archive')}
            className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 hover:dark:border-slate-700 p-5 transition-colors flex items-start justify-between gap-4"
          >
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Archive className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Archiv & FwDV-7-Rechner</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Abgeschlossene Einsätze prüfen und Luftvorrat sowie Umkehrdruck nach Atemminutenvolumen berechnen.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
          </button>

          {isAdminOrHigher(rpUser?.role) && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 hover:dark:border-slate-700 p-5 transition-colors flex items-start justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Benutzerverwaltung</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  RP-Benutzerkonten anlegen, Berechtigungen prüfen oder Zugänge verwalten.
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
