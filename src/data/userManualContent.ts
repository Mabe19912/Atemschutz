import type { UserRole } from '../types/sg1AndExams';
import {
  hasExamArchiveAccess,
  hasSg1Access,
  hasSg2Access,
  isAdminOrHigher,
} from '../types/sg1AndExams';

export type ManualCategoryId =
  | 'all'
  | 'start'
  | 'einsatz'
  | 'rd_ukk'
  | 'sg1'
  | 'sg2'
  | 'admin';

export interface ManualJumpTarget {
  portal: 'bf' | 'ukk';
  tab: string;
  label: string;
}

export interface ManualFeatureEntry {
  id: string;
  title: string;
  whereToFind: string;
  whoCanUse: string;
  summary: string;
  steps: string[];
  tip?: string;
  accessCheck?: 'all' | 'sg1' | 'sg2' | 'admin' | 'owner_superadmin';
  jumpTarget?: ManualJumpTarget;
}

export interface ManualChapter {
  id: string;
  number: string;
  category: Exclude<ManualCategoryId, 'all'>;
  title: string;
  subtitle: string;
  intro: string;
  features: ManualFeatureEntry[];
}

export interface RoleMatrixRow {
  role: UserRole;
  label: string;
  summary: string;
  highlights: string[];
}

export const MANUAL_CATEGORIES: Array<{ id: ManualCategoryId; label: string }> = [
  { id: 'all', label: 'Alle Kapitel' },
  { id: 'start', label: 'Einstieg' },
  { id: 'einsatz', label: 'Einsatzdienst BF' },
  { id: 'rd_ukk', label: 'Rettungsdienst & UKK' },
  { id: 'sg1', label: 'SG 1 BF & Prüfungen' },
  { id: 'sg2', label: 'SG 2 BF & Personal' },
  { id: 'admin', label: 'Rollen & Admin' },
];

export function canRoleUseManualAccess(
  role: unknown,
  accessCheck?: ManualFeatureEntry['accessCheck'],
  sgMemberships?: readonly ('sg1' | 'sg2' | 'sg3')[] | null,
  rpName?: string | null
): boolean {
  if (!accessCheck || accessCheck === 'all') return true;
  if (accessCheck === 'sg1') return hasSg1Access(role, sgMemberships);
  if (accessCheck === 'sg2') return hasSg2Access(role, sgMemberships);
  if (accessCheck === 'admin') return isAdminOrHigher(role);
  if (accessCheck === 'owner_superadmin') return hasExamArchiveAccess(role, rpName);
  return true;
}

export const ROLE_MATRIX_ROWS: RoleMatrixRow[] = [
  {
    role: 'user',
    label: 'Mitarbeiter (Standard)',
    summary: 'Reguläre Einsatzkraft im Feuerwehr- oder Rettungsdienst.',
    highlights: [
      'Einstempeln & Ausstempeln, Fahrzeuge besetzen, Wacheinteilungen (BF & RD)',
      'Leitstelle, Notrufabfrage, Live-ASÜ-Tafel, Lagekarten FW/RD, Gefahrgutdatenbank',
      'Prüfungen ablegen & eigene Ergebnisse einsehen',
      'Personal, Organigramm, Dienstzeiten & SG-3-Dokumente nutzen',
    ],
  },
  {
    role: 'sg1',
    label: 'Mitarbeiter SG 1 BF (Feuerwehrschule)',
    summary: 'Ausbildung, Lehrgänge, Prüfungen & schulinterne Updates der Berufsfeuerwehr.',
    highlights: [
      'Alle Rechte eines Mitarbeiters',
      'SG 1 BF Update-Ticker sehen, neue Meldungen posten, anpinnen & verwalten (BF-Seite)',
      'Prüfungen & Einstellungstest bearbeiten, auswerten und temporäre Konten freischalten',
      'Dateiablage SG 1 BF (PDFs & Google-Links) sowie Lehrgangs-Urkundengenerator',
    ],
  },
  {
    role: 'sg2',
    label: 'Mitarbeiter SG 2 BF (Personal & Urkunden)',
    summary: 'Personalwesen, Beförderungen, Ehrungen & Zulassungen der Berufsfeuerwehr.',
    highlights: [
      'Alle Rechte eines Mitarbeiters',
      'Einstellungstest bearbeiten & bewerten, temporäre Konten freischalten & Dienstnummern pflegen',
      'Beförderungs- & Verleihungsurkunden (besondere Leistungen) erstellen & als PDF/PNG exportieren',
      'Verdienstabzeichen (Bronze, Silber, Gold) ausstellen',
      'Zulassungsbescheinigungen (LNA, OrgL, NA, B3–B5) mit Unterschrift erstellen',
    ],
  },
  {
    role: 'sg3',
    label: 'Mitarbeiter SG 3 BF (Rettungsdienst BF)',
    summary: 'Rettungsdienst-Fachbereich auf der Seite der Berufsfeuerwehr Köln.',
    highlights: [
      'Alle Rechte eines Mitarbeiters',
      'Einstellungstest bearbeiten & bewerten sowie temporäre Bewerber-Konten freischalten',
      'Fokus auf SG 3 BF (Notrufabfrage RD, Todesfeststellung, RD-Dokumente auf der BF-Seite)',
      'Wacheinteilung RD auf der BF-Seite',
    ],
  },
  {
    role: 'admin',
    label: 'Administrator',
    summary: 'Leitende Verwaltung über Personal, Benutzer und Sachgebiete.',
    highlights: [
      'Voller Zugriff auf SG 1 BF (inkl. Update-Ticker), SG 2 BF & SG 3 BF',
      'Benutzerverwaltung: Konten anlegen, bearbeiten, Rollen bis SG 1–3 BF vergeben',
      'Vergessene Dienstzeiten beenden, Zwang-Abmeldung, Organigramm pflegen',
      'Kein Zugriff auf die geschützte Prüfungsablage & keine Admin-Ernennung',
    ],
  },
  {
    role: 'superadmin',
    label: 'Superadmin (max. 5)',
    summary: 'Erweiterte Gesamtleitung inkl. Prüfungsablage & Admin-Ernennung.',
    highlights: [
      'Alle Administrator-Rechte',
      'Exklusiver Zugriff auf die Prüfungsablage (alle Ergebnisse einsehen)',
      'Abgeschlossene Prüfungskorrekturen nachträglich bearbeiten & als PDF exportieren',
      'Administratoren ernennen und verwalten',
    ],
  },
  {
    role: 'owner',
    label: 'Inhaber',
    summary: 'Uneingeschränkter Vollzugriff auf alle Bereiche & Einstellungen.',
    highlights: [
      'Alle Superadmin- und Sachgebiets-Rechte ohne Einschränkung',
      'Exklusive Korrektur-Bearbeitung & PDF-Export in der Prüfungsablage',
      'Feedback-Auswertung & zentrale Systemverantwortung',
    ],
  },
];

export const USER_MANUAL_CHAPTERS: ManualChapter[] = [
  {
    id: 'schnellstart',
    number: '01',
    category: 'start',
    title: 'Schnellstart & Orientierung',
    subtitle: 'So findest du dich in den ersten 2 Minuten sofort zurecht',
    intro:
      'Das Portal ist klar in drei Zonen aufgeteilt: Links findest du den Einsatzdienst, in der Mitte arbeitest du im gewählten Bereich und rechts liegen Verwaltung & Sachgebiete. Oben kannst du jederzeit zwischen Berufsfeuerwehr Köln und Unfallklinikum Köln wechseln.',
    features: [
      {
        id: 'login-einstempeln',
        title: 'Anmelden, Einstempeln & Ausstempeln',
        whereToFind: 'Startseite (oben) oder unten in der linken Seitenleiste',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Mit dem Einstempeln startest du deine aktive Dienstzeit. Alle Kollegen sehen live, wer im Dienst ist, und deine Wochenstunden werden automatisch gezählt.',
        steps: [
          'Melde dich mit deinem RP-Konto (Name + Passwort) an.',
          'Klicke auf der Startseite oder unten links auf „Jetzt Einstempeln“.',
          'Am Ende deiner Schicht klickst du auf „Ausstempeln“, damit deine Dienstzeit verbucht wird.',
        ],
        tip: 'Hast du vergessen dich auszustempeln? Ein Administrator kann deine laufende Dienstzeit sauber beenden.',
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'home', label: 'Zur Startseite' },
      },
      {
        id: 'portal-wechsel',
        title: 'Portal wechseln (BF Verwaltung ↔ UKK Verwaltung)',
        whereToFind: 'Links oben in der Seitenleiste (Button „Unfallklinikum Köln“ / „Berufsfeuerwehr Köln“)',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Du kannst mit einem Klick zwischen der Feuerwehr-Startseite (BF Verwaltung) und dem Unfallklinikum Köln (UKK Verwaltung) umschalten. Beide Startseiten sind identisch und ruhig aufgebaut.',
        steps: [
          'Klicke oben links auf „Unfallklinikum Köln“, um in die UKK Verwaltung zu wechseln.',
          'Seitenleisten, Startseiten-Themen, Organigramm und Dienstplanung passen sich automatisch auf UKK-Themen an.',
          'Mit „Berufsfeuerwehr Köln“ kehrst du jederzeit zur BF Verwaltung zurück.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'ukk', tab: 'ukk_home', label: 'UKK Verwaltung öffnen' },
      },
      {
        id: 'chat-feedback-theme',
        title: 'Live-Chat, Feedback & Hell-/Dunkelmodus',
        whereToFind: 'Unten rechts (Chat & Feedback) sowie oben rechts (Hell/Dunkel & Warnton)',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Bleibe im Mini-Chat direkt mit anderen eingeloggt Kollegen in Kontakt, melde Ideen über Feedback oder schalte das Design auf Hell/Dunkel um.',
        steps: [
          'Nutze den Hell-/Dunkel-Schalter oben rechts für deine bevorzugte Ansicht.',
          'Über das Chat-Symbol unten rechts kannst du Direktnachrichten und Gruppen-Nachrichten senden.',
          'Über den Feedback-Button meldest du Wünsche oder Fehler direkt an den Inhaber.',
        ],
        accessCheck: 'all',
      },
    ],
  },
  {
    id: 'einsatzdienst-bf',
    number: '02',
    category: 'einsatz',
    title: 'Einsatzdienst, Leitstelle & Atemschutz (ASÜ)',
    subtitle: 'Vom Notruf 112 über die FME-Alarmierung bis zur DRAGER REGIS 300 Tafel',
    intro:
      'Alle Einsatzmodule greifen nahtlos ineinander: Eine Notrufabfrage erzeugt direkt einen Alarmvorschlag für die Leitstelle, und laufende Atemschutzeinsätze werden in Echtzeit für alle Kollegen synchronisiert.',
    features: [
      {
        id: 'notrufabfrage-bf',
        title: 'Notrufabfrage (112)',
        whereToFind: 'Linke Seitenleiste → Einsatz & Leitstelle → Notrufabfrage',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Geführte Klick-Abfrage für Feuerwehr- und Rettungsdienst-Notrufe inklusive automatischem Stichwort- und Fahrzeugvorschlag.',
        steps: [
          'Wähle das passende Einsatzbild (z. B. Brand, Technische Hilfe, Medizinischer Notfall).',
          'Beantworte die strukturierten Fragen per Klick.',
          'Übernehme den generierten Alarmvorschlag mit einem Klick direkt in die Leitstelle.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'notrufabfrage', label: 'Notrufabfrage öffnen' },
      },
      {
        id: 'leitstelle-fme',
        title: 'Leitstelle & FME-Alarmierung',
        whereToFind: 'Linke Seitenleiste → Einsatz & Leitstelle → Leitstelle',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Lege Einsätze an, disponiere Einsatzfahrzeuge und alarmiere alle aufgesessenen Kräfte live per Funkmeldeempfänger (FME) mit akustischer Alarmierung.',
        steps: [
          'Gib Stichwort, Einsatzort, Funkkanal und Priorität (Sonder-/Wegerecht oder Info) ein.',
          'Markiere die ausrückenden Fahrzeuge und klicke auf „Alarmieren“.',
          'Alle besetzten Kräfte erhalten sofort das FME-Alarmfenster und können den Einsatz quittieren oder direkt in die ASÜ-Tafel übernehmen.',
        ],
        tip: 'Im Leitstellen-Bereich findest du auch eine Testalarm-Funktion für den FME.',
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'dispatch', label: 'Leitstelle öffnen' },
      },
      {
        id: 'asu-monitor',
        title: 'Atemschutzüberwachung (DRAGER REGIS 300 Tafel)',
        whereToFind: 'Linke Seitenleiste → Einsatz & Leitstelle → Überwachung',
        whoCanUse: 'Alle Kollegen (Live-Sync für alle sichtbar)',
        summary:
          'Vollständige digitale Atemschutzüberwachung für bis zu 3 parallele Trupps mit Zeit- & Druckberechnung, 10-Minuten-Abfragen, Rückzugswarnung und Mayday-Modus.',
        steps: [
          'Eröffne einen neuen Einsatz (Einsatznummer, Stichwort, Ort, Funkkanal) oder wähle einen laufenden Einsatz.',
          'Weise Trupps mit Truppführer, Truppmann, Gerätetyp (200/300 bar) und Anfangsdruck zu.',
          'Starte die Zeitüberwachung, protokolliere Druckmeldungen (1/3-Regel) und löse bei einem Notfall sofort den Mayday-Alarm aus.',
          'Am Einsatzende archivierst du den Einsatz sauber mit Abschlussbemerkung.',
        ],
        tip: 'Alle offenen Einsätze erscheinen sofort live auf der Startseite für jeden angemeldeten Kollegen.',
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'monitor', label: 'ASÜ-Tafel öffnen' },
      },
      {
        id: 'logs-archive',
        title: 'Einsatz-Logbuch, Archiv & Atemluftrechner',
        whereToFind: 'Linke Seitenleiste → Einsatz-Log / Archiv & Rechner',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Jeder Statuswechsel, jede Druckabfrage und jeder Funkspruch wird chronologisch mitgeschrieben. Abgeschlossene Einsätze bleiben druckbar im Archiv.',
        steps: [
          'Im „Einsatz-Log“ kannst du eigene Funksprüche und Lagemeldungen ergänzen.',
          'Unter „Archiv & Rechner“ findest du alle abgeschlossenen Protokolle (inkl. Druckansicht) sowie einen Atemluft- & Rückzugsrechner.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'archive', label: 'Archiv & Rechner öffnen' },
      },
    ],
  },
  {
    id: 'lagekarten-gefahrgut',
    number: '03',
    category: 'einsatz',
    title: 'Lagekarten & Gefahrgutdatenbank',
    subtitle: 'Taktische Skizzen (FW & RD) und 2.350 Gefahrgut-Stoffe (UN / ADR)',
    intro:
      'Für Großschadenslagen und Gefahrguteinsätze stehen dir zwei getrennte taktische Lagekarten (Feuerwehr & Rettungsdienst) sowie die vollständige BAM-Gefahrgutdatenbank zur Verfügung.',
    features: [
      {
        id: 'lagekarte-fw-rd',
        title: 'Taktische Lagekarten (FW & RD)',
        whereToFind: 'Linke Seitenleiste → Lagekarten & Gefahrstoffe → Lagekarte FW / RD',
        whoCanUse: 'Alle Kollegen (gemeinsam live synchronisiert)',
        summary:
          'Zeichne Einsatzabschnitte, platziere taktische Zeichen nach DV 102 (FW) bzw. mSTaRT-Sichtungskategorien SK I–IV, BHP & Patientenablage (RD).',
        steps: [
          'Wähle oben links ein taktisches Symbol, Fahrzeug oder Zeichenwerkzeug aus.',
          'Platziere und verschiebe Elemente frei auf der Lagekarte.',
          'Änderungen werden live gespeichert, sodass die gesamte Einsatzleitung dasselbe Lagebild sieht.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'lagekarte_fw', label: 'Lagekarte FW öffnen' },
      },
      {
        id: 'gefahrgutdatenbank',
        title: 'Gefahrgutdatenbank (UN · ADR · GAMS)',
        whereToFind: 'Oranger ADR/UN-Button oben links oder linke Seitenleiste → Gefahrgutdatenbank',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Schnellsuche über 2.350 UN-Nummern mit Stoffnamen, Kemler-/Gefahrnummer, Gefahrzetteln, Tunnelcodes und FwDV-500-Schutzmaßnahmen.',
        steps: [
          'Tippe eine UN-Nummer (z. B. 1203), einen Stoffnamen (z. B. Benzin) oder eine Gefahrnummer ein.',
          'Öffne den Treffer für sofortige Erstmaßnahmen nach GAMS-Regel, Absperrradien und PSA-Hinweise.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'gefahrgut', label: 'Gefahrgutdatenbank öffnen' },
      },
    ],
  },
  {
    id: 'wache-fahrzeuge',
    number: '04',
    category: 'einsatz',
    title: 'Fahrzeuge, Wacheinteilung & Dienstzeiten',
    subtitle: 'Einsatzbereitschaft, Besatzungen und Wachabteilungen auf einen Blick',
    intro:
      'Auf der Startseite setzt du Fahrzeuge mit einem Klick auf Einsatzbereit und sitzt auf. Für die vollständige Wachbesetzung gibt es eigene Wacheinteilungen für Feuerwehr und Rettungsdienst.',
    features: [
      {
        id: 'startseite-fahrzeuge',
        title: 'Fahrzeug-Reiter & Fahrzeugverwaltung',
        whereToFind: 'Direkt auf der Startseite (Mitte) oder linke Seitenleiste → Fahrzeuge',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Sieh auf einen Blick alle Fahrzeuge, schalte Status (Einsatzbereit, Im Einsatz, Außer Dienst) um und sitze mit einem Klick auf.',
        steps: [
          'Wähle auf der Startseite ein Fahrzeug aus und klicke auf „Aufsitzen“, um dich einzutragen.',
          'Unter „Fahrzeuge“ oder „Kfz anlegen“ kannst du neue Fahrzeuge anlegen und Besatzungsstärken pflegen.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'vehicles', label: 'Fahrzeuge öffnen' },
      },
      {
        id: 'wacheinteilung-bf-rd',
        title: 'Wacheinteilung (BF) & Wacheinteilung RD',
        whereToFind: 'Linke Seitenleiste → Wache & Fahrzeuge → Wacheinteilung / Wacheinteilung RD',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Strukturierte Besetzung der Wachabteilung für Löschzug/Sonderfahrzeuge (BF) sowie für den BF-Rettungsdienst (Florian Köln 2 RTW 1–4, 2 NEF 1–2, 2 ITW 1, 2 KTW 1).',
        steps: [
          'Öffne die gewünschte Wacheinteilung (BF oder RD).',
          'Klicke auf eine freie Position (z. B. Fahrzeugführer, Maschinist, NotSan, Notarzt) und trage dich oder Kollegen ein.',
          'Über die Druckfunktion kannst du die komplette Wacheinteilung ausdrucken.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'watch_roster_rd', label: 'Wacheinteilung RD öffnen' },
      },
      {
        id: 'dienstzeiten',
        title: 'BF Dienstplanung & Dienstzeiten (getrennt vom UKK)',
        whereToFind: 'Rechte Seitenleiste (BF) → Personal & Dienstbetrieb → Dienstzeiten',
        whoCanUse: 'Alle Kollegen (Admins können Schichten planen & Dienstzeiten beenden)',
        summary:
          'Getrennte Wochen-Dienstplanung (Mo–So für Wachabteilung 1–3 & Führungsdienst) und wöchentliche Dienststunden-Übersicht speziell für die Berufsfeuerwehr Köln.',
        steps: [
          'Wechsle oben zwischen „BF Dienstplanung (Mo–So)“ und „BF Dienstzeiten (Woche)“.',
          'Trage im Dienstplan Kollegen für die jeweiligen Wachabteilungen ein oder prüfe deine aktuelle Wochenzeit.',
          'Administratoren können hier vergessene Schichten direkt beenden oder Nutzer abmelden.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'duty_times', label: 'BF Dienstplanung öffnen' },
      },
    ],
  },
  {
    id: 'rd-ukk-sg3',
    number: '05',
    category: 'rd_ukk',
    title: 'Rettungsdienst · SG 3 BF & Unfallklinikum Köln (UKK)',
    subtitle: 'Medizinische Einsatzunterstützung, SG 3 BF auf der BF-Seite & eigenes UKK-Portal',
    intro:
      'Das SG 3 BF (Rettungsdienst) steht ausschließlich auf der BF-Seite in der rechten Seitenleiste bereit. Zusätzlich bietet das UKK-Portal eine eigene Startseite und eigene UKK-Bereiche (Klinikleitung bis Schulleitung).',
    features: [
      {
        id: 'sg3-rd-module',
        title: 'Notrufabfrage RD, Todesfeststellung & RD-Dokumente (SG 3 BF)',
        whereToFind: 'Rechte Seitenleiste (BF) → SG 3 BF · oder linke Leiste im UKK-Portal',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Strukturierte RD-Notrufabfrage, vollständige Einsatz-Checkliste zu den Regeln der Todesfeststellung (sichere/unsichere Todeszeichen, Arztvorbehalt, Polizei-Meldepflicht) und zentrale SOP-/Dokumentenablage.',
        steps: [
          'Öffne „Todesfeststellung“ für eine rechtssichere Schritt-für-Schritt-Prüfung im Einsatz.',
          'Unter „RD-Dokumente“ bzw. „Wichtige Dokumente“ kannst du SOPs, Medikamentenlisten und Checklisten hochladen und herunterladen.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'todesfeststellung', label: 'Todesfeststellung öffnen' },
      },
      {
        id: 'ukk-fahrzeugeinteilung',
        title: 'UKK Fahrzeugeinteilung RD',
        whereToFind: 'UKK-Portal → Linke Seitenleiste → Rettungsdienst → Fahrzeugeinteilung RD',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Pyramiden-Besetzung für LNA, OrgL RD, Notärzte, UKK NEF 1–2, ITW 1, RTW 1–4 und KTW 1 in Echtzeit.',
        steps: [
          'Wechsle oben links zum Unfallklinikum Köln.',
          'Öffne „Fahrzeugeinteilung RD“ und besetze Führungs- und Fahrzeugpositionen per Klick.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'ukk', tab: 'ukk_roster', label: 'UKK Fahrzeugeinteilung öffnen' },
      },
      {
        id: 'ukk-organigramm',
        title: 'UKK Organigramm (Klinikleitung bis Schulleitung)',
        whereToFind: 'UKK-Portal → Rechte Seitenleiste → Personal & Dienstbetrieb → UKK Organigramm (oder direkt über die UKK-Startseite)',
        whoCanUse: 'Alle Kollegen (Admins können Besetzungen & Kontakte pflegen)',
        summary:
          'Eigenständige Führungsstruktur des Unfallklinikums Köln mit Klinikleitung, Verwaltungsdirektor, Ärztlicher Direktion, Rettungsdienst, Personalabteilung und Schulleitung.',
        steps: [
          'Öffne im UKK-Portal „UKK Organigramm“ für die komplette Baumstruktur aller Führungspositionen.',
          'Nutze die Suche oder die Kontaktansicht, um direkt die richtige Ansprechperson zu finden.',
          'Administratoren können Namen, Dienstnummern und Hinweise live bearbeiten oder drucken.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'ukk', tab: 'ukk_organigramm', label: 'UKK Organigramm öffnen' },
      },
      {
        id: 'ukk-dienstplanung',
        title: 'UKK Dienstplanung & Dienstzeiten (getrennt von der BF)',
        whereToFind: 'UKK-Portal → Rechte Seitenleiste → Personal & Dienstbetrieb → Dienstzeiten',
        whoCanUse: 'Alle Kollegen (Admins können Schichten planen & Dienstzeiten beenden)',
        summary:
          'Eigene Wochen-Dienstplanung (Mo–So für Frühdienst, Spätdienst, Nachtdienst & Notarzt/LNA) und separate UKK-Dienststunden-Statistik ohne Feuerwehr-Vermischung.',
        steps: [
          'Wechsle oben zwischen „UKK Dienstplanung (Mo–So)“ und „UKK Dienstzeiten (Woche)“.',
          'Plane Schichten für Klinik- und Rettungsdienstpersonal getrennt von den BF-Wachabteilungen.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'ukk', tab: 'ukk_duty_times', label: 'UKK Dienstplanung öffnen' },
      },
      {
        id: 'ukk-bereiche-grundgeruest',
        title: 'UKK Bereiche (Klinikleitung bis Schulleitung)',
        whereToFind: 'UKK-Portal → Rechte Seitenleiste → UKK Bereiche',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Eigene UKK-Bereichsstruktur als Grundgerüst (Klinikleitung, Verwaltungsdirektion, Ärztliche Direktion, Rettungsdienst, Personalabteilung & Schulleitung) – streng getrennt von SG 1 BF – SG 3 BF.',
        steps: [
          'Wähle im UKK-Portal rechts einen der 6 Bereiche aus.',
          'Sieh direkt die zuständige Leitung aus dem UKK Organigramm sowie die vorbereiteten Modul-Bereiche.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'ukk', tab: 'ukk_dept_klinikleitung', label: 'UKK Bereiche öffnen' },
      },
    ],
  },
  {
    id: 'sg1-pruefungen',
    number: '06',
    category: 'sg1',
    title: 'SG 1 BF · Feuerwehrschule, Prüfungen & Ticker',
    subtitle: 'Ausschließlich auf der BF-Seite · Online-Prüfungen für alle · Bearbeitung & Ticker für SG 1 BF',
    intro:
      'SG 1 BF dient ausschließlich der Berufsfeuerwehr Köln. Jeder Kollege kann Online-Prüfungen ablegen; Mitarbeiter SG 1 BF und Administratoren erhalten zusätzlich den SG 1 BF Update-Ticker, den Prüfungs-Editor, die Auswertung, die Dateiablage SG 1 BF und den Urkundengenerator.',
    features: [
      {
        id: 'pruefungen-ablegen',
        title: 'Prüfungen ablegen & eigene Ergebnisse ansehen',
        whereToFind: 'Rechte Seitenleiste → Prüfungen (für alle sichtbar)',
        whoCanUse: 'Alle Kollegen',
        summary:
          'Bearbeite Theorieprüfungen (z. B. BF-B4 Zugführer) mit Countdown-Timer direkt im Portal und sieh nach der Korrektur dein Ergebnis ein.',
        steps: [
          'Wähle eine freigegebene Prüfung aus und klicke auf „Prüfung starten“.',
          'Trage unbedingt deinen Ausbilder ein (Pflichtfeld – vorher ist keine Abgabe möglich).',
          'Beantworte alle Fragen (Einzel-, Mehrfachauswahl oder Freitext) und klicke auf „Prüfung abgeben“.',
          'Im Reiter „Meine Ergebnisse“ siehst du den Korrekturstatus und dein Gesamtergebnis.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'pruefungen', label: 'Prüfungen öffnen' },
      },
      {
        id: 'pruefungen-bearbeiten-auswerten',
        title: 'Prüfungen bearbeiten & auswerten (SG 1 BF)',
        whereToFind: 'Rechte Seitenleiste (BF) → SG 1 BF → Prüfungen bearbeiten',
        whoCanUse: 'Inhaber, Superadmin, Admin & Mitarbeiter SG 1 BF',
        summary:
          'Erstelle und bearbeite Prüfungen (inkl. Mehrfachauswahl, frei definierbarer Punkte pro Frage & Google-Forms-Import) und kontrolliere eingereichte Prüfungen.',
        steps: [
          'Im Reiter „Prüfungen bearbeiten“ legst du neue Prüfungen an oder bearbeitest Fragen, richtige Antworten und Punktzahlen.',
          'Optional kannst du einen Google-Forms-Link direkt importieren.',
          'Im Reiter „Auswerten“ prüfst du abgegebene Prüfungen: Multiple-Choice wird vorbewertet, schriftliche Fragen müssen manuell geprüft werden.',
          'Ab 50 % gilt eine Prüfung als bestanden. Schließe mit „Bestanden“ oder „Nicht bestanden“ ab – das vollständige Ergebnis wandert automatisch in die geschützte Prüfungsablage.',
        ],
        accessCheck: 'sg1',
        jumpTarget: { portal: 'bf', tab: 'pruefungen_bearbeiten', label: 'Prüfungen bearbeiten' },
      },
      {
        id: 'pruefungsablage-pdf',
        title: 'Geschützte Prüfungsablage & PDF-Export',
        whereToFind: 'Rechte Seitenleiste (BF) → SG 1 BF → Prüfungsablage',
        whoCanUse: 'Ausschließlich Inhaber & Superadmin',
        summary:
          'Zentrales Archiv aller abgelegten und korrigierten Prüfungen inkl. Ausbilder, Einzelantworten, nachträglicher Korrektur-Bearbeitung und DIN-A4-PDF-Download.',
        steps: [
          'Filtere nach Prüfling, Prüfungstitel oder Ergebnis (Bestanden / Nicht bestanden).',
          'Öffne einen Eintrag für alle Details (inkl. Ausbilder, Prüfer und jeder Einzelfrage).',
          'Nur Inhaber & Superadmin können abgeschlossene Korrekturen über „Korrektur bearbeiten“ nachträglich anpassen.',
          'Klicke auf „PDF“, um das vollständige Prüfungsprotokoll als DIN-A4-PDF herunterzuladen.',
        ],
        accessCheck: 'owner_superadmin',
        jumpTarget: { portal: 'bf', tab: 'pruefungsablage', label: 'Prüfungsablage öffnen' },
      },
      {
        id: 'sg1-ticker',
        title: 'SG 1 BF Update-Ticker',
        whereToFind: 'Ganz oben im Kopfbereich auf der BF-Seite (Live-Leiste) oder rechte Seitenleiste → SG 1 BF → Update-Ticker SG 1 BF',
        whoCanUse: 'Inhaber, Superadmin, Admin & Mitarbeiter SG 1 BF',
        summary:
          'Interner Live-Ticker für Termine, Lehrgangs-Hinweise und wichtige SG 1 BF Absprachen – unsichtbar für unberechtigte Rollen und nicht auf der UKK-Seite.',
        steps: [
          'Klicke in der oberen Ticker-Leiste auf „+ Update“, um sofort eine neue Meldung zu veröffentlichen.',
          'Wähle Kategorie (Info, Wichtig, Prüfung, Ausbildung) und pinne wichtige Meldungen oben an.',
          'Über „Verwalten“ bearbeitest, pausierst oder löschst du Einträge.',
        ],
        accessCheck: 'sg1',
        jumpTarget: { portal: 'bf', tab: 'sg1_ticker', label: 'SG 1 BF Ticker öffnen' },
      },
      {
        id: 'sg1-dateiablage-urkunden',
        title: 'Dateiablage SG 1 BF & Lehrgangs-Urkundengenerator',
        whereToFind: 'Rechte Seitenleiste (BF) → SG 1 BF → Dateiablage SG 1 BF / Urkundengenerator',
        whoCanUse: 'Inhaber, Superadmin, Admin & Mitarbeiter SG 1 BF',
        summary:
          'Verwalte Lehrgangsskripte, Prüfungsbögen und Google-Drive-Links in geschützten Ordnern und erstelle offizielle Lehrgangsurkunden als PDF/PNG.',
        steps: [
          'Lade in der „Dateiablage SG 1 BF“ PDFs hoch oder lege strukturierte Google-Links in Ordnern ab.',
          'Im „Urkundengenerator“ wählst du einen Teilnehmer, trägst Lehrgang & Datum ein und exportierst die fertige Urkunde.',
        ],
        accessCheck: 'sg1',
        jumpTarget: { portal: 'bf', tab: 'sg1_ablage', label: 'Dateiablage SG 1 BF öffnen' },
      },
    ],
  },
  {
    id: 'sg2-personal',
    number: '07',
    category: 'sg2',
    title: 'SG 2 BF · Personal, Organigramm & Urkunden',
    subtitle: 'Ausschließlich auf der BF-Seite · Personalstamm (G26.3), Ansprechpartner & Urkunden-Generatoren',
    intro:
      'Hier verwaltest du den Personalstamm mit Atemschutztauglichkeit, findest alle Ansprechpartner im BF Organigramm und erstellst im SG 2 BF offizielle Dokumente und Ehrungen.',
    features: [
      {
        id: 'personal-organigramm',
        title: 'Personal & Geräte (G26.3) sowie BF Organigramm',
        whereToFind: 'Rechte Seitenleiste (BF) → Personal & Dienstbetrieb → Personal & Geräte / Organigramm',
        whoCanUse: 'Alle Kollegen (Kontakte im Organigramm pflegen Admins)',
        summary:
          'Überblick über Einsatzkräfte, G26.3-Gültigkeit, RD-Qualifikationen sowie die Kachel-Übersicht der Amtsleitung, des Höheren Dienstes und aller BF-Sachgebiete.',
        steps: [
          'Nutze „Personal & Geräte“ bzw. „Personal anlegen“, um Einsatzkräfte mit Dienstgrad, Wache und G26.3 zu pflegen.',
          'Im „Organigramm“ siehst du sofort, wer Ansprechpartner in SG 1 BF, SG 2 BF, SG 3 BF und Amtsleitung ist.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'organigramm', label: 'Organigramm öffnen' },
      },
      {
        id: 'sg2-generatoren',
        title: 'Beförderungs-, Verleihungsurkunden, Verdienstabzeichen & Zulassungen (SG 2 BF)',
        whereToFind: 'Rechte Seitenleiste (BF) → SG 2 BF',
        whoCanUse: 'Inhaber, Superadmin, Admin & Mitarbeiter SG 2 BF',
        summary:
          'Vier spezialisierte Urkunden-Generatoren für Beförderungen, Verleihungsurkunden (besondere Leistungen), Verdienstkreuze (Bronze/Silber/Gold) und Zulassungsbescheinigungen (LNA, OrgL, NA, B3–B5) inkl. Unterschriftsfeld.',
        steps: [
          'Öffne den gewünschten Generator unter SG 2 BF.',
          'Wähle einen Mitarbeiter aus der Schnellauswahl oder trage Name, Auszeichnung/Dienstgrad und Datum frei ein.',
          'Lade die fertige Urkunde mit einem Klick als DIN-A4-PDF oder PNG herunter.',
        ],
        accessCheck: 'sg2',
        jumpTarget: { portal: 'bf', tab: 'verleihungsurkunden', label: 'Verleihungsurkunden öffnen' },
      },
    ],
  },
  {
    id: 'admin-rollen',
    number: '08',
    category: 'admin',
    title: 'Administration, Rollen & Besonderheiten',
    subtitle: 'Benutzerverwaltung, Rechtekonzept, Feedback & Extras',
    intro:
      'Die Rechte im Portal sind klar nach Aufgaben getrennt – so sieht jeder nur das, was er wirklich braucht, und sensible Bereiche (wie die Prüfungsablage) bleiben geschützt.',
    features: [
      {
        id: 'benutzerverwaltung',
        title: 'Benutzerverwaltung & Benutzer anlegen',
        whereToFind: 'Rechte Seitenleiste → Administration & Feedback → Benutzerverwaltung',
        whoCanUse: 'Inhaber, Superadmin & Administrator',
        summary:
          'Erstelle RP-Konten, vergib Rollen (Mitarbeiter, SG 1–3 BF, Admin, Superadmin), setze Passwörter zurück und beende vergessene Dienstzeiten.',
        steps: [
          'Lege neue Kollegen über „Benutzer anlegen“ direkt mit Name, Dienstgrad, Organisation (BF/UKK) und Rolle an.',
          'Ändere Rollen oder beende aktive Schichten zentral in der „Benutzerverwaltung“.',
          'Hinweis: Nur Inhaber & Superadmin (max. 5) können Administratoren ernennen.',
        ],
        accessCheck: 'admin',
        jumpTarget: { portal: 'bf', tab: 'admin', label: 'Benutzerverwaltung öffnen' },
      },
      {
        id: 'feedback-kaffee',
        title: 'Feedback-Auswertung & Kaffeezähler (Easter Egg)',
        whereToFind: 'Rechte Seitenleiste unten (Kaffeezähler) & Administration → Feedback-Auswertung',
        whoCanUse: 'Kaffeezähler für alle · Feedback-Auswertung für Inhaber',
        summary:
          'Zähle deine Kaffeetassen während der Schicht – und sammle Rückmeldungen der Kollegen zentral in der geschützten Feedback-Auswertung.',
        steps: [
          'Klicke unten rechts auf die Porzellantasse für +1 Kaffee (das Dach-Blaulicht blitzt kurz auf).',
          'Kleines Extra: Bei exakt 50 und 100 Tassen explodiert die Kaffeetasse mit Effekt & Sound.',
          'Über das Pfeil-Symbol neben dem Zähler setzt du deinen persönlichen Zähler jederzeit auf 0 zurück.',
        ],
        accessCheck: 'all',
        jumpTarget: { portal: 'bf', tab: 'feedback_inbox', label: 'Feedback-Auswertung öffnen' },
      },
    ],
  },
];

export interface TabContextHelp {
  summary: string;
  manualChapterId: string;
}

export const TAB_CONTEXT_HELP: Record<string, TabContextHelp> = {
  dispatch: {
    summary: 'Einsätze anlegen, Fahrzeuge disponieren und aufgesessene Kräfte live per FME alarmieren.',
    manualChapterId: 'einsatzdienst-bf',
  },
  notrufabfrage: {
    summary: 'Strukturierte 112-Notrufabfrage mit Klick-Fragen und direkter Übergabe an die Leitstelle.',
    manualChapterId: 'einsatzdienst-bf',
  },
  monitor: {
    summary: 'Digitale DRAGER REGIS 300 Atemschutzüberwachung – live synchronisiert für alle Kollegen.',
    manualChapterId: 'einsatzdienst-bf',
  },
  logs: {
    summary: 'Chronologisches Einsatz- und Funkprotokoll zum laufenden Einsatz inkl. Export.',
    manualChapterId: 'einsatzdienst-bf',
  },
  lagekarte_fw: {
    summary: 'Gemeinsame taktische Lagekarte Feuerwehr mit DV-102-Zeichen und Zeichenwerkzeugen.',
    manualChapterId: 'lagekarten-gefahrgut',
  },
  lagekarte_rd: {
    summary: 'Taktische Lagekarte Rettungsdienst (LNA/OrgL) mit mSTaRT-Sichtung, BHP & Rettungsmitteln.',
    manualChapterId: 'lagekarten-gefahrgut',
  },
  gefahrgut: {
    summary: 'BAM-Gefahrgutdatenbank mit 2.350 UN-Stoffen, ADR-Codes, Gefahrzetteln & GAMS-Hinweisen.',
    manualChapterId: 'lagekarten-gefahrgut',
  },
  watch_roster: {
    summary: 'Wacheinteilung Berufsfeuerwehr: Funktionen und Fahrzeuge der Wachabteilung besetzen.',
    manualChapterId: 'wache-fahrzeuge',
  },
  watch_roster_rd: {
    summary: 'Wacheinteilung RD auf Feuerwache 2 (Florian Köln 2 RTW 1–4, 2 NEF 1–2, 2 ITW 1, 2 KTW 1).',
    manualChapterId: 'wache-fahrzeuge',
  },
  vehicles: {
    summary: 'Fahrzeugliste verwalten: Einsatzfahrzeuge anlegen, bearbeiten und Status pflegen.',
    manualChapterId: 'wache-fahrzeuge',
  },
  archive: {
    summary: 'Abgeschlossene Einsatzprotokolle ansehen/drucken sowie Atemluft- & Rückzugsrechner nutzen.',
    manualChapterId: 'einsatzdienst-bf',
  },
  pruefungen: {
    summary: 'Online-Prüfungen ablegen (Ausbilder ist Pflichtfeld) und eigene Ergebnisse einsehen.',
    manualChapterId: 'sg1-pruefungen',
  },
  pruefungen_bearbeiten: {
    summary: 'SG 1 BF Prüfungs-Editor: Fragen, Antworten (auch Mehrfachauswahl), Punkte & Google-Forms-Import.',
    manualChapterId: 'sg1-pruefungen',
  },
  einstellungstest_bearbeiten: {
    summary: 'SG 1–3 BF & Leitung: Fragen, Antworten, Punkte und Bestehensgrenze des Einstellungstests bearbeiten.',
    manualChapterId: 'sg1-pruefungen',
  },
  einstellungstest_bewerten: {
    summary: 'SG 1–3 BF & Leitung: Abgegebene Einstellungstests kontrollieren & bewerten (automatisch in der Prüfungsablage).',
    manualChapterId: 'sg1-pruefungen',
  },
  pruefungsablage: {
    summary: 'Exklusiv für Inhaber & Superadmin: Alle Prüfungsergebnisse (inkl. Einstellungstest), Korrektur-Bearbeitung & PDF-Export.',
    manualChapterId: 'sg1-pruefungen',
  },
  sg1_ablage: {
    summary: 'Geschützte Dateiablage SG 1 BF für Ausbildungs-PDFs, Prüfungsbögen und Google-Links.',
    manualChapterId: 'sg1-pruefungen',
  },
  sg1_listen: {
    summary: 'SG 1 BF Listen: Google-Drive- und Tabellen-Links importieren und Zeilen/Spalten direkt in der App bearbeiten.',
    manualChapterId: 'sg1-pruefungen',
  },
  sg1_protokoll: {
    summary: 'SG 1 BF Protokollgenerator: Brandschutztechnische Begehungsprotokolle komplett ausfüllen, unterschreiben und als PDF herunterladen.',
    manualChapterId: 'sg1-pruefungen',
  },
  sg1_ticker: {
    summary: 'Interner SG 1 BF Update-Ticker für Inhaber, Superadmin, Admin & Mitarbeiter SG 1 BF.',
    manualChapterId: 'sg1-pruefungen',
  },
  urkundengenerator: {
    summary: 'Lehrgangsurkunden der Feuerwehrschule (SG 1 BF) ausfüllen und als PDF oder PNG exportieren.',
    manualChapterId: 'sg1-pruefungen',
  },
  sg2_temp_accounts: {
    summary: 'SG 1–3 BF & Leitung: Temporäre Einstellungstest-Konten mit Dienstnummer vollwertig freischalten und Dienstnummern bearbeiten.',
    manualChapterId: 'sg2-personal',
  },
  befoerderungsurkunden: {
    summary: 'SG 2 BF Generator für offizielle Beförderungsurkunden inkl. PDF- & PNG-Download.',
    manualChapterId: 'sg2-personal',
  },
  verleihungsurkunden: {
    summary: 'SG 2 BF Generator für Verleihungsurkunden (Auszeichnung für besondere Leistungen) inkl. PDF- & PNG-Download.',
    manualChapterId: 'sg2-personal',
  },
  verdienstabzeichen: {
    summary: 'SG 2 BF Generator für Verdienstabzeichen-Urkunden (Bronze, Silber & Gold).',
    manualChapterId: 'sg2-personal',
  },
  zulassungen: {
    summary: 'SG 2 BF Zulassungsbescheinigungen (LNA, OrgL, NA, B3–B5) mit Unterschriftsfeld & PDF-Export.',
    manualChapterId: 'sg2-personal',
  },
  notrufabfrage_rd: {
    summary: 'SG 3 BF Rettungsdienst: Strukturierte medizinische Notrufabfrage mit Alarmvorschlag.',
    manualChapterId: 'rd-ukk-sg3',
  },
  todesfeststellung: {
    summary: 'Einsatz-Checkliste & rechtliche Regeln zur Todesfeststellung im Rettungsdienst.',
    manualChapterId: 'rd-ukk-sg3',
  },
  rd_dokumente: {
    summary: 'Zentrale Ablage für RD-SOPs, Medikamentenlisten, Checklisten und Übergabeschemata (SG 3 BF).',
    manualChapterId: 'rd-ukk-sg3',
  },
  au_generator: {
    summary: 'Fiktiver AU-Generator (Arbeitsunfähigkeitsbescheinigung für GTA Roleplay) ohne Krankenkassenfelder mit Live-Vorschau und PDF-Export.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ausbildungsraum_1: {
    summary: 'Live-Ausbildungsraum 1 (Lehrsaal Grundausbildung) mit Bildschirmübertragung, Audio, Handheben & Chat.',
    manualChapterId: 'sg1-pruefungen',
  },
  ausbildungsraum_2: {
    summary: 'Live-Ausbildungsraum 2 (Fach- & Führungslehrgang) mit Bildschirmübertragung, Audio & Chat.',
    manualChapterId: 'sg1-pruefungen',
  },
  ausbildungsraum_3: {
    summary: 'Live-Ausbildungsraum 3 (Rettungsdienst & Praxis) mit Bildschirmübertragung, Audio & Chat.',
    manualChapterId: 'sg1-pruefungen',
  },
  personnel: {
    summary: 'Personalstamm & G26.3-Tauglichkeit pflegen sowie registrierte Einsatzkräfte einsehen.',
    manualChapterId: 'sg2-personal',
  },
  organigramm: {
    summary: 'Übersicht über Amtsleitung, Höheren Dienst und Ansprechpartner in SG 1 BF – SG 3 BF.',
    manualChapterId: 'sg2-personal',
  },
  duty_times: {
    summary: 'BF Dienstplanung (Wachabteilungen 1–3 & Führung, Mo–So) sowie wöchentliche BF-Dienst- & Atemschutzzeiten.',
    manualChapterId: 'wache-fahrzeuge',
  },
  create_personnel: {
    summary: 'Neue Einsatzkräfte (AGT) mit Dienstgrad, Wache und G26.3-Daten anlegen.',
    manualChapterId: 'sg2-personal',
  },
  create_vehicle: {
    summary: 'Neues Einsatzfahrzeug anlegen – erscheint sofort auf der Startseite und in der ASÜ-Tafel.',
    manualChapterId: 'wache-fahrzeuge',
  },
  create_user: {
    summary: 'Neues RP-Benutzerkonto anlegen und direkt Organisation sowie Rolle zuweisen.',
    manualChapterId: 'admin-rollen',
  },
  admin: {
    summary: 'Benutzerkonten, Rollen (SG 1–3 BF, Admin, Superadmin) und aktive Schichten verwalten.',
    manualChapterId: 'admin-rollen',
  },
  admin_vehicles: {
    summary: 'Administrative Fahrzeugverwaltung: Fahrzeuggrafiken (Vorlagen & Upload), Wache, Besatzung, Status, Modell & Beladung pflegen.',
    manualChapterId: 'wache-fahrzeuge',
  },
  feedback_inbox: {
    summary: 'Eingegangenes Kollegen-Feedback gesammelt prüfen (Inhaber-Zugang).',
    manualChapterId: 'admin-rollen',
  },
  // UKK tabs
  ukk_lagekarte_rd: {
    summary: 'Taktische Lagekarte Rettungsdienst mit mSTaRT-Sichtung (SK I–IV), BHP & Rettungsmitteln.',
    manualChapterId: 'lagekarten-gefahrgut',
  },
  ukk_roster: {
    summary: 'Fahrzeugeinteilung Unfallklinikum Köln: LNA, OrgL, NEF, ITW, RTW & KTW live besetzen.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_notruf: {
    summary: 'Strukturierte Notrufabfrage für UKK-Disponenten mit automatischem Alarmvorschlag.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_todesfeststellung: {
    summary: 'Regeln der Todesfeststellung inkl. sicherer Todeszeichen und Einsatz-Checkliste.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_gefahrgut: {
    summary: 'BAM-Gefahrgutdatenbank mit 2.350 UN-Stoffen, ADR-Codes und Schutzmaßnahmen.',
    manualChapterId: 'lagekarten-gefahrgut',
  },
  ukk_dept_klinikleitung: {
    summary: 'UKK Bereich Klinikleitung (Grundgerüst) · Gesamtleitung der Unfallkliniken Köln.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_dept_verwaltungsdirektion: {
    summary: 'UKK Bereich Verwaltungsdirektion (Grundgerüst) · Kaufmännische & organisatorische Leitung.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_dept_aerztliche_direktion: {
    summary: 'UKK Bereich Ärztliche Direktion (Grundgerüst) · Medizinische Leitung & Qualitätssicherung.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_dept_rettungsdienst: {
    summary: 'UKK Bereich Rettungsdienst (Grundgerüst) · Einsatzorganisation, Notarzt & Rettungsmittel.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_dept_personalabteilung: {
    summary: 'UKK Bereich Personalabteilung (Grundgerüst) · Personalwesen, Bewerbungen & Dienstbetrieb.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_dept_schulleitung: {
    summary: 'UKK Bereich Schulleitung (Grundgerüst) · Aus- und Fortbildung, Lehrgänge & Prüfungen UKK.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_dokumente: {
    summary: 'Wichtige UKK-Dokumente, SOPs, Medikamentenlisten und MANV-Vorlagen.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_au_generator: {
    summary: 'Fiktiver AU-Generator (Arbeitsunfähigkeitsbescheinigung für GTA Roleplay) ohne Krankenkassenfelder mit Live-Vorschau und PDF-Export.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_ausbildungsraum_1: {
    summary: 'Live-Ausbildungsraum 1 (Lehrsaal Grundausbildung) mit Bildschirmübertragung, Audio, Handheben & Chat.',
    manualChapterId: 'sg1-pruefungen',
  },
  ukk_ausbildungsraum_2: {
    summary: 'Live-Ausbildungsraum 2 (Fach- & Führungslehrgang) mit Bildschirmübertragung, Audio & Chat.',
    manualChapterId: 'sg1-pruefungen',
  },
  ukk_ausbildungsraum_3: {
    summary: 'Live-Ausbildungsraum 3 (Rettungsdienst & Praxis) mit Bildschirmübertragung, Audio & Chat.',
    manualChapterId: 'sg1-pruefungen',
  },
  ukk_personnel: {
    summary: 'UKK-Personalstamm und Rettungsdienst-Qualifikationen im Überblick.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_organigramm: {
    summary: 'Eigenes UKK Organigramm: Klinikleitung, Verwaltungsdirektor, Ärztliche Direktion, Rettungsdienst, Personal & Schulleitung.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_duty_times: {
    summary: 'Getrennte UKK Dienstplanung (Früh-/Spät-/Nacht-/Notarztdienst, Mo–So) und wöchentliche UKK-Dienstzeiten.',
    manualChapterId: 'rd-ukk-sg3',
  },
  ukk_admin: {
    summary: 'Benutzerkonten, Rollen und laufende Dienstzeiten zentral verwalten.',
    manualChapterId: 'admin-rollen',
  },
  ukk_admin_vehicles: {
    summary: 'Administrative Fahrzeugverwaltung: Fahrzeuggrafiken, Wache, Besatzung, Status, Modell & Beladung zentral bearbeiten.',
    manualChapterId: 'wache-fahrzeuge',
  },
  ukk_feedback_inbox: {
    summary: 'Eingegangenes Feedback der Kollegen zentral prüfen (Inhaber-Zugang).',
    manualChapterId: 'admin-rollen',
  },
  raum_sg1: {
    summary: 'Live-Besprechungsraum SG 1 BF: Bildschirmpräsentation, Mikrofon-Ton & Raum-Chat in Echtzeit.',
    manualChapterId: 'sg1-pruefungen',
  },
  raum_sg2: {
    summary: 'Live-Besprechungsraum SG 2 BF: Bildschirmpräsentation, Mikrofon-Ton & Raum-Chat in Echtzeit.',
    manualChapterId: 'sg2-personal',
  },
  raum_sg3: {
    summary: 'Live-Besprechungsraum SG 3 BF: Bildschirmpräsentation, Mikrofon-Ton & Raum-Chat in Echtzeit.',
    manualChapterId: 'rd-ukk-sg3',
  },
  raum_fuehrung: {
    summary: 'Live-Führungsraum: Einsatz- und Wachleitung, Besprechungen mit Bildschirm & Ton.',
    manualChapterId: 'admin-rollen',
  },
  raum_direktion: {
    summary: 'Live-Direktionsraum: Amtsleitung, Koordination & Besprechungen mit Bildschirm & Ton.',
    manualChapterId: 'admin-rollen',
  },
  raum_quatschecke: {
    summary: 'Quatschecke: Offener Aufenthalts- & Pausenraum mit Live-Audio, Bildschirmfreigabe und Chat.',
    manualChapterId: 'schnellstart',
  },
  ukk_raum_quatschecke: {
    summary: 'Quatschecke: Offener Aufenthalts- & Pausenraum mit Live-Audio, Bildschirmfreigabe und Chat.',
    manualChapterId: 'schnellstart',
  },
  sg_chat: {
    summary: 'Interner Sachgebiets-Chat für SG 1 BF, SG 2 BF und SG 3 BF – getrennt nach Fachbereich in Echtzeit.',
    manualChapterId: 'sg1-pruefungen',
  },
  training_ticker: {
    summary: 'Ausbildungs-Terminticker der Anmeldeseite verwalten (Schreibrechte: Inhaber, Superadmins, Admins & Mitarbeiter SG 1–3).',
    manualChapterId: 'sg1-pruefungen',
  },
  ukk_training_ticker: {
    summary: 'Ausbildungs-Terminticker der Anmeldeseite verwalten (Schreibrechte: Inhaber, Superadmins, Admins & Mitarbeiter SG 1–3).',
    manualChapterId: 'rd-ukk-sg3',
  },
};
