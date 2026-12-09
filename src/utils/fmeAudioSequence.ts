export const GONG_AUDIO_URL = '/assets/aistudio/Gong3-klang_ff957331.wav';
export const Q96_AUDIO_URL = '/assets/aistudio/swissphone_q96_672a82ac.mp3';

const MAX_Q96_LOOPS = 5;

let fmeAudioCtx: AudioContext | null = null;
let gongBufferPromise: Promise<AudioBuffer | null> | null = null;
let q96BufferPromise: Promise<AudioBuffer | null> | null = null;
let cachedGongBuffer: AudioBuffer | null = null;
let cachedQ96Buffer: AudioBuffer | null = null;
let unlockListenerAttached = false;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!fmeAudioCtx) {
    fmeAudioCtx = new Ctx();
  }
  return fmeAudioCtx;
}

async function fetchAndDecode(url: string): Promise<AudioBuffer | null> {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return null;
  try {
    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) return null;
    const arrayBuf = await res.arrayBuffer();
    // slice(0) avoids detached buffer issues across browsers
    return await ctx.decodeAudioData(arrayBuf.slice(0));
  } catch {
    return null;
  }
}

export function preloadFmeAudioBuffers(): void {
  if (typeof window === 'undefined') return;
  if (!gongBufferPromise) {
    gongBufferPromise = fetchAndDecode(GONG_AUDIO_URL).then((buf) => {
      cachedGongBuffer = buf;
      if (!buf) gongBufferPromise = null;
      return buf;
    });
  }
  if (!q96BufferPromise) {
    q96BufferPromise = fetchAndDecode(Q96_AUDIO_URL).then((buf) => {
      cachedQ96Buffer = buf;
      if (!buf) q96BufferPromise = null;
      return buf;
    });
  }
}

/**
 * Entsperrt den AudioContext beim ersten Klick/Tastendruck im Browser
 * und lädt beide Original-Audiodateien (Gong + Swissphone Q96) direkt in den Speicher.
 */
export function initFmeAudioUnlock(): void {
  if (typeof window === 'undefined') return;
  preloadFmeAudioBuffers();

  if (unlockListenerAttached) return;
  unlockListenerAttached = true;

  const unlock = () => {
    const ctx = getOrCreateAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
    preloadFmeAudioBuffers();
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

/** Sofortige Entsperrung innerhalb eines direkten Klick-Handlers (z. B. Test-Button) */
export function unlockFmeAudioNow(): void {
  const ctx = getOrCreateAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume();
  }
  preloadFmeAudioBuffers();
}

export interface FmeSequenceCallbacks {
  onGongStarted: () => void;
  onShowPager: () => void;
  onQ96Started: () => void;
  onFinished: () => void;
  onAutoplayBlocked: () => void;
}

export interface FmeSequenceController {
  stop: () => void;
}

/**
 * Führt den strikten Alarmierungsablauf aus:
 * 1. Spielt sofort Gong3-klang_ff957331.wav ab.
 * 2. Blendet noch während des laufenden Gongs den SWASSCALL BUSS Melder ein.
 * 3. Startet exakt nach Ende des Gongs die Datei swissphone_q96_672a82ac.mp3 (bis Quittierung).
 */
export function startFmeGongToQ96Sequence(
  callbacks: FmeSequenceCallbacks
): FmeSequenceController {
  let stopped = false;
  let popupTimer: number | null = null;
  let q96StartTimer: number | null = null;
  let q96EndTimer: number | null = null;

  let activeGongSource: AudioBufferSourceNode | null = null;
  let activeQ96Sources: AudioBufferSourceNode[] = [];

  let fallbackGongEl: HTMLAudioElement | null = null;
  let fallbackQ96El: HTMLAudioElement | null = null;

  const clearTimers = () => {
    if (popupTimer !== null) {
      window.clearTimeout(popupTimer);
      popupTimer = null;
    }
    if (q96StartTimer !== null) {
      window.clearTimeout(q96StartTimer);
      q96StartTimer = null;
    }
    if (q96EndTimer !== null) {
      window.clearTimeout(q96EndTimer);
      q96EndTimer = null;
    }
  };

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearTimers();

    if (activeGongSource) {
      try {
        activeGongSource.stop();
      } catch {
        // ignore if already stopped
      }
      activeGongSource.disconnect();
      activeGongSource = null;
    }

    for (const src of activeQ96Sources) {
      try {
        src.stop();
      } catch {
        // ignore if already stopped
      }
      src.disconnect();
    }
    activeQ96Sources = [];

    if (fallbackGongEl) {
      fallbackGongEl.onended = null;
      fallbackGongEl.onerror = null;
      fallbackGongEl.pause();
      fallbackGongEl.currentTime = 0;
      fallbackGongEl = null;
    }
    if (fallbackQ96El) {
      fallbackQ96El.onended = null;
      fallbackQ96El.onerror = null;
      fallbackQ96El.pause();
      fallbackQ96El.currentTime = 0;
      fallbackQ96El = null;
    }
  };

  const runHtmlAudioFallback = () => {
    if (stopped) return;
    const gong = new Audio(GONG_AUDIO_URL);
    gong.preload = 'auto';
    gong.volume = 1.0;
    fallbackGongEl = gong;

    const q96 = new Audio(Q96_AUDIO_URL);
    q96.preload = 'auto';
    q96.volume = 1.0;
    fallbackQ96El = q96;

    let q96Started = false;
    let q96Loops = 0;

    const startQ96Html = () => {
      if (stopped || q96Started) return;
      q96Started = true;
      callbacks.onShowPager();
      callbacks.onQ96Started();

      const playNext = () => {
        if (stopped) return;
        if (q96Loops >= MAX_Q96_LOOPS) {
          callbacks.onFinished();
          return;
        }
        q96Loops += 1;
        q96.currentTime = 0;
        void q96.play().catch(() => {
          if (!stopped) callbacks.onAutoplayBlocked();
        });
      };

      q96.onended = playNext;
      playNext();
    };

    gong.onended = startQ96Html;
    gong.onerror = startQ96Html;

    callbacks.onGongStarted();
    popupTimer = window.setTimeout(() => {
      if (!stopped) callbacks.onShowPager();
    }, 1800);

    void gong.play().catch(() => {
      if (stopped) return;
      callbacks.onShowPager();
      callbacks.onAutoplayBlocked();
    });
  };

  const run = async () => {
    const ctx = getOrCreateAudioContext();
    if (!ctx) {
      runHtmlAudioFallback();
      return;
    }

    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // handled below
      }
    }

    preloadFmeAudioBuffers();
    const [gongBuf, q96Buf] = await Promise.all([
      cachedGongBuffer ? Promise.resolve(cachedGongBuffer) : gongBufferPromise,
      cachedQ96Buffer ? Promise.resolve(cachedQ96Buffer) : q96BufferPromise,
    ]);

    if (stopped) return;

    if (!gongBuf || !q96Buf) {
      runHtmlAudioFallback();
      return;
    }

    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
    }

    if (stopped) return;

    if (ctx.state !== 'running') {
      // Browser blockiert Autoplay ohne Nutzerinteraktion -> Melder sichtbar anzeigen + Abspiel-Button
      callbacks.onShowPager();
      callbacks.onAutoplayBlocked();
      return;
    }

    // Exakte zeitgleiche Planung auf der Web-Audio-Clock (0 ms Lücke, kein zweiter Autoplay-Block)
    const now = ctx.currentTime + 0.03;
    const gongDuration = gongBuf.duration;
    const q96Duration = q96Buf.duration;

    // 1. Gong sofort starten
    const gongSource = ctx.createBufferSource();
    gongSource.buffer = gongBuf;
    gongSource.connect(ctx.destination);
    gongSource.start(now);
    activeGongSource = gongSource;
    callbacks.onGongStarted();

    // 2. Melder ploppt noch während der Dauer des Gongs auf (~25 % der Gong-Dauer, ca. 1,7s)
    const popupDelayMs = Math.min(2000, Math.max(1000, Math.round(gongDuration * 280)));
    popupTimer = window.setTimeout(() => {
      if (!stopped) callbacks.onShowPager();
    }, popupDelayMs);

    // 3. Direkt nach Ende des Gongs startet swissphone_q96 exakt samplegenau (bis Quittierung, max. 5x)
    const q96StartAt = now + gongDuration;
    for (let i = 0; i < MAX_Q96_LOOPS; i++) {
      const q96Source = ctx.createBufferSource();
      q96Source.buffer = q96Buf;
      q96Source.connect(ctx.destination);
      q96Source.start(q96StartAt + i * q96Duration);
      activeQ96Sources.push(q96Source);
    }

    q96StartTimer = window.setTimeout(() => {
      if (stopped) return;
      callbacks.onShowPager();
      callbacks.onQ96Started();
    }, Math.round(gongDuration * 1000) + 30);

    q96EndTimer = window.setTimeout(() => {
      if (stopped) return;
      callbacks.onFinished();
    }, Math.round((gongDuration + MAX_Q96_LOOPS * q96Duration) * 1000) + 120);
  };

  void run();

  return { stop };
}
