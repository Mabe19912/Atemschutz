import React, { useState } from 'react';
import {
  Building2,
  ClipboardCheck,
  Hash,
  HeartPulse,
  Lock,
  LogIn,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { DiscordButton } from './DiscordButton';

import {
  isRdOrg,
  parseStrictUserOrg,
  type ApplicantTrack,
  type SgMembership,
  type UserOrg,
  type UserRole,
} from '../types/sg1AndExams';

export type { ApplicantTrack, SgMembership, UserOrg, UserRole };

export interface RpUser {
  id: string;
  rpName: string;
  serviceNumber?: string;
  rank: string;
  station: string;
  role: UserRole;
  sgMemberships?: SgMembership[];
  org?: UserOrg;
  isTemporary?: boolean;
  applicantTrack?: ApplicantTrack;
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
  serviceNumber?: string;
  rank: string;
  station: string;
  org?: UserOrg;
  isTemporary?: boolean;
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
  // Oberer Bereich: Regulärer Mitarbeiter-Zugang
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [rpName, setRpName] = useState('');
  const [serviceNumber, setServiceNumber] = useState('');
  const [org, setOrg] = useState<UserOrg | ''>('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rank, setRank] = useState('');
  const [station, setStation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Unterer Bereich: Temporärer Zugang (Einstellungstest / Bewerber)
  const [tempMode, setTempMode] = useState<'register' | 'login'>('register');
  const [tempOrg, setTempOrg] = useState<UserOrg>('bf');
  const [tempRpName, setTempRpName] = useState('');
  const [tempPassword, setTempPassword] = useState('');
  const [tempConfirmPassword, setTempConfirmPassword] = useState('');
  const [tempError, setTempError] = useState<string | null>(null);
  const [tempLoading, setTempLoading] = useState(false);

  const tempTrack: ApplicantTrack = isRdOrg(tempOrg) ? 'rettungsdienst' : 'dual';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (!parseStrictUserOrg(org)) {
        setError(
          'Bitte wähle deine Zuordnung aus (Mitarbeiter BF, Mitarbeiter BF-Rettungsdienst oder Mitarbeiter UKK).'
        );
        return;
      }
      if (!serviceNumber.trim()) {
        setError('Bitte gib deine Dienstnummer an (Pflichtfeld für Mitarbeiter-Zugänge).');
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
              accountType: 'regular',
              rpName: rpName.trim(),
              serviceNumber: serviceNumber.trim(),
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

  const handleTemporarySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTempError(null);

    if (tempRpName.trim().length < 2) {
      setTempError('Bitte gib deinen RP-Namen (mind. 2 Zeichen) ein.');
      return;
    }
    if (tempMode === 'register' && tempPassword !== tempConfirmPassword) {
      setTempError('Die beiden Passwörter stimmen nicht überein.');
      return;
    }

    setTempLoading(true);
    try {
      const endpoint = tempMode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        tempMode === 'login'
          ? {
              rpName: tempRpName.trim(),
              password: tempPassword,
              applicantTrack: tempTrack,
            }
          : {
              accountType: 'temporary',
              isTemporary: true,
              applicantTrack: tempTrack,
              org: tempOrg,
              rpName: tempRpName.trim(),
              password: tempPassword,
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
        setTempError(
          data.error ||
            (tempMode === 'register'
              ? 'Temporäres Konto konnte nicht angelegt werden.'
              : 'Anmeldung fehlgeschlagen.')
        );
        return;
      }

      onSuccess(data.token, data.user);
    } catch {
      setTempError('Verbindung zum Anmelde-Server fehlgeschlagen. Bitte erneut versuchen.');
    } finally {
      setTempLoading(false);
    }
  };

  const displayError = error || authError;

  const employeeCard = (
    <div className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-7 space-y-5 flex flex-col">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-amber-600 dark:text-amber-400">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>ZUGANG FÜR MITARBEITER · WIR. GEMEINSAM. FÜR KÖLN.</span>
          </div>
          <h1 className="font-display text-lg font-semibold text-slate-900 dark:text-white leading-snug">
            Berufsfeuerwehr Köln &amp; Unfallklinikum Köln
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {mode === 'register'
              ? 'Für feste Einsatzkräfte mit Dienstnummer. Melde dich an oder registriere dein Mitarbeiter-Konto.'
              : 'Melde dich mit deinem RP-Namen und Passwort an oder erstelle ein Mitarbeiter-Konto mit Dienstnummer.'}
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
            mode === 'login'
              ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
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
            mode === 'register'
              ? 'bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          Mitarbeiter-Konto erstellen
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
              Zuordnung <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setOrg('bf');
                  setError(null);
                }}
                className={`flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  org === 'bf'
                    ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-100 ring-1 ring-amber-500/60'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400 hover:dark:border-slate-600'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Building2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      org === 'bf' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  />
                  <span>Mitarbeiter BF</span>
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-tight">
                  Dual: Feuerwehr &amp; RD
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setOrg('bf_rd');
                  setError(null);
                }}
                className={`flex flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  org === 'bf_rd'
                    ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-100 ring-1 ring-sky-500/60'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400 hover:dark:border-slate-600'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <HeartPulse
                    className={`w-3.5 h-3.5 shrink-0 ${
                      org === 'bf_rd' ? 'text-sky-600 dark:text-sky-400' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  />
                  <span>Mitarbeiter BF-Rettungsdienst</span>
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-tight">
                  BF Köln · Nur Rettungsdienst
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
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400 hover:dark:border-slate-600'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <HeartPulse
                    className={`w-3.5 h-3.5 shrink-0 ${
                      org === 'ukk' ? 'text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  />
                  <span>Mitarbeiter UKK</span>
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-tight">
                  Unfallklinikum Köln
                </span>
              </button>
            </div>
          </div>
        )}

        <div className={mode === 'register' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              RP-Name {mode === 'register' && <span className="text-red-600 dark:text-red-400">*</span>}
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
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Dienstnummer <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <div className="relative">
                <Hash className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  required
                  minLength={1}
                  maxLength={24}
                  value={serviceNumber}
                  onChange={(e) => setServiceNumber(e.target.value)}
                  placeholder="z. B. 1042 oder BF-104"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-8 pr-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>
          )}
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
                placeholder={
                  org === 'ukk'
                    ? 'z. B. NotSan / Notarzt'
                    : org === 'bf_rd'
                    ? 'z. B. NotSan / Rettungssanitäter'
                    : 'z. B. Brandmeister'
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {org === 'ukk'
                  ? 'Standort / Wache (optional)'
                  : org === 'bf_rd'
                  ? 'Rettungswache / Wache (optional)'
                  : 'Wache (optional)'}
              </label>
              <input
                type="text"
                maxLength={64}
                value={station}
                onChange={(e) => setStation(e.target.value)}
                placeholder={
                  org === 'ukk'
                    ? 'z. B. Unfallklinikum Köln'
                    : org === 'bf_rd'
                    ? 'z. B. Rettungswache 2'
                    : 'z. B. Feuerwache 2'
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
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
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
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
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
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
              ? 'Als Mitarbeiter anmelden'
              : 'Mitarbeiter-Konto erstellen'}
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
            className="text-slate-700 dark:text-slate-300 hover:text-amber-500 underline transition-colors"
          >
            Mit Google Cloud-Sync anmelden
          </button>
        </div>
      </div>
    </div>
  );

  const temporaryApplicantCard = (
    <div className="w-full rounded-xl border border-sky-300/90 dark:border-sky-800/80 bg-white dark:bg-slate-900 p-6 md:p-7 space-y-4 flex flex-col">
      <div className="space-y-1.5 border-b border-slate-200 dark:border-slate-800 pb-3.5">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-sky-600 dark:text-sky-400">
          <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
          <span>TEMPORÄRER ZUGANG · EINSTELLUNGSTEST</span>
        </div>
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white leading-snug">
          Bewerber-Zugang ohne Dienstnummer
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Wähle aus, ob du dich als <strong>Mitarbeiter BF</strong> (Dual: Feuerwehr &amp; RD · Test Berufsfeuerwehr), <strong>Mitarbeiter BF-Rettungsdienst</strong> (Test Rettungsdienst) oder <strong>Mitarbeiter UKK</strong> (Test Rettungsdienst) bewirbst. Mehrere Bewerber können sich gleichzeitig mit demselben Testzugang anmelden und jeweils den passenden Test unter ihrem eigenen Namen abgeben.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => {
            setTempMode('register');
            setTempError(null);
          }}
          className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
            tempMode === 'register'
              ? 'bg-sky-100 dark:bg-sky-950/80 text-sky-900 dark:text-sky-200'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          Temporäres Konto anlegen
        </button>
        <button
          type="button"
          onClick={() => {
            setTempMode('login');
            setTempError(null);
          }}
          className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
            tempMode === 'login'
              ? 'bg-sky-100 dark:bg-sky-950/80 text-sky-900 dark:text-sky-200'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          Temporär anmelden
        </button>
      </div>

      {tempError && (
        <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-800 dark:text-red-200">
          {tempError}
        </div>
      )}

      <form onSubmit={handleTemporarySubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
            Zuordnung / Einstellungstest <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setTempOrg('bf')}
              className={`flex flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                tempOrg === 'bf'
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-100 ring-1 ring-amber-500/60'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <Building2 className="w-3.5 h-3.5 shrink-0" />
                <span>Mitarbeiter BF</span>
              </span>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-tight">
                Dual · Test Berufsfeuerwehr
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTempOrg('bf_rd')}
              className={`flex flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                tempOrg === 'bf_rd'
                  ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-100 ring-1 ring-sky-500/60'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <HeartPulse className="w-3.5 h-3.5 shrink-0" />
                <span>Mitarbeiter BF-Rettungsdienst</span>
              </span>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-tight">
                BF RD · Test Rettungsdienst
              </span>
            </button>
            <button
              type="button"
              onClick={() => setTempOrg('ukk')}
              className={`flex flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                tempOrg === 'ukk'
                  ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-100 ring-1 ring-rose-500/60'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400 dark:hover:border-slate-600'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <HeartPulse className="w-3.5 h-3.5 shrink-0" />
                <span>Mitarbeiter UKK</span>
              </span>
              <span className="text-[11px] text-slate-600 dark:text-slate-400 leading-tight">
                UKK · Test Rettungsdienst
              </span>
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            RP-Name (Bewerber) <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={64}
            value={tempRpName}
            onChange={(e) => setTempRpName(e.target.value)}
            placeholder="z. B. Max Mustermann"
            autoComplete="username"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>

        <div className={tempMode === 'register' ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : ''}>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Passwort <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              type="password"
              required
              minLength={6}
              maxLength={128}
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
              placeholder="Mind. 6 Zeichen"
              autoComplete={tempMode === 'login' ? 'current-password' : 'new-password'}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {tempMode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Bestätigen <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <input
                type="password"
                required
                minLength={6}
                maxLength={128}
                value={tempConfirmPassword}
                onChange={(e) => setTempConfirmPassword(e.target.value)}
                placeholder="Wiederholen"
                autoComplete="new-password"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={tempLoading}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-xs font-semibold text-white transition-colors"
        >
          {tempMode === 'register' ? (
            <ClipboardCheck className="w-4 h-4" />
          ) : (
            <LogIn className="w-4 h-4" />
          )}
          <span>
            {tempLoading
              ? 'Bitte warten...'
              : tempMode === 'register'
              ? tempTrack === 'rettungsdienst'
                ? 'Temporären Zugang (Test Rettungsdienst) erstellen'
                : 'Temporären Zugang (Test Berufsfeuerwehr) erstellen'
              : tempTrack === 'rettungsdienst'
              ? 'Zum Test Rettungsdienst anmelden'
              : 'Zum Test Berufsfeuerwehr anmelden'}
          </span>
        </button>
      </form>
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

        <main className="flex-1 flex items-center justify-center py-6">
          <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {employeeCard}
            {temporaryApplicantCard}
          </div>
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
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch my-auto py-4">
        {employeeCard}
        {temporaryApplicantCard}
      </div>
    </div>
  );
};
