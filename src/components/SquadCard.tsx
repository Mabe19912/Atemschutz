import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Flag,
  Gauge,
  LogOut,
  Play,
  Radio,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { Squad, WorkloadLevel } from '../types/asu';
import {
  computeSquadTelemetry,
  formatSignedCountdown,
  ROLE_LABELS,
  SCBA_SPECS,
  STATUS_LABELS,
  WORKLOAD_SPECS,
} from '../utils/scbaPhysics';
import { ScbaGaugeBar } from './ScbaGaugeBar';

interface SquadCardProps {
  squad: Squad;
  nowMs: number;
  onStartSquad: (squadId: string) => void;
  onReachTarget: (squadId: string) => void;
  onOpenPressureCheck: (squad: Squad) => void;
  onStartRetreat: (squadId: string) => void;
  onTriggerMayday: (squadId: string) => void;
  onResetMayday?: (squadId: string) => void;
  onFinishSquad: (squadId: string) => void;
  onChangeWorkload: (squadId: string, workload: WorkloadLevel) => void;
}

export const SquadCard: React.FC<SquadCardProps> = ({
  squad,
  nowMs,
  onStartSquad,
  onReachTarget,
  onOpenPressureCheck,
  onStartRetreat,
  onTriggerMayday,
  onResetMayday,
  onFinishSquad,
  onChangeWorkload,
}) => {
  const [copiedRadio, setCopiedRadio] = useState(false);
  const telemetry = computeSquadTelemetry(squad, nowMs);
  const scba = SCBA_SPECS[squad.scbaType] || SCBA_SPECS['300_6L'];

  const isMayday = squad.status === 'mayday';
  const isFinished = squad.status === 'finished';
  const isReady = squad.status === 'ready';
  const isActive = !isReady && !isFinished;

  let containerBorder = 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900';
  if (isMayday) {
    containerBorder = 'border-red-500 bg-red-50 dark:bg-red-950/30';
  } else if (telemetry.isCriticalPressure) {
    containerBorder = 'border-red-300 dark:border-red-700/80 bg-white dark:bg-slate-900';
  } else if (telemetry.isWarningPressure || telemetry.isCheckDue) {
    containerBorder = 'border-amber-600/70 bg-white dark:bg-slate-900';
  }

  let statusColor = 'text-slate-700 dark:text-slate-300';
  if (isMayday || telemetry.isCriticalPressure) statusColor = 'text-red-600 dark:text-red-400';
  else if (squad.status === 'retreating' || telemetry.isWarningPressure || telemetry.isCheckDue)
    statusColor = 'text-amber-600 dark:text-amber-400';
  else if (squad.status === 'inside' || squad.status === 'at_target')
    statusColor = 'text-emerald-600 dark:text-emerald-400';

  const handleCopyRadio = async () => {
    const pressures = telemetry.memberTelemetry.map((m) => `${m.estimatedBar} bar`).join(' / ');
    const loc = squad.lastKnownLocation || squad.task;
    const text = `[FUNK ${squad.radioChannel}] ${squad.callsign} (${ROLE_LABELS[squad.role]}): Druckmeldung ${pressures}, Standort: ${loc}, Einsatzzeit ${telemetry.elapsedFormatted}, Restzeit ca. ${Math.round(telemetry.remainingMinutesToWarning)} min.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedRadio(true);
      window.setTimeout(() => setCopiedRadio(false), 1800);
    } catch {
      // clipboard blocked fallback
    }
  };

  return (
    <article
      className={`rounded-xl border p-5 transition-colors flex flex-col gap-4 ${containerBorder}`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800/80 pb-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white tracking-tight truncate">
              {squad.callsign}
            </h3>
            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${statusColor}`}>
              {isMayday ? (
                <ShieldAlert className="w-4 h-4 shrink-0" />
              ) : telemetry.isCriticalPressure ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : isActive ? (
                <Radio className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {isMayday
                  ? 'MAYDAY · NOTFALL'
                  : telemetry.isCriticalPressure
                  ? 'RESTDRUCKWARNER'
                  : telemetry.isCheckDue
                  ? `${STATUS_LABELS[squad.status]} · ABFRAGE FÄLLIG`
                  : STATUS_LABELS[squad.status]}
              </span>
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{ROLE_LABELS[squad.role]}</span>
            <span aria-hidden="true">·</span>
            <span>{scba.shortLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-slate-700 dark:text-slate-300">{squad.radioChannel}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyRadio}
            title="RP-Funkspruch in Zwischenablage kopieren"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            {copiedRadio ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedRadio ? 'Kopiert' : 'RP-Funk'}</span>
          </button>

          {isActive && !isMayday && (
            <button
              type="button"
              onClick={() => onTriggerMayday(squad.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Mayday</span>
            </button>
          )}

          {isMayday && onResetMayday && (
            <button
              type="button"
              onClick={() => onResetMayday(squad.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Notfall zurücksetzen</span>
            </button>
          )}
        </div>
      </div>

      {/* Digital Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-1">
        <div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400">Countdown (25 Min)</div>
          <div
            className={`mt-0.5 font-mono tabular-nums text-xl font-semibold ${
              telemetry.isMissionTimeExpired ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-white'
            }`}
          >
            {isReady
              ? '25:00'
              : isFinished
              ? telemetry.elapsedFormatted
              : formatSignedCountdown(telemetry.missionRemainingSec)}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400">Nächste Abfrage</div>
          <div
            className={`mt-0.5 font-mono tabular-nums text-xl font-semibold ${
              telemetry.isCheckDue
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {isReady ? '10:00' : isFinished ? '—' : formatSignedCountdown(telemetry.nextCheckInSec)}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400">Niedrigster Druck</div>
          <div
            className={`mt-0.5 font-mono tabular-nums text-xl font-semibold ${
              telemetry.isCriticalPressure
                ? 'text-red-600 dark:text-red-400'
                : telemetry.isWarningPressure
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {telemetry.lowestEstimatedBar} <span className="text-xs font-normal text-slate-600 dark:text-slate-400">bar</span>
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400">
            Restzeit ({scba.warningBar} bar)
          </div>
          <div className="mt-0.5 font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-slate-100">
            {isFinished
              ? '—'
              : `~${Math.max(0, Math.round(telemetry.remainingMinutesToWarning))} min`}
          </div>
        </div>
      </div>

      {/* Member Pressures */}
      <div className="space-y-2.5 border-t border-slate-200/80 dark:border-slate-800/80 pt-3">
        {telemetry.memberTelemetry.map((member) => (
          <div key={member.id} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-400 w-8 shrink-0">
                  {member.roleLabel}
                </span>
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{member.name}</span>
                {member.deviceNumber && (
                  <span className="text-slate-500 font-mono text-[11px] hidden sm:inline">
                    · {member.deviceNumber}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                <span className="text-slate-500 text-[11px]">
                  Start {member.startBar} / Gemeldet {member.lastBar}
                </span>
                <span className="text-slate-900 dark:text-slate-100 font-semibold w-16 text-right">
                  {member.estimatedBar} bar
                </span>
              </div>
            </div>
            <ScbaGaugeBar
              scbaType={squad.scbaType}
              estimatedBar={member.estimatedBar}
              retreatThresholdBar={telemetry.retreatThresholdBar}
            />
          </div>
        ))}
      </div>

      {/* Task, Location & AMV Workload */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 dark:border-slate-800/80 pt-3 text-xs">
        <div className="text-slate-700 dark:text-slate-300 space-y-0.5 min-w-0">
          <div className="truncate">
            <span className="text-slate-500">Auftrag:</span> {squad.task}
          </div>
          <div className="truncate">
            <span className="text-slate-500">Standort / Lage:</span>{' '}
            <span className="text-slate-800 dark:text-slate-200">
              {squad.lastKnownLocation || 'Noch am Zugang / Verteiler'}
            </span>
            <span className="text-slate-500">
              {' '}· 1/3: {telemetry.oneThirdBar} bar · 2/3: {telemetry.twoThirdsBar} bar · Umkehr {telemetry.retreatThresholdBar} bar
            </span>
          </div>
        </div>

        {!isFinished && (
          <label className="flex items-center gap-2 shrink-0">
            <span className="text-slate-500">Belastung:</span>
            <select
              value={squad.workload}
              onChange={(e) => onChangeWorkload(squad.id, e.target.value as WorkloadLevel)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              {Object.values(WORKLOAD_SPECS).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {/* Action Controls */}
      {!isFinished && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {isReady ? (
            <button
              type="button"
              onClick={() => onStartSquad(squad.id)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Anschluss / Vorgehen starten</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenPressureCheck(squad)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  telemetry.isCheckDue
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700'
                }`}
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>Druck abfragen</span>
              </button>

              {squad.status === 'inside' && (
                <button
                  type="button"
                  onClick={() => onReachTarget(squad.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-xs font-medium text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Ziel erreicht</span>
                </button>
              )}

              {(squad.status === 'inside' || squad.status === 'at_target') && (
                <button
                  type="button"
                  onClick={() => onStartRetreat(squad.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-xs font-medium text-amber-800 dark:text-amber-300 transition-colors whitespace-nowrap shrink-0"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Rückzug</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onFinishSquad(squad.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 hover:bg-slate-200 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors whitespace-nowrap shrink-0 ml-auto"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Abmelden</span>
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
};
