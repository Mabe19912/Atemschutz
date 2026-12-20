import { EMPTY_ORG_CONTACT, type OrgContactInfo } from './organigrammData';

export interface UkkOrgSlot {
  id: string;
  /** Dienstnummer / Kennziffer z. B. "01", "02", "30" */
  code: string;
  roleTitle: string;
  name: string;
  vacant: boolean;
  contact: OrgContactInfo;
  widthPx?: number;
  minHeightPx?: number;
}

export type UkkOrgSectionIcon =
  | 'klinikleitung'
  | 'verwaltung'
  | 'aerztlich'
  | 'rettungsdienst'
  | 'personal'
  | 'schulleitung';

export interface UkkOrgBlock {
  id: string;
  title: string;
  subtitle: string;
  icon: UkkOrgSectionIcon;
  slots: UkkOrgSlot[];
  widthPx?: number;
  minHeightPx?: number;
}

export interface UkkOrgLayoutSettings {
  zoomPercent?: number;
}

export interface UkkOrganigrammState {
  organizationTitle: string;
  tagline: string;
  updatedAt: string;
  updatedBy: string;
  /** Ebene 1: Klinikleitung */
  klinikleitung: UkkOrgBlock;
  /** Ebene 2: Verwaltungsdirektor */
  verwaltung: UkkOrgBlock;
  /** Ebene 3: 3 Fachbereiche (Ärztliche Direktion, Rettungsdienst, Personalabteilung) */
  fachbereiche: UkkOrgBlock[];
  /** Ebene 4: Schulleitung */
  schulleitung: UkkOrgBlock;
  layoutSettings?: UkkOrgLayoutSettings;
}

const makeSlot = (
  id: string,
  code: string,
  roleTitle: string,
  name: string,
  vacant = false,
  contact?: Partial<OrgContactInfo>
): UkkOrgSlot => ({
  id,
  code,
  roleTitle,
  name,
  vacant,
  contact: {
    ...EMPTY_ORG_CONTACT,
    ...(contact || {}),
  },
});

export function createDefaultUkkOrganigrammState(): UkkOrganigrammState {
  return {
    organizationTitle: 'Unfallkliniken Köln (UKK)',
    tagline: 'Gemeinsam für Köln. | Für die Stadt, die uns verbindet.',
    updatedAt: '',
    updatedBy: '',
    klinikleitung: {
      id: 'ukk_block_klinikleitung',
      title: 'KLINIKLEITUNG',
      subtitle: 'Gesamtleitung Unfallkliniken Köln',
      icon: 'klinikleitung',
      slots: [
        makeSlot('ukk_01', '01', 'Klinikleitung', 'Dr. med. Ranjid Kumar'),
        makeSlot('ukk_02', '02', 'Klinikleitung', 'Dr. med. Victoria König'),
      ],
    },
    verwaltung: {
      id: 'ukk_block_verwaltung',
      title: 'VERWALTUNGSDIREKTOR',
      subtitle: 'Kaufmännische & organisatorische Leitung',
      icon: 'verwaltung',
      slots: [makeSlot('ukk_03', '03', 'Verwaltungsdirektor', 'Eno Kush')],
    },
    fachbereiche: [
      {
        id: 'ukk_block_aerztlich',
        title: 'ÄRZTLICHE DIREKTION',
        subtitle: 'Medizinische Leitung & Qualitätssicherung',
        icon: 'aerztlich',
        slots: [
          makeSlot('ukk_04', '04', 'Ärztliche Direktion', 'Dr. med. Ciara Kiesel'),
          makeSlot('ukk_05', '05', 'Ärztliche Direktion', 'Dr. med. Lixie Gebhardt'),
        ],
      },
      {
        id: 'ukk_block_rettungsdienst',
        title: 'RETTUNGSDIENST',
        subtitle: 'Einsatzorganisation, Notarzt & Rettungsmittel',
        icon: 'rettungsdienst',
        slots: [
          makeSlot('ukk_06', '06', 'Rettungsdienstleitung', 'Dr. med. Raiko Kiesel'),
          makeSlot('ukk_07', '07', 'Stv. Rettungsdienstleitung', 'Leonie Kush'),
        ],
      },
      {
        id: 'ukk_block_personal',
        title: 'PERSONALABTEILUNG',
        subtitle: 'Bewerbungen, Personalakten & Dienstplanung',
        icon: 'personal',
        slots: [
          makeSlot('ukk_08', '08', 'Personalabteilung', 'Dr. med. Paulo Kiesel'),
          makeSlot('ukk_09', '09', 'Personalabteilung', 'Brook Kiesel'),
        ],
      },
    ],
    schulleitung: {
      id: 'ukk_block_schulleitung',
      title: 'SCHULLEITUNG',
      subtitle: 'Aus- und Fortbildung, Lehrgänge & Prüfungen',
      icon: 'schulleitung',
      slots: [
        makeSlot('ukk_30', '30', 'Schulleitung', 'Dr. med. Jan Malinova'),
        makeSlot('ukk_31', '31', 'Schulleitung', 'Dr. med. Domenic Bleifuss'),
      ],
    },
  };
}
