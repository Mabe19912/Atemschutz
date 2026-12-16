export type DutyOrg = 'bf' | 'ukk';

export type DutyWeekdayKey = 'mo' | 'di' | 'mi' | 'do' | 'fr' | 'sa' | 'so';

export interface DutyWeekdayDef {
  key: DutyWeekdayKey;
  shortLabel: string;
  label: string;
}

export const DUTY_WEEKDAYS: DutyWeekdayDef[] = [
  { key: 'mo', shortLabel: 'Mo', label: 'Montag' },
  { key: 'di', shortLabel: 'Di', label: 'Dienstag' },
  { key: 'mi', shortLabel: 'Mi', label: 'Mittwoch' },
  { key: 'do', shortLabel: 'Do', label: 'Donnerstag' },
  { key: 'fr', shortLabel: 'Fr', label: 'Freitag' },
  { key: 'sa', shortLabel: 'Sa', label: 'Samstag' },
  { key: 'so', shortLabel: 'So', label: 'Sonntag' },
];

export interface DutyShiftRowDef {
  id: string;
  label: string;
  timeRange: string;
  description: string;
  accent: 'amber' | 'rose' | 'sky' | 'emerald' | 'slate';
}

export const BF_DUTY_SHIFT_ROWS: DutyShiftRowDef[] = [
  {
    id: 'bf_wa1',
    label: 'Wachabteilung 1 (24h)',
    timeRange: '07:30 – 07:30',
    description: '24-Stunden-Wachdienst Feuerwache 2 · Löschzug & Sonderfahrzeuge',
    accent: 'amber',
  },
  {
    id: 'bf_wa2',
    label: 'Wachabteilung 2 (24h)',
    timeRange: '07:30 – 07:30',
    description: '24-Stunden-Wachdienst Feuerwache 2 · Ablösung & Einsatzbereitschaft',
    accent: 'amber',
  },
  {
    id: 'bf_wa3',
    label: 'Wachabteilung 3 (24h)',
    timeRange: '07:30 – 07:30',
    description: '24-Stunden-Wachdienst Feuerwache 2 · Reserve & Ausbildung',
    accent: 'sky',
  },
  {
    id: 'bf_fuehrung',
    label: 'Führungs- & Tagesdienst',
    timeRange: '08:00 – 16:30',
    description: 'A-/B-Dienst, Leitstelle, ASÜ-Koordination & Sachgebiete SG 1 BF – SG 3 BF',
    accent: 'slate',
  },
];

export const UKK_DUTY_SHIFT_ROWS: DutyShiftRowDef[] = [
  {
    id: 'ukk_frueh',
    label: 'Frühdienst (Klinik & RD)',
    timeRange: '06:00 – 14:00',
    description: 'Zentrale Notaufnahme, Schockraum, NEF & RTW Frühdienst',
    accent: 'rose',
  },
  {
    id: 'ukk_spaet',
    label: 'Spätdienst (Klinik & RD)',
    timeRange: '14:00 – 22:00',
    description: 'Klinikbetrieb, Übergabe, Rettungsdienst & Krankentransport',
    accent: 'rose',
  },
  {
    id: 'ukk_nacht',
    label: 'Nachtdienst (Klinik & RD)',
    timeRange: '22:00 – 06:00',
    description: 'Nachtbereitschaft Notaufnahme, Intensiv & 24h-Rettungsmittel',
    accent: 'sky',
  },
  {
    id: 'ukk_notarzt',
    label: 'Notarzt / Hintergrund (LNA · OrgL)',
    timeRange: '24h Rufbereitschaft',
    description: 'Ärztliche Direktion, Notarzt vom Dienst, LNA & OrgL RD',
    accent: 'emerald',
  },
];

export function getDutyShiftRows(org: DutyOrg): DutyShiftRowDef[] {
  return org === 'ukk' ? UKK_DUTY_SHIFT_ROWS : BF_DUTY_SHIFT_ROWS;
}

export interface DutyScheduleAssignment {
  id: string;
  userId?: string;
  name: string;
  rank?: string;
  roleNote?: string;
  addedAt: string;
  addedBy?: string;
}

export interface DutyScheduleState {
  org: DutyOrg;
  title: string;
  weekLabel: string;
  notice: string;
  /** Key: `${shiftId}:${dayKey}` */
  cells: Record<string, DutyScheduleAssignment[]>;
  updatedAt: string;
  updatedBy: string;
}

export function createDefaultDutySchedule(org: DutyOrg, weekLabel = ''): DutyScheduleState {
  return {
    org,
    title:
      org === 'ukk'
        ? 'Dienstplanung · Unfallkliniken Köln (UKK)'
        : 'Dienstplanung · Berufsfeuerwehr Köln',
    weekLabel: weekLabel || 'Aktuelle Dienstwoche',
    notice:
      org === 'ukk'
        ? 'Getrennter UKK-Dienstplan für Klinik, Notaufnahme, Notarzt und Rettungsdienst.'
        : 'Getrennter BF-Dienstplan für Wachabteilungen, 24h-Dienst und Führungsdienst.',
    cells: {},
    updatedAt: '',
    updatedBy: '',
  };
}
