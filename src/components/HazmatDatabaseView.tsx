import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Droplets,
  Flame,
  HeartPulse,
  Info,
  Layers,
  Radar,
  Search,
  ShieldAlert,
  Sparkles,
  Wind,
  X,
} from 'lucide-react';
import {
  ADR_CLASSES,
  decodeAdrKemlerCode,
  GAMS_RULE_STEPS,
  HAZMAT_SUBSTANCES,
  type HazmatSubstance,
} from '../data/hazmatData';

type HazmatViewTab = 'search' | 'gams' | 'adr_classes';

const QUICK_SEARCH_PRESETS = [
  { label: 'UN 1203 Benzin', query: '1203' },
  { label: 'UN 1202 Diesel', query: '1202' },
  { label: 'UN 1965 Flüssiggas', query: '1965' },
  { label: 'UN 1001 Acetylen', query: '1001' },
  { label: 'UN 1005 Ammoniak', query: '1005' },
  { label: 'UN 1789 Salzsäure', query: '1789' },
  { label: 'UN 1824 Natronlauge', query: '1824' },
  { label: 'UN 3480 Lithium-Akku', query: '3480' },
  { label: 'ADR X423', query: 'X423' },
];

const AdrWarningPlate: React.FC<{
  kemler: string;
  unNumber: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ kemler, unNumber, size = 'md' }) => {
  const sizeClass =
    size === 'sm'
      ? 'w-16 text-[11px] border-2'
      : size === 'lg'
      ? 'w-32 text-xl border-[3px]'
      : 'w-24 text-base border-[3px]';

  return (
    <div
      className={`${sizeClass} rounded-sm border-black bg-[#F97316] text-black font-mono font-black leading-none text-center shadow-md shrink-0 select-none overflow-hidden`}
      aria-label={`ADR Warntafel Gefahrnummer ${kemler}, UN ${unNumber}`}
    >
      <div className="py-1 border-b-2 border-black tracking-wider">
        {kemler || '—'}
      </div>
      <div className="py-1 tracking-wider">
        {unNumber || '—'}
      </div>
    </div>
  );
};

export const HazmatDatabaseView: React.FC = () => {
  const [subTab, setSubTab] = useState<HazmatViewTab>('search');
  const [query, setQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedUn, setSelectedUn] = useState<string>(HAZMAT_SUBSTANCES[1]?.unNumber || '1203');
  const [decoderInput, setDecoderInput] = useState('33');

  const normalizedQuery = useMemo(() => {
    return query
      .trim()
      .toLowerCase()
      .replace(/^un[\s:-]*/i, '')
      .replace(/^adr[\s:-]*/i, '');
  }, [query]);

  const liveQueryDecoded = useMemo(() => {
    const raw = query.trim().replace(/^adr[\s:-]*/i, '');
    return decodeAdrKemlerCode(raw);
  }, [query]);

  const manualDecoded = useMemo(() => {
    return decodeAdrKemlerCode(decoderInput);
  }, [decoderInput]);

  const filteredSubstances = useMemo(() => {
    return HAZMAT_SUBSTANCES.filter((item) => {
      if (selectedClass !== 'all' && item.adrClass !== selectedClass) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = [
        item.unNumber,
        `un ${item.unNumber}`,
        `un${item.unNumber}`,
        item.kemlerCode,
        item.adrClass,
        `klasse ${item.adrClass}`,
        item.classificationCode,
        item.name,
        ...item.synonyms,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [normalizedQuery, selectedClass]);

  const activeSubstance: HazmatSubstance | null = useMemo(() => {
    const exact = filteredSubstances.find((s) => s.unNumber === selectedUn);
    if (exact) return exact;
    return filteredSubstances[0] || null;
  }, [filteredSubstances, selectedUn]);

  const activeClassInfo = useMemo(() => {
    if (!activeSubstance) return null;
    return ADR_CLASSES.find((c) => c.id === activeSubstance.adrClass) || null;
  }, [activeSubstance]);

  return (
    <div className="space-y-6">
      {/* Header Banner im Gefahrgut-Style */}
      <section className="rounded-xl border border-orange-500/40 bg-slate-900 p-5 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-orange-400">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Gefahrguteinsatz · FwDV 500 & ADR-Nachschlagewerk (GTA RP)</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">
              Gefahrgutdatenbank
            </h1>
            <p className="text-xs text-slate-400 max-w-2xl">
              Suche nach <strong className="text-slate-200">UN-Nummer</strong>,{' '}
              <strong className="text-slate-200">Stoffnamen / Synonym</strong> oder{' '}
              <strong className="text-slate-200">ADR-Code (Gefahrnummer / Kemler-Zahl)</strong>,
              um sofort Schutzmaßnahmen, Absperrradien, Löschmittel und Erste-Hilfe-Hinweise für
              Einsatzkräfte und Bevölkerung abzurufen.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <AdrWarningPlate
              kemler={activeSubstance?.kemlerCode || '33'}
              unNumber={activeSubstance?.unNumber || '1203'}
              size="md"
            />
          </div>
        </div>

        {/* Unter-Navigation */}
        <div className="mt-4 pt-4 border-t border-slate-800 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('search')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'search'
                ? 'bg-orange-500 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>Stoffsuche ({HAZMAT_SUBSTANCES.length} Stoffe)</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('gams')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'gams'
                ? 'bg-orange-500 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>GAMS-Regel & Erstmaßnahmen</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('adr_classes')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              subTab === 'adr_classes'
                ? 'bg-orange-500 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>ADR-Klassen & Warntafel-Decoder</span>
          </button>
        </div>
      </section>

      {subTab === 'search' && (
        <div className="space-y-5">
          {/* Suchfeld & Klassenfilter */}
          <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-orange-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Suche nach UN-Nummer (z. B. 1203), Stoffname (z. B. Ammoniak, Diesel) oder ADR-Code (z. B. 33, 268, X423)..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-10 pr-9 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Suche leeren"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                aria-label="Nach ADR-Klasse filtern"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs font-medium text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="all">Alle ADR-Klassen</option>
                {ADR_CLASSES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}: {c.shortTitle}
                  </option>
                ))}
              </select>
            </div>

            {/* Schnellauswahl häufiger Stoffe */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-500 mr-1">Schnellsuche:</span>
              {QUICK_SEARCH_PRESETS.map((preset) => (
                <button
                  key={preset.query}
                  type="button"
                  onClick={() => {
                    setSelectedClass('all');
                    setQuery(preset.query);
                  }}
                  className="px-2 py-1 rounded border border-slate-800 bg-slate-950 hover:border-orange-500/50 hover:text-orange-300 text-[11px] font-mono text-slate-300 transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Automatischer Live-Decoder, sobald ein gültiger ADR-Code (Kemler-Zahl) eingegeben wird */}
            {liveQueryDecoded && (
              <div className="rounded-xl border border-orange-500/50 bg-orange-950/25 p-4 flex flex-wrap items-start gap-4">
                <AdrWarningPlate
                  kemler={liveQueryDecoded.normalized}
                  unNumber="ADR"
                  size="sm"
                />
                <div className="flex-1 min-w-[240px] space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-orange-300">
                      ADR-Gefahrnummer entschlüsselt: {liveQueryDecoded.normalized}
                    </span>
                    {liveQueryDecoded.waterReactive && (
                      <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold uppercase">
                        KEIN WASSER!
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-white">
                    {liveQueryDecoded.summary}
                  </div>
                  <ul className="text-xs text-slate-300 space-y-0.5 list-disc list-inside">
                    {liveQueryDecoded.details.map((line, idx) => (
                      <li key={idx}>{line}</li>
                    ))}
                  </ul>
                  <div className="pt-1 text-[11px] text-amber-200 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      <strong>Schutz:</strong> {liveQueryDecoded.recommendedPpe}
                    </span>
                    <span>
                      <strong>Absperrung:</strong> {liveQueryDecoded.recommendedRadius}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Master-Detail-Ansicht */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Linke Trefferliste */}
            <aside className="lg:col-span-4 rounded-xl border border-slate-800 bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold text-white">
                  Treffer ({filteredSubstances.length})
                </span>
                <span className="text-slate-500 font-mono">UN / ADR</span>
              </div>

              {filteredSubstances.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <div className="text-sm font-semibold text-slate-200">
                    Kein direkter Stoffeintrag gefunden
                  </div>
                  <p className="text-xs text-slate-400">
                    Gib oben eine gültige ADR-Gefahrnummer (z. B. <span className="font-mono text-orange-300">33</span>,{' '}
                    <span className="font-mono text-orange-300">X80</span> oder{' '}
                    <span className="font-mono text-orange-300">268</span>) ein, um den Code sofort zu entschlüsseln, oder wechsle in den Tab „ADR-Klassen & Warntafel-Decoder“.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80 max-h-[680px] overflow-y-auto">
                  {filteredSubstances.map((item) => {
                    const isSelected = activeSubstance?.unNumber === item.unNumber;
                    return (
                      <button
                        key={item.unNumber}
                        type="button"
                        onClick={() => setSelectedUn(item.unNumber)}
                        className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors ${
                          isSelected
                            ? 'bg-orange-500/15 border-l-4 border-l-orange-500'
                            : 'hover:bg-slate-800/40 border-l-4 border-l-transparent'
                        }`}
                      >
                        <AdrWarningPlate
                          kemler={item.kemlerCode}
                          unNumber={item.unNumber}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-white truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            Klasse {item.adrClass} · Code {item.classificationCode} · {item.state}
                          </div>
                          {item.waterReactive && (
                            <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-red-600/25 border border-red-500/50 text-[10px] font-bold text-red-300">
                              Reagiert mit Wasser (X)
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* Rechte Detailansicht mit allen Einsatzmaßnahmen */}
            <section className="lg:col-span-8 space-y-4">
              {!activeSubstance ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-sm text-slate-400">
                  Wähle links einen Gefahrstoff aus oder nutze oben die Suche nach UN-Nummer, Stoffname oder ADR-Code.
                </div>
              ) : (
                <>
                  {/* Stoff-Kopf */}
                  <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-orange-500/20 border border-orange-500/40 font-mono text-xs font-bold text-orange-300">
                            UN {activeSubstance.unNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 font-mono text-xs font-semibold text-slate-200">
                            ADR-Code {activeSubstance.kemlerCode}
                          </span>
                          {activeClassInfo && (
                            <span
                              className={`px-2 py-0.5 rounded border text-xs font-medium ${activeClassInfo.badgeBg} ${activeClassInfo.badgeText}`}
                            >
                              {activeClassInfo.label} · {activeClassInfo.shortTitle}
                            </span>
                          )}
                        </div>
                        <h2 className="font-display text-xl font-bold text-white">
                          {activeSubstance.name}
                        </h2>
                        {activeSubstance.synonyms.length > 0 && (
                          <p className="text-xs text-slate-400">
                            Auch bekannt als: {activeSubstance.synonyms.join(', ')}
                          </p>
                        )}
                      </div>

                      <AdrWarningPlate
                        kemler={activeSubstance.kemlerCode}
                        unNumber={activeSubstance.unNumber}
                        size="lg"
                      />
                    </div>

                    {/* Eckdaten-Leiste */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-slate-800 text-xs">
                      <div className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-2">
                        <div className="text-[10px] text-slate-500 uppercase font-mono">
                          Aggregatzustand
                        </div>
                        <div className="font-semibold text-slate-100 mt-0.5">
                          {activeSubstance.state}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-2">
                        <div className="text-[10px] text-slate-500 uppercase font-mono">
                          Klassifizierung
                        </div>
                        <div className="font-semibold text-slate-100 mt-0.5 font-mono">
                          {activeSubstance.classificationCode}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-2">
                        <div className="text-[10px] text-slate-500 uppercase font-mono">
                          Verpackungsgruppe
                        </div>
                        <div className="font-semibold text-slate-100 mt-0.5 font-mono">
                          {activeSubstance.packingGroup}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-950 border border-slate-800 px-3 py-2">
                        <div className="text-[10px] text-slate-500 uppercase font-mono">
                          Wasserreaktion
                        </div>
                        <div
                          className={`font-semibold mt-0.5 ${
                            activeSubstance.waterReactive ? 'text-red-400' : 'text-emerald-400'
                          }`}
                        >
                          {activeSubstance.waterReactive ? 'JA – KEIN WASSER!' : 'Kein X-Verbot'}
                        </div>
                      </div>
                    </div>

                    {activeSubstance.waterReactive && (
                      <div className="rounded-lg border-2 border-red-500 bg-red-950/60 px-4 py-3 flex items-center gap-3 text-xs text-red-100 font-semibold">
                        <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
                        <span>
                          ACHTUNG „X“ AUF DER WARNTAFEL: Dieser Stoff reagiert gefährlich mit
                          Wasser! Kein Löschwasser und keinen Schaum einsetzen!
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Absperrradius & Schutzausrüstung (Sofortmaßnahmen) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-amber-500/35 bg-amber-950/15 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                        <Radar className="w-4 h-4 shrink-0" />
                        <span>Absperr- & Gefahrenbereich</span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-100">
                        {activeSubstance.safetyRadius}
                      </p>
                      <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-200/80 pt-1">
                        <Wind className="w-3.5 h-3.5 shrink-0" />
                        <span>Stets mit dem Wind annähern & Zündquellen prüfen!</span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-sky-500/35 bg-sky-950/15 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        <span>Schutzausrüstung (PSA / PA / CSA)</span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-100">
                        {activeSubstance.ppe}
                      </p>
                    </div>
                  </div>

                  {/* Gefahren */}
                  <div className="rounded-xl border border-red-900/60 bg-slate-900 p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Haupt- & Zusatzgefahren</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-200 list-disc list-inside leading-relaxed">
                      {activeSubstance.hazards.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Brandbekämpfung & Austritt */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-400">
                        <Flame className="w-4 h-4 shrink-0" />
                        <span>Brandbekämpfung & Löschmittel</span>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-200 list-disc list-inside leading-relaxed">
                        {activeSubstance.firefighting.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                        <Droplets className="w-4 h-4 shrink-0" />
                        <span>Maßnahmen bei Austritt / Leckage</span>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-200 list-disc list-inside leading-relaxed">
                        {activeSubstance.leakageActions.map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Erste Hilfe & Dekontamination */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-rose-900/50 bg-slate-900 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-400">
                        <HeartPulse className="w-4 h-4 shrink-0" />
                        <span>Erste Hilfe (Rettungsdienst / UKK)</span>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-200 list-disc list-inside leading-relaxed">
                        {activeSubstance.firstAid.map((fa, i) => (
                          <li key={i}>{fa}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-emerald-900/50 bg-slate-900 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>Dekontamination & Nachbereitung</span>
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">
                        {activeSubstance.decon}
                      </p>
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      )}

      {subTab === 'gams' && (
        <section className="space-y-4">
          <div className="rounded-xl border border-orange-500/35 bg-slate-900 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <BookOpen className="w-4 h-4 text-orange-400" />
              <span>Die GAMS-Regel im Gefahrguteinsatz (FwDV 500)</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Standard-Handlungsschema für erst-eintreffende Kräfte von Berufsfeuerwehr und
              Rettungsdienst, um Bevölkerung und eigenes Personal sofort bestmöglich zu schützen.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {GAMS_RULE_STEPS.map((step) => (
              <div
                key={step.letter}
                className="rounded-xl border border-slate-800 bg-slate-900 p-5 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-lg border font-display text-xl font-black flex items-center justify-center shrink-0 ${step.color}`}
                  >
                    {step.letter}
                  </div>
                  <h3 className="font-display text-base font-bold text-white">
                    {step.title}
                  </h3>
                </div>
                <ul className="space-y-2 text-xs text-slate-300 list-disc list-inside leading-relaxed">
                  {step.points.map((p, idx) => (
                    <li key={idx}>{p}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 flex items-start gap-3 text-xs text-slate-300">
            <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-white">
                Wichtiger Merksatz für den Erstangriff:
              </div>
              <p>
                Keine Menschenrettung ohne geeigneten Eigenschutz! Immer Windrichtung beachten,
                Fahrzeuge mit dem Wind und ausreichend Abstand aufstellen, Not-Dekon (z. B.
                C-Rohr mit Sprühstrahl + Auffangmöglichkeit) bereithalten und alle abgelesenen
                UN-/ADR-Nummern direkt an die Leitstelle & das UKK weitergeben.
              </p>
            </div>
          </div>
        </section>
      )}

      {subTab === 'adr_classes' && (
        <section className="space-y-5">
          {/* Interaktiver ADR-Warntafel-Decoder */}
          <div className="rounded-xl border border-orange-500/40 bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-white">
                  ADR-Warntafel & Kemler-Zahl Decoder
                </h2>
                <p className="text-xs text-slate-400">
                  Gib eine beliebige Gefahrnummer (obere Zeile der orangenen Warntafel, z. B.{' '}
                  <span className="font-mono text-orange-300">33</span>,{' '}
                  <span className="font-mono text-orange-300">268</span>,{' '}
                  <span className="font-mono text-orange-300">X80</span>,{' '}
                  <span className="font-mono text-orange-300">225</span>,{' '}
                  <span className="font-mono text-orange-300">99</span>) ein, um sofort jede Ziffer
                  zu entschlüsseln.
                </p>
              </div>
              <AdrWarningPlate
                kemler={manualDecoded?.normalized || decoderInput.toUpperCase() || '—'}
                unNumber="XXXX"
                size="md"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={decoderInput}
                onChange={(e) => setDecoderInput(e.target.value.slice(0, 6))}
                placeholder="z. B. 33, X80, 268..."
                className="w-44 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm font-bold text-orange-300 uppercase focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              {['23', '30', '33', '268', 'X423', '58', '80', 'X88', '90', '99'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setDecoderInput(sample)}
                  className="px-2.5 py-1.5 rounded border border-slate-700 bg-slate-950 hover:border-orange-500 text-xs font-mono font-semibold text-slate-200 transition-colors"
                >
                  {sample}
                </button>
              ))}
            </div>

            {manualDecoded ? (
              <div className="rounded-lg border border-slate-800 bg-slate-950 p-4 space-y-2 text-xs">
                <div className="text-sm font-bold text-orange-300">
                  {manualDecoded.normalized}: {manualDecoded.summary}
                </div>
                <ul className="space-y-1 text-slate-200 list-disc list-inside">
                  {manualDecoded.details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
                <div className="pt-2 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-300">
                  <div>
                    <strong className="text-sky-300">Empfohlene PSA:</strong>{' '}
                    {manualDecoded.recommendedPpe}
                  </div>
                  <div>
                    <strong className="text-amber-300">Standard-Absperrung:</strong>{' '}
                    {manualDecoded.recommendedRadius}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-400">
                Bitte gib eine gültige 2- oder 3-stellige Gefahrnummer ein (optional mit{' '}
                <span className="font-mono text-red-300">X</span> davor, z. B. X80).
              </div>
            )}
          </div>

          {/* Alle 9 ADR-Gefahrklassen */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {ADR_CLASSES.map((cls) => (
              <div
                key={cls.id}
                className="rounded-xl border border-slate-800 bg-slate-900 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded border text-xs font-bold ${cls.badgeBg} ${cls.badgeText}`}
                  >
                    {cls.label}
                  </span>
                  <h3 className="text-sm font-bold text-white">{cls.shortTitle}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{cls.description}</p>
                </div>
                <div className="pt-2.5 border-t border-slate-800 space-y-1 text-[11px] text-slate-300">
                  <div>
                    <strong className="text-slate-100">PSA:</strong> {cls.defaultPpe}
                  </div>
                  <div>
                    <strong className="text-slate-100">Absperrung:</strong> {cls.defaultRadius}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
