import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AppStore,
  ChatMessageRow,
  DefaultVehicleSeed,
  DispatchAlarmRow,
  FirefighterRow,
  UserRow,
  VehicleRow,
  WatchRosterSlotRow,
  WeeklyDutyStatRow,
} from './types.ts';

function toUserRow(r: Record<string, unknown>): UserRow {
  return {
    id: String(r.id || ''),
    uid: r.uid ? String(r.uid) : null,
    email: String(r.email || ''),
    rpName: String(r.rp_name || ''),
    rpNameLower: String(r.rp_name_lower || ''),
    rank: String(r.rank || ''),
    station: String(r.station || ''),
    role: String(r.role || 'user'),
    clockedIn: Number(r.clocked_in || 0),
    clockedInAt: String(r.clocked_in_at || ''),
    passwordHash: String(r.password_hash || ''),
    createdAt: String(r.created_at || ''),
    deletedAt: String(r.deleted_at || ''),
  };
}

function toVehicleRow(r: Record<string, unknown>): VehicleRow {
  return {
    id: String(r.id || ''),
    callsign: String(r.callsign || ''),
    vehicleType: String(r.vehicle_type || ''),
    station: String(r.station || 'Feuerwache 2'),
    crewSize: String(r.crew_size || '1/5'),
    status: String(r.status || 'einsatzbereit'),
    crewJson: String(r.crew_json || '[]'),
    createdAt: String(r.created_at || ''),
  };
}

function toFirefighterRow(r: Record<string, unknown>): FirefighterRow {
  return {
    id: String(r.id || ''),
    name: String(r.name || ''),
    rank: String(r.rank || 'Feuerwehrmann'),
    station: String(r.station || 'Feuerwache 2'),
    g263ValidUntil: String(r.g263_valid_until || '2027-12-31'),
    lastDrillDate: String(r.last_drill_date || '2026-10-01'),
    status: String(r.status || 'ready'),
    defaultScbaType: String(r.default_scba_type || '300_6L'),
    createdAt: String(r.created_at || ''),
    updatedAt: String(r.updated_at || ''),
  };
}

function toWeeklyDutyRow(r: Record<string, unknown>): WeeklyDutyStatRow {
  return {
    weekKey: String(r.week_key || ''),
    userId: String(r.user_id || ''),
    dutySeconds: Number(r.duty_seconds || 0),
    dutySessions: Number(r.duty_sessions || 0),
    scbaSeconds: Number(r.scba_seconds || 0),
    scbaSessions: Number(r.scba_sessions || 0),
    updatedAt: String(r.updated_at || ''),
  };
}

function toChatRow(r: Record<string, unknown>): ChatMessageRow {
  return {
    id: String(r.id || ''),
    senderId: String(r.sender_id || ''),
    senderName: String(r.sender_name || ''),
    senderRank: String(r.sender_rank || ''),
    text: String(r.text || ''),
    createdAt: String(r.created_at || ''),
  };
}

function toWatchSlotRow(r: Record<string, unknown>): WatchRosterSlotRow {
  return {
    slotId: String(r.slot_id || ''),
    userId: String(r.user_id || ''),
    name: String(r.name || ''),
    rank: String(r.rank || ''),
    note: String(r.note || ''),
    updatedAt: String(r.updated_at || ''),
    updatedBy: String(r.updated_by || ''),
  };
}

function toDispatchAlarmRow(r: Record<string, unknown>): DispatchAlarmRow {
  return {
    id: String(r.id || ''),
    alarmNumber: String(r.alarm_number || ''),
    keyword: String(r.keyword || ''),
    location: String(r.location || ''),
    details: String(r.details || ''),
    radioChannel: String(r.radio_channel || 'TMO Köln 1 / DMO 310'),
    priority: String(r.priority || 'sosi'),
    status: String(r.status || 'active'),
    dispatchedById: String(r.dispatched_by_id || ''),
    dispatchedByName: String(r.dispatched_by_name || ''),
    dispatchedByRank: String(r.dispatched_by_rank || ''),
    vehiclesJson: String(r.vehicles_json || '[]'),
    recipientsJson: String(r.recipients_json || '[]'),
    acksJson: String(r.acks_json || '[]'),
    createdAt: String(r.created_at || ''),
    closedAt: String(r.closed_at || ''),
  };
}

export class SqliteStore implements AppStore {
  readonly backendName = 'sqlite' as const;
  private sqlite: DatabaseSync | null = null;

  private getDb(): DatabaseSync {
    if (!this.sqlite) {
      const dataDir = path.resolve(process.cwd(), 'data');
      fs.mkdirSync(dataDir, { recursive: true });
      const dbPath = path.join(dataDir, 'asu_auth.db');
      this.sqlite = new DatabaseSync(dbPath);
      this.sqlite.exec('PRAGMA journal_mode = WAL;');
    }
    return this.sqlite;
  }

  async init(defaultVehicles: DefaultVehicleSeed[]): Promise<void> {
    const db = this.getDb();
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        uid TEXT UNIQUE,
        email TEXT NOT NULL DEFAULT '',
        rp_name TEXT NOT NULL,
        rp_name_lower TEXT NOT NULL UNIQUE,
        rank TEXT NOT NULL DEFAULT '',
        station TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'user',
        clocked_in INTEGER NOT NULL DEFAULT 0,
        clocked_in_at TEXT NOT NULL DEFAULT '',
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        deleted_at TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS rp_states (
        user_id TEXT PRIMARY KEY,
        state_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        sender_id TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        sender_rank TEXT NOT NULL DEFAULT '',
        text TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS vehicles (
        id TEXT PRIMARY KEY,
        callsign TEXT NOT NULL UNIQUE,
        vehicle_type TEXT NOT NULL DEFAULT '',
        station TEXT NOT NULL DEFAULT 'Feuerwache 2',
        crew_size TEXT NOT NULL DEFAULT '1/5',
        status TEXT NOT NULL DEFAULT 'einsatzbereit',
        crew_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS firefighters (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        rank TEXT NOT NULL DEFAULT 'Feuerwehrmann',
        station TEXT NOT NULL DEFAULT 'Feuerwache 2',
        g263_valid_until TEXT NOT NULL DEFAULT '2027-12-31',
        last_drill_date TEXT NOT NULL DEFAULT '2026-10-01',
        status TEXT NOT NULL DEFAULT 'ready',
        default_scba_type TEXT NOT NULL DEFAULT '300_6L',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS weekly_duty_stats (
        week_key TEXT NOT NULL,
        user_id TEXT NOT NULL,
        duty_seconds INTEGER NOT NULL DEFAULT 0,
        duty_sessions INTEGER NOT NULL DEFAULT 0,
        scba_seconds INTEGER NOT NULL DEFAULT 0,
        scba_sessions INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (week_key, user_id)
      );
      CREATE TABLE IF NOT EXISTS scba_recorded_sessions (
        dedup_key TEXT PRIMARY KEY,
        week_key TEXT NOT NULL,
        user_id TEXT NOT NULL,
        duration_seconds INTEGER NOT NULL,
        recorded_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS dispatch_alarms (
        id TEXT PRIMARY KEY,
        alarm_number TEXT NOT NULL,
        keyword TEXT NOT NULL,
        location TEXT NOT NULL,
        details TEXT NOT NULL DEFAULT '',
        radio_channel TEXT NOT NULL DEFAULT 'TMO Köln 1 / DMO 310',
        priority TEXT NOT NULL DEFAULT 'sosi',
        status TEXT NOT NULL DEFAULT 'active',
        dispatched_by_id TEXT NOT NULL,
        dispatched_by_name TEXT NOT NULL,
        dispatched_by_rank TEXT NOT NULL DEFAULT '',
        vehicles_json TEXT NOT NULL DEFAULT '[]',
        recipients_json TEXT NOT NULL DEFAULT '[]',
        acks_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        closed_at TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE IF NOT EXISTS watch_roster_slots (
        slot_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL DEFAULT '',
        rank TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        updated_by TEXT NOT NULL DEFAULT ''
      );
    `);

    // Ensure newer optional columns exist on pre-existing SQLite files
    const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
    const colNames = new Set(userCols.map((c) => c.name));
    if (!colNames.has('uid')) {
      try {
        db.exec('ALTER TABLE users ADD COLUMN uid TEXT');
      } catch {
        // ignore if already exists
      }
    }
    if (!colNames.has('email')) {
      try {
        db.exec("ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''");
      } catch {
        // ignore if already exists
      }
    }

    db.prepare(
      "UPDATE users SET role = 'owner', deleted_at = '' WHERE LOWER(rp_name) LIKE '%werner%prinz%'"
    ).run();

    const cleanupRow = db
      .prepare("SELECT value FROM app_meta WHERE key = 'cleanup_schuhmann_v1'")
      .get() as { value: string } | undefined;
    if (!cleanupRow) {
      db.prepare("DELETE FROM users WHERE LOWER(rp_name) LIKE '%schuhman%'").run();
      db.prepare("DELETE FROM firefighters WHERE LOWER(name) LIKE '%schuhman%'").run();
      db.prepare(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('cleanup_schuhmann_v1', '1')"
      ).run();
    }

    const miguaelPromoRow = db
      .prepare("SELECT value FROM app_meta WHERE key = 'promote_miguael_superadmin_v1'")
      .get() as { value: string } | undefined;
    if (!miguaelPromoRow) {
      db.prepare(
        `UPDATE users SET role = 'superadmin', deleted_at = ''
         WHERE LOWER(rp_name) LIKE '%miguael%'
            OR LOWER(rp_name) LIKE '%migueal%'
            OR (LOWER(rp_name) LIKE '%miguel%' AND LOWER(rp_name) LIKE '%ritter%')`
      ).run();
      db.prepare(
        "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('promote_miguael_superadmin_v1', '1')"
      ).run();
    }

    const adminCount = (
      db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM users WHERE role IN ('owner', 'superadmin', 'admin') AND deleted_at = ''"
        )
        .get() as {
        cnt: number;
      }
    ).cnt;
    if (adminCount === 0) {
      const earliest = db
        .prepare("SELECT id FROM users WHERE deleted_at = '' ORDER BY created_at ASC LIMIT 1")
        .get() as { id: string } | undefined;
      if (earliest?.id) {
        db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(earliest.id);
      }
    }

    const vehCount = (db.prepare('SELECT COUNT(*) AS cnt FROM vehicles').get() as { cnt: number }).cnt;
    if (vehCount === 0) {
      const seedCreatedAt = new Date().toISOString();
      const stmt = db.prepare(
        `INSERT OR IGNORE INTO vehicles (id, callsign, vehicle_type, station, crew_size, status, crew_json, created_at)
         VALUES (?, ?, ?, ?, ?, 'einsatzbereit', '[]', ?)`
      );
      for (const v of defaultVehicles) {
        stmt.run(v.id, v.callsign, v.vehicleType, v.station, v.crewSize, seedCreatedAt);
      }
    }
  }

  async getUserById(id: string): Promise<UserRow | null> {
    const r = this.getDb().prepare('SELECT * FROM users WHERE id = ? LIMIT 1').get(id) as
      | Record<string, unknown>
      | undefined;
    return r ? toUserRow(r) : null;
  }

  async getUserByRpNameLower(rpNameLower: string): Promise<UserRow | null> {
    const r = this.getDb()
      .prepare('SELECT * FROM users WHERE rp_name_lower = ? LIMIT 1')
      .get(rpNameLower) as Record<string, unknown> | undefined;
    return r ? toUserRow(r) : null;
  }

  async getUserByUid(uid: string): Promise<UserRow | null> {
    const r = this.getDb().prepare('SELECT * FROM users WHERE uid = ? LIMIT 1').get(uid) as
      | Record<string, unknown>
      | undefined;
    return r ? toUserRow(r) : null;
  }

  async listAllUsersOrderedByCreated(): Promise<UserRow[]> {
    const rows = this.getDb().prepare('SELECT * FROM users ORDER BY created_at ASC').all() as Array<
      Record<string, unknown>
    >;
    return rows.map(toUserRow);
  }

  async listActiveUsersOrderedByDuty(): Promise<UserRow[]> {
    const rows = this.getDb()
      .prepare("SELECT * FROM users WHERE deleted_at = '' ORDER BY clocked_in DESC, rp_name ASC")
      .all() as Array<Record<string, unknown>>;
    return rows.map(toUserRow);
  }

  async listClockedInUsers(): Promise<UserRow[]> {
    const rows = this.getDb()
      .prepare("SELECT * FROM users WHERE clocked_in = 1 AND deleted_at = '' ORDER BY clocked_in_at DESC")
      .all() as Array<Record<string, unknown>>;
    return rows.map(toUserRow);
  }

  async countActiveUsers(): Promise<number> {
    const row = this.getDb()
      .prepare("SELECT COUNT(*) AS cnt FROM users WHERE deleted_at = ''")
      .get() as { cnt: number };
    return Number(row?.cnt || 0);
  }

  async countActiveAdmins(): Promise<number> {
    const row = this.getDb()
      .prepare(
        "SELECT COUNT(*) AS cnt FROM users WHERE role IN ('owner', 'superadmin', 'admin') AND deleted_at = ''"
      )
      .get() as { cnt: number };
    return Number(row?.cnt || 0);
  }

  async insertUser(row: Omit<UserRow, 'uid'> & { uid?: string | null }): Promise<void> {
    this.getDb()
      .prepare(
        `INSERT INTO users (id, uid, email, rp_name, rp_name_lower, rank, station, role, clocked_in, clocked_in_at, password_hash, created_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(row.id),
        row.uid ?? null,
        row.email ?? '',
        String(row.rpName),
        String(row.rpNameLower),
        row.rank ?? '',
        row.station ?? '',
        row.role ?? 'user',
        Number(row.clockedIn ?? 0),
        row.clockedInAt ?? '',
        row.passwordHash ?? '',
        String(row.createdAt ?? new Date().toISOString()),
        row.deletedAt ?? ''
      );
  }

  async insertUserIgnoreConflict(
    row: Omit<UserRow, 'uid'> & { uid?: string | null }
  ): Promise<boolean> {
    const res = this.getDb()
      .prepare(
        `INSERT OR IGNORE INTO users (id, uid, email, rp_name, rp_name_lower, rank, station, role, clocked_in, clocked_in_at, password_hash, created_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(row.id),
        row.uid ?? null,
        row.email ?? '',
        String(row.rpName),
        String(row.rpNameLower),
        row.rank ?? '',
        row.station ?? '',
        row.role ?? 'user',
        Number(row.clockedIn ?? 0),
        row.clockedInAt ?? '',
        row.passwordHash ?? '',
        String(row.createdAt ?? new Date().toISOString()),
        row.deletedAt ?? ''
      );
    return Number(res.changes || 0) > 0;
  }

  async upsertFirebaseUser(row: UserRow & { uid: string }): Promise<UserRow> {
    const existing = await this.getUserByUid(row.uid);
    if (existing) {
      this.getDb().prepare('UPDATE users SET email = ? WHERE uid = ?').run(row.email ?? '', row.uid);
      return (await this.getUserByUid(row.uid))!;
    }
    await this.insertUser(row);
    return (await this.getUserByUid(row.uid)) || row;
  }

  async updateUser(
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
  ): Promise<void> {
    const map: Array<[string, unknown]> = [];
    if (patch.rpName !== undefined) map.push(['rp_name', patch.rpName]);
    if (patch.rpNameLower !== undefined) map.push(['rp_name_lower', patch.rpNameLower]);
    if (patch.rank !== undefined) map.push(['rank', patch.rank]);
    if (patch.station !== undefined) map.push(['station', patch.station]);
    if (patch.role !== undefined) map.push(['role', patch.role]);
    if (patch.clockedIn !== undefined) map.push(['clocked_in', patch.clockedIn]);
    if (patch.clockedInAt !== undefined) map.push(['clocked_in_at', patch.clockedInAt]);
    if (patch.passwordHash !== undefined) map.push(['password_hash', patch.passwordHash]);
    if (patch.deletedAt !== undefined) map.push(['deleted_at', patch.deletedAt]);
    if (map.length === 0) return;
    const setSql = map.map(([col]) => `${col} = ?`).join(', ');
    this.getDb()
      .prepare(`UPDATE users SET ${setSql} WHERE id = ?`)
      .run(...(map.map(([, v]) => v) as Array<string | number | null>), id);
  }

  async deactivateUser(id: string, deletedAt: string): Promise<boolean> {
    const res = this.getDb()
      .prepare("UPDATE users SET deleted_at = ?, clocked_in = 0, clocked_in_at = '' WHERE id = ? AND deleted_at = ''")
      .run(deletedAt, id);
    return Number(res.changes || 0) > 0;
  }

  async restoreDeletedUser(id: string): Promise<boolean> {
    const res = this.getDb()
      .prepare("UPDATE users SET deleted_at = '' WHERE id = ? AND deleted_at != ''")
      .run(id);
    return Number(res.changes || 0) > 0;
  }

  async restoreAllDeletedUsers(): Promise<number> {
    const res = this.getDb().prepare("UPDATE users SET deleted_at = '' WHERE deleted_at != ''").run();
    return Number(res.changes || 0);
  }

  async permanentlyDeleteUser(id: string): Promise<boolean> {
    const db = this.getDb();
    const res = db
      .prepare("DELETE FROM users WHERE id = ? AND deleted_at != ''")
      .run(id);
    if (Number(res.changes || 0) === 0) return false;
    db.prepare('DELETE FROM rp_states WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM weekly_duty_stats WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM scba_recorded_sessions WHERE user_id = ?').run(id);
    return true;
  }

  async getMeta(key: string): Promise<string | null> {
    const row = this.getDb().prepare('SELECT value FROM app_meta WHERE key = ? LIMIT 1').get(key) as
      | { value: string }
      | undefined;
    return row?.value ?? null;
  }

  async getAllMeta(): Promise<Map<string, string>> {
    const rows = this.getDb().prepare('SELECT key, value FROM app_meta').all() as Array<{
      key: string;
      value: string;
    }>;
    return new Map(rows.map((r) => [r.key, r.value]));
  }

  async setMeta(key: string, value: string): Promise<void> {
    this.getDb()
      .prepare(
        'INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
      )
      .run(key, value);
  }

  async setMetaIfMissing(key: string, value: string): Promise<string> {
    this.getDb().prepare('INSERT OR IGNORE INTO app_meta (key, value) VALUES (?, ?)').run(key, value);
    return (await this.getMeta(key)) ?? value;
  }

  async deleteMeta(key: string): Promise<void> {
    this.getDb().prepare('DELETE FROM app_meta WHERE key = ?').run(key);
  }

  async getRpState(userId: string): Promise<string | null> {
    const row = this.getDb()
      .prepare('SELECT state_json FROM rp_states WHERE user_id = ? LIMIT 1')
      .get(userId) as { state_json: string } | undefined;
    return row?.state_json ?? null;
  }

  async upsertRpState(userId: string, stateJson: string, updatedAt: string): Promise<void> {
    this.getDb()
      .prepare(
        `INSERT INTO rp_states (user_id, state_json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`
      )
      .run(userId, stateJson, updatedAt);
  }

  async listWeeklyDutyStats(weekKey: string): Promise<WeeklyDutyStatRow[]> {
    const rows = this.getDb()
      .prepare('SELECT * FROM weekly_duty_stats WHERE week_key = ?')
      .all(weekKey) as Array<Record<string, unknown>>;
    return rows.map(toWeeklyDutyRow);
  }

  async addDutyTime(
    weekKey: string,
    userId: string,
    addSeconds: number,
    addSessions: number,
    updatedAt: string
  ): Promise<void> {
    this.getDb()
      .prepare(
        `INSERT INTO weekly_duty_stats (week_key, user_id, duty_seconds, duty_sessions, scba_seconds, scba_sessions, updated_at)
         VALUES (?, ?, ?, ?, 0, 0, ?)
         ON CONFLICT(week_key, user_id) DO UPDATE SET
           duty_seconds = duty_seconds + excluded.duty_seconds,
           duty_sessions = duty_sessions + excluded.duty_sessions,
           updated_at = excluded.updated_at`
      )
      .run(weekKey, userId, addSeconds, addSessions, updatedAt);
  }

  async recordScbaSession(
    dedupKey: string,
    weekKey: string,
    userId: string,
    durationSeconds: number,
    recordedAt: string
  ): Promise<boolean> {
    const res = this.getDb()
      .prepare(
        `INSERT OR IGNORE INTO scba_recorded_sessions (dedup_key, week_key, user_id, duration_seconds, recorded_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(dedupKey, weekKey, userId, durationSeconds, recordedAt);
    if (Number(res.changes || 0) === 0) return false;

    this.getDb()
      .prepare(
        `INSERT INTO weekly_duty_stats (week_key, user_id, duty_seconds, duty_sessions, scba_seconds, scba_sessions, updated_at)
         VALUES (?, ?, 0, 0, ?, 1, ?)
         ON CONFLICT(week_key, user_id) DO UPDATE SET
           scba_seconds = scba_seconds + excluded.scba_seconds,
           scba_sessions = scba_sessions + 1,
           updated_at = excluded.updated_at`
      )
      .run(weekKey, userId, durationSeconds, recordedAt);
    return true;
  }

  async pruneOldDutyWeeks(keepWeekKey: string): Promise<void> {
    this.getDb().prepare('DELETE FROM weekly_duty_stats WHERE week_key != ?').run(keepWeekKey);
    this.getDb().prepare('DELETE FROM scba_recorded_sessions WHERE week_key != ?').run(keepWeekKey);
  }

  async listVehicles(): Promise<VehicleRow[]> {
    const rows = this.getDb()
      .prepare('SELECT * FROM vehicles ORDER BY created_at ASC, callsign ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map(toVehicleRow);
  }

  async getVehicleById(id: string): Promise<VehicleRow | null> {
    const r = this.getDb().prepare('SELECT * FROM vehicles WHERE id = ? LIMIT 1').get(id) as
      | Record<string, unknown>
      | undefined;
    return r ? toVehicleRow(r) : null;
  }

  async getVehicleByCallsignLower(callsignLower: string): Promise<VehicleRow | null> {
    const r = this.getDb()
      .prepare('SELECT * FROM vehicles WHERE LOWER(callsign) = ? LIMIT 1')
      .get(callsignLower) as Record<string, unknown> | undefined;
    return r ? toVehicleRow(r) : null;
  }

  async insertVehicle(row: VehicleRow): Promise<void> {
    this.getDb()
      .prepare(
        `INSERT INTO vehicles (id, callsign, vehicle_type, station, crew_size, status, crew_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        row.id,
        row.callsign,
        row.vehicleType,
        row.station,
        row.crewSize,
        row.status,
        row.crewJson,
        row.createdAt
      );
  }

  async updateVehicle(
    id: string,
    patch: Partial<Pick<VehicleRow, 'callsign' | 'vehicleType' | 'station' | 'crewSize' | 'status' | 'crewJson'>>
  ): Promise<void> {
    const map: Array<[string, string]> = [];
    if (patch.callsign !== undefined) map.push(['callsign', patch.callsign]);
    if (patch.vehicleType !== undefined) map.push(['vehicle_type', patch.vehicleType]);
    if (patch.station !== undefined) map.push(['station', patch.station]);
    if (patch.crewSize !== undefined) map.push(['crew_size', patch.crewSize]);
    if (patch.status !== undefined) map.push(['status', patch.status]);
    if (patch.crewJson !== undefined) map.push(['crew_json', patch.crewJson]);
    if (map.length === 0) return;
    const setSql = map.map(([col]) => `${col} = ?`).join(', ');
    this.getDb()
      .prepare(`UPDATE vehicles SET ${setSql} WHERE id = ?`)
      .run(...map.map(([, v]) => v), id);
  }

  async resetVehicleStatusIfInUse(id: string): Promise<boolean> {
    const res = this.getDb()
      .prepare("UPDATE vehicles SET status = 'einsatzbereit' WHERE id = ? AND status = 'im_einsatz'")
      .run(id);
    return Number(res.changes || 0) > 0;
  }

  async deleteVehicle(id: string): Promise<boolean> {
    const res = this.getDb().prepare('DELETE FROM vehicles WHERE id = ?').run(id);
    return Number(res.changes || 0) > 0;
  }

  async listFirefighters(): Promise<FirefighterRow[]> {
    const rows = this.getDb()
      .prepare('SELECT * FROM firefighters ORDER BY name ASC')
      .all() as Array<Record<string, unknown>>;
    return rows.map(toFirefighterRow);
  }

  async getFirefighterById(id: string): Promise<FirefighterRow | null> {
    const r = this.getDb().prepare('SELECT * FROM firefighters WHERE id = ? LIMIT 1').get(id) as
      | Record<string, unknown>
      | undefined;
    return r ? toFirefighterRow(r) : null;
  }

  async upsertFirefighter(row: FirefighterRow): Promise<void> {
    this.getDb()
      .prepare(
        `INSERT INTO firefighters (id, name, rank, station, g263_valid_until, last_drill_date, status, default_scba_type, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           rank = excluded.rank,
           station = excluded.station,
           g263_valid_until = excluded.g263_valid_until,
           last_drill_date = excluded.last_drill_date,
           status = excluded.status,
           default_scba_type = excluded.default_scba_type,
           updated_at = excluded.updated_at`
      )
      .run(
        row.id,
        row.name,
        row.rank,
        row.station,
        row.g263ValidUntil,
        row.lastDrillDate,
        row.status,
        row.defaultScbaType,
        row.createdAt,
        row.updatedAt
      );
  }

  async updateFirefighter(
    id: string,
    patch: Partial<
      Pick<
        FirefighterRow,
        'name' | 'rank' | 'station' | 'g263ValidUntil' | 'lastDrillDate' | 'status' | 'defaultScbaType' | 'updatedAt'
      >
    >
  ): Promise<void> {
    const map: Array<[string, string]> = [];
    if (patch.name !== undefined) map.push(['name', patch.name]);
    if (patch.rank !== undefined) map.push(['rank', patch.rank]);
    if (patch.station !== undefined) map.push(['station', patch.station]);
    if (patch.g263ValidUntil !== undefined) map.push(['g263_valid_until', patch.g263ValidUntil]);
    if (patch.lastDrillDate !== undefined) map.push(['last_drill_date', patch.lastDrillDate]);
    if (patch.status !== undefined) map.push(['status', patch.status]);
    if (patch.defaultScbaType !== undefined) map.push(['default_scba_type', patch.defaultScbaType]);
    if (patch.updatedAt !== undefined) map.push(['updated_at', patch.updatedAt]);
    if (map.length === 0) return;
    const setSql = map.map(([col]) => `${col} = ?`).join(', ');
    this.getDb()
      .prepare(`UPDATE firefighters SET ${setSql} WHERE id = ?`)
      .run(...map.map(([, v]) => v), id);
  }

  async deleteFirefighter(id: string): Promise<void> {
    this.getDb().prepare('DELETE FROM firefighters WHERE id = ?').run(id);
  }

  async deleteAllFirefighters(): Promise<void> {
    this.getDb().prepare('DELETE FROM firefighters').run();
  }

  async listRecentChatMessages(limit: number): Promise<ChatMessageRow[]> {
    const rows = this.getDb()
      .prepare('SELECT * FROM chat_messages ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.reverse().map(toChatRow);
  }

  async insertChatMessage(record: ChatMessageRow, maxKeep: number): Promise<void> {
    const db = this.getDb();
    db.prepare(
      'INSERT INTO chat_messages (id, sender_id, sender_name, sender_rank, text, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(record.id, record.senderId, record.senderName, record.senderRank, record.text, record.createdAt);
    db.prepare(
      `DELETE FROM chat_messages WHERE id NOT IN (SELECT id FROM chat_messages ORDER BY created_at DESC LIMIT ?)`
    ).run(maxKeep);
  }

  async clearChatMessages(): Promise<void> {
    this.getDb().prepare('DELETE FROM chat_messages').run();
  }

  async listWatchRosterSlots(): Promise<WatchRosterSlotRow[]> {
    const rows = this.getDb().prepare('SELECT * FROM watch_roster_slots').all() as Array<
      Record<string, unknown>
    >;
    return rows.map(toWatchSlotRow);
  }

  async upsertWatchRosterSlot(slot: WatchRosterSlotRow): Promise<void> {
    this.getDb()
      .prepare(
        `INSERT INTO watch_roster_slots (slot_id, user_id, name, rank, note, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(slot_id) DO UPDATE SET
           user_id = excluded.user_id,
           name = excluded.name,
           rank = excluded.rank,
           note = excluded.note,
           updated_at = excluded.updated_at,
           updated_by = excluded.updated_by`
      )
      .run(slot.slotId, slot.userId, slot.name, slot.rank, slot.note, slot.updatedAt, slot.updatedBy);
  }

  async deleteWatchRosterSlot(slotId: string): Promise<void> {
    this.getDb().prepare('DELETE FROM watch_roster_slots WHERE slot_id = ?').run(slotId);
  }

  async clearWatchRosterSlots(): Promise<void> {
    this.getDb().prepare('DELETE FROM watch_roster_slots').run();
  }

  async listRecentDispatchAlarms(limit: number): Promise<DispatchAlarmRow[]> {
    const rows = this.getDb()
      .prepare('SELECT * FROM dispatch_alarms ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map(toDispatchAlarmRow);
  }

  async getDispatchAlarmById(id: string): Promise<DispatchAlarmRow | null> {
    const r = this.getDb().prepare('SELECT * FROM dispatch_alarms WHERE id = ? LIMIT 1').get(id) as
      | Record<string, unknown>
      | undefined;
    return r ? toDispatchAlarmRow(r) : null;
  }

  async insertDispatchAlarm(row: DispatchAlarmRow, maxKeep: number): Promise<DispatchAlarmRow> {
    const db = this.getDb();
    db.prepare(
      `INSERT INTO dispatch_alarms (
         id, alarm_number, keyword, location, details, radio_channel, priority, status,
         dispatched_by_id, dispatched_by_name, dispatched_by_rank,
         vehicles_json, recipients_json, acks_json, created_at, closed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      row.id,
      row.alarmNumber,
      row.keyword,
      row.location,
      row.details,
      row.radioChannel,
      row.priority,
      row.status,
      row.dispatchedById,
      row.dispatchedByName,
      row.dispatchedByRank,
      row.vehiclesJson,
      row.recipientsJson,
      row.acksJson,
      row.createdAt,
      row.closedAt
    );
    db.prepare(
      `DELETE FROM dispatch_alarms WHERE id NOT IN (SELECT id FROM dispatch_alarms ORDER BY created_at DESC LIMIT ?)`
    ).run(maxKeep);
    return row;
  }

  async updateDispatchAlarm(
    id: string,
    patch: Partial<Pick<DispatchAlarmRow, 'status' | 'closedAt' | 'acksJson'>>
  ): Promise<void> {
    const map: Array<[string, string]> = [];
    if (patch.status !== undefined) map.push(['status', patch.status]);
    if (patch.closedAt !== undefined) map.push(['closed_at', patch.closedAt]);
    if (patch.acksJson !== undefined) map.push(['acks_json', patch.acksJson]);
    if (map.length === 0) return;
    const setSql = map.map(([col]) => `${col} = ?`).join(', ');
    this.getDb()
      .prepare(`UPDATE dispatch_alarms SET ${setSql} WHERE id = ?`)
      .run(...map.map(([, v]) => v), id);
  }

  async deleteDispatchAlarm(id: string): Promise<boolean> {
    const res = this.getDb().prepare('DELETE FROM dispatch_alarms WHERE id = ?').run(id);
    return Number(res.changes || 0) > 0;
  }
}
