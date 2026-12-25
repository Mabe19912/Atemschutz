import type { UserOrg } from './sg1AndExams';

export interface RafflePrize {
  id: string;
  rank: number;
  label: string;
  valueEur: number;
  description: string;
  imageUrl?: string;
  productUrl?: string;
  highlights?: string[];
}

export interface RaffleInviteRecord {
  inviterUserId: string;
  inviterName: string;
  invitedUserId: string;
  invitedName: string;
  invitedOrg: UserOrg;
  claimedAt: string;
}

export type RaffleClipKind = 'none' | 'upload' | 'link';
export type RaffleInviteVerifyStatus = 'pending' | 'approved' | 'rejected';

export interface RaffleEntry {
  userId: string;
  rpName: string;
  rank: string;
  org: UserOrg;
  answer: string;
  invitedColleagueName: string;
  invitedColleagueBadge: string;
  invitedColleagueProvided?: boolean;
  inviteVerifyStatus: RaffleInviteVerifyStatus;
  inviteVerifiedAt?: string;
  clipKind: RaffleClipKind;
  clipTitle: string;
  clipUrl: string;
  clipFilename?: string;
  clipMime?: string;
  clipSizeBytes?: number;
  clipVerifyStatus?: RaffleInviteVerifyStatus;
  clipVerifiedAt?: string;
  likedByUserIds: string[];
  enteredAt: string;
}

export interface RaffleWinner {
  prizeId: string;
  rank: number;
  prizeLabel: string;
  valueEur: number;
  userId: string;
  rpName: string;
  userRank: string;
  org: UserOrg;
  answer: string;
  clipTitle?: string;
  invitedCount?: number;
  drawnAt: string;
}

export type RaffleStatus = 'open' | 'closed' | 'drawn';

export interface RaffleState {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  questionPrompt: string;
  budgetEur: number;
  status: RaffleStatus;
  endsAtLabel: string;
  requireInvite: boolean;
  requireClip: boolean;
  viewerCanSeeClips?: boolean;
  prizes: RafflePrize[];
  entries: RaffleEntry[];
  invites: RaffleInviteRecord[];
  winners: RaffleWinner[];
  drawnAt?: string;
  drawnBy?: string;
  updatedAt: string;
}

export interface RaffleBudgetPreset {
  id: string;
  name: string;
  tagline: string;
  budgetEur: number;
  prizes: RafflePrize[];
}

export const LENAND_ELW1_IMAGE_URL = '/assets/aistudio/Screenshot_2026-12-25_114736_d8afd72b.png';
export const LENAND_ELW1_PRODUCT_URL = 'https://tebex.lenand.com/products/7499595/';

export const RAFFLE_BUDGET_PRESETS: RaffleBudgetPreset[] = [
  {
    id: 'nitro_and_elw1',
    name: '1. Platz: 3 Mon. Nitro · 2. Platz: FiveM ELW1 (Aktiv)',
    tagline: 'Neuen BF-/UKK-Kollegen werben (Name & Dienstnummer) + Clip-Link 2026 einsenden',
    budgetEur: 35,
    prizes: [
      {
        id: 'prize_1',
        rank: 1,
        label: '3 Monate Discord Nitro',
        valueEur: 25,
        description:
          'Hauptgewinn · 3 Monate Discord Nitro geschenkt von Werner Prinz (inkl. Boosts, HD-Streaming & Custom Emojis)',
        highlights: ['3 Monate Vollversion', 'Direktübergabe durch Werner Prinz'],
      },
      {
        id: 'prize_2',
        rank: 2,
        label: 'FiveM Fahrzeug: Benefactor Tourer ELW1 LBX3 L2H2 (ELS)',
        valueEur: 10,
        description:
          'Offizielles Lenand® FiveM Einsatzleitfahrzeug (ELW 1) – sofortige Übertragung über CFX Keymaster',
        imageUrl: LENAND_ELW1_IMAGE_URL,
        productUrl: LENAND_ELW1_PRODUCT_URL,
        highlights: [
          'FiveM ToS-konform · CFX Asset Escrow (Keymaster)',
          'ELS-Sondersignal inkl. rotem Einsatzleit-Blitzer',
          'Ausfahrbare Markise / Unterstand (Extra 10) & 4 Sitzplätze',
          'Freigeschaltete .ytd-Datei für eigene BF-/UKK-Skins',
        ],
      },
    ],
  },
  {
    id: 'split_15_5_5',
    name: '3 Gewinner · 15 € / 5 € / 5 €',
    tagline: 'Bester Mix aus starkem Hauptpreis und 3 glücklichen Kollegen',
    budgetEur: 25,
    prizes: [
      {
        id: 'prize_1',
        rank: 1,
        label: '15 € Wunschgutschein',
        valueEur: 15,
        description: 'Freie Wahl: Steam, Amazon, Paysafecard, Discord Nitro oder Lieferando',
      },
      {
        id: 'prize_2',
        rank: 2,
        label: '5 € Wunschgutschein',
        valueEur: 5,
        description: 'Steam-Guthaben, Amazon, Paysafecard oder Discord Nitro Basic',
      },
      {
        id: 'prize_3',
        rank: 3,
        label: '5 € Wunschgutschein',
        valueEur: 5,
        description: 'Steam-Guthaben, Amazon, Paysafecard oder Discord Nitro Basic',
      },
    ],
  },
  {
    id: 'split_15_10',
    name: '2 Gewinner · 15 € / 10 €',
    tagline: 'Zwei kräftige Gutscheine – ideal für BF & UKK',
    budgetEur: 25,
    prizes: [
      {
        id: 'prize_1',
        rank: 1,
        label: '15 € Wunschgutschein',
        valueEur: 15,
        description: 'Freie Wahl: Steam, Amazon, Paysafecard, Discord Nitro oder Lieferando',
      },
      {
        id: 'prize_2',
        rank: 2,
        label: '10 € Wunschgutschein',
        valueEur: 10,
        description: 'Freie Wahl: Steam, Amazon, Paysafecard, Discord Nitro oder Lieferando',
      },
    ],
  },
  {
    id: 'five_times_5',
    name: '5 Gewinner · je 5 €',
    tagline: 'Die meisten Gewinner – fast jeder hat eine hohe Chance',
    budgetEur: 25,
    prizes: [
      {
        id: 'prize_1',
        rank: 1,
        label: '5 € Wunschgutschein',
        valueEur: 5,
        description: 'Steam, Amazon, Paysafecard oder Discord Nitro Basic',
      },
      {
        id: 'prize_2',
        rank: 2,
        label: '5 € Wunschgutschein',
        valueEur: 5,
        description: 'Steam, Amazon, Paysafecard oder Discord Nitro Basic',
      },
      {
        id: 'prize_3',
        rank: 3,
        label: '5 € Wunschgutschein',
        valueEur: 5,
        description: 'Steam, Amazon, Paysafecard oder Discord Nitro Basic',
      },
      {
        id: 'prize_4',
        rank: 4,
        label: '5 € Wunschgutschein',
        valueEur: 5,
        description: 'Steam, Amazon, Paysafecard oder Discord Nitro Basic',
      },
      {
        id: 'prize_5',
        rank: 5,
        label: '5 € Wunschgutschein',
        valueEur: 5,
        description: 'Steam, Amazon, Paysafecard oder Discord Nitro Basic',
      },
    ],
  },
];
