import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const ROOT_DIR = import.meta.dirname;
const DATA_DIR = path.resolve(ROOT_DIR, 'data');

fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.resolve(DATA_DIR, 'asu_auth.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    rp_name TEXT NOT NULL,
    rp_name_lower TEXT NOT NULL UNIQUE,
    rank TEXT NOT NULL DEFAULT '',
    station TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'user',
    clocked_in INTEGER NOT NULL DEFAULT 0,
    clocked_in_at TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rp_states (
    user_id TEXT PRIMARY KEY,
    state_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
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

const userCols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userCols.some((col) => col.name === 'role')) {
  db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");
}
if (!userCols.some((col) => col.name === 'clocked_in')) {
  db.exec('ALTER TABLE users ADD COLUMN clocked_in INTEGER NOT NULL DEFAULT 0');
}
if (!userCols.some((col) => col.name === 'clocked_in_at')) {
  db.exec("ALTER TABLE users ADD COLUMN clocked_in_at TEXT NOT NULL DEFAULT ''");
}
if (!userCols.some((col) => col.name === 'deleted_at')) {
  db.exec("ALTER TABLE users ADD COLUMN deleted_at TEXT NOT NULL DEFAULT ''");
}

function isDesignatedAdminName(name: string): boolean {
  const lower = (name || '').toLowerCase();
  return lower.includes('werner') && lower.includes('prinz');
}

// Ensure designated station owner Werner Prinz always holds admin role
db.prepare(
  "UPDATE users SET role = 'admin', deleted_at = '' WHERE LOWER(rp_name) LIKE '%werner%prinz%'"
).run();

// Safety net: if active users exist but none is admin, promote the earliest active user
const activeAdminCount = db
  .prepare("SELECT COUNT(*) as total FROM users WHERE role = 'admin' AND deleted_at = ''")
  .get() as { total: number };
if (activeAdminCount.total === 0) {
  db.prepare(
    "UPDATE users SET role = 'admin' WHERE id = (SELECT id FROM users WHERE deleted_at = '' ORDER BY created_at ASC LIMIT 1)"
  ).run();
}

const vehicleCols = db.prepare('PRAGMA table_info(vehicles)').all() as Array<{ name: string }>;
if (!vehicleCols.some((col) => col.name === 'crew_json')) {
  db.exec("ALTER TABLE vehicles ADD COLUMN crew_json TEXT NOT NULL DEFAULT '[]'");
}

// Seed user's own vehicle fleet once if the vehicles table is empty
const DEFAULT_USER_VEHICLES: Array<{
  id: string;
  callsign: string;
  vehicleType: string;
  station: string;
  crewSize: string;
}> = [
  { id: 'veh_fk2_hlf1', callsign: 'Florian Köln 2 HLF 1', vehicleType: 'HLF', station: 'Feuerwache 2', crewSize: '1/5' },
  { id: 'veh_fk2_hlf2', callsign: 'Florian Köln 2 HLF 2', vehicleType: 'HLF', station: 'Feuerwache 2', crewSize: '1/5' },
  { id: 'veh_fk2_tlf3000_1', callsign: 'Florian Köln 2 TLF3000 1', vehicleType: 'TLF 3000', station: 'Feuerwache 2', crewSize: '1/2' },
  { id: 'veh_fk2_elw1_1', callsign: 'Florian Köln 2 ELW 1.1', vehicleType: 'ELW 1', station: 'Feuerwache 2', crewSize: '1/3' },
  { id: 'veh_fk2_elw2_1', callsign: 'Florian Köln 2 ELW 2.1', vehicleType: 'ELW 2', station: 'Feuerwache 2', crewSize: '1/5' },
  { id: 'veh_fk2_dlk23_1', callsign: 'Florian Köln 2 DLk 23 1', vehicleType: 'DLK 23/12', station: 'Feuerwache 2', crewSize: '1/2' },
];

const vehicleCountRow = db.prepare('SELECT COUNT(*) as total FROM vehicles').get() as { total: number };
if (vehicleCountRow.total === 0) {
  const seedCreatedAt = new Date().toISOString();
  const insertVeh = db.prepare(
    'INSERT OR IGNORE INTO vehicles (id, callsign, vehicle_type, station, crew_size, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const v of DEFAULT_USER_VEHICLES) {
    insertVeh.run(v.id, v.callsign, v.vehicleType, v.station, v.crewSize, 'einsatzbereit', seedCreatedAt);
  }
}

// Weekly duty & SCBA time tracking with automatic reset every Sunday at 23:59 (Europe/Berlin)
const BERLIN_TZ = 'Europe/Berlin';
const berlinPartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: BERLIN_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
  hour12: false,
});

function getBerlinParts(date: Date) {
  const parts = berlinPartsFormatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const weekdayMap: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour === '24' ? '0' : map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
    weekday: weekdayMap[map.weekday] || 1,
  };
}

function berlinLocalToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second = 0
): number {
  let guess = Date.UTC(year, month - 1, day, hour, minute, second);
  for (let i = 0; i < 3; i++) {
    const actual = getBerlinParts(new Date(guess));
    const actualAsUtc = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second
    );
    const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
    const diff = targetAsUtc - actualAsUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

function formatDeDate(d: Date): string {
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function getGermanDutyWeekInfo(now: Date = new Date()): {
  weekKey: string;
  weekLabel: string;
  nextResetLabel: string;
  nextResetMs: number;
} {
  const b = getBerlinParts(now);
  // Logical calendar day in UTC representation; Sunday >= 23:59 starts the next week immediately
  const logicalDate = new Date(Date.UTC(b.year, b.month - 1, b.day));
  let weekday = b.weekday;
  if (weekday === 7 && b.hour === 23 && b.minute >= 59) {
    logicalDate.setUTCDate(logicalDate.getUTCDate() + 1);
    weekday = 1;
  }

  const monday = new Date(logicalDate.getTime());
  monday.setUTCDate(monday.getUTCDate() - (weekday - 1));
  const sunday = new Date(monday.getTime());
  sunday.setUTCDate(sunday.getUTCDate() + 6);

  const weekKey = `${monday.getUTCFullYear()}-${String(monday.getUTCMonth() + 1).padStart(2, '0')}-${String(monday.getUTCDate()).padStart(2, '0')}`;
  const weekLabel = `${String(monday.getUTCDate()).padStart(2, '0')}.${String(monday.getUTCMonth() + 1).padStart(2, '0')}. – ${formatDeDate(sunday)}`;
  const nextResetMs = berlinLocalToUtcMs(
    sunday.getUTCFullYear(),
    sunday.getUTCMonth() + 1,
    sunday.getUTCDate(),
    23,
    59,
    0
  );
  const nextResetLabel = `Sonntag, ${formatDeDate(sunday)} · 23:59 Uhr`;

  return { weekKey, weekLabel, nextResetLabel, nextResetMs };
}

function addWeeklyDutySeconds(userId: string, weekKey: string, seconds: number, addSession: boolean): void {
  const safeSec = Math.min(86400, Math.max(0, Math.round(seconds)));
  const sessionDelta = addSession ? 1 : 0;
  if (safeSec <= 0 && sessionDelta === 0) return;
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO weekly_duty_stats (week_key, user_id, duty_seconds, duty_sessions, scba_seconds, scba_sessions, updated_at)
     VALUES (?, ?, ?, ?, 0, 0, ?)
     ON CONFLICT(week_key, user_id) DO UPDATE SET
       duty_seconds = weekly_duty_stats.duty_seconds + excluded.duty_seconds,
       duty_sessions = weekly_duty_stats.duty_sessions + excluded.duty_sessions,
       updated_at = excluded.updated_at`
  ).run(weekKey, userId, safeSec, sessionDelta, nowIso);
}

function addWeeklyScbaSeconds(userId: string, weekKey: string, seconds: number): void {
  const safeSec = Math.min(14400, Math.max(1, Math.round(seconds)));
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO weekly_duty_stats (week_key, user_id, duty_seconds, duty_sessions, scba_seconds, scba_sessions, updated_at)
     VALUES (?, ?, 0, 0, ?, 1, ?)
     ON CONFLICT(week_key, user_id) DO UPDATE SET
       scba_seconds = weekly_duty_stats.scba_seconds + excluded.scba_seconds,
       scba_sessions = weekly_duty_stats.scba_sessions + 1,
       updated_at = excluded.updated_at`
  ).run(weekKey, userId, safeSec, nowIso);
}

function ensureWeeklyRollover(onRolledOver?: () => void): ReturnType<typeof getGermanDutyWeekInfo> {
  const now = new Date();
  const info = getGermanDutyWeekInfo(now);
  const metaRow = db
    .prepare("SELECT value FROM app_meta WHERE key = 'current_duty_week_key'")
    .get() as { value: string } | undefined;

  if (!metaRow) {
    db.prepare(
      "INSERT INTO app_meta (key, value) VALUES ('current_duty_week_key', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run(info.weekKey);
    return info;
  }

  if (metaRow.value !== info.weekKey) {
    const oldWeekKey = metaRow.value;
    const nowIso = now.toISOString();
    const clockedInRows = db
      .prepare("SELECT id, clocked_in_at FROM users WHERE clocked_in = 1 AND deleted_at = ''")
      .all() as Array<{ id: string; clocked_in_at: string }>;

    // Flush active shifts into the ending week and reset their timer cleanly for the new week
    for (const r of clockedInRows) {
      const startMs = r.clocked_in_at ? new Date(r.clocked_in_at).getTime() : NaN;
      if (Number.isFinite(startMs)) {
        const elapsedSec = Math.max(0, Math.round((now.getTime() - startMs) / 1000));
        addWeeklyDutySeconds(r.id, oldWeekKey, elapsedSec, true);
      }
      db.prepare('UPDATE users SET clocked_in_at = ? WHERE id = ?').run(nowIso, r.id);
    }

    // Remove previous week stats so weekly totals start cleanly at 00:00:00
    db.prepare('DELETE FROM weekly_duty_stats WHERE week_key != ?').run(info.weekKey);
    db.prepare('DELETE FROM scba_recorded_sessions WHERE week_key != ?').run(info.weekKey);
    db.prepare(
      "INSERT INTO app_meta (key, value) VALUES ('current_duty_week_key', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run(info.weekKey);

    onRolledOver?.();
  }

  return info;
}

ensureWeeklyRollover();

function resolveSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  const secretPath = path.resolve(DATA_DIR, '.session_secret');
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
  } catch {
    // ignore read error and regenerate
  }
  const generated = crypto.randomBytes(32).toString('hex');
  try {
    fs.writeFileSync(secretPath, generated, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // fallback in memory if write fails
  }
  return generated;
}

const SESSION_SECRET = resolveSessionSecret();
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const revokedTokens = new Set<string>();

// Simple in-memory rate limit for auth attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 15) {
    return false;
  }
  entry.count += 1;
  return true;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const keyBuf = Buffer.from(keyHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (keyBuf.length !== derivedBuf.length) return false;
    return crypto.timingSafeEqual(keyBuf, derivedBuf);
  } catch {
    return false;
  }
}

interface TokenPayload {
  uid: string;
  rpName: string;
  jti: string;
  exp: number;
}

function signToken(uid: string, rpName: string): string {
  const payload: TokenPayload = {
    uid,
    rpName,
    jti: crypto.randomBytes(12).toString('hex'),
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

type UserRole = 'admin' | 'user';

interface AuthedUser {
  id: string;
  rpName: string;
  rank: string;
  station: string;
  role: UserRole;
  clockedIn: boolean;
  clockedInAt: string;
}

interface AuthedRequest extends Request {
  rpUser?: AuthedUser;
  rawToken?: string;
}

function normalizeRole(raw: string | undefined): UserRole {
  return raw === 'admin' ? 'admin' : 'user';
}

function requireRpAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Nicht angemeldet' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sitzung ungültig oder abgelaufen' });
    return;
  }

  const row = db
    .prepare('SELECT id, rp_name, rank, station, role, clocked_in, clocked_in_at, deleted_at FROM users WHERE id = ?')
    .get(payload.uid) as
    | {
        id: string;
        rp_name: string;
        rank: string;
        station: string;
        role: string;
        clocked_in: number;
        clocked_in_at: string;
        deleted_at: string;
      }
    | undefined;

  if (!row || row.deleted_at) {
    res.status(401).json({ error: 'Benutzerkonto nicht gefunden oder deaktiviert' });
    return;
  }

  let effectiveRole = normalizeRole(row.role);
  if (effectiveRole !== 'admin' && isDesignatedAdminName(row.rp_name)) {
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(row.id);
    effectiveRole = 'admin';
  }

  req.rpUser = {
    id: row.id,
    rpName: row.rp_name,
    rank: row.rank,
    station: row.station,
    role: effectiveRole,
    clockedIn: Boolean(row.clocked_in),
    clockedInAt: row.clocked_in_at || '',
  };
  req.rawToken = token;
  next();
}

function requireRpAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.rpUser || req.rpUser.role !== 'admin') {
    res.status(403).json({ error: 'Administratorrechte erforderlich.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  const authedChatSockets = new Map<
    WebSocket,
    { id: string; rpName: string; rank: string }
  >();

  const broadcastEvent = (payload: unknown) => {
    const serialized = JSON.stringify(payload);
    for (const client of authedChatSockets.keys()) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  };

  const sendEventToMatchingUsers = (
    targetUserIds: Set<string>,
    targetNamesLower: Set<string>,
    payload: unknown
  ): number => {
    const serialized = JSON.stringify(payload);
    const deliveredUserIds = new Set<string>();
    for (const [client, info] of authedChatSockets.entries()) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const matchesId = targetUserIds.has(info.id);
      const matchesName = targetNamesLower.has(info.rpName.toLowerCase());
      if (matchesId || matchesName) {
        client.send(serialized);
        deliveredUserIds.add(info.id);
      }
    }
    return deliveredUserIds.size;
  };

  app.post('/api/auth/register', (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`reg_${clientIp}`)) {
      res.status(429).json({ error: 'Zu viele Anfragen. Bitte kurz warten.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rpName = typeof body.rpName === 'string' ? body.rpName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const rank = typeof body.rank === 'string' ? body.rank.trim().slice(0, 48) : '';
    const station = typeof body.station === 'string' ? body.station.trim().slice(0, 64) : '';

    if (rpName.length < 2 || rpName.length > 64) {
      res.status(400).json({ error: 'RP-Name muss zwischen 2 und 64 Zeichen lang sein.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Passwort muss mindestens 6 Zeichen lang sein.' });
      return;
    }

    const rpNameLower = rpName.toLowerCase();
    const existing = db
      .prepare('SELECT id FROM users WHERE rp_name_lower = ?')
      .get(rpNameLower) as { id: string } | undefined;

    if (existing) {
      res.status(409).json({ error: 'Dieser RP-Name ist bereits vergeben.' });
      return;
    }

    const countRow = db
      .prepare("SELECT COUNT(*) as total FROM users WHERE deleted_at = ''")
      .get() as { total: number };
    const assignedRole: UserRole =
      countRow.total === 0 || isDesignatedAdminName(rpName) ? 'admin' : 'user';

    const id = `rp_${crypto.randomBytes(10).toString('hex')}`;
    const passwordHash = hashPassword(password);
    const createdAt = new Date().toISOString();

    db.prepare(
      'INSERT INTO users (id, rp_name, rp_name_lower, rank, station, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, rpName, rpNameLower, rank, station, assignedRole, passwordHash, createdAt);

    broadcastEvent({ type: 'users:updated' });

    const token = signToken(id, rpName);
    res.status(201).json({
      token,
      user: {
        id,
        rpName,
        rank,
        station,
        role: assignedRole,
        clockedIn: false,
        clockedInAt: '',
      },
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rpName = typeof body.rpName === 'string' ? body.rpName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(`login_${clientIp}_${rpName.toLowerCase()}`)) {
      res.status(429).json({ error: 'Zu viele fehlgeschlagene Anmeldeversuche. Bitte 15 Minuten warten.' });
      return;
    }

    if (!rpName || !password) {
      res.status(400).json({ error: 'Bitte RP-Name und Passwort eingeben.' });
      return;
    }

    const row = db
      .prepare(
        'SELECT id, rp_name, rank, station, role, clocked_in, clocked_in_at, deleted_at, password_hash FROM users WHERE rp_name_lower = ?'
      )
      .get(rpName.toLowerCase()) as
      | {
          id: string;
          rp_name: string;
          rank: string;
          station: string;
          role: string;
          clocked_in: number;
          clocked_in_at: string;
          deleted_at: string;
          password_hash: string;
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'RP-Name oder Passwort ungültig.' });
      return;
    }

    if (row.deleted_at) {
      res.status(403).json({
        error: 'Dieses Benutzerkonto wurde deaktiviert und kann vom Administrator wiederhergestellt werden.',
      });
      return;
    }

    let loginRole = normalizeRole(row.role);
    if (loginRole !== 'admin' && isDesignatedAdminName(row.rp_name)) {
      db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(row.id);
      loginRole = 'admin';
    }

    const token = signToken(row.id, row.rp_name);
    res.json({
      token,
      user: {
        id: row.id,
        rpName: row.rp_name,
        rank: row.rank,
        station: row.station,
        role: loginRole,
        clockedIn: Boolean(row.clocked_in),
        clockedInAt: row.clocked_in_at || '',
      },
    });
  });

  app.get('/api/auth/me', requireRpAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: req.rpUser });
  });

  app.post('/api/auth/logout', requireRpAuth, (req: AuthedRequest, res: Response) => {
    if (req.rawToken) {
      revokedTokens.add(req.rawToken);
    }
    res.json({ ok: true });
  });

  // Check for automatic Sunday 23:59 (Europe/Berlin) weekly reset every 30 seconds
  setInterval(() => {
    ensureWeeklyRollover(() => {
      broadcastEvent({ type: 'users:updated' });
    });
  }, 30_000);

  app.post('/api/duty/clock-in', requireRpAuth, (req: AuthedRequest, res: Response) => {
    ensureWeeklyRollover();
    const clockedInAt = new Date().toISOString();
    db.prepare('UPDATE users SET clocked_in = 1, clocked_in_at = ? WHERE id = ?').run(
      clockedInAt,
      req.rpUser!.id
    );
    broadcastEvent({ type: 'users:updated' });
    res.json({ clockedIn: true, clockedInAt });
  });

  app.post('/api/duty/clock-out', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const weekInfo = ensureWeeklyRollover();
    const current = db
      .prepare('SELECT clocked_in, clocked_in_at FROM users WHERE id = ?')
      .get(req.rpUser!.id) as { clocked_in: number; clocked_in_at: string } | undefined;

    if (current && current.clocked_in && current.clocked_in_at) {
      const startMs = new Date(current.clocked_in_at).getTime();
      if (Number.isFinite(startMs)) {
        const elapsedSec = Math.max(0, Math.round((Date.now() - startMs) / 1000));
        addWeeklyDutySeconds(req.rpUser!.id, weekInfo.weekKey, elapsedSec, true);
      }
    }

    db.prepare("UPDATE users SET clocked_in = 0, clocked_in_at = '' WHERE id = ?").run(
      req.rpUser!.id
    );
    broadcastEvent({ type: 'users:updated' });
    res.json({ clockedIn: false, clockedInAt: '' });
  });

  app.post('/api/duty/scba-session', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const weekInfo = ensureWeeklyRollover();
    const body = (req.body || {}) as Record<string, unknown>;
    const squadId = typeof body.squadId === 'string' ? body.squadId.trim().slice(0, 80) : '';
    const durationSeconds =
      typeof body.durationSeconds === 'number' && Number.isFinite(body.durationSeconds)
        ? Math.round(body.durationSeconds)
        : 0;
    const rawNames = Array.isArray(body.memberNames) ? body.memberNames.slice(0, 6) : [];

    if (!squadId || durationSeconds < 1 || durationSeconds > 14400 || rawNames.length === 0) {
      res.status(400).json({ error: 'Ungültige Atemschutz-Zeitdaten.' });
      return;
    }

    const activeUsers = db
      .prepare("SELECT id, rp_name, rp_name_lower FROM users WHERE deleted_at = ''")
      .all() as Array<{ id: string; rp_name: string; rp_name_lower: string }>;

    const recordedUserIds: string[] = [];
    const nowIso = new Date().toISOString();

    for (const rawName of rawNames) {
      if (typeof rawName !== 'string') continue;
      const cleanLower = rawName.trim().toLowerCase();
      if (cleanLower.length < 2) continue;

      let matched = activeUsers.find((u) => u.rp_name_lower === cleanLower);
      if (!matched) {
        const partial = activeUsers.filter(
          (u) => cleanLower.includes(u.rp_name_lower) || u.rp_name_lower.includes(cleanLower)
        );
        if (partial.length === 1) {
          matched = partial[0];
        }
      }
      if (!matched) continue;

      const dedupKey = `${weekInfo.weekKey}:${squadId}:${matched.id}`;
      const existingDedup = db
        .prepare('SELECT dedup_key FROM scba_recorded_sessions WHERE dedup_key = ?')
        .get(dedupKey) as { dedup_key: string } | undefined;
      if (existingDedup) continue;

      db.prepare(
        'INSERT INTO scba_recorded_sessions (dedup_key, week_key, user_id, duration_seconds, recorded_at) VALUES (?, ?, ?, ?, ?)'
      ).run(dedupKey, weekInfo.weekKey, matched.id, durationSeconds, nowIso);
      addWeeklyScbaSeconds(matched.id, weekInfo.weekKey, durationSeconds);
      recordedUserIds.push(matched.id);
    }

    if (recordedUserIds.length > 0) {
      broadcastEvent({ type: 'users:updated' });
    }
    res.json({ ok: true, recordedCount: recordedUserIds.length, weekKey: weekInfo.weekKey });
  });

  app.get('/api/duty/weekly', requireRpAuth, (_req: AuthedRequest, res: Response) => {
    const weekInfo = ensureWeeklyRollover();
    const rows = db
      .prepare(
        `SELECT
           u.id,
           u.rp_name,
           u.rank,
           u.station,
           u.role,
           u.clocked_in,
           u.clocked_in_at,
           u.created_at,
           COALESCE(w.duty_seconds, 0) AS duty_seconds,
           COALESCE(w.duty_sessions, 0) AS duty_sessions,
           COALESCE(w.scba_seconds, 0) AS scba_seconds,
           COALESCE(w.scba_sessions, 0) AS scba_sessions,
           COALESCE(w.updated_at, '') AS stats_updated_at
         FROM users u
         LEFT JOIN weekly_duty_stats w
           ON w.user_id = u.id AND w.week_key = ?
         WHERE u.deleted_at = ''
         ORDER BY u.clocked_in DESC, COALESCE(w.duty_seconds, 0) DESC, u.rp_name ASC`
      )
      .all(weekInfo.weekKey) as unknown as Array<{
      id: string;
      rp_name: string;
      rank: string;
      station: string;
      role: string;
      clocked_in: number;
      clocked_in_at: string;
      created_at: string;
      duty_seconds: number;
      duty_sessions: number;
      scba_seconds: number;
      scba_sessions: number;
      stats_updated_at: string;
    }>;

    res.json({
      weekKey: weekInfo.weekKey,
      weekLabel: weekInfo.weekLabel,
      nextResetLabel: weekInfo.nextResetLabel,
      nextResetMs: weekInfo.nextResetMs,
      entries: rows.map((r) => ({
        id: r.id,
        rpName: r.rp_name,
        rank: r.rank,
        station: r.station,
        role: normalizeRole(r.role),
        clockedIn: Boolean(r.clocked_in),
        clockedInAt: r.clocked_in_at || '',
        dutySeconds: Number(r.duty_seconds) || 0,
        dutySessions: Number(r.duty_sessions) || 0,
        scbaSeconds: Number(r.scba_seconds) || 0,
        scbaSessions: Number(r.scba_sessions) || 0,
        updatedAt: r.stats_updated_at || r.created_at,
      })),
    });
  });

  app.get('/api/duty/active-users', requireRpAuth, (_req: AuthedRequest, res: Response) => {
    const rows = db
      .prepare(
        "SELECT id, rp_name, rank, station, clocked_in_at FROM users WHERE clocked_in = 1 AND deleted_at = '' ORDER BY clocked_in_at DESC"
      )
      .all() as Array<{
      id: string;
      rp_name: string;
      rank: string;
      station: string;
      clocked_in_at: string;
    }>;

    res.json({
      users: rows.map((r) => ({
        id: r.id,
        rpName: r.rp_name,
        rank: r.rank,
        station: r.station,
        clockedInAt: r.clocked_in_at || '',
      })),
    });
  });

  app.get('/api/rp-state', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const row = db
      .prepare('SELECT state_json FROM rp_states WHERE user_id = ?')
      .get(req.rpUser!.id) as { state_json: string } | undefined;

    if (!row) {
      res.json({ state: null });
      return;
    }
    try {
      res.json({ state: JSON.parse(row.state_json) });
    } catch {
      res.json({ state: null });
    }
  });

  app.put('/api/rp-state', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as { state?: unknown };
    if (!body || typeof body.state !== 'object' || body.state === null || Array.isArray(body.state)) {
      res.status(400).json({ error: 'Ungültige Einsatzdaten' });
      return;
    }
    const serialized = JSON.stringify(body.state);
    if (serialized.length > 220_000) {
      res.status(413).json({ error: 'Datenpaket zu groß' });
      return;
    }
    const updatedAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO rp_states (user_id, state_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`
    ).run(req.rpUser!.id, serialized, updatedAt);

    res.json({ ok: true, updatedAt });
  });

  app.get('/api/users/directory', requireRpAuth, (_req: AuthedRequest, res: Response) => {
    const rows = db
      .prepare(
        "SELECT id, rp_name, rank, station, role, clocked_in, clocked_in_at, created_at FROM users WHERE deleted_at = '' ORDER BY clocked_in DESC, rp_name ASC"
      )
      .all() as Array<{
      id: string;
      rp_name: string;
      rank: string;
      station: string;
      role: string;
      clocked_in: number;
      clocked_in_at: string;
      created_at: string;
    }>;

    res.json({
      users: rows.map((r) => ({
        id: r.id,
        rpName: r.rp_name,
        rank: r.rank,
        station: r.station,
        role: normalizeRole(r.role),
        clockedIn: Boolean(r.clocked_in),
        clockedInAt: r.clocked_in_at || '',
        createdAt: r.created_at,
      })),
    });
  });

  interface VehicleCrewMember {
    id: string;
    userId?: string;
    name: string;
    rank: string;
    source: 'self' | 'assigned';
    joinedAt: string;
  }

  interface VehicleDbRow {
    id: string;
    callsign: string;
    vehicle_type: string;
    station: string;
    crew_size: string;
    status: string;
    crew_json: string;
    created_at: string;
  }

  const parseMaxCrew = (crewSize: string): number => {
    const clean = (crewSize || '').trim();
    const slashMatch = clean.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (slashMatch) {
      const total = Number(slashMatch[1]) + Number(slashMatch[2]);
      return Math.min(20, Math.max(1, total));
    }
    const numMatch = clean.match(/\d+/);
    if (numMatch) {
      return Math.min(20, Math.max(1, Number(numMatch[0])));
    }
    return 6;
  };

  const parseCrewJson = (raw: string): VehicleCrewMember[] => {
    try {
      const parsed = JSON.parse(raw || '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((m): m is VehicleCrewMember => Boolean(m && typeof m.name === 'string' && m.name.trim()))
        .map((m) => ({
          id: typeof m.id === 'string' && m.id ? m.id : `cm_${crypto.randomBytes(6).toString('hex')}`,
          userId: typeof m.userId === 'string' && m.userId ? m.userId : undefined,
          name: String(m.name).trim().slice(0, 80),
          rank: typeof m.rank === 'string' ? m.rank.trim().slice(0, 48) : '',
          source: m.source === 'self' ? 'self' : 'assigned',
          joinedAt: typeof m.joinedAt === 'string' ? m.joinedAt : new Date().toISOString(),
        }));
    } catch {
      return [];
    }
  };

  const mapVehicleRow = (v: VehicleDbRow) => {
    const crew = parseCrewJson(v.crew_json);
    const maxCrew = parseMaxCrew(v.crew_size);
    return {
      id: v.id,
      callsign: v.callsign,
      vehicleType: v.vehicle_type,
      station: v.station,
      crewSize: v.crew_size,
      maxCrew,
      status: v.status,
      crew,
      createdAt: v.created_at,
    };
  };

  const listAllVehicles = () => {
    const rows = db
      .prepare(
        'SELECT id, callsign, vehicle_type, station, crew_size, status, crew_json, created_at FROM vehicles ORDER BY created_at ASC'
      )
      .all() as unknown as VehicleDbRow[];
    return rows.map(mapVehicleRow);
  };

  const getVehicleRowById = (id: string): VehicleDbRow | undefined =>
    db
      .prepare(
        'SELECT id, callsign, vehicle_type, station, crew_size, status, crew_json, created_at FROM vehicles WHERE id = ?'
      )
      .get(id) as unknown as VehicleDbRow | undefined;

  const removePersonFromOtherVehicles = (excludeVehicleId: string, nameLower: string, userId?: string) => {
    const others = db
      .prepare('SELECT id, crew_json FROM vehicles WHERE id != ?')
      .all(excludeVehicleId) as Array<{ id: string; crew_json: string }>;
    const updateStmt = db.prepare('UPDATE vehicles SET crew_json = ? WHERE id = ?');
    for (const row of others) {
      const crew = parseCrewJson(row.crew_json);
      const next = crew.filter((m) => {
        if (userId && m.userId && m.userId === userId) return false;
        return m.name.toLowerCase() !== nameLower;
      });
      if (next.length !== crew.length) {
        updateStmt.run(JSON.stringify(next), row.id);
      }
    }
  };

  app.get('/api/vehicles', requireRpAuth, (_req: AuthedRequest, res: Response) => {
    res.json({ vehicles: listAllVehicles() });
  });

  app.post('/api/vehicles', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const callsign = typeof body.callsign === 'string' ? body.callsign.trim().slice(0, 64) : '';
    const vehicleType = typeof body.vehicleType === 'string' ? body.vehicleType.trim().slice(0, 48) : '';
    const station = typeof body.station === 'string' ? body.station.trim().slice(0, 64) : 'Feuerwache 2';
    const crewSize = typeof body.crewSize === 'string' ? body.crewSize.trim().slice(0, 16) : '1/5';
    const allowedStatus = ['einsatzbereit', 'im_einsatz', 'ausser_dienst'];
    const status = typeof body.status === 'string' && allowedStatus.includes(body.status) ? body.status : 'einsatzbereit';

    if (callsign.length < 2) {
      res.status(400).json({ error: 'Bitte einen gültigen Funkrufnamen (mind. 2 Zeichen) angeben.' });
      return;
    }

    const dup = db
      .prepare('SELECT id FROM vehicles WHERE LOWER(callsign) = LOWER(?)')
      .get(callsign) as { id: string } | undefined;
    if (dup) {
      res.status(409).json({ error: 'Ein Fahrzeug mit diesem Funkrufnamen existiert bereits.' });
      return;
    }

    const id = `veh_${crypto.randomBytes(8).toString('hex')}`;
    const createdAt = new Date().toISOString();
    db.prepare(
      'INSERT INTO vehicles (id, callsign, vehicle_type, station, crew_size, status, crew_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, callsign, vehicleType, station, crewSize, status, '[]', createdAt);

    broadcastEvent({ type: 'vehicles:updated' });
    res.status(201).json({
      vehicle: {
        id,
        callsign,
        vehicleType,
        station,
        crewSize,
        maxCrew: parseMaxCrew(crewSize),
        status,
        crew: [],
        createdAt,
      },
    });
  });

  app.patch('/api/vehicles/:id', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '');
    const existing = getVehicleRowById(targetId);

    if (!existing) {
      res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const callsign =
      typeof body.callsign === 'string' && body.callsign.trim().length >= 2
        ? body.callsign.trim().slice(0, 64)
        : existing.callsign;
    const vehicleType =
      typeof body.vehicleType === 'string' ? body.vehicleType.trim().slice(0, 48) : existing.vehicle_type;
    const station =
      typeof body.station === 'string' ? body.station.trim().slice(0, 64) : existing.station;
    const crewSize =
      typeof body.crewSize === 'string' ? body.crewSize.trim().slice(0, 16) : existing.crew_size;
    const allowedStatus = ['einsatzbereit', 'im_einsatz', 'ausser_dienst'];
    const status =
      typeof body.status === 'string' && allowedStatus.includes(body.status) ? body.status : existing.status;

    const dup = db
      .prepare('SELECT id FROM vehicles WHERE LOWER(callsign) = LOWER(?) AND id != ?')
      .get(callsign, targetId) as { id: string } | undefined;
    if (dup) {
      res.status(409).json({ error: 'Dieser Funkrufname ist bereits einem anderen Fahrzeug zugewiesen.' });
      return;
    }

    db.prepare(
      'UPDATE vehicles SET callsign = ?, vehicle_type = ?, station = ?, crew_size = ?, status = ? WHERE id = ?'
    ).run(callsign, vehicleType, station, crewSize, status, targetId);

    const updated = getVehicleRowById(targetId)!;

    broadcastEvent({ type: 'vehicles:updated' });
    res.json({ vehicle: mapVehicleRow(updated) });
  });

  app.post('/api/vehicles/:id/crew/join', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '');
    const row = getVehicleRowById(targetId);

    if (!row) {
      res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
      return;
    }

    const me = req.rpUser!;
    const crew = parseCrewJson(row.crew_json);
    const maxCrew = parseMaxCrew(row.crew_size);
    const alreadyOnBoard = crew.some(
      (m) => (m.userId && m.userId === me.id) || m.name.toLowerCase() === me.rpName.toLowerCase()
    );
    if (alreadyOnBoard) {
      res.json({ vehicle: mapVehicleRow(row), vehicles: listAllVehicles() });
      return;
    }
    if (crew.length >= maxCrew) {
      res.status(409).json({
        error: `Maximale Besatzung für ${row.callsign} (${crew.length}/${maxCrew}) bereits erreicht.`,
      });
      return;
    }

    removePersonFromOtherVehicles(targetId, me.rpName.toLowerCase(), me.id);

    const nextCrew: VehicleCrewMember[] = [
      ...crew,
      {
        id: `cm_${crypto.randomBytes(6).toString('hex')}`,
        userId: me.id,
        name: me.rpName,
        rank: me.rank || '',
        source: 'self',
        joinedAt: new Date().toISOString(),
      },
    ];

    db.prepare('UPDATE vehicles SET crew_json = ? WHERE id = ?').run(
      JSON.stringify(nextCrew),
      targetId
    );
    const updated = getVehicleRowById(targetId)!;

    broadcastEvent({ type: 'vehicles:updated' });
    res.json({ vehicle: mapVehicleRow(updated), vehicles: listAllVehicles() });
  });

  app.post('/api/vehicles/:id/crew/leave', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '');
    const row = getVehicleRowById(targetId);

    if (!row) {
      res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
      return;
    }

    const me = req.rpUser!;
    const crew = parseCrewJson(row.crew_json);
    const nextCrew = crew.filter(
      (m) => !(m.userId === me.id || m.name.toLowerCase() === me.rpName.toLowerCase())
    );

    db.prepare('UPDATE vehicles SET crew_json = ? WHERE id = ?').run(
      JSON.stringify(nextCrew),
      targetId
    );
    const updated = getVehicleRowById(targetId)!;

    broadcastEvent({ type: 'vehicles:updated' });
    res.json({ vehicle: mapVehicleRow(updated), vehicles: listAllVehicles() });
  });

  app.post('/api/vehicles/:id/crew/assign', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '');
    const row = getVehicleRowById(targetId);

    if (!row) {
      res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const rank = typeof body.rank === 'string' ? body.rank.trim().slice(0, 48) : '';
    const userId =
      typeof body.userId === 'string' && body.userId.trim() ? body.userId.trim().slice(0, 64) : undefined;

    if (name.length < 2) {
      res.status(400).json({ error: 'Bitte einen gültigen Namen zum Zuordnen angeben.' });
      return;
    }

    const crew = parseCrewJson(row.crew_json);
    const maxCrew = parseMaxCrew(row.crew_size);

    const alreadyOnBoard = crew.some(
      (m) => (userId && m.userId && m.userId === userId) || m.name.toLowerCase() === name.toLowerCase()
    );
    if (alreadyOnBoard) {
      res.status(409).json({ error: `${name} ist diesem Fahrzeug bereits zugeordnet.` });
      return;
    }

    if (crew.length >= maxCrew) {
      res.status(409).json({
        error: `Maximale Besatzung für ${row.callsign} (${crew.length}/${maxCrew}) bereits erreicht.`,
      });
      return;
    }

    removePersonFromOtherVehicles(targetId, name.toLowerCase(), userId);

    const nextCrew: VehicleCrewMember[] = [
      ...crew,
      {
        id: `cm_${crypto.randomBytes(6).toString('hex')}`,
        userId,
        name,
        rank,
        source: 'assigned',
        joinedAt: new Date().toISOString(),
      },
    ];

    db.prepare('UPDATE vehicles SET crew_json = ? WHERE id = ?').run(
      JSON.stringify(nextCrew),
      targetId
    );
    const updated = getVehicleRowById(targetId)!;

    broadcastEvent({ type: 'vehicles:updated' });
    res.json({ vehicle: mapVehicleRow(updated), vehicles: listAllVehicles() });
  });

  app.delete('/api/vehicles/:id/crew/:memberId', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '');
    const memberId = String(req.params.memberId || '');
    const row = getVehicleRowById(targetId);

    if (!row) {
      res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
      return;
    }

    const crew = parseCrewJson(row.crew_json);
    const nextCrew = crew.filter((m) => m.id !== memberId);
    db.prepare('UPDATE vehicles SET crew_json = ? WHERE id = ?').run(
      JSON.stringify(nextCrew),
      targetId
    );
    const updated = getVehicleRowById(targetId)!;

    broadcastEvent({ type: 'vehicles:updated' });
    res.json({ vehicle: mapVehicleRow(updated), vehicles: listAllVehicles() });
  });

  app.delete('/api/vehicles/:id', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '');
    const result = db.prepare('DELETE FROM vehicles WHERE id = ?').run(targetId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
      return;
    }
    broadcastEvent({ type: 'vehicles:updated' });
    res.json({ ok: true });
  });

  // Shared AGT personnel roster (never auto-reseeded after deletion)
  interface FirefighterDbRow {
    id: string;
    name: string;
    rank: string;
    station: string;
    g263_valid_until: string;
    last_drill_date: string;
    status: string;
    default_scba_type: string;
    created_at: string;
    updated_at: string;
  }

  const ALLOWED_FF_STATUS = new Set(['ready', 'training', 'locked']);
  const ALLOWED_SCBA_TYPES = new Set(['300_6L', '300_6_8L', '300_2x6L', '200_4L']);

  const mapFirefighterRow = (r: FirefighterDbRow) => ({
    id: r.id,
    ownerId: 'shared',
    name: r.name,
    rank: r.rank,
    station: r.station,
    g263ValidUntil: r.g263_valid_until,
    lastDrillDate: r.last_drill_date,
    status: ALLOWED_FF_STATUS.has(r.status) ? r.status : 'ready',
    defaultScbaType: ALLOWED_SCBA_TYPES.has(r.default_scba_type) ? r.default_scba_type : '300_6L',
  });

  const listAllFirefighters = () => {
    const rows = db
      .prepare(
        'SELECT id, name, rank, station, g263_valid_until, last_drill_date, status, default_scba_type, created_at, updated_at FROM firefighters ORDER BY created_at DESC'
      )
      .all() as unknown as FirefighterDbRow[];
    return rows.map(mapFirefighterRow);
  };

  app.get('/api/firefighters', requireRpAuth, (_req: AuthedRequest, res: Response) => {
    res.json({ firefighters: listAllFirefighters() });
  });

  app.post('/api/firefighters', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rawItems = Array.isArray(body.items) ? body.items : [body];
    if (rawItems.length === 0 || rawItems.length > 50) {
      res.status(400).json({ error: 'Ungültige Anzahl an Einsatzkräften.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const insertStmt = db.prepare(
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
    );

    const createdIds: string[] = [];
    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const name = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : '';
      if (name.length < 2) {
        if (rawItems.length === 1) {
          res.status(400).json({ error: 'Bitte einen gültigen Namen (mind. 2 Zeichen) angeben.' });
          return;
        }
        continue;
      }
      const rawId = typeof item.id === 'string' ? item.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
      const id = rawId || `ff_${crypto.randomBytes(8).toString('hex')}`;
      const rank = typeof item.rank === 'string' && item.rank.trim() ? item.rank.trim().slice(0, 48) : 'Feuerwehrmann';
      const station = typeof item.station === 'string' && item.station.trim() ? item.station.trim().slice(0, 64) : 'Feuerwache 2';
      const g263ValidUntil = typeof item.g263ValidUntil === 'string' && item.g263ValidUntil.trim() ? item.g263ValidUntil.trim().slice(0, 16) : '2027-12-31';
      const lastDrillDate = typeof item.lastDrillDate === 'string' && item.lastDrillDate.trim() ? item.lastDrillDate.trim().slice(0, 16) : '2026-10-01';
      const status = typeof item.status === 'string' && ALLOWED_FF_STATUS.has(item.status) ? item.status : 'ready';
      const defaultScbaType = typeof item.defaultScbaType === 'string' && ALLOWED_SCBA_TYPES.has(item.defaultScbaType) ? item.defaultScbaType : '300_6L';

      insertStmt.run(id, name, rank, station, g263ValidUntil, lastDrillDate, status, defaultScbaType, nowIso, nowIso);
      createdIds.push(id);
    }

    if (createdIds.length === 0) {
      res.status(400).json({ error: 'Keine gültige Einsatzkraft angegeben.' });
      return;
    }

    broadcastEvent({ type: 'firefighters:updated' });
    res.status(201).json({ firefighters: listAllFirefighters() });
  });

  app.put('/api/firefighters/:id', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const existing = db
      .prepare(
        'SELECT id, name, rank, station, g263_valid_until, last_drill_date, status, default_scba_type, created_at, updated_at FROM firefighters WHERE id = ?'
      )
      .get(targetId) as unknown as FirefighterDbRow | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Einsatzkraft nicht gefunden.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const name = typeof body.name === 'string' && body.name.trim().length >= 2 ? body.name.trim().slice(0, 80) : existing.name;
    const rank = typeof body.rank === 'string' && body.rank.trim() ? body.rank.trim().slice(0, 48) : existing.rank;
    const station = typeof body.station === 'string' && body.station.trim() ? body.station.trim().slice(0, 64) : existing.station;
    const g263ValidUntil = typeof body.g263ValidUntil === 'string' && body.g263ValidUntil.trim() ? body.g263ValidUntil.trim().slice(0, 16) : existing.g263_valid_until;
    const lastDrillDate = typeof body.lastDrillDate === 'string' && body.lastDrillDate.trim() ? body.lastDrillDate.trim().slice(0, 16) : existing.last_drill_date;
    const status = typeof body.status === 'string' && ALLOWED_FF_STATUS.has(body.status) ? body.status : existing.status;
    const defaultScbaType = typeof body.defaultScbaType === 'string' && ALLOWED_SCBA_TYPES.has(body.defaultScbaType) ? body.defaultScbaType : existing.default_scba_type;
    const updatedAt = new Date().toISOString();

    db.prepare(
      'UPDATE firefighters SET name = ?, rank = ?, station = ?, g263_valid_until = ?, last_drill_date = ?, status = ?, default_scba_type = ?, updated_at = ? WHERE id = ?'
    ).run(name, rank, station, g263ValidUntil, lastDrillDate, status, defaultScbaType, updatedAt, targetId);

    broadcastEvent({ type: 'firefighters:updated' });
    res.json({ firefighters: listAllFirefighters() });
  });

  app.delete('/api/firefighters', requireRpAuth, (_req: AuthedRequest, res: Response) => {
    db.prepare('DELETE FROM firefighters').run();
    broadcastEvent({ type: 'firefighters:updated' });
    res.json({ ok: true, firefighters: [] });
  });

  app.delete('/api/firefighters/:id', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    db.prepare('DELETE FROM firefighters WHERE id = ?').run(targetId);
    broadcastEvent({ type: 'firefighters:updated' });
    res.json({ ok: true, firefighters: listAllFirefighters() });
  });

  app.get('/api/admin/users', requireRpAuth, requireRpAdmin, (_req: AuthedRequest, res: Response) => {
    const rows = db
      .prepare(
        'SELECT id, rp_name, rank, station, role, clocked_in, clocked_in_at, created_at, deleted_at FROM users ORDER BY created_at ASC'
      )
      .all() as Array<{
      id: string;
      rp_name: string;
      rank: string;
      station: string;
      role: string;
      clocked_in: number;
      clocked_in_at: string;
      created_at: string;
      deleted_at: string;
    }>;

    const mapRow = (r: (typeof rows)[number]) => ({
      id: r.id,
      rpName: r.rp_name,
      rank: r.rank,
      station: r.station,
      role: normalizeRole(r.role),
      clockedIn: Boolean(r.clocked_in),
      clockedInAt: r.clocked_in_at || '',
      createdAt: r.created_at,
      deletedAt: r.deleted_at || '',
    });

    res.json({
      users: rows.filter((r) => !r.deleted_at).map(mapRow),
      deletedUsers: rows.filter((r) => Boolean(r.deleted_at)).map(mapRow),
    });
  });

  app.post('/api/admin/users', requireRpAuth, requireRpAdmin, (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const rpName = typeof body.rpName === 'string' ? body.rpName.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const rank = typeof body.rank === 'string' ? body.rank.trim().slice(0, 48) : '';
    const station = typeof body.station === 'string' ? body.station.trim().slice(0, 64) : '';
    const role: UserRole = body.role === 'admin' ? 'admin' : 'user';

    if (rpName.length < 2 || rpName.length > 64) {
      res.status(400).json({ error: 'RP-Name muss zwischen 2 und 64 Zeichen lang sein.' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Passwort muss mindestens 6 Zeichen lang sein.' });
      return;
    }

    const rpNameLower = rpName.toLowerCase();
    const existing = db
      .prepare('SELECT id FROM users WHERE rp_name_lower = ?')
      .get(rpNameLower) as { id: string } | undefined;

    if (existing) {
      res.status(409).json({ error: 'Dieser RP-Name ist bereits vergeben.' });
      return;
    }

    const id = `rp_${crypto.randomBytes(10).toString('hex')}`;
    const passwordHash = hashPassword(password);
    const createdAt = new Date().toISOString();

    db.prepare(
      'INSERT INTO users (id, rp_name, rp_name_lower, rank, station, role, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, rpName, rpNameLower, rank, station, role, passwordHash, createdAt);

    broadcastEvent({ type: 'users:updated' });
    res.status(201).json({
      user: { id, rpName, rank, station, role, clockedIn: false, clockedInAt: '', createdAt, deletedAt: '' },
    });
  });

  app.patch('/api/admin/users/:id/role', requireRpAuth, requireRpAdmin, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '');
    const body = (req.body || {}) as Record<string, unknown>;
    const nextRole: UserRole = body.role === 'admin' ? 'admin' : 'user';

    const target = db
      .prepare("SELECT id, role FROM users WHERE id = ? AND deleted_at = ''")
      .get(targetId) as { id: string; role: string } | undefined;

    if (!target) {
      res.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }

    if (target.role === 'admin' && nextRole !== 'admin') {
      const adminCount = db
        .prepare("SELECT COUNT(*) as total FROM users WHERE role = 'admin' AND deleted_at = ''")
        .get() as { total: number };
      if (adminCount.total <= 1) {
        res.status(400).json({ error: 'Es muss mindestens ein Administrator bestehen bleiben.' });
        return;
      }
    }

    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(nextRole, targetId);
    broadcastEvent({ type: 'users:updated' });
    res.json({ ok: true, id: targetId, role: nextRole });
  });

  // Soft-delete only: accounts are never permanently destroyed and can always be restored
  app.delete('/api/admin/users/:id', requireRpAuth, requireRpAdmin, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '');
    if (targetId === req.rpUser!.id) {
      res.status(400).json({ error: 'Eigenes Administratorkonto kann nicht deaktiviert werden.' });
      return;
    }

    const deletedAt = new Date().toISOString();
    const result = db
      .prepare("UPDATE users SET deleted_at = ?, clocked_in = 0, clocked_in_at = '' WHERE id = ? AND deleted_at = ''")
      .run(deletedAt, targetId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Benutzer nicht gefunden.' });
      return;
    }
    broadcastEvent({ type: 'users:updated' });
    res.json({ ok: true, deletedAt });
  });

  app.post('/api/admin/users/restore-all', requireRpAuth, requireRpAdmin, (_req: AuthedRequest, res: Response) => {
    const result = db.prepare("UPDATE users SET deleted_at = '' WHERE deleted_at != ''").run();
    broadcastEvent({ type: 'users:updated' });
    res.json({ ok: true, restoredCount: result.changes });
  });

  app.post('/api/admin/users/:id/restore', requireRpAuth, requireRpAdmin, (req: AuthedRequest, res: Response) => {
    const targetId = String(req.params.id || '');
    const result = db
      .prepare("UPDATE users SET deleted_at = '' WHERE id = ? AND deleted_at != ''")
      .run(targetId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Gelöschter Benutzer nicht gefunden.' });
      return;
    }
    broadcastEvent({ type: 'users:updated' });
    res.json({ ok: true, id: targetId });
  });

  const KOELN_WETTER_URL = 'https://data.koeln-wetter.app/PWA_Aktualisierung.php';
  interface KoelnWeatherData {
    station: string;
    sourceUrl: string;
    condition: string;
    temperature: string;
    feelsLike: string;
    humidity: string;
    pressure: string;
    wind: string;
    windGust: string;
    windDirection: string;
    rainRate: string;
    fetchedAtIso: string;
  }

  let weatherCache: { data: KoelnWeatherData; fetchedAtMs: number } | null = null;
  const WEATHER_CACHE_TTL_MS = 2 * 60 * 1000;
  const WEATHER_MIN_REFRESH_MS = 20 * 1000;

  const decodeWeatherText = (raw: string): string =>
    raw
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;|\u00a0/gi, ' ')
      .replace(/&deg;|&#176;/gi, '°')
      .replace(/&auml;/g, 'ä')
      .replace(/&ouml;/g, 'ö')
      .replace(/&uuml;/g, 'ü')
      .replace(/&szlig;/g, 'ß')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();

  const extractByIdText = (html: string, id: string): string => {
    const match = html.match(new RegExp(`id="${id}"[^>]*>([^<]*)<`, 'i'));
    return match?.[1] ? decodeWeatherText(match[1]) : '';
  };

  const extractAttrOnId = (html: string, id: string, attr: string): string => {
    const blockMatch = html.match(new RegExp(`id="${id}"[^>]{0,600}`, 'i'));
    if (!blockMatch) return '';
    const attrMatch = blockMatch[0].match(new RegExp(`${attr}="([^"]*)"`, 'i'));
    return attrMatch?.[1] ? decodeWeatherText(attrMatch[1]) : '';
  };

  const parseKoelnWeatherHtml = (html: string): KoelnWeatherData => {
    const plain = decodeWeatherText(html.replace(/<script[\s\S]*?<\/script>/gi, ' '));
    const condition = extractByIdText(html, 'Transl_Curr') || 'Keine Angabe';
    const temperature =
      extractByIdText(html, 'ttt') || extractAttrOnId(html, 'ttt', 'data-fallback') || '-- °C';
    const feelsMatch = plain.match(/Gefühlte Temperatur\s+([-+]?[0-9.,]+\s*°C)/i);
    const feelsLike = feelsMatch?.[1] ? decodeWeatherText(feelsMatch[1]) : '-- °C';
    const humidity = extractByIdText(html, 'fff') || '-- %';
    const pressure = extractByIdText(html, 'ppp') || '-- hPa';
    const windMatch = plain.match(/Wind\s+([0-9.,]+\s*km\/h(?:\s*\([^)]+\))?)/i);
    const wind = windMatch?.[1] ? decodeWeatherText(windMatch[1]) : '-- km/h';
    const windGust = extractAttrOnId(html, 'ggg', 'data-gust-kmh') || '-- km/h';
    const dirDe = extractAttrOnId(html, 'rrr', 'data-direction-de');
    const dirDeg = extractAttrOnId(html, 'rrr', 'data-direction-deg');
    const windDirection = dirDe ? (dirDeg ? `${dirDe} (${dirDeg})` : dirDe) : '--';
    const rainRate = extractByIdText(html, 'eee') || '0.0 mm/h';

    return {
      station: 'Wetterstation Köln-Süd',
      sourceUrl: 'https://koeln-wetter.app/',
      condition,
      temperature,
      feelsLike,
      humidity,
      pressure,
      wind,
      windGust,
      windDirection,
      rainRate,
      fetchedAtIso: new Date().toISOString(),
    };
  };

  app.get('/api/weather/koeln', async (req: Request, res: Response) => {
    const now = Date.now();
    const force = req.query.force === '1';
    if (weatherCache) {
      const age = now - weatherCache.fetchedAtMs;
      if ((!force && age < WEATHER_CACHE_TTL_MS) || (force && age < WEATHER_MIN_REFRESH_MS)) {
        res.json({ weather: weatherCache.data, cached: true });
        return;
      }
    }

    try {
      const upstream = await fetch(KOELN_WETTER_URL, {
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'User-Agent': 'BF-Koeln-ASU-Wetterabruf/1.0',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!upstream.ok) {
        if (weatherCache) {
          res.json({ weather: weatherCache.data, cached: true, stale: true });
          return;
        }
        res.status(502).json({ error: 'Wetterdaten von koeln-wetter.app aktuell nicht erreichbar.' });
        return;
      }
      const html = await upstream.text();
      const parsed = parseKoelnWeatherHtml(html);
      weatherCache = { data: parsed, fetchedAtMs: now };
      res.json({ weather: parsed, cached: false });
    } catch {
      if (weatherCache) {
        res.json({ weather: weatherCache.data, cached: true, stale: true });
        return;
      }
      res.status(502).json({ error: 'Zeitüberschreitung beim Laden der Kölner Wetterdaten.' });
    }
  });

  const WELT_DEUTSCHLAND_RSS_URLS = [
    'https://www.welt.de/feeds/section/politik/deutschland.rss',
    'https://www.welt.de/feeds/latest.rss',
  ] as const;

  interface WeltNewsItem {
    id: string;
    title: string;
    topic: string;
    description: string;
    link: string;
    category: string;
    pubDateIso: string;
  }

  interface WeltNewsPayload {
    sourceName: string;
    sourceUrl: string;
    fetchedAtIso: string;
    items: WeltNewsItem[];
  }

  let weltNewsCache: { data: WeltNewsPayload; fetchedAtMs: number } | null = null;
  const WELT_NEWS_CACHE_TTL_MS = 3 * 60 * 1000;
  const WELT_NEWS_MIN_REFRESH_MS = 20 * 1000;

  const decodeXmlText = (raw: string): string => {
    const unwrapped = raw.replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1');
    return unwrapped
      .replace(/<[^>]*>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;|&#39;|&#x27;/gi, "'")
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&#(\d+);/g, (_m, dec) => {
        const code = Number(dec);
        return Number.isFinite(code) && code > 0 && code < 0x10ffff
          ? String.fromCodePoint(code)
          : '';
      })
      .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const code = parseInt(hex, 16);
        return Number.isFinite(code) && code > 0 && code < 0x10ffff
          ? String.fromCodePoint(code)
          : '';
      })
      .replace(/\s+/g, ' ')
      .trim();
  };

  const extractXmlTag = (block: string, tagName: string): string => {
    const escapedTag = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`<${escapedTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escapedTag}>`, 'i');
    const match = block.match(regex);
    return match?.[1] ? decodeXmlText(match[1]) : '';
  };

  const parseWeltRssXml = (xml: string): WeltNewsItem[] => {
    const itemBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
    const results: WeltNewsItem[] = [];
    const seenLinks = new Set<string>();

    for (const block of itemBlocks) {
      const title = extractXmlTag(block, 'title');
      const link = extractXmlTag(block, 'link');
      if (!title || !link || !link.startsWith('https://www.welt.de/')) continue;
      if (seenLinks.has(link)) continue;
      seenLinks.add(link);

      const guid = extractXmlTag(block, 'guid') || link;
      const topic = extractXmlTag(block, 'welt:topic');
      const description = extractXmlTag(block, 'description').slice(0, 220);
      const category = extractXmlTag(block, 'category') || 'Deutschland';
      const rawPubDate =
        extractXmlTag(block, 'pubDate') || extractXmlTag(block, 'dcterms:lastModified');
      const parsedDate = rawPubDate ? new Date(rawPubDate) : null;
      const pubDateIso =
        parsedDate && Number.isFinite(parsedDate.getTime())
          ? parsedDate.toISOString()
          : new Date().toISOString();

      results.push({
        id: guid.slice(0, 120),
        title: title.slice(0, 200),
        topic: topic.slice(0, 80),
        description,
        link,
        category: category.slice(0, 48),
        pubDateIso,
      });

      if (results.length >= 12) break;
    }

    return results;
  };

  app.get('/api/news/welt', async (req: Request, res: Response) => {
    const now = Date.now();
    const force = req.query.force === '1';
    if (weltNewsCache) {
      const age = now - weltNewsCache.fetchedAtMs;
      if ((!force && age < WELT_NEWS_CACHE_TTL_MS) || (force && age < WELT_NEWS_MIN_REFRESH_MS)) {
        res.json({ news: weltNewsCache.data, cached: true });
        return;
      }
    }

    for (const feedUrl of WELT_DEUTSCHLAND_RSS_URLS) {
      try {
        const upstream = await fetch(feedUrl, {
          headers: {
            Accept: 'application/rss+xml, application/xml, text/xml;q=0.9',
            'User-Agent': 'BF-Koeln-ASU-News/1.0',
          },
          signal: AbortSignal.timeout(6000),
        });
        if (!upstream.ok) continue;
        const xml = await upstream.text();
        const items = parseWeltRssXml(xml);
        if (items.length === 0) continue;

        const payload: WeltNewsPayload = {
          sourceName: 'WELT · Deutschland',
          sourceUrl: 'https://www.welt.de/',
          fetchedAtIso: new Date().toISOString(),
          items,
        };
        weltNewsCache = { data: payload, fetchedAtMs: now };
        res.json({ news: payload, cached: false });
        return;
      } catch {
        // try next fallback feed URL
      }
    }

    if (weltNewsCache) {
      res.json({ news: weltNewsCache.data, cached: true, stale: true });
      return;
    }
    res.status(502).json({ error: 'Nachrichten von welt.de aktuell nicht erreichbar.' });
  });

  // Watch Roster (Wacheinteilung Organigramm nach FwDV 3 / FwDV 100)
  const buildWatchRosterPayload = () => {
    const metaWatchGroup = db
      .prepare("SELECT value FROM app_meta WHERE key = 'watch_roster_group'")
      .get() as { value: string } | undefined;
    const metaShiftLabel = db
      .prepare("SELECT value FROM app_meta WHERE key = 'watch_roster_shift'")
      .get() as { value: string } | undefined;
    const metaGroupMode = db
      .prepare("SELECT value FROM app_meta WHERE key = 'watch_roster_mode'")
      .get() as { value: string } | undefined;
    const metaUpdatedAt = db
      .prepare("SELECT value FROM app_meta WHERE key = 'watch_roster_updated_at'")
      .get() as { value: string } | undefined;

    const rows = db
      .prepare(
        'SELECT slot_id, user_id, name, rank, note, updated_at, updated_by FROM watch_roster_slots'
      )
      .all() as Array<{
      slot_id: string;
      user_id: string;
      name: string;
      rank: string;
      note: string;
      updated_at: string;
      updated_by: string;
    }>;

    const assignments: Record<
      string,
      {
        slotId: string;
        userId: string;
        name: string;
        rank: string;
        note: string;
        updatedAt: string;
        updatedBy: string;
      }
    > = {};
    for (const r of rows) {
      if (!r.name.trim()) continue;
      assignments[r.slot_id] = {
        slotId: r.slot_id,
        userId: r.user_id,
        name: r.name,
        rank: r.rank,
        note: r.note,
        updatedAt: r.updated_at,
        updatedBy: r.updated_by,
      };
    }

    return {
      watchGroup: metaWatchGroup?.value || '1. Wachabteilung',
      shiftLabel: metaShiftLabel?.value || '24-Stunden-Dienst · Feuerwache 2',
      groupMode: metaGroupMode?.value === 'gruppe' ? 'gruppe' : 'staffel',
      assignments,
      updatedAt: metaUpdatedAt?.value || '',
    };
  };

  app.get('/api/watch-roster', requireRpAuth, (_req: AuthedRequest, res: Response) => {
    res.json({ roster: buildWatchRosterPayload() });
  });

  app.put('/api/watch-roster/slot', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const slotId = typeof body.slotId === 'string' ? body.slotId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
    const userId = typeof body.userId === 'string' ? body.userId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : '';
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const rank = typeof body.rank === 'string' ? body.rank.trim().slice(0, 48) : '';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 100) : '';

    if (!slotId) {
      res.status(400).json({ error: 'Ungültige Position.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const actorName = req.rpUser?.rpName || 'System';

    if (!name) {
      db.prepare('DELETE FROM watch_roster_slots WHERE slot_id = ?').run(slotId);
    } else {
      db.prepare(
        `INSERT INTO watch_roster_slots (slot_id, user_id, name, rank, note, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(slot_id) DO UPDATE SET
           user_id = excluded.user_id,
           name = excluded.name,
           rank = excluded.rank,
           note = excluded.note,
           updated_at = excluded.updated_at,
           updated_by = excluded.updated_by`
      ).run(slotId, userId, name, rank, note, nowIso, actorName);
    }

    db.prepare(
      "INSERT INTO app_meta (key, value) VALUES ('watch_roster_updated_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run(nowIso);

    broadcastEvent({ type: 'watch_roster:updated' });
    res.json({ roster: buildWatchRosterPayload() });
  });

  app.put('/api/watch-roster/meta', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const upsertMeta = db.prepare(
      'INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );

    if (typeof body.watchGroup === 'string' && body.watchGroup.trim()) {
      upsertMeta.run('watch_roster_group', body.watchGroup.trim().slice(0, 64));
    }
    if (typeof body.shiftLabel === 'string' && body.shiftLabel.trim()) {
      upsertMeta.run('watch_roster_shift', body.shiftLabel.trim().slice(0, 80));
    }
    if (body.groupMode === 'staffel' || body.groupMode === 'gruppe') {
      upsertMeta.run('watch_roster_mode', body.groupMode);
    }
    upsertMeta.run('watch_roster_updated_at', nowIso);

    broadcastEvent({ type: 'watch_roster:updated' });
    res.json({ roster: buildWatchRosterPayload() });
  });

  app.delete('/api/watch-roster', requireRpAuth, (_req: AuthedRequest, res: Response) => {
    const nowIso = new Date().toISOString();
    db.prepare('DELETE FROM watch_roster_slots').run();
    db.prepare(
      "INSERT INTO app_meta (key, value) VALUES ('watch_roster_updated_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run(nowIso);
    broadcastEvent({ type: 'watch_roster:updated' });
    res.json({ roster: buildWatchRosterPayload() });
  });

  interface ChatMessageRecord {
    id: string;
    senderId: string;
    senderName: string;
    senderRank: string;
    text: string;
    createdAt: string;
  }

  const loadRecentChatMessages = (): ChatMessageRecord[] => {
    const rows = db
      .prepare(
        'SELECT id, sender_id, sender_name, sender_rank, text, created_at FROM chat_messages ORDER BY created_at DESC LIMIT 100'
      )
      .all() as Array<{
      id: string;
      sender_id: string;
      sender_name: string;
      sender_rank: string;
      text: string;
      created_at: string;
    }>;

    return rows.reverse().map((r) => ({
      id: r.id,
      senderId: r.sender_id,
      senderName: r.sender_name,
      senderRank: r.sender_rank,
      text: r.text,
      createdAt: r.created_at,
    }));
  };

  const insertChatMessage = (
    senderId: string,
    senderName: string,
    senderRank: string,
    rawText: string
  ): ChatMessageRecord => {
    const id = `msg_${crypto.randomBytes(10).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const text = rawText.trim().slice(0, 500);
    db.prepare(
      'INSERT INTO chat_messages (id, sender_id, sender_name, sender_rank, text, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, senderId, senderName, senderRank, text, createdAt);

    // Keep table bounded to 250 newest messages
    db.exec(
      'DELETE FROM chat_messages WHERE id NOT IN (SELECT id FROM chat_messages ORDER BY created_at DESC LIMIT 250)'
    );

    return { id, senderId, senderName, senderRank, text, createdAt };
  };

  app.get('/api/chat', requireRpAuth, (_req: AuthedRequest, res: Response) => {
    res.json({ messages: loadRecentChatMessages() });
  });

  app.post('/api/chat', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ error: 'Nachricht darf nicht leer sein.' });
      return;
    }
    const message = insertChatMessage(
      req.rpUser!.id,
      req.rpUser!.rpName,
      req.rpUser!.rank,
      text
    );
    broadcastEvent({ type: 'chat:message', message });
    res.status(201).json({ message });
  });

  app.delete('/api/chat', requireRpAuth, (req: AuthedRequest, res: Response) => {
    db.exec('DELETE FROM chat_messages');
    broadcastEvent({ type: 'chat:cleared', clearedBy: req.rpUser!.rpName });
    res.json({ ok: true });
  });

  // Leitstelle & Funkmeldeempfänger (FME) Dispatch API
  interface DispatchVehicleSnapshot {
    vehicleId: string;
    callsign: string;
    vehicleType: string;
    station: string;
  }

  interface DispatchRecipient {
    userId?: string;
    name: string;
    rank: string;
    vehicleId: string;
    vehicleCallsign: string;
  }

  interface DispatchAck {
    userId: string;
    name: string;
    rank: string;
    ackedAt: string;
  }

  interface DispatchAlarmDbRow {
    id: string;
    alarm_number: string;
    keyword: string;
    location: string;
    details: string;
    radio_channel: string;
    priority: string;
    status: string;
    dispatched_by_id: string;
    dispatched_by_name: string;
    dispatched_by_rank: string;
    vehicles_json: string;
    recipients_json: string;
    acks_json: string;
    created_at: string;
    closed_at: string;
  }

  const safeParseJsonArray = <T,>(raw: string): T[] => {
    try {
      const parsed = JSON.parse(raw || '[]');
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  };

  const mapDispatchAlarmRow = (r: DispatchAlarmDbRow) => ({
    id: r.id,
    alarmNumber: r.alarm_number,
    keyword: r.keyword,
    location: r.location,
    details: r.details,
    radioChannel: r.radio_channel,
    priority: r.priority === 'info' ? ('info' as const) : ('sosi' as const),
    status: r.status === 'closed' ? ('closed' as const) : ('active' as const),
    dispatchedById: r.dispatched_by_id,
    dispatchedByName: r.dispatched_by_name,
    dispatchedByRank: r.dispatched_by_rank,
    vehicles: safeParseJsonArray<DispatchVehicleSnapshot>(r.vehicles_json),
    recipients: safeParseJsonArray<DispatchRecipient>(r.recipients_json),
    acks: safeParseJsonArray<DispatchAck>(r.acks_json),
    createdAt: r.created_at,
    closedAt: r.closed_at || '',
  });

  const getDispatchAlarmById = (id: string): DispatchAlarmDbRow | undefined =>
    db
      .prepare('SELECT * FROM dispatch_alarms WHERE id = ?')
      .get(id) as unknown as DispatchAlarmDbRow | undefined;

  const listRecentDispatchAlarms = () => {
    const rows = db
      .prepare('SELECT * FROM dispatch_alarms ORDER BY created_at DESC LIMIT 40')
      .all() as unknown as DispatchAlarmDbRow[];
    return rows.map(mapDispatchAlarmRow);
  };

  app.get('/api/dispatch/alarms', requireRpAuth, (_req: AuthedRequest, res: Response) => {
    res.json({ alarms: listRecentDispatchAlarms() });
  });

  app.post('/api/dispatch/alarms', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const keyword = typeof body.keyword === 'string' ? body.keyword.trim().slice(0, 120) : '';
    const location = typeof body.location === 'string' ? body.location.trim().slice(0, 160) : '';
    const details = typeof body.details === 'string' ? body.details.trim().slice(0, 500) : '';
    const radioChannel =
      typeof body.radioChannel === 'string' && body.radioChannel.trim()
        ? body.radioChannel.trim().slice(0, 64)
        : 'TMO Köln 1 / DMO 310';
    const priority = body.priority === 'info' ? 'info' : 'sosi';
    const setVehiclesToInUse = body.setVehiclesToInUse !== false;
    const rawVehicleIds = Array.isArray(body.vehicleIds) ? body.vehicleIds : [];
    const vehicleIds = Array.from(
      new Set(
        rawVehicleIds
          .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          .map((v) => v.trim())
      )
    ).slice(0, 25);

    if (keyword.length < 2) {
      res.status(400).json({ error: 'Bitte ein gültiges Einsatzstichwort angeben.' });
      return;
    }
    if (location.length < 2) {
      res.status(400).json({ error: 'Bitte einen Einsatzort bzw. ein Objekt angeben.' });
      return;
    }
    if (vehicleIds.length === 0) {
      res.status(400).json({ error: 'Bitte mindestens ein Fahrzeug für die Alarmierung auswählen.' });
      return;
    }

    const activeUsersRows = db
      .prepare("SELECT id, rp_name_lower FROM users WHERE deleted_at = ''")
      .all() as Array<{ id: string; rp_name_lower: string }>;
    const userIdByLowerName = new Map(activeUsersRows.map((u) => [u.rp_name_lower, u.id]));

    const selectedVehicles: DispatchVehicleSnapshot[] = [];
    const recipients: DispatchRecipient[] = [];
    const recipientDedup = new Set<string>();
    const targetUserIds = new Set<string>();
    const targetNamesLower = new Set<string>();

    for (const vehId of vehicleIds) {
      const row = getVehicleRowById(vehId);
      if (!row) continue;

      selectedVehicles.push({
        vehicleId: row.id,
        callsign: row.callsign,
        vehicleType: row.vehicle_type,
        station: row.station,
      });

      const crew = parseCrewJson(row.crew_json);
      for (const member of crew) {
        const lowerName = member.name.trim().toLowerCase();
        const resolvedUserId = member.userId || userIdByLowerName.get(lowerName);
        const dedupKey = resolvedUserId ? `u:${resolvedUserId}` : `n:${lowerName}`;
        if (!recipientDedup.has(dedupKey)) {
          recipientDedup.add(dedupKey);
          recipients.push({
            userId: resolvedUserId,
            name: member.name,
            rank: member.rank || '',
            vehicleId: row.id,
            vehicleCallsign: row.callsign,
          });
        }
        if (resolvedUserId) targetUserIds.add(resolvedUserId);
        if (lowerName) targetNamesLower.add(lowerName);
      }

      if (setVehiclesToInUse && row.status !== 'im_einsatz') {
        db.prepare('UPDATE vehicles SET status = ? WHERE id = ?').run('im_einsatz', row.id);
      }
    }

    if (selectedVehicles.length === 0) {
      res.status(404).json({ error: 'Keines der ausgewählten Fahrzeuge wurde gefunden.' });
      return;
    }

    const now = new Date();
    const createdAt = now.toISOString();
    const id = `alm_${crypto.randomBytes(8).toString('hex')}`;
    const bp = getBerlinParts(now);
    const alarmNumber = `LST-${bp.year}${String(bp.month).padStart(2, '0')}${String(bp.day).padStart(
      2,
      '0'
    )}-${String(bp.hour).padStart(2, '0')}${String(bp.minute).padStart(2, '0')}`;

    const dispatcher = req.rpUser!;
    db.prepare(
      `INSERT INTO dispatch_alarms (
        id, alarm_number, keyword, location, details, radio_channel, priority, status,
        dispatched_by_id, dispatched_by_name, dispatched_by_rank,
        vehicles_json, recipients_json, acks_json, created_at, closed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, '[]', ?, '')`
    ).run(
      id,
      alarmNumber,
      keyword,
      location,
      details,
      radioChannel,
      priority,
      dispatcher.id,
      dispatcher.rpName,
      dispatcher.rank || '',
      JSON.stringify(selectedVehicles),
      JSON.stringify(recipients),
      createdAt
    );

    // Keep table bounded to last 80 dispatch alarms
    db.exec(
      'DELETE FROM dispatch_alarms WHERE id NOT IN (SELECT id FROM dispatch_alarms ORDER BY created_at DESC LIMIT 80)'
    );

    const createdRow = getDispatchAlarmById(id)!;
    const alarm = mapDispatchAlarmRow(createdRow);

    if (setVehiclesToInUse) {
      broadcastEvent({ type: 'vehicles:updated' });
    }
    broadcastEvent({ type: 'dispatch:updated' });

    const deliveredOnlineCount = sendEventToMatchingUsers(targetUserIds, targetNamesLower, {
      type: 'dispatch:fme',
      alarm,
    });

    res.status(201).json({ alarm, deliveredOnlineCount });
  });

  app.post('/api/dispatch/alarms/:id/ack', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const alarmId = String(req.params.id || '');
    const row = getDispatchAlarmById(alarmId);
    if (!row) {
      res.status(404).json({ error: 'Einsatzalarm nicht gefunden.' });
      return;
    }

    const me = req.rpUser!;
    const acks = safeParseJsonArray<DispatchAck>(row.acks_json);
    const alreadyAcked = acks.some(
      (a) => a.userId === me.id || a.name.toLowerCase() === me.rpName.toLowerCase()
    );

    if (!alreadyAcked) {
      acks.push({
        userId: me.id,
        name: me.rpName,
        rank: me.rank || '',
        ackedAt: new Date().toISOString(),
      });
      db.prepare('UPDATE dispatch_alarms SET acks_json = ? WHERE id = ?').run(
        JSON.stringify(acks),
        alarmId
      );
      broadcastEvent({ type: 'dispatch:updated' });
    }

    const updated = getDispatchAlarmById(alarmId)!;
    res.json({ alarm: mapDispatchAlarmRow(updated) });
  });

  app.post('/api/dispatch/alarms/:id/close', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const alarmId = String(req.params.id || '');
    const row = getDispatchAlarmById(alarmId);
    if (!row) {
      res.status(404).json({ error: 'Einsatzalarm nicht gefunden.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const resetVehiclesToFree = body.resetVehiclesToFree !== false;
    const closedAt = new Date().toISOString();

    db.prepare("UPDATE dispatch_alarms SET status = 'closed', closed_at = ? WHERE id = ?").run(
      closedAt,
      alarmId
    );

    if (resetVehiclesToFree) {
      const alarmVehicles = safeParseJsonArray<DispatchVehicleSnapshot>(row.vehicles_json);
      const updateVeh = db.prepare(
        "UPDATE vehicles SET status = 'einsatzbereit' WHERE id = ? AND status = 'im_einsatz'"
      );
      let anyUpdated = false;
      for (const v of alarmVehicles) {
        const result = updateVeh.run(v.vehicleId);
        if (result.changes > 0) anyUpdated = true;
      }
      if (anyUpdated) {
        broadcastEvent({ type: 'vehicles:updated' });
      }
    }

    broadcastEvent({ type: 'dispatch:updated' });
    const updated = getDispatchAlarmById(alarmId)!;
    res.json({ alarm: mapDispatchAlarmRow(updated) });
  });

  app.delete('/api/dispatch/alarms/:id', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const alarmId = String(req.params.id || '');
    const result = db.prepare('DELETE FROM dispatch_alarms WHERE id = ?').run(alarmId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Einsatzalarm nicht gefunden.' });
      return;
    }
    broadcastEvent({ type: 'dispatch:updated' });
    res.json({ ok: true });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API-Endpunkt nicht gefunden' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname === '/ws/chat') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  wss.on('connection', (ws) => {
    const authTimer = setTimeout(() => {
      if (!authedChatSockets.has(ws) && ws.readyState === WebSocket.OPEN) {
        ws.close(4001, 'Auth timeout');
      }
    }, 8000);

    ws.on('message', (rawData) => {
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(rawData.toString()) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!parsed || typeof parsed.type !== 'string') return;

      if (parsed.type === 'auth') {
        const token = typeof parsed.token === 'string' ? parsed.token.trim() : '';
        const payload = verifyToken(token);
        if (!payload) {
          ws.close(4001, 'Unauthorized');
          return;
        }
        const row = db
          .prepare("SELECT id, rp_name, rank FROM users WHERE id = ? AND deleted_at = ''")
          .get(payload.uid) as { id: string; rp_name: string; rank: string } | undefined;
        if (!row) {
          ws.close(4001, 'Unauthorized');
          return;
        }
        clearTimeout(authTimer);
        authedChatSockets.set(ws, {
          id: row.id,
          rpName: row.rp_name,
          rank: row.rank,
        });
        ws.send(JSON.stringify({ type: 'chat:init', messages: loadRecentChatMessages() }));
        return;
      }

      const sender = authedChatSockets.get(ws);
      if (!sender) {
        ws.close(4001, 'Unauthorized');
        return;
      }

      if (parsed.type === 'chat:send') {
        const text = typeof parsed.text === 'string' ? parsed.text.trim() : '';
        if (!text) return;
        const message = insertChatMessage(sender.id, sender.rpName, sender.rank, text);
        broadcastEvent({ type: 'chat:message', message });
      } else if (parsed.type === 'chat:clear') {
        db.exec('DELETE FROM chat_messages');
        broadcastEvent({ type: 'chat:cleared', clearedBy: sender.rpName });
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimer);
      authedChatSockets.delete(ws);
    });

    ws.on('error', () => {
      clearTimeout(authTimer);
      authedChatSockets.delete(ws);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Florian ASÜ Server läuft auf Port ${PORT}`);
  });
}

void startServer();
