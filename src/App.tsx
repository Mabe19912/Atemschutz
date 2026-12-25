import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  Ambulance,
  Archive,
  Award,
  BadgeCheck,
  BellRing,
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileArchive,
  FileCheck2,
  FileSignature,
  FileText,
  FolderOpen,
  FolderPlus,
  GitFork,
  GraduationCap,
  HeartPulse,
  Home,
  Lock,
  LogIn,
  LogOut,
  Map as MapIcon,
  Medal,
  Megaphone,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Network,
  Pencil,
  PhoneCall,
  Plus,
  Radio,
  RefreshCw,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Sun,
  Table2,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AddSquadModal } from './components/AddSquadModal';
import { AdminUsersView } from './components/AdminUsersView';
import { ArchiveAndCalculatorView } from './components/ArchiveAndCalculatorView';
import { CertificateGeneratorView } from './components/CertificateGeneratorView';
import { PromotionCertificateView } from './components/PromotionCertificateView';
import { AwardCertificateView } from './components/AwardCertificateView';
import { MeritCertificateView } from './components/MeritCertificateView';
import { AdmissionCertificateView } from './components/AdmissionCertificateView';
import { CreateEntitiesView } from './components/CreateEntitiesView';
import { DragerRegisBoard } from './components/DragerRegisBoard';
import { DutyTimesView, type WeeklyDutySummary } from './components/DutyTimesView';
import { ExamArchiveView } from './components/ExamArchiveView';
import { ExamsView } from './components/ExamsView';
import { FeedbackInboxView } from './components/FeedbackInboxView';
import { FestiveTickerBanner } from './components/FestiveTickerBanner';
import { ChristmasHeroBanner } from './components/ChristmasHeroBanner';
import { CommunityRaffleBoard } from './components/CommunityRaffleBoard';
import { LiveTvPlayer } from './components/LiveTvPlayer';
import { ColleagueStreamsView } from './components/ColleagueStreamsView';
import { RaffleLoginTeaser } from './components/RaffleLoginTeaser';
import { FloatingFeedbackWidget } from './components/FloatingFeedbackWidget';
import {
  CLOCK_IN_EASTER_EGG_AUDIO_URL,
  ClockInEasterEggOverlay,
  type ClockInEasterEggTrigger,
} from './components/ClockInEasterEggOverlay';
import { CoffeeCounterMug } from './components/CoffeeCounterMug';
import { FmePagerModal } from './components/FmePagerModal';
import { HazmatDatabaseView } from './components/HazmatDatabaseView';
import { IncidentLogPanel } from './components/IncidentLogPanel';
import { LeitstelleView } from './components/LeitstelleView';
import {
  MiniChatWidget,
  type SgChatChannelId,
  type SgChatMessagesMap,
} from './components/MiniChatWidget';
import { NewIncidentModal } from './components/NewIncidentModal';
import { NotrufabfrageView, type TriageTransferPayload } from './components/NotrufabfrageView';
import { OrganigrammView } from './components/OrganigrammView';
import { PersonnelRosterView } from './components/PersonnelRosterView';
import { PressureCheckModal } from './components/PressureCheckModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { Sg1FilesView } from './components/Sg1FilesView';
import { Sg1ListsView } from './components/Sg1ListsView';
import { Sg1ProtocolGeneratorView } from './components/Sg1ProtocolGeneratorView';
import { Sg1UpdateTickerBar, Sg1UpdateTickerView } from './components/Sg1UpdateTicker';
import { Sg2TemporaryAccountsView } from './components/Sg2TemporaryAccountsView';
import { SgChatView } from './components/SgChatView';
import { SgTodoBoard } from './components/SgTodoBoard';
import { SquadCard } from './components/SquadCard';
import { StartPageView } from './components/StartPageView';
import { TacticalMapView, createEmptyTacticalMap } from './components/TacticalMapView';
import { RpLoginModal, type DutyUser, type RpUser } from './components/RpLoginModal';
import type { TacticalBoardId, TacticalMapState } from './types/tacticalMap';
import {
  parseMaxCrew,
  VehiclesView,
  type VehicleCrewMember,
  type VehicleRecord,
  type VehicleStatus,
  type VehicleUpsertPayload,
} from './components/VehiclesView';
import { WacheinteilungView } from './components/WacheinteilungView';
import {
  UkkDepartmentScaffoldView,
  type UkkDepartmentKey,
} from './components/UkkDepartmentScaffoldView';
import { UkkDocumentsView, type UkkDocumentRecord } from './components/UkkDocumentsView';
import { UkkLogo } from './components/UkkLogo';
import { UkkNotrufabfrageView } from './components/UkkNotrufabfrageView';
import { UkkOrganigrammView } from './components/UkkOrganigrammView';
import { UkkPersonnelView } from './components/UkkPersonnelView';
import { UkkRosterView } from './components/UkkRosterView';
import { UkkStartPageView, type UkkTab } from './components/UkkStartPageView';
import { UkkAuGeneratorView } from './components/UkkAuGeneratorView';
import { UkkTodesfeststellungView } from './components/UkkTodesfeststellungView';
import { UserManualView } from './components/UserManualView';
import { OwnerBroadcastComposer, OwnerBroadcastOverlay } from './components/OwnerBroadcastBar';
import { TrainingRoomView } from './components/TrainingRoomView';
import {
  LoginTrainingTickerBanner,
  SidebarTrainingTickerComposer,
  TrainingTickerManagerView,
} from './components/TrainingTicker';
import type { TrainingRoomId, TrainingRoomSummary } from './types/trainingRooms';
import { APP_UPDATES_META, APP_UPDATE_ITEMS, type AppUpdateEntry } from './data/appUpdates';
import { CALLSIGN_PRESETS, DEFAULT_FIREFIGHTERS } from './data/gtaPresets';
import {
  createDefaultOrganigrammState,
  type OrganigrammState,
  type OrgContactInfo,
} from './data/organigrammData';
import {
  createDefaultUkkOrganigrammState,
  type UkkOrganigrammState,
} from './data/ukkOrganigrammData';
import { TAB_CONTEXT_HELP, type ManualJumpTarget } from './data/userManualContent';
import {
  DEFAULT_BF_RD_ROSTER_STATE,
  DEFAULT_RD_ROSTER_STATE,
  type RdRosterState,
} from './data/rdRosterStructure';
import {
  DEFAULT_WATCH_ROSTER_STATE,
  type WatchRosterState,
} from './data/watchRosterStructure';
import {
  getSgMembershipLabel,
  getUserOrgLabel,
  getUserOrgShortLabel,
  getUserRoleLabel,
  hasApplicantReviewAccess,
  hasExamArchiveAccess,
  hasSg1Access,
  hasSg2Access,
  isAdminOrHigher,
  isBfPortalOrg,
  isOwnerRole,
  isRdOrg,
  normalizeUserOrg,
  type OwnerBroadcastMessage,
  type Sg1TickerState,
} from './types/sg1AndExams';
import { auth, isFirebaseConfigured, signInWithGoogle, signOutUser } from './firebase';
import {
  archiveCloudIncident,
  createCloudIncident,
  createCloudLog,
  createCloudSquad,
  deleteCloudFirefighter,
  deleteCloudFirefightersBatch,
  deleteCloudSquadsBatch,
  fetchCloudFirefighters,
  fetchCloudIncidents,
  loadLocalFirefighters,
  safeId,
  saveLocalActiveState,
  saveLocalArchive,
  saveLocalFirefighters,
  seedCloudFirefightersBatch,
  updateCloudIncidentFields,
  updateCloudSquadAction,
  upsertCloudFirefighter,
} from './services/asuStorage';
import type {
  ArchivedIncidentRecord,
  Firefighter,
  Incident,
  IncidentLog,
  LogCategory,
  OpenIncidentSession,
  ScbaType,
  SharedAsuState,
  Squad,
  SquadMember,
  SquadRole,
  WorkloadLevel,
} from './types/asu';
import { computeSquadTelemetry, formatDuration, STATUS_LABELS } from './utils/scbaPhysics';
import {
  playChatNotificationTone,
  playCheckDueBeep,
  playDragerPressureExpiredAlarm,
  playDragerTimeExpiredAlarm,
  playMaydaySiren,
  playWarningWhistle,
} from './utils/soundAlerts';
import { initFmeAudioUnlock, unlockFmeAudioNow } from './utils/fmeAudioSequence';

import type { DispatchAlarm, DispatchPriority } from './types/dispatch';

type ActiveTab =
  | 'home'
  | 'colleague_streams'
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
  | 'sg1_ablage'
  | 'sg1_listen'
  | 'sg1_protokoll'
  | 'sg1_ticker'
  | 'pruefungen'
  | 'pruefungen_bearbeiten'
  | 'einstellungstest_bearbeiten'
  | 'einstellungstest_bewerten'
  | 'pruefungsablage'
  | 'urkundengenerator'
  | 'sg2_temp_accounts'
  | 'befoerderungsurkunden'
  | 'verleihungsurkunden'
  | 'verdienstabzeichen'
  | 'zulassungen'
  | 'vehicles'
  | 'watch_roster'
  | 'watch_roster_rd'
  | 'notrufabfrage_rd'
  | 'todesfeststellung'
  | 'rd_dokumente'
  | 'au_generator'
  | 'duty_times'
  | 'create_personnel'
  | 'create_vehicle'
  | 'create_user'
  | 'archive'
  | 'ausbildungsraum_1'
  | 'ausbildungsraum_2'
  | 'ausbildungsraum_3'
  | 'raum_sg1'
  | 'raum_sg2'
  | 'raum_sg3'
  | 'raum_fuehrung'
  | 'raum_direktion'
  | 'raum_quatschecke'
  | 'sg_chat'
  | 'training_ticker'
  | 'feedback_inbox'
  | 'admin_vehicles'
  | 'admin';

type NavSection = 'einsatz' | 'verwaltung';

type NavGroupId =
  | 'ausbildungsraeume'
  | 'besprechungsraeume'
  | 'bf_leitstelle'
  | 'bf_lage'
  | 'bf_wache'
  | 'ukk_rd'
  | 'ukk_gefahr'
  | 'sg1'
  | 'sg2'
  | 'sg3'
  | 'ukk_bereiche'
  | 'ukk_docs'
  | 'personal_dienst'
  | 'administration';

interface NavGroupMeta {
  id: NavGroupId;
  label: string;
  sgTag?: string;
}

const NAV_GROUPS: Record<NavGroupId, NavGroupMeta> = {
  ausbildungsraeume: { id: 'ausbildungsraeume', label: 'Ausbildungsräume' },
  besprechungsraeume: { id: 'besprechungsraeume', label: 'Räume & Quatschecke' },
  bf_leitstelle: { id: 'bf_leitstelle', label: 'Einsatz & Leitstelle' },
  bf_lage: { id: 'bf_lage', label: 'Lagekarten & Gefahrstoffe' },
  bf_wache: { id: 'bf_wache', label: 'Wache & Fahrzeuge' },
  ukk_rd: { id: 'ukk_rd', label: 'Rettungsdienst' },
  ukk_gefahr: { id: 'ukk_gefahr', label: 'Gefahrstoffe' },
  sg1: { id: 'sg1', label: 'Feuerwehrschule', sgTag: 'SG 1 BF' },
  sg2: { id: 'sg2', label: 'Personal & Urkunden', sgTag: 'SG 2 BF' },
  sg3: { id: 'sg3', label: 'Rettungsdienst', sgTag: 'SG 3 BF' },
  ukk_bereiche: { id: 'ukk_bereiche', label: 'UKK Bereiche' },
  ukk_docs: { id: 'ukk_docs', label: 'UKK Dokumente' },
  personal_dienst: { id: 'personal_dienst', label: 'Personal & Dienstbetrieb' },
  administration: { id: 'administration', label: 'Administration & Feedback' },
};

const BF_LEFT_GROUP_ORDER: NavGroupId[] = [
  'ausbildungsraeume',
  'besprechungsraeume',
  'bf_leitstelle',
  'bf_lage',
  'bf_wache',
];
const BF_RIGHT_GROUP_ORDER: NavGroupId[] = ['sg1', 'sg2', 'sg3', 'personal_dienst', 'administration'];
const UKK_LEFT_GROUP_ORDER: NavGroupId[] = ['ausbildungsraeume', 'besprechungsraeume', 'ukk_rd', 'ukk_gefahr'];
const UKK_RIGHT_GROUP_ORDER: NavGroupId[] = ['ukk_bereiche', 'ukk_docs', 'personal_dienst', 'administration'];

type NavItemDef<K extends string> = {
  key: K;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  section: NavSection;
  group?: NavGroupId;
  adminOnly?: boolean;
  superAdminOnly?: boolean;
  sg1Only?: boolean;
  sg2Only?: boolean;
  sg1OrSg2Only?: boolean;
  sgAnyOnly?: boolean;
  applicantReviewOnly?: boolean;
};

const TAB_TO_ROOM_ID: Partial<Record<string, TrainingRoomId>> = {
  ausbildungsraum_1: 'raum_1',
  ausbildungsraum_2: 'raum_2',
  ausbildungsraum_3: 'raum_3',
  ukk_ausbildungsraum_1: 'raum_1',
  ukk_ausbildungsraum_2: 'raum_2',
  ukk_ausbildungsraum_3: 'raum_3',
  raum_sg1: 'raum_sg1',
  raum_sg2: 'raum_sg2',
  raum_sg3: 'raum_sg3',
  raum_fuehrung: 'raum_fuehrung',
  raum_direktion: 'raum_direktion',
  raum_quatschecke: 'raum_quatschecke',
  ukk_raum_quatschecke: 'raum_quatschecke',
};

const ROOM_ID_TO_BF_TAB: Record<TrainingRoomId, ActiveTab> = {
  raum_1: 'ausbildungsraum_1',
  raum_2: 'ausbildungsraum_2',
  raum_3: 'ausbildungsraum_3',
  raum_sg1: 'raum_sg1',
  raum_sg2: 'raum_sg2',
  raum_sg3: 'raum_sg3',
  raum_fuehrung: 'raum_fuehrung',
  raum_direktion: 'raum_direktion',
  raum_quatschecke: 'raum_quatschecke',
};

const NAV_ITEMS: NavItemDef<ActiveTab>[] = [
  // Linke Taskleiste: Einsatzdienst & Live-Ausbildungsräume
  { key: 'home', label: 'Startseite', icon: Home, section: 'einsatz' },
  { key: 'manual', label: 'Benutzerhandbuch', icon: BookOpen, section: 'einsatz' },
  { key: 'ausbildungsraum_1', label: 'Ausbildungsraum 1', icon: Monitor, section: 'einsatz', group: 'ausbildungsraeume' },
  { key: 'ausbildungsraum_2', label: 'Ausbildungsraum 2', icon: Monitor, section: 'einsatz', group: 'ausbildungsraeume' },
  { key: 'ausbildungsraum_3', label: 'Ausbildungsraum 3', icon: Monitor, section: 'einsatz', group: 'ausbildungsraeume' },
  { key: 'raum_sg1', label: 'SG 1', icon: Radio, section: 'einsatz', group: 'besprechungsraeume' },
  { key: 'raum_sg2', label: 'SG 2', icon: Radio, section: 'einsatz', group: 'besprechungsraeume' },
  { key: 'raum_sg3', label: 'SG 3', icon: Radio, section: 'einsatz', group: 'besprechungsraeume' },
  { key: 'raum_fuehrung', label: 'Führung', icon: Shield, section: 'einsatz', group: 'besprechungsraeume' },
  { key: 'raum_direktion', label: 'Direktion', icon: Building2, section: 'einsatz', group: 'besprechungsraeume' },
  { key: 'raum_quatschecke', label: 'Quatschecke', icon: MessageSquare, section: 'einsatz', group: 'besprechungsraeume' },
  { key: 'dispatch', label: 'Leitstelle', icon: BellRing, section: 'einsatz', group: 'bf_leitstelle' },
  { key: 'notrufabfrage', label: 'Notrufabfrage', icon: PhoneCall, section: 'einsatz', group: 'bf_leitstelle' },
  { key: 'monitor', label: 'Überwachung', icon: Activity, section: 'einsatz', group: 'bf_leitstelle' },
  { key: 'logs', label: 'Einsatz-Log', icon: ClipboardList, section: 'einsatz', group: 'bf_leitstelle' },
  { key: 'lagekarte_fw', label: 'Lagekarte FW', icon: MapIcon, section: 'einsatz', group: 'bf_lage' },
  { key: 'lagekarte_rd', label: 'Lagekarte RD', icon: HeartPulse, section: 'einsatz', group: 'bf_lage' },
  { key: 'gefahrgut', label: 'Gefahrgutdatenbank', icon: AlertTriangle, section: 'einsatz', group: 'bf_lage' },
  { key: 'watch_roster', label: 'Wacheinteilung BF', icon: Network, section: 'einsatz', group: 'bf_wache' },
  { key: 'watch_roster_rd', label: 'Wacheinteilung RD', icon: HeartPulse, section: 'einsatz', group: 'bf_wache' },
  { key: 'vehicles', label: 'Fahrzeuge', icon: Truck, section: 'einsatz', group: 'bf_wache' },
  { key: 'archive', label: 'Archiv & Rechner', icon: Archive, section: 'einsatz', group: 'bf_wache' },

  // Rechte Taskleiste: Verwaltung (SG-Chat + Terminticker + Einstellungstest + Sachgebiete)
  { key: 'sg_chat', label: 'SG-Chat (SG 1–3)', icon: MessageSquare, section: 'verwaltung', sgAnyOnly: true },
  { key: 'training_ticker', label: 'Terminticker Ausbildung', icon: CalendarClock, section: 'verwaltung', sgAnyOnly: true },
  { key: 'einstellungstest_bearbeiten', label: 'Einstellungstest bearbeiten', icon: Pencil, section: 'verwaltung', applicantReviewOnly: true },
  { key: 'einstellungstest_bewerten', label: 'Einstellungstest bewerten', icon: ClipboardCheck, section: 'verwaltung', applicantReviewOnly: true },
  { key: 'sg2_temp_accounts', label: 'Konten, Zuordnung & DNr.', icon: UserCheck, section: 'verwaltung', applicantReviewOnly: true },
  { key: 'pruefungen', label: 'Prüfungen', icon: GraduationCap, section: 'verwaltung', group: 'sg1' },
  { key: 'pruefungen_bearbeiten', label: 'Prüfungen bearbeiten', icon: Pencil, section: 'verwaltung', group: 'sg1', sg1Only: true },
  { key: 'pruefungsablage', label: 'Prüfungsablage', icon: FileArchive, section: 'verwaltung', group: 'sg1', superAdminOnly: true },
  { key: 'sg1_ablage', label: 'Dateiablage SG 1 BF', icon: FolderOpen, section: 'verwaltung', group: 'sg1', sg1Only: true },
  { key: 'sg1_listen', label: 'Listen', icon: Table2, section: 'verwaltung', group: 'sg1', sg1Only: true },
  { key: 'sg1_protokoll', label: 'Protokollgenerator', icon: FileText, section: 'verwaltung', group: 'sg1', sg1Only: true },
  { key: 'sg1_ticker', label: 'Update-Ticker SG 1 BF', icon: Megaphone, section: 'verwaltung', group: 'sg1', sg1Only: true },
  { key: 'urkundengenerator', label: 'Urkundengenerator', icon: Award, section: 'verwaltung', group: 'sg1', sg1OrSg2Only: true },
  { key: 'befoerderungsurkunden', label: 'Beförderungsurkunden', icon: BadgeCheck, section: 'verwaltung', group: 'sg2', sg2Only: true },
  { key: 'verleihungsurkunden', label: 'Verleihungsurkunden', icon: Award, section: 'verwaltung', group: 'sg2', sg2Only: true },
  { key: 'verdienstabzeichen', label: 'Verdienstabzeichen', icon: Medal, section: 'verwaltung', group: 'sg2', sg2Only: true },
  { key: 'zulassungen', label: 'Zulassungen', icon: FileSignature, section: 'verwaltung', group: 'sg2', sg2Only: true },
  { key: 'notrufabfrage_rd', label: 'Notrufabfrage RD', icon: PhoneCall, section: 'verwaltung', group: 'sg3' },
  { key: 'todesfeststellung', label: 'Todesfeststellung', icon: FileCheck2, section: 'verwaltung', group: 'sg3' },
  { key: 'rd_dokumente', label: 'RD-Dokumente', icon: FolderOpen, section: 'verwaltung', group: 'sg3' },
  { key: 'au_generator', label: 'AU-Generator', icon: FileText, section: 'verwaltung', group: 'sg3' },
  { key: 'personnel', label: 'Personal & Geräte', icon: Users, section: 'verwaltung', group: 'personal_dienst' },
  { key: 'organigramm', label: 'Organigramm BF', icon: GitFork, section: 'verwaltung', group: 'personal_dienst' },
  { key: 'duty_times', label: 'Dienstplanung BF', icon: Clock, section: 'verwaltung', group: 'personal_dienst' },
  { key: 'create_personnel', label: 'Personal anlegen', icon: UserPlus, section: 'verwaltung', group: 'personal_dienst' },
  { key: 'create_vehicle', label: 'Kfz anlegen', icon: FolderPlus, section: 'verwaltung', group: 'personal_dienst' },
  { key: 'create_user', label: 'Benutzer anlegen', icon: UserPlus, section: 'verwaltung', group: 'administration', adminOnly: true },
  { key: 'admin', label: 'Benutzerverwaltung', icon: Shield, section: 'verwaltung', group: 'administration', adminOnly: true },
  { key: 'admin_vehicles', label: 'Fahrzeugverwaltung', icon: Truck, section: 'verwaltung', group: 'administration', adminOnly: true },
  { key: 'feedback_inbox', label: 'Feedback-Auswertung', icon: Lock, section: 'verwaltung', group: 'administration' },
];

const UKK_NAV_ITEMS: NavItemDef<UkkTab>[] = [
  // Linke Taskleiste: Einsatzdienst (UKK) & Live-Ausbildungsräume
  { key: 'ukk_home', label: 'Startseite UKK', icon: Home, section: 'einsatz' },
  { key: 'ukk_manual', label: 'Benutzerhandbuch', icon: BookOpen, section: 'einsatz' },
  { key: 'ukk_ausbildungsraum_1', label: 'Ausbildungsraum 1', icon: Monitor, section: 'einsatz', group: 'ausbildungsraeume' },
  { key: 'ukk_ausbildungsraum_2', label: 'Ausbildungsraum 2', icon: Monitor, section: 'einsatz', group: 'ausbildungsraeume' },
  { key: 'ukk_ausbildungsraum_3', label: 'Ausbildungsraum 3', icon: Monitor, section: 'einsatz', group: 'ausbildungsraeume' },
  { key: 'ukk_raum_quatschecke', label: 'Quatschecke', icon: MessageSquare, section: 'einsatz', group: 'besprechungsraeume' },
  { key: 'ukk_lagekarte_rd', label: 'Lagekarte RD', icon: HeartPulse, section: 'einsatz', group: 'ukk_rd' },
  { key: 'ukk_roster', label: 'Fahrzeugeinteilung RD', icon: Network, section: 'einsatz', group: 'ukk_rd' },
  { key: 'ukk_notruf', label: 'Notrufabfrage RD', icon: PhoneCall, section: 'einsatz', group: 'ukk_rd' },
  { key: 'ukk_todesfeststellung', label: 'Todesfeststellung', icon: FileCheck2, section: 'einsatz', group: 'ukk_rd' },
  { key: 'ukk_gefahrgut', label: 'Gefahrgutdatenbank', icon: AlertTriangle, section: 'einsatz', group: 'ukk_gefahr' },

  // Rechte Taskleiste: UKK Bereiche (Grundgerüst statt BF SG 1–3) & Verwaltung
  { key: 'ukk_au_generator', label: 'AU-Generator', icon: FileText, section: 'verwaltung' },
  { key: 'ukk_training_ticker', label: 'Terminticker Ausbildung', icon: CalendarClock, section: 'verwaltung', sgAnyOnly: true },
  { key: 'ukk_dept_klinikleitung', label: 'Klinikleitung', icon: Building2, section: 'verwaltung', group: 'ukk_bereiche' },
  { key: 'ukk_dept_verwaltungsdirektion', label: 'Verwaltungsdirektion', icon: Settings, section: 'verwaltung', group: 'ukk_bereiche' },
  { key: 'ukk_dept_aerztliche_direktion', label: 'Ärztliche Direktion', icon: Stethoscope, section: 'verwaltung', group: 'ukk_bereiche' },
  { key: 'ukk_dept_rettungsdienst', label: 'Rettungsdienst', icon: Ambulance, section: 'verwaltung', group: 'ukk_bereiche' },
  { key: 'ukk_dept_personalabteilung', label: 'Personalabteilung', icon: Users, section: 'verwaltung', group: 'ukk_bereiche' },
  { key: 'ukk_dept_schulleitung', label: 'Schulleitung', icon: GraduationCap, section: 'verwaltung', group: 'ukk_bereiche' },
  { key: 'ukk_dokumente', label: 'Wichtige Dokumente', icon: FolderOpen, section: 'verwaltung', group: 'ukk_docs' },
  { key: 'ukk_personnel', label: 'Personal UKK', icon: Users, section: 'verwaltung', group: 'personal_dienst' },
  { key: 'ukk_organigramm', label: 'Organigramm UKK', icon: GitFork, section: 'verwaltung', group: 'personal_dienst' },
  { key: 'ukk_duty_times', label: 'Dienstplanung UKK', icon: Clock, section: 'verwaltung', group: 'personal_dienst' },
  { key: 'ukk_admin', label: 'Benutzerverwaltung', icon: Shield, section: 'verwaltung', group: 'administration', adminOnly: true },
  { key: 'ukk_admin_vehicles', label: 'Fahrzeugverwaltung', icon: Truck, section: 'verwaltung', group: 'administration', adminOnly: true },
  { key: 'ukk_feedback_inbox', label: 'Feedback-Auswertung', icon: Lock, section: 'verwaltung', group: 'administration' },
];

const THEME_STORAGE_KEY = 'bf_koeln_theme_v1';
const RP_SESSION_STORAGE_KEY = 'bf_koeln_rp_session_v1';
const ONE_TIME_FORCE_LOGOUT_KEY = 'bf_koeln_xmas2026_force_logout_v1';
let pendingOneTimeFirebaseSignOut = false;

interface StoredRpSession {
  token: string;
  user: RpUser;
  activePortal?: 'bf' | 'ukk';
  activeTab?: ActiveTab;
  ukkTab?: UkkTab;
}

function loadStoredRpSession(): StoredRpSession | null {
  try {
    if (localStorage.getItem(ONE_TIME_FORCE_LOGOUT_KEY) !== '1') {
      localStorage.removeItem(RP_SESSION_STORAGE_KEY);
      localStorage.setItem(ONE_TIME_FORCE_LOGOUT_KEY, '1');
      pendingOneTimeFirebaseSignOut = true;
      return null;
    }
    const raw = localStorage.getItem(RP_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRpSession> | null;
    if (
      !parsed ||
      typeof parsed.token !== 'string' ||
      !parsed.token.trim() ||
      !parsed.user ||
      typeof parsed.user.id !== 'string' ||
      typeof parsed.user.rpName !== 'string'
    ) {
      return null;
    }
    return {
      token: parsed.token,
      user: parsed.user,
      activePortal: parsed.activePortal === 'ukk' ? 'ukk' : 'bf',
      activeTab: parsed.activeTab,
      ukkTab: parsed.ukkTab,
    };
  } catch {
    return null;
  }
}

function saveStoredRpSession(session: StoredRpSession): void {
  try {
    localStorage.setItem(RP_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota/privacy restrictions
  }
}

function clearStoredRpSession(): void {
  try {
    localStorage.removeItem(RP_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage restrictions
  }
}

const DEFAULT_FALLBACK_VEHICLES: VehicleRecord[] = CALLSIGN_PRESETS.map((callsign, idx) => {
  const crewSize = callsign.includes('HLF')
    ? '1/5'
    : callsign.includes('TLF') || callsign.includes('DLk')
    ? '1/2'
    : '1/1';
  return {
    id: `veh_default_${idx + 1}`,
    callsign,
    vehicleType: callsign.includes('HLF')
      ? 'HLF'
      : callsign.includes('TLF')
      ? 'TLF 3000'
      : callsign.includes('ELW')
      ? 'ELW'
      : callsign.includes('DLk') || callsign.includes('DLK')
      ? 'DLK 23/12'
      : 'Einsatzfahrzeug',
    station: 'Feuerwache 2',
    crewSize,
    maxCrew: parseMaxCrew(crewSize),
    status: 'einsatzbereit',
    crew: [],
    createdAt: new Date(0).toISOString(),
  };
});

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [openNavGroups, setOpenNavGroups] = useState<Partial<Record<NavGroupId, boolean>>>({});
  const [applicantGroupOpen, setApplicantGroupOpen] = useState(false);
  const [applicantExamSummary, setApplicantExamSummary] = useState<{
    pendingCount: number;
    totalSubmittedCount: number;
    temporaryAccountsCount: number;
  }>({ pendingCount: 0, totalSubmittedCount: 0, temporaryAccountsCount: 0 });
  const [initialRpSession] = useState<StoredRpSession | null>(() => loadStoredRpSession());
  const [activePortal, setActivePortal] = useState<'bf' | 'ukk'>(() => {
    if (initialRpSession?.user?.isTemporary) return 'bf';
    if (initialRpSession?.activePortal === 'ukk') return 'ukk';
    if (initialRpSession?.activePortal === 'bf') return 'bf';
    return initialRpSession?.user?.org === 'ukk' ? 'ukk' : 'bf';
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (initialRpSession?.user?.isTemporary) return 'pruefungen';
    return initialRpSession?.activeTab || 'home';
  });
  const [ukkTab, setUkkTab] = useState<UkkTab>(() => initialRpSession?.ukkTab || 'ukk_home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const toggleNavGroup = (groupId: NavGroupId, siblingGroups?: NavGroupId[]) => {
    setOpenNavGroups((prev) => {
      const willOpen = !prev[groupId];
      if (!willOpen) {
        return { ...prev, [groupId]: false };
      }
      const next: Partial<Record<NavGroupId, boolean>> = { ...prev };
      if (siblingGroups) {
        for (const sib of siblingGroups) {
          next[sib] = false;
        }
      }
      next[groupId] = true;
      return next;
    });
    if (siblingGroups && siblingGroups.includes('sg1')) {
      setApplicantGroupOpen(false);
    }
  };
  const [user, setUser] = useState<User | null>(null);
  const [rpToken, setRpToken] = useState<string | null>(() => initialRpSession?.token ?? null);
  const [rpUser, setRpUser] = useState<RpUser | null>(() => initialRpSession?.user ?? null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [firefighters, setFirefighters] = useState<Firefighter[]>(() => loadLocalFirefighters() ?? []);

  const [openIncidents, setOpenIncidents] = useState<OpenIncidentSession[]>([]);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [squads, setSquads] = useState<Squad[]>([]);
  const [logs, setLogs] = useState<IncidentLog[]>([]);
  const [archive, setArchive] = useState<ArchivedIncidentRecord[]>([]);
  const selectedIncidentIdRef = useRef<string | null>(null);
  const lastSyncedIncidentSigRef = useRef<string>('');
  const archivingIncidentIdRef = useRef<string | null>(null);
  const sharedAsuVersionRef = useRef<number>(0);
  const asuInFlightPushCountRef = useRef<number>(0);
  const asuLastLocalEditMsRef = useRef<number>(0);
  const asuRetryTimerRef = useRef<number | null>(null);
  const rpTokenRef = useRef<string | null>(initialRpSession?.token ?? null);
  const rpTokenSourceRef = useRef<'rp' | 'firebase' | null>(initialRpSession ? 'rp' : null);

  // Persist RP session & active view in localStorage so page reloads keep users logged in
  useEffect(() => {
    if (rpToken && rpUser && rpTokenSourceRef.current === 'rp') {
      saveStoredRpSession({
        token: rpToken,
        user: rpUser,
        activePortal,
        activeTab,
        ukkTab,
      });
    }
  }, [rpToken, rpUser, activePortal, activeTab, ukkTab]);

  // Modals
  const [showNewIncidentModal, setShowNewIncidentModal] = useState(false);
  const [showAddSquadModal, setShowAddSquadModal] = useState(false);
  const [pressureModalSquad, setPressureModalSquad] = useState<Squad | null>(null);
  const [showCloseIncidentModal, setShowCloseIncidentModal] = useState(false);
  const [showServiceNumberModal, setShowServiceNumberModal] = useState(false);
  const [editServiceNumberInput, setEditServiceNumberInput] = useState('');
  const [savingServiceNumber, setSavingServiceNumber] = useState(false);
  const [serviceNumberError, setServiceNumberError] = useState<string | null>(null);
  const [closingNotes, setClosingNotes] = useState('');
  const [isArchivingIncident, setIsArchivingIncident] = useState(false);
  const [archiveIncidentError, setArchiveIncidentError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'finished'>('active');
  const [monitorViewMode, setMonitorViewMode] = useState<'board' | 'cards'>('board');
  const [clockInEasterEgg, setClockInEasterEgg] = useState<ClockInEasterEggTrigger | null>(null);
  const [clockedInUsers, setClockedInUsers] = useState<DutyUser[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<
    Array<DutyUser & { clockedIn?: boolean; role?: string }>
  >([]);
  const [vehicles, setVehicles] = useState<VehicleRecord[]>(DEFAULT_FALLBACK_VEHICLES);
  const [vehiclesLoading, setVehiclesLoading] = useState(false);
  const [watchRoster, setWatchRoster] = useState<WatchRosterState>(DEFAULT_WATCH_ROSTER_STATE);
  const [watchRosterLoading, setWatchRosterLoading] = useState(false);
  const [rdRoster, setRdRoster] = useState<RdRosterState>(DEFAULT_RD_ROSTER_STATE);
  const [rdRosterLoading, setRdRosterLoading] = useState(false);
  const [bfRdRoster, setBfRdRoster] = useState<RdRosterState>(DEFAULT_BF_RD_ROSTER_STATE);
  const [bfRdRosterLoading, setBfRdRosterLoading] = useState(false);
  const [ukkDocuments, setUkkDocuments] = useState<UkkDocumentRecord[]>([]);
  const [ukkDocumentsLoading, setUkkDocumentsLoading] = useState(false);
  const [organigramm, setOrganigramm] = useState<OrganigrammState>(() =>
    createDefaultOrganigrammState()
  );
  const [organigrammLoading, setOrganigrammLoading] = useState(false);
  const [ukkOrganigramm, setUkkOrganigramm] = useState<UkkOrganigrammState>(() =>
    createDefaultUkkOrganigrammState()
  );
  const [ukkOrganigrammLoading, setUkkOrganigrammLoading] = useState(false);
  const [manualChapterId, setManualChapterId] = useState<string | null>(null);
  const [tacticalMapFw, setTacticalMapFw] = useState<TacticalMapState>(() =>
    createEmptyTacticalMap('fw')
  );
  const [tacticalMapRd, setTacticalMapRd] = useState<TacticalMapState>(() =>
    createEmptyTacticalMap('rd')
  );
  const [tacticalMapLoading, setTacticalMapLoading] = useState<Record<TacticalBoardId, boolean>>({
    fw: false,
    rd: false,
  });
  const [weeklyDutyData, setWeeklyDutyData] = useState<WeeklyDutySummary | null>(null);
  const [weeklyDutyLoading, setWeeklyDutyLoading] = useState(false);
  const [dutyScheduleRefreshSignal, setDutyScheduleRefreshSignal] = useState(0);
  const [dispatchAlarms, setDispatchAlarms] = useState<DispatchAlarm[]>([]);
  const [dispatchLoading, setDispatchLoading] = useState(false);
  const [activeFmeAlert, setActiveFmeAlert] = useState<{
    alarm: DispatchAlarm;
    isTestMode?: boolean;
  } | null>(null);
  const [pendingDispatchDraft, setPendingDispatchDraft] =
    useState<TriageTransferPayload | null>(null);
  const [adminRefreshSignal, setAdminRefreshSignal] = useState(0);
  const [sg1FilesRefreshSignal, setSg1FilesRefreshSignal] = useState(0);
  const [sg1ListsRefreshSignal, setSg1ListsRefreshSignal] = useState(0);
  const [sg1Ticker, setSg1Ticker] = useState<Sg1TickerState>({ items: [], updatedAt: '' });
  const [trainingTickerRefreshSignal, setTrainingTickerRefreshSignal] = useState(0);
  const [tempActiveView, setTempActiveView] = useState<
    'exams' | 'raum_1' | 'raum_2' | 'raum_3'
  >('exams');
  const [activeOwnerBroadcast, setActiveOwnerBroadcast] = useState<OwnerBroadcastMessage | null>(
    null
  );
  const [dismissedOwnerBroadcastId, setDismissedOwnerBroadcastId] = useState<string | null>(null);
  const [trainingRoomSummaries, setTrainingRoomSummaries] = useState<TrainingRoomSummary[]>([]);
  const [sgChatMessages, setSgChatMessages] = useState<SgChatMessagesMap>({
    sg1: [],
    sg2: [],
    sg3: [],
  });
  const [sgChatInitialChannel, setSgChatInitialChannel] = useState<SgChatChannelId | undefined>(
    undefined
  );
  const [sgTodosRefreshSignal, setSgTodosRefreshSignal] = useState(0);
  const [raffleRefreshSignal, setRaffleRefreshSignal] = useState(0);
  const [liveTvRefreshSignal, setLiveTvRefreshSignal] = useState(0);
  const [colleagueStreamsRefreshSignal, setColleagueStreamsRefreshSignal] = useState(0);
  const [colleagueStreamsCount, setColleagueStreamsCount] = useState(0);
  const [examsRefreshSignal, setExamsRefreshSignal] = useState(0);
  const [examArchiveRefreshSignal, setExamArchiveRefreshSignal] = useState(0);
  const [dutyLoading, setDutyLoading] = useState(false);
  const [lastDutyDurationMs, setLastDutyDurationMs] = useState<number | null>(null);
  const [cloudClockedInAt, setCloudClockedInAt] = useState<string>('');

  const alertedCheckIdsRef = useRef<Set<string>>(new Set());
  const alertedCritIdsRef = useRef<Set<string>>(new Set());
  const alertedTimeExpiredIdsRef = useRef<Set<string>>(new Set());
  const alertedPressureExpiredIdsRef = useRef<Set<string>>(new Set());
  const seenFmeAlarmIdsRef = useRef<Set<string>>(new Set());
  const lastOwnerBroadcastIdRef = useRef<string | null>(null);
  const rpUserRef = useRef<RpUser | null>(rpUser);
  const rpHydratedRef = useRef(false);
  const tacticalSaveTimersRef = useRef<Record<TacticalBoardId, number | null>>({
    fw: null,
    rd: null,
  });
  const tacticalLastLocalSaveRef = useRef<Record<TacticalBoardId, number>>({
    fw: 0,
    rd: 0,
  });

  useEffect(() => {
    rpUserRef.current = rpUser;
  }, [rpUser]);

  useEffect(() => {
    rpTokenRef.current = rpToken;
  }, [rpToken]);

  useEffect(() => {
    initFmeAudioUnlock();
  }, []);

  const isCloudMode = Boolean(user && user.emailVerified);
  const isAuthenticated = Boolean(rpUser || isCloudMode);

  useEffect(() => {
    const mode = isAuthenticated ? 'portal' : 'login';
    document.body.dataset.appView = mode;
    window.dispatchEvent(new CustomEvent('app:view-change', { detail: { mode } }));
  }, [isAuthenticated]);

  const refreshClockedInUsers = async (tokenOverride?: string) => {
    const activeToken = tokenOverride || rpToken;
    if (!activeToken) return;
    try {
      const res = await fetch('/api/duty/active-users', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { users?: DutyUser[] };
        if (Array.isArray(data.users)) {
          setClockedInUsers(data.users);
        }
      }
    } catch {
      // ignore transient network hiccup
    }
  };

  const refreshRegisteredUsers = async (tokenOverride?: string) => {
    const activeToken = tokenOverride || rpToken;
    if (!activeToken) return;
    try {
      const res = await fetch('/api/users/directory', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          users?: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
        };
        if (Array.isArray(data.users)) {
          setRegisteredUsers(data.users);
        }
      }
    } catch {
      // ignore transient network hiccup
    }
  };

  const refreshVehicles = async (tokenOverride?: string, silent = false) => {
    const activeToken = tokenOverride || rpToken;
    if (!activeToken) return;
    if (!silent) setVehiclesLoading(true);
    try {
      const res = await fetch('/api/vehicles', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { vehicles?: VehicleRecord[] };
        if (Array.isArray(data.vehicles)) {
          setVehicles(data.vehicles);
        }
      }
    } catch {
      // ignore transient network hiccup
    } finally {
      if (!silent) setVehiclesLoading(false);
    }
  };

  const refreshFirefighters = async (tokenOverride?: string) => {
    const activeToken = tokenOverride || rpToken;
    if (!activeToken) return;
    try {
      const res = await fetch('/api/firefighters', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { firefighters?: Firefighter[] };
        if (Array.isArray(data.firefighters)) {
          setFirefighters(data.firefighters);
        }
      }
    } catch {
      // ignore transient network hiccup
    }
  };

  const refreshWeeklyDuty = async (tokenOverride?: string, silent = false) => {
    const activeToken = tokenOverride || rpToken;
    if (!activeToken) return;
    if (!silent) setWeeklyDutyLoading(true);
    try {
      const res = await fetch('/api/duty/weekly', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as WeeklyDutySummary;
        if (data && Array.isArray(data.entries)) {
          setWeeklyDutyData(data);
        }
      }
    } catch {
      // ignore transient network hiccup
    } finally {
      if (!silent) setWeeklyDutyLoading(false);
    }
  };

  const recordScbaWearTime = async (squad: Squad, endMs: number) => {
    if (!rpToken || !squad.startTimeMs) return;
    const durationSeconds = Math.round((endMs - squad.startTimeMs) / 1000);
    if (durationSeconds < 1) return;
    const memberNames = squad.members
      .map((m) => m.name.trim())
      .filter((name) => name.length >= 2);
    if (memberNames.length === 0) return;

    try {
      await fetch('/api/duty/scba-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          squadId: squad.id,
          memberNames,
          durationSeconds,
        }),
      });
      void refreshWeeklyDuty(rpToken, true);
    } catch {
      // ignore transient network error
    }
  };

  const isAlarmTargetingUser = (alarm: DispatchAlarm, targetUser: RpUser | null): boolean => {
    if (!targetUser) return false;
    const lowerName = targetUser.rpName.trim().toLowerCase();
    return alarm.recipients.some(
      (r) =>
        (r.userId && r.userId === targetUser.id) ||
        r.name.trim().toLowerCase() === lowerName
    );
  };

  const isAlarmAckedByUser = (alarm: DispatchAlarm, targetUser: RpUser | null): boolean => {
    if (!targetUser) return false;
    const lowerName = targetUser.rpName.trim().toLowerCase();
    return alarm.acks.some(
      (a) => a.userId === targetUser.id || a.name.trim().toLowerCase() === lowerName
    );
  };

  const refreshDispatchAlarms = async (tokenOverride?: string, silent = false) => {
    const activeToken = tokenOverride || rpToken;
    if (!activeToken) return;
    if (!silent) setDispatchLoading(true);
    try {
      const res = await fetch('/api/dispatch/alarms', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { alarms?: DispatchAlarm[] };
        if (Array.isArray(data.alarms)) {
          setDispatchAlarms(data.alarms);
          const currentUser = rpUserRef.current;
          if (currentUser) {
            const tenMinAgo = Date.now() - 10 * 60 * 1000;
            const pendingForMe = data.alarms.find(
              (a) =>
                a.status === 'active' &&
                new Date(a.createdAt).getTime() >= tenMinAgo &&
                isAlarmTargetingUser(a, currentUser) &&
                !isAlarmAckedByUser(a, currentUser) &&
                !seenFmeAlarmIdsRef.current.has(a.id)
            );
            if (pendingForMe) {
              seenFmeAlarmIdsRef.current.add(pendingForMe.id);
              setActiveFmeAlert({ alarm: pendingForMe, isTestMode: false });
            }
          }
        }
      }
    } catch {
      // ignore transient network hiccup
    } finally {
      if (!silent) setDispatchLoading(false);
    }
  };

  const handleIncomingFmeAlarm = (alarm: DispatchAlarm) => {
    const currentUser = rpUserRef.current;
    if (!currentUser || !isAlarmTargetingUser(alarm, currentUser)) return;
    if (seenFmeAlarmIdsRef.current.has(alarm.id)) return;
    seenFmeAlarmIdsRef.current.add(alarm.id);
    setDispatchAlarms((prev) =>
      prev.some((a) => a.id === alarm.id) ? prev : [alarm, ...prev]
    );
    setActiveFmeAlert({ alarm, isTestMode: false });
  };

  const handleDispatchAlarm = async (payload: {
    keyword: string;
    location: string;
    details: string;
    radioChannel: string;
    priority: DispatchPriority;
    vehicleIds: string[];
    setVehiclesToInUse: boolean;
  }): Promise<{
    ok: boolean;
    error?: string;
    deliveredOnlineCount?: number;
    recipientCount?: number;
  }> => {
    if (!rpToken) {
      return { ok: false, error: 'Bitte zuerst im RP-System anmelden.' };
    }
    unlockFmeAudioNow();
    try {
      const res = await fetch('/api/dispatch/alarms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        alarm?: DispatchAlarm;
        deliveredOnlineCount?: number;
        error?: string;
      };
      if (!res.ok || !data.alarm) {
        return { ok: false, error: data.error || 'Alarmierung fehlgeschlagen.' };
      }
      const created = data.alarm;
      setDispatchAlarms((prev) =>
        prev.some((a) => a.id === created.id) ? prev : [created, ...prev]
      );
      if (payload.setVehiclesToInUse) {
        void refreshVehicles(rpToken, true);
      }
      // Falls der Disponent selbst auf einem der alarmierten Fahrzeuge sitzt, FME sofort auslösen
      if (isAlarmTargetingUser(created, rpUserRef.current)) {
        handleIncomingFmeAlarm(created);
      }
      return {
        ok: true,
        deliveredOnlineCount: data.deliveredOnlineCount ?? 0,
        recipientCount: created.recipients.length,
      };
    } catch {
      return { ok: false, error: 'Verbindung zur Leitstelle fehlgeschlagen.' };
    }
  };

  const handleAcknowledgeDispatchAlarm = async (alarmId: string) => {
    if (!rpToken) return;
    try {
      const res = await fetch(`/api/dispatch/alarms/${encodeURIComponent(alarmId)}/ack`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { alarm?: DispatchAlarm };
        if (data.alarm) {
          setDispatchAlarms((prev) =>
            prev.map((a) => (a.id === data.alarm!.id ? data.alarm! : a))
          );
        }
      }
    } catch {
      // ignore transient network error
    }
  };

  const handleCloseDispatchAlarm = async (alarmId: string, resetVehiclesToFree: boolean) => {
    if (!rpToken) return;
    try {
      const res = await fetch(`/api/dispatch/alarms/${encodeURIComponent(alarmId)}/close`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ resetVehiclesToFree }),
      });
      if (res.ok) {
        const data = (await res.json()) as { alarm?: DispatchAlarm };
        if (data.alarm) {
          setDispatchAlarms((prev) =>
            prev.map((a) => (a.id === data.alarm!.id ? data.alarm! : a))
          );
        }
        if (resetVehiclesToFree) {
          void refreshVehicles(rpToken, true);
        }
      }
    } catch {
      // ignore transient network error
    }
  };

  const handleDeleteDispatchAlarm = async (alarmId: string) => {
    if (!rpToken) return;
    try {
      const res = await fetch(`/api/dispatch/alarms/${encodeURIComponent(alarmId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (res.ok) {
        setDispatchAlarms((prev) => prev.filter((a) => a.id !== alarmId));
      }
    } catch {
      // ignore transient network error
    }
  };

  const handleAdoptDispatchIntoMonitor = (alarm: DispatchAlarm) => {
    const supervisorLabel = rpUser
      ? `${rpUser.rank ? `${rpUser.rank} ` : ''}${rpUser.rpName}`
      : alarm.dispatchedByName;
    void handleCreateIncident({
      incidentNumber: alarm.alarmNumber,
      keyword: alarm.keyword,
      location: alarm.location,
      supervisor: supervisorLabel,
      radioChannel: alarm.radioChannel || 'TMO Köln 1 / DMO 310',
    });
  };

  const handleTriggerTestPager = (preview: {
    keyword: string;
    location: string;
    details: string;
    radioChannel: string;
    priority: DispatchPriority;
    vehicleCallsigns: string[];
  }) => {
    unlockFmeAudioNow();
    const testAlarm: DispatchAlarm = {
      id: `test_${Date.now()}`,
      alarmNumber: 'TEST-FME',
      keyword: preview.keyword,
      location: preview.location,
      details: preview.details,
      radioChannel: preview.radioChannel,
      priority: preview.priority,
      status: 'active',
      dispatchedById: rpUser?.id || 'local',
      dispatchedByName: rpUser?.rpName || 'Leitstelle Köln',
      dispatchedByRank: rpUser?.rank || '',
      vehicles: preview.vehicleCallsigns.map((callsign, idx) => ({
        vehicleId: `test_v_${idx}`,
        callsign,
        vehicleType: 'Einsatzfahrzeug',
        station: 'Feuerwache 2',
      })),
      recipients: [],
      acks: [],
      createdAt: new Date().toISOString(),
      closedAt: '',
    };
    setActiveFmeAlert({ alarm: testAlarm, isTestMode: true });
  };

  const refreshWatchRoster = async (tokenOverride?: string, silent = false) => {
    const activeToken = tokenOverride || rpToken;
    if (!activeToken) return;
    if (!silent) setWatchRosterLoading(true);
    try {
      const res = await fetch('/api/watch-roster', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { roster?: WatchRosterState };
        if (data.roster) {
          setWatchRoster(data.roster);
        }
      }
    } catch {
      // ignore transient network error
    } finally {
      if (!silent) setWatchRosterLoading(false);
    }
  };

  const handleAssignWatchSlot = async (payload: {
    slotId: string;
    userId: string;
    name: string;
    rank: string;
    note: string;
  }): Promise<string | null> => {
    if (!rpToken) {
      setWatchRoster((prev) => {
        const nextAssignments = { ...prev.assignments };
        if (!payload.name.trim()) {
          delete nextAssignments[payload.slotId];
        } else {
          nextAssignments[payload.slotId] = {
            slotId: payload.slotId,
            userId: payload.userId,
            name: payload.name.trim(),
            rank: payload.rank.trim(),
            note: payload.note.trim(),
            updatedAt: new Date().toISOString(),
            updatedBy: 'Lokal',
          };
        }
        return { ...prev, assignments: nextAssignments, updatedAt: new Date().toISOString() };
      });
      return null;
    }
    try {
      const res = await fetch('/api/watch-roster/slot', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { roster?: WatchRosterState; error?: string };
      if (!res.ok) {
        return data.error || 'Position konnte nicht gespeichert werden.';
      }
      if (data.roster) {
        setWatchRoster(data.roster);
      }
      return null;
    } catch {
      return 'Netzwerkfehler beim Speichern der Wacheinteilung.';
    }
  };

  const handleUpdateWatchMeta = async (meta: {
    watchGroup?: string;
    shiftLabel?: string;
    groupMode?: 'staffel' | 'gruppe';
  }) => {
    setWatchRoster((prev) => ({
      ...prev,
      ...(meta.watchGroup ? { watchGroup: meta.watchGroup } : {}),
      ...(meta.shiftLabel ? { shiftLabel: meta.shiftLabel } : {}),
      ...(meta.groupMode ? { groupMode: meta.groupMode } : {}),
    }));
    if (!rpToken) return;
    try {
      const res = await fetch('/api/watch-roster/meta', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(meta),
      });
      if (res.ok) {
        const data = (await res.json()) as { roster?: WatchRosterState };
        if (data.roster) setWatchRoster(data.roster);
      }
    } catch {
      // ignore transient network error
    }
  };

  const handleClearWatchRoster = async () => {
    if (!rpToken) {
      setWatchRoster((prev) => ({
        ...prev,
        assignments: {},
        updatedAt: new Date().toISOString(),
      }));
      return;
    }
    try {
      const res = await fetch('/api/watch-roster', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { roster?: WatchRosterState };
        if (data.roster) setWatchRoster(data.roster);
      }
    } catch {
      // ignore transient network error
    }
  };

  const refreshTacticalMap = async (
    token: string,
    board: TacticalBoardId,
    silent = false
  ) => {
    // Prevent overwriting active local drag/edit within 900ms of our own save
    if (silent && Date.now() - tacticalLastLocalSaveRef.current[board] < 900) {
      return;
    }
    if (!silent) {
      setTacticalMapLoading((prev) => ({ ...prev, [board]: true }));
    }
    try {
      const res = await fetch(`/api/tactical-map/${board}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { map?: TacticalMapState };
      if (data.map) {
        if (board === 'fw') {
          setTacticalMapFw(data.map);
        } else {
          setTacticalMapRd(data.map);
        }
      }
    } catch {
      // ignore transient network error
    } finally {
      if (!silent) {
        setTacticalMapLoading((prev) => ({ ...prev, [board]: false }));
      }
    }
  };

  const persistTacticalMap = async (
    token: string,
    board: TacticalBoardId,
    nextMap: TacticalMapState
  ) => {
    tacticalLastLocalSaveRef.current[board] = Date.now();
    try {
      await fetch(`/api/tactical-map/${board}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ map: nextMap }),
      });
    } catch {
      // ignore transient network error
    }
  };

  const handleChangeTacticalMap = (
    board: TacticalBoardId,
    nextMap: TacticalMapState,
    immediate = false
  ) => {
    if (board === 'fw') {
      setTacticalMapFw(nextMap);
    } else {
      setTacticalMapRd(nextMap);
    }
    if (!rpToken) return;
    tacticalLastLocalSaveRef.current[board] = Date.now();
    const existingTimer = tacticalSaveTimersRef.current[board];
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      tacticalSaveTimersRef.current[board] = null;
    }
    if (immediate) {
      void persistTacticalMap(rpToken, board, nextMap);
    } else {
      tacticalSaveTimersRef.current[board] = window.setTimeout(() => {
        tacticalSaveTimersRef.current[board] = null;
        void persistTacticalMap(rpToken, board, nextMap);
      }, 350);
    }
  };

  const handleClearTacticalMap = async (board: TacticalBoardId) => {
    const cleared = createEmptyTacticalMap(board);
    if (board === 'fw') {
      setTacticalMapFw(cleared);
    } else {
      setTacticalMapRd(cleared);
    }
    if (!rpToken) return;
    tacticalLastLocalSaveRef.current[board] = Date.now();
    try {
      const res = await fetch(`/api/tactical-map/${board}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { map?: TacticalMapState };
        if (data.map) {
          if (board === 'fw') setTacticalMapFw(data.map);
          else setTacticalMapRd(data.map);
        }
      }
    } catch {
      // ignore transient network error
    }
  };

  const refreshRdRoster = async (token: string, silent = false) => {
    if (!silent) setRdRosterLoading(true);
    try {
      const res = await fetch('/api/ukk-roster', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { roster?: RdRosterState };
      if (data.roster) setRdRoster(data.roster);
    } catch {
      // ignore transient error
    } finally {
      if (!silent) setRdRosterLoading(false);
    }
  };

  const handleAssignRdSlot = async (payload: {
    slotId: string;
    userId: string;
    name: string;
    rank: string;
    note: string;
  }): Promise<string | null> => {
    if (!rpToken) return 'Bitte zuerst anmelden.';
    try {
      const res = await fetch('/api/ukk-roster/slot', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { roster?: RdRosterState; error?: string };
      if (!res.ok) return data.error || 'Position konnte nicht gespeichert werden.';
      if (data.roster) setRdRoster(data.roster);
      return null;
    } catch {
      return 'Netzwerkfehler beim Speichern der RD-Position.';
    }
  };

  const handleUpdateRdRosterMeta = async (meta: { shiftName?: string; shiftLabel?: string }) => {
    if (!rpToken) return;
    try {
      const res = await fetch('/api/ukk-roster/meta', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(meta),
      });
      const data = (await res.json()) as { roster?: RdRosterState };
      if (res.ok && data.roster) setRdRoster(data.roster);
    } catch {
      // ignore
    }
  };

  const handleClearRdRoster = async () => {
    if (!rpToken) return;
    try {
      const res = await fetch('/api/ukk-roster', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { roster?: RdRosterState };
      if (res.ok && data.roster) setRdRoster(data.roster);
    } catch {
      // ignore
    }
  };

  const refreshBfRdRoster = async (token: string, silent = false) => {
    if (!silent) setBfRdRosterLoading(true);
    try {
      const res = await fetch('/api/bf-rd-roster', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as { roster?: RdRosterState };
      if (data.roster) setBfRdRoster(data.roster);
    } catch {
      // ignore transient error
    } finally {
      if (!silent) setBfRdRosterLoading(false);
    }
  };

  const handleAssignBfRdSlot = async (payload: {
    slotId: string;
    userId: string;
    name: string;
    rank: string;
    note: string;
  }): Promise<string | null> => {
    if (!rpToken) return 'Bitte zuerst anmelden.';
    try {
      const res = await fetch('/api/bf-rd-roster/slot', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { roster?: RdRosterState; error?: string };
      if (!res.ok) return data.error || 'Position konnte nicht gespeichert werden.';
      if (data.roster) setBfRdRoster(data.roster);
      return null;
    } catch {
      return 'Netzwerkfehler beim Speichern der RD-Position.';
    }
  };

  const handleUpdateBfRdRosterMeta = async (meta: { shiftName?: string; shiftLabel?: string }) => {
    if (!rpToken) return;
    try {
      const res = await fetch('/api/bf-rd-roster/meta', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(meta),
      });
      const data = (await res.json()) as { roster?: RdRosterState };
      if (res.ok && data.roster) setBfRdRoster(data.roster);
    } catch {
      // ignore
    }
  };

  const handleClearBfRdRoster = async () => {
    if (!rpToken) return;
    try {
      const res = await fetch('/api/bf-rd-roster', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { roster?: RdRosterState };
      if (res.ok && data.roster) setBfRdRoster(data.roster);
    } catch {
      // ignore
    }
  };

  const refreshUkkDocuments = async (token: string, silent = false) => {
    if (!silent) setUkkDocumentsLoading(true);
    try {
      const res = await fetch('/api/ukk-documents', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { documents?: UkkDocumentRecord[] };
      if (Array.isArray(data.documents)) setUkkDocuments(data.documents);
    } catch {
      // ignore transient error
    } finally {
      if (!silent) setUkkDocumentsLoading(false);
    }
  };

  const handleCreateUkkDocument = async (payload: {
    title: string;
    category: string;
    summary: string;
    content: string;
    externalUrl: string;
    fileName: string;
    fileMime: string;
    fileDataBase64: string;
  }): Promise<string | null> => {
    if (!rpToken) return 'Bitte zuerst anmelden.';
    try {
      const res = await fetch('/api/ukk-documents', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { documents?: UkkDocumentRecord[]; error?: string };
      if (!res.ok) return data.error || 'Dokument konnte nicht gespeichert werden.';
      if (Array.isArray(data.documents)) setUkkDocuments(data.documents);
      return null;
    } catch {
      return 'Netzwerkfehler beim Speichern des Dokuments.';
    }
  };

  const handleDeleteUkkDocument = async (id: string): Promise<string | null> => {
    if (!rpToken) return 'Bitte zuerst anmelden.';
    try {
      const res = await fetch(`/api/ukk-documents/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { documents?: UkkDocumentRecord[]; error?: string };
      if (!res.ok) return data.error || 'Dokument konnte nicht gelöscht werden.';
      if (Array.isArray(data.documents)) setUkkDocuments(data.documents);
      return null;
    } catch {
      return 'Netzwerkfehler beim Löschen des Dokuments.';
    }
  };

  const refreshOrganigramm = async (token: string, silent = false) => {
    if (!silent) setOrganigrammLoading(true);
    try {
      const res = await fetch('/api/organigramm', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { organigramm?: OrganigrammState };
      if (data.organigramm) setOrganigramm(data.organigramm);
    } catch {
      // keep current state
    } finally {
      if (!silent) setOrganigrammLoading(false);
    }
  };

  const handleUpdateOrganigrammSlot = async (
    slotId: string,
    payload: {
      roleTitle: string;
      name: string;
      vacant: boolean;
      contact: OrgContactInfo;
      syncSameName: boolean;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!rpToken) return { ok: false, error: 'Nicht angemeldet.' };
    try {
      const res = await fetch(`/api/organigramm/slot/${encodeURIComponent(slotId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { organigramm?: OrganigrammState; error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Änderungen konnten nicht gespeichert werden.' };
      }
      if (data.organigramm) setOrganigramm(data.organigramm);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Netzwerkfehler beim Speichern.' };
    }
  };

  const handleSaveOrganigramm = async (
    next: OrganigrammState
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!rpToken) return { ok: false, error: 'Nicht angemeldet.' };
    try {
      const res = await fetch('/api/organigramm', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(next),
      });
      const data = (await res.json()) as { organigramm?: OrganigrammState; error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Organigramm konnte nicht gespeichert werden.' };
      }
      if (data.organigramm) setOrganigramm(data.organigramm);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Netzwerkfehler beim Speichern.' };
    }
  };

  const handleResetOrganigramm = async (): Promise<{ ok: boolean; error?: string }> => {
    if (!rpToken) return { ok: false, error: 'Nicht angemeldet.' };
    try {
      const res = await fetch('/api/organigramm/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { organigramm?: OrganigrammState; error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Zurücksetzen fehlgeschlagen.' };
      }
      if (data.organigramm) setOrganigramm(data.organigramm);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Netzwerkfehler beim Zurücksetzen.' };
    }
  };

  const refreshUkkOrganigramm = async (token: string, silent = false) => {
    if (!silent) setUkkOrganigrammLoading(true);
    try {
      const res = await fetch('/api/ukk-organigramm', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { organigramm?: UkkOrganigrammState };
      if (data.organigramm) setUkkOrganigramm(data.organigramm);
    } catch {
      // keep current state
    } finally {
      if (!silent) setUkkOrganigrammLoading(false);
    }
  };

  const handleUpdateUkkOrganigrammSlot = async (
    slotId: string,
    payload: {
      code: string;
      roleTitle: string;
      name: string;
      vacant: boolean;
      contact: OrgContactInfo;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!rpToken) return { ok: false, error: 'Nicht angemeldet.' };
    try {
      const res = await fetch(`/api/ukk-organigramm/slot/${encodeURIComponent(slotId)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { organigramm?: UkkOrganigrammState; error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Änderungen konnten nicht gespeichert werden.' };
      }
      if (data.organigramm) setUkkOrganigramm(data.organigramm);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Netzwerkfehler beim Speichern.' };
    }
  };

  const handleSaveUkkOrganigramm = async (
    next: UkkOrganigrammState
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!rpToken) return { ok: false, error: 'Nicht angemeldet.' };
    try {
      const res = await fetch('/api/ukk-organigramm', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(next),
      });
      const data = (await res.json()) as { organigramm?: UkkOrganigrammState; error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'UKK Organigramm konnte nicht gespeichert werden.' };
      }
      if (data.organigramm) setUkkOrganigramm(data.organigramm);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Netzwerkfehler beim Speichern.' };
    }
  };

  const handleResetUkkOrganigramm = async (): Promise<{ ok: boolean; error?: string }> => {
    if (!rpToken) return { ok: false, error: 'Nicht angemeldet.' };
    try {
      const res = await fetch('/api/ukk-organigramm/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { organigramm?: UkkOrganigrammState; error?: string };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Zurücksetzen fehlgeschlagen.' };
      }
      if (data.organigramm) setUkkOrganigramm(data.organigramm);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Netzwerkfehler beim Zurücksetzen.' };
    }
  };

  const buildIncidentSig = (inc: Incident, sqs: Squad[], lgs: IncidentLog[]) =>
    `${inc.id}::${JSON.stringify({ incident: inc, squads: sqs, logs: lgs })}`;

  const applySharedAsuState = (shared: SharedAsuState, force = false) => {
    const incomingVersion = typeof shared.version === 'number' ? shared.version : 0;
    if (!force && incomingVersion > 0 && incomingVersion < sharedAsuVersionRef.current) {
      return;
    }
    if (incomingVersion > 0) {
      sharedAsuVersionRef.current = force
        ? incomingVersion
        : Math.max(sharedAsuVersionRef.current, incomingVersion);
    }

    const serverOpen = Array.isArray(shared.openIncidents) ? shared.openIncidents : [];
    const serverArchive = Array.isArray(shared.archive) ? shared.archive : [];
    setOpenIncidents(serverOpen);
    setArchive(serverArchive);

    const curId = selectedIncidentIdRef.current;
    const matched = curId ? serverOpen.find((item) => item.incident.id === curId) : undefined;
    const target = matched || serverOpen[0] || null;

    if (target) {
      const incomingSig = buildIncidentSig(target.incident, target.squads, target.logs);
      if (incomingSig !== lastSyncedIncidentSigRef.current || curId !== target.incident.id) {
        lastSyncedIncidentSigRef.current = incomingSig;
        selectedIncidentIdRef.current = target.incident.id;
        setIncident(target.incident);
        setSquads(target.squads);
        setLogs(target.logs);
      }
    } else {
      lastSyncedIncidentSigRef.current = '';
      selectedIncidentIdRef.current = null;
      setIncident((prev) => (prev === null ? prev : null));
      setSquads((prev) => (prev.length === 0 ? prev : []));
      setLogs((prev) => (prev.length === 0 ? prev : []));
    }
  };

  const refreshSharedAsuState = async (token: string, silent = false, force = false) => {
    if (
      silent &&
      !force &&
      (asuInFlightPushCountRef.current > 0 || Date.now() - asuLastLocalEditMsRef.current < 1200)
    ) {
      return;
    }
    if (!silent) setSyncLoading(true);
    try {
      const res = await fetch('/api/asu/shared', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { state?: SharedAsuState };
      if (data.state) {
        if (
          !force &&
          (asuInFlightPushCountRef.current > 0 ||
            Date.now() - asuLastLocalEditMsRef.current < 1200)
        ) {
          return;
        }
        applySharedAsuState(data.state, force);
        rpHydratedRef.current = true;
      }
    } catch {
      // keep existing state on transient error
    } finally {
      if (!silent) setSyncLoading(false);
    }
  };

  const pushSharedIncident = async (
    token: string,
    inc: Incident,
    sqs: Squad[],
    lgs: IncidentLog[]
  ) => {
    if (archivingIncidentIdRef.current === inc.id) return;
    const sig = buildIncidentSig(inc, sqs, lgs);
    selectedIncidentIdRef.current = inc.id;
    asuLastLocalEditMsRef.current = Date.now();
    asuInFlightPushCountRef.current += 1;
    if (asuRetryTimerRef.current !== null) {
      window.clearTimeout(asuRetryTimerRef.current);
      asuRetryTimerRef.current = null;
    }
    try {
      const res = await fetch('/api/asu/shared/incident', {
        method: 'PUT',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ incident: inc, squads: sqs, logs: lgs }),
      });
      if (!res.ok) {
        lastSyncedIncidentSigRef.current = '';
        asuRetryTimerRef.current = window.setTimeout(() => {
          const latestToken = rpTokenRef.current || token;
          if (latestToken && selectedIncidentIdRef.current === inc.id && archivingIncidentIdRef.current !== inc.id) {
            void pushSharedIncident(latestToken, inc, sqs, lgs);
          }
        }, 2000);
        return;
      }
      const data = (await res.json()) as { state?: SharedAsuState; alreadyArchived?: boolean };
      if (data.state) {
        if (typeof data.state.version === 'number' && data.state.version > 0) {
          sharedAsuVersionRef.current = Math.max(sharedAsuVersionRef.current, data.state.version);
        }
        if (data.alreadyArchived) {
          applySharedAsuState(data.state, true);
        } else if (archivingIncidentIdRef.current !== inc.id) {
          lastSyncedIncidentSigRef.current = sig;
          setOpenIncidents(data.state.openIncidents);
          setArchive(data.state.archive);
        }
      } else {
        lastSyncedIncidentSigRef.current = sig;
      }
    } catch {
      lastSyncedIncidentSigRef.current = '';
      asuRetryTimerRef.current = window.setTimeout(() => {
        const latestToken = rpTokenRef.current || token;
        if (latestToken && selectedIncidentIdRef.current === inc.id && archivingIncidentIdRef.current !== inc.id) {
          void pushSharedIncident(latestToken, inc, sqs, lgs);
        }
      }, 2000);
    } finally {
      asuInFlightPushCountRef.current = Math.max(0, asuInFlightPushCountRef.current - 1);
    }
  };

  const handleSelectOpenIncident = (incidentId: string) => {
    const target = openIncidents.find((item) => item.incident.id === incidentId);
    if (!target) return;
    lastSyncedIncidentSigRef.current = buildIncidentSig(
      target.incident,
      target.squads,
      target.logs
    );
    selectedIncidentIdRef.current = target.incident.id;
    setIncident(target.incident);
    setSquads(target.squads);
    setLogs(target.logs);
    setMonitorViewMode('board');
    selectTab('monitor');
  };

  const refreshSg1Ticker = async (token: string) => {
    try {
      const res = await fetch('/api/sg1-ticker', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status === 403 || res.status === 401) {
          setSg1Ticker({ items: [], updatedAt: '' });
        }
        return;
      }
      const data = (await res.json()) as { ticker?: Sg1TickerState };
      if (data.ticker && Array.isArray(data.ticker.items)) {
        setSg1Ticker(data.ticker);
      }
    } catch {
      // keep existing ticker on transient network error
    }
  };

  const refreshApplicantExamSummary = async (token: string) => {
    try {
      const res = await fetch('/api/applicant-exam/summary', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        if (res.status === 403 || res.status === 401) {
          setApplicantExamSummary({ pendingCount: 0, totalSubmittedCount: 0, temporaryAccountsCount: 0 });
        }
        return;
      }
      const data = (await res.json()) as {
        pendingCount?: number;
        totalSubmittedCount?: number;
        temporaryAccountsCount?: number;
      };
      setApplicantExamSummary({
        pendingCount: typeof data.pendingCount === 'number' ? data.pendingCount : 0,
        totalSubmittedCount: typeof data.totalSubmittedCount === 'number' ? data.totalSubmittedCount : 0,
        temporaryAccountsCount:
          typeof data.temporaryAccountsCount === 'number' ? data.temporaryAccountsCount : 0,
      });
    } catch {
      // keep existing counts on transient error
    }
  };

  const handleRealtimeEvent = (
    eventType:
      | 'users:updated'
      | 'vehicles:updated'
      | 'firefighters:updated'
      | 'dispatch:updated'
      | 'watch_roster:updated'
      | 'tactical_map:fw:updated'
      | 'tactical_map:rd:updated'
      | 'ukk_roster:updated'
      | 'bf_rd_roster:updated'
      | 'ukk_documents:updated'
      | 'organigramm:updated'
      | 'ukk_organigramm:updated'
      | 'duty_schedule:updated'
      | 'asu_state:updated'
      | 'sg1_files:updated'
      | 'sg1_lists:updated'
      | 'sg1_ticker:updated'
      | 'training_ticker:updated'
      | 'sg_todos:updated'
      | 'raffle:updated'
      | 'live_tv:updated'
      | 'colleague_streams:updated'
      | 'exams:updated'
      | 'exam_archive:updated'
  ) => {
    if (!rpToken || rpUserRef.current?.isTemporary) return;
    if (eventType === 'users:updated') {
      void refreshCurrentRpUser(rpToken);
      void refreshClockedInUsers(rpToken);
      void refreshRegisteredUsers(rpToken);
      void refreshWeeklyDuty(rpToken, true);
      if (hasApplicantReviewAccess(rpUserRef.current?.role, rpUserRef.current?.sgMemberships)) {
        void refreshApplicantExamSummary(rpToken);
      }
      setAdminRefreshSignal((n) => n + 1);
    } else if (eventType === 'vehicles:updated') {
      void refreshVehicles(rpToken, true);
    } else if (eventType === 'firefighters:updated') {
      void refreshFirefighters(rpToken);
      void refreshCurrentRpUser(rpToken);
      setAdminRefreshSignal((n) => n + 1);
    } else if (eventType === 'dispatch:updated') {
      void refreshDispatchAlarms(rpToken, true);
    } else if (eventType === 'watch_roster:updated') {
      void refreshWatchRoster(rpToken, true);
    } else if (eventType === 'tactical_map:fw:updated') {
      void refreshTacticalMap(rpToken, 'fw', true);
    } else if (eventType === 'tactical_map:rd:updated') {
      void refreshTacticalMap(rpToken, 'rd', true);
    } else if (eventType === 'ukk_roster:updated') {
      void refreshRdRoster(rpToken, true);
    } else if (eventType === 'bf_rd_roster:updated') {
      void refreshBfRdRoster(rpToken, true);
    } else if (eventType === 'ukk_documents:updated') {
      void refreshUkkDocuments(rpToken, true);
    } else if (eventType === 'organigramm:updated') {
      void refreshOrganigramm(rpToken, true);
      void refreshCurrentRpUser(rpToken);
      void refreshRegisteredUsers(rpToken);
    } else if (eventType === 'ukk_organigramm:updated') {
      void refreshUkkOrganigramm(rpToken, true);
    } else if (eventType === 'duty_schedule:updated') {
      setDutyScheduleRefreshSignal((n) => n + 1);
    } else if (eventType === 'asu_state:updated') {
      void refreshSharedAsuState(rpToken, true);
    } else if (eventType === 'sg1_files:updated') {
      setSg1FilesRefreshSignal((n) => n + 1);
    } else if (eventType === 'sg1_lists:updated') {
      setSg1ListsRefreshSignal((n) => n + 1);
    } else if (eventType === 'sg1_ticker:updated') {
      if (hasSg1Access(rpUserRef.current?.role, rpUserRef.current?.sgMemberships)) {
        void refreshSg1Ticker(rpToken);
      }
    } else if (eventType === 'training_ticker:updated') {
      setTrainingTickerRefreshSignal((n) => n + 1);
    } else if (eventType === 'sg_todos:updated') {
      setSgTodosRefreshSignal((n) => n + 1);
    } else if (eventType === 'raffle:updated') {
      setRaffleRefreshSignal((n) => n + 1);
    } else if (eventType === 'live_tv:updated') {
      setLiveTvRefreshSignal((n) => n + 1);
    } else if (eventType === 'colleague_streams:updated') {
      setColleagueStreamsRefreshSignal((n) => n + 1);
    } else if (eventType === 'exams:updated') {
      setExamsRefreshSignal((n) => n + 1);
      setExamArchiveRefreshSignal((n) => n + 1);
      if (hasApplicantReviewAccess(rpUserRef.current?.role, rpUserRef.current?.sgMemberships)) {
        void refreshApplicantExamSummary(rpToken);
      }
    } else if (eventType === 'exam_archive:updated') {
      setExamArchiveRefreshSignal((n) => n + 1);
    }
  };

  const rpSgKey = (rpUser?.sgMemberships || []).join(',');

  // Zähler für aktive Kollegen-Streams in der roten Taskleisten-Schaltfläche live aktuell halten
  useEffect(() => {
    if (!rpToken) {
      setColleagueStreamsCount(0);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/colleague-streams', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { streams?: unknown[] };
        if (!cancelled && Array.isArray(data.streams)) {
          setColleagueStreamsCount(data.streams.length);
        }
      } catch {
        // ignore transient errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rpToken, colleagueStreamsRefreshSignal]);

  useEffect(() => {
    if (!rpToken || rpUser?.isTemporary || !hasSg1Access(rpUser?.role, rpUser?.sgMemberships)) {
      setSg1Ticker({ items: [], updatedAt: '' });
      return;
    }
    void refreshSg1Ticker(rpToken);
    const id = window.setInterval(() => {
      void refreshSg1Ticker(rpToken);
    }, 15000);
    return () => window.clearInterval(id);
  }, [rpToken, rpUser?.role, rpSgKey, rpUser?.isTemporary]);

  useEffect(() => {
    if (
      !rpToken ||
      rpUser?.isTemporary ||
      !hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships)
    ) {
      setApplicantExamSummary({ pendingCount: 0, totalSubmittedCount: 0, temporaryAccountsCount: 0 });
      return;
    }
    void refreshApplicantExamSummary(rpToken);
    const id = window.setInterval(() => {
      void refreshApplicantExamSummary(rpToken);
    }, 15000);
    return () => window.clearInterval(id);
  }, [rpToken, rpUser?.role, rpSgKey, rpUser?.isTemporary]);

  const handleIncomingOwnerBroadcast = (broadcast: OwnerBroadcastMessage | null) => {
    if (!broadcast) {
      setActiveOwnerBroadcast(null);
      return;
    }
    const expiresMs = Date.parse(broadcast.expiresAt);
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      setActiveOwnerBroadcast(null);
      return;
    }
    setActiveOwnerBroadcast(broadcast);
    if (lastOwnerBroadcastIdRef.current !== broadcast.id) {
      lastOwnerBroadcastIdRef.current = broadcast.id;
      setDismissedOwnerBroadcastId((prev) => (prev === broadcast.id ? prev : null));
      if (soundEnabled && broadcast.authorId !== rpUserRef.current?.id) {
        playChatNotificationTone();
      }
    }
  };

  const refreshOwnerBroadcast = async (token: string) => {
    try {
      const res = await fetch('/api/owner-broadcast', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { broadcast?: OwnerBroadcastMessage | null };
      handleIncomingOwnerBroadcast(data.broadcast || null);
    } catch {
      // ignore transient network errors
    }
  };

  useEffect(() => {
    if (!activeOwnerBroadcast) return;
    const remainingMs = Date.parse(activeOwnerBroadcast.expiresAt) - Date.now();
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
      setActiveOwnerBroadcast(null);
      return;
    }
    const timerId = window.setTimeout(() => {
      setActiveOwnerBroadcast((cur) =>
        cur && cur.id === activeOwnerBroadcast.id ? null : cur
      );
    }, remainingMs + 50);
    return () => window.clearTimeout(timerId);
  }, [activeOwnerBroadcast]);

  const refreshTrainingRooms = async (token: string) => {
    try {
      const res = await fetch('/api/training-rooms', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { rooms?: TrainingRoomSummary[] };
      if (Array.isArray(data.rooms)) {
        setTrainingRoomSummaries(data.rooms);
      }
    } catch {
      // ignore transient network errors
    }
  };

  const lastForegroundSyncRef = useRef<number>(0);
  const triggerSilentLiveSync = (token: string, force = false) => {
    const now = Date.now();
    if (!force && now - lastForegroundSyncRef.current < 2500) return;
    lastForegroundSyncRef.current = now;
    void refreshCurrentRpUser(token);
    if (rpUserRef.current?.isTemporary) return;
    void refreshOwnerBroadcast(token);
    void refreshTrainingRooms(token);
    void refreshClockedInUsers(token);
    void refreshRegisteredUsers(token);
    void refreshVehicles(token, true);
    void refreshFirefighters(token);
    void refreshWeeklyDuty(token, true);
    void refreshWatchRoster(token, true);
    void refreshRdRoster(token, true);
    void refreshBfRdRoster(token, true);
    void refreshOrganigramm(token, true);
    void refreshUkkOrganigramm(token, true);
    void refreshUkkDocuments(token, true);
    void refreshSharedAsuState(token, true);
    setSgTodosRefreshSignal((n) => n + 1);
    setExamsRefreshSignal((n) => n + 1);
    if (hasSg1Access(rpUserRef.current?.role, rpUserRef.current?.sgMemberships)) {
      void refreshSg1Ticker(token);
      setSg1ListsRefreshSignal((n) => n + 1);
    }
    if (hasApplicantReviewAccess(rpUserRef.current?.role, rpUserRef.current?.sgMemberships)) {
      void refreshApplicantExamSummary(token);
      setTrainingTickerRefreshSignal((n) => n + 1);
    }
  };

  useEffect(() => {
    if (!rpToken) {
      setActiveOwnerBroadcast(null);
      setTrainingRoomSummaries([]);
      return;
    }
    if (rpUser?.isTemporary) {
      setActiveOwnerBroadcast(null);
      void refreshCurrentRpUser(rpToken);
      void refreshTrainingRooms(rpToken);
      const tempPollId = window.setInterval(() => {
        void refreshCurrentRpUser(rpToken);
        void refreshTrainingRooms(rpToken);
      }, 10000);
      return () => window.clearInterval(tempPollId);
    }
    void refreshCurrentRpUser(rpToken);
    void refreshOwnerBroadcast(rpToken);
    void refreshTrainingRooms(rpToken);
    void refreshClockedInUsers(rpToken);
    void refreshRegisteredUsers(rpToken);
    void refreshVehicles(rpToken, false);
    void refreshFirefighters(rpToken);
    void refreshWeeklyDuty(rpToken, false);
    void refreshDispatchAlarms(rpToken, false);
    void refreshWatchRoster(rpToken, false);
    void refreshTacticalMap(rpToken, 'fw', false);
    void refreshTacticalMap(rpToken, 'rd', false);
    void refreshRdRoster(rpToken, false);
    void refreshBfRdRoster(rpToken, false);
    void refreshUkkDocuments(rpToken, false);
    void refreshOrganigramm(rpToken, false);
    void refreshUkkOrganigramm(rpToken, false);
    void refreshSharedAsuState(rpToken, false);
    const id = window.setInterval(() => {
      void refreshCurrentRpUser(rpToken);
      void refreshClockedInUsers(rpToken);
      void refreshRegisteredUsers(rpToken);
      void refreshVehicles(rpToken, true);
      void refreshFirefighters(rpToken);
      void refreshWeeklyDuty(rpToken, true);
      void refreshWatchRoster(rpToken, true);
      void refreshRdRoster(rpToken, true);
      void refreshBfRdRoster(rpToken, true);
      void refreshOrganigramm(rpToken, true);
      void refreshUkkOrganigramm(rpToken, true);
      void refreshUkkDocuments(rpToken, true);
      void refreshSharedAsuState(rpToken, true);
    }, 15000);
    // Schneller 3-Sekunden-Backup-Abruf für FME-Alarme, falls WebSocket kurz unterbrochen ist
    const dispatchPollId = window.setInterval(() => {
      void refreshDispatchAlarms(rpToken, true);
    }, 3000);
    // Schneller 5-Sekunden-Backup-Abruf für offene ASÜ-Einsätze & Inhaber-Rundnachrichten
    const asuPollId = window.setInterval(() => {
      void refreshSharedAsuState(rpToken, true);
      void refreshOwnerBroadcast(rpToken);
    }, 5000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        triggerSilentLiveSync(rpToken);
      }
    };
    const handleOnline = () => {
      triggerSilentLiveSync(rpToken, true);
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleOnline);
    return () => {
      window.clearInterval(id);
      window.clearInterval(dispatchPollId);
      window.clearInterval(asuPollId);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleOnline);
    };
  }, [rpToken, rpUser?.isTemporary]);

  // Automatische Hintergrund-Aktualisierung für Browser & installierte Download-App (PWA)
  const bootedAppVersionRef = useRef<string | null>(null);
  const pendingAppReloadRef = useRef<boolean>(false);
  const activeTabRef = useRef<ActiveTab>(activeTab);
  const ukkTabRef = useRef<UkkTab>(ukkTab);
  const activePortalRef = useRef<'bf' | 'ukk'>(activePortal);
  const isTemporaryUserRef = useRef(Boolean(rpUser?.isTemporary));
  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);
  useEffect(() => {
    ukkTabRef.current = ukkTab;
  }, [ukkTab]);
  useEffect(() => {
    activePortalRef.current = activePortal;
  }, [activePortal]);
  useEffect(() => {
    isTemporaryUserRef.current = Boolean(rpUser?.isTemporary);
  }, [rpUser?.isTemporary]);

  useEffect(() => {
    let disposed = false;
    let retryTimer: number | null = null;

    const isSafeToAutoReload = (): boolean => {
      const el = document.activeElement as HTMLElement | null;
      if (el) {
        const tag = el.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) {
          return false;
        }
      }
      if (activeTabRef.current === 'pruefungen') return false;
      // Laufende Präsentationen & Gesprächsrunden in Räumen niemals unterbrechen
      const win = window as Window & { __bfActiveTrainingRoomCount?: number };
      if ((win.__bfActiveTrainingRoomCount || 0) > 0) return false;
      if (isTemporaryUserRef.current) return false;
      if (activePortalRef.current === 'ukk' && TAB_TO_ROOM_ID[ukkTabRef.current]) return false;
      if (activePortalRef.current === 'bf' && TAB_TO_ROOM_ID[activeTabRef.current]) return false;
      return true;
    };

    const scheduleAutoReload = () => {
      if (disposed || pendingAppReloadRef.current) return;
      pendingAppReloadRef.current = true;
      const tryReload = () => {
        if (disposed) return;
        if (!isSafeToAutoReload()) {
          retryTimer = window.setTimeout(tryReload, 5000);
          return;
        }
        if ('serviceWorker' in navigator) {
          void navigator.serviceWorker
            .getRegistrations()
            .then((regs) => Promise.all(regs.map((r) => r.update().catch(() => {}))))
            .catch(() => {})
            .finally(() => {
              window.location.reload();
            });
          return;
        }
        window.location.reload();
      };
      retryTimer = window.setTimeout(tryReload, 800);
    };

    const checkAppVersion = async () => {
      try {
        const res = await fetch('/api/app-version', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string };
        const serverVer = typeof data.version === 'string' ? data.version.trim() : '';
        if (!serverVer) return;
        if (bootedAppVersionRef.current === null) {
          bootedAppVersionRef.current = serverVer;
        } else if (bootedAppVersionRef.current !== serverVer) {
          scheduleAutoReload();
        }
      } catch {
        // ignore transient offline errors
      }
    };

    void checkAppVersion();
    const versionPollId = window.setInterval(() => {
      void checkAppVersion();
    }, 45 * 1000);

    const onForeground = () => {
      if (document.visibilityState === 'visible') {
        void checkAppVersion();
      }
    };
    document.addEventListener('visibilitychange', onForeground);
    window.addEventListener('focus', onForeground);
    window.addEventListener('online', onForeground);

    // In der installierten Download-App (PWA) regelmäßig im Hintergrund frisch nachladen (nur im Leerlauf, ohne Ausloggen)
    const isStandaloneApp =
      (typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches) ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    const pwaPeriodicReloadId = isStandaloneApp
      ? window.setInterval(() => {
          if (isSafeToAutoReload()) {
            window.location.reload();
          }
        }, 20 * 60 * 1000)
      : null;

    return () => {
      disposed = true;
      window.clearInterval(versionPollId);
      if (pwaPeriodicReloadId !== null) window.clearInterval(pwaPeriodicReloadId);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      document.removeEventListener('visibilitychange', onForeground);
      window.removeEventListener('focus', onForeground);
      window.removeEventListener('online', onForeground);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (pendingOneTimeFirebaseSignOut && nextUser) {
        pendingOneTimeFirebaseSignOut = false;
        try {
          if (auth) await signOut(auth);
        } catch {
          // ignore sign-out error
        }
        setUser(null);
        setAuthReady(true);
        return;
      }
      pendingOneTimeFirebaseSignOut = false;
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        setSyncLoading(true);
        try {
          // Bridge Google/Firebase login into the shared server session so live ASÜ incidents & WebSocket sync work for all colleagues
          let activeSharedToken = rpTokenRef.current;
          if (!activeSharedToken) {
            try {
              const idToken = await nextUser.getIdToken();
              const meRes = await fetch('/api/auth/me', {
                cache: 'no-store',
                headers: { Authorization: `Bearer ${idToken}` },
              });
              if (meRes.ok) {
                const meData = (await meRes.json()) as { user?: RpUser };
                if (meData.user) {
                  activeSharedToken = idToken;
                  rpTokenSourceRef.current = 'firebase';
                  setRpToken(idToken);
                  setRpUser(meData.user);
                }
              }
            } catch {
              // fallback to Firestore below
            }
          }

          if (activeSharedToken) {
            await refreshSharedAsuState(activeSharedToken, false, true);
            // Seamlessly publish any private Firestore active incident into the shared ASÜ board so colleagues see it too
            try {
              const cloudIncidents = await fetchCloudIncidents(nextUser.uid);
              if (cloudIncidents.active) {
                const act = cloudIncidents.active;
                await pushSharedIncident(activeSharedToken, act.incident, act.squads, act.logs);
              }
            } catch {
              // ignore optional Firestore migration error
            }
          } else {
            const [cloudRoster, cloudIncidents] = await Promise.all([
              fetchCloudFirefighters(nextUser.uid),
              fetchCloudIncidents(nextUser.uid),
            ]);

            setFirefighters(cloudRoster);

            if (cloudIncidents.active) {
              setIncident(cloudIncidents.active.incident);
              setSquads(cloudIncidents.active.squads);
              setLogs(cloudIncidents.active.logs);
            }
            setArchive(cloudIncidents.archived);
          }
        } catch (err) {
          console.error('Cloud hydration error:', err);
          setAuthError('Cloud-Synchronisation konnte nicht vollständig geladen werden (Lokalmodus aktiv).');
        } finally {
          setSyncLoading(false);
        }
      }
    });
    return unsub;
  }, []);

  // Keep Firebase-backed server Bearer token fresh before 60-minute expiry
  useEffect(() => {
    if (!user || !user.emailVerified || rpTokenSourceRef.current !== 'firebase') return;
    const refreshTimer = window.setInterval(() => {
      if (rpTokenSourceRef.current !== 'firebase') return;
      void user
        .getIdToken(true)
        .then((freshToken) => {
          if (rpTokenSourceRef.current === 'firebase') {
            setRpToken(freshToken);
          }
        })
        .catch(() => {});
    }, 45 * 60 * 1000);
    return () => window.clearInterval(refreshTimer);
  }, [user]);

  useEffect(() => {
    if (!isAuthenticated || isCloudMode || rpUser) return;
    saveLocalFirefighters(firefighters);
  }, [firefighters, isAuthenticated, isCloudMode, rpUser]);

  useEffect(() => {
    if (!isAuthenticated || isCloudMode || rpUser) return;
    saveLocalActiveState(incident, squads, logs);
  }, [incident, squads, logs, isAuthenticated, isCloudMode, rpUser]);

  useEffect(() => {
    if (!isAuthenticated || isCloudMode || rpUser) return;
    saveLocalArchive(archive);
  }, [archive, isAuthenticated, isCloudMode, rpUser]);

  // Fast live sync of the active open Atemschutzeinsatz to shared multi-user server state
  useEffect(() => {
    if (!rpToken || !rpUser || rpUser.isTemporary || !rpHydratedRef.current || !incident) return;
    if (archivingIncidentIdRef.current === incident.id) return;
    const sig = buildIncidentSig(incident, squads, logs);
    if (sig === lastSyncedIncidentSigRef.current) return;

    asuLastLocalEditMsRef.current = Date.now();
    const handle = window.setTimeout(() => {
      if (archivingIncidentIdRef.current === incident.id) return;
      void pushSharedIncident(rpToken, incident, squads, logs);
    }, 220);
    return () => window.clearTimeout(handle);
  }, [rpToken, rpUser, incident, squads, logs]);

  useEffect(() => {
    if (!isAuthenticated || !soundEnabled) return;
    for (const sq of squads) {
      if (sq.status === 'ready' || sq.status === 'finished') continue;
      const tel = computeSquadTelemetry(sq, nowMs);
      const checkKey = `${sq.id}_${sq.lastCheckTimeMs}`;
      if (tel.isCheckDue && !alertedCheckIdsRef.current.has(checkKey)) {
        alertedCheckIdsRef.current.add(checkKey);
        playCheckDueBeep();
      }
      if (
        (tel.isMissionTimeExpired || tel.remainingMinutesToWarning <= 0) &&
        !alertedTimeExpiredIdsRef.current.has(sq.id)
      ) {
        alertedTimeExpiredIdsRef.current.add(sq.id);
        playDragerTimeExpiredAlarm();
      }
      if (tel.lowestEstimatedBar <= 10 && !alertedPressureExpiredIdsRef.current.has(sq.id)) {
        alertedPressureExpiredIdsRef.current.add(sq.id);
        playDragerPressureExpiredAlarm();
      } else if (tel.isCriticalPressure && !alertedCritIdsRef.current.has(sq.id)) {
        alertedCritIdsRef.current.add(sq.id);
        playWarningWhistle();
      }
    }
  }, [nowMs, squads, soundEnabled, isAuthenticated]);

  const appendLog = async (
    targetIncident: Incident,
    category: LogCategory,
    squadCallsign: string,
    message: string
  ) => {
    const startEpoch = new Date(targetIncident.startedAtIso).getTime();
    const elapsedLabel = formatDuration(Math.max(0, Date.now() - startEpoch));
    const entry: IncidentLog = {
      id: safeId('log'),
      ownerId: user?.uid || 'local',
      incidentId: targetIncident.id,
      timestampIso: new Date().toISOString(),
      elapsedLabel,
      category,
      squadCallsign,
      message,
    };
    setLogs((prev) => [entry, ...prev]);
    if (isCloudMode && user) {
      await createCloudLog(user.uid, entry);
    }
  };

  const refreshCurrentRpUser = async (token: string) => {
    try {
      const res = await fetch('/api/auth/me', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        clearStoredRpSession();
        setRpToken(null);
        setRpUser(null);
        rpHydratedRef.current = false;
        resetSessionWorkspace();
        setAuthError(
          'Du wurdest von einem Administrator abgemeldet. Bitte melde dich bei Bedarf neu an.'
        );
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { user?: RpUser };
      if (data.user) setRpUser(data.user);
    } catch {
      // ignore transient error
    }
  };

  const handleAdminForceLogoutUser = async (
    targetUserId: string
  ): Promise<{
    ok: boolean;
    error?: string;
    rpName?: string;
    wasClockedIn?: boolean;
    removedFromVehicles?: boolean;
  }> => {
    if (!rpToken || !isAdminOrHigher(rpUser?.role)) {
      return { ok: false, error: 'Nur Administratoren können andere Spieler abmelden.' };
    }
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(targetUserId)}/force-logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        rpName?: string;
        wasClockedIn?: boolean;
        removedFromVehicles?: boolean;
        error?: string;
      };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Spieler konnte nicht abgemeldet werden.' };
      }
      void refreshClockedInUsers(rpToken);
      void refreshRegisteredUsers(rpToken);
      void refreshWeeklyDuty(rpToken, true);
      void refreshVehicles(rpToken, true);
      setAdminRefreshSignal((n) => n + 1);
      return {
        ok: true,
        rpName: data.rpName,
        wasClockedIn: Boolean(data.wasClockedIn),
        removedFromVehicles: Boolean(data.removedFromVehicles),
      };
    } catch {
      return { ok: false, error: 'Verbindung zum Server fehlgeschlagen.' };
    }
  };

  const handleAdminClockOutUser = async (
    targetUserId: string
  ): Promise<{
    ok: boolean;
    error?: string;
    rpName?: string;
    wasClockedIn?: boolean;
    removedFromVehicles?: boolean;
  }> => {
    if (!rpToken || !rpUser || !isAdminOrHigher(rpUser.role)) {
      return { ok: false, error: 'Nur Administratoren können Dienstzeiten beenden.' };
    }
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(targetUserId)}/clock-out`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        rpName?: string;
        wasClockedIn?: boolean;
        removedFromVehicles?: boolean;
        error?: string;
      };
      if (!res.ok) {
        return { ok: false, error: data.error || 'Dienstzeit konnte nicht beendet werden.' };
      }
      if (targetUserId === rpUser.id) {
        setRpUser((prev) => (prev ? { ...prev, clockedIn: false, clockedInAt: '' } : prev));
      }
      void refreshClockedInUsers(rpToken);
      void refreshRegisteredUsers(rpToken);
      void refreshWeeklyDuty(rpToken, true);
      void refreshVehicles(rpToken, true);
      setAdminRefreshSignal((n) => n + 1);
      return {
        ok: true,
        rpName: data.rpName,
        wasClockedIn: Boolean(data.wasClockedIn),
        removedFromVehicles: Boolean(data.removedFromVehicles),
      };
    } catch {
      return { ok: false, error: 'Verbindung zum Server fehlgeschlagen.' };
    }
  };

  const handleRpLoginSuccess = async (token: string, nextRpUser: RpUser) => {
    const nextPortal: 'bf' | 'ukk' =
      nextRpUser.isTemporary ? 'bf' : nextRpUser.org === 'ukk' ? 'ukk' : 'bf';
    const nextBfTab: ActiveTab = nextRpUser.isTemporary ? 'pruefungen' : 'home';
    const nextUkkTab: UkkTab = 'ukk_home';
    rpTokenSourceRef.current = 'rp';
    rpTokenRef.current = token;
    saveStoredRpSession({
      token,
      user: nextRpUser,
      activePortal: nextPortal,
      activeTab: nextBfTab,
      ukkTab: nextUkkTab,
    });
    setRpToken(token);
    setRpUser(nextRpUser);
    setShowLoginModal(false);
    setAuthError(null);
    if (nextRpUser.isTemporary) {
      setActivePortal('bf');
      setActiveTab('pruefungen');
      rpHydratedRef.current = true;
      return;
    }
    if (nextRpUser.org === 'ukk') {
      setActivePortal('ukk');
      setUkkTab('ukk_home');
    } else {
      setActivePortal('bf');
      setActiveTab('home');
    }
    rpHydratedRef.current = false;
    sharedAsuVersionRef.current = 0;
    selectedIncidentIdRef.current = null;
    lastSyncedIncidentSigRef.current = '';
    try {
      const res = await fetch('/api/asu/shared', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { state?: SharedAsuState };
        if (data.state) {
          applySharedAsuState(data.state, true);
        } else {
          setOpenIncidents([]);
          setIncident(null);
          setSquads([]);
          setLogs([]);
          setArchive([]);
        }
      }
    } catch {
      setOpenIncidents([]);
      setIncident(null);
      setSquads([]);
      setLogs([]);
      setArchive([]);
    } finally {
      rpHydratedRef.current = true;
    }
    void refreshClockedInUsers(token);
    void refreshRegisteredUsers(token);
    void refreshVehicles(token, false);
    void refreshFirefighters(token);
    void refreshWeeklyDuty(token, false);
    if (hasSg1Access(nextRpUser.role, nextRpUser.sgMemberships)) {
      void refreshSg1Ticker(token);
    }
    if (hasApplicantReviewAccess(nextRpUser.role, nextRpUser.sgMemberships)) {
      void refreshApplicantExamSummary(token);
    }
  };

  const openServiceNumberModal = () => {
    setEditServiceNumberInput(rpUser?.serviceNumber || '');
    setServiceNumberError(null);
    setShowServiceNumberModal(true);
  };

  const handleSaveMyServiceNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rpToken || !rpUser || rpUser.isTemporary) return;
    const cleaned = editServiceNumberInput.trim();
    if (cleaned.length < 2) {
      setServiceNumberError('Bitte eine gültige Dienstnummer (mind. 2 Zeichen) angeben.');
      return;
    }
    setSavingServiceNumber(true);
    setServiceNumberError(null);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ serviceNumber: cleaned }),
      });
      const data = (await res.json()) as { user?: RpUser; error?: string };
      if (!res.ok || !data.user) {
        setServiceNumberError(data.error || 'Dienstnummer konnte nicht gespeichert werden.');
        return;
      }
      setRpUser(data.user);
      setShowServiceNumberModal(false);
      void refreshRegisteredUsers(rpToken);
    } catch {
      setServiceNumberError('Verbindung zum Server fehlgeschlagen.');
    } finally {
      setSavingServiceNumber(false);
    }
  };

  const triggerClockInEasterEgg = (originEl?: HTMLElement | null) => {
    const rect = originEl?.getBoundingClientRect();
    const startX = rect
      ? rect.left + rect.width / 2
      : Math.min(130, window.innerWidth * 0.2);
    const startY = rect
      ? rect.top + rect.height / 2
      : window.innerHeight - 80;

    let audio: HTMLAudioElement | null = null;
    try {
      audio = new Audio(CLOCK_IN_EASTER_EGG_AUDIO_URL);
      audio.volume = 0.9;
      void audio.play().catch(() => {
        // Fallback-Timer im Overlay übernimmt, falls Browser Audio blockiert
      });
    } catch {
      audio = null;
    }

    setClockInEasterEgg({
      id: Date.now() + Math.random(),
      startX,
      startY,
      audio,
    });
  };

  const handleClockIn = async (originEl?: HTMLElement | null) => {
    setAuthError(null);
    triggerClockInEasterEgg(originEl);
    if (!rpToken) {
      if (isCloudMode) {
        setLastDutyDurationMs(null);
        setCloudClockedInAt(new Date().toISOString());
      }
      return;
    }
    setDutyLoading(true);
    try {
      const res = await fetch('/api/duty/clock-in', {
        method: 'POST',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (res.status === 401) {
        clearStoredRpSession();
        setRpToken(null);
        setRpUser(null);
        rpHydratedRef.current = false;
        resetSessionWorkspace();
        setAuthError('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.');
        return;
      }
      const data = (await res.json()) as {
        clockedIn?: boolean;
        clockedInAt?: string;
        error?: string;
      };
      if (!res.ok) {
        setAuthError(data.error || 'Einstempeln fehlgeschlagen.');
        return;
      }
      setLastDutyDurationMs(null);
      setRpUser((prev) =>
        prev
          ? {
              ...prev,
              clockedIn: Boolean(data.clockedIn),
              clockedInAt: data.clockedInAt || new Date().toISOString(),
            }
          : prev
      );
      await refreshClockedInUsers(rpToken);
      void refreshWeeklyDuty(rpToken, true);
    } catch {
      setAuthError('Netzwerkfehler beim Einstempeln. Bitte erneut versuchen.');
    } finally {
      setDutyLoading(false);
    }
  };

  const handleClockOut = async () => {
    setAuthError(null);
    if (!rpToken) {
      if (isCloudMode && cloudClockedInAt) {
        const startedMs = new Date(cloudClockedInAt).getTime();
        if (Number.isFinite(startedMs)) {
          setLastDutyDurationMs(Math.max(0, Date.now() - startedMs));
        }
        setCloudClockedInAt('');
      }
      return;
    }
    setDutyLoading(true);
    const startedMs = rpUser?.clockedInAt ? new Date(rpUser.clockedInAt).getTime() : NaN;
    try {
      const res = await fetch('/api/duty/clock-out', {
        method: 'POST',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (res.status === 401) {
        clearStoredRpSession();
        setRpToken(null);
        setRpUser(null);
        rpHydratedRef.current = false;
        resetSessionWorkspace();
        setAuthError('Deine Sitzung ist abgelaufen. Bitte melde dich erneut an.');
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setAuthError(data.error || 'Ausstempeln fehlgeschlagen.');
        return;
      }
      if (Number.isFinite(startedMs)) {
        setLastDutyDurationMs(Math.max(0, Date.now() - startedMs));
      }
      setRpUser((prev) =>
        prev ? { ...prev, clockedIn: false, clockedInAt: '' } : prev
      );
      await refreshClockedInUsers(rpToken);
      void refreshWeeklyDuty(rpToken, true);
    } catch {
      setAuthError('Netzwerkfehler beim Ausstempeln. Bitte erneut versuchen.');
    } finally {
      setDutyLoading(false);
    }
  };

  const resetSessionWorkspace = () => {
    sharedAsuVersionRef.current = 0;
    asuLastLocalEditMsRef.current = 0;
    rpTokenSourceRef.current = null;
    if (asuRetryTimerRef.current !== null) {
      window.clearTimeout(asuRetryTimerRef.current);
      asuRetryTimerRef.current = null;
    }
    selectedIncidentIdRef.current = null;
    lastSyncedIncidentSigRef.current = '';
    setIncident(null);
    setSquads([]);
    setLogs([]);
    setOpenIncidents([]);
    setArchive([]);
    setClockedInUsers([]);
    setRegisteredUsers([]);
    setWeeklyDutyData(null);
    setVehicles(DEFAULT_FALLBACK_VEHICLES);
    setWatchRoster(DEFAULT_WATCH_ROSTER_STATE);
    setSg1Ticker({ items: [], updatedAt: '' });
    setLastDutyDurationMs(null);
    setCloudClockedInAt('');
    setFirefighters([]);
    setActiveTab('home');
    setMobileMenuOpen(false);
    setShowNewIncidentModal(false);
    setShowAddSquadModal(false);
    setPressureModalSquad(null);
    setShowCloseIncidentModal(false);
  };

  const handleAuthAction = async () => {
    setAuthError(null);
    try {
      if (rpUser && rpToken) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${rpToken}` },
        }).catch(() => {});
        if (user) {
          await signOutUser().catch(() => {});
        }
        clearStoredRpSession();
        setRpToken(null);
        setRpUser(null);
        rpHydratedRef.current = false;
        resetSessionWorkspace();
        return;
      }
      if (user) {
        await signOutUser();
        resetSessionWorkspace();
      } else {
        setShowLoginModal(true);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Anmeldung fehlgeschlagen');
    }
  };

  const handleGoogleSync = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google-Anmeldung fehlgeschlagen');
    }
  };

  const handleCreateIncident = async (data: {
    incidentNumber: string;
    keyword: string;
    location: string;
    supervisor: string;
    radioChannel: string;
  }) => {
    const inc: Incident = {
      id: safeId('inc'),
      ownerId: user?.uid || 'local',
      incidentNumber: data.incidentNumber,
      keyword: data.keyword,
      location: data.location,
      supervisor: data.supervisor,
      radioChannel: data.radioChannel,
      status: 'active',
      startedAtIso: new Date().toISOString(),
      endedAtIso: '',
      maydayOccurred: false,
      notes: '',
    };
    const initialLog: IncidentLog = {
      id: safeId('log'),
      ownerId: user?.uid || 'local',
      incidentId: inc.id,
      timestampIso: new Date().toISOString(),
      elapsedLabel: '00:00',
      category: 'system',
      squadCallsign: '',
      message: `ASÜ eröffnet: ${inc.keyword} · ${inc.location} (Leitung: ${inc.supervisor})`,
    };
    asuLastLocalEditMsRef.current = Date.now();
    rpHydratedRef.current = true;
    selectedIncidentIdRef.current = inc.id;
    setIncident(inc);
    setSquads([]);
    setLogs([initialLog]);
    setOpenIncidents((prev) => [
      {
        incident: inc,
        squads: [],
        logs: [initialLog],
        updatedAtIso: new Date().toISOString(),
        updatedBy: rpUser?.rpName || inc.supervisor,
      },
      ...prev.filter((item) => item.incident.id !== inc.id),
    ]);
    setShowNewIncidentModal(false);
    setMonitorViewMode('board');
    setActiveTab('monitor');

    if (rpToken) {
      await pushSharedIncident(rpToken, inc, [], [initialLog]);
    }
    if (isCloudMode && user) {
      await createCloudIncident(user.uid, inc).catch(() => {});
      await createCloudLog(user.uid, initialLog).catch(() => {});
    }
  };

  const handleLoadDemoIncident = async () => {
    const now = Date.now();
    const inc: Incident = {
      id: safeId('inc'),
      ownerId: user?.uid || 'local',
      incidentNumber: `BFK-${new Date().getFullYear()}-0412`,
      keyword: 'FEU 3 Y · Krankenhausbrand / Verrauchung 2. OG',
      location: 'Uniklinik Köln · Bettenhaus & Notaufnahme',
      supervisor: 'BM Lukas Brenner (ASÜ)',
      radioChannel: 'TMO 312 / Leitstelle Köln',
      status: 'active',
      startedAtIso: new Date(now - 9 * 60000).toISOString(),
      endedAtIso: '',
      maydayOccurred: false,
      notes: '',
    };

    const sq1: Squad = {
      id: safeId('sq'),
      ownerId: user?.uid || 'local',
      incidentId: inc.id,
      callsign: 'Florian Köln 2 HLF 1',
      role: 'angriffstrupp',
      task: 'Innenangriff 2. OG · Menschenrettung Station B',
      radioChannel: 'TMO 312',
      scbaType: '300_6L',
      workload: 'heavy',
      status: 'at_target',
      memberCount: 2,
      members: [
        { id: 'm1', name: 'Sarah Kästner', roleLabel: 'TF', startBar: 300, lastBar: 235, deviceNumber: 'PA-101' },
        { id: 'm2', name: 'Jonas Richter', roleLabel: 'TM1', startBar: 295, lastBar: 230, deviceNumber: 'PA-102' },
      ],
      startTimeMs: now - 8 * 60000,
      targetTimeMs: now - 4 * 60000,
      retreatTimeMs: 0,
      endTimeMs: 0,
      lastCheckTimeMs: now - 4 * 60000,
      lastKnownLocation: '2. OG Flur West · Nullsicht',
    };

    const sq2: Squad = {
      id: safeId('sq'),
      ownerId: user?.uid || 'local',
      incidentId: inc.id,
      callsign: 'Florian Köln 2 HLF 2',
      role: 'sicherungstrupp',
      task: 'Sicherungstrupp mit Rettungstasche am Eingang West',
      radioChannel: 'TMO 312',
      scbaType: '300_2x6L',
      workload: 'light',
      status: 'ready',
      memberCount: 2,
      members: [
        { id: 'm1', name: 'Timon Lindner', roleLabel: 'TF', startBar: 300, lastBar: 300, deviceNumber: 'PA-201' },
        { id: 'm2', name: 'Mia Vogt', roleLabel: 'TM1', startBar: 300, lastBar: 300, deviceNumber: 'PA-202' },
      ],
      startTimeMs: 0,
      targetTimeMs: 0,
      retreatTimeMs: 0,
      endTimeMs: 0,
      lastCheckTimeMs: 0,
      lastKnownLocation: 'Bereit am Verteiler EG',
    };

    const demoLogs: IncidentLog[] = [
      {
        id: safeId('log'),
        ownerId: user?.uid || 'local',
        incidentId: inc.id,
        timestampIso: new Date(now - 4 * 60000).toISOString(),
        elapsedLabel: '05:00',
        category: 'pressure',
        squadCallsign: sq1.callsign,
        message: 'Ziel erreicht (2. OG Flur West) · Druckmeldung: 235 / 230 bar',
      },
      {
        id: safeId('log'),
        ownerId: user?.uid || 'local',
        incidentId: inc.id,
        timestampIso: new Date(now - 8 * 60000).toISOString(),
        elapsedLabel: '01:00',
        category: 'status',
        squadCallsign: sq1.callsign,
        message: 'Trupp angeschlossen und ins Gebäude vorgegangen (Startdruck 300 / 295 bar)',
      },
      {
        id: safeId('log'),
        ownerId: user?.uid || 'local',
        incidentId: inc.id,
        timestampIso: new Date(now - 9 * 60000).toISOString(),
        elapsedLabel: '00:00',
        category: 'system',
        squadCallsign: '',
        message: `ASÜ eröffnet: ${inc.keyword} · ${inc.location}`,
      },
    ];

    asuLastLocalEditMsRef.current = Date.now();
    rpHydratedRef.current = true;
    selectedIncidentIdRef.current = inc.id;
    setIncident(inc);
    setSquads([sq1, sq2]);
    setLogs(demoLogs);
    setOpenIncidents((prev) => [
      {
        incident: inc,
        squads: [sq1, sq2],
        logs: demoLogs,
        updatedAtIso: new Date().toISOString(),
        updatedBy: rpUser?.rpName || inc.supervisor,
      },
      ...prev.filter((item) => item.incident.id !== inc.id),
    ]);
    setMonitorViewMode('board');
    setActiveTab('monitor');

    if (rpToken) {
      await pushSharedIncident(rpToken, inc, [sq1, sq2], demoLogs);
    }
    if (isCloudMode && user) {
      await createCloudIncident(user.uid, inc).catch(() => {});
      await Promise.all([
        createCloudSquad(user.uid, sq1).catch(() => {}),
        createCloudSquad(user.uid, sq2).catch(() => {}),
        ...demoLogs.map((l) => createCloudLog(user.uid, l).catch(() => {})),
      ]);
    }
  };

  const handleAddSquad = async (payload: {
    callsign: string;
    role: SquadRole;
    task: string;
    radioChannel: string;
    scbaType: ScbaType;
    workload: WorkloadLevel;
    members: SquadMember[];
    lastKnownLocation?: string;
    startImmediately: boolean;
  }) => {
    if (!incident) return;
    const now = Date.now();
    const sq: Squad = {
      id: safeId('sq'),
      ownerId: user?.uid || rpUser?.id || 'local',
      incidentId: incident.id,
      callsign: payload.callsign,
      role: payload.role,
      task: payload.task,
      radioChannel: payload.radioChannel,
      scbaType: payload.scbaType,
      workload: payload.workload,
      status: payload.startImmediately ? 'inside' : 'ready',
      memberCount: payload.members.length,
      members: payload.members,
      startTimeMs: payload.startImmediately ? now : 0,
      targetTimeMs: 0,
      retreatTimeMs: 0,
      endTimeMs: 0,
      lastCheckTimeMs: payload.startImmediately ? now : 0,
      lastKnownLocation:
        payload.lastKnownLocation ??
        (payload.startImmediately ? 'Vorgehen im Abschnitt' : 'Bereit am Zugang'),
    };

    setSquads((prev) => [...prev, sq]);
    setShowAddSquadModal(false);

    if (isCloudMode && user) {
      await createCloudSquad(user.uid, sq);
    }
    const barList = payload.members.map((m) => `${m.startBar} bar`).join(' / ');
    await appendLog(
      incident,
      'status',
      sq.callsign,
      payload.startImmediately
        ? `Trupp angemeldet & Vorgehen gestartet (${barList}) · Auftrag: ${sq.task}`
        : `Trupp in Bereitschaft angemeldet (${barList}) · Auftrag: ${sq.task}`
    );
  };

  const handleStartSquad = async (squadId: string) => {
    if (!incident) return;
    const now = Date.now();
    const target = squads.find((s) => s.id === squadId);
    if (!target) return;

    setSquads((prev) =>
      prev.map((s) =>
        s.id === squadId
          ? { ...s, status: 'inside', startTimeMs: now, lastCheckTimeMs: now }
          : s
      )
    );
    if (isCloudMode) {
      await updateCloudSquadAction(incident.id, squadId, {
        status: 'inside',
        startTimeMs: now,
        lastCheckTimeMs: now,
      });
    }
    await appendLog(incident, 'status', target.callsign, 'Angeschlossen · Vorgehen gestartet');
  };

  const handleReachTarget = async (squadId: string) => {
    if (!incident) return;
    const now = Date.now();
    const target = squads.find((s) => s.id === squadId);
    if (!target) return;
    const loc = target.lastKnownLocation || 'Einsatzziel erreicht';

    setSquads((prev) =>
      prev.map((s) =>
        s.id === squadId ? { ...s, status: 'at_target', targetTimeMs: now, lastKnownLocation: loc } : s
      )
    );
    if (isCloudMode) {
      await updateCloudSquadAction(incident.id, squadId, {
        status: 'at_target',
        targetTimeMs: now,
        lastKnownLocation: loc,
      });
    }
    await appendLog(incident, 'status', target.callsign, 'Einsatzziel erreicht (Rückweg-Reserve berechnet)');
  };

  const handleStartRetreat = async (squadId: string) => {
    if (!incident) return;
    const now = Date.now();
    const target = squads.find((s) => s.id === squadId);
    if (!target) return;
    const loc = 'Auf Rückweg zum Ausgang';

    setSquads((prev) =>
      prev.map((s) =>
        s.id === squadId ? { ...s, status: 'retreating', retreatTimeMs: now, lastKnownLocation: loc } : s
      )
    );
    if (isCloudMode) {
      await updateCloudSquadAction(incident.id, squadId, {
        status: 'retreating',
        retreatTimeMs: now,
        lastKnownLocation: loc,
      });
    }
    await appendLog(incident, 'status', target.callsign, 'Rückzug angetreten');
  };

  const handleTriggerMayday = async (squadId: string) => {
    if (!incident) return;
    const target = squads.find((s) => s.id === squadId);
    if (!target) return;

    if (soundEnabled) playMaydaySiren();

    const tel = computeSquadTelemetry(target, Date.now());
    const loc = target.lastKnownLocation || 'Standort unbekannt';

    setSquads((prev) =>
      prev.map((s) => (s.id === squadId ? { ...s, status: 'mayday', lastKnownLocation: loc } : s))
    );
    setIncident((prev) => (prev ? { ...prev, maydayOccurred: true } : prev));

    if (isCloudMode) {
      await Promise.all([
        updateCloudSquadAction(incident.id, squadId, {
          status: 'mayday',
          lastKnownLocation: loc,
        }),
        updateCloudIncidentFields(incident.id, { maydayOccurred: true }),
      ]);
    }
    await appendLog(
      incident,
      'mayday',
      target.callsign,
      `MAYDAY AUSGELÖST! Niedrigster Druck ~${tel.lowestEstimatedBar} bar · Letzter Standort: ${loc}`
    );
  };

  const resolveRestoredStatus = (sq: Squad): Squad['status'] => {
    if (sq.retreatTimeMs > 0) return 'retreating';
    if (sq.targetTimeMs > 0) return 'at_target';
    return 'inside';
  };

  const handleResetMayday = async (squadId: string) => {
    if (!incident) return;
    const target = squads.find((s) => s.id === squadId);
    if (!target || target.status !== 'mayday') return;

    const restoredStatus = resolveRestoredStatus(target);
    const otherMaydaysRemain = squads.some((s) => s.id !== squadId && s.status === 'mayday');

    setSquads((prev) =>
      prev.map((s) => (s.id === squadId ? { ...s, status: restoredStatus } : s))
    );
    if (!otherMaydaysRemain) {
      setIncident((prev) => (prev ? { ...prev, maydayOccurred: false } : prev));
    }

    if (isCloudMode) {
      const updatePayload: Record<string, unknown> = { status: restoredStatus };
      if (restoredStatus === 'at_target') {
        updatePayload.targetTimeMs = target.targetTimeMs;
        updatePayload.lastKnownLocation = target.lastKnownLocation || '';
      } else if (restoredStatus === 'retreating') {
        updatePayload.retreatTimeMs = target.retreatTimeMs;
        updatePayload.lastKnownLocation = target.lastKnownLocation || '';
      }
      const ops: Promise<void>[] = [
        updateCloudSquadAction(incident.id, squadId, updatePayload),
      ];
      if (!otherMaydaysRemain) {
        ops.push(updateCloudIncidentFields(incident.id, { maydayOccurred: false }));
      }
      await Promise.all(ops);
    }

    await appendLog(
      incident,
      'status',
      target.callsign,
      `Atemschutznotfall (Mayday) zurückgesetzt · Weiterführung im Status: ${STATUS_LABELS[restoredStatus]}`
    );
  };

  const handleResetAllMaydays = async () => {
    if (!incident) return;
    const activeMaydays = squads.filter((s) => s.status === 'mayday');
    if (activeMaydays.length === 0) return;

    const restoredById = new Map<string, Squad['status']>();
    for (const sq of activeMaydays) {
      restoredById.set(sq.id, resolveRestoredStatus(sq));
    }

    setSquads((prev) =>
      prev.map((s) => {
        const nextStatus = restoredById.get(s.id);
        return nextStatus ? { ...s, status: nextStatus } : s;
      })
    );
    setIncident((prev) => (prev ? { ...prev, maydayOccurred: false } : prev));

    if (isCloudMode) {
      const ops: Promise<void>[] = activeMaydays.map((sq) => {
        const restoredStatus = restoredById.get(sq.id) || 'inside';
        const payload: Record<string, unknown> = { status: restoredStatus };
        if (restoredStatus === 'at_target') {
          payload.targetTimeMs = sq.targetTimeMs;
          payload.lastKnownLocation = sq.lastKnownLocation || '';
        } else if (restoredStatus === 'retreating') {
          payload.retreatTimeMs = sq.retreatTimeMs;
          payload.lastKnownLocation = sq.lastKnownLocation || '';
        }
        return updateCloudSquadAction(incident.id, sq.id, payload);
      });
      ops.push(updateCloudIncidentFields(incident.id, { maydayOccurred: false }));
      await Promise.all(ops);
    }

    await appendLog(
      incident,
      'status',
      activeMaydays.map((s) => s.callsign).join(', '),
      'Atemschutznotfall (Mayday) vollständig zurückgesetzt'
    );
  };

  const handleResetBoard = async () => {
    if (!incident) return;
    const now = Date.now();
    for (const sq of squads) {
      if (sq.status !== 'ready' && sq.status !== 'finished' && sq.startTimeMs) {
        void recordScbaWearTime(sq, now);
      }
    }
    const previousSquadIds = squads.map((s) => s.id);
    setSquads([]);
    setPressureModalSquad(null);
    setIncident((prev) => (prev ? { ...prev, maydayOccurred: false } : prev));
    alertedCheckIdsRef.current.clear();
    alertedCritIdsRef.current.clear();
    alertedTimeExpiredIdsRef.current.clear();
    alertedPressureExpiredIdsRef.current.clear();

    if (isCloudMode) {
      await Promise.all([
        deleteCloudSquadsBatch(incident.id, previousSquadIds),
        updateCloudIncidentFields(incident.id, { maydayOccurred: false }),
      ]);
    }

    await appendLog(
      incident,
      'system',
      '',
      'Atemschutztafel vollständig zurückgesetzt (alle Trupps geleert)'
    );
  };

  const handleSavePressureCheck = async (
    squadId: string,
    updatedBars: Record<string, number>,
    location: string,
    workload: WorkloadLevel
  ) => {
    if (!incident) return;
    const now = Date.now();
    const target = squads.find((s) => s.id === squadId);
    if (!target) return;

    const updatedMembers = target.members.map((m) => ({
      ...m,
      lastBar: updatedBars[m.id] ?? m.lastBar,
    }));

    setSquads((prev) =>
      prev.map((s) =>
        s.id === squadId
          ? {
              ...s,
              members: updatedMembers,
              lastCheckTimeMs: now,
              lastKnownLocation: location || s.lastKnownLocation,
              workload,
            }
          : s
      )
    );
    setPressureModalSquad(null);

    if (isCloudMode) {
      await updateCloudSquadAction(incident.id, squadId, {
        members: updatedMembers,
        lastCheckTimeMs: now,
        lastKnownLocation: location || target.lastKnownLocation,
        workload,
      });
    }

    const barSummary = updatedMembers.map((m) => `${m.roleLabel} ${m.lastBar} bar`).join(' / ');
    await appendLog(
      incident,
      'pressure',
      target.callsign,
      `Druckabfrage: ${barSummary}${location ? ` · Standort: ${location}` : ''}`
    );
  };

  const handleChangeWorkload = async (squadId: string, workload: WorkloadLevel) => {
    if (!incident) return;
    setSquads((prev) => prev.map((s) => (s.id === squadId ? { ...s, workload } : s)));
    if (isCloudMode) {
      await updateCloudSquadAction(incident.id, squadId, { workload });
    }
  };

  const handleUpdateSquadInfo = (
    squadId: string,
    patch: {
      callsign?: string;
      task?: string;
      role?: SquadRole;
      members?: SquadMember[];
      lastKnownLocation?: string;
    }
  ) => {
    setSquads((prev) =>
      prev.map((s) =>
        s.id === squadId
          ? {
              ...s,
              ...patch,
              memberCount: patch.members ? patch.members.length : s.memberCount,
            }
          : s
      )
    );
    if (incident && isCloudMode) {
      void updateCloudSquadAction(incident.id, squadId, patch);
    }
  };

  const handleFinishSquad = async (squadId: string) => {
    if (!incident) return;
    const now = Date.now();
    const target = squads.find((s) => s.id === squadId);
    if (!target) return;

    const tel = computeSquadTelemetry(target, now);
    const finalMembers = target.members.map((m, idx) => ({
      ...m,
      lastBar: tel.memberTelemetry[idx]?.estimatedBar ?? m.lastBar,
    }));

    setSquads((prev) =>
      prev.map((s) =>
        s.id === squadId
          ? { ...s, status: 'finished', endTimeMs: now, members: finalMembers, lastCheckTimeMs: now }
          : s
      )
    );

    if (isCloudMode) {
      await updateCloudSquadAction(incident.id, squadId, {
        status: 'finished',
        endTimeMs: now,
        members: finalMembers,
        lastCheckTimeMs: now,
      });
    }

    const endBars = finalMembers.map((m) => `${m.lastBar} bar`).join(' / ');
    void recordScbaWearTime(target, now);
    await appendLog(
      incident,
      'status',
      target.callsign,
      `Trupp abgemeldet & Gerät abgelegt (Dauer ${tel.elapsedFormatted}, Restdruck ${endBars})`
    );
  };

  const handleArchiveIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incident || isArchivingIncident) return;
    const targetIncident = incident;
    const targetSquads = squads;
    const targetLogs = logs;
    const trimmedNotes = closingNotes.trim();
    const now = Date.now();

    setIsArchivingIncident(true);
    setArchiveIncidentError(null);
    archivingIncidentIdRef.current = targetIncident.id;

    try {
      for (const sq of targetSquads) {
        if (sq.status !== 'ready' && sq.status !== 'finished' && sq.startTimeMs) {
          void recordScbaWearTime(sq, now);
        }
      }
      const endedIso = new Date(now).toISOString();

      const archivedInc: Incident = {
        ...targetIncident,
        status: 'archived',
        endedAtIso: endedIso,
        notes: trimmedNotes,
      };

      const closingLog: IncidentLog = {
        id: safeId('log'),
        ownerId: user?.uid || 'local',
        incidentId: targetIncident.id,
        timestampIso: endedIso,
        elapsedLabel: formatDuration(
          Math.max(0, now - new Date(targetIncident.startedAtIso).getTime())
        ),
        category: 'system',
        squadCallsign: '',
        message: `Einsatz abgeschlossen & archiviert.${trimmedNotes ? ` Bemerkung: ${trimmedNotes}` : ''}`,
      };

      const archivedRecord: ArchivedIncidentRecord = {
        incident: archivedInc,
        squads: targetSquads,
        logs: [closingLog, ...targetLogs],
      };

      if (rpToken) {
        const res = await fetch(
          `/api/asu/shared/incident/${encodeURIComponent(targetIncident.id)}/archive`,
          {
            method: 'POST',
            cache: 'no-store',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${rpToken}`,
            },
            body: JSON.stringify({ archivedRecord }),
          }
        );
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          setArchiveIncidentError(
            errData.error || 'Einsatz konnte auf dem Server nicht beendet werden. Bitte erneut versuchen.'
          );
          return;
        }
        const data = (await res.json()) as { state?: SharedAsuState };
        selectedIncidentIdRef.current = null;
        lastSyncedIncidentSigRef.current = '';
        if (data.state) {
          applySharedAsuState(data.state, true);
        } else {
          setArchive((prev) => [
            archivedRecord,
            ...prev.filter((a) => a.incident.id !== targetIncident.id),
          ]);
          setOpenIncidents((prev) => prev.filter((item) => item.incident.id !== targetIncident.id));
          setIncident(null);
          setSquads([]);
          setLogs([]);
        }
        if (isCloudMode && user) {
          await createCloudLog(user.uid, closingLog).catch(() => {});
          await archiveCloudIncident(
            targetIncident.id,
            endedIso,
            trimmedNotes,
            targetIncident.maydayOccurred
          ).catch(() => {});
        }
      } else {
        if (isCloudMode && user) {
          await createCloudLog(user.uid, closingLog);
          await archiveCloudIncident(
            targetIncident.id,
            endedIso,
            trimmedNotes,
            targetIncident.maydayOccurred
          );
        }
        setArchive((prev) => [
          archivedRecord,
          ...prev.filter((a) => a.incident.id !== targetIncident.id),
        ]);
        setOpenIncidents((prev) => prev.filter((item) => item.incident.id !== targetIncident.id));
        selectedIncidentIdRef.current = null;
        lastSyncedIncidentSigRef.current = '';
        setIncident(null);
        setSquads([]);
        setLogs([]);
      }

      setClosingNotes('');
      setShowCloseIncidentModal(false);
      setActiveTab('archive');
    } catch {
      setArchiveIncidentError('Netzwerkfehler beim Beenden des Einsatzes. Bitte erneut versuchen.');
    } finally {
      archivingIncidentIdRef.current = null;
      setIsArchivingIncident(false);
    }
  };

  const handleSaveFirefighter = async (ff: Firefighter, isNew: boolean) => {
    const owned: Firefighter = { ...ff, ownerId: user?.uid || (rpToken ? 'shared' : 'local') };
    setFirefighters((prev) =>
      isNew ? [owned, ...prev] : prev.map((item) => (item.id === owned.id ? owned : item))
    );
    if (rpToken && !isCloudMode) {
      try {
        const res = await fetch(
          isNew ? '/api/firefighters' : `/api/firefighters/${encodeURIComponent(owned.id)}`,
          {
            method: isNew ? 'POST' : 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${rpToken}`,
            },
            body: JSON.stringify(owned),
          }
        );
        if (res.ok) {
          const data = (await res.json()) as { firefighters?: Firefighter[] };
          if (Array.isArray(data.firefighters)) {
            setFirefighters(data.firefighters);
          }
        }
      } catch {
        // optimistic state remains
      }
      return;
    }
    if (isCloudMode && user) {
      await upsertCloudFirefighter(user.uid, owned, isNew);
    }
  };

  const handleDeleteFirefighter = async (id: string) => {
    setFirefighters((prev) => prev.filter((f) => f.id !== id));
    if (rpToken && !isCloudMode) {
      try {
        const res = await fetch(`/api/firefighters/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { firefighters?: Firefighter[] };
          if (Array.isArray(data.firefighters)) {
            setFirefighters(data.firefighters);
          }
        }
      } catch {
        // optimistic state remains
      }
      return;
    }
    if (isCloudMode) {
      await deleteCloudFirefighter(id);
    }
  };

  const handleClearAllFirefighters = async () => {
    const existingIds = firefighters.map((f) => f.id);
    setFirefighters([]);
    if (rpToken && !isCloudMode) {
      try {
        await fetch('/api/firefighters', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${rpToken}` },
        });
      } catch {
        // optimistic state remains
      }
      return;
    }
    if (isCloudMode && existingIds.length > 0) {
      await deleteCloudFirefightersBatch(existingIds);
    }
  };

  const handleResetDemoRoster = async () => {
    const uid = user?.uid || (rpToken ? 'shared' : 'local');
    const seeded = DEFAULT_FIREFIGHTERS.map((f) => ({ ...f, ownerId: uid }));
    setFirefighters(seeded);
    if (rpToken && !isCloudMode) {
      try {
        const res = await fetch('/api/firefighters', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify({ items: seeded }),
        });
        if (res.ok) {
          const data = (await res.json()) as { firefighters?: Firefighter[] };
          if (Array.isArray(data.firefighters)) {
            setFirefighters(data.firefighters);
          }
        }
      } catch {
        // optimistic state remains
      }
      return;
    }
    if (isCloudMode && user) {
      await seedCloudFirefightersBatch(user.uid, seeded);
    }
  };

  const handleAddVehicle = async (payload: VehicleUpsertPayload): Promise<string | null> => {
    if (!rpToken) {
      const localRecord: VehicleRecord = {
        id: safeId('veh'),
        ...payload,
        createdAt: new Date().toISOString(),
      };
      setVehicles((prev) => [...prev, localRecord]);
      return null;
    }
    try {
      const res = await fetch('/api/vehicles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { vehicle?: VehicleRecord; error?: string };
      if (!res.ok || !data.vehicle) {
        return data.error || 'Fahrzeug konnte nicht angelegt werden.';
      }
      setVehicles((prev) => [...prev, data.vehicle!]);
      return null;
    } catch {
      return 'Netzwerkfehler beim Anlegen des Fahrzeugs.';
    }
  };

  const handleUpdateVehicle = async (
    id: string,
    payload: VehicleUpsertPayload
  ): Promise<string | null> => {
    if (!rpToken) {
      setVehicles((prev) => prev.map((v) => (v.id === id ? { ...v, ...payload } : v)));
      return null;
    }
    try {
      const res = await fetch(`/api/vehicles/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { vehicle?: VehicleRecord; error?: string };
      if (!res.ok || !data.vehicle) {
        return data.error || 'Fahrzeug konnte nicht gespeichert werden.';
      }
      setVehicles((prev) => prev.map((v) => (v.id === id ? data.vehicle! : v)));
      return null;
    } catch {
      return 'Netzwerkfehler beim Speichern des Fahrzeugs.';
    }
  };

  const handleDeleteVehicle = async (id: string): Promise<string | null> => {
    if (!rpToken) {
      setVehicles((prev) => prev.filter((v) => v.id !== id));
      return null;
    }
    try {
      const res = await fetch(`/api/vehicles/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        return data.error || 'Fahrzeug konnte nicht entfernt werden.';
      }
      setVehicles((prev) => prev.filter((v) => v.id !== id));
      return null;
    } catch {
      return 'Netzwerkfehler beim Entfernen des Fahrzeugs.';
    }
  };

  const handleSetVehicleStatus = async (
    vehicleId: string,
    status: VehicleStatus
  ): Promise<string | null> => {
    if (!rpToken) {
      setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? { ...v, status } : v)));
      return null;
    }
    try {
      const res = await fetch(`/api/vehicles/${encodeURIComponent(vehicleId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { vehicle?: VehicleRecord; error?: string };
      if (!res.ok || !data.vehicle) {
        return data.error || 'Status konnte nicht geändert werden.';
      }
      setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? data.vehicle! : v)));
      return null;
    } catch {
      return 'Netzwerkfehler beim Ändern des Fahrzeugstatus.';
    }
  };

  const handleJoinVehicle = async (vehicleId: string): Promise<string | null> => {
    const selfName = rpUser?.rpName || user?.email || '';
    if (!selfName) return 'Bitte zuerst anmelden.';
    if (!rpToken) {
      const target = vehicles.find((v) => v.id === vehicleId);
      if (!target) return 'Fahrzeug nicht gefunden.';
      const maxCrew = target.maxCrew ?? parseMaxCrew(target.crewSize);
      const currentCrew = target.crew ?? [];
      if (currentCrew.some((m) => m.name.toLowerCase() === selfName.toLowerCase())) {
        return null;
      }
      if (currentCrew.length >= maxCrew) {
        return `Maximale Besatzung für ${target.callsign} (${currentCrew.length}/${maxCrew}) erreicht.`;
      }
      const member: VehicleCrewMember = {
        id: safeId('cm'),
        name: selfName,
        rank: rpUser?.rank || '',
        source: 'self',
        joinedAt: new Date().toISOString(),
      };
      setVehicles((prev) =>
        prev.map((v) => {
          const cleaned = (v.crew ?? []).filter(
            (m) => m.name.toLowerCase() !== selfName.toLowerCase()
          );
          if (v.id === vehicleId) {
            return { ...v, crew: [...cleaned, member] };
          }
          return { ...v, crew: cleaned };
        })
      );
      return null;
    }
    try {
      const res = await fetch(`/api/vehicles/${encodeURIComponent(vehicleId)}/crew/join`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as {
        vehicle?: VehicleRecord;
        vehicles?: VehicleRecord[];
        error?: string;
      };
      if (!res.ok) {
        return data.error || 'Zusteigen fehlgeschlagen.';
      }
      if (Array.isArray(data.vehicles)) {
        setVehicles(data.vehicles);
      } else if (data.vehicle) {
        setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? data.vehicle! : v)));
      }
      return null;
    } catch {
      return 'Netzwerkfehler beim Zusteigen.';
    }
  };

  const handleLeaveVehicle = async (vehicleId: string): Promise<string | null> => {
    const selfName = rpUser?.rpName || user?.email || '';
    if (!rpToken) {
      setVehicles((prev) =>
        prev.map((v) =>
          v.id === vehicleId
            ? {
                ...v,
                crew: (v.crew ?? []).filter(
                  (m) => m.name.toLowerCase() !== selfName.toLowerCase()
                ),
              }
            : v
        )
      );
      return null;
    }
    try {
      const res = await fetch(`/api/vehicles/${encodeURIComponent(vehicleId)}/crew/leave`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as {
        vehicle?: VehicleRecord;
        vehicles?: VehicleRecord[];
        error?: string;
      };
      if (!res.ok) {
        return data.error || 'Aussteigen fehlgeschlagen.';
      }
      if (Array.isArray(data.vehicles)) {
        setVehicles(data.vehicles);
      } else if (data.vehicle) {
        setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? data.vehicle! : v)));
      }
      return null;
    } catch {
      return 'Netzwerkfehler beim Aussteigen.';
    }
  };

  const handleAssignVehicleCrew = async (
    vehicleId: string,
    payload: { name: string; rank?: string; userId?: string }
  ): Promise<string | null> => {
    if (!rpToken) {
      const target = vehicles.find((v) => v.id === vehicleId);
      if (!target) return 'Fahrzeug nicht gefunden.';
      const maxCrew = target.maxCrew ?? parseMaxCrew(target.crewSize);
      const currentCrew = target.crew ?? [];
      if (currentCrew.some((m) => m.name.toLowerCase() === payload.name.toLowerCase())) {
        return `${payload.name} ist bereits zugeordnet.`;
      }
      if (currentCrew.length >= maxCrew) {
        return `Maximale Besatzung für ${target.callsign} (${currentCrew.length}/${maxCrew}) erreicht.`;
      }
      const member: VehicleCrewMember = {
        id: safeId('cm'),
        userId: payload.userId,
        name: payload.name,
        rank: payload.rank || '',
        source: 'assigned',
        joinedAt: new Date().toISOString(),
      };
      setVehicles((prev) =>
        prev.map((v) => {
          const cleaned = (v.crew ?? []).filter(
            (m) => m.name.toLowerCase() !== payload.name.toLowerCase()
          );
          if (v.id === vehicleId) {
            return { ...v, crew: [...cleaned, member] };
          }
          return { ...v, crew: cleaned };
        })
      );
      return null;
    }
    try {
      const res = await fetch(`/api/vehicles/${encodeURIComponent(vehicleId)}/crew/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        vehicle?: VehicleRecord;
        vehicles?: VehicleRecord[];
        error?: string;
      };
      if (!res.ok) {
        return data.error || 'Personal konnte nicht zugeordnet werden.';
      }
      if (Array.isArray(data.vehicles)) {
        setVehicles(data.vehicles);
      } else if (data.vehicle) {
        setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? data.vehicle! : v)));
      }
      return null;
    } catch {
      return 'Netzwerkfehler beim Zuordnen.';
    }
  };

  const handleRemoveVehicleCrew = async (
    vehicleId: string,
    memberId: string
  ): Promise<string | null> => {
    if (!rpToken) {
      setVehicles((prev) =>
        prev.map((v) =>
          v.id === vehicleId
            ? { ...v, crew: (v.crew ?? []).filter((m) => m.id !== memberId) }
            : v
        )
      );
      return null;
    }
    try {
      const res = await fetch(
        `/api/vehicles/${encodeURIComponent(vehicleId)}/crew/${encodeURIComponent(memberId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${rpToken}` },
        }
      );
      const data = (await res.json()) as {
        vehicle?: VehicleRecord;
        vehicles?: VehicleRecord[];
        error?: string;
      };
      if (!res.ok) {
        return data.error || 'Personal konnte nicht entfernt werden.';
      }
      if (Array.isArray(data.vehicles)) {
        setVehicles(data.vehicles);
      } else if (data.vehicle) {
        setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? data.vehicle! : v)));
      }
      return null;
    } catch {
      return 'Netzwerkfehler beim Entfernen aus dem Fahrzeug.';
    }
  };

  const vehicleCallsigns = useMemo(
    () => vehicles.map((v) => v.callsign),
    [vehicles]
  );

  const activeSquads = useMemo(
    () => squads.filter((s) => s.status !== 'finished'),
    [squads]
  );
  const maydaySquads = useMemo(
    () => squads.filter((s) => s.status === 'mayday'),
    [squads]
  );
  const hasSafetySquad = useMemo(
    () => squads.some((s) => s.role === 'sicherungstrupp' && s.status !== 'finished'),
    [squads]
  );
  const hasInteriorSquad = useMemo(
    () =>
      squads.some(
        (s) =>
          s.role !== 'sicherungstrupp' &&
          (s.status === 'inside' || s.status === 'at_target' || s.status === 'retreating')
      ),
    [squads]
  );

  const visibleSquads = useMemo(() => {
    if (statusFilter === 'active') return squads.filter((s) => s.status !== 'finished');
    if (statusFilter === 'finished') return squads.filter((s) => s.status === 'finished');
    return squads;
  }, [squads, statusFilter]);

  const incidentElapsed = incident
    ? formatDuration(Math.max(0, nowMs - new Date(incident.startedAtIso).getTime()))
    : '00:00';

  const effectiveClockedInAt = rpUser
    ? rpUser.clockedIn
      ? rpUser.clockedInAt
      : ''
    : cloudClockedInAt;
  const isDutyClockedIn = Boolean(effectiveClockedInAt);
  const clockedInStartMs = effectiveClockedInAt ? new Date(effectiveClockedInAt).getTime() : NaN;
  const activeDutyElapsedLabel = Number.isFinite(clockedInStartMs)
    ? formatDuration(Math.max(0, nowMs - clockedInStartMs))
    : null;
  const lastDutyElapsedLabel =
    !activeDutyElapsedLabel && lastDutyDurationMs !== null
      ? formatDuration(lastDutyDurationMs)
      : null;

  const selectTab = (tab: ActiveTab) => {
    if (
      (tab === 'admin' || tab === 'admin_vehicles' || tab === 'create_user') &&
      !isAdminOrHigher(rpUser?.role)
    ) {
      return;
    }
    if (tab === 'pruefungsablage' && !hasExamArchiveAccess(rpUser?.role, rpUser?.rpName)) {
      return;
    }
    if (
      (tab === 'sg1_ablage' ||
        tab === 'sg1_listen' ||
        tab === 'sg1_protokoll' ||
        tab === 'sg1_ticker' ||
        tab === 'pruefungen_bearbeiten') &&
      !hasSg1Access(rpUser?.role, rpUser?.sgMemberships)
    ) {
      return;
    }
    if (
      tab === 'urkundengenerator' &&
      !hasSg1Access(rpUser?.role, rpUser?.sgMemberships) &&
      !hasSg2Access(rpUser?.role, rpUser?.sgMemberships)
    ) {
      return;
    }
    if (
      (tab === 'einstellungstest_bearbeiten' ||
        tab === 'einstellungstest_bewerten' ||
        tab === 'sg2_temp_accounts' ||
        tab === 'sg_chat' ||
        tab === 'training_ticker') &&
      !hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships)
    ) {
      return;
    }
    if (
      (tab === 'befoerderungsurkunden' ||
        tab === 'verleihungsurkunden' ||
        tab === 'verdienstabzeichen' ||
        tab === 'zulassungen') &&
      !hasSg2Access(rpUser?.role, rpUser?.sgMemberships)
    ) {
      return;
    }
    setActivePortal('bf');
    setActiveTab(tab);
    const matchedItem = NAV_ITEMS.find((item) => item.key === tab);
    const matchedGroup = matchedItem?.group;
    if (matchedGroup) {
      const siblings =
        matchedItem?.section === 'verwaltung' ? BF_RIGHT_GROUP_ORDER : BF_LEFT_GROUP_ORDER;
      setOpenNavGroups((prev) => {
        const next: Partial<Record<NavGroupId, boolean>> = { ...prev };
        for (const sib of siblings) next[sib] = false;
        next[matchedGroup] = true;
        return next;
      });
      if (matchedItem?.section === 'verwaltung') {
        setApplicantGroupOpen(false);
      }
    } else if (matchedItem?.applicantReviewOnly) {
      setApplicantGroupOpen(true);
      setOpenNavGroups((prev) => {
        const next: Partial<Record<NavGroupId, boolean>> = { ...prev };
        for (const sib of BF_RIGHT_GROUP_ORDER) next[sib] = false;
        return next;
      });
    }
    setMobileMenuOpen(false);
    if ((tab === 'monitor' || tab === 'home') && rpToken) {
      void refreshSharedAsuState(rpToken, true);
    }
  };

  const selectUkkTab = (tab: UkkTab) => {
    if ((tab === 'ukk_admin' || tab === 'ukk_admin_vehicles') && !isAdminOrHigher(rpUser?.role)) {
      return;
    }
    if (
      tab === 'ukk_training_ticker' &&
      !hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships)
    ) {
      return;
    }
    setActivePortal('ukk');
    setUkkTab(tab);
    const matchedItem = UKK_NAV_ITEMS.find((item) => item.key === tab);
    const matchedGroup = matchedItem?.group;
    if (matchedGroup) {
      const siblings =
        matchedItem?.section === 'verwaltung' ? UKK_RIGHT_GROUP_ORDER : UKK_LEFT_GROUP_ORDER;
      setOpenNavGroups((prev) => {
        const next: Partial<Record<NavGroupId, boolean>> = { ...prev };
        for (const sib of siblings) next[sib] = false;
        next[matchedGroup] = true;
        return next;
      });
    }
    setMobileMenuOpen(false);
  };

  const openManualAtChapter = (chapterId?: string | null) => {
    setManualChapterId(chapterId || null);
    if (activePortal === 'ukk') {
      selectUkkTab('ukk_manual');
    } else {
      selectTab('manual');
    }
  };

  const handleJumpFromManual = (target: ManualJumpTarget) => {
    if (target.portal === 'ukk') {
      selectUkkTab(target.tab as UkkTab);
    } else {
      selectTab(target.tab as ActiveTab);
    }
  };

  useEffect(() => {
    const role = rpUser?.role;
    const sgs = rpUser?.sgMemberships;
    if (!role) return;
    if (
      ((activeTab === 'admin' || activeTab === 'admin_vehicles' || activeTab === 'create_user') &&
        !isAdminOrHigher(role)) ||
      (activeTab === 'pruefungsablage' && !hasExamArchiveAccess(role, rpUser?.rpName)) ||
      ((activeTab === 'sg1_ablage' ||
        activeTab === 'sg1_listen' ||
        activeTab === 'sg1_protokoll' ||
        activeTab === 'sg1_ticker' ||
        activeTab === 'pruefungen_bearbeiten') &&
        !hasSg1Access(role, sgs)) ||
      (activeTab === 'urkundengenerator' &&
        !hasSg1Access(role, sgs) &&
        !hasSg2Access(role, sgs)) ||
      ((activeTab === 'einstellungstest_bearbeiten' ||
        activeTab === 'einstellungstest_bewerten' ||
        activeTab === 'sg2_temp_accounts' ||
        activeTab === 'sg_chat' ||
        activeTab === 'training_ticker') &&
        !hasApplicantReviewAccess(role, sgs)) ||
      ((activeTab === 'befoerderungsurkunden' ||
        activeTab === 'verleihungsurkunden' ||
        activeTab === 'verdienstabzeichen' ||
        activeTab === 'zulassungen') &&
        !hasSg2Access(role, sgs))
    ) {
      setActiveTab('home');
    }
    if (
      ((ukkTab === 'ukk_admin' || ukkTab === 'ukk_admin_vehicles') && !isAdminOrHigher(role)) ||
      (ukkTab === 'ukk_training_ticker' && !hasApplicantReviewAccess(role, sgs))
    ) {
      setUkkTab('ukk_home');
    }
  }, [rpUser?.role, rpUser?.rpName, rpSgKey, activeTab, ukkTab]);

  const togglePortal = () => {
    if (activePortal === 'bf') {
      setActivePortal('ukk');
      setUkkTab('ukk_home');
    } else {
      setActivePortal('bf');
      setActiveTab('home');
    }
    setOpenNavGroups({});
    setApplicantGroupOpen(false);
    setMobileMenuOpen(false);
  };

  const bfRegisteredUsers = useMemo(
    () => registeredUsers.filter((u) => isBfPortalOrg(u.org)),
    [registeredUsers]
  );
  const bfClockedInUsers = useMemo(
    () => clockedInUsers.filter((u) => isBfPortalOrg(u.org)),
    [clockedInUsers]
  );
  const ukkRegisteredUsers = useMemo(
    () => registeredUsers.filter((u) => normalizeUserOrg(u.org) === 'ukk'),
    [registeredUsers]
  );
  const ukkClockedInUsers = useMemo(
    () => clockedInUsers.filter((u) => normalizeUserOrg(u.org) === 'ukk'),
    [clockedInUsers]
  );

  const bfFirefighters = useMemo(
    () => firefighters.filter((f) => isBfPortalOrg(f.org)),
    [firefighters]
  );
  const ukkFirefighters = useMemo(
    () => firefighters.filter((f) => normalizeUserOrg(f.org) === 'ukk'),
    [firefighters]
  );

  const handleUsersChanged = () => {
    if (rpToken) {
      void refreshRegisteredUsers(rpToken);
      void refreshClockedInUsers(rpToken);
      void refreshWeeklyDuty(rpToken, true);
      void refreshCurrentRpUser(rpToken);
      if (hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships)) {
        void refreshApplicantExamSummary(rpToken);
      }
    }
    setAdminRefreshSignal((n) => n + 1);
  };

  const UPDATE_ACCENT_CLASSES: Record<AppUpdateEntry['accent'], string> = {
    amber: 'text-amber-600 dark:text-amber-400',
    rose: 'text-rose-600 dark:text-rose-400',
    sky: 'text-sky-600 dark:text-sky-400',
    emerald: 'text-emerald-600 dark:text-emerald-400',
  };

  const userHasSg1 = hasSg1Access(rpUser?.role, rpUser?.sgMemberships);
  const userHasSg2 = hasSg2Access(rpUser?.role, rpUser?.sgMemberships);
  const userHasApplicantReview = hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships);

  const visibleNavItems = NAV_ITEMS.filter(
    (item) =>
      (!item.adminOnly || isAdminOrHigher(rpUser?.role)) &&
      (!item.superAdminOnly || hasExamArchiveAccess(rpUser?.role, rpUser?.rpName)) &&
      (!item.sg1Only || userHasSg1) &&
      (!item.sg2Only || userHasSg2) &&
      (!item.sg1OrSg2Only || userHasSg1 || userHasSg2) &&
      (!item.sgAnyOnly || userHasApplicantReview) &&
      (!item.applicantReviewOnly || userHasApplicantReview)
  ).map((item) => {
    if (item.key === 'pruefungen' && !userHasSg1) {
      return { ...item, group: undefined };
    }
    if (item.key === 'urkundengenerator' && !userHasSg1 && userHasSg2) {
      return { ...item, group: 'sg2' as NavGroupId };
    }
    return item;
  });
  const visibleLeftNavItems = visibleNavItems.filter((item) => item.section === 'einsatz');
  const visibleRightNavItems = visibleNavItems.filter((item) => item.section === 'verwaltung');

  const visibleUkkNavItems = UKK_NAV_ITEMS.filter(
    (item) =>
      (!item.adminOnly || isAdminOrHigher(rpUser?.role)) &&
      (!item.sgAnyOnly || userHasApplicantReview)
  );
  const visibleUkkLeftNavItems = visibleUkkNavItems.filter((item) => item.section === 'einsatz');
  const visibleUkkRightNavItems = visibleUkkNavItems.filter((item) => item.section === 'verwaltung');

  const currentNavLabel =
    activePortal === 'ukk'
      ? ukkTab === 'ukk_colleague_streams'
        ? 'Stream'
        : visibleUkkNavItems.find((n) => n.key === ukkTab)?.label || 'Startseite UKK'
      : activeTab === 'colleague_streams'
      ? 'Stream'
      : visibleNavItems.find((n) => n.key === activeTab)?.label || 'Startseite';

  if (!authReady && !rpUser) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 flex flex-col">
        <FestiveTickerBanner />
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-xs font-mono text-slate-600 dark:text-slate-400">
            Berufsfeuerwehr Köln und Unfallklinikum Köln wird initialisiert...
          </div>
        </div>
      </div>
    );
  }

  const isChristmasStartTickerPaused = (() => {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Europe/Berlin',
        month: 'numeric',
        day: 'numeric',
      }).formatToParts(new Date(nowMs));
      const month = Number(parts.find((p) => p.type === 'month')?.value);
      const day = Number(parts.find((p) => p.type === 'day')?.value);
      return month === 12 && day >= 23 && day < 27;
    } catch {
      const d = new Date(nowMs);
      return d.getMonth() === 11 && d.getDate() >= 23 && d.getDate() < 27;
    }
  })();

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col">
        <FestiveTickerBanner />
        <div className="max-w-5xl w-full mx-auto px-6 pt-4 space-y-3">
          <ChristmasHeroBanner />
          <RaffleLoginTeaser />
          <section className="rounded-xl border border-amber-500/40 bg-white dark:bg-slate-900/90 px-5 py-4 space-y-2.5 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Aktuelles Update · {APP_UPDATES_META.version}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {APP_UPDATES_META.label}
                </span>
                <PWAInstallButton
                  compact
                  label="App herunterladen"
                  className="!border-sky-500/70 !bg-sky-600 hover:!bg-sky-500 !text-white"
                />
                <button
                  type="button"
                  onClick={toggleTheme}
                  title={theme === 'dark' ? 'Zum hellen Modus wechseln' : 'Zum dunklen Modus wechseln'}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-sans font-medium text-slate-700 dark:text-slate-200 transition-colors"
                >
                  {theme === 'dark' ? (
                    <>
                      <Sun className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>Hell</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5 text-slate-600" />
                      <span>Dunkel</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5 text-xs text-slate-700 dark:text-slate-200">
              {APP_UPDATE_ITEMS.slice(0, 2).map((item) => (
                <li
                  key={item.id}
                  className={`flex items-start gap-2 ${item.wide ? 'sm:col-span-2' : ''}`}
                >
                  <span className={`${UPDATE_ACCENT_CLASSES[item.accent]} font-bold shrink-0`}>
                    •
                  </span>
                  <span>
                    <strong className="text-slate-900 dark:text-white">{item.title}</strong> {item.description}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          {!isChristmasStartTickerPaused && (
            <div className="mt-3">
              <LoginTrainingTickerBanner />
            </div>
          )}
        </div>
        <div className="flex-1 flex flex-col">
          <RpLoginModal
            fullScreenGate
            authError={authError}
            onSuccess={(token, nextRpUser) => void handleRpLoginSuccess(token, nextRpUser)}
            onGoogleSync={() => void handleGoogleSync()}
          />
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  if (rpUser?.isTemporary && rpToken) {
    const isRdApplicant =
      rpUser.applicantTrack === 'rettungsdienst' ||
      (!rpUser.applicantTrack && isRdOrg(rpUser.org));
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
        <FestiveTickerBanner />
        <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 sticky top-0 z-30">
          <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
                  isRdApplicant
                    ? 'bg-rose-500/15 border-rose-500/35'
                    : 'bg-sky-500/15 border-sky-500/35'
                }`}
              >
                <GraduationCap
                  className={`w-5 h-5 ${
                    isRdApplicant
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-sky-600 dark:text-sky-400'
                  }`}
                />
              </div>
              <div className="min-w-0">
                <div
                  className={`text-[11px] font-mono uppercase tracking-wider ${
                    isRdApplicant
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-sky-600 dark:text-sky-400'
                  }`}
                >
                  Temporärer Zugang · {getUserOrgLabel(rpUser.org)}
                </div>
                <div className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  {rpUser.rpName}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton
                compact
                label="App herunterladen"
                className="!border-sky-500/70 !bg-sky-600 hover:!bg-sky-500 !text-white"
              />
              <button
                type="button"
                onClick={() => window.location.reload()}
                title="Ansicht neu laden (bleibt eingeloggt)"
                aria-label="Ansicht neu laden"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors"
              >
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                ) : (
                  <Moon className="w-3.5 h-3.5 text-slate-600" />
                )}
                <span className="hidden sm:inline">{theme === 'dark' ? 'Hell' : 'Dunkel'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleAuthAction()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Abmelden</span>
              </button>
            </div>
          </div>
        </header>
        <main className="flex-1 max-w-5xl w-full mx-auto px-5 py-6 space-y-5">
          {/* Navigation für temporäre Konten: Einstellungstest + alle 3 Ausbildungsräume */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2">
            <button
              type="button"
              onClick={() => setTempActiveView('exams')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                tempActiveView === 'exams'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>Einstellungstest</span>
            </button>
            {(
              [
                ['raum_1', 'Ausbildungsraum 1'],
                ['raum_2', 'Ausbildungsraum 2'],
                ['raum_3', 'Ausbildungsraum 3'],
              ] as const
            ).map(([rId, label]) => {
              const summary = trainingRoomSummaries.find((s) => s.roomId === rId);
              const isSelected = tempActiveView === rId;
              return (
                <button
                  key={rId}
                  type="button"
                  onClick={() => setTempActiveView(rId)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Monitor className="w-4 h-4" />
                  <span>{label}</span>
                  {summary?.isLive ? (
                    <span
                      className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        isSelected
                          ? 'bg-red-600 text-white'
                          : 'bg-red-500/15 text-red-600 dark:text-red-400'
                      }`}
                    >
                      LIVE · {summary.participantCount}
                    </span>
                  ) : summary && summary.participantCount > 0 ? (
                    <span className="font-mono text-[10px] opacity-80">
                      ({summary.participantCount})
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {tempActiveView === 'exams' ? (
            <>
              <div
                className={`rounded-xl border px-4 py-3.5 flex flex-wrap items-start justify-between gap-3 ${
                  isRdApplicant
                    ? 'border-rose-300 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/35'
                    : 'border-sky-300 dark:border-sky-800/70 bg-sky-50 dark:bg-sky-950/35'
                }`}
              >
                <div className="space-y-1">
                  <div
                    className={`text-xs font-semibold ${
                      isRdApplicant
                        ? 'text-rose-900 dark:text-rose-200'
                        : 'text-sky-900 dark:text-sky-200'
                    }`}
                  >
                    {isRdApplicant
                      ? 'Rettungsdienst Mitarbeiter · Einstellungstest Rettungsdienst'
                      : 'Dualer Mitarbeiter · Einstellungstest Berufsfeuerwehr Köln'}
                  </div>
                  <p
                    className={`text-xs leading-relaxed max-w-3xl ${
                      isRdApplicant
                        ? 'text-rose-800 dark:text-rose-300'
                        : 'text-sky-800 dark:text-sky-300'
                    }`}
                  >
                    {isRdApplicant ? (
                      <>
                        Hier absolvierst du den <strong>Einstellungstest Rettungsdienst</strong> direkt im internen Prüfungsmodul. Mehrere Bewerber können sich gleichzeitig mit demselben Testzugang anmelden – bitte trage im Test deinen eigenen <strong>Vor- und Nachnamen</strong> ein.
                      </>
                    ) : (
                      <>
                        Hier absolvierst du den <strong>Einstellungstest der Berufsfeuerwehr Köln</strong> direkt im internen Prüfungsmodul. Mehrere Bewerber können sich gleichzeitig mit demselben Testzugang anmelden – bitte trage im Test deinen eigenen <strong>Vor- und Nachnamen</strong> sowie deine <strong>Ticketnummer</strong> ein.
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void refreshCurrentRpUser(rpToken)}
                  className={`px-3 py-1.5 rounded-lg border bg-white dark:bg-slate-900 text-xs font-medium transition-colors shrink-0 ${
                    isRdApplicant
                      ? 'border-rose-400/60 hover:bg-rose-100 dark:hover:bg-rose-900/40 text-rose-800 dark:text-rose-200'
                      : 'border-sky-400/60 hover:bg-sky-100 dark:hover:bg-sky-900/40 text-sky-800 dark:text-sky-200'
                  }`}
                >
                  Freischaltung prüfen
                </button>
              </div>
              <ExamsView
                rpToken={rpToken}
                rpUser={rpUser}
                refreshSignal={examsRefreshSignal}
                initialSubTab="take"
              />
            </>
          ) : (
            <TrainingRoomView
              roomId={tempActiveView}
              rpToken={rpToken}
              rpUser={rpUser}
              nowMs={nowMs}
              roomSummaries={trainingRoomSummaries}
              allowedRoomIds={['raum_1', 'raum_2', 'raum_3']}
              onRoomSummariesChange={setTrainingRoomSummaries}
              onSelectRoom={(nextRoom) => {
                if (nextRoom === 'raum_1' || nextRoom === 'raum_2' || nextRoom === 'raum_3') {
                  setTempActiveView(nextRoom);
                }
              }}
            />
          )}
        </main>
      </div>
    );
  }

  const renderCollapsibleNav = <K extends string>(
    items: NavItemDef<K>[],
    groupOrder: NavGroupId[],
    currentKey: K,
    onSelect: (key: K) => void,
    portalVariant: 'bf' | 'ukk'
  ) => {
    const pinnedItems = items.filter((item) => !item.group);
    const pinnedApplicantItems = pinnedItems.filter((item) => item.applicantReviewOnly);
    const pinnedRegularItems = pinnedItems.filter((item) => !item.applicantReviewOnly);
    const renderItemButton = (item: NavItemDef<K>, nested: boolean) => {
      const Icon = item.icon;
      const isActive = currentKey === item.key;
      const isEvalItem = item.key === 'einstellungstest_bewerten';
      const activeClasses =
        portalVariant === 'bf'
          ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-950 dark:text-white'
          : 'bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800/60 text-rose-950 dark:text-white';
      const activeIconColor = item.superAdminOnly
        ? 'text-violet-600 dark:text-violet-400'
        : item.applicantReviewOnly
        ? 'text-emerald-600 dark:text-emerald-400'
        : portalVariant === 'bf'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-rose-600 dark:text-rose-400';
      const inactiveIconColor = item.superAdminOnly
        ? 'text-violet-500 dark:text-violet-400/80'
        : item.applicantReviewOnly
        ? 'text-emerald-600/85 dark:text-emerald-400/85'
        : 'text-slate-500 dark:text-slate-500';

      return (
        <button
          key={item.key}
          type="button"
          onClick={() => onSelect(item.key)}
          className={`w-full flex items-center justify-between gap-2 ${
            nested ? 'px-2.5 py-2 text-[13px]' : 'px-3 py-2 text-[13px]'
          } rounded-lg font-medium transition-colors text-left ${
            isActive
              ? activeClasses
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Icon className={`w-4 h-4 shrink-0 ${isActive ? activeIconColor : inactiveIconColor}`} />
            <span className="min-w-0 flex flex-col">
              <span className="truncate leading-tight">{item.label}</span>
              {isEvalItem && (
                <span
                  className={`text-[10px] font-mono tabular-nums leading-tight mt-0.5 truncate ${
                    applicantExamSummary.pendingCount > 0
                      ? 'text-amber-700 dark:text-amber-300 font-semibold'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {applicantExamSummary.pendingCount > 0
                    ? `${applicantExamSummary.totalSubmittedCount} abgegeben · ${applicantExamSummary.pendingCount} offen`
                    : `${applicantExamSummary.totalSubmittedCount} aktuell abgegeben`}
                </span>
              )}
            </span>
          </span>
          {item.key === 'monitor' && (openIncidents.length > 0 || activeSquads.length > 0) && (
            <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
              {activeSquads.length > 0 ? activeSquads.length : openIncidents.length}
            </span>
          )}
          {item.key === 'sg1_ticker' &&
            sg1Ticker.items.filter((t) => t.isActive).length > 0 && (
              <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 tabular-nums shrink-0">
                {sg1Ticker.items.filter((t) => t.isActive).length}
              </span>
            )}
          {isEvalItem && (
            <span
              title={`Aktuell abgegeben: ${applicantExamSummary.totalSubmittedCount} (davon ${applicantExamSummary.pendingCount} offen zur Bewertung)`}
              className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded tabular-nums shrink-0 ${
                applicantExamSummary.pendingCount > 0
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40'
                  : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border border-emerald-500/30'
              }`}
            >
              {applicantExamSummary.totalSubmittedCount}
            </span>
          )}
          {item.key === 'sg2_temp_accounts' &&
            applicantExamSummary.temporaryAccountsCount > 0 && (
              <span
                title={`${applicantExamSummary.temporaryAccountsCount} temporäre Bewerber-Konten warten auf Freischaltung`}
                className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 tabular-nums shrink-0"
              >
                {applicantExamSummary.temporaryAccountsCount}
              </span>
            )}
          {(() => {
            const roomMatch: TrainingRoomId | null = TAB_TO_ROOM_ID[item.key] || null;
            if (!roomMatch) return null;
            const summary = trainingRoomSummaries.find((r) => r.roomId === roomMatch);
            if (!summary || (!summary.isLive && summary.participantCount === 0)) return null;
            return summary.isLive ? (
              <span
                title={`Live-Ausbildung aktiv (${summary.presenterName || 'Ausbilder'}) · ${summary.participantCount} Teilnehmer`}
                className="font-mono text-[10px] font-bold text-red-600 dark:text-red-400 tabular-nums shrink-0"
              >
                LIVE · {summary.participantCount}
              </span>
            ) : (
              <span
                title={`${summary.participantCount} Teilnehmer im Raum`}
                className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0"
              >
                {summary.participantCount}
              </span>
            );
          })()}
        </button>
      );
    };

    return (
      <div className="flex flex-col gap-1.5">
        {pinnedRegularItems.map((item) => renderItemButton(item, false))}

        {pinnedApplicantItems.length > 0 && (() => {
          const hasActiveApplicantItem = pinnedApplicantItems.some(
            (item) => item.key === currentKey
          );
          return (
            <div
              className={`rounded-lg border transition-colors ${
                hasActiveApplicantItem
                  ? 'border-emerald-500/50 bg-emerald-50/60 dark:bg-emerald-950/30'
                  : 'border-emerald-500/35 bg-emerald-50/40 dark:bg-emerald-950/20'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  const willOpen = !applicantGroupOpen;
                  setApplicantGroupOpen(willOpen);
                  if (willOpen) {
                    setOpenNavGroups((prev) => {
                      const next: Partial<Record<NavGroupId, boolean>> = { ...prev };
                      for (const sib of groupOrder) next[sib] = false;
                      return next;
                    });
                  }
                }}
                aria-expanded={applicantGroupOpen}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-left rounded-lg transition-colors hover:bg-emerald-100/60 dark:hover:bg-emerald-900/30"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {applicantGroupOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
                  )}
                  <span className="shrink-0 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold tracking-tight whitespace-nowrap bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                    SG 1–3
                  </span>
                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    Einstellungstest
                  </span>
                </span>
                <span
                  title={`Aktuell abgegeben: ${applicantExamSummary.totalSubmittedCount} (${applicantExamSummary.pendingCount} offen)`}
                  className="font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0"
                >
                  {applicantExamSummary.totalSubmittedCount} abg.
                </span>
              </button>
              {applicantGroupOpen && (
                <div className="px-1.5 pb-1.5 pt-0.5 flex flex-col gap-0.5 border-t border-emerald-500/20">
                  {pinnedApplicantItems.map((item) => renderItemButton(item, true))}
                </div>
              )}
            </div>
          );
        })()}

        {groupOrder.map((groupId) => {
          const groupItems = items.filter((item) => item.group === groupId);
          if (groupItems.length === 0) return null;
          const meta = NAV_GROUPS[groupId];
          const isOpen = Boolean(openNavGroups[groupId]);
          const hasActiveItem = groupItems.some((item) => item.key === currentKey);
          const hasMonitorCount =
            groupItems.some((item) => item.key === 'monitor') &&
            (openIncidents.length > 0 || activeSquads.length > 0);
          const groupLiveRoomCount = groupItems.reduce((acc, item) => {
            const roomId = TAB_TO_ROOM_ID[item.key];
            if (!roomId) return acc;
            const summary = trainingRoomSummaries.find((r) => r.roomId === roomId);
            return acc + (summary?.isLive ? 1 : 0);
          }, 0);

          return (
            <div
              key={groupId}
              className={`rounded-lg border transition-colors ${
                hasActiveItem
                  ? portalVariant === 'bf'
                    ? 'border-amber-500/40 bg-amber-50/40 dark:bg-slate-900/50'
                    : 'border-rose-500/40 bg-rose-50/40 dark:bg-rose-950/20'
                  : 'border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/35'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleNavGroup(groupId, groupOrder)}
                aria-expanded={isOpen}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-left rounded-lg transition-colors hover:bg-slate-100/90 dark:hover:bg-slate-800/60"
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  {isOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                  )}
                  {meta.sgTag && (
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold tracking-tight whitespace-nowrap ${
                        meta.sgTag.startsWith('SG 1')
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                          : meta.sgTag.startsWith('SG 2')
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                      }`}
                    >
                      {meta.sgTag}
                    </span>
                  )}
                  <span
                    className={`text-xs font-semibold truncate ${
                      hasActiveItem
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {meta.label}
                  </span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  {groupLiveRoomCount > 0 && !isOpen && (
                    <span
                      title={`${groupLiveRoomCount} Live-Übertragung aktiv`}
                      className="font-mono text-[10px] font-bold text-red-600 dark:text-red-400 tabular-nums"
                    >
                      LIVE
                    </span>
                  )}
                  {hasMonitorCount && !isOpen && (
                    <span className="font-mono text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {activeSquads.length > 0 ? activeSquads.length : openIncidents.length}
                    </span>
                  )}
                  {hasActiveItem && !isOpen && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        portalVariant === 'bf' ? 'bg-amber-500' : 'bg-rose-500'
                      }`}
                    />
                  )}
                  <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                    {groupItems.length}
                  </span>
                </span>
              </button>

              {isOpen && (
                <div className="px-1.5 pb-1.5 pt-0.5 flex flex-col gap-0.5 border-t border-slate-200/70 dark:border-slate-800/70">
                  {groupItems.map((item) => renderItemButton(item, true))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <FestiveTickerBanner />
      <div className="flex-1 flex min-w-0">
      {/* Left Vertical Sidebar: Einsatzdienst (links) */}
      <aside className="no-print hidden md:flex md:flex-col md:w-60 xl:w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 sticky top-20 h-[calc(100vh-5rem)]">
        <div className="px-5 h-16 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          {activePortal === 'bf' ? (
            <button
              type="button"
              onClick={() => selectTab('home')}
              className="text-left group"
            >
              <div className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors whitespace-nowrap leading-tight">
                BF Verwaltung
              </div>
              <div className="text-[11px] font-medium text-amber-600 dark:text-amber-400/90 leading-tight mt-0.5">
                Berufsfeuerwehr Köln
              </div>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => selectUkkTab('ukk_home')}
              className="flex items-center gap-2.5 text-left group min-w-0"
            >
              <UkkLogo variant="mark" className="w-8 h-8 shrink-0" />
              <div className="min-w-0">
                <div className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white group-hover:text-[#C8102E] dark:group-hover:text-rose-400 transition-colors leading-tight truncate">
                  UKK Verwaltung
                </div>
                <div className="text-[11px] font-medium text-[#C8102E] dark:text-rose-400 leading-tight mt-0.5 truncate">
                  Unfallkliniken Köln
                </div>
              </div>
            </button>
          )}
        </div>

        <nav className="flex-1 px-2.5 py-3 overflow-y-auto space-y-2.5" aria-label="Einsatzdienst-Navigation">
          <button
            type="button"
            onClick={() =>
              activePortal === 'ukk'
                ? selectUkkTab('ukk_colleague_streams')
                : selectTab('colleague_streams')
            }
            title="Stream öffnen & eigenen Stream-Link einkopieren"
            className={`w-full inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-bold transition-colors shadow-sm ${
              (activePortal === 'bf' && activeTab === 'colleague_streams') ||
              (activePortal === 'ukk' && ukkTab === 'ukk_colleague_streams')
                ? 'border-red-300 bg-red-700 text-white ring-2 ring-red-400/70'
                : 'border-red-400/90 bg-red-600 hover:bg-red-500 text-white shadow-red-600/25'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" aria-hidden="true" />
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Stream</span>
            </span>
            {colleagueStreamsCount > 0 && (
              <span className="font-mono text-[11px] font-bold text-white/95 shrink-0">
                ({colleagueStreamsCount})
              </span>
            )}
          </button>
          {activePortal === 'bf'
            ? renderCollapsibleNav(visibleLeftNavItems, BF_LEFT_GROUP_ORDER, activeTab, selectTab, 'bf')
            : renderCollapsibleNav(visibleUkkLeftNavItems, UKK_LEFT_GROUP_ORDER, ukkTab, selectUkkTab, 'ukk')}
          {userHasApplicantReview && rpToken && !rpUser?.isTemporary && (
            <SidebarTrainingTickerComposer
              rpToken={rpToken}
              rpUser={rpUser}
              portalVariant={activePortal}
              onOpenManager={() =>
                activePortal === 'bf'
                  ? selectTab('training_ticker')
                  : selectUkkTab('ukk_training_ticker')
              }
            />
          )}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
            {rpUser
              ? `RP: ${rpUser.rpName} · ${getUserOrgShortLabel(rpUser.org)}${
                  rpUser.role !== 'user' ? ` · ${getUserRoleLabel(rpUser.role)}` : ''
                }`
              : isCloudMode
              ? `Sync: ${user?.email}`
              : 'Modus: Lokalspeicher'}
          </div>
          {rpUser && Array.isArray(rpUser.sgMemberships) && rpUser.sgMemberships.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {rpUser.sgMemberships.map((sg) => (
                <span
                  key={sg}
                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                    sg === 'sg1'
                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/35'
                      : sg === 'sg2'
                      ? 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/35'
                      : 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/35'
                  }`}
                >
                  {getSgMembershipLabel(sg)}
                </span>
              ))}
            </div>
          )}
          {rpUser && !rpUser.isTemporary && (
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-mono text-slate-600 dark:text-slate-400 truncate">
                DNr.:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {rpUser.serviceNumber || '—'}
                </strong>
              </span>
              <button
                type="button"
                onClick={openServiceNumberModal}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400 hover:underline shrink-0"
                title="Eigene Dienstnummer bearbeiten"
              >
                <Pencil className="w-3 h-3" />
                <span>Bearbeiten</span>
              </button>
            </div>
          )}
          {(rpUser || isCloudMode) && (
            <button
              type="button"
              disabled={dutyLoading}
              onClick={(e) =>
                void (isDutyClockedIn ? handleClockOut() : handleClockIn(e.currentTarget))
              }
              className={`w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                isDutyClockedIn
                  ? 'border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'
                  : 'border-amber-600/70 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-200'
              }`}
            >
              <span>{isDutyClockedIn ? 'Ausstempeln (Im Dienst)' : 'Einstempeln'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleAuthAction()}
            disabled={!authReady}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors"
          >
            {user || rpUser ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
            <span>{user || rpUser ? 'Abmelden' : 'RP-Login'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-slate-50 dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800 flex flex-col h-full">
            <div className="px-5 h-14 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => (activePortal === 'bf' ? selectTab('home') : selectUkkTab('ukk_home'))}
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                {activePortal === 'bf' ? 'BF Verwaltung' : 'UKK Verwaltung'}
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                aria-label="Menü schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 flex flex-col gap-2 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  if (activePortal === 'ukk') {
                    selectUkkTab('ukk_colleague_streams');
                  } else {
                    selectTab('colleague_streams');
                  }
                  setMobileMenuOpen(false);
                }}
                title="Stream öffnen & eigenen Stream-Link einkopieren"
                className={`w-full inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-bold transition-colors shadow-sm ${
                  (activePortal === 'bf' && activeTab === 'colleague_streams') ||
                  (activePortal === 'ukk' && ukkTab === 'ukk_colleague_streams')
                    ? 'border-red-300 bg-red-700 text-white ring-2 ring-red-400/70'
                    : 'border-red-400/90 bg-red-600 hover:bg-red-500 text-white shadow-red-600/25'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse shrink-0" aria-hidden="true" />
                  <Radio className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Stream</span>
                </span>
                {colleagueStreamsCount > 0 && (
                  <span className="font-mono text-[11px] font-bold text-white/95 shrink-0">
                    ({colleagueStreamsCount})
                  </span>
                )}
              </button>
              <div className="px-2 pt-1 pb-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400/90">
                Einsatzdienst
              </div>
              {activePortal === 'bf'
                ? renderCollapsibleNav(visibleLeftNavItems, BF_LEFT_GROUP_ORDER, activeTab, selectTab, 'bf')
                : renderCollapsibleNav(visibleUkkLeftNavItems, UKK_LEFT_GROUP_ORDER, ukkTab, selectUkkTab, 'ukk')}

              {userHasApplicantReview && rpToken && !rpUser?.isTemporary && (
                <SidebarTrainingTickerComposer
                  rpToken={rpToken}
                  rpUser={rpUser}
                  portalVariant={activePortal}
                  onOpenManager={() =>
                    activePortal === 'bf'
                      ? selectTab('training_ticker')
                      : selectUkkTab('ukk_training_ticker')
                  }
                />
              )}

              <div className="mt-2 pt-3 border-t border-slate-200 dark:border-slate-800 px-2 pb-0.5 text-[11px] font-semibold text-sky-600 dark:text-sky-400/90">
                Verwaltung
              </div>
              {activePortal === 'bf'
                ? renderCollapsibleNav(visibleRightNavItems, BF_RIGHT_GROUP_ORDER, activeTab, selectTab, 'bf')
                : renderCollapsibleNav(visibleUkkRightNavItems, UKK_RIGHT_GROUP_ORDER, ukkTab, selectUkkTab, 'ukk')}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <PWAInstallButton fullWidth />
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-100 transition-colors"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Heller Modus</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-slate-600" />
                    <span>Dunkler Modus</span>
                  </>
                )}
              </button>
              {rpUser && !rpUser.isTemporary && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openServiceNumberModal();
                  }}
                  className="w-full inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200"
                >
                  <span className="font-mono truncate">
                    DNr.: {rpUser.serviceNumber || '—'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium shrink-0">
                    <Pencil className="w-3 h-3" />
                    <span>Ändern</span>
                  </span>
                </button>
              )}
              {(rpUser || isCloudMode) && (
                <button
                  type="button"
                  disabled={dutyLoading}
                  onClick={(e) =>
                    void (isDutyClockedIn ? handleClockOut() : handleClockIn(e.currentTarget))
                  }
                  className={`w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    isDutyClockedIn
                      ? 'border-emerald-600/60 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                      : 'border-amber-500/70 dark:border-amber-600/70 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <span>{isDutyClockedIn ? 'Ausstempeln (Im Dienst)' : 'Einstempeln'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleAuthAction()}
                disabled={!authReady}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                {user || rpUser ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
                <span>{user || rpUser ? 'Abmelden' : 'RP-Login'}</span>
              </button>
            </div>
            <CoffeeCounterMug storageScope={rpUser?.id || user?.email || 'default'} />
          </aside>
        </div>
      )}

      {/* Right Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-[calc(100vh-5rem)]">
        {/* Minimal Contextual Top Bar */}
        <header className="no-print border-b border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-950/95 sticky top-20 z-30">
          <div className="max-w-[1200px] mx-auto px-6 h-14 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="md:hidden p-2 -ml-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900"
                aria-label="Menü öffnen"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 truncate">
                <button
                  type="button"
                  onClick={() => (activePortal === 'bf' ? selectTab('home') : selectUkkTab('ukk_home'))}
                  className="hover:text-slate-950 dark:hover:text-white transition-colors"
                >
                  {activePortal === 'bf' ? 'BF Verwaltung' : 'UKK Verwaltung'}
                </button>
                {((activePortal === 'bf' && activeTab !== 'home') ||
                  (activePortal === 'ukk' && ukkTab !== 'ukk_home')) && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span className="text-slate-900 dark:text-slate-100 font-medium">{currentNavLabel}</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3.5 text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums shrink-0">
              {(() => {
                const myActiveAlarm = rpUser
                  ? dispatchAlarms.find(
                      (a) => a.status === 'active' && isAlarmTargetingUser(a, rpUser)
                    )
                  : undefined;
                if (!myActiveAlarm) return null;
                const acked = isAlarmAckedByUser(myActiveAlarm, rpUser);
                return (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveFmeAlert({ alarm: myActiveAlarm, isTestMode: false })
                    }
                    title="Aktive Funkmeldeempfänger-Meldung erneut öffnen"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-sans font-semibold transition-colors whitespace-nowrap ${
                      acked
                        ? 'border-amber-600/60 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                        : 'border-red-500 bg-red-600 text-white hover:bg-red-500'
                    }`}
                  >
                    <BellRing className="w-3.5 h-3.5 shrink-0" />
                    <span className="max-w-[140px] truncate">
                      FME: {myActiveAlarm.keyword.split(' · ')[0]}
                    </span>
                  </button>
                );
              })()}
              {activeDutyElapsedLabel && (
                <div className="inline-flex items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400"
                    title="Aktuelle eingestempelte Dienstzeit"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                    <span>Eingestempelt {activeDutyElapsedLabel}</span>
                  </span>
                  <button
                    type="button"
                    disabled={dutyLoading}
                    onClick={() => void handleClockOut()}
                    className="px-2 py-0.5 rounded border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 disabled:opacity-60 text-[10px] font-sans font-medium text-emerald-800 dark:text-emerald-200 transition-colors"
                  >
                    Ausstempeln
                  </button>
                </div>
              )}
              {lastDutyElapsedLabel && (
                <span
                  className="text-[11px] text-slate-600 dark:text-slate-400"
                  title="Dauer der letzten eingestempelten Schicht"
                >
                  Dienstzeit {lastDutyElapsedLabel}
                </span>
              )}
              {(openIncidents.length > 0 || incident) && (
                <button
                  type="button"
                  onClick={() => selectTab('monitor')}
                  title="Laufenden Atemschutzeinsatz (ASÜ) direkt öffnen"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-amber-500/60 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-[11px] font-sans font-semibold text-amber-800 dark:text-amber-200 transition-colors whitespace-nowrap"
                >
                  <Activity className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    ASÜ: {incident?.incidentNumber || openIncidents[0]?.incident.incidentNumber}
                    {incident ? ` · ${incidentElapsed}` : ''}
                    {openIncidents.length > 1 ? ` (+${openIncidents.length - 1})` : ''}
                  </span>
                </button>
              )}
              <span className="hidden lg:inline">{new Date(nowMs).toLocaleTimeString('de-DE')}</span>
              <PWAInstallButton
                compact
                label="App herunterladen"
                className="!border-sky-500/70 !bg-sky-600 hover:!bg-sky-500 !text-white"
              />
              <button
                type="button"
                onClick={() =>
                  activePortal === 'ukk'
                    ? selectUkkTab('ukk_organigramm')
                    : selectTab('organigramm')
                }
                title="Organigramm & Ansprechpartner direkt öffnen"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-sans font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  (activePortal === 'bf' && activeTab === 'organigramm') ||
                  (activePortal === 'ukk' && ukkTab === 'ukk_organigramm')
                    ? 'border-red-500/80 bg-red-600 text-white'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Network className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Organigramm</span>
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                title="Ansicht neu laden (bleibt eingeloggt)"
                aria-label="Ansicht neu laden"
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-[11px] font-sans font-medium text-slate-700 dark:text-slate-200 transition-colors shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => openManualAtChapter(null)}
                title="Benutzerhandbuch & Schritt-für-Schritt-Anleitungen öffnen"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-sans font-medium transition-colors whitespace-nowrap shrink-0 ${
                  (activePortal === 'bf' && activeTab === 'manual') ||
                  (activePortal === 'ukk' && ukkTab === 'ukk_manual')
                    ? 'border-amber-500/70 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="hidden sm:inline">Handbuch</span>
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'Zum hellen Modus wechseln' : 'Zum dunklen Modus wechseln'}
                aria-label={theme === 'dark' ? 'Zum hellen Modus wechseln' : 'Zum dunklen Modus wechseln'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-[11px] font-sans font-medium text-slate-700 dark:text-slate-200 transition-colors"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span className="hidden sm:inline">Hell</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-slate-700" />
                    <span className="hidden sm:inline">Dunkel</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Portal-Wechselbutton + Gefahrgutdatenbank-Button + Ticker / WELT News */}
        <div className="no-print relative w-full pt-3">
          <div className="max-w-[1200px] mx-auto px-6 pb-2.5 min-[1960px]:pb-0 min-[1960px]:max-w-none min-[1960px]:px-0 min-[1960px]:absolute min-[1960px]:left-4 min-[1960px]:top-3 min-[1960px]:z-20 flex flex-row flex-wrap min-[1960px]:flex-col items-start gap-2">
            <button
              type="button"
              onClick={togglePortal}
              className={
                activePortal === 'bf'
                  ? 'w-[196px] inline-flex items-center justify-start gap-2.5 px-4 py-3 rounded-xl border border-rose-500/70 bg-rose-50 dark:bg-rose-950/85 hover:bg-rose-600 text-rose-800 dark:text-rose-100 hover:text-slate-950 dark:hover:text-white shadow-lg text-xs font-bold tracking-tight transition-colors whitespace-nowrap'
                  : 'w-[196px] inline-flex items-center justify-start gap-2.5 px-4 py-3 rounded-xl border border-amber-500/70 bg-amber-50 dark:bg-amber-950/85 hover:bg-amber-500 text-amber-800 dark:text-amber-100 hover:text-slate-950 shadow-lg text-xs font-bold tracking-tight transition-colors whitespace-nowrap'
              }
            >
              {activePortal === 'bf' ? (
                <>
                  <UkkLogo variant="mark" className="w-5 h-5 shrink-0" />
                  <span>UKK Verwaltung</span>
                </>
              ) : (
                <>
                  <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>BF Verwaltung</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                activePortal === 'ukk'
                  ? selectUkkTab('ukk_gefahrgut')
                  : selectTab('gefahrgut')
              }
              title="Gefahrgutdatenbank öffnen (Suche nach UN-Nummer, Stoffname oder ADR-Code)"
              className={`w-[196px] inline-flex items-center justify-start gap-2.5 px-3 py-2.5 rounded-xl border-2 border-black bg-[#F97316] hover:bg-orange-400 text-slate-950 shadow-lg text-xs font-extrabold tracking-tight transition-all whitespace-nowrap ${
                (activePortal === 'bf' && activeTab === 'gefahrgut') ||
                (activePortal === 'ukk' && ukkTab === 'ukk_gefahrgut')
                  ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-slate-50 dark:ring-offset-slate-950'
                  : ''
              }`}
            >
              <span
                aria-hidden="true"
                className="flex flex-col border border-black bg-orange-500 rounded-[2px] px-1 py-0.5 leading-none font-mono text-[8px] font-black text-black shrink-0"
              >
                <span className="border-b border-black pb-0.5">ADR</span>
                <span className="pt-0.5">UN</span>
              </span>
              <span className="flex flex-col items-start leading-tight">
                <span>Gefahrgutdatenbank</span>
                <span className="text-[9px] font-mono font-bold text-black/80 uppercase tracking-wider">
                  UN · ADR · GAMS
                </span>
              </span>
            </button>
          </div>

          {/* Interner SG 1 BF Update-Ticker: ausschließlich auf BF-Seite & streng sichtbar nur für Inhaber, Superadmin, Admin & Mitarbeiter SG 1 BF (auf Startseite über Weihnachten bis 27.12 pausiert) */}
          {activePortal === 'bf' &&
            userHasSg1 &&
            rpToken &&
            rpUser &&
            !(activeTab === 'home' && isChristmasStartTickerPaused) && (
              <div className="max-w-[1200px] w-full mx-auto px-6 pb-2.5">
                <Sg1UpdateTickerBar
                  ticker={sg1Ticker}
                  rpToken={rpToken}
                  onTickerUpdated={setSg1Ticker}
                  onOpenManager={() => selectTab('sg1_ticker')}
                />
              </div>
            )}

          {/* Inhaber-Rundnachricht-Eingabezeile auf der Startseite (nur für Rolle Inhaber sichtbar) */}
          {rpToken &&
            rpUser &&
            !rpUser.isTemporary &&
            isOwnerRole(rpUser.role) &&
            ((activePortal === 'bf' && activeTab === 'home') ||
              (activePortal === 'ukk' && ukkTab === 'ukk_home')) && (
              <div className="max-w-[1200px] w-full mx-auto px-6 pb-2.5">
                <OwnerBroadcastComposer
                  rpToken={rpToken}
                  activeBroadcast={activeOwnerBroadcast}
                  nowMs={nowMs}
                  onBroadcastSent={(broadcast) => handleIncomingOwnerBroadcast(broadcast)}
                  onBroadcastCleared={() => setActiveOwnerBroadcast(null)}
                />
              </div>
            )}

          {/* Wach-TV (GTA NRW RP Live-Rotation + n-tv Fallback) ÜBER dem Gewinnspiel auf BF- & UKK-Startseite */}
          {rpToken &&
            rpUser &&
            ((activePortal === 'bf' && activeTab === 'home') ||
              (activePortal === 'ukk' && ukkTab === 'ukk_home')) && (
              <div className="max-w-[1200px] w-full mx-auto px-6 space-y-3">
                <LiveTvPlayer
                  rpToken={rpToken}
                  rpUser={rpUser}
                  refreshSignal={liveTvRefreshSignal}
                />
                {!rpUser.isTemporary && (
                  <>
                    <CommunityRaffleBoard
                      rpToken={rpToken}
                      rpUser={rpUser}
                      registeredUsers={registeredUsers}
                      refreshSignal={raffleRefreshSignal}
                    />
                    <SgTodoBoard
                      rpToken={rpToken}
                      rpUser={rpUser}
                      refreshSignal={sgTodosRefreshSignal}
                    />
                  </>
                )}
              </div>
            )}
        </div>

        {/* Main Content Viewport */}
        <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 py-4 pb-20 space-y-6">
          {authError && (
            <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-800 dark:text-red-200 flex items-center justify-between">
              <span>{authError}</span>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="text-red-800 dark:text-red-300 underline"
              >
                Schließen
              </button>
            </div>
          )}

          {/* Active Mayday Emergency Banner */}
          {maydaySquads.length > 0 && (
            <div className="rounded-xl border border-red-500 bg-red-50 dark:bg-red-950/50 p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-red-800 dark:text-red-200 uppercase tracking-wide">
                    Atemschutznotfall (Mayday) aktiv — {maydaySquads.map((s) => s.callsign).join(', ')}
                  </div>
                  <p className="text-xs text-red-800 dark:text-red-200/80 mt-0.5">
                    Funkdisziplin einhalten · Sicherungstrupp unverzüglich zur Rettung entsenden · Standort & Restdruck dokumentieren.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {squads.some((s) => s.role === 'sicherungstrupp' && s.status === 'ready') && (
                  <button
                    type="button"
                    onClick={() => {
                      const sitru = squads.find(
                        (s) => s.role === 'sicherungstrupp' && s.status === 'ready'
                      );
                      if (sitru) void handleStartSquad(sitru.id);
                    }}
                    className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Sicherungstrupp jetzt einsetzen
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleResetAllMaydays()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 text-xs font-semibold text-emerald-800 dark:text-emerald-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Atemschutznotfall zurücksetzen</span>
                </button>
              </div>
            </div>
          )}

          {/* Ruhige 1-Zeilen-Orientierungshilfe auf Unterseiten mit Direktsprung ins Benutzerhandbuch */}
          {(() => {
            const currentTabKey = activePortal === 'ukk' ? ukkTab : activeTab;
            if (
              currentTabKey === 'home' ||
              currentTabKey === 'ukk_home' ||
              currentTabKey === 'manual' ||
              currentTabKey === 'ukk_manual'
            ) {
              return null;
            }
            const contextHelp = TAB_CONTEXT_HELP[currentTabKey];
            if (!contextHelp) return null;
            return (
              <div className="no-print rounded-lg border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-slate-300">{contextHelp.summary}</span>
                <button
                  type="button"
                  onClick={() => openManualAtChapter(contextHelp.manualChapterId)}
                  className={`inline-flex items-center gap-1.5 font-medium hover:underline whitespace-nowrap shrink-0 ${
                    activePortal === 'ukk'
                      ? 'text-[#C8102E] dark:text-rose-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Anleitung im Handbuch →</span>
                </button>
              </div>
            );
          })()}

          {activePortal === 'ukk' ? (
            <>
              {ukkTab === 'ukk_home' && (
                <UkkStartPageView
                  nowMs={nowMs}
                  rpUser={rpUser}
                  isCloudMode={isCloudMode}
                  userEmail={user?.email}
                  isDutyClockedIn={isDutyClockedIn}
                  dutyClockedInAt={effectiveClockedInAt}
                  clockedInUsers={ukkClockedInUsers}
                  allClockedInUsers={clockedInUsers}
                  dutyLoading={dutyLoading}
                  rdRoster={rdRoster}
                  ukkOrganigramm={ukkOrganigramm}
                  documentsCount={ukkDocuments.length}
                  onClockIn={(el) => void handleClockIn(el)}
                  onClockOut={() => void handleClockOut()}
                  onClockOutUser={
                    isAdminOrHigher(rpUser?.role) && rpToken ? handleAdminClockOutUser : undefined
                  }
                  onForceLogoutUser={
                    isAdminOrHigher(rpUser?.role) && rpToken ? handleAdminForceLogoutUser : undefined
                  }
                  onNavigate={(tab) => selectUkkTab(tab)}
                  onSwitchToBf={() => {
                    setActivePortal('bf');
                    setActiveTab('home');
                  }}
                />
              )}

              {ukkTab === 'ukk_manual' && (
                <UserManualView
                  rpUser={rpUser}
                  initialChapterId={manualChapterId}
                  onJumpToFeature={handleJumpFromManual}
                />
              )}

              {ukkTab === 'ukk_lagekarte_rd' && (
                <TacticalMapView
                  board="rd"
                  state={tacticalMapRd}
                  loading={tacticalMapLoading.rd}
                  vehicles={vehicles}
                  currentUserName={
                    rpUser
                      ? `${rpUser.rank ? `${rpUser.rank} ` : ''}${rpUser.rpName}`
                      : user?.email || 'Rettungsdienst'
                  }
                  onChangeState={(next, immediate) =>
                    handleChangeTacticalMap('rd', next, immediate)
                  }
                  onClearBoard={() => void handleClearTacticalMap('rd')}
                  onNavigateToCreateVehicle={() => selectTab('create_vehicle')}
                />
              )}

              {ukkTab === 'ukk_roster' && (
                <UkkRosterView
                  roster={rdRoster}
                  loading={rdRosterLoading}
                  rpUser={rpUser}
                  clockedInUsers={ukkClockedInUsers}
                  registeredUsers={ukkRegisteredUsers}
                  onAssignSlot={handleAssignRdSlot}
                  onUpdateMeta={handleUpdateRdRosterMeta}
                  onClearAll={handleClearRdRoster}
                  onRefresh={() => {
                    if (rpToken) void refreshRdRoster(rpToken, false);
                  }}
                />
              )}

              {ukkTab === 'ukk_personnel' && (
                <UkkPersonnelView
                  ukkUsers={ukkRegisteredUsers}
                  allUsers={registeredUsers}
                  ukkStaff={ukkFirefighters}
                  allStaff={firefighters}
                  rpToken={rpToken}
                  rpUser={rpUser}
                  onUsersChanged={handleUsersChanged}
                  onForceLogoutUser={
                    isAdminOrHigher(rpUser?.role) && rpToken ? handleAdminForceLogoutUser : undefined
                  }
                  onSaveFirefighter={(ff, isNew) => void handleSaveFirefighter(ff, isNew)}
                  onDeleteFirefighter={(id) => void handleDeleteFirefighter(id)}
                  onOpenAdmin={
                    isAdminOrHigher(rpUser?.role) ? () => selectUkkTab('ukk_admin') : undefined
                  }
                />
              )}

              {ukkTab === 'ukk_organigramm' && (
                <UkkOrganigrammView
                  organigramm={ukkOrganigramm}
                  loading={ukkOrganigrammLoading}
                  rpUser={rpUser}
                  onUpdateSlot={handleUpdateUkkOrganigrammSlot}
                  onSaveOrganigramm={handleSaveUkkOrganigramm}
                  onResetOrganigramm={
                    isAdminOrHigher(rpUser?.role) ? handleResetUkkOrganigramm : undefined
                  }
                />
              )}

              {ukkTab === 'ukk_colleague_streams' && rpToken && rpUser && (
                <ColleagueStreamsView
                  rpToken={rpToken}
                  rpUser={rpUser}
                  refreshSignal={colleagueStreamsRefreshSignal}
                  onStreamsCountChange={setColleagueStreamsCount}
                />
              )}

              {(ukkTab === 'ukk_dept_klinikleitung' ||
                ukkTab === 'ukk_dept_verwaltungsdirektion' ||
                ukkTab === 'ukk_dept_aerztliche_direktion' ||
                ukkTab === 'ukk_dept_rettungsdienst' ||
                ukkTab === 'ukk_dept_personalabteilung' ||
                ukkTab === 'ukk_dept_schulleitung') && (
                <UkkDepartmentScaffoldView
                  departmentKey={ukkTab as UkkDepartmentKey}
                  ukkOrganigramm={ukkOrganigramm}
                  onNavigate={(tab) => selectUkkTab(tab)}
                />
              )}

              {ukkTab === 'ukk_notruf' && <UkkNotrufabfrageView />}

              {ukkTab === 'ukk_gefahrgut' && <HazmatDatabaseView />}

              {ukkTab === 'ukk_todesfeststellung' && <UkkTodesfeststellungView />}

              {ukkTab === 'ukk_dokumente' && (
                <UkkDocumentsView
                  documents={ukkDocuments}
                  loading={ukkDocumentsLoading}
                  rpUser={rpUser}
                  onCreateDocument={handleCreateUkkDocument}
                  onDeleteDocument={handleDeleteUkkDocument}
                  onRefresh={() => {
                    if (rpToken) void refreshUkkDocuments(rpToken, false);
                  }}
                />
              )}

              {ukkTab === 'ukk_au_generator' && <UkkAuGeneratorView rpUser={rpUser} />}

              {ukkTab === 'ukk_training_ticker' &&
                hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships) &&
                rpToken && (
                  <TrainingTickerManagerView
                    rpToken={rpToken}
                    rpUser={rpUser}
                    refreshSignal={trainingTickerRefreshSignal}
                  />
                )}

              {ukkTab === 'ukk_duty_times' && (
                <DutyTimesView
                  data={weeklyDutyData}
                  loading={weeklyDutyLoading}
                  squads={squads}
                  nowMs={nowMs}
                  currentUserId={rpUser?.id}
                  rpUser={rpUser}
                  rpToken={rpToken}
                  registeredUsers={registeredUsers}
                  scheduleRefreshSignal={dutyScheduleRefreshSignal}
                  isAdmin={isAdminOrHigher(rpUser?.role) && Boolean(rpToken)}
                  orgFilter="ukk"
                  onClockOutUser={
                    isAdminOrHigher(rpUser?.role) && rpToken ? handleAdminClockOutUser : undefined
                  }
                  onForceLogoutUser={
                    isAdminOrHigher(rpUser?.role) && rpToken ? handleAdminForceLogoutUser : undefined
                  }
                  onRefresh={() => {
                    if (rpToken) void refreshWeeklyDuty(rpToken, false);
                  }}
                />
              )}

              {(ukkTab === 'ukk_ausbildungsraum_1' ||
                ukkTab === 'ukk_ausbildungsraum_2' ||
                ukkTab === 'ukk_ausbildungsraum_3' ||
                ukkTab === 'ukk_raum_quatschecke') && (
                <TrainingRoomView
                  roomId={TAB_TO_ROOM_ID[ukkTab] || 'raum_1'}
                  rpToken={rpToken}
                  rpUser={rpUser}
                  nowMs={nowMs}
                  roomSummaries={trainingRoomSummaries}
                  allowedRoomIds={
                    ukkTab === 'ukk_raum_quatschecke'
                      ? ['raum_quatschecke']
                      : ['raum_1', 'raum_2', 'raum_3']
                  }
                  onRoomSummariesChange={setTrainingRoomSummaries}
                  onSelectRoom={(nextRoom) =>
                    selectUkkTab(
                      nextRoom === 'raum_quatschecke'
                        ? 'ukk_raum_quatschecke'
                        : nextRoom === 'raum_1'
                        ? 'ukk_ausbildungsraum_1'
                        : nextRoom === 'raum_2'
                        ? 'ukk_ausbildungsraum_2'
                        : 'ukk_ausbildungsraum_3'
                    )
                  }
                  onRequireLogin={() => setShowLoginModal(true)}
                />
              )}

              {ukkTab === 'ukk_feedback_inbox' && <FeedbackInboxView rpToken={rpToken} />}

              {ukkTab === 'ukk_admin' && rpUser && isAdminOrHigher(rpUser.role) && rpToken && (
                <AdminUsersView
                  token={rpToken}
                  currentUser={rpUser}
                  refreshSignal={adminRefreshSignal}
                  onUsersChanged={() => {
                    void refreshRegisteredUsers(rpToken);
                    void refreshClockedInUsers(rpToken);
                    void refreshWeeklyDuty(rpToken, true);
                    void refreshVehicles(rpToken, true);
                    void refreshCurrentRpUser(rpToken);
                  }}
                />
              )}

              {ukkTab === 'ukk_admin_vehicles' && rpUser && isAdminOrHigher(rpUser.role) && (
                <VehiclesView
                  vehicles={vehicles}
                  loading={vehiclesLoading}
                  adminContext
                  onAddVehicle={handleAddVehicle}
                  onUpdateVehicle={handleUpdateVehicle}
                  onDeleteVehicle={handleDeleteVehicle}
                />
              )}
            </>
          ) : (
            <>
          {activeTab === 'home' && (
            <StartPageView
              nowMs={nowMs}
              incident={incident}
              openIncidents={openIncidents}
              squads={squads}
              firefighters={bfFirefighters}
              vehicles={vehicles}
              registeredUsers={bfRegisteredUsers}
              archive={archive}
              isCloudMode={isCloudMode}
              userEmail={user?.email}
              rpToken={rpToken}
              rpUser={rpUser}
              sgTodosRefreshSignal={sgTodosRefreshSignal}
              trainingRoomSummaries={trainingRoomSummaries}
              isDutyClockedIn={isDutyClockedIn}
              dutyClockedInAt={effectiveClockedInAt}
              clockedInUsers={bfClockedInUsers}
              allClockedInUsers={clockedInUsers}
              dutyLoading={dutyLoading}
              onClockIn={(el) => void handleClockIn(el)}
              onClockOut={() => void handleClockOut()}
              onClockOutUser={
                isAdminOrHigher(rpUser?.role) && rpToken ? handleAdminClockOutUser : undefined
              }
              onForceLogoutUser={
                isAdminOrHigher(rpUser?.role) && rpToken ? handleAdminForceLogoutUser : undefined
              }
              onSetVehicleStatus={handleSetVehicleStatus}
              onJoinVehicle={handleJoinVehicle}
              onLeaveVehicle={handleLeaveVehicle}
              onAssignVehicleCrew={handleAssignVehicleCrew}
              onRemoveVehicleCrew={handleRemoveVehicleCrew}
              onNavigate={(tab) => selectTab(tab)}
              onSelectRoom={(roomId) => selectTab(ROOM_ID_TO_BF_TAB[roomId])}
              onSelectOpenIncident={handleSelectOpenIncident}
              onOpenNewIncident={() => setShowNewIncidentModal(true)}
              onLoadDemoIncident={() => void handleLoadDemoIncident()}
              onOpenLogin={() => setShowLoginModal(true)}
            />
          )}

          {activeTab === 'manual' && (
            <UserManualView
              rpUser={rpUser}
              initialChapterId={manualChapterId}
              onJumpToFeature={handleJumpFromManual}
            />
          )}

          {activeTab === 'dispatch' && (
            <LeitstelleView
              vehicles={vehicles}
              alarms={dispatchAlarms}
              loading={dispatchLoading}
              currentUserName={
                rpUser
                  ? `${rpUser.rank ? `${rpUser.rank} ` : ''}${rpUser.rpName}`
                  : user?.email || 'Disponent'
              }
              pendingDraft={pendingDispatchDraft}
              onConsumePendingDraft={() => setPendingDispatchDraft(null)}
              onDispatchAlarm={handleDispatchAlarm}
              onCloseAlarm={handleCloseDispatchAlarm}
              onDeleteAlarm={handleDeleteDispatchAlarm}
              onAdoptIntoMonitor={handleAdoptDispatchIntoMonitor}
              onTriggerTestPager={handleTriggerTestPager}
              onRefresh={() => {
                if (rpToken) {
                  void refreshDispatchAlarms(rpToken, false);
                  void refreshVehicles(rpToken, true);
                }
              }}
            />
          )}

          {activeTab === 'notrufabfrage' && (
            <NotrufabfrageView
              vehicles={vehicles}
              onApplyToLeitstelle={(payload) => {
                setPendingDispatchDraft(payload);
                selectTab('dispatch');
              }}
            />
          )}

          {activeTab === 'lagekarte_fw' && (
            <TacticalMapView
              board="fw"
              state={tacticalMapFw}
              loading={tacticalMapLoading.fw}
              vehicles={vehicles}
              currentUserName={
                rpUser
                  ? `${rpUser.rank ? `${rpUser.rank} ` : ''}${rpUser.rpName}`
                  : user?.email || 'Führungsdienst'
              }
              onChangeState={(next, immediate) => handleChangeTacticalMap('fw', next, immediate)}
              onClearBoard={() => void handleClearTacticalMap('fw')}
              onNavigateToCreateVehicle={() => selectTab('create_vehicle')}
            />
          )}

          {activeTab === 'lagekarte_rd' && (
            <TacticalMapView
              board="rd"
              state={tacticalMapRd}
              loading={tacticalMapLoading.rd}
              vehicles={vehicles}
              currentUserName={
                rpUser
                  ? `${rpUser.rank ? `${rpUser.rank} ` : ''}${rpUser.rpName}`
                  : user?.email || 'Rettungsdienst'
              }
              onChangeState={(next, immediate) => handleChangeTacticalMap('rd', next, immediate)}
              onClearBoard={() => void handleClearTacticalMap('rd')}
              onNavigateToCreateVehicle={() => selectTab('create_vehicle')}
            />
          )}

          {activeTab === 'monitor' && (
            <div className="space-y-6">
              {openIncidents.length > 0 && (
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                      <Activity className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>
                        Offene Atemschutzeinsätze ({openIncidents.length}) · Live für alle Kollegen
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowNewIncidentModal(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/50 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-xs font-semibold text-amber-800 dark:text-amber-200 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Weiteren Einsatz anlegen</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {openIncidents.map((item) => {
                      const isCurrent = incident?.id === item.incident.id;
                      const runningCount = item.squads.filter(
                        (s) => s.status !== 'finished' && s.status !== 'ready'
                      ).length;
                      const hasItemMayday = item.squads.some((s) => s.status === 'mayday');
                      return (
                        <button
                          key={item.incident.id}
                          type="button"
                          onClick={() => handleSelectOpenIncident(item.incident.id)}
                          className={`text-left rounded-lg border px-3.5 py-2.5 transition-colors ${
                            hasItemMayday
                              ? 'border-red-500 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/60'
                              : isCurrent
                              ? 'border-amber-500/80 bg-amber-50 dark:bg-amber-950/25'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/80 hover:border-slate-300 hover:dark:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 truncate">
                              {item.incident.incidentNumber}
                            </span>
                            <span
                              className={`font-mono tabular-nums shrink-0 ${
                                hasItemMayday ? 'text-red-600 dark:text-red-400 font-bold' : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {hasItemMayday
                                ? 'MAYDAY'
                                : `${runningCount}/${item.squads.length} Trupps`}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                            {item.incident.keyword}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                            {item.incident.location} · ASÜ: {item.incident.supervisor}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {!incident ? (
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 md:p-10 space-y-4">
                  <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
                    Berufsfeuerwehr Köln · ASÜ-Tafel
                  </div>
                  <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
                    Aktuell läuft kein Atemschutzeinsatz
                  </h1>
                  <p className="text-sm text-slate-700 dark:text-slate-300 max-w-xl">
                    Eröffne einen neuen Einsatz für die Berufsfeuerwehr Köln oder lade einen vorbereiteten Übungs-/Demo-Einsatz an der Uniklinik Köln.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowNewIncidentModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Neuen Einsatz eröffnen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLoadDemoIncident()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors"
                    >
                      <Radio className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>BF Köln Demo-Einsatz laden</span>
                    </button>
                  </div>
                </section>
              ) : (
                <>
                  <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                            {incident.incidentNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{incident.radioChannel}</span>
                          <span aria-hidden="true">·</span>
                          <span>ASÜ: {incident.supervisor}</span>
                          {syncLoading && <span>· Synchronisiert...</span>}
                        </div>
                        <h1 className="font-display text-xl md:text-2xl font-semibold text-slate-900 dark:text-white truncate">
                          {incident.keyword}
                        </h1>
                        <p className="text-xs text-slate-700 dark:text-slate-300 truncate">{incident.location}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSoundEnabled((v) => !v)}
                          title="Warntöne ein- oder ausschalten"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                        >
                          {soundEnabled ? (
                            <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <VolumeX className="w-4 h-4 text-slate-500" />
                          )}
                          <span>{soundEnabled ? 'Warnton an' : 'Stumm'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowAddSquadModal(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Trupp anmelden</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setArchiveIncidentError(null);
                            setShowCloseIncidentModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Einsatz beenden</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-slate-200 dark:border-slate-800 pt-4">
                      <div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">Einsatzdauer</div>
                        <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                          {incidentElapsed}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">Aktive Trupps</div>
                        <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-white">
                          {activeSquads.length}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">Sicherungstrupp (FwDV 7)</div>
                        <div
                          className={`mt-0.5 text-sm font-semibold flex items-center gap-1.5 ${
                            hasSafetySquad
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : hasInteriorSquad
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {hasSafetySquad ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              <span>Gestellt / Bereit</span>
                            </>
                          ) : hasInteriorSquad ? (
                            <>
                              <AlertTriangle className="w-4 h-4 shrink-0" />
                              <span>Fehlt! Anmelden</span>
                            </>
                          ) : (
                            <span>Noch kein Innenangriff</span>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400">Aktuelle Ortszeit</div>
                        <div className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-slate-800 dark:text-slate-200">
                          {new Date(nowMs).toLocaleTimeString('de-DE')}
                        </div>
                      </div>
                    </div>
                  </section>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setMonitorViewMode('board')}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            monitorViewMode === 'board'
                              ? 'bg-amber-500 text-slate-950 font-semibold'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                          }`}
                        >
                          DRAGER REGIS 300 Tafel
                        </button>
                        <button
                          type="button"
                          onClick={() => setMonitorViewMode('cards')}
                          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            monitorViewMode === 'cards'
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                          }`}
                        >
                          Detailkarten
                        </button>
                      </div>

                      {monitorViewMode === 'cards' && (
                        <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                          {(
                            [
                              ['active', `Laufend (${activeSquads.length})`],
                              ['finished', `Abgemeldet (${squads.length - activeSquads.length})`],
                              ['all', `Alle (${squads.length})`],
                            ] as const
                          ).map(([k, label]) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => setStatusFilter(k)}
                              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                statusFilter === k
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => selectTab('logs')}
                        className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-amber-400 transition-colors"
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        <span>Protokoll ({logs.length} Einträge)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => selectTab('personnel')}
                        className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-amber-400 transition-colors"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Personalstamm ({bfFirefighters.filter((f) => f.status === 'ready').length} bereit)</span>
                      </button>
                    </div>
                  </div>

                  {monitorViewMode === 'board' ? (
                    <DragerRegisBoard
                      squads={squads}
                      firefighters={bfFirefighters}
                      clockedInUsers={bfClockedInUsers}
                      registeredUsers={bfRegisteredUsers}
                      vehicleCallsigns={vehicleCallsigns}
                      defaultRadioChannel={incident.radioChannel}
                      nowMs={nowMs}
                      soundEnabled={soundEnabled}
                      onToggleSound={() => setSoundEnabled((v) => !v)}
                      onCreateSlotSquad={(payload) => void handleAddSquad(payload)}
                      onStartSquad={(id) => void handleStartSquad(id)}
                      onUpdateSquadInfo={handleUpdateSquadInfo}
                      onReachTarget={(id) => void handleReachTarget(id)}
                      onOpenPressureCheck={(s) => setPressureModalSquad(s)}
                      onStartRetreat={(id) => void handleStartRetreat(id)}
                      onTriggerMayday={(id) => void handleTriggerMayday(id)}
                      onResetMayday={(id) => void handleResetMayday(id)}
                      onResetAllMaydays={() => void handleResetAllMaydays()}
                      onResetBoard={() => void handleResetBoard()}
                      onFinishSquad={(id) => void handleFinishSquad(id)}
                      onChangeWorkload={(id, w) => void handleChangeWorkload(id, w)}
                    />
                  ) : visibleSquads.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                      <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        Keine Trupps in dieser Ansicht
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Melde einen Angriffs- oder Sicherungstrupp an, um die Überwachung nach FwDV 7 zu starten.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowAddSquadModal(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Ersten Trupp anmelden</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                      {visibleSquads.map((sq) => (
                        <SquadCard
                          key={sq.id}
                          squad={sq}
                          nowMs={nowMs}
                          onStartSquad={(id) => void handleStartSquad(id)}
                          onReachTarget={(id) => void handleReachTarget(id)}
                          onOpenPressureCheck={(s) => setPressureModalSquad(s)}
                          onStartRetreat={(id) => void handleStartRetreat(id)}
                          onTriggerMayday={(id) => void handleTriggerMayday(id)}
                          onResetMayday={(id) => void handleResetMayday(id)}
                          onFinishSquad={(id) => void handleFinishSquad(id)}
                          onChangeWorkload={(id, w) => void handleChangeWorkload(id, w)}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  Chronologisches Einsatz-Logbuch
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {incident
                    ? `${incident.incidentNumber} · ${incident.keyword}`
                    : 'Kein laufender Einsatz aktiv — öffne einen Einsatz unter Überwachung'}
                </p>
              </div>

              {incident ? (
                <IncidentLogPanel
                  incident={incident}
                  squads={squads}
                  logs={logs}
                  onAddManualLog={(cat, call, msg) => void appendLog(incident, cat, call, msg)}
                />
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    Aktuell läuft kein Einsatz. Starte einen Einsatz über die Startseite oder sieh dir vergangene Protokolle im Archiv an.
                  </p>
                  <button
                    type="button"
                    onClick={() => selectTab('home')}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950"
                  >
                    Zur Startseite
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab === 'personnel' && (
            <PersonnelRosterView
              firefighters={bfFirefighters}
              registeredUsers={bfRegisteredUsers}
              rpToken={rpToken}
              rpUser={rpUser}
              onUsersChanged={handleUsersChanged}
              onForceLogoutUser={
                isAdminOrHigher(rpUser?.role) && rpToken ? handleAdminForceLogoutUser : undefined
              }
              onSaveFirefighter={(ff, isNew) => void handleSaveFirefighter(ff, isNew)}
              onDeleteFirefighter={(id) => void handleDeleteFirefighter(id)}
              onClearAllFirefighters={() => void handleClearAllFirefighters()}
              onResetDemoRoster={() => void handleResetDemoRoster()}
            />
          )}

          {(activeTab === 'vehicles' ||
            (activeTab === 'admin_vehicles' && isAdminOrHigher(rpUser?.role))) && (
            <VehiclesView
              vehicles={vehicles}
              loading={vehiclesLoading}
              adminContext={activeTab === 'admin_vehicles'}
              onAddVehicle={handleAddVehicle}
              onUpdateVehicle={handleUpdateVehicle}
              onDeleteVehicle={handleDeleteVehicle}
            />
          )}

          {activeTab === 'watch_roster' && (
            <WacheinteilungView
              roster={watchRoster}
              loading={watchRosterLoading}
              rpUser={rpUser}
              clockedInUsers={bfClockedInUsers}
              registeredUsers={bfRegisteredUsers}
              onAssignSlot={handleAssignWatchSlot}
              onUpdateMeta={handleUpdateWatchMeta}
              onClearAll={handleClearWatchRoster}
              onRefresh={() => {
                if (rpToken) void refreshWatchRoster(rpToken, false);
              }}
            />
          )}

          {activeTab === 'watch_roster_rd' && (
            <UkkRosterView
              variant="bf"
              roster={bfRdRoster}
              loading={bfRdRosterLoading}
              rpUser={rpUser}
              clockedInUsers={clockedInUsers}
              registeredUsers={registeredUsers}
              onAssignSlot={handleAssignBfRdSlot}
              onUpdateMeta={handleUpdateBfRdRosterMeta}
              onClearAll={handleClearBfRdRoster}
              onRefresh={() => {
                if (rpToken) void refreshBfRdRoster(rpToken, false);
              }}
            />
          )}

          {activeTab === 'notrufabfrage_rd' && <UkkNotrufabfrageView />}

          {activeTab === 'todesfeststellung' && <UkkTodesfeststellungView />}

          {activeTab === 'rd_dokumente' && (
            <UkkDocumentsView
              documents={ukkDocuments}
              loading={ukkDocumentsLoading}
              rpUser={rpUser}
              onCreateDocument={handleCreateUkkDocument}
              onDeleteDocument={handleDeleteUkkDocument}
              onRefresh={() => {
                if (rpToken) void refreshUkkDocuments(rpToken, false);
              }}
            />
          )}

          {activeTab === 'au_generator' && <UkkAuGeneratorView rpUser={rpUser} />}

          {activeTab === 'duty_times' && (
            <DutyTimesView
              data={weeklyDutyData}
              loading={weeklyDutyLoading}
              squads={squads}
              vehicles={vehicles}
              firefighters={bfFirefighters}
              clockedInUsers={bfClockedInUsers}
              nowMs={nowMs}
              currentUserId={rpUser?.id}
              rpUser={rpUser}
              rpToken={rpToken}
              registeredUsers={registeredUsers}
              scheduleRefreshSignal={dutyScheduleRefreshSignal}
              isAdmin={isAdminOrHigher(rpUser?.role) && Boolean(rpToken)}
              orgFilter="bf"
              onClockOutUser={
                isAdminOrHigher(rpUser?.role) && rpToken ? handleAdminClockOutUser : undefined
              }
              onForceLogoutUser={
                isAdminOrHigher(rpUser?.role) && rpToken ? handleAdminForceLogoutUser : undefined
              }
              onRefresh={() => {
                if (rpToken) void refreshWeeklyDuty(rpToken, false);
              }}
            />
          )}

          {activeTab === 'create_personnel' && (
            <CreateEntitiesView
              mode="personnel"
              rpToken={rpToken}
              rpUser={rpUser}
              registeredUsers={registeredUsers}
              firefighters={firefighters}
              vehicles={vehicles}
              onUserCreated={handleUsersChanged}
              onSaveFirefighter={(ff, isNew) => handleSaveFirefighter(ff, isNew)}
              onDeleteFirefighter={(id) => void handleDeleteFirefighter(id)}
              onAddVehicle={handleAddVehicle}
              onNavigateToVehicles={() => selectTab('vehicles')}
              onNavigateToPersonnel={() => selectTab('personnel')}
              onNavigateToAdmin={
                isAdminOrHigher(rpUser?.role) ? () => selectTab('admin') : undefined
              }
            />
          )}

          {activeTab === 'create_vehicle' && (
            <CreateEntitiesView
              mode="vehicle"
              rpToken={rpToken}
              rpUser={rpUser}
              registeredUsers={registeredUsers}
              vehicles={vehicles}
              onUserCreated={handleUsersChanged}
              onAddVehicle={handleAddVehicle}
              onNavigateToVehicles={() => selectTab('vehicles')}
              onNavigateToAdmin={
                isAdminOrHigher(rpUser?.role) ? () => selectTab('admin') : undefined
              }
            />
          )}

          {activeTab === 'create_user' && isAdminOrHigher(rpUser?.role) && rpToken && (
            <CreateEntitiesView
              mode="user"
              rpToken={rpToken}
              rpUser={rpUser}
              registeredUsers={registeredUsers}
              vehicles={vehicles}
              onUserCreated={handleUsersChanged}
              onAddVehicle={handleAddVehicle}
              onNavigateToVehicles={() => selectTab('vehicles')}
              onNavigateToAdmin={() => selectTab('admin')}
            />
          )}

          {activeTab === 'organigramm' && (
            <OrganigrammView
              organigramm={organigramm}
              loading={organigrammLoading}
              rpUser={rpUser}
              onUpdateSlot={handleUpdateOrganigrammSlot}
              onSaveOrganigramm={handleSaveOrganigramm}
              onResetOrganigramm={
                isAdminOrHigher(rpUser?.role) ? handleResetOrganigramm : undefined
              }
            />
          )}

          {activeTab === 'colleague_streams' && rpToken && rpUser && (
            <ColleagueStreamsView
              rpToken={rpToken}
              rpUser={rpUser}
              refreshSignal={colleagueStreamsRefreshSignal}
              onStreamsCountChange={setColleagueStreamsCount}
            />
          )}

          {activeTab === 'sg1_ablage' &&
            hasSg1Access(rpUser?.role, rpUser?.sgMemberships) &&
            rpToken && (
              <Sg1FilesView
                rpToken={rpToken}
                refreshSignal={sg1FilesRefreshSignal}
              />
            )}

          {activeTab === 'sg1_listen' &&
            hasSg1Access(rpUser?.role, rpUser?.sgMemberships) &&
            rpToken && (
              <Sg1ListsView
                rpToken={rpToken}
                refreshSignal={sg1ListsRefreshSignal}
              />
            )}

          {activeTab === 'sg1_protokoll' &&
            hasSg1Access(rpUser?.role, rpUser?.sgMemberships) && (
              <Sg1ProtocolGeneratorView
                rpUser={rpUser}
                registeredUsers={registeredUsers}
                firefighters={firefighters}
                vehicleCallsigns={vehicles.map((v) => v.callsign)}
              />
            )}

          {activeTab === 'sg1_ticker' &&
            hasSg1Access(rpUser?.role, rpUser?.sgMemberships) &&
            rpToken && (
              <Sg1UpdateTickerView
                ticker={sg1Ticker}
                rpToken={rpToken}
                onTickerUpdated={setSg1Ticker}
                onRefresh={() => void refreshSg1Ticker(rpToken)}
              />
            )}

          {(activeTab === 'pruefungen' ||
            (activeTab === 'pruefungen_bearbeiten' &&
              hasSg1Access(rpUser?.role, rpUser?.sgMemberships))) &&
            (rpUser && rpToken ? (
              <ExamsView
                rpToken={rpToken}
                rpUser={rpUser}
                registeredUsers={registeredUsers}
                refreshSignal={examsRefreshSignal}
                initialSubTab={
                  activeTab === 'pruefungen_bearbeiten' ? 'manage' : 'take'
                }
                onSubmissionsChanged={() => {
                  if (hasApplicantReviewAccess(rpUser.role, rpUser.sgMemberships)) {
                    void refreshApplicantExamSummary(rpToken);
                  }
                }}
              />
            ) : (
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 p-8 text-center space-y-3">
                <GraduationCap className="mx-auto h-9 w-9 text-amber-500" />
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Prüfungen · Anmeldung erforderlich
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  Bitte melde dich mit deinem RP-Konto an, um Prüfungen abzulegen und deine Ergebnisse einzusehen.
                </p>
                <button
                  type="button"
                  onClick={() => setShowLoginModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  RP-Login öffnen
                </button>
              </section>
            ))}

          {(activeTab === 'einstellungstest_bearbeiten' ||
            activeTab === 'einstellungstest_bewerten') &&
            hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships) &&
            rpUser &&
            rpToken && (
              <ExamsView
                rpToken={rpToken}
                rpUser={rpUser}
                registeredUsers={registeredUsers}
                refreshSignal={examsRefreshSignal}
                scopeMode="applicant_only"
                initialSubTab={
                  activeTab === 'einstellungstest_bearbeiten' ? 'manage' : 'evaluate'
                }
                onSubmissionsChanged={() => void refreshApplicantExamSummary(rpToken)}
              />
            )}

          {activeTab === 'pruefungsablage' &&
            hasExamArchiveAccess(rpUser?.role, rpUser?.rpName) &&
            rpUser &&
            rpToken && (
              <ExamArchiveView
                rpToken={rpToken}
                rpUser={rpUser}
                registeredUsers={registeredUsers}
                refreshSignal={examArchiveRefreshSignal}
              />
            )}

          {activeTab === 'urkundengenerator' &&
            (hasSg1Access(rpUser?.role, rpUser?.sgMemberships) ||
              hasSg2Access(rpUser?.role, rpUser?.sgMemberships)) &&
            rpToken && (
              <CertificateGeneratorView
                rpToken={rpToken}
                registeredUsers={registeredUsers}
                firefighters={firefighters}
              />
            )}

          {activeTab === 'sg2_temp_accounts' &&
            hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships) &&
            rpToken && (
              <Sg2TemporaryAccountsView
                rpToken={rpToken}
                refreshSignal={adminRefreshSignal}
                onUsersChanged={handleUsersChanged}
              />
            )}

          {activeTab === 'befoerderungsurkunden' &&
            hasSg2Access(rpUser?.role, rpUser?.sgMemberships) &&
            rpToken && (
              <PromotionCertificateView
                rpToken={rpToken}
                registeredUsers={registeredUsers}
                firefighters={firefighters}
              />
            )}

          {activeTab === 'verleihungsurkunden' &&
            hasSg2Access(rpUser?.role, rpUser?.sgMemberships) &&
            rpToken && (
              <AwardCertificateView
                rpToken={rpToken}
                registeredUsers={registeredUsers}
                firefighters={firefighters}
              />
            )}

          {activeTab === 'verdienstabzeichen' &&
            hasSg2Access(rpUser?.role, rpUser?.sgMemberships) &&
            rpToken && (
              <MeritCertificateView
                rpToken={rpToken}
                registeredUsers={registeredUsers}
                firefighters={firefighters}
              />
            )}

          {activeTab === 'zulassungen' &&
            hasSg2Access(rpUser?.role, rpUser?.sgMemberships) && (
            <AdmissionCertificateView
              currentUserName={rpUser?.rpName}
              currentUserRank={rpUser?.rank}
              registeredUsers={registeredUsers}
              firefighters={firefighters}
            />
          )}

          {activeTab === 'sg_chat' &&
            hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships) &&
            rpToken &&
            rpUser && (
              <SgChatView
                rpToken={rpToken}
                rpUser={rpUser}
                initialChannel={sgChatInitialChannel}
                messagesByChannel={sgChatMessages}
                onMessagesChange={setSgChatMessages}
              />
            )}

          {activeTab === 'training_ticker' &&
            hasApplicantReviewAccess(rpUser?.role, rpUser?.sgMemberships) &&
            rpToken && (
              <TrainingTickerManagerView
                rpToken={rpToken}
                rpUser={rpUser}
                refreshSignal={trainingTickerRefreshSignal}
              />
            )}

          {TAB_TO_ROOM_ID[activeTab] && (
            <TrainingRoomView
              roomId={TAB_TO_ROOM_ID[activeTab]!}
              rpToken={rpToken}
              rpUser={rpUser}
              nowMs={nowMs}
              roomSummaries={trainingRoomSummaries}
              onRoomSummariesChange={setTrainingRoomSummaries}
              onSelectRoom={(nextRoom) => selectTab(ROOM_ID_TO_BF_TAB[nextRoom])}
              onRequireLogin={() => setShowLoginModal(true)}
            />
          )}

          {activeTab === 'gefahrgut' && <HazmatDatabaseView />}

          {activeTab === 'archive' && <ArchiveAndCalculatorView archive={archive} />}

          {activeTab === 'feedback_inbox' && <FeedbackInboxView rpToken={rpToken} />}

          {activeTab === 'admin' && rpUser && isAdminOrHigher(rpUser.role) && rpToken && (
            <AdminUsersView
              token={rpToken}
              currentUser={rpUser}
              refreshSignal={adminRefreshSignal}
              onUsersChanged={() => {
                void refreshRegisteredUsers(rpToken);
                void refreshClockedInUsers(rpToken);
                void refreshWeeklyDuty(rpToken, true);
                void refreshVehicles(rpToken, true);
                void refreshCurrentRpUser(rpToken);
              }}
            />
          )}
            </>
          )}
        </main>

        {/* Quiet Bottom-Right GTA RP Notice */}
        <footer className="no-print max-w-[1200px] w-full mx-auto px-6 pb-3 pt-1 flex justify-end">
          <span className="text-[10px] text-slate-600 select-none">
            GTA RP Einsatzsimulation
          </span>
        </footer>
      </div>

      {/* Right Vertical Sidebar: Verwaltung (rechts) */}
      <aside className="no-print hidden md:flex md:flex-col md:w-60 xl:w-64 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 sticky top-20 h-[calc(100vh-5rem)]">
        <div className="px-5 h-16 flex flex-col justify-center border-b border-slate-200 dark:border-slate-800">
          <div className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            Verwaltung
          </div>
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-tight mt-0.5 truncate">
            Sachgebiete · Personal · Urkunden
          </div>
        </div>

        <nav className="flex-1 px-2.5 py-3 pb-5 overflow-y-auto" aria-label="Verwaltungs-Navigation">
          {activePortal === 'bf'
            ? renderCollapsibleNav(visibleRightNavItems, BF_RIGHT_GROUP_ORDER, activeTab, selectTab, 'bf')
            : renderCollapsibleNav(visibleUkkRightNavItems, UKK_RIGHT_GROUP_ORDER, ukkTab, selectUkkTab, 'ukk')}
        </nav>

        <CoffeeCounterMug storageScope={rpUser?.id || user?.email || 'default'} />
      </aside>

      {/* Modals */}
      {showLoginModal && (
        <RpLoginModal
          onClose={() => setShowLoginModal(false)}
          onSuccess={(token, nextRpUser) => void handleRpLoginSuccess(token, nextRpUser)}
          onGoogleSync={() => void handleGoogleSync()}
        />
      )}

      {showNewIncidentModal && (
        <NewIncidentModal
          rpUserLabel={rpUser ? `${rpUser.rank ? `${rpUser.rank} ` : ''}${rpUser.rpName}` : undefined}
          registeredUsers={bfRegisteredUsers}
          onClose={() => setShowNewIncidentModal(false)}
          onCreate={(data) => void handleCreateIncident(data)}
        />
      )}

      {showAddSquadModal && incident && (
        <AddSquadModal
          firefighters={bfFirefighters}
          clockedInUsers={bfClockedInUsers}
          registeredUsers={bfRegisteredUsers}
          vehicleCallsigns={vehicleCallsigns}
          defaultRadioChannel={incident.radioChannel}
          onClose={() => setShowAddSquadModal(false)}
          onAdd={(payload) => void handleAddSquad(payload)}
        />
      )}

      {pressureModalSquad && (
        <PressureCheckModal
          squad={pressureModalSquad}
          nowMs={nowMs}
          onClose={() => setPressureModalSquad(null)}
          onSave={(id, bars, loc, w) => void handleSavePressureCheck(id, bars, loc, w)}
        />
      )}

      {showCloseIncidentModal && incident && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Einsatz abschließen & archivieren
            </h2>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              {activeSquads.length > 0
                ? `Hinweis: Es sind noch ${activeSquads.length} Trupps nicht abgemeldet (${activeSquads.map((s) => `${s.callsign}: ${STATUS_LABELS[s.status]}`).join(', ')}).`
                : 'Alle Trupps sind abgemeldet. Das vollständige Protokoll wird ins Einsatz-Archiv übertragen.'}
            </p>
            <form onSubmit={(e) => void handleArchiveIncident(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Abschlussbemerkung / Übergabe an Einsatzleiter (optional)
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={closingNotes}
                  onChange={(e) => setClosingNotes(e.target.value)}
                  placeholder="z. B. Feuer aus, Gebäude belüftet, alle Trupps wohlauf zurückgekehrt."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              {archiveIncidentError && (
                <div className="rounded-lg border border-red-500/40 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                  {archiveIncidentError}
                </div>
              )}
              <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isArchivingIncident}
                  onClick={() => {
                    setArchiveIncidentError(null);
                    setShowCloseIncidentModal(false);
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 disabled:opacity-50"
                >
                  Zurück
                </button>
                <button
                  type="submit"
                  disabled={isArchivingIncident}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 disabled:opacity-50"
                >
                  {isArchivingIncident ? 'Wird beendet...' : 'Archivieren & Beenden'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showServiceNumberModal && rpUser && !rpUser.isTemporary && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                  Mitarbeiterprofil · {rpUser.rpName}
                </div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white mt-0.5">
                  Dienstnummer bearbeiten
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowServiceNumberModal(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Trage deine aktuelle Dienstnummer ein. Sie ist für die Verwaltung und das Sachgebiet 2 sofort sichtbar.
            </p>
            {serviceNumberError && (
              <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                {serviceNumberError}
              </div>
            )}
            <form onSubmit={(e) => void handleSaveMyServiceNumber(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Dienstnummer
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  value={editServiceNumberInput}
                  onChange={(e) => setEditServiceNumberInput(e.target.value)}
                  placeholder="z. B. BF-1042 oder 204"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={savingServiceNumber}
                  onClick={() => setShowServiceNumberModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={savingServiceNumber}
                  className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950"
                >
                  {savingServiceNumber ? 'Speichert...' : 'Speichern'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {activeFmeAlert && (
        <FmePagerModal
          key={activeFmeAlert.alarm.id}
          alarm={activeFmeAlert.alarm}
          myVehicleCallsigns={
            rpUser && !activeFmeAlert.isTestMode
              ? activeFmeAlert.alarm.recipients
                  .filter(
                    (r) =>
                      (r.userId && r.userId === rpUser.id) ||
                      r.name.trim().toLowerCase() === rpUser.rpName.trim().toLowerCase()
                  )
                  .map((r) => r.vehicleCallsign)
              : activeFmeAlert.alarm.vehicles.map((v) => v.callsign)
          }
          isTestMode={activeFmeAlert.isTestMode}
          soundEnabled={soundEnabled}
          alreadyAcked={
            !activeFmeAlert.isTestMode && isAlarmAckedByUser(activeFmeAlert.alarm, rpUser)
          }
          onAcknowledge={handleAcknowledgeDispatchAlarm}
          onDismiss={() => setActiveFmeAlert(null)}
          onOpenInMonitor={handleAdoptDispatchIntoMonitor}
        />
      )}

      {rpToken &&
        rpUser &&
        !rpUser.isTemporary &&
        activeOwnerBroadcast &&
        activeOwnerBroadcast.id !== dismissedOwnerBroadcastId && (
          <OwnerBroadcastOverlay
            broadcast={activeOwnerBroadcast}
            nowMs={nowMs}
            onDismissLocal={(id) => setDismissedOwnerBroadcastId(id)}
          />
        )}

      <FloatingFeedbackWidget
        rpToken={rpToken}
        currentPageLabel={currentNavLabel}
      />

      <MiniChatWidget
        rpToken={rpToken}
        rpUser={rpUser}
        currentUserId={rpUser?.id}
        nowMs={nowMs}
        soundEnabled={soundEnabled}
        onSgChatMessagesChange={setSgChatMessages}
        onOpenFullSgChat={(ch) => {
          setSgChatInitialChannel(ch);
          selectTab('sg_chat');
        }}
        onRealtimeEvent={handleRealtimeEvent}
        onFmeAlarm={handleIncomingFmeAlarm}
        onOwnerBroadcast={handleIncomingOwnerBroadcast}
        onTrainingRoomsUpdated={setTrainingRoomSummaries}
        onConnected={() => {
          if (rpToken) {
            triggerSilentLiveSync(rpToken);
          }
        }}
      />

      <ClockInEasterEggOverlay
        trigger={clockInEasterEgg}
        onComplete={(doneId) =>
          setClockInEasterEgg((cur) => (cur?.id === doneId ? null : cur))
        }
      />
      <OfflineIndicator />
      </div>
    </div>
  );
}
