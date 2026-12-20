export type TrainingRoomId = 'raum_1' | 'raum_2' | 'raum_3';

export interface TrainingRoomMeta {
  id: TrainingRoomId;
  label: string;
  shortLabel: string;
  subtitle: string;
}

export const TRAINING_ROOMS: ReadonlyArray<TrainingRoomMeta> = [
  {
    id: 'raum_1',
    label: 'Ausbildungsraum 1',
    shortLabel: 'Raum 1',
    subtitle: 'Lehrsaal 1 · Grundausbildung & Theorie',
  },
  {
    id: 'raum_2',
    label: 'Ausbildungsraum 2',
    shortLabel: 'Raum 2',
    subtitle: 'Lehrsaal 2 · Fach- & Führungslehrgang',
  },
  {
    id: 'raum_3',
    label: 'Ausbildungsraum 3',
    shortLabel: 'Raum 3',
    subtitle: 'Lehrsaal 3 · Rettungsdienst & Praxis',
  },
];

export const VALID_TRAINING_ROOM_IDS: ReadonlySet<string> = new Set(
  TRAINING_ROOMS.map((r) => r.id)
);

export function isTrainingRoomId(value: unknown): value is TrainingRoomId {
  return typeof value === 'string' && VALID_TRAINING_ROOM_IDS.has(value);
}

export interface TrainingRoomParticipant {
  peerId: string;
  userId: string;
  rpName: string;
  rank: string;
  role: string;
  org: 'bf' | 'ukk';
  isPresenting: boolean;
  screenActive: boolean;
  micActive: boolean;
  handRaised: boolean;
  joinedAt: string;
}

export interface TrainingRoomChatMessage {
  id: string;
  senderPeerId: string;
  senderId: string;
  senderName: string;
  senderRank: string;
  text: string;
  createdAt: string;
}

export interface TrainingRoomSummary {
  roomId: TrainingRoomId;
  participantCount: number;
  isLive: boolean;
  presenterName: string | null;
  presenterRank: string | null;
  topic: string;
  screenActive: boolean;
  micActive: boolean;
  startedAt: string | null;
}

export interface TrainingRoomSnapshot {
  roomId: TrainingRoomId;
  topic: string;
  presenterPeerId: string | null;
  startedAt: string | null;
  participants: TrainingRoomParticipant[];
  messages: TrainingRoomChatMessage[];
}
