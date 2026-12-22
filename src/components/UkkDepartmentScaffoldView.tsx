import React from 'react';
import {
  Ambulance,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  FileCheck2,
  FileText,
  FolderOpen,
  GitFork,
  GraduationCap,
  HeartPulse,
  Layers,
  PhoneCall,
  Settings,
  Stethoscope,
  Users,
} from 'lucide-react';
import {
  createDefaultUkkOrganigrammState,
  type UkkOrgBlock,
  type UkkOrganigrammState,
} from '../data/ukkOrganigrammData';
import { UkkLogo } from './UkkLogo';
import type { UkkTab } from './UkkStartPageView';

export type UkkDepartmentKey =
  | 'ukk_dept_klinikleitung'
  | 'ukk_dept_verwaltungsdirektion'
  | 'ukk_dept_aerztliche_direktion'
  | 'ukk_dept_rettungsdienst'
  | 'ukk_dept_personalabteilung'
  | 'ukk_dept_schulleitung';

interface DepartmentMeta {
  key: UkkDepartmentKey;
  title: string;
  subtitle: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  orgBlockSelector: (org: UkkOrganigrammState) => UkkOrgBlock | undefined;
  plannedSlots: Array<{
    number: string;
    title: string;
    hint: string;
  }>;
  relatedLinks: Array<{
    tab: UkkTab;
    label: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
}

export const UKK_DEPARTMENT_META: Record<UkkDepartmentKey, DepartmentMeta> = {
  ukk_dept_klinikleitung: {
    key: 'ukk_dept_klinikleitung',
    title: 'Klinikleitung',
    subtitle: 'Gesamtleitung · Unfallkliniken Köln (UKK)',
    description:
      'Zentraler Arbeitsbereich der Klinikleitung. Dieses Grundgerüst ist vorbereitet und kann jederzeit um gewünschte Protokolle, Freigaben, Ankündigungen oder Kennzahlen erweitert werden.',
    icon: Building2,
    orgBlockSelector: (org) => org.klinikleitung,
    plannedSlots: [
      {
        number: '01',
        title: 'Leitungsbeschlüsse & Vorgaben',
        hint: 'Platzhalter für Dienstanweisungen, Klinik-Rundschreiben und strategische Themen.',
      },
      {
        number: '02',
        title: 'Freigaben & Übergaben',
        hint: 'Platzhalter für Genehmigungen, Übergabeprotokolle und interne Abstimmungen.',
      },
      {
        number: '03',
        title: 'Eigene Module nach Bedarf',
        hint: 'Wird ergänzt, sobald konkrete Inhalte für die Klinikleitung feststehen.',
      },
    ],
    relatedLinks: [
      {
        tab: 'ukk_organigramm',
        label: 'UKK Organigramm',
        description: 'Alle Leitungspositionen und Ansprechpartner im Überblick.',
        icon: GitFork,
      },
      {
        tab: 'ukk_dokumente',
        label: 'Wichtige Dokumente',
        description: 'SOPs, Klinik-Unterlagen und Leitlinien zentral einsehen.',
        icon: FolderOpen,
      },
      {
        tab: 'ukk_duty_times',
        label: 'Dienstplanung UKK',
        description: 'Aktueller UKK-Schichtplan und Wochenstunden.',
        icon: CalendarDays,
      },
    ],
  },
  ukk_dept_verwaltungsdirektion: {
    key: 'ukk_dept_verwaltungsdirektion',
    title: 'Verwaltungsdirektion',
    subtitle: 'Kaufmännische & organisatorische Leitung · UKK',
    description:
      'Grundgerüst für die Verwaltungsdirektion der Unfallkliniken Köln. Vorbereitet für organisatorische Abläufe, Ressourcenverwaltung, Dokumentation und interne Anträge.',
    icon: Settings,
    orgBlockSelector: (org) => org.verwaltung,
    plannedSlots: [
      {
        number: '01',
        title: 'Organisation & Verwaltung',
        hint: 'Platzhalter für Verwaltungsabläufe, Formulare und interne Richtlinien.',
      },
      {
        number: '02',
        title: 'Material & Infrastruktur',
        hint: 'Platzhalter für Beschaffung, Ausstattung und Klinik-Ressourcen.',
      },
      {
        number: '03',
        title: 'Weitere Verwaltungsmodule',
        hint: 'Wird ausgebaut, sobald deine gewünschten Inhalte definiert sind.',
      },
    ],
    relatedLinks: [
      {
        tab: 'ukk_dokumente',
        label: 'Wichtige Dokumente',
        description: 'Dokumentenablage und Vorlagen der Klinik.',
        icon: FolderOpen,
      },
      {
        tab: 'ukk_organigramm',
        label: 'UKK Organigramm',
        description: 'Struktur und Zuständigkeiten des UKK.',
        icon: GitFork,
      },
      {
        tab: 'ukk_duty_times',
        label: 'Dienstplanung UKK',
        description: 'Dienstplan und Wochenübersicht der Klinik.',
        icon: CalendarDays,
      },
    ],
  },
  ukk_dept_aerztliche_direktion: {
    key: 'ukk_dept_aerztliche_direktion',
    title: 'Ärztliche Direktion',
    subtitle: 'Medizinische Leitung & Qualitätssicherung · UKK',
    description:
      'Grundgerüst für die Ärztliche Direktion. Vorbereitet für medizinische Standards, SOPs, ärztliche Freigaben, Fallbesprechungen und Qualitätsmanagement.',
    icon: Stethoscope,
    orgBlockSelector: (org) =>
      org.fachbereiche.find((b) => b.icon === 'aerztlich' || b.id === 'ukk_block_aerztlich'),
    plannedSlots: [
      {
        number: '01',
        title: 'Medizinische SOPs & Leitlinien',
        hint: 'Platzhalter für Behandlungsstandards, Medikamentenfreigaben und Schockraum-Regeln.',
      },
      {
        number: '02',
        title: 'Qualitätssicherung & Fachaufsicht',
        hint: 'Platzhalter für Einsatz-Reviews, Fallauswertungen und ärztliche Hinweise.',
      },
      {
        number: '03',
        title: 'Fachmodule in Planung',
        hint: 'Bereit für spezifische medizinische Werkzeuge und Checklisten.',
      },
    ],
    relatedLinks: [
      {
        tab: 'ukk_au_generator',
        label: 'AU-Generator',
        description: 'Arbeitsunfähigkeitsbescheinigung erstellen und als PDF herunterladen.',
        icon: FileText,
      },
      {
        tab: 'ukk_todesfeststellung',
        label: 'Todesfeststellung',
        description: 'Regeln, sichere Todeszeichen und Arztvorbehalt.',
        icon: FileCheck2,
      },
      {
        tab: 'ukk_dokumente',
        label: 'Wichtige Dokumente',
        description: 'Medizinische SOPs, Medikamentenlisten und Leitlinien.',
        icon: FolderOpen,
      },
    ],
  },
  ukk_dept_rettungsdienst: {
    key: 'ukk_dept_rettungsdienst',
    title: 'Rettungsdienst',
    subtitle: 'Einsatzorganisation, Notarzt & Rettungsmittel · UKK',
    description:
      'Grundgerüst für den Fachbereich Rettungsdienst im UKK. Vorbereitet für bereichsinterne Übersichten – alle bestehenden operativen RD-Werkzeuge erreichst du direkt unten oder links in der Leiste.',
    icon: Ambulance,
    orgBlockSelector: (org) =>
      org.fachbereiche.find(
        (b) => b.icon === 'rettungsdienst' || b.id === 'ukk_block_rettungsdienst'
      ),
    plannedSlots: [
      {
        number: '01',
        title: 'RD-Einsatzorganisation',
        hint: 'Platzhalter für Wach- und Standortinfos, Fahrzeugkonzepte und Übergaben.',
      },
      {
        number: '02',
        title: 'Notarzt- & MANV-Koordination',
        hint: 'Platzhalter für LNA/OrgL-Unterlagen und Sonderlagen-Checklisten.',
      },
      {
        number: '03',
        title: 'Bereichs-Updates & Ablage',
        hint: 'Wird mit deinen konkreten Rettungsdienst-Inhalten befüllt.',
      },
    ],
    relatedLinks: [
      {
        tab: 'ukk_roster',
        label: 'Fahrzeugeinteilung RD',
        description: 'LNA, OrgL, NEF, ITW, RTW & KTW live besetzen.',
        icon: Ambulance,
      },
      {
        tab: 'ukk_lagekarte_rd',
        label: 'Lagekarte RD',
        description: 'mSTaRT-Sichtung, BHP und Patientenablage.',
        icon: HeartPulse,
      },
      {
        tab: 'ukk_notruf',
        label: 'Notrufabfrage RD',
        description: 'Strukturierte medizinische Notrufabfrage.',
        icon: PhoneCall,
      },
      {
        tab: 'ukk_au_generator',
        label: 'AU-Generator',
        description: 'Arbeitsunfähigkeitsbescheinigung im gelben Stil als PDF erstellen.',
        icon: FileText,
      },
    ],
  },
  ukk_dept_personalabteilung: {
    key: 'ukk_dept_personalabteilung',
    title: 'Personalabteilung',
    subtitle: 'Personalwesen, Bewerbungen & Dienstbetrieb · UKK',
    description:
      'Grundgerüst für die Personalabteilung der Unfallkliniken Köln. Vorbereitet für Bewerbungen, Beförderungen, Personalakten, Bescheinigungen und Urlaubs-/Dienstplanung.',
    icon: Users,
    orgBlockSelector: (org) =>
      org.fachbereiche.find((b) => b.icon === 'personal' || b.id === 'ukk_block_personal'),
    plannedSlots: [
      {
        number: '01',
        title: 'Bewerbungen & Einstellungen',
        hint: 'Platzhalter für Bewerbungsabläufe, Einarbeitung und Probezeiten.',
      },
      {
        number: '02',
        title: 'Personalakten & Urkunden (UKK)',
        hint: 'Platzhalter für UKK-eigene Beförderungen, Ehrungen oder Bescheinigungen.',
      },
      {
        number: '03',
        title: 'Schicht- & Personalplanung',
        hint: 'Bereit für erweiterte Personalmodule nach deinem Bedarf.',
      },
    ],
    relatedLinks: [
      {
        tab: 'ukk_personnel',
        label: 'Personal UKK',
        description: 'Personalstamm und medizinische Qualifikationen verwalten.',
        icon: Users,
      },
      {
        tab: 'ukk_duty_times',
        label: 'Dienstplanung UKK',
        description: 'UKK-Wochenplan (Früh, Spät, Nacht, Notarzt) & Dienstzeiten.',
        icon: CalendarDays,
      },
      {
        tab: 'ukk_organigramm',
        label: 'UKK Organigramm',
        description: 'Führungsstruktur und Ansprechpartner.',
        icon: GitFork,
      },
    ],
  },
  ukk_dept_schulleitung: {
    key: 'ukk_dept_schulleitung',
    title: 'Schulleitung',
    subtitle: 'Aus- und Fortbildung, Lehrgänge & Prüfungen · UKK',
    description:
      'Grundgerüst für die Schulleitung der Unfallkliniken Köln. Vorbereitet für medizinische Lehrgänge, NotSan-/Notarzt-Ausbildung, Prüfungen, Schulungsunterlagen und UKK-Zertifikate.',
    icon: GraduationCap,
    orgBlockSelector: (org) => org.schulleitung,
    plannedSlots: [
      {
        number: '01',
        title: 'Lehrgänge & Fortbildungen (UKK)',
        hint: 'Platzhalter für Kurspläne, Teilnehmerlisten und Ausbildungstermine.',
      },
      {
        number: '02',
        title: 'Schulungsunterlagen & Skripte',
        hint: 'Platzhalter für Skripte, Präsentationen und medizinische Lernmaterialien.',
      },
      {
        number: '03',
        title: 'Prüfungen & UKK-Urkunden',
        hint: 'Bereit für UKK-spezifische Prüfungsbögen und Teilnahmebescheinigungen.',
      },
    ],
    relatedLinks: [
      {
        tab: 'ukk_dokumente',
        label: 'Wichtige Dokumente',
        description: 'SOPs, Merkblätter und Klinik-Unterlagen.',
        icon: FolderOpen,
      },
      {
        tab: 'ukk_organigramm',
        label: 'UKK Organigramm',
        description: 'Schulleitung und Ansprechpartner im Überblick.',
        icon: GitFork,
      },
      {
        tab: 'ukk_manual',
        label: 'Benutzerhandbuch',
        description: 'Schritt-für-Schritt-Erklärungen für neue Kollegen.',
        icon: BookOpen,
      },
    ],
  },
};

interface UkkDepartmentScaffoldViewProps {
  departmentKey: UkkDepartmentKey;
  ukkOrganigramm?: UkkOrganigrammState;
  onNavigate: (tab: UkkTab) => void;
}

export const UkkDepartmentScaffoldView: React.FC<UkkDepartmentScaffoldViewProps> = ({
  departmentKey,
  ukkOrganigramm,
  onNavigate,
}) => {
  const meta = UKK_DEPARTMENT_META[departmentKey];
  const Icon = meta.icon;
  const effectiveOrg = ukkOrganigramm || createDefaultUkkOrganigrammState();
  const orgBlock = meta.orgBlockSelector(effectiveOrg);
  const slots = orgBlock?.slots || [];

  return (
    <div className="space-y-6">
      {/* Kopfzeile mit UKK Logo & Bereichstitel */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <UkkLogo variant="mark" className="h-7 w-7 shrink-0" />
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {meta.subtitle}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span className="text-xs font-medium text-[#C8102E] dark:text-rose-400">
                Grundgerüst
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <Icon className="w-6 h-6 text-[#C8102E] dark:text-rose-400 shrink-0" />
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                {meta.title}
              </h1>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {meta.description}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('ukk_organigramm')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <GitFork className="w-3.5 h-3.5 text-[#C8102E] dark:text-rose-400" />
            <span>UKK Organigramm öffnen</span>
          </button>
        </div>

        {/* Aktuelle Leitung direkt aus dem UKK Organigramm */}
        {slots.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">
              Zuständige Leitung (laut UKK Organigramm)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {slots.map((slot) => (
                <div
                  key={slot.id}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {slot.roleTitle}
                    </div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {slot.vacant ? 'Aktuell unbesetzt' : slot.name}
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#C8102E] dark:text-rose-400 shrink-0">
                    {slot.code}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Vorbereitete Modul-Slots (Grundgerüst) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Vorbereitete Bereiche (Grundgerüst)
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Inhalte können jederzeit ergänzt werden
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {meta.plannedSlots.map((slot) => (
            <div
              key={slot.number}
              className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 p-5 space-y-2"
            >
              <div className="font-mono tabular-nums text-xs font-semibold text-[#C8102E] dark:text-rose-400">
                {slot.number}. Vorbereitet
              </div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {slot.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {slot.hint}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Direkteinstieg zu passenden vorhandenen UKK-Funktionen */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Bereits verfügbare UKK-Bereiche
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {meta.relatedLinks.map((link) => {
            const LinkIcon = link.icon;
            return (
              <button
                key={link.tab}
                type="button"
                onClick={() => onNavigate(link.tab)}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-[#C8102E]/70 p-5 transition-colors flex items-start justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <LinkIcon className="w-4 h-4 text-[#C8102E] dark:text-rose-400" />
                    <span>{link.label}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {link.description}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
