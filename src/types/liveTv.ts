export interface LiveTvScheduleSlot {
  id: string;
  title: string;
  url: string;
  /** Uhrzeit im Format HH:MM (deutsche Zeit, Europe/Berlin) */
  startTime: string;
  /** Uhrzeit im Format HH:MM (darf über Mitternacht gehen, z. B. 22:00 bis 06:00) */
  endTime: string;
  /** Wochentage: 0 = So, 1 = Mo, 2 = Di, 3 = Mi, 4 = Do, 5 = Fr, 6 = Sa (leer = alle Tage) */
  daysOfWeek: number[];
  enabled: boolean;
}

export interface LiveTvConfig {
  enabled: boolean;
  stationBannerTitle: string;
  defaultTitle: string;
  defaultUrl: string;
  scheduleEnabled: boolean;
  schedule: LiveTvScheduleSlot[];
  updatedAt: string;
  updatedBy: string;
}

export interface LiveTvPreset {
  id: string;
  label: string;
  shortLabel: string;
  url: string;
}

export const LIVE_TV_CHANNEL_PRESETS: LiveTvPreset[] = [
  {
    id: 'ard',
    label: 'ARD · Das Erste HD',
    shortLabel: 'ARD',
    url: 'https://daserste-live.ard-mcdn.de/daserste/live/hls/de/master.m3u8',
  },
  {
    id: 'zdf',
    label: 'ZDF HD',
    shortLabel: 'ZDF',
    url: 'https://zdf-hls-15.akamaized.net/hls/live/2016498/de/high/master.m3u8',
  },
  {
    id: 'wdr',
    label: 'WDR Fernsehen HD (Köln)',
    shortLabel: 'WDR',
    url: 'https://wdrfs247.akamaized.net/hls/live/681509/wdr_msl4_fs247/master.m3u8',
  },
  {
    id: 'tagesschau24',
    label: 'tagesschau24 HD',
    shortLabel: 'TS24',
    url: 'https://tagesschau.akamaized.net/hls/live/2020115/tagesschau/tagesschau_1/master.m3u8',
  },
  {
    id: 'phoenix',
    label: 'Phoenix HD',
    shortLabel: 'Phoenix',
    url: 'https://zdf-hls-19.akamaized.net/hls/live/2016502/de/high/master.m3u8',
  },
  {
    id: 'zdfinfo',
    label: 'ZDFinfo HD',
    shortLabel: 'ZDFinfo',
    url: 'https://zdf-hls-17.akamaized.net/hls/live/2016500/de/high/master.m3u8',
  },
  {
    id: 'zdfneo',
    label: 'ZDFneo HD',
    shortLabel: 'ZDFneo',
    url: 'https://zdf-hls-16.akamaized.net/hls/live/2016499/de/high/master.m3u8',
  },
  {
    id: '3sat',
    label: '3sat HD',
    shortLabel: '3sat',
    url: 'https://zdf-hls-18.akamaized.net/hls/live/2016501/dach/high/master.m3u8',
  },
];

export const WEEKDAY_LABELS: Array<{ day: number; short: string }> = [
  { day: 1, short: 'Mo' },
  { day: 2, short: 'Di' },
  { day: 3, short: 'Mi' },
  { day: 4, short: 'Do' },
  { day: 5, short: 'Fr' },
  { day: 6, short: 'Sa' },
  { day: 0, short: 'So' },
];

export function parseTimeToMinutes(hhmm: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function getBerlinClockParts(date: Date = new Date()): {
  dayOfWeek: number;
  minutesSinceMidnight: number;
  timeStr: string;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Berlin',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const weekdayRaw = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
    const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value || '0') % 24;
    const minuteRaw = Number(parts.find((p) => p.type === 'minute')?.value || '0');
    const weekdayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const dayOfWeek = weekdayMap[weekdayRaw] ?? date.getDay();
    const hh = String(hourRaw).padStart(2, '0');
    const mm = String(minuteRaw).padStart(2, '0');
    return {
      dayOfWeek,
      minutesSinceMidnight: hourRaw * 60 + minuteRaw,
      timeStr: `${hh}:${mm}`,
    };
  } catch {
    const h = date.getHours();
    const m = date.getMinutes();
    return {
      dayOfWeek: date.getDay(),
      minutesSinceMidnight: h * 60 + m,
      timeStr: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    };
  }
}

export function isSlotActiveAt(
  slot: LiveTvScheduleSlot,
  dayOfWeek: number,
  minutesSinceMidnight: number
): boolean {
  if (!slot.enabled || !slot.url.trim()) return false;
  const start = parseTimeToMinutes(slot.startTime);
  const end = parseTimeToMinutes(slot.endTime);
  if (start === null || end === null || start === end) return false;

  const days = Array.isArray(slot.daysOfWeek) ? slot.daysOfWeek : [];
  const allDays = days.length === 0 || days.length >= 7;

  if (start < end) {
    // Gleicher Tag (z. B. 19:30 – 20:00)
    if (!allDays && !days.includes(dayOfWeek)) return false;
    return minutesSinceMidnight >= start && minutesSinceMidnight < end;
  }

  // Über Mitternacht (z. B. 22:00 – 06:00)
  if (minutesSinceMidnight >= start) {
    return allDays || days.includes(dayOfWeek);
  }
  if (minutesSinceMidnight < end) {
    const prevDay = (dayOfWeek + 6) % 7;
    return allDays || days.includes(prevDay);
  }
  return false;
}

export interface ResolvedLiveTvProgram {
  activeTitle: string;
  activeUrl: string;
  activeSlot: LiveTvScheduleSlot | null;
  isScheduled: boolean;
  nextSlot: LiveTvScheduleSlot | null;
  berlinTimeStr: string;
}

export function resolveActiveLiveTvProgram(
  config: LiveTvConfig,
  now: Date = new Date()
): ResolvedLiveTvProgram {
  const { dayOfWeek, minutesSinceMidnight, timeStr } = getBerlinClockParts(now);

  let activeSlot: LiveTvScheduleSlot | null = null;
  let nextSlot: LiveTvScheduleSlot | null = null;

  if (config.scheduleEnabled && Array.isArray(config.schedule)) {
    for (const slot of config.schedule) {
      if (isSlotActiveAt(slot, dayOfWeek, minutesSinceMidnight)) {
        activeSlot = slot;
        break;
      }
    }

    // Nächste heute noch anstehende Sendung ermitteln
    let bestDelta = Infinity;
    for (const slot of config.schedule) {
      if (!slot.enabled || !slot.url.trim()) continue;
      if (activeSlot && slot.id === activeSlot.id) continue;
      const start = parseTimeToMinutes(slot.startTime);
      if (start === null) continue;
      const days = Array.isArray(slot.daysOfWeek) ? slot.daysOfWeek : [];
      const allDays = days.length === 0 || days.length >= 7;
      for (let dayOffset = 0; dayOffset <= 7; dayOffset++) {
        const targetDay = (dayOfWeek + dayOffset) % 7;
        if (!allDays && !days.includes(targetDay)) continue;
        const delta = dayOffset * 1440 + (start - minutesSinceMidnight);
        if (delta > 0 && delta < bestDelta) {
          bestDelta = delta;
          nextSlot = slot;
        }
        if (delta > 0) break;
      }
    }
  }

  if (activeSlot) {
    return {
      activeTitle: activeSlot.title || 'Geplante Sendung',
      activeUrl: activeSlot.url,
      activeSlot,
      isScheduled: true,
      nextSlot,
      berlinTimeStr: timeStr,
    };
  }

  return {
    activeTitle: config.defaultTitle || 'Live-TV Stream',
    activeUrl: config.defaultUrl || '',
    activeSlot: null,
    isScheduled: false,
    nextSlot,
    berlinTimeStr: timeStr,
  };
}
