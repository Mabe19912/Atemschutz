export interface UserRow {
  id: string;
  uid: string | null;
  email: string;
  rpName: string;
  rpNameLower: string;
  rank: string;
  station: string;
  role: string;
  clockedIn: number;
  clockedInAt: string;
  passwordHash: string;
  createdAt: string;
  deletedAt: string;
}

export interface VehicleRow {
  id: string;
  callsign: string;
  vehicleType: string;
  station: string;
  crewSize: string;
  status: string;
  crewJson: string;
  createdAt: string;
}

export interface FirefighterRow {
  id: string;
  name: string;
  rank: string;
  station: string;
  g263ValidUntil: string;
  lastDrillDate: string;
  status: string;
  defaultScbaType: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyDutyStatRow {
  weekKey: string;
  userId: string;
  dutySeconds: number;
  dutySessions: number;
  scbaSeconds: number;
  scbaSessions: number;
  updatedAt: string;
}

export interface ChatMessageRow {
  id: string;
  senderId: string;
  senderName: string;
  senderRank: string;
  text: string;
  createdAt: string;
}

export interface WatchRosterSlotRow {
  slotId: string;
  userId: string;
  name: string;
  rank: string;
  note: string;
  updatedAt: string;
  updatedBy: string;
}

export interface DispatchAlarmRow {
  id: string;
  alarmNumber: string;
  keyword: string;
  location: string;
  details: string;
  radioChannel: string;
  priority: string;
  status: string;
  dispatchedById: string;
  dispatchedByName: string;
  dispatchedByRank: string;
  vehiclesJson: string;
  recipientsJson: string;
  acksJson: string;
  createdAt: string;
  closedAt: string;
}

export interface DefaultVehicleSeed {
  id: string;
  callsign: string;
  vehicleType: string;
  station: string;
  crewSize: string;
}

export interface AppStore {
  readonly backendName: 'postgres' | 'sqlite';
  init(defaultVehicles: DefaultVehicleSeed[]): Promise<void>;

  // Users
  getUserById(id: string): Promise<UserRow | null>;
  getUserByRpNameLower(rpNameLower: string): Promise<UserRow | null>;
  getUserByUid(uid: string): Promise<UserRow | null>;
  listAllUsersOrderedByCreated(): Promise<UserRow[]>;
  listActiveUsersOrderedByDuty(): Promise<UserRow[]>;
  listClockedInUsers(): Promise<UserRow[]>;
  countActiveUsers(): Promise<number>;
  countActiveAdmins(): Promise<number>;
  insertUser(row: Omit<UserRow, 'uid'> & { uid?: string | null }): Promise<void>;
  insertUserIgnoreConflict(row: Omit<UserRow, 'uid'> & { uid?: string | null }): Promise<boolean>;
  upsertFirebaseUser(row: UserRow & { uid: string }): Promise<UserRow>;
  updateUser(
    id: string,
    patch: Partial<
      Pick<
        UserRow,
        | 'rpName'
        | 'rpNameLower'
        | 'rank'
        | 'station'
        | 'role'
        | 'clockedIn'
        | 'clockedInAt'
        | 'passwordHash'
        | 'deletedAt'
      >
    >
  ): Promise<void>;
  deactivateUser(id: string, deletedAt: string): Promise<boolean>;
  restoreDeletedUser(id: string): Promise<boolean>;
  restoreAllDeletedUsers(): Promise<number>;
  permanentlyDeleteUser(id: string): Promise<boolean>;

  // AppMeta
  getMeta(key: string): Promise<string | null>;
  getAllMeta(): Promise<Map<string, string>>;
  setMeta(key: string, value: string): Promise<void>;
  setMetaIfMissing(key: string, value: string): Promise<string>;
  deleteMeta(key: string): Promise<void>;

  // RP State
  getRpState(userId: string): Promise<string | null>;
  upsertRpState(userId: string, stateJson: string, updatedAt: string): Promise<void>;

  // Weekly duty & SCBA
  listWeeklyDutyStats(weekKey: string): Promise<WeeklyDutyStatRow[]>;
  addDutyTime(
    weekKey: string,
    userId: string,
    addSeconds: number,
    addSessions: number,
    updatedAt: string
  ): Promise<void>;
  recordScbaSession(
    dedupKey: string,
    weekKey: string,
    userId: string,
    durationSeconds: number,
    recordedAt: string
  ): Promise<boolean>;
  pruneOldDutyWeeks(keepWeekKey: string): Promise<void>;

  // Vehicles
  listVehicles(): Promise<VehicleRow[]>;
  getVehicleById(id: string): Promise<VehicleRow | null>;
  getVehicleByCallsignLower(callsignLower: string): Promise<VehicleRow | null>;
  insertVehicle(row: VehicleRow): Promise<void>;
  updateVehicle(
    id: string,
    patch: Partial<Pick<VehicleRow, 'callsign' | 'vehicleType' | 'station' | 'crewSize' | 'status' | 'crewJson'>>
  ): Promise<void>;
  resetVehicleStatusIfInUse(id: string): Promise<boolean>;
  deleteVehicle(id: string): Promise<boolean>;

  // Firefighters
  listFirefighters(): Promise<FirefighterRow[]>;
  getFirefighterById(id: string): Promise<FirefighterRow | null>;
  upsertFirefighter(row: FirefighterRow): Promise<void>;
  updateFirefighter(
    id: string,
    patch: Partial<
      Pick<
        FirefighterRow,
        'name' | 'rank' | 'station' | 'g263ValidUntil' | 'lastDrillDate' | 'status' | 'defaultScbaType' | 'updatedAt'
      >
    >
  ): Promise<void>;
  deleteFirefighter(id: string): Promise<void>;
  deleteAllFirefighters(): Promise<void>;

  // Chat
  listRecentChatMessages(limit: number): Promise<ChatMessageRow[]>;
  insertChatMessage(record: ChatMessageRow, maxKeep: number): Promise<void>;
  clearChatMessages(): Promise<void>;

  // Watch Roster
  listWatchRosterSlots(): Promise<WatchRosterSlotRow[]>;
  upsertWatchRosterSlot(slot: WatchRosterSlotRow): Promise<void>;
  deleteWatchRosterSlot(slotId: string): Promise<void>;
  clearWatchRosterSlots(): Promise<void>;

  // Dispatch Alarms
  listRecentDispatchAlarms(limit: number): Promise<DispatchAlarmRow[]>;
  getDispatchAlarmById(id: string): Promise<DispatchAlarmRow | null>;
  insertDispatchAlarm(row: DispatchAlarmRow, maxKeep: number): Promise<DispatchAlarmRow>;
  updateDispatchAlarm(
    id: string,
    patch: Partial<Pick<DispatchAlarmRow, 'status' | 'closedAt' | 'acksJson'>>
  ): Promise<void>;
  deleteDispatchAlarm(id: string): Promise<boolean>;
}
