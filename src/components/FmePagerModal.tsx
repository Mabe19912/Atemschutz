import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import type { DispatchAlarm } from '../types/dispatch';
import { playFmeAckBeep } from '../utils/soundAlerts';

const GONG_AUDIO_URL = '/assets/aistudio/Gong3-klang_ff957331.wav';
const Q96_AUDIO_URL = '/assets/aistudio/swissphone_q96_672a82ac.mp3';
const PAGER_POPUP_DELAY_MS = 1600; // Melder ploppt noch während der Dauer des 3-Klang-Gongs auf
const MAX_Q96_LOOPS = 5;

type AlarmSequencePhase = 'gong_only' | 'gong_with_pager' | 'pager_ringing' | 'silent';

interface FmePagerModalProps {
  alarm: DispatchAlarm;
  myVehicleCallsigns: string[];
  isTestMode?: boolean;
  soundEnabled: boolean;
  alreadyAcked?: boolean;
  onAcknowledge: (alarmId: string) => Promise<void> | void;
  onDismiss: () => void;
  onOpenInMonitor?: (alarm: DispatchAlarm) => void;
}

export const FmePagerModal: React.FC<FmePagerModalProps> = ({
  alarm,
  myVehicleCallsigns,
  isTestMode = false,
  soundEnabled,
  alreadyAcked = false,
  onAcknowledge,
  onDismiss,
  onOpenInMonitor,
}) => {
  const shouldRunFullSequence = !alreadyAcked;

  const [phase, setPhase] = useState<AlarmSequencePhase>(() =>
    shouldRunFullSequence ? 'gong_only' : 'silent'
  );
  const [muted, setMuted] = useState(!soundEnabled || alreadyAcked);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [ackBusy, setAckBusy] = useState(false);
  const [ledOn, setLedOn] = useState(true);
  const [lcdPage, setLcdPage] = useState<0 | 1>(0);

  const gongAudioRef = useRef<HTMLAudioElement | null>(null);
  const q96AudioRef = useRef<HTMLAudioElement | null>(null);
  const popupTimerRef = useRef<number | null>(null);
  const fallbackEndTimerRef = useRef<number | null>(null);
  const q96LoopsPlayedRef = useRef(0);
  const cancelledRef = useRef(false);

  const isSosi = alarm.priority === 'sosi';

  const stopAllAudio = () => {
    cancelledRef.current = true;
    if (popupTimerRef.current !== null) {
      window.clearTimeout(popupTimerRef.current);
      popupTimerRef.current = null;
    }
    if (fallbackEndTimerRef.current !== null) {
      window.clearTimeout(fallbackEndTimerRef.current);
      fallbackEndTimerRef.current = null;
    }
    if (gongAudioRef.current) {
      gongAudioRef.current.onended = null;
      gongAudioRef.current.onerror = null;
      gongAudioRef.current.pause();
      gongAudioRef.current.currentTime = 0;
      gongAudioRef.current = null;
    }
    if (q96AudioRef.current) {
      q96AudioRef.current.onended = null;
      q96AudioRef.current.onerror = null;
      q96AudioRef.current.pause();
      q96AudioRef.current.currentTime = 0;
      q96AudioRef.current = null;
    }
  };

  const startQ96Ringing = () => {
    if (cancelledRef.current) return;
    setPhase('pager_ringing');

    const q96 = new Audio(Q96_AUDIO_URL);
    q96.preload = 'auto';
    q96.volume = 1.0;
    q96AudioRef.current = q96;
    q96LoopsPlayedRef.current = 0;

    const playLoop = () => {
      if (cancelledRef.current) return;
      if (q96LoopsPlayedRef.current >= MAX_Q96_LOOPS) {
        setPhase('silent');
        setMuted(true);
        return;
      }
      q96LoopsPlayedRef.current += 1;
      q96.currentTime = 0;
      void q96.play().catch(() => {
        if (!cancelledRef.current) {
          setAutoplayBlocked(true);
        }
      });
    };

    q96.onended = () => {
      if (cancelledRef.current) return;
      playLoop();
    };

    playLoop();
  };

  const startStrictAlarmSequence = () => {
    stopAllAudio();
    cancelledRef.current = false;
    setAutoplayBlocked(false);
    setMuted(false);

    // 1. Gong sofort abspielen (Gong3-klang_ff957331.wav)
    setPhase('gong_only');

    const gong = new Audio(GONG_AUDIO_URL);
    gong.preload = 'auto';
    gong.volume = 1.0;
    gongAudioRef.current = gong;

    // 2. Noch während der Dauer des Gongs ploppt der Melder auf
    popupTimerRef.current = window.setTimeout(() => {
      if (!cancelledRef.current) {
        setPhase((prev) => (prev === 'gong_only' ? 'gong_with_pager' : prev));
      }
    }, PAGER_POPUP_DELAY_MS);

    let q96Started = false;
    const handleGongFinished = () => {
      if (cancelledRef.current || q96Started) return;
      q96Started = true;
      if (fallbackEndTimerRef.current !== null) {
        window.clearTimeout(fallbackEndTimerRef.current);
        fallbackEndTimerRef.current = null;
      }
      if (popupTimerRef.current !== null) {
        window.clearTimeout(popupTimerRef.current);
        popupTimerRef.current = null;
      }
      // 3. Sobald der Gong vollständig abgespielt ist, alarmiert der Melder akustisch mit swissphone_q96
      startQ96Ringing();
    };

    gong.onended = handleGongFinished;
    gong.onerror = handleGongFinished;

    // Sicherheits-Fallback falls Browser das ended-Event nicht auslöst (Gong ist ~7s lang)
    fallbackEndTimerRef.current = window.setTimeout(handleGongFinished, 9000);

    void gong.play().catch(() => {
      if (cancelledRef.current) return;
      // Falls Browser Autoplay vor Nutzerinteraktion blockiert: Melder trotzdem sofort einblenden
      setAutoplayBlocked(true);
      setPhase('gong_with_pager');
      if (fallbackEndTimerRef.current !== null) {
        window.clearTimeout(fallbackEndTimerRef.current);
        fallbackEndTimerRef.current = null;
      }
    });
  };

  // Startet den strikten Ablauf bei einem neuen Alarm (oder Testalarm)
  useEffect(() => {
    if (!shouldRunFullSequence) {
      setPhase('silent');
      setMuted(true);
      return;
    }

    if (!soundEnabled) {
      // Stumm-Modus: Melder trotzdem nach kurzer Gong-Vorlaufzeit einblenden, aber ohne Ton
      setPhase('gong_only');
      setMuted(true);
      popupTimerRef.current = window.setTimeout(() => {
        setPhase('silent');
      }, PAGER_POPUP_DELAY_MS);
      return () => {
        stopAllAudio();
      };
    }

    startStrictAlarmSequence();

    return () => {
      stopAllAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alarm.id]);

  // Blinkende Alarm-LED im oberen Gehäusekranz
  useEffect(() => {
    if (phase === 'silent' && (alreadyAcked || muted)) {
      setLedOn(false);
      return;
    }
    const intervalMs = phase === 'pager_ringing' ? 280 : 480;
    const id = window.setInterval(() => {
      setLedOn((v) => !v);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [alreadyAcked, muted, phase]);

  const handleAck = async () => {
    stopAllAudio();
    setMuted(true);
    setPhase('silent');
    if (soundEnabled) {
      playFmeAckBeep();
    }
    if (isTestMode) {
      onDismiss();
      return;
    }
    setAckBusy(true);
    try {
      await onAcknowledge(alarm.id);
    } finally {
      setAckBusy(false);
      onDismiss();
    }
  };

  const handleToggleMute = () => {
    if (muted || autoplayBlocked) {
      startStrictAlarmSequence();
    } else {
      stopAllAudio();
      setMuted(true);
      setPhase('silent');
    }
  };

  const handleCyclePage = () => {
    setLcdPage((p) => (p === 0 ? 1 : 0));
  };

  const alarmTimeHM = new Date(alarm.createdAt).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const displayVehicles =
    myVehicleCallsigns.length > 0
      ? myVehicleCallsigns
      : alarm.vehicles.map((v) => v.callsign);

  // Schritt 1: Während der ersten Sekunden des Wachgongs noch keinen Melder anzeigen
  if (phase === 'gong_only') {
    return null;
  }

  const isActivelyRinging = phase === 'pager_ringing' && !muted;
  const isGongPlaying = phase === 'gong_with_pager' && !muted && !autoplayBlocked;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SWASSCALL BUSS Funkmeldeempfänger"
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-[fadeIn_180ms_ease-out]"
    >
      <div className="flex flex-col items-center gap-3.5 max-w-full">
        {/* SWASSCALL BUSS Melder-Gehäuse (originalgetreu nach Vorlage) */}
        <div className="relative select-none">
          {/* Oberer Haltebügel / Knopf-Aufsatz */}
          <div
            aria-hidden="true"
            className="mx-auto w-16 h-2.5 rounded-t-full bg-gradient-to-b from-zinc-400 via-zinc-500 to-zinc-700 border-x border-t border-zinc-400/70 -mb-0.5 relative z-0"
          />

          {/* Linke & rechte seitliche Gürtelclip-Halterungen */}
          <div
            aria-hidden="true"
            className="absolute -left-2.5 top-7 w-3 h-24 rounded-l-md bg-gradient-to-r from-zinc-800 via-zinc-700 to-zinc-900 border border-zinc-700/80 shadow-md"
          />
          <div
            aria-hidden="true"
            className="absolute -right-2.5 top-7 w-3 h-24 rounded-r-md bg-gradient-to-l from-zinc-800 via-zinc-700 to-zinc-900 border border-zinc-700/80 shadow-md"
          />

          {/* Hauptgehäuse (mattes Anthrazitgrau wie Vorlage) */}
          <div className="relative z-10 w-[332px] max-w-[calc(100vw-2.5rem)] rounded-t-[26px] rounded-b-[14px] bg-gradient-to-b from-[#4f5156] via-[#45474b] to-[#36383c] border-2 border-[#25272a] shadow-[0_28px_70px_rgba(0,0,0,0.9),inset_0_2px_2px_rgba(255,255,255,0.22)] pt-2.5 pb-2 px-3 overflow-hidden">
            {/* Oberer Glanzrand + blinkende Alarm-LED */}
            <div className="flex items-center justify-between px-3 pb-1.5">
              <span
                aria-hidden="true"
                className="h-1 w-14 rounded-full bg-zinc-300/35"
              />
              <span
                aria-hidden="true"
                className={`h-2 w-12 rounded-full transition-all duration-150 ${
                  isSosi
                    ? ledOn
                      ? 'bg-red-500 shadow-[0_0_16px_rgba(239,68,68,1)]'
                      : 'bg-red-950/80'
                    : ledOn
                    ? 'bg-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.95)]'
                    : 'bg-amber-950/80'
                }`}
              />
              <button
                type="button"
                onClick={() => {
                  stopAllAudio();
                  setMuted(true);
                  onDismiss();
                }}
                title="Melder schließen"
                aria-label="Melder schließen"
                className="p-0.5 rounded text-zinc-400 hover:text-white transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Charakteristische V-förmige schwarze Frontplatte (wie Vorlage) */}
            <div className="relative">
              <svg
                viewBox="0 0 304 402"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <defs>
                  <linearGradient id="swasscallVFace" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2f3135" />
                    <stop offset="45%" stopColor="#1f2124" />
                    <stop offset="100%" stopColor="#141517" />
                  </linearGradient>
                </defs>
                <path
                  d="M 10,4 Q 152,-3 294,4 C 299,8 299,110 291,158 C 276,246 239,330 202,394 Q 152,398 102,394 C 65,330 28,246 13,158 C 5,110 5,8 10,4 Z"
                  fill="url(#swasscallVFace)"
                  stroke="#0b0c0d"
                  strokeWidth="3"
                />
                <path
                  d="M 12,6 Q 152,0 292,6 C 296,10 296,110 288,158 C 273,244 237,328 200,391 Q 152,395 104,391 C 67,328 31,244 16,158 C 8,110 8,10 12,6 Z"
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="1.2"
                />
              </svg>

              {/* Seitliche Griffkerben am grauen Außenkörper */}
              <div
                aria-hidden="true"
                className="absolute -left-2.5 top-28 flex flex-col gap-2 opacity-60"
              >
                <span className="w-1.5 h-3 rounded-r bg-zinc-900" />
                <span className="w-1.5 h-3 rounded-r bg-zinc-900" />
                <span className="w-1.5 h-3 rounded-r bg-zinc-900" />
              </div>
              <div
                aria-hidden="true"
                className="absolute -right-2.5 top-28 flex flex-col gap-2 opacity-60"
              >
                <span className="w-1.5 h-3 rounded-l bg-zinc-900" />
                <span className="w-1.5 h-3 rounded-l bg-zinc-900" />
                <span className="w-1.5 h-3 rounded-l bg-zinc-900" />
              </div>

              {/* Inhalt innerhalb der V-Frontplatte */}
              <div className="relative z-10 px-6 pt-3.5 pb-4 flex flex-col items-center">
                {/* Grünes LCD-Display (originalgetreu beleuchtet) */}
                <div className="w-full rounded-[7px] border-[3px] border-[#111214] bg-[#0e1011] p-[2px] shadow-[inset_0_2px_6px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.14)]">
                  <div
                    className={`w-full min-h-[146px] rounded-[4px] px-2.5 py-2 font-mono text-[#1f3012] flex flex-col justify-between transition-all ${
                      (isActivelyRinging || isGongPlaying) && ledOn
                        ? 'bg-gradient-to-b from-[#dcffa8] via-[#c7f48d] to-[#b3e674] shadow-[inset_0_0_18px_rgba(120,190,45,0.45),0_0_16px_rgba(182,242,102,0.35)]'
                        : 'bg-gradient-to-b from-[#c8ef96] via-[#b8e480] to-[#a7d66d] shadow-[inset_0_0_14px_rgba(70,115,25,0.35)]'
                    }`}
                  >
                    {/* LCD Statuszeile */}
                    <div className="flex items-center justify-between text-[11px] font-bold tracking-wider border-b border-[#1f3012]/25 pb-1">
                      <div className="flex items-center gap-0.5" aria-hidden="true">
                        <div className="w-5 h-2.5 border border-[#1f3012] rounded-[1px] p-[1px] flex items-center gap-[1px]">
                          <span className="h-full w-1.5 bg-[#1f3012]" />
                          <span className="h-full w-1.5 bg-[#1f3012]" />
                          <span className="h-full w-1 bg-[#1f3012]/70" />
                        </div>
                        <span className="w-[2px] h-1.5 bg-[#1f3012]" />
                      </div>

                      <div className="flex items-center gap-1">
                        {muted ? (
                          <VolumeX className="w-3.5 h-3.5 text-[#1f3012]/70" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#1f3012]" />
                        )}
                        <span className="text-[9px] font-extrabold tracking-tight">
                          {isGongPlaying
                            ? 'GONG'
                            : isTestMode
                            ? 'TEST'
                            : isSosi
                            ? 'SOSI'
                            : 'INFO'}
                        </span>
                      </div>

                      <span className="tabular-nums text-[12px] font-extrabold tracking-widest">
                        {alarmTimeHM.replace(':', ' ')}
                      </span>
                    </div>

                    {/* LCD Text-Anzeige */}
                    {lcdPage === 0 ? (
                      <div className="py-1.5 text-center space-y-1">
                        <div className="text-[13px] font-black uppercase leading-tight tracking-wide break-words">
                          {alarm.keyword}
                        </div>
                        <div className="text-[11px] font-bold uppercase leading-snug tracking-wide text-[#1f3012]/90 break-words">
                          {alarm.location}
                        </div>
                        <div className="pt-1 border-t border-[#1f3012]/20 text-[10px] font-extrabold uppercase tracking-wide truncate">
                          {displayVehicles.join(' · ')}
                        </div>
                      </div>
                    ) : (
                      <div className="py-1.5 text-left space-y-1 text-[10px] leading-snug">
                        <div className="font-extrabold uppercase">
                          FUNK: {alarm.radioChannel}
                        </div>
                        <div className="font-bold uppercase break-words">
                          {alarm.details || 'KEINE ZUSATZMELDUNG VORHANDEN'}
                        </div>
                        <div className="pt-0.5 border-t border-[#1f3012]/20 font-bold uppercase truncate">
                          LST: {alarm.dispatchedByName} · {alarm.alarmNumber}
                        </div>
                      </div>
                    )}

                    {/* Dezente Seiten-Fusszeile im LCD */}
                    <div className="flex items-center justify-between text-[9px] font-bold uppercase text-[#1f3012]/75 pt-0.5 border-t border-[#1f3012]/15">
                      <span>BF DOMSTADT KÖLN</span>
                      <span className="tabular-nums">SEITE {lcdPage + 1}/2</span>
                    </div>
                  </div>
                </div>

                {/* Markanter roter Bogen mit 2 Punkten + SWASSCALL Schriftzug */}
                <div className="mt-3 mb-4 flex flex-col items-center">
                  <svg
                    viewBox="0 0 180 18"
                    className="w-40 h-4 -mb-1"
                    aria-hidden="true"
                  >
                    <path
                      d="M 14,13 Q 90,1 166,13"
                      fill="none"
                      stroke="#dc2626"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                    <circle cx="14" cy="13" r="2.2" fill="#dc2626" />
                    <circle cx="166" cy="13" r="2.2" fill="#dc2626" />
                  </svg>
                  <div className="font-display text-[15px] font-extrabold tracking-[0.2em] text-white uppercase leading-none">
                    SWASSCALL
                  </div>
                </div>

                {/* 3-Tasten-Anordnung exakt nach Vorlage */}
                <div className="relative w-full h-[146px]">
                  {/* Große runde orangene Quittier-Taste (links) */}
                  <div className="absolute left-4 top-1 p-1.5 rounded-full bg-gradient-to-b from-black/80 to-zinc-800/70 shadow-[inset_0_3px_8px_rgba(0,0,0,0.9)]">
                    <button
                      type="button"
                      disabled={ackBusy}
                      onClick={() => void handleAck()}
                      title={
                        isTestMode
                          ? 'Testalarm quittieren & beenden'
                          : alreadyAcked
                          ? 'Melder schließen'
                          : 'Alarm quittieren & bestätigen'
                      }
                      aria-label="Alarm quittieren (orangene Taste)"
                      className="w-[74px] h-[74px] rounded-full bg-gradient-to-b from-[#ff8c1a] via-[#ff6a00] to-[#d94800] border border-[#ffb366]/60 shadow-[0_5px_12px_rgba(0,0,0,0.75),inset_0_3px_6px_rgba(255,220,160,0.45)] active:translate-y-0.5 active:shadow-[0_2px_4px_rgba(0,0,0,0.8)] transition-all disabled:opacity-60 flex items-center justify-center cursor-pointer"
                    >
                      <span className="sr-only">Quittieren</span>
                    </button>
                  </div>

                  {/* Obere rechte kleine runde Taste (Ton aus/an) */}
                  <div className="absolute right-6 top-8 p-1 rounded-full bg-gradient-to-b from-black/85 to-zinc-800/60 shadow-[inset_0_3px_6px_rgba(0,0,0,0.9)]">
                    <button
                      type="button"
                      onClick={handleToggleMute}
                      title={muted ? 'Alarmton abspielen' : 'Alarmton ausschalten'}
                      aria-label={muted ? 'Alarmton abspielen' : 'Alarmton ausschalten'}
                      className="w-[40px] h-[40px] rounded-full bg-gradient-to-b from-[#7b7e85] via-[#5c5f66] to-[#3f4247] border border-zinc-400/35 shadow-[0_4px_8px_rgba(0,0,0,0.8),inset_0_2px_3px_rgba(255,255,255,0.28)] active:translate-y-0.5 transition-all cursor-pointer"
                    >
                      <span className="sr-only">Ton umschalten</span>
                    </button>
                  </div>

                  {/* Untere rechte kleine runde Taste (Details / Seite wechseln) */}
                  <div className="absolute right-[72px] bottom-1 p-1 rounded-full bg-gradient-to-b from-black/85 to-zinc-800/60 shadow-[inset_0_3px_6px_rgba(0,0,0,0.9)]">
                    <button
                      type="button"
                      onClick={handleCyclePage}
                      title="Zwischen Einsatzdaten und Lagemeldung/Funk wechseln"
                      aria-label="Display-Seite wechseln"
                      className="w-[40px] h-[40px] rounded-full bg-gradient-to-b from-[#7b7e85] via-[#5c5f66] to-[#3f4247] border border-zinc-400/35 shadow-[0_4px_8px_rgba(0,0,0,0.8),inset_0_2px_3px_rgba(255,255,255,0.28)] active:translate-y-0.5 transition-all cursor-pointer"
                    >
                      <span className="sr-only">Details anzeigen</span>
                    </button>
                  </div>
                </div>

                {/* BUSS Schriftzug unten in der V-Spitze (weißes BUS + rotes S kursiv) */}
                <div className="mt-1 font-display text-[26px] font-bold italic tracking-wider leading-none select-none">
                  <span className="text-white">BUS</span>
                  <span className="text-red-500">S</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Kompakte Bedienhilfe & Schnellaktionen unterhalb des Melders */}
        <div className="w-[332px] max-w-[calc(100vw-2.5rem)] rounded-xl border border-slate-800 bg-slate-950/95 px-3.5 py-2.5 space-y-2 text-center shadow-xl">
          {autoplayBlocked && (
            <button
              type="button"
              onClick={startStrictAlarmSequence}
              className="w-full py-1.5 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white transition-colors"
            >
              Alarmton abspielen (Gong + Melder)
            </button>
          )}

          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-300">
            <button
              type="button"
              disabled={ackBusy}
              onClick={() => void handleAck()}
              className="inline-flex items-center gap-1.5 text-orange-400 hover:text-orange-300 font-semibold"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500 inline-block" />
              <span>{isTestMode ? 'Test beenden' : alreadyAcked ? 'Schließen' : 'Quittieren'}</span>
            </button>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={handleToggleMute}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
            >
              <span>{muted ? 'Ton an' : 'Ton aus'}</span>
            </button>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={handleCyclePage}
              className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
            >
              <span>{lcdPage === 0 ? 'Lagemeldung' : 'Einsatzdaten'}</span>
            </button>
          </div>

          {onOpenInMonitor && !isTestMode && (
            <button
              type="button"
              onClick={() => {
                stopAllAudio();
                setMuted(true);
                if (!alreadyAcked) {
                  void onAcknowledge(alarm.id);
                }
                onOpenInMonitor(alarm);
                onDismiss();
              }}
              className="w-full py-1.5 px-3 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-[11px] font-semibold text-amber-300 transition-colors"
            >
              Quittieren & direkt in ASÜ-Überwachung übernehmen
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
