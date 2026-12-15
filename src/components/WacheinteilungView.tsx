import React, { useMemo, useState } from 'react';
import {
  Check,
  Network,
  Printer,
  RefreshCw,
  RotateCcw,
  Shield,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  LEVEL_1_DIREKTION,
  LEVEL_2_EINSATZLEITUNG,
  LEVEL_3_FUEHRUNGSUNTERSTUETZUNG,
  LEVEL_4_UNITS,
  type VestColor,
  type WatchRosterAssignment,
  type WatchRosterState,
  type WatchSlotDefinition,
  type WatchUnitBranch,
} from '../data/watchRosterStructure';
import type { DutyUser, RpUser } from './RpLoginModal';

interface WacheinteilungViewProps {
  roster: WatchRosterState;
  loading: boolean;
  rpUser: RpUser | null;
  clockedInUsers: DutyUser[];
  registeredUsers: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  onAssignSlot: (payload: {
    slotId: string;
    userId: string;
    name: string;
    rank: string;
    note: string;
  }) => Promise<string | null>;
  onUpdateMeta: (meta: {
    watchGroup?: string;
    shiftLabel?: string;
    groupMode?: 'staffel' | 'gruppe';
  }) => Promise<void>;
  onClearAll: () => Promise<void>;
  onRefresh: () => void;
}

const VEST_STYLES: Record<
  VestColor,
  { bar: string; badge: string; dot: string; ring: string }
> = {
  yellow: {
    bar: 'bg-yellow-400',
    badge: 'bg-yellow-500/20 text-yellow-800 dark:text-yellow-200 border-yellow-400/50',
    dot: 'bg-yellow-400',
    ring: 'hover:border-yellow-400/70',
  },
  white: {
    bar: 'bg-slate-100',
    badge: 'bg-slate-100/15 text-slate-900 dark:text-white border-slate-300/60',
    dot: 'bg-slate-100',
    ring: 'hover:border-slate-300/70',
  },
  blue: {
    bar: 'bg-sky-500',
    badge: 'bg-sky-500/20 text-sky-800 dark:text-sky-200 border-sky-400/50',
    dot: 'bg-sky-400',
    ring: 'hover:border-sky-400/70',
  },
  green: {
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border-emerald-400/50',
    dot: 'bg-emerald-400',
    ring: 'hover:border-emerald-400/70',
  },
  red: {
    bar: 'bg-red-500',
    badge: 'bg-red-500/20 text-red-800 dark:text-red-200 border-red-400/50',
    dot: 'bg-red-500',
    ring: 'hover:border-red-400/70',
  },
  slate: {
    bar: 'bg-slate-500',
    badge: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600',
    dot: 'bg-slate-400',
    ring: 'hover:border-amber-400/60',
  },
};

const UNIT_ACCENT_STYLES: Record<
  WatchUnitBranch['accent'],
  { headerBg: string; border: string; badge: string }
> = {
  red: {
    headerBg: 'bg-red-50 dark:bg-red-950/60 border-b border-red-300 dark:border-red-800/60',
    border: 'border-red-300 dark:border-red-900/60',
    badge: 'text-red-800 dark:text-red-300',
  },
  amber: {
    headerBg: 'bg-amber-50 dark:bg-amber-950/50 border-b border-amber-300 dark:border-amber-800/60',
    border: 'border-amber-300 dark:border-amber-900/50',
    badge: 'text-amber-800 dark:text-amber-300',
  },
  sky: {
    headerBg: 'bg-sky-50 dark:bg-sky-950/50 border-b border-sky-300 dark:border-sky-800/60',
    border: 'border-sky-300 dark:border-sky-900/50',
    badge: 'text-sky-800 dark:text-sky-300',
  },
  emerald: {
    headerBg: 'bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-300 dark:border-emerald-800/60',
    border: 'border-emerald-300 dark:border-emerald-900/50',
    badge: 'text-emerald-800 dark:text-emerald-300',
  },
};

const WATCH_GROUP_OPTIONS = [
  '1. Wachabteilung',
  '2. Wachabteilung',
  '3. Wachabteilung',
  'Sonderdienst / Großlage',
];

export const WacheinteilungView: React.FC<WacheinteilungViewProps> = ({
  roster,
  loading,
  rpUser,
  clockedInUsers,
  registeredUsers,
  onAssignSlot,
  onUpdateMeta,
  onClearAll,
  onRefresh,
}) => {
  const [editingSlot, setEditingSlot] = useState<WatchSlotDefinition | null>(null);
  const [draftUserId, setDraftUserId] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftRank, setDraftRank] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const visibleSlots = useMemo(() => {
    const unitSlots = LEVEL_4_UNITS.flatMap((u) =>
      u.slots.filter((s) => roster.groupMode === 'gruppe' || !s.extendedGroupOnly)
    );
    return [
      ...LEVEL_1_DIREKTION,
      ...LEVEL_2_EINSATZLEITUNG,
      ...LEVEL_3_FUEHRUNGSUNTERSTUETZUNG,
      ...unitSlots,
    ];
  }, [roster.groupMode]);

  const filledCount = useMemo(
    () => visibleSlots.filter((s) => Boolean(roster.assignments[s.slotId]?.name)).length,
    [visibleSlots, roster.assignments]
  );

  const leadershipSlots = useMemo(
    () => [...LEVEL_1_DIREKTION, ...LEVEL_2_EINSATZLEITUNG],
    []
  );
  const filledLeadershipCount = useMemo(
    () => leadershipSlots.filter((s) => Boolean(roster.assignments[s.slotId]?.name)).length,
    [leadershipSlots, roster.assignments]
  );

  // Map user name (lower) -> list of assigned shortCodes so dispatcher sees double assignments
  const assignedByNameMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const slot of visibleSlots) {
      const a = roster.assignments[slot.slotId];
      if (!a?.name) continue;
      const key = a.name.trim().toLowerCase();
      const prev = map.get(key) || [];
      prev.push(slot.shortCode);
      map.set(key, prev);
    }
    return map;
  }, [visibleSlots, roster.assignments]);

  const clockedInIdSet = useMemo(
    () => new Set(clockedInUsers.map((u) => u.id)),
    [clockedInUsers]
  );

  const sortedCandidates = useMemo(() => {
    const map = new Map<string, DutyUser & { isOnDuty: boolean }>();
    for (const u of clockedInUsers) {
      map.set(u.id, { ...u, isOnDuty: true });
    }
    for (const u of registeredUsers) {
      if (!map.has(u.id)) {
        map.set(u.id, {
          ...u,
          isOnDuty: Boolean(u.clockedIn || clockedInIdSet.has(u.id)),
        });
      }
    }
    if (rpUser && !map.has(rpUser.id)) {
      map.set(rpUser.id, {
        id: rpUser.id,
        rpName: rpUser.rpName,
        rank: rpUser.rank,
        station: rpUser.station,
        clockedInAt: rpUser.clockedInAt || '',
        isOnDuty: Boolean(rpUser.clockedIn),
      });
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.isOnDuty !== b.isOnDuty) return a.isOnDuty ? -1 : 1;
      return a.rpName.localeCompare(b.rpName, 'de');
    });
  }, [clockedInUsers, registeredUsers, clockedInIdSet, rpUser]);

  const openSlotEditor = (slot: WatchSlotDefinition) => {
    const existing = roster.assignments[slot.slotId];
    setEditingSlot(slot);
    setDraftUserId(existing?.userId || '');
    setDraftName(existing?.name || '');
    setDraftRank(existing?.rank || '');
    setDraftNote(existing?.note || '');
    setModalError(null);
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot) return;
    setSaving(true);
    setModalError(null);
    const err = await onAssignSlot({
      slotId: editingSlot.slotId,
      userId: draftUserId,
      name: draftName.trim(),
      rank: draftRank.trim(),
      note: draftNote.trim(),
    });
    setSaving(false);
    if (err) {
      setModalError(err);
      return;
    }
    setEditingSlot(null);
  };

  const handleQuickAssignPerson = async (
    slotId: string,
    person: { id: string; rpName: string; rank: string }
  ) => {
    setSaving(true);
    setModalError(null);
    const err = await onAssignSlot({
      slotId,
      userId: person.id,
      name: person.rpName,
      rank: person.rank || '',
      note: draftNote.trim(),
    });
    setSaving(false);
    if (err) {
      setModalError(err);
      return;
    }
    setEditingSlot(null);
  };

  const handleClearSlot = async () => {
    if (!editingSlot) return;
    setSaving(true);
    setModalError(null);
    const err = await onAssignSlot({
      slotId: editingSlot.slotId,
      userId: '',
      name: '',
      rank: '',
      note: '',
    });
    setSaving(false);
    if (err) {
      setModalError(err);
      return;
    }
    setEditingSlot(null);
  };

  const renderOrgNodeCard = (
    slot: WatchSlotDefinition,
    assignment: WatchRosterAssignment | undefined,
    size: 'lead' | 'command' | 'support'
  ) => {
    const vest = VEST_STYLES[slot.vestColor];
    const isFilled = Boolean(assignment?.name);
    const isMe =
      Boolean(rpUser && assignment) &&
      ((assignment!.userId && assignment!.userId === rpUser!.id) ||
        assignment!.name.trim().toLowerCase() === rpUser!.rpName.trim().toLowerCase());
    const isPersonOnDuty = Boolean(
      assignment?.userId && clockedInIdSet.has(assignment.userId)
    );

    return (
      <button
        key={slot.slotId}
        type="button"
        onClick={() => openSlotEditor(slot)}
        className={`group relative w-full text-left rounded-xl border transition-all overflow-hidden ${
          isFilled
            ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg shadow-black/30'
            : 'border-dashed border-slate-300/90 dark:border-slate-700/90 bg-white/60 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-900'
        } ${vest.ring}`}
      >
        {/* Top Vest Color Bar (FwDV 100 Kennzeichnungsweste) */}
        <div className={`h-1.5 w-full ${vest.bar}`} />

        <div className={size === 'lead' ? 'p-4 space-y-2.5' : 'p-3.5 space-y-2'}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-mono font-bold tracking-wider uppercase ${vest.badge}`}
                >
                  {slot.shortCode}
                </span>
                <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400">
                  {slot.fwdvRef}
                </span>
              </div>
              <h3
                className={`font-display font-semibold text-slate-900 dark:text-white mt-1 leading-snug ${
                  size === 'lead' ? 'text-base' : 'text-sm'
                }`}
              >
                {slot.title}
              </h3>
            </div>
            <span className="no-print p-1 rounded-md text-slate-500 group-hover:text-amber-400 group-hover:bg-slate-100 group-hover:dark:bg-slate-800 transition-colors shrink-0">
              {isFilled ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            </span>
          </div>

          {/* Assigned Person Box */}
          <div
            className={`rounded-lg px-3 py-2 border ${
              isFilled
                ? isMe
                  ? 'border-amber-500/60 bg-amber-50 dark:bg-amber-950/30'
                  : 'border-slate-300/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-950/80'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50'
            }`}
          >
            {isFilled && assignment ? (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {isPersonOnDuty && (
                      <span
                        className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
                        title="Aktuell eingestempelt (Im Dienst)"
                      />
                    )}
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {assignment.name}
                    </span>
                  </div>
                  {(assignment.rank || assignment.note) && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                      {[assignment.rank, assignment.note].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </div>
                {isMe && (
                  <span className="text-[10px] font-mono font-semibold text-amber-800 dark:text-amber-300 shrink-0">
                    DU
                  </span>
                )}
              </div>
            ) : (
              <div className="text-xs text-slate-500 group-hover:text-slate-300 transition-colors flex items-center justify-between">
                <span>Position unbesetzt</span>
                <span className="no-print text-[10px] text-amber-600 dark:text-amber-400/90 font-medium">
                  Eintragen →
                </span>
              </div>
            )}
          </div>

          {/* Duties & Vehicle Hint */}
          <div className="space-y-1">
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{slot.duties}</p>
            {slot.vehicleHint && (
              <div className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-500">
                <Truck className="w-3 h-3 shrink-0" />
                <span>{slot.vehicleHint}</span>
              </div>
            )}
          </div>
        </div>
      </button>
    );
  };

  const renderUnitSlotRow = (slot: WatchSlotDefinition, idx: number, total: number) => {
    const vest = VEST_STYLES[slot.vestColor];
    const assignment = roster.assignments[slot.slotId];
    const isFilled = Boolean(assignment?.name);
    const isMe =
      Boolean(rpUser && assignment) &&
      ((assignment!.userId && assignment!.userId === rpUser!.id) ||
        assignment!.name.trim().toLowerCase() === rpUser!.rpName.trim().toLowerCase());
    const isPersonOnDuty = Boolean(
      assignment?.userId && clockedInIdSet.has(assignment.userId)
    );
    const isUnitLeader = idx === 0;

    return (
      <div key={slot.slotId} className="relative pl-5">
        {/* Vertical org-tree branch line inside each tactical unit */}
        <span
          aria-hidden="true"
          className={`absolute left-2 w-px bg-slate-200 dark:bg-slate-700 ${
            idx === 0
              ? 'top-1/2 bottom-0'
              : idx === total - 1
              ? 'top-0 h-1/2'
              : 'top-0 bottom-0'
          }`}
        />
        <span
          aria-hidden="true"
          className="absolute left-2 top-1/2 w-3 h-px bg-slate-200 dark:bg-slate-700"
        />

        <button
          type="button"
          onClick={() => openSlotEditor(slot)}
          className={`group w-full text-left rounded-lg border px-2.5 py-2 transition-all ${
            isUnitLeader
              ? isFilled
                ? 'border-sky-500/50 bg-slate-50/90 dark:bg-slate-950/90'
                : 'border-dashed border-sky-300 dark:border-sky-700/70 bg-slate-50/60 dark:bg-slate-950/60 hover:bg-slate-100 dark:hover:bg-slate-950'
              : isFilled
              ? 'border-slate-300/80 dark:border-slate-700/80 bg-slate-50/75 dark:bg-slate-950/75 hover:border-slate-500'
              : 'border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40 hover:border-slate-300 hover:dark:border-slate-600 hover:bg-slate-100/80 dark:hover:bg-slate-950/80'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${vest.dot}`}
                title={slot.vestLabel}
              />
              <span
                className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${vest.badge}`}
              >
                {slot.shortCode}
              </span>
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                {slot.title}
              </span>
            </div>
            <span className="no-print text-slate-600 group-hover:text-amber-400 shrink-0 transition-colors">
              {isFilled ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
            </span>
          </div>

          <div className="mt-1.5 pl-4 flex items-center justify-between gap-2">
            {isFilled && assignment ? (
              <div className="min-w-0 flex items-center gap-1.5">
                {isPersonOnDuty && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                    title="Im Dienst"
                  />
                )}
                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {assignment.name}
                </span>
                {assignment.rank && (
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 truncate">
                    · {assignment.rank}
                  </span>
                )}
                {assignment.note && (
                  <span className="text-[10px] text-amber-800 dark:text-amber-300/90 truncate">
                    ({assignment.note})
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[11px] text-slate-500 group-hover:text-slate-300 transition-colors">
                Unbesetzt — klicken zum Eintragen
              </span>
            )}
            {isMe && (
              <span className="text-[10px] font-mono font-bold text-amber-600 dark:text-amber-400 shrink-0">
                DU
              </span>
            )}
          </div>
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-amber-600 dark:text-amber-400">
              <Network className="w-4 h-4" />
              <span>Berufsfeuerwehr Domstadt Köln · FwDV 100 &amp; FwDV 3</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Wacheinteilung · Organigramm
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
              Taktische Führungs- und Wachgliederung gemäß geltender Feuerwehr-Dienstvorschriften
              (FwDV 100 Führung &amp; Leitung · FwDV 3 Einheiten im Lösch- und Hilfeleistungseinsatz · FwDV 7 Atemschutz).
              Klicke auf eine beliebige Position, um Einsatzkräfte direkt einzutragen.
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Aktualisieren</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Drucken</span>
            </button>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-xs font-medium text-red-800 dark:text-red-200 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Schicht leeren</span>
              </button>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-600 bg-red-50 dark:bg-red-950 text-xs">
                <span className="text-red-800 dark:text-red-200 font-medium">Alle leeren?</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    void onClearAll();
                  }}
                  className="px-2 py-0.5 rounded bg-red-600 hover:bg-red-500 text-white font-semibold"
                >
                  Ja
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200"
                >
                  Nein
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Metadata & KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3.5 py-2.5">
            <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
              Wachabteilung
            </label>
            <select
              value={roster.watchGroup}
              onChange={(e) => void onUpdateMeta({ watchGroup: e.target.value })}
              className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500"
            >
              {WATCH_GROUP_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3.5 py-2.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
              Taktische Stärke (HLF · FwDV 3)
            </div>
            <div className="flex items-center gap-1 p-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => void onUpdateMeta({ groupMode: 'staffel' })}
                className={`flex-1 py-1 rounded text-[11px] font-semibold transition-colors ${
                  roster.groupMode === 'staffel'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Staffel (1/5)
              </button>
              <button
                type="button"
                onClick={() => void onUpdateMeta({ groupMode: 'gruppe' })}
                className={`flex-1 py-1 rounded text-[11px] font-semibold transition-colors ${
                  roster.groupMode === 'gruppe'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                Gruppe (1/8)
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3.5 py-2.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Führungspositionen (Ebene 1–2)
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {filledLeadershipCount} / {leadershipSlots.length}
              </span>
              <span className="text-[11px] text-slate-600 dark:text-slate-400">besetzt</span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-3.5 py-2.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Gesamtbesetzung Organigramm
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                {filledCount} / {visibleSlots.length}
              </span>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                ({clockedInUsers.length} eingestempelt)
              </span>
            </div>
          </div>
        </div>

        {/* FwDV 100 Kennzeichnungswesten Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-400 pt-1">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            Kennzeichnung (FwDV 100):
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" />
            <span>Gelb · Direktionsdienst / Einsatzleiter</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-100" />
            <span>Weiß · Zugführer (C-Dienst)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
            <span>Blau · Gruppen- / Truppführer</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span>Grün · Wachleitung / FüAss</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
            <span>Rot · ASÜ / PA-Trupp</span>
          </span>
        </div>
      </section>

      {/* ORGANIGRAMM TREE */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-4 sm:p-6 overflow-x-auto">
        <div className="min-w-[300px] flex flex-col items-center">
          {/* EBENE 1: DIREKTIONSDIENST (A-DIENST) */}
          <div className="w-full flex flex-col items-center">
            <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-yellow-500/15 border border-yellow-500/35 text-[10px] font-mono font-semibold uppercase tracking-widest text-yellow-800 dark:text-yellow-300">
              <Shield className="w-3 h-3" />
              <span>Ebene 1 · Verbands- &amp; Gesamtleitung (FwDV 100 · Stufe D)</span>
            </div>

            <div className="w-full max-w-md">
              {LEVEL_1_DIREKTION.map((slot) =>
                renderOrgNodeCard(slot, roster.assignments[slot.slotId], 'lead')
              )}
            </div>
          </div>

          {/* Connector Line: Level 1 -> Level 2 */}
          <div className="w-full max-w-5xl flex flex-col items-center" aria-hidden="true">
            <div className="w-0.5 h-7 bg-amber-400/60" />
            <div className="hidden md:block w-[68%] h-0.5 bg-amber-400/50" />
            <div className="hidden md:grid md:grid-cols-3 w-full">
              <div className="flex justify-center">
                <div className="w-0.5 h-6 bg-amber-400/50" />
              </div>
              <div className="flex justify-center">
                <div className="w-0.5 h-6 bg-amber-400/50" />
              </div>
              <div className="flex justify-center">
                <div className="w-0.5 h-6 bg-amber-400/50" />
              </div>
            </div>
          </div>

          {/* EBENE 2: EINSATZLEITER / ZUGFÜHRER / WACHLEITUNG */}
          <div className="w-full max-w-5xl flex flex-col items-center">
            <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[10px] font-mono font-semibold uppercase tracking-widest text-slate-700 dark:text-slate-300">
              <span>Ebene 2 · Einsatzleitung &amp; Zugführung (FwDV 100 · Stufe B/C)</span>
            </div>

            <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-4">
              {LEVEL_2_EINSATZLEITUNG.map((slot) =>
                renderOrgNodeCard(slot, roster.assignments[slot.slotId], 'command')
              )}
            </div>
          </div>

          {/* Connector Line: Level 2 -> Level 3 */}
          <div className="w-full max-w-5xl flex flex-col items-center" aria-hidden="true">
            <div className="w-0.5 h-7 bg-slate-600" />
            <div className="hidden md:block w-[68%] h-0.5 bg-slate-600" />
            <div className="hidden md:grid md:grid-cols-3 w-full">
              <div className="flex justify-center">
                <div className="w-0.5 h-5 bg-slate-600" />
              </div>
              <div className="flex justify-center">
                <div className="w-0.5 h-5 bg-slate-600" />
              </div>
              <div className="flex justify-center">
                <div className="w-0.5 h-5 bg-slate-600" />
              </div>
            </div>
          </div>

          {/* EBENE 3: FÜHRUNGSUNTERSTÜTZUNG & FACHDIENSTE (ELW 1 / ASÜ) */}
          <div className="w-full max-w-5xl flex flex-col items-center">
            <div className="mb-2 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[10px] font-mono font-semibold uppercase tracking-widest text-slate-700 dark:text-slate-300">
              <span>Ebene 3 · Führungsunterstützung &amp; Atemschutzüberwachung (FwDV 100 / FwDV 7)</span>
            </div>

            <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-4">
              {LEVEL_3_FUEHRUNGSUNTERSTUETZUNG.map((slot) =>
                renderOrgNodeCard(slot, roster.assignments[slot.slotId], 'support')
              )}
            </div>
          </div>

          {/* Connector Line: Level 3 -> Level 4 (Tactical Units FwDV 3) */}
          <div className="w-full flex flex-col items-center" aria-hidden="true">
            <div className="w-0.5 h-8 bg-sky-500/50" />
            <div className="hidden xl:block w-[76%] h-0.5 bg-sky-500/45" />
            <div className="hidden xl:grid xl:grid-cols-4 w-full">
              {LEVEL_4_UNITS.map((u) => (
                <div key={u.unitId} className="flex justify-center">
                  <div className="w-0.5 h-6 bg-sky-500/45" />
                </div>
              ))}
            </div>
          </div>

          {/* EBENE 4: TAKTISCHE EINHEITEN NACH FwDV 3 */}
          <div className="w-full flex flex-col items-center">
            <div className="mb-3 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/70 border border-sky-300 dark:border-sky-700/60 text-[10px] font-mono font-semibold uppercase tracking-widest text-sky-800 dark:text-sky-300">
              <Users className="w-3 h-3" />
              <span>
                Ebene 4 · Taktische Einheiten des Löschzuges nach FwDV 3 (
                {roster.groupMode === 'gruppe' ? 'Gruppe 1/8' : 'Staffel 1/5'} &amp; Trupp 1/2)
              </span>
            </div>

            <div className="w-full grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
              {LEVEL_4_UNITS.map((unit) => {
                const accent = UNIT_ACCENT_STYLES[unit.accent];
                const unitSlots = unit.slots.filter(
                  (s) => roster.groupMode === 'gruppe' || !s.extendedGroupOnly
                );
                const unitFilled = unitSlots.filter(
                  (s) => Boolean(roster.assignments[s.slotId]?.name)
                ).length;

                return (
                  <div
                    key={unit.unitId}
                    className={`rounded-xl border ${accent.border} bg-white dark:bg-slate-900 overflow-hidden shadow-lg shadow-black/25`}
                  >
                    {/* Unit Branch Header */}
                    <div className={`px-3.5 py-3 ${accent.headerBg}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-bold ${accent.badge}`}
                        >
                          <Truck className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{unit.callsign}</span>
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-slate-900 dark:text-white bg-black/35 px-1.5 py-0.5 rounded tabular-nums shrink-0">
                          {unitFilled}/{unitSlots.length}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white mt-1">
                        {unit.unitType}
                      </div>
                      <div className="text-[10px] font-mono text-slate-600 dark:text-slate-400 mt-0.5">
                        {unit.fwdvRef} · {unit.fwdvStrength}
                      </div>
                    </div>

                    {/* Unit Tactical Positions Tree */}
                    <div className="p-3 space-y-2">
                      {unitSlots.map((slot, idx) =>
                        renderUnitSlotRow(slot, idx, unitSlots.length)
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Position Assignment Modal */}
      {editingSlot && (
        <div className="no-print fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className={`h-1.5 w-full ${VEST_STYLES[editingSlot.vestColor].bar}`} />

            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono font-bold uppercase ${VEST_STYLES[editingSlot.vestColor].badge}`}
                  >
                    {editingSlot.shortCode}
                  </span>
                  <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
                    {editingSlot.fwdvRef}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-1">
                  {editingSlot.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{editingSlot.duties}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSlot(null)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                aria-label="Schließen"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              {modalError && (
                <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                  {modalError}
                </div>
              )}

              {/* 1-Click Self Assign */}
              {rpUser && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void handleQuickAssignPerson(editingSlot.slotId, {
                        id: rpUser.id,
                        rpName: rpUser.rpName,
                        rank: rpUser.rank,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-semibold text-slate-950 transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Mich eintragen ({rpUser.rpName})</span>
                  </button>

                  {roster.assignments[editingSlot.slotId]?.name && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleClearSlot()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-700/70 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 disabled:opacity-50 text-xs font-medium text-red-800 dark:text-red-200 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Position leeren</span>
                    </button>
                  )}
                </div>
              )}

              {/* Quick Select from Active & Registered Colleagues */}
              {sortedCandidates.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    Schnellauswahl Kollegen (Grün = eingestempelt im Dienst)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                    {sortedCandidates.map((person) => {
                      const assignedCodes =
                        assignedByNameMap.get(person.rpName.trim().toLowerCase()) || [];
                      const isSelected =
                        draftName.trim().toLowerCase() === person.rpName.trim().toLowerCase();
                      return (
                        <button
                          key={person.id}
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void handleQuickAssignPerson(editingSlot.slotId, {
                              id: person.id,
                              rpName: person.rpName,
                              rank: person.rank,
                            })
                          }
                          className={`text-left px-2.5 py-2 rounded-lg border transition-colors ${
                            isSelected
                              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 hover:border-slate-300 hover:dark:border-slate-600 hover:bg-slate-200 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  person.isOnDuty ? 'bg-emerald-400' : 'bg-slate-600'
                                }`}
                              />
                              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {person.rpName}
                              </span>
                            </span>
                            {assignedCodes.length > 0 && (
                              <span className="font-mono text-[9px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-1 py-0.5 rounded shrink-0">
                                {assignedCodes.join(', ')}
                              </span>
                            )}
                          </div>
                          {person.rank && (
                            <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate pl-3.5">
                              {person.rank}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Manual Form / Note */}
              <form onSubmit={(e) => void handleSaveSlot(e)} className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Oder manuell eintragen / Zusatznotiz speichern
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Name</label>
                    <input
                      type="text"
                      maxLength={80}
                      value={draftName}
                      onChange={(e) => {
                        setDraftName(e.target.value);
                        setDraftUserId('');
                      }}
                      placeholder="z. B. Werner Prinz"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">Dienstgrad</label>
                    <input
                      type="text"
                      maxLength={48}
                      value={draftRank}
                      onChange={(e) => setDraftRank(e.target.value)}
                      placeholder="z. B. Brandamtmann"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] text-slate-600 dark:text-slate-400 mb-1">
                    Hinweis / Qualifikation (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={draftNote}
                    onChange={(e) => setDraftNote(e.target.value)}
                    placeholder="z. B. PA-tauglich · C-Führerschein · Funk 310"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingSlot(null)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs text-slate-800 dark:text-slate-200 transition-colors"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-semibold text-slate-950 transition-colors"
                  >
                    {saving ? 'Speichert...' : 'Position speichern'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
