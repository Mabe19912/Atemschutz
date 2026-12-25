import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Film,
  Gift,
  Link2,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Settings2,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  UserPlus,
  Users,
  Video,
} from 'lucide-react';
import type { DutyUser, RpUser } from './RpLoginModal';
import { isAdminOrHigher, isOwnerRole } from '../types/sg1AndExams';
import {
  RAFFLE_BUDGET_PRESETS,
  type RaffleBudgetPreset,
  type RaffleEntry,
  type RafflePrize,
  type RaffleState,
} from '../types/raffle';

interface CommunityRaffleBoardProps {
  rpToken: string;
  rpUser: RpUser;
  registeredUsers: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  refreshSignal: number;
}

const RANK_BADGES = ['1. Platz', '2. Platz', '3. Platz', '4. Platz', '5. Platz'];
const MAX_CLIENT_CLIP_BYTES = 20 * 1024 * 1024;

function formatEur(value: number): string {
  return Number.isInteger(value) ? `${value} €` : `${value.toFixed(2).replace('.', ',')} €`;
}

function formatFileSizeMb(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function extractSafeYouTubeId(urlStr: string): string | null {
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.replace('/', '').trim();
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.endsWith('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const shortsMatch = u.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{11})/);
      if (shortsMatch) return shortsMatch[1];
    }
    return null;
  } catch {
    return null;
  }
}

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafePrizeImageSrc(raw?: string): boolean {
  if (!raw) return false;
  if (raw.startsWith('/assets/') && !raw.includes('..')) return true;
  return isSafeHttpsUrl(raw);
}

// Authentifizierter Video-Player für direkt hochgeladene Clips (lädt via Bearer-Header, niemals Token in der URL!)
const AuthenticatedClipVideo: React.FC<{
  clipUrl: string;
  rpToken: string;
  title: string;
}> = ({ clipUrl, rpToken, title }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (activeUrlRef.current) {
        URL.revokeObjectURL(activeUrlRef.current);
        activeUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
    setBlobUrl(null);
    setError(null);
  }, [clipUrl]);

  const handleLoadAndPlay = async () => {
    if (loading || blobUrl) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(clipUrl, {
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      if (!res.ok) {
        setError('Clip konnte nicht geladen werden.');
        return;
      }
      const blob = await res.blob();
      const nextUrl = URL.createObjectURL(blob);
      activeUrlRef.current = nextUrl;
      setBlobUrl(nextUrl);
    } catch {
      setError('Verbindungsfehler beim Laden des Clips.');
    } finally {
      setLoading(false);
    }
  };

  if (blobUrl) {
    return (
      <video
        src={blobUrl}
        controls
        autoPlay
        playsInline
        className="w-full h-44 rounded-lg bg-black object-contain"
        aria-label={title}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => void handleLoadAndPlay()}
      disabled={loading}
      className="w-full h-36 rounded-lg border border-slate-700/80 bg-gradient-to-br from-slate-900 via-indigo-950/70 to-slate-950 hover:border-amber-400/70 flex flex-col items-center justify-center gap-2 text-slate-200 transition-colors"
    >
      <span className="w-11 h-11 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 flex items-center justify-center">
        <Play className="w-5 h-5 ml-0.5" />
      </span>
      <span className="text-xs font-semibold text-white">
        {loading ? 'Video wird geladen…' : 'Video abspielen'}
      </span>
      {error && <span className="text-[10px] text-red-400">{error}</span>}
    </button>
  );
};

export const CommunityRaffleBoard: React.FC<CommunityRaffleBoardProps> = ({
  rpToken,
  rpUser,
  registeredUsers,
  refreshSignal,
}) => {
  const canManage = isAdminOrHigher(rpUser.role) && !rpUser.isTemporary;
  const isOwnerViewer = isOwnerRole(rpUser.role) && !rpUser.isTemporary;

  const [raffle, setRaffle] = useState<RaffleState | null>(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(true);

  // Clip-Einreichung: Link ist Standard (primär), Datei-Upload optional
  const [clipMode, setClipMode] = useState<'link' | 'upload'>('link');
  const [clipTitleInput, setClipTitleInput] = useState('');
  const [clipUrlInput, setClipUrlInput] = useState('');
  const [uploadingClip, setUploadingClip] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Einladungen
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);
  const [copiedInviteMsg, setCopiedInviteMsg] = useState(false);
  const [selectedInviterId, setSelectedInviterId] = useState('');
  const [claimingInvite, setClaimingInvite] = useState(false);

  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Admin / Auslosungs-Zustand
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSubtitle, setDraftSubtitle] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftQuestionPrompt, setDraftQuestionPrompt] = useState('');
  const [draftEndsAtLabel, setDraftEndsAtLabel] = useState('');
  const [draftRequireInvite, setDraftRequireInvite] = useState(true);
  const [draftRequireClip, setDraftRequireClip] = useState(true);
  const [draftPrizes, setDraftPrizes] = useState<RafflePrize[]>([]);
  const [savingConfig, setSavingConfig] = useState(false);
  const [drawingStep, setDrawingStep] = useState<string | null>(null);
  const [confirmResetMode, setConfirmResetMode] = useState<'redraw' | 'new_round' | null>(null);
  const [copiedDiscord, setCopiedDiscord] = useState(false);

  const showTempMessage = useCallback((type: 'ok' | 'err', text: string) => {
    setFeedbackMsg({ type, text });
    window.setTimeout(() => {
      setFeedbackMsg((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  }, []);

  const loadRaffle = useCallback(
    async (silent = false) => {
      if (!rpToken) return;
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/raffle', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { raffle?: RaffleState };
        if (data.raffle) {
          setRaffle(data.raffle);
          const own = data.raffle.entries.find((e) => e.userId === rpUser.id);
          if (own) {
            setClipTitleInput((prev) => (prev === '' ? own.clipTitle || own.answer : prev));
            if (own.clipKind === 'link' && own.clipUrl) {
              setClipUrlInput((prev) => (prev === '' ? own.clipUrl : prev));
            }
          }
        }
      } catch {
        // ignore transient network errors
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [rpToken, rpUser.id]
  );

  useEffect(() => {
    void loadRaffle(false);
  }, [loadRaffle]);

  useEffect(() => {
    if (refreshSignal > 0) {
      void loadRaffle(true);
    }
  }, [refreshSignal, loadRaffle]);

  const personalInviteUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return `${window.location.origin}/?ref=${encodeURIComponent(rpUser.id)}`;
  }, [rpUser.id]);

  const myEntry = useMemo(
    () => raffle?.entries.find((e) => e.userId === rpUser.id) ?? null,
    [raffle, rpUser.id]
  );

  const myWin = useMemo(
    () => raffle?.winners.find((w) => w.userId === rpUser.id) ?? null,
    [raffle, rpUser.id]
  );

  const myInvitedColleagues = useMemo(
    () => raffle?.invites.filter((inv) => inv.inviterUserId === rpUser.id) ?? [],
    [raffle, rpUser.id]
  );

  const myClaimedInviter = useMemo(
    () => raffle?.invites.find((inv) => inv.invitedUserId === rpUser.id) ?? null,
    [raffle, rpUser.id]
  );

  const getInviteCountForUser = useCallback(
    (uid: string) => raffle?.invites.filter((inv) => inv.inviterUserId === uid).length ?? 0,
    [raffle]
  );

  const isEntryQualified = useCallback(
    (entry: RaffleEntry): boolean => {
      if (!raffle) return false;
      if (raffle.requireInvite && getInviteCountForUser(entry.userId) < 1) return false;
      if (raffle.requireClip && entry.clipKind === 'none') return false;
      return true;
    },
    [raffle, getInviteCountForUser]
  );

  const qualifiedCount = useMemo(() => {
    if (!raffle) return 0;
    return raffle.entries.filter(isEntryQualified).length;
  }, [raffle, isEntryQualified]);

  const myInviteDone = !raffle?.requireInvite || myInvitedColleagues.length >= 1;
  const myClipDone = !raffle?.requireClip || Boolean(myEntry && myEntry.clipKind !== 'none');
  const myFullyQualified = Boolean(myEntry) && myInviteDone && myClipDone;
  const canSeeAllClips = Boolean(raffle?.viewerCanSeeClips) && isOwnerViewer;

  const selectableInviters = useMemo(() => {
    return registeredUsers
      .filter((u) => u.id !== rpUser.id && u.rpName && u.rpName.trim().length > 0)
      .sort((a, b) => a.rpName.localeCompare(b.rpName, 'de'));
  }, [registeredUsers, rpUser.id]);

  const openAdminEditor = () => {
    if (!raffle) return;
    setDraftTitle(raffle.title);
    setDraftSubtitle(raffle.subtitle);
    setDraftDescription(raffle.description);
    setDraftQuestionPrompt(raffle.questionPrompt);
    setDraftEndsAtLabel(raffle.endsAtLabel);
    setDraftRequireInvite(raffle.requireInvite);
    setDraftRequireClip(raffle.requireClip);
    setDraftPrizes(raffle.prizes.map((p) => ({ ...p, highlights: p.highlights ? [...p.highlights] : undefined })));
    setConfirmResetMode(null);
    setShowAdminPanel((v) => !v);
  };

  const handleCopyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(personalInviteUrl);
      setCopiedInviteLink(true);
      window.setTimeout(() => setCopiedInviteLink(false), 2500);
    } catch {
      showTempMessage('err', 'Zwischenablage nicht verfügbar.');
    }
  };

  const handleCopyPersonalDiscordInvite = async () => {
    const p1 = raffle?.prizes[0]?.label || '3 Monate Discord Nitro';
    const p2 = raffle?.prizes[1]?.label || '';
    const text = [
      `🎁 **BF Köln & UKK Köln Gewinnspiel 2026!**`,
      `🏆 **1. Platz:** ${p1}`,
      ...(p2 ? [`🚒 **2. Platz:** ${p2}`] : []),
      `Schau mal über meinen persönlichen Link auf unserer BF-/UKK-Seite vorbei und logg dich kurz ein (oder registriere dich):`,
      personalInviteUrl,
      `Damit zählt meine Einladung – und du kannst direkt selbst deinen witzigsten Clip aus 2026 als Link einsenden (Clips sieht nur Werner Prinz privat)! 🚒🚑🎬`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedInviteMsg(true);
      window.setTimeout(() => setCopiedInviteMsg(false), 2500);
    } catch {
      showTempMessage('err', 'Zwischenablage nicht verfügbar.');
    }
  };

  const handleClaimManualInviter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInviterId || claimingInvite) return;
    setClaimingInvite(true);
    try {
      const res = await fetch('/api/raffle/claim-invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ inviterUserId: selectedInviterId }),
      });
      const data = (await res.json()) as {
        raffle?: RaffleState;
        inviterName?: string;
        alreadyClaimed?: boolean;
        error?: string;
      };
      if (!res.ok || !data.raffle) {
        showTempMessage('err', data.error || 'Einladung konnte nicht bestätigt werden.');
        return;
      }
      setRaffle(data.raffle);
      setSelectedInviterId('');
      showTempMessage(
        'ok',
        data.alreadyClaimed
          ? 'Deine Einladung war bereits hinterlegt.'
          : `Einladung von ${data.inviterName || 'deinem Kollegen'} wurde bestätigt!`
      );
    } catch {
      showTempMessage('err', 'Verbindungsfehler beim Bestätigen.');
    } finally {
      setClaimingInvite(false);
    }
  };

  const handleUploadClipFile = async (file: File) => {
    if (!rpToken || uploadingClip) return;
    if (file.size > MAX_CLIENT_CLIP_BYTES) {
      showTempMessage(
        'err',
        'Die Videodatei ist größer als 20 MB. Sende deinen Clip einfach über „Clip-Link senden“ (z. B. Medal.tv, YouTube oder Streamable).'
      );
      return;
    }
    const allowedMime =
      file.type === 'video/mp4' ||
      file.type === 'video/webm' ||
      file.type === 'video/quicktime' ||
      /\.(mp4|webm|mov)$/i.test(file.name);
    if (!allowedMime) {
      showTempMessage('err', 'Bitte wähle eine MP4-, WebM- oder MOV-Videodatei aus.');
      return;
    }

    setUploadingClip(true);
    try {
      const titleToSend =
        clipTitleInput.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 100);
      const res = await fetch('/api/raffle/upload-clip', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${rpToken}`,
          'Content-Type': file.type || 'video/mp4',
          'X-Clip-Title': encodeURIComponent(titleToSend),
        },
        body: file,
      });
      const data = (await res.json()) as { raffle?: RaffleState; error?: string };
      if (!res.ok || !data.raffle) {
        showTempMessage('err', data.error || 'Video-Upload fehlgeschlagen.');
        return;
      }
      setRaffle(data.raffle);
      setClipTitleInput(titleToSend);
      showTempMessage(
        'ok',
        'Dein Clip 2026 wurde privat eingereicht (nur für Werner Prinz sichtbar)!'
      );
    } catch {
      showTempMessage('err', 'Verbindungsfehler beim Video-Upload.');
    } finally {
      setUploadingClip(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSaveClipLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rpToken || submitting) return;
    const trimmedUrl = clipUrlInput.trim();
    if (!trimmedUrl) {
      showTempMessage(
        'err',
        'Bitte füge einen HTTPS-Link zu deinem Clip ein (z. B. Medal.tv, YouTube, Streamable oder Twitch).'
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/raffle/enter', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          clipTitle: clipTitleInput.trim(),
          answer: clipTitleInput.trim(),
          clipUrl: trimmedUrl,
        }),
      });
      const data = (await res.json()) as { raffle?: RaffleState; error?: string };
      if (!res.ok || !data.raffle) {
        showTempMessage('err', data.error || 'Clip-Link konnte nicht gespeichert werden.');
        return;
      }
      setRaffle(data.raffle);
      showTempMessage(
        'ok',
        'Dein Clip-Link wurde privat eingereicht (nur für Werner Prinz sichtbar)!'
      );
    } catch {
      showTempMessage('err', 'Verbindungsfehler beim Speichern.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleOwnerFavorite = async (targetUserId: string) => {
    if (!rpToken || !canSeeAllClips) return;
    try {
      const res = await fetch(`/api/raffle/entries/${encodeURIComponent(targetUserId)}/like`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { raffle?: RaffleState };
      if (res.ok && data.raffle) {
        setRaffle(data.raffle);
      }
    } catch {
      // ignore
    }
  };

  const handleWithdraw = async () => {
    if (!rpToken || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch('/api/raffle/enter', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { raffle?: RaffleState; error?: string };
      if (!res.ok || !data.raffle) {
        showTempMessage('err', data.error || 'Austragen fehlgeschlagen.');
        return;
      }
      setRaffle(data.raffle);
      setClipTitleInput('');
      setClipUrlInput('');
      showTempMessage('ok', 'Dein Clip-Eintrag wurde entfernt.');
    } catch {
      showTempMessage('err', 'Verbindungsfehler beim Entfernen.');
    } finally {
      setSubmitting(false);
    }
  };

  const applyBudgetPreset = (preset: RaffleBudgetPreset) => {
    setDraftPrizes(
      preset.prizes.map((p) => ({
        ...p,
        highlights: p.highlights ? [...p.highlights] : undefined,
      }))
    );
    if (preset.id === 'nitro_and_elw1') {
      setDraftTitle('Gewinnspiel 2026: 3 Monate Nitro & FiveM ELW1!');
      setDraftSubtitle('BF Köln & UKK Köln · 1 Kollegen einladen & Clip-Link 2026 einsenden');
      setDraftRequireInvite(true);
      setDraftRequireClip(true);
    } else {
      setDraftSubtitle(
        `${formatEur(preset.budgetEur)} Gesamtbudget · Exklusiv für BF Köln & UKK Köln`
      );
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rpToken || savingConfig) return;
    setSavingConfig(true);
    try {
      const cleanedPrizes = draftPrizes
        .map((p, idx) => ({
          ...p,
          rank: idx + 1,
          label: p.label.trim(),
          description: p.description.trim(),
          valueEur: Number.isFinite(Number(p.valueEur)) ? Math.max(0, Number(p.valueEur)) : 0,
        }))
        .filter((p) => p.label.length > 0);
      const res = await fetch('/api/raffle/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          title: draftTitle.trim(),
          subtitle: draftSubtitle.trim(),
          description: draftDescription.trim(),
          questionPrompt: draftQuestionPrompt.trim(),
          endsAtLabel: draftEndsAtLabel.trim(),
          requireInvite: draftRequireInvite,
          requireClip: draftRequireClip,
          prizes: cleanedPrizes,
        }),
      });
      const data = (await res.json()) as { raffle?: RaffleState; error?: string };
      if (!res.ok || !data.raffle) {
        showTempMessage('err', data.error || 'Einstellungen konnten nicht gespeichert werden.');
        return;
      }
      setRaffle(data.raffle);
      setShowAdminPanel(false);
      showTempMessage('ok', 'Gewinnspiel-Einstellungen gespeichert!');
    } catch {
      showTempMessage('err', 'Verbindungsfehler beim Speichern.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleToggleOpenClosed = async () => {
    if (!raffle || !rpToken || savingConfig) return;
    const nextStatus = raffle.status === 'open' ? 'closed' : 'open';
    setSavingConfig(true);
    try {
      const res = await fetch('/api/raffle/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as { raffle?: RaffleState; error?: string };
      if (!res.ok || !data.raffle) {
        showTempMessage('err', data.error || 'Status konnte nicht geändert werden.');
        return;
      }
      setRaffle(data.raffle);
      showTempMessage(
        'ok',
        nextStatus === 'open'
          ? 'Teilnahme ist wieder geöffnet.'
          : 'Teilnahme geschlossen – bereit zur Auslosung!'
      );
    } catch {
      showTempMessage('err', 'Verbindungsfehler.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRunDraw = async (includeUnqualified = false) => {
    if (!raffle || !rpToken || drawingStep) return;
    const eligibleCount = includeUnqualified ? raffle.entries.length : qualifiedCount;
    if (eligibleCount === 0) {
      showTempMessage(
        'err',
        includeUnqualified
          ? 'Noch keine Teilnehmer eingetragen.'
          : 'Noch kein Teilnehmer hat beide Bedingungen erfüllt (1 Kollegen einladen + Clip 2026 einreichen).'
      );
      return;
    }
    setDrawingStep('Qualifizierte Lose werden gemischt…');
    window.setTimeout(() => setDrawingStep('Glücksfee zieht Platz 1 & Platz 2…'), 850);
    window.setTimeout(async () => {
      try {
        const res = await fetch('/api/raffle/draw', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify({ includeUnqualified }),
        });
        const data = (await res.json()) as { raffle?: RaffleState; error?: string };
        if (!res.ok || !data.raffle) {
          showTempMessage('err', data.error || 'Auslosung fehlgeschlagen.');
        } else {
          setRaffle(data.raffle);
          setShowAdminPanel(false);
          showTempMessage('ok', 'Gewinner fair ausgelost!');
        }
      } catch {
        showTempMessage('err', 'Verbindungsfehler bei der Auslosung.');
      } finally {
        setDrawingStep(null);
      }
    }, 1800);
  };

  const handleReset = async (mode: 'redraw' | 'new_round') => {
    if (!rpToken || savingConfig) return;
    setSavingConfig(true);
    try {
      const res = await fetch('/api/raffle/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ mode }),
      });
      const data = (await res.json()) as { raffle?: RaffleState; error?: string };
      if (!res.ok || !data.raffle) {
        showTempMessage('err', data.error || 'Zurücksetzen fehlgeschlagen.');
        return;
      }
      setRaffle(data.raffle);
      setConfirmResetMode(null);
      showTempMessage(
        'ok',
        mode === 'new_round'
          ? 'Neue Gewinnspiel-Runde gestartet (Lostopf & Einladungen geleert).'
          : 'Ziehung zurückgesetzt – alle Teilnehmer & Clips bleiben erhalten.'
      );
    } catch {
      showTempMessage('err', 'Verbindungsfehler.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRemoveEntry = async (userId: string) => {
    if (!rpToken || !canManage) return;
    try {
      const res = await fetch(`/api/raffle/entries/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const data = (await res.json()) as { raffle?: RaffleState };
      if (res.ok && data.raffle) {
        setRaffle(data.raffle);
      }
    } catch {
      // ignore
    }
  };

  const handleCopyDiscordPost = async () => {
    if (!raffle) return;
    const portalOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const prizeLines = raffle.prizes
      .map(
        (p) =>
          `• **${p.rank}. Platz:** ${p.label}${p.description ? ` — ${p.description}` : ''}${
            p.productUrl ? ` (${p.productUrl})` : ''
          }`
      )
      .join('\n');

    const text =
      raffle.status === 'drawn' && raffle.winners.length > 0
        ? [
            `🎉🏆 **GEWINNER-BEKANNTGABE: ${raffle.title}** 🏆🎉`,
            '',
            `Vielen Dank an alle Kolleginnen & Kollegen der Berufsfeuerwehr Köln & des Unfallklinikums Köln für eure Einladungen und genialen 2026-Clips! Der Zufallsgenerator hat entschieden:`,
            '',
            ...raffle.winners.map(
              (w) =>
                `🏅 **${w.rank}. Platz (${w.prizeLabel}):** **${w.rpName}** (${
                  w.org === 'ukk' ? 'UKK Köln' : 'BF Köln'
                })`
            ),
            '',
            `Herzlichen Glückwunsch! Bitte meldet euch kurz bei **Werner Prinz** zur Übergabe (Discord Nitro / CFX Keymaster für den ELW1)! 🎁🚒✨`,
          ].join('\n')
        : [
            `🎁🔥 **${raffle.title}** 🔥🎁`,
            '',
            `Wir pushen gemeinsam unsere BF- & UKK-Seite – Werner Prinz verlost gleich **${raffle.prizes.length} starke Preise**:`,
            prizeLines,
            '',
            `**So einfach bist du im Lostopf:**`,
            `1️⃣ Melde dich im BF-/UKK-Portal an: ${portalOrigin}`,
            `2️⃣ **Lade mindestens 1 weiteren Kollegen** von BF Köln oder UKK Köln über deinen persönlichen Einladungslink auf der Startseite ein!`,
            `3️⃣ **Sende deinen witzigsten Clip aus 2026 als Link ein** (z. B. Medal.tv, YouTube, Streamable) – deine Einsendung ist **privat** und nur für Werner Prinz sichtbar! 🔒🎬`,
            '',
            `⏰ **Teilnahmeschluss:** ${raffle.endsAtLabel}`,
            `Viel Glück an alle Kolleginnen & Kollegen! 🚒🚑✨`,
          ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedDiscord(true);
      window.setTimeout(() => setCopiedDiscord(false), 2600);
    } catch {
      showTempMessage('err', 'Zwischenablage nicht verfügbar.');
    }
  };

  if (loading || !raffle) {
    return null;
  }

  const draftBudgetSum = draftPrizes.reduce(
    (sum, p) => sum + (Number.isFinite(Number(p.valueEur)) ? Math.max(0, Number(p.valueEur)) : 0),
    0
  );

  // Für Inhaber: Favoriten zuerst, dann neueste; für andere: Qualifizierte zuerst, dann alphabetisch
  const sortedEntries = [...raffle.entries].sort((a, b) => {
    if (canSeeAllClips) {
      const favDiff = (b.likedByUserIds?.length || 0) - (a.likedByUserIds?.length || 0);
      if (favDiff !== 0) return favDiff;
      return b.enteredAt.localeCompare(a.enteredAt);
    }
    const qualDiff = Number(isEntryQualified(b)) - Number(isEntryQualified(a));
    if (qualDiff !== 0) return qualDiff;
    return a.rpName.localeCompare(b.rpName, 'de');
  });

  return (
    <section
      className="rounded-xl border border-indigo-500/50 bg-white dark:bg-slate-900 shadow-lg overflow-hidden"
      aria-label="Community-Gewinnspiel"
    >
      {/* Kopfzeile */}
      <div className="px-4 py-3 bg-gradient-to-r from-indigo-900 via-purple-900 to-amber-700 text-white flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-3 min-w-0 text-left flex-1 group"
        >
          <span className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/55 flex items-center justify-center shrink-0">
            <Gift className="w-5 h-5 text-amber-200" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-sm sm:text-base font-bold tracking-tight text-white truncate">
                {raffle.title}
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-[11px] font-extrabold uppercase tracking-wide shrink-0">
                {raffle.prizes.length} Preise
              </span>
              {raffle.status === 'open' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/25 border border-emerald-300/40 text-emerald-100 text-[11px] font-semibold">
                  Offen
                </span>
              )}
              {raffle.status === 'closed' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/25 border border-amber-300/40 text-amber-100 text-[11px] font-semibold">
                  Auslosung folgt
                </span>
              )}
              {raffle.status === 'drawn' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-300/25 border border-amber-200/50 text-amber-100 text-[11px] font-semibold">
                  Gewinner gezogen
                </span>
              )}
            </div>
            <p className="text-xs text-indigo-100/90 mt-0.5 truncate">
              {qualifiedCount} qualifiziert · {raffle.entries.filter((e) => e.clipKind !== 'none').length}{' '}
              Clips eingereicht · {raffle.invites.length} Einladungen
              {raffle.endsAtLabel ? ` · Schluss: ${raffle.endsAtLabel}` : ''}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {raffle.status !== 'drawn' && (
            <span
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                myFullyQualified
                  ? 'bg-emerald-500/25 border-emerald-300/50 text-emerald-100'
                  : 'bg-slate-950/35 border-white/20 text-amber-200'
              }`}
            >
              {myFullyQualified ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Voll qualifiziert!</span>
                </>
              ) : (
                <span>
                  {(myInviteDone ? 1 : 0) + (myClipDone ? 1 : 0)}/2 Schritte erledigt
                </span>
              )}
            </span>
          )}
          {canManage && (
            <button
              type="button"
              onClick={openAdminEditor}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950/40 hover:bg-slate-950/65 border border-white/20 text-xs font-semibold text-white transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Verwalten</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Gewinnspiel einklappen' : 'Gewinnspiel ausklappen'}
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-950/35 hover:bg-slate-950/55 border border-white/20 text-white transition-colors"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-4 sm:p-5 space-y-5">
          {feedbackMsg && (
            <div
              className={`rounded-lg px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2 border ${
                feedbackMsg.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700 text-red-800 dark:text-red-200'
              }`}
            >
              <span>{feedbackMsg.text}</span>
              <button
                type="button"
                onClick={() => setFeedbackMsg(null)}
                className="underline shrink-0"
              >
                OK
              </button>
            </div>
          )}

          {/* Spannungs-Anzeige während der Ziehung */}
          {drawingStep && (
            <div className="rounded-xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-5 text-center space-y-2 animate-pulse">
              <Sparkles className="w-8 h-8 text-amber-500 mx-auto" />
              <div className="font-display text-base font-bold text-amber-900 dark:text-amber-200">
                {drawingStep}
              </div>
              <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                Serverseitige Zufallsziehung läuft…
              </p>
            </div>
          )}

          {/* Beschreibung */}
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {raffle.description}
          </p>

          {/* Preise-Übersicht (Platz 1: 3 Monate Discord Nitro · Platz 2: FiveM ELW1 von Lenand®) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {raffle.prizes.map((prize) => {
              const hasImg = isSafePrizeImageSrc(prize.imageUrl);
              const hasProductLink = isSafeHttpsUrl(prize.productUrl);
              const isFirst = prize.rank === 1;

              return (
                <div
                  key={prize.id}
                  className={`rounded-xl border overflow-hidden flex flex-col justify-between ${
                    isFirst
                      ? 'border-amber-400/70 bg-gradient-to-br from-indigo-950 via-purple-950/90 to-slate-950 text-white shadow-md'
                      : 'border-red-500/45 bg-gradient-to-br from-slate-900 via-slate-900 to-red-950/60 text-white shadow-md'
                  }`}
                >
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-extrabold uppercase tracking-wide ${
                          isFirst
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-red-500 text-white'
                        }`}
                      >
                        {isFirst ? <Trophy className="w-3.5 h-3.5" /> : <Car className="w-3.5 h-3.5" />}
                        <span>{RANK_BADGES[prize.rank - 1] || `${prize.rank}. Platz`}</span>
                      </span>
                      {prize.valueEur > 0 && (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white/10 text-amber-200 border border-white/15">
                          Wert ca. {formatEur(prize.valueEur)}
                        </span>
                      )}
                    </div>

                    <div className={hasImg ? 'grid grid-cols-1 sm:grid-cols-12 gap-3 items-center' : 'space-y-2'}>
                      {hasImg && (
                        <div className="sm:col-span-5 rounded-lg overflow-hidden border border-white/15 bg-black/50">
                          <img
                            src={prize.imageUrl}
                            alt={prize.label}
                            className="w-full h-36 sm:h-32 object-cover"
                            loading="lazy"
                          />
                        </div>
                      )}
                      <div className={hasImg ? 'sm:col-span-7 space-y-1.5' : 'space-y-2'}>
                        <h3 className="font-display text-sm sm:text-base font-bold text-white leading-snug">
                          {prize.label}
                        </h3>
                        {prize.description && (
                          <p className="text-xs text-slate-200/90 leading-relaxed">
                            {prize.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {prize.highlights && prize.highlights.length > 0 && (
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                        {prize.highlights.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-1.5 text-[11px] text-slate-200/95"
                          >
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {hasProductLink && (
                    <div className="px-4 py-2.5 bg-black/30 border-t border-white/10 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-300">
                        Exklusiv für FiveM Server (CFX Keymaster)
                      </span>
                      <a
                        href={prize.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 hover:text-amber-200 underline underline-offset-2 shrink-0"
                      >
                        <span>Produkt bei Lenand®</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Gewinner-Podium (wenn ausgelost) */}
          {raffle.status === 'drawn' && raffle.winners.length > 0 && (
            <div className="rounded-xl border-2 border-amber-400/70 bg-gradient-to-b from-amber-50 via-white to-amber-50/40 dark:from-amber-950/40 dark:via-slate-900 dark:to-slate-950 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" />
                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-amber-100">
                    Herzlichen Glückwunsch an unsere Gewinner!
                  </h3>
                </div>
                {raffle.drawnBy && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Ausgelost von {raffle.drawnBy}
                  </span>
                )}
              </div>

              {myWin && (
                <div className="rounded-lg bg-emerald-600 text-white px-4 py-2.5 text-xs sm:text-sm font-bold flex items-center gap-2 shadow">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    Du hast Platz {myWin.rank} gewonnen ({myWin.prizeLabel})! Melde dich kurz bei Werner Prinz für die Übergabe.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {raffle.winners.map((winner) => (
                  <div
                    key={`${winner.prizeId}_${winner.userId}`}
                    className={`rounded-xl border p-4 space-y-1.5 ${
                      winner.rank === 1
                        ? 'border-amber-400 bg-amber-50/90 dark:bg-amber-950/50 shadow-md'
                        : 'border-red-300 dark:border-red-800/70 bg-white dark:bg-slate-900/90 shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                        {RANK_BADGES[winner.rank - 1] || `${winner.rank}. Platz`}
                      </span>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded bg-indigo-500/20 text-indigo-800 dark:text-indigo-200 truncate">
                        {winner.prizeLabel}
                      </span>
                    </div>
                    <div className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      {winner.rpName}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {winner.org === 'ukk' ? 'UKK Köln' : 'BF Köln'}
                      {winner.userRank ? ` · ${winner.userRank}` : ''}
                      {typeof winner.invitedCount === 'number'
                        ? ` · ${winner.invitedCount} eingeladene Kollegen`
                        : ''}
                    </div>
                    {canSeeAllClips && winner.clipTitle && (
                      <p className="text-xs italic text-slate-700 dark:text-slate-200 pt-1">
                        Clip 2026 (nur Inhaber sichtbar): „{winner.clipTitle}“
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2-Schritte-Qualifikation (wenn offen) */}
          {raffle.status === 'open' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* SCHRITT 1: 1 BF- oder UKK-Mitarbeiter einladen */}
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  myInviteDone
                    ? 'border-emerald-400/70 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-indigo-300/70 dark:border-indigo-800/80 bg-indigo-50/40 dark:bg-indigo-950/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {myInviteDone ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    ) : (
                      <Circle className="w-5 h-5 text-indigo-500 shrink-0" />
                    )}
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                        Schritt 1 · Seite pushen
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        1 BF- oder UKK-Mitarbeiter einladen
                      </h3>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${
                      myInviteDone
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {myInvitedColleagues.length}/1 eingeladen
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Teile deinen persönlichen Link im Discord oder per Nachricht. Sobald sich ein Kollege von BF oder UKK darüber anmeldet oder registriert, zählt deine Einladung automatisch!
                </p>

                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={personalInviteUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label="Dein persönlicher Einladungslink"
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopyInviteLink()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shrink-0 transition-colors"
                    >
                      {copiedInviteLink ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Kopiert</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Link</span>
                        </>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCopyPersonalDiscordInvite()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-400/60 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-xs font-semibold text-indigo-700 dark:text-indigo-200 transition-colors"
                  >
                    {copiedInviteMsg ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Einladungstext für Discord kopiert!</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Fertige Discord-Einladung mit deinem Link kopieren</span>
                      </>
                    )}
                  </button>
                </div>

                {myInvitedColleagues.length > 0 && (
                  <div className="rounded-lg bg-emerald-100/70 dark:bg-emerald-950/40 border border-emerald-300/60 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
                    <div className="font-bold flex items-center gap-1.5">
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Deine bestätigten Einladungen:</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {myInvitedColleagues.map((inv) => (
                        <span
                          key={inv.invitedUserId}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/80 dark:bg-slate-900/80 text-[11px] font-semibold"
                        >
                          {inv.invitedName} ({inv.invitedOrg === 'ukk' ? 'UKK' : 'BF'})
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {!myClaimedInviter ? (
                  <form
                    onSubmit={(e) => void handleClaimManualInviter(e)}
                    className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5"
                  >
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      Wurdest du von einem Kollegen eingeladen? (1× bestätigbar)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={selectedInviterId}
                        onChange={(e) => setSelectedInviterId(e.target.value)}
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="">Kollegen auswählen…</option>
                        {selectableInviters.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.rpName}
                            {u.rank ? ` (${u.rank})` : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        disabled={!selectedInviterId || claimingInvite}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 font-bold text-xs disabled:opacity-50 shrink-0"
                      >
                        {claimingInvite ? '…' : 'Bestätigen'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    Eingeladen von{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {myClaimedInviter.inviterName}
                    </strong>{' '}
                    (bestätigt).
                  </div>
                )}
              </div>

              {/* SCHRITT 2: Witzigsten Clip aus 2026 als Link senden (primär) oder optional hochladen */}
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  myClipDone
                    ? 'border-emerald-400/70 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-amber-300/70 dark:border-amber-800/80 bg-amber-50/40 dark:bg-amber-950/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {myClipDone ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    ) : (
                      <Circle className="w-5 h-5 text-amber-500 shrink-0" />
                    )}
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                        Schritt 2 · Clip-Einsendung 2026
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Deinen witzigsten Clip aus 2026 als Link senden
                      </h3>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${
                      myClipDone
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {myClipDone ? 'Eingereicht' : 'Offen'}
                  </span>
                </div>

                {/* Datenschutz-Hinweis: Nur Inhaber Werner Prinz kann Clips sehen */}
                <div className="rounded-lg border border-indigo-300/60 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-2 flex items-start gap-2 text-[11px] text-indigo-900 dark:text-indigo-200">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-300 shrink-0 mt-0.5" />
                  <span>
                    <strong>Privat &amp; geschützt:</strong> Eingereichte Clips sind nicht öffentlich – ausschließlich{' '}
                    <strong>Werner Prinz (Inhaber)</strong> kann deinen Clip öffnen und ansehen.
                  </span>
                </div>

                {/* Modus-Auswahl: Clip-Link (Standard) oder Video-Datei (optional) */}
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setClipMode('link')}
                    className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-bold transition-colors ${
                      clipMode === 'link'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Clip-Link senden</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setClipMode('upload')}
                    className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-bold transition-colors ${
                      clipMode === 'upload'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Videodatei (optional)</span>
                  </button>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    {raffle.questionPrompt || 'Kurzer Titel / Hinweis zu deinem Clip 2026:'}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={clipTitleInput}
                    onChange={(e) => setClipTitleInput(e.target.value)}
                    placeholder="z. B. HLF fliegt über den Kreisel 😂"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                </div>

                {clipMode === 'link' ? (
                  <form onSubmit={(e) => void handleSaveClipLink(e)} className="space-y-2">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Clip-Link (Medal.tv, YouTube, Streamable, Twitch, Google Drive …):
                      </label>
                      <input
                        type="url"
                        required
                        maxLength={500}
                        value={clipUrlInput}
                        onChange={(e) => setClipUrlInput(e.target.value)}
                        placeholder="https://medal.tv/... oder https://youtube.com/... oder https://streamable.com/..."
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs shadow disabled:opacity-60"
                    >
                      <Film className="w-4 h-4" />
                      <span>
                        {submitting
                          ? 'Speichere…'
                          : myEntry?.clipKind === 'link'
                          ? 'Clip-Link aktualisieren'
                          : 'Clip-Link privat einsenden'}
                      </span>
                    </button>
                  </form>
                ) : (
                  <div className="space-y-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadClipFile(f);
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingClip}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full rounded-lg border-2 border-dashed border-amber-400/75 bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-slate-800/80 px-4 py-3 text-center transition-colors disabled:opacity-60"
                    >
                      <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-900 dark:text-amber-200">
                        <Upload className="w-4 h-4 text-amber-500" />
                        <span>
                          {uploadingClip
                            ? 'Video wird hochgeladen…'
                            : myEntry?.clipKind === 'upload'
                            ? 'Neues Video auswählen (ersetzt aktuellen Clip)'
                            : 'MP4 / WebM / MOV auswählen (max. 20 MB)'}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Empfohlen für größere Clips: einfach oben auf „Clip-Link senden“ wechseln
                      </div>
                    </button>
                  </div>
                )}

                {myEntry && myEntry.clipKind !== 'none' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-100/70 dark:bg-emerald-950/40 border border-emerald-300/60 dark:border-emerald-800 px-3 py-1.5 text-[11px] text-emerald-900 dark:text-emerald-200">
                    <div className="min-w-0 truncate font-medium">
                      Deine Einsendung: <strong>{myEntry.clipTitle || 'Dein Clip 2026'}</strong>
                      {myEntry.clipSizeBytes ? ` (${formatFileSizeMb(myEntry.clipSizeBytes)})` : ''}
                      {myEntry.clipKind === 'link' && isSafeHttpsUrl(myEntry.clipUrl) && (
                        <>
                          {' · '}
                          <a
                            href={myEntry.clipUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline font-bold"
                          >
                            Link prüfen
                          </a>
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleWithdraw()}
                      className="text-red-700 dark:text-red-300 underline shrink-0"
                    >
                      Entfernen
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Gesamtstatus-Leiste für den eigenen Account */}
          {raffle.status === 'open' && (
            <div
              className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                myFullyQualified
                  ? 'border-emerald-400/70 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-100'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {myFullyQualified ? (
                  <>
                    <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      Perfekt, {rpUser.rpName}! Beide Bedingungen sind erfüllt – dein Los für Platz 1 (3 Monate Nitro) &amp; Platz 2 (FiveM ELW1) ist sicher im Lostopf!
                    </span>
                  </>
                ) : (
                  <>
                    <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>
                      Sobald beide Haken grün sind (1 eingeladener Kollege + dein Clip-Link 2026), bist du automatisch für Platz 1 &amp; Platz 2 qualifiziert.
                    </span>
                  </>
                )}
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => void handleCopyDiscordPost()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-indigo-400/50 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-[11px] font-semibold text-indigo-700 dark:text-indigo-200 transition-colors shrink-0"
                >
                  {copiedDiscord ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Discord-Text kopiert!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Discord-Ankündigung kopieren</span>
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {/* EXKLUSIVE CLIP-ANSICHT NUR FÜR INHABER (WERNER PRINZ) vs. DATENSCHUTZ-TEILNEHMERLISTE FÜR ALLE ANDEREN */}
          {canSeeAllClips ? (
            <div className="space-y-3 rounded-xl border border-amber-400/60 bg-amber-50/35 dark:bg-amber-950/15 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-amber-100">
                  <Eye className="w-4 h-4 text-amber-500" />
                  <span>
                    Eingereichte Clips 2026 ({sortedEntries.length} Einträge · {qualifiedCount}{' '}
                    voll qualifiziert)
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-800 dark:text-amber-200 text-[10px] font-extrabold uppercase tracking-wide">
                    <Lock className="w-3 h-3" />
                    Nur für Inhaber sichtbar
                  </span>
                </div>
                {raffle.status === 'drawn' && (
                  <button
                    type="button"
                    onClick={() => void handleCopyDiscordPost()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-indigo-400/50 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-[11px] font-semibold text-indigo-700 dark:text-indigo-200 transition-colors"
                  >
                    {copiedDiscord ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Gewinnertext kopiert!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Discord-Gewinnertext kopieren</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {sortedEntries.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-4 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                  Noch keine Clips eingereicht – sobald Kollegen ihre Links senden, erscheinen sie privat hier für dich.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {sortedEntries.map((entry) => {
                    const invCount = getInviteCountForUser(entry.userId);
                    const qualified = isEntryQualified(entry);
                    const isFavorite = entry.likedByUserIds.includes(rpUser.id);
                    const ytId =
                      entry.clipKind === 'link' ? extractSafeYouTubeId(entry.clipUrl) : null;

                    return (
                      <div
                        key={entry.userId}
                        className={`rounded-xl border p-3 space-y-2.5 flex flex-col justify-between ${
                          qualified
                            ? 'border-emerald-400/60 bg-white dark:bg-slate-950/90'
                            : 'border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {entry.rpName}
                                <span className="ml-1.5 text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                                  {entry.org === 'ukk' ? 'UKK' : 'BF'}
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 truncate mt-0.5">
                                {entry.clipTitle || entry.answer || 'Clip 2026'}
                              </div>
                            </div>
                            {raffle.status !== 'drawn' && (
                              <button
                                type="button"
                                onClick={() => void handleRemoveEntry(entry.userId)}
                                title="Eintrag entfernen"
                                aria-label={`${entry.rpName} entfernen`}
                                className="text-slate-400 hover:text-red-500 p-0.5 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {entry.clipKind === 'upload' && entry.clipUrl ? (
                            <AuthenticatedClipVideo
                              clipUrl={entry.clipUrl}
                              rpToken={rpToken}
                              title={entry.clipTitle || `Clip von ${entry.rpName}`}
                            />
                          ) : entry.clipKind === 'link' && isSafeHttpsUrl(entry.clipUrl) ? (
                            ytId ? (
                              <div className="space-y-1.5">
                                <iframe
                                  title={entry.clipTitle || `YouTube-Clip von ${entry.rpName}`}
                                  src={`https://www.youtube-nocookie.com/embed/${ytId}`}
                                  className="w-full h-36 rounded-lg border-0 bg-black"
                                  allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                  loading="lazy"
                                />
                                <a
                                  href={entry.clipUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-300 hover:underline"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Direktlink öffnen</span>
                                </a>
                              </div>
                            ) : (
                              <a
                                href={entry.clipUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full h-32 rounded-lg border border-indigo-400/40 bg-gradient-to-br from-slate-900 via-indigo-950/70 to-slate-950 hover:border-amber-400/70 flex flex-col items-center justify-center gap-1.5 text-white px-3 text-center transition-colors"
                              >
                                <span className="w-9 h-9 rounded-full bg-indigo-500/30 border border-indigo-300/40 flex items-center justify-center">
                                  <ExternalLink className="w-4 h-4 text-amber-300" />
                                </span>
                                <span className="text-xs font-bold">Clip-Link ansehen</span>
                                <span className="text-[10px] text-indigo-200/80 truncate max-w-full">
                                  {(() => {
                                    try {
                                      return new URL(entry.clipUrl).hostname;
                                    } catch {
                                      return 'Externer Clip';
                                    }
                                  })()}
                                </span>
                              </a>
                            )
                          ) : (
                            <div className="h-20 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-[11px] text-slate-500 dark:text-slate-400">
                              Noch kein Clip eingereicht
                            </div>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
                            <span
                              className={`px-1.5 py-0.5 rounded ${
                                invCount >= 1
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {invCount >= 1 ? `✓ ${invCount} eingeladen` : '0/1 eingeladen'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded ${
                                qualified
                                  ? 'bg-amber-500/25 text-amber-800 dark:text-amber-300'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {qualified ? 'Im Lostopf' : 'Unvollständig'}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => void handleToggleOwnerFavorite(entry.userId)}
                            title="Privat als Favorit markieren"
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                              isFavorite
                                ? 'border-amber-400 bg-amber-500/20 text-amber-700 dark:text-amber-300'
                                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-amber-400'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${isFavorite ? 'fill-current' : ''}`} />
                            <span>{isFavorite ? 'Favorit' : 'Merken'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                  <Users className="w-4 h-4 text-amber-500" />
                  <span>
                    Lostopf &amp; Teilnehmer ({sortedEntries.length} Einträge · {qualifiedCount}{' '}
                    voll qualifiziert)
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Clips sind privat (nur Werner Prinz kann sie sehen)</span>
                </span>
              </div>

              {sortedEntries.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-4 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                  Noch keine Teilnehmer im Lostopf – lade einen Kollegen ein und sende deinen Clip-Link aus 2026!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {sortedEntries.map((entry) => {
                    const invCount = getInviteCountForUser(entry.userId);
                    const qualified = isEntryQualified(entry);
                    const isMe = entry.userId === rpUser.id;
                    return (
                      <div
                        key={entry.userId}
                        className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 ${
                          isMe
                            ? 'border-indigo-400/70 bg-indigo-50/50 dark:bg-indigo-950/30'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {entry.rpName}
                            {isMe && (
                              <span className="ml-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">
                                (Du)
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-1 text-[10px] font-bold">
                            <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase">
                              {entry.org === 'ukk' ? 'UKK' : 'BF'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded ${
                                invCount >= 1
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {invCount >= 1 ? `✓ ${invCount} eingeladen` : '0/1 eingeladen'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded ${
                                entry.clipKind !== 'none'
                                  ? 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {entry.clipKind !== 'none' ? '✓ Clip privat' : 'Kein Clip'}
                            </span>
                            {qualified && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-800 dark:text-amber-300">
                                Im Lostopf
                              </span>
                            )}
                          </div>
                        </div>

                        {canManage && raffle.status !== 'drawn' && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveEntry(entry.userId)}
                            title="Teilnehmer entfernen"
                            aria-label={`${entry.rpName} entfernen`}
                            className="text-slate-400 hover:text-red-500 p-1 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Admin- / Inhaber-Steuerung */}
          {canManage && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(drawingStep) || qualifiedCount === 0}
                    onClick={() => void handleRunDraw(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow transition-colors disabled:opacity-50"
                  >
                    <Trophy className="w-4 h-4" />
                    <span>
                      {raffle.status === 'drawn'
                        ? `Erneut auslosen (${qualifiedCount} qualifiziert)`
                        : `Auslosung starten (${qualifiedCount} qualifiziert)`}
                    </span>
                  </button>

                  {raffle.status !== 'drawn' && (
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={() => void handleToggleOpenClosed()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      {raffle.status === 'open' ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>Teilnahme schließen</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>Wieder öffnen</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={openAdminEditor}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-400/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-xs font-semibold text-amber-800 dark:text-amber-200 transition-colors"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    <span>{showAdminPanel ? 'Editor schließen' : 'Preise & Regeln bearbeiten'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {raffle.status === 'drawn' && (
                    <button
                      type="button"
                      onClick={() => setConfirmResetMode('redraw')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Ziehung zurücksetzen</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmResetMode('new_round')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-xs text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Neue Runde</span>
                  </button>
                </div>
              </div>

              {confirmResetMode && (
                <div className="rounded-lg border border-amber-400/70 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-amber-900 dark:text-amber-100 font-medium">
                    {confirmResetMode === 'new_round'
                      ? 'Wirklich eine neue Runde starten? Alle aktuellen Clips, Einladungen und Gewinner werden gelöscht.'
                      : 'Gewinner zurücksetzen und Teilnahme wieder öffnen? Alle Clips & Einladungen bleiben erhalten.'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleReset(confirmResetMode)}
                      className="px-3 py-1 rounded-md bg-red-600 hover:bg-red-500 text-white font-bold"
                    >
                      Bestätigen
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetMode(null)}
                      className="px-3 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                    >
                      Abbrechen
                    </button>
                  </div>
                </div>
              )}

              {showAdminPanel && (
                <form
                  onSubmit={(e) => void handleSaveConfig(e)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 space-y-4"
                >
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Schnellvorlagen:
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {RAFFLE_BUDGET_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyBudgetPreset(preset)}
                          className="text-left rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-500 px-3 py-2 transition-colors"
                        >
                          <div className="text-xs font-bold text-slate-900 dark:text-amber-200">
                            {preset.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {preset.tagline}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-800 dark:text-slate-200">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={draftRequireInvite}
                        onChange={(e) => setDraftRequireInvite(e.target.checked)}
                        className="rounded border-slate-400"
                      />
                      <span>Pflicht: Mind. 1 BF/UKK-Kollegen einladen</span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={draftRequireClip}
                        onChange={(e) => setDraftRequireClip(e.target.checked)}
                        className="rounded border-slate-400"
                      />
                      <span>Pflicht: Witzigsten Clip 2026 einreichen</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Titel
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Teilnahmeschluss (Anzeigetext)
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={draftEndsAtLabel}
                        onChange={(e) => setDraftEndsAtLabel(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Beschreibung
                      </label>
                      <textarea
                        rows={2}
                        maxLength={800}
                        value={draftDescription}
                        onChange={(e) => setDraftDescription(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Preise (Gesamtwert ca. {formatEur(draftBudgetSum)})
                      </span>
                      {draftPrizes.length < 10 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftPrizes((prev) => [
                              ...prev,
                              {
                                id: `prize_${Date.now()}`,
                                rank: prev.length + 1,
                                label: '5 € Wunschgutschein',
                                valueEur: 5,
                                description: 'Freie Wahl',
                              },
                            ])
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Platz hinzufügen</span>
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      {draftPrizes.map((prize, idx) => (
                        <div
                          key={prize.id}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2"
                        >
                          <span className="sm:col-span-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            required
                            maxLength={100}
                            value={prize.label}
                            onChange={(e) =>
                              setDraftPrizes((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, label: e.target.value } : p))
                              )
                            }
                            placeholder="Gewinn-Titel"
                            className="sm:col-span-4 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-900 dark:text-white"
                          />
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            step={0.5}
                            value={prize.valueEur}
                            onChange={(e) =>
                              setDraftPrizes((prev) =>
                                prev.map((p, i) =>
                                  i === idx ? { ...p, valueEur: Number(e.target.value) || 0 } : p
                                )
                              )
                            }
                            aria-label="Wert in Euro"
                            className="sm:col-span-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-white"
                          />
                          <input
                            type="text"
                            maxLength={220}
                            value={prize.description}
                            onChange={(e) =>
                              setDraftPrizes((prev) =>
                                prev.map((p, i) =>
                                  i === idx ? { ...p, description: e.target.value } : p
                                )
                              )
                            }
                            placeholder="Kurzbeschreibung"
                            className="sm:col-span-4 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-900 dark:text-white"
                          />
                          <div className="sm:col-span-1 flex justify-end">
                            {draftPrizes.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftPrizes((prev) => prev.filter((_, i) => i !== idx))
                                }
                                aria-label="Platz entfernen"
                                className="p-1 text-slate-400 hover:text-red-500"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAdminPanel(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200"
                    >
                      Abbrechen
                    </button>
                    <button
                      type="submit"
                      disabled={savingConfig}
                      className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs disabled:opacity-60"
                    >
                      {savingConfig ? 'Speichere…' : 'Änderungen speichern'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
