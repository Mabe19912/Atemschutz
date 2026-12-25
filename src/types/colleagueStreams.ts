export type ColleagueStreamPlatform = 'twitch' | 'youtube' | 'kick' | 'hls' | 'video' | 'other';

export interface ColleagueStreamEntry {
  id: string;
  userId: string;
  rpName: string;
  rank: string;
  org: 'bf' | 'ukk';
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
