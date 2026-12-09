let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

function playTone(
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak = 0.08,
  wave: OscillatorType = 'sine'
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = wave;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/** Original-naher DRAGER REGIS 300 Tastenton (kurzer Piezo-Klick) */
export function playDragerKeyBeep(): void {
  playTone(2450, 0, 0.042, 0.045, 'square');
}

/** DRAGER REGIS 300 START-Quittungston (aufsteigender Doppel-Piezo) */
export function playDragerStartBeep(): void {
  playTone(2200, 0, 0.065, 0.05, 'square');
  playTone(2850, 0.075, 0.095, 0.055, 'square');
}

/** DRAGER REGIS 300 STOP-Quittungston (absteigender Doppel-Piezo) */
export function playDragerStopBeep(): void {
  playTone(2350, 0, 0.065, 0.045, 'square');
  playTone(1700, 0.08, 0.11, 0.045, 'square');
}

/** 10-Minuten-Druckabfrage fällig (REGIS 300 Intervall-Piezo) */
export function playCheckDueBeep(): void {
  playTone(2950, 0, 0.11, 0.055, 'square');
  playTone(2950, 0.16, 0.11, 0.055, 'square');
}

/** Uhrzeit / Einsatzzeit abgelaufen (REGIS 300 Zeit-Alarm: 4-fach Hochfrequenz-Piezo) */
export function playDragerTimeExpiredAlarm(): void {
  playTone(3180, 0, 0.12, 0.065, 'square');
  playTone(3180, 0.16, 0.12, 0.065, 'square');
  playTone(3180, 0.32, 0.12, 0.065, 'square');
  playTone(3180, 0.48, 0.24, 0.07, 'square');
}

/** Restdruck-Warnsignal (~55 bar PA-Pfeife / REGIS Druckwarnung) */
export function playWarningWhistle(): void {
  playTone(2780, 0, 0.22, 0.06, 'sawtooth');
  playTone(2860, 0.28, 0.22, 0.06, 'sawtooth');
  playTone(2780, 0.56, 0.28, 0.065, 'sawtooth');
}

/** Druck abgelaufen (kritischer Null-Reserve-Alarm: alternierender Doppelton-Piezo) */
export function playDragerPressureExpiredAlarm(): void {
  playTone(3400, 0, 0.14, 0.075, 'square');
  playTone(2550, 0.15, 0.14, 0.075, 'square');
  playTone(3400, 0.3, 0.14, 0.075, 'square');
  playTone(2550, 0.45, 0.14, 0.075, 'square');
  playTone(3400, 0.6, 0.26, 0.08, 'square');
}

/** Atemschutznotfall (MAYDAY) */
export function playMaydaySiren(): void {
  playTone(960, 0, 0.24, 0.09, 'sawtooth');
  playTone(660, 0.25, 0.24, 0.09, 'sawtooth');
  playTone(960, 0.5, 0.24, 0.09, 'sawtooth');
  playTone(660, 0.75, 0.24, 0.09, 'sawtooth');
}

/** Kurzer Benachrichtigungston für eingehende Funk-Chat-Nachrichten */
export function playChatNotificationTone(): void {
  playTone(740, 0, 0.08, 0.055, 'sine');
  playTone(987, 0.09, 0.11, 0.055, 'sine');
}

/**
 * Authentischer Funkmeldeempfänger (DME / Swissphone BOSS) Alarmton.
 * 'sosi': Klassische durchdringende DME-Einsatzmelodie (Piezo-Reihe)
 * 'info': Dezenter Zweiklang-Infoton für Einsätze ohne Sonderrechte
 */
export function playFmePagerAlarm(priority: 'sosi' | 'info' = 'sosi'): void {
  if (priority === 'info') {
    playTone(2350, 0, 0.14, 0.06, 'square');
    playTone(2960, 0.18, 0.18, 0.065, 'square');
    playTone(2350, 0.44, 0.14, 0.06, 'square');
    playTone(2960, 0.62, 0.22, 0.065, 'square');
    return;
  }

  // Klassischer digitaler Feuerwehr-Melder (DME BOSS / Quattro Piezo-Folge)
  const pattern: Array<[number, number, number]> = [
    [2793, 0.0, 0.11],
    [3520, 0.12, 0.11],
    [2793, 0.24, 0.11],
    [3520, 0.36, 0.11],
    [2793, 0.56, 0.11],
    [3520, 0.68, 0.11],
    [2793, 0.8, 0.11],
    [3520, 0.92, 0.22],
  ];
  for (const [freq, offset, dur] of pattern) {
    playTone(freq, offset, dur, 0.085, 'square');
  }
}

/** Kurzer FME-Quittungston beim Bestätigen des Alarms */
export function playFmeAckBeep(): void {
  playTone(2600, 0, 0.06, 0.05, 'square');
  playTone(3200, 0.075, 0.09, 0.055, 'square');
}

