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
    accent: 'amber',
    title: 'BF & UKK Personaltrennung:',
    description:
      'Pflichtauswahl der Organisation bei Registrierung & Personal-Anlage – BF behält G26.3/PA, UKK nutzt RD-Ausbildungen',
  },
  {
    id: 'ukk-portal-notruf-feedback',
    accent: 'emerald',
    title: 'UKK-Portal, Notrufabfrage & Feedback:',
    description:
      'RD-Fahrzeugeinteilung (LNA bis KTW), Todesfeststellung, Dokumente, Disponenten-Alarmvorschläge & Feedback-Button',
  },
];
