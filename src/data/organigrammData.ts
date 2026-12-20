export interface OrgCustomField {
  id: string;
  label: string;
  value: string;
}

export interface OrgContactInfo {
  phone: string;
  radioCallsign: string;
  discord: string;
  email: string;
  office: string;
  note: string;
  customFields?: OrgCustomField[];
}

export interface OrgSlot {
  id: string;
  roleTitle: string;
  name: string;
  vacant: boolean;
  contact: OrgContactInfo;
  widthPx?: number;
  minHeightPx?: number;
}

export interface OrgHierarchyLevel {
  id: string;
  title: string;
  subtitle?: string;
  /** 'split' = getrennte Spitzenkacheln nebeneinander, 'single' = zentriert, 'pair' = mehrspaltige Kachel */
  layout: 'split' | 'single' | 'pair';
  slots: OrgSlot[];
  widthPx?: number;
  minHeightPx?: number;
}

export interface OrgDepartment {
  id: string;
  code: string;
  title: string;
  description: string;
  slots: OrgSlot[];
  widthPx?: number;
  minHeightPx?: number;
}

export interface OrgLayoutSettings {
  zoomPercent?: number;
  sidebarWidthPercent?: number;
  reverseColumns?: boolean;
}

export interface OrganigrammState {
  organizationTitle: string;
  updatedAt: string;
  updatedBy: string;
  hierarchyLevels: OrgHierarchyLevel[];
  departments: OrgDepartment[];
  layoutSettings?: OrgLayoutSettings;
}

export const EMPTY_ORG_CONTACT: OrgContactInfo = {
  phone: '',
  radioCallsign: '',
  discord: '',
  email: '',
  office: '',
  note: '',
  customFields: [],
};

const slot = (
  id: string,
  roleTitle: string,
  name: string,
  vacant = false,
  contact?: Partial<OrgContactInfo>
): OrgSlot => ({
  id,
  roleTitle,
  name,
  vacant,
  contact: {
    ...EMPTY_ORG_CONTACT,
    ...(contact || {}),
    customFields: Array.isArray(contact?.customFields) ? contact.customFields : [],
  },
});

export function createDefaultOrganigrammState(): OrganigrammState {
  return {
    organizationTitle: 'Berufsfeuerwehr Domstadt Köln',
    updatedAt: '',
    updatedBy: '',
    hierarchyLevels: [
      {
        id: 'level_amtsleitung',
        title: 'Amtsleitung',
        layout: 'split',
        slots: [
          slot('dir_bf', 'Direktor der Berufsfeuerwehr', 'Dr. med. Sam Reynolds'),
          slot('stv_dir_bf', 'Stv. Direktor der Berufsfeuerwehr', 'Nils Takahashi'),
        ],
      },
      {
        id: 'level_lbd',
        title: 'Leitender Branddirektor',
        layout: 'single',
        slots: [slot('lbd_1', 'Leitender Branddirektor', 'Tim Maske')],
      },
      {
        id: 'level_bd',
        title: 'Branddirektor/in',
        layout: 'pair',
        slots: [
          slot('bd_1', 'Branddirektor/in', 'Werner Prinz'),
          slot('bd_2', 'Branddirektor/in', 'Jake Hunter'),
        ],
      },
      {
        id: 'level_obr',
        title: 'Oberbrandrat/-rätin',
        layout: 'pair',
        slots: [
          slot('obr_1', 'Oberbrandrat/-rätin', 'Silas Schneider'),
          slot('obr_2', 'Oberbrandrat/-rätin', 'Aktuell Unbesetzt', true),
        ],
      },
      {
        id: 'level_br',
        title: 'Brandrat/-rätin',
        layout: 'single',
        slots: [slot('br_1', 'Brandrat/-rätin', 'Aktuell Unbesetzt', true)],
      },
      {
        id: 'level_bref',
        title: 'Brandreferendar/in',
        layout: 'pair',
        slots: [
          slot('bref_1', 'Brandreferendar/in', 'Dr. med. Michael Johnson'),
          slot('bref_2', 'Brandreferendar/in', 'Kitty Maske'),
        ],
      },
    ],
    departments: [
      {
        id: 'sg_1',
        code: 'SG 1 BF',
        title: 'SG 1 BF · Feuerwehrschule & Vorbeugende Gefahrenabwehr',
        description: 'Aus- und Fortbildung, Lehrgänge, Prüfungswesen & vorbeugender Brandschutz',
        slots: [
          slot('sg1_leitung', 'Leitung SG 1 BF', 'Werner Prinz'),
          slot('sg1_stv', 'Stv. Leitung SG 1 BF', 'Aktuell Unbesetzt', true),
        ],
      },
      {
        id: 'sg_2',
        code: 'SG 2 BF',
        title: 'SG 2 BF · Verwaltung',
        description: 'Personalverwaltung, Dienstorganisation, Beschaffung & interne Verwaltung',
        slots: [
          slot('sg2_leitung', 'Leitung SG 2 BF', 'Jake Hunter'),
          slot('sg2_stv', 'Stv. Leitung SG 2 BF', 'Kitty Maske'),
        ],
      },
      {
        id: 'sg_3',
        code: 'SG 3 BF',
        title: 'SG 3 BF · Rettungsdienst',
        description: 'Organisation Rettungsdienst, medizinische Qualitätssicherung & Schnittstelle UKK',
        slots: [
          slot('sg3_leitung', 'Leitung SG 3 BF', 'Silas Schneider'),
          slot('sg3_stv', 'Stv. Leitung SG 3 BF', 'Dr. med. Michael Johnson'),
        ],
      },
    ],
  };
}

export function hasAnyContactData(contact: OrgContactInfo | undefined): boolean {
  if (!contact) return false;
  const hasCustom = Array.isArray(contact.customFields)
    ? contact.customFields.some((f) => Boolean(f.label?.trim() || f.value?.trim()))
    : false;
  return Boolean(
    contact.phone?.trim() ||
      contact.radioCallsign?.trim() ||
      contact.discord?.trim() ||
      contact.email?.trim() ||
      contact.office?.trim() ||
      contact.note?.trim() ||
      hasCustom
  );
}
