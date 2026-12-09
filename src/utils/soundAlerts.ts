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
 * Hilfsfunktion für den durchdringenden Piezo-Schallwandler eines Swissphone Quattro XLS (RE429).
 * Nutzt Rechteck-Grundton + charakteristische Piezo-Resonanzanhebung bei ~2,85 kHz.
 */
function playQuattroPiezoStep(
  freq: number,
  subFreq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak = 0.085
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + startOffsetSec;

  const mainOsc = ctx.createOscillator();
  const subOsc = ctx.createOscillator();
  const mainGain = ctx.createGain();
  const subGain = ctx.createGain();
  const piezoFilter = ctx.createBiquadFilter();

  mainOsc.type = 'square';
  mainOsc.frequency.setValueAtTime(freq, now);

  subOsc.type = 'triangle';
  subOsc.frequency.setValueAtTime(subFreq, now);

  // Mechanische Piezo-Resonanz des RE429-Schallwandlers (~2,85 kHz)
  piezoFilter.type = 'peaking';
  piezoFilter.frequency.setValueAtTime(2850, now);
  piezoFilter.Q.setValueAtTime(2.2, now);
  piezoFilter.gain.setValueAtTime(7.5, now);

  mainGain.gain.setValueAtTime(0.0001, now);
  mainGain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.006);
  mainGain.gain.setValueAtTime(gainPeak, now + Math.max(0.01, durationSec - 0.012));
  mainGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  subGain.gain.setValueAtTime(0.0001, now);
  subGain.gain.exponentialRampToValueAtTime(gainPeak * 0.32, now + 0.006);
  subGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  mainOsc.connect(mainGain);
  subOsc.connect(subGain);
  mainGain.connect(piezoFilter);
  subGain.connect(piezoFilter);
  piezoFilter.connect(ctx.destination);

  mainOsc.start(now);
  subOsc.start(now);
  mainOsc.stop(now + durationSec + 0.02);
  subOsc.stop(now + durationSec + 0.02);
}

/**
 * Genormte analoge BOS 5-Ton-Folge nach ZVEI-1 (je 70 ms pro Ton)
 * für die Schleifenauslösung des Swissphone Quattro XLS.
 */
export function playZveiFiveTone(): void {
  // ZVEI-1 Schleife (5-3-1-2-4 -> 1530, 1270, 1060, 1160, 1400 Hz, je 70 ms)
  const zveiFreqs = [1530, 1270, 1060, 1160, 1400];
  zveiFreqs.forEach((freq, idx) => {
    playTone(freq, idx * 0.072, 0.07, 0.08, 'sine');
  });
}

/**
 * Originalgetreuer Alarmton des Swissphone Quattro XLS (RE429-Serie):
 * - Bei Erstauslösung (includeFiveTone=true): ZVEI-1 5-Ton-Folge + kurzer Vorlauf
 * - Danach das charakteristische 8-Schritt-1-Sekunden-Piezo-Alarmmuster (ABABABAB / Triller)
 *   des Quattro XLS mit RE429-Grundtönen (A/B/C) und Piezo-Resonanz.
 */
export function playFmePagerAlarm(
  priority: 'sosi' | 'info' = 'sosi',
  includeFiveTone = false
): void {
  let leadOffset = 0;

  if (includeFiveTone) {
    playZveiFiveTone();
    leadOffset = 0.48;
  }

  if (priority === 'info') {
    // Quattro XLS Info-/Probealarm (dezenteres 4-Schritt-Intervall A-C-Pause-A-C)
    playQuattroPiezoStep(2400, 800, leadOffset + 0.0, 0.14, 0.065);
    playQuattroPiezoStep(3020, 1200, leadOffset + 0.16, 0.18, 0.07);
    playQuattroPiezoStep(2400, 800, leadOffset + 0.56, 0.14, 0.065);
    playQuattroPiezoStep(3020, 1200, leadOffset + 0.72, 0.2, 0.07);
    return;
  }

  // Swissphone Quattro XLS (RE429) Standard-Einsatzalarm (8-Schritt-1,00s-Sequenz ABABABAB × 2)
  // Grundtöne A (800 Hz / Piezo 2400 Hz) & B (1011 Hz / Piezo 3033 Hz) im markanten 125ms-Wechseltakt
  const steps: Array<[number, number]> = [
    [2400, 800],
    [3033, 1011],
    [2400, 800],
    [3033, 1011],
    [2400, 800],
    [3033, 1011],
    [2400, 800],
    [3033, 1011],
  ];

  // 2 direkt aufeinanderfolgende 1-Sekunden-Takte mit kurzer Quattro-Pause dazwischen
  for (let rep = 0; rep < 2; rep++) {
    const base = leadOffset + rep * 1.08;
    steps.forEach(([piezoFreq, subFreq], idx) => {
      playQuattroPiezoStep(piezoFreq, subFreq, base + idx * 0.122, 0.112, 0.09);
    });
  }
}

/** Kurzer FME-Quittungston beim Drücken der orangenen Quittiertaste */
export function playFmeAckBeep(): void {
  playQuattroPiezoStep(2650, 1011, 0, 0.065, 0.055);
  playQuattroPiezoStep(3200, 1200, 0.08, 0.095, 0.06);
}

