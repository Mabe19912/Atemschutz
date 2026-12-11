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
    id: 'admin-spieler-abmelden',
    accent: 'amber',
    title: 'Admin-Abmeldung für Spieler:',
    description:
      'Jeder Admin kann vergessene Spieler direkt abmelden & ausstempeln (inkl. Fahrzeug-Abmeldung) – auf Startseiten, Dienstzeiten, Personal & Verwaltung',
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
    accent: 'sky',
    title: 'Admin-Vollbearbeitung & Zuweisung:',
    description:
      'Admins können bestehendes Personal vollständig bearbeiten, löschen und mit 1 Klick zwischen BF Köln & UKK Köln zuweisen',
  },
  {
    id: 'bf-ukk-personal-trennung',
    accent: 'emerald',
    title: 'BF & UKK Personaltrennung:',
    description:
      'Pflichtauswahl der Organisation bei Registrierung & Personal-Anlage – BF behält G26.3/PA, UKK nutzt RD-Ausbildungen',
  },
];
