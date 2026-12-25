import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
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
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import type { DutyUser, RpUser } from './RpLoginModal';
import {
  getUserOrgBadgeClasses,
  getUserOrgLabel,
  getUserOrgShortLabel,
  isAdminOrHigher,
  isOwnerRole,
} from '../types/sg1AndExams';
import {
  RAFFLE_BUDGET_PRESETS,
  type RaffleBudgetPreset,
  type RaffleEntry,
  type RaffleInviteVerifyStatus,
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

function normalizeMatchText(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeBadgeText(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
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

  // Schritt 1: Neuen geworbenen Kollegen (Name + Dienstnummer) angeben
  const [invitedNameInput, setInvitedNameInput] = useState('');
  const [invitedBadgeInput, setInvitedBadgeInput] = useState('');
  const [savingColleague, setSavingColleague] = useState(false);
  const [copiedPortalLink, setCopiedPortalLink] = useState(false);

  // Schritt 2: Clip-Einreichung (Link ist Standard, Datei-Upload optional)
  const [clipMode, setClipMode] = useState<'link' | 'upload'>('link');
  const [clipTitleInput, setClipTitleInput] = useState('');
  const [clipUrlInput, setClipUrlInput] = useState('');
  const [uploadingClip, setUploadingClip] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
  const [verifyingUserId, setVerifyingUserId] = useState<string | null>(null);
  const adminEditorRef = useRef<HTMLFormElement | null>(null);
  const mutationSeqRef = useRef(0);

  const applyRaffleFromMutation = useCallback((next: RaffleState) => {
    mutationSeqRef.current += 1;
    setRaffle(next);
  }, []);

  const showTempMessage = useCallback((type: 'ok' | 'err', text: string) => {
    setFeedbackMsg({ type, text });
    window.setTimeout(() => {
      setFeedbackMsg((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  }, []);

  const loadRaffle = useCallback(
    async (silent = false) => {
      if (!rpToken) return;
      const startedMutationSeq = mutationSeqRef.current;
      if (!silent) setLoading(true);
      try {
        const res = await fetch('/api/raffle', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { raffle?: RaffleState };
        if (data.raffle) {
          // Ignore stale GET responses if a newer local mutation already completed while this GET was in flight
          if (mutationSeqRef.current !== startedMutationSeq) return;
          setRaffle((curr) => {
            if (!curr) return data.raffle!;
            const currTs = Date.parse(curr.updatedAt || '');
            const nextTs = Date.parse(data.raffle!.updatedAt || '');
            if (Number.isFinite(currTs) && Number.isFinite(nextTs) && nextTs < currTs) {
              return curr;
            }
            return data.raffle!;
          });
          const own = data.raffle.entries.find((e) => e.userId === rpUser.id);
          if (own) {
            setInvitedNameInput((prev) => (prev === '' ? own.invitedColleagueName || '' : prev));
            setInvitedBadgeInput((prev) => (prev === '' ? own.invitedColleagueBadge || '' : prev));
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

  const portalOriginUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return window.location.origin;
  }, []);

  const myEntry = useMemo(
    () => raffle?.entries.find((e) => e.userId === rpUser.id) ?? null,
    [raffle, rpUser.id]
  );

  const myWin = useMemo(
    () => raffle?.winners.find((w) => w.userId === rpUser.id) ?? null,
    [raffle, rpUser.id]
  );

  const hasEntryColleague = useCallback((entry: RaffleEntry): boolean => {
    if (typeof entry.invitedColleagueProvided === 'boolean') {
      return entry.invitedColleagueProvided;
    }
    return Boolean(entry.invitedColleagueName?.trim() && entry.invitedColleagueBadge?.trim());
  }, []);

  const isEntryQualified = useCallback(
    (entry: RaffleEntry, onlyApproved = false): boolean => {
      if (!raffle) return false;
      const hasColleague = hasEntryColleague(entry);
      if (raffle.requireInvite) {
        if (entry.inviteVerifyStatus === 'rejected') return false;
        if (onlyApproved) {
          if (entry.inviteVerifyStatus !== 'approved') return false;
        } else if (!hasColleague && entry.inviteVerifyStatus !== 'approved') {
          return false;
        }
      }
      if (raffle.requireClip) {
        if (entry.clipVerifyStatus === 'rejected') return false;
        if (onlyApproved) {
          if (entry.clipVerifyStatus !== 'approved') return false;
        } else if (entry.clipKind === 'none' && entry.clipVerifyStatus !== 'approved') {
          return false;
        }
      }
      if (!raffle.requireInvite && !raffle.requireClip) {
        if (entry.inviteVerifyStatus === 'rejected' || entry.clipVerifyStatus === 'rejected') {
          return false;
        }
        if (
          onlyApproved &&
          entry.inviteVerifyStatus !== 'approved' &&
          entry.clipVerifyStatus !== 'approved'
        ) {
          return false;
        }
      }
      return true;
    },
    [raffle, hasEntryColleague]
  );

  const qualifiedCount = useMemo(() => {
    if (!raffle) return 0;
    return raffle.entries.filter((e) => isEntryQualified(e, false)).length;
  }, [raffle, isEntryQualified]);

  const approvedQualifiedCount = useMemo(() => {
    if (!raffle) return 0;
    return raffle.entries.filter((e) => isEntryQualified(e, true)).length;
  }, [raffle, isEntryQualified]);

  const approvedInvitesCount = useMemo(() => {
    if (!raffle) return 0;
    return raffle.entries.filter((e) => e.inviteVerifyStatus === 'approved').length;
  }, [raffle]);

  const approvedClipsCount = useMemo(() => {
    if (!raffle) return 0;
    return raffle.entries.filter((e) => e.clipVerifyStatus === 'approved').length;
  }, [raffle]);

  const submittedClipsCount = useMemo(() => {
    if (!raffle) return 0;
    return raffle.entries.filter((e) => e.clipKind !== 'none').length;
  }, [raffle]);

  const myColleagueProvided = Boolean(myEntry && hasEntryColleague(myEntry));
  const myInviteRejected = myEntry?.inviteVerifyStatus === 'rejected';
  const myInviteApproved = myEntry?.inviteVerifyStatus === 'approved';
  const myClipRejected = myEntry?.clipVerifyStatus === 'rejected';
  const myClipApproved = myEntry?.clipVerifyStatus === 'approved';
  const myInviteDone =
    !raffle?.requireInvite || ((myColleagueProvided || myInviteApproved) && !myInviteRejected);
  const colleagueMissingForClip = Boolean(
    raffle?.requireInvite && !myColleagueProvided && !myInviteApproved
  );
  const myClipDone =
    !raffle?.requireClip ||
    Boolean(myEntry && (myEntry.clipKind !== 'none' || myClipApproved) && !myClipRejected);
  const myFullyQualified = Boolean(myEntry) && myInviteDone && myClipDone;
  const myFullyApproved =
    myFullyQualified &&
    (!raffle?.requireInvite || myInviteApproved) &&
    (!raffle?.requireClip || myClipApproved);
  const canSeeAllClips = isOwnerViewer && raffle?.viewerCanSeeClips !== false;

  // Hilfsfunktion für Werner Prinz: Prüft automatisch, ob ein Nutzer mit diesem Namen oder dieser Dienstnummer bereits im Portal registriert ist
  const findPortalRegistrationMatch = useCallback(
    (colleagueName: string, colleagueBadge: string) => {
      const normName = normalizeMatchText(colleagueName);
      const normBadge = normalizeBadgeText(colleagueBadge);
      if (!normName && !normBadge) return null;
      return (
        registeredUsers.find((u) => {
          const uName = normalizeMatchText(u.rpName || '');
          const uBadge = normalizeBadgeText(u.serviceNumber || '');
          if (normBadge && uBadge && uBadge === normBadge) return true;
          if (normName && uName && (uName === normName || uName.includes(normName))) return true;
          return false;
        }) || null
      );
    },
    [registeredUsers]
  );

  const openAdminEditor = () => {
    if (!raffle) return;
    const willOpen = !expanded || !showAdminPanel;
    if (willOpen) {
      setDraftTitle(raffle.title);
      setDraftSubtitle(raffle.subtitle);
      setDraftDescription(raffle.description);
      setDraftQuestionPrompt(raffle.questionPrompt);
      setDraftEndsAtLabel(raffle.endsAtLabel);
      setDraftRequireInvite(raffle.requireInvite);
      setDraftRequireClip(raffle.requireClip);
      setDraftPrizes(
        raffle.prizes.map((p) => ({
          ...p,
          highlights: p.highlights ? [...p.highlights] : undefined,
        }))
      );
      setConfirmResetMode(null);
      setExpanded(true);
      setShowAdminPanel(true);
      window.setTimeout(() => {
        adminEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    } else {
      setShowAdminPanel(false);
    }
  };

  const handleCopyPortalLink = async () => {
    try {
      await navigator.clipboard.writeText(portalOriginUrl);
      setCopiedPortalLink(true);
      window.setTimeout(() => setCopiedPortalLink(false), 2500);
    } catch {
      showTempMessage('err', 'Zwischenablage nicht verfügbar.');
    }
  };

  const handleSaveNewColleague = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rpToken || savingColleague) return;
    const trimmedName = invitedNameInput.trim();
    const trimmedBadge = invitedBadgeInput.trim();
    if (!trimmedName || !trimmedBadge) {
      showTempMessage(
        'err',
        'Bitte gib sowohl den vollständigen Namen als auch die Dienstnummer des neuen Kollegen an.'
      );
      return;
    }
    setSavingColleague(true);
    try {
      const res = await fetch('/api/raffle/enter', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          invitedColleagueName: trimmedName,
          invitedColleagueBadge: trimmedBadge,
        }),
      });
      const data = (await res.json()) as { raffle?: RaffleState; error?: string };
      if (!res.ok || !data.raffle) {
        showTempMessage('err', data.error || 'Angaben konnten nicht gespeichert werden.');
        return;
      }
      applyRaffleFromMutation(data.raffle);
      showTempMessage(
        'ok',
        'Neuer Kollege gespeichert! Schritt 2 (Video / Clip-Link einsenden) ist jetzt für dich freigeschaltet.'
      );
    } catch {
      showTempMessage('err', 'Verbindungsfehler beim Speichern.');
    } finally {
      setSavingColleague(false);
    }
  };

  const handleOwnerVerifyEntry = async (
    targetUserId: string,
    payload: {
      inviteStatus?: RaffleInviteVerifyStatus;
      clipStatus?: RaffleInviteVerifyStatus;
      approveAll?: boolean;
      rejectAll?: boolean;
    },
    successText: string
  ) => {
    if (!rpToken || !isOwnerViewer || verifyingUserId) return;
    setVerifyingUserId(targetUserId);
    try {
      const res = await fetch(
        `/api/raffle/entries/${encodeURIComponent(targetUserId)}/verify`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify(payload),
        }
      );
      const data = (await res.json()) as { raffle?: RaffleState; error?: string };
      if (!res.ok || !data.raffle) {
        showTempMessage('err', data.error || 'Prüfstatus konnte nicht gespeichert werden.');
        return;
      }
      applyRaffleFromMutation(data.raffle);
      showTempMessage('ok', successText);
    } catch {
      showTempMessage('err', 'Verbindungsfehler beim Speichern der Bestätigung.');
    } finally {
      setVerifyingUserId(null);
    }
  };

  const handleUploadClipFile = async (file: File) => {
    if (!rpToken || uploadingClip) return;
    if (colleagueMissingForClip) {
      showTempMessage(
        'err',
        'Pflicht: Bitte gib zuerst in Schritt 1 einen neuen Kollegen (Name & Dienstnummer) an und speichere ihn, bevor du ein Video einsendest.'
      );
      return;
    }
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
      applyRaffleFromMutation(data.raffle);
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
    if (colleagueMissingForClip) {
      showTempMessage(
        'err',
        'Pflicht: Bitte gib zuerst in Schritt 1 einen neuen Kollegen (Name & Dienstnummer) an und speichere ihn, bevor du ein Video einsendest.'
      );
      return;
    }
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
      applyRaffleFromMutation(data.raffle);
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
        applyRaffleFromMutation(data.raffle);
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
      applyRaffleFromMutation(data.raffle);
      setInvitedNameInput('');
      setInvitedBadgeInput('');
      setClipTitleInput('');
      setClipUrlInput('');
      showTempMessage('ok', 'Deine Teilnahme wurde entfernt.');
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
      setDraftSubtitle('BF Köln & UKK Köln · Neuen Kollegen werben (Name + Dienstnr.) & Clip-Link 2026');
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
      const normalizeOptionalHttpsUrl = (raw?: string): string | undefined => {
        const trimmed = (raw || '').trim();
        if (!trimmed) return undefined;
        if (/^https?:\/\//i.test(trimmed)) return trimmed;
        return `https://${trimmed}`;
      };
      const cleanedPrizes = draftPrizes
        .map((p, idx) => {
          const normalizedProductUrl = normalizeOptionalHttpsUrl(p.productUrl);
          const rawImage = (p.imageUrl || '').trim();
          const normalizedImageUrl = rawImage
            ? rawImage.startsWith('/assets/')
              ? rawImage
              : normalizeOptionalHttpsUrl(rawImage)
            : undefined;
          return {
            ...p,
            rank: idx + 1,
            label: p.label.trim(),
            description: p.description.trim(),
            valueEur: Number.isFinite(Number(p.valueEur)) ? Math.max(0, Number(p.valueEur)) : 0,
            productUrl: normalizedProductUrl,
            imageUrl: normalizedImageUrl,
          };
        })
        .filter((p) => p.label.length > 0);
      if (cleanedPrizes.length === 0) {
        showTempMessage('err', 'Bitte gib mindestens einen Gewinn an.');
        return;
      }
      const invalidProductPrize = cleanedPrizes.find(
        (p) => p.productUrl && !isSafeHttpsUrl(p.productUrl)
      );
      if (invalidProductPrize) {
        showTempMessage(
          'err',
          `Ungültiger Produktlink bei Platz ${invalidProductPrize.rank} – bitte eine gültige HTTPS-Adresse angeben.`
        );
        return;
      }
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
      applyRaffleFromMutation(data.raffle);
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
      applyRaffleFromMutation(data.raffle);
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

  const handleRunDraw = async (onlyApprovedInvites = false) => {
    if (!raffle || !rpToken || drawingStep) return;
    const eligibleCount = onlyApprovedInvites ? approvedQualifiedCount : qualifiedCount;
    if (eligibleCount === 0) {
      showTempMessage(
        'err',
        onlyApprovedInvites
          ? 'Noch kein Teilnehmer wurde von dir komplett bestätigt.'
          : 'Noch kein Teilnehmer ist für den Lostopf qualifiziert.'
      );
      return;
    }
    setDrawingStep('Qualifizierte Lose werden gemischt…');
    window.setTimeout(() => setDrawingStep('Glücksfee zieht die Gewinner…'), 850);
    window.setTimeout(async () => {
      try {
        const res = await fetch('/api/raffle/draw', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${rpToken}`,
          },
          body: JSON.stringify({ onlyApprovedInvites }),
        });
        const data = (await res.json()) as { raffle?: RaffleState; error?: string };
        if (!res.ok || !data.raffle) {
          showTempMessage('err', data.error || 'Auslosung fehlgeschlagen.');
        } else {
          applyRaffleFromMutation(data.raffle);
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
      applyRaffleFromMutation(data.raffle);
      setConfirmResetMode(null);
      showTempMessage(
        'ok',
        mode === 'new_round'
          ? 'Neue Gewinnspiel-Runde gestartet (Lostopf geleert).'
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
      const data = (await res.json()) as { raffle?: RaffleState; error?: string };
      if (res.ok && data.raffle) {
        applyRaffleFromMutation(data.raffle);
        showTempMessage('ok', 'Teilnehmer-Eintrag wurde entfernt.');
      } else {
        showTempMessage('err', data.error || 'Eintrag konnte nicht entfernt werden.');
      }
    } catch {
      showTempMessage('err', 'Verbindungsfehler beim Entfernen.');
    }
  };

  const handleCopyDiscordPost = async () => {
    if (!raffle) return;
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
            `Vielen Dank an alle Kolleginnen & Kollegen der Berufsfeuerwehr Köln & des Unfallklinikums Köln für eure Unterstützung und genialen 2026-Clips! Der Zufallsgenerator hat entschieden:`,
            '',
            ...raffle.winners.map(
              (w) =>
                `🏅 **${w.rank}. Platz (${w.prizeLabel}):** **${w.rpName}** (${getUserOrgLabel(
                  w.org
                )})`
            ),
            '',
            `Herzlichen Glückwunsch! Bitte meldet euch kurz bei **Werner Prinz** zur Übergabe (Discord Nitro / CFX Keymaster für den ELW1)! 🎁🚒✨`,
          ].join('\n')
        : [
            `🎁🔥 **${raffle.title}** 🔥🎁`,
            '',
            `Wir wollen **neue Kollegen** auf unser BF- & UKK-Portal holen – Werner Prinz verlost gleich **${raffle.prizes.length} starke Preise**:`,
            prizeLines,
            '',
            `**So einfach bist du im Lostopf:**`,
            `1️⃣ Melde dich im BF-/UKK-Portal an: ${portalOriginUrl}`,
            `2️⃣ **Hol einen NEUEN Kollegen** von BF Köln oder UKK Köln auf die Seite (es zählen nur neue Kollegen, keine bereits registrierten Nutzer!) und gib im Gewinnspiel **Name + Dienstnummer** des neuen Kollegen an – Werner Prinz prüft später, ob er sich angemeldet hat!`,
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

  const sortedEntries = [...raffle.entries].sort((a, b) => {
    if (canSeeAllClips) {
      const favDiff = (b.likedByUserIds?.length || 0) - (a.likedByUserIds?.length || 0);
      if (favDiff !== 0) return favDiff;
      return b.enteredAt.localeCompare(a.enteredAt);
    }
    const qualDiff = Number(isEntryQualified(b, false)) - Number(isEntryQualified(a, false));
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
              {qualifiedCount} im Lostopf · {approvedQualifiedCount} komplett bestätigt ·{' '}
              {approvedInvitesCount} Teilnehmer / {approvedClipsCount} Clips bestätigt ·{' '}
              {submittedClipsCount} Clips eingereicht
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
                  <span>{myFullyApproved ? 'Bestätigt im Lostopf!' : 'Eingereicht (In Prüfung)'}</span>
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                showAdminPanel && expanded
                  ? 'bg-amber-400 border-amber-300 text-slate-950'
                  : 'bg-slate-950/40 hover:bg-slate-950/65 border-white/20 text-white'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{showAdminPanel && expanded ? 'Editor schließen' : 'Bearbeiten'}</span>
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

          {/* Direkt sichtbarer Gewinnspiel-Editor für Inhaber/Admins */}
          {canManage && showAdminPanel && (
            <form
              ref={adminEditorRef}
              onSubmit={(e) => void handleSaveConfig(e)}
              className="rounded-xl border-2 border-amber-400/70 bg-slate-50 dark:bg-slate-950/90 p-4 space-y-4 shadow-md"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-amber-500" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-amber-200">
                    Gewinnspiel bearbeiten (Titel, Preise, Regeln &amp; Teilnahmeschluss)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdminPanel(false)}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white underline"
                >
                  Schließen
                </button>
              </div>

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
                  <span>Pflicht: Neuen BF/UKK-Kollegen (Name + Dienstnr.) angeben</span>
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
                    Titel *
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
                    Untertitel
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={draftSubtitle}
                    onChange={(e) => setDraftSubtitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    Beschreibung
                  </label>
                  <textarea
                    rows={3}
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
                            label: 'Neuer Gewinn',
                            valueEur: 5,
                            description: 'Kurzbeschreibung',
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-amber-500"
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
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <span className="sm:col-span-1 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                          {idx + 1}. Platz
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
                          className="sm:col-span-4 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          max={10000}
                          step="any"
                          value={prize.valueEur}
                          onChange={(e) =>
                            setDraftPrizes((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, valueEur: Number(e.target.value) || 0 } : p
                              )
                            )
                          }
                          aria-label="Wert in Euro"
                          placeholder="Wert €"
                          className="sm:col-span-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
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
                          className="sm:col-span-4 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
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
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          maxLength={500}
                          value={prize.productUrl || ''}
                          onChange={(e) =>
                            setDraftPrizes((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, productUrl: e.target.value } : p
                              )
                            )
                          }
                          placeholder="Produktlink (optional, https://...)"
                          className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-[11px] text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          maxLength={500}
                          value={prize.imageUrl || ''}
                          onChange={(e) =>
                            setDraftPrizes((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, imageUrl: e.target.value } : p
                              )
                            )
                          }
                          placeholder="Bild-URL (optional, https://... oder /assets/...)"
                          className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-[11px] text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAdminPanel(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow disabled:opacity-60"
                >
                  {savingConfig ? 'Speichere…' : 'Änderungen speichern'}
                </button>
              </div>
            </form>
          )}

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
                          isFirst ? 'bg-amber-400 text-slate-950' : 'bg-red-500 text-white'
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
                        {prize.productUrl?.toLowerCase().includes('lenand.com')
                          ? 'Exklusiv für FiveM Server (CFX Keymaster)'
                          : 'Offizieller Produktlink zum Gewinn'}
                      </span>
                      <a
                        href={prize.productUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-amber-300 hover:text-amber-200 underline underline-offset-2 shrink-0"
                      >
                        <span>
                          {prize.productUrl?.toLowerCase().includes('lenand.com')
                            ? 'Produkt bei Lenand®'
                            : 'Produkt ansehen'}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Gewinner-Podium */}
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
                      {getUserOrgLabel(winner.org)}
                      {winner.userRank ? ` · ${winner.userRank}` : ''}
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
              {/* SCHRITT 1: NEUEN BF- oder UKK-Kollegen werben (Name + Dienstnummer) */}
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  myInviteRejected
                    ? 'border-red-400/80 bg-red-50/50 dark:bg-red-950/20'
                    : myInviteDone
                    ? 'border-emerald-400/70 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-indigo-300/70 dark:border-indigo-800/80 bg-indigo-50/40 dark:bg-indigo-950/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {myInviteRejected ? (
                      <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                    ) : myInviteDone ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    ) : (
                      <Circle className="w-5 h-5 text-indigo-500 shrink-0" />
                    )}
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                        Schritt 1 · Neuen Kollegen werben
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Name &amp; Dienstnummer vom NEUEN Kollegen angeben
                      </h3>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${
                      myInviteRejected
                        ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                        : myInviteApproved
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : myColleagueProvided
                        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {myInviteRejected
                      ? 'Abgelehnt'
                      : myInviteApproved
                      ? 'Bestätigt'
                      : myColleagueProvided
                      ? 'In Prüfung'
                      : 'Offen'}
                  </span>
                </div>

                <div className="rounded-lg border border-amber-300/70 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/35 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-950 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>Wichtig:</strong> Es zählen ausschließlich <strong>neue Kollegen</strong> von BF Köln oder UKK Köln, die sich neu auf der Seite anmelden – keine bereits bestehenden Nutzer! Werner Prinz prüft später, ob sich der angegebene Kollege angemeldet hat.
                  </span>
                </div>

                <form onSubmit={(e) => void handleSaveNewColleague(e)} className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-7 space-y-1">
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Name des neuen Kollegen *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={invitedNameInput}
                        onChange={(e) => setInvitedNameInput(e.target.value)}
                        placeholder="z. B. Max Mustermann"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
                      />
                    </div>
                    <div className="sm:col-span-5 space-y-1">
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                        Dienstnummer *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={40}
                        value={invitedBadgeInput}
                        onChange={(e) => setInvitedBadgeInput(e.target.value)}
                        placeholder="z. B. BF-142 / UKK-28"
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingColleague}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow disabled:opacity-60 transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>
                      {savingColleague
                        ? 'Speichere…'
                        : myColleagueProvided
                        ? 'Neuen Kollegen aktualisieren'
                        : 'Neuen Kollegen angeben'}
                    </span>
                  </button>
                </form>

                {myEntry && myColleagueProvided && (
                  <div
                    className={`rounded-lg border px-3 py-2 text-[11px] space-y-0.5 ${
                      myInviteRejected
                        ? 'bg-red-100/70 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
                        : myInviteApproved
                        ? 'bg-emerald-100/70 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                        : 'bg-white/80 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <div className="font-bold">
                      Angegebener neuer Kollege: {myEntry.invitedColleagueName} (Dnr.{' '}
                      {myEntry.invitedColleagueBadge})
                    </div>
                    <div>
                      {myInviteApproved
                        ? '✓ Anmeldung wurde von Werner Prinz geprüft & bestätigt!'
                        : myInviteRejected
                        ? '✗ Nicht bestätigt – bitte prüfe, ob sich dein neuer Kollege wirklich angemeldet hat, oder korrigiere die Angaben.'
                        : '⏳ Status: In Prüfung – Werner Prinz prüft später, ob sich der Kollege angemeldet hat.'}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void handleCopyPortalLink()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-400/60 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-[11px] font-semibold text-indigo-700 dark:text-indigo-200 transition-colors"
                >
                  {copiedPortalLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Portal-Link kopiert – jetzt an den neuen Kollegen schicken!</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Portal-Link zum Weiterleiten an den neuen Kollegen kopieren</span>
                    </>
                  )}
                </button>
              </div>

              {/* SCHRITT 2: Witzigsten Clip aus 2026 als Link senden (primär) oder optional hochladen */}
              <div
                className={`rounded-xl border p-4 space-y-3 ${
                  myClipRejected
                    ? 'border-red-400/80 bg-red-50/50 dark:bg-red-950/20'
                    : colleagueMissingForClip
                    ? 'border-slate-300 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-900/60'
                    : myClipDone
                    ? 'border-emerald-400/70 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-amber-300/70 dark:border-amber-800/80 bg-amber-50/40 dark:bg-amber-950/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {myClipRejected ? (
                      <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                    ) : colleagueMissingForClip ? (
                      <Lock className="w-5 h-5 text-red-500 shrink-0" />
                    ) : myClipDone ? (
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
                      myClipRejected
                        ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                        : colleagueMissingForClip
                        ? 'bg-red-500/15 text-red-700 dark:text-red-300 border border-red-400/40'
                        : myClipApproved
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : myEntry && myEntry.clipKind !== 'none'
                        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {myClipRejected
                      ? 'Abgelehnt'
                      : colleagueMissingForClip
                      ? 'Gesperrt · Erst Schritt 1'
                      : myClipApproved
                      ? 'Bestätigt'
                      : myEntry && myEntry.clipKind !== 'none'
                      ? 'In Prüfung'
                      : 'Offen'}
                  </span>
                </div>

                {colleagueMissingForClip && (
                  <div className="rounded-lg border border-red-400/70 bg-red-50 dark:bg-red-950/40 px-3 py-2.5 flex items-start gap-2 text-xs text-red-900 dark:text-red-200">
                    <Lock className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Kollege angeben ist Pflicht:</strong> Ein Video kann erst eingesendet werden, wenn du links in <strong>Schritt 1</strong> Name &amp; Dienstnummer eines neuen Kollegen angegeben und gespeichert hast.
                    </span>
                  </div>
                )}

                <div className="rounded-lg border border-indigo-300/60 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-2 flex items-start gap-2 text-[11px] text-indigo-900 dark:text-indigo-200">
                  <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-300 shrink-0 mt-0.5" />
                  <span>
                    <strong>Privat &amp; geschützt:</strong> Eingereichte Clips sind nicht öffentlich – ausschließlich{' '}
                    <strong>Werner Prinz (Inhaber)</strong> kann deinen Clip öffnen und ansehen.
                  </span>
                </div>

                <div className={colleagueMissingForClip ? 'opacity-55 pointer-events-none select-none space-y-3' : 'space-y-3'}>
                  <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1">
                    <button
                      type="button"
                      disabled={colleagueMissingForClip}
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
                      disabled={colleagueMissingForClip}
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
                      disabled={colleagueMissingForClip}
                      value={clipTitleInput}
                      onChange={(e) => setClipTitleInput(e.target.value)}
                      placeholder="z. B. HLF fliegt über den Kreisel 😂"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 disabled:cursor-not-allowed"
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
                          disabled={colleagueMissingForClip}
                          maxLength={500}
                          value={clipUrlInput}
                          onChange={(e) => setClipUrlInput(e.target.value)}
                          placeholder="https://medal.tv/... oder https://youtube.com/... oder https://streamable.com/..."
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 disabled:cursor-not-allowed"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={colleagueMissingForClip || submitting}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-bold text-xs shadow disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {colleagueMissingForClip ? (
                          <Lock className="w-4 h-4" />
                        ) : (
                          <Film className="w-4 h-4" />
                        )}
                        <span>
                          {colleagueMissingForClip
                            ? 'Erst in Schritt 1 neuen Kollegen angeben'
                            : submitting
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
                        disabled={colleagueMissingForClip}
                        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadClipFile(f);
                        }}
                      />
                      <button
                        type="button"
                        disabled={colleagueMissingForClip || uploadingClip}
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full rounded-lg border-2 border-dashed border-amber-400/75 bg-white dark:bg-slate-900 hover:bg-amber-50 dark:hover:bg-slate-800/80 px-4 py-3 text-center transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-900 dark:text-amber-200">
                          {colleagueMissingForClip ? (
                            <Lock className="w-4 h-4 text-red-500" />
                          ) : (
                            <Upload className="w-4 h-4 text-amber-500" />
                          )}
                          <span>
                            {colleagueMissingForClip
                              ? 'Erst in Schritt 1 neuen Kollegen angeben'
                              : uploadingClip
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
                </div>

                {myEntry && (myEntry.clipKind !== 'none' || myClipApproved || myClipRejected) && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-[11px] ${
                      myClipRejected
                        ? 'bg-red-100/70 dark:bg-red-950/40 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
                        : myClipApproved
                        ? 'bg-emerald-100/70 dark:bg-emerald-950/40 border-emerald-300/60 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                        : 'bg-white/80 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="truncate font-medium">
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
                      <div>
                        {myClipApproved
                          ? '✓ Clip wurde von Werner Prinz geprüft & bestätigt!'
                          : myClipRejected
                          ? '✗ Clip abgelehnt – bitte reiche einen anderen Clip-Link oder eine neue Datei ein.'
                          : '⏳ Status: In Prüfung durch Werner Prinz.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleWithdraw()}
                      className="text-red-700 dark:text-red-300 underline shrink-0"
                    >
                      Teilnahme entfernen
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Gesamtstatus-Leiste */}
          {raffle.status === 'open' && (
            <div
              className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                myFullyQualified
                  ? 'border-emerald-400/70 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-100'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {myFullyApproved ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      Perfekt, {rpUser.rpName}! Teilnehmer &amp; Clip wurden von Werner Prinz bestätigt – dein Los ist sicher im Lostopf!
                    </span>
                  </>
                ) : myFullyQualified ? (
                  <>
                    <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>
                      Super, {rpUser.rpName}! Beide Angaben sind eingereicht – sobald Werner Prinz deinen neuen Kollegen &amp; Clip bestätigt hat, ist dein Los final freigegeben!
                    </span>
                  </>
                ) : (
                  <>
                    <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>
                      Gib zuerst Name &amp; Dienstnummer eines NEUEN Kollegen an und sende deinen Clip-Link 2026 ab, um im Lostopf zu landen.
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

          {/* EXKLUSIVE PRÜF- & CLIP-ANSICHT NUR FÜR INHABER (WERNER PRINZ) */}
          {canSeeAllClips ? (
            <div className="space-y-3 rounded-xl border border-amber-400/60 bg-amber-50/35 dark:bg-amber-950/15 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-amber-100">
                  <Eye className="w-4 h-4 text-amber-500" />
                  <span>
                    Inhaber-Prüfung &amp; Clips 2026 ({sortedEntries.length} Einträge)
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-800 dark:text-amber-200 text-[10px] font-extrabold uppercase tracking-wide">
                    <Lock className="w-3 h-3" />
                    Nur für Werner Prinz sichtbar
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

              {/* Live-Zählerleiste für sofortiges Feedback bei jeder Bestätigung */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Einträge gesamt
                  </div>
                  <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {sortedEntries.length}
                  </div>
                </div>
                <div className="rounded-lg border border-indigo-300/60 dark:border-indigo-800/70 bg-white dark:bg-slate-900 px-3 py-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-300">
                    Teilnehmer bestätigt
                  </div>
                  <div className="text-base font-extrabold text-indigo-700 dark:text-indigo-200 tabular-nums">
                    {approvedInvitesCount} / {sortedEntries.length}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-300/60 dark:border-amber-800/70 bg-white dark:bg-slate-900 px-3 py-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                    Clips bestätigt
                  </div>
                  <div className="text-base font-extrabold text-amber-700 dark:text-amber-200 tabular-nums">
                    {approvedClipsCount} / {sortedEntries.length}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-400/60 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/35 px-3 py-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                    Komplett bestätigt
                  </div>
                  <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-200 tabular-nums">
                    {approvedQualifiedCount}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 col-span-2 sm:col-span-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Im Lostopf
                  </div>
                  <div className="text-base font-extrabold text-slate-900 dark:text-white tabular-nums">
                    {qualifiedCount}
                  </div>
                </div>
              </div>

              {sortedEntries.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-4 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                  Noch keine Einsendungen vorhanden – sobald Teilnehmer ihren neuen Kollegen (Name + Dienstnummer) &amp; Clip-Link eintragen, prüfst du sie hier privat.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {sortedEntries.map((entry) => {
                    const hasColleague = hasEntryColleague(entry);
                    const qualified = isEntryQualified(entry, false);
                    const fullyApproved = isEntryQualified(entry, true);
                    const clipStatus = entry.clipVerifyStatus || 'pending';
                    const isFavorite = entry.likedByUserIds.includes(rpUser.id);
                    const ytId =
                      entry.clipKind === 'link' ? extractSafeYouTubeId(entry.clipUrl) : null;
                    const portalMatch = hasColleague
                      ? findPortalRegistrationMatch(
                          entry.invitedColleagueName,
                          entry.invitedColleagueBadge
                        )
                      : null;

                    return (
                      <div
                        key={entry.userId}
                        className={`rounded-xl border p-3 space-y-2.5 flex flex-col justify-between ${
                          entry.inviteVerifyStatus === 'rejected' || clipStatus === 'rejected'
                            ? 'border-red-400/60 bg-red-50/40 dark:bg-red-950/20'
                            : fullyApproved
                            ? 'border-emerald-400/70 bg-white dark:bg-slate-950/95'
                            : 'border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-950/70'
                        }`}
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {entry.rpName}
                                <span
                                  className={`ml-1.5 inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-mono ${getUserOrgBadgeClasses(
                                    entry.org
                                  )}`}
                                >
                                  {getUserOrgShortLabel(entry.org)}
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

                          {/* 1-Klick Komplett-Bestätigung für Teilnehmer & Clip */}
                          <button
                            type="button"
                            disabled={verifyingUserId === entry.userId}
                            onClick={() =>
                              void handleOwnerVerifyEntry(
                                entry.userId,
                                fullyApproved
                                  ? { inviteStatus: 'pending', clipStatus: 'pending' }
                                  : { approveAll: true },
                                fullyApproved
                                  ? `Bestätigung für ${entry.rpName} zurückgesetzt.`
                                  : `${entry.rpName} (Teilnehmer & Clip) komplett bestätigt!`
                              )
                            }
                            className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors disabled:opacity-60 ${
                              fullyApproved
                                ? 'bg-emerald-600 border-emerald-500 text-white hover:bg-emerald-700'
                                : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400/70 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {fullyApproved
                                ? 'Teilnehmer & Clip bestätigt (Klick zum Zurücksetzen)'
                                : 'Teilnehmer & Clip komplett bestätigen'}
                            </span>
                          </button>

                          {/* Geworbener neuer Kollege + Portal-Abgleich + Einzel-Bestätigung */}
                          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 p-2.5 space-y-1.5">
                            <div className="text-[10px] font-extrabold uppercase tracking-wide text-indigo-700 dark:text-indigo-300 flex items-center justify-between gap-1">
                              <span>Teilnehmer / Neuer Kollege</span>
                              <span
                                className={`px-1.5 py-0.5 rounded ${
                                  entry.inviteVerifyStatus === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    : entry.inviteVerifyStatus === 'rejected'
                                    ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                                    : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {entry.inviteVerifyStatus === 'approved'
                                  ? 'Bestätigt'
                                  : entry.inviteVerifyStatus === 'rejected'
                                  ? 'Abgelehnt'
                                  : 'Ungeprüft'}
                              </span>
                            </div>

                            {hasColleague ? (
                              <>
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                  {entry.invitedColleagueName}{' '}
                                  <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                    (Dnr. {entry.invitedColleagueBadge})
                                  </span>
                                </div>
                                <div
                                  className={`text-[10px] font-semibold flex items-center gap-1 ${
                                    portalMatch
                                      ? 'text-emerald-700 dark:text-emerald-300'
                                      : 'text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  {portalMatch ? (
                                    <>
                                      <UserCheck className="w-3.5 h-3.5 shrink-0" />
                                      <span>
                                        Im Portal registriert: {portalMatch.rpName}
                                        {portalMatch.serviceNumber
                                          ? ` (${portalMatch.serviceNumber})`
                                          : ''}
                                      </span>
                                    </>
                                  ) : (
                                    <>
                                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                      <span>Noch kein Konto im Portal gefunden</span>
                                    </>
                                  )}
                                </div>
                              </>
                            ) : (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                                Noch kein neuer Kollege angegeben
                              </div>
                            )}

                            <div className="flex items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                disabled={verifyingUserId === entry.userId}
                                onClick={() =>
                                  void handleOwnerVerifyEntry(
                                    entry.userId,
                                    {
                                      inviteStatus:
                                        entry.inviteVerifyStatus === 'approved'
                                          ? 'pending'
                                          : 'approved',
                                    },
                                    entry.inviteVerifyStatus === 'approved'
                                      ? `Teilnehmer-Status für ${entry.rpName} auf „Ungeprüft“ gesetzt.`
                                      : `Teilnehmer / Kollege von ${entry.rpName} bestätigt!`
                                  )
                                }
                                className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] font-bold border transition-colors disabled:opacity-60 ${
                                  entry.inviteVerifyStatus === 'approved'
                                    ? 'bg-emerald-600 border-emerald-500 text-white'
                                    : 'bg-white dark:bg-slate-950 border-emerald-400/70 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                <span>Bestätigen</span>
                              </button>
                              <button
                                type="button"
                                disabled={verifyingUserId === entry.userId}
                                onClick={() =>
                                  void handleOwnerVerifyEntry(
                                    entry.userId,
                                    {
                                      inviteStatus:
                                        entry.inviteVerifyStatus === 'rejected'
                                          ? 'pending'
                                          : 'rejected',
                                    },
                                    entry.inviteVerifyStatus === 'rejected'
                                      ? `Ablehnung für ${entry.rpName} aufgehoben.`
                                      : `Teilnehmer / Kollege von ${entry.rpName} abgelehnt.`
                                  )
                                }
                                className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] font-bold border transition-colors disabled:opacity-60 ${
                                  entry.inviteVerifyStatus === 'rejected'
                                    ? 'bg-red-600 border-red-500 text-white'
                                    : 'bg-white dark:bg-slate-950 border-red-400/70 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40'
                                }`}
                              >
                                <XCircle className="w-3 h-3" />
                                <span>Ablehnen</span>
                              </button>
                            </div>
                          </div>

                          {/* Privater Clip-Player / Link + Clip-Bestätigung */}
                          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 p-2.5 space-y-2">
                            <div className="text-[10px] font-extrabold uppercase tracking-wide text-amber-700 dark:text-amber-300 flex items-center justify-between gap-1">
                              <span>Eingereichter Clip 2026</span>
                              <span
                                className={`px-1.5 py-0.5 rounded ${
                                  clipStatus === 'approved'
                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                    : clipStatus === 'rejected'
                                    ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                                    : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {clipStatus === 'approved'
                                  ? 'Clip bestätigt'
                                  : clipStatus === 'rejected'
                                  ? 'Clip abgelehnt'
                                  : 'Clip ungeprüft'}
                              </span>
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
                                    referrerPolicy="no-referrer"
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
                                  className="w-full h-24 rounded-lg border border-indigo-400/40 bg-gradient-to-br from-slate-900 via-indigo-950/70 to-slate-950 hover:border-amber-400/70 flex flex-col items-center justify-center gap-1.5 text-white px-3 text-center transition-colors"
                                >
                                  <span className="w-7 h-7 rounded-full bg-indigo-500/30 border border-indigo-300/40 flex items-center justify-center">
                                    <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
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
                              <div className="h-14 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-[11px] text-slate-500 dark:text-slate-400">
                                Noch kein Clip eingereicht
                              </div>
                            )}

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={verifyingUserId === entry.userId}
                                onClick={() =>
                                  void handleOwnerVerifyEntry(
                                    entry.userId,
                                    {
                                      clipStatus:
                                        clipStatus === 'approved' ? 'pending' : 'approved',
                                    },
                                    clipStatus === 'approved'
                                      ? `Clip-Status für ${entry.rpName} auf „Ungeprüft“ gesetzt.`
                                      : `Clip von ${entry.rpName} bestätigt!`
                                  )
                                }
                                className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] font-bold border transition-colors disabled:opacity-60 ${
                                  clipStatus === 'approved'
                                    ? 'bg-emerald-600 border-emerald-500 text-white'
                                    : 'bg-white dark:bg-slate-950 border-emerald-400/70 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                <span>Clip bestätigen</span>
                              </button>
                              <button
                                type="button"
                                disabled={verifyingUserId === entry.userId}
                                onClick={() =>
                                  void handleOwnerVerifyEntry(
                                    entry.userId,
                                    {
                                      clipStatus:
                                        clipStatus === 'rejected' ? 'pending' : 'rejected',
                                    },
                                    clipStatus === 'rejected'
                                      ? `Clip-Ablehnung für ${entry.rpName} aufgehoben.`
                                      : `Clip von ${entry.rpName} abgelehnt.`
                                  )
                                }
                                className={`flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded text-[11px] font-bold border transition-colors disabled:opacity-60 ${
                                  clipStatus === 'rejected'
                                    ? 'bg-red-600 border-red-500 text-white'
                                    : 'bg-white dark:bg-slate-950 border-red-400/70 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40'
                                }`}
                              >
                                <XCircle className="w-3 h-3" />
                                <span>Clip ablehnen</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              fullyApproved
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : qualified
                                ? 'bg-amber-500/25 text-amber-800 dark:text-amber-300'
                                : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {fullyApproved
                              ? '✓ Komplett bestätigt'
                              : qualified
                              ? 'Im Lostopf (offen)'
                              : 'Nicht qualifiziert'}
                          </span>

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
                    im Lostopf)
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Clips &amp; Werbedaten sind privat (nur Werner Prinz kann sie prüfen)</span>
                </span>
              </div>

              {sortedEntries.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-4 py-4 text-xs text-slate-500 dark:text-slate-400 text-center">
                  Noch keine Teilnehmer im Lostopf – gib deinen neuen Kollegen (Name + Dienstnummer) an und sende deinen Clip-Link aus 2026!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {sortedEntries.map((entry) => {
                    const hasColleague = hasEntryColleague(entry);
                    const qualified = isEntryQualified(entry, false);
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
                            <span
                              className={`px-1.5 py-0.5 rounded border ${getUserOrgBadgeClasses(
                                entry.org
                              )}`}
                            >
                              {getUserOrgShortLabel(entry.org)}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded ${
                                entry.inviteVerifyStatus === 'approved'
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : entry.inviteVerifyStatus === 'rejected'
                                  ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                                  : hasColleague
                                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {entry.inviteVerifyStatus === 'approved'
                                ? '✓ Kollege bestätigt'
                                : entry.inviteVerifyStatus === 'rejected'
                                ? '✗ Nicht bestätigt'
                                : hasColleague
                                ? '⏳ Kollege in Prüfung'
                                : 'Kein Kollege'}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded ${
                                entry.clipVerifyStatus === 'approved'
                                  ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                  : entry.clipVerifyStatus === 'rejected'
                                  ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                                  : entry.clipKind !== 'none'
                                  ? 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300'
                                  : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {entry.clipVerifyStatus === 'approved'
                                ? '✓ Clip bestätigt'
                                : entry.clipVerifyStatus === 'rejected'
                                ? '✗ Clip abgelehnt'
                                : entry.clipKind !== 'none'
                                ? '⏳ Clip privat'
                                : 'Kein Clip'}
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
                  {canSeeAllClips && (
                    <button
                      type="button"
                      disabled={Boolean(drawingStep) || approvedQualifiedCount === 0}
                      onClick={() => void handleRunDraw(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow transition-colors disabled:opacity-50"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>
                        Nur bestätigte auslosen ({approvedQualifiedCount})
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={Boolean(drawingStep) || qualifiedCount === 0}
                    onClick={() => void handleRunDraw(false)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold shadow transition-colors disabled:opacity-50 ${
                      canSeeAllClips && approvedQualifiedCount > 0
                        ? 'border border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    <Trophy className="w-4 h-4" />
                    <span>
                      {raffle.status === 'drawn'
                        ? `Erneut auslosen (${qualifiedCount} im Lostopf)`
                        : `Auslosung starten (${qualifiedCount} im Lostopf)`}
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
                      ? 'Wirklich eine neue Runde starten? Alle aktuellen Einsendungen, Clips und Gewinner werden gelöscht.'
                      : 'Gewinner zurücksetzen und Teilnahme wieder öffnen? Alle Einsendungen & Clips bleiben erhalten.'}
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
            </div>
          )}
        </div>
      )}
    </section>
  );
};
