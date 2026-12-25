import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CalendarDays,
  Check,
  Clock,
  Flame,
  LogOut,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  StopCircle,
  Trash2,
  Truck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  BF_ORGANIGRAMM_NODES,
  createDefaultDutySchedule,
  DUTY_WEEKDAYS,
  getDutyShiftRows,
  type BfOrgNodeAccent,
  type BfOrgScheduleNodeDef,
  type DutyOrg,
  type DutyScheduleAssignment,
  type DutyScheduleState,
  type DutyWeekdayKey,
} from '../data/dutyScheduleData';
import type { Firefighter, Squad } from '../types/asu';
import {
  getUserOrgBadgeClasses,
  getUserOrgLabel,
  getUserOrgShortLabel,
  getUserRoleLabel,
  isAdminOrHigher,
  isBfPortalOrg,
  normalizeUserOrg,
  type UserOrg,
  type UserRole,
} from '../types/sg1AndExams';
import type { DutyUser, RpUser } from './RpLoginModal';
import {
  classifyVehicleOrganigrammSlot,
  type OrganigrammSlotKey,
} from './StartPageVehicleTabs';
import { parseMaxCrew, type VehicleRecord } from './VehiclesView';
import { getVehicleGraphic } from '../utils/vehicleGraphics';

export interface WeeklyDutyEntry {
  id: string;
  rpName: string;
  rank: string;
  station: string;
  role: UserRole;
  org?: UserOrg;
  clockedIn: boolean;
  clockedInAt: string;
  dutySeconds: number;
  recordedDutySeconds?: number;
  dutySessions: number;
  scbaSeconds: number;
  scbaSessions: number;
  updatedAt: string;
}

export interface WeeklyDutySummary {
  weekKey: string;
  weekLabel: string;
  nextResetLabel: string;
  nextResetMs?: number;
  nextResetIso?: string;
  entries: WeeklyDutyEntry[];
}

interface DutyTimesViewProps {
  data: WeeklyDutySummary | null;
  loading: boolean;
  squads: Squad[];
  vehicles?: VehicleRecord[];
  firefighters?: Firefighter[];
  clockedInUsers?: DutyUser[];
  nowMs: number;
  currentUserId?: string;
  rpUser?: RpUser | null;
  rpToken?: string | null;
  registeredUsers?: Array<DutyUser & { clockedIn?: boolean; role?: string }>;
  scheduleRefreshSignal?: number;
  isAdmin?: boolean;
  orgFilter?: DutyOrg;
  onClockOutUser?: (userId: string) => Promise<{
    ok: boolean;
    error?: string;
    rpName?: string;
    wasClockedIn?: boolean;
    removedFromVehicles?: boolean;
  }>;
  onForceLogoutUser?: (userId: string) => Promise<{
    ok: boolean;
    error?: string;
    rpName?: string;
    wasClockedIn?: boolean;
    removedFromVehicles?: boolean;
  }>;
  onRefresh: () => void;
}

const ORG_ACCENT_BAR: Record<BfOrgNodeAccent, string> = {
  yellow: 'bg-yellow-400',
  white: 'bg-slate-300 dark:bg-slate-200',
  red: 'bg-red-500',
  sky: 'bg-sky-500',
  amber: 'bg-amber-500',
  emerald: 'bg-emerald-500',
  slate: 'bg-slate-500',
};

const ORG_ACCENT_BORDER: Record<BfOrgNodeAccent, string> = {
  yellow: 'border-amber-400/60 dark:border-amber-500/45',
  white: 'border-slate-300 dark:border-slate-700',
  red: 'border-red-300/80 dark:border-red-900/60',
  sky: 'border-sky-300/80 dark:border-sky-900/60',
  amber: 'border-amber-300/80 dark:border-amber-900/60',
  emerald: 'border-emerald-300/80 dark:border-emerald-900/60',
  slate: 'border-slate-300 dark:border-slate-700',
};

function getTodayWeekdayKey(): DutyWeekdayKey {
  const map: DutyWeekdayKey[] = ['so', 'mo', 'di', 'mi', 'do', 'fr', 'sa'];
  return map[new Date().getDay()] || 'mo';
}

function toSafeSeconds(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function formatHms(totalSeconds: number): string {
  const safe = toSafeSeconds(totalSeconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatResetCountdown(targetMs: number, nowMs: number): string {
  if (!Number.isFinite(targetMs) || !Number.isFinite(nowMs)) return '';
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `in ${days} T ${hours} Std ${mins} Min`;
  if (hours > 0) return `in ${hours} Std ${mins} Min`;
  return `in ${mins} Min`;
}

export const DutyTimesView: React.FC<DutyTimesViewProps> = ({
  data,
  loading,
  squads,
  vehicles = [],
  firefighters = [],
  clockedInUsers = [],
  nowMs,
  currentUserId,
  rpUser = null,
  rpToken = null,
  registeredUsers = [],
  scheduleRefreshSignal = 0,
  isAdmin = false,
  orgFilter = 'bf',
  onClockOutUser,
  onForceLogoutUser,
  onRefresh,
}) => {
  const isUkk = orgFilter === 'ukk';
  const shiftRows = useMemo(() => getDutyShiftRows(orgFilter), [orgFilter]);

  const [viewMode, setViewMode] = useState<'schedule' | 'times'>('schedule');
  const [selectedDay, setSelectedDay] = useState<DutyWeekdayKey>(() => getTodayWeekdayKey());
  const [openOrgNodeId, setOpenOrgNodeId] = useState<string | null>(null);
  const [orgSelectedCandidate, setOrgSelectedCandidate] = useState('');
  const [orgManualName, setOrgManualName] = useState('');
  const [orgSelectedUserId, setOrgSelectedUserId] = useState('');
  const [orgSelectedRank, setOrgSelectedRank] = useState('');
  const [orgRoleNote, setOrgRoleNote] = useState('');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'scba'>('all');
  const [bfSubFilter, setBfSubFilter] = useState<'all' | 'bf' | 'bf_rd'>('all');
  const [busyLogoutId, setBusyLogoutId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Getrennte Dienstplanung (BF vs. UKK)
  const [schedule, setSchedule] = useState<DutyScheduleState>(() =>
    createDefaultDutySchedule(orgFilter, data?.weekLabel)
  );
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [assignModal, setAssignModal] = useState<{
    shiftId: string;
    shiftLabel: string;
    dayKey: DutyWeekdayKey;
    dayLabel: string;
  } | null>(null);
  const [assignSelectedUserId, setAssignSelectedUserId] = useState('');
  const [assignCustomName, setAssignCustomName] = useState('');
  const [assignRoleNote, setAssignRoleNote] = useState('');
  const [confirmClearPlan, setConfirmClearPlan] = useState(false);

  const loadSchedule = useCallback(
    async (silent = false) => {
      if (!rpToken) return;
      if (!silent) setScheduleLoading(true);
      try {
        const res = await fetch(`/api/duty-schedule/${orgFilter}`, {
          headers: { Authorization: `Bearer ${rpToken}` },
        });
        if (!res.ok) return;
        const payload = (await res.json()) as { schedule?: DutyScheduleState };
        if (payload.schedule) {
          setSchedule(payload.schedule);
        }
      } catch {
        // keep current state
      } finally {
        if (!silent) setScheduleLoading(false);
      }
    },
    [orgFilter, rpToken]
  );

  useEffect(() => {
    setSchedule(createDefaultDutySchedule(orgFilter, data?.weekLabel));
    setFilterMode('all');
    setBfSubFilter('all');
    void loadSchedule(false);
  }, [orgFilter, loadSchedule]);

  useEffect(() => {
    if (scheduleRefreshSignal > 0) {
      void loadSchedule(true);
    }
  }, [scheduleRefreshSignal, loadSchedule]);

  const orgUsers = useMemo(
    () =>
      registeredUsers.filter((u) =>
        isUkk ? normalizeUserOrg(u.org) === 'ukk' : isBfPortalOrg(u.org)
      ),
    [registeredUsers, isUkk]
  );

  const canForceLogout = Boolean(isAdmin && (onClockOutUser || onForceLogoutUser));

  const openAssignModal = (
    shiftId: string,
    shiftLabel: string,
    dayKey: DutyWeekdayKey,
    dayLabel: string
  ) => {
    setActionError(null);
    setActionNotice(null);
    setAssignSelectedUserId(rpUser?.id || '');
    setAssignCustomName('');
    setAssignRoleNote('');
    setAssignModal({ shiftId, shiftLabel, dayKey, dayLabel });
  };

  const handleAssignToCell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rpToken || !assignModal) return;
    setActionError(null);
    setActionNotice(null);
    setScheduleBusy(true);
    try {
      let targetName = rpUser?.rpName || '';
      let targetRank = rpUser?.rank || '';
      let targetUserId = rpUser?.id || '';

      if (isAdmin) {
        if (assignCustomName.trim().length >= 2) {
          targetName = assignCustomName.trim();
          targetRank = '';
          targetUserId = '';
        } else if (assignSelectedUserId) {
          const picked =
            orgUsers.find((u) => u.id === assignSelectedUserId) ||
            registeredUsers.find((u) => u.id === assignSelectedUserId);
          if (picked) {
            targetName = picked.rpName;
            targetRank = picked.rank || '';
            targetUserId = picked.id;
          }
        }
      }

      const res = await fetch(`/api/duty-schedule/${orgFilter}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          shiftId: assignModal.shiftId,
          dayKey: assignModal.dayKey,
          name: targetName,
          rank: targetRank,
          userId: targetUserId,
          roleNote: assignRoleNote.trim(),
        }),
      });
      const payload = (await res.json()) as { schedule?: DutyScheduleState; error?: string };
      if (!res.ok) {
        setActionError(payload.error || 'Eintrag konnte nicht gespeichert werden.');
        return;
      }
      if (payload.schedule) setSchedule(payload.schedule);
      setActionNotice(
        `${targetName} wurde für ${assignModal.shiftLabel} (${assignModal.dayLabel}) im ${
          isUkk ? 'UKK' : 'BF'
        }-Dienstplan eingetragen.`
      );
      setAssignModal(null);
    } catch {
      setActionError('Netzwerkfehler beim Speichern der Dienstplanung.');
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleQuickSelfAssign = async (
    shiftId: string,
    shiftLabel: string,
    dayKey: DutyWeekdayKey,
    dayLabel: string,
    roleNote = ''
  ) => {
    if (!rpToken || !rpUser) return;
    setActionError(null);
    setActionNotice(null);
    setScheduleBusy(true);
    try {
      const res = await fetch(`/api/duty-schedule/${orgFilter}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          shiftId,
          dayKey,
          name: rpUser.rpName,
          rank: rpUser.rank || '',
          userId: rpUser.id,
          roleNote: roleNote.trim(),
        }),
      });
      const payload = (await res.json()) as { schedule?: DutyScheduleState; error?: string };
      if (!res.ok) {
        setActionError(payload.error || 'Eintrag fehlgeschlagen.');
        return;
      }
      if (payload.schedule) setSchedule(payload.schedule);
      setActionNotice(`Du wurdest am ${dayLabel} für „${shiftLabel}“ eingetragen.`);
    } catch {
      setActionError('Netzwerkfehler beim Eintragen.');
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleOrgNodeAssign = async (
    e: React.FormEvent,
    shiftId: string,
    shiftLabel: string,
    dayKey: DutyWeekdayKey,
    dayLabel: string
  ) => {
    e.preventDefault();
    if (!rpToken) return;
    const cleanName = orgManualName.trim();
    if (cleanName.length < 2) {
      setActionError('Bitte einen Kollegen auswählen oder einen Namen (mind. 2 Zeichen) eintragen.');
      return;
    }
    setActionError(null);
    setActionNotice(null);
    setScheduleBusy(true);
    try {
      const res = await fetch(`/api/duty-schedule/${orgFilter}/assign`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({
          shiftId,
          dayKey,
          name: cleanName,
          rank: orgSelectedRank,
          userId: orgSelectedUserId,
          roleNote: orgRoleNote.trim(),
        }),
      });
      const payload = (await res.json()) as { schedule?: DutyScheduleState; error?: string };
      if (!res.ok) {
        setActionError(payload.error || 'Eintrag konnte nicht gespeichert werden.');
        return;
      }
      if (payload.schedule) setSchedule(payload.schedule);
      setActionNotice(`${cleanName} wurde am ${dayLabel} auf „${shiftLabel}“ eingeteilt.`);
      setOrgSelectedCandidate('');
      setOrgManualName('');
      setOrgSelectedUserId('');
      setOrgSelectedRank('');
      setOrgRoleNote('');
    } catch {
      setActionError('Netzwerkfehler beim Eintragen.');
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleRemoveFromCell = async (cellKey: string, entry: DutyScheduleAssignment) => {
    if (!rpToken) return;
    setActionError(null);
    setActionNotice(null);
    setScheduleBusy(true);
    try {
      const res = await fetch(`/api/duty-schedule/${orgFilter}/assign`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${rpToken}`,
        },
        body: JSON.stringify({ cellKey, entryId: entry.id }),
      });
      const payload = (await res.json()) as { schedule?: DutyScheduleState; error?: string };
      if (!res.ok) {
        setActionError(payload.error || 'Eintrag konnte nicht entfernt werden.');
        return;
      }
      if (payload.schedule) setSchedule(payload.schedule);
      setActionNotice(`Eintrag von „${entry.name}“ wurde entfernt.`);
    } catch {
      setActionError('Netzwerkfehler beim Entfernen.');
    } finally {
      setScheduleBusy(false);
    }
  };

  const handleClearSchedule = async () => {
    if (!rpToken || !isAdmin) return;
    setActionError(null);
    setActionNotice(null);
    setScheduleBusy(true);
    try {
      const res = await fetch(`/api/duty-schedule/${orgFilter}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${rpToken}` },
      });
      const payload = (await res.json()) as { schedule?: DutyScheduleState; error?: string };
      if (!res.ok) {
        setActionError(payload.error || 'Dienstplan konnte nicht geleert werden.');
        return;
      }
      if (payload.schedule) setSchedule(payload.schedule);
      setConfirmClearPlan(false);
      setActionNotice(`Der ${isUkk ? 'UKK' : 'BF'}-Dienstplan wurde für eine neue Woche geleert.`);
    } catch {
      setActionError('Netzwerkfehler beim Leeren.');
    } finally {
      setScheduleBusy(false);
    }
  };

  const totalScheduledSlots = useMemo(
    () => Object.values(schedule.cells).reduce((acc, list) => acc + list.length, 0),
    [schedule.cells]
  );

  const handleClockOut = async (entry: WeeklyDutyEntry) => {
    if (!onClockOutUser) return;
    setActionNotice(null);
    setActionError(null);
    setBusyLogoutId(entry.id);
    try {
      const result = await onClockOutUser(entry.id);
      if (!result.ok) {
        setActionError(result.error || 'Dienstzeit konnte nicht beendet werden.');
        return;
      }
      setActionNotice(
        `Die Dienstzeit von „${entry.rpName}“ wurde beendet und verbucht${
          result.removedFromVehicles ? ' (inkl. Fahrzeug-Abmeldung)' : ''
        }.`
      );
    } finally {
      setBusyLogoutId(null);
    }
  };

  const handleForceLogout = async (entry: WeeklyDutyEntry) => {
    if (!onForceLogoutUser) return;
    setActionNotice(null);
    setActionError(null);
    setBusyLogoutId(entry.id);
    try {
      const result = await onForceLogoutUser(entry.id);
      if (!result.ok) {
        setActionError(result.error || 'Spieler konnte nicht abgemeldet werden.');
        return;
      }
      setActionNotice(
        `„${entry.rpName}“ wurde vollständig abgemeldet${
          result.wasClockedIn ? ', ausgestempelt' : ''
        }${result.removedFromVehicles ? ' und aus Fahrzeugbesatzungen entfernt' : ''}.`
      );
    } finally {
      setBusyLogoutId(null);
    }
  };

  const activeScbaByName = useMemo(() => {
    if (isUkk) return new Map<string, { seconds: number; callsign: string }>();
    const map = new Map<string, { seconds: number; callsign: string }>();
    for (const sq of squads) {
      if (sq.status === 'ready' || sq.status === 'finished' || !sq.startTimeMs) continue;
      const elapsedSec = Math.max(0, Math.floor((nowMs - sq.startTimeMs) / 1000));
      for (const member of sq.members) {
        const key = member.name.trim().toLowerCase();
        if (!key) continue;
        map.set(key, { seconds: elapsedSec, callsign: sq.callsign });
      }
    }
    return map;
  }, [squads, nowMs, isUkk]);

  const enrichedEntries = useMemo(() => {
    const rawList = data?.entries ?? [];
    const list = rawList.filter((e) =>
      isUkk ? normalizeUserOrg(e.org) === 'ukk' : isBfPortalOrg(e.org)
    );
    return list.map((entry) => {
      let liveDutySec = 0;
      if (entry.clockedIn && entry.clockedInAt) {
        const startMs = new Date(entry.clockedInAt).getTime();
        if (Number.isFinite(startMs)) {
          liveDutySec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
        }
      }

      const nameLower = entry.rpName.trim().toLowerCase();
      let activeScba = activeScbaByName.get(nameLower);
      if (!activeScba && !isUkk) {
        for (const [memberKey, val] of activeScbaByName.entries()) {
          if (memberKey.includes(nameLower) || nameLower.includes(memberKey)) {
            activeScba = val;
            break;
          }
        }
      }
      const liveScbaSec = isUkk ? 0 : toSafeSeconds(activeScba?.seconds);
      const baseDutySec = toSafeSeconds(entry.dutySeconds ?? entry.recordedDutySeconds);
      const baseScbaSec = isUkk ? 0 : toSafeSeconds(entry.scbaSeconds);
      const safeDutySessions = toSafeSeconds(entry.dutySessions);
      const safeScbaSessions = isUkk ? 0 : toSafeSeconds(entry.scbaSessions);

      return {
        ...entry,
        dutySeconds: baseDutySec,
        dutySessions: safeDutySessions,
        scbaSeconds: baseScbaSec,
        scbaSessions: safeScbaSessions,
        liveDutySec,
        totalDutySec: baseDutySec + liveDutySec,
        liveScbaSec,
        totalScbaSec: baseScbaSec + liveScbaSec,
        activeScbaCallsign: activeScba?.callsign || '',
      };
    });
  }, [data, nowMs, activeScbaByName, isUkk]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedEntries
      .filter((e) => {
        if (!isUkk && bfSubFilter !== 'all' && normalizeUserOrg(e.org) !== bfSubFilter) {
          return false;
        }
        if (filterMode === 'active' && !e.clockedIn) return false;
        if (filterMode === 'scba') {
          if (isUkk ? e.totalDutySec <= 0 : e.totalScbaSec <= 0) return false;
        }
        if (!q) return true;
        return (
          e.rpName.toLowerCase().includes(q) ||
          e.rank.toLowerCase().includes(q) ||
          e.station.toLowerCase().includes(q) ||
          getUserOrgLabel(e.org).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.clockedIn !== b.clockedIn) return a.clockedIn ? -1 : 1;
        if (b.totalDutySec !== a.totalDutySec) return b.totalDutySec - a.totalDutySec;
        if (b.totalScbaSec !== a.totalScbaSec) return b.totalScbaSec - a.totalScbaSec;
        return a.rpName.localeCompare(b.rpName, 'de');
      });
  }, [enrichedEntries, search, filterMode, bfSubFilter, isUkk]);

  const totals = useMemo(() => {
    let dutySec = 0;
    let scbaSec = 0;
    let clockedInCount = 0;
    let activeScbaCount = 0;
    let totalSessions = 0;
    for (const e of enrichedEntries) {
      dutySec += e.totalDutySec;
      scbaSec += e.totalScbaSec;
      totalSessions += e.dutySessions + (e.clockedIn ? 1 : 0);
      if (e.clockedIn) clockedInCount += 1;
      if (e.liveScbaSec > 0) activeScbaCount += 1;
    }
    return {
      totalUsers: enrichedEntries.length,
      clockedInCount,
      activeScbaCount,
      dutySec,
      scbaSec,
      totalSessions,
    };
  }, [enrichedEntries]);

  const accentText = isUkk
    ? 'text-rose-600 dark:text-rose-400'
    : 'text-amber-600 dark:text-amber-400';

  const activeDayDef = useMemo(
    () => DUTY_WEEKDAYS.find((d) => d.key === selectedDay) || DUTY_WEEKDAYS[0],
    [selectedDay]
  );

  // Fahrzeuge aus dem BF-Fuhrpark den Organigramm-Positionen zuordnen (exakt wie Startseiten-Organigramm)
  const bfVehicleBuckets = useMemo(() => {
    const buckets: Record<OrganigrammSlotKey, VehicleRecord[]> = {
      chef: [],
      elw1: [],
      hlf: [],
      dlk: [],
      lf: [],
      gwl: [],
      tlf3000: [],
      elw3: [],
      other: [],
    };
    for (const v of vehicles) {
      const slot = classifyVehicleOrganigrammSlot(v);
      buckets[slot].push(v);
    }
    buckets.chef.sort((a, b) => {
      const aChef =
        /chef|amarok|bergrettung/i.test(`${a.callsign} ${a.vehicleType}`) ||
        Boolean(a.graphicSrc?.includes('CHEF_sein_AUTO'));
      const bChef =
        /chef|amarok|bergrettung/i.test(`${b.callsign} ${b.vehicleType}`) ||
        Boolean(b.graphicSrc?.includes('CHEF_sein_AUTO'));
      if (aChef && !bChef) return -1;
      if (!aChef && bChef) return 1;
      return a.callsign.localeCompare(b.callsign, 'de');
    });
    return buckets;
  }, [vehicles]);

  const bfOrgDayCounts = useMemo(() => {
    const counts: Record<DutyWeekdayKey, number> = {
      mo: 0,
      di: 0,
      mi: 0,
      do: 0,
      fr: 0,
      sa: 0,
      so: 0,
    };
    for (const [cellKey, list] of Object.entries(schedule.cells)) {
      const dayPart = cellKey.split(':')[1] as DutyWeekdayKey | undefined;
      if (dayPart && dayPart in counts) {
        counts[dayPart] += list.length;
      }
    }
    return counts;
  }, [schedule.cells]);

  const clockedInIdSet = useMemo(
    () => new Set(clockedInUsers.map((u) => u.id)),
    [clockedInUsers]
  );

  const bfOrgTiers = useMemo(() => {
    const tier1 = BF_ORGANIGRAMM_NODES.filter((n) => n.tier === 1);
    const tier2 = BF_ORGANIGRAMM_NODES.filter((n) => n.tier === 2);
    const tier3 = BF_ORGANIGRAMM_NODES.filter((n) => n.tier === 3);
    const tier4 = BF_ORGANIGRAMM_NODES.filter((n) => n.tier === 4);
    return { tier1, tier2, tier3, tier4 };
  }, []);

  // BF Organigramm-Struktur für Dienstzeiten (Führung -> SG 1 | SG 2 | SG 3 -> Einsatzdienst)
  const bfTimesOrg = useMemo(() => {
    const roleWeight = (role: UserRole) => {
      if (role === 'owner') return 0;
      if (role === 'superadmin') return 1;
      if (role === 'admin') return 2;
      return 3;
    };
    const leadership = filtered
      .filter((e) => e.role === 'owner' || e.role === 'superadmin' || e.role === 'admin')
      .sort((a, b) => {
        const diff = roleWeight(a.role) - roleWeight(b.role);
        if (diff !== 0) return diff;
        if (a.clockedIn !== b.clockedIn) return a.clockedIn ? -1 : 1;
        return b.totalDutySec - a.totalDutySec;
      });
    const sg1 = filtered.filter((e) => e.role === 'sg1');
    const sg2 = filtered.filter((e) => e.role === 'sg2');
    const sg3 = filtered.filter((e) => e.role === 'sg3');
    const crew = filtered.filter(
      (e) =>
        e.role !== 'owner' &&
        e.role !== 'superadmin' &&
        e.role !== 'admin' &&
        e.role !== 'sg1' &&
        e.role !== 'sg2' &&
        e.role !== 'sg3'
    );
    return { leadership, sg1, sg2, sg3, crew };
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Header mit klarer Trennung BF vs. UKK */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className={`text-xs font-mono uppercase tracking-wider font-semibold ${accentText}`}>
              {isUkk
                ? 'Unfallkliniken Köln (UKK) · Getrennter Klinik- & RD-Dienstbetrieb'
                : 'Berufsfeuerwehr Köln · Getrennter Wach- & Einsatzdienstbetrieb'}
            </div>
            <div className="flex items-center gap-2">
              <CalendarDays className={`w-5 h-5 ${accentText}`} />
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                {isUkk
                  ? 'Dienstplanung & Dienstzeiten · UKK'
                  : 'Dienstplanung & Dienstzeiten · BF Köln'}
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isUkk
                ? 'Eigener Schicht- und Dienstplan für Früh-, Spät-, Nacht- und Notarztdienst am UKK sowie UKK-Wochendienstzeiten (strikt getrennt von der Berufsfeuerwehr).'
                : 'Eigener Dienstplan für Wachabteilungen (24h) & Führungsdienst der Berufsfeuerwehr Köln sowie BF-Wochendienst- & Atemschutzzeiten (strikt getrennt vom UKK).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data?.weekLabel && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-200">
                <CalendarClock className={`w-3.5 h-3.5 ${accentText}`} />
                <span>Woche: {data.weekLabel}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Drucken</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onRefresh();
                void loadSchedule(false);
              }}
              disabled={loading || scheduleLoading}
              className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading || scheduleLoading ? 'animate-spin' : ''}`}
              />
              <span>Aktualisieren</span>
            </button>
          </div>
        </div>

        {/* Sub-Navigation: Schicht-Dienstplanung vs. Wöchentliche Dienstzeiten */}
        <div className="no-print pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('schedule')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'schedule'
                  ? isUkk
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>
                {isUkk ? 'UKK Dienstplanung (Mo–So)' : 'BF Dienstplanung (Mo–So)'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('times')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'times'
                  ? isUkk
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>
                {isUkk ? 'UKK Dienstzeiten (Woche)' : 'BF Dienst- & Atemschutzzeiten'}
              </span>
            </button>
          </div>

          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {totalScheduledSlots} geplante Dienste · {totals.clockedInCount} aktuell eingestempelt (
            {isUkk ? 'UKK' : 'BF'})
          </div>
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg border border-red-300 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-4 py-2.5 text-xs text-red-800 dark:text-red-200">
          {actionError}
        </div>
      )}

      {actionNotice && (
        <div className="rounded-lg border border-emerald-300 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
          {actionNotice}
        </div>
      )}

      {/* ANSICHT 1: WOCHEN-DIENSTPLANUNG (BF als Fahrzeug-Organigramm ab Direktionsdienst, UKK als Tabelle) */}
      {viewMode === 'schedule' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isUkk
                  ? 'Schicht- & Dienstplan · Unfallkliniken Köln (Früh / Spät / Nacht / Notarzt)'
                  : `Dienstplan-Organigramm · ${activeDayDef.label} (Direktionsdienst → ELW 1 → Fahrzeuge)`}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {isUkk
                  ? `Klicke in einem Tag auf „+“, um dich direkt einzutragen${isAdmin ? ' oder als Admin Kollegen einzuteilen.' : '.'}`
                  : 'Wähle einen Wochentag und teile Personal auf jedem Fahrzeug per Kollegen-Auswahl oder händischer Namenseingabe ein.'}
              </p>
            </div>

            <div className="no-print flex flex-wrap items-center gap-2 text-xs">
              {!isUkk && (
                <div className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  {DUTY_WEEKDAYS.map((day) => {
                    const count = bfOrgDayCounts[day.key] || 0;
                    const isActive = selectedDay === day.key;
                    return (
                      <button
                        key={day.key}
                        type="button"
                        onClick={() => {
                          setSelectedDay(day.key);
                          setOpenOrgNodeId(null);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isActive
                            ? 'bg-amber-500 text-slate-950 font-semibold shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span>{day.shortLabel}</span>
                        {count > 0 && (
                          <span
                            className={`font-mono text-[10px] tabular-nums ${
                              isActive
                                ? 'text-slate-950/80'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {isAdmin && (
                <div className="flex items-center gap-2">
                  {confirmClearPlan ? (
                    <div className="inline-flex items-center gap-2">
                      <span className="text-amber-700 dark:text-amber-300">
                        Gesamten {isUkk ? 'UKK' : 'BF'}-Plan leeren?
                      </span>
                      <button
                        type="button"
                        disabled={scheduleBusy}
                        onClick={() => void handleClearSchedule()}
                        className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-semibold whitespace-nowrap shrink-0"
                      >
                        Ja, leeren
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearPlan(false)}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0"
                      >
                        Abbrechen
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearPlan(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Neue Woche starten</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {isUkk ? (
            /* UKK bleibt unverändert als Wochentabelle */
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-3 px-4 w-56">UKK Schicht / Dienst</th>
                    {DUTY_WEEKDAYS.map((day) => (
                      <th key={day.key} className="py-3 px-2.5 text-center">
                        <span className="text-slate-900 dark:text-white">{day.shortLabel}</span>
                        <span className="block text-[10px] font-normal text-slate-500">
                          {day.label}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {shiftRows.map((row) => (
                    <tr key={row.id} className="align-top">
                      <td className="py-3.5 px-4 bg-slate-50/40 dark:bg-slate-950/30 border-r border-slate-200 dark:border-slate-800">
                        <div className="font-semibold text-slate-900 dark:text-white">{row.label}</div>
                        <div className={`font-mono text-[11px] mt-0.5 ${accentText}`}>
                          {row.timeRange}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 leading-snug">
                          {row.description}
                        </div>
                      </td>

                      {DUTY_WEEKDAYS.map((day) => {
                        const cellKey = `${row.id}:${day.key}`;
                        const entries = schedule.cells[cellKey] || [];
                        return (
                          <td
                            key={cellKey}
                            className="p-2 border-r last:border-r-0 border-slate-200/70 dark:border-slate-800/70 min-w-[112px]"
                          >
                            <div className="space-y-1.5">
                              {entries.map((item) => {
                                const isOwn =
                                  Boolean(rpUser?.id && item.userId === rpUser.id) ||
                                  Boolean(
                                    rpUser?.rpName &&
                                      item.name.trim().toLowerCase() ===
                                        rpUser.rpName.trim().toLowerCase()
                                  );
                                const canRemove = isAdmin || isOwn;
                                return (
                                  <div
                                    key={item.id}
                                    className={`group rounded-md border px-2 py-1.5 text-[11px] leading-tight ${
                                      isOwn
                                        ? 'border-rose-400/70 bg-rose-50 dark:bg-rose-950/45 text-rose-950 dark:text-rose-100'
                                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-1">
                                      <span className="font-semibold break-words">{item.name}</span>
                                      {canRemove && (
                                        <button
                                          type="button"
                                          disabled={scheduleBusy}
                                          onClick={() => void handleRemoveFromCell(cellKey, item)}
                                          title="Eintrag entfernen"
                                          aria-label={`${item.name} entfernen`}
                                          className="no-print p-0.5 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                    {item.roleNote && (
                                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                        {item.roleNote}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}

                              {rpToken && (
                                <button
                                  type="button"
                                  disabled={scheduleBusy}
                                  onClick={() =>
                                    isAdmin
                                      ? openAssignModal(row.id, row.label, day.key, day.label)
                                      : void handleQuickSelfAssign(
                                          row.id,
                                          row.label,
                                          day.key,
                                          day.label
                                        )
                                  }
                                  title={
                                    isAdmin
                                      ? `Kollegen für ${row.label} (${day.label}) eintragen`
                                      : `Selbst für ${row.label} (${day.label}) eintragen`
                                  }
                                  className="no-print w-full inline-flex items-center justify-center gap-1 py-1 rounded-md border border-dashed border-slate-300 dark:border-slate-700 hover:border-slate-500 text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors disabled:opacity-50"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>{entries.length === 0 ? 'Eintragen' : ''}</span>
                                </button>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            /* BF DIENSTPLANUNG ALS FAHRZEUG-ORGANIGRAMM (Direktionsdienst -> ELW 1 -> HLF/DLK/LF -> GW-L/TLF 3000/ELW 3) */
            <div className="p-4 sm:p-6 bg-slate-50/50 dark:bg-slate-950/40">
              {(() => {
                const renderVehicleOrgNode = (
                  node: BfOrgScheduleNodeDef,
                  matchedVehicles: VehicleRecord[]
                ) => {
                  const cellKey = `${node.id}:${selectedDay}`;
                  const entries = schedule.cells[cellKey] || [];
                  const primaryVehicle = matchedVehicles[0] || null;
                  const vehicleGraphic = primaryVehicle ? getVehicleGraphic(primaryVehicle) : null;
                  const maxCrew = primaryVehicle
                    ? primaryVehicle.maxCrew ?? parseMaxCrew(primaryVehicle.crewSize)
                    : node.defaultMaxCrew;
                  const isOpen = openOrgNodeId === node.id;
                  const isSelfAssigned = Boolean(
                    rpUser &&
                      entries.some(
                        (item) =>
                          (item.userId && item.userId === rpUser.id) ||
                          item.name.trim().toLowerCase() === rpUser.rpName.trim().toLowerCase()
                      )
                  );

                  const assignedLower = new Set(entries.map((e) => e.name.trim().toLowerCase()));
                  const availableClockedIn = clockedInUsers.filter(
                    (u) => !assignedLower.has(u.rpName.trim().toLowerCase())
                  );
                  const otherRegistered = orgUsers.filter(
                    (u) =>
                      !clockedInIdSet.has(u.id) &&
                      !assignedLower.has(u.rpName.trim().toLowerCase())
                  );
                  const availableRoster = firefighters.filter(
                    (f) =>
                      f.status !== 'locked' && !assignedLower.has(f.name.trim().toLowerCase())
                  );

                  const datalistId = `bf-role-list-${node.id}`;
                  const callsignLine =
                    matchedVehicles.length > 0
                      ? matchedVehicles.map((v) => v.callsign).join(' · ')
                      : node.subtitle;

                  return (
                    <div
                      key={node.id}
                      className={`rounded-xl border ${ORG_ACCENT_BORDER[node.accent]} bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between transition-colors`}
                    >
                      <div>
                        {/* FwDV-Kennzeichnungsleiste oben */}
                        <div className={`h-1.5 w-full ${ORG_ACCENT_BAR[node.accent]}`} />

                        {/* Fahrzeug-Kopf */}
                        <div className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11px] font-mono font-semibold text-amber-700 dark:text-amber-400">
                                {node.shortCode}
                              </div>
                              <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {node.label}
                              </h4>
                              <div
                                className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5"
                                title={callsignLine}
                              >
                                {callsignLine}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span
                                className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                                  entries.length >= maxCrew && maxCrew > 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                <Users className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                <span>
                                  {entries.length}/{maxCrew}
                                </span>
                              </span>
                            </div>
                          </div>

                          {/* Kompakte Fahrzeuggrafik aus der Fahrzeugverwaltung */}
                          {vehicleGraphic && (
                            <div className="relative h-16 w-full rounded-lg border border-slate-200/75 dark:border-slate-800/75 bg-gradient-to-b from-slate-100/75 via-white/75 to-slate-200/45 dark:from-slate-950/90 dark:via-slate-900/70 dark:to-slate-950/90 px-3 py-1.5 flex items-center justify-center overflow-hidden">
                              <img
                                src={vehicleGraphic.src}
                                alt={`${node.label} – ${vehicleGraphic.label}`}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                decoding="async"
                                className="max-h-full max-w-full w-auto object-contain select-none"
                              />
                            </div>
                          )}

                          {/* Eingeteilte Besatzung für den gewählten Wochentag */}
                          <div className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/60 p-2 min-h-[60px] space-y-1.5">
                            {entries.length === 0 ? (
                              <div className="text-[11px] text-slate-400 dark:text-slate-500 py-2 text-center">
                                Position noch unbesetzt ({activeDayDef.shortLabel})
                              </div>
                            ) : (
                              entries.map((item, idx) => {
                                const isOwn =
                                  Boolean(rpUser?.id && item.userId === rpUser.id) ||
                                  Boolean(
                                    rpUser?.rpName &&
                                      item.name.trim().toLowerCase() ===
                                        rpUser.rpName.trim().toLowerCase()
                                  );
                                const isOnDuty = Boolean(
                                  item.userId && clockedInIdSet.has(item.userId)
                                );
                                return (
                                  <div
                                    key={item.id}
                                    className={`flex items-start justify-between gap-1.5 rounded-md border px-2 py-1.5 text-[11px] leading-tight ${
                                      isOwn
                                        ? 'border-amber-400/75 bg-amber-50 dark:bg-amber-950/45 text-amber-950 dark:text-amber-100'
                                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-mono text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                                          #{idx + 1}
                                        </span>
                                        {isOnDuty && (
                                          <span
                                            className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
                                            title="Aktuell im Dienst"
                                          />
                                        )}
                                        <span className="font-semibold truncate">{item.name}</span>
                                      </div>
                                      {(item.roleNote || item.rank) && (
                                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate pl-5 mt-0.5">
                                          {[item.roleNote, item.rank].filter(Boolean).join(' · ')}
                                        </div>
                                      )}
                                    </div>
                                    {rpToken && (
                                      <button
                                        type="button"
                                        disabled={scheduleBusy}
                                        onClick={() => void handleRemoveFromCell(cellKey, item)}
                                        title={`${item.name} entfernen`}
                                        aria-label={`${item.name} entfernen`}
                                        className="no-print p-0.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors shrink-0"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Aktionsleiste: Mich eintragen + Name auswählen / händisch eintragen */}
                      {rpToken && (
                        <div className="no-print px-3.5 pb-3.5 pt-2 border-t border-slate-200/75 dark:border-slate-800/75 space-y-2">
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              disabled={scheduleBusy || isSelfAssigned}
                              onClick={() =>
                                void handleQuickSelfAssign(
                                  node.id,
                                  node.label,
                                  selectedDay,
                                  activeDayDef.label,
                                  node.roleSuggestions[0] || ''
                                )
                              }
                              className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                isSelfAssigned
                                  ? 'border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 cursor-default'
                                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-50'
                              }`}
                            >
                              {isSelfAssigned ? (
                                <>
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">Eingetragen</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">Mich eintragen</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (isOpen) {
                                  setOpenOrgNodeId(null);
                                } else {
                                  setOpenOrgNodeId(node.id);
                                  setOrgSelectedCandidate('');
                                  setOrgManualName('');
                                  setOrgSelectedUserId('');
                                  setOrgSelectedRank('');
                                  setOrgRoleNote('');
                                }
                              }}
                              className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                                isOpen
                                  ? 'border-amber-500/70 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                  : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <UserPlus className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                              <span className="truncate">{isOpen ? 'Schließen' : 'Einteilen'}</span>
                            </button>
                          </div>

                          {/* Direktes Inline-Formular: Kollegen auswählen ODER Namen händisch eintragen */}
                          {isOpen && (
                            <form
                              onSubmit={(e) =>
                                void handleOrgNodeAssign(
                                  e,
                                  node.id,
                                  node.label,
                                  selectedDay,
                                  activeDayDef.label
                                )
                              }
                              className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70"
                            >
                              <div>
                                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                                  Kollegen auswählen
                                </label>
                                <select
                                  disabled={scheduleBusy}
                                  value={orgSelectedCandidate}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setOrgSelectedCandidate(val);
                                    if (!val) return;
                                    const [kind, rawId] = val.split('::');
                                    if (kind === 'user') {
                                      const found =
                                        clockedInUsers.find((u) => u.id === rawId) ||
                                        orgUsers.find((u) => u.id === rawId) ||
                                        registeredUsers.find((u) => u.id === rawId);
                                      if (found) {
                                        setOrgManualName(found.rpName);
                                        setOrgSelectedUserId(found.id);
                                        setOrgSelectedRank(found.rank || '');
                                      }
                                    } else if (kind === 'ff') {
                                      const found = firefighters.find((f) => f.id === rawId);
                                      if (found) {
                                        setOrgManualName(found.name);
                                        setOrgSelectedUserId('');
                                        setOrgSelectedRank(found.rank || '');
                                      }
                                    }
                                  }}
                                  aria-label={`Kollegen für ${node.label} auswählen`}
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                >
                                  <option value="">— Aus Liste auswählen (optional) —</option>
                                  {availableClockedIn.length > 0 && (
                                    <optgroup label="Im Dienst (Eingestempelt)">
                                      {availableClockedIn.map((u) => (
                                        <option key={`ci-${u.id}`} value={`user::${u.id}`}>
                                          {u.rpName} {u.rank ? `(${u.rank})` : ''}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  {otherRegistered.length > 0 && (
                                    <optgroup label="Registrierte BF-Kollegen">
                                      {otherRegistered.map((u) => (
                                        <option key={`reg-${u.id}`} value={`user::${u.id}`}>
                                          {u.rpName} {u.rank ? `(${u.rank})` : ''}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  {availableRoster.length > 0 && (
                                    <optgroup label="Personalstamm (AGT)">
                                      {availableRoster.map((f) => (
                                        <option key={`ff-${f.id}`} value={`ff::${f.id}`}>
                                          {f.name} · {f.rank}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                </select>
                              </div>

                              <div>
                                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                                  Name (ausgewählt oder händisch eintragen)
                                </label>
                                <input
                                  type="text"
                                  required
                                  minLength={2}
                                  maxLength={80}
                                  value={orgManualName}
                                  onChange={(e) => {
                                    setOrgManualName(e.target.value);
                                    setOrgSelectedCandidate('');
                                    setOrgSelectedUserId('');
                                    setOrgSelectedRank('');
                                  }}
                                  placeholder="Name eingeben, z. B. Max Mustermann..."
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                                  Funktion / Position (optional)
                                </label>
                                <input
                                  type="text"
                                  list={datalistId}
                                  maxLength={80}
                                  value={orgRoleNote}
                                  onChange={(e) => setOrgRoleNote(e.target.value)}
                                  placeholder={node.roleSuggestions[0] || 'z. B. GF, MA, ATF'}
                                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                                />
                                <datalist id={datalistId}>
                                  {node.roleSuggestions.map((role) => (
                                    <option key={role} value={role} />
                                  ))}
                                </datalist>
                              </div>

                              <button
                                type="submit"
                                disabled={scheduleBusy || orgManualName.trim().length < 2}
                                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-xs font-semibold text-slate-950 transition-colors"
                              >
                                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                                <span>Auf {node.shortCode} eintragen</span>
                              </button>
                            </form>
                          )}
                        </div>
                      )}
                    </div>
                  );
                };

                // Optional: Zusätzliche Fahrzeuge, die keiner der 8 Standard-Positionen entsprechen
                const extraVehicles = bfVehicleBuckets.other;

                // Falls noch ältere Schicht-Einträge (bf_wa1..bf_fuehrung) für diesen Tag vorhanden sind
                const legacyRowsWithEntries = shiftRows
                  .map((r) => ({
                    row: r,
                    cellKey: `${r.id}:${selectedDay}`,
                    entries: schedule.cells[`${r.id}:${selectedDay}`] || [],
                  }))
                  .filter((item) => item.entries.length > 0);

                return (
                  <div className="space-y-0">
                    {/* EBENE 1: DIREKTIONSDIENST (ganz oben, zentriert) */}
                    <div className="flex flex-col items-center">
                      <div className="text-[11px] font-medium text-amber-700 dark:text-amber-400 mb-2">
                        Ebene 1 · Direktionsdienst (Gesamtleitung · Auto vom Chef)
                      </div>
                      <div className="w-full max-w-md">
                        {bfOrgTiers.tier1.map((node) =>
                          renderVehicleOrgNode(node, bfVehicleBuckets[node.slotKey])
                        )}
                      </div>
                    </div>

                    {/* Vertikale Verbindung Ebene 1 -> Ebene 2 */}
                    <div className="flex justify-center" aria-hidden="true">
                      <div className="h-7 w-0.5 bg-amber-400/60" />
                    </div>

                    {/* EBENE 2: ELW 1 (darunter, zentriert) */}
                    <div className="flex flex-col items-center">
                      <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-2">
                        Ebene 2 · Einsatzleitung &amp; Zugführung (ELW 1)
                      </div>
                      <div className="w-full max-w-md">
                        {bfOrgTiers.tier2.map((node) =>
                          renderVehicleOrgNode(node, bfVehicleBuckets[node.slotKey])
                        )}
                      </div>
                    </div>

                    {/* 3-Spalten-Organigramm-Verteilerbrücke Ebene 2 -> Ebene 3 */}
                    <div className="hidden lg:block relative h-8" aria-hidden="true">
                      <div className="absolute left-1/2 top-0 h-4 w-0.5 -translate-x-1/2 bg-slate-300 dark:bg-slate-700" />
                      <div className="absolute top-4 left-[16.6667%] right-[16.6667%] h-0.5 bg-slate-300 dark:bg-slate-700" />
                      <div className="absolute top-4 left-[16.6667%] h-4 w-0.5 bg-slate-300 dark:bg-slate-700" />
                      <div className="absolute top-4 left-1/2 h-4 w-0.5 -translate-x-1/2 bg-slate-300 dark:bg-slate-700" />
                      <div className="absolute top-4 right-[16.6667%] h-4 w-0.5 bg-slate-300 dark:bg-slate-700" />
                    </div>
                    <div className="flex justify-center lg:hidden" aria-hidden="true">
                      <div className="h-5 w-0.5 bg-slate-300 dark:bg-slate-700" />
                    </div>

                    {/* EBENE 3: HLF | DLK | LF in einer Linie */}
                    <div className="space-y-2">
                      <div className="text-center text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Ebene 3 · Löschzug (HLF · DLK · LF)
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                        {bfOrgTiers.tier3.map((node) =>
                          renderVehicleOrgNode(node, bfVehicleBuckets[node.slotKey])
                        )}
                      </div>
                    </div>

                    {/* 3-Spalten-Organigramm-Verteilerbrücke Ebene 3 -> Ebene 4 */}
                    <div className="hidden lg:block relative h-8" aria-hidden="true">
                      <div className="absolute left-1/2 top-0 h-4 w-0.5 -translate-x-1/2 bg-slate-300 dark:bg-slate-700" />
                      <div className="absolute top-4 left-[16.6667%] right-[16.6667%] h-0.5 bg-slate-300 dark:bg-slate-700" />
                      <div className="absolute top-4 left-[16.6667%] h-4 w-0.5 bg-slate-300 dark:bg-slate-700" />
                      <div className="absolute top-4 left-1/2 h-4 w-0.5 -translate-x-1/2 bg-slate-300 dark:bg-slate-700" />
                      <div className="absolute top-4 right-[16.6667%] h-4 w-0.5 bg-slate-300 dark:bg-slate-700" />
                    </div>
                    <div className="flex justify-center lg:hidden" aria-hidden="true">
                      <div className="h-5 w-0.5 bg-slate-300 dark:bg-slate-700" />
                    </div>

                    {/* EBENE 4: GW-L | TLF 3000 | ELW 3 in einer Linie */}
                    <div className="space-y-2">
                      <div className="text-center text-[11px] font-medium text-slate-600 dark:text-slate-400">
                        Ebene 4 · Sonder- &amp; Unterstützungsfahrzeuge (GW-L · TLF 3000 · ELW 3)
                      </div>
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                        {bfOrgTiers.tier4.map((node) =>
                          renderVehicleOrgNode(node, bfVehicleBuckets[node.slotKey])
                        )}
                      </div>
                    </div>

                    {/* Weitere Fahrzeuge aus der Fahrzeugverwaltung (falls vorhanden) */}
                    {extraVehicles.length > 0 && (
                      <div className="pt-6 mt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                            <Truck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Weitere BF-Fahrzeuge</span>
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {extraVehicles.length} Fahrzeug(e)
                          </span>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                          {extraVehicles.map((v) => {
                            const safeVehId = v.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36) || 'kfz';
                            const dynamicNode: BfOrgScheduleNodeDef = {
                              id: `bf_org_veh_${safeVehId}`,
                              tier: 4,
                              slotKey: 'elw3',
                              shortCode: v.vehicleType || 'Kfz',
                              label: v.callsign,
                              subtitle: `${v.vehicleType || 'Sonderfahrzeug'} · ${v.station}`,
                              defaultMaxCrew: v.maxCrew ?? parseMaxCrew(v.crewSize),
                              accent: 'slate',
                              roleSuggestions: ['Fahrzeugführer', 'Maschinist', 'Truppmann'],
                            };
                            return renderVehicleOrgNode(dynamicNode, [v]);
                          })}
                        </div>
                      </div>
                    )}

                    {/* Bisherige Schicht-Einträge (nur sichtbar falls noch Alt-Einträge existieren) */}
                    {legacyRowsWithEntries.length > 0 && (
                      <div className="pt-5 mt-6 border-t border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Bisherige Schicht-Einträge ({activeDayDef.label})
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                          {legacyRowsWithEntries.map(({ row, cellKey, entries }) => (
                            <div
                              key={cellKey}
                              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5"
                            >
                              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                {row.label}
                              </div>
                              <div className="space-y-1">
                                {entries.map((item) => (
                                  <div
                                    key={item.id}
                                    className="flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-300"
                                  >
                                    <span className="truncate">
                                      {item.name}
                                      {item.roleNote ? ` · ${item.roleNote}` : ''}
                                    </span>
                                    {rpToken && (
                                      <button
                                        type="button"
                                        disabled={scheduleBusy}
                                        onClick={() => void handleRemoveFromCell(cellKey, item)}
                                        className="no-print text-slate-400 hover:text-red-500 shrink-0"
                                        aria-label={`${item.name} entfernen`}
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {schedule.updatedAt && (
            <div className="px-5 py-2.5 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
              <span>{schedule.notice}</span>
              <span>
                Zuletzt aktualisiert: {new Date(schedule.updatedAt).toLocaleString('de-DE')}
                {schedule.updatedBy ? ` · ${schedule.updatedBy}` : ''}
              </span>
            </div>
          )}
        </section>
      )}

      {/* ANSICHT 2: WÖCHENTLICHE DIENSTZEITEN (GETRENNT BF vs. UKK) */}
      {viewMode === 'times' && (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>{isUkk ? 'Registrierte UKK-Kräfte' : 'Registrierte BF-Kräfte'}</span>
                <Users className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {totals.totalUsers}
                </span>
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  {totals.clockedInCount} im Dienst
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>{isUkk ? 'UKK-Dienstzeit (Woche)' : 'BF-Dienstzeit (Woche)'}</span>
                <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                {formatHms(totals.dutySec)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Inkl. aktuell laufender Schichten
              </div>
            </div>

            {isUkk ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>UKK-Schichten (Woche)</span>
                  <CalendarDays className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                </div>
                <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-rose-700 dark:text-rose-300">
                  {totals.totalSessions}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Abgeschlossene &amp; aktive UKK-Dienste
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Atemschutzzeit (Woche)</span>
                  <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-amber-800 dark:text-amber-300">
                  {formatHms(totals.scbaSec)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {totals.activeScbaCount > 0
                    ? `${totals.activeScbaCount} AGT aktuell unter PA`
                    : 'Automatisch aus der ASÜ-Tafel erfasst'}
                </div>
              </div>
            )}

            <div
              className={`rounded-xl border p-4 ${
                isUkk
                  ? 'border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/20'
                  : 'border-amber-500/30 bg-amber-50 dark:bg-amber-950/20'
              }`}
            >
              <div
                className={`flex items-center justify-between text-xs ${
                  isUkk
                    ? 'text-rose-800 dark:text-rose-300'
                    : 'text-amber-800 dark:text-amber-300/90'
                }`}
              >
                <span>Nächster Auto-Reset</span>
                <CalendarClock className={`w-4 h-4 ${accentText}`} />
              </div>
              <div className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                {data?.nextResetLabel || 'Sonntag · 23:59 Uhr'}
              </div>
              {(() => {
                const resolvedResetMs =
                  typeof data?.nextResetMs === 'number' && Number.isFinite(data.nextResetMs)
                    ? data.nextResetMs
                    : data?.nextResetIso
                    ? new Date(data.nextResetIso).getTime()
                    : NaN;
                if (!Number.isFinite(resolvedResetMs)) return null;
                return (
                  <div className={`text-[11px] font-mono tabular-nums mt-1 ${accentText}`}>
                    Reset {formatResetCountdown(resolvedResetMs, nowMs)}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px] max-w-sm">
              <Search className="w-4 h-4 text-slate-600 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  isUkk
                    ? 'UKK-Kollege, Funktion oder Bereich suchen...'
                    : 'BF-Kollege, Dienstgrad oder Wache suchen...'
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isUkk && (
                <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  {(
                    [
                      ['all', 'Alle BF'],
                      ['bf', 'Mitarbeiter BF'],
                      ['bf_rd', 'BF-Rettungsdienst'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setBfSubFilter(key)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors ${
                        bfSubFilter === key
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                {(
                  [
                    ['all', isUkk ? 'Alle UKK-Kollegen' : 'Alle BF-Kollegen'],
                    ['active', 'Im Dienst'],
                    ['scba', isUkk ? 'Mit Dienstzeit' : 'Mit Atemschutz'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilterMode(key)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      filterMode === key
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Colleagues Weekly Duty: BF als Organigramm, UKK unverändert als Tabelle */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {!data && loading ? (
              <div className="p-10 text-center text-sm text-slate-600 dark:text-slate-400">
                Lade wöchentliche Dienstzeiten...
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-600 dark:text-slate-400">
                {enrichedEntries.length === 0
                  ? isUkk
                    ? 'Noch keine registrierten UKK-Kollegen gefunden. Sobald sich UKK-Kräfte registrieren und anmelden, erscheinen sie hier.'
                    : 'Noch keine registrierten BF-Kollegen gefunden. Sobald sich BF-Kräfte registrieren und anmelden, erscheinen sie hier.'
                  : 'Keine Kollegen passen zu deiner Suche oder Filterauswahl.'}
              </div>
            ) : isUkk ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-400 bg-slate-50/60 dark:bg-slate-950/60">
                      <th className="py-3 px-4">UKK-Kollege</th>
                      <th className="py-3 px-4">Funktion &amp; Bereich</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Dienstzeit (Woche)</th>
                      {canForceLogout && (
                        <th className="py-3 px-4 text-right">Admin-Aktion</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 text-xs">
                    {filtered.map((entry) => {
                      const isMe = currentUserId && entry.id === currentUserId;
                      return (
                        <tr
                          key={entry.id}
                          className={`hover:bg-slate-200/40 dark:hover:bg-slate-800/40 transition-colors ${
                            isMe ? 'bg-rose-500/5' : ''
                          }`}
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {entry.rpName}
                              </span>
                              {isMe && (
                                <span className="text-[10px] font-mono text-amber-700 dark:text-amber-300">
                                  · Du
                                </span>
                              )}
                              {isAdminOrHigher(entry.role) && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                  <Shield className="w-2.5 h-2.5" />
                                  {getUserRoleLabel(entry.role)}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                            <div>{entry.rank || '—'}</div>
                            <div className="text-[11px] text-slate-500">
                              {entry.station || 'Unfallkliniken Köln (UKK)'}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-col gap-1 items-start">
                              {entry.clockedIn ? (
                                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                                  <span>Im Dienst ({formatHms(entry.liveDutySec)})</span>
                                </span>
                              ) : (
                                <span className="text-slate-600 dark:text-slate-400">
                                  Außer Dienst
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-mono text-sm font-semibold tabular-nums text-emerald-800 dark:text-emerald-300">
                              {formatHms(entry.totalDutySec)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {entry.dutySessions + (entry.clockedIn ? 1 : 0)}{' '}
                              {entry.dutySessions + (entry.clockedIn ? 1 : 0) === 1
                                ? 'Schicht'
                                : 'Schichten'}{' '}
                              diese Woche
                            </div>
                          </td>

                          {canForceLogout && (
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {entry.clockedIn && onClockOutUser && (
                                  <button
                                    type="button"
                                    disabled={busyLogoutId === entry.id}
                                    onClick={() => void handleClockOut(entry)}
                                    title="Dienstzeit sofort beenden und verbuchen"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[11px] font-semibold text-slate-950 transition-colors disabled:opacity-50"
                                  >
                                    <StopCircle className="w-3.5 h-3.5" />
                                    <span>
                                      {busyLogoutId === entry.id
                                        ? 'Beendet...'
                                        : 'Dienstzeit beenden'}
                                    </span>
                                  </button>
                                )}
                                {!isMe && onForceLogoutUser && (
                                  <button
                                    type="button"
                                    disabled={busyLogoutId === entry.id}
                                    onClick={() => void handleForceLogout(entry)}
                                    title="Spieler komplett abmelden (inkl. Sitzung beenden)"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:border-amber-600/50 text-slate-700 dark:text-slate-300 text-[11px] font-medium transition-colors disabled:opacity-50"
                                  >
                                    <LogOut className="w-3.5 h-3.5" />
                                    <span>Abmelden</span>
                                  </button>
                                )}
                                {isMe && !entry.clockedIn && (
                                  <span className="text-[11px] text-slate-600">—</span>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              /* BF DIENSTZEITEN ALS HIERARCHISCHES ORGANIGRAMM */
              <div className="p-4 sm:p-6">
                {(() => {
                  const renderDutyPersonNode = (entry: (typeof filtered)[number]) => {
                    const isMe = currentUserId && entry.id === currentUserId;
                    const sessionCount = entry.dutySessions + (entry.clockedIn ? 1 : 0);
                    const scbaCount = entry.scbaSessions + (entry.liveScbaSec > 0 ? 1 : 0);
                    return (
                      <div
                        key={entry.id}
                        className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
                          entry.clockedIn
                            ? 'border-emerald-500/40 bg-emerald-50/35 dark:bg-emerald-950/15'
                            : isMe
                            ? 'border-amber-500/45 bg-amber-50/40 dark:bg-amber-950/20'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/75'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                                {entry.rpName}
                              </span>
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-mono ${getUserOrgBadgeClasses(
                                  entry.org
                                )}`}
                              >
                                {getUserOrgShortLabel(entry.org)}
                              </span>
                              {isMe && (
                                <span className="text-[10px] font-mono text-amber-700 dark:text-amber-300">
                                  · Du
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                              {entry.rank || 'BF Köln'} · {entry.station || 'Feuerwache 2'}
                            </div>
                            {isAdminOrHigher(entry.role) && (
                              <div className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-300 mt-0.5">
                                <Shield className="w-2.5 h-2.5" />
                                <span>{getUserRoleLabel(entry.role)}</span>
                              </div>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            {entry.clockedIn ? (
                              <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                <span className="font-mono tabular-nums">
                                  {formatHms(entry.liveDutySec)}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                Außer Dienst
                              </span>
                            )}
                          </div>
                        </div>

                        {entry.liveScbaSec > 0 && (
                          <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                            <Flame className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span>
                              AGT aktiv ({entry.activeScbaCallsign} ·{' '}
                              {formatHms(entry.liveScbaSec)})
                            </span>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                          <div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              Dienstzeit (Woche)
                            </div>
                            <div className="font-mono text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">
                              {formatHms(entry.totalDutySec)}
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              {sessionCount} {sessionCount === 1 ? 'Schicht' : 'Schichten'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">
                              Atemschutzzeit
                            </div>
                            <div
                              className={`font-mono text-xs font-semibold tabular-nums mt-0.5 ${
                                entry.totalScbaSec > 0
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-slate-500'
                              }`}
                            >
                              {formatHms(entry.totalScbaSec)}
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              {scbaCount} {scbaCount === 1 ? 'AGT-Einsatz' : 'AGT-Einsätze'}
                            </div>
                          </div>
                        </div>

                        {canForceLogout && (entry.clockedIn || !isMe) && (
                          <div className="no-print flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
                            {entry.clockedIn && onClockOutUser && (
                              <button
                                type="button"
                                disabled={busyLogoutId === entry.id}
                                onClick={() => void handleClockOut(entry)}
                                title="Dienstzeit sofort beenden und verbuchen"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-[11px] font-semibold text-slate-950 transition-colors disabled:opacity-50"
                              >
                                <StopCircle className="w-3 h-3" />
                                <span>
                                  {busyLogoutId === entry.id ? 'Beendet...' : 'Dienst beenden'}
                                </span>
                              </button>
                            )}
                            {!isMe && onForceLogoutUser && (
                              <button
                                type="button"
                                disabled={busyLogoutId === entry.id}
                                onClick={() => void handleForceLogout(entry)}
                                title="Spieler komplett abmelden (inkl. Sitzung beenden)"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-600/50 text-slate-700 dark:text-slate-300 text-[11px] font-medium transition-colors disabled:opacity-50"
                              >
                                <LogOut className="w-3 h-3" />
                                <span>Abmelden</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  };

                  const hasLeadership = bfTimesOrg.leadership.length > 0;
                  const hasAnySg =
                    bfTimesOrg.sg1.length > 0 ||
                    bfTimesOrg.sg2.length > 0 ||
                    bfTimesOrg.sg3.length > 0;
                  const hasCrew = bfTimesOrg.crew.length > 0;

                  return (
                    <div>
                      {/* EBENE 1: Amtsleitung & Führung */}
                      {hasLeadership && (
                        <div className="flex flex-col items-center">
                          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                            Amtsleitung &amp; Administration ({bfTimesOrg.leadership.length})
                          </div>
                          <div
                            className={`w-full grid gap-3 ${
                              bfTimesOrg.leadership.length === 1
                                ? 'max-w-sm grid-cols-1'
                                : bfTimesOrg.leadership.length === 2
                                ? 'max-w-2xl grid-cols-1 sm:grid-cols-2'
                                : 'max-w-5xl grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                            }`}
                          >
                            {bfTimesOrg.leadership.map(renderDutyPersonNode)}
                          </div>
                        </div>
                      )}

                      {/* Verbindung Ebene 1 -> Sachgebiete */}
                      {hasLeadership && (hasAnySg || hasCrew) && (
                        <div className="flex justify-center" aria-hidden="true">
                          <div className="h-6 w-px bg-slate-300 dark:bg-slate-700" />
                        </div>
                      )}

                      {/* EBENE 2: Sachgebiete SG 1 | SG 2 | SG 3 */}
                      {hasAnySg && (
                        <div className="relative">
                          <div className="hidden lg:block relative h-6" aria-hidden="true">
                            <div className="absolute left-1/2 top-0 h-3 w-px -translate-x-1/2 bg-slate-300 dark:bg-slate-700" />
                            <div className="absolute top-3 left-[16.6667%] right-[16.6667%] h-px bg-slate-300 dark:bg-slate-700" />
                            <div className="absolute top-3 left-[16.6667%] h-3 w-px bg-slate-300 dark:bg-slate-700" />
                            <div className="absolute top-3 left-1/2 h-3 w-px -translate-x-1/2 bg-slate-300 dark:bg-slate-700" />
                            <div className="absolute top-3 right-[16.6667%] h-3 w-px bg-slate-300 dark:bg-slate-700" />
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
                            {(
                              [
                                ['SG 1 BF · Feuerwehrschule', bfTimesOrg.sg1],
                                ['SG 2 BF · Personal & Urkunden', bfTimesOrg.sg2],
                                ['SG 3 BF · Rettungsdienst BF', bfTimesOrg.sg3],
                              ] as const
                            ).map(([branchTitle, branchEntries]) => (
                              <div
                                key={branchTitle}
                                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5"
                              >
                                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                    {branchTitle}
                                  </span>
                                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                    {branchEntries.length}
                                  </span>
                                </div>
                                {branchEntries.length === 0 ? (
                                  <div className="text-[11px] text-slate-400 dark:text-slate-500 py-3 text-center">
                                    Keine Einträge
                                  </div>
                                ) : (
                                  <div className="space-y-2.5">
                                    {branchEntries.map(renderDutyPersonNode)}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Verbindung Sachgebiete -> Einsatzdienst */}
                      {hasAnySg && hasCrew && (
                        <div className="flex justify-center" aria-hidden="true">
                          <div className="h-6 w-px bg-slate-300 dark:bg-slate-700" />
                        </div>
                      )}

                      {/* EBENE 3: Einsatzdienst & Wachabteilung */}
                      {hasCrew && (
                        <div className="space-y-3">
                          <div className="text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Einsatzdienst &amp; Wachabteilungen ({bfTimesOrg.crew.length})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-start">
                            {bfTimesOrg.crew.map(renderDutyPersonNode)}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </>
      )}

      {/* Admin-Modal: Kollegen in BF- oder UKK-Dienstplan einteilen */}
      {assignModal && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserPlus className={`w-4 h-4 ${accentText}`} />
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {assignModal.shiftLabel}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {assignModal.dayLabel} · {isUkk ? 'UKK Dienstplan' : 'BF Dienstplan'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssignModal(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleAssignToCell(e)} className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {isUkk ? 'UKK-Kollege auswählen' : 'BF-Kollege auswählen'}
                </label>
                <select
                  value={assignSelectedUserId}
                  onChange={(e) => setAssignSelectedUserId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {orgUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.rpName} {u.rank ? `(${u.rank})` : ''}
                    </option>
                  ))}
                  {!orgUsers.some((u) => u.id === rpUser?.id) && rpUser && (
                    <option value={rpUser.id}>{rpUser.rpName} (Du)</option>
                  )}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Oder Namen manuell eingeben (optional)
                </label>
                <input
                  type="text"
                  value={assignCustomName}
                  onChange={(e) => setAssignCustomName(e.target.value)}
                  placeholder="z. B. Dr. med. Raiko Kiesel"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Funktion / Hinweis (optional)
                </label>
                <input
                  type="text"
                  value={assignRoleNote}
                  onChange={(e) => setAssignRoleNote(e.target.value)}
                  placeholder={isUkk ? 'z. B. NEF 1, Schockraum, LNA' : 'z. B. HLF 1, ELW, Wachleitung'}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModal(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Abbrechen
                </button>
                <button
                  type="submit"
                  disabled={scheduleBusy}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                    isUkk
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {scheduleBusy ? 'Speichert...' : 'In Dienstplan eintragen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
