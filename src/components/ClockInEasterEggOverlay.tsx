import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';

export const CLOCK_IN_EASTER_EGG_IMAGE_URL = '/assets/aistudio/image_fafbb4a5_81a69245.png';
export const CLOCK_IN_EASTER_EGG_AUDIO_URL = '/assets/aistudio/arbeitszeitbetrug_cd906385.mp3';

export interface ClockInEasterEggTrigger {
  id: number;
  startX: number;
  startY: number;
  audio: HTMLAudioElement | null;
}

interface ClockInEasterEggOverlayProps {
  trigger: ClockInEasterEggTrigger | null;
  onComplete: (id: number) => void;
}

export const ClockInEasterEggOverlay: React.FC<ClockInEasterEggOverlayProps> = ({
  trigger,
  onComplete,
}) => {
  const imageRef = useRef<HTMLDivElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  const [showTextBox, setShowTextBox] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Gleit-Animation (ca. 1 Sekunde) direkt von der Position des Einstempeln-Buttons in die Bildschirmmitte
  useLayoutEffect(() => {
    if (!trigger || !imageRef.current) return;
    setShowTextBox(false);
    setFadingOut(false);

    const el = imageRef.current;
    const targetRect = el.getBoundingClientRect();
    const targetCenterX = targetRect.left + targetRect.width / 2;
    const targetCenterY = targetRect.top + targetRect.height / 2;
    const dx = trigger.startX - targetCenterX;
    const dy = trigger.startY - targetCenterY;

    const anim = el.animate(
      [
        {
          transform: `translate(${dx}px, ${dy}px) scale(0.32)`,
          opacity: 0.65,
        },
        {
          transform: 'translate(0px, 0px) scale(1)',
          opacity: 1,
        },
      ],
      {
        duration: 1000,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      }
    );

    return () => {
      anim.cancel();
    };
  }, [trigger]);

  // Textbox nach dem Gleiten einblenden & nach Ende des Sounds sanft ausblenden
  useEffect(() => {
    if (!trigger) return;

    const currentId = trigger.id;
    let finished = false;
    let fadeTimer: number | null = null;
    let fallbackTimer: number | null = null;
    let minDisplayTimer: number | null = null;
    const startedAt = Date.now();

    const textTimer = window.setTimeout(() => {
      setShowTextBox(true);
    }, 880);

    const beginFadeOut = () => {
      if (finished) return;
      const elapsed = Date.now() - startedAt;
      const minDisplayMs = 1800;
      if (elapsed < minDisplayMs) {
        minDisplayTimer = window.setTimeout(() => {
          beginFadeOut();
        }, minDisplayMs - elapsed);
        return;
      }
      finished = true;
      setFadingOut(true);
      fadeTimer = window.setTimeout(() => {
        onCompleteRef.current(currentId);
      }, 750);
    };

    const audio = trigger.audio;
    const handleAudioEnded = () => {
      beginFadeOut();
    };
    const handleAudioError = () => {
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      fallbackTimer = window.setTimeout(beginFadeOut, 5500);
    };

    if (audio) {
      audio.addEventListener('ended', handleAudioEnded);
      audio.addEventListener('error', handleAudioError);
      if (audio.ended) {
        beginFadeOut();
      }
    }

    // Sicherheits-Fallback, falls Audio stumm/blockiert ist (MP3 dauert ~7s)
    fallbackTimer = window.setTimeout(() => {
      beginFadeOut();
    }, 9000);

    return () => {
      window.clearTimeout(textTimer);
      if (fadeTimer !== null) window.clearTimeout(fadeTimer);
      if (fallbackTimer !== null) window.clearTimeout(fallbackTimer);
      if (minDisplayTimer !== null) window.clearTimeout(minDisplayTimer);
      if (audio) {
        audio.removeEventListener('ended', handleAudioEnded);
        audio.removeEventListener('error', handleAudioError);
        try {
          audio.pause();
          audio.currentTime = 0;
        } catch {
          // ignore
        }
      }
    };
  }, [trigger]);

  if (!trigger) return null;

  return (
    <div
      aria-live="polite"
      className={`fixed inset-0 z-[70] pointer-events-none select-none flex flex-col items-center justify-center px-4 transition-all duration-700 ease-out ${
        fadingOut ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
      }`}
    >
      {/* Rundes Bild (150x150px) gleitet direkt vom Einstempeln-Button in die Bildschirmmitte */}
      <div
        ref={imageRef}
        className="w-[150px] h-[150px] rounded-full overflow-hidden bg-white ring-4 ring-amber-400 shadow-2xl shadow-black/80 shrink-0"
      >
        <img
          src={CLOCK_IN_EASTER_EGG_IMAGE_URL}
          alt="Arbeitszeit-Kontrolle"
          className="w-full h-full object-cover"
          draggable={false}
        />
      </div>

      {/* Gut lesbare Warnmeldung / Sprechblase direkt unter dem Bild */}
      <div
        className={`relative mt-4 max-w-md w-full rounded-2xl border-2 border-amber-400/95 bg-slate-950/95 px-5 py-4 shadow-2xl shadow-black/85 backdrop-blur-sm transition-all duration-500 ease-out ${
          showTextBox ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
        }`}
      >
        <div className="w-3.5 h-3.5 rotate-45 bg-slate-950 border-l-2 border-t-2 border-amber-400/95 absolute -top-2 left-1/2 -translate-x-1/2" />
        <div className="flex items-center justify-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-amber-400 mb-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Hinweis zur Zeiterfassung</span>
        </div>
        <p className="text-sm leading-relaxed font-medium text-slate-100 text-center">
          § 263 StGB – Arbeitszeitbetrug: Wer durch falsche Angaben zur Arbeitszeit einen
          Vermögensvorteil erlangt, begeht Betrug. Immer schön ehrlich stempeln!
        </p>
      </div>
    </div>
  );
};
