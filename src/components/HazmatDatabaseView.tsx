import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Database,
  Droplets,
  ExternalLink,
  Flame,
  HeartPulse,
  Info,
  Layers,
  Loader2,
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
} from '../data/hazmatData';
import {
  buildBamSearchUrl,
  describeHazardLabel,
  describeTunnelCode,
  getFallbackCuratedSubstances,
  mergeBamDatasetWithCurated,
  type BamAdrDataset,
  type EnrichedHazmatSubstance,
} from '../utils/bamHazmatMapper';

type HazmatViewTab = 'search' | 'gams' | 'adr_classes';

interface BamLiveSuggestion {
  name: string | null;
  type: string;
  value: string;
}

const QUICK_SEARCH_PRESETS = [
  { label: 'UN 1203 Benzin', query: '1203' },
  { label: 'UN 1202 Diesel', query: '1202' },
  { label: 'UN 1965 Flüssiggas', query: '1965' },
  { label: 'UN 1005 Ammoniak', query: '1005' },
  { label: 'UN 1017 Chlor', query: '1017' },
  { label: 'UN 1789 Salzsäure', query: '1789' },
  { label: 'UN 1830 Schwefelsäure', query: '1830' },
  { label: 'UN 1402 (X423)', query: 'X423' },
  { label: 'UN 3480 Li-Ion', query: '3480' },
  { label: 'UN 3082 Umwelt', query: '3082' },
];

// Module-level cache so switching tabs does not reload the 2,350-entry BAM JSON
let cachedBamSubstances: EnrichedHazmatSubstance[] | null = null;
let cachedBamMeta: {
  regulation: string;
  updatedAt: string;
  totalCount: number;
} | null = null;

const AdrWarningPlate: React.FC<{
  kemler: string;
  unNumber: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ kemler, unNumber, size = 'md' }) => {
  const sizeClass =
    size === 'sm'
      ? 'w-14 text-[11px] border-2'
      : size === 'lg'
      ? 'w-28 text-lg border-[3px]'
      : 'w-20 text-sm border-2';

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
  const [selectedUn, setSelectedUn] = useState<string>('1203');
  const [decoderInput, setDecoderInput] = useState('33');
  const [visibleLimit, setVisibleLimit] = useState(80);

  const [substances, setSubstances] = useState<EnrichedHazmatSubstance[]>(
    () => cachedBamSubstances || getFallbackCuratedSubstances()
  );
  const [bamMeta, setBamMeta] = useState(cachedBamMeta);
  const [loadingBamData, setLoadingBamData] = useState(!cachedBamSubstances);

  const [bamSuggestions, setBamSuggestions] = useState<BamLiveSuggestion[]>([]);
  const [bamSuggestLoading, setBamSuggestLoading] = useState(false);

  // Load full official BAM DGG-Info ADR 2027 dataset (2,350+ UN numbers)
  useEffect(() => {
    if (cachedBamSubstances) return;
    let cancelled = false;
    setLoadingBamData(true);

    fetch('/data/bam-dgg-adr.json')
      .then((res) => {
        if (!res.ok) throw new Error('BAM Datensatz nicht verfügbar');
        return res.json() as Promise<BamAdrDataset>;
      })
      .then((dataset) => {
        if (cancelled) return;
        const merged = mergeBamDatasetWithCurated(dataset.entries || []);
        cachedBamSubstances = merged;
        cachedBamMeta = {
          regulation: dataset.regulation || 'ADR 2027',
          updatedAt: dataset.updatedAt || '2026-12-03',
          totalCount: merged.length,
        };
        setSubstances(merged);
        setBamMeta(cachedBamMeta);
      })
      .catch(() => {
        // Keep curated fallback silently
      })
      .finally(() => {
        if (!cancelled) setLoadingBamData(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced live BAM DGG-Info autocomplete (CAS, Summenformel, Spezial-Synonyme, UN)
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setBamSuggestions([]);
      setBamSuggestLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setBamSuggestLoading(true);
      try {
        const res = await fetch(
          `/api/hazmat/bam-suggest?term=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setBamSuggestions([]);
          return;
        }
        const data = (await res.json()) as { suggestions?: BamLiveSuggestion[] };
        setBamSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
      } catch {
        if (!controller.signal.aborted) setBamSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setBamSuggestLoading(false);
      }
    }, 280);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Reset visible list pagination when query or class changes
  useEffect(() => {
    setVisibleLimit(80);
  }, [query, selectedClass]);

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

  // Fast indexed & relevance-ranked filtering across all 2,350+ BAM substances
  const filteredSubstances = useMemo(() => {
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    const matched: { item: EnrichedHazmatSubstance; score: number }[] = [];

    for (const item of substances) {
      if (selectedClass !== 'all' && item.adrClass !== selectedClass) {
        continue;
      }

      if (tokens.length === 0) {
        // When browsing without query, surface curated flagship firefighter substances first
        matched.push({ item, score: item.isCuratedDetailed ? 100 : 0 });
        continue;
      }

      const unLower = item.unNumber.toLowerCase();
      const nameLower = item.name.toLowerCase();
      const kemLower = item.kemlerCode.toLowerCase();
      const allKemLower = item.allKemlerCodes.map((k) => k.toLowerCase());
      const ccLower = item.classificationCode.toLowerCase();
      const clsExactLower = item.adrClassExact.toLowerCase();
      const synLower = item.synonyms.join(' ').toLowerCase();
      const labelsLower = item.hazardLabels.join(' ').toLowerCase();

      const fullHaystack = `${unLower} un${unLower} ${kemLower} ${allKemLower.join(' ')} ${clsExactLower} klasse ${item.adrClass} ${ccLower} ${labelsLower} ${nameLower} ${synLower}`;

      let allMatch = true;
      for (const t of tokens) {
        if (!fullHaystack.includes(t)) {
          allMatch = false;
          break;
        }
      }
      if (!allMatch) continue;

      let score = item.isCuratedDetailed ? 25 : 0;
      if (unLower === normalizedQuery || unLower === normalizedQuery.padStart(4, '0')) {
        score += 1000;
      } else if (unLower.startsWith(normalizedQuery)) {
        score += 500;
      }
      if (kemLower === normalizedQuery || allKemLower.includes(normalizedQuery)) {
        score += 450;
      }
      if (nameLower === normalizedQuery) {
        score += 400;
      } else if (nameLower.startsWith(normalizedQuery)) {
        score += 250;
      } else if (nameLower.includes(normalizedQuery)) {
        score += 120;
      }
      if (ccLower === normalizedQuery) {
        score += 180;
      }

      matched.push({ item, score });
    }

    matched.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.item.unNumber.localeCompare(b.item.unNumber);
    });

    return matched.map((m) => m.item);
  }, [substances, normalizedQuery, selectedClass]);

  const visibleSubstances = useMemo(
    () => filteredSubstances.slice(0, visibleLimit),
    [filteredSubstances, visibleLimit]
  );

  const activeSubstance: EnrichedHazmatSubstance | null = useMemo(() => {
    const exactInFiltered = filteredSubstances.find((s) => s.unNumber === selectedUn);
    if (exactInFiltered) return exactInFiltered;
    return filteredSubstances[0] || null;
  }, [filteredSubstances, selectedUn]);

  const activeClassInfo = useMemo(() => {
    if (!activeSubstance) return null;
    return ADR_CLASSES.find((c) => c.id === activeSubstance.adrClass) || null;
  }, [activeSubstance]);

  const tunnelDescription = useMemo(
    () => describeTunnelCode(activeSubstance?.tunnelCode),
    [activeSubstance?.tunnelCode]
  );

  const handleBamSuggestionClick = (suggestion: BamLiveSuggestion) => {
    if (suggestion.type === 'UN') {
      const padded = suggestion.value.trim().padStart(4, '0');
      setSelectedClass('all');
      setQuery(padded);
      setSelectedUn(padded);
      return;
    }
    if (suggestion.name) {
      setSelectedClass('all');
      setQuery(suggestion.name);
      return;
    }
    setQuery(suggestion.value);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner im Gefahrgut-Style */}
      <section className="rounded-xl border border-orange-500/40 bg-white dark:bg-slate-900 p-5 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-wider text-orange-600 dark:text-orange-400">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Gefahrguteinsatz · BAM DGG-Info & FwDV 500 (GTA RP)</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Gefahrgutdatenbank
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
              Vollständiges ADR-Verzeichnis auf Basis der{' '}
              <a
                href="https://www.dgg.bam.de/dgginfo/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-orange-800 dark:text-orange-300 hover:text-orange-200 underline underline-offset-2 font-semibold"
              >
                BAM Datenbank GEFAHRGUT (DGG-Info)
              </a>
              : Suche nach <strong className="text-slate-800 dark:text-slate-200">UN-Nummer</strong>,{' '}
              <strong className="text-slate-800 dark:text-slate-200">Stoffnamen / Synonym</strong>,{' '}
              <strong className="text-slate-800 dark:text-slate-200">CAS-Nummer</strong> oder{' '}
              <strong className="text-slate-800 dark:text-slate-200">ADR-Code (Gefahrnummer)</strong> für sofortige
              Schutz- und Einsatzmaßnahmen.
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
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubTab('search')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                subTab === 'search'
                  ? 'bg-orange-500 text-slate-950'
                  : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>
                Stoffsuche ({substances.length.toLocaleString('de-DE')} UN-Stoffe)
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSubTab('gams')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                subTab === 'gams'
                  ? 'bg-orange-500 text-slate-950'
                  : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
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
                  : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>ADR-Klassen & Warntafel-Decoder</span>
            </button>
          </div>

          <a
            href="https://www.dgg.bam.de/dgginfo/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-orange-500/60 hover:text-orange-300 text-[11px] font-medium text-slate-700 dark:text-slate-300 transition-colors"
          >
            <Database className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
            <span>BAM DGG-Info ({bamMeta?.regulation || 'ADR 2027'})</span>
            <ExternalLink className="w-3 h-3 opacity-75" />
          </a>
        </div>
      </section>

      {subTab === 'search' && (
        <div className="space-y-5">
          {/* Suchfeld & Klassenfilter */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-orange-600 dark:text-orange-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Suche nach UN-Nummer (z. B. 1017, 1203), Stoffname (z. B. Chlor, Aceton), CAS-Nr. oder ADR-Code (33, 268, X423)..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-10 pr-9 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Suche leeren"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                aria-label="Nach ADR-Klasse filtern"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="all">Alle ADR-Klassen ({substances.length})</option>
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
                  className="px-2 py-1 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-orange-500/50 hover:text-orange-300 text-[11px] font-mono text-slate-700 dark:text-slate-300 transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Live BAM DGG-Info Vorschläge (inkl. CAS-Nummern & offizielle BAM-Synonyme) */}
            {(bamSuggestLoading || bamSuggestions.length > 0) && query.trim().length >= 2 && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/90 px-3 py-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-mono text-sky-800 dark:text-sky-300 font-semibold">
                    {bamSuggestLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Database className="w-3 h-3" />
                    )}
                    <span>BAM DGG-Info Live-Treffer zu „{query.trim()}“</span>
                  </span>
                  <a
                    href={buildBamSearchUrl(query)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-orange-800 dark:text-orange-300 hover:text-orange-200 underline underline-offset-2"
                  >
                    <span>Direkt in DGG-Info suchen</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                {bamSuggestions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {bamSuggestions.slice(0, 8).map((s, idx) =>
                      s.type === 'CAS' ? (
                        <a
                          key={`${s.type}-${s.value}-${idx}`}
                          href={buildBamSearchUrl(s.value)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-sky-500/60 text-[11px] text-slate-800 dark:text-slate-200 transition-colors"
                        >
                          <span className="font-mono text-[10px] text-sky-600 dark:text-sky-400">CAS {s.value}</span>
                          {s.name && <span className="truncate max-w-[180px]">{s.name}</span>}
                          <ExternalLink className="w-2.5 h-2.5 text-slate-600 dark:text-slate-400 shrink-0" />
                        </a>
                      ) : (
                        <button
                          key={`${s.type}-${s.value}-${idx}`}
                          type="button"
                          onClick={() => handleBamSuggestionClick(s)}
                          className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-orange-500/60 text-[11px] text-slate-800 dark:text-slate-200 transition-colors text-left"
                        >
                          <span className="font-mono text-[10px] text-orange-600 dark:text-orange-400">
                            {s.type === 'UN' ? `UN ${s.value}` : s.type}
                          </span>
                          <span className="truncate max-w-[200px]">
                            {s.name || s.value}
                          </span>
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Automatischer Live-Decoder, sobald ein gültiger ADR-Code (Kemler-Zahl) eingegeben wird */}
            {liveQueryDecoded && (
              <div className="rounded-xl border border-orange-500/50 bg-orange-50 dark:bg-orange-950/25 p-4 flex flex-wrap items-start gap-4">
                <AdrWarningPlate
                  kemler={liveQueryDecoded.normalized}
                  unNumber="ADR"
                  size="sm"
                />
                <div className="flex-1 min-w-[240px] space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-orange-800 dark:text-orange-300">
                      ADR-Gefahrnummer entschlüsselt: {liveQueryDecoded.normalized}
                    </span>
                    {liveQueryDecoded.waterReactive && (
                      <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold uppercase">
                        KEIN WASSER!
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {liveQueryDecoded.summary}
                  </div>
                  <ul className="text-xs text-slate-700 dark:text-slate-300 space-y-0.5 list-disc list-inside">
                    {liveQueryDecoded.details.map((line, idx) => (
                      <li key={idx}>{line}</li>
                    ))}
                  </ul>
                  <div className="pt-1 text-[11px] text-amber-800 dark:text-amber-200 flex flex-wrap gap-x-4 gap-y-1">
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
            <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
                  <span>Treffer ({filteredSubstances.length.toLocaleString('de-DE')})</span>
                  {loadingBamData && (
                    <Loader2 className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 animate-spin" />
                  )}
                </span>
                <span className="text-slate-500 font-mono">BAM · UN/ADR</span>
              </div>

              {filteredSubstances.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    Kein direkter UN-Eintrag gefunden
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Prüfe die Schreibweise, gib eine ADR-Gefahrnummer (z. B.{' '}
                    <span className="font-mono text-orange-800 dark:text-orange-300">33</span>,{' '}
                    <span className="font-mono text-orange-800 dark:text-orange-300">X80</span>) ein oder suche den
                    Begriff direkt in der BAM DGG-Info.
                  </p>
                  {query.trim() && (
                    <a
                      href={buildBamSearchUrl(query)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-bold transition-colors"
                    >
                      <span>„{query.trim()}“ in BAM DGG-Info öffnen</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 max-h-[720px] overflow-y-auto">
                  {visibleSubstances.map((item) => {
                    const isSelected = activeSubstance?.unNumber === item.unNumber;
                    return (
                      <button
                        key={item.unNumber}
                        type="button"
                        onClick={() => setSelectedUn(item.unNumber)}
                        className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors ${
                          isSelected
                            ? 'bg-orange-500/15 border-l-4 border-l-orange-500'
                            : 'hover:bg-slate-200/40 dark:hover:bg-slate-800/40 border-l-4 border-l-transparent'
                        }`}
                      >
                        <AdrWarningPlate
                          kemler={item.kemlerCode}
                          unNumber={item.unNumber}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                            Kl. {item.adrClassExact} · Code {item.classificationCode}
                            {item.tunnelCode && item.tunnelCode !== '-'
                              ? ` · Tunnel ${item.tunnelCode}`
                              : ''}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {item.waterReactive && (
                              <span className="px-1.5 py-0.5 rounded bg-red-600/25 border border-red-500/50 text-[10px] font-bold text-red-800 dark:text-red-300">
                                KEIN WASSER (X)
                              </span>
                            )}
                            {item.isCuratedDetailed && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                                Einsatz-Profil
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  {filteredSubstances.length > visibleLimit && (
                    <div className="p-3 bg-slate-50/60 dark:bg-slate-950/60 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((prev) => prev + 100)}
                        className="w-full py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-semibold text-orange-800 dark:text-orange-300 transition-colors"
                      >
                        Weitere 100 Treffer anzeigen ({visibleSubstances.length} von{' '}
                        {filteredSubstances.length.toLocaleString('de-DE')})
                      </button>
                    </div>
                  )}
                </div>
              )}
            </aside>

            {/* Rechte Detailansicht mit allen Einsatzmaßnahmen & BAM ADR-Daten */}
            <section className="lg:col-span-8 space-y-4">
              {!activeSubstance ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-600 dark:text-slate-400">
                  Wähle links einen Gefahrstoff aus oder nutze oben die Suche nach UN-Nummer,
                  Stoffname oder ADR-Code.
                </div>
              ) : (
                <>
                  {/* Stoff-Kopf */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-orange-500/20 border border-orange-500/40 font-mono text-xs font-bold text-orange-800 dark:text-orange-300">
                            UN {activeSubstance.unNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                            ADR-Code {activeSubstance.kemlerCode}
                          </span>
                          {activeClassInfo && (
                            <span
                              className={`px-2 py-0.5 rounded border text-xs font-medium ${activeClassInfo.badgeBg} ${activeClassInfo.badgeText}`}
                            >
                              Klasse {activeSubstance.adrClassExact} · {activeClassInfo.shortTitle}
                            </span>
                          )}
                        </div>
                        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                          {activeSubstance.name}
                        </h2>
                        {activeSubstance.synonyms.length > 0 && (
                          <p className="text-xs text-slate-600 dark:text-slate-400">
                            Offizielle Bezeichnungen / Synonyme:{' '}
                            {activeSubstance.synonyms.join(' · ')}
                          </p>
                        )}
                        <div className="pt-1 flex flex-wrap items-center gap-2">
                          <a
                            href={activeSubstance.bamSearchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/20 text-[11px] font-semibold text-orange-800 dark:text-orange-300 transition-colors"
                          >
                            <Database className="w-3 h-3" />
                            <span>Vollständiges BAM DGG-Info Datenblatt öffnen</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>

                      <AdrWarningPlate
                        kemler={activeSubstance.kemlerCode}
                        unNumber={activeSubstance.unNumber}
                        size="lg"
                      />
                    </div>

                    {/* Eckdaten-Leiste (BAM ADR 2027) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2">
                        <div className="text-[10px] text-slate-500 uppercase font-mono">
                          Aggregatzustand
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                          {activeSubstance.state}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2">
                        <div className="text-[10px] text-slate-500 uppercase font-mono">
                          Klassifizierung
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 font-mono">
                          {activeSubstance.classificationCode}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2">
                        <div className="text-[10px] text-slate-500 uppercase font-mono">
                          Verpackungsgruppe
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 font-mono">
                          {activeSubstance.packingGroup}
                        </div>
                      </div>
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2">
                        <div className="text-[10px] text-slate-500 uppercase font-mono">
                          Wasserreaktion
                        </div>
                        <div
                          className={`font-semibold mt-0.5 ${
                            activeSubstance.waterReactive ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {activeSubstance.waterReactive ? 'JA – KEIN WASSER!' : 'Kein X-Verbot'}
                        </div>
                      </div>
                    </div>

                    {/* Offizielle BAM-Transportdaten (Gefahrzettel, Tunnel, LQ, Beförderungskategorie, Tank) */}
                    {(activeSubstance.hazardLabels.length > 0 ||
                      activeSubstance.tunnelCode ||
                      activeSubstance.limitedQuantity ||
                      activeSubstance.tankCode) && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="rounded-lg bg-slate-50/70 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800/80 px-3 py-2">
                          <div className="text-[10px] text-slate-500 uppercase font-mono">
                            Gefahrzettel (BAM)
                          </div>
                          <div className="font-semibold text-orange-800 dark:text-orange-300 mt-0.5 font-mono">
                            {activeSubstance.hazardLabels.length > 0
                              ? activeSubstance.hazardLabels.join(' + ')
                              : '—'}
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-50/70 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800/80 px-3 py-2">
                          <div className="text-[10px] text-slate-500 uppercase font-mono">
                            Tunnel-Code
                          </div>
                          <div
                            className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 font-mono"
                            title={tunnelDescription || undefined}
                          >
                            {activeSubstance.tunnelCode && activeSubstance.tunnelCode !== '-'
                              ? activeSubstance.tunnelCode
                              : 'Keine Beschränkung'}
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-50/70 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800/80 px-3 py-2">
                          <div className="text-[10px] text-slate-500 uppercase font-mono">
                            Begrenzte Menge (LQ)
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 font-mono">
                            {activeSubstance.limitedQuantity || '—'}
                            {activeSubstance.transportCategory
                              ? ` · Kat. ${activeSubstance.transportCategory}`
                              : ''}
                          </div>
                        </div>
                        <div className="rounded-lg bg-slate-50/70 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800/80 px-3 py-2">
                          <div className="text-[10px] text-slate-500 uppercase font-mono">
                            Tank / Fahrzeug
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 font-mono">
                            {[activeSubstance.tankVehicle, activeSubstance.tankCode]
                              .filter(Boolean)
                              .join(' · ') || 'Stückgut / k. A.'}
                          </div>
                        </div>
                      </div>
                    )}

                    {tunnelDescription && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-400">
                        <strong className="text-slate-800 dark:text-slate-200">Tunnelbeschränkung ({activeSubstance.tunnelCode}):</strong>{' '}
                        {tunnelDescription}
                        {activeSubstance.hazardLabels.length > 0 && (
                          <>
                            {' · '}
                            <strong className="text-slate-800 dark:text-slate-200">Gefahrzettel:</strong>{' '}
                            {activeSubstance.hazardLabels.map(describeHazardLabel).join(', ')}
                          </>
                        )}
                      </div>
                    )}

                    {activeSubstance.waterReactive && (
                      <div className="rounded-lg border-2 border-red-500 bg-red-50 dark:bg-red-950/60 px-4 py-3 flex items-center gap-3 text-xs text-red-800 dark:text-red-100 font-semibold">
                        <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0" />
                        <span>
                          ACHTUNG WASSERREAKTIV (X / KLASSE 4.3): Dieser Stoff reagiert gefährlich
                          mit Wasser! Kein Löschwasser und keinen Schaum einsetzen!
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Absperrradius & Schutzausrüstung (Sofortmaßnahmen) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-amber-500/35 bg-amber-50 dark:bg-amber-950/15 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                        <Radar className="w-4 h-4 shrink-0" />
                        <span>Absperr- & Gefahrenbereich</span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-900 dark:text-slate-100">
                        {activeSubstance.safetyRadius}
                      </p>
                      <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-800 dark:text-amber-200/80 pt-1">
                        <Wind className="w-3.5 h-3.5 shrink-0" />
                        <span>Stets mit dem Wind annähern & Zündquellen prüfen!</span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-sky-500/35 bg-sky-50 dark:bg-sky-950/15 p-4 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-800 dark:text-sky-300">
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        <span>Schutzausrüstung (PSA / PA / CSA)</span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-900 dark:text-slate-100">
                        {activeSubstance.ppe}
                      </p>
                    </div>
                  </div>

                  {/* Gefahren */}
                  <div className="rounded-xl border border-red-300 dark:border-red-900/60 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Haupt- & Zusatzgefahren</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-slate-800 dark:text-slate-200 list-disc list-inside leading-relaxed">
                      {activeSubstance.hazards.map((h, i) => (
                        <li key={i}>{h}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Brandbekämpfung & Austritt */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                        <Flame className="w-4 h-4 shrink-0" />
                        <span>Brandbekämpfung & Löschmittel</span>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-800 dark:text-slate-200 list-disc list-inside leading-relaxed">
                        {activeSubstance.firefighting.map((f, i) => (
                          <li key={i}>{f}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        <Droplets className="w-4 h-4 shrink-0" />
                        <span>Maßnahmen bei Austritt / Leckage</span>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-800 dark:text-slate-200 list-disc list-inside leading-relaxed">
                        {activeSubstance.leakageActions.map((l, i) => (
                          <li key={i}>{l}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Erste Hilfe & Dekontamination */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-rose-300 dark:border-rose-900/50 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                        <HeartPulse className="w-4 h-4 shrink-0" />
                        <span>Erste Hilfe (Rettungsdienst / UKK)</span>
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-800 dark:text-slate-200 list-disc list-inside leading-relaxed">
                        {activeSubstance.firstAid.map((fa, i) => (
                          <li key={i}>{fa}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-xl border border-emerald-300 dark:border-emerald-900/50 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>Dekontamination & Nachbereitung</span>
                      </div>
                      <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                        {activeSubstance.decon}
                      </p>
                    </div>
                  </div>

                  {/* Offizielle BAM ADR-Varianten (z. B. verschiedene Verpackungsgruppen / Gefahrnummern) */}
                  {activeSubstance.variants && activeSubstance.variants.length > 1 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                        <Database className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                        <span>
                          BAM ADR-Einträge / Verpackungsgruppen zu UN {activeSubstance.unNumber}
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-[11px] border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 font-mono">
                              <th className="py-1.5 pr-3">PG</th>
                              <th className="py-1.5 pr-3">ADR-Code</th>
                              <th className="py-1.5 pr-3">LQ</th>
                              <th className="py-1.5 pr-3">Tunnel</th>
                              <th className="py-1.5 pr-3">Tank</th>
                              <th className="py-1.5">Spezifikation</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60 text-slate-800 dark:text-slate-200">
                            {activeSubstance.variants.map((v, idx) => (
                              <tr key={idx}>
                                <td className="py-1.5 pr-3 font-mono font-semibold">
                                  {v.pg || '—'}
                                </td>
                                <td className="py-1.5 pr-3 font-mono text-orange-800 dark:text-orange-300 font-bold">
                                  {v.kem || '—'}
                                </td>
                                <td className="py-1.5 pr-3 font-mono">{v.lq || '—'}</td>
                                <td className="py-1.5 pr-3 font-mono">{v.tunnel || '—'}</td>
                                <td className="py-1.5 pr-3 font-mono">{v.tankCode || '—'}</td>
                                <td className="py-1.5 text-slate-600 dark:text-slate-400">{v.spec || 'Standard'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        </div>
      )}

      {subTab === 'gams' && (
        <section className="space-y-4">
          <div className="rounded-xl border border-orange-500/35 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <BookOpen className="w-4 h-4 text-orange-600 dark:text-orange-400" />
              <span>Die GAMS-Regel im Gefahrguteinsatz (FwDV 500)</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              Standard-Handlungsschema für erst-eintreffende Kräfte von Berufsfeuerwehr und
              Rettungsdienst, um Bevölkerung und eigenes Personal sofort bestmöglich zu schützen.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {GAMS_RULE_STEPS.map((step) => (
              <div
                key={step.letter}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-lg border font-display text-xl font-black flex items-center justify-center shrink-0 ${step.color}`}
                  >
                    {step.letter}
                  </div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {step.title}
                  </h3>
                </div>
                <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300 list-disc list-inside leading-relaxed">
                  {step.points.map((p, idx) => (
                    <li key={idx}>{p}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-start gap-3 text-xs text-slate-700 dark:text-slate-300">
            <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-slate-900 dark:text-white">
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
          <div className="rounded-xl border border-orange-500/40 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  ADR-Warntafel & Kemler-Zahl Decoder
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Gib eine beliebige Gefahrnummer (obere Zeile der orangenen Warntafel, z. B.{' '}
                  <span className="font-mono text-orange-800 dark:text-orange-300">33</span>,{' '}
                  <span className="font-mono text-orange-800 dark:text-orange-300">268</span>,{' '}
                  <span className="font-mono text-orange-800 dark:text-orange-300">X80</span>,{' '}
                  <span className="font-mono text-orange-800 dark:text-orange-300">225</span>,{' '}
                  <span className="font-mono text-orange-800 dark:text-orange-300">99</span>) ein, um sofort jede Ziffer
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
                className="w-44 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 font-mono text-sm font-bold text-orange-800 dark:text-orange-300 uppercase focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              {['23', '30', '33', '268', 'X423', '58', '80', 'X88', '90', '99'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setDecoderInput(sample)}
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-orange-500 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 transition-colors"
                >
                  {sample}
                </button>
              ))}
            </div>

            {manualDecoded ? (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2 text-xs">
                <div className="text-sm font-bold text-orange-800 dark:text-orange-300">
                  {manualDecoded.normalized}: {manualDecoded.summary}
                </div>
                <ul className="space-y-1 text-slate-800 dark:text-slate-200 list-disc list-inside">
                  {manualDecoded.details.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700 dark:text-slate-300">
                  <div>
                    <strong className="text-sky-800 dark:text-sky-300">Empfohlene PSA:</strong>{' '}
                    {manualDecoded.recommendedPpe}
                  </div>
                  <div>
                    <strong className="text-amber-800 dark:text-amber-300">Standard-Absperrung:</strong>{' '}
                    {manualDecoded.recommendedRadius}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Bitte gib eine gültige 2- oder 3-stellige Gefahrnummer ein (optional mit{' '}
                <span className="font-mono text-red-800 dark:text-red-300">X</span> davor, z. B. X80).
              </div>
            )}
          </div>

          {/* Alle 9 ADR-Gefahrklassen */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {ADR_CLASSES.map((cls) => (
              <div
                key={cls.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded border text-xs font-bold ${cls.badgeBg} ${cls.badgeText}`}
                  >
                    {cls.label}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{cls.shortTitle}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{cls.description}</p>
                </div>
                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">PSA:</strong> {cls.defaultPpe}
                  </div>
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100">Absperrung:</strong> {cls.defaultRadius}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Offizielle BAM Open-Data Quellenangabe (Datenlizenz Deutschland – Namensnennung – Version 2.0) */}
      <footer className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/60 px-4 py-3 text-[11px] text-slate-600 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
        <span>
          Quelle: Bundesanstalt für Materialforschung und -prüfung (BAM) – Datenbank GEFAHRGUT (
          <a
            href="https://tes.bam.de/datenbank-gefahrgut"
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-700 dark:text-slate-300 hover:text-orange-300 underline underline-offset-2"
          >
            tes.bam.de/datenbank-gefahrgut
          </a>
          {' / '}
          <a
            href="https://www.dgg.bam.de/dgginfo/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-slate-700 dark:text-slate-300 hover:text-orange-300 underline underline-offset-2"
          >
            dgg.bam.de/dgginfo
          </a>
          ) · Datenlizenz Deutschland – Namensnennung – Version 2.0.
        </span>
        <span className="font-mono text-slate-500">
          {substances.length.toLocaleString('de-DE')} UN-Nummern · {bamMeta?.regulation || 'ADR 2027'}
        </span>
      </footer>
    </div>
  );
};
