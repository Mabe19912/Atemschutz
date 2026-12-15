import React, { useState } from 'react';
import { Building2, HeartPulse, Lock, LogIn, ShieldCheck, UserPlus, X } from 'lucide-react';
import { DiscordButton } from './DiscordButton';

import type { UserRole } from '../types/sg1AndExams';

export type { UserRole };
export type UserOrg = 'bf' | 'ukk';

export interface RpUser {
  id: string;
  rpName: string;
  rank: string;
  station: string;
  role: UserRole;
  org?: UserOrg;
  clockedIn?: boolean;
  clockedInAt?: string;
  rdPrimaryQualification?: string;
  rdQualifications?: string[];
  rdTrainingValidUntil?: string;
  lastRdTrainingDate?: string;
}

export interface DutyUser {
  id: string;
  rpName: string;
  rank: string;
  station: string;
  org?: UserOrg;
  clockedInAt: string;
  rdPrimaryQualification?: string;
  rdQualifications?: string[];
  rdTrainingValidUntil?: string;
  lastRdTrainingDate?: string;
}

interface RpLoginModalProps {
  fullScreenGate?: boolean;
  authError?: string | null;
  onClose?: () => void;
  onSuccess: (token: string, user: RpUser) => void;
  onGoogleSync: () => void;
}

export const RpLoginModal: React.FC<RpLoginModalProps> = ({
  fullScreenGate = false,
  authError = null,
  onClose,
  onSuccess,
  onGoogleSync,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [rpName, setRpName] = useState('');
  const [org, setOrg] = useState<UserOrg | ''>('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rank, setRank] = useState('');
  const [station, setStation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (org !== 'bf' && org !== 'ukk') {
        setError('Bitte wähle deine Organisation aus (Berufsfeuerwehr Köln oder Unfallklinikum Köln).');
        return;
      }
      if (password !== confirmPassword) {
        setError('Die beiden Passwörter stimmen nicht überein.');
        return;
      }
    }

    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { rpName: rpName.trim(), password }
          : {
              rpName: rpName.trim(),
              org,
              password,
              rank: rank.trim(),
              station: station.trim(),
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const rawText = await res.text();
      let data: { token?: string; user?: RpUser; error?: string } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as { token?: string; user?: RpUser; error?: string };
        } catch {
          data = {};
        }
      }

      if (!res.ok || !data.token || !data.user) {
        setError(
          data.error ||
            (res.status >= 500
              ? 'Server kurzzeitig nicht bereit – bitte in wenigen Sekunden erneut versuchen.'
              : mode === 'register'
              ? 'Registrierung fehlgeschlagen. Bitte Eingaben prüfen.'
              : 'Anmeldung fehlgeschlagen.')
        );
        return;
      }

      onSuccess(data.token, data.user);
    } catch {
      setError('Verbindung zum Anmelde-Server fehlgeschlagen. Bitte Seite neu laden und erneut versuchen.');
    } finally {
      setLoading(false);
    }
  };

  const displayError = error || authError;

  const cardContent = (
    <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-7 space-y-5">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-amber-600 dark:text-amber-400">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>WIR. GEMEINSAM. FÜR KÖLN.</span>
          </div>
          <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug">
            Berufsfeuerwehr Köln und Unfallklinikum Köln
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {fullScreenGate
              ? 'Berufsfeuerwehr Köln und Unfallklinikum Köln – WIR. GEMEINSAM. FÜR KÖLN. Bitte melde dich mit deinem RP-Namen und Passwort an oder erstelle ein Konto.'
              : 'Melde dich mit deinem RP-Namen und Passwort an.'}
          </p>
        </div>
        {!fullScreenGate && onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors shrink-0"
            aria-label="Schließen"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError(null);
          }}
          className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
            mode === 'login' ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          Anmelden
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setError(null);
          }}
          className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
            mode === 'register' ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          Konto erstellen
        </button>
      </div>

      {displayError && (
        <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
          {displayError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === 'register' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Organisation <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setOrg('bf');
                  setError(null);
                }}
                className={`flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  org === 'bf'
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-100 ring-1 ring-amber-500/60'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-600'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Building2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      org === 'bf' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  />
                  <span>BF Köln</span>
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-tight">
                  Berufsfeuerwehr Köln
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOrg('ukk');
                  setError(null);
                }}
                className={`flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  org === 'ukk'
                    ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-100 ring-1 ring-rose-500/60'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-600'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <HeartPulse
                    className={`w-3.5 h-3.5 shrink-0 ${
                      org === 'ukk' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  />
                  <span>UKK Köln</span>
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-tight">
                  Unfallklinikum Köln
                </span>
              </button>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            RP-Name
          </label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={64}
            value={rpName}
            onChange={(e) => setRpName(e.target.value)}
            placeholder="z. B. Lukas Brenner"
            autoComplete="username"
            autoFocus
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        {mode === 'register' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Dienstgrad (optional)
              </label>
              <input
                type="text"
                maxLength={48}
                value={rank}
                onChange={(e) => setRank(e.target.value)}
                placeholder={org === 'ukk' ? 'z. B. NotSan / Notarzt' : 'z. B. Brandmeister'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {org === 'ukk' ? 'Standort / Wache (optional)' : 'Wache (optional)'}
              </label>
              <input
                type="text"
                maxLength={64}
                value={station}
                onChange={(e) => setStation(e.target.value)}
                placeholder={org === 'ukk' ? 'z. B. Unfallklinikum Köln' : 'z. B. Feuerwache 2'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Passwort
          </label>
          <input
            type="password"
            required
            minLength={6}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mindestens 6 Zeichen"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        {mode === 'register' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Passwort bestätigen
            </label>
            <input
              type="password"
              required
              minLength={6}
              maxLength={128}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Passwort wiederholen"
              autoComplete="new-password"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors"
        >
          {mode === 'login' ? (
            <LogIn className="w-4 h-4" />
          ) : (
            <UserPlus className="w-4 h-4" />
          )}
          <span>
            {loading
              ? 'Bitte warten...'
              : mode === 'login'
              ? 'Mit RP-Namen anmelden'
              : 'RP-Konto erstellen'}
          </span>
        </button>
      </form>

      <div className="border-t border-slate-200 dark:border-slate-800 pt-3 space-y-3">
        <DiscordButton label="Zum Discord-Server" fullWidth />

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-500">
            <Lock className="w-3.5 h-3.5" />
            <span>Alternativ:</span>
          </span>
          <button
            type="button"
            onClick={() => {
              if (!fullScreenGate && onClose) onClose();
              onGoogleSync();
            }}
            className="text-slate-700 dark:text-slate-300 hover:text-amber-400 underline transition-colors"
          >
            Mit Google Cloud-Sync anmelden
          </button>
        </div>
      </div>
    </div>
  );

  if (fullScreenGate) {
    return (
      <div className="flex-1 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between p-6">
        <div className="flex items-center justify-between gap-4 max-w-5xl w-full mx-auto">
          <span className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white">
            Berufsfeuerwehr Köln und Unfallklinikum Köln - WIR. GEMEINSAM. FÜR KÖLN.
          </span>
          <span className="text-xs font-mono text-slate-500 shrink-0">
            Zugangsgeschützt
          </span>
        </div>

        <main className="flex-1 flex items-center justify-center py-8">
          {cardContent}
        </main>

        <footer className="max-w-5xl w-full mx-auto flex justify-end">
          <span className="text-[10px] text-slate-600 select-none">
            GTA RP Einsatzsimulation
          </span>
        </footer>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      {cardContent}
    </div>
  );
};

