import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Radio, Volume2, VolumeX, X } from 'lucide-react';
import type { DispatchAlarm } from '../types/dispatch';
import { playFmeAckBeep, playFmePagerAlarm } from '../utils/soundAlerts';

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
  const [muted, setMuted] = useState(!soundEnabled || alreadyAcked);
  const [ackBusy, setAckBusy] = useState(false);
  const [ledOn, setLedOn] = useState(true);
  const cyclesPlayedRef = useRef(0);

  const isSosi = alarm.priority === 'sosi';

  // Repeating FME alarm sound (max 6 cycles so speakers never loop indefinitely)
  useEffect(() => {
    if (muted) return;
    cyclesPlayedRef.current = 0;

    const triggerCycle = () => {
      if (cyclesPlayedRef.current >= 6) return;
      cyclesPlayedRef.current += 1;
      playFmePagerAlarm(alarm.priority);
    };

    triggerCycle();
    const intervalId = window.setInterval(() => {
      if (cyclesPlayedRef.current >= 6) {
        window.clearInterval(intervalId);
        return;
      }
      triggerCycle();
    }, 2400);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [alarm.id, alarm.priority, muted]);

  // Authentic hardware alarm LED blink while unacknowledged
  useEffect(() => {
    if (alreadyAcked && muted) {
      setLedOn(false);
      return;
    }
    const id = window.setInterval(() => {
      setLedOn((v) => !v);
    }, 420);
    return () => window.clearInterval(id);
  }, [alreadyAcked, muted]);

  const handleAck = async () => {
    setMuted(true);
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

  const alarmTimeStr = new Date(alarm.createdAt).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const alarmDateStr = new Date(alarm.createdAt).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
  });

  const displayVehicles =
    myVehicleCallsigns.length > 0
      ? myVehicleCallsigns
      : alarm.vehicles.map((v) => v.callsign);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Funkmeldeempfänger Alarmierung"
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      {/* Hardware-Gehäuse im Stil eines digitalen Feuerwehr-Funkmeldeempfängers (DME) */}
      <div className="w-full max-w-[440px] rounded-[28px] border-2 border-slate-700 bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 p-4 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* Obere Gehäuseleiste: Lautsprecherschlitze, Alarm-LED & Typbezeichnung */}
        <div className="flex items-center justify-between gap-3 px-2 pb-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-3.5 h-3.5 rounded-full border transition-opacity duration-150 ${
                isSosi
                  ? ledOn
                    ? 'bg-red-500 border-red-300 shadow-[0_0_14px_rgba(239,68,68,0.95)] opacity-100'
                    : 'bg-red-950 border-red-900 opacity-45'
                  : ledOn
                  ? 'bg-amber-400 border-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.9)] opacity-100'
                  : 'bg-amber-950 border-amber-900 opacity-45'
              }`}
              aria-hidden="true"
            />
            <div>
              <div className="font-mono text-[10px] font-bold tracking-widest text-slate-300 uppercase">
                BF Domstadt Köln · DME
              </div>
              <div className="font-mono text-[9px] text-slate-500">
                {isTestMode ? 'TESTALARM · PROBEAUSLÖSUNG' : `ALARM-NR. ${alarm.alarmNumber}`}
              </div>
            </div>
          </div>

          {/* Lautsprecher-Schlitze */}
          <div className="flex items-center gap-1" aria-hidden="true">
            <span className="w-1 h-4 rounded-full bg-slate-950 border border-slate-700/80" />
            <span className="w-1 h-4 rounded-full bg-slate-950 border border-slate-700/80" />
            <span className="w-1 h-4 rounded-full bg-slate-950 border border-slate-700/80" />
            <span className="w-1 h-4 rounded-full bg-slate-950 border border-slate-700/80" />
          </div>

          <button
            type="button"
            onClick={() => {
              setMuted(true);
              onDismiss();
            }}
            title="Fenster schließen"
            aria-label="Funkmeldeempfänger schließen"
            className="p-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Eingelassener Display-Rahmen */}
        <div className="rounded-2xl border-2 border-slate-950 bg-slate-950 p-2 shadow-inner">
          {/* Beleuchtetes LCD-Melderdisplay */}
          <div
            className={`rounded-xl border p-3.5 font-mono transition-colors ${
              isSosi
                ? 'border-amber-500/70 bg-gradient-to-b from-amber-300 via-amber-200 to-amber-300 text-slate-950 shadow-[inset_0_0_24px_rgba(217,119,6,0.35)]'
                : 'border-emerald-500/60 bg-gradient-to-b from-lime-200 via-lime-100 to-lime-200 text-slate-950 shadow-[inset_0_0_20px_rgba(101,163,13,0.28)]'
            }`}
          >
            {/* LCD Kopfzeile */}
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-950/25 text-[11px] font-bold">
              <div className="flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span>{isSosi ? 'ALARM · MIT SOSI' : 'EINSATZ · INFO'}</span>
              </div>
              <div className="tabular-nums">
                {alarmDateStr} · {alarmTimeStr}
              </div>
            </div>

            {/* Hauptmeldung auf dem LCD */}
            <div className="py-3 space-y-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-950/65">
                  Einsatzstichwort
                </div>
                <div className="text-lg font-extrabold leading-tight tracking-tight text-slate-950 break-words">
                  {alarm.keyword}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-950/65">
                  Einsatzort / Objekt
                </div>
                <div className="text-sm font-bold leading-snug text-slate-950 break-words">
                  {alarm.location}
                </div>
              </div>

              <div className="pt-1.5 border-t border-slate-950/20">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-950/65">
                  {myVehicleCallsigns.length > 0 ? 'Dein alarmiertes Fahrzeug' : 'Alarmierte Fahrzeuge'}
                </div>
                <div className="text-xs font-extrabold text-slate-950 leading-snug mt-0.5">
                  {displayVehicles.join(' · ')}
                </div>
              </div>

              {alarm.details && (
                <div className="pt-1.5 border-t border-slate-950/20">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-950/65">
                    Lagemeldung / Zusatzinfo
                  </div>
                  <div className="text-xs font-semibold leading-snug text-slate-950 break-words mt-0.5">
                    {alarm.details}
                  </div>
                </div>
              )}
            </div>

            {/* LCD Fußzeile */}
            <div className="pt-2 border-t border-slate-950/25 flex items-center justify-between gap-2 text-[10px] font-bold text-slate-950/80">
              <span className="truncate">Funk: {alarm.radioChannel}</span>
              <span className="truncate shrink-0">
                Lst: {alarm.dispatchedByName}
              </span>
            </div>
          </div>
        </div>

        {/* Haptische Melder-Tasten */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 px-1">
          <button
            type="button"
            onClick={() => setMuted((v) => !v)}
            className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors whitespace-nowrap"
          >
            {muted ? (
              <>
                <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Ton stumm</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Ton ausschalten</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={ackBusy}
            onClick={() => void handleAck()}
            className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white shadow-sm transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{isTestMode ? 'Test beenden' : alreadyAcked ? 'Schließen' : 'Quittieren'}</span>
          </button>
        </div>

        {onOpenInMonitor && !isTestMode && (
          <div className="mt-2 px-1">
            <button
              type="button"
              onClick={() => {
                setMuted(true);
                if (!alreadyAcked) {
                  void onAcknowledge(alarm.id);
                }
                onOpenInMonitor(alarm);
                onDismiss();
              }}
              className="w-full py-2 px-3 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-semibold text-amber-300 transition-colors"
            >
              Quittieren & direkt in ASÜ-Überwachung übernehmen
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
