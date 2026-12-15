import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  MessageSquarePlus,
  Send,
  Star,
  X,
} from 'lucide-react';

export interface FeedbackEntry {
  id: string;
  userId: string;
  userName: string;
  userRank: string;
  pageLabel: string;
  rating: number; // Frage 1: 1..5
  usability: string; // Frage 2
  favoriteAreas: string[]; // Frage 3
  suggestions: string; // Frage 4
  createdAt: string;
}

interface FloatingFeedbackWidgetProps {
  rpToken: string | null;
  currentPageLabel: string;
}

const USABILITY_OPTIONS = [
  'Sehr übersichtlich',
  'Gut verständlich',
  'Teilweise unübersichtlich',
  'Schwer zu bedienen',
] as const;

const AREA_OPTIONS = [
  'ASÜ-Überwachung',
  'Leitstelle & FME',
  'Lagekarte FW / RD',
  'Wacheinteilung',
  'Dienstzeiten',
  'Fahrzeuge & Personal',
] as const;

const RATING_LABELS: Record<number, string> = {
  1: 'Unzufrieden',
  2: 'Ausbaufähig',
  3: 'In Ordnung',
  4: 'Gut',
  5: 'Sehr gut',
};

export const FloatingFeedbackWidget: React.FC<FloatingFeedbackWidgetProps> = ({
  rpToken,
  currentPageLabel,
}) => {
  const [open, setOpen] = useState(false);

  // 4 Fragen State
  const [rating, setRating] = useState<number>(0);
  const [usability, setUsability] = useState<string>('');
  const [favoriteAreas, setFavoriteAreas] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<string>('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedOk, setSubmittedOk] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const toggleArea = (area: string) => {
    setFavoriteAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
    );
  };

  const resetForm = () => {
    setRating(0);
    setUsability('');
    setFavoriteAreas([]);
    setSuggestions('');
    setError(null);
    setSubmittedOk(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (rating < 1 || rating > 5) {
      setError('Bitte gib bei Frage 1 eine Bewertung (1–5 Sterne) an.');
      return;
    }
    if (!usability) {
      setError('Bitte wähle bei Frage 2 eine Antwort zur Übersichtlichkeit aus.');
      return;
    }
    if (favoriteAreas.length === 0) {
      setError('Bitte wähle bei Frage 3 mindestens einen genutzten Bereich aus.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(rpToken ? { Authorization: `Bearer ${rpToken}` } : {}),
        },
        body: JSON.stringify({
          rating,
          usability,
          favoriteAreas,
          suggestions: suggestions.trim(),
          pageLabel: currentPageLabel,
        }),
      });
      const raw = await res.text();
      let data: { error?: string } = {};
      if (raw) {
        try {
          data = JSON.parse(raw) as { error?: string };
        } catch {
          data = {};
        }
      }
      if (!res.ok) {
        setError(data.error || 'Feedback konnte nicht gesendet werden.');
        return;
      }
      setSubmittedOk(true);
    } catch {
      setError('Netzwerkfehler beim Senden des Feedbacks.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Schwebender Feedback-Button auf allen Seiten */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="no-print fixed bottom-4 left-4 md:left-[16rem] xl:left-[17rem] z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-500/60 bg-white/95 dark:bg-slate-900/95 hover:bg-amber-500 text-amber-800 dark:text-amber-300 hover:text-slate-950 shadow-xl backdrop-blur-sm text-xs font-semibold transition-colors whitespace-nowrap"
        aria-label="Kollegen-Feedback öffnen"
      >
        <MessageSquarePlus className="w-4 h-4 shrink-0" />
        <span>Feedback</span>
      </button>

      {/* Feedback Modal (ausschließlich 4-Fragen-Abgabe für Kollegen) */}
      {open && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Kollegen-Feedback
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  4 kurze Fragen zur App · Aktuelle Seite: {currentPageLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {submittedOk ? (
                <div className="py-8 text-center space-y-4">
                  <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      Vielen Dank für dein Feedback!
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
                      Deine Rückmeldung wurde vertraulich gespeichert und kann ausschließlich von der App-Leitung eingesehen werden.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={resetForm}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
                    >
                      Weiteres Feedback senden
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        resetForm();
                        setOpen(false);
                      }}
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap"
                    >
                      Schließen
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
                  {error && (
                    <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                      {error}
                    </div>
                  )}

                  {/* Frage 1: Gesamtbewertung */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-900 dark:text-white">
                      1. Wie zufrieden bist du insgesamt mit der App im Dienst?
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = star <= rating;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRating(star)}
                            className={`p-2 rounded-lg border transition-colors ${
                              active
                                ? 'border-amber-500/70 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                            }`}
                            aria-label={`${star} von 5 Sternen`}
                          >
                            <Star className={`w-5 h-5 ${active ? 'fill-amber-400' : ''}`} />
                          </button>
                        );
                      })}
                      {rating > 0 && (
                        <span className="ml-1 text-xs font-medium text-amber-800 dark:text-amber-300 tabular-nums">
                          {rating}/5 · {RATING_LABELS[rating]}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Frage 2: Übersichtlichkeit & Bedienung */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-900 dark:text-white">
                      2. Wie übersichtlich und einfach findest du die Bedienung?
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {USABILITY_OPTIONS.map((opt) => {
                        const selected = usability === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setUsability(opt)}
                            className={`text-left px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                              selected
                                ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-700 hover:text-slate-950 dark:hover:text-white'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Frage 3: Wichtigste Bereiche */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-900 dark:text-white">
                      3. Welche Funktionen nutzt du am häufigsten? (Mehrfachauswahl)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {AREA_OPTIONS.map((area) => {
                        const checked = favoriteAreas.includes(area);
                        return (
                          <button
                            key={area}
                            type="button"
                            onClick={() => toggleArea(area)}
                            className={`text-left px-3 py-2 rounded-lg border text-xs font-medium transition-colors flex items-center justify-between gap-2 ${
                              checked
                                ? 'border-emerald-500/70 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-700 hover:text-slate-950 dark:hover:text-white'
                            }`}
                          >
                            <span>{area}</span>
                            <span className="font-mono text-[11px]">{checked ? '✓' : '+'}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Frage 4: Wünsche, Ideen oder Fehler */}
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-900 dark:text-white">
                      4. Was sollen wir verbessern, ergänzen oder beheben? (optional)
                    </label>
                    <textarea
                      rows={3}
                      maxLength={1000}
                      value={suggestions}
                      onChange={(e) => setSuggestions(e.target.value)}
                      placeholder="Schreibe hier gerne Wünsche, Ideen oder aufgefallene Fehler hinein..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
                    >
                      Abbrechen
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{submitting ? 'Wird gesendet...' : 'Feedback absenden'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
