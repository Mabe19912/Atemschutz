export type NrwRpStreamPlatform =
  | 'twitch'
  | 'youtube'
  | 'kick'
  | 'tiktok'
  | 'trovo'
  | 'facebook'
  | 'hls'
  | 'video'
  | 'other';

export interface NrwRpLiveStream {
  id: string;
  key: string;
  platform: NrwRpStreamPlatform;
  channelKey: string;
  displayName: string;
  title: string;
  viewersCount: number;
  streamUrl: string;
  embedUrl?: string;
}

export interface LiveTvWatchChannel {
  id: string;
  label: string;
  url: string;
  platform: NrwRpStreamPlatform;
}

export interface LiveTvConfig {
  enabled: boolean;
  stationBannerTitle: string;
  rotationMinutes: number;
  fallbackTitle: string;
  fallbackUrl: string;
  customChannels: LiveTvWatchChannel[];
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

export function getNrwRpPlatformLabel(platform: NrwRpStreamPlatform): string {
  switch (platform) {
    case 'twitch':
      return 'Twitch';
    case 'youtube':
      return 'YouTube Live';
    case 'kick':
      return 'Kick';
    case 'tiktok':
      return 'TikTok Live';
    case 'trovo':
      return 'Trovo';
    case 'facebook':
      return 'Facebook';
    case 'hls':
      return 'Live-Stream (HLS)';
    case 'video':
      return 'Video';
    default:
      return 'Web-Stream';
  }
}

export const DEFAULT_NTV_FALLBACK_TITLE = 'n-tv Live';
export const DEFAULT_NTV_FALLBACK_URL =
  'https://dash4.antik.sk/live/test_ntv_tizen/playlist.m3u8';
export const DEFAULT_LIVE_TV_ROTATION_MINUTES = 45;
