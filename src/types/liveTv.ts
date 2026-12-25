export interface NrwRpLiveStream {
  id: string;
  platform: 'twitch';
  login: string;
  displayName: string;
  title: string;
  viewersCount: number;
  streamUrl: string;
}

export interface LiveTvConfig {
  enabled: boolean;
  stationBannerTitle: string;
  rotationMinutes: number;
  fallbackTitle: string;
  fallbackUrl: string;
  updatedAt: string;
  updatedBy: string;
}

export interface LiveTvAutoStatus {
  mode: 'nrw_rp' | 'ntv_fallback';
  rotationMinutes: number;
  activeStream: NrwRpLiveStream | null;
  startedAtMs: number;
  nextRotationAtMs: number;
  availableStreams: NrwRpLiveStream[];
  fallbackTitle: string;
  fallbackUrl: string;
  checkedAt: string;
}

export const DEFAULT_NTV_FALLBACK_TITLE = 'n-tv Live';
export const DEFAULT_NTV_FALLBACK_URL =
  'https://dash4.antik.sk/live/test_ntv_tizen/playlist.m3u8';
export const DEFAULT_LIVE_TV_ROTATION_MINUTES = 45;
