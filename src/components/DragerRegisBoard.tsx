import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flag,
  Gauge,
  Lightbulb,
  LogOut as ExitIcon,
  Pencil,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CALLSIGN_PRESETS } from '../data/gtaPresets';
import type {
  Firefighter,
  ScbaType,
  Squad,
  SquadMember,
  SquadRole,
  WorkloadLevel,
} from '../types/asu';
import {
  computeSquadTelemetry,
  formatSignedCountdown,
  ROLE_LABELS,
  SCBA_SPECS,
  STATUS_LABELS,
  WORKLOAD_SPECS,
} from '../utils/scbaPhysics';
import {
  playDragerKeyBeep,
  playDragerStartBeep,
  playDragerStopBeep,
} from '../utils/soundAlerts';
import type { DutyUser } from './RpLoginModal';

interface SlotDraft {
  callsign: string;
  customCallsign: boolean;
  role: SquadRole;
  task: string;
  scbaType: ScbaType;
  workload: WorkloadLevel;
  tfName: string;
  tfDevice: string;
  tfBar: number;
  tm1Name: string;
  tm1Device: string;
  tm1Bar: number;
  hasTm2: boolean;
  tm2Name: string;
  tm2Device: string;
  tm2Bar: number;
  location: string;
}

function createInitialDraft(slotNumber: number): SlotDraft {
  return {
    callsign: '',
    customCallsign: false,
    role: slotNumber === 2 ? 'sicherungstrupp' : 'angriffstrupp',
    task: '',
    scbaType: '300_6L',
    workload: 'normal',
    tfName: '',
    tfDevice: `PA-${slotNumber}01`,
    tfBar: 300,
    tm1Name: '',
    tm1Device: `PA-${slotNumber}02`,
    tm1Bar: 300,
    hasTm2: false,
    tm2Name: '',
    tm2Device: `PA-${slotNumber}03`,
    tm2Bar: 300,
    location: '',
  };
}

interface DragerRegisBoardProps {
  squads: Squad[];
  firefighters: Firefighter[];
  clockedInUsers: DutyUser[];
  registeredUsers?: Array<DutyUser & { clockedIn?: boolean }>;
  vehicleCallsigns?: string[];
  defaultRadioChannel: string;
  nowMs: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onCreateSlotSquad: (payload: {
    callsign: string;
    role: SquadRole;
    task: string;
    radioChannel: string;
    scbaType: ScbaType;
    workload: WorkloadLevel;
    members: SquadMember[];
    lastKnownLocation: string;
    startImmediately: boolean;
  }) => void;
  onStartSquad: (squadId: string) => void;
  onUpdateSquadInfo: (
    squadId: string,
    patch: {
      callsign?: string;
      task?: string;
      role?: SquadRole;
      members?: SquadMember[];
      lastKnownLocation?: string;
    }
  ) => void;
  onReachTarget: (squadId: string) => void;
  onOpenPressureCheck: (squad: Squad) => void;
  onStartRetreat: (squadId: string) => void;
  onTriggerMayday: (squadId: string) => void;
  onResetMayday: (squadId: string) => void;
  onResetAllMaydays: () => void;
  onResetBoard: () => void;
  onFinishSquad: (squadId: string) => void;
  onChangeWorkload: (squadId: string, workload: WorkloadLevel) => void;
}

function formatClockSeconds(ms: number): string {
  if (!ms) return '--:--:--';
  return new Date(ms).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatClockShort(ms: number): string {
  if (!ms) return '--:--';
  return new Date(ms).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DragerRegisBoard: React.FC<DragerRegisBoardProps> = ({
  squads,
  firefighters,
  clockedInUsers,
  registeredUsers = [],
  vehicleCallsigns,
  defaultRadioChannel,
  nowMs,
  soundEnabled,
  onToggleSound,
  onCreateSlotSquad,
  onStartSquad,
  onUpdateSquadInfo,
  onReachTarget,
  onOpenPressureCheck,
  onStartRetreat,
  onTriggerMayday,
  onResetMayday,
  onResetAllMaydays,
  onResetBoard,
  onFinishSquad,
  onChangeWorkload,
}) => {
  const [lcdBacklight, setLcdBacklight] = useState(true);
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedSlot, setSelectedSlot] = useState<0 | 1 | 2>(0);
  const [drafts, setDrafts] = useState<Record<number, SlotDraft>>({});
  const [confirmBoardReset, setConfirmBoardReset] = useState(false);

  const hasActiveMayday = squads.some((s) => s.status === 'mayday');
  const hasBoardContent = squads.length > 0 || Object.keys(drafts).length > 0;

  const vehicleOptions =
    vehicleCallsigns && vehicleCallsigns.length > 0 ? vehicleCallsigns : CALLSIGN_PRESETS;

  const clockedInIds = new Set(clockedInUsers.map((u) => u.id));
  const otherRegisteredUsers = registeredUsers.filter((u) => !clockedInIds.has(u.id));

  const playKey = () => {
    if (soundEnabled) playDragerKeyBeep();
  };
  const playStart = () => {
    if (soundEnabled) playDragerStartBeep();
  };
  const playStop = () => {
    if (soundEnabled) playDragerStopBeep();
  };

  // Keep active squads in primary slots 1-3, finished squads after
  const orderedSquads = [
    ...squads.filter((s) => s.status !== 'finished'),
    ...squads.filter((s) => s.status === 'finished'),
  ];

  const totalPages = Math.max(1, Math.ceil(orderedSquads.length / 3));
  const safePage = Math.min(pageIndex, totalPages - 1);
  const visibleSlots: (Squad | null)[] = [0, 1, 2].map(
    (offset) => orderedSquads[safePage * 3 + offset] ?? null
  );

  const getDraft = (slotNumber: number): SlotDraft =>
    drafts[slotNumber] || createInitialDraft(slotNumber);

  const patchDraft = (slotNumber: number, patch: Partial<SlotDraft>) => {
    setDrafts((prev) => {
      const current = prev[slotNumber] || createInitialDraft(slotNumber);
      return { ...prev, [slotNumber]: { ...current, ...patch } };
    });
  };

  const commitDraftSquad = (slotNumber: number, startImmediately: boolean) => {
    const d = getDraft(slotNumber);
    const members: SquadMember[] = [
      {
        id: 'm1',
        name: d.tfName.trim() || `Truppführer ${slotNumber}`,
        roleLabel: 'TF',
        startBar: d.tfBar,
        lastBar: d.tfBar,
        deviceNumber: d.tfDevice.trim() || `PA-${slotNumber}01`,
      },
      {
        id: 'm2',
        name: d.tm1Name.trim() || `Truppmann ${slotNumber}`,
        roleLabel: 'TM1',
        startBar: d.tm1Bar,
        lastBar: d.tm1Bar,
        deviceNumber: d.tm1Device.trim() || `PA-${slotNumber}02`,
      },
    ];
    if (d.hasTm2) {
      members.push({
        id: 'm3',
        name: d.tm2Name.trim() || `Truppmann 2`,
        roleLabel: 'TM2',
        startBar: d.tm2Bar,
        lastBar: d.tm2Bar,
        deviceNumber: d.tm2Device.trim() || `PA-${slotNumber}03`,
      });
    }

    onCreateSlotSquad({
      callsign: d.callsign.trim() || `Trupp ${slotNumber}`,
      role: d.role,
      task: d.task.trim() || 'Atemschutzeinsatz',
      radioChannel: defaultRadioChannel,
      scbaType: d.scbaType,
      workload: d.workload,
      members,
      lastKnownLocation: d.location.trim(),
      startImmediately,
    });

    setDrafts((prev) => {
      const next = { ...prev };
      delete next[slotNumber];
      return next;
    });
  };

  // Trupptaste: cycles active Trupp channel 1 -> 2 -> 3 -> 1
  const handleTruppCycle = () => {
    playKey();
    setSelectedSlot((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
  };

  // Hardware START button acts on currently selected Trupp slot and generates startTimeMs
  const handleHardwareStart = () => {
    const slotNumber = safePage * 3 + selectedSlot + 1;
    const slotSquad = visibleSlots[selectedSlot];
    if (!slotSquad) {
      playStart();
      commitDraftSquad(slotNumber, true);
      return;
    }
    if (slotSquad.status === 'ready') {
      playStart();
      onStartSquad(slotSquad.id);
    }
  };

  const selectedSlotNumber = safePage * 3 + selectedSlot + 1;
  const selectedSquad = visibleSlots[selectedSlot];
  const canStartSelected = !selectedSquad || selectedSquad.status === 'ready';

  return (
    <div className="relative">
      {/* Main Signal-Yellow REGIS 300 Physical Housing */}
      <div className="relative rounded-2xl bg-[#f3c623] p-3 sm:p-4 md:p-5 border-2 border-[#c89d09] shadow-2xl">
        {/* Four Black Rubber Corner Bumpers */}
        <div className="pointer-events-none hidden sm:block absolute -top-1.5 -left-1.5 w-10 h-10 rounded-tl-2xl rounded-br-lg bg-neutral-900 border border-neutral-700" />
        <div className="pointer-events-none hidden sm:block absolute -top-1.5 -right-1.5 w-10 h-10 rounded-tr-2xl rounded-bl-lg bg-neutral-900 border border-neutral-700" />
        <div className="pointer-events-none hidden sm:block absolute -bottom-1.5 -left-1.5 w-10 h-10 rounded-bl-2xl rounded-tr-lg bg-neutral-900 border border-neutral-700" />
        <div className="pointer-events-none hidden sm:block absolute -bottom-1.5 -right-1.5 w-10 h-10 rounded-br-2xl rounded-tl-lg bg-neutral-900 border border-neutral-700" />

        {/* Clipped Black Dry-Erase Marker Pen on Right Edge */}
        <div
          aria-hidden="true"
          className="hidden xl:flex flex-col items-center absolute -right-3.5 top-48 bottom-16 w-4 bg-neutral-900 rounded-full border border-neutral-700 shadow-lg z-20"
        >
          <div className="w-4 h-12 rounded-t-full bg-neutral-800 border-b border-neutral-700" />
          <div className="w-1 h-16 bg-neutral-600 rounded-full mt-2" />
          <span className="mt-auto mb-6 -rotate-90 text-[8px] font-mono text-neutral-400 tracking-widest whitespace-nowrap">
            MARKER
          </span>
        </div>

        {/* Top Handle Cutout */}
        <div className="flex justify-center mb-3">
          <div className="w-44 sm:w-56 h-7 rounded-full bg-slate-50/90 dark:bg-slate-950/90 border-2 border-[#b98f06] shadow-inner flex items-center justify-center">
            <span className="text-[10px] font-mono uppercase tracking-widest text-amber-800 dark:text-amber-300/80">
              Tragegriff · ASÜ
            </span>
          </div>
        </div>

        {/* Electronic Grey Head Console */}
        <div className="rounded-lg bg-[#cfd5dc] border-2 border-neutral-600/70 p-3 sm:p-4 text-slate-900 shadow-inner">
          {/* Console Top Header: DRAGER Brand + REGIS 300 + System Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-400/70">
            <div className="flex items-center gap-2.5">
              <div className="inline-flex items-center gap-1.5">
                <svg
                  viewBox="0 0 28 28"
                  className="w-6 h-6 shrink-0"
                  aria-hidden="true"
                >
                  <rect width="28" height="28" rx="5" fill="#005ca9" />
                  <path
                    d="M7 20V8h6.2c3.5 0 5.8 2.2 5.8 6s-2.3 6-5.8 6H7zm3.4-2.8h2.6c1.8 0 2.7-1.1 2.7-3.2s-.9-3.2-2.7-3.2h-2.6v6.4z"
                    fill="#ffffff"
                  />
                </svg>
                <span
                  className="font-display text-lg font-extrabold tracking-tight"
                  style={{ color: '#005ca9' }}
                >
                  DRAGER
                </span>
              </div>
              <span className="text-[11px] font-mono text-slate-600 hidden sm:inline">
                · Gewählter Kanal: TRUPP {selectedSlotNumber}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-sm sm:text-base font-bold tracking-wider text-slate-800 mr-1">
                REGIS<sup className="text-[10px] ml-0.5">®</sup> 300
              </span>

              <button
                type="button"
                disabled={!hasActiveMayday}
                onClick={() => {
                  playStop();
                  onResetAllMaydays();
                }}
                title={
                  hasActiveMayday
                    ? 'Aktiven Atemschutznotfall (Mayday) auf der Tafel zurücksetzen'
                    : 'Aktuell kein Atemschutznotfall aktiv'
                }
                className={`h-8 px-2.5 rounded border inline-flex items-center gap-1.5 text-[11px] font-mono font-bold transition-colors ${
                  hasActiveMayday
                    ? 'bg-red-600 border-red-300 dark:border-red-900 text-white hover:bg-red-500 shadow animate-pulse'
                    : 'bg-slate-200 border-slate-400 text-slate-500 opacity-60 cursor-not-allowed'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>NOTFALL ZURÜCKSETZEN</span>
              </button>

              {confirmBoardReset ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      playStop();
                      setDrafts({});
                      setPageIndex(0);
                      setSelectedSlot(0);
                      setConfirmBoardReset(false);
                      onResetBoard();
                    }}
                    className="h-8 px-2.5 rounded border border-red-300 dark:border-red-900 bg-red-600 hover:bg-red-500 text-[11px] font-mono font-bold text-white transition-colors"
                  >
                    TAFEL LEEREN?
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playKey();
                      setConfirmBoardReset(false);
                    }}
                    className="h-8 px-2 rounded border border-slate-500 bg-slate-200 hover:bg-white text-[11px] font-mono font-semibold text-slate-800 transition-colors"
                  >
                    Abbruch
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!hasBoardContent}
                  onClick={() => {
                    playKey();
                    setConfirmBoardReset(true);
                  }}
                  title="Ganze Atemschutztafel zurücksetzen (alle Trupps & Entwürfe leeren)"
                  className="h-8 px-2.5 rounded border border-slate-500 bg-slate-200 hover:bg-amber-100 hover:border-amber-700 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-slate-800 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>TAFEL ZURÜCKSETZEN</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (!soundEnabled) playDragerKeyBeep();
                  onToggleSound();
                }}
                title={
                  soundEnabled
                    ? 'Tafeltöne aktiv (Tastentöne, Zeit- & Druckalarme) — klicken zum Abschalten'
                    : 'Tafeltöne abgeschaltet — klicken zum Einschalten'
                }
                className={`h-8 px-2.5 rounded border inline-flex items-center gap-1.5 text-[11px] font-mono font-bold transition-colors ${
                  soundEnabled
                    ? 'bg-emerald-100 border-emerald-300 dark:border-emerald-700 text-emerald-900 hover:bg-emerald-50'
                    : 'bg-red-100 border-red-300 dark:border-red-700 text-red-900 hover:bg-red-50'
                }`}
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>TÖNE AN</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>TÖNE AUS</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  playKey();
                  setLcdBacklight((v) => !v);
                }}
                title="Display-Beleuchtung umschalten"
                className={`w-8 h-8 rounded border flex items-center justify-center transition-colors ${
                  lcdBacklight
                    ? 'bg-lime-200 border-slate-300 dark:border-slate-600 text-slate-900'
                    : 'bg-slate-200 border-slate-500 text-slate-600 hover:bg-white'
                }`}
              >
                <Lightbulb className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Electronic Row: Trupptaste / Start / Page + 3 LCD Timers & Channel Buttons 1/2/3 */}
          <div className="pt-3 flex flex-col lg:flex-row items-stretch gap-3">
            {/* Left Hardware Key Cluster: TRUPP-Taste + START-Taste + Up/Down */}
            <div className="flex lg:flex-col items-center justify-between lg:justify-center gap-2 bg-slate-300/70 rounded-lg px-2.5 py-2 border border-slate-400/70 shrink-0">
              <button
                type="button"
                onClick={handleTruppCycle}
                title="Trupptaste: Zwischen Trupp 1, 2 und 3 wechseln"
                className="px-2.5 py-1.5 rounded bg-[#c81e1e] hover:bg-[#e11d48] active:translate-y-0.5 text-slate-900 dark:text-white font-mono text-[11px] font-bold border-2 border-red-950 shadow transition-all"
              >
                TRUPP
              </button>

              <button
                type="button"
                disabled={!canStartSelected}
                onClick={handleHardwareStart}
                title={
                  canStartSelected
                    ? `Startzeit für Trupp ${selectedSlotNumber} jetzt generieren`
                    : `Trupp ${selectedSlotNumber} läuft bereits`
                }
                className="px-2.5 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 active:translate-y-0.5 text-white font-mono text-[11px] font-bold border-2 border-emerald-950 shadow transition-all inline-flex items-center gap-1"
              >
                <Play className="w-3 h-3 fill-white" />
                <span>START</span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => {
                    playKey();
                    setPageIndex((p) => Math.max(0, p - 1));
                  }}
                  title="Vorherige 3 Trupps"
                  className="w-7 h-7 rounded-full bg-[#c81e1e] hover:bg-[#dc2626] disabled:opacity-40 text-slate-900 dark:text-white flex items-center justify-center border border-red-950 shadow"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages - 1}
                  onClick={() => {
                    playKey();
                    setPageIndex((p) => Math.min(totalPages - 1, p + 1));
                  }}
                  title="Nächste 3 Trupps"
                  className="w-7 h-7 rounded-full bg-[#c81e1e] hover:bg-[#dc2626] disabled:opacity-40 text-slate-900 dark:text-white flex items-center justify-center border border-red-950 shadow"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 3 Electronic LCD Slots */}
            <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {visibleSlots.map((slotSquad, idx) => {
                const slotNumber = safePage * 3 + idx + 1;
                const isSelected = selectedSlot === idx;
                const tel = slotSquad ? computeSquadTelemetry(slotSquad, nowMs) : null;
                const isRunning =
                  slotSquad &&
                  (slotSquad.status === 'inside' ||
                    slotSquad.status === 'at_target' ||
                    slotSquad.status === 'retreating' ||
                    slotSquad.status === 'mayday');

                const isAlarm =
                  Boolean(slotSquad?.status === 'mayday') ||
                  Boolean(tel?.isCriticalPressure) ||
                  Boolean(tel?.isMissionTimeExpired) ||
                  Boolean(tel?.isCheckDue);

                return (
                  <div
                    key={slotNumber}
                    onClick={() => setSelectedSlot(idx as 0 | 1 | 2)}
                    className={`cursor-pointer flex flex-col items-center gap-2 rounded-lg p-2.5 border-2 transition-all ${
                      isSelected
                        ? 'bg-slate-200 border-[#005ca9] shadow-md'
                        : 'bg-slate-300/60 border-slate-400/60 hover:border-slate-500'
                    }`}
                  >
                    {/* Status LED Dot */}
                    <div className="flex items-center justify-between w-full px-1">
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          isSelected ? 'text-[#005ca9]' : 'text-slate-600'
                        }`}
                      >
                        TRUPP {slotNumber} {isSelected ? '· AKTIV' : ''}
                      </span>
                      <span
                        className={`w-2.5 h-2.5 rounded-full border border-slate-300 dark:border-slate-700 ${
                          slotSquad?.status === 'mayday' ||
                          tel?.isCriticalPressure ||
                          tel?.isMissionTimeExpired
                            ? 'bg-red-600 animate-ping'
                            : tel?.isCheckDue
                            ? 'bg-amber-500 animate-pulse'
                            : isRunning
                            ? 'bg-emerald-500'
                            : slotSquad?.status === 'ready'
                            ? 'bg-sky-500'
                            : 'bg-slate-500'
                        }`}
                      />
                    </div>

                    {/* Monochrome Segmented LCD Screen */}
                    <div
                      className={`w-full rounded border-2 border-slate-300 dark:border-slate-700 px-3 py-2 font-mono tabular-nums shadow-inner transition-colors ${
                        slotSquad?.status === 'mayday' ||
                        tel?.isMissionTimeExpired ||
                        (isRunning && (tel?.lowestEstimatedBar ?? 999) <= 10)
                          ? 'bg-red-200 text-red-950'
                          : lcdBacklight
                          ? 'bg-[#b5d67e] text-slate-950'
                          : 'bg-[#8c9d80] text-slate-900'
                      }`}
                    >
                      {!slotSquad || !tel ? (
                        <div className="text-center py-1">
                          <div className="text-[10px] opacity-75">TRUPP {slotNumber} · BEREIT</div>
                          <div className="text-2xl font-bold tracking-widest opacity-65">
                            25:00
                          </div>
                          <div className="text-[10px] opacity-70">STARTZEIT BEI START</div>
                        </div>
                      ) : (
                        <div>
                          <div className="flex items-center justify-between text-[10px] font-bold">
                            <span className="truncate max-w-[115px]">
                              {slotSquad.status === 'mayday'
                                ? 'MAYDAY!'
                                : slotSquad.status === 'ready'
                                ? 'WARTET START'
                                : slotSquad.status === 'finished'
                                ? 'ABGEMELDET'
                                : tel.lowestEstimatedBar <= 10
                                ? 'DRUCK LEER!'
                                : tel.isMissionTimeExpired
                                ? 'ZEIT ENDE!'
                                : tel.isCheckDue
                                ? 'ABFRAGE!'
                                : 'REST (25 MIN)'}
                            </span>
                            <span>~{tel.lowestEstimatedBar} bar</span>
                          </div>
                          <div
                            className={`text-2xl font-bold tracking-wider text-center leading-tight my-0.5 ${
                              isAlarm ? 'animate-pulse' : ''
                            }`}
                          >
                            {slotSquad.status === 'ready'
                              ? '25:00'
                              : slotSquad.status === 'finished'
                              ? tel.elapsedFormatted
                              : formatSignedCountdown(tel.missionRemainingSec)}
                          </div>
                          <div className="flex items-center justify-between text-[10px] opacity-85">
                            <span>
                              {isRunning
                                ? `ABFR ${formatSignedCountdown(tel.nextCheckInSec)}`
                                : `GES ${tel.elapsedFormatted}`}
                            </span>
                            <span>UMK {tel.retreatThresholdBar}b</span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Red Numbered Trupptaste (1 / 2 / 3) */}
                    <div className="flex items-center justify-center gap-2 w-full">
                      <Users className="w-4 h-4 text-slate-700" />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playKey();
                          setSelectedSlot(idx as 0 | 1 | 2);
                        }}
                        title={`Zu Trupp ${slotNumber} wechseln`}
                        className={`w-9 h-8 rounded font-mono text-sm font-bold border-2 shadow transition-all ${
                          isSelected
                            ? 'bg-[#e11d48] text-slate-900 dark:text-white border-red-950 ring-2 ring-[#005ca9]'
                            : 'bg-[#c81e1e] hover:bg-[#dc2626] text-slate-900 dark:text-white border-red-950'
                        }`}
                      >
                        {slotNumber}
                      </button>

                      {slotSquad && isRunning ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playKey();
                            setSelectedSlot(idx as 0 | 1 | 2);
                            onOpenPressureCheck(slotSquad);
                          }}
                          className="px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-[10px] font-semibold text-slate-900 dark:text-white"
                        >
                          Abfrage
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedSlot(idx as 0 | 1 | 2);
                            if (!slotSquad) {
                              playStart();
                              commitDraftSquad(slotNumber, true);
                            } else if (slotSquad.status === 'ready') {
                              playStart();
                              onStartSquad(slotSquad.id);
                            }
                          }}
                          className="px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-[10px] font-semibold text-white"
                        >
                          Start
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Black Clipboard Clamp Bar */}
        <div className="mt-3 rounded-t-md bg-neutral-900 h-7 border-x border-t border-neutral-700 flex items-center justify-between px-4">
          <span className="text-[10px] font-mono text-neutral-400">
            REGISTRIERKARTE · FwDV 7
          </span>
          <div className="w-16 h-2.5 rounded-full bg-neutral-700" />
          <span className="text-[10px] font-mono text-neutral-400">
            {clockedInUsers.length} EINGESTEMPELT · {orderedSquads.length} TRUPP(S)
          </span>
        </div>

        {/* White/Metallic Lined Dry-Erase 3-Column Sheet with Yellow Side Margin Tabs */}
        <div className="flex bg-[#eef1f5] border-2 border-neutral-800 rounded-b-lg overflow-hidden text-slate-900">
          {/* Left Yellow Icon Margin Rail (Desktop) */}
          <div className="hidden md:flex flex-col justify-between w-10 shrink-0 bg-[#f7d247] border-r-2 border-slate-400 py-4 items-center text-slate-800">
            <div className="flex flex-col items-center gap-0.5" title="Trupp & Personal">
              <Users className="w-4 h-4" />
              <span className="text-[8px] font-bold">TRUPP</span>
            </div>
            <div className="flex flex-col items-center gap-0.5" title="START / Anschlussdruck">
              <Play className="w-4 h-4 fill-slate-800" />
              <span className="text-[8px] font-bold">START</span>
            </div>
            <div className="flex flex-col items-center gap-0.5" title="10 Min / 1. Druckabfrage">
              <Clock className="w-4 h-4" />
              <span className="text-[8px] font-bold">1/3</span>
            </div>
            <div className="flex flex-col items-center gap-0.5" title="20 Min / Rückzug">
              <RotateCcw className="w-4 h-4" />
              <span className="text-[8px] font-bold">2/3</span>
            </div>
            <div className="flex flex-col items-center gap-0.5" title="STOP / Abmeldung">
              <div className="w-3.5 h-3.5 rounded-full border-2 border-red-300 dark:border-red-700 bg-red-600" />
              <span className="text-[8px] font-bold text-red-900">STOP</span>
            </div>
            <div className="flex flex-col items-center gap-0.5" title="Standort & Notizen">
              <Pencil className="w-4 h-4" />
              <span className="text-[8px] font-bold">NOTIZ</span>
            </div>
          </div>

          {/* 3 Vertical Trupp Columns */}
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 divide-y-2 lg:divide-y-0 lg:divide-x-2 divide-slate-400">
            {visibleSlots.map((slotSquad, idx) => {
              const slotNumber = safePage * 3 + idx + 1;
              const isSelected = selectedSlot === idx;

              // EMPTY SLOT -> Inline editable draft form directly on the DRAGER REGIS 300 board!
              if (!slotSquad) {
                const draft = getDraft(slotNumber);
                const spec = SCBA_SPECS[draft.scbaType];
                return (
                  <div
                    key={`draft-${slotNumber}`}
                    onClick={() => setSelectedSlot(idx as 0 | 1 | 2)}
                    className={`flex flex-col divide-y divide-slate-300 transition-colors ${
                      isSelected ? 'bg-amber-50/40 ring-2 ring-inset ring-[#005ca9]/40' : 'bg-white'
                    }`}
                  >
                    {/* Row 1: Callsign / Role / Task */}
                    <div className="px-3 py-2.5 bg-slate-200/70 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center justify-center w-5 h-5 rounded font-mono text-[11px] font-bold ${
                              isSelected
                                ? 'bg-[#005ca9] text-slate-900 dark:text-white'
                                : 'bg-neutral-900 text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {slotNumber}
                          </span>
                          <span className="text-[11px] font-bold text-slate-700">
                            TRUPP {slotNumber} EINTRAGEN
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500">
                          {isSelected ? 'AKTIV' : 'FREI'}
                        </span>
                      </div>

                      <select
                        value={draft.customCallsign ? '__custom__' : draft.callsign}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === '__custom__') {
                            patchDraft(slotNumber, { customCallsign: true, callsign: '' });
                          } else {
                            patchDraft(slotNumber, { customCallsign: false, callsign: val });
                          }
                        }}
                        aria-label={`Fahrzeug für Trupp ${slotNumber} auswählen`}
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#005ca9]"
                      >
                        <option value="">Fahrzeug auswählen...</option>
                        {vehicleOptions.map((preset) => (
                          <option key={preset} value={preset}>
                            {preset}
                          </option>
                        ))}
                        <option value="__custom__">Eigenes Fahrzeug / Funkrufname...</option>
                      </select>
                      {draft.customCallsign && (
                        <input
                          type="text"
                          maxLength={64}
                          value={draft.callsign}
                          onChange={(e) => patchDraft(slotNumber, { callsign: e.target.value })}
                          placeholder="Eigenen Funkrufnamen eingeben..."
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005ca9]"
                        />
                      )}

                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={draft.role}
                          onChange={(e) =>
                            patchDraft(slotNumber, { role: e.target.value as SquadRole })
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800"
                        >
                          {Object.entries(ROLE_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <select
                          value={draft.scbaType}
                          onChange={(e) => {
                            const nextType = e.target.value as ScbaType;
                            const nom = SCBA_SPECS[nextType].nominalBar;
                            patchDraft(slotNumber, {
                              scbaType: nextType,
                              tfBar: nom,
                              tm1Bar: nom,
                              tm2Bar: nom,
                            });
                          }}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-800"
                        >
                          {Object.values(SCBA_SPECS).map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.shortLabel}
                            </option>
                          ))}
                        </select>
                      </div>

                      <input
                        type="text"
                        maxLength={120}
                        value={draft.task}
                        onChange={(e) => patchDraft(slotNumber, { task: e.target.value })}
                        placeholder="Einsatzauftrag (optional)..."
                        className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005ca9]"
                      />
                    </div>

                    {/* Row 2: Manual Entry or Pick from Eingestempelte Users for TF / TM1 / TM2 */}
                    <div className="px-3 py-2.5 space-y-2.5">
                      {/* TF */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                          <span>TRUPPFÜHRER (TF)</span>
                          <span>Gerät / bar</span>
                        </div>
                        <div className="grid grid-cols-12 gap-1.5">
                          <input
                            type="text"
                            maxLength={80}
                            value={draft.tfName}
                            onChange={(e) => patchDraft(slotNumber, { tfName: e.target.value })}
                            placeholder="Truppführer Name..."
                            className="col-span-6 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400"
                          />
                          <input
                            type="text"
                            maxLength={24}
                            value={draft.tfDevice}
                            onChange={(e) => patchDraft(slotNumber, { tfDevice: e.target.value })}
                            className="col-span-3 rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-mono text-slate-800"
                          />
                          <input
                            type="number"
                            min={50}
                            max={350}
                            value={draft.tfBar}
                            onChange={(e) =>
                              patchDraft(slotNumber, { tfBar: Number(e.target.value) || spec.nominalBar })
                            }
                            className="col-span-3 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono text-slate-900 text-right"
                          />
                        </div>
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              playKey();
                              patchDraft(slotNumber, { tfName: e.target.value });
                            }
                          }}
                          className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
                        >
                          <option value="">
                            {registeredUsers.length > 0
                              ? `Aus RP-Usern (${registeredUsers.length}) / Personal ziehen...`
                              : 'Aus Personalstamm wählen...'}
                          </option>
                          {clockedInUsers.length > 0 && (
                            <optgroup label="Eingestempelte User (Im Dienst)">
                              {clockedInUsers.map((u) => (
                                <option key={`tf-u-${u.id}`} value={u.rpName}>
                                  {u.rpName} {u.rank ? `(${u.rank})` : ''}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {otherRegisteredUsers.length > 0 && (
                            <optgroup label="Registrierte RP-Benutzer">
                              {otherRegisteredUsers.map((u) => (
                                <option key={`tf-reg-${u.id}`} value={u.rpName}>
                                  {u.rpName} {u.rank ? `(${u.rank})` : ''}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label="Personalstamm BF Köln">
                            {firefighters
                              .filter((f) => f.status !== 'locked')
                              .map((f) => (
                                <option key={`tf-ff-${f.id}`} value={f.name}>
                                  {f.name} · {f.rank}
                                </option>
                              ))}
                          </optgroup>
                        </select>
                      </div>

                      {/* TM1 */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] font-bold text-slate-600">
                          <span>TRUPPMANN 1 (TM1)</span>
                          <button
                            type="button"
                            onClick={() => {
                              playKey();
                              patchDraft(slotNumber, { hasTm2: !draft.hasTm2 });
                            }}
                            className="text-[10px] text-[#005ca9] hover:underline font-semibold"
                          >
                            {draft.hasTm2 ? '− TM2 entfernen' : '+ TM2 (3er-Trupp)'}
                          </button>
                        </div>
                        <div className="grid grid-cols-12 gap-1.5">
                          <input
                            type="text"
                            maxLength={80}
                            value={draft.tm1Name}
                            onChange={(e) => patchDraft(slotNumber, { tm1Name: e.target.value })}
                            placeholder="Truppmann 1 Name..."
                            className="col-span-6 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400"
                          />
                          <input
                            type="text"
                            maxLength={24}
                            value={draft.tm1Device}
                            onChange={(e) => patchDraft(slotNumber, { tm1Device: e.target.value })}
                            className="col-span-3 rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-mono text-slate-800"
                          />
                          <input
                            type="number"
                            min={50}
                            max={350}
                            value={draft.tm1Bar}
                            onChange={(e) =>
                              patchDraft(slotNumber, { tm1Bar: Number(e.target.value) || spec.nominalBar })
                            }
                            className="col-span-3 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono text-slate-900 text-right"
                          />
                        </div>
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              playKey();
                              patchDraft(slotNumber, { tm1Name: e.target.value });
                            }
                          }}
                          className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
                        >
                          <option value="">
                            {registeredUsers.length > 0
                              ? `Aus RP-Usern (${registeredUsers.length}) / Personal ziehen...`
                              : 'Aus Personalstamm wählen...'}
                          </option>
                          {clockedInUsers.length > 0 && (
                            <optgroup label="Eingestempelte User (Im Dienst)">
                              {clockedInUsers.map((u) => (
                                <option key={`tm1-u-${u.id}`} value={u.rpName}>
                                  {u.rpName} {u.rank ? `(${u.rank})` : ''}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {otherRegisteredUsers.length > 0 && (
                            <optgroup label="Registrierte RP-Benutzer">
                              {otherRegisteredUsers.map((u) => (
                                <option key={`tm1-reg-${u.id}`} value={u.rpName}>
                                  {u.rpName} {u.rank ? `(${u.rank})` : ''}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label="Personalstamm BF Köln">
                            {firefighters
                              .filter((f) => f.status !== 'locked')
                              .map((f) => (
                                <option key={`tm1-ff-${f.id}`} value={f.name}>
                                  {f.name} · {f.rank}
                                </option>
                              ))}
                          </optgroup>
                        </select>
                      </div>

                      {/* Optional TM2 */}
                      {draft.hasTm2 && (
                        <div className="space-y-1 pt-1 border-t border-slate-200">
                          <div className="text-[10px] font-bold text-slate-600">
                            TRUPPMANN 2 (TM2)
                          </div>
                          <div className="grid grid-cols-12 gap-1.5">
                            <input
                              type="text"
                              maxLength={80}
                              value={draft.tm2Name}
                              onChange={(e) => patchDraft(slotNumber, { tm2Name: e.target.value })}
                              placeholder="Truppmann 2 Name..."
                              className="col-span-6 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400"
                            />
                            <input
                              type="text"
                              maxLength={24}
                              value={draft.tm2Device}
                              onChange={(e) => patchDraft(slotNumber, { tm2Device: e.target.value })}
                              className="col-span-3 rounded border border-slate-300 bg-white px-1.5 py-1 text-[11px] font-mono text-slate-800"
                            />
                            <input
                              type="number"
                              min={50}
                              max={350}
                              value={draft.tm2Bar}
                              onChange={(e) =>
                                patchDraft(slotNumber, { tm2Bar: Number(e.target.value) || spec.nominalBar })
                              }
                              className="col-span-3 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs font-mono text-slate-900 text-right"
                            />
                          </div>
                          <select
                            value=""
                            onChange={(e) => {
                              if (e.target.value) {
                                playKey();
                                patchDraft(slotNumber, { tm2Name: e.target.value });
                              }
                            }}
                            className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"
                          >
                            <option value="">Aus RP-Usern / Personal ziehen...</option>
                            {clockedInUsers.length > 0 && (
                              <optgroup label="Eingestempelte User (Im Dienst)">
                                {clockedInUsers.map((u) => (
                                  <option key={`tm2-u-${u.id}`} value={u.rpName}>
                                    {u.rpName} {u.rank ? `(${u.rank})` : ''}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {otherRegisteredUsers.length > 0 && (
                              <optgroup label="Registrierte RP-Benutzer">
                                {otherRegisteredUsers.map((u) => (
                                  <option key={`tm2-reg-${u.id}`} value={u.rpName}>
                                    {u.rpName} {u.rank ? `(${u.rank})` : ''}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <optgroup label="Personalstamm BF Köln">
                              {firefighters
                                .filter((f) => f.status !== 'locked')
                                .map((f) => (
                                  <option key={`tm2-ff-${f.id}`} value={f.name}>
                                    {f.name} · {f.rank}
                                  </option>
                                ))}
                            </optgroup>
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Row 3: START (Startzeit wird erst beim Drücken auf START generiert!) */}
                    <div className="px-3 py-2.5 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold text-slate-500 uppercase">
                          START · Startzeit
                        </div>
                        <div className="font-mono text-xs text-slate-600">
                          --:--:-- (erst bei START)
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playKey();
                            commitDraftSquad(slotNumber, false);
                          }}
                          title="Trupp ohne Timer in Bereitschaft auf Tafel eintragen"
                          className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-800"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Bereit</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            playStart();
                            commitDraftSquad(slotNumber, true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-[11px] font-bold text-white shadow"
                        >
                          <Play className="w-3 h-3 fill-white" />
                          <span>START</span>
                        </button>
                      </div>
                    </div>

                    {/* Row 4 & 5 placeholders matching board layout */}
                    <div className="px-3 py-2 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                      1/3 · Ziel & 10-Min-Abfrage nach START
                    </div>

                    {/* Row 6: Notizfeld / Standort */}
                    <div className="px-3 py-2.5 bg-slate-50/90 mt-auto">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                        Standort / Notiz
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={draft.location}
                        onChange={(e) => patchDraft(slotNumber, { location: e.target.value })}
                        placeholder="z. B. Eingang West / 1. OG..."
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400"
                      />
                    </div>
                  </div>
                );
              }

              // OCCUPIED SLOT (Ready / Running / Mayday / Finished)
              const tel = computeSquadTelemetry(slotSquad, nowMs);
              const spec = SCBA_SPECS[slotSquad.scbaType] || SCBA_SPECS['300_6L'];
              const isMayday = slotSquad.status === 'mayday';
              const isFinished = slotSquad.status === 'finished';
              const isReady = slotSquad.status === 'ready';
              const isRunning = !isReady && !isFinished;

              return (
                <div
                  key={slotSquad.id}
                  onClick={() => setSelectedSlot(idx as 0 | 1 | 2)}
                  className={`flex flex-col divide-y divide-slate-300 transition-colors ${
                    isMayday
                      ? 'bg-red-50'
                      : isFinished
                      ? 'bg-slate-100 opacity-85'
                      : isSelected
                      ? 'bg-white ring-2 ring-inset ring-[#005ca9]/50'
                      : 'bg-white'
                  }`}
                >
                  {/* Row 1: Header / Callsign / Role / Task */}
                  <div
                    className={`px-3.5 py-2.5 space-y-1.5 ${
                      isMayday
                        ? 'bg-red-600 text-white'
                        : isRunning && tel.isCriticalPressure
                        ? 'bg-red-100 text-slate-900'
                        : 'bg-slate-200/80 text-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center w-5 h-5 rounded font-mono text-[11px] font-bold shrink-0 ${
                            isSelected
                              ? 'bg-[#005ca9] text-slate-900 dark:text-white'
                              : 'bg-neutral-900 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {slotNumber}
                        </span>
                        {isReady ? (
                          <select
                            value={slotSquad.callsign}
                            onChange={(e) => {
                              if (e.target.value) {
                                onUpdateSquadInfo(slotSquad.id, { callsign: e.target.value });
                              }
                            }}
                            aria-label={`Fahrzeug für Trupp ${slotNumber} wechseln`}
                            className="min-w-0 flex-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#005ca9]"
                          >
                            {!vehicleOptions.includes(slotSquad.callsign) && (
                              <option value={slotSquad.callsign}>{slotSquad.callsign}</option>
                            )}
                            {vehicleOptions.map((preset) => (
                              <option key={preset} value={preset}>
                                {preset}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs font-bold truncate">
                            {slotSquad.callsign}
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded shrink-0 ${
                          isMayday
                            ? 'bg-white text-red-700'
                            : slotSquad.status === 'ready'
                            ? 'bg-sky-100 text-sky-900'
                            : isFinished
                            ? 'bg-slate-300 text-slate-700'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {STATUS_LABELS[slotSquad.status]}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium truncate opacity-90">
                        {ROLE_LABELS[slotSquad.role]}
                      </span>
                      <span className="font-mono text-[10px] opacity-80 shrink-0">
                        {spec.shortLabel}
                      </span>
                    </div>

                    <div className="text-[11px] opacity-85 truncate">
                      Auftrag: {slotSquad.task}
                    </div>
                  </div>

                  {/* Row 2: Squad Members (TF / TM1 / TM2) — Editable when Ready, plus live pressure */}
                  <div className="px-3.5 py-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                      <span>AGT / Gerät</span>
                      <span>Start → Aktuell</span>
                    </div>
                    {tel.memberTelemetry.map((m, mIdx) => (
                      <div
                        key={m.id}
                        className="space-y-1 border-b border-slate-200/80 last:border-b-0 pb-1.5 last:pb-0"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex items-center gap-1 flex-1">
                            <span className="font-mono font-bold text-slate-700 shrink-0">
                              {m.roleLabel}
                            </span>
                            {isReady ? (
                              <input
                                type="text"
                                maxLength={80}
                                value={slotSquad.members[mIdx]?.name || ''}
                                onChange={(e) => {
                                  const nextMembers = slotSquad.members.map((mem, idx2) =>
                                    idx2 === mIdx ? { ...mem, name: e.target.value } : mem
                                  );
                                  onUpdateSquadInfo(slotSquad.id, { members: nextMembers });
                                }}
                                placeholder="Name eingeben..."
                                className="w-full rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 text-xs text-slate-900"
                              />
                            ) : (
                              <span className="font-medium text-slate-900 truncate">
                                {m.name}
                              </span>
                            )}
                            <span className="font-mono text-[10px] text-slate-500 shrink-0">
                              ({m.deviceNumber})
                            </span>
                          </div>
                          <div className="font-mono tabular-nums text-xs font-bold shrink-0">
                            <span className="text-slate-600 dark:text-slate-400 mr-1">{m.startBar}</span>
                            <span
                              className={
                                m.estimatedBar <= spec.warningBar + 5
                                  ? 'text-red-700'
                                  : m.estimatedBar <= tel.retreatThresholdBar
                                  ? 'text-amber-700'
                                  : 'text-slate-900'
                              }
                            >
                              {m.estimatedBar} bar
                            </span>
                          </div>
                        </div>

                        {isReady && (clockedInUsers.length > 0 || otherRegisteredUsers.length > 0) && (
                          <select
                            value=""
                            onChange={(e) => {
                              if (!e.target.value) return;
                              playKey();
                              const nextMembers = slotSquad.members.map((mem, idx2) =>
                                idx2 === mIdx ? { ...mem, name: e.target.value } : mem
                              );
                              onUpdateSquadInfo(slotSquad.id, { members: nextMembers });
                            }}
                            className="w-full rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-600"
                          >
                            <option value="">
                              RP-Benutzer für {m.roleLabel} übernehmen...
                            </option>
                            {clockedInUsers.length > 0 && (
                              <optgroup label="Eingestempelte User (Im Dienst)">
                                {clockedInUsers.map((u) => (
                                  <option key={`${m.id}-ci-${u.id}`} value={u.rpName}>
                                    {u.rpName} {u.rank ? `(${u.rank})` : ''}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {otherRegisteredUsers.length > 0 && (
                              <optgroup label="Registrierte RP-Benutzer">
                                {otherRegisteredUsers.map((u) => (
                                  <option key={`${m.id}-reg-${u.id}`} value={u.rpName}>
                                    {u.rpName} {u.rank ? `(${u.rank})` : ''}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Row 3: START (Startzeit wird erst bei Klick auf START generiert!) */}
                  <div className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        START · Startzeit
                      </div>
                      <div className="font-mono font-semibold text-slate-900">
                        {slotSquad.startTimeMs > 0
                          ? `${formatClockSeconds(slotSquad.startTimeMs)} · ${tel.lowestStartBar} bar`
                          : '--:--:-- (wartet auf START)'}
                      </div>
                    </div>

                    {isRunning ? (
                      <select
                        value={slotSquad.workload}
                        onChange={(e) => {
                          playKey();
                          onChangeWorkload(slotSquad.id, e.target.value as WorkloadLevel);
                        }}
                        aria-label="Belastungsstufe"
                        className="rounded border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-800"
                      >
                        {Object.values(WORKLOAD_SPECS).map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.label}
                          </option>
                        ))}
                      </select>
                    ) : isReady ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playStart();
                          onStartSquad(slotSquad.id);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-700 hover:bg-emerald-600 text-[11px] font-bold text-white shadow transition-colors"
                      >
                        <Play className="w-3 h-3 fill-white" />
                        <span>START</span>
                      </button>
                    ) : null}
                  </div>

                  {/* Row 4: 1/3-Regel (FwDV 7) · Einsatzziel & 10-Min-Abfrage */}
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        1/3-Regel · Ziel & Abfrage
                      </div>
                      <div className="font-mono text-slate-900">
                        1/3: <span className={tel.isOneThirdReached ? 'font-bold text-amber-700' : 'font-semibold'}>{tel.oneThirdBar} bar</span> · Ziel {formatClockShort(slotSquad.targetTimeMs)}
                      </div>
                      {tel.approachDropBar > 0 && (
                        <div className="font-mono text-[10px] text-slate-600">
                          Hinweg {tel.approachDropBar} bar · 2× Rückweg {tel.approachDropBar * 2} bar
                        </div>
                      )}
                    </div>

                    {isRunning && (
                      <div className="flex items-center gap-1.5">
                        {slotSquad.status === 'inside' && (
                          <button
                            type="button"
                            onClick={() => {
                              playKey();
                              onReachTarget(slotSquad.id);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-800"
                          >
                            <Flag className="w-3 h-3 text-sky-700" />
                            <span>Ziel</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            playKey();
                            onOpenPressureCheck(slotSquad);
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold transition-colors ${
                            tel.isCheckDue
                              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 animate-pulse'
                              : 'bg-white dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-900 dark:text-white'
                          }`}
                        >
                          <Gauge className="w-3 h-3" />
                          <span>Druck</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Row 5: 2/3-Regel (FwDV 7) · Rückzug & 25-Min-Countdown */}
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        2/3-Regel · Rückzug & Zeit
                      </div>
                      <div className="font-mono text-slate-900">
                        2/3: <span className={tel.isTwoThirdsReached ? 'font-bold text-red-700' : 'font-semibold'}>{tel.twoThirdsBar} bar</span> ·{' '}
                        <span className="font-semibold">Umkehr {tel.retreatThresholdBar} bar</span>
                      </div>
                      <div className="font-mono text-[10px] text-slate-600">
                        Rückzug {formatClockShort(slotSquad.retreatTimeMs)} ·{' '}
                        {isFinished
                          ? `Dauer ${tel.elapsedFormatted}`
                          : isReady
                          ? 'Timer 25:00 bereit'
                          : `Countdown ${formatSignedCountdown(tel.missionRemainingSec)}`}
                      </div>
                    </div>

                    {(slotSquad.status === 'inside' || slotSquad.status === 'at_target') && (
                      <button
                        type="button"
                        onClick={() => {
                          playKey();
                          onStartRetreat(slotSquad.id);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-400 bg-amber-100 hover:bg-amber-200 text-[11px] font-semibold text-amber-950"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Rückzug</span>
                      </button>
                    )}
                  </div>

                  {/* Row 6: STOP / Abmeldung & MAYDAY */}
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="text-[10px] font-bold text-slate-500 uppercase">
                        STOP · Einsatzende
                      </div>
                      <div className="font-mono text-slate-900">
                        {isFinished
                          ? `Ende ${formatClockSeconds(slotSquad.endTimeMs)} · Rest ${tel.lowestEstimatedBar} bar`
                          : isReady
                          ? 'Bereit zum Anschluss (25:00)'
                          : tel.lowestEstimatedBar <= 10
                          ? 'DRUCK ABGELAUFEN!'
                          : tel.isCriticalPressure
                          ? 'WARNSIGNAL AKTIV!'
                          : tel.isMissionTimeExpired || tel.remainingMinutesToWarning <= 0
                          ? 'EINSATZZEIT ABGELAUFEN!'
                          : tel.isWarningPressure
                          ? 'Rückzugsgrenze erreicht!'
                          : 'Überwachung läuft'}
                      </div>
                    </div>

                    {!isFinished ? (
                      <div className="flex items-center gap-1.5">
                        {isRunning && !isMayday && (
                          <button
                            type="button"
                            onClick={() => onTriggerMayday(slotSquad.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-[11px] font-bold text-white"
                          >
                            <ShieldAlert className="w-3 h-3" />
                            <span>MAYDAY</span>
                          </button>
                        )}
                        {isMayday && (
                          <button
                            type="button"
                            onClick={() => {
                              playStop();
                              onResetMayday(slotSquad.id);
                            }}
                            title="Atemschutznotfall für diesen Trupp zurücksetzen"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-600 text-[11px] font-bold text-white"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            <span>Notfall aus</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            playStop();
                            onFinishSquad(slotSquad.id);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-400 bg-slate-200 hover:bg-slate-300 text-[11px] font-semibold text-slate-900"
                        >
                          <ExitIcon className="w-3 h-3" />
                          <span>Ende</span>
                        </button>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Frei</span>
                      </span>
                    )}
                  </div>

                  {/* Row 7: Dry-Erase Location & Notes Box */}
                  <div className="px-3.5 py-2.5 bg-slate-50/90 flex-1 flex flex-col justify-end">
                    <label className="text-[10px] font-bold text-slate-500 uppercase mb-1 flex items-center justify-between">
                      <span>Standort / Notiz (beschreibbar)</span>
                      {(tel.isCheckDue || tel.isCriticalPressure) && (
                        <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                      )}
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={slotSquad.lastKnownLocation}
                      onChange={(e) =>
                        onUpdateSquadInfo(slotSquad.id, { lastKnownLocation: e.target.value })
                      }
                      placeholder="Standort / Bemerkung eintragen..."
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005ca9]"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Yellow Pencil Margin Rail (Desktop) */}
          <div className="hidden md:flex flex-col justify-between w-8 shrink-0 bg-[#f7d247] border-l-2 border-slate-400 py-5 items-center text-slate-800">
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <Pencil key={n} className="w-3.5 h-3.5 opacity-75" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
