import type { ScbaType, Squad, SquadRole, SquadStatus, WorkloadLevel } from '../types/asu';

export interface ScbaSpec {
  id: ScbaType;
  label: string;
  shortLabel: string;
  nominalBar: number;
  minStartBar: number; // 90% FwDV 7 check
  volumeLiters: number;
  warningBar: number;
  totalLiters: number;
}

export const SCBA_SPECS: Record<ScbaType, ScbaSpec> = {
  '300_6L': {
    id: '300_6L',
    label: 'Überdruck 300 bar · 6,0 L (Standard)',
    shortLabel: '300 bar / 6,0 L',
    nominalBar: 300,
    minStartBar: 270,
    volumeLiters: 6.0,
    warningBar: 55,
    totalLiters: 1800,
  },
  '300_6_8L': {
    id: '300_6_8L',
    label: 'Überdruck 300 bar · 6,8 L CFK',
    shortLabel: '300 bar / 6,8 L CFK',
    nominalBar: 300,
    minStartBar: 270,
    volumeLiters: 6.8,
    warningBar: 55,
    totalLiters: 2040,
  },
  '300_2x6L': {
    id: '300_2x6L',
    label: 'Twinpack 300 bar · 2×6,0 L (Langzeit)',
    shortLabel: '300 bar / Twin 12 L',
    nominalBar: 300,
    minStartBar: 270,
    volumeLiters: 12.0,
    warningBar: 55,
    totalLiters: 3600,
  },
  '200_4L': {
    id: '200_4L',
    label: 'Normaldruck 200 bar · 2×4,0 L',
    shortLabel: '200 bar / 2×4,0 L',
    nominalBar: 200,
    minStartBar: 180,
    volumeLiters: 8.0,
    warningBar: 55,
    totalLiters: 1600,
  },
};

export interface WorkloadSpec {
  id: WorkloadLevel;
  label: string;
  amvLitersPerMin: number;
  description: string;
}

export const WORKLOAD_SPECS: Record<WorkloadLevel, WorkloadSpec> = {
  light: {
    id: 'light',
    label: 'Leicht (30 L/min)',
    amvLitersPerMin: 30,
    description: 'Erkundung, Bereitschaft, leichte Wege',
  },
  normal: {
    id: 'normal',
    label: 'Normal (45 L/min)',
    amvLitersPerMin: 45,
    description: 'Standard-Innenangriff nach FwDV 7',
  },
  heavy: {
    id: 'heavy',
    label: 'Schwer (60 L/min)',
    amvLitersPerMin: 60,
    description: 'Strahlrohrführung, Nullsicht-Suche',
  },
  extreme: {
    id: 'extreme',
    label: 'Schwerstarbeit (80 L/min)',
    amvLitersPerMin: 80,
    description: 'Menschenrettung, Tragehilfe, hohe Hitze',
  },
};

export const ROLE_LABELS: Record<SquadRole, string> = {
  angriffstrupp: 'Angriffstrupp (A-Trupp)',
  wassertrupp: 'Wassertrupp (W-Trupp)',
  sicherungstrupp: 'Sicherungstrupp (SiTru)',
  schlauchtrupp: 'Schlauchtrupp (S-Trupp)',
  messtrupp: 'Messtrupp / GSG',
};

export const STATUS_LABELS: Record<SquadStatus, string> = {
  ready: 'Bereit / Angemeldet',
  inside: 'Im Vorgehen',
  at_target: 'Am Einsatzziel',
  retreating: 'Auf Rückzug',
  mayday: 'MAYDAY / NOTFALL',
  finished: 'Abgemeldet',
};

export interface MemberTelemetry {
  id: string;
  name: string;
  roleLabel: string;
  startBar: number;
  lastBar: number;
  estimatedBar: number;
  fillPercent: number;
  deviceNumber: string;
}

export const STANDARD_MISSION_MINUTES = 25;
export const STANDARD_MISSION_SEC = STANDARD_MISSION_MINUTES * 60; // 1500s = 25:00

export interface SquadTelemetry {
  elapsedMs: number;
  elapsedFormatted: string;
  missionRemainingSec: number;
  isMissionTimeExpired: boolean;
  lowestStartBar: number;
  lowestReportedBar: number;
  lowestEstimatedBar: number;
  barPerMin: number;
  remainingMinutesToWarning: number;
  approachDropBar: number;
  retreatThresholdBar: number;
  /** 1/3 verbraucht -> 2/3 Restdruck (z. B. 200 bar bei 300 bar Start) */
  oneThirdBar: number;
  /** 2/3 verbraucht -> 1/3 Restdruck (z. B. 100 bar bei 300 bar Start) */
  twoThirdsBar: number;
  isOneThirdReached: boolean;
  isTwoThirdsReached: boolean;
  nextCheckInSec: number;
  isCheckDue: boolean;
  isWarningPressure: boolean;
  isCriticalPressure: boolean;
  memberTelemetry: MemberTelemetry[];
}

export function formatDuration(ms: number): string {
  const safeMs = Math.max(0, Math.floor(ms));
  const totalSec = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatSignedCountdown(sec: number): string {
  const abs = Math.abs(Math.round(sec));
  const mins = Math.floor(abs / 60);
  const rem = abs % 60;
  const base = `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return sec < 0 ? `-${base}` : base;
}

export function computeSquadTelemetry(squad: Squad, nowMs: number): SquadTelemetry {
  const spec = SCBA_SPECS[squad.scbaType] || SCBA_SPECS['300_6L'];
  const workload = WORKLOAD_SPECS[squad.workload] || WORKLOAD_SPECS.normal;

  const isRunning =
    squad.status === 'inside' ||
    squad.status === 'at_target' ||
    squad.status === 'retreating' ||
    squad.status === 'mayday';

  const effectiveNow =
    squad.status === 'finished' && squad.endTimeMs > 0
      ? squad.endTimeMs
      : squad.startTimeMs > 0
      ? nowMs
      : 0;

  const elapsedMs =
    squad.startTimeMs > 0 && effectiveNow >= squad.startTimeMs
      ? effectiveNow - squad.startTimeMs
      : 0;

  const elapsedSec = Math.floor(elapsedMs / 1000);
  const missionRemainingSec =
    squad.startTimeMs > 0 ? STANDARD_MISSION_SEC - elapsedSec : STANDARD_MISSION_SEC;
  const isMissionTimeExpired = isRunning && missionRemainingSec <= 0;

  const barPerMin = workload.amvLitersPerMin / spec.volumeLiters;

  const referenceTimeMs =
    squad.lastCheckTimeMs > 0 ? squad.lastCheckTimeMs : squad.startTimeMs;
  const minsSinceLastCheck =
    isRunning && referenceTimeMs > 0 && nowMs > referenceTimeMs
      ? (nowMs - referenceTimeMs) / 60000
      : 0;

  const memberTelemetry: MemberTelemetry[] = squad.members.map((m) => {
    const baseBar = m.lastBar > 0 ? m.lastBar : m.startBar;
    const estimated = isRunning
      ? Math.max(0, Math.round(baseBar - minsSinceLastCheck * barPerMin))
      : baseBar;
    const fillPercent = Math.min(100, Math.max(0, Math.round((estimated / spec.nominalBar) * 100)));
    return {
      id: m.id,
      name: m.name,
      roleLabel: m.roleLabel,
      startBar: m.startBar,
      lastBar: m.lastBar,
      estimatedBar: estimated,
      fillPercent,
      deviceNumber: m.deviceNumber,
    };
  });

  const lowestStartBar = Math.min(...squad.members.map((m) => m.startBar));
  const lowestReportedBar = Math.min(...squad.members.map((m) => m.lastBar));
  const lowestEstimatedBar = Math.min(...memberTelemetry.map((m) => m.estimatedBar));

  const remainingMinutesToWarning =
    lowestEstimatedBar > spec.warningBar
      ? (lowestEstimatedBar - spec.warningBar) / barPerMin
      : 0;

  // FwDV 7 — 1/3- und 2/3-Regel bezogen auf den Anfangsdruck des schwächsten Geräts:
  // 1/3-Marke: 1/3 verbraucht -> 2/3 Restdruck (bei 300 bar = 200 bar; max. Anmarschverbrauch)
  // 2/3-Marke: 2/3 verbraucht -> 1/3 Restdruck (bei 300 bar = 100 bar; spätester Standard-Rückzug)
  const oneThirdBar = Math.round((lowestStartBar * 2) / 3);
  const twoThirdsBar = Math.round(lowestStartBar / 3);

  // FwDV 7 Rückzugsdruck (doppelter Hinweg + Warnsignal-Reserve, mindestens 2/3-Marke):
  let approachDropBar = 0;
  let retreatThresholdBar = Math.max(twoThirdsBar, spec.warningBar + 45);
  if (squad.targetTimeMs > 0 && squad.startTimeMs > 0 && squad.targetTimeMs > squad.startTimeMs) {
    const approachMins = (squad.targetTimeMs - squad.startTimeMs) / 60000;
    approachDropBar = Math.max(1, Math.round(approachMins * barPerMin));
    // Doppelter Hinweg (2 × Hinwegverbrauch) + Restdruckwarner (55 bar)
    const doubleApproachWithWarning = 2 * approachDropBar + spec.warningBar;
    retreatThresholdBar = Math.min(
      lowestStartBar,
      Math.max(twoThirdsBar, spec.warningBar + 45, doubleApproachWithWarning)
    );
  }

  const isOneThirdReached = isRunning && lowestEstimatedBar <= oneThirdBar;
  const isTwoThirdsReached = isRunning && lowestEstimatedBar <= twoThirdsBar;

  // Kontrollintervall: alle 10 Minuten Standard, alle 5 Minuten bei Rückzug / < Rückzugsdruck / Mayday
  const checkIntervalSec =
    squad.status === 'retreating' ||
    squad.status === 'mayday' ||
    lowestEstimatedBar <= retreatThresholdBar
      ? 300
      : 600;

  let nextCheckInSec = checkIntervalSec;
  if (isRunning && referenceTimeMs > 0) {
    const secSinceCheck = Math.floor((nowMs - referenceTimeMs) / 1000);
    nextCheckInSec = checkIntervalSec - secSinceCheck;
  }

  const isCheckDue = isRunning && nextCheckInSec <= 0;
  const isCriticalPressure = isRunning && lowestEstimatedBar <= spec.warningBar + 5;
  const isWarningPressure =
    isRunning && !isCriticalPressure && lowestEstimatedBar <= retreatThresholdBar;

  return {
    elapsedMs,
    elapsedFormatted: formatDuration(elapsedMs),
    missionRemainingSec,
    isMissionTimeExpired,
    lowestStartBar,
    lowestReportedBar,
    lowestEstimatedBar,
    barPerMin,
    remainingMinutesToWarning,
    approachDropBar,
    retreatThresholdBar,
    oneThirdBar,
    twoThirdsBar,
    isOneThirdReached,
    isTwoThirdsReached,
    nextCheckInSec,
    isCheckDue,
    isWarningPressure,
    isCriticalPressure,
    memberTelemetry,
  };
}
