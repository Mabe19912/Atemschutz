import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  FileDown,
  Lock,
  Printer,
  Search,
  Shield,
  X,
} from 'lucide-react';
import {
  MANUAL_CATEGORIES,
  ROLE_MATRIX_ROWS,
  USER_MANUAL_CHAPTERS,
  canRoleUseManualAccess,
  type ManualCategoryId,
  type ManualJumpTarget,
} from '../data/userManualContent';
import { getUserRoleLabel, normalizeUserRole } from '../types/sg1AndExams';
import { downloadUserManualPdf } from '../utils/manualPdfExport';
import type { RpUser } from './RpLoginModal';

interface UserManualViewProps {
  rpUser: RpUser | null;
  initialChapterId?: string | null;
  onJumpToFeature: (target: ManualJumpTarget) => void;
}

export const UserManualView: React.FC<UserManualViewProps> = ({
  rpUser,
  initialChapterId = null,
  onJumpToFeature,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ManualCategoryId>('all');
  const [onlyMyRole, setOnlyMyRole] = useState(false);
  const [openFeatureIds, setOpenFeatureIds] = useState<Record<string, boolean>>({
    'login-einstempeln': true,
    'leitstelle-fme': true,
    'pruefungen-ablegen': true,
  });

  const currentRole = normalizeUserRole(rpUser?.role);
  const currentRoleLabel = getUserRoleLabel(currentRole);

  useEffect(() => {
    if (!initialChapterId) return;
    const chapter = USER_MANUAL_CHAPTERS.find((c) => c.id === initialChapterId);
    if (!chapter) return;
    setSelectedCategory('all');
    setSearchQuery('');
    setOpenFeatureIds((prev) => {
      const next = { ...prev };
      for (const f of chapter.features) {
        next[f.id] = true;
      }
      return next;
    });
    window.setTimeout(() => {
      const el = document.getElementById(`manual-chapter-${chapter.id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  }, [initialChapterId]);

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return USER_MANUAL_CHAPTERS.filter(
      (ch) => selectedCategory === 'all' || ch.category === selectedCategory
    )
      .map((ch) => {
        const matchingFeatures = ch.features.filter((feat) => {
          if (
            onlyMyRole &&
            !canRoleUseManualAccess(
              currentRole,
              feat.accessCheck,
              rpUser?.sgMemberships,
              rpUser?.rpName
            )
          ) {
            return false;
          }
          if (!q) return true;
          const haystack = [
            ch.title,
            ch.subtitle,
            feat.title,
            feat.summary,
            feat.whereToFind,
            feat.whoCanUse,
            feat.tip || '',
            ...feat.steps,
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        });
        return { ...ch, features: matchingFeatures };
      })
      .filter((ch) => ch.features.length > 0);
  }, [searchQuery, selectedCategory, onlyMyRole, currentRole, rpUser?.sgMemberships, rpUser?.rpName]);

  const totalVisibleFeatures = useMemo(
    () => filteredChapters.reduce((sum, ch) => sum + ch.features.length, 0),
    [filteredChapters]
  );

  const toggleFeature = (id: string) => {
    setOpenFeatureIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAllVisible = () => {
    const next: Record<string, boolean> = {};
    for (const ch of filteredChapters) {
      for (const f of ch.features) {
        next[f.id] = true;
      }
    }
    setOpenFeatureIds(next);
  };

  const collapseAll = () => {
    setOpenFeatureIds({});
  };

  const showRoleMatrix =
    (selectedCategory === 'all' || selectedCategory === 'admin') &&
    (!searchQuery.trim() ||
      'rollen rechte zugriff mitarbeiter sg1 sg2 sg3 admin superadmin inhaber'.includes(
        searchQuery.trim().toLowerCase()
      ));

  return (
    <div className="space-y-8">
      {/* Ruhiger Kopfbereich */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-7 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs text-amber-700 dark:text-amber-400 font-medium">
              Berufsfeuerwehr Köln &amp; Unfallklinikum Köln · Komplette Anleitung
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight text-balance">
              Benutzerhandbuch &amp; Funktionsübersicht
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Hier findest du jede Funktion des Portals verständlich erklärt – Schritt für Schritt,
              nach Aufgaben sortiert und mit direktem Sprung in den jeweiligen Bereich. Deine
              aktuelle Rolle:{' '}
              <strong className="text-slate-900 dark:text-white">{currentRoleLabel}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
            <button
              type="button"
              onClick={downloadUserManualPdf}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-sm font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              <FileDown className="w-4 h-4" />
              <span>Handbuch als PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Drucken</span>
            </button>
          </div>
        </div>

        {/* 3-Schritte-Orientierung direkt oben */}
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="space-y-1">
            <div className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
              01. Dienst beginnen
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Anmelden &amp; Einstempeln
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Klicke auf der Startseite auf „Jetzt Einstempeln“. Damit läuft deine Dienstzeit und
              Kollegen sehen, dass du im Dienst bist.
            </p>
          </div>

          <div className="space-y-1">
            <div className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
              02. Fahrzeug besetzen
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Aufsitzen &amp; Wacheinteilung
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Trage dich im Fahrzeug-Reiter auf der Startseite oder in der Wacheinteilung (BF oder
              RD) ein, damit dich FME-Alarme erreichen.
            </p>
          </div>

          <div className="space-y-1">
            <div className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400">
              03. Bereich finden
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Links Einsatz · Rechts Verwaltung
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Linke Seitenleiste = Leitstelle, ASÜ, Lagekarten &amp; Fahrzeuge. Rechte Seitenleiste
              = SG 1–3 BF (Feuerwehr) bzw. UKK Bereiche (Klinikleitung bis Schulleitung), Personal &amp; Admin.
            </p>
          </div>
        </div>
      </section>

      {/* Suche & Themenfilter */}
      <section className="no-print space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Funktion, Stichwort oder Rolle suchen (z. B. Prüfung, FME, SG 1 BF, Klinikleitung, Schulleitung)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-9 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Suche leeren"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 whitespace-nowrap">
            <input
              type="checkbox"
              checked={onlyMyRole}
              onChange={(e) => setOnlyMyRole(e.target.checked)}
              className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
            />
            <span>Nur meine Rolle ({currentRoleLabel})</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {MANUAL_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedCategory === cat.id
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              {totalVisibleFeatures}{' '}
              {totalVisibleFeatures === 1 ? 'Thema' : 'Themen'}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={expandAllVisible}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Alle aufklappen
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={collapseAll}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              Alle zuklappen
            </button>
          </div>
        </div>
      </section>

      {/* Kapitel-Liste */}
      {filteredChapters.length === 0 ? (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            Keine passenden Einträge gefunden
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Versuche ein anderes Suchwort oder setze die Filter zurück.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
              setOnlyMyRole(false);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Filter zurücksetzen
          </button>
        </section>
      ) : (
        <div className="space-y-6">
          {filteredChapters.map((chapter) => (
            <section
              key={chapter.id}
              id={`manual-chapter-${chapter.id}`}
              className="scroll-mt-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
            >
              <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="flex flex-wrap items-baseline gap-2.5">
                  <span className="font-mono text-xs font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                    {chapter.number}.
                  </span>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    {chapter.title}
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{chapter.subtitle}</p>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed pt-1 max-w-4xl">
                  {chapter.intro}
                </p>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {chapter.features.map((feat) => {
                  const isOpen = Boolean(openFeatureIds[feat.id]) || Boolean(searchQuery.trim());
                  const hasAccess = canRoleUseManualAccess(
                    currentRole,
                    feat.accessCheck,
                    rpUser?.sgMemberships,
                    rpUser?.rpName
                  );

                  return (
                    <div key={feat.id} className="px-6 py-4">
                      <button
                        type="button"
                        onClick={() => toggleFeature(feat.id)}
                        aria-expanded={isOpen}
                        className="w-full flex items-start justify-between gap-4 text-left group"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors">
                              {feat.title}
                            </span>
                            {!hasAccess && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                <Lock className="w-3 h-3" />
                                <span>Andere Rolle nötig</span>
                              </span>
                            )}
                          </div>
                          <div className="pl-6 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>Ort: {feat.whereToFind}</span>
                            <span aria-hidden="true">·</span>
                            <span>Berechtigt: {feat.whoCanUse}</span>
                          </div>
                        </div>

                        {feat.jumpTarget && hasAccess && (
                          <span
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onJumpToFeature(feat.jumpTarget!);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                e.stopPropagation();
                                onJumpToFeature(feat.jumpTarget!);
                              }
                            }}
                            className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-500 hover:text-amber-700 dark:hover:text-amber-300 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                          >
                            <span>{feat.jumpTarget.label}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </button>

                      {isOpen && (
                        <div className="mt-3 pl-6 space-y-3 max-w-4xl">
                          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                            {feat.summary}
                          </p>
                          <ol className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                            {feat.steps.map((step, idx) => (
                              <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                                <span className="font-mono tabular-nums text-[11px] font-semibold text-amber-700 dark:text-amber-400 mt-0.5 shrink-0">
                                  {idx + 1}.
                                </span>
                                <span>{step}</span>
                              </li>
                            ))}
                          </ol>
                          {feat.tip && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 italic">
                              Tipp: {feat.tip}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Rollen- & Rechte-Matrix */}
      {showRoleMatrix && (
        <section
          id="manual-roles"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
        >
          <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-start gap-3">
            <Shield className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                09. Rollen &amp; Zugriffsrechte im Überblick
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Übersicht aller 7 Rollen im Portal – deine aktuelle Rolle ist hervorgehoben.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {ROLE_MATRIX_ROWS.map((row) => {
              const isMine = row.role === currentRole;
              return (
                <div
                  key={row.role}
                  className={`px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-3 ${
                    isMine ? 'bg-amber-50/60 dark:bg-amber-950/20' : ''
                  }`}
                >
                  <div className="lg:col-span-4 space-y-1">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{row.label}</span>
                      {isMine && (
                        <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                          (Deine Rolle)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{row.summary}</p>
                  </div>
                  <ul className="lg:col-span-8 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    {row.highlights.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2 leading-relaxed">
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
