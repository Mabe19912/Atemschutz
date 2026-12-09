export type VestColor = 'yellow' | 'white' | 'blue' | 'green' | 'red' | 'slate';

export interface WatchSlotDefinition {
  slotId: string;
  shortCode: string;
  title: string;
  fwdvRef: string;
  vestColor: VestColor;
  vestLabel: string;
  vehicleHint?: string;
  duties: string;
  extendedGroupOnly?: boolean;
}

export interface WatchUnitBranch {
  unitId: string;
  callsign: string;
  unitType: string;
  fwdvStrength: string;
  fwdvRef: string;
  accent: 'red' | 'amber' | 'sky' | 'emerald';
  slots: WatchSlotDefinition[];
}

export interface WatchRosterAssignment {
  slotId: string;
  userId: string;
  name: string;
  rank: string;
  note: string;
  updatedAt: string;
  updatedBy: string;
}

export interface WatchRosterState {
  watchGroup: string;
  shiftLabel: string;
  groupMode: 'staffel' | 'gruppe';
  assignments: Record<string, WatchRosterAssignment>;
  updatedAt: string;
}

// Ebene 1: Gesamtleitung / Direktionsdienst (FwDV 100 · Führungsstufe D)
export const LEVEL_1_DIREKTION: WatchSlotDefinition[] = [
  {
    slotId: 'dir_a_dienst',
    shortCode: 'A-Dienst',
    title: 'Direktionsdienst (Gesamteinsatzleiter)',
    fwdvRef: 'FwDV 100 · Führungsstufe D',
    vestColor: 'yellow',
    vestLabel: 'Gelbe Funktionsweste',
    vehicleHint: 'Florian Köln 2 ELW 2.1',
    duties: 'Gesamtführung bei Großschadenslagen, Behörden- & Pressekoordination, oberste Einsatzleitung',
  },
];

// Ebene 2: Einsatzleiter / B-Dienst & Zugführer / C-Dienst (FwDV 100 · Führungsstufe B/C)
export const LEVEL_2_EINSATZLEITUNG: WatchSlotDefinition[] = [
  {
    slotId: 'el_b_dienst',
    shortCode: 'B-Dienst / EL',
    title: 'Einsatzleiter (Inspektionsdienst)',
    fwdvRef: 'FwDV 100 · Führungsstufe C',
    vestColor: 'yellow',
    vestLabel: 'Gelbe Funktionsweste',
    vehicleHint: 'Florian Köln 2 ELW 2.1',
    duties: 'Einsatzleitung bei mehreren Zügen, Bildung von Einsatzabschnitten, Lagedienst',
  },
  {
    slotId: 'zf_c_dienst',
    shortCode: 'C-Dienst / ZF',
    title: 'Zugführer (Löschzugführer)',
    fwdvRef: 'FwDV 3 / FwDV 100 · Führungsstufe B',
    vestColor: 'white',
    vestLabel: 'Weiße Funktionsweste',
    vehicleHint: 'Florian Köln 2 ELW 1.1',
    duties: 'Taktische Führung des Löschzuges, Befehlsgebung an Gruppen- & Truppführer',
  },
  {
    slotId: 'wal_leitstelle',
    shortCode: 'WAL / Lst',
    title: 'Wachabteilungsleiter / Leitstelle',
    fwdvRef: 'FwDV 100 · Wachbetrieb & Alarmierung',
    vestColor: 'green',
    vestLabel: 'Grüne Funktionsweste',
    vehicleHint: 'Leitstelle / Wache 2',
    duties: 'Wachorganisation, Notrufabfrage, Alarmierung nach AAO, Einsatzdokumentation',
  },
];

// Ebene 3: Führungsunterstützung & Atemschutzüberwachung (FwDV 100 / FwDV 7)
export const LEVEL_3_FUEHRUNGSUNTERSTUETZUNG: WatchSlotDefinition[] = [
  {
    slotId: 'elw_fueass',
    shortCode: 'FüAss',
    title: 'Führungsassistent (ELW 1)',
    fwdvRef: 'FwDV 100 · Führungsunterstützung',
    vestColor: 'green',
    vestLabel: 'Grüne Funktionsweste',
    vehicleHint: 'Florian Köln 2 ELW 1.1',
    duties: 'Lagekarte, Einsatzprotokoll, Rückmeldungen an die Leitstelle',
  },
  {
    slotId: 'elw_ma',
    shortCode: 'MA ELW',
    title: 'Maschinist / Fernmelder ELW',
    fwdvRef: 'FwDV 3 / FwDV 810 · Funk & Technik',
    vestColor: 'slate',
    vestLabel: 'Einsatzkleidung',
    vehicleHint: 'Florian Köln 2 ELW 1.1',
    duties: 'Fahrzeugführung ELW, Funkkreise (TMO/DMO), Strom- & Technikbetrieb',
  },
  {
    slotId: 'asu_leitung',
    shortCode: 'ASÜ',
    title: 'Atemschutzüberwachung',
    fwdvRef: 'FwDV 7 · Atemschutzüberwachung',
    vestColor: 'red',
    vestLabel: 'Rote Funktionsweste / Kennzeichnung',
    vehicleHint: 'ASÜ-Tafel (REGIS 300)',
    duties: 'Druck- & Zeitüberwachung aller PA-Trupps, Sicherungstrupp-Kontrolle, Mayday-Protokoll',
  },
];

// Ebene 4: Taktische Einheiten des Löschzuges gemäß FwDV 3
export const LEVEL_4_UNITS: WatchUnitBranch[] = [
  {
    unitId: 'hlf1',
    callsign: 'Florian Köln 2 HLF 1',
    unitType: '1. Hilfeleistungslöschfahrzeug',
    fwdvStrength: '1/5 (Staffel) · 1/8 (Gruppe)',
    fwdvRef: 'FwDV 3 · Taktische Einheit',
    accent: 'red',
    slots: [
      {
        slotId: 'hlf1_gf',
        shortCode: 'GF',
        title: 'Gruppenführer / Staffelführer',
        fwdvRef: 'FwDV 3 · Einheitsführer',
        vestColor: 'blue',
        vestLabel: 'Blaue Funktionsweste',
        duties: 'Führt die Einheit, legt Fahrzeugaufstellung & Einsatzauftrag fest',
      },
      {
        slotId: 'hlf1_ma',
        shortCode: 'MA',
        title: 'Maschinist',
        fwdvRef: 'FwDV 3 · Maschinist',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung',
        duties: 'Fahrer, Feuerlöschkreiselpumpe, Aggregate, Verkehrsabsicherung, Geräteausgabe',
      },
      {
        slotId: 'hlf1_atf',
        shortCode: 'ATF',
        title: 'Angriffstruppführer',
        fwdvRef: 'FwDV 3 / FwDV 7 · Angriffstrupp',
        vestColor: 'red',
        vestLabel: 'PA-Träger (FwDV 7)',
        duties: 'Menschenrettung, Innenangriff / technische Rettung, führt das 1. Strahlrohr',
      },
      {
        slotId: 'hlf1_atm',
        shortCode: 'ATM',
        title: 'Angriffstruppmann',
        fwdvRef: 'FwDV 3 / FwDV 7 · Angriffstrupp',
        vestColor: 'red',
        vestLabel: 'PA-Träger (FwDV 7)',
        duties: 'Unterstützt ATF bei Menschenrettung, Brandbekämpfung & technischer Hilfe',
      },
      {
        slotId: 'hlf1_wtf',
        shortCode: 'WTF',
        title: 'Wassertruppführer',
        fwdvRef: 'FwDV 3 / FwDV 7 · Wassertrupp',
        vestColor: 'slate',
        vestLabel: 'PA-Träger / SiTru',
        duties: 'Wasserversorgung, tragbare Leitern, Sicherungstrupp nach FwDV 7',
      },
      {
        slotId: 'hlf1_wtm',
        shortCode: 'WTM',
        title: 'Wassertruppmann',
        fwdvRef: 'FwDV 3 / FwDV 7 · Wassertrupp',
        vestColor: 'slate',
        vestLabel: 'PA-Träger / SiTru',
        duties: 'Unterstützt WTF bei Wasserversorgung, Leiterstellung & Sicherungstrupp',
      },
      {
        slotId: 'hlf1_stf',
        shortCode: 'STF',
        title: 'Schlauchtruppführer',
        fwdvRef: 'FwDV 3 · Gruppe 1/8',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung',
        duties: 'Verlegen von Schlauchleitungen, Gerätetransport, Unterstützung der Trupps',
        extendedGroupOnly: true,
      },
      {
        slotId: 'hlf1_stm',
        shortCode: 'STM',
        title: 'Schlauchtruppmann',
        fwdvRef: 'FwDV 3 · Gruppe 1/8',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung',
        duties: 'Unterstützt STF bei Schlauchverlegung, Ausleuchtung & Absicherung',
        extendedGroupOnly: true,
      },
      {
        slotId: 'hlf1_me',
        shortCode: 'ME',
        title: 'Melder',
        fwdvRef: 'FwDV 3 · Gruppe 1/8',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung',
        duties: 'Übernimmt besondere Aufgaben auf Befehl des Gruppenführers (Erkundung, Betreuung)',
        extendedGroupOnly: true,
      },
    ],
  },
  {
    unitId: 'hlf2',
    callsign: 'Florian Köln 2 HLF 2',
    unitType: '2. Hilfeleistungslöschfahrzeug',
    fwdvStrength: '1/5 (Staffel) · 1/8 (Gruppe)',
    fwdvRef: 'FwDV 3 · Taktische Einheit',
    accent: 'amber',
    slots: [
      {
        slotId: 'hlf2_gf',
        shortCode: 'GF',
        title: 'Gruppenführer / Staffelführer',
        fwdvRef: 'FwDV 3 · Einheitsführer',
        vestColor: 'blue',
        vestLabel: 'Blaue Funktionsweste',
        duties: 'Führt das 2. HLF, Sicherstellung 2. Angriffsweg / Sicherungstrupp / TH',
      },
      {
        slotId: 'hlf2_ma',
        shortCode: 'MA',
        title: 'Maschinist',
        fwdvRef: 'FwDV 3 · Maschinist',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung',
        duties: 'Fahrer, Pumpenbedienung, Stromerzeuger, Geräteausgabe',
      },
      {
        slotId: 'hlf2_atf',
        shortCode: 'ATF',
        title: 'Angriffstruppführer',
        fwdvRef: 'FwDV 3 / FwDV 7 · Angriffstrupp',
        vestColor: 'red',
        vestLabel: 'PA-Träger (FwDV 7)',
        duties: '2. Angriffstrupp / Sicherungstrupp / Menschenrettung',
      },
      {
        slotId: 'hlf2_atm',
        shortCode: 'ATM',
        title: 'Angriffstruppmann',
        fwdvRef: 'FwDV 3 / FwDV 7 · Angriffstrupp',
        vestColor: 'red',
        vestLabel: 'PA-Träger (FwDV 7)',
        duties: 'Unterstützt ATF im 2. Angriffsweg oder als Sicherungstrupp',
      },
      {
        slotId: 'hlf2_wtf',
        shortCode: 'WTF',
        title: 'Wassertruppführer',
        fwdvRef: 'FwDV 3 · Wassertrupp',
        vestColor: 'slate',
        vestLabel: 'PA-Träger',
        duties: 'Wasserversorgung, Überdruckbelüftung, Absicherung',
      },
      {
        slotId: 'hlf2_wtm',
        shortCode: 'WTM',
        title: 'Wassertruppmann',
        fwdvRef: 'FwDV 3 · Wassertrupp',
        vestColor: 'slate',
        vestLabel: 'PA-Träger',
        duties: 'Unterstützt WTF bei Wasserversorgung & Gerätetätigkeiten',
      },
      {
        slotId: 'hlf2_stf',
        shortCode: 'STF',
        title: 'Schlauchtruppführer',
        fwdvRef: 'FwDV 3 · Gruppe 1/8',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung',
        duties: 'Zusätzliche Schlauch- & Gerätetätigkeiten',
        extendedGroupOnly: true,
      },
      {
        slotId: 'hlf2_stm',
        shortCode: 'STM',
        title: 'Schlauchtruppmann',
        fwdvRef: 'FwDV 3 · Gruppe 1/8',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung',
        duties: 'Unterstützt STF bei Material- & Schlauchversorgung',
        extendedGroupOnly: true,
      },
      {
        slotId: 'hlf2_me',
        shortCode: 'ME',
        title: 'Melder',
        fwdvRef: 'FwDV 3 · Gruppe 1/8',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung',
        duties: 'Melde- und Unterstützungsaufgaben für den Gruppenführer',
        extendedGroupOnly: true,
      },
    ],
  },
  {
    unitId: 'dlk',
    callsign: 'Florian Köln 2 DLk 23 1',
    unitType: 'Drehleiter DLK 23/12',
    fwdvStrength: '1/2 (Selbstständiger Trupp)',
    fwdvRef: 'FwDV 3 / FwDV 10 · Hubrettung',
    accent: 'sky',
    slots: [
      {
        slotId: 'dlk_tf',
        shortCode: 'TF',
        title: 'Truppführer / Fahrzeugführer DLK',
        fwdvRef: 'FwDV 3 · Truppführer',
        vestColor: 'blue',
        vestLabel: 'Einheitsführer Trupp',
        duties: 'Führt die DLK-Besatzung, Erkundung Aufstellfläche & Anleiterziel',
      },
      {
        slotId: 'dlk_ma',
        shortCode: 'MA',
        title: 'Drehleitermaschinist',
        fwdvRef: 'FwDV 3 · Maschinist DLK',
        vestColor: 'slate',
        vestLabel: 'DLK-Maschinist',
        duties: 'Fahrer, Abstützung, Bedienung Hauptsteuerstand & Sicherheitssysteme',
      },
      {
        slotId: 'dlk_tm',
        shortCode: 'TM',
        title: 'Korbmann / Truppmann DLK',
        fwdvRef: 'FwDV 3 / FwDV 7 · Korbbedienung',
        vestColor: 'red',
        vestLabel: 'PA-Träger / Korb',
        duties: 'Korbführung, Personenrettung über Rettungskorb, Wenderohr-Einsatz',
      },
    ],
  },
  {
    unitId: 'tlf',
    callsign: 'Florian Köln 2 TLF3000 1',
    unitType: 'Tanklöschfahrzeug TLF 3000',
    fwdvStrength: '1/2 (Selbstständiger Trupp)',
    fwdvRef: 'FwDV 3 · Wasserförderung & Brandbekämpfung',
    accent: 'emerald',
    slots: [
      {
        slotId: 'tlf_tf',
        shortCode: 'TF',
        title: 'Truppführer / Fahrzeugführer TLF',
        fwdvRef: 'FwDV 3 · Truppführer',
        vestColor: 'blue',
        vestLabel: 'Einheitsführer Trupp',
        duties: 'Führt TLF-Besatzung, Löschwasser-Pendelverkehr, Schaum- & Vegetationsbrand',
      },
      {
        slotId: 'tlf_ma',
        shortCode: 'MA',
        title: 'Maschinist TLF',
        fwdvRef: 'FwDV 3 · Maschinist',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung',
        duties: 'Fahrer, Pumpenbetrieb, Wasserabgabe über Dachwerfer / Einspeisung',
      },
      {
        slotId: 'tlf_tm',
        shortCode: 'TM',
        title: 'Truppmann TLF',
        fwdvRef: 'FwDV 3 · Truppmann',
        vestColor: 'slate',
        vestLabel: 'PA-Träger',
        duties: 'Aufbau Speiseleitung, Schnellangriff, Unterstützung Brandbekämpfung',
      },
    ],
  },
];

export const ALL_WATCH_SLOT_IDS: string[] = [
  ...LEVEL_1_DIREKTION.map((s) => s.slotId),
  ...LEVEL_2_EINSATZLEITUNG.map((s) => s.slotId),
  ...LEVEL_3_FUEHRUNGSUNTERSTUETZUNG.map((s) => s.slotId),
  ...LEVEL_4_UNITS.flatMap((u) => u.slots.map((s) => s.slotId)),
];

export const WATCH_SLOT_LOOKUP: Record<string, WatchSlotDefinition> = [
  ...LEVEL_1_DIREKTION,
  ...LEVEL_2_EINSATZLEITUNG,
  ...LEVEL_3_FUEHRUNGSUNTERSTUETZUNG,
  ...LEVEL_4_UNITS.flatMap((u) => u.slots),
].reduce<Record<string, WatchSlotDefinition>>((acc, slot) => {
  acc[slot.slotId] = slot;
  return acc;
}, {});

export const DEFAULT_WATCH_ROSTER_STATE: WatchRosterState = {
  watchGroup: '1. Wachabteilung',
  shiftLabel: '24-Stunden-Dienst · Feuerwache 2',
  groupMode: 'staffel',
  assignments: {},
  updatedAt: '',
};
