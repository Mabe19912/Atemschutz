import React, { useMemo, useState } from 'react';
import {
  Check,
  HeartPulse,
  Printer,
  RefreshCw,
  RotateCcw,
  Shield,
  Stethoscope,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ALL_BF_RD_UNITS,
  ALL_RD_UNITS,
  BF_RD_LEVEL_1_LEITUNG,
  BF_RD_LEVEL_2_KOORDINATION,
  BF_RD_LEVEL_3_NOTARZT_UNITS,
  BF_RD_LEVEL_4_RTW_UNITS,
  RD_LEVEL_1_LEITUNG,
  RD_LEVEL_2_KOORDINATION,
  RD_LEVEL_3_NOTARZT_UNITS,
  RD_LEVEL_4_RTW_UNITS,
  type RdRosterState,
  type RdSlotDefinition,
  type RdUnitBranch,
} from '../data/rdRosterStructure';
import type { VestColor, WatchRosterAssignment } from '../data/watchRosterStructure';
import { isAdminOrHigher } from '../types/sg1AndExams';
import type { DutyUser, RpUser } from './RpLoginModal';

interface UkkRosterViewProps {
  variant?: 'ukk' | 'bf';
  roster: RdRosterState;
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
  onUpdateMeta: (meta: { shiftName?: string; shiftLabel?: string }) => Promise<void>;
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
    bar: 'bg-rose-500',
    badge: 'bg-rose-500/20 text-rose-800 dark:text-rose-200 border-rose-400/50',
    dot: 'bg-rose-500',
    ring: 'hover:border-rose-400/70',
  },
  slate: {
    bar: 'bg-slate-500',
    badge: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-600',
    dot: 'bg-slate-400',
    ring: 'hover:border-rose-400/60',
  },
};

const UNIT_ACCENT_STYLES: Record<
  RdUnitBranch['accent'],
  { headerBg: string; border: string; badge: string }
> = {
  red: {
    headerBg: 'bg-rose-50 dark:bg-rose-950/60 border-b border-rose-300 dark:border-rose-800/60',
    border: 'border-rose-300 dark:border-rose-900/60',
    badge: 'text-rose-800 dark:text-rose-300',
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

const UKK_SHIFT_OPTIONS = [
  'Tagdienst · Unfallklinikum Köln',
  'Nachtdienst · Unfallklinikum Köln',
  '24-Stunden-Dienst · Unfallklinikum Köln',
  'Großlage / MANV · Unfallklinikum Köln',
];

const BF_SHIFT_OPTIONS = [
  '1. Wachabteilung · Feuerwache 2 (RD)',
  '2. Wachabteilung · Feuerwache 2 (RD)',
  '3. Wachabteilung · Feuerwache 2 (RD)',
  '24-Stunden-Dienst · Feuerwache 2 (RD)',
  'Großlage / MANV · Berufsfeuerwehr Köln',
];

export const UkkRosterView: React.FC<UkkRosterViewProps> = ({
  variant = 'ukk',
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
  const isBf = variant === 'bf';
  const level1Slots = isBf ? BF_RD_LEVEL_1_LEITUNG : RD_LEVEL_1_LEITUNG;
  const level2Slots = isBf ? BF_RD_LEVEL_2_KOORDINATION : RD_LEVEL_2_KOORDINATION;
  const level3Units = isBf ? BF_RD_LEVEL_3_NOTARZT_UNITS : RD_LEVEL_3_NOTARZT_UNITS;
  const level4Units = isBf ? BF_RD_LEVEL_4_RTW_UNITS : RD_LEVEL_4_RTW_UNITS;
  const allUnits = isBf ? ALL_BF_RD_UNITS : ALL_RD_UNITS;
  const shiftOptions = isBf ? BF_SHIFT_OPTIONS : UKK_SHIFT_OPTIONS;

  const [editingSlot, setEditingSlot] = useState<RdSlotDefinition | null>(null);
  const [draftUserId, setDraftUserId] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftRank, setDraftRank] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const allSlots = useMemo(
    () => [
      ...level1Slots,
      ...level2Slots,
      ...allUnits.flatMap((u) => u.slots),
    ],
    [level1Slots, level2Slots, allUnits]
  );

  const filledCount = useMemo(
    () => allSlots.filter((s) => Boolean(roster.assignments[s.slotId]?.name)).length,
    [allSlots, roster.assignments]
  );

  const leadershipSlots = useMemo(
    () => [...level1Slots, ...level2Slots],
    [level1Slots, level2Slots]
  );
  const filledLeadershipCount = useMemo(
    () => leadershipSlots.filter((s) => Boolean(roster.assignments[s.slotId]?.name)).length,
    [leadershipSlots, roster.assignments]
  );

  const assignedByNameMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const slot of allSlots) {
      const a = roster.assignments[slot.slotId];
      if (!a?.name) continue;
      const key = a.name.trim().toLowerCase();
      const prev = map.get(key) || [];
      prev.push(slot.shortCode);
      map.set(key, prev);
    }
    return map;
  }, [allSlots, roster.assignments]);

  const openEditor = (slot: RdSlotDefinition) => {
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
    } else {
      setEditingSlot(null);
    }
  };

  const handleClearSingleSlot = async () => {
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
    } else {
      setEditingSlot(null);
    }
  };

  const handleQuickSelfAssign = async (slot: RdSlotDefinition) => {
    if (!rpUser) {
      openEditor(slot);
      return;
    }
    await onAssignSlot({
      slotId: slot.slotId,
      userId: rpUser.id,
      name: rpUser.rpName,
      rank: rpUser.rank || '',
      note: '',
    });
  };

  const renderSlotCard = (slot: RdSlotDefinition, compact = false) => {
    const assignment: WatchRosterAssignment | undefined = roster.assignments[slot.slotId];
    const isFilled = Boolean(assignment?.name);
    const vest = VEST_STYLES[slot.vestColor] || VEST_STYLES.slate;
    const isMine =
      isFilled &&
      rpUser &&
      ((assignment?.userId && assignment.userId === rpUser.id) ||
        assignment?.name.trim().toLowerCase() === rpUser.rpName.trim().toLowerCase());
    const otherRoles =
      isFilled && assignment?.name
        ? (assignedByNameMap.get(assignment.name.trim().toLowerCase()) || []).filter(
            (c) => c !== slot.shortCode
          )
        : [];

    return (
      <div
        key={slot.slotId}
        onClick={() => openEditor(slot)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openEditor(slot);
          }
        }}
        className={`group relative rounded-xl border transition-all cursor-pointer overflow-hidden ${
          isFilled
            ? isMine
              ? 'border-emerald-500/70 bg-white dark:bg-slate-900 shadow-[0_0_0_1px_rgba(16,185,129,0.2)]'
              : 'border-slate-300/90 dark:border-slate-700/90 bg-white dark:bg-slate-900 hover:border-rose-400/70'
            : `border-dashed border-slate-300/80 dark:border-slate-700/80 bg-slate-50/75 dark:bg-slate-950/75 ${vest.ring}`
        }`}
      >
        <div className={`h-1 w-full ${vest.bar}`} />

        <div className={compact ? 'p-3 space-y-1.5' : 'p-3.5 space-y-2'}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold tracking-wide ${vest.badge}`}
                >
                  {slot.shortCode}
                </span>
                {isMine && (
                  <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">· Du</span>
                )}
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                {slot.title}
              </div>
            </div>

            {!isFilled && rpUser && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleQuickSelfAssign(slot);
                }}
                title="Mich selbst eintragen"
                className="no-print shrink-0 px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-rose-400 hover:text-rose-300 text-[10px] font-medium text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap"
              >
                + Ich
              </button>
            )}
          </div>

          {isFilled ? (
            <div className="pt-1.5 border-t border-slate-200/90 dark:border-slate-800/90 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                  {assignment.name}
                </span>
                {assignment.rank && (
                  <span className="text-[10px] text-slate-600 dark:text-slate-400 truncate max-w-[120px]">
                    {assignment.rank}
                  </span>
                )}
              </div>
              {assignment.note && (
                <div className="text-[11px] text-amber-800 dark:text-amber-300/90 truncate">{assignment.note}</div>
              )}
              {otherRoles.length > 0 && (
                <div className="text-[10px] text-amber-600 dark:text-amber-400/90">
                  Auch eingeteilt: {otherRoles.join(', ')}
                </div>
              )}
            </div>
          ) : (
            <div className="pt-1.5 border-t border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between text-[11px] text-slate-500">
              <span>Unbesetzt · zum Einteilen klicken</span>
              <UserPlus className="w-3.5 h-3.5 text-slate-600 group-hover:text-rose-400 transition-colors" />
            </div>
          )}

          {!compact && (
            <div className="text-[10px] text-slate-500 leading-snug pt-0.5">
              {slot.vehicleHint ? `${slot.vehicleHint} · ` : ''}
              {slot.rdRef}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderUnitGrid = (units: RdUnitBranch[], colsClass: string) => (
    <div className={`grid grid-cols-1 ${colsClass} gap-4`}>
      {units.map((unit) => {
        const accent = UNIT_ACCENT_STYLES[unit.accent];
        const unitFilled = unit.slots.filter((s) =>
          Boolean(roster.assignments[s.slotId]?.name)
        ).length;
        return (
          <div
            key={unit.unitId}
            className={`rounded-xl border ${accent.border} bg-white/70 dark:bg-slate-900/70 overflow-hidden flex flex-col`}
          >
            <div className={`${accent.headerBg} px-4 py-3 flex items-start justify-between gap-2`}>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Truck className={`w-4 h-4 shrink-0 ${accent.badge}`} />
                  <span className="text-sm font-bold text-slate-900 dark:text-white truncate">{unit.callsign}</span>
                </div>
                <div className="text-[11px] text-slate-700 dark:text-slate-300 truncate mt-0.5">{unit.unitType}</div>
                <div className="text-[10px] font-mono text-slate-600 dark:text-slate-400 mt-0.5">
                  Stärke {unit.crewStrength}
                </div>
              </div>
              <span className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white bg-slate-50/70 dark:bg-slate-950/70 border border-slate-300/80 dark:border-slate-700/80 px-2 py-0.5 rounded shrink-0">
                {unitFilled}/{unit.slots.length}
              </span>
            </div>

            <div className="p-3 space-y-2.5 flex-1">
              {unit.slots.map((slot) => renderSlotCard(slot, true))}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Kopfbereich */}
      <div className="rounded-xl border border-rose-300 dark:border-rose-900/50 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-mono text-rose-600 dark:text-rose-400 uppercase tracking-wider">
              <HeartPulse className="w-4 h-4" />
              <span>
                {isBf
                  ? 'Berufsfeuerwehr Köln · SG 3 BF Rettungsdienst · Feuerwache 2'
                  : 'Unfallklinikum Köln · Rettungsdienst-Rangsystem'}
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {isBf ? 'Wacheinteilung Rettungsdienst (RD)' : 'Fahrzeugeinteilung Rettungsdienst'}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-2xl">
              {isBf
                ? 'Hierarchische RD-Wacheinteilung der Feuer- und Rettungswache 2: LNA & OrgL RD an der Spitze, darunter Notarzt vom Dienst, Wachleitung RD & Leitstelle sowie Florian Köln 2 NEF 1–2, 2 ITW 1, 2 RTW 1–4 und 2 KTW 1. Änderungen werden live synchronisiert.'
                : 'Hierarchische Besetzung von oben nach unten: LNA & OrgL RD an der Spitze, darunter Notarzt vom Dienst, Wachleitung & UKK-Disposition sowie NEF, ITW, RTW und KTW. Änderungen werden für alle Kollegen live synchronisiert.'}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Aktualisieren</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Drucken</span>
            </button>
            {isAdminOrHigher(rpUser?.role) && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-xs font-medium text-red-800 dark:text-red-200 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Schicht leeren</span>
              </button>
            )}
          </div>
        </div>

        {/* Schichtwahl & Kennzahlen */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-600 dark:text-slate-400">Dienstschicht:</span>
            <select
              value={roster.shiftName}
              onChange={(e) => void onUpdateMeta({ shiftName: e.target.value })}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
            >
              {shiftOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span>
                Führung & Koordination:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {filledLeadershipCount}/{leadershipSlots.length}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                Gesamt besetzt:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {filledCount}/{allSlots.length}
                </strong>
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* EBENE 1: LNA & OrgL RD */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-yellow-500/20 border border-yellow-500/40 font-mono text-[10px] font-bold text-yellow-800 dark:text-yellow-300">
            EBENE 1
          </span>
          <h2 className="text-xs font-mono uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Medizinische & Organisatorische Einsatzleitung (LNA · OrgL RD)
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-4xl mx-auto">
          {level1Slots.map((slot) => renderSlotCard(slot))}
        </div>
      </section>

      {/* Verbindungslinie */}
      <div className="flex justify-center" aria-hidden="true">
        <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
      </div>

      {/* EBENE 2: NA, Wachleiter RD & Disponent */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-500/40 font-mono text-[10px] font-bold text-rose-800 dark:text-rose-300">
            EBENE 2
          </span>
          <h2 className="text-xs font-mono uppercase tracking-wider text-slate-700 dark:text-slate-300">
            {isBf
              ? 'Notarzt vom Dienst · Wachleitung RD (FW 2) · Disponent Leitstelle'
              : 'Notarzt vom Dienst · Wachleitung RD · Disponent UKK'}
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {level2Slots.map((slot) => renderSlotCard(slot))}
        </div>
      </section>

      {/* Verbindungslinie */}
      <div className="flex justify-center" aria-hidden="true">
        <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
      </div>

      {/* EBENE 3: NEF 1, NEF 2, ITW 1 */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-500/40 font-mono text-[10px] font-bold text-sky-800 dark:text-sky-300">
            EBENE 3
          </span>
          <h2 className="text-xs font-mono uppercase tracking-wider text-slate-700 dark:text-slate-300">
            {isBf
              ? 'Notarzteinsatzfahrzeuge & Intensivtransport (Florian Köln 2 NEF 1–2 · 2 ITW 1)'
              : 'Notarzteinsatzfahrzeuge & Intensivtransport (NEF 1–2 · ITW 1)'}
          </h2>
        </div>
        {renderUnitGrid(level3Units, 'md:grid-cols-2 xl:grid-cols-3')}
      </section>

      {/* Verbindungslinie */}
      <div className="flex justify-center" aria-hidden="true">
        <div className="w-px h-6 bg-slate-200 dark:bg-slate-700" />
      </div>

      {/* EBENE 4: RTW 1–4 & KTW 1 */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 font-mono text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
            EBENE 4
          </span>
          <h2 className="text-xs font-mono uppercase tracking-wider text-slate-700 dark:text-slate-300">
            {isBf
              ? 'Rettungswagen & Krankentransport (Florian Köln 2 RTW 1–4 · 2 KTW 1)'
              : 'Rettungswagen & Krankentransport (RTW 1–4 · KTW 1)'}
          </h2>
        </div>
        {renderUnitGrid(level4Units, 'md:grid-cols-2 xl:grid-cols-3')}
      </section>

      {/* Modal: Funktion besetzen */}
      {editingSlot && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setEditingSlot(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-mono text-rose-600 dark:text-rose-400">
                  {editingSlot.shortCode} · {editingSlot.rdRef}
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {editingSlot.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{editingSlot.duties}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSlot(null)}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSaveSlot(e)}
              className="flex-1 overflow-y-auto p-5 space-y-4"
            >
              {modalError && (
                <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3 py-2 text-xs text-red-800 dark:text-red-200">
                  {modalError}
                </div>
              )}

              {/* Schnellwahl: Eingestempelte & Registrierte Kollegen */}
              {(clockedInUsers.length > 0 || registeredUsers.length > 0) && (
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Kollegen direkt auswählen</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                    {registeredUsers.map((u) => {
                      const active =
                        draftName.trim().toLowerCase() === u.rpName.trim().toLowerCase();
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            setDraftUserId(u.id);
                            setDraftName(u.rpName);
                            setDraftRank(u.rank || '');
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs transition-colors ${
                            active
                              ? 'border-rose-500 bg-rose-500/20 text-slate-900 dark:text-white font-semibold'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300 hover:dark:border-slate-700 hover:text-slate-950 dark:hover:text-white'
                          }`}
                        >
                          {u.clockedIn && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                              title="Im Dienst eingestempelt"
                            />
                          )}
                          <span>{u.rpName}</span>
                          {u.rank && <span className="text-[10px] text-slate-600 dark:text-slate-400">· {u.rank}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Name / Einsatzkraft
                  </label>
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => {
                      setDraftName(e.target.value);
                      setDraftUserId('');
                    }}
                    placeholder="z. B. Dr. Anna Weber"
                    maxLength={64}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Qualifikation / Dienstgrad
                  </label>
                  <input
                    type="text"
                    value={draftRank}
                    onChange={(e) => setDraftRank(e.target.value)}
                    placeholder="z. B. Notarzt, NotSan, RS"
                    maxLength={48}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Hinweis / Funkrufname (optional)
                </label>
                <input
                  type="text"
                  value={draftNote}
                  onChange={(e) => setDraftNote(e.target.value)}
                  placeholder="z. B. Rufbereitschaft, Schockraum-Team, 12h-Schicht"
                  maxLength={120}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                {roster.assignments[editingSlot.slotId]?.name ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleClearSingleSlot()}
                    className="px-3 py-2 rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-xs font-medium text-red-800 dark:text-red-200 whitespace-nowrap"
                  >
                    Position freigeben
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSlot(null)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{saving ? 'Speichert...' : 'Speichern'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bestätigung: Schicht komplett leeren */}
      {confirmClear && (
        <div
          className="no-print fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setConfirmClear(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <Stethoscope className="w-5 h-5" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {isBf ? 'Gesamte RD-Wacheinteilung leeren?' : 'Gesamte RD-Fahrzeugeinteilung leeren?'}
              </h3>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300">
              {isBf
                ? 'Alle eingetragenen Besatzungen (LNA, OrgL RD, NA, Florian Köln 2 NEF, 2 ITW, 2 RTW und 2 KTW) werden für den Schichtwechsel zurückgesetzt.'
                : 'Alle eingetragenen Besatzungen (LNA, OrgL RD, NA, NEF, ITW, RTW und KTW) werden für den Schichtwechsel zurückgesetzt.'}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200"
              >
                Abbrechen
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClear(false);
                  void onClearAll();
                }}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white"
              >
                Jetzt leeren
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
