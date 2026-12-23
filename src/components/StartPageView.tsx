import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowRight,
  Award,
  BadgeCheck,
  BellRing,
  BookOpen,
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
  MessageSquare,
  Monitor,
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
  hasSg3Access,
  isAdminOrHigher,
} from '../types/sg1AndExams';
import {
  getTrainingRoomMeta,
  type TrainingRoomId,
  type TrainingRoomSummary,
} from '../types/trainingRooms';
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

export type StartPageNavTarget =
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
  | 'notrufabfrage_rd'
  | 'todesfeststellung'
  | 'rd_dokumente'
  | 'au_generator'
  | 'training_ticker'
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
  | 'sg_chat'
  | 'urkundengenerator'
  | 'sg2_temp_accounts'
  | 'befoerderungsurkunden'
  | 'verleihungsurkunden'
  | 'verdienstabzeichen'
  | 'zulassungen'
  | 'ausbildungsraum_1'
  | 'ausbildungsraum_2'
  | 'ausbildungsraum_3'
  | 'raum_sg1'
  | 'raum_sg2'
  | 'raum_sg3'
  | 'raum_fuehrung'
  | 'raum_direktion'
  | 'raum_quatschecke'
  | 'archive'
  | 'admin';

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
  rpToken?: string | null;
  rpUser?: RpUser | null;
  sgTodosRefreshSignal?: number;
  trainingRoomSummaries?: TrainingRoomSummary[];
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
  onNavigate: (tab: StartPageNavTarget) => void;
  onSelectRoom?: (roomId: TrainingRoomId) => void;
  onSelectOpenIncident?: (incidentId: string) => void;
  onOpenNewIncident: () => void;
  onLoadDemoIncident: () => void;
  onOpenLogin: () => void;
}

interface QuickLinkItem {
  key: string;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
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
  rpToken,
  rpUser,
  sgTodosRefreshSignal = 0,
  trainingRoomSummaries = [],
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
  onSelectRoom,
  onSelectOpenIncident,
  onOpenNewIncident,
  onLoadDemoIncident,
  onOpenLogin,
}) => {
  const [workspaceTab, setWorkspaceTab] = useState<'vehicles' | 'quick'>('vehicles');
  const [quickArea, setQuickArea] = useState<
    'core' | 'rooms' | 'einsatz' | 'wache' | 'fachbereiche' | 'verwaltung'
  >('core');
  const [showDutyDrawer, setShowDutyDrawer] = useState(false);
  const [showWeatherDetails, setShowWeatherDetails] = useState(false);
  const [showOnboardingGuide, setShowOnboardingGuide] = useState(false);
  const [busyLogoutId, setBusyLogoutId] = useState<string | null>(null);
  const [logoutFeedback, setLogoutFeedback] = useState<string | null>(null);
  const [showAllOrgsClockedIn, setShowAllOrgsClockedIn] = useState(false);

  const isAdmin = isAdminOrHigher(rpUser?.role) && Boolean(onClockOutUser || onForceLogoutUser);
  const hasAnySg = Boolean(
    rpUser &&
      !rpUser.isTemporary &&
      (hasSg1Access(rpUser.role, rpUser.sgMemberships) ||
        hasSg2Access(rpUser.role, rpUser.sgMemberships) ||
        hasSg3Access(rpUser.role, rpUser.sgMemberships))
  );

  const visibleClockedInUsers =
    isAdmin && showAllOrgsClockedIn && Array.isArray(allClockedInUsers)
      ? allClockedInUsers
      : clockedInUsers;

  const liveRooms = useMemo(
    () => trainingRoomSummaries.filter((r) => r.isLive || r.participantCount > 0),
    [trainingRoomSummaries]
  );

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
        setWeatherError(data.error || 'Wetterdaten nicht verfügbar.');
      } else {
        setWeather(data.weather);
      }
    } catch {
      setWeatherError('Wetterdaten nicht erreichbar.');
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
  const readyVehiclesCount = vehicles.filter((v) => v.status === 'einsatzbereit').length;

  const currentTimeStr = new Date(nowMs).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const currentDateStr = new Date(nowMs).toLocaleDateString('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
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

  const userSubtitle = useMemo(() => {
    if (!rpUser) {
      return isCloudMode ? `Cloud-Sync (${userEmail})` : 'Lokalbetrieb';
    }
    const rolePart = rpUser.role !== 'user' ? getUserRoleLabel(rpUser.role) : '';
    const extraSgs = Array.isArray(rpUser.sgMemberships)
      ? rpUser.sgMemberships
          .filter((sg) => sg !== rpUser.role)
          .map((sg) => getSgMembershipLabel(sg))
      : [];
    const suffix = [rolePart, ...extraSgs].filter(Boolean).join(' · ');
    return `${rpUser.rank ? `${rpUser.rank} ` : ''}${rpUser.rpName}${suffix ? ` · ${suffix}` : ''}`;
  }, [rpUser, isCloudMode, userEmail]);

  const quickLinks = useMemo<QuickLinkItem[]>(() => {
    if (quickArea === 'core') {
      return [
        {
          key: 'dispatch',
          label: 'Leitstelle & FME-Alarmierung',
          description: 'Einsätze anlegen, Fahrzeuge disponieren und Kräfte alarmieren.',
          icon: BellRing,
          onClick: () => onNavigate('dispatch'),
        },
        {
          key: 'monitor',
          label: 'Atemschutztafel (ASÜ)',
          description: 'Trupps im Innenangriff mit Zeit, Druck und Mayday überwachen.',
          icon: ShieldCheck,
          onClick: () => onNavigate('monitor'),
        },
        {
          key: 'notrufabfrage',
          label: 'Notrufabfrage (112)',
          description: 'Strukturierte Abfrage mit Stichwort- und Fahrzeugvorschlag.',
          icon: PhoneCall,
          onClick: () => onNavigate('notrufabfrage'),
        },
        {
          key: 'watch_roster',
          label: 'Wacheinteilung BF',
          description: 'Funktionen und Fahrzeuge der Wachabteilung gemeinsam besetzen.',
          icon: Network,
          onClick: () => onNavigate('watch_roster'),
        },
        {
          key: 'pruefungen',
          label: 'Prüfungen ablegen',
          description: 'Theorieprüfungen online schreiben und Ergebnisse einsehen.',
          icon: GraduationCap,
          onClick: () => onNavigate('pruefungen'),
        },
        ...(hasAnySg
          ? [
              {
                key: 'sg_chat',
                label: 'Sachgebiets-Chat (SG 1–3)',
                description: 'Interner Echtzeit-Chat für dein zugeordnetes Sachgebiet.',
                icon: MessageSquare,
                onClick: () => onNavigate('sg_chat'),
              },
            ]
          : [
              {
                key: 'manual',
                label: 'Benutzerhandbuch',
                description: 'Alle Funktionen und Rollen Schritt für Schritt erklärt.',
                icon: BookOpen,
                onClick: () => onNavigate('manual'),
              },
            ]),
      ];
    }

    if (quickArea === 'rooms') {
      return [
        {
          key: 'ausbildungsraum_1',
          label: 'Ausbildungsraum 1',
          description: 'Lehrsaal 1 · Grundausbildung & Theorie (Live-Stream & Ton).',
          icon: Monitor,
          onClick: () => onNavigate('ausbildungsraum_1'),
        },
        {
          key: 'ausbildungsraum_2',
          label: 'Ausbildungsraum 2',
          description: 'Lehrsaal 2 · Fach- & Führungslehrgang.',
          icon: Monitor,
          onClick: () => onNavigate('ausbildungsraum_2'),
        },
        {
          key: 'ausbildungsraum_3',
          label: 'Ausbildungsraum 3',
          description: 'Lehrsaal 3 · Rettungsdienst & Praxis.',
          icon: Monitor,
          onClick: () => onNavigate('ausbildungsraum_3'),
        },
        {
          key: 'raum_sg1',
          label: 'Raum SG 1',
          description: 'Besprechungsraum Sachgebiet 1 · Feuerwehrschule.',
          icon: Radio,
          onClick: () => onNavigate('raum_sg1'),
        },
        {
          key: 'raum_sg2',
          label: 'Raum SG 2',
          description: 'Besprechungsraum Sachgebiet 2 · Personal & Verwaltung.',
          icon: Radio,
          onClick: () => onNavigate('raum_sg2'),
        },
        {
          key: 'raum_sg3',
          label: 'Raum SG 3',
          description: 'Besprechungsraum Sachgebiet 3 · Rettungsdienst.',
          icon: Radio,
          onClick: () => onNavigate('raum_sg3'),
        },
        {
          key: 'raum_fuehrung',
          label: 'Führungsraum',
          description: 'Besprechungsraum für Wach- & Einsatzleitung.',
          icon: Shield,
          onClick: () => onNavigate('raum_fuehrung'),
        },
        {
          key: 'raum_direktion',
          label: 'Direktionsraum',
          description: 'Besprechungsraum für Direktion & Amtsleitung.',
          icon: Shield,
          onClick: () => onNavigate('raum_direktion'),
        },
        {
          key: 'raum_quatschecke',
          label: 'Quatschecke',
          description: 'Offener Aufenthalts- & Pausenraum für alle Kollegen.',
          icon: MessageSquare,
          onClick: () => onNavigate('raum_quatschecke'),
        },
      ];
    }

    if (quickArea === 'einsatz') {
      return [
        {
          key: 'new_incident',
          label: 'Neuen ASÜ-Einsatz eröffnen',
          description: 'Einsatznummer, Stichwort und Funkkanal erfassen.',
          icon: Plus,
          onClick: onOpenNewIncident,
        },
        {
          key: 'lagekarte_fw',
          label: 'Lagekarte Feuerwehr',
          description: 'Taktische Zeichen nach DV 102 und Abschnitte skizzieren.',
          icon: MapIcon,
          onClick: () => onNavigate('lagekarte_fw'),
        },
        {
          key: 'lagekarte_rd',
          label: 'Lagekarte Rettungsdienst',
          description: 'mSTaRT-Sichtung (SK I–IV), BHP und Rettungsmittel.',
          icon: HeartPulse,
          onClick: () => onNavigate('lagekarte_rd'),
        },
        {
          key: 'gefahrgut',
          label: 'Gefahrgutdatenbank (UN / ADR)',
          description: 'BAM UN-Stoffe inkl. Gefahrzetteln, Tunnelcodes & GAMS.',
          icon: AlertTriangle,
          onClick: () => onNavigate('gefahrgut'),
        },
        {
          key: 'logs',
          label: 'Einsatz-Logbuch & Funk',
          description: 'Druckmeldungen, Statuswechsel und Funksprüche dokumentieren.',
          icon: ClipboardList,
          onClick: () => onNavigate('logs'),
        },
        {
          key: 'archive',
          label: `Archiv & FwDV-7-Rechner (${archive.length})`,
          description: 'Abgeschlossene Protokolle und Atemluft-Umkehrdruck.',
          icon: Archive,
          onClick: () => onNavigate('archive'),
        },
      ];
    }

    if (quickArea === 'wache') {
      return [
        {
          key: 'watch_roster',
          label: 'Wacheinteilung BF',
          description: 'Schichtbesetzung der BF-Wachabteilung in Echtzeit.',
          icon: Network,
          onClick: () => onNavigate('watch_roster'),
        },
        {
          key: 'watch_roster_rd',
          label: 'Wacheinteilung RD',
          description: 'RTW-, NEF- und KTW-Besatzungen für den Rettungsdienst.',
          icon: HeartPulse,
          onClick: () => onNavigate('watch_roster_rd'),
        },
        {
          key: 'vehicles',
          label: 'Fahrzeugverwaltung',
          description: 'Status (S2/S4/S6), Besatzung und Fahrzeugtypen pflegen.',
          icon: Truck,
          onClick: () => onNavigate('vehicles'),
        },
        {
          key: 'personnel',
          label: 'Personal & Geräte',
          description: 'AGT-Personalstamm, G26.3-Status und Geräteverwaltung.',
          icon: Users,
          onClick: () => onNavigate('personnel'),
        },
        {
          key: 'organigramm',
          label: 'Organigramm BF',
          description: 'Direktion, Sachgebiete und Wachabteilungen bearbeiten.',
          icon: GitFork,
          onClick: () => onNavigate('organigramm'),
        },
        {
          key: 'duty_times',
          label: 'Dienstplanung BF',
          description: 'Wochen-Dienstzeiten, Stempelhistorie und Übersicht.',
          icon: Clock,
          onClick: () => onNavigate('duty_times'),
        },
      ];
    }

    if (quickArea === 'fachbereiche') {
      const items: QuickLinkItem[] = [];
      if (hasAnySg) {
        items.push({
          key: 'sg_chat',
          label: 'Sachgebiets-Chat (SG 1–3)',
          description: 'Direkter Echtzeit-Austausch für SG 1, SG 2 und SG 3.',
          icon: MessageSquare,
          onClick: () => onNavigate('sg_chat'),
        });
      }
      if (hasSg1Access(rpUser?.role, rpUser?.sgMemberships)) {
        items.push(
          {
            key: 'sg1_protokoll',
            label: 'Protokollgenerator (SG 1 BF)',
            description: 'Begehungsprotokolle ausfüllen, unterschreiben und als PDF laden.',
            icon: FileText,
            onClick: () => onNavigate('sg1_protokoll'),
          },
          {
            key: 'sg1_listen',
            label: 'Listen (SG 1 BF)',
            description: 'Google-Drive-Listen importieren und in der App bearbeiten.',
            icon: Table2,
            onClick: () => onNavigate('sg1_listen'),
          },
          {
            key: 'sg1_ablage',
            label: 'Dateiablage SG 1 BF',
            description: 'Geschützte Ordner für Lehrgangs-PDFs und Google-Links.',
            icon: FolderOpen,
            onClick: () => onNavigate('sg1_ablage'),
          },
          {
            key: 'pruefungen_bearbeiten',
            label: 'Prüfungen bearbeiten (SG 1 BF)',
            description: 'Prüfungsfragen, Punkte und Auswertung verwalten.',
            icon: Pencil,
            onClick: () => onNavigate('pruefungen_bearbeiten'),
          },
          {
            key: 'sg1_ticker',
            label: 'Update-Ticker SG 1 BF',
            description: 'Interne Hinweise für Feuerwehrschule und Ausbilder.',
            icon: Megaphone,
            onClick: () => onNavigate('sg1_ticker'),
          }
        );
      }
      if (
        hasSg1Access(rpUser?.role, rpUser?.sgMemberships) ||
        hasSg2Access(rpUser?.role, rpUser?.sgMemberships)
      ) {
        items.push({
          key: 'urkundengenerator',
          label: 'Urkundengenerator',
          description: 'Lehrgangsurkunden erstellen und als PDF/PNG exportieren.',
          icon: Award,
          onClick: () => onNavigate('urkundengenerator'),
        });
      }
      if (hasSg2Access(rpUser?.role, rpUser?.sgMemberships)) {
        items.push(
          {
            key: 'befoerderungsurkunden',
            label: 'Beförderungsurkunden (SG 2)',
            description: 'Offizielle Beförderungsurkunden als PDF/PNG.',
            icon: BadgeCheck,
            onClick: () => onNavigate('befoerderungsurkunden'),
          },
          {
            key: 'verleihungsurkunden',
            label: 'Verleihungsurkunden (SG 2)',
            description: 'Urkunden für besondere Leistungen und Verdienste.',
            icon: Award,
            onClick: () => onNavigate('verleihungsurkunden'),
          },
          {
            key: 'verdienstabzeichen',
            label: 'Verdienstabzeichen (SG 2)',
            description: 'Bronze-, Silber- und Gold-Urkunden erstellen.',
            icon: Medal,
            onClick: () => onNavigate('verdienstabzeichen'),
          },
          {
            key: 'zulassungen',
            label: 'Zulassungen (SG 2)',
            description: 'LNA-, OrgL-, NA- und B3–B5-Zulassungen ausstellen.',
            icon: FileSignature,
            onClick: () => onNavigate('zulassungen'),
          }
        );
      }
      if (hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships)) {
        items.push({
          key: 'sg2_temp_accounts',
          label: 'Temporäre Konten & Einstellungstest',
          description: 'Bewerber-Tests auswerten und neue Konten freischalten.',
          icon: UserCheck,
          onClick: () => onNavigate('sg2_temp_accounts'),
        });
      }
      if (hasExamArchiveAccess(rpUser?.role, rpUser?.rpName)) {
        items.push({
          key: 'pruefungsablage',
          label: 'Prüfungsablage & PDF',
          description: 'Alle abgegebenen Prüfungen einsehen und exportieren.',
          icon: FileArchive,
          onClick: () => onNavigate('pruefungsablage'),
        });
      }
      if (hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships)) {
        items.push({
          key: 'training_ticker',
          label: 'Terminticker Ausbildung',
          description: 'Ausbildungstermine für die Anmeldeseite veröffentlichen & pflegen.',
          icon: Clock,
          onClick: () => onNavigate('training_ticker'),
        });
      }
      items.push(
        {
          key: 'au_generator',
          label: 'AU-Generator (SG 3 RD)',
          description: 'Arbeitsunfähigkeitsbescheinigung im gelben Stil erstellen & als PDF laden.',
          icon: FileText,
          onClick: () => onNavigate('au_generator'),
        },
        {
          key: 'notrufabfrage_rd',
          label: 'Notrufabfrage RD (SG 3)',
          description: 'Strukturierte medizinische Notrufabfrage mit Alarmvorschlag.',
          icon: PhoneCall,
          onClick: () => onNavigate('notrufabfrage_rd'),
        },
        {
          key: 'todesfeststellung',
          label: 'Todesfeststellung (SG 3 RD)',
          description: 'Strukturierte Dokumentation im Rettungsdienst.',
          icon: FileCheck2,
          onClick: () => onNavigate('todesfeststellung'),
        },
        {
          key: 'rd_dokumente',
          label: 'RD-Dokumente (SG 3)',
          description: 'SOPs, Medikamentenlisten und Übergabeschemata für den Rettungsdienst.',
          icon: FolderOpen,
          onClick: () => onNavigate('rd_dokumente'),
        }
      );
      return items;
    }

    // verwaltung
    return [
      {
        key: 'create_personnel',
        label: 'Personal anlegen',
        description: 'Neue AGT-Einsatzkraft erfassen.',
        icon: UserPlus,
        onClick: () => onNavigate('create_personnel'),
      },
      {
        key: 'create_vehicle',
        label: 'Kfz anlegen',
        description: 'Neues Einsatzfahrzeug für Wache und Leitstelle hinzufügen.',
        icon: FolderPlus,
        onClick: () => onNavigate('create_vehicle'),
      },
      ...(isAdminOrHigher(rpUser?.role)
        ? [
            {
              key: 'admin',
              label: 'Benutzerverwaltung',
              description: 'Rollen, Sachgebiete (SG 1–3), Passwörter & Dienstzeiten.',
              icon: Shield,
              onClick: () => onNavigate('admin'),
            },
            {
              key: 'create_user',
              label: 'Benutzer anlegen',
              description: 'Neues RP-Konto für BF oder UKK einrichten.',
              icon: UserPlus,
              onClick: () => onNavigate('create_user'),
            },
          ]
        : []),
      {
        key: 'manual',
        label: 'Benutzerhandbuch',
        description: 'Vollständige Anleitung mit Suche und PDF-Export.',
        icon: BookOpen,
        onClick: () => onNavigate('manual'),
      },
    ];
  }, [quickArea, hasAnySg, rpUser, archive.length, onNavigate, onOpenNewIncident]);

  return (
    <div className="space-y-5">
      {/* Weihnachtsgruß-Banner (kompakt & zentriert, ohne Beschnitt) */}
      <section className="max-w-lg mx-auto rounded-xl border border-amber-500/35 bg-white dark:bg-slate-900 overflow-hidden shadow-md">
        <img
          src="/assets/aistudio/image_ee7c89e3_cb7852ca.jpg"
          alt="Frohe Weihnachten wünscht Werner – Feuerwehr Stadt Köln"
          referrerPolicy="no-referrer"
          className="w-full h-auto block object-contain"
        />
      </section>

      {/* Zone 1: Aufgeräumter Leitstellen-Kopf (eine ruhige Ebene, ohne verschachtelte Unterkarten) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          {/* Links: Wappen & Identität */}
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/assets/aistudio/ElevenLabs_Background_removal_c995a961.png"
              alt="Wappen Berufsfeuerwehr Domstadt Köln"
              referrerPolicy="no-referrer"
              className="w-14 h-16 object-contain shrink-0"
            />
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-medium text-amber-700 dark:text-amber-400">
                Berufsfeuerwehr Domstadt Köln
              </div>
              <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white tracking-tight leading-tight">
                BF Verwaltung
              </h1>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {userSubtitle}
              </div>
            </div>
          </div>

          {/* Rechts: Kompakte Uhrzeit + 1-Zeilen-Wetter Köln */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 lg:justify-end">
            <div className="space-y-0.5">
              <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-white leading-none">
                {currentTimeStr}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{currentDateStr}</div>
            </div>

            <div className="hidden sm:block h-8 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />

            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <Cloud className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              {weather ? (
                <button
                  type="button"
                  onClick={() => setShowWeatherDetails((v) => !v)}
                  className="text-left hover:text-slate-950 dark:hover:text-white transition-colors"
                  title="Wetterdetails ein- oder ausblenden"
                >
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                      {weather.temperature}
                    </span>
                    <span>· {weather.condition}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Köln · Wind {weather.wind} {weather.windDirection}
                  </div>
                </button>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">
                  {weatherError || 'Wetter Köln…'}
                </span>
              )}
              <button
                type="button"
                onClick={() => void loadWeather(true)}
                disabled={weatherLoading}
                title="Wetter aktualisieren"
                aria-label="Wetter aktualisieren"
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Optionale Wetterdetails (erst bei Klick auf Wetter sichtbar) */}
        {showWeatherDetails && weather && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            <span>Gefühlt {weather.feelsLike}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Wind className="w-3.5 h-3.5 text-slate-400" />
              Böen {weather.windGust}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Droplets className="w-3.5 h-3.5 text-slate-400" />
              Feuchte {weather.humidity} · Regen {weather.rainRate}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Gauge className="w-3.5 h-3.5 text-slate-400" />
              Luftdruck {weather.pressure}
            </span>
          </div>
        )}

        {/* Zentrale Aktionen (1 klarer Primär-Button + ruhige Sekundäraktionen) */}
        <div className="pt-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {incident ? (
              <button
                type="button"
                onClick={() => onNavigate('monitor')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap"
              >
                <Activity className="w-4 h-4" />
                <span>Zur Überwachung ({incident.incidentNumber})</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenNewIncident}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Neuen Einsatz eröffnen</span>
              </button>
            )}

            {(rpUser || isCloudMode) &&
              (clockedIn ? (
                <button
                  type="button"
                  disabled={dutyLoading}
                  onClick={onClockOut}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-60 text-xs font-medium text-emerald-800 dark:text-emerald-200 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Ausstempeln{clockedInTime ? ` (seit ${clockedInTime})` : ''}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={dutyLoading}
                  onClick={(e) => onClockIn?.(e.currentTarget)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>Jetzt Einstempeln</span>
                </button>
              ))}

            {!rpUser && !isCloudMode && (
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap"
              >
                <span>RP-Login</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('pruefungen')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-amber-400 via-orange-500 to-red-600 hover:from-amber-300 hover:via-orange-400 hover:to-red-500 border border-amber-300/70 dark:border-red-500/60 shadow-sm text-xs font-semibold text-white transition-all whitespace-nowrap"
            >
              <GraduationCap className="w-4 h-4" />
              <span>Prüfungen</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('manual')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-slate-500" />
              <span>Handbuch</span>
            </button>

            <DiscordButton label="Discord" />
            <PWAInstallButton variant="hero" label="App installieren" />
          </div>

          {!incident && (
            <button
              type="button"
              onClick={onLoadDemoIncident}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-amber-700 dark:hover:text-amber-400 transition-colors whitespace-nowrap"
            >
              Demo-Einsatz laden
            </button>
          )}
        </div>
      </section>

      {/* Zone 2: Kompakte 4-Spalten-Statusleiste (eine saubere Leiste statt 4 dicker Karten) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
          <button
            type="button"
            onClick={() => rpUser && setShowDutyDrawer((v) => !v)}
            className="text-left px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Im Dienst (BF)</div>
              <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                {visibleClockedInUsers.length}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {showDutyDrawer ? 'Liste ausblenden' : 'Klicken für Übersicht'}
              </div>
            </div>
            {rpUser && (
              <span className="text-slate-400 shrink-0">
                {showDutyDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => (incident ? onNavigate('monitor') : onOpenNewIncident())}
            className="text-left px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Einsatzstatus</div>
            <div className="mt-0.5 font-display text-lg font-semibold text-slate-900 dark:text-white truncate">
              {incident ? incident.incidentNumber : 'Kein Einsatz'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {incident ? incident.location : 'Bereit für Einsatzübernahme'}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setWorkspaceTab('vehicles')}
            className="text-left px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Fahrzeuge (S2)</div>
            <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-emerald-600 dark:text-emerald-400">
              {readyVehiclesCount} / {vehicles.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Einsatzbereit gemeldet
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('personnel')}
            className="text-left px-4 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Trupps &amp; AGT</div>
            <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
              {activeSquadCount} aktiv
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {readyCrewCount} AGT einsatzbereit
            </div>
          </button>
        </div>

        {/* Ausklappbare Liste der aktuell eingestempelten Kollegen (inkl. Admin-Aktionen) */}
        {rpUser && showDutyDrawer && (
          <div className="px-4 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Eingestempelt ({showAllOrgsClockedIn ? 'BF & UKK' : 'BF Köln'})
              </span>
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
                    className="text-[11px] text-amber-700 dark:text-amber-400 hover:underline"
                  >
                    Benutzerverwaltung →
                  </button>
                </div>
              )}
            </div>

            {visibleClockedInUsers.length === 0 ? (
              <div className="text-xs text-slate-500">Aktuell ist niemand eingestempelt.</div>
            ) : (
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                {visibleClockedInUsers.map((u) => {
                  const isSelf = u.id === rpUser.id;
                  const running = formatRunningShift(u.clockedInAt);
                  const isUkk = u.org === 'ukk';
                  return (
                    <div
                      key={u.id}
                      className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-slate-900 dark:text-white truncate">
                          {u.rpName}
                        </span>
                        {isAdmin && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            · {isUkk ? 'UKK' : 'BF'}
                          </span>
                        )}
                        {running && (
                          <span className="font-mono tabular-nums text-[11px] text-emerald-700 dark:text-emerald-400">
                            · {running}
                          </span>
                        )}
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onClockOutUser && (
                            <button
                              type="button"
                              disabled={busyLogoutId === u.id}
                              onClick={() => void handleAdminClockOut(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-[11px] font-semibold text-slate-950 transition-colors disabled:opacity-50"
                            >
                              <StopCircle className="w-3 h-3" />
                              <span>{busyLogoutId === u.id ? '…' : 'Dienstzeit beenden'}</span>
                            </button>
                          )}
                          {!isSelf && onForceLogoutUser && (
                            <button
                              type="button"
                              disabled={busyLogoutId === u.id}
                              onClick={() => void handleForceLogout(u)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] text-slate-700 dark:text-slate-300 transition-colors disabled:opacity-50"
                            >
                              <LogOut className="w-3 h-3" />
                              <span>Abmelden</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {logoutFeedback && (
              <div className="text-xs text-amber-800 dark:text-amber-300">{logoutFeedback}</div>
            )}
          </div>
        )}
      </section>

      {/* Aktive Einsätze & Live-Räume (erscheinen nur, wenn tatsächlich etwas läuft!) */}
      {openIncidents.length > 0 && (
        <section className="rounded-xl border border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/15 px-4 py-3 space-y-2">
          <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
            Offene Atemschutzeinsätze ({openIncidents.length})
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
                  className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white dark:bg-slate-900 ${
                    hasItemMayday
                      ? 'border-red-500/80'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {item.incident.incidentNumber} · {item.incident.keyword}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.incident.location} ·{' '}
                      {hasItemMayday
                        ? 'MAYDAY AKTIV'
                        : `${activeCount} aktive Trupps (${item.squads.length} ges.)`}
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
        </section>
      )}

      {liveRooms.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">Aktive Räume:</span>
            {liveRooms.map((room) => {
              const meta = getTrainingRoomMeta(room.roomId);
              return (
                <button
                  key={room.roomId}
                  type="button"
                  onClick={() => onSelectRoom?.(room.roomId)}
                  className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:text-amber-700 dark:hover:text-amber-400 transition-colors"
                >
                  <span className="font-medium underline underline-offset-2">{meta.label}</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {room.isLive ? `LIVE · ${room.participantCount} TN` : `${room.participantCount} TN`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Zone 3: Aufgeräumter Arbeitsbereich */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Startseiten-Ansicht"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'vehicles'}
              onClick={() => setWorkspaceTab('vehicles')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                workspaceTab === 'vehicles'
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Fahrzeuge &amp; Wache
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={workspaceTab === 'quick'}
              onClick={() => setWorkspaceTab('quick')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                workspaceTab === 'quick'
                  ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Schnellzugriff &amp; Hilfe
            </button>
          </div>

          {hasAnySg && (
            <button
              type="button"
              onClick={() => onNavigate('sg_chat')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Zum SG-Chat (SG 1–3)</span>
            </button>
          )}
        </div>

        {/* Tab 1: Fahrzeuge & Wache */}
        {workspaceTab === 'vehicles' && (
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
        )}

        {/* Tab 2: Schnellzugriff & kompakte Einstiegshilfe */}
        {workspaceTab === 'quick' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-fit">
              {(
                [
                  { id: 'core', label: 'Wichtigste' },
                  { id: 'rooms', label: 'Räume' },
                  { id: 'einsatz', label: 'Einsatz & Lage' },
                  { id: 'wache', label: 'Wache & Personal' },
                  { id: 'fachbereiche', label: 'SG 1–3 BF' },
                  { id: 'verwaltung', label: 'Verwaltung' },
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

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {quickLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={item.onClick}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/60 p-4 transition-colors flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <Icon className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  </button>
                );
              })}
            </div>

            {/* Kompakter Einstiegs-Leitfaden (standardmäßig eingeklappt) */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowOnboardingGuide((v) => !v)}
                aria-expanded={showOnboardingGuide}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>Neu hier? Kurze Orientierung in 3 Schritten</span>
                </span>
                {showOnboardingGuide ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>
              {showOnboardingGuide && (
                <div className="px-4 pb-4 pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      01. Einstempeln
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      Klicke oben auf „Jetzt Einstempeln“, damit deine Dienstzeit mitläuft.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      02. Fahrzeug besetzen
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      Im Reiter „Fahrzeuge &amp; Wache“ kannst du direkt aufsitzen und FME-Alarme empfangen.
                    </p>
                  </div>
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      03. Seitenleisten nutzen
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                      Links findest du Live-Räume, Leitstelle &amp; Einsatz; rechts liegen SG 1–3 BF, Chat &amp; Verwaltung.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
