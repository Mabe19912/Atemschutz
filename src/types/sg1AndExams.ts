export type UserRole = 'owner' | 'superadmin' | 'admin' | 'sg1' | 'sg2' | 'sg3' | 'user';

export const MAX_SUPERADMINS = 2;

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
    description: 'SG 1 BF · Feuerwehrschule & Vorbeugende Gefahrenabwehr · Zugriff auf Dateiablage SG 1 BF, Urkundengenerator & Prüfungen',
  },
  {
    value: 'sg2',
    label: 'Mitarbeiter SG 2 BF',
    shortLabel: 'Mitarbeiter SG 2 BF',
    description: 'SG 2 BF · Verwaltung · Beförderungsurkunden, Verdienstabzeichen & Zulassungen',
  },
  {
    value: 'sg3',
    label: 'Mitarbeiter SG 3 BF',
    shortLabel: 'Mitarbeiter SG 3 BF',
    description: 'SG 3 BF · Rettungsdienst (Berufsfeuerwehr Köln)',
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
    description: 'Vollzugriff auf alle Bereiche inkl. Prüfungsablage & Ernennung von Administratoren (max. 2)',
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

export function hasExamArchiveAccess(role: unknown): boolean {
  return isSuperAdminOrOwner(role);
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

export function hasSg1Access(role: unknown): boolean {
  const normalized = normalizeUserRole(role);
  return isAdminOrHigher(normalized) || normalized === 'sg1';
}

export function hasSg2Access(role: unknown): boolean {
  const normalized = normalizeUserRole(role);
  return isAdminOrHigher(normalized) || normalized === 'sg2';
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

export interface ExamDefinition {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  durationMinutes: number;
  passPercentage: number;
  isActive: boolean;
  deliveryMode?: ExamDeliveryMode;
  googleFormUrl?: string;
  questions: ExamQuestion[];
  createdByName: string;
  createdAt: string;
  updatedAt: string;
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
}

export function createDefaultExams(): ExamDefinition[] {
  const now = new Date().toISOString();
  return [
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
