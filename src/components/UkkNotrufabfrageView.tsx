import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Flame,
  HeartPulse,
  PhoneCall,
  RotateCcw,
  ShieldAlert,
  Siren,
  Stethoscope,
  Truck,
  Wrench,
} from 'lucide-react';
import { COLOGNE_LOCATION_PRESETS } from '../data/gtaPresets';

interface UkkAlarmProposal {
  keyword: string;
  priority: 'sosi' | 'standard';
  urgencyLabel: string;
  summary: string;
  rdUnits: string[];
  fwUnits: string[];
  radioNote: string;
  callerInstructions: string[];
}

interface UkkQuestionOption {
  id: string;
  label: string;
  description?: string;
  answerSummary: string;
  nextStepId?: string;
  proposal?: UkkAlarmProposal;
}

interface UkkQuestionStep {
  id: string;
  question: string;
  hint?: string;
  options: UkkQuestionOption[];
}

interface UkkCategory {
  id: string;
  domain: 'rd' | 'fw';
  title: string;
  subtitle: string;
  firstStepId: string;
}

const UKK_CATEGORIES: UkkCategory[] = [
  // Rettungsdienst (RD)
  {
    id: 'rd_rea',
    domain: 'rd',
    title: 'Reanimation / Bewusstlosigkeit',
    subtitle: 'Keine Atmung, Schnappatmung, Kreislaufstillstand, Krampfanfall',
    firstStepId: 'rd_rea_q1',
  },
  {
    id: 'rd_intern',
    domain: 'rd',
    title: 'Brustschmerz / Atemnot / Schlaganfall',
    subtitle: 'ACS, Herzinfarkt, akute Luftnot, Anaphylaxie, FAST-positiv',
    firstStepId: 'rd_intern_q1',
  },
  {
    id: 'rd_trauma',
    domain: 'rd',
    title: 'Trauma / Sturz / Verletzung',
    subtitle: 'Starke Blutung, Sturz aus Höhe, Schuss-/Stichverletzung, Verbrennung',
    firstStepId: 'rd_trauma_q1',
  },
  {
    id: 'rd_manv',
    domain: 'rd',
    title: 'MANV / Großschadenslage RD',
    subtitle: 'Mehrere Verletzte, Massenanfall, Bus-/Zugunfall, Explosion',
    firstStepId: 'rd_manv_q1',
  },
  {
    id: 'rd_special',
    domain: 'rd',
    title: 'Kindernotfall / Intoxikation / KTW',
    subtitle: 'Pädiatrie, Geburt, Vergiftung, Psychiatrie, Verlegung / Tragehilfe',
    firstStepId: 'rd_special_q1',
  },
  // Feuerwehr (UKK stellt Disponenten!)
  {
    id: 'fw_brand',
    domain: 'fw',
    title: 'Brand / Feuer / BMA (FW + RD)',
    subtitle: 'Wohnungs-/Gebäudebrand, PKW-Brand, Rauchmelder, BMA',
    firstStepId: 'fw_brand_q1',
  },
  {
    id: 'fw_vu_th',
    domain: 'fw',
    title: 'Verkehrsunfall / Technische Hilfe (FW + RD)',
    subtitle: 'VU eingeklemmt, Türöffnung akut, DLK-Patientenrettung, Aufzug',
    firstStepId: 'fw_vu_q1',
  },
  {
    id: 'fw_abc_water',
    domain: 'fw',
    title: 'Gefahrstoff / CO / Wasserrettung (FW + RD)',
    subtitle: 'CO-Melder mit Symptomen, Gasgeruch, Person im Wasser / Höhenlage',
    firstStepId: 'fw_abc_q1',
  },
];

const UKK_STEPS: Record<string, UkkQuestionStep> = {
  // --- RD: Reanimation / Bewusstlosigkeit ---
  rd_rea_q1: {
    id: 'rd_rea_q1',
    question: 'Atmet die betroffene Person normal?',
    hint: 'Schnappatmung oder unregelmäßiges Röcheln gilt als KEINE normale Atmung!',
    options: [
      {
        id: 'rea_no_breathing',
        label: 'Nein — keine Atmung oder Schnappatmung',
        description: 'Verdacht auf Herz-Kreislauf-Stillstand',
        answerSummary: 'Bewusstlos, keine normale Atmung / Schnappatmung',
        proposal: {
          keyword: 'RD 2 · Reanimation (Herz-Kreislauf-Stillstand)',
          priority: 'sosi',
          urgencyLabel: 'Höchste Dringlichkeit · Sondersignal',
          summary: 'Lebensbedrohlicher Kreislaufstillstand — Telefon-Reanimation sofort anleiten!',
          rdUnits: ['1× RTW', '1× NEF'],
          fwUnits: ['1× HLF (First Responder / Tragehilfe)'],
          radioNote: 'RD-Kanal + FW First Responder · Sofortige T-CPR eingeleitet',
          callerInstructions: [
            'Person flach auf harten Untergrund legen, Brustkorb frei machen.',
            'Sofort mit Herzdruckmassage beginnen: Mitte Brustkorb, 100–120×/Min, 5–6 cm tief!',
            'Falls zweite Person vor Ort: AED holen & Haustür/Zufahrt öffnen.',
            'Telefon auf Lautsprecher lassen — nicht unterbrechen bis RTW/NEF übernehmen!',
          ],
        },
      },
      {
        id: 'rea_breathing_ok',
        label: 'Ja — Person ist bewusstlos, atmet aber normal',
        description: 'Stabile Seitenlage möglich',
        answerSummary: 'Bewusstlos bei vorhandener normaler Atmung',
        nextStepId: 'rd_rea_q2',
      },
      {
        id: 'rea_seizure',
        label: 'Person krampft akut (Krampfanfall)',
        description: 'Generalisierter Anfall / Status epilepticus',
        answerSummary: 'Akuter Krampfanfall',
        proposal: {
          keyword: 'RD 2 · Krampfanfall (akut / Status)',
          priority: 'sosi',
          urgencyLabel: 'Notarzt-Indikation · Sondersignal',
          summary: 'Akutes Krampfgeschehen — Atemwegs- und Verletzungsschutz beachten.',
          rdUnits: ['1× RTW', '1× NEF'],
          fwUnits: [],
          radioNote: 'RD-Kanal · Bei verschlossener Wohnung zusätzlich 1× HLF Türöffnung',
          callerInstructions: [
            'Person NICHT festhalten und nichts zwischen die Zähne schieben!',
            'Gefährliche Gegenstände aus der Umgebung entfernen, Kopf polstern.',
            'Nach Abklingen des Krampfes sofort Atmung prüfen und stabile Seitenlage herstellen.',
          ],
        },
      },
    ],
  },
  rd_rea_q2: {
    id: 'rd_rea_q2',
    question: 'Besteht der Verdacht auf verschlossene Wohnung oder Gas/CO?',
    options: [
      {
        id: 'rea_locked',
        label: 'Ja — Wohnung verschlossen / kein Zugang',
        answerSummary: 'Bewusstlose Person hinter verschlossener Tür',
        proposal: {
          keyword: 'RD 2 + TH Tür · Bewusstlose Person, Zugang versperrt',
          priority: 'sosi',
          urgencyLabel: 'Sofortiger Zugang · Sondersignal',
          summary: 'Bewusstlosigkeit bei versperrtem Zugang — Feuerwehr zur Türöffnung mitalarmieren.',
          rdUnits: ['1× RTW', '1× NEF'],
          fwUnits: ['1× HLF (Türöffnung)'],
          radioNote: 'RD + FW gemeinsam alarmieren · Polizei ggf. nachfordern',
          callerInstructions: [
            'Am Eingang warten und Einsatzkräfte einweisen.',
            'Nachbarn prüfen lassen, ob Zweitschlüssel vorhanden ist.',
          ],
        },
      },
      {
        id: 'rea_open',
        label: 'Nein — freier Zugang, keine Gefahrstoffe',
        answerSummary: 'Freier Zugang, Person atmet normal',
        proposal: {
          keyword: 'RD 2 · Bewusstlosigkeit (Atmung vorhanden)',
          priority: 'sosi',
          urgencyLabel: 'Notarzt-Indikation · Sondersignal',
          summary: 'Unklare Bewusstlosigkeit mit erhaltener Spontanatmung.',
          rdUnits: ['1× RTW', '1× NEF'],
          fwUnits: [],
          radioNote: 'RD-Kanal · Vitalfunktionen fortlaufend durch Anrufer überwachen',
          callerInstructions: [
            'Person vorsichtig in die stabile Seitenlage bringen, Kopf leicht überstrecken.',
            'Atmung durchgehend beobachten — bei Aussetzen sofort erneut melden und reanimieren!',
            'Nichts zu essen oder zu trinken geben.',
          ],
        },
      },
    ],
  },

  // --- RD: Internistisch ---
  rd_intern_q1: {
    id: 'rd_intern_q1',
    question: 'Welches Hauptsymptom liegt vor?',
    options: [
      {
        id: 'int_acs',
        label: 'Brustschmerz / Engegefühl / V. a. Herzinfarkt',
        description: 'Druck auf der Brust, Ausstrahlung Arm/Kiefer, Kaltschweißigkeit',
        answerSummary: 'Akutes Koronarsyndrom (ACS) / Brustschmerz',
        proposal: {
          keyword: 'RD 2 · Akutes Koronarsyndrom (ACS / Herzinfarkt)',
          priority: 'sosi',
          urgencyLabel: 'Notarzt-Indikation · Sondersignal',
          summary: 'Verdacht auf Herzinfarkt — schnelle EKG-Diagnostik & UKK Herzkatheter-Anmeldung.',
          rdUnits: ['1× RTW', '1× NEF'],
          fwUnits: [],
          radioNote: 'RD-Kanal · Frühzeitige Voranmeldung UKK Schockraum / HKL',
          callerInstructions: [
            'Person mit erhöhtem Oberkörper ruhig lagern, jede Anstrengung vermeiden.',
            'Enge Kleidung öffnen, beruhigend einwirken, Medikamentenplan bereitlegen.',
            'Bei Bewusstlosigkeit sofort Atmung kontrollieren.',
          ],
        },
      },
      {
        id: 'int_dyspnea',
        label: 'Schwere Atemnot / allergischer Schock',
        description: 'Zyanose, Stridor, Zungenschwellung, schwerer Asthmaanfall',
        answerSummary: 'Schwere akute Atemnot / V. a. Anaphylaxie',
        proposal: {
          keyword: 'RD 2 · Schwere Atemnot / Anaphylaxie',
          priority: 'sosi',
          urgencyLabel: 'Notarzt-Indikation · Sondersignal',
          summary: 'Akute respiratorische Insuffizienz bzw. anaphylaktische Reaktion.',
          rdUnits: ['1× RTW', '1× NEF'],
          fwUnits: [],
          radioNote: 'RD-Kanal · Atemwegssicherung vorbereiten',
          callerInstructions: [
            'Aufrecht sitzend lagern (Arme abstützen lassen), Fenster öffnen.',
            'Falls Notfallmedikamente vorhanden (Asthmaspray / Adrenalin-Pen): nach ärztlicher Verordnung anwenden.',
            'Person nicht allein lassen.',
          ],
        },
      },
      {
        id: 'int_stroke',
        label: 'Schlaganfall-Zeichen (FAST positiv)',
        description: 'Hängender Mundwinkel, Armschwäche, Sprachstörung',
        answerSummary: 'Verdacht auf akuten Schlaganfall (FAST+)',
        proposal: {
          keyword: 'RD 1 · Akuter Schlaganfall (Stroke)',
          priority: 'sosi',
          urgencyLabel: 'Zeitkritisch (Time is Brain) · Sondersignal',
          summary: 'Verdacht auf zerebrale Ischämie/Blutung — zügiger Transport in Stroke Unit.',
          rdUnits: ['1× RTW', '1× NEF (bei Bewusstseinsstörung / Ausfall Schutzreflexe)'],
          fwUnits: [],
          radioNote: 'RD-Kanal · Symptombeginn (Zeitfenster) exakt erfragen & Stroke Unit voranmelden',
          callerInstructions: [
            'Genauen Zeitpunkt des Symptombeginns notieren.',
            'Oberkörper ca. 30° erhöht lagern, nichts zu trinken/essen geben (Aspirationsgefahr!).',
            'Medikamentenliste (besonders Blutverdünner) bereitlegen.',
          ],
        },
      },
      {
        id: 'int_mild',
        label: 'Kreislaufprobleme / Schwindel / leichte Beschwerden (wach & ansprechbar)',
        answerSummary: 'Internistische Beschwerden ohne akute Vitalbedrohung',
        proposal: {
          keyword: 'RD 1 · Internistischer Notfall (ohne NA)',
          priority: 'sosi',
          urgencyLabel: 'Regelrettung · RTW',
          summary: 'Internistische Abklärung durch RTW-Besatzung, NEF bei Bedarf nachforderbar.',
          rdUnits: ['1× RTW'],
          fwUnits: [],
          radioNote: 'RD-Kanal · Nachalarmierung NEF bei Zustandsverschlechterung',
          callerInstructions: [
            'Person hinsetzen oder flach lagern (bei Schwindel Beine leicht hochlegen).',
            'Versichertenkarte & Medikamentenplan bereithalten.',
          ],
        },
      },
    ],
  },

  // --- RD: Trauma ---
  rd_trauma_q1: {
    id: 'rd_trauma_q1',
    question: 'Wie schwer ist die Verletzung bzw. der Unfallmechanismus?',
    options: [
      {
        id: 'tr_critical',
        label: 'Sturz > 3 m / Schuss- oder Stichverletzung / massive Blutung',
        description: 'Lebensbedrohliches Polytrauma / Schockraum-Indikation UKK',
        answerSummary: 'Schweres Trauma / massive Blutung / Sturz > 3 m',
        proposal: {
          keyword: 'RD 2 · Polytrauma / Schockraum-Indikation',
          priority: 'sosi',
          urgencyLabel: 'Höchste Dringlichkeit · Sondersignal',
          summary: 'Schwerstverletzte Person — sofortige Schockraum-Voranmeldung Unfallklinikum Köln!',
          rdUnits: ['1× RTW', '1× NEF'],
          fwUnits: ['1× HLF (bei unzugänglicher Lage / Absturzsicherung / Tragehilfe)'],
          radioNote: 'RD-Kanal · Bei Gewalttat sofort Polizei mitalarmieren & Eigenschutz beachten!',
          callerInstructions: [
            'Bei starker Blutung sofort mit sauberem Tuch kräftig auf die Wunde drücken!',
            'Person nicht unnötig bewegen (Wirbelsäulenschutz), vor Auskühlung schützen.',
            'Bei Gewaltdelikt eigenen Abstand halten bis Polizei die Lage gesichert hat.',
          ],
        },
      },
      {
        id: 'tr_burn',
        label: 'Schwere Verbrennung / Verbrühung (großflächig oder Gesicht/Atemwege)',
        answerSummary: 'Schwere Verbrennung / V. a. Inhalationstrauma',
        proposal: {
          keyword: 'RD 2 · Schwere Verbrennung / Inhalationstrauma',
          priority: 'sosi',
          urgencyLabel: 'Notarzt-Indikation · Sondersignal',
          summary: 'Verbrennungstrauma — ggf. Brandbekämpfung durch Feuerwehr erforderlich.',
          rdUnits: ['1× RTW', '1× NEF'],
          fwUnits: ['1× HLF (falls Brandquelle noch aktiv)'],
          radioNote: 'RD-Kanal · UKK Schockraum / Schwerbrandverletzten-Koordination',
          callerInstructions: [
            'Flamme/Hitzequelle sicher beseitigen, keine angebrannte Kleidung abreißen.',
            'Nur kleinflächige Verbrennungen kurz mit lauwarmem Wasser kühlen — Auskühlung vermeiden!',
            'Wunde locker und sauber abdecken, keine Hausmittel oder Salben auftragen.',
          ],
        },
      },
      {
        id: 'tr_simple',
        label: 'Sturz ebenerdig / Extremitätenverletzung / leichte Blutung (wach)',
        answerSummary: 'Isolierte Verletzung bei wacher, ansprechbarer Person',
        proposal: {
          keyword: 'RD 1 · Chirurgischer Notfall / Sturz',
          priority: 'sosi',
          urgencyLabel: 'Regelrettung · RTW',
          summary: 'Chirurgische Erstversorgung und Transport ins Unfallklinikum Köln.',
          rdUnits: ['1× RTW'],
          fwUnits: ['Optional 1× HLF / DLK bei engem Treppenhaus (Tragehilfe)'],
          radioNote: 'RD-Kanal · Transportziel UKK Notaufnahme',
          callerInstructions: [
            'Verletzte Extremität ruhigstellen, Patient warm halten und beruhigen.',
            'Zufahrt und Hausnummer gut sichtbar machen.',
          ],
        },
      },
    ],
  },

  // --- RD: MANV ---
  rd_manv_q1: {
    id: 'rd_manv_q1',
    question: 'Wie viele Verletzte / Betroffene werden geschätzt gemeldet?',
    options: [
      {
        id: 'manv_1',
        label: '5 bis 10 Verletzte (MANV 1)',
        answerSummary: 'MANV 1 · ca. 5–10 Verletzte',
        proposal: {
          keyword: 'MANV 1 · Massenanfall von Verletzten (5–10 Pat.)',
          priority: 'sosi',
          urgencyLabel: 'Großlage RD · Sondersignal',
          summary: 'Sofortige Führungsorganisation RD (LNA + OrgL RD) & mSTaRT-Sichtung einleiten.',
          rdUnits: ['1× LNA', '1× OrgL RD', '4× RTW', '2× NEF'],
          fwUnits: ['1× ELW 1', '1× HLF (Absicherung & Patientenablage)'],
          radioNote: 'MANV-Führungskanal · Lagekarte RD öffnen & mSTaRT-Sichtung starten',
          callerInstructions: [
            'Eigenschutz wahren, Unfallstelle absichern, keine unkontrollierten Transporte.',
            'Lebensbedrohliche Blutungen abdrücken, Bewusstlose in stabile Seitenlage bringen.',
            'Einweiser an der Zufahrt für LNA/OrgL RD positionieren.',
          ],
        },
      },
      {
        id: 'manv_2',
        label: 'Über 10 Verletzte / Großschadenslage (MANV 2+)',
        answerSummary: 'MANV 2+ · mehr als 10 Verletzte',
        proposal: {
          keyword: 'MANV 2 · Großschadenslage (> 10 Verletzte)',
          priority: 'sosi',
          urgencyLabel: 'Katastrophen-/Großalarm · Sondersignal',
          summary: 'Aufbau Behandlungsplatz (BHP), Bereitstellungsraum & Klinik-Alarmplan UKK auslösen!',
          rdUnits: ['1× LNA', '1× OrgL RD', 'Alle verfügbaren RTW (mind. 4–6×)', '2× NEF', '1× ITW', '1× KTW'],
          fwUnits: ['1× ELW 2 (B-/A-Dienst)', '1× ELW 1', '2× HLF', '1× TLF 3000'],
          radioNote: 'Sonder-Funkkonzept Großlage · UKK MANV-Klinikvoralarm auslösen!',
          callerInstructions: [
            'Gefahrenbereich sofort räumen, Sammelpunkt für Leichtverletzte benennen.',
            'Zufahrtswege zwingend für Großaufgebot RD & Feuerwehr freihalten.',
          ],
        },
      },
    ],
  },

  // --- RD: Kindernotfall / Intox / KTW ---
  rd_special_q1: {
    id: 'rd_special_q1',
    question: 'Um welche besondere medizinische Lage handelt es sich?',
    options: [
      {
        id: 'sp_child',
        label: 'Kindernotfall / Säugling / Geburtsnotfall',
        answerSummary: 'Akuter pädiatrischer Notfall oder einsetzende Geburt',
        proposal: {
          keyword: 'RD 2 · Kindernotfall / Geburt',
          priority: 'sosi',
          urgencyLabel: 'Notarzt-Indikation · Sondersignal',
          summary: 'Hohe Dringlichkeit bei pädiatrischen Notfällen oder außerklinischer Geburt.',
          rdUnits: ['1× RTW', '1× NEF'],
          fwUnits: [],
          radioNote: 'RD-Kanal · Pädiatrie / Kreißsaal frühzeitig voranmelden',
          callerInstructions: [
            'Ruhe bewahren, Kind nicht schütteln, Atmung und Hautfarbe durchgehend beobachten.',
            'Bei Geburt: saubere Handtücher bereitlegen, Kind nach Geburt sofort warm abtrocknen.',
          ],
        },
      },
      {
        id: 'sp_intox',
        label: 'Vergiftung / Überdosis / Psychiatrische Krise',
        answerSummary: 'Intoxikation oder akute psychische Ausnahmesituation',
        proposal: {
          keyword: 'RD 2 · Intoxikation / Psychiatrischer Notfall',
          priority: 'sosi',
          urgencyLabel: 'Dringend · Sondersignal',
          summary: 'Gefahr von Atemdepression oder Eigen-/Fremdgefährdung.',
          rdUnits: ['1× RTW', '1× NEF (bei Bewusstseins- oder Atemstörung)'],
          fwUnits: [],
          radioNote: 'RD-Kanal · Bei Eigen-/Fremdgefährdung zwingend Polizei mitalarmieren',
          callerInstructions: [
            'Verpackungen, Flaschen oder Medikamentenreste für das Rettungsteam sicherstellen.',
            'Kein Erbrechen auslösen! Bei Bewusstseinseintrübung stabile Seitenlage.',
          ],
        },
      },
      {
        id: 'sp_itw_ktw',
        label: 'Intensivverlegung (ITW) oder qualifizierter Krankentransport (KTW)',
        answerSummary: 'Sekundärtransport / Verlegung',
        proposal: {
          keyword: 'ITW / KTW · Sekundärtransport & Verlegung',
          priority: 'standard',
          urgencyLabel: 'Planbar / Dringlich · Ohne SoSi (je nach Indikation)',
          summary: 'Arztbegleiteter Intensivtransport (ITW) oder qualifizierter KTW-Transport.',
          rdUnits: ['1× ITW (bei beatmeten/katecholaminpflichtigen Pat.) ODER 1× KTW'],
          fwUnits: [],
          radioNote: 'Aufnehmende Station & Bettenkapazität vorab bestätigen',
          callerInstructions: [
            'Arztbrief, Überwachungsprotokoll, Perfusoren & Sauerstoffbedarf für Übernahme bereithalten.',
          ],
        },
      },
    ],
  },

  // --- FW (UKK Disponent): Brand / Feuer / BMA ---
  fw_brand_q1: {
    id: 'fw_brand_q1',
    question: 'Was brennt und sind Menschenleben in Gefahr?',
    hint: 'Als UKK-Disponent Feuerwehr- & Rettungsdienstkräfte kombiniert vorschlagen.',
    options: [
      {
        id: 'fw_b_menschen',
        label: 'Wohnungs- / Gebäudebrand mit Menschenleben in Gefahr',
        description: 'Personen im Gebäude, Flammen/Rauch aus Fenster',
        answerSummary: 'Gebäudebrand mit Menschenleben in Gefahr',
        proposal: {
          keyword: 'Feuer 2 Y · Wohnungs-/Gebäudebrand (Menschenleben in Gefahr)',
          priority: 'sosi',
          urgencyLabel: 'Sofortalarm FW + RD · Sondersignal',
          summary: 'Voller Löschzug der Berufsfeuerwehr Köln plus Rettungsdienst zur Menschenrettung.',
          rdUnits: ['1× RTW', '1× NEF', 'Bei > 3 Betroffenen: + 1× LNA & OrgL RD'],
          fwUnits: ['1× ELW 1 (C-Dienst)', '2× HLF', '1× DLK 23/12', '1× TLF 3000 (bei Vollbrand)'],
          radioNote: 'Feuerwehr-Einsatzkanal + RD Bereitstellung · ASÜ nach FwDV 7',
          callerInstructions: [
            'Gebäude sofort verlassen, Türen hinter sich schließen (nicht abschließen)!',
            'Keinen Aufzug benutzen, bei verrauchtem Flur in der Wohnung bleiben & am Fenster bemerkbar machen.',
          ],
        },
      },
      {
        id: 'fw_b_klein',
        label: 'Kleinbrand im Freien / PKW-Brand / BMA ohne Rauchsicht',
        answerSummary: 'Kleinbrand / PKW / BMA-Auslösung',
        proposal: {
          keyword: 'Feuer 1 / BMA · Kleinbrand oder Brandmeldeanlage',
          priority: 'sosi',
          urgencyLabel: 'Standard-Brandeinsatz · Sondersignal',
          summary: 'Erster Abmarsch Feuerwehr; RTW nur bei gemeldeten Verletzten/Rauchgas.',
          rdUnits: ['Kein RD erforderlich (RTW nur bei Verletzten / Rauchgasexposition)'],
          fwUnits: ['1× HLF (bei BMA zusätzlich 1× DLK 23/12 + 1× ELW 1)'],
          radioNote: 'Feuerwehr-Einsatzkanal',
          callerInstructions: [
            'Sicherheitsabstand halten, nicht selbst in dichten Rauch gehen.',
            'Zufahrt für Löschfahrzeuge freihalten und Einsatzkräfte einweisen.',
          ],
        },
      },
    ],
  },

  // --- FW (UKK Disponent): VU & TH ---
  fw_vu_q1: {
    id: 'fw_vu_q1',
    question: 'Welche Technische Hilfeleistung liegt vor?',
    options: [
      {
        id: 'fw_vu_klemm',
        label: 'Verkehrsunfall mit eingeklemmter Person',
        description: 'Schwerer VU, Person im Fahrzeug eingeschlossen',
        answerSummary: 'VU mit eingeklemmter Person',
        proposal: {
          keyword: 'TH 2 Y · Verkehrsunfall, Person eingeklemmt',
          priority: 'sosi',
          urgencyLabel: 'Sofortalarm FW + RD · Sondersignal',
          summary: 'Technische Rettung durch Feuerwehr in enger Abstimmung mit Notarzt & RTW.',
          rdUnits: ['2× RTW (je nach Anzahl Insassen)', '1× NEF'],
          fwUnits: ['1× ELW 1', '2× HLF (hydr. Rettungssatz & Brandschutz)'],
          radioNote: 'Gemeinsamer Einsatzabschnitt FW + RD · UKK Schockraum voranmelden',
          callerInstructions: [
            'Warnweste anziehen, Unfallstelle absichern, Motor abstellen.',
            'Eingeklemmte Person ansprechen & beruhigen — nur bei unmittelbarer Brandgefahr retten!',
          ],
        },
      },
      {
        id: 'fw_th_dlk',
        label: 'Patientenrettung über Drehleiter / Tragehilfe für RD',
        answerSummary: 'Tragehilfe / Drehleiterrettung für RTW',
        proposal: {
          keyword: 'TH 1 · Tragehilfe / Drehleiterrettung für RD',
          priority: 'standard',
          urgencyLabel: 'Unterstützung RD · Je nach Patientenzustand mit/ohne SoSi',
          summary: 'Schonender Patiententransport aus Obergeschossen per DLK 23/12 oder Tragetuch.',
          rdUnits: ['1× RTW (bereits vor Ort oder zeitgleich)'],
          fwUnits: ['1× HLF', '1× DLK 23/12 (bei Rettung über Fenster/Balkon)'],
          radioNote: 'Aufstellfläche für Drehleiter freihalten',
          callerInstructions: [
            'Parkende Fahrzeuge vor dem Haus nach Möglichkeit entfernen, damit die Drehleiter aufstellen kann.',
          ],
        },
      },
    ],
  },

  // --- FW (UKK Disponent): ABC / CO / Wasser ---
  fw_abc_q1: {
    id: 'fw_abc_q1',
    question: 'Welche Sonder- oder Gefahrstofflage wurde gemeldet?',
    options: [
      {
        id: 'fw_co',
        label: 'CO-Melder ausgelöst / Gasgeruch mit betroffenen Personen',
        answerSummary: 'CO-Alarm / Gasgeruch mit Personen im Objekt',
        proposal: {
          keyword: 'ABC 1 / CO-Alarm · Gas- oder Kohlenmonoxidgefahr',
          priority: 'sosi',
          urgencyLabel: 'Lebensgefahr · Sondersignal FW + RD',
          summary: 'Erkundung nur unter PA durch Feuerwehr — Patientenrettung & CO-Hb-Prüfung durch RD.',
          rdUnits: ['1× RTW', '1× NEF (bei Symptomen / Bewusstseinsstörung)'],
          fwUnits: ['1× ELW 1', '1× HLF (Messgeräte & PA)'],
          radioNote: 'Gefahrenbereich für RD-Kräfte ohne PA strikt gesperrt!',
          callerInstructions: [
            'Gebäude SOFORT verlassen! Keine Lichtschalter, Klingeln oder offenes Feuer betätigen!',
            'Im Freien auf Feuerwehr und Rettungsdienst warten.',
          ],
        },
      },
      {
        id: 'fw_water',
        label: 'Person im Wasser / Rhein / Höhenrettung',
        answerSummary: 'Akute Wasser- oder Höhennotlage',
        proposal: {
          keyword: 'TH Wasser / Höhe · Menschenrettung',
          priority: 'sosi',
          urgencyLabel: 'Höchste Dringlichkeit · Sondersignal FW + RD',
          summary: 'Sofortige Wasser-/Höhenrettung durch Feuerwehr + notärztliche Hypothermie-Versorgung.',
          rdUnits: ['1× RTW', '1× NEF'],
          fwUnits: ['1× ELW 1', '2× HLF', '1× DLK 23/12 (bei Höhenlage)'],
          radioNote: 'Standort/Stromkilometer exakt durchgeben · UKK Schockraum vorwarnen',
          callerInstructions: [
            'Sichtkontakt zur Person halten, Schwimmhilfe zuwerfen — NICHT selbst ins kalte/strömende Wasser springen!',
          ],
        },
      },
    ],
  },
};

export const UkkNotrufabfrageView: React.FC = () => {
  const [location, setLocation] = useState('');
  const [callerName, setCallerName] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<UkkCategory | null>(null);
  const [currentStepId, setCurrentStepId] = useState<string | null>(null);
  const [history, setHistory] = useState<
    Array<{ stepId: string; question: string; label: string; summary: string }>
  >([]);
  const [proposal, setProposal] = useState<UkkAlarmProposal | null>(null);
  const [copied, setCopied] = useState(false);

  const currentStep = currentStepId ? UKK_STEPS[currentStepId] : null;

  const rdCategories = useMemo(() => UKK_CATEGORIES.filter((c) => c.domain === 'rd'), []);
  const fwCategories = useMemo(() => UKK_CATEGORIES.filter((c) => c.domain === 'fw'), []);

  const handleSelectCategory = (cat: UkkCategory) => {
    setSelectedCategory(cat);
    setCurrentStepId(cat.firstStepId);
    setHistory([]);
    setProposal(null);
    setCopied(false);
  };

  const handleSelectOption = (opt: UkkQuestionOption) => {
    if (!currentStepId) return;
    const step = UKK_STEPS[currentStepId];
    setHistory((prev) => [
      ...prev,
      {
        stepId: currentStepId,
        question: step?.question || '',
        label: opt.label,
        summary: opt.answerSummary,
      },
    ]);
    if (opt.proposal) {
      setProposal(opt.proposal);
      setCurrentStepId(null);
    } else if (opt.nextStepId && UKK_STEPS[opt.nextStepId]) {
      setCurrentStepId(opt.nextStepId);
    }
  };

  const handleBack = () => {
    setCopied(false);
    if (proposal) {
      const last = history[history.length - 1];
      setProposal(null);
      if (last) {
        setHistory((h) => h.slice(0, -1));
        setCurrentStepId(last.stepId);
      } else {
        setSelectedCategory(null);
        setCurrentStepId(null);
      }
      return;
    }
    if (history.length > 0) {
      const last = history[history.length - 1];
      setHistory((h) => h.slice(0, -1));
      setCurrentStepId(last.stepId);
      return;
    }
    setSelectedCategory(null);
    setCurrentStepId(null);
  };

  const handleReset = () => {
    setSelectedCategory(null);
    setCurrentStepId(null);
    setHistory([]);
    setProposal(null);
    setCopied(false);
  };

  const copySummaryText = useMemo(() => {
    if (!proposal) return '';
    const lines = [
      `ALARMVORSCHLAG UKK-DISPOSITION`,
      `Stichwort: ${proposal.keyword}`,
      `Priorität: ${proposal.urgencyLabel}`,
      location.trim() ? `Einsatzort: ${location.trim()}` : null,
      callerName.trim() ? `Meldender: ${callerName.trim()}` : null,
      `Rettungsdienst: ${proposal.rdUnits.length > 0 ? proposal.rdUnits.join(', ') : 'Kein RD erforderlich'}`,
      `Feuerwehr: ${proposal.fwUnits.length > 0 ? proposal.fwUnits.join(', ') : 'Keine Feuerwehr erforderlich'}`,
      history.length > 0 ? `Abfrage: ${history.map((h) => h.summary).join(' | ')}` : null,
    ].filter(Boolean);
    return lines.join('\n');
  }, [proposal, location, callerName, history]);

  const handleCopyProposal = async () => {
    if (!copySummaryText) return;
    try {
      await navigator.clipboard.writeText(copySummaryText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // fallback ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-rose-300 dark:border-rose-900/50 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono text-rose-600 dark:text-rose-400 uppercase tracking-wider">
            <PhoneCall className="w-4 h-4" />
            <span>Unfallklinikum Köln · Disponenten-Abfrage (112)</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Notrufabfrage Rettungsdienst & UKK-Disposition
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
            Strukturierte Notrufabfrage mit sofortigen <strong>Alarmvorschlägen für Rettungsdienst und Feuerwehr</strong> (da das UKK Disponenten stellt). Aktuell bewusst ohne direkte Leitstellen-Anbindung.
          </p>
        </div>

        {(selectedCategory || proposal) && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Neue Abfrage</span>
          </button>
        )}
      </div>

      {/* W-Fragen Kopf: Einsatzort & Melder */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Wo ist der Notfall? (Einsatzort / Adresse)
          </label>
          <input
            type="text"
            list="ukk-cologne-locations"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="z. B. Uniklinik Köln, Schildergasse 42, A3 AK Köln-Ost..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
          <datalist id="ukk-cologne-locations">
            {COLOGNE_LOCATION_PRESETS.map((loc) => (
              <option key={loc.name} value={`${loc.name} (${loc.district})`} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Wer ruft an? / Rückrufnummer (optional)
          </label>
          <input
            type="text"
            value={callerName}
            onChange={(e) => setCallerName(e.target.value)}
            placeholder="z. B. Ersthelfer vor Ort / Angehörige"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>
      </section>

      {/* Schritt 1: Kategorie-Auswahl */}
      {!selectedCategory && (
        <div className="space-y-5">
          {/* Rettungsdienst-Kategorien */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-rose-600 dark:text-rose-400">
              <HeartPulse className="w-4 h-4" />
              <span>Rettungsdienst & Medizinische Notfälle</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {rdCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  className="text-left rounded-xl border border-rose-300 dark:border-rose-800/50 bg-white dark:bg-slate-900 hover:border-rose-500 p-4 transition-colors space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <Stethoscope className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>{cat.title}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{cat.subtitle}</p>
                </button>
              ))}
            </div>
          </section>

          {/* Feuerwehr-Kategorien für UKK-Disponenten */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
              <Flame className="w-4 h-4" />
              <span>Feuerwehr- & Kombilagen (für UKK-Disponenten)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {fwCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat)}
                  className="text-left rounded-xl border border-amber-300 dark:border-amber-700/50 bg-white dark:bg-slate-900 hover:border-amber-500 p-4 transition-colors space-y-1.5"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    {cat.id === 'fw_brand' ? (
                      <Flame className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                    ) : cat.id === 'fw_vu_th' ? (
                      <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-yellow-600 dark:text-yellow-400 shrink-0" />
                    )}
                    <span>{cat.title}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{cat.subtitle}</p>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Schritt 2: Fragen-Dialog */}
      {selectedCategory && currentStep && !proposal && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-mono text-rose-600 dark:text-rose-400">{selectedCategory.title}</div>
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-300"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Zurück</span>
            </button>
          </div>

          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              {currentStep.question}
            </h2>
            {currentStep.hint && (
              <p className="text-xs text-amber-800 dark:text-amber-300/90">{currentStep.hint}</p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {currentStep.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectOption(opt)}
                className="text-left rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-rose-500 hover:bg-slate-100 dark:hover:bg-slate-900 p-4 transition-colors space-y-1"
              >
                <div className="text-sm font-semibold text-slate-900 dark:text-white">{opt.label}</div>
                {opt.description && (
                  <div className="text-xs text-slate-600 dark:text-slate-400">{opt.description}</div>
                )}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Schritt 3: Alarmvorschlag (RD + Feuerwehr, OHNE Leitstellen-Anbindung) */}
      {proposal && (
        <section className="rounded-xl border border-rose-600/60 bg-white dark:bg-slate-900 p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-rose-600 dark:text-rose-400">
                <Siren className="w-4 h-4" />
                <span>Alarmvorschlag (AAO-Empfehlung · ohne Leitstellen-Übergabe)</span>
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {proposal.keyword}
              </h2>
              <p className="text-xs text-slate-700 dark:text-slate-300">{proposal.summary}</p>
            </div>
            <span
              className={`px-3 py-1 rounded-lg border text-xs font-semibold shrink-0 ${
                proposal.priority === 'sosi'
                  ? 'border-red-500/70 bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200'
                  : 'border-sky-500/60 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200'
              }`}
            >
              {proposal.urgencyLabel}
            </span>
          </div>

          {/* Getrennte Alarmvorschläge: Rettungsdienst & Feuerwehr */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-rose-300 dark:border-rose-800/60 bg-slate-50/80 dark:bg-slate-950/80 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-800 dark:text-rose-300 uppercase tracking-wider">
                <HeartPulse className="w-4 h-4" />
                <span>Alarmvorschlag Rettungsdienst</span>
              </div>
              {proposal.rdUnits.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-400">Kein Rettungsdienst erforderlich.</p>
              ) : (
                <ul className="space-y-1.5">
                  {proposal.rdUnits.map((u, idx) => (
                    <li
                      key={idx}
                      className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white"
                    >
                      <Truck className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>{u}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-amber-300 dark:border-amber-800/60 bg-slate-50/80 dark:bg-slate-950/80 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                <Flame className="w-4 h-4" />
                <span>Alarmvorschlag Feuerwehr</span>
              </div>
              {proposal.fwUnits.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Keine Feuerwehr erforderlich (bei Bedarf Tragehilfe / Türöffnung nachalarmieren).
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {proposal.fwUnits.map((u, idx) => (
                    <li
                      key={idx}
                      className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white"
                    >
                      <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>{u}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Hinweise an Anrufer + Disponenten-Notiz */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
              <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                Soforthinweise an den Anrufer (Disponenten-Leitfaden)
              </div>
              <ul className="space-y-1.5 text-xs text-slate-800 dark:text-slate-200">
                {proposal.callerInstructions.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2 leading-snug">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Disponenten-Zusammenfassung & Funkhinweis
              </div>
              <p className="text-xs text-amber-800 dark:text-amber-300">{proposal.radioNote}</p>
              <pre className="text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
                {copySummaryText}
              </pre>
            </div>
          </div>

          {/* Aktionen (OHNE Leitstellen-Button!) */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Antwort ändern</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Neue Abfrage</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyProposal()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Alarmvorschlag kopiert!' : 'Alarmvorschlag kopieren'}</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
};
