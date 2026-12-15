import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Printer,
  RotateCcw,
  ShieldAlert,
  Stethoscope,
  XCircle,
} from 'lucide-react';

interface ChecklistItem {
  id: string;
  label: string;
  detail: string;
}

const CHECKLIST_ITEMS: ChecklistItem[] = [
  {
    id: 'chk_eigenschutz',
    label: '1. Eigenschutz & Einsatzstelle gesichert',
    detail: 'Keine akute Gefahr (CO/Gas, Strom, Verkehr, Fremdeinwirkung) für das Einsatzteam.',
  },
  {
    id: 'chk_sichere_zeichen',
    label: '2. Sichere Todeszeichen eindeutig geprüft',
    detail: 'Mindestens ein sicheres Todeszeichen am entkleideten Körper festgestellt (oder NA nachgefordert).',
  },
  {
    id: 'chk_ekg',
    label: '3. Nulllinie / Vitalfunktionskontrolle dokumentiert (falls ohne eindeutige Fäulnis)',
    detail: 'Asystolie in mindestens 2 EKG-Ableitungen bei ärztlicher Todesfeststellung dokumentiert.',
  },
  {
    id: 'chk_arzt',
    label: '4. Ärztliche Todesfeststellung / Leichenschau veranlasst',
    detail: 'Notarzt (NEF) oder ärztlicher Bereitschaftsdienst für endgültige Todesbescheinigung eingebunden.',
  },
  {
    id: 'chk_todesart',
    label: '5. Todesart beurteilt (natürlich / nicht natürlich / ungeklärt)',
    detail: 'Bei geringstem Zweifel an einem natürlichen Tod sofort Polizei verständigen und nichts verändern.',
  },
  {
    id: 'chk_doku',
    label: '6. Vollständige Dokumentation (Uhrzeit, Ort, Beteiligte, Angehörige)',
    detail: 'Feststellungszeitpunkt, Auffindesituation, anwesende Kräfte sowie Betreuung von Angehörigen erfasst.',
  },
];

export const UkkTodesfeststellungView: React.FC = () => {
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  const toggleItem = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-sky-300 dark:border-sky-900/50 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-mono text-sky-600 dark:text-sky-400 uppercase tracking-wider">
            <FileCheck2 className="w-4 h-4" />
            <span>Unfallklinikum Köln · Verbindliche Dienstanweisung</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Regeln der Todesfeststellung
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
            Verbindlicher Handlungsleitfaden für Notärzte, Notfallsanitäter und Rettungssanitäter im Zuständigkeitsbereich des Unfallklinikums Köln (BestG NRW & ärztliche Leichenschau).
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>Regeln drucken</span>
        </button>
      </div>

      {/* Grundsatz-Hinweis: Ärztlicher Vorbehalt */}
      <section className="rounded-xl border border-amber-500/50 bg-amber-50 dark:bg-amber-950/25 p-5 flex items-start gap-4">
        <ShieldAlert className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1.5">
          <h2 className="text-sm font-bold text-amber-800 dark:text-amber-200">
            Grundsatz 1 · Ärztlicher Vorbehalt der Todesfeststellung
          </h2>
          <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
            Die rechtsverbindliche <strong>Todesfeststellung</strong> sowie das Ausstellen der <strong>Todesbescheinigung</strong> erfolgen <strong>ausschließlich durch eine approbierte Ärztin bzw. einen approbierten Arzt</strong> (Notarzt / LNA / Klinik- oder Bereitschaftsarzt). Rettungsdienstfachpersonal (NotSan / RS) stellt keinen Tod im rechtlichen Sinne fest.
          </p>
        </div>
      </section>

      {/* Verbindlicher UKK-Katalog: Nicht mit dem Leben vereinbare Verletzungen */}
      <section className="rounded-xl border-2 border-rose-500/70 bg-rose-50 dark:bg-rose-950/25 p-5 space-y-3.5">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="text-[11px] font-mono uppercase tracking-wider text-rose-800 dark:text-rose-300">
              UKK Fix-Regelung · Verbindliche Kriterien zur Todesfeststellung
            </div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Folgende Verletzungen gelten als „nicht mit dem Leben vereinbar“:
            </h2>
          </div>
        </div>

        <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
          {[
            'Großer Durchschuss im Kopf',
            'Großer Steckschuss im Kopf',
            'Jegliche Avulsion am Kopf',
            'Mehr als 3 Avulsionen am ganzen Körper',
            'Reanimationsmaßnahmen über 10 Minuten mit nur minimaler oder keiner Reaktion',
          ].map((criterion, idx) => (
            <li
              key={criterion}
              className={`rounded-lg border border-rose-300 dark:border-rose-800/70 bg-slate-50/85 dark:bg-slate-950/85 px-3.5 py-2.5 flex items-start gap-2.5 text-xs sm:text-sm font-semibold text-rose-800 dark:text-rose-100 ${
                idx === 4 ? 'md:col-span-2' : ''
              }`}
            >
              <span className="font-mono text-xs text-rose-600 dark:text-rose-400 shrink-0 mt-0.5">
                {idx + 1}.
              </span>
              <span>{criterion}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Sichere vs. Unsichere Todeszeichen */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Sichere Todeszeichen */}
        <section className="rounded-xl border border-emerald-300 dark:border-emerald-800/60 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Sichere Todeszeichen</h2>
              <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                Beweisend für den eingetretenen Tod (mind. 1 sicheres Zeichen erforderlich)
              </p>
            </div>
          </div>

          <ul className="space-y-3 text-xs text-slate-800 dark:text-slate-200">
            <li className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-3 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white">1. Totenflecken (Livores)</div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Blau-violette Verfärbungen an abhängigen Körperpartien mit Aussparung der Auflageflächen. Auftreten ca. 20–45 Min. nach Kreislaufstillstand, zunächst wegdrückbar, später fixiert.
              </p>
            </li>
            <li className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-3 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white">2. Totenstarre (Rigor mortis)</div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Beginnt nach ca. 2–4 Stunden (Kiefergelenk, Nacken), vollständige Ausprägung nach 6–8 Stunden. Achtung: Nicht mit Kältestarre bei schwerer Unterkühlung verwechseln!
              </p>
            </li>
            <li className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-3 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white">3. Fäulnis & Verwesung</div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Grünverfärbung der Bauchhaut, Durchschlagen des Venennetzes, Fäulnisgeruch, Gasblasen oder Madenbefall.
              </p>
            </li>
            <li className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-3 space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white">
                4. Nicht mit dem Leben vereinbare Verletzungen (UKK Fix-Katalog)
              </div>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                Großer Durchschuss im Kopf, großer Steckschuss im Kopf, jegliche Avulsion am Kopf, mehr als 3 Avulsionen am ganzen Körper sowie erfolglose Reanimationsmaßnahmen über 10 Minuten mit nur minimaler oder keiner Reaktion.
              </p>
            </li>
          </ul>
        </section>

        {/* Unsichere Todeszeichen */}
        <section className="rounded-xl border border-red-300 dark:border-red-800/60 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Unsichere Todeszeichen</h2>
              <p className="text-[11px] text-red-800 dark:text-red-300">
                NIEMALS allein ausreichend! Sofortige Reanimation einleiten!
              </p>
            </div>
          </div>

          <ul className="space-y-2.5 text-xs text-slate-800 dark:text-slate-200">
            {[
              ['Bewusstlosigkeit & fehlende Reaktionen', 'Auch bei Intoxikation, Hypoglykämie oder schwerem SHT möglich.'],
              ['Atemstillstand / Schnappatmung', 'Schnappatmung gilt als Kreislaufstillstand -> Reanimationspflicht!'],
              ['Pulslosigkeit / fehlender Herzschlag', 'Tastfehler häufig; allein kein Beweis für den irreversiblen Tod.'],
              ['Weite, lichtstarre Pupillen', 'Kann auch durch Medikamente (z. B. Atropin, Adrenalin) oder Hypoxie entstehen.'],
              ['Auskühlung (Algor mortis) & Blässe', 'Merksatz: „Nobody is dead until warm and dead“ — bei Hypothermie zwingend weiter reanimieren!'],
            ].map(([title, desc]) => (
              <li
                key={title}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-3 space-y-0.5"
              >
                <div className="font-semibold text-red-800 dark:text-red-200">{title}</div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">{desc}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Handlungsregeln NotSan vs. Notarzt & Polizei */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Regeln für NotSan / RTW-Besatzung & Notarzt
            </h2>
          </div>
          <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            <p>
              <strong className="text-slate-900 dark:text-white">• Keine sicheren Todeszeichen vorhanden:</strong>{' '}
              Unverzüglich mit qualitativ hochwertiger Reanimation (CPR nach ERC-Leitlinien) beginnen und NEF nachfordern. Abbruch ausschließlich nach ärztlicher Entscheidung.
            </p>
            <p>
              <strong className="text-slate-900 dark:text-white">• Eindeutige sichere Todeszeichen vorhanden:</strong>{' '}
              Keine Reanimation beginnen. NEF / diensthabenden Arzt zur ärztlichen Todesfeststellung hinzuziehen (bzw. bei eindeutiger sicherer Leichenerscheinung im häuslichen Umfeld ärztlichen Bereitschaftsdienst / Polizei koordinieren).
            </p>
            <p>
              <strong className="text-slate-900 dark:text-white">• Patientenverfügung / DNR:</strong>{' '}
              Im Zweifel zunächst reanimieren, bis eine eindeutige, aktuelle und gültige Verfügung durch den Notarzt geprüft wurde.
            </p>
            <p>
              <strong className="text-slate-900 dark:text-white">• Kinder & Unterkühlung / Ertrinken:</strong>{' '}
              Besonders großzügige Reanimationsindikation — immer mit NEF / UKK-Schockraum abstimmen.
            </p>
          </div>
        </section>

        <section className="rounded-xl border border-red-300 dark:border-red-900/60 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Todesart & Verhalten bei nicht natürlichem / ungeklärtem Tod
            </h2>
          </div>
          <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            <p>
              <strong className="text-red-800 dark:text-red-300">Sofort Polizei alarmieren bei:</strong>{' '}
              Gewalteinwirkung, Verkehrs- oder Arbeitsunfall, Suizid, Vergiftung / Intoxikation, unbekannter Identität, fehlender medizinischer Vorgeschichte oder jedem kleinsten Zweifel an einem natürlichen Tod.
            </p>
            <p>
              <strong className="text-slate-900 dark:text-white">Spurenschutz (streng verbindlich):</strong>{' '}
              Körper und Umgebung <strong>nicht verändern</strong>! Keine medizinischen Zugänge, Tuben oder EKG-Elektroden entfernen, wenn bereits behandelt wurde — alles in Position belassen und exakt dokumentieren.
            </p>
            <p>
              <strong className="text-slate-900 dark:text-white">Einsatzstelle absichern:</strong>{' '}
              Zutritt für Unbefugte verhindern, Angehörige einfühlsam begleiten (bei Bedarf Notfallseelsorge / PSNV anfordern) und Übergabe an Polizei / Kriminalpolizei protokollieren.
            </p>
          </div>
        </section>
      </div>

      {/* Interaktive Einsatz-Prüfcheckliste */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Einsatz-Prüfcheckliste Todesfeststellung
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Zum schrittweisen Abhaken im laufenden Einsatz ({checkedIds.length}/
                {CHECKLIST_ITEMS.length} geprüft)
              </p>
            </div>
          </div>
          {checkedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setCheckedIds([])}
              className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Zurücksetzen</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {CHECKLIST_ITEMS.map((item) => {
            const checked = checkedIds.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => toggleItem(item.id)}
                className={`text-left rounded-lg border p-3.5 transition-colors flex items-start gap-3 ${
                  checked
                    ? 'border-emerald-600/70 bg-emerald-50 dark:bg-emerald-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-slate-300 hover:dark:border-slate-700'
                }`}
              >
                <div
                  className={`w-4 h-4 mt-0.5 rounded border flex items-center justify-center shrink-0 ${
                    checked
                      ? 'border-emerald-500 bg-emerald-600 text-white'
                      : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                  }`}
                >
                  {checked && <CheckCircle2 className="w-3 h-3" />}
                </div>
                <div className="space-y-0.5">
                  <div
                    className={`text-xs font-semibold ${
                      checked ? 'text-emerald-800 dark:text-emerald-200 line-through' : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {item.label}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">{item.detail}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
