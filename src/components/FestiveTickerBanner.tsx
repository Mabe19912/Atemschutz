import React, { useEffect, useRef } from 'react';

const LF_VEHICLE_IMAGE = '/assets/aistudio/image_ef00eabf-Photoroom_ce26bd76.png';
const ELW_VEHICLE_IMAGE = '/assets/aistudio/image_76f91186-Photoroom_9109c674.png';
const RTW_VEHICLE_IMAGE = '/assets/aistudio/image_7f4d0d62_12174ecb.png';

const VEHICLE_WIDTH = 88;
const MIN_BUMPER_GAP = 24;

type VehicleId = 0 | 1 | 2; // 0 = LF, 1 = ELW, 2 = RTW
type WaveMode = 'convoy_all' | 'all_staggered' | 'single' | 'pair_varied';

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
  const pool: WaveMode[] = ['convoy_all', 'all_staggered', 'single', 'pair_varied'];
  const candidates = previous ? pool.filter((m) => m !== previous) : pool;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function FireTruckGraphic() {
  return (
    <img
      src={LF_VEHICLE_IMAGE}
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      className="h-7 sm:h-8 w-auto object-contain shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)] select-none pointer-events-none"
    />
  );
}

function TickerSegment() {
  return (
    <div className="inline-flex items-center gap-4 px-8 shrink-0">
      <FireTruckGraphic />

      <span className="font-display text-xs sm:text-sm font-extrabold tracking-[0.08em] text-amber-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] whitespace-nowrap">
        Ist jetzt Lage oder is ernst?
      </span>

      <FireTruckGraphic />

      <span className="text-amber-300/60 px-2 select-none" aria-hidden="true">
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
}

function BlaulichtBeacon({
  leftPct,
  topPct,
  flashClass,
  sizePx = 22,
  corePx = 6,
  rotating = false,
}: {
  leftPct: string;
  topPct: string;
  flashClass: string;
  sizePx?: number;
  corePx?: number;
  rotating?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute"
      style={{ left: leftPct, top: topPct }}
    >
      {/* Outer blue halo */}
      <span
        className={`${flashClass} block rounded-full`}
        style={{
          width: `${sizePx}px`,
          height: `${rotating ? Math.round(sizePx * 0.78) : sizePx}px`,
          background: rotating
            ? 'radial-gradient(ellipse, rgba(224,242,254,0.96) 0%, rgba(56,189,248,0.88) 26%, rgba(37,99,235,0.52) 56%, rgba(29,78,216,0) 78%)'
            : 'radial-gradient(circle, rgba(224,242,254,0.98) 0%, rgba(56,189,248,0.9) 24%, rgba(37,99,235,0.55) 52%, rgba(29,78,216,0) 76%)',
          filter: 'drop-shadow(0 0 6px rgba(56,189,248,0.95))',
        }}
      />
      {/* Crisp bright LED / Halogen core */}
      <span
        className={`${flashClass} block rounded-full`}
        style={{
          position: 'absolute',
          left: '0',
          top: '0',
          width: `${corePx}px`,
          height: `${corePx}px`,
          background: '#e0f2fe',
          boxShadow: '0 0 6px 2px rgba(56,189,248,0.95)',
        }}
      />
    </span>
  );
}

function Frontblitzer({
  leftPct,
  topPct,
  flashClass,
}: {
  leftPct: string;
  topPct: string;
  flashClass: string;
}) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute"
      style={{ left: leftPct, top: topPct }}
    >
      <span
        className={`${flashClass} block rounded-full`}
        style={{
          width: '13px',
          height: '9px',
          background:
            'radial-gradient(ellipse, rgba(224,242,254,1) 0%, rgba(56,189,248,0.92) 32%, rgba(37,99,235,0.45) 62%, rgba(29,78,216,0) 80%)',
          filter: 'drop-shadow(0 0 4px rgba(56,189,248,0.95))',
        }}
      />
      <span
        className={`${flashClass} block rounded-full`}
        style={{
          position: 'absolute',
          left: '0',
          top: '0',
          width: '4px',
          height: '3px',
          background: '#f0f9ff',
          boxShadow: '0 0 4px 1px rgba(56,189,248,0.95)',
        }}
      />
    </span>
  );
}

function EmergencyVehiclesRoadStrip() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lfWrapRef = useRef<HTMLDivElement | null>(null);
  const elwWrapRef = useRef<HTMLDivElement | null>(null);
  const rtwWrapRef = useRef<HTMLDivElement | null>(null);
  const lfBrakeRef = useRef<HTMLSpanElement | null>(null);
  const elwBrakeRef = useRef<HTMLSpanElement | null>(null);
  const rtwBrakeRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const trackEl = trackRef.current;
    const lfEl = lfWrapRef.current;
    const elwEl = elwWrapRef.current;
    const rtwEl = rtwWrapRef.current;
    if (!trackEl || !lfEl || !elwEl || !rtwEl) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let trackWidth =
      trackEl.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 1280);

    if (prefersReduced) {
      lfEl.style.transform = `translate3d(${Math.max(24, trackWidth * 0.24)}px, 0, 0)`;
      elwEl.style.transform = `translate3d(${Math.max(150, trackWidth * 0.48)}px, 0, 0)`;
      rtwEl.style.transform = `translate3d(${Math.max(280, trackWidth * 0.72)}px, 0, 0)`;
      return;
    }

    const domEls: [HTMLDivElement, HTMLDivElement, HTMLDivElement] = [lfEl, elwEl, rtwEl];
    const brakeEls: [HTMLSpanElement | null, HTMLSpanElement | null, HTMLSpanElement | null] = [
      lfBrakeRef.current,
      elwBrakeRef.current,
      rtwBrakeRef.current,
    ];

    const vehicles: [VehicleSimState, VehicleSimState, VehicleSimState] = [
      { id: 0, active: false, x: trackWidth + 400, speed: 0, cruiseSpeed: 68, stopTimer: 0, nextStopIn: 9, desiredFollowGap: 50 },
      { id: 1, active: false, x: trackWidth + 400, speed: 0, cruiseSpeed: 72, stopTimer: 0, nextStopIn: 11, desiredFollowGap: 50 },
      { id: 2, active: false, x: trackWidth + 400, speed: 0, cruiseSpeed: 74, stopTimer: 0, nextStopIn: 13, desiredFollowGap: 50 },
    ];

    let lastWaveMode: WaveMode | null = null;
    let waveRestTimer = 0;

    const launchWave = (forcedMode?: WaveMode, startVisible = false) => {
      const mode = forcedMode ?? pickNextWaveMode(lastWaveMode);
      lastWaveMode = mode;

      // Reset all vehicles to parked off-screen right
      for (const v of vehicles) {
        v.active = false;
        v.x = trackWidth + 240;
        v.speed = 0;
        v.stopTimer = 0;
      }

      const order = shuffledVehicleIds();
      let selected: VehicleId[] = order;
      if (mode === 'single') {
        selected = [order[0]];
      } else if (mode === 'pair_varied') {
        selected = [order[0], order[1]];
      }

      const baseStartX = startVisible
        ? Math.max(trackWidth * 0.56, 220)
        : trackWidth + randRange(24, 90);
      const sharedConvoySpeed = randRange(60, 78);

      let cursorX = baseStartX;

      selected.forEach((vid, positionIdx) => {
        const v = vehicles[vid];
        v.active = true;
        v.x = cursorX;
        v.stopTimer = 0;

        if (mode === 'convoy_all') {
          // Alle zusammen im Verband mit engem, leicht variierendem Abstand
          v.cruiseSpeed = sharedConvoySpeed + randRange(-4, 4);
          v.speed = v.cruiseSpeed;
          v.desiredFollowGap = randRange(28, 56);
          v.nextStopIn = positionIdx === 0 ? randRange(5.5, 11.5) : randRange(12, 22);
          cursorX += VEHICLE_WIDTH + randRange(34, 78);
        } else if (mode === 'single') {
          // Nur ein Fahrzeug alleine unterwegs
          v.cruiseSpeed = randRange(56, 86);
          v.speed = v.cruiseSpeed;
          v.desiredFollowGap = 40;
          v.nextStopIn = randRange(4.8, 10.5);
        } else if (mode === 'pair_varied') {
          // Zwei Fahrzeuge mit deutlich unterschiedlichem Abstand
          v.cruiseSpeed = randRange(55, 86);
          v.speed = v.cruiseSpeed;
          v.desiredFollowGap = randRange(38, 130);
          v.nextStopIn = randRange(6.0, 14.0);
          cursorX += VEHICLE_WIDTH + randRange(70, 340);
        } else {
          // all_staggered: Alle 3 mit stark unterschiedlichen Abständen & Geschwindigkeiten
          v.cruiseSpeed = randRange(52, 88);
          v.speed = v.cruiseSpeed;
          v.desiredFollowGap = randRange(34, 145);
          v.nextStopIn = randRange(6.0, 15.5);
          const gap =
            positionIdx === 0
              ? randRange(55, 195)
              : randRange(130, 390);
          cursorX += VEHICLE_WIDTH + gap;
        }
      });

      // Immediately sync initial positions & visibility
      for (let i = 0; i < 3; i++) {
        const v = vehicles[i];
        domEls[i].style.opacity = v.active ? '1' : '0';
        domEls[i].style.transform = `translate3d(${v.x.toFixed(1)}px, 0, 0)`;
        if (brakeEls[i]) brakeEls[i]!.style.opacity = '0';
      }
    };

    // Start immediately with all 3 vehicles in staggered formation so every vehicle & Blaulicht is visible right away
    launchWave('all_staggered', true);

    const onResize = () => {
      if (trackRef.current) {
        trackWidth = trackRef.current.clientWidth || window.innerWidth;
      }
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastTime = performance.now();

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

      // Sort active vehicles from front-most (smallest x) to rear-most (largest x)
      activeVehicles.sort((a, b) => a.x - b.x);

      for (let orderIdx = 0; orderIdx < activeVehicles.length; orderIdx++) {
        const v = activeVehicles[orderIdx];
        const ahead = orderIdx > 0 ? activeVehicles[orderIdx - 1] : null;

        // Occasional stops while clearly inside the visible street strip
        if (v.stopTimer > 0) {
          v.stopTimer -= dt;
          if (v.stopTimer <= 0) {
            v.stopTimer = 0;
            v.cruiseSpeed = randRange(54, 88);
            v.nextStopIn = randRange(8.0, 17.5);
            v.desiredFollowGap = randRange(30, 130);
          }
        } else {
          v.nextStopIn -= dt;
          const visibleOnRoad = v.x > 85 && v.x < trackWidth - 175;
          if (v.nextStopIn <= 0 && visibleOnRoad) {
            v.stopTimer = randRange(2.0, 4.4);
          }
        }

        let targetSpeed = v.stopTimer > 0 ? 0 : v.cruiseSpeed;
        let braking = v.stopTimer > 0;

        // Collision-free following logic behind any vehicle ahead
        if (ahead) {
          const bumperDistance = v.x - (ahead.x + VEHICLE_WIDTH);
          const safeThreshold = MIN_BUMPER_GAP + v.desiredFollowGap * 0.35;
          const slowZone = safeThreshold + 85;

          if (bumperDistance < slowZone) {
            if (bumperDistance <= safeThreshold) {
              targetSpeed = Math.min(targetSpeed, Math.max(0, ahead.speed * 0.92));
              if (ahead.speed < 8 || bumperDistance <= MIN_BUMPER_GAP + 6) {
                targetSpeed = 0;
                braking = true;
              }
            } else {
              const ratio = (bumperDistance - safeThreshold) / (slowZone - safeThreshold);
              const blended = ahead.speed + (targetSpeed - ahead.speed) * ratio;
              if (blended < targetSpeed - 4) {
                braking = true;
              }
              targetSpeed = Math.min(targetSpeed, Math.max(0, blended));
            }
          }
        }

        // Smooth acceleration & braking
        if (v.speed > targetSpeed) {
          const decel = targetSpeed === 0 ? 96 : 68;
          v.speed = Math.max(targetSpeed, v.speed - decel * dt);
          if (v.speed - targetSpeed > 4 || v.speed < 2) {
            braking = true;
          }
        } else if (v.speed < targetSpeed) {
          const accel = 46;
          v.speed = Math.min(targetSpeed, v.speed + accel * dt);
        }

        v.x -= v.speed * dt;

        // Hard non-overlap guard
        if (ahead) {
          const minAllowedX = ahead.x + VEHICLE_WIDTH + MIN_BUMPER_GAP;
          if (v.x < minAllowedX) {
            v.x = minAllowedX;
            v.speed = Math.min(v.speed, ahead.speed);
            if (ahead.speed < 4) braking = true;
          }
        }

        // Deactivate once fully exited off the left edge
        if (v.x < -(VEHICLE_WIDTH + 34)) {
          v.active = false;
          v.speed = 0;
          braking = false;
          domEls[v.id].style.opacity = '0';
        } else {
          domEls[v.id].style.opacity = '1';
          domEls[v.id].style.transform = `translate3d(${v.x.toFixed(1)}px, 0, 0)`;
        }

        const brakeEl = brakeEls[v.id];
        if (brakeEl) {
          brakeEl.style.opacity = braking && v.active ? '1' : '0';
        }
      }

      // If all vehicles from the current wave have finished passing, queue the next randomized wave after a short natural pause
      if (vehicles.every((v) => !v.active)) {
        waveRestTimer = randRange(0.7, 2.2);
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
      {/* Subtle night-shift road surface & dashed lane line */}
      <div className="absolute inset-x-0 bottom-0 h-[14px] bg-slate-950/75 border-t border-slate-800/60" />
      <div
        className="absolute inset-x-0 bottom-[5px] h-[1px] opacity-35"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to right, rgba(148,163,184,0.65) 0 18px, transparent 18px 42px)',
        }}
      />

      {/* Vehicle 1: LF / Löschfahrzeug — Drehspiegel vorne & hinten + langsamer Doppelblitz-Frontblitzer */}
      <div
        ref={lfWrapRef}
        className="absolute left-0 bottom-[-3px] w-[88px] h-[49.5px] will-change-transform"
        style={{ transform: 'translate3d(120vw, 0, 0)' }}
      >
        {/* Subtle blue asphalt reflection under front & rear rotating beacons */}
        <span
          className="blaulicht-spill-drehspiegel absolute left-[22%] bottom-[4px] w-11 h-2.5 -translate-x-1/2 rounded-full"
          style={{
            background:
              'radial-gradient(ellipse, rgba(56,189,248,0.52) 0%, rgba(37,99,235,0) 75%)',
          }}
        />
        <span
          className="blaulicht-spill-drehspiegel absolute left-[88%] bottom-[4px] w-9 h-2 -translate-x-1/2 rounded-full"
          style={{
            animationDelay: '-0.27s',
            background:
              'radial-gradient(ellipse, rgba(56,189,248,0.45) 0%, rgba(37,99,235,0) 75%)',
          }}
        />
        {/* Soft warm headlight cone to the left */}
        <span
          className="absolute left-[-16px] bottom-[8px] w-7 h-3 rounded-full opacity-55"
          style={{
            background:
              'radial-gradient(ellipse at right, rgba(254,249,195,0.7) 0%, rgba(254,249,195,0) 78%)',
          }}
        />
        <img
          src={LF_VEHICLE_IMAGE}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)]"
        />

        {/* Drehspiegelteller hinten (Sockel + blaue Haube am Heckdach des Aufbaus) */}
        <span
          className="pointer-events-none absolute -translate-x-1/2"
          style={{ left: '91.6%', top: '18.5%' }}
        >
          <span className="block w-[4.5px] h-[4px] mx-auto rounded-t-[2px] bg-gradient-to-b from-sky-300 via-blue-500 to-blue-700 border border-blue-900/80 shadow-[0_0_3px_rgba(56,189,248,0.75)]" />
          <span className="block w-[6px] h-[1.5px] mx-auto bg-slate-800 rounded-[1px]" />
        </span>

        {/* Vorne: Klassische Drehspiegelrundumleuchte */}
        <BlaulichtBeacon
          leftPct="14.8%"
          topPct="25.5%"
          flashClass="blaulicht-drehspiegel-front"
          sizePx={23}
          corePx={5}
          rotating
        />
        {/* Hinten: Drehspiegelteller (leicht phasenversetzt für realistischen Umlauf) */}
        <BlaulichtBeacon
          leftPct="91.6%"
          topPct="21.5%"
          flashClass="blaulicht-drehspiegel-rear"
          sizePx={21}
          corePx={5}
          rotating
        />
        {/* Frontblitzer im Kühlergrill: sehr langsamer Doppelblitz */}
        <Frontblitzer
          leftPct="7.4%"
          topPct="57.5%"
          flashClass="frontblitzer-lf-slow"
        />

        {/* Red rear brake light (illuminates when braking / stopped) */}
        <span
          ref={lfBrakeRef}
          className="absolute right-[4.5%] top-[70%] w-2.5 h-2.5 rounded-full transition-opacity duration-150"
          style={{
            opacity: 0,
            background:
              'radial-gradient(circle, rgba(254,202,202,0.95) 0%, rgba(239,68,68,0.9) 45%, rgba(220,38,38,0) 78%)',
            boxShadow: '0 0 6px 1px rgba(239,68,68,0.85)',
          }}
        />
      </div>

      {/* Vehicle 2: ELW / MTW Sprinter — LED-Doppelblitz vorne/hinten + Frontblitzer */}
      <div
        ref={elwWrapRef}
        className="absolute left-0 bottom-[-3px] w-[88px] h-[49.5px] will-change-transform"
        style={{ transform: 'translate3d(145vw, 0, 0)' }}
      >
        {/* Subtle blue asphalt reflection */}
        <span
          className="blaulicht-spill absolute left-[52%] bottom-[4px] w-14 h-2.5 -translate-x-1/2 rounded-full"
          style={{
            background:
              'radial-gradient(ellipse, rgba(56,189,248,0.55) 0%, rgba(37,99,235,0) 75%)',
          }}
        />
        {/* Soft warm headlight cone */}
        <span
          className="absolute left-[-16px] bottom-[9px] w-7 h-3 rounded-full opacity-55"
          style={{
            background:
              'radial-gradient(ellipse at right, rgba(254,249,195,0.7) 0%, rgba(254,249,195,0) 78%)',
          }}
        />
        <img
          src={ELW_VEHICLE_IMAGE}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)]"
        />
        <BlaulichtBeacon leftPct="44%" topPct="20.5%" flashClass="blaulicht-flash" sizePx={22} />
        <BlaulichtBeacon leftPct="88.2%" topPct="20.8%" flashClass="blaulicht-flash-alt" sizePx={20} />
        <Frontblitzer leftPct="6.2%" topPct="66.5%" flashClass="frontblitzer-led" />
        <span
          ref={elwBrakeRef}
          className="absolute right-[4%] top-[66%] w-2.5 h-3 rounded-full transition-opacity duration-150"
          style={{
            opacity: 0,
            background:
              'radial-gradient(circle, rgba(254,202,202,0.95) 0%, rgba(239,68,68,0.9) 45%, rgba(220,38,38,0) 78%)',
            boxShadow: '0 0 6px 1px rgba(239,68,68,0.85)',
          }}
        />
      </div>

      {/* Vehicle 3: RTW Koffer-Sprinter — LED-Dachhaube vorne, Heckblaulicht & Frontblitzer */}
      <div
        ref={rtwWrapRef}
        className="absolute left-0 bottom-[-3px] w-[88px] h-[49.5px] will-change-transform"
        style={{ transform: 'translate3d(170vw, 0, 0)' }}
      >
        {/* Subtle blue asphalt reflection */}
        <span
          className="blaulicht-spill-rtw absolute left-[46%] bottom-[4px] w-14 h-2.5 -translate-x-1/2 rounded-full"
          style={{
            background:
              'radial-gradient(ellipse, rgba(56,189,248,0.55) 0%, rgba(37,99,235,0) 75%)',
          }}
        />
        {/* Soft warm headlight cone */}
        <span
          className="absolute left-[-15px] bottom-[9px] w-7 h-3 rounded-full opacity-55"
          style={{
            background:
              'radial-gradient(ellipse at right, rgba(254,249,195,0.7) 0%, rgba(254,249,195,0) 78%)',
          }}
        />
        <img
          src={RTW_VEHICLE_IMAGE}
          alt=""
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)]"
        />
        {/* Integrierte Dachhaube vorne */}
        <BlaulichtBeacon leftPct="34.5%" topPct="26.2%" flashClass="blaulicht-flash-rtw" sizePx={22} />
        {/* Heckblaulicht oben am Koffer */}
        <BlaulichtBeacon leftPct="93.4%" topPct="21.8%" flashClass="blaulicht-flash-rtw-alt" sizePx={20} />
        {/* Frontblitzer im Kühlergrill */}
        <Frontblitzer leftPct="7.8%" topPct="66.5%" flashClass="frontblitzer-led" />
        {/* Bremslicht hinten am Koffer */}
        <span
          ref={rtwBrakeRef}
          className="absolute right-[7.5%] top-[78%] w-2.5 h-3 rounded-full transition-opacity duration-150"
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
    <div className="no-print sticky top-0 z-50 w-full select-none">
      <div
        className="w-full h-9 overflow-hidden border-b border-amber-400/35 bg-gradient-to-r from-red-950 via-red-800 to-red-950 shadow-[0_2px_12px_rgba(127,29,29,0.45)] flex items-center"
        role="region"
        aria-label="Einsatz-Banner"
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

      {/* Silent driving emergency vehicles (LF, ELW, RTW) directly under the banner */}
      <EmergencyVehiclesRoadStrip />
    </div>
  );
};
