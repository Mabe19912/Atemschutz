export interface AppUpdateEntry {
  id: string;
  accent: 'amber' | 'rose' | 'sky' | 'emerald';
  title: string;
  description: string;
  wide?: boolean;
}

export const APP_UPDATES_META = {
  version: 'Update 11.12.2026',
  label: 'BF Köln & Unfallklinikum Köln',
};

/**
 * Zentrale Update-Liste für die Update-Leiste auf der Anmeldeseite.
 * Wird bei jedem App-Update automatisch mitgepflegt und oben angezeigt.
 */
export const APP_UPDATE_ITEMS: AppUpdateEntry[] = [
  {
    id: 'discord-button-start-login',
    accent: 'sky',
    title: 'Discord-Button integriert:',
    description:
      'Direkter Zugang zum Discord-Server jetzt auf der Anmeldeseite sowie auf den Startseiten von BF Köln & UKK Köln',
  },
  {
    id: 'admin-dienstzeit-beenden',
    accent: 'amber',
    title: 'Dienstzeit beenden & Admin-Abmeldung:',
    description:
      'Jeder Admin kann vergessene Schichten direkt unter Benutzerverwaltung, auf den Startseiten (BF & UKK) sowie in Dienstzeiten beenden',
  },
  {
    id: 'ukk-rd-ausbildungen',
    accent: 'rose',
    title: 'UKK Rettungsdienst-Ausbildungen:',
    description:
      'Eigene RD-Qualifikationen (RH, RS, NotSan, NA, LNA, OrgL, ITW, PHTLS, ACLS, MANV u. v. m.) & Jahresfortbildung im UKK-Personal',
  },
  {
    id: 'admin-vollverwaltung-bf-ukk',
    accent: 'emerald',
    title: 'BF & UKK Personaltrennung & Zuweisung:',
    description:
      'Pflichtauswahl BF/UKK bei Registrierung & Personal-Anlage sowie 1-Klick-Zuweisung und Vollbearbeitung durch Admins',
  },
];
