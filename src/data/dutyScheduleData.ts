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

export type BfOrgNodeAccent = 'yellow' | 'white' | 'red' | 'sky' | 'amber' | 'emerald' | 'slate';

export type BfOrgVehicleSlotKey =
  | 'chef'
  | 'elw1'
  | 'hlf'
  | 'dlk'
  | 'lf'
  | 'gwl'
  | 'tlf3000'
  | 'elw3';

export interface BfOrgScheduleNodeDef {
  id: string;
  tier: 1 | 2 | 3 | 4;
  slotKey: BfOrgVehicleSlotKey;
  shortCode: string;
  label: string;
  subtitle: string;
  defaultMaxCrew: number;
  accent: BfOrgNodeAccent;
  roleSuggestions: string[];
}

export const BF_ORGANIGRAMM_NODES: BfOrgScheduleNodeDef[] = [
  {
    id: 'bf_org_direktion',
    tier: 1,
    slotKey: 'chef',
    shortCode: 'A-Dienst',
    label: 'Direktionsdienst',
    subtitle: 'Auto vom Chef · Gesamtleitung & Amtsführung',
    defaultMaxCrew: 2,
    accent: 'yellow',
    roleSuggestions: ['Direktionsdienst (A-Dienst)', 'Amtsleitung', 'Führungsassistent'],
  },
  {
    id: 'bf_org_elw1',
    tier: 2,
    slotKey: 'elw1',
    shortCode: 'ELW 1',
    label: 'ELW 1 · Einsatzleitung',
    subtitle: 'B-/C-Dienst · Zugführung & Führungsunterstützung',
    defaultMaxCrew: 3,
    accent: 'white',
    roleSuggestions: [
      'Einsatzleiter (B-Dienst)',
      'Zugführer (C-Dienst)',
      'Führungsassistent (FüAss)',
      'Maschinist ELW',
    ],
  },
  {
    id: 'bf_org_hlf',
    tier: 3,
    slotKey: 'hlf',
    shortCode: 'HLF',
    label: 'HLF',
    subtitle: 'Hilfeleistungslöschfahrzeug · Staffel 1/5',
    defaultMaxCrew: 6,
    accent: 'red',
    roleSuggestions: [
      'Gruppenführer (GF)',
      'Maschinist (MA)',
      'Angriffstruppführer (ATF)',
      'Angriffstruppmann (ATM)',
      'Wassertruppführer (WTF)',
      'Wassertruppmann (WTM)',
    ],
  },
  {
    id: 'bf_org_dlk',
    tier: 3,
    slotKey: 'dlk',
    shortCode: 'DLK',
    label: 'DLK',
    subtitle: 'Drehleiter DLK 23/12 · Trupp 1/2',
    defaultMaxCrew: 3,
    accent: 'sky',
    roleSuggestions: ['Truppführer (TF)', 'Drehleitermaschinist (MA)', 'Korbmann (TM)'],
  },
  {
    id: 'bf_org_lf',
    tier: 3,
    slotKey: 'lf',
    shortCode: 'LF',
    label: 'LF',
    subtitle: 'Löschgruppenfahrzeug · Staffel 1/5',
    defaultMaxCrew: 6,
    accent: 'amber',
    roleSuggestions: [
      'Gruppenführer (GF)',
      'Maschinist (MA)',
      'Angriffstruppführer (ATF)',
      'Angriffstruppmann (ATM)',
      'Wassertruppführer (WTF)',
      'Wassertruppmann (WTM)',
    ],
  },
  {
    id: 'bf_org_gwl',
    tier: 4,
    slotKey: 'gwl',
    shortCode: 'GW-L',
    label: 'GW-L',
    subtitle: 'Gerätewagen Logistik · Nachschub & Technik',
    defaultMaxCrew: 3,
    accent: 'emerald',
    roleSuggestions: ['Fahrzeugführer', 'Maschinist (MA)', 'Truppmann (TM)'],
  },
  {
    id: 'bf_org_tlf3000',
    tier: 4,
    slotKey: 'tlf3000',
    shortCode: 'TLF 3000',
    label: 'TLF 3000',
    subtitle: 'Tanklöschfahrzeug 3000 · Wasserförderung',
    defaultMaxCrew: 3,
    accent: 'emerald',
    roleSuggestions: ['Truppführer (TF)', 'Maschinist (MA)', 'Truppmann (TM)'],
  },
  {
    id: 'bf_org_elw3',
    tier: 4,
    slotKey: 'elw3',
    shortCode: 'ELW 3',
    label: 'ELW 3',
    subtitle: 'Führungskomponente · Lage & ASÜ',
    defaultMaxCrew: 4,
    accent: 'slate',
    roleSuggestions: ['Einsatzleiter', 'Führungsassistent', 'Fernmelder / Funk', 'ASÜ'],
  },
];

export function isValidDutyShiftId(org: DutyOrg, shiftId: string): boolean {
  const clean = shiftId.trim();
  if (!clean) return false;
  if (getDutyShiftRows(org).some((r) => r.id === clean)) return true;
  if (org === 'bf') {
    if (BF_ORGANIGRAMM_NODES.some((n) => n.id === clean)) return true;
    if (/^bf_org_veh_[a-zA-Z0-9_-]{1,40}$/.test(clean)) return true;
  }
  return false;
}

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
        : 'Organigramm-Dienstplan der Berufsfeuerwehr Köln (Direktionsdienst → ELW 1 → Löschzug & Sonderfahrzeuge).',
    cells: {},
    updatedAt: '',
    updatedBy: '',
  };
}
