export type TacticalBoardId = 'fw' | 'rd';

export type TacticalSymbolCategory =
  | 'fuehrung'
  | 'einheiten'
  | 'gefahren'
  | 'wasser_technik'
  | 'triage'
  | 'manv_infrastruktur'
  | 'fahrzeuge_vorlagen';

export type TriageCategory = 'sk1' | 'sk2' | 'sk3' | 'sk4' | 'ex';

export type TacticalSymbolIconKind =
  // FW Führung
  | 'fw_el'
  | 'fw_al'
  | 'fw_eal'
  | 'fw_elw_point'
  | 'fw_as_sp'
  | 'fw_br'
  | 'fw_sp'
  // FW Einheiten & Trupps
  | 'fw_trupp'
  | 'fw_staffel'
  | 'fw_gruppe'
  | 'fw_zug'
  | 'fw_angriffstrupp'
  | 'fw_wassertrupp'
  | 'fw_schlauchtrupp'
  | 'fw_sicherungstrupp'
  | 'fw_dlk_unit'
  // FW Gefahren & Schadenslage
  | 'hazard_fire'
  | 'hazard_spread'
  | 'hazard_abc'
  | 'hazard_ex'
  | 'hazard_collapse'
  | 'hazard_person'
  | 'hazard_smoke'
  // FW Wasser & Technik
  | 'water_hydrant_u'
  | 'water_hydrant_o'
  | 'water_open'
  | 'water_pump'
  | 'water_c_rohr'
  | 'water_b_rohr'
  | 'water_foam'
  | 'water_riegel'
  | 'tech_light'
  // RD Führung
  | 'rd_lna'
  | 'rd_orgl'
  | 'rd_el'
  | 'rd_al'
  | 'rd_sichtung'
  // RD Triage (mSTaRT)
  | 'triage_sk1'
  | 'triage_sk2'
  | 'triage_sk3'
  | 'triage_sk4'
  | 'triage_ex'
  // RD MANV & Behandlung
  | 'rd_pa'
  | 'rd_bhp'
  | 'rd_vss'
  | 'rd_rmhp'
  | 'rd_rth_pad'
  | 'rd_betreuung'
  | 'rd_psnv'
  | 'rd_dekon_v'
  | 'rd_transport'
  // RD Einheiten
  | 'rd_seg_san'
  | 'rd_seg_bt'
  // Fahrzeuge (DV 102 Fahrzeug-Grundzeichen)
  | 'veh_fw'
  | 'veh_rd'
  | 'veh_fued'
  | 'veh_rth';

export interface TacticalSymbolTemplate {
  templateId: string;
  board: TacticalBoardId;
  category: TacticalSymbolCategory;
  icon: TacticalSymbolIconKind;
  shortCode: string;
  label: string;
  description: string;
  triageCategory?: TriageCategory;
  defaultCount?: number;
}

export interface PlacedTacticalItem {
  id: string;
  icon: TacticalSymbolIconKind;
  shortCode: string;
  label: string;
  sublabel?: string;
  note?: string;
  x: number; // Logical canvas coordinates (0..1200)
  y: number; // Logical canvas coordinates (0..760)
  scale: number; // 0.8 | 1 | 1.25
  rotation: number; // degrees
  vehicleId?: string;
  triageCategory?: TriageCategory;
  count?: number; // Patient count for triage markers or crew count
}

export type DrawingTool = 'select' | 'pen' | 'line' | 'arrow' | 'zone' | 'text';

export interface TacticalStroke {
  id: string;
  kind: 'pen' | 'line' | 'arrow' | 'zone' | 'text';
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
  text?: string;
  dashed?: boolean;
}

export type TacticalGridMode = 'plain' | 'grid' | 'sectors';

export interface TacticalMapState {
  board: TacticalBoardId;
  title: string;
  incidentRef: string;
  windDirection: string;
  gridMode: TacticalGridMode;
  items: PlacedTacticalItem[];
  strokes: TacticalStroke[];
  updatedAt: string;
  updatedBy: string;
}

export const TACTICAL_CANVAS_WIDTH = 1200;
export const TACTICAL_CANVAS_HEIGHT = 760;

export const FW_CATEGORY_LABELS: Record<
  'fuehrung' | 'einheiten' | 'gefahren' | 'wasser_technik' | 'fahrzeuge_vorlagen',
  string
> = {
  fuehrung: 'Führung & Abschnitte',
  einheiten: 'Einheiten & Trupps',
  gefahren: 'Gefahren & Schadenslage',
  wasser_technik: 'Wasser & Technik',
  fahrzeuge_vorlagen: 'Standard-Kfz (FW / FüD)',
};

export const RD_CATEGORY_LABELS: Record<
  'triage' | 'fuehrung' | 'manv_infrastruktur' | 'einheiten' | 'fahrzeuge_vorlagen',
  string
> = {
  triage: 'Triage / Sichtung (SK I–IV)',
  fuehrung: 'Führung RD (LNA / OrgL)',
  manv_infrastruktur: 'MANV & Behandlung',
  einheiten: 'SEG & Sanitätsdienst',
  fahrzeuge_vorlagen: 'Standard-Rettungsmittel',
};

export const FW_SYMBOL_TEMPLATES: TacticalSymbolTemplate[] = [
  // Führung & Abschnitte
  {
    templateId: 'fw_el',
    board: 'fw',
    category: 'fuehrung',
    icon: 'fw_el',
    shortCode: 'EL',
    label: 'Einsatzleitung',
    description: 'Einsatzleitung Feuerwehr (FwDV 100)',
  },
  {
    templateId: 'fw_al',
    board: 'fw',
    category: 'fuehrung',
    icon: 'fw_al',
    shortCode: 'EA 1',
    label: 'Abschnittsleitung',
    description: 'Einsatzabschnitt / Abschnittsleitung',
  },
  {
    templateId: 'fw_eal',
    board: 'fw',
    category: 'fuehrung',
    icon: 'fw_eal',
    shortCode: 'EAL',
    label: 'Einsatzabschnittsleiter',
    description: 'Führungsstelle Abschnitt',
  },
  {
    templateId: 'fw_elw_point',
    board: 'fw',
    category: 'fuehrung',
    icon: 'fw_elw_point',
    shortCode: 'FüSt',
    label: 'Führungsstelle / ELW',
    description: 'Befehls- bzw. Führungsstelle vor Ort',
  },
  {
    templateId: 'fw_as_sp',
    board: 'fw',
    category: 'fuehrung',
    icon: 'fw_as_sp',
    shortCode: 'AS-SP',
    label: 'Atemschutzsammelplatz',
    description: 'Sammelplatz & ASÜ-Standort',
  },
  {
    templateId: 'fw_br',
    board: 'fw',
    category: 'fuehrung',
    icon: 'fw_br',
    shortCode: 'BR',
    label: 'Bereitstellungsraum',
    description: 'Bereitstellungsraum nachrückender Kräfte',
  },
  {
    templateId: 'fw_sp',
    board: 'fw',
    category: 'fuehrung',
    icon: 'fw_sp',
    shortCode: 'SP',
    label: 'Sammelplatz',
    description: 'Sammelplatz Betroffene / Personal',
  },

  // Einheiten & Trupps
  {
    templateId: 'fw_angriffstrupp',
    board: 'fw',
    category: 'einheiten',
    icon: 'fw_angriffstrupp',
    shortCode: 'AT',
    label: 'Angriffstrupp',
    description: 'Angriffstrupp (1/1)',
  },
  {
    templateId: 'fw_sicherungstrupp',
    board: 'fw',
    category: 'einheiten',
    icon: 'fw_sicherungstrupp',
    shortCode: 'SiTr',
    label: 'Sicherungstrupp',
    description: 'Sicherungstrupp nach FwDV 7',
  },
  {
    templateId: 'fw_wassertrupp',
    board: 'fw',
    category: 'einheiten',
    icon: 'fw_wassertrupp',
    shortCode: 'WT',
    label: 'Wassertrupp',
    description: 'Wassertrupp / Wasserversorgung',
  },
  {
    templateId: 'fw_schlauchtrupp',
    board: 'fw',
    category: 'einheiten',
    icon: 'fw_schlauchtrupp',
    shortCode: 'ST',
    label: 'Schlauchtrupp',
    description: 'Schlauchtrupp / Unterstützung',
  },
  {
    templateId: 'fw_gruppe',
    board: 'fw',
    category: 'einheiten',
    icon: 'fw_gruppe',
    shortCode: 'LG',
    label: 'Löschgruppe (1/8)',
    description: 'Taktische Einheit Gruppe',
  },
  {
    templateId: 'fw_staffel',
    board: 'fw',
    category: 'einheiten',
    icon: 'fw_staffel',
    shortCode: 'St',
    label: 'Staffel (1/5)',
    description: 'Taktische Einheit Staffel',
  },
  {
    templateId: 'fw_zug',
    board: 'fw',
    category: 'einheiten',
    icon: 'fw_zug',
    shortCode: 'LZ',
    label: 'Löschzug',
    description: 'Taktische Einheit Zug',
  },
  {
    templateId: 'fw_dlk_unit',
    board: 'fw',
    category: 'einheiten',
    icon: 'fw_dlk_unit',
    shortCode: 'DLK',
    label: 'Hubrettung / DLK',
    description: 'Drehleiter-Anleiterstelle',
  },

  // Gefahren & Schadenslage
  {
    templateId: 'hazard_fire',
    board: 'fw',
    category: 'gefahren',
    icon: 'hazard_fire',
    shortCode: 'BRAND',
    label: 'Brandherd / Feuer',
    description: 'Akuter Brandbereich',
  },
  {
    templateId: 'hazard_smoke',
    board: 'fw',
    category: 'gefahren',
    icon: 'hazard_smoke',
    shortCode: 'RAUCH',
    label: 'Verrauchung',
    description: 'Rauchausbreitung / Nullsicht',
  },
  {
    templateId: 'hazard_person',
    board: 'fw',
    category: 'gefahren',
    icon: 'hazard_person',
    shortCode: 'PERS',
    label: 'Vermisste / Person',
    description: 'Eingeschlossene oder vermisste Person',
  },
  {
    templateId: 'hazard_abc',
    board: 'fw',
    category: 'gefahren',
    icon: 'hazard_abc',
    shortCode: 'ABC',
    label: 'Gefahrgut / ABC',
    description: 'Gefahrstoff / Kontamination',
  },
  {
    templateId: 'hazard_ex',
    board: 'fw',
    category: 'gefahren',
    icon: 'hazard_ex',
    shortCode: 'EX',
    label: 'Explosionsgefahr',
    description: 'Explosionsgefährdeter Bereich',
  },
  {
    templateId: 'hazard_collapse',
    board: 'fw',
    category: 'gefahren',
    icon: 'hazard_collapse',
    shortCode: 'EINST.',
    label: 'Einsturzgefahr',
    description: 'Trümmer- / Einsturzbereich',
  },

  // Wasser & Technik
  {
    templateId: 'water_hydrant_u',
    board: 'fw',
    category: 'wasser_technik',
    icon: 'water_hydrant_u',
    shortCode: 'H-U',
    label: 'Unterflurhydrant',
    description: 'Wasserentnahme Unterflurhydrant',
  },
  {
    templateId: 'water_hydrant_o',
    board: 'fw',
    category: 'wasser_technik',
    icon: 'water_hydrant_o',
    shortCode: 'H-Ü',
    label: 'Überflurhydrant',
    description: 'Wasserentnahme Überflurhydrant',
  },
  {
    templateId: 'water_open',
    board: 'fw',
    category: 'wasser_technik',
    icon: 'water_open',
    shortCode: 'WASSER',
    label: 'Offenes Gewässer',
    description: 'Saugstelle / Löschwasserteich',
  },
  {
    templateId: 'water_c_rohr',
    board: 'fw',
    category: 'wasser_technik',
    icon: 'water_c_rohr',
    shortCode: 'C-Rohr',
    label: 'C-Strahlrohr',
    description: 'Vornahme C-Rohr',
  },
  {
    templateId: 'water_b_rohr',
    board: 'fw',
    category: 'wasser_technik',
    icon: 'water_b_rohr',
    shortCode: 'B-Rohr',
    label: 'B-Strahlrohr / Werfer',
    description: 'Vornahme B-Rohr / Wenderohr',
  },
  {
    templateId: 'water_foam',
    board: 'fw',
    category: 'wasser_technik',
    icon: 'water_foam',
    shortCode: 'SCHAUM',
    label: 'Schaumangriff',
    description: 'Schaumrohr / Löschschaum',
  },
  {
    templateId: 'water_riegel',
    board: 'fw',
    category: 'wasser_technik',
    icon: 'water_riegel',
    shortCode: 'RIEGEL',
    label: 'Riegelstellung',
    description: 'Brandausbreitung abschneiden',
  },
  {
    templateId: 'tech_light',
    board: 'fw',
    category: 'wasser_technik',
    icon: 'tech_light',
    shortCode: 'LICHT',
    label: 'Beleuchtung',
    description: 'Ausleuchtung Einsatzstelle',
  },

  // Standard-Fahrzeugvorlagen (FW / FüD)
  {
    templateId: 'fw_tpl_elw',
    board: 'fw',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_fued',
    shortCode: 'ELW 1',
    label: 'ELW 1 (Führungsdienst)',
    description: 'Einsatzleitwagen Führungsdienst',
  },
  {
    templateId: 'fw_tpl_kdow',
    board: 'fw',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_fued',
    shortCode: 'KdoW',
    label: 'KdoW / A-Dienst / B-Dienst',
    description: 'Kommandowagen Führungsdienst',
  },
  {
    templateId: 'fw_tpl_hlf',
    board: 'fw',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_fw',
    shortCode: 'HLF',
    label: 'HLF 20',
    description: 'Hilfeleistungslöschgruppenfahrzeug',
  },
  {
    templateId: 'fw_tpl_dlk',
    board: 'fw',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_fw',
    shortCode: 'DLK',
    label: 'DLK 23/12',
    description: 'Drehleiter mit Korb',
  },
  {
    templateId: 'fw_tpl_tlf',
    board: 'fw',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_fw',
    shortCode: 'TLF',
    label: 'TLF 3000 / 4000',
    description: 'Tanklöschfahrzeug',
  },
  {
    templateId: 'fw_tpl_gwa',
    board: 'fw',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_fw',
    shortCode: 'GW-A',
    label: 'GW-Atemschutz',
    description: 'Gerätewagen Atemschutz',
  },
];

export const RD_SYMBOL_TEMPLATES: TacticalSymbolTemplate[] = [
  // Triage / Sichtung (mSTaRT SK I–IV & EX)
  {
    templateId: 'triage_sk1',
    board: 'rd',
    category: 'triage',
    icon: 'triage_sk1',
    shortCode: 'SK I',
    label: 'Triage SK I · Rot',
    description: 'Akute Lebensgefahr · Sofortbehandlung',
    triageCategory: 'sk1',
    defaultCount: 1,
  },
  {
    templateId: 'triage_sk2',
    board: 'rd',
    category: 'triage',
    icon: 'triage_sk2',
    shortCode: 'SK II',
    label: 'Triage SK II · Gelb',
    description: 'Schwer verletzt · Aufgeschobene Behandlung',
    triageCategory: 'sk2',
    defaultCount: 1,
  },
  {
    templateId: 'triage_sk3',
    board: 'rd',
    category: 'triage',
    icon: 'triage_sk3',
    shortCode: 'SK III',
    label: 'Triage SK III · Grün',
    description: 'Leicht verletzt · Spätere Behandlung',
    triageCategory: 'sk3',
    defaultCount: 1,
  },
  {
    templateId: 'triage_sk4',
    board: 'rd',
    category: 'triage',
    icon: 'triage_sk4',
    shortCode: 'SK IV',
    label: 'Triage SK IV · Blau',
    description: 'Abwartende Behandlung / ohne Überlebenschance',
    triageCategory: 'sk4',
    defaultCount: 1,
  },
  {
    templateId: 'triage_ex',
    board: 'rd',
    category: 'triage',
    icon: 'triage_ex',
    shortCode: 'EX / TOT',
    label: 'Verstorben · Schwarz',
    description: 'Tote / Leichenablage',
    triageCategory: 'ex',
    defaultCount: 1,
  },

  // Führung RD
  {
    templateId: 'rd_lna',
    board: 'rd',
    category: 'fuehrung',
    icon: 'rd_lna',
    shortCode: 'LNA',
    label: 'Leitender Notarzt',
    description: 'Medizinische Einsatzleitung (LNA)',
  },
  {
    templateId: 'rd_orgl',
    board: 'rd',
    category: 'fuehrung',
    icon: 'rd_orgl',
    shortCode: 'OrgL',
    label: 'OrgL Rettungsdienst',
    description: 'Organisatorischer Leiter Rettungsdienst',
  },
  {
    templateId: 'rd_el',
    board: 'rd',
    category: 'fuehrung',
    icon: 'rd_el',
    shortCode: 'EL-RD',
    label: 'Einsatzleitung RD',
    description: 'Gemeinsame Einsatzleitung Rettungsdienst',
  },
  {
    templateId: 'rd_al',
    board: 'rd',
    category: 'fuehrung',
    icon: 'rd_al',
    shortCode: 'EA-RD',
    label: 'Abschnitt Gesundheit',
    description: 'Abschnittsleitung Medizinische Rettung',
  },
  {
    templateId: 'rd_sichtung',
    board: 'rd',
    category: 'fuehrung',
    icon: 'rd_sichtung',
    shortCode: 'SICHT.',
    label: 'Sichtungsstelle',
    description: 'Eingangssichtung / mSTaRT-Schleuse',
  },

  // MANV & Behandlung
  {
    templateId: 'rd_pa',
    board: 'rd',
    category: 'manv_infrastruktur',
    icon: 'rd_pa',
    shortCode: 'PA',
    label: 'Patientenablage',
    description: 'Patientenablage am Gefahrenbereich',
  },
  {
    templateId: 'rd_bhp',
    board: 'rd',
    category: 'manv_infrastruktur',
    icon: 'rd_bhp',
    shortCode: 'BHP 50',
    label: 'Behandlungsplatz',
    description: 'Behandlungsplatz (BHP 25 / BHP 50)',
  },
  {
    templateId: 'rd_vss',
    board: 'rd',
    category: 'manv_infrastruktur',
    icon: 'rd_vss',
    shortCode: 'VSS',
    label: 'Verletztensammelstelle',
    description: 'Sammelstelle vor Transport / Behandlung',
  },
  {
    templateId: 'rd_rmhp',
    board: 'rd',
    category: 'manv_infrastruktur',
    icon: 'rd_rmhp',
    shortCode: 'RMHP',
    label: 'Rettungsmittelhalteplatz',
    description: 'Aufstellfläche RTW / KTW / NEF',
  },
  {
    templateId: 'rd_transport',
    board: 'rd',
    category: 'manv_infrastruktur',
    icon: 'rd_transport',
    shortCode: 'LADEZ.',
    label: 'Transport / Ladezone',
    description: 'Übergabe & Abtransport in Zielkliniken',
  },
  {
    templateId: 'rd_rth_pad',
    board: 'rd',
    category: 'manv_infrastruktur',
    icon: 'rd_rth_pad',
    shortCode: 'RTH',
    label: 'Hubschrauberlandeplatz',
    description: 'Landeplatz Rettungshubschrauber (H)',
  },
  {
    templateId: 'rd_betreuung',
    board: 'rd',
    category: 'manv_infrastruktur',
    icon: 'rd_betreuung',
    shortCode: 'BtSt',
    label: 'Betreuungsstelle',
    description: 'Sammel- & Betreuungsstelle Unverletzte',
  },
  {
    templateId: 'rd_psnv',
    board: 'rd',
    category: 'manv_infrastruktur',
    icon: 'rd_psnv',
    shortCode: 'PSNV',
    label: 'PSNV / Notfallseelsorge',
    description: 'Psychosoziale Notfallversorgung',
  },
  {
    templateId: 'rd_dekon_v',
    board: 'rd',
    category: 'manv_infrastruktur',
    icon: 'rd_dekon_v',
    shortCode: 'DEKON-V',
    label: 'Dekon Verletzte',
    description: 'Dekontaminationsplatz Verletzte',
  },

  // SEG & Einheiten
  {
    templateId: 'rd_seg_san',
    board: 'rd',
    category: 'einheiten',
    icon: 'rd_seg_san',
    shortCode: 'SEG-San',
    label: 'SEG Sanität',
    description: 'Schnelleinsatzgruppe Sanitätsdienst',
  },
  {
    templateId: 'rd_seg_bt',
    board: 'rd',
    category: 'einheiten',
    icon: 'rd_seg_bt',
    shortCode: 'SEG-Bt',
    label: 'SEG Betreuung',
    description: 'Schnelleinsatzgruppe Betreuung',
  },

  // Standard-Rettungsmittel
  {
    templateId: 'rd_tpl_rtw',
    board: 'rd',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_rd',
    shortCode: 'RTW',
    label: 'RTW',
    description: 'Rettungswagen',
  },
  {
    templateId: 'rd_tpl_nef',
    board: 'rd',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_rd',
    shortCode: 'NEF',
    label: 'NEF',
    description: 'Notarzteinsatzfahrzeug',
  },
  {
    templateId: 'rd_tpl_ktw',
    board: 'rd',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_rd',
    shortCode: 'KTW',
    label: 'KTW / NKTW',
    description: 'Krankentransportwagen',
  },
  {
    templateId: 'rd_tpl_gwsan',
    board: 'rd',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_rd',
    shortCode: 'GW-San',
    label: 'GW-Sanität',
    description: 'Gerätewagen Sanität / MANV',
  },
  {
    templateId: 'rd_tpl_elwrd',
    board: 'rd',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_fued',
    shortCode: 'ELW-RD',
    label: 'ELW Rettungsdienst',
    description: 'Einsatzleitwagen Rettungsdienst',
  },
  {
    templateId: 'rd_tpl_rth',
    board: 'rd',
    category: 'fahrzeuge_vorlagen',
    icon: 'veh_rth',
    shortCode: 'RTH',
    label: 'RTH (Christoph)',
    description: 'Rettungshubschrauber',
  },
];

export function isRdVehicleType(vehicleType: string, callsign: string): boolean {
  const hay = `${vehicleType} ${callsign}`.toLowerCase();
  return /\b(rtw|nef|ktw|nktw|naw|itw|rth|ith|gw-san|gwsan|ab-manv|manv|lna|orgl|elw-rd|san|rettung|notarzt|christoph)\b/.test(
    hay
  );
}

export function isCommandVehicleType(vehicleType: string, callsign: string): boolean {
  const hay = `${vehicleType} ${callsign}`.toLowerCase();
  return /\b(elw|kdow|a-dienst|b-dienst|c-dienst|führungsdienst|fuehrungsdienst|lna|orgl|einsatzleitung)\b/.test(
    hay
  );
}

export function resolveFleetVehicleIcon(
  vehicleType: string,
  callsign: string
): TacticalSymbolIconKind {
  const hay = `${vehicleType} ${callsign}`.toLowerCase();
  if (/\b(rth|ith|christoph|hubschrauber)\b/.test(hay)) return 'veh_rth';
  if (isRdVehicleType(vehicleType, callsign)) return 'veh_rd';
  if (isCommandVehicleType(vehicleType, callsign)) return 'veh_fued';
  return 'veh_fw';
}

export function resolveVehicleShortCode(vehicleType: string, callsign: string): string {
  const t = vehicleType.trim();
  if (t && t.length <= 8) return t.toUpperCase();
  const match = callsign.match(
    /\b(HLF|TLF|DLK|DLk|ELW|RW|GW-A|GW-San|RTW|NEF|KTW|NAW|RTH|LF|KdoW|LNA|OrgL|MTW)\b/i
  );
  if (match) return match[1].toUpperCase();
  return (t || callsign).slice(0, 8).toUpperCase();
}

export function createEmptyTacticalMap(board: TacticalBoardId): TacticalMapState {
  return {
    board,
    title:
      board === 'fw'
        ? 'Einsatzlage Feuerwehr · Führungsdienst'
        : 'Einsatzlage Rettungsdienst · MANV / Triage',
    incidentRef: '',
    windDirection: '',
    gridMode: 'grid',
    items: [],
    strokes: [],
    updatedAt: '',
    updatedBy: '',
  };
}
