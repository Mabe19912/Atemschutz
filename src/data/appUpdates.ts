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
    id: 'bf-ukk-personal-trennung',
    accent: 'amber',
    title: 'BF & UKK Personaltrennung:',
    description:
      'Pflichtauswahl der Organisation (BF oder UKK) bei Registrierung sowie beim Anlegen von Personal & Benutzern',
  },
  {
    id: 'admin-mitarbeiter-bearbeitung',
    accent: 'sky',
    title: 'Mitarbeiter direkt bearbeiten:',
    description:
      'Alle Admins (BF & UKK) können bestehende Mitarbeiter direkt in Personal, UKK-Personal & Verwaltung bearbeiten',
  },
  {
    id: 'ukk-portal',
    accent: 'rose',
    title: 'Unfallklinikum Köln Portal:',
    description:
      'Eigene RD-Ansicht mit Taskleiste, Personal UKK, Fahrzeugeinteilung RD (LNA bis KTW), Todesfeststellung & Dokumenten',
  },
  {
    id: 'rd-notruf-lagekarten',
    accent: 'emerald',
    title: 'Notrufabfrage RD & Feedback:',
    description:
      'Disponenten-Alarmvorschläge (RD & FW), Lagekarte FW/RD und schwebender Feedback-Button auf allen Seiten',
  },
];
