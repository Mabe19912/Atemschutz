import type { DispatchPriority } from '../types/dispatch';
import type { VehicleRecord } from '../components/VehiclesView';

export type EmergencyCategoryId =
  | 'fire'
  | 'th'
  | 'abc'
  | 'rd'
  | 'water'
  | 'special';

export interface TriageVehicleRequirement {
  /** Kurzbezeichnung für die Anzeige, z. B. HLF, DLK, TLF, ELW */
  label: string;
  /** Suchmuster zum automatischen Abgleich mit den realen Fahrzeugen */
  matchTokens: string[];
  count: number;
}

export interface TriageRecommendation {
  id: string;
  keyword: string;
  priority: DispatchPriority;
  urgency: 'critical' | 'urgent' | 'standard';
  urgencyLabel: string;
  radioChannel: string;
  summary: string;
  requiredVehicles: TriageVehicleRequirement[];
  callerInstructions: string[];
}

export interface TriageOption {
  id: string;
  label: string;
  description?: string;
  badgeText?: string;
  answerSummary: string;
  nextStepId?: string;
  result?: TriageRecommendation;
}

export interface TriageStep {
  id: string;
  question: string;
  hint?: string;
  options: TriageOption[];
}

export interface EmergencyCategory {
  id: EmergencyCategoryId;
  title: string;
  subtitle: string;
  firstStepId: string;
  accentClass: string;
}

export const EMERGENCY_CATEGORIES: EmergencyCategory[] = [
  {
    id: 'fire',
    title: 'Brand / Feuer / BMA',
    subtitle: 'Wohnung, Gebäude, PKW/LKW, Kleinbrand, Rauchmelder & BMA',
    firstStepId: 'fire_type',
    accentClass: 'border-red-600/50 hover:border-red-500 text-red-400',
  },
  {
    id: 'th',
    title: 'Technische Hilfeleistung (TH)',
    subtitle: 'Verkehrsunfall, Türöffnung, Aufzug, Sturm, Wasser, Drehleiter',
    firstStepId: 'th_type',
    accentClass: 'border-amber-600/50 hover:border-amber-500 text-amber-400',
  },
  {
    id: 'abc',
    title: 'Gefahrstoff / Gas / ABC',
    subtitle: 'Gasgeruch, CO-Melder, Ölspur, Chemikalien & unbekannte Stoffe',
    firstStepId: 'abc_type',
    accentClass: 'border-yellow-600/50 hover:border-yellow-500 text-yellow-400',
  },
  {
    id: 'rd',
    title: 'Medizin / First Responder',
    subtitle: 'Reanimation, Bewusstlosigkeit, Trauma, akute Notfälle & Tragehilfe',
    firstStepId: 'rd_type',
    accentClass: 'border-emerald-600/50 hover:border-emerald-500 text-emerald-400',
  },
  {
    id: 'water',
    title: 'Wasser- & Eisrettung',
    subtitle: 'Person im Wasser, Rhein/See, Eisunfall, sinkendes Fahrzeug/Boot',
    firstStepId: 'water_type',
    accentClass: 'border-sky-600/50 hover:border-sky-500 text-sky-400',
  },
  {
    id: 'special',
    title: 'Sonderlagen & Tierrettung',
    subtitle: 'Höhenlage / Person droht zu springen, Einsturz, Explosion, Tiernotlage',
    firstStepId: 'special_type',
    accentClass: 'border-violet-600/50 hover:border-violet-500 text-violet-400',
  },
];

const REQ_HLF_1: TriageVehicleRequirement = { label: '1× HLF', matchTokens: ['hlf', 'lf'], count: 1 };
const REQ_HLF_2: TriageVehicleRequirement = { label: '2× HLF', matchTokens: ['hlf', 'lf'], count: 2 };
const REQ_DLK_1: TriageVehicleRequirement = { label: '1× DLK 23/12', matchTokens: ['dlk', 'dl'], count: 1 };
const REQ_TLF_1: TriageVehicleRequirement = { label: '1× TLF 3000', matchTokens: ['tlf'], count: 1 };
const REQ_ELW1_1: TriageVehicleRequirement = { label: '1× ELW 1', matchTokens: ['elw 1', 'elw1', 'elw'], count: 1 };
const REQ_ELW2_1: TriageVehicleRequirement = { label: '1× ELW 2', matchTokens: ['elw 2', 'elw2'], count: 1 };

export const TRIAGE_STEPS: Record<string, TriageStep> = {
  // ======================== 1. BRAND / FEUER ========================
  fire_type: {
    id: 'fire_type',
    question: 'Was genau brennt bzw. was wurde gemeldet?',
    hint: 'Art des Brandobjekts auswählen — danach folgen gezielte Sicherheitsfragen.',
    options: [
      {
        id: 'fire_small',
        label: 'Kleinbrand im Freien',
        description: 'Mülltonne, Container, Hecke, Wiese oder Unrat',
        answerSummary: 'Kleinbrand im Freien',
        nextStepId: 'fire_small_spread',
      },
      {
        id: 'fire_vehicle',
        label: 'Fahrzeugbrand (PKW / LKW / Bus)',
        description: 'Brennendes Kraftfahrzeug im Freien oder in Garage',
        answerSummary: 'Fahrzeugbrand',
        nextStepId: 'fire_vehicle_detail',
      },
      {
        id: 'fire_apartment',
        label: 'Wohnungs- oder Zimmerbrand',
        description: 'Rauch oder Flammen aus Wohnung, Küche oder Zimmer',
        answerSummary: 'Wohnungs-/Zimmerbrand',
        nextStepId: 'fire_apartment_persons',
      },
      {
        id: 'fire_building',
        label: 'Gebäude-, Keller- oder Dachstuhlbrand',
        description: 'Größerer Brand in Wohnhaus, Keller, Dachstuhl oder Halle',
        answerSummary: 'Gebäude-/Keller-/Dachstuhlbrand',
        nextStepId: 'fire_building_scale',
      },
      {
        id: 'fire_bma',
        label: 'Brandmeldeanlage (BMA) / Rauchmelder',
        description: 'Ausgelöster Melder in Gebäude oder Wohnung',
        answerSummary: 'BMA / Rauchwarnmelder',
        nextStepId: 'fire_bma_confirm',
      },
      {
        id: 'fire_special_obj',
        label: 'Sonderobjekt / Großlage',
        description: 'Krankenhaus, Schule, Arena, Chemiepark oder Industrieanlage',
        answerSummary: 'Brand in Sonderobjekt / Großanlage',
        result: {
          id: 'res_fire_5',
          keyword: 'Feuer 5 · Großbrand Sonderobjekt / Menschenleben in Gefahr',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Vollalarm',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Brandereignis in kritischem Sonderobjekt — sofortiger Vollalarm inklusive Führungsdienst.',
          requiredVehicles: [REQ_HLF_2, REQ_DLK_1, REQ_TLF_1, REQ_ELW1_1, REQ_ELW2_1],
          callerInstructions: [
            'Sofortige Räumung des betroffenen Brandabschnitts anweisen.',
            'Ansprechpartner / Objektverantwortlichen an der Hauptzufahrt positionieren.',
            'Aufzüge nicht benutzen, Brandschutztüren geschlossen halten.',
          ],
        },
      },
    ],
  },

  fire_small_spread: {
    id: 'fire_small_spread',
    question: 'Besteht Ausbreitungsgefahr auf Gebäude, Fahrzeuge oder Wald?',
    options: [
      {
        id: 'spread_no',
        label: 'Nein — frei stehend, keine Gefahr für Umgebung',
        description: 'Einzelne Mülltonne, kleiner Haufen oder kleine Böschung',
        answerSummary: 'Keine Ausbreitungsgefahr',
        result: {
          id: 'res_fire_1_small',
          keyword: 'Feuer 1 · Kleinbrand im Freien',
          priority: 'sosi',
          urgency: 'standard',
          urgencyLabel: 'Standard-Brandeinsatz',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Freistehender Kleinbrand ohne unmittelbare Ausbreitungsgefahr.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Sicherheitsabstand halten, nicht in Rauchwolke stehen.',
            'Einsatzkräfte an der Straße einweisen.',
          ],
        },
      },
      {
        id: 'spread_yes',
        label: 'Ja — direkt an Fassade, PKW oder große Fläche',
        description: 'Übergreifen auf Gebäude oder größerer Vegetationsbrand droht',
        answerSummary: 'Ausbreitungsgefahr auf Gebäude/Umgebung',
        result: {
          id: 'res_fire_2_spread',
          keyword: 'Feuer 2 · Brand mit Ausbreitungsgefahr',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Brand im Freien droht auf angrenzende Gebäude oder größere Flächen überzugreifen.',
          requiredVehicles: [REQ_HLF_2, REQ_TLF_1],
          callerInstructions: [
            'Fenster und Türen angrenzender Gebäude schließen lassen.',
            'Keine eigenständigen Löschversuche bei starkem Rauch.',
          ],
        },
      },
    ],
  },

  fire_vehicle_detail: {
    id: 'fire_vehicle_detail',
    question: 'Wo steht das brennende Fahrzeug und um welchen Fahrzeugtyp handelt es sich?',
    options: [
      {
        id: 'veh_pkw_open',
        label: 'PKW im Freien (Straße / Parkplatz)',
        description: 'Keine Personen mehr im Fahrzeug, Abstand zu Gebäuden',
        answerSummary: 'PKW-Brand im Freien',
        result: {
          id: 'res_fire_pkw',
          keyword: 'Feuer 1 · PKW-Brand im Freien',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Brennender PKW im öffentlichen Verkehrsraum.',
          requiredVehicles: [REQ_HLF_1, REQ_TLF_1],
          callerInstructions: [
            'Alle Insassen müssen sofort Abstand (mind. 20 m) zum Fahrzeug halten.',
            'Keine Motorhaube öffnen (Durchzündungsgefahr!).',
          ],
        },
      },
      {
        id: 'veh_garage',
        label: 'PKW in Tiefgarage, Parkhaus oder nahe Gebäude',
        description: 'Starke Rauchentwicklung in geschlossenem Bereich',
        answerSummary: 'PKW-Brand in Tiefgarage/Gebäudenähe',
        result: {
          id: 'res_fire_pkw_tg',
          keyword: 'Feuer 2 Y · PKW-Brand in Tiefgarage',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Sehr dringend · Atemschutzlage',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Fahrzeugbrand in Tiefgarage / geschlossenem Bereich mit massiver Rauchausbreitung.',
          requiredVehicles: [REQ_HLF_2, REQ_DLK_1, REQ_ELW1_1],
          callerInstructions: [
            'Tiefgarage sofort verlassen, keinesfalls zurückkehren um Fahrzeuge zu retten!',
            'Zufahrt und Feuerwehrzugänge freihalten.',
          ],
        },
      },
      {
        id: 'veh_truck_bus',
        label: 'LKW, Bus oder Fahrzeug mit Gefahrgut',
        description: 'Erhöhte Brandlast oder Personen in Gefahr',
        answerSummary: 'LKW-/Busbrand',
        result: {
          id: 'res_fire_lkw',
          keyword: 'Feuer 3 · LKW- / Busbrand',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Großfahrzeugbrand mit hohem Wasser- und Schaumbedarf.',
          requiredVehicles: [REQ_HLF_2, REQ_TLF_1, REQ_ELW1_1],
          callerInstructions: [
            'Gefahrenbereich großräumig absperren (mind. 50 m, Windrichtung beachten).',
            'Prüfen ob Gefahrguttafeln (orange Warntafel) sichtbar sind.',
          ],
        },
      },
    ],
  },

  fire_apartment_persons: {
    id: 'fire_apartment_persons',
    question: 'Befinden sich noch Personen in der betroffenen Wohnung oder im verrauchten Treppenraum?',
    hint: 'Im Zweifel immer „Ja / Unklar“ wählen!',
    options: [
      {
        id: 'apt_persons_yes',
        label: 'Ja oder Unklar — Personen noch im Gebäude / vermisst',
        description: 'Hilferufe, Personen am Fenster oder Bewohner nicht erreichbar',
        answerSummary: 'Menschenleben in Gefahr (Ja/Unklar)',
        result: {
          id: 'res_fire_3_y',
          keyword: 'Feuer 3 Y · Wohnungsbrand — Menschenleben in Gefahr',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Menschenleben in Gefahr',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Wohnungsbrand mit potenziell eingeschlossenen oder gefährdeten Personen — sofortiger Löschzug-Alarm.',
          requiredVehicles: [REQ_HLF_2, REQ_DLK_1, REQ_TLF_1, REQ_ELW1_1],
          callerInstructions: [
            'Falls Fluchtweg verraucht: In der Wohnung bleiben, Tür schließen, am Fenster bemerkbar machen!',
            'Falls Wohnung verlassen wird: Wohnungstür hinter sich zuziehen (nicht abschließen).',
            'Aufzug keinesfalls benutzen!',
          ],
        },
      },
      {
        id: 'apt_persons_no',
        label: 'Nein — alle Bewohner sicher im Freien',
        description: 'Gebäude geräumt, keine vermissten Personen',
        answerSummary: 'Alle Personen sicher im Freien',
        result: {
          id: 'res_fire_2_apt',
          keyword: 'Feuer 2 · Zimmer-/Wohnungsbrand',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Bestätigter Wohnungsbrand, Bewohner befinden sich gesichert im Freien.',
          requiredVehicles: [REQ_HLF_2, REQ_DLK_1, REQ_ELW1_1],
          callerInstructions: [
            'Niemanden mehr ins Gebäude lassen.',
            'Schlüssel und Etagen-Info für den Einsatzleiter bereithalten.',
          ],
        },
      },
    ],
  },

  fire_building_scale: {
    id: 'fire_building_scale',
    question: 'Wie groß ist die Brandausdehnung am Gebäude?',
    options: [
      {
        id: 'bldg_cellar',
        label: 'Kellerbrand / starke Verrauchung im Treppenraum',
        description: 'Rauch dringt aus Kellerfenstern oder ins Treppenhaus',
        answerSummary: 'Kellerbrand mit Verrauchung',
        result: {
          id: 'res_fire_3_cellar',
          keyword: 'Feuer 3 Y · Kellerbrand / Treppenraum verraucht',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Atemschutz-Schwerpunkt',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Kellerbrand mit Rauchausbreitung — hoher Bedarf an Atemschutztrupps und Überdruckbelüftung.',
          requiredVehicles: [REQ_HLF_2, REQ_DLK_1, REQ_ELW1_1],
          callerInstructions: [
            'Bewohner in oberen Etagen in ihren Wohnungen bleiben lassen, Türen abdichten.',
            'Nicht durch den verrauchten Treppenraum flüchten!',
          ],
        },
      },
      {
        id: 'bldg_full',
        label: 'Dachstuhlbrand / Vollbrand / Hallenbrand',
        description: 'Flammen schlagen aus Dach oder mehreren Fenstern',
        answerSummary: 'Dachstuhl- / Gebäudepollbrand',
        result: {
          id: 'res_fire_4_full',
          keyword: 'Feuer 4 · Gebäudebrand / Vollbrand',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Großbrand',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Ausgedehnter Gebäude- oder Dachstuhlbrand — sofortige Alarmierung des erweiterten Löschzugs.',
          requiredVehicles: [REQ_HLF_2, REQ_DLK_1, REQ_TLF_1, REQ_ELW1_1, REQ_ELW2_1],
          callerInstructions: [
            'Nachbargebäude warnen und Sicherheitsabstand wegen herabfallender Teile einhalten.',
            'Zufahrtswege für Drehleiter und Löschfahrzeuge freihalten.',
          ],
        },
      },
    ],
  },

  fire_bma_confirm: {
    id: 'fire_bma_confirm',
    question: 'Sind Rauch, Brandgeruch oder Flammen erkennbar?',
    options: [
      {
        id: 'bma_unconfirmed',
        label: 'Nein — nur akustischer Alarm / kein Rauch sichtbar',
        description: 'Erkundung erforderlich (BMA oder privater Rauchwarnmelder)',
        answerSummary: 'Kein Rauch/Feuer bestätigt',
        result: {
          id: 'res_bma_1',
          keyword: 'BMA · Ausgelöste Brandmeldeanlage / Rauchmelder',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Erkundung mit SoSi',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Ausgelöste Brandmeldeanlage oder Heimrauchmelder ohne bestätigte Rauchentwicklung.',
          requiredVehicles: [REQ_HLF_1, REQ_DLK_1],
          callerInstructions: [
            'Gebäude vorsorglich räumen und Feuerwehr an der Brandmeldezentrale (BMZ) erwarten.',
          ],
        },
      },
      {
        id: 'bma_confirmed',
        label: 'Ja — Rauch, Brandgeruch oder Feuerschein bestätigt',
        description: 'Bestätigtes Schadenfeuer im Objekt',
        answerSummary: 'Rauch/Brandgeruch bestätigt',
        result: {
          id: 'res_bma_fire2',
          keyword: 'Feuer 2 Y · Bestätigter BMA-Alarm mit Rauchentwicklung',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Sehr dringend · Bestätigtes Brandereignis',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Bestätigte Rauchentwicklung bei ausgelöster BMA — Erhöhung auf Löschzug-Stärke.',
          requiredVehicles: [REQ_HLF_2, REQ_DLK_1, REQ_ELW1_1],
          callerInstructions: [
            'Sofortige Räumung einleiten und Sammelplatz kontrollieren.',
            'Zugang zur BMZ und Feuerwehrlaufkarten bereithalten.',
          ],
        },
      },
    ],
  },

  // ======================== 2. TECHNISCHE HILFELEISTUNG ========================
  th_type: {
    id: 'th_type',
    question: 'Welche Art der technischen Hilfeleistung liegt vor?',
    options: [
      {
        id: 'th_vu',
        label: 'Verkehrsunfall (PKW / LKW / Motorrad)',
        description: 'Kollision, Überschlag, eingeklemmte Personen oder Betriebsstoffe',
        answerSummary: 'Verkehrsunfall',
        nextStepId: 'th_vu_trapped',
      },
      {
        id: 'th_door',
        label: 'Person hinter verschlossener Tür (P-Tür)',
        description: 'Wohnungsöffnung bei vermutetem Notfall oder Hilferufen',
        answerSummary: 'Türöffnung',
        nextStepId: 'th_door_urgent',
      },
      {
        id: 'th_elevator',
        label: 'Person im Aufzug eingeschlossen',
        description: 'Steckengebliebener Fahrstuhl mit Personen',
        answerSummary: 'Person im Aufzug',
        nextStepId: 'th_elevator_urgent',
      },
      {
        id: 'th_weather',
        label: 'Unwetter / Baum auf Straße / Wasserschaden',
        description: 'Umgestürzter Baum, loses Dachblech oder vollgelaufener Keller',
        answerSummary: 'Unwetter / Baum / Wasser',
        nextStepId: 'th_weather_detail',
      },
      {
        id: 'th_dlk',
        label: 'Patientenrettung über Drehleiter (DLK)',
        description: 'Schonende Rettung aus Obergeschoss / engem Treppenraum',
        answerSummary: 'Rettung über Drehleiter',
        result: {
          id: 'res_th_dlk',
          keyword: 'TH DLK · Personenrettung über Drehleiter',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Unterstützung Rettungsdienst zur schonenden Patientenrettung mittels Drehleiter.',
          requiredVehicles: [REQ_HLF_1, REQ_DLK_1],
          callerInstructions: [
            'Aufstellfläche vor dem Gebäude (mind. 5 m Breite) freihalten.',
            'Zugang zum betroffenen Fenster oder Balkon freiräumen.',
          ],
        },
      },
      {
        id: 'th_trapped_machine',
        label: 'Person eingeklemmt (Maschine / Bauunfall / Verschüttet)',
        description: 'Arbeitsunfall oder Baugruben-Einsturz',
        answerSummary: 'Arbeitsunfall / Person eingeklemmt',
        result: {
          id: 'res_th_2_y',
          keyword: 'TH 2 Y · Person eingeklemmt / Schwerer Arbeitsunfall',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Menschenleben in Gefahr',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Schwere technische Rettung einer eingeklemmten oder verschütteten Person.',
          requiredVehicles: [REQ_HLF_2, REQ_ELW1_1],
          callerInstructions: [
            'Maschinen sofort stromlos schalten (Not-Aus) und gegen Wiedereinschalten sichern.',
            'Eingeklemmte Person beruhigen, keine ungesicherten Befreiungsversuche bei Verschüttung.',
          ],
        },
      },
    ],
  },

  th_vu_trapped: {
    id: 'th_vu_trapped',
    question: 'Sind Personen im Fahrzeug eingeklemmt oder schwer eingeschlossen?',
    options: [
      {
        id: 'vu_trapped_yes',
        label: 'Ja oder Unklar — Person eingeklemmt / Dachlage',
        description: 'Türen klemmen, Person kann Fahrzeug nicht verlassen oder schwer verletzt',
        answerSummary: 'Person eingeklemmt (Ja/Unklar)',
        result: {
          id: 'res_th_vu_y',
          keyword: 'TH VU Y · Verkehrsunfall — Person eingeklemmt',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Hydraulische Rettung',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Verkehrsunfall mit eingeklemmter Person — sofortige technische Rettung + Brandschutz.',
          requiredVehicles: [REQ_HLF_2, REQ_ELW1_1],
          callerInstructions: [
            'Unfallstelle mit Warnweste und Warndreieck absichern.',
            'Zündung der Unfallfahrzeuge ausschalten, Verletzte ansprechen und beruhigen.',
          ],
        },
      },
      {
        id: 'vu_bus_lkw',
        label: 'Schwerer Unfall mit LKW, Bus oder mehreren Fahrzeugen',
        description: 'Massenkarambolage oder Großfahrzeug beteiligt',
        answerSummary: 'Schwerer VU mit LKW/Bus/mehreren PKW',
        result: {
          id: 'res_th_vu_gross',
          keyword: 'TH VU Groß · Schwerer Verkehrsunfall / Mehrere Fahrzeuge',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Großlage Verkehr',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Ausgedehnter Verkehrsunfall mit mehreren Beteiligten oder Schwerlastfahrzeug.',
          requiredVehicles: [REQ_HLF_2, REQ_TLF_1, REQ_ELW1_1, REQ_ELW2_1],
          callerInstructions: [
            'Rettungsgasse bilden lassen und unverletzte Personen aus dem Gefahrenbereich bringen.',
          ],
        },
      },
      {
        id: 'vu_trapped_no',
        label: 'Nein — alle Personen frei, Absicherung / Betriebsstoffe',
        description: 'Keine Einklemmung, auslaufende Flüssigkeiten oder Batteriemanagement',
        answerSummary: 'Keine Einklemmung, Absicherung/Betriebsstoffe',
        result: {
          id: 'res_th_vu_1',
          keyword: 'TH 1 · Verkehrsunfall — Absicherung & Betriebsstoffe',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Verkehrsunfall ohne eingeklemmte Personen — Brandschutz und Auslaufmanagement.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Unfallstelle absichern, nicht rauchen bei auslaufendem Kraftstoff.',
          ],
        },
      },
    ],
  },

  th_door_urgent: {
    id: 'th_door_urgent',
    question: 'Gibt es Hinweise auf akute Gefahr (Hilferufe, Sturz, Herd an, Kleinkind)?',
    options: [
      {
        id: 'door_yes',
        label: 'Ja — akute Gefahr oder medizinischer Notfall vermutet',
        answerSummary: 'Akute Notlage hinter Tür',
        result: {
          id: 'res_th_door_y',
          keyword: 'TH 1 Y · Türöffnung akut — Person in Notlage',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Sehr dringend · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Sofortige gewaltsame Wohnungsöffnung bei vermuteter akuter Notlage.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Anrufer/Nachbarn vor der Wohnungstür warten lassen, Haustür unten aufhalten.',
          ],
        },
      },
      {
        id: 'door_no',
        label: 'Nein — Amtshilfe / keine akute Lebensgefahr erkennbar',
        answerSummary: 'Keine akute Gefahr erkennbar',
        result: {
          id: 'res_th_door_std',
          keyword: 'TH Klein · Türöffnung / Amtshilfe',
          priority: 'info',
          urgency: 'standard',
          urgencyLabel: 'Standard · Ohne Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Türöffnung ohne Hinweise auf akute Lebensgefahr.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Prüfen ob Zweitschlüssel bei Angehörigen oder Hausverwaltung vorhanden ist.',
          ],
        },
      },
    ],
  },

  th_elevator_urgent: {
    id: 'th_elevator_urgent',
    question: 'Geht es den Personen im Aufzug gut oder besteht ein medizinischer Notfall / Panik?',
    options: [
      {
        id: 'elev_yes',
        label: 'Medizinischer Notfall, Atemnot oder starke Panik',
        answerSummary: 'Notfall/Panik im Aufzug',
        result: {
          id: 'res_th_elev_y',
          keyword: 'TH 1 Y · Person im Aufzug — Notfall',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Sofortige Befreiung aus steckengebliebenem Aufzug wegen Notlage.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Ständigen Sprechkontakt über Notruf/Tür halten und Personen beruhigen.',
            'Zugang zum Aufzugsmaschinenraum bereithalten.',
          ],
        },
      },
      {
        id: 'elev_no',
        label: 'Personen ansprechbar und ruhig, kein Notfall',
        answerSummary: 'Personen ansprechbar, kein Notfall',
        result: {
          id: 'res_th_elev_std',
          keyword: 'TH Klein · Person im Aufzug',
          priority: 'info',
          urgency: 'standard',
          urgencyLabel: 'Standard · Ohne Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Befreiung von Personen aus defektem Aufzug ohne akute Gefährdung.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Aufzugstüren keinesfalls eigenständig aufhebeln!',
            'Etagenposition des Fahrkorbs für die Einsatzkräfte prüfen.',
          ],
        },
      },
    ],
  },

  th_weather_detail: {
    id: 'th_weather_detail',
    question: 'Wie akut ist die Gefährdung durch Sturm, Baum oder Wasser?',
    options: [
      {
        id: 'weather_danger',
        label: 'Akute Gefahr — Baum blockiert Hauptstraße / Dachteile drohen abzustürzen',
        answerSummary: 'Akute Verkehrs-/Absturzgefahr',
        result: {
          id: 'res_th_storm_1',
          keyword: 'TH 1 · Sturmschaden / Baum auf Fahrbahn',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Gefahrenabwehr',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Beseitigung akuter Verkehrs- oder Absturzgefahr durch Sturmschaden.',
          requiredVehicles: [REQ_HLF_1, REQ_DLK_1],
          callerInstructions: [
            'Gefahrenbereich unter losen Ästen oder Dachteilen sofort räumen.',
          ],
        },
      },
      {
        id: 'weather_water',
        label: 'Wasserschaden / Keller unter Wasser (keine Personen gefährdet)',
        answerSummary: 'Wasserschaden / Keller voll',
        result: {
          id: 'res_th_water_klein',
          keyword: 'TH Klein · Wasserschaden / Keller auspumpen',
          priority: 'info',
          urgency: 'standard',
          urgencyLabel: 'Standard · Ohne Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Abpumpen von Wasser aus Keller- oder Gebäudebereichen.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Überfluteten Keller NICHT betreten, solange Strom noch eingeschaltet ist (Stromschlaggefahr!).',
          ],
        },
      },
    ],
  },

  // ======================== 3. GEFAHRSTOFF / ABC / GAS ========================
  abc_type: {
    id: 'abc_type',
    question: 'Welcher Gefahrstoff oder welche Warnmeldung liegt vor?',
    options: [
      {
        id: 'abc_gas',
        label: 'Gasgeruch (Gebäude oder Straße)',
        description: 'Wahrnehmbarer Erdgas- oder Flüssiggasgeruch',
        answerSummary: 'Gasgeruch gemeldet',
        nextStepId: 'abc_gas_loc',
      },
      {
        id: 'abc_co',
        label: 'CO-Warnmelder ausgelöst',
        description: 'Kohlenmonoxid-Alarm in Wohnung oder Heizungskeller',
        answerSummary: 'CO-Melder ausgelöst',
        nextStepId: 'abc_co_symptoms',
      },
      {
        id: 'abc_oil',
        label: 'Ölspur / Kraftstoff ausgelaufen',
        description: 'Betriebsmittel auf Fahrbahn oder Gewässernähe',
        answerSummary: 'Öl-/Kraftstoffaustritt',
        nextStepId: 'abc_oil_scale',
      },
      {
        id: 'abc_chem',
        label: 'Unbekannter Gefahrstoff / Chemieunfall / Säure',
        description: 'Auslaufende Fässer, stechender Geruch oder Gefahrgut-LKW',
        answerSummary: 'Unbekannter Gefahrstoff / Chemieunfall',
        result: {
          id: 'res_abc_2',
          keyword: 'ABC 2 · Gefahrstoffaustritt / Chemieunfall',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · ABC-Lage',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Freisetzung unbekannter oder gefährlicher Chemikalien — Erkundung nur unter PA/CSA.',
          requiredVehicles: [REQ_HLF_2, REQ_TLF_1, REQ_ELW1_1, REQ_ELW2_1],
          callerInstructions: [
            'Sofort gegen den Wind aus dem Gefahrenbereich entfernen (mind. 50–100 m).',
            'Keine unbekannten Stoffe berühren oder einatmen; Stoffname/UN-Nummer nur aus sicherer Distanz ablesen.',
          ],
        },
      },
    ],
  },

  abc_gas_loc: {
    id: 'abc_gas_loc',
    question: 'Wo wird der Gasgeruch wahrgenommen?',
    options: [
      {
        id: 'gas_inside',
        label: 'Im Gebäude (Wohnung, Keller, Treppenhaus)',
        answerSummary: 'Gasgeruch im Gebäude',
        result: {
          id: 'res_abc_gas_in',
          keyword: 'ABC Gas · Gasgeruch im Gebäude',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Explosionsgefahr',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Gasgeruch in geschlossenem Gebäude — akute Explosionsgefahr, Mess- & Räumungsmaßnahmen.',
          requiredVehicles: [REQ_HLF_2, REQ_ELW1_1],
          callerInstructions: [
            'KEINE Lichtschalter, Klingeln, Telefone oder Feuerzeuge im Gebäude betätigen!',
            'Gebäude sofort verlassen, Nachbarn durch Klopfen warnen, Fenster beim Verlassen kippen.',
          ],
        },
      },
      {
        id: 'gas_outside',
        label: 'Im Freien / beschädigte Gasleitung (Baustelle)',
        answerSummary: 'Gasausströmung im Freien',
        result: {
          id: 'res_abc_gas_out',
          keyword: 'ABC 2 · Gasausströmung im Freien / Baggerbiss',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Beschädigte Gasleitung im Freien — weiträumige Absperrung und Brandschutz sicherstellen.',
          requiredVehicles: [REQ_HLF_2, REQ_TLF_1, REQ_ELW1_1],
          callerInstructions: [
            'Baumaschinen abstellen, alle Zündquellen fernhalten, Bereich weiträumig absperren.',
          ],
        },
      },
    ],
  },

  abc_co_symptoms: {
    id: 'abc_co_symptoms',
    question: 'Klagen Personen über Kopfschmerzen, Schwindel, Übelkeit oder Bewusstlosigkeit?',
    options: [
      {
        id: 'co_sym_yes',
        label: 'Ja — betroffene Personen mit Symptomen',
        answerSummary: 'CO-Alarm mit verletzten/betroffenen Personen',
        result: {
          id: 'res_abc_co_y',
          keyword: 'ABC CO Y · CO-Alarm mit betroffenen Personen',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Lebensgefahr (CO)',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Kohlenmonoxid-Vergiftung wahrscheinlich — sofortige Menschenrettung unter Atemschutz.',
          requiredVehicles: [REQ_HLF_2, REQ_ELW1_1],
          callerInstructions: [
            'Alle Personen sofort an die frische Luft bringen!',
            'Gebäude nicht mehr ohne Atemschutz betreten.',
          ],
        },
      },
      {
        id: 'co_sym_no',
        label: 'Nein — alle Personen beschwerdefrei im Freien',
        answerSummary: 'CO-Alarm ohne Symptome',
        result: {
          id: 'res_abc_co_1',
          keyword: 'ABC CO · Ausgelöster CO-Warnmelder',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Mess- und Erkundungseinsatz',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Freimessen der Räume unter Atemschutz und Kontrolle der Heizungsanlage.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Im Freien auf die Feuerwehr warten, Fenster nicht vorab komplett schließen.',
          ],
        },
      },
    ],
  },

  abc_oil_scale: {
    id: 'abc_oil_scale',
    question: 'Wie groß ist die ausgelaufene Menge?',
    options: [
      {
        id: 'oil_small',
        label: 'Normale Ölspur / kleiner Fleck auf Straße',
        answerSummary: 'Kleinere Ölspur auf Fahrbahn',
        result: {
          id: 'res_th_oil_small',
          keyword: 'TH Öl · Ölspur / Auslaufende Betriebsstoffe',
          priority: 'info',
          urgency: 'standard',
          urgencyLabel: 'Standard · Abstreuen & Absichern',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Beseitigung einer Ölspur mit Bindemittel und Verkehrsabsicherung.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Andere Verkehrsteilnehmer (insbesondere Zweiräder) nach Möglichkeit warnen.',
          ],
        },
      },
      {
        id: 'oil_large',
        label: 'Große Kraftstoffmenge / läuft in Kanalisation oder Gewässer',
        answerSummary: 'Große Kraftstoffmenge / Umweltgefahr',
        result: {
          id: 'res_abc_oil_large',
          keyword: 'ABC 1 · Großer Kraftstoffaustritt / Umweltgefahr',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Gewässerschutz',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Größerer Austritt von Kraftstoff oder Öl mit Gefahr für Kanalisation/Umwelt.',
          requiredVehicles: [REQ_HLF_1, REQ_TLF_1, REQ_ELW1_1],
          callerInstructions: [
            'Nicht rauchen, Zündquellen fernhalten, Kanaleinläufe nicht eigenständig mit Wasser spülen!',
          ],
        },
      },
    ],
  },

  // ======================== 4. MEDIZIN / FIRST RESPONDER ========================
  rd_type: {
    id: 'rd_type',
    question: 'Wie ist der Zustand der betroffenen Person (Bewusstsein & Atmung)?',
    options: [
      {
        id: 'rd_rea',
        label: 'Bewusstlos & KEINE normale Atmung (Herzstillstand)',
        description: 'Sofortige Reanimation / First Responder erforderlich',
        answerSummary: 'Bewusstlos, keine normale Atmung (Reanimation)',
        result: {
          id: 'res_rd_rea',
          keyword: 'RD 2 REA · Herz-Kreislauf-Stillstand / First Responder',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Lebensgefahr (Reanimation)',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Akuter Kreislaufstillstand — HLF mit AED & Notfallrucksack als First Responder sofort alarmieren.',
          requiredVehicles: [REQ_HLF_1, REQ_ELW1_1],
          callerInstructions: [
            'SOFORT Telefonreanimation starten: Flach auf harten Boden, Mitte Brustkorb 5–6 cm tief, 100–120×/min drücken!',
            'Falls zweite Person vor Ort: Defibrillator (AED) holen und Einsatzkräfte einweisen.',
          ],
        },
      },
      {
        id: 'rd_unconscious',
        label: 'Bewusstlos, aber normale Atmung vorhanden',
        description: 'Person reagiert nicht auf Ansprache oder Schmerzreiz',
        answerSummary: 'Bewusstlos mit normaler Atmung',
        result: {
          id: 'res_rd_bew',
          keyword: 'RD 2 · Bewusstlose Person / First Responder',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Sehr dringend · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Bewusstlose Person mit erhaltener Atmung — schnelle Erstversorgung durch Feuerwehr-First-Responder.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Person in stabile Seitenlage drehen, Mund leicht öffnen und Atmung laufend kontrollieren!',
            'Falls Atmung aussetzt, sofort mit Herzdruckmassage beginnen.',
          ],
        },
      },
      {
        id: 'rd_acute',
        label: 'Ansprechbar — starke Atemnot, Brustschmerz oder Schlaganfall',
        description: 'Akuter internistischer Notfall',
        answerSummary: 'Akute Atemnot / Brustschmerz / Schlaganfall',
        result: {
          id: 'res_rd_1',
          keyword: 'RD 1 · Akuter medizinischer Notfall / First Responder',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Zeitkritischer medizinischer Notfall mit Verdacht auf Herzinfarkt, Atemnot oder Schlaganfall.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Oberkörper erhöht lagern, enge Kleidung öffnen, Patient nicht allein lassen oder anstrengen.',
          ],
        },
      },
      {
        id: 'rd_trauma',
        label: 'Schwerverletzt / Sturz aus Höhe / starke Blutung',
        description: 'Traumatologischer Notfall',
        answerSummary: 'Schwerverletzt / Trauma / starke Blutung',
        result: {
          id: 'res_rd_trauma',
          keyword: 'RD 2 Trauma · Schwerverletzte Person',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Schwere Verletzung oder Sturz aus Höhe — medizinische Erstversorgung und technische Rettung prüfen.',
          requiredVehicles: [REQ_HLF_1, REQ_DLK_1],
          callerInstructions: [
            'Starke Blutungen sofort mit sauberem Tuch/Verband fest abdrücken.',
            'Verletzten nach Sturz möglichst nicht unnötig bewegen (Wirbelsäulenschutz) und warmhalten.',
          ],
        },
      },
      {
        id: 'rd_carry',
        label: 'Tragehilfe für den Rettungsdienst',
        description: 'Unterstützung beim Patiententransport aus Wohnung',
        answerSummary: 'Tragehilfe Rettungsdienst',
        result: {
          id: 'res_th_carry',
          keyword: 'TH Tragehilfe · Unterstützung Rettungsdienst',
          priority: 'info',
          urgency: 'standard',
          urgencyLabel: 'Standard · Ohne Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Personelle Unterstützung des Rettungsdienstes beim schonenden Patiententransport.',
          requiredVehicles: [REQ_HLF_1],
          callerInstructions: [
            'Treppenraum und Hausflur von Hindernissen freiräumen.',
          ],
        },
      },
    ],
  },

  // ======================== 5. WASSER- & EISRETTUNG ========================
  water_type: {
    id: 'water_type',
    question: 'Welche Notlage am oder im Gewässer liegt vor?',
    options: [
      {
        id: 'water_person',
        label: 'Person im Wasser (Rhein, See, Hafen, Kanal)',
        description: 'Person treibt im Wasser oder droht zu ertrinken',
        answerSummary: 'Person im Wasser',
        result: {
          id: 'res_water_y',
          keyword: 'WASSER Y · Person im Wasser — Lebensgefahr',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Wasserrettung',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Akute Wasserrettung — sofortige Alarmierung inkl. Beobachtungsposten stromabwärts.',
          requiredVehicles: [REQ_HLF_2, REQ_DLK_1, REQ_ELW1_1],
          callerInstructions: [
            'Person nicht aus den Augen verlieren! Strömungsrichtung und letzten Sichtpunkt merken.',
            'Rettungsmittel (Rettungsring/Ast) zuwerfen — KEINE ungesicherte Eigenrettung in starker Strömung!',
          ],
        },
      },
      {
        id: 'water_ice',
        label: 'Person im Eis eingebrochen',
        description: 'Eisrettung auf zugefrorenem Gewässer',
        answerSummary: 'Eisunfall / Person eingebrochen',
        result: {
          id: 'res_water_ice',
          keyword: 'WASSER EIS Y · Eisrettung — Person eingebrochen',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Eisrettung',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Eisrettung unter akuter Unterkühlungsgefahr.',
          requiredVehicles: [REQ_HLF_2, REQ_ELW1_1],
          callerInstructions: [
            'Eisfläche NICHT ungesichert betreten — Gewichtsverteilung nur mit Hilfsmitteln vom Ufer aus!',
          ],
        },
      },
      {
        id: 'water_vehicle',
        label: 'PKW oder Boot im Wasser / sinkend',
        description: 'Fahrzeug im Wasser, Personen ggf. noch an Bord',
        answerSummary: 'Fahrzeug/Boot im Wasser',
        result: {
          id: 'res_water_veh',
          keyword: 'WASSER 2 Y · Fahrzeug / Boot im Wasser',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Rettung von Insassen aus sinkendem Fahrzeug oder Boot + Gewässerschutz.',
          requiredVehicles: [REQ_HLF_2, REQ_TLF_1, REQ_ELW1_1],
          callerInstructions: [
            'Anzahl der vermuteten Insassen und genaue Uferstelle / Stromkilometer durchgeben.',
          ],
        },
      },
    ],
  },

  // ======================== 6. SONDERLAGEN & TIERRETTUNG ========================
  special_type: {
    id: 'special_type',
    question: 'Um welche Sonderlage handelt es sich?',
    options: [
      {
        id: 'spec_jump',
        label: 'Person droht zu springen (Brücke / Dach / Balkon)',
        description: 'Akute psychische Ausnahmelage in Absturzgefahr',
        answerSummary: 'Person in Absturzgefahr / Suizidandrohung',
        result: {
          id: 'res_spec_jump',
          keyword: 'TH Höhe Y · Person droht zu springen',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Diskrete Anfahrt im Nahbereich',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Absturzsicherung / Sprungretter vorbereiten — im Nahbereich Sondersignal abschalten!',
          requiredVehicles: [REQ_HLF_2, REQ_DLK_1, REQ_ELW1_1],
          callerInstructions: [
            'Ruhig bleiben, Abstand halten, keine hektischen Bewegungen oder Menschenansammlung zulassen.',
            'Einsatzkräfte im Nahbereich ohne Martinshorn anfahren lassen.',
          ],
        },
      },
      {
        id: 'spec_collapse',
        label: 'Gebäudeeinsturz / Explosion / Gasexplosion',
        description: 'Struktureller Schaden, mögliche Verschüttete',
        answerSummary: 'Gebäudeeinsturz / Explosion',
        result: {
          id: 'res_spec_collapse',
          keyword: 'TH 3 / FEU 4 · Explosion / Gebäudeeinsturz',
          priority: 'sosi',
          urgency: 'critical',
          urgencyLabel: 'Höchste Dringlichkeit · Vollalarm',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Schwere Schadenslage nach Explosion oder Einsturz — sofortiger Vollalarm.',
          requiredVehicles: [REQ_HLF_2, REQ_DLK_1, REQ_TLF_1, REQ_ELW1_1, REQ_ELW2_1],
          callerInstructions: [
            'Trümmerbereich weiträumig absperren (Nachsturz- und Gasgefahr!).',
          ],
        },
      },
      {
        id: 'spec_animal_small',
        label: 'Kleintier in Notlage (Katze auf Baum / Vogel / Hund eingeklemmt)',
        description: 'Tier kann sich nicht selbst befreien',
        answerSummary: 'Kleintier in Notlage',
        result: {
          id: 'res_spec_animal_small',
          keyword: 'TH Tier · Kleintierrettung',
          priority: 'info',
          urgency: 'standard',
          urgencyLabel: 'Standard · Ohne Sondersignal',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Schonende Rettung eines Kleintieres aus einer Notlage.',
          requiredVehicles: [REQ_HLF_1, REQ_DLK_1],
          callerInstructions: [
            'Tier nicht aufscheuchen oder zu waghalsigen eigenen Kletterversuchen ansetzen.',
          ],
        },
      },
      {
        id: 'spec_animal_large',
        label: 'Großtier in Notlage (Pferd / Rind in Grube oder Wasser)',
        description: 'Schweres Tier feststeckend',
        answerSummary: 'Großtier in Notlage',
        result: {
          id: 'res_spec_animal_large',
          keyword: 'TH Tier Groß · Großtierrettung',
          priority: 'sosi',
          urgency: 'urgent',
          urgencyLabel: 'Dringend · Spezielle Hebemittel',
          radioChannel: 'TMO Köln 1 / DMO 310',
          summary: 'Technische Rettung eines Großtieres aus Grube, Schlamm oder Gewässer.',
          requiredVehicles: [REQ_HLF_2],
          callerInstructions: [
            'Ruhe am Einsatzort herstellen, Besitzer/Tierarzt hinzuziehen.',
          ],
        },
      },
    ],
  },
};

/**
 * Ordnet den empfohlenen Fahrzeug-Anforderungen (AAO) automatisch
 * die realen Fahrzeuge unserer Feuerwache zu (bevorzugt S2 Frei, danach S4).
 */
export function matchRecommendedVehicles(
  requirements: TriageVehicleRequirement[],
  fleet: VehicleRecord[]
): VehicleRecord[] {
  const pickedIds = new Set<string>();
  const matched: VehicleRecord[] = [];

  // S2 Frei zuerst, dann S4 Im Einsatz, S6 a. D. überspringen
  const sortedFleet = [...fleet]
    .filter((v) => v.status !== 'ausser_dienst')
    .sort((a, b) => {
      if (a.status === 'einsatzbereit' && b.status !== 'einsatzbereit') return -1;
      if (b.status === 'einsatzbereit' && a.status !== 'einsatzbereit') return 1;
      return 0;
    });

  for (const req of requirements) {
    let found = 0;
    for (const veh of sortedFleet) {
      if (found >= req.count) break;
      if (pickedIds.has(veh.id)) continue;
      const haystack = `${veh.callsign} ${veh.vehicleType}`.toLowerCase();
      const matches = req.matchTokens.some((tok) => haystack.includes(tok.toLowerCase()));
      if (matches) {
        pickedIds.add(veh.id);
        matched.push(veh);
        found += 1;
      }
    }
  }

  return matched;
}
