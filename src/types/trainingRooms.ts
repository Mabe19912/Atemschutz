import type { UserOrg } from './sg1AndExams';

export type TrainingRoomId =
  | 'raum_1'
  | 'raum_2'
  | 'raum_3'
  | 'raum_sg1'
  | 'raum_sg2'
  | 'raum_sg3'
  | 'raum_fuehrung'
  | 'raum_direktion'
  | 'raum_quatschecke';

export type TrainingRoomCategory = 'ausbildung' | 'besprechung';

export interface TrainingRoomMeta {
  id: TrainingRoomId;
  category: TrainingRoomCategory;
  label: string;
  shortLabel: string;
  subtitle: string;
}

export const TRAINING_ROOMS: ReadonlyArray<TrainingRoomMeta> = [
  {
    id: 'raum_1',
    category: 'ausbildung',
    label: 'Ausbildungsraum 1',
    shortLabel: 'Raum 1',
    subtitle: 'Lehrsaal 1 · Grundausbildung & Theorie',
  },
  {
    id: 'raum_2',
    category: 'ausbildung',
    label: 'Ausbildungsraum 2',
    shortLabel: 'Raum 2',
    subtitle: 'Lehrsaal 2 · Fach- & Führungslehrgang',
  },
  {
    id: 'raum_3',
    category: 'ausbildung',
    label: 'Ausbildungsraum 3',
    shortLabel: 'Raum 3',
    subtitle: 'Lehrsaal 3 · Rettungsdienst & Praxis',
  },
  {
    id: 'raum_sg1',
    category: 'besprechung',
    label: 'Raum SG 1',
    shortLabel: 'SG 1',
    subtitle: 'Sachgebiet 1 · Feuerwehrschule & Vorbeugende Gefahrenabwehr',
  },
  {
    id: 'raum_sg2',
    category: 'besprechung',
    label: 'Raum SG 2',
    shortLabel: 'SG 2',
    subtitle: 'Sachgebiet 2 · Personal & Verwaltung',
  },
  {
    id: 'raum_sg3',
    category: 'besprechung',
    label: 'Raum SG 3',
    shortLabel: 'SG 3',
    subtitle: 'Sachgebiet 3 · Rettungsdienst & Einsatz',
  },
  {
    id: 'raum_fuehrung',
    category: 'besprechung',
    label: 'Führungsraum',
    shortLabel: 'Führung',
    subtitle: 'Führungskräfte · Wach- & Einsatzleitung',
  },
  {
    id: 'raum_direktion',
    category: 'besprechung',
    label: 'Direktionsraum',
    shortLabel: 'Direktion',
    subtitle: 'Direktion · Amtsleitung & Koordination',
  },
  {
    id: 'raum_quatschecke',
    category: 'besprechung',
    label: 'Quatschecke',
    shortLabel: 'Quatschecke',
    subtitle: 'Offener Aufenthalts- & Pausenraum für alle Kollegen',
  },
];

export const VALID_TRAINING_ROOM_IDS: ReadonlySet<string> = new Set(
  TRAINING_ROOMS.map((r) => r.id)
);

export function isTrainingRoomId(value: unknown): value is TrainingRoomId {
  return typeof value === 'string' && VALID_TRAINING_ROOM_IDS.has(value);
}

export function getTrainingRoomMeta(roomId: TrainingRoomId): TrainingRoomMeta {
  return TRAINING_ROOMS.find((r) => r.id === roomId) || TRAINING_ROOMS[0];
}

export interface TrainingRoomParticipant {
  peerId: string;
  userId: string;
  rpName: string;
  rank: string;
  role: string;
  org: UserOrg;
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
