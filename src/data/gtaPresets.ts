import type { Firefighter } from '../types/asu';

export interface CologneLocationPreset {
  name: string;
  district: string;
  defaultKeyword: string;
}

export const COLOGNE_LOCATION_PRESETS: CologneLocationPreset[] = [
  {
    name: 'Uniklinik Köln · Bettenhaus & Notaufnahme',
    district: 'Köln-Lindenthal',
    defaultKeyword: 'FEU 3 Y · Krankenhausbrand / Verrauchung 2. OG',
  },
  {
    name: 'Lanxess Arena · Willy-Brandt-Platz',
    district: 'Köln-Deutz',
    defaultKeyword: 'FEU 4 · Großveranstaltung / Brand Technikbereich',
  },
  {
    name: 'Hauptbahnhof Köln · Passage B',
    district: 'Köln-Innenstadt',
    defaultKeyword: 'FEU 3 · Verrauchung Ladenzeile / U-Bahn-Zugang',
  },
  {
    name: 'Chemiepark Köln-Merkenich · Halle 4',
    district: 'Köln-Merkenich',
    defaultKeyword: 'ABC 2 / FEU 4 · Gefahrstoffaustritt & Brand',
  },
  {
    name: 'Messegelände Köln · Halle 7',
    district: 'Köln-Deutz',
    defaultKeyword: 'FEU 3 · Hallenbrand mit starker Rauchentwicklung',
  },
  {
    name: 'Rheinhafen Niehl · Lagerhalle 3',
    district: 'Köln-Niehl',
    defaultKeyword: 'FEU 4 · Industriebrand / Lagerhalle',
  },
  {
    name: 'RheinEnergieSTADION · Tribüne Nord',
    district: 'Köln-Müngersdorf',
    defaultKeyword: 'FEU 2 · Brand Kioskbereich / Verrauchung',
  },
  {
    name: 'Tiefgarage Neumarkt · Ebene -2',
    district: 'Köln-Innenstadt',
    defaultKeyword: 'FEU 2 Y · PKW-Brand in Tiefgarage',
  },
];

export const COLOGNE_KEYWORDS: string[] = [
  'Feuer 1',
  'Feuer 2',
  'Feuer 3',
  'Feuer 4',
  'Feuer 5',
];

export const CALLSIGN_PRESETS: string[] = [
  'Florian Köln 2 HLF 1',
  'Florian Köln 2 HLF 2',
  'Florian Köln 2 TLF3000 1',
  'Florian Köln 2 ELW 1.1',
  'Florian Köln 2 ELW 2.1',
  'Florian Köln 2 DLk 23 1',
];

export const DEFAULT_FIREFIGHTERS: Omit<Firefighter, 'ownerId'>[] = [
  {
    id: 'ff_brenner',
    name: 'Lukas Brenner',
    rank: 'Brandmeister',
    station: 'FRW 1 · Innenstadt',
    g263ValidUntil: '2027-08-15',
    lastDrillDate: '2026-09-12',
    status: 'ready',
    defaultScbaType: '300_6L',
  },
  {
    id: 'ff_kaestner',
    name: 'Sarah Kästner',
    rank: 'Oberbrandmeisterin',
    station: 'FRW 1 · Innenstadt',
    g263ValidUntil: '2027-05-20',
    lastDrillDate: '2026-10-03',
    status: 'ready',
    defaultScbaType: '300_6L',
  },
  {
    id: 'ff_richter',
    name: 'Jonas Richter',
    rank: 'Hauptfeuerwehrmann',
    station: 'FRW 4 · Ehrenfeld',
    g263ValidUntil: '2027-11-01',
    lastDrillDate: '2026-08-19',
    status: 'ready',
    defaultScbaType: '300_6L',
  },
  {
    id: 'ff_vogt',
    name: 'Mia Vogt',
    rank: 'Oberfeuerwehrfrau',
    station: 'FRW 5 · Weidenpesch',
    g263ValidUntil: '2027-03-10',
    lastDrillDate: '2026-11-05',
    status: 'ready',
    defaultScbaType: '300_6_8L',
  },
  {
    id: 'ff_lindner',
    name: 'Timon Lindner',
    rank: 'Brandmeister',
    station: 'FRW 9 · Deutz',
    g263ValidUntil: '2027-09-28',
    lastDrillDate: '2026-07-22',
    status: 'ready',
    defaultScbaType: '300_2x6L',
  },
  {
    id: 'ff_hartmann',
    name: 'Kevin Hartmann',
    rank: 'Feuerwehrmann',
    station: 'FRW 7 · Porz',
    g263ValidUntil: '2026-11-15',
    lastDrillDate: '2026-02-14',
    status: 'locked',
    defaultScbaType: '300_6L',
  },
];
