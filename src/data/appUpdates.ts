export interface AppUpdateEntry {
  id: string;
  accent: 'amber' | 'rose' | 'sky' | 'emerald';
  title: string;
  description: string;
  wide?: boolean;
}

export const APP_UPDATES_META = {
  version: 'Update 12.12.2026',
  label: 'BF Köln & Unfallklinikum Köln',
};

/**
 * Zentrale Update-Liste für die Update-Leiste auf der Anmeldeseite.
 * Wird bei jedem App-Update automatisch mitgepflegt und oben angezeigt.
 */
export const APP_UPDATE_ITEMS: AppUpdateEntry[] = [
  {
    id: 'gefahrgutdatenbank-un-adr',
    accent: 'amber',
    title: 'Gefahrgutdatenbank (UN & ADR):',
    description:
      'Neue Seite in der Taskleiste & Schnellzugriff unter dem Uniklinik-Button: Suche nach UN-Nummer, Stoffname oder ADR-Code inkl. GAMS-Regel, Warntafel-Decoder & Schutzmaßnahmen',
  },
  {
    id: 'discord-button-start-login',
    accent: 'sky',
    title: 'Discord-Button integriert:',
    description:
      'Direkter Zugang zum Discord-Server jetzt auf der Anmeldeseite sowie auf den Startseiten von BF Köln & UKK Köln',
  },
  {
    id: 'admin-dienstzeit-beenden',
    accent: 'rose',
    title: 'Dienstzeit beenden & Admin-Abmeldung:',
    description:
      'Jeder Admin kann vergessene Schichten direkt unter Benutzerverwaltung, auf den Startseiten (BF & UKK) sowie in Dienstzeiten beenden',
  },
  {
    id: 'ukk-rd-ausbildungen',
    accent: 'emerald',
    title: 'UKK Rettungsdienst-Ausbildungen & Zuweisung:',
    description:
      'Eigene RD-Qualifikationen (RH, RS, NotSan, NA, LNA, OrgL, ITW, MANV u. v. m.) sowie BF/UKK-Trennung & Vollbearbeitung durch Admins',
  },
];
