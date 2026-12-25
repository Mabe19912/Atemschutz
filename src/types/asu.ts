import type { UserOrg } from './sg1AndExams';

export type ScbaType = '300_6L' | '300_2x6L' | '300_6_8L' | '200_4L';

export type WorkloadLevel = 'light' | 'normal' | 'heavy' | 'extreme';

export type SquadRole =
  | 'angriffstrupp'
  | 'wassertrupp'
  | 'sicherungstrupp'
  | 'schlauchtrupp'
  | 'messtrupp';

export type SquadStatus =
  | 'ready'
  | 'inside'
  | 'at_target'
  | 'retreating'
  | 'mayday'
  | 'finished';

export type LogCategory = 'system' | 'pressure' | 'status' | 'radio' | 'mayday';

export type FirefighterStatus = 'ready' | 'training' | 'locked';

export interface Firefighter {
  id: string;
  ownerId: string;
  name: string;
  rank: string;
  station: string;
  org?: UserOrg;
  sachgebiet?: '' | 'sg1' | 'sg2' | 'sg3';
  g263ValidUntil: string;
  lastDrillDate: string;
  status: FirefighterStatus;
  defaultScbaType: ScbaType;
  rdPrimaryQualification?: string;
  rdQualifications?: string[];
  rdTrainingValidUntil?: string;
  lastRdTrainingDate?: string;
}

export interface SquadMember {
  id: string;
  name: string;
  roleLabel: string;
  startBar: number;
  lastBar: number;
  deviceNumber: string;
}

export interface Squad {
  id: string;
  ownerId: string;
  incidentId: string;
  callsign: string;
  role: SquadRole;
  task: string;
  radioChannel: string;
  scbaType: ScbaType;
  workload: WorkloadLevel;
  status: SquadStatus;
  memberCount: number;
  members: SquadMember[];
  startTimeMs: number;
  targetTimeMs: number;
  retreatTimeMs: number;
  endTimeMs: number;
  lastCheckTimeMs: number;
  lastKnownLocation: string;
}

export interface IncidentLog {
  id: string;
  ownerId: string;
  incidentId: string;
  timestampIso: string;
  elapsedLabel: string;
  category: LogCategory;
  squadCallsign: string;
  message: string;
}

export interface Incident {
  id: string;
  ownerId: string;
  incidentNumber: string;
  keyword: string;
  location: string;
  supervisor: string;
  radioChannel: string;
  status: 'active' | 'archived';
  startedAtIso: string;
  endedAtIso: string;
  maydayOccurred: boolean;
  notes: string;
}

export interface ArchivedIncidentRecord {
  incident: Incident;
  squads: Squad[];
  logs: IncidentLog[];
}

export interface OpenIncidentSession {
  incident: Incident;
  squads: Squad[];
  logs: IncidentLog[];
  updatedAtIso: string;
  updatedBy: string;
}

export interface SharedAsuState {
  version: number;
  updatedAt: string;
  updatedBy: string;
  openIncidents: OpenIncidentSession[];
  archive: ArchivedIncidentRecord[];
}
