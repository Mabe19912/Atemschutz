import React, { useEffect, useRef } from 'react';
import { SnowfallOverlay } from './SnowfallOverlay';

// Die drei Einsatzfahrzeuge (16:9 transparent PNG – geteilt mit Fuhrpark)
const HLF_MAN_IMAGE = '/assets/aistudio/L_schgruppenfahrzeug_19dfb157.png';
const HLF_SCANIA_HASPEL_IMAGE = '/assets/aistudio/HLF20_f4a687ec.png';
const ELW_SPRINTER_IMAGE = '/assets/aistudio/Einsatzleitwagen_1_f1f2c64f.png';

const VEHICLE_WIDTH = 88;
const MIN_BUMPER_GAP = 22;
const PASSING_LANE_OFFSET_Y = -5;
const PASSING_LANE_SCALE = 0.94;

type VehicleId = 0 | 1 | 2; // 0 = HLF MAN, 1 = HLF Scania (Haspel), 2 = ELW Einsatzleitung (Sprinter)
type WaveMode = 'overtake_sprint' | 'convoy_all' | 'all_staggered' | 'single' | 'pair_varied';

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function shuffledVehicleIds(): VehicleId[] {
  const ids: VehicleId[] = [0, 1, 2];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

function pickNextWaveMode(previous: WaveMode | null): WaveMode {
  const pool: WaveMode[] = [
    'overtake_sprint',
    'all_staggered',
    'convoy_all',
    'pair_varied',
    'single',
  ];
  const candidates = previous ? pool.filter((m) => m !== previous) : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function SantaHatGraphic({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={`h-5 w-5 sm:h-6 sm:w-6 shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] select-none pointer-events-none ${className}`}
    >
      {/* Rote Zipfelmütze */}
      <path
        d="M5.5 22.5C6.5 13 12 6.5 19.5 6.5C23.2 6.5 25.8 8.3 27 11.4C24.5 10.6 22.2 11.2 21.2 13.1C20.4 14.7 21.8 18.2 24.5 22.5H5.5Z"
        fill="#DC2626"
        stroke="#7F1D1D"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Sanfter Glanzstreifen auf der Mütze */}
      <path
        d="M10.2 19.5C11.2 13.8 14.5 9.8 19.2 9.1"
        stroke="#FCA5A5"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.7"
      />
      {/* Weißer Bommel */}
      <circle
        cx="27.2"
        cy="12.2"
        r="3.2"
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth="1"
      />
      {/* Weißer Plüschrand */}
      <rect
        x="3.5"
        y="21"
        width="23"
        height="5.2"
        rx="2.6"
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth="1"
      />
    </svg>
  );
}

function SantaHatTriple() {
  return (
    <span className="inline-flex items-center gap-1.5 shrink-0" aria-hidden="true">
      <SantaHatGraphic className="-rotate-6" />
      <SantaHatGraphic />
      <SantaHatGraphic className="rotate-6" />
    </span>
  );
}

function TickerSegment() {
  return (
    <div className="inline-flex items-center gap-4 px-8 shrink-0">
      <SantaHatTriple />

      <span className="font-display text-xs sm:text-sm font-extrabold tracking-[0.06em] text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] whitespace-nowrap">
        Werner wünscht Euch schöne Weihnachten
      </span>

      <SantaHatTriple />

      <span className="text-amber-300/75 px-2 select-none" aria-hidden="true">
        ✦
      </span>
    </div>
  );
}

interface VehicleSimState {
  id: VehicleId;
  active: boolean;
  x: number;
  speed: number;
  cruiseSpeed: number;
  stopTimer: number;
  nextStopIn: number;
  desiredFollowGap: number;
  /** 0 = rechte Fahrspur (Normal), 1 = linke Überholspur */
  lane: 0 | 1;
  /** Sanft interpolierter Spurwert 0..1 */
  laneProgress: number;
  /** ID des Fahrzeugs, das aktuell überholt wird */
  overtakingId: VehicleId | null;
  /** Kurzer Cooldown nach dem Einscheren, bevor erneut überholt wird */
  overtakeCooldown: number;
}

function LedDoubleFlashBeacon({
  leftPct,
  topPct,
  durationSec,
  delaySec,
  sizePx = 22,
  corePx = 6,
}: {
  leftPct: string;
  topPct: string;
  durationSec: number;
  delaySec: number;
  sizePx?: number;
  corePx?: number;
}) {
  const animStyle: React.CSSProperties = {
    animationDuration: `${durationSec}s`,
    animationDelay: `${delaySec}s`,
  };
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute"
      style={{ left: leftPct, top: topPct }}
    >
      {/* Scharfer LED-Blaulicht-Halo */}
      <span
        className="blaulicht-led-double block rounded-full"
        style={{
          ...animStyle,
          width: `${sizePx}px`,
          height: `${sizePx}px`,
          background:
            'radial-gradient(circle, rgba(224,242,254,0.98) 0%, rgba(56,189,248,0.92) 24%, rgba(37,99,235,0.58) 52%, rgba(29,78,216,0) 76%)',
          filter: 'drop-shadow(0 0 6px rgba(56,189,248,0.98))',
        }}
      />
      {/* Heller LED-Kern */}
      <span
        className="blaulicht-led-double block rounded-full"
        style={{
          ...animStyle,
          position: 'absolute',
          left: '0',
          top: '0',
          width: `${corePx}px`,
          height: `${corePx}px`,
          background: '#f0f9ff',
          boxShadow: '0 0 6px 2px rgba(56,189,248,0.98)',
        }}
      />
    </span>
  );
}

function LedFrontblitzer({
  leftPct,
  topPct,
  durationSec,
  delaySec,
}: {
  leftPct: string;
  topPct: string;
  durationSec: number;
  delaySec: number;
}) {
  const animStyle: React.CSSProperties = {
    animationDuration: `${durationSec}s`,
    animationDelay: `${delaySec}s`,
  };
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute"
      style={{ left: leftPct, top: topPct }}
    >
      <span
        className="blaulicht-led-double block rounded-full"
        style={{
          ...animStyle,
          width: '14px',
          height: '9px',
          background:
            'radial-gradient(ellipse, rgba(240,249,255,1) 0%, rgba(56,189,248,0.95) 30%, rgba(37,99,235,0.5) 60%, rgba(29,78,216,0) 80%)',
          filter: 'drop-shadow(0 0 5px rgba(56,189,248,0.98))',
        }}
      />
      <span
        className="blaulicht-led-double block rounded-full"
        style={{
          ...animStyle,
          position: 'absolute',
          left: '0',
          top: '0',
          width: '4.5px',
          height: '3px',
          background: '#f0f9ff',
          boxShadow: '0 0 5px 1.5px rgba(56,189,248,0.98)',
        }}
      />
    </span>
  );
}

function EmergencyVehiclesRoadStrip() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const v0WrapRef = useRef<HTMLDivElement | null>(null);
  const v1WrapRef = useRef<HTMLDivElement | null>(null);
  const v2WrapRef = useRef<HTMLDivElement | null>(null);
  const v0BrakeRef = useRef<HTMLSpanElement | null>(null);
  const v1BrakeRef = useRef<HTMLSpanElement | null>(null);
  const v2BrakeRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const trackEl = trackRef.current;
    const v0El = v0WrapRef.current;
    const v1El = v1WrapRef.current;
    const v2El = v2WrapRef.current;
    if (!trackEl || !v0El || !v1El || !v2El) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let trackWidth =
      trackEl.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280);

    if (prefersReduced) {
      v0El.style.transform = `translate3d(${Math.max(24, trackWidth * 0.24)}px, 0, 0)`;
      v1El.style.transform = `translate3d(${Math.max(150, trackWidth * 0.48)}px, 0, 0)`;
      v2El.style.transform = `translate3d(${Math.max(280, trackWidth * 0.72)}px, 0, 0)`;
      return;
    }

    const domEls: [HTMLDivElement, HTMLDivElement, HTMLDivElement] = [v0El, v1El, v2El];
    const brakeEls: [HTMLSpanElement | null, HTMLSpanElement | null, HTMLSpanElement | null] = [
      v0BrakeRef.current,
      v1BrakeRef.current,
      v2BrakeRef.current,
    ];

    const vehicles: [VehicleSimState, VehicleSimState, VehicleSimState] = [
      {
        id: 0,
        active: false,
        x: trackWidth + 400,
        speed: 0,
        cruiseSpeed: 68,
        stopTimer: 0,
        nextStopIn: 9,
        desiredFollowGap: 48,
        lane: 0,
        laneProgress: 0,
        overtakingId: null,
        overtakeCooldown: 0,
      },
      {
        id: 1,
        active: false,
        x: trackWidth + 400,
        speed: 0,
        cruiseSpeed: 76,
        stopTimer: 0,
        nextStopIn: 11,
        desiredFollowGap: 48,
        lane: 0,
        laneProgress: 0,
        overtakingId: null,
        overtakeCooldown: 0,
      },
      {
        id: 2,
        active: false,
        x: trackWidth + 400,
        speed: 0,
        cruiseSpeed: 62,
        stopTimer: 0,
        nextStopIn: 13,
        desiredFollowGap: 48,
        lane: 0,
        laneProgress: 0,
        overtakingId: null,
        overtakeCooldown: 0,
      },
    ];

    let lastWaveMode: WaveMode | null = null;
    let waveRestTimer = 0;

    const applyTransform = (v: VehicleSimState) => {
      const el = domEls[v.id];
      const y = PASSING_LANE_OFFSET_Y * v.laneProgress;
      const scale = 1 - (1 - PASSING_LANE_SCALE) * v.laneProgress;
      el.style.zIndex = v.laneProgress > 0.35 ? '10' : '20';
      el.style.transform = `translate3d(${v.x.toFixed(1)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
    };

    const launchWave = (forcedMode?: WaveMode, startVisible = false) => {
      const mode = forcedMode ?? pickNextWaveMode(lastWaveMode);
      lastWaveMode = mode;

      for (const v of vehicles) {
        v.active = false;
        v.x = trackWidth + 240;
        v.speed = 0;
        v.stopTimer = 0;
        v.lane = 0;
        v.laneProgress = 0;
        v.overtakingId = null;
        v.overtakeCooldown = 0;
      }

      const order = shuffledVehicleIds();
      let selected: VehicleId[] = order;
      if (mode === 'single') {
        selected = [order[0]];
      } else if (mode === 'pair_varied') {
        selected = [order[0], order[1]];
      }

      const baseStartX = startVisible
        ? Math.max(trackWidth * 0.52, 220)
        : trackWidth + randRange(24, 90);
      const sharedConvoySpeed = randRange(58, 74);

      let cursorX = baseStartX;

      selected.forEach((vid, positionIdx) => {
        const v = vehicles[vid];
        v.active = true;
        v.x = cursorX;
        v.stopTimer = 0;
        v.lane = 0;
        v.laneProgress = 0;
        v.overtakingId = null;
        v.overtakeCooldown = 0.6;

        if (mode === 'overtake_sprint') {
          // Vorne etwas ruhiger, dahinter schnellere Fahrzeuge für flüssige Überholmanöver
          if (positionIdx === 0) {
            v.cruiseSpeed = randRange(46, 56);
            v.nextStopIn = randRange(6.5, 13.0);
          } else if (positionIdx === 1) {
            v.cruiseSpeed = randRange(82, 98);
            v.nextStopIn = randRange(12.0, 20.0);
          } else {
            v.cruiseSpeed = randRange(66, 94);
            v.nextStopIn = randRange(9.0, 18.0);
          }
          v.speed = v.cruiseSpeed;
          v.desiredFollowGap = randRange(32, 68);
          cursorX += VEHICLE_WIDTH + randRange(52, 135);
        } else if (mode === 'convoy_all') {
          v.cruiseSpeed = sharedConvoySpeed + randRange(-8, 12);
          v.speed = v.cruiseSpeed;
          v.desiredFollowGap = randRange(28, 56);
          v.nextStopIn = positionIdx === 0 ? randRange(5.5, 11.5) : randRange(12, 22);
          cursorX += VEHICLE_WIDTH + randRange(36, 80);
        } else if (mode === 'single') {
          v.cruiseSpeed = randRange(58, 90);
          v.speed = v.cruiseSpeed;
          v.desiredFollowGap = 40;
          v.nextStopIn = randRange(4.8, 10.5);
        } else if (mode === 'pair_varied') {
          v.cruiseSpeed = positionIdx === 0 ? randRange(48, 66) : randRange(74, 96);
          v.speed = v.cruiseSpeed;
          v.desiredFollowGap = randRange(36, 110);
          v.nextStopIn = randRange(6.0, 14.0);
          cursorX += VEHICLE_WIDTH + randRange(70, 290);
        } else {
          // all_staggered: Alle 3 mit unterschiedlichen Abständen & Geschwindigkeiten
          v.cruiseSpeed = randRange(48, 94);
          v.speed = v.cruiseSpeed;
          v.desiredFollowGap = randRange(34, 130);
          v.nextStopIn = randRange(6.0, 15.5);
          const gap =
            positionIdx === 0 ? randRange(55, 175) : randRange(110, 320);
          cursorX += VEHICLE_WIDTH + gap;
        }
      });

      for (let i = 0; i < 3; i++) {
        const v = vehicles[i];
        domEls[i].style.opacity = v.active ? '1' : '0';
        applyTransform(v);
        if (brakeEls[i]) brakeEls[i]!.style.opacity = '0';
      }
    };

    // Direkt beim Laden starten alle 3 neuen Fahrzeuge sichtbar mit flüssigem Überhol-Potenzial
    launchWave('overtake_sprint', true);

    const onResize = () => {
      if (trackRef.current) {
        trackWidth = trackRef.current.clientWidth || window.innerWidth;
      }
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastTime = performance.now();

    const isLaneClearFor = (
      self: VehicleSimState,
      targetLane: 0 | 1,
      frontMargin: number,
      rearMargin: number
    ): boolean => {
      for (const other of vehicles) {
        if (!other.active || other.id === self.id) continue;
        const occupiesLane =
          targetLane === 1
            ? other.lane === 1 || other.laneProgress > 0.2
            : other.lane === 0 || other.laneProgress < 0.8;
        if (!occupiesLane) continue;
        // self fährt nach links (kleineres x = weiter vorne)
        const otherFront = other.x;
        const otherRear = other.x + VEHICLE_WIDTH;
        const selfCheckFront = self.x - frontMargin;
        const selfCheckRear = self.x + VEHICLE_WIDTH + rearMargin;
        if (selfCheckFront < otherRear && selfCheckRear > otherFront) {
          return false;
        }
      }
      return true;
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const activeVehicles = vehicles.filter((v) => v.active);

      if (activeVehicles.length === 0) {
        waveRestTimer -= dt;
        if (waveRestTimer <= 0) {
          launchWave();
        }
        rafId = window.requestAnimationFrame(step);
        return;
      }

      // Vorne -> Hinten sortieren (kleinstes x zuerst)
      activeVehicles.sort((a, b) => a.x - b.x);

      for (const v of activeVehicles) {
        if (v.overtakeCooldown > 0) {
          v.overtakeCooldown = Math.max(0, v.overtakeCooldown - dt);
        }

        // Gelegentliches kurzes Anhalten (nur auf der Normalspur)
        if (v.stopTimer > 0) {
          v.stopTimer -= dt;
          if (v.stopTimer <= 0) {
            v.stopTimer = 0;
            v.cruiseSpeed = randRange(50, 92);
            v.nextStopIn = randRange(8.5, 17.5);
            v.desiredFollowGap = randRange(30, 110);
          }
        } else if (v.lane === 0 && v.laneProgress < 0.05) {
          v.nextStopIn -= dt;
          const visibleOnRoad = v.x > 110 && v.x < trackWidth - 175;
          if (v.nextStopIn <= 0 && visibleOnRoad) {
            v.stopTimer = randRange(1.8, 3.8);
          }
        }

        // Nächstes Fahrzeug unmittelbar vor uns auf derselben Spur finden
        let aheadSameLane: VehicleSimState | null = null;
        for (const cand of activeVehicles) {
          if (cand.id === v.id) continue;
          if (cand.x >= v.x) continue;
          const sameLane =
            v.lane === 0
              ? cand.lane === 0 || cand.laneProgress < 0.65
              : cand.lane === 1 || cand.laneProgress > 0.35;
          if (!sameLane) continue;
          if (!aheadSameLane || cand.x > aheadSameLane.x) {
            aheadSameLane = cand;
          }
        }

        // Überholentscheidung: Auf der Normalspur schneller als Vordermann (oder Vordermann hält an)
        if (
          v.lane === 0 &&
          v.stopTimer <= 0 &&
          v.overtakeCooldown <= 0 &&
          aheadSameLane &&
          aheadSameLane.lane === 0 &&
          v.x > 90 &&
          v.x < trackWidth - 40
        ) {
          const bumperDist = v.x - (aheadSameLane.x + VEHICLE_WIDTH);
          const wantsToPass =
            bumperDist < 95 &&
            bumperDist > 8 &&
            (v.cruiseSpeed > aheadSameLane.speed + 7 || aheadSameLane.stopTimer > 0.4);

          if (wantsToPass && isLaneClearFor(v, 1, 65, 36)) {
            v.lane = 1;
            v.overtakingId = aheadSameLane.id;
            v.cruiseSpeed = Math.max(v.cruiseSpeed, aheadSameLane.speed + randRange(24, 38));
          }
        }

        // Einscheren zurück auf die Normalspur nach erfolgreichem Überholen
        if (v.lane === 1) {
          const passedTarget =
            v.overtakingId !== null ? vehicles[v.overtakingId] : null;
          const targetCleared =
            !passedTarget ||
            !passedTarget.active ||
            passedTarget.x - (v.x + VEHICLE_WIDTH) > 28;

          if (targetCleared && isLaneClearFor(v, 0, 26, 26)) {
            v.lane = 0;
            v.overtakingId = null;
            v.overtakeCooldown = randRange(1.4, 2.8);
          }
        }

        // Sanfter Spurwechsel (0 = Normalspur, 1 = Überholspur)
        const targetLaneProgress = v.lane === 1 ? 1 : 0;
        const laneStep = dt * 3.1;
        if (v.laneProgress < targetLaneProgress) {
          v.laneProgress = Math.min(targetLaneProgress, v.laneProgress + laneStep);
        } else if (v.laneProgress > targetLaneProgress) {
          v.laneProgress = Math.max(targetLaneProgress, v.laneProgress - laneStep);
        }

        let targetSpeed = v.stopTimer > 0 ? 0 : v.cruiseSpeed;
        let braking = v.stopTimer > 0;

        // Beim Überholen leicht extra Schub, damit der Vorgang dynamisch wirkt
        if (v.lane === 1 && v.overtakingId !== null) {
          const targetV = vehicles[v.overtakingId];
          if (targetV && targetV.active) {
            targetSpeed = Math.max(targetSpeed, targetV.speed + 28, 86);
          }
        }

        // Kollisionsfreie Abstandsregelung innerhalb derselben Spur
        if (aheadSameLane) {
          const bumperDistance = v.x - (aheadSameLane.x + VEHICLE_WIDTH);
          const safeThreshold = MIN_BUMPER_GAP + v.desiredFollowGap * 0.3;
          const slowZone = safeThreshold + 75;

          if (bumperDistance < slowZone) {
            if (bumperDistance <= safeThreshold) {
              targetSpeed = Math.min(targetSpeed, Math.max(0, aheadSameLane.speed * 0.92));
              if (aheadSameLane.speed < 8 || bumperDistance <= MIN_BUMPER_GAP + 6) {
                targetSpeed = 0;
                braking = true;
              }
            } else {
              const ratio = (bumperDistance - safeThreshold) / (slowZone - safeThreshold);
              const blended = aheadSameLane.speed + (targetSpeed - aheadSameLane.speed) * ratio;
              if (blended < targetSpeed - 4) {
                braking = true;
              }
              targetSpeed = Math.min(targetSpeed, Math.max(0, blended));
            }
          }
        }

        // Sanftes Beschleunigen & Bremsen
        if (v.speed > targetSpeed) {
          const decel = targetSpeed === 0 ? 96 : 70;
          v.speed = Math.max(targetSpeed, v.speed - decel * dt);
          if (v.speed - targetSpeed > 4 || v.speed < 2) {
            braking = true;
          }
        } else if (v.speed < targetSpeed) {
          const accel = v.lane === 1 ? 64 : 48;
          v.speed = Math.min(targetSpeed, v.speed + accel * dt);
        }

        v.x -= v.speed * dt;

        // Harter Überlappungsschutz nur auf derselben Spur
        if (aheadSameLane) {
          const minAllowedX = aheadSameLane.x + VEHICLE_WIDTH + MIN_BUMPER_GAP;
          if (v.x < minAllowedX) {
            v.x = minAllowedX;
            v.speed = Math.min(v.speed, aheadSameLane.speed);
            if (aheadSameLane.speed < 4) braking = true;
          }
        }

        if (v.x < -(VEHICLE_WIDTH + 34)) {
          v.active = false;
          v.speed = 0;
          v.lane = 0;
          v.laneProgress = 0;
          v.overtakingId = null;
          braking = false;
          domEls[v.id].style.opacity = '0';
        } else {
          domEls[v.id].style.opacity = '1';
          applyTransform(v);
        }

        const brakeEl = brakeEls[v.id];
        if (brakeEl) {
          brakeEl.style.opacity = braking && v.active ? '1' : '0';
        }
      }

      if (vehicles.every((v) => !v.active)) {
        waveRestTimer = randRange(0.7, 2.0);
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div
      ref={trackRef}
      aria-hidden="true"
      className="relative w-full h-11 overflow-hidden bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 border-b border-slate-800/90 pointer-events-none select-none"
    >
      {/* Zweistreifige Nacht-Fahrbahn für Überholmanöver */}
      <div className="absolute inset-x-0 bottom-0 h-[17px] bg-slate-950/80 border-t border-slate-800/65" />
      <div
        className="absolute inset-x-0 bottom-[7px] h-[1px] opacity-40"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to right, rgba(148,163,184,0.7) 0 18px, transparent 18px 42px)',
        }}
      />

      {/* Fahrzeug 1: HLF Feuerwehr Stadt Köln (MAN) — asynchrone LED-Doppelblitzer + LED-Frontblitzer */}
      <div
        ref={v0WrapRef}
        className="absolute left-0 bottom-[-3px] w-[88px] h-[49.5px] will-change-transform"
        style={{ transform: 'translate3d(120vw, 0, 0)', zIndex: 20 }}
      >
        <span
          className="blaulicht-spill absolute left-[18%] bottom-[4px] w-12 h-2.5 -translate-x-1/2 rounded-full"
          style={{
            animationDuration: '0.79s',
            animationDelay: '-0.11s',
            background:
              'radial-gradient(ellipse, rgba(56,189,248,0.52) 0%, rgba(37,99,235,0) 75%)',
          }}
        />
        <span
          className="blaulicht-spill absolute left-[89%] bottom-[4px] w-10 h-2 -translate-x-1/2 rounded-full"
          style={{
            animationDuration: '0.87s',
            animationDelay: '-0.43s',
            background:
              'radial-gradient(ellipse, rgba(56,189,248,0.45) 0%, rgba(37,99,235,0) 75%)',
          }}
        />
        <span
          className="absolute left-[-16px] bottom-[8px] w-7 h-3 rounded-full opacity-55"
          style={{
            background:
              'radial-gradient(ellipse at right, rgba(254,249,195,0.72) 0%, rgba(254,249,195,0) 78%)',
          }}
        />
        <img
          src={HLF_MAN_IMAGE}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)]"
        />
        <LedDoubleFlashBeacon leftPct="11.7%" topPct="34.4%" durationSec={0.79} delaySec={-0.11} sizePx={22} corePx={5.5} />
        <LedDoubleFlashBeacon leftPct="90.4%" topPct="33.6%" durationSec={0.87} delaySec={-0.43} sizePx={21} corePx={5.5} />
        <LedFrontblitzer leftPct="7.1%" topPct="65.0%" durationSec={0.73} delaySec={-0.29} />
        <span
          ref={v0BrakeRef}
          className="absolute right-[9.5%] top-[74%] w-2.5 h-2.5 rounded-full transition-opacity duration-150"
          style={{
            opacity: 0,
            background:
              'radial-gradient(circle, rgba(254,202,202,0.95) 0%, rgba(239,68,68,0.9) 45%, rgba(220,38,38,0) 78%)',
            boxShadow: '0 0 6px 1px rgba(239,68,68,0.85)',
          }}
        />
      </div>

      {/* Fahrzeug 2: HLF Feuerwehr Stadt Köln (Scania mit Haspel) — asynchrone LED-Doppelblitzer + LED-Frontblitzer */}
      <div
        ref={v1WrapRef}
        className="absolute left-0 bottom-[-3px] w-[88px] h-[49.5px] will-change-transform"
        style={{ transform: 'translate3d(145vw, 0, 0)', zIndex: 20 }}
      >
        <span
          className="blaulicht-spill absolute left-[18%] bottom-[4px] w-12 h-2.5 -translate-x-1/2 rounded-full"
          style={{
            animationDuration: '0.83s',
            animationDelay: '-0.37s',
            background:
              'radial-gradient(ellipse, rgba(56,189,248,0.55) 0%, rgba(37,99,235,0) 75%)',
          }}
        />
        <span
          className="blaulicht-spill absolute left-[88%] bottom-[4px] w-10 h-2 -translate-x-1/2 rounded-full"
          style={{
            animationDuration: '0.91s',
            animationDelay: '-0.08s',
            background:
              'radial-gradient(ellipse, rgba(56,189,248,0.46) 0%, rgba(37,99,235,0) 75%)',
          }}
        />
        <span
          className="absolute left-[-16px] bottom-[8px] w-7 h-3 rounded-full opacity-55"
          style={{
            background:
              'radial-gradient(ellipse at right, rgba(254,249,195,0.72) 0%, rgba(254,249,195,0) 78%)',
          }}
        />
        <img
          src={HLF_SCANIA_HASPEL_IMAGE}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)]"
        />
        <LedDoubleFlashBeacon leftPct="11.3%" topPct="32.9%" durationSec={0.83} delaySec={-0.37} sizePx={22} corePx={5.5} />
        <LedDoubleFlashBeacon leftPct="89.0%" topPct="33.5%" durationSec={0.91} delaySec={-0.08} sizePx={21} corePx={5.5} />
        <LedFrontblitzer leftPct="7.0%" topPct="64.5%" durationSec={0.77} delaySec={-0.54} />
        <span
          ref={v1BrakeRef}
          className="absolute right-[10%] top-[73%] w-2.5 h-2.5 rounded-full transition-opacity duration-150"
          style={{
            opacity: 0,
            background:
              'radial-gradient(circle, rgba(254,202,202,0.95) 0%, rgba(239,68,68,0.9) 45%, rgba(220,38,38,0) 78%)',
            boxShadow: '0 0 6px 1px rgba(239,68,68,0.85)',
          }}
        />
      </div>

      {/* Fahrzeug 3: ELW Einsatzleitung Feuerwehr Stadt Köln (Sprinter) — asynchrone LED-Doppelblitzer + LED-Frontblitzer */}
      <div
        ref={v2WrapRef}
        className="absolute left-0 bottom-[-3px] w-[88px] h-[49.5px] will-change-transform"
        style={{ transform: 'translate3d(170vw, 0, 0)', zIndex: 20 }}
      >
        <span
          className="blaulicht-spill absolute left-[38%] bottom-[4px] w-12 h-2.5 -translate-x-1/2 rounded-full"
          style={{
            animationDuration: '0.89s',
            animationDelay: '-0.62s',
            background:
              'radial-gradient(ellipse, rgba(56,189,248,0.54) 0%, rgba(37,99,235,0) 75%)',
          }}
        />
        <span
          className="blaulicht-spill absolute left-[84%] bottom-[4px] w-10 h-2 -translate-x-1/2 rounded-full"
          style={{
            animationDuration: '0.81s',
            animationDelay: '-0.19s',
            background:
              'radial-gradient(ellipse, rgba(56,189,248,0.46) 0%, rgba(37,99,235,0) 75%)',
          }}
        />
        <span
          className="absolute left-[-16px] bottom-[8px] w-7 h-3 rounded-full opacity-55"
          style={{
            background:
              'radial-gradient(ellipse at right, rgba(254,249,195,0.72) 0%, rgba(254,249,195,0) 78%)',
          }}
        />
        <img
          src={ELW_SPRINTER_IMAGE}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)]"
        />
        <LedDoubleFlashBeacon leftPct="43.9%" topPct="23.4%" durationSec={0.89} delaySec={-0.62} sizePx={21} corePx={5.5} />
        <LedDoubleFlashBeacon leftPct="85.0%" topPct="23.3%" durationSec={0.81} delaySec={-0.19} sizePx={20} corePx={5} />
        <LedFrontblitzer leftPct="7.8%" topPct="66.5%" durationSec={0.71} delaySec={-0.41} />
        <span
          ref={v2BrakeRef}
          className="absolute right-[9.5%] top-[66%] w-2.5 h-3 rounded-full transition-opacity duration-150"
          style={{
            opacity: 0,
            background:
              'radial-gradient(circle, rgba(254,202,202,0.95) 0%, rgba(239,68,68,0.9) 45%, rgba(220,38,38,0) 78%)',
            boxShadow: '0 0 6px 1px rgba(239,68,68,0.85)',
          }}
        />
      </div>
    </div>
  );
}

export const FestiveTickerBanner: React.FC = () => {
  return (
    <>
      <SnowfallOverlay />
      <div className="no-print sticky top-0 z-50 w-full select-none">
        <div
          className="w-full h-9 overflow-hidden border-b border-amber-400/45 bg-gradient-to-r from-red-950 via-red-800 to-red-950 shadow-[0_2px_12px_rgba(127,29,29,0.5)] flex items-center"
          role="region"
          aria-label="Weihnachts-Banner"
        >
          <div className="festive-marquee-track flex items-center w-max">
            <div className="flex items-center shrink-0">
              <TickerSegment />
              <TickerSegment />
              <TickerSegment />
            </div>
            <div className="flex items-center shrink-0" aria-hidden="true">
              <TickerSegment />
              <TickerSegment />
              <TickerSegment />
            </div>
          </div>
        </div>

        {/* Silent driving emergency vehicles with overtaking & asynchronous LED Doppelblitz directly under the banner */}
        <EmergencyVehiclesRoadStrip />
      </div>
    </>
  );
};
