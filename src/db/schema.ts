import { integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  uid: text('uid').unique(),
  email: text('email').notNull().default(''),
  rpName: text('rp_name').notNull(),
  rpNameLower: text('rp_name_lower').notNull().unique(),
  rank: text('rank').notNull().default(''),
  station: text('station').notNull().default(''),
  role: text('role').notNull().default('user'),
  clockedIn: integer('clocked_in').notNull().default(0),
  clockedInAt: text('clocked_in_at').notNull().default(''),
  passwordHash: text('password_hash').notNull(),
  createdAt: text('created_at').notNull(),
  deletedAt: text('deleted_at').notNull().default(''),
});

export const rpStates = pgTable('rp_states', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  stateJson: text('state_json').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const chatMessages = pgTable('chat_messages', {
  id: text('id').primaryKey(),
  senderId: text('sender_id').notNull(),
  senderName: text('sender_name').notNull(),
  senderRank: text('sender_rank').notNull().default(''),
  text: text('text').notNull(),
  createdAt: text('created_at').notNull(),
});

export const vehicles = pgTable('vehicles', {
  id: text('id').primaryKey(),
  callsign: text('callsign').notNull().unique(),
  vehicleType: text('vehicle_type').notNull().default(''),
  station: text('station').notNull().default('Feuerwache 2'),
  crewSize: text('crew_size').notNull().default('1/5'),
  status: text('status').notNull().default('einsatzbereit'),
  crewJson: text('crew_json').notNull().default('[]'),
  createdAt: text('created_at').notNull(),
});

export const firefighters = pgTable('firefighters', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  rank: text('rank').notNull().default('Feuerwehrmann'),
  station: text('station').notNull().default('Feuerwache 2'),
  g263ValidUntil: text('g263_valid_until').notNull().default('2027-12-31'),
  lastDrillDate: text('last_drill_date').notNull().default('2026-10-01'),
  status: text('status').notNull().default('ready'),
  defaultScbaType: text('default_scba_type').notNull().default('300_6L'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const weeklyDutyStats = pgTable(
  'weekly_duty_stats',
  {
    weekKey: text('week_key').notNull(),
    userId: text('user_id').notNull(),
    dutySeconds: integer('duty_seconds').notNull().default(0),
    dutySessions: integer('duty_sessions').notNull().default(0),
    scbaSeconds: integer('scba_seconds').notNull().default(0),
    scbaSessions: integer('scba_sessions').notNull().default(0),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => [primaryKey({ columns: [table.weekKey, table.userId] })]
);

export const scbaRecordedSessions = pgTable('scba_recorded_sessions', {
  dedupKey: text('dedup_key').primaryKey(),
  weekKey: text('week_key').notNull(),
  userId: text('user_id').notNull(),
  durationSeconds: integer('duration_seconds').notNull(),
  recordedAt: text('recorded_at').notNull(),
});

export const appMeta = pgTable('app_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const dispatchAlarms = pgTable('dispatch_alarms', {
  id: text('id').primaryKey(),
  alarmNumber: text('alarm_number').notNull(),
  keyword: text('keyword').notNull(),
  location: text('location').notNull(),
  details: text('details').notNull().default(''),
  radioChannel: text('radio_channel').notNull().default('TMO Köln 1 / DMO 310'),
  priority: text('priority').notNull().default('sosi'),
  status: text('status').notNull().default('active'),
  dispatchedById: text('dispatched_by_id').notNull(),
  dispatchedByName: text('dispatched_by_name').notNull(),
  dispatchedByRank: text('dispatched_by_rank').notNull().default(''),
  vehiclesJson: text('vehicles_json').notNull().default('[]'),
  recipientsJson: text('recipients_json').notNull().default('[]'),
  acksJson: text('acks_json').notNull().default('[]'),
  createdAt: text('created_at').notNull(),
  closedAt: text('closed_at').notNull().default(''),
});

export const watchRosterSlots = pgTable('watch_roster_slots', {
  slotId: text('slot_id').primaryKey(),
  userId: text('user_id').notNull().default(''),
  name: text('name').notNull().default(''),
  rank: text('rank').notNull().default(''),
  note: text('note').notNull().default(''),
  updatedAt: text('updated_at').notNull(),
  updatedBy: text('updated_by').notNull().default(''),
});
