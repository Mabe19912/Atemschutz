export type UserRole = 'owner' | 'superadmin' | 'admin' | 'sg1' | 'sg2' | 'sg3' | 'user';

export type UserOrg = 'bf' | 'bf_rd' | 'ukk';

export interface UserOrgOption {
  value: UserOrg;
  label: string;
  shortLabel: string;
  portalLabel: string;
  description: string;
}

export const USER_ORG_OPTIONS: UserOrgOption[] = [
  {
    value: 'bf',
    label: 'Mitarbeiter BF',
    shortLabel: 'BF',
    portalLabel: 'Berufsfeuerwehr Köln (Dual)',
    description: 'Dualer Mitarbeiter · Feuerwehr & Rettungsdienst (BF Köln)',
  },
  {
    value: 'bf_rd',
    label: 'Mitarbeiter BF-Rettungsdienst',
    shortLabel: 'BF-RD',
    portalLabel: 'BF-Rettungsdienst Köln',
    description: 'Reiner Rettungsdienst bei der Berufsfeuerwehr Köln',
  },
  {
    value: 'ukk',
    label: 'Mitarbeiter UKK',
    shortLabel: 'UKK',
    portalLabel: 'Unfallklinikum Köln (UKK)',
    description: 'Mitarbeiter im Unfallklinikum Köln (UKK)',
  },
];

export function normalizeUserOrg(raw: unknown): UserOrg {
  if (raw === 'ukk') return 'ukk';
  if (raw === 'bf_rd') return 'bf_rd';
  return 'bf';
}

export function parseStrictUserOrg(raw: unknown): UserOrg | null {
  if (raw === 'bf' || raw === 'bf_rd' || raw === 'ukk') return raw;
  return null;
}

/** True for Rettungsdienst-specific organizations (BF-Rettungsdienst & UKK). */
export function isRdOrg(org: unknown): boolean {
  const n = normalizeUserOrg(org);
  return n === 'bf_rd' || n === 'ukk';
}

/** True for Berufsfeuerwehr Köln portal organizations (dual BF & BF-Rettungsdienst). */
export function isBfPortalOrg(org: unknown): boolean {
  return normalizeUserOrg(org) !== 'ukk';
}

export function getUserOrgLabel(org: unknown): string {
  const n = normalizeUserOrg(org);
  if (n === 'bf_rd') return 'Mitarbeiter BF-Rettungsdienst';
  if (n === 'ukk') return 'Mitarbeiter UKK';
  return 'Mitarbeiter BF';
}

export function getUserOrgShortLabel(org: unknown): string {
  const n = normalizeUserOrg(org);
  if (n === 'bf_rd') return 'BF-RD';
  if (n === 'ukk') return 'UKK';
  return 'BF';
}

export function getUserOrgBadgeClasses(org: unknown): string {
  const n = normalizeUserOrg(org);
  if (n === 'ukk') {
    return 'bg-rose-500/15 border-rose-500/40 text-rose-200';
  }
  if (n === 'bf_rd') {
    return 'bg-sky-500/15 border-sky-500/40 text-sky-200';
  }
  return 'bg-amber-500/15 border-amber-500/40 text-amber-200';
}

export const MAX_SUPERADMINS = 5;

export interface UserRoleOption {
  value: UserRole;
  label: string;
  shortLabel: string;
  description: string;
}

export const USER_ROLE_OPTIONS: UserRoleOption[] = [
  {
    value: 'user',
    label: 'Mitarbeiter (Standard)',
    shortLabel: 'Mitarbeiter',
    description: 'Reguläre Einsatzkraft ohne Sachgebiets-Sonderrechte',
  },
  {
    value: 'sg1',
    label: 'Mitarbeiter SG 1 BF',
    shortLabel: 'Mitarbeiter SG 1 BF',
    description: 'SG 1 BF · Feuerwehrschule, Prüfungen, Einstellungstest & Kontofreischaltung',
  },
  {
    value: 'sg2',
    label: 'Mitarbeiter SG 2 BF',
    shortLabel: 'Mitarbeiter SG 2 BF',
    description: 'SG 2 BF · Verwaltung, Urkunden, Einstellungstest & Kontofreischaltung',
  },
  {
    value: 'sg3',
    label: 'Mitarbeiter SG 3 BF',
    shortLabel: 'Mitarbeiter SG 3 BF',
    description: 'SG 3 BF · Rettungsdienst BF, Einstellungstest & Kontofreischaltung',
  },
  {
    value: 'admin',
    label: 'Administrator',
    shortLabel: 'Administrator',
    description: 'Benutzerverwaltung (ohne Admin-Ernennung), Urkunden, SG 1 BF & SG 2 BF (kein Zugriff auf Prüfungsablage)',
  },
  {
    value: 'superadmin',
    label: 'Superadmin',
    shortLabel: 'Superadmin',
    description: 'Vollzugriff auf alle Bereiche inkl. Prüfungsablage & Ernennung von Administratoren (max. 5)',
  },
  {
    value: 'owner',
    label: 'Inhaber',
    shortLabel: 'Inhaber',
    description: 'Leitung & Inhaber mit uneingeschränktem Vollzugriff auf alle Bereiche',
  },
];

export function normalizeUserRole(raw: unknown): UserRole {
  if (
    raw === 'owner' ||
    raw === 'superadmin' ||
    raw === 'admin' ||
    raw === 'sg1' ||
    raw === 'sg2' ||
    raw === 'sg3' ||
    raw === 'user'
  ) {
    return raw;
  }
  return 'user';
}

export function getUserRoleLabel(role: unknown): string {
  const normalized = normalizeUserRole(role);
  return USER_ROLE_OPTIONS.find((opt) => opt.value === normalized)?.shortLabel || 'Mitarbeiter';
}

export function isOwnerRole(role: unknown): boolean {
  return normalizeUserRole(role) === 'owner';
}

export function isSuperAdminOrOwner(role: unknown): boolean {
  const normalized = normalizeUserRole(role);
  return normalized === 'owner' || normalized === 'superadmin';
}

export function isAdminOrHigher(role: unknown): boolean {
  const normalized = normalizeUserRole(role);
  return normalized === 'owner' || normalized === 'superadmin' || normalized === 'admin';
}

export function isNamedExamArchiveAuthorized(rpName?: string | null): boolean {
  if (!rpName || typeof rpName !== 'string') return false;
  const n = rpName.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!n) return false;
  // Miguael / Migueal / Miguel Ritter
  if (/\bmigu[ae]{1,2}l\b/.test(n) && /\britter\b/.test(n)) return true;
  // Tim Maske (specifically Tim, not other Maske accounts)
  if (/\btim\b/.test(n) && /\bmaske\b/.test(n)) return true;
  // Reynolds (e.g. Dr. med. Sam Reynolds)
  if (/\breynolds\b/.test(n)) return true;
  // Takahashi / Takhashi (e.g. Nils Takahashi)
  if (/\btak[ah]{1,2}hashi\b/.test(n) || /\btakhashi\b/.test(n)) return true;
  return false;
}

export function hasExamArchiveAccess(role: unknown, rpName?: string | null): boolean {
  return isSuperAdminOrOwner(role) || isNamedExamArchiveAuthorized(rpName);
}

export function canManageAdminRoles(role: unknown): boolean {
  return isSuperAdminOrOwner(role);
}

export function getRoleTier(role: unknown): number {
  const normalized = normalizeUserRole(role);
  if (normalized === 'owner') return 3;
  if (normalized === 'superadmin') return 2;
  if (normalized === 'admin') return 1;
  return 0;
}

export function getAssignableRoleOptions(
  actorRole: unknown,
  currentTargetRole?: unknown
): UserRoleOption[] {
  const canGrantAdmin = canManageAdminRoles(actorRole);
  const targetNormalized = currentTargetRole ? normalizeUserRole(currentTargetRole) : null;
  return USER_ROLE_OPTIONS.filter((opt) => {
    if (opt.value === 'owner') {
      return targetNormalized === 'owner';
    }
    if (opt.value === 'admin' || opt.value === 'superadmin') {
      return canGrantAdmin || opt.value === targetNormalized;
    }
    return true;
  });
}

export type SgMembership = 'sg1' | 'sg2' | 'sg3';

export function getSgMembershipLabel(sg: string | null | undefined): string {
  if (sg === 'sg1') return 'SG 1 BF';
  if (sg === 'sg2') return 'SG 2 BF';
  if (sg === 'sg3') return 'SG 3 BF';
  return '';
}

export function hasSg1Access(
  role: unknown,
  sgMemberships?: readonly SgMembership[] | null
): boolean {
  const normalized = normalizeUserRole(role);
  return (
    isAdminOrHigher(normalized) ||
    normalized === 'sg1' ||
    Boolean(sgMemberships?.includes('sg1'))
  );
}

export function hasSg2Access(
  role: unknown,
  sgMemberships?: readonly SgMembership[] | null
): boolean {
  const normalized = normalizeUserRole(role);
  return (
    isAdminOrHigher(normalized) ||
    normalized === 'sg2' ||
    Boolean(sgMemberships?.includes('sg2'))
  );
}

export function hasSg3Access(
  role: unknown,
  sgMemberships?: readonly SgMembership[] | null
): boolean {
  const normalized = normalizeUserRole(role);
  return (
    isAdminOrHigher(normalized) ||
    normalized === 'sg3' ||
    Boolean(sgMemberships?.includes('sg3'))
  );
}

/** SG 1 BF, SG 2 BF, SG 3 BF, Admin, Superadmin & Inhaber dürfen Einstellungstests bearbeiten/bewerten und temporäre Konten freischalten */
export function hasApplicantReviewAccess(
  role: unknown,
  sgMemberships?: readonly SgMembership[] | null
): boolean {
  const normalized = normalizeUserRole(role);
  return (
    isAdminOrHigher(normalized) ||
    normalized === 'sg1' ||
    normalized === 'sg2' ||
    normalized === 'sg3' ||
    Boolean(sgMemberships && sgMemberships.length > 0)
  );
}

// ============================================================
// Prüfungsablage (STRICTLY Inhaber & Superadmins — NICHT normale Admins)
// ============================================================

export type ExamArchiveResult = 'passed' | 'failed' | 'submitted';
export type ExamArchiveSource = 'exam_submission' | 'manual';

export interface ExamArchiveQuestionResult {
  questionId: string;
  prompt: string;
  type: ExamQuestionType;
  givenAnswer: string;
  correctAnswer?: string;
  awardedPoints: number | null;
  maxPoints: number;
  graderNote?: string;
}

export interface ExamArchiveEntry {
  id: string;
  submissionId?: string;
  examId?: string;
  examTitle: string;
  candidateName: string;
  candidateRank: string;
  candidateStation: string;
  result: ExamArchiveResult;
  totalPoints?: number | null;
  maxPoints?: number | null;
  percentage?: number | null;
  passPercentage?: number;
  elapsedSeconds?: number;
  examDate: string;
  /** Name of the responsible instructor (Ausbilder) entered during exam or archive entry */
  instructorName?: string;
  examinerName: string;
  notes: string;
  /** Complete per-question breakdown copied from evaluated exam submissions */
  questionResults?: ExamArchiveQuestionResult[];
  source: ExamArchiveSource;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// Dateiablage Sachgebiet 1 (PDFs & Google Links in 3+ Ordnern)
// ============================================================

export interface Sg1Folder {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export type Sg1FileType = 'pdf' | 'google_link';

export interface Sg1FileItem {
  id: string;
  folderId: string;
  type: Sg1FileType;
  title: string;
  description: string;
  /** Validated https/http URL for Google Links (Docs, Drive, Sheets, Slides, Forms) */
  externalUrl?: string;
  /** Original uploaded filename for PDFs */
  fileName?: string;
  /** File size in bytes for PDFs */
  fileSizeBytes?: number;
  /** Internal storage file name (never exposed to public URLs; served only via admin/sg1 endpoint) */
  storedFileName?: string;
  /** True when the PDF binary is available in persistent DB storage (false for legacy pre-DB files lost on restart) */
  fileAvailable?: boolean;
  createdById: string;
  createdByName: string;
  createdAt: string;
}

export interface Sg1RepositoryState {
  folders: Sg1Folder[];
  items: Sg1FileItem[];
  updatedAt: string;
}

export function createDefaultSg1Repository(): Sg1RepositoryState {
  const now = new Date().toISOString();
  return {
    folders: [
      {
        id: 'sg1_folder_ausbildung',
        name: 'Ausbildungsunterlagen & Präsentationen',
        description: 'Lehrgangsskripte, Schulungsfolien, Ausbildungspläne und Lehrmaterial der Feuerwehrschule (SG 1).',
        createdAt: now,
      },
      {
        id: 'sg1_folder_pruefungen',
        name: 'Prüfungen & Bewertungsbögen',
        description: 'Prüfungsvorlagen, Musterlösungen, Bewertungsraster und Google-Formulare für B1–B4 & Fachlehrgänge.',
        createdAt: now,
      },
      {
        id: 'sg1_folder_vorschriften',
        name: 'Dienstvorschriften & Google-Vorlagen',
        description: 'FwDV-PDFs, vorbeugender Brandschutz, Google-Drive-Ordner, Protokolle und interne Formulare.',
        createdAt: now,
      },
    ],
    items: [],
    updatedAt: now,
  };
}

// ============================================================
// SG 1 BF · Bearbeitbare Listen (Google Drive Link-Import + In-App-Editor)
// ============================================================

export type Sg1ListSourceType = 'sheets' | 'docs' | 'drive_file' | 'manual';

export const SG1_LIST_CATEGORIES = [
  'Lehrgangsliste',
  'Anwesenheitsliste',
  'Ausbildungsstand',
  'Prüfungsliste',
  'Inventar & Material',
  'Sonstiges',
] as const;

export interface Sg1ListRecord {
  id: string;
  title: string;
  description: string;
  category: string;
  driveUrl: string;
  driveSourceType: Sg1ListSourceType;
  columns: string[];
  rows: string[][];
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedById: string;
  updatedByName: string;
  updatedAt: string;
  lastSyncedFromDriveAt?: string;
}

export interface Sg1ListsState {
  lists: Sg1ListRecord[];
  updatedAt: string;
}

// ============================================================
// SG 1 Update-Ticker (nur Inhaber, Superadmin, Admin & Mitarbeiter SG 1)
// ============================================================

export type Sg1TickerCategory = 'info' | 'wichtig' | 'pruefung' | 'ausbildung';

export interface Sg1TickerEntry {
  id: string;
  title: string;
  message: string;
  category: Sg1TickerCategory;
  pinned: boolean;
  isActive: boolean;
  authorId: string;
  authorName: string;
  authorRank: string;
  createdAt: string;
  updatedAt: string;
}

export interface Sg1TickerState {
  items: Sg1TickerEntry[];
  updatedAt: string;
}

// ============================================================
// Anmeldeseite · Ausbildungs-Terminticker
// (Lesbar für alle auf der Anmeldeseite; Schreibrechte: Inhaber, Superadmin, Admin & SG 1–3)
// ============================================================

export type TrainingTickerDepartment = 'bf' | 'sg1' | 'sg2' | 'sg3' | 'rd' | 'ukk' | 'all';

export interface TrainingTickerEntry {
  id: string;
  title: string;
  /** ISO date string YYYY-MM-DD */
  date: string;
  /** Optional time string e.g. "19:00" or "19:00–21:00" */
  time: string;
  location: string;
  instructor: string;
  participants: string;
  department: TrainingTickerDepartment;
  notes: string;
  pinned: boolean;
  isActive: boolean;
  authorId?: string;
  authorName: string;
  authorRank: string;
  createdAt: string;
  updatedAt: string;
}

export interface TrainingTickerState {
  items: TrainingTickerEntry[];
  updatedAt: string;
}

export interface OwnerBroadcastMessage {
  id: string;
  message: string;
  authorId: string;
  authorName: string;
  authorRank: string;
  createdAt: string;
  expiresAt: string;
  durationMs: number;
}

// ============================================================
// Prüfungen & Auswertung (orientiert an BF-B4 Prüfung Zugführer)
// ============================================================

export type ExamQuestionType = 'short_text' | 'long_text' | 'single_choice' | 'multiple_choice';

export interface ExamQuestion {
  id: string;
  prompt: string;
  type: ExamQuestionType;
  required: boolean;
  /** Maximum achievable points for this question (0 for pure metadata like name/badge) */
  maxPoints: number;
  options?: string[];
  /** Only visible to Admin & SG 1 — stripped by server for normal exam takers */
  correctOptionIndex?: number;
  /** Multiple correct option indices for multiple_choice — stripped by server for normal exam takers */
  correctOptionIndices?: number[];
  /** Optional grading hint for Admin & SG 1 — stripped by server for normal exam takers */
  sampleAnswer?: string;
  /** Marks identifier fields such as Dienstnummer & Name */
  isIdentifierField?: boolean;
}

export type ExamDeliveryMode = 'native' | 'google_form';

export type ApplicantTrack = 'dual' | 'rettungsdienst';

export const APPLICANT_EXAM_ID = 'exam_einstellungstest_bf_koeln';
export const APPLICANT_EXAM_RD_ID = 'exam_einstellungstest_rd_koeln';

export function isApplicantExamId(examId?: string | null): boolean {
  return examId === APPLICANT_EXAM_ID || examId === APPLICANT_EXAM_RD_ID;
}

export interface ExamDefinition {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  durationMinutes: number;
  passPercentage: number;
  isActive: boolean;
  /** Marks the dedicated applicant entrance tests (sole exams visible to temporary accounts, editable/gradable by SG 1-3 + Admin/Superadmin) */
  isApplicantExam?: boolean;
  /** Distinguishes temporary applicant track: Dualer Mitarbeiter (BF) vs. Rettungsdienst Mitarbeiter (RD) */
  applicantTrack?: ApplicantTrack;
  deliveryMode?: ExamDeliveryMode;
  googleFormUrl?: string;
  questions: ExamQuestion[];
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export function isApplicantExamDef(exam?: Partial<ExamDefinition> | null): boolean {
  if (!exam) return false;
  return Boolean(exam.isApplicantExam || isApplicantExamId(exam.id));
}

export function getApplicantExamTrack(exam?: Partial<ExamDefinition> | null): ApplicantTrack | null {
  if (!exam || !isApplicantExamDef(exam)) return null;
  if (exam.applicantTrack === 'rettungsdienst' || exam.id === APPLICANT_EXAM_RD_ID) {
    return 'rettungsdienst';
  }
  return 'dual';
}

export interface ExamAnswerRecord {
  questionId: string;
  textAnswer?: string;
  selectedOptionIndex?: number | null;
  selectedOptionIndices?: number[];
  awardedPoints?: number | null;
  graderNote?: string;
}

export type ExamSubmissionStatus = 'submitted' | 'passed' | 'failed';

export interface ExamSubmission {
  id: string;
  examId: string;
  examTitle: string;
  userId: string;
  rpName: string;
  rank: string;
  station: string;
  /** Value entered in question 1 ("Dienstnummer und Name") */
  candidateIdentifier: string;
  /** Required instructor name (Ausbilder) entered before submitting the exam */
  instructorName?: string;
  startedAt: string;
  submittedAt: string;
  elapsedSeconds: number;
  status: ExamSubmissionStatus;
  answers: ExamAnswerRecord[];
  autoPoints: number;
  totalPoints: number;
  maxPoints: number;
  percentage: number;
  passPercentage: number;
  graderComment: string;
  gradedById?: string;
  gradedByName?: string;
  gradedAt?: string;
  /** Unique per-login session ID (isolates own-submission view on shared temporary test accounts) */
  sessionJti?: string;
}

export function createDefaultApplicantExam(): ExamDefinition {
  const now = new Date().toISOString();
  return {
    id: APPLICANT_EXAM_ID,
    title: 'Einstellungstest Berufsfeuerwehr Köln',
    subtitle: 'Dualer Mitarbeiter · Berufsfeuerwehr Köln',
    description:
      'Für Duale Mitarbeiter (Feuerwehr & Rettungsdienst). Keine Vorkenntnisse erforderlich. 15 Fragen · 20 Punkte · Bestanden ab 16 Punkten (80 %). Nach der Abgabe wird dein Test durch SG 1–3 BF bzw. die Leitung ausgewertet und im Anschluss dein Konto freigeschaltet.',
    durationMinutes: 30,
    passPercentage: 80,
    isActive: true,
    isApplicantExam: true,
    applicantTrack: 'dual',
    deliveryMode: 'native',
    createdByName: 'Sachgebiet 2 · Personalverwaltung',
    createdAt: now,
    updatedAt: now,
    questions: [
      {
        id: 'et_id_name',
        prompt: 'Vor- und Nachname',
        type: 'short_text',
        required: true,
        maxPoints: 0,
        isIdentifierField: true,
      },
      {
        id: 'et_id_ticket',
        prompt: 'Ticketnummer',
        type: 'short_text',
        required: true,
        maxPoints: 0,
        isIdentifierField: true,
      },
      {
        id: 'et_q1',
        prompt:
          'Bei einem Unfall brennt der Motorraum. Gleichzeitig klemmt die Fahrertür. Welche Zuordnung stimmt?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: [
          'Beides zählt zur Brandbekämpfung, solange das Fahrzeug brennt.',
          'Das Löschen ist Brandbekämpfung, das Öffnen der verklemmten Tür zur Rettung ist technische Hilfeleistung.',
          'Beides zählt zur technischen Hilfeleistung, weil ein Unfall die Ursache war.',
        ],
        correctOptionIndex: 1,
        sampleAnswer:
          'Das Löschen ist Brandbekämpfung, das Öffnen der verklemmten Tür zur Rettung ist technische Hilfeleistung.',
      },
      {
        id: 'et_q2',
        prompt:
          'Das Navi zeigt den Haupteingang einer Klinik. Laut Auftrag soll der Rettungswagen zur rückwärtigen Notaufnahme. Welche Route wählen Sie?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: [
          'Die bestätigte Zufahrt zur Notaufnahme, auch wenn sie 300 Meter länger ist.',
          'Die kürzeste Strecke zum Haupteingang, weil beide Eingänge dieselbe Adresse haben.',
        ],
        correctOptionIndex: 0,
        sampleAnswer:
          'Die bestätigte Zufahrt zur Notaufnahme, auch wenn sie 300 Meter länger ist.',
      },
      {
        id: 'et_q3',
        prompt:
          'Auf der Autobahn steht ein Unfallwagen hinter einer Kurve. Es regnet, und am Stauende bremsen Fahrzeuge stark. Welche zwei Risiken ergeben sich daraus?',
        type: 'multiple_choice',
        required: true,
        maxPoints: 2,
        options: [
          'Nachfolgende Fahrer sehen das Stauende möglicherweise zu spät.',
          'Der Regen verkürzt den Bremsweg der nachfolgenden Fahrzeuge.',
          'Am Stauende kann es zu weiteren Zusammenstößen kommen.',
          'Die Kurve schützt den Unfallort vor nachfolgendem Verkehr.',
        ],
        correctOptionIndices: [0, 2],
        sampleAnswer:
          'Nachfolgende Fahrer sehen das Stauende möglicherweise zu spät + Am Stauende kann es zu weiteren Zusammenstößen kommen.',
      },
      {
        id: 'et_q4',
        prompt:
          'Das TLF 4000 hat 4.000 Liter Wasser an Bord. Zwei Strahlrohre geben gleichzeitig je 250 Liter pro Minute ab. Es fließt kein Wasser nach. Wie lange reicht der Vorrat rechnerisch?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: ['6 Minuten', '10 Minuten', '8 Minuten', '16 Minuten'],
        correctOptionIndex: 2,
        sampleAnswer: '8 Minuten (4.000 L / 500 L pro Minute)',
      },
      {
        id: 'et_q5',
        prompt:
          'Bei einer Übung sind noch 1.800 Liter im Tank. Pro Minute fließen 400 Liter heraus und 150 Liter hinein. Wie viel bleibt nach vier Minuten?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: ['800 Liter', '200 Liter', '1.200 Liter'],
        correctOptionIndex: 0,
        sampleAnswer: '800 Liter (Nettoabfluss 250 L/Min × 4 Min = 1.000 L; 1.800 − 1.000 = 800 L)',
      },
      {
        id: 'et_q6',
        prompt:
          'Ein Kollege widerspricht Ihnen vor anderen lautstark. Er sagt, die geplante Zufahrt sei durch einen Lkw blockiert. Welche zwei Punkte gehören zu einer guten Reaktion?',
        type: 'multiple_choice',
        required: true,
        maxPoints: 2,
        options: [
          'Die Zufahrt wie geplant nutzen und den Hinweis nach dem Einsatz prüfen.',
          'Den Hinweis zur Blockade sofort sachlich klären.',
          'Den Tonfall vor der Weiterfahrt im ganzen Team diskutieren.',
          'Den persönlichen Konflikt später unter vier Augen besprechen.',
        ],
        correctOptionIndices: [1, 3],
        sampleAnswer:
          'Den Hinweis zur Blockade sofort sachlich klären + Den persönlichen Konflikt später unter vier Augen besprechen.',
      },
      {
        id: 'et_q7',
        prompt:
          'Ein Anrufer meldet einen Kellerbrand und legt nach der Ortsangabe auf. Welche zwei Aufgaben liegen jetzt bei der Leitstelle?',
        type: 'multiple_choice',
        required: true,
        maxPoints: 2,
        options: [
          'Passende Einsatzkräfte zum gemeldeten Ort schicken.',
          'Als gesichert melden, dass niemand im Keller ist.',
          'Versuchen, den Anrufer für weitere Informationen zu erreichen.',
          'Die Brandursache anhand der Adresse festlegen.',
        ],
        correctOptionIndices: [0, 2],
        sampleAnswer:
          'Passende Einsatzkräfte zum gemeldeten Ort schicken + Versuchen, den Anrufer für weitere Informationen zu erreichen.',
      },
      {
        id: 'et_q8',
        prompt:
          'Auf der Neuen Straße sehen Sie Rauch aus zwei Fenstern. Eine Nachbarin vermutet noch jemanden im Haus. Welche Rückmeldung trennt Beobachtung und Vermutung korrekt?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: [
          '„Neue Straße, zwei Wohnungen brennen, eine Person eingeschlossen.“',
          '„Neue Straße, Rauch aus zwei Fenstern, Gebäude vermutlich leer.“',
          '„Neue Straße, Rauch aus zwei Fenstern. Laut Nachbarin eventuell eine Person im Haus, noch unbestätigt.“',
        ],
        correctOptionIndex: 2,
        sampleAnswer:
          '„Neue Straße, Rauch aus zwei Fenstern. Laut Nachbarin eventuell eine Person im Haus, noch unbestätigt.“',
      },
      {
        id: 'et_q9',
        prompt:
          'Vor einem Hauseingang stehen Schaulustige. Die Trage muss dort hindurch. Was sagen Sie zuerst?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: [
          '„Gehen Sie bitte hinter das Fahrzeug, dort erklären wir Ihnen gleich den Einsatz.“',
          '„Bitte treten Sie rechts an die Hauswand und halten Sie den Weg für die Trage frei.“',
          '„Wer den Patienten kennt, kann hier bleiben. Alle anderen bitte zurück.“',
        ],
        correctOptionIndex: 1,
        sampleAnswer:
          '„Bitte treten Sie rechts an die Hauswand und halten Sie den Weg für die Trage frei.“',
      },
      {
        id: 'et_q10',
        prompt:
          'Ein Notarzt kommt mit einem eigenen Fahrzeug zum Rettungswagen. Der Patient muss liegend und unter Betreuung in die Klinik. Welche Aussage passt?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: [
          'Der Rettungswagen übernimmt den Transport. Der Notarzt kann bei Bedarf mitfahren.',
          'Sobald der Arzt eintrifft, wechselt der Patient für den Transport ins Notarzteinsatzfahrzeug.',
        ],
        correctOptionIndex: 0,
        sampleAnswer:
          'Der Rettungswagen übernimmt den Transport. Der Notarzt kann bei Bedarf mitfahren.',
      },
      {
        id: 'et_q11',
        prompt:
          'Eine Patientin wirkt nervös und antwortet kaum. Ihr Begleiter beantwortet jede Frage sofort. Wie erfahren Sie am besten, wie sie selbst die Situation erlebt?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: [
          'Den Begleiter zuerst alles schildern lassen und seine Aussagen als ihre Angaben dokumentieren.',
          'Der Patientin mehrere kurze Fragen auf einmal stellen, damit sie sich eine aussuchen kann.',
          'Die Patientin direkt ansprechen, eine verständliche Frage stellen und ihr Zeit zum Antworten geben.',
        ],
        correctOptionIndex: 2,
        sampleAnswer:
          'Die Patientin direkt ansprechen, eine verständliche Frage stellen und ihr Zeit zum Antworten geben.',
      },
      {
        id: 'et_q12',
        prompt:
          'Ein Patient berichtet von Schmerzen seit dem Morgen. Welche zwei Fragen helfen besonders, die Veränderung im Verlauf einzuschätzen?',
        type: 'multiple_choice',
        required: true,
        maxPoints: 2,
        options: [
          '„Wie stark waren die Schmerzen zu Beginn und wie stark sind sie jetzt?“',
          '„Gab es zwischendurch Zeiten ganz ohne Schmerzen?“',
          '„In welcher Klinik waren Sie zuletzt?“',
          '„Wer hat den Rettungswagen gerufen?“',
        ],
        correctOptionIndices: [0, 1],
        sampleAnswer:
          'Schmerzstärke im Verlauf (Beginn vs. jetzt) + schmerzfreie Phasen zwischendurch.',
      },
      {
        id: 'et_q13',
        prompt:
          'Nach einem Einsatz im Ort fragt ein Bekannter, ob sein Nachbar im Rettungswagen war. Was ist die passende Antwort?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: [
          '„Ich kann bestätigen, dass er mitgefahren ist. Die Diagnose bleibt vertraulich.“',
          '„Ich kann dir keine Auskunft darüber geben, wer von uns betreut wurde.“',
          '„Ich sage dir nur, in welche Klinik wir gefahren sind.“',
        ],
        correctOptionIndex: 1,
        sampleAnswer:
          '„Ich kann dir keine Auskunft darüber geben, wer von uns betreut wurde.“ (Schweigepflicht)',
      },
      {
        id: 'et_q14',
        prompt:
          'Ein Rettungswagen wird um 18:47 Uhr alarmiert. Er rückt nach 3 Minuten aus, fährt 12 Minuten und bleibt 16 Minuten vor Ort. Wann beginnt die Fahrt zur Klinik?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: ['19:15 Uhr', '19:02 Uhr', '19:18 Uhr', '19:21 Uhr'],
        correctOptionIndex: 2,
        sampleAnswer: '19:18 Uhr (18:47 + 3 + 12 + 16 = 19:18 Uhr)',
      },
      {
        id: 'et_q15',
        prompt:
          'Nach einem Fahrradsturz wissen Sie, dass ein Passant den Patienten sitzend fand. Der Patient selbst erinnert sich nicht an den Sturz. Welche zwei Aussagen dürfen Sie so an die Klinik übergeben?',
        type: 'multiple_choice',
        required: true,
        maxPoints: 2,
        options: [
          '„Ein Passant hat den Patienten nach eigener Aussage sitzend vorgefunden.“',
          '„Der Patient kann sich nach eigener Aussage nicht an den Sturz erinnern.“',
          '„Der Patient hat sich nach dem Sturz selbstständig hingesetzt.“',
          '„Der Patient war nach dem Sturz durchgehend bei Bewusstsein.“',
        ],
        correctOptionIndices: [0, 1],
        sampleAnswer:
          'Nur gesicherte Fremd- und Eigenangaben übergeben (keine Vermutungen über Sturzhergang oder Bewusstseinslage).',
      },
    ],
  };
}

export function createDefaultApplicantRdExam(): ExamDefinition {
  const now = new Date().toISOString();
  return {
    id: APPLICANT_EXAM_RD_ID,
    title: 'Einstellungstest Rettungsdienst',
    subtitle: 'Rettungsdienst Mitarbeiter · Rettungsdienst Köln',
    description:
      'Einstellungstest für Rettungsdienst Mitarbeiter. Bitte beantworte alle Fragen eigenständig und gewissenhaft. Nach der Abgabe wird dein Test durch SG 1–3 BF bzw. die Leitung ausgewertet und im Anschluss dein Konto freigeschaltet.',
    durationMinutes: 45,
    passPercentage: 75,
    isActive: true,
    isApplicantExam: true,
    applicantTrack: 'rettungsdienst',
    deliveryMode: 'native',
    createdByName: 'Sachgebiet 2 · Personalverwaltung',
    createdAt: now,
    updatedAt: now,
    questions: [
      {
        id: 'rd_id_name',
        prompt: 'Vor und Nachname',
        type: 'short_text',
        required: true,
        maxPoints: 0,
        isIdentifierField: true,
      },
      {
        id: 'rd_q1',
        prompt: 'Was bedeutet das C im XABCDE-Schema?',
        type: 'short_text',
        required: true,
        maxPoints: 1,
        sampleAnswer:
          'Circulation / Kreislauf (Kreislaufbeurteilung, Puls, Blutdruck, Rekapillarisierungszeit, Schockzeichen)',
      },
      {
        id: 'rd_q2',
        prompt: 'Was bedeutet RTW ausgeschrieben?',
        type: 'short_text',
        required: true,
        maxPoints: 1,
        sampleAnswer: 'Rettungswagen (auch Rettungstransportwagen)',
      },
      {
        id: 'rd_q3',
        prompt: 'Nenne mir alle 5 Exitus Regeln',
        type: 'multiple_choice',
        required: true,
        maxPoints: 5,
        options: [
          'Großer Durchschuss im Kopf',
          'Großer Steckschuss im Kopf',
          'Großes Ballistisches Trauma am Kopf',
          'Große Quetschverletzung am Kopf',
          'Große Fraktur am Kopf',
          'Jegliche Avulsion am Kopf',
          'Großer Durchschuss im Brustkorb',
          '3 oder mehr Avulsionen am Körper',
          'Reanimationsmaßnahmen über 10min ohne Lebenszeichen',
        ],
        correctOptionIndices: [0, 5, 6, 7, 8],
        sampleAnswer:
          'Standard-Vorbelegung (5 Exitus-Regeln) – bitte ggf. in „Einstellungstest bearbeiten“ an die aktuelle RD-SOP Köln anpassen.',
      },
      {
        id: 'rd_q4',
        prompt: 'Mit welchem Medizinischen Gerät kann man die Herzaktivitäten prüfen?',
        type: 'long_text',
        required: true,
        maxPoints: 1,
        sampleAnswer: 'EKG (Elektrokardiogramm / EKG-Monitor)',
      },
      {
        id: 'rd_q5',
        prompt: 'Welche Maßnahme wird zuerst Priorisiert?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: ['Wundversorgung', 'Zugang', 'EKG Kleben'],
        correctOptionIndex: 0,
        sampleAnswer: 'Wundversorgung',
      },
      {
        id: 'rd_q6',
        prompt: 'Was ist ein Defibrillator?',
        type: 'long_text',
        required: true,
        maxPoints: 1,
        sampleAnswer:
          'Medizinisches Gerät zur Abgabe kontrollierter Stromstöße bei lebensbedrohlichen Herzrhythmusstörungen (z. B. Kammerflimmern).',
      },
      {
        id: 'rd_q7',
        prompt: 'Warum sollte man im Rettungsdienst einmal Handschuhe tragen?',
        type: 'long_text',
        required: true,
        maxPoints: 1,
        sampleAnswer:
          'Zum Eigen- und Patientenschutz (Hygiene, Infektionsschutz, Schutz vor Kontakt mit Blut, Körperflüssigkeiten und Keimen).',
      },
      {
        id: 'rd_q8',
        prompt: 'Was bedeutet Asystolie?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: ['Keine Herzaktivität', 'Normale Herzaktivität', 'Erhöhte Herzaktivität'],
        correctOptionIndex: 0,
        sampleAnswer: 'Keine Herzaktivität',
      },
      {
        id: 'rd_q9',
        prompt: 'Was bedeutet das „A“ im ABCDE-Schema?',
        type: 'multiple_choice',
        required: true,
        maxPoints: 1,
        options: ['Atmung', 'Atemweg', 'Allgemeinzustand'],
        correctOptionIndices: [1],
        sampleAnswer: 'Atemweg (Airway)',
      },
      {
        id: 'rd_q10',
        prompt: 'Was bedeutet HLW?',
        type: 'short_text',
        required: true,
        maxPoints: 1,
        sampleAnswer: 'Herz-Lungen-Wiederbelebung',
      },
      {
        id: 'rd_q11',
        prompt: 'Was ist die wichtigste Regel bei einem Rettungseinsatz?',
        type: 'short_text',
        required: true,
        maxPoints: 1,
        sampleAnswer: 'Eigenschutz geht immer vor!',
      },
      {
        id: 'rd_q12',
        prompt: 'Was ist bei Verdacht auf eine Wirbelsäulenverletzung sinnvoll?',
        type: 'multiple_choice',
        required: true,
        maxPoints: 1,
        options: [
          'Person unnötig bewegen',
          'Die Person möglichst ruhig halten',
          'Die Person zum Aufstehen auffordern',
        ],
        correctOptionIndices: [1],
        sampleAnswer: 'Die Person möglichst ruhig halten',
      },
      {
        id: 'rd_q13',
        prompt:
          'Ein Patient ist stark alkoholisiert und wird ihnen gegenüber aggressiv. Was reagieren Sie?',
        type: 'long_text',
        required: true,
        maxPoints: 2,
        sampleAnswer:
          'Eigenschutz wahren, Abstand halten, ruhig und deeskalierend kommunizieren, ggf. Rückzug und Polizei über die Leitstelle nachfordern.',
      },
      {
        id: 'rd_q14',
        prompt: 'Wofür kann die Schmerzskala von 0 bis 10 verwendet werden?',
        type: 'long_text',
        required: true,
        maxPoints: 1,
        sampleAnswer:
          'Zur Einschätzung und Dokumentation der subjektiven Schmerzstärke (0 = keine Schmerzen, 10 = stärkste vorstellbare Schmerzen) sowie zur Verlaufskontrolle.',
      },
      {
        id: 'rd_q15',
        prompt: 'Was sollte bei einer Patientenübergabe weitergegeben werden?',
        type: 'multiple_choice',
        required: true,
        maxPoints: 1,
        options: [
          'Beobachtungen, Beschwerden und wichtige Veränderungen',
          'Ausschließlich die eigene Vermutung zur Diagnose',
          'Nur der Name der betroffenen Person',
        ],
        correctOptionIndices: [0],
        sampleAnswer: 'Beobachtungen, Beschwerden und wichtige Veränderungen',
      },
      {
        id: 'rd_q16',
        prompt: 'Für was steht der Statuscode 2?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: [
          'Über Funk Einsatz Bereit',
          'Auf Einsatz Anfahrt',
          'Über Wache Einsatz Bereit',
        ],
        correctOptionIndex: 2,
        sampleAnswer: 'Über Wache Einsatz Bereit',
      },
      {
        id: 'rd_q17',
        prompt: 'Für was steht der Statuscode 4?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: ['Auf Einsatzfahrt', 'An Einsatzstelle angekommen', 'Sprechwunsch'],
        correctOptionIndex: 1,
        sampleAnswer: 'An Einsatzstelle angekommen',
      },
      {
        id: 'rd_q18',
        prompt: 'Für was steht der Statuscode 6?',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: [
          'Patient aufgenommen zum UKK',
          'Sprechwunsch',
          'Nicht Einsatz Bereit',
        ],
        correctOptionIndex: 2,
        sampleAnswer: 'Nicht Einsatz Bereit',
      },
      {
        id: 'rd_q19',
        prompt: 'Nenne mir den Optimal Entlassungs Blutdruck wert in Köln',
        type: 'single_choice',
        required: true,
        maxPoints: 1,
        options: ['105/70', '120/80', '90/60', '110/70'],
        correctOptionIndex: 1,
        sampleAnswer: '120/80',
      },
      {
        id: 'rd_q20',
        prompt: 'Was tust du, wenn du bei einer Maßnahme unsicher bist?',
        type: 'long_text',
        required: true,
        maxPoints: 1,
        sampleAnswer:
          'Keine riskanten Maßnahmen eigenmächtig durchführen, Rücksprache mit Kollegen, Vorgesetzten oder Notarzt/Klinik halten und ggf. Unterstützung anfordern.',
      },
      {
        id: 'rd_q21',
        prompt: 'Was bedeutet „Atemnot“?',
        type: 'long_text',
        required: true,
        maxPoints: 1,
        sampleAnswer:
          'Subjektives Gefühl, nicht genügend Luft zu bekommen / erschwerte Atmung (Dyspnoe).',
      },
      {
        id: 'rd_q22',
        prompt: 'Bist du Sicher das du Abgeben möchtest?',
        type: 'single_choice',
        required: true,
        maxPoints: 0,
        options: ['Ja'],
        correctOptionIndex: 0,
      },
    ],
  };
}

export function createDefaultExams(): ExamDefinition[] {
  const now = new Date().toISOString();
  return [
    createDefaultApplicantExam(),
    createDefaultApplicantRdExam(),
    {
      id: 'exam_bf_b4_zugfuehrer',
      title: 'Prüfung Zugführer',
      subtitle: 'BF-B4 Theorieprüfung',
      description:
        'Prüfungsdauer: 45 Minuten · Bestehen: mindestens 50 % der Gesamtpunktzahl. Bitte bearbeite die Prüfung selbstständig und innerhalb der vorgegebenen Zeit. Nach abgeschlossener Korrektur durch das Sachgebiet 1 wird das Ergebnis hier hinterlegt.',
      durationMinutes: 45,
      passPercentage: 50,
      isActive: true,
      createdByName: 'Sachgebiet 1 · Feuerwehrschule',
      createdAt: now,
      updatedAt: now,
      questions: [
        {
          id: 'q1_dienstnummer_name',
          prompt: 'Dienstnummer und Name',
          type: 'short_text',
          required: true,
          maxPoints: 0,
          isIdentifierField: true,
        },
        {
          id: 'q2_einsatztaktiken',
          prompt: 'Welche vier Einsatztaktiken kennt der Zugführer?',
          type: 'short_text',
          required: true,
          maxPoints: 4,
          sampleAnswer: 'Angriff, Verteidigung, Rückzug, Hinhaltender Einsatz (bzw. Retten, Löschen, Bergen, Schützen je nach Lehrgangsskript)',
        },
        {
          id: 'q3_einsatzlehre',
          prompt: 'Mit welcher Frage beschäftigt sich die Einsatzlehre?',
          type: 'short_text',
          required: true,
          maxPoints: 2,
          sampleAnswer: 'Wie / nach welchen Grundsätzen und Verfahren werden Einsatzkräfte und Einsatzmittel zweckmäßig eingesetzt?',
        },
        {
          id: 'q4_verbrennung',
          prompt: 'Was muss stimmen, damit die Verbrennung stattfinden kann?',
          type: 'single_choice',
          required: true,
          maxPoints: 2,
          options: ['Zündverhalten?', 'Mischungsverhältnis?', 'Siedepunkt?'],
          correctOptionIndex: 1,
          sampleAnswer: 'Mischungsverhältnis (Brennstoff + Sauerstoff im richtigen Mengenverhältnis)',
        },
        {
          id: 'q5_fuehrungssystem',
          prompt: 'Welche drei Punkte gehören zum Führungssystem?',
          type: 'single_choice',
          required: true,
          maxPoints: 2,
          options: [
            'Führungsorganisation, Führungsvorgang, Führungsmittel',
            'Führungsaufgabe, Führungsfahrzeug, Führungskraft',
          ],
          correctOptionIndex: 0,
          sampleAnswer: 'Führungsorganisation, Führungsvorgang, Führungsmittel (FwDV 100)',
        },
        {
          id: 'q6_fuehrungsvorgang',
          prompt: 'Welches sind die 3 wichtigsten Punkte des Führungsvorgangs?',
          type: 'short_text',
          required: true,
          maxPoints: 3,
          sampleAnswer: '1. Lagefeststellung (Erkundung/Kontrolle), 2. Planung (Beurteilung/Entschluss), 3. Befehlsgebung (FwDV 100)',
        },
        {
          id: 'q7_5fach_befehl',
          prompt: 'Was wird unter dem 5-Fach Befehl verstanden?',
          type: 'single_choice',
          required: true,
          maxPoints: 2,
          options: [
            'Einheit, Auftrag, Mittel, Ziel, Weg',
            'Lage, Absicht, Auftrag, Mittel, Standort',
          ],
          correctOptionIndex: 0,
          sampleAnswer: 'Einheit – Auftrag – Mittel – Ziel – Weg',
        },
        {
          id: 'q8_atemgifte',
          prompt: 'Auf wen wirkt die Gefahr Atemgifte?',
          type: 'single_choice',
          required: true,
          maxPoints: 2,
          options: ['Menschen', 'Tiere', 'Umwelt', 'Sachwerte'],
          correctOptionIndex: 0,
          sampleAnswer: 'Menschen (in der AAAA-C-EEEE-Matrix primär Menschen/Lebewesen)',
        },
        {
          id: 'q9_einsatzmethoden',
          prompt: 'Welche beiden Einsatzmethoden kennen Sie?',
          type: 'single_choice',
          required: true,
          maxPoints: 2,
          options: [
            'Einsatz mit und ohne Führungsmittel?',
            'Einsatz mit und ohne Führungskräfte?',
            'Einsatz mit und ohne Bereitstellung?',
          ],
          correctOptionIndex: 2,
          sampleAnswer: 'Einsatz mit Bereitstellung und Einsatz ohne Bereitstellung (FwDV 3)',
        },
        {
          id: 'q10_ziel_fuehrungssystem',
          prompt: 'Was ist das Ziel des Führungssystems?',
          type: 'single_choice',
          required: true,
          maxPoints: 2,
          options: [
            'Erfüllung aller Führungsaufgaben?',
            'Erfüllung aller Führungsvorgänge?',
            'Erfüllung aller Führungsmittel?',
          ],
          correctOptionIndex: 0,
          sampleAnswer: 'Erfüllung aller Führungsaufgaben (FwDV 100)',
        },
        {
          id: 'q11_melden_schema',
          prompt: 'Was beinhaltet das MELDEN-Schema?',
          type: 'long_text',
          required: true,
          maxPoints: 6,
          sampleAnswer: 'M – Meldender, E – Einsatzstelle, L – Lage, D – Durchgeführte Maßnahmen, E – Eingesetzte Kräfte, N – Nachforderungen',
        },
        {
          id: 'q12_haus_regel',
          prompt: 'Was beinhaltet die HAUS-Regel?',
          type: 'long_text',
          required: true,
          maxPoints: 4,
          sampleAnswer: 'H – Hilfskräfte/Hilfeleistung bzw. Halt, A – Absichern / Abstand, U – Unfallstelle / Umgebung, S – Sichern / Selbstschutz (je nach Kölner Ausbildungsstandard)',
        },
        {
          id: 'q13_verhaeltnismaessigkeit',
          prompt: 'Beschreiben Sie kurz den Grundsatz der Verhältnismäßigkeit.',
          type: 'long_text',
          required: true,
          maxPoints: 4,
          sampleAnswer: 'Eine Maßnahme muss geeignet, erforderlich (mildestes Mittel) und angemessen sein – der entstehende Schaden darf nicht außer Verhältnis zum angestrebten Erfolg stehen.',
        },
        {
          id: 'q14_stgb_34',
          prompt: 'Was regelt der §34 im Strafgesetzbuch?',
          type: 'single_choice',
          required: true,
          maxPoints: 2,
          options: ['Wegerechte?', 'Rechtfertigende Notstand?', 'Sonderrechte?'],
          correctOptionIndex: 1,
          sampleAnswer: 'Rechtfertigender Notstand (§ 34 StGB)',
        },
        {
          id: 'q15_4_saeulen_zugfuehrung',
          prompt: 'Was sind die 4 Säulen der Zugführung?',
          type: 'long_text',
          required: true,
          maxPoints: 4,
          sampleAnswer: 'Taktik, Technik, Führung, Recht / Organisation (je nach Lehrgangsunterlagen BF Köln SG 1)',
        },
      ],
    },
  ];
}
