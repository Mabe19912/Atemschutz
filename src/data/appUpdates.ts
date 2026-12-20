export interface AppUpdateEntry {
  id: string;
  accent: 'amber' | 'rose' | 'sky' | 'emerald';
  title: string;
  description: string;
  wide?: boolean;
}

export const APP_UPDATES_META = {
  version: 'Update 20.12.2026',
  label: 'BF Köln & Unfallklinikum Köln',
};

/**
 * Zentrale Update-Liste für die Update-Leiste auf der Anmeldeseite.
 * Wird bei jedem App-Update automatisch mitgepflegt und oben angezeigt.
 */
export const APP_UPDATE_ITEMS: AppUpdateEntry[] = [
  {
    id: 'einstellungstests-dual-rd-temp-zugang',
    accent: 'sky',
    title: 'Einstellungstests (Dual & Rettungsdienst):',
    description:
      'Temporärer Zugang unterscheidet jetzt zwischen Dualem Mitarbeiter (Test BF) und Rettungsdienst Mitarbeiter (Test RD) – inkl. SG 1–3 Bearbeitung, Bewertung & Freischaltung.',
  },
  {
    id: 'sg123-todo-urkunden-fahrzeuge',
    accent: 'amber',
    title: 'SG 1–3 ToDo-Liste, Urkunden & Fuhrpark:',
    description:
      'Neue 3-Spalten-ToDo-Liste (SG 1, 2 & 3) auf den Startseiten, aktualisierte Urkundengeneratoren für SG 1 & SG 2 sowie neue Kölner Fahrzeug-Grafiken.',
  },
  {
    id: 'sg-bf-und-ukk-bereiche-grundgeruest',
    accent: 'rose',
    title: 'SG 1–3 BF exklusiv für die BF & neue UKK Bereiche:',
    description:
      'Sachgebiete umbenannt in SG 1 BF, SG 2 BF & SG 3 BF (ausschließlich auf der BF-Seite sichtbar); auf der UKK-Seite stehen jetzt Klinikleitung, Verwaltungsdirektion, Ärztliche Direktion, Rettungsdienst, Personalabteilung & Schulleitung als Grundgerüst bereit',
    wide: true,
  },
  {
    id: 'bf-ukk-verwaltung-organigramm-dienstplanung',
    accent: 'amber',
    title: 'UKK Organigramm, UKK Logo & getrennte Dienstplanung (BF vs. UKK):',
    description:
      'Eigenes UKK Organigramm (Klinikleitung bis Schulleitung), identische Startseiten („BF Verwaltung“ & „UKK Verwaltung“ mit offiziellem UKK-Logo) sowie strikt getrennte Dienstplanung & Dienstzeiten für BF und UKK',
  },
  {
    id: 'benutzerhandbuch-und-ruhige-startseite',
    accent: 'amber',
    title: 'Neues Benutzerhandbuch (inkl. PDF) & aufgeräumte Oberfläche:',
    description:
      'Interaktives, durchsuchbares Benutzerhandbuch mit Rollen-Übersicht, Direktsprung & PDF-Download, 3-Schritte-Einstieg auf den Startseiten sowie Erklärleiste auf jeder Unterseite',
  },
  {
    id: 'sg1-update-ticker-live',
    accent: 'sky',
    title: 'SG 1 Update-Ticker (Inhaber, Superadmin, Admin & SG 1):',
    description:
      'Neuer geschützter Live-Ticker ganz oben im Kopfbereich, in der SG-1-Taskleiste sowie auf den Startseiten – Updates posten, anpinnen & verwalten exklusiv für berechtigte Rollen',
  },
  {
    id: 'pruefungsablage-korrektur-pdf',
    accent: 'emerald',
    title: 'Prüfungsablage · Korrektur & PDF-Download (Inhaber & Superadmin):',
    description:
      'Abgeschlossene Korrekturen können ausschließlich von Inhaber & Superadmin in der Prüfungsablage bearbeitet werden; vollständiger DIN-A4-PDF-Export mit allen Daten nach Korrektur',
  },
  {
    id: 'pruefungen-upgrade-ausbilder-mehrfachauswahl',
    accent: 'amber',
    title: 'Prüfungen für alle & „Prüfungen bearbeiten“ (SG 1):',
    description:
      'Ausbilder-Pflichtfeld, Mehrfachauswahl, frei definierbare Punkte pro Frage, Prüfer-Kontrolle bei Freitexten, 50 %-Grenze & eigener Taskleisten-Punkt „Prüfungen bearbeiten“ für SG 1',
  },
  {
    id: 'bf-sg3-und-wacheinteilung-rd',
    accent: 'rose',
    title: 'SG 3 bei BF Köln, Wacheinteilung RD & Kaffeezähler-Explosion:',
    description:
      'SG 3 & Wacheinteilung RD (Florian Köln 2 RTW 1–4, 2 NEF 1–2, 2 ITW 1) auf der BF-Seite sowie Kaffeetassen-Explosion inkl. Audio bei 50 & 100 Tassen',
  },
  {
    id: 'live-asu-und-neue-fahrzeuge',
    accent: 'emerald',
    title: 'Live-ASÜ für alle Kollegen & neue Einsatzfahrzeuge:',
    description:
      'Laufende Atemschutzeinsätze sind sofort live für alle Kollegen sichtbar; neue Kölner Einsatzfahrzeuge (HLF MAN, HLF Scania & ELW) im Kopf-Banner',
  },
  {
    id: 'kaffeetasse-explosion-50-100',
    accent: 'amber',
    title: 'Kaffeezähler-Explosion bei 50 & 100 Tassen:',
    description:
      'Bei der 50. und 100. Tasse explodiert die Kaffeetasse jetzt zuverlässig mit Druckwelle, Scherben-Effekt, Vollbild-Einblendung & Sound',
  },
  {
    id: 'pruefungen-google-forms-import',
    accent: 'sky',
    title: 'Prüfungen aus Google Forms einfügen (SG 1 & Admins):',
    description:
      'Google-Forms-Links (/edit oder /viewform) direkt im Prüfungsportal einfügen – Fragen, Titel & Auswahloptionen automatisch für die interne Auswertung übernehmen oder das Google Formular direkt im Portal einbetten',
  },
  {
    id: 'zulassungsbescheinigung-generator-sg2',
    accent: 'rose',
    title: 'Zulassungsbescheinigung (SG 2 & Admins):',
    description:
      'Neuer Generator für offizielle Zulassungsbescheinigungen (Sachgebiet 2) mit frei ankreuzbaren Qualifikationen (LNA, OrgL, NA, B3–B5, Sonstige), Textvorlagen, handschriftlichem Unterschriftsfeld & DIN-A4-PDF-/PNG-Export',
  },
  {
    id: 'verdienstabzeichen-generator-sg2',
    accent: 'amber',
    title: 'Verdienstabzeichen-Generator (Bronze, Silber & Gold):',
    description:
      'Neuer geschützter Generator für offizielle Verleihungsurkunden (Verdienstkreuz in Bronze, Silber & Gold) mit direkter Stufenauswahl, freier Eingabe für Dienstgrad, Name & Datum sowie PDF-/PNG-Export für Admins & Mitarbeiter SG 2',
  },
  {
    id: 'befoerderungsurkunden-sg2-admins',
    accent: 'emerald',
    title: 'Beförderungsurkunden (SG 2 & Admins):',
    description:
      'Neuer geschützter Generator für offizielle Beförderungsurkunden (Sachgebiet 2) mit freier Eingabe für Name, Dienstgrad & Datum, Schnellauswahl sowie PDF-/PNG-Export exklusiv für Admins & Mitarbeiter SG 2',
  },
  {
    id: 'asu-einsatz-beenden-fix',
    accent: 'amber',
    title: 'Atemschutztafel – Einsätze sauber beenden:',
    description:
      'Fehler behoben, durch den abgeschlossene Atemschutzeinsätze durch die Live-Synchronisation wieder als offen erschienen sind – Einsätze werden jetzt zuverlässig beendet und archiviert',
  },
  {
    id: 'pruefungen-sg1-dateiablage-rollen',
    accent: 'sky',
    title: 'Prüfungen, Dateiablage SG 1 & Sachgebiets-Rollen (SG 1–3):',
    description:
      'Neue Rollen Mitarbeiter SG 1, SG 2 & SG 3 in der Benutzerverwaltung, geschützte Dateiablage SG 1 (3 Ordner für PDFs & Google-Links) sowie neues Prüfungsportal inkl. BF-B4 Zugführer-Prüfung & Auswertung für Admins/SG 1',
  },
  {
    id: 'urkundengenerator-feuerwehrschule',
    accent: 'emerald',
    title: 'Urkundengenerator (SG 1 & Admins):',
    description:
      'Geschützte Feuerwehrschul-Funktion für Mitarbeiter SG 1 & Administratoren mit offizieller Blanko-Vorlage, Eingabe für Name, Lehrgangsname & Datum sowie PDF-/PNG-Download',
  },
  {
    id: 'shared-live-asu-einsaetze',
    accent: 'amber',
    title: 'Gemeinsame Live-Atemschutztafel:',
    description:
      'Alle angelegten offenen Atemschutzeinsätze (inkl. Trupps, Zeiten, Druckabfragen & Mayday) werden jetzt sofort live für alle Kollegen auf der Tafel und Startseite synchronisiert',
  },
  {
    id: 'organigramm-kacheln-kontakte',
    accent: 'rose',
    title: 'Organigramm & Ansprechpartner:',
    description:
      'Neue Kachel-Übersicht für Amtsleitung, Höheren Dienst & Sachgebiete (SG1–SG3) inkl. Suche & zentraler Kontaktpflege durch Admins',
  },
  {
    id: 'gefahrgutdatenbank-bam-dgg',
    accent: 'sky',
    title: 'Gefahrgutdatenbank (BAM DGG-Info · 2.350 UN-Stoffe):',
    description:
      'Vollständiger BAM ADR-2027-Datensatz mit 2.350 UN-Nummern, Live-Suche nach UN/Stoff/CAS/ADR-Code, Tunnelcodes, Gefahrzetteln & FwDV-500-Schutzmaßnahmen',
  },
  {
    id: 'discord-button-start-login',
    accent: 'emerald',
    title: 'Discord-Button & Dienstzeit-Steuerung:',
    description:
      'Direkter Discord-Zugang auf Anmelde- und Startseiten sowie Admin-Funktion zum Beenden vergessener Dienstzeiten',
  },
];
