import { and, asc, desc, eq, ne, notInArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  appMeta,
  chatMessages,
  dispatchAlarms,
  firefighters,
  rpStates,
  scbaRecordedSessions,
  users,
  vehicles,
  watchRosterSlots,
  weeklyDutyStats,
} from './schema.ts';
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

export class PgStore implements AppStore {
  readonly backendName = 'postgres' as const;

  async init(defaultVehicles: DefaultVehicleSeed[]): Promise<void> {
    // 1. Ensure Werner Prinz always holds owner (Inhaber) role if present
    await db
      .update(users)
      .set({ role: 'owner', deletedAt: '' })
      .where(sql`LOWER(${users.rpName}) LIKE '%werner%prinz%'`);

    // One-time removal of former BF member Schuhmann
    const cleanupFlag = await this.getMeta('cleanup_schuhmann_v1');
    if (!cleanupFlag) {
      await db
        .delete(users)
        .where(sql`LOWER(${users.rpName}) LIKE '%schuhman%'`);
      await db
        .delete(firefighters)
        .where(sql`LOWER(${firefighters.name}) LIKE '%schuhman%'`);
      await this.setMeta('cleanup_schuhmann_v1', '1');
    }

    // One-time promotion of Miguael (Miguael / Migueal / Miguel Ritter) to Superadmin
    const miguaelPromoFlag = await this.getMeta('promote_miguael_superadmin_v1');
    if (!miguaelPromoFlag) {
      await db
        .update(users)
        .set({ role: 'superadmin', deletedAt: '' })
        .where(
          sql`LOWER(${users.rpName}) LIKE '%miguael%'
            OR LOWER(${users.rpName}) LIKE '%migueal%'
            OR (LOWER(${users.rpName}) LIKE '%miguel%' AND LOWER(${users.rpName}) LIKE '%ritter%')`
        );
      await this.setMeta('promote_miguael_superadmin_v1', '1');
    }

    // 2. Safety net: if active users exist and none is owner/superadmin/admin, promote earliest active user
    const activeAdmins = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          sql`${users.role} IN ('owner', 'superadmin', 'admin')`,
          eq(users.deletedAt, '')
        )
      )
      .limit(1);

    if (activeAdmins.length === 0) {
      const earliest = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.deletedAt, ''))
        .orderBy(asc(users.createdAt))
        .limit(1);
      if (earliest[0]) {
        await db.update(users).set({ role: 'admin' }).where(eq(users.id, earliest[0].id));
      }
    }

    // 3. Seed default Feuerwache 2 vehicles once if vehicles table is empty
    try {
      const existingVehicles = await db.select({ id: vehicles.id }).from(vehicles).limit(1);
      if (existingVehicles.length === 0) {
        const seedCreatedAt = new Date().toISOString();
        for (const v of defaultVehicles) {
          await db
            .insert(vehicles)
            .values({
              id: v.id,
              callsign: v.callsign,
              vehicleType: v.vehicleType,
              station: v.station,
              crewSize: v.crewSize,
              status: 'einsatzbereit',
              crewJson: '[]',
              createdAt: seedCreatedAt,
            })
            .onConflictDoNothing();
        }
      }
    } catch (seedError) {
      console.error('PG default vehicle seeding skipped:', seedError);
    }
  }

  async getUserById(id: string): Promise<UserRow | null> {
    const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async getUserByRpNameLower(rpNameLower: string): Promise<UserRow | null> {
    const rows = await db.select().from(users).where(eq(users.rpNameLower, rpNameLower)).limit(1);
    return rows[0] ?? null;
  }

  async getUserByUid(uid: string): Promise<UserRow | null> {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] ?? null;
  }

  async listAllUsersOrderedByCreated(): Promise<UserRow[]> {
    return db.select().from(users).orderBy(asc(users.createdAt));
  }

  async listActiveUsersOrderedByDuty(): Promise<UserRow[]> {
    return db
      .select()
      .from(users)
      .where(eq(users.deletedAt, ''))
      .orderBy(desc(users.clockedIn), asc(users.rpName));
  }

  async listClockedInUsers(): Promise<UserRow[]> {
    return db
      .select()
      .from(users)
      .where(and(eq(users.clockedIn, 1), eq(users.deletedAt, '')))
      .orderBy(desc(users.clockedInAt));
  }

  async countActiveUsers(): Promise<number> {
    const rows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.deletedAt, ''));
    return rows[0]?.count ?? 0;
  }

  async countActiveAdmins(): Promise<number> {
    const rows = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(
        and(
          sql`${users.role} IN ('owner', 'superadmin', 'admin')`,
          eq(users.deletedAt, '')
        )
      );
    return rows[0]?.count ?? 0;
  }

  async insertUser(row: Omit<UserRow, 'uid'> & { uid?: string | null }): Promise<void> {
    await db.insert(users).values({
      id: row.id,
      ...(row.uid ? { uid: row.uid } : {}),
      email: row.email,
      rpName: row.rpName,
      rpNameLower: row.rpNameLower,
      rank: row.rank,
      station: row.station,
      role: row.role,
      clockedIn: row.clockedIn,
      clockedInAt: row.clockedInAt,
      passwordHash: row.passwordHash,
      createdAt: row.createdAt,
      deletedAt: row.deletedAt,
    });
  }

  async insertUserIgnoreConflict(
    row: Omit<UserRow, 'uid'> & { uid?: string | null }
  ): Promise<boolean> {
    const inserted = await db
      .insert(users)
      .values({
        id: row.id,
        ...(row.uid ? { uid: row.uid } : {}),
        email: row.email,
        rpName: row.rpName,
        rpNameLower: row.rpNameLower,
        rank: row.rank,
        station: row.station,
        role: row.role,
        clockedIn: row.clockedIn,
        clockedInAt: row.clockedInAt,
        passwordHash: row.passwordHash,
        createdAt: row.createdAt,
        deletedAt: row.deletedAt,
      })
      .onConflictDoNothing()
      .returning({ id: users.id });
    return inserted.length > 0;
  }

  async upsertFirebaseUser(row: UserRow & { uid: string }): Promise<UserRow> {
    const inserted = await db
      .insert(users)
      .values({
        id: row.id,
        uid: row.uid,
        email: row.email,
        rpName: row.rpName,
        rpNameLower: row.rpNameLower,
        rank: row.rank,
        station: row.station,
        role: row.role,
        clockedIn: row.clockedIn,
        clockedInAt: row.clockedInAt,
        passwordHash: row.passwordHash,
        createdAt: row.createdAt,
        deletedAt: row.deletedAt,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: row.email },
      })
      .returning();
    return inserted[0];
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
    await db.update(users).set(patch).where(eq(users.id, id));
  }

  async deactivateUser(id: string, deletedAt: string): Promise<boolean> {
    const updated = await db
      .update(users)
      .set({ deletedAt, clockedIn: 0, clockedInAt: '' })
      .where(and(eq(users.id, id), eq(users.deletedAt, '')))
      .returning({ id: users.id });
    return updated.length > 0;
  }

  async restoreDeletedUser(id: string): Promise<boolean> {
    const updated = await db
      .update(users)
      .set({ deletedAt: '' })
      .where(and(eq(users.id, id), ne(users.deletedAt, '')))
      .returning({ id: users.id });
    return updated.length > 0;
  }

  async restoreAllDeletedUsers(): Promise<number> {
    const updated = await db
      .update(users)
      .set({ deletedAt: '' })
      .where(ne(users.deletedAt, ''))
      .returning({ id: users.id });
    return updated.length;
  }

  async permanentlyDeleteUser(id: string): Promise<boolean> {
    const deleted = await db
      .delete(users)
      .where(and(eq(users.id, id), ne(users.deletedAt, '')))
      .returning({ id: users.id });
    if (deleted.length === 0) return false;
    await db.delete(rpStates).where(eq(rpStates.userId, id));
    await db.delete(weeklyDutyStats).where(eq(weeklyDutyStats.userId, id));
    await db.delete(scbaRecordedSessions).where(eq(scbaRecordedSessions.userId, id));
    return true;
  }

  async getMeta(key: string): Promise<string | null> {
    const rows = await db
      .select({ value: appMeta.value })
      .from(appMeta)
      .where(eq(appMeta.key, key))
      .limit(1);
    return rows[0]?.value ?? null;
  }

  async getAllMeta(): Promise<Map<string, string>> {
    const rows = await db.select().from(appMeta);
    return new Map(rows.map((r) => [r.key, r.value]));
  }

  async setMeta(key: string, value: string): Promise<void> {
    await db
      .insert(appMeta)
      .values({ key, value })
      .onConflictDoUpdate({ target: appMeta.key, set: { value } });
  }

  async setMetaIfMissing(key: string, value: string): Promise<string> {
    await db.insert(appMeta).values({ key, value }).onConflictDoNothing();
    const after = await this.getMeta(key);
    return after ?? value;
  }

  async deleteMeta(key: string): Promise<void> {
    await db.delete(appMeta).where(eq(appMeta.key, key));
  }

  async getRpState(userId: string): Promise<string | null> {
    const rows = await db
      .select({ stateJson: rpStates.stateJson })
      .from(rpStates)
      .where(eq(rpStates.userId, userId))
      .limit(1);
    return rows[0]?.stateJson ?? null;
  }

  async upsertRpState(userId: string, stateJson: string, updatedAt: string): Promise<void> {
    await db
      .insert(rpStates)
      .values({ userId, stateJson, updatedAt })
      .onConflictDoUpdate({
        target: rpStates.userId,
        set: { stateJson, updatedAt },
      });
  }

  async listWeeklyDutyStats(weekKey: string): Promise<WeeklyDutyStatRow[]> {
    return db.select().from(weeklyDutyStats).where(eq(weeklyDutyStats.weekKey, weekKey));
  }

  async addDutyTime(
    weekKey: string,
    userId: string,
    addSeconds: number,
    addSessions: number,
    updatedAt: string
  ): Promise<void> {
    await db
      .insert(weeklyDutyStats)
      .values({
        weekKey,
        userId,
        dutySeconds: addSeconds,
        dutySessions: addSessions,
        scbaSeconds: 0,
        scbaSessions: 0,
        updatedAt,
      })
      .onConflictDoUpdate({
        target: [weeklyDutyStats.weekKey, weeklyDutyStats.userId],
        set: {
          dutySeconds: sql`${weeklyDutyStats.dutySeconds} + ${addSeconds}`,
          dutySessions: sql`${weeklyDutyStats.dutySessions} + ${addSessions}`,
          updatedAt,
        },
      });
  }

  async recordScbaSession(
    dedupKey: string,
    weekKey: string,
    userId: string,
    durationSeconds: number,
    recordedAt: string
  ): Promise<boolean> {
    const inserted = await db
      .insert(scbaRecordedSessions)
      .values({ dedupKey, weekKey, userId, durationSeconds, recordedAt })
      .onConflictDoNothing()
      .returning({ dedupKey: scbaRecordedSessions.dedupKey });

    if (inserted.length === 0) return false;

    await db
      .insert(weeklyDutyStats)
      .values({
        weekKey,
        userId,
        dutySeconds: 0,
        dutySessions: 0,
        scbaSeconds: durationSeconds,
        scbaSessions: 1,
        updatedAt: recordedAt,
      })
      .onConflictDoUpdate({
        target: [weeklyDutyStats.weekKey, weeklyDutyStats.userId],
        set: {
          scbaSeconds: sql`${weeklyDutyStats.scbaSeconds} + ${durationSeconds}`,
          scbaSessions: sql`${weeklyDutyStats.scbaSessions} + 1`,
          updatedAt: recordedAt,
        },
      });
    return true;
  }

  async pruneOldDutyWeeks(keepWeekKey: string): Promise<void> {
    await db.delete(weeklyDutyStats).where(ne(weeklyDutyStats.weekKey, keepWeekKey));
    await db.delete(scbaRecordedSessions).where(ne(scbaRecordedSessions.weekKey, keepWeekKey));
  }

  async listVehicles(): Promise<VehicleRow[]> {
    return db
      .select()
      .from(vehicles)
      .orderBy(asc(vehicles.createdAt), asc(vehicles.callsign));
  }

  async getVehicleById(id: string): Promise<VehicleRow | null> {
    const rows = await db.select().from(vehicles).where(eq(vehicles.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async getVehicleByCallsignLower(callsignLower: string): Promise<VehicleRow | null> {
    const rows = await db
      .select()
      .from(vehicles)
      .where(sql`LOWER(${vehicles.callsign}) = ${callsignLower}`)
      .limit(1);
    return rows[0] ?? null;
  }

  async insertVehicle(row: VehicleRow): Promise<void> {
    await db.insert(vehicles).values(row);
  }

  async updateVehicle(
    id: string,
    patch: Partial<Pick<VehicleRow, 'callsign' | 'vehicleType' | 'station' | 'crewSize' | 'status' | 'crewJson'>>
  ): Promise<void> {
    await db.update(vehicles).set(patch).where(eq(vehicles.id, id));
  }

  async resetVehicleStatusIfInUse(id: string): Promise<boolean> {
    const updated = await db
      .update(vehicles)
      .set({ status: 'einsatzbereit' })
      .where(and(eq(vehicles.id, id), eq(vehicles.status, 'im_einsatz')))
      .returning({ id: vehicles.id });
    return updated.length > 0;
  }

  async deleteVehicle(id: string): Promise<boolean> {
    const deleted = await db
      .delete(vehicles)
      .where(eq(vehicles.id, id))
      .returning({ id: vehicles.id });
    return deleted.length > 0;
  }

  async listFirefighters(): Promise<FirefighterRow[]> {
    return db.select().from(firefighters).orderBy(asc(firefighters.name));
  }

  async getFirefighterById(id: string): Promise<FirefighterRow | null> {
    const rows = await db.select().from(firefighters).where(eq(firefighters.id, id)).limit(1);
    return rows[0] ?? null;
  }

  async upsertFirefighter(row: FirefighterRow): Promise<void> {
    await db
      .insert(firefighters)
      .values(row)
      .onConflictDoUpdate({
        target: firefighters.id,
        set: {
          name: row.name,
          rank: row.rank,
          station: row.station,
          g263ValidUntil: row.g263ValidUntil,
          lastDrillDate: row.lastDrillDate,
          status: row.status,
          defaultScbaType: row.defaultScbaType,
          updatedAt: row.updatedAt,
        },
      });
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
    await db.update(firefighters).set(patch).where(eq(firefighters.id, id));
  }

  async deleteFirefighter(id: string): Promise<void> {
    await db.delete(firefighters).where(eq(firefighters.id, id));
  }

  async deleteAllFirefighters(): Promise<void> {
    await db.delete(firefighters);
  }

  async listRecentChatMessages(limit: number): Promise<ChatMessageRow[]> {
    const rows = await db
      .select()
      .from(chatMessages)
      .orderBy(desc(chatMessages.createdAt))
      .limit(limit);
    return rows.reverse();
  }

  async insertChatMessage(record: ChatMessageRow, maxKeep: number): Promise<void> {
    await db.insert(chatMessages).values(record);
    const keepIds = await db
      .select({ id: chatMessages.id })
      .from(chatMessages)
      .orderBy(desc(chatMessages.createdAt))
      .limit(maxKeep);
    if (keepIds.length >= maxKeep) {
      await db
        .delete(chatMessages)
        .where(notInArray(chatMessages.id, keepIds.map((r) => r.id)));
    }
  }

  async clearChatMessages(): Promise<void> {
    await db.delete(chatMessages);
  }

  async listWatchRosterSlots(): Promise<WatchRosterSlotRow[]> {
    return db.select().from(watchRosterSlots);
  }

  async upsertWatchRosterSlot(slot: WatchRosterSlotRow): Promise<void> {
    await db
      .insert(watchRosterSlots)
      .values(slot)
      .onConflictDoUpdate({
        target: watchRosterSlots.slotId,
        set: {
          userId: slot.userId,
          name: slot.name,
          rank: slot.rank,
          note: slot.note,
          updatedAt: slot.updatedAt,
          updatedBy: slot.updatedBy,
        },
      });
  }

  async deleteWatchRosterSlot(slotId: string): Promise<void> {
    await db.delete(watchRosterSlots).where(eq(watchRosterSlots.slotId, slotId));
  }

  async clearWatchRosterSlots(): Promise<void> {
    await db.delete(watchRosterSlots);
  }

  async listRecentDispatchAlarms(limit: number): Promise<DispatchAlarmRow[]> {
    return db
      .select()
      .from(dispatchAlarms)
      .orderBy(desc(dispatchAlarms.createdAt))
      .limit(limit);
  }

  async getDispatchAlarmById(id: string): Promise<DispatchAlarmRow | null> {
    const rows = await db
      .select()
      .from(dispatchAlarms)
      .where(eq(dispatchAlarms.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  async insertDispatchAlarm(row: DispatchAlarmRow, maxKeep: number): Promise<DispatchAlarmRow> {
    const inserted = await db.insert(dispatchAlarms).values(row).returning();
    const keepIds = await db
      .select({ id: dispatchAlarms.id })
      .from(dispatchAlarms)
      .orderBy(desc(dispatchAlarms.createdAt))
      .limit(maxKeep);
    if (keepIds.length >= maxKeep) {
      await db
        .delete(dispatchAlarms)
        .where(notInArray(dispatchAlarms.id, keepIds.map((r) => r.id)));
    }
    return inserted[0];
  }

  async updateDispatchAlarm(
    id: string,
    patch: Partial<Pick<DispatchAlarmRow, 'status' | 'closedAt' | 'acksJson'>>
  ): Promise<void> {
    await db.update(dispatchAlarms).set(patch).where(eq(dispatchAlarms.id, id));
  }

  async deleteDispatchAlarm(id: string): Promise<boolean> {
    const deleted = await db
      .delete(dispatchAlarms)
      .where(eq(dispatchAlarms.id, id))
      .returning({ id: dispatchAlarms.id });
    return deleted.length > 0;
  }
}
