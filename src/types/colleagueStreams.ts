import type { UserOrg } from './sg1AndExams';

export type ColleagueStreamPlatform =
  | 'twitch'
  | 'youtube'
  | 'kick'
  | 'tiktok'
  | 'trovo'
  | 'facebook'
  | 'hls'
  | 'video'
  | 'other';

export interface ColleagueStreamEntry {
  id: string;
  userId: string;
  rpName: string;
  rank: string;
  org: UserOrg;
  title: string;
  streamUrl: string;
  platform: ColleagueStreamPlatform;
  channelLabel: string;
  updatedAt: string;
}

export function getColleagueStreamPlatformLabel(platform: ColleagueStreamPlatform): string {
  switch (platform) {
    case 'twitch':
      return 'Twitch';
    case 'youtube':
      return 'YouTube';
    case 'kick':
      return 'Kick';
    case 'tiktok':
      return 'TikTok';
    case 'trovo':
      return 'Trovo';
    case 'facebook':
      return 'Facebook';
    case 'hls':
      return 'Live-Stream (HLS)';
    case 'video':
      return 'Video-Stream';
    default:
      return 'Web-Stream';
  }
}

export function detectColleagueStreamMeta(rawUrl: string): {
  platform: ColleagueStreamPlatform;
  channelLabel: string;
} {
  try {
    const parsed = new URL(rawUrl.trim());
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;
    const lowerPath = pathname.toLowerCase();

    if (host === 'twitch.tv' || host === 'www.twitch.tv' || host === 'm.twitch.tv') {
      const seg = pathname.replace(/^\/+/, '').split('/')[0] || '';
      return {
        platform: 'twitch',
        channelLabel: seg ? `twitch.tv/${seg}` : 'Twitch',
      };
    }

    if (
      host === 'youtu.be' ||
      host === 'youtube.com' ||
      host === 'www.youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'youtube-nocookie.com' ||
      host === 'www.youtube-nocookie.com'
    ) {
      const handleMatch = pathname.match(/^\/(@[a-zA-Z0-9._-]+)/);
      return {
        platform: 'youtube',
        channelLabel: handleMatch ? `YouTube ${handleMatch[1]}` : 'YouTube Live',
      };
    }

    if (host === 'kick.com' || host === 'www.kick.com' || host === 'player.kick.com') {
      const seg = pathname.replace(/^\/+/, '').split('/')[0] || '';
      return {
        platform: 'kick',
        channelLabel: seg ? `kick.com/${seg}` : 'Kick',
      };
    }

    if (
      host === 'tiktok.com' ||
      host === 'www.tiktok.com' ||
      host === 'm.tiktok.com' ||
      host === 'vm.tiktok.com' ||
      host === 'vt.tiktok.com'
    ) {
      const handleMatch = pathname.match(/^\/(@[a-zA-Z0-9._-]+)/);
      return {
        platform: 'tiktok',
        channelLabel: handleMatch ? `TikTok ${handleMatch[1]}` : 'TikTok Live',
      };
    }

    if (host === 'trovo.live' || host === 'www.trovo.live' || host === 'player.trovo.live') {
      const seg = pathname.replace(/^\/+/, '').split('/').filter((s) => s !== 's')[0] || '';
      return {
        platform: 'trovo',
        channelLabel: seg ? `trovo.live/${seg}` : 'Trovo',
      };
    }

    if (
      host === 'facebook.com' ||
      host === 'www.facebook.com' ||
      host === 'm.facebook.com' ||
      host === 'fb.gg' ||
      host === 'fb.watch'
    ) {
      return { platform: 'facebook', channelLabel: 'Facebook Live' };
    }

    if (lowerPath.includes('.m3u8') || parsed.search.toLowerCase().includes('.m3u8')) {
      return { platform: 'hls', channelLabel: host };
    }

    if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(lowerPath)) {
      return { platform: 'video', channelLabel: host };
    }

    return { platform: 'other', channelLabel: host };
  } catch {
    return { platform: 'other', channelLabel: 'Stream' };
  }
}
