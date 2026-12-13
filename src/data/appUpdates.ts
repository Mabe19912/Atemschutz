export interface AppUpdateEntry {
  id: string;
  accent: 'amber' | 'rose' | 'sky' | 'emerald';
  title: string;
  description: string;
  wide?: boolean;
}

export const APP_UPDATES_META = {
  version: 'Update 13.12.2026',
  label: 'BF Köln & Unfallklinikum Köln',
};

/**
 * Zentrale Update-Liste für die Update-Leiste auf der Anmeldeseite.
 * Wird bei jedem App-Update automatisch mitgepflegt und oben angezeigt.
 */
export const APP_UPDATE_ITEMS: AppUpdateEntry[] = [
  {
    id: 'urkundengenerator-feuerwehrschule',
    accent: 'emerald',
    title: 'Urkundengenerator (Feuerwehrschule):',
    description:
      'Neue Seite in der Taskleiste mit offizieller Blanko-Vorlage der BF Domstadt Köln, Eingabe für Name, Lehrgangsname & Datum sowie direktem PDF- und PNG-Download',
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
