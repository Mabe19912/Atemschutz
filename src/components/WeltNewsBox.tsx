import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Newspaper, RefreshCw } from 'lucide-react';

interface WeltNewsItem {
  id: string;
  title: string;
  topic: string;
  description: string;
  link: string;
  category: string;
  pubDateIso: string;
}

interface WeltNewsPayload {
  sourceName: string;
  sourceUrl: string;
  fetchedAtIso: string;
  items: WeltNewsItem[];
}

const MAX_NEWS_MESSAGES = 4;

function shortenHeadline(title: string, maxLen = 72): string {
  const clean = title.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatNewsTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const WeltNewsBox: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [news, setNews] = useState<WeltNewsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const loadNews = useCallback(async (force = false) => {
    if (force) {
      setRefreshing(true);
    }
    try {
      const res = await fetch(force ? '/api/news/welt?force=1' : '/api/news/welt');
      const data = (await res.json()) as { news?: WeltNewsPayload; error?: string };
      if (!res.ok || !data.news) {
        setError(data.error || 'Nachrichten konnten nicht geladen werden.');
        return;
      }
      setNews(data.news);
      setError(null);
    } catch {
      setError('Verbindung zu welt.de fehlgeschlagen.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadNews(false);
    const intervalId = window.setInterval(() => {
      void loadNews(false);
    }, 3 * 60 * 1000);
    return () => window.clearInterval(intervalId);
  }, [loadNews]);

  const cappedItems = news ? news.items.slice(0, MAX_NEWS_MESSAGES) : [];
  const visibleItems = cappedItems.slice(0, expanded ? MAX_NEWS_MESSAGES : 2);

  return (
    <aside
      aria-label="Aktuelle Nachrichten aus Deutschland von WELT"
      className={`no-print w-full border border-slate-300/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-900/95 shadow-lg shadow-black/30 overflow-hidden flex flex-col justify-between ${className}`}
    >
      {/* WELT Header Bar */}
      <div className="px-3 py-1.5 bg-[#003a5a] border-b border-sky-400/25 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-1.5 py-0.5 bg-white text-[#003a5a] font-display text-[10px] font-black tracking-wider leading-none shrink-0">
            WELT
          </span>
          <div className="flex items-center gap-1.5 min-w-0">
            <Newspaper className="w-3.5 h-3.5 text-sky-800 dark:text-sky-300 shrink-0" />
            <span className="text-[11px] font-semibold text-slate-900 dark:text-white tracking-wide truncate">
              Nachrichten · Deutschland
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void loadNews(true)}
            disabled={refreshing}
            title="Nachrichten aktualisieren"
            className="p-0.5 text-sky-800 dark:text-sky-200 hover:text-slate-950 dark:hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          {cappedItems.length > 2 && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              title={expanded ? 'Weniger Meldungen anzeigen' : 'Alle 4 Kurzmeldungen anzeigen'}
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:text-sky-100 hover:text-slate-950 dark:hover:text-white hover:bg-white/10 transition-colors"
            >
              <span>{expanded ? 'Weniger' : `Mehr (${cappedItems.length})`}</span>
              {expanded ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Headlines List */}
      <div
        className={`divide-y divide-slate-200/90 dark:divide-slate-800/90 flex-1 ${
          expanded ? 'max-h-56 overflow-y-auto' : ''
        }`}
      >
        {loading && !news ? (
          <div className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
            Aktuelle Deutschland-Nachrichten von welt.de werden geladen...
          </div>
        ) : error && !news ? (
          <div className="px-3 py-3 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void loadNews(true)}
              className="underline text-sky-800 dark:text-sky-300 hover:text-sky-200 shrink-0"
            >
              Erneut laden
            </button>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="px-3 py-3 text-xs text-slate-600 dark:text-slate-400">
            Derzeit keine Meldungen verfügbar.
          </div>
        ) : (
          visibleItems.map((item) => {
            const timeLabel = formatNewsTime(item.pubDateIso);
            return (
              <a
                key={item.id}
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                className="group block px-3 py-1.5 hover:bg-slate-200/80 dark:hover:bg-slate-800/80 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[10px] leading-tight mb-0.5">
                      {timeLabel && (
                        <span className="font-mono text-sky-600 dark:text-sky-400 tabular-nums shrink-0">
                          {timeLabel}
                        </span>
                      )}
                      {item.topic && (
                        <span className="text-slate-600 dark:text-slate-400 font-medium truncate">
                          · {item.topic}
                        </span>
                      )}
                    </div>
                    <p
                      className="text-xs font-medium text-slate-900 dark:text-slate-100 group-hover:text-sky-300 leading-snug truncate transition-colors"
                      title={item.title}
                    >
                      {shortenHeadline(item.title, 72)}
                    </p>
                  </div>
                  <ExternalLink className="w-3 h-3 text-slate-500 group-hover:text-sky-300 shrink-0 mt-1 transition-colors" />
                </div>
              </a>
            );
          })
        )}
      </div>

      {/* Footer Source Link */}
      <div className="px-3 py-1 bg-slate-50/80 dark:bg-slate-950/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400">
        <span>
          {news?.fetchedAtIso ? `Stand: ${formatNewsTime(news.fetchedAtIso)} Uhr` : 'Live-Feed'}
        </span>
        <a
          href="https://www.welt.de/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:text-sky-300 font-medium transition-colors"
        >
          <span>Quelle: welt.de</span>
          <ExternalLink className="w-2.5 h-2.5" />
        </a>
      </div>
    </aside>
  );
};
