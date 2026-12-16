import type { VestColor, WatchRosterAssignment } from './watchRosterStructure';

export interface RdSlotDefinition {
  slotId: string;
  shortCode: string;
  title: string;
  rdRef: string;
  vestColor: VestColor;
  vestLabel: string;
  vehicleHint?: string;
  duties: string;
}

export interface RdUnitBranch {
  unitId: string;
  callsign: string;
  unitType: string;
  crewStrength: string;
  rdRef: string;
  accent: 'red' | 'amber' | 'sky' | 'emerald';
  slots: RdSlotDefinition[];
}

export interface RdRosterState {
  shiftName: string;
  shiftLabel: string;
  assignments: Record<string, WatchRosterAssignment>;
  updatedAt: string;
}

// Ebene 1: Medizinische & Organisatorische Gesamtleitung (LNA & OrgL RD)
export const RD_LEVEL_1_LEITUNG: RdSlotDefinition[] = [
  {
    slotId: 'rd_lna',
    shortCode: 'LNA',
    title: 'Leitender Notarzt (LNA)',
    rdRef: 'RettG NRW · Medizinische Gesamtleitung',
    vestColor: 'yellow',
    vestLabel: 'Gelb / Weiß (LNA)',
    vehicleHint: 'KdoW LNA · UKK',
    duties: 'Medizinische Einsatzleitung bei MANV/Großschadenslagen, Sichtung (mSTaRT), Transportpriorität & Krankenhauszuweisung',
  },
  {
    slotId: 'rd_orgl',
    shortCode: 'OrgL RD',
    title: 'Organisatorischer Leiter Rettungsdienst',
    rdRef: 'RettG NRW · Organisatorische Leitung',
    vestColor: 'white',
    vestLabel: 'Weiß (OrgL RD)',
    vehicleHint: 'KdoW OrgL RD · UKK',
    duties: 'Taktisch-organisatorische Führung aller RD-Einheiten, Bereitstellungsraum, BHP & Patientenablage',
  },
];

// Ebene 2: Notarzt vom Dienst, Wachleitung & UKK-Disposition
export const RD_LEVEL_2_KOORDINATION: RdSlotDefinition[] = [
  {
    slotId: 'rd_na_dienst',
    shortCode: 'NA',
    title: 'Notarzt vom Dienst (Schichtleitung NA)',
    rdRef: 'UKK Notarztdienst · Facharzt',
    vestColor: 'red',
    vestLabel: 'Rote / Weiße Kennzeichnung NA',
    vehicleHint: 'Unfallklinikum Köln · Schockraum / NEF',
    duties: 'Notärztliche Primärversorgung, Schockraum-Koordination, Delegation & medizinische Fachaufsicht',
  },
  {
    slotId: 'rd_wachleiter',
    shortCode: 'WL RD',
    title: 'Wachleiter Rettungsdienst (UKK)',
    rdRef: 'UKK Rettungswache · Schichtführung',
    vestColor: 'blue',
    vestLabel: 'Blaue Funktionsweste',
    vehicleHint: 'Rettungswache UKK',
    duties: 'Dienst- und Fahrzeugplanung, MPG-/Hygiene-Kontrolle, Material- & Betäubungsmittelbuch',
  },
  {
    slotId: 'rd_disponent',
    shortCode: 'Disp UKK',
    title: 'Disponent / Einsatzannahme UKK',
    rdRef: 'UKK Disposition · RD & FW',
    vestColor: 'green',
    vestLabel: 'Grüne Kennzeichnung',
    vehicleHint: 'Dispositionsplatz UKK',
    duties: 'Strukturierte Notrufabfrage (RD & Feuerwehr), Alarmvorschläge nach AAO, Klinik-Voranmeldung',
  },
];

// Ebene 3: Notarzteinsatzfahrzeuge & Intensivtransport (NEF / ITW)
export const RD_LEVEL_3_NOTARZT_UNITS: RdUnitBranch[] = [
  {
    unitId: 'nef1',
    callsign: 'UKK Köln NEF 1',
    unitType: '1. Notarzteinsatzfahrzeug (NEF)',
    crewStrength: '1/1 (NA + NotSan)',
    rdRef: 'Rendezvous-System · Primärnotarzt',
    accent: 'red',
    slots: [
      {
        slotId: 'nef1_na',
        shortCode: 'NA',
        title: 'Notarzt NEF 1',
        rdRef: 'Notarzt · UKK',
        vestColor: 'red',
        vestLabel: 'Notarzt',
        duties: 'Ärztliche Notfallversorgung, Narkose/Intubation, Reanimationsleitung, Todesfeststellung',
      },
      {
        slotId: 'nef1_notsan',
        shortCode: 'NotSan',
        title: 'NEF-Fahrer / Notfallsanitäter',
        rdRef: 'NotSan · Fahrer NEF',
        vestColor: 'amber' as unknown as VestColor,
        vestLabel: 'Notfallsanitäter',
        duties: 'Einsatzfahrt mit Sondersignal, Assistenz NA, EKG/Beatmung/Medikamentenvorbereitung',
      },
    ],
  },
  {
    unitId: 'nef2',
    callsign: 'UKK Köln NEF 2',
    unitType: '2. Notarzteinsatzfahrzeug (NEF)',
    crewStrength: '1/1 (NA + NotSan)',
    rdRef: 'Rendezvous-System · Reserve / Parallel',
    accent: 'amber',
    slots: [
      {
        slotId: 'nef2_na',
        shortCode: 'NA',
        title: 'Notarzt NEF 2',
        rdRef: 'Notarzt · UKK',
        vestColor: 'red',
        vestLabel: 'Notarzt',
        duties: 'Paralleler Notarzteinsatz, Kinder-/Traumanotfall, Unterstützung MANV',
      },
      {
        slotId: 'nef2_notsan',
        shortCode: 'NotSan',
        title: 'NEF-Fahrer / Notfallsanitäter',
        rdRef: 'NotSan · Fahrer NEF',
        vestColor: 'slate',
        vestLabel: 'Notfallsanitäter',
        duties: 'Fahrzeugführung, Materialbereitstellung, Funk & Einsatzdokumentation',
      },
    ],
  },
  {
    unitId: 'itw1',
    callsign: 'UKK Köln ITW 1',
    unitType: 'Intensivtransportwagen (ITW)',
    crewStrength: '1/2 (NA + 2× NotSan)',
    rdRef: 'Intensivverlegung & Sekundärtransport',
    accent: 'sky',
    slots: [
      {
        slotId: 'itw1_na',
        shortCode: 'NA ITS',
        title: 'Intensiv-Notarzt (ITW)',
        rdRef: 'Facharzt Intensivmedizin',
        vestColor: 'red',
        vestLabel: 'Intensiv-Notarzt',
        duties: 'Ärztliche Leitung Intensivtransport, Beatmungs- & Perfusortherapie, ECMO/Katecholamine',
      },
      {
        slotId: 'itw1_tf',
        shortCode: 'TF ITS',
        title: 'Transportführer (NotSan / Fachpflege)',
        rdRef: 'NotSan Intensivtransport',
        vestColor: 'blue',
        vestLabel: 'Transportführer ITW',
        duties: 'Überwachung Intensivmonitor, Spritzenpumpen, Beatmungsgerät & Übergabe',
      },
      {
        slotId: 'itw1_ma',
        shortCode: 'Fahrer',
        title: 'Fahrer / NotSan ITW',
        rdRef: 'NotSan / RS · Fahrer ITW',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung RD',
        duties: 'Schonende Fahrzeugführung, Strom-/Sauerstoffversorgung, Tragesystem',
      },
    ],
  },
];

// Ebene 4: Rettungswagen & Krankentransport (RTW 1–4, KTW 1)
export const RD_LEVEL_4_RTW_UNITS: RdUnitBranch[] = [
  {
    unitId: 'rtw1',
    callsign: 'UKK Köln RTW 1',
    unitType: '1. Rettungswagen (24h)',
    crewStrength: '1/1 (NotSan + RS)',
    rdRef: 'Notfallrettung · Regelvorhaltung',
    accent: 'red',
    slots: [
      {
        slotId: 'rtw1_tf',
        shortCode: 'NotSan (TF)',
        title: 'Transportführer / Notfallsanitäter',
        rdRef: 'NotSanG · Patientenversorgung',
        vestColor: 'blue',
        vestLabel: 'Transportführer RTW',
        duties: 'Eigenverantwortliche Erstversorgung (cABCDE), Medikamentengabe nach SOP, Übergabe',
      },
      {
        slotId: 'rtw1_rs',
        shortCode: 'RS (Fahrer)',
        title: 'Rettungssanitäter / Fahrer',
        rdRef: 'RettSan · Fahrzeugführer',
        vestColor: 'slate',
        vestLabel: 'Rettungssanitäter',
        duties: 'Sichere Einsatzfahrt, Assistenz Patientenversorgung, Funk & Materialvorbereitung',
      },
    ],
  },
  {
    unitId: 'rtw2',
    callsign: 'UKK Köln RTW 2',
    unitType: '2. Rettungswagen (24h)',
    crewStrength: '1/1 (NotSan + RS)',
    rdRef: 'Notfallrettung · Regelvorhaltung',
    accent: 'amber',
    slots: [
      {
        slotId: 'rtw2_tf',
        shortCode: 'NotSan (TF)',
        title: 'Transportführer / Notfallsanitäter',
        rdRef: 'NotSanG · Patientenversorgung',
        vestColor: 'blue',
        vestLabel: 'Transportführer RTW',
        duties: 'Erstversorgung, Monitoring, Schockraum-Voranmeldung & Protokollführung',
      },
      {
        slotId: 'rtw2_rs',
        shortCode: 'RS (Fahrer)',
        title: 'Rettungssanitäter / Fahrer',
        rdRef: 'RettSan · Fahrzeugführer',
        vestColor: 'slate',
        vestLabel: 'Rettungssanitäter',
        duties: 'Einsatzfahrt, Patientenlagerung, Trage/Vakuummatratze & Funk',
      },
    ],
  },
  {
    unitId: 'rtw3',
    callsign: 'UKK Köln RTW 3',
    unitType: '3. Rettungswagen (Tag / Spitzenlast)',
    crewStrength: '1/1 (NotSan + RS)',
    rdRef: 'Notfallrettung · Spitzenabdeckung',
    accent: 'sky',
    slots: [
      {
        slotId: 'rtw3_tf',
        shortCode: 'NotSan (TF)',
        title: 'Transportführer / Notfallsanitäter',
        rdRef: 'NotSanG · Patientenversorgung',
        vestColor: 'blue',
        vestLabel: 'Transportführer RTW',
        duties: 'Notfallversorgung, Paralleleinsätze & Unterstützung bei Großlagen',
      },
      {
        slotId: 'rtw3_rs',
        shortCode: 'RS (Fahrer)',
        title: 'Rettungssanitäter / Fahrer',
        rdRef: 'RettSan · Fahrzeugführer',
        vestColor: 'slate',
        vestLabel: 'Rettungssanitäter',
        duties: 'Fahrzeugführung, Materialbereitstellung & Teamassistenz',
      },
    ],
  },
  {
    unitId: 'rtw4',
    callsign: 'UKK Köln RTW 4',
    unitType: '4. Rettungswagen (Reserve / MANV)',
    crewStrength: '1/1 (NotSan + RS)',
    rdRef: 'Reserve-RTW / MANV-Komponente',
    accent: 'emerald',
    slots: [
      {
        slotId: 'rtw4_tf',
        shortCode: 'NotSan (TF)',
        title: 'Transportführer / Notfallsanitäter',
        rdRef: 'NotSanG · Patientenversorgung',
        vestColor: 'blue',
        vestLabel: 'Transportführer RTW',
        duties: 'Transportführer Reserve-RTW, Bereitstellungsraum & Transportorganisation',
      },
      {
        slotId: 'rtw4_rs',
        shortCode: 'RS (Fahrer)',
        title: 'Rettungssanitäter / Fahrer',
        rdRef: 'RettSan · Fahrzeugführer',
        vestColor: 'slate',
        vestLabel: 'Rettungssanitäter',
        duties: 'Fahrer Reserve-RTW, Unterstützung Patientenablage & Logistik',
      },
    ],
  },
  {
    unitId: 'ktw1',
    callsign: 'UKK Köln KTW 1',
    unitType: 'Krankentransportwagen (KTW)',
    crewStrength: '1/1 (RS + RS/RH)',
    rdRef: 'Qualifizierter Krankentransport',
    accent: 'sky',
    slots: [
      {
        slotId: 'ktw1_tf',
        shortCode: 'RS (TF)',
        title: 'Transportführer KTW',
        rdRef: 'RettSan · Krankentransport',
        vestColor: 'green',
        vestLabel: 'Transportführer KTW',
        duties: 'Betreuung während Verlegung/Einweisung, Vitalwerte-Kontrolle, Übergabe Station',
      },
      {
        slotId: 'ktw1_fahrer',
        shortCode: 'RS / RH',
        title: 'Fahrer KTW',
        rdRef: 'RettSan / Rettungshilfskraft',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung RD',
        duties: 'Patientenschonende Fahrt, Tragestuhl/Trage, Desinfektion & Fahrzeugcheck',
      },
    ],
  },
];

// Fix NEF1 vestColor cleanly to slate (type-safe)
RD_LEVEL_3_NOTARZT_UNITS[0].slots[1].vestColor = 'slate';

export const ALL_RD_UNITS: RdUnitBranch[] = [
  ...RD_LEVEL_3_NOTARZT_UNITS,
  ...RD_LEVEL_4_RTW_UNITS,
];

export const ALL_RD_SLOT_IDS: string[] = [
  ...RD_LEVEL_1_LEITUNG.map((s) => s.slotId),
  ...RD_LEVEL_2_KOORDINATION.map((s) => s.slotId),
  ...ALL_RD_UNITS.flatMap((u) => u.slots.map((s) => s.slotId)),
];

export const DEFAULT_RD_ROSTER_STATE: RdRosterState = {
  shiftName: 'Tagdienst · Unfallklinikum Köln',
  shiftLabel: 'Rettungsdienst & Notarztstandort UKK Köln',
  assignments: {},
  updatedAt: '',
};

// ============================================================================
// Berufsfeuerwehr Köln · SG 3 BF Rettungsdienst · Feuerwache 2 (Wacheinteilung RD)
// ============================================================================

export const BF_RD_LEVEL_1_LEITUNG: RdSlotDefinition[] = [
  {
    slotId: 'rd_lna',
    shortCode: 'LNA',
    title: 'Leitender Notarzt (LNA)',
    rdRef: 'RettG NRW · SG 3 BF Medizinische Gesamtleitung',
    vestColor: 'yellow',
    vestLabel: 'Gelb / Weiß (LNA)',
    vehicleHint: 'Florian Köln KdoW LNA',
    duties: 'Medizinische Einsatzleitung bei MANV/Großschadenslagen, Sichtung (mSTaRT), Transportpriorität & Krankenhauszuweisung',
  },
  {
    slotId: 'rd_orgl',
    shortCode: 'OrgL RD',
    title: 'Organisatorischer Leiter Rettungsdienst',
    rdRef: 'RettG NRW · SG 3 BF Organisatorische Leitung',
    vestColor: 'white',
    vestLabel: 'Weiß (OrgL RD)',
    vehicleHint: 'Florian Köln KdoW OrgL RD',
    duties: 'Taktisch-organisatorische Führung aller RD-Einheiten, Bereitstellungsraum, BHP & Patientenablage',
  },
];

export const BF_RD_LEVEL_2_KOORDINATION: RdSlotDefinition[] = [
  {
    slotId: 'rd_na_dienst',
    shortCode: 'NA',
    title: 'Notarzt vom Dienst (BF Köln · SG 3 BF)',
    rdRef: 'BF Köln Notarztdienst · Facharzt',
    vestColor: 'red',
    vestLabel: 'Rote / Weiße Kennzeichnung NA',
    vehicleHint: 'Feuer- und Rettungswache 2 · NEF',
    duties: 'Notärztliche Primärversorgung, Einsatzkoordination mit ELW/Führungsdienst & medizinische Fachaufsicht',
  },
  {
    slotId: 'rd_wachleiter',
    shortCode: 'WL RD',
    title: 'Wachleiter Rettungsdienst (Feuerwache 2)',
    rdRef: 'SG 3 BF Rettungsdienst · Schichtführung',
    vestColor: 'blue',
    vestLabel: 'Blaue Funktionsweste',
    vehicleHint: 'Feuer- und Rettungswache 2',
    duties: 'Dienst- und Fahrzeugplanung RD, MPG-/Hygiene-Kontrolle, Material- & Betäubungsmittelbuch',
  },
  {
    slotId: 'rd_disponent',
    shortCode: 'Disp RD',
    title: 'Disponent RD / Leitstelle BF Köln',
    rdRef: 'Leitstelle Berufsfeuerwehr Köln',
    vestColor: 'green',
    vestLabel: 'Grüne Kennzeichnung',
    vehicleHint: 'Leitstelle BF Köln · RD-Tisch',
    duties: 'Strukturierte Notrufabfrage RD, Disposition Florian Köln 2 RTW/NEF/ITW & Klinik-Voranmeldung',
  },
];

export const BF_RD_LEVEL_3_NOTARZT_UNITS: RdUnitBranch[] = [
  {
    unitId: 'bf_nef1',
    callsign: 'Florian Köln 2 NEF 1',
    unitType: '1. Notarzteinsatzfahrzeug (NEF)',
    crewStrength: '1/1 (NA + NotSan)',
    rdRef: 'Feuerwache 2 · Rendezvous-System Primärnotarzt',
    accent: 'red',
    slots: [
      {
        slotId: 'nef1_na',
        shortCode: 'NA',
        title: 'Notarzt 2 NEF 1',
        rdRef: 'Notarzt · BF Köln SG 3 BF',
        vestColor: 'red',
        vestLabel: 'Notarzt',
        duties: 'Ärztliche Notfallversorgung, Narkose/Intubation, Reanimationsleitung, Todesfeststellung',
      },
      {
        slotId: 'nef1_notsan',
        shortCode: 'NotSan',
        title: 'NEF-Fahrer / Notfallsanitäter',
        rdRef: 'NotSan · Fahrer 2 NEF 1',
        vestColor: 'slate',
        vestLabel: 'Notfallsanitäter',
        duties: 'Einsatzfahrt mit Sondersignal, Assistenz NA, EKG/Beatmung/Medikamentenvorbereitung',
      },
    ],
  },
  {
    unitId: 'bf_nef2',
    callsign: 'Florian Köln 2 NEF 2',
    unitType: '2. Notarzteinsatzfahrzeug (NEF)',
    crewStrength: '1/1 (NA + NotSan)',
    rdRef: 'Feuerwache 2 · Reserve / Parallelnotarzt',
    accent: 'amber',
    slots: [
      {
        slotId: 'nef2_na',
        shortCode: 'NA',
        title: 'Notarzt 2 NEF 2',
        rdRef: 'Notarzt · BF Köln SG 3 BF',
        vestColor: 'red',
        vestLabel: 'Notarzt',
        duties: 'Paralleler Notarzteinsatz, Kinder-/Traumanotfall, Unterstützung MANV',
      },
      {
        slotId: 'nef2_notsan',
        shortCode: 'NotSan',
        title: 'NEF-Fahrer / Notfallsanitäter',
        rdRef: 'NotSan · Fahrer 2 NEF 2',
        vestColor: 'slate',
        vestLabel: 'Notfallsanitäter',
        duties: 'Fahrzeugführung, Materialbereitstellung, Funk & Einsatzdokumentation',
      },
    ],
  },
  {
    unitId: 'bf_itw1',
    callsign: 'Florian Köln 2 ITW 1',
    unitType: 'Intensivtransportwagen (ITW)',
    crewStrength: '1/2 (NA + 2× NotSan)',
    rdRef: 'Feuerwache 2 · Intensivverlegung & Sekundärtransport',
    accent: 'sky',
    slots: [
      {
        slotId: 'itw1_na',
        shortCode: 'NA ITS',
        title: 'Intensiv-Notarzt (2 ITW 1)',
        rdRef: 'Facharzt Intensivmedizin',
        vestColor: 'red',
        vestLabel: 'Intensiv-Notarzt',
        duties: 'Ärztliche Leitung Intensivtransport, Beatmungs- & Perfusortherapie, ECMO/Katecholamine',
      },
      {
        slotId: 'itw1_tf',
        shortCode: 'TF ITS',
        title: 'Transportführer (NotSan / Fachpflege)',
        rdRef: 'NotSan Intensivtransport',
        vestColor: 'blue',
        vestLabel: 'Transportführer ITW',
        duties: 'Überwachung Intensivmonitor, Spritzenpumpen, Beatmungsgerät & Übergabe',
      },
      {
        slotId: 'itw1_ma',
        shortCode: 'Fahrer',
        title: 'Fahrer / NotSan 2 ITW 1',
        rdRef: 'NotSan / RS · Fahrer ITW',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung RD',
        duties: 'Schonende Fahrzeugführung, Strom-/Sauerstoffversorgung, Tragesystem',
      },
    ],
  },
];

export const BF_RD_LEVEL_4_RTW_UNITS: RdUnitBranch[] = [
  {
    unitId: 'bf_rtw1',
    callsign: 'Florian Köln 2 RTW 1',
    unitType: '1. Rettungswagen (24h · FW 2)',
    crewStrength: '1/1 (NotSan + RS)',
    rdRef: 'Notfallrettung · Regelvorhaltung FW 2',
    accent: 'red',
    slots: [
      {
        slotId: 'rtw1_tf',
        shortCode: 'NotSan (TF)',
        title: 'Transportführer / Notfallsanitäter',
        rdRef: 'NotSanG · Patientenversorgung',
        vestColor: 'blue',
        vestLabel: 'Transportführer RTW',
        duties: 'Eigenverantwortliche Erstversorgung (cABCDE), Medikamentengabe nach SOP, Übergabe',
      },
      {
        slotId: 'rtw1_rs',
        shortCode: 'RS (Fahrer)',
        title: 'Rettungssanitäter / Fahrer',
        rdRef: 'RettSan · Fahrzeugführer',
        vestColor: 'slate',
        vestLabel: 'Rettungssanitäter',
        duties: 'Sichere Einsatzfahrt, Assistenz Patientenversorgung, Funk & Materialvorbereitung',
      },
    ],
  },
  {
    unitId: 'bf_rtw2',
    callsign: 'Florian Köln 2 RTW 2',
    unitType: '2. Rettungswagen (24h · FW 2)',
    crewStrength: '1/1 (NotSan + RS)',
    rdRef: 'Notfallrettung · Regelvorhaltung FW 2',
    accent: 'amber',
    slots: [
      {
        slotId: 'rtw2_tf',
        shortCode: 'NotSan (TF)',
        title: 'Transportführer / Notfallsanitäter',
        rdRef: 'NotSanG · Patientenversorgung',
        vestColor: 'blue',
        vestLabel: 'Transportführer RTW',
        duties: 'Erstversorgung, Monitoring, Schockraum-Voranmeldung & Protokollführung',
      },
      {
        slotId: 'rtw2_rs',
        shortCode: 'RS (Fahrer)',
        title: 'Rettungssanitäter / Fahrer',
        rdRef: 'RettSan · Fahrzeugführer',
        vestColor: 'slate',
        vestLabel: 'Rettungssanitäter',
        duties: 'Einsatzfahrt, Patientenlagerung, Trage/Vakuummatratze & Funk',
      },
    ],
  },
  {
    unitId: 'bf_rtw3',
    callsign: 'Florian Köln 2 RTW 3',
    unitType: '3. Rettungswagen (Tag / Spitzenlast)',
    crewStrength: '1/1 (NotSan + RS)',
    rdRef: 'Notfallrettung · Spitzenabdeckung FW 2',
    accent: 'sky',
    slots: [
      {
        slotId: 'rtw3_tf',
        shortCode: 'NotSan (TF)',
        title: 'Transportführer / Notfallsanitäter',
        rdRef: 'NotSanG · Patientenversorgung',
        vestColor: 'blue',
        vestLabel: 'Transportführer RTW',
        duties: 'Notfallversorgung, Paralleleinsätze & Unterstützung bei Großlagen',
      },
      {
        slotId: 'rtw3_rs',
        shortCode: 'RS (Fahrer)',
        title: 'Rettungssanitäter / Fahrer',
        rdRef: 'RettSan · Fahrzeugführer',
        vestColor: 'slate',
        vestLabel: 'Rettungssanitäter',
        duties: 'Fahrzeugführung, Materialbereitstellung & Teamassistenz',
      },
    ],
  },
  {
    unitId: 'bf_rtw4',
    callsign: 'Florian Köln 2 RTW 4',
    unitType: '4. Rettungswagen (Reserve / MANV)',
    crewStrength: '1/1 (NotSan + RS)',
    rdRef: 'Reserve-RTW / MANV-Komponente FW 2',
    accent: 'emerald',
    slots: [
      {
        slotId: 'rtw4_tf',
        shortCode: 'NotSan (TF)',
        title: 'Transportführer / Notfallsanitäter',
        rdRef: 'NotSanG · Patientenversorgung',
        vestColor: 'blue',
        vestLabel: 'Transportführer RTW',
        duties: 'Transportführer Reserve-RTW, Bereitstellungsraum & Transportorganisation',
      },
      {
        slotId: 'rtw4_rs',
        shortCode: 'RS (Fahrer)',
        title: 'Rettungssanitäter / Fahrer',
        rdRef: 'RettSan · Fahrzeugführer',
        vestColor: 'slate',
        vestLabel: 'Rettungssanitäter',
        duties: 'Fahrer Reserve-RTW, Unterstützung Patientenablage & Logistik',
      },
    ],
  },
  {
    unitId: 'bf_ktw1',
    callsign: 'Florian Köln 2 KTW 1',
    unitType: 'Krankentransportwagen (KTW)',
    crewStrength: '1/1 (RS + RS/RH)',
    rdRef: 'Qualifizierter Krankentransport FW 2',
    accent: 'sky',
    slots: [
      {
        slotId: 'ktw1_tf',
        shortCode: 'RS (TF)',
        title: 'Transportführer KTW',
        rdRef: 'RettSan · Krankentransport',
        vestColor: 'green',
        vestLabel: 'Transportführer KTW',
        duties: 'Betreuung während Verlegung/Einweisung, Vitalwerte-Kontrolle, Übergabe Station',
      },
      {
        slotId: 'ktw1_fahrer',
        shortCode: 'RS / RH',
        title: 'Fahrer KTW',
        rdRef: 'RettSan / Rettungshilfskraft',
        vestColor: 'slate',
        vestLabel: 'Einsatzkleidung RD',
        duties: 'Patientenschonende Fahrt, Tragestuhl/Trage, Desinfektion & Fahrzeugcheck',
      },
    ],
  },
];

export const ALL_BF_RD_UNITS: RdUnitBranch[] = [
  ...BF_RD_LEVEL_3_NOTARZT_UNITS,
  ...BF_RD_LEVEL_4_RTW_UNITS,
];

export const DEFAULT_BF_RD_ROSTER_STATE: RdRosterState = {
  shiftName: '1. Wachabteilung · Feuerwache 2 (RD)',
  shiftLabel: 'Berufsfeuerwehr Köln · SG 3 BF Rettungsdienst (Feuerwache 2)',
  assignments: {},
  updatedAt: '',
};
