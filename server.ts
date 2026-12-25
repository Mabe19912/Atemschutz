import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { pool } from './src/db/index.ts';
import { getStore, isStoreInitialized } from './src/db/store.ts';
import type {
  AppStore,
  ChatMessageRow,
  DefaultVehicleSeed,
  DispatchAlarmRow,
  FirefighterRow,
  UserRow,
  VehicleRow,
} from './src/db/types.ts';
import { verifyFirebaseBearerToken } from './src/middleware/auth.ts';
import {
  createDefaultOrganigrammState,
  EMPTY_ORG_CONTACT,
  type OrganigrammState,
  type OrgContactInfo,
} from './src/data/organigrammData.ts';
import {
  createDefaultUkkOrganigrammState,
  type UkkOrganigrammState,
  type UkkOrgBlock,
} from './src/data/ukkOrganigrammData.ts';
import {
  createDefaultDutySchedule,
  DUTY_WEEKDAYS,
  isValidDutyShiftId,
  type DutyOrg,
  type DutyScheduleAssignment,
  type DutyScheduleState,
} from './src/data/dutyScheduleData.ts';
import type {
  ArchivedIncidentRecord,
  Incident,
  IncidentLog,
  OpenIncidentSession,
  SharedAsuState,
  Squad,
} from './src/types/asu.ts';
import {
  TRAINING_ROOMS,
  isTrainingRoomId,
  type TrainingRoomChatMessage,
  type TrainingRoomId,
  type TrainingRoomParticipant,
  type TrainingRoomSnapshot,
  type TrainingRoomSummary,
} from './src/types/trainingRooms.ts';
import {
  APPLICANT_EXAM_ID,
  APPLICANT_EXAM_RD_ID,
  canManageAdminRoles,
  createDefaultApplicantExam,
  createDefaultApplicantRdExam,
  createDefaultExams,
  createDefaultSg1Repository,
  getApplicantExamTrack,
  getRoleTier,
  hasApplicantReviewAccess,
  hasExamArchiveAccess,
  hasSg1Access,
  hasSg2Access,
  hasSg3Access,
  isAdminOrHigher,
  isApplicantExamDef,
  isApplicantExamId,
  isOwnerRole,
  isRdOrg,
  MAX_SUPERADMINS,
  normalizeUserOrg,
  normalizeUserRole,
  parseStrictUserOrg,
  type ApplicantTrack,
  type UserOrg,
  type ExamAnswerRecord,
  type ExamArchiveEntry,
  type ExamArchiveQuestionResult,
  type ExamArchiveResult,
  type ExamDefinition,
  type ExamQuestion,
  type ExamSubmission,
  type ExamSubmissionStatus,
  type OwnerBroadcastMessage,
  type Sg1FileItem,
  type Sg1Folder,
  type Sg1ListRecord,
  type Sg1ListSourceType,
  type Sg1ListsState,
  type Sg1RepositoryState,
  type Sg1TickerCategory,
  type Sg1TickerEntry,
  type Sg1TickerState,
  type SgMembership,
  type TrainingTickerDepartment,
  type TrainingTickerEntry,
  type TrainingTickerState,
  type UserRole,
} from './src/types/sg1AndExams.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const ROOT_DIR = import.meta.dirname;
const SG1_FILES_DIR = path.resolve(ROOT_DIR, 'server-assets', 'sg1-files');
const SG1_REPO_META_KEY = 'sg1_file_repository';
const SG1_LISTS_META_KEY = 'sg1_lists_v1';
const SG1_TICKER_META_KEY = 'sg1_ticker_state';
const TRAINING_TICKER_META_KEY = 'login_training_ticker_v1';
const OWNER_BROADCAST_META_KEY = 'owner_live_broadcast';
const OWNER_BROADCAST_DURATION_MS = 60_000;
const EXAMS_DEF_META_KEY = 'bf_exams_definitions';
const EXAMS_SUBMISSIONS_META_KEY = 'bf_exams_submissions';
const EXAM_ARCHIVE_META_KEY = 'bf_exam_archive_entries';
const SG_TODOS_META_KEY = 'bf_sg_todos_v1';
const FIREFIGHTER_SACHGEBIETE_META_KEY = 'firefighter_sachgebiete_v1';
const USER_SG_MEMBERSHIPS_META_KEY = 'user_sg_memberships_v1';
const SERVER_BOOT_VERSION = `v_${Date.now().toString(36)}`;

type VehicleStatus = 'einsatzbereit' | 'im_einsatz' | 'ausser_dienst';

interface VehicleCrewMember {
  id: string;
  userId?: string;
  name: string;
  rank: string;
  role: string;
  joinedAt: string;
}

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

interface AuthedRpUser {
  id: string;
  rpName: string;
  serviceNumber: string;
  rank: string;
  station: string;
  role: UserRole;
  sgMemberships: SgMembership[];
  org: UserOrg;
  isTemporary: boolean;
  applicantTrack?: ApplicantTrack;
  clockedIn: boolean;
  clockedInAt: string;
}

interface AuthedRequest extends Request {
  rpUser?: AuthedRpUser;
  rpToken?: string;
  rpSessionJti?: string;
}

const ALLOWED_VEHICLE_STATUS = new Set<string>(['einsatzbereit', 'im_einsatz', 'ausser_dienst']);
const ALLOWED_FF_STATUS = new Set<string>(['ready', 'training', 'locked']);
const ALLOWED_SCBA_TYPES = new Set<string>(['300_6L', '300_2x6L', '300_6_8L', '200_4L']);

const DEFAULT_USER_VEHICLES: DefaultVehicleSeed[] = [
  { id: 'veh_fk2_hlf1', callsign: 'Florian Köln 2 HLF 1', vehicleType: 'HLF', station: 'Feuerwache 2', crewSize: '1/5' },
  { id: 'veh_fk2_hlf2', callsign: 'Florian Köln 2 HLF 2', vehicleType: 'HLF', station: 'Feuerwache 2', crewSize: '1/5' },
  { id: 'veh_fk2_tlf3000_1', callsign: 'Florian Köln 2 TLF3000 1', vehicleType: 'TLF 3000', station: 'Feuerwache 2', crewSize: '1/2' },
  { id: 'veh_fk2_elw1_1', callsign: 'Florian Köln 2 ELW 1.1', vehicleType: 'ELW 1', station: 'Feuerwache 2', crewSize: '1/3' },
  { id: 'veh_fk2_elw2_1', callsign: 'Florian Köln 2 ELW 2.1', vehicleType: 'ELW 2', station: 'Feuerwache 2', crewSize: '1/5' },
  { id: 'veh_fk2_dlk23_1', callsign: 'Florian Köln 2 DLk 23 1', vehicleType: 'DLK 23/12', station: 'Feuerwache 2', crewSize: '1/2' },
];

async function ensureStore(): Promise<AppStore> {
  return getStore(DEFAULT_USER_VEHICLES);
}

const USER_ORGS_META_KEY = 'user_orgs';
const FIREFIGHTER_ORGS_META_KEY = 'firefighter_orgs';
const USER_RD_PROFILES_META_KEY = 'user_rd_profiles';
const FIREFIGHTER_RD_PROFILES_META_KEY = 'firefighter_rd_profiles';
const USER_TOKEN_INVALID_BEFORE_META_KEY = 'user_token_invalid_before';
const USER_SERVICE_NUMBERS_META_KEY = 'user_service_numbers';
const USER_TEMPORARY_ACCOUNTS_META_KEY = 'user_temporary_accounts';
const USER_APPLICANT_TRACKS_META_KEY = 'user_applicant_tracks';
let userInvalidBeforeCache: Record<string, number> | null = null;

interface StoredRdProfile {
  rdPrimaryQualification: string;
  rdQualifications: string[];
  rdTrainingValidUntil: string;
  lastRdTrainingDate: string;
}

function sanitizeServiceNumber(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[^A-Za-z0-9._/\-\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
}

async function loadUserServiceNumbers(): Promise<Record<string, string>> {
  const store = await ensureStore();
  const raw = await store.getMeta(USER_SERVICE_NUMBERS_META_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const cleaned = sanitizeServiceNumber(v);
      if (cleaned) out[k] = cleaned;
    }
    return out;
  } catch {
    return {};
  }
}

async function saveUserServiceNumber(userId: string, serviceNumber: string): Promise<void> {
  const store = await ensureStore();
  const current = await loadUserServiceNumbers();
  const cleaned = sanitizeServiceNumber(serviceNumber);
  if (cleaned) {
    current[userId] = cleaned;
  } else {
    delete current[userId];
  }
  await store.setMeta(USER_SERVICE_NUMBERS_META_KEY, JSON.stringify(current));
}

async function loadTemporaryAccountsMap(): Promise<Record<string, boolean>> {
  const store = await ensureStore();
  const raw = await store.getMeta(USER_TEMPORARY_ACCOUNTS_META_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (v === true) out[k] = true;
    }
    return out;
  } catch {
    return {};
  }
}

async function setUserTemporaryFlag(userId: string, isTemporary: boolean): Promise<void> {
  const store = await ensureStore();
  const current = await loadTemporaryAccountsMap();
  if (isTemporary) {
    current[userId] = true;
  } else {
    delete current[userId];
  }
  await store.setMeta(USER_TEMPORARY_ACCOUNTS_META_KEY, JSON.stringify(current));
}

function parseApplicantTrack(raw: unknown): ApplicantTrack | null {
  return raw === 'dual' || raw === 'rettungsdienst' ? raw : null;
}

async function loadApplicantTracksMap(): Promise<Record<string, ApplicantTrack>> {
  const store = await ensureStore();
  const raw = await store.getMeta(USER_APPLICANT_TRACKS_META_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, ApplicantTrack> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const t = parseApplicantTrack(v);
      if (t) out[k] = t;
    }
    return out;
  } catch {
    return {};
  }
}

async function saveUserApplicantTrack(
  userId: string,
  track: ApplicantTrack | null
): Promise<void> {
  const store = await ensureStore();
  const current = await loadApplicantTracksMap();
  if (track) {
    current[userId] = track;
  } else {
    delete current[userId];
  }
  await store.setMeta(USER_APPLICANT_TRACKS_META_KEY, JSON.stringify(current));
}

function isTemporaryAllowedApiRequest(method: string, pathStr: string): boolean {
  const m = method.toUpperCase();
  if (m === 'GET' && pathStr === '/api/auth/me') return true;
  if (m === 'POST' && pathStr === '/api/auth/logout') return true;
  if (m === 'GET' && pathStr === '/api/exams') return true;
  if (m === 'GET' && pathStr === '/api/exams/my-submissions') return true;
  if (m === 'POST' && /^\/api\/exams\/[^/]+\/submit$/.test(pathStr)) return true;
  if (m === 'GET' && pathStr === '/api/training-rooms') return true;
  return false;
}

function sanitizeRdDate(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, 16);
  if (!trimmed) return fallback;
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : fallback;
}

function sanitizeRdProfileFromPayload(
  body: Record<string, unknown>,
  existing?: StoredRdProfile
): StoredRdProfile | null {
  const hasAny =
    body.rdPrimaryQualification !== undefined ||
    body.rdQualifications !== undefined ||
    body.rdTrainingValidUntil !== undefined ||
    body.lastRdTrainingDate !== undefined;
  if (!hasAny) return null;

  const rdPrimaryQualification =
    typeof body.rdPrimaryQualification === 'string'
      ? body.rdPrimaryQualification.trim().slice(0, 64)
      : existing?.rdPrimaryQualification || '';

  let rdQualifications = existing?.rdQualifications || [];
  if (Array.isArray(body.rdQualifications)) {
    const seen = new Set<string>();
    const cleaned: string[] = [];
    for (const item of body.rdQualifications) {
      if (typeof item !== 'string') continue;
      const t = item.trim().slice(0, 64);
      if (t && !seen.has(t)) {
        seen.add(t);
        cleaned.push(t);
      }
      if (cleaned.length >= 20) break;
    }
    rdQualifications = cleaned;
  }

  const rdTrainingValidUntil =
    body.rdTrainingValidUntil !== undefined
      ? sanitizeRdDate(body.rdTrainingValidUntil, '2027-12-31')
      : existing?.rdTrainingValidUntil || '2027-12-31';

  const lastRdTrainingDate =
    body.lastRdTrainingDate !== undefined
      ? sanitizeRdDate(body.lastRdTrainingDate, new Date().toISOString().slice(0, 10))
      : existing?.lastRdTrainingDate || new Date().toISOString().slice(0, 10);

  return {
    rdPrimaryQualification,
    rdQualifications,
    rdTrainingValidUntil,
    lastRdTrainingDate,
  };
}

async function loadRdProfileMap(metaKey: string): Promise<Record<string, StoredRdProfile>> {
  const store = await ensureStore();
  const raw = await store.getMeta(metaKey);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, StoredRdProfile> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const obj = v as Record<string, unknown>;
      const quals = Array.isArray(obj.rdQualifications)
        ? obj.rdQualifications
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((x) => x.trim().slice(0, 64))
            .slice(0, 20)
        : [];
      out[k] = {
        rdPrimaryQualification:
          typeof obj.rdPrimaryQualification === 'string'
            ? obj.rdPrimaryQualification.trim().slice(0, 64)
            : '',
        rdQualifications: quals,
        rdTrainingValidUntil: sanitizeRdDate(obj.rdTrainingValidUntil, '2027-12-31'),
        lastRdTrainingDate: sanitizeRdDate(obj.lastRdTrainingDate, ''),
      };
    }
    return out;
  } catch {
    return {};
  }
}

async function saveRdProfile(
  metaKey: string,
  entityId: string,
  profile: StoredRdProfile
): Promise<void> {
  const store = await ensureStore();
  const current = await loadRdProfileMap(metaKey);
  current[entityId] = profile;
  await store.setMeta(metaKey, JSON.stringify(current));
}

async function deleteRdProfile(metaKey: string, entityId: string): Promise<void> {
  const store = await ensureStore();
  const current = await loadRdProfileMap(metaKey);
  if (current[entityId]) {
    delete current[entityId];
    await store.setMeta(metaKey, JSON.stringify(current));
  }
}

async function loadOrgMap(metaKey: string): Promise<Record<string, UserOrg>> {
  const store = await ensureStore();
  const raw = await store.getMeta(metaKey);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, UserOrg> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const parsedOrg = parseStrictUserOrg(v);
      if (parsedOrg) out[k] = parsedOrg;
    }
    return out;
  } catch {
    return {};
  }
}

async function loadUserOrgs(): Promise<Record<string, UserOrg>> {
  return loadOrgMap(USER_ORGS_META_KEY);
}

async function saveUserOrg(userId: string, org: UserOrg): Promise<void> {
  const store = await ensureStore();
  const current = await loadUserOrgs();
  current[userId] = org;
  await store.setMeta(USER_ORGS_META_KEY, JSON.stringify(current));
}

async function loadUserInvalidBeforeMap(): Promise<Record<string, number>> {
  if (userInvalidBeforeCache) return userInvalidBeforeCache;
  try {
    const store = await ensureStore();
    const raw = await store.getMeta(USER_TOKEN_INVALID_BEFORE_META_KEY);
    if (!raw) {
      userInvalidBeforeCache = {};
      return userInvalidBeforeCache;
    }
    const parsed = JSON.parse(raw) as unknown;
    const out: Record<string, number> = {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
          out[k] = v;
        }
      }
    }
    userInvalidBeforeCache = out;
    return out;
  } catch {
    userInvalidBeforeCache = {};
    return userInvalidBeforeCache;
  }
}

async function setUserInvalidBefore(userId: string, timestampMs: number): Promise<void> {
  const store = await ensureStore();
  const current = await loadUserInvalidBeforeMap();
  current[userId] = timestampMs;
  userInvalidBeforeCache = current;
  await store.setMeta(USER_TOKEN_INVALID_BEFORE_META_KEY, JSON.stringify(current));
}

async function loadFirefighterOrgs(): Promise<Record<string, UserOrg>> {
  return loadOrgMap(FIREFIGHTER_ORGS_META_KEY);
}

async function saveFirefighterOrg(ffId: string, org: UserOrg): Promise<void> {
  const store = await ensureStore();
  const current = await loadFirefighterOrgs();
  current[ffId] = org;
  await store.setMeta(FIREFIGHTER_ORGS_META_KEY, JSON.stringify(current));
}

async function deleteFirefighterOrg(ffId: string): Promise<void> {
  const store = await ensureStore();
  const current = await loadFirefighterOrgs();
  if (current[ffId]) {
    delete current[ffId];
    await store.setMeta(FIREFIGHTER_ORGS_META_KEY, JSON.stringify(current));
  }
}

function parseSachgebiet(raw: unknown): '' | SgMembership {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (cleaned === 'sg1' || cleaned === 'sg1bf' || cleaned === 'sachgebiet1' || cleaned === 'sachgebiet1bf') {
    return 'sg1';
  }
  if (cleaned === 'sg2' || cleaned === 'sg2bf' || cleaned === 'sachgebiet2' || cleaned === 'sachgebiet2bf') {
    return 'sg2';
  }
  if (cleaned === 'sg3' || cleaned === 'sg3bf' || cleaned === 'sachgebiet3' || cleaned === 'sachgebiet3bf') {
    return 'sg3';
  }
  return '';
}

function parseSgMembershipsList(raw: unknown): SgMembership[] {
  if (!Array.isArray(raw)) return [];
  const set = new Set<SgMembership>();
  for (const item of raw) {
    const parsed = parseSachgebiet(item);
    if (parsed) set.add(parsed);
  }
  return Array.from(set).sort() as SgMembership[];
}

function detectSgMembershipsFromText(text: string | undefined | null): SgMembership[] {
  if (!text) return [];
  const found = new Set<SgMembership>();
  if (/\b(?:sg|sachgebiet)\s*[-_:]?\s*1\b/i.test(text) || /\bfeuerwehrschule\b/i.test(text)) {
    found.add('sg1');
  }
  if (/\b(?:sg|sachgebiet)\s*[-_:]?\s*2\b/i.test(text)) {
    found.add('sg2');
  }
  if (/\b(?:sg|sachgebiet)\s*[-_:]?\s*3\b/i.test(text)) {
    found.add('sg3');
  }
  return Array.from(found);
}

async function loadUserSgMembershipsMap(): Promise<Record<string, SgMembership[]>> {
  const store = await ensureStore();
  const raw = await store.getMeta(USER_SG_MEMBERSHIPS_META_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, SgMembership[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const list = parseSgMembershipsList(v);
      if (list.length > 0) out[k] = list;
    }
    return out;
  } catch {
    return {};
  }
}

async function saveUserSgMemberships(userId: string, sgs: SgMembership[]): Promise<void> {
  const store = await ensureStore();
  const current = await loadUserSgMembershipsMap();
  const cleaned = parseSgMembershipsList(sgs);
  if (cleaned.length > 0) {
    current[userId] = cleaned;
  } else {
    delete current[userId];
  }
  await store.setMeta(USER_SG_MEMBERSHIPS_META_KEY, JSON.stringify(current));
}

async function loadFirefighterSachgebiete(): Promise<Record<string, SgMembership>> {
  const store = await ensureStore();
  const raw = await store.getMeta(FIREFIGHTER_SACHGEBIETE_META_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, SgMembership> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const sg = parseSachgebiet(v);
      if (sg) out[k] = sg;
    }
    return out;
  } catch {
    return {};
  }
}

async function saveFirefighterSachgebiet(ffId: string, sg: '' | SgMembership): Promise<void> {
  const store = await ensureStore();
  const current = await loadFirefighterSachgebiete();
  if (sg) {
    current[ffId] = sg;
  } else {
    delete current[ffId];
  }
  await store.setMeta(FIREFIGHTER_SACHGEBIETE_META_KEY, JSON.stringify(current));
}

async function deleteFirefighterSachgebiet(ffId: string): Promise<void> {
  const store = await ensureStore();
  const current = await loadFirefighterSachgebiete();
  if (current[ffId]) {
    delete current[ffId];
    await store.setMeta(FIREFIGHTER_SACHGEBIETE_META_KEY, JSON.stringify(current));
  }
}

function isOwnerName(name: string): boolean {
  const lower = (name || '').toLowerCase();
  return lower.includes('werner') && lower.includes('prinz');
}

function resolveDesignatedRole(name: string, fallbackRole: UserRole): UserRole {
  if (isOwnerName(name)) return 'owner';
  return fallbackRole;
}

function normalizeRole(raw: string | undefined | null): UserRole {
  return normalizeUserRole(raw);
}

let sgMembershipsCache: Map<string, SgMembership[]> | null = null;

function invalidateOrganigrammSg1Cache(): void {
  sgMembershipsCache = null;
}

function normalizeOrgPersonName(name: string): string {
  return (name || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

const RANK_OR_TITLE_PREFIX_RE =
  /^(?:(?:prof\.?|dr\.?|med\.?|dipl\.?[-\s]?ing\.?|lbd|bd|obr|br|bref|boar|bar|ba|boi|bi|hbm|obm|bm|bma|hfm|ofm|fm|notsan|rs|ra|na|lna|orgl|sba|stv\.?|stellv\.?|ltd\.?|leitender|branddirektor|oberbrandrat|brandrat|brandreferendar|brandoberamtsrat|brandamtsrat|brandamtmann|brandoberinspektor|brandinspektor|hauptbrandmeister|oberbrandmeister|brandmeisteranwärter|brandmeister|hauptfeuerwehrmann|oberfeuerwehrmann|feuerwehrmann|notfallsanitäter|rettungssanitäter|notarzt)\s+)+/i;

function foldGermanAscii(input: string): string {
  return input
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPersonNameMatchKeys(raw: string): string[] {
  const base = normalizeOrgPersonName(raw);
  if (base.length < 2 || base === 'aktuell unbesetzt' || base === 'unbesetzt') return [];

  const keys = new Set<string>();
  const addVariant = (candidate: string) => {
    const clean = candidate.replace(/\s+/g, ' ').trim().toLowerCase();
    if (clean.length < 2 || clean === 'aktuell unbesetzt' || clean === 'unbesetzt') return;
    keys.add(clean);
    const noParens = clean
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\|.*$/, ' ')
      .replace(/\s+-\s+.*$/, ' ')
      .replace(/\b(?:dnr\.?|dienstnummer|#)\s*[a-z0-9-]+/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (noParens.length >= 2) {
      keys.add(noParens);
      const strippedRank = noParens.replace(RANK_OR_TITLE_PREFIX_RE, '').trim();
      if (strippedRank.length >= 2) {
        keys.add(strippedRank);
        const folded = foldGermanAscii(strippedRank);
        if (folded.length >= 2) keys.add(folded);
      }
      const foldedNoParens = foldGermanAscii(noParens);
      if (foldedNoParens.length >= 2) keys.add(foldedNoParens);
    }
  };

  addVariant(base);
  // Support multi-person Organigramm slots like "Max Mustermann / Anna Beispiel" or "Max, Anna"
  const parts = base.split(/\s*(?:\/|,|;|&|\n|\bund\b)\s*/i);
  if (parts.length > 1) {
    for (const part of parts) {
      if (part.trim().length >= 3) {
        addVariant(part);
      }
    }
  }
  return Array.from(keys);
}

function upgradeLegacySgLabel(text: string): string {
  if (!text) return text;
  return text
    .replace(/\bSG\s*1(?!\s*BF)\b/gi, 'SG 1 BF')
    .replace(/\bSG\s*2(?!\s*BF)\b/gi, 'SG 2 BF')
    .replace(/\bSG\s*3(?!\s*BF)\b/gi, 'SG 3 BF')
    .replace(/\bSachgebiet\s*1(?!\s*BF)\b/gi, 'SG 1 BF')
    .replace(/\bSachgebiet\s*2(?!\s*BF)\b/gi, 'SG 2 BF')
    .replace(/\bSachgebiet\s*3(?!\s*BF)\b/gi, 'SG 3 BF');
}

function migrateLegacyBfOrganigramm(state: OrganigrammState): {
  state: OrganigrammState;
  changed: boolean;
} {
  let changed = false;
  const departments = state.departments.map((dept) => {
    const nextCode = upgradeLegacySgLabel(dept.code);
    const nextTitle = upgradeLegacySgLabel(dept.title);
    const nextDescription = upgradeLegacySgLabel(dept.description);
    if (
      nextCode !== dept.code ||
      nextTitle !== dept.title ||
      nextDescription !== dept.description
    ) {
      changed = true;
    }
    const slots = (dept.slots || []).map((slot) => {
      const nextRoleTitle = upgradeLegacySgLabel(slot.roleTitle);
      if (nextRoleTitle !== slot.roleTitle) {
        changed = true;
        return { ...slot, roleTitle: nextRoleTitle };
      }
      return slot;
    });
    return {
      ...dept,
      code: nextCode,
      title: nextTitle,
      description: nextDescription,
      slots,
    };
  });
  return {
    state: changed ? { ...state, departments } : state,
    changed,
  };
}

async function loadOrganigramm(): Promise<OrganigrammState> {
  const store = await ensureStore();
  const raw = await store.getMeta('bf_organigramm');
  if (raw === null) {
    const defaults = createDefaultOrganigrammState();
    await store.setMeta('bf_organigramm', JSON.stringify(defaults));
    return defaults;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<OrganigrammState>;
    if (
      parsed &&
      Array.isArray(parsed.hierarchyLevels) &&
      Array.isArray(parsed.departments)
    ) {
      const baseState: OrganigrammState = {
        organizationTitle:
          typeof parsed.organizationTitle === 'string' && parsed.organizationTitle.trim()
            ? parsed.organizationTitle
            : 'Berufsfeuerwehr Domstadt Köln',
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
        updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : '',
        hierarchyLevels: parsed.hierarchyLevels,
        departments: parsed.departments,
        ...(parsed.layoutSettings && typeof parsed.layoutSettings === 'object'
          ? { layoutSettings: parsed.layoutSettings }
          : {}),
      };
      const migrated = migrateLegacyBfOrganigramm(baseState);
      let nextState = migrated.state;
      let changed = migrated.changed;

      // Einmalige Bereinigung: ausgeschiedenen Nutzer Schuhmann aus Organigramm-Positionen entfernen
      const cleanedFlag = await store.getMeta('cleanup_schuhmann_org_v1');
      if (!cleanedFlag) {
        const vacateSchuhmann = (slots: OrganigrammState['departments'][number]['slots']) =>
          slots.map((s) => {
            if (!s.vacant && (s.name || '').toLowerCase().includes('schuhman')) {
              changed = true;
              return {
                ...s,
                name: 'Aktuell Unbesetzt',
                vacant: true,
                contact: {
                  phone: '',
                  radioCallsign: '',
                  discord: '',
                  email: '',
                  office: '',
                  note: '',
                  customFields: [],
                },
              };
            }
            return s;
          });
        nextState = {
          ...nextState,
          hierarchyLevels: nextState.hierarchyLevels.map((lvl) => ({
            ...lvl,
            slots: vacateSchuhmann(lvl.slots || []),
          })),
          departments: nextState.departments.map((dept) => ({
            ...dept,
            slots: vacateSchuhmann(dept.slots || []),
          })),
        };
        await store.setMeta('cleanup_schuhmann_org_v1', '1');
      }

      if (changed) {
        await store.setMeta('bf_organigramm', JSON.stringify(nextState));
      }
      return nextState;
    }
  } catch {
    // fall back to default state
  }
  const defaults = createDefaultOrganigrammState();
  await store.setMeta('bf_organigramm', JSON.stringify(defaults));
  return defaults;
}

async function loadUkkOrganigramm(): Promise<UkkOrganigrammState> {
  const store = await ensureStore();
  const raw = await store.getMeta('ukk_organigramm');
  if (raw === null) {
    const defaults = createDefaultUkkOrganigrammState();
    await store.setMeta('ukk_organigramm', JSON.stringify(defaults));
    return defaults;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<UkkOrganigrammState>;
    if (
      parsed &&
      parsed.klinikleitung &&
      parsed.verwaltung &&
      Array.isArray(parsed.fachbereiche) &&
      parsed.schulleitung
    ) {
      return {
        organizationTitle:
          typeof parsed.organizationTitle === 'string' && parsed.organizationTitle.trim()
            ? parsed.organizationTitle
            : 'Unfallkliniken Köln (UKK)',
        tagline:
          typeof parsed.tagline === 'string' && parsed.tagline.trim()
            ? parsed.tagline
            : 'Gemeinsam für Köln. | Für die Stadt, die uns verbindet.',
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
        updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : '',
        klinikleitung: parsed.klinikleitung,
        verwaltung: parsed.verwaltung,
        fachbereiche: parsed.fachbereiche,
        schulleitung: parsed.schulleitung,
        ...(parsed.layoutSettings && typeof parsed.layoutSettings === 'object'
          ? { layoutSettings: parsed.layoutSettings }
          : {}),
      };
    }
  } catch {
    // fall back to default state
  }
  const defaults = createDefaultUkkOrganigrammState();
  await store.setMeta('ukk_organigramm', JSON.stringify(defaults));
  return defaults;
}

async function loadDutySchedule(org: DutyOrg, defaultWeekLabel = ''): Promise<DutyScheduleState> {
  const store = await ensureStore();
  const metaKey = org === 'ukk' ? 'ukk_duty_schedule' : 'bf_duty_schedule';
  const raw = await store.getMeta(metaKey);
  if (raw === null) {
    const defaults = createDefaultDutySchedule(org, defaultWeekLabel);
    await store.setMeta(metaKey, JSON.stringify(defaults));
    return defaults;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<DutyScheduleState>;
    if (parsed && typeof parsed === 'object') {
      const defaults = createDefaultDutySchedule(org, defaultWeekLabel);
      const safeCells: Record<string, DutyScheduleAssignment[]> = {};
      if (parsed.cells && typeof parsed.cells === 'object') {
        for (const [k, list] of Object.entries(parsed.cells)) {
          if (!Array.isArray(list)) continue;
          safeCells[k] = list
            .filter((item): item is DutyScheduleAssignment => Boolean(item && typeof item.name === 'string' && item.name.trim()))
            .slice(0, 18);
        }
      }
      return {
        org,
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : defaults.title,
        weekLabel:
          typeof parsed.weekLabel === 'string' && parsed.weekLabel.trim()
            ? parsed.weekLabel
            : defaults.weekLabel,
        notice: typeof parsed.notice === 'string' ? parsed.notice : defaults.notice,
        cells: safeCells,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
        updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : '',
      };
    }
  } catch {
    // fall back to default
  }
  const defaults = createDefaultDutySchedule(org, defaultWeekLabel);
  await store.setMeta(metaKey, JSON.stringify(defaults));
  return defaults;
}

async function resolveAssignedSgMemberships(
  rpName: string,
  userId?: string
): Promise<SgMembership[]> {
  const targetKeys = extractPersonNameMatchKeys(rpName);
  if (!sgMembershipsCache) {
    const store = await ensureStore();
    const [org, firefighters, ffSachgebiete] = await Promise.all([
      loadOrganigramm(),
      store.listFirefighters(),
      loadFirefighterSachgebiete(),
    ]);
    const membershipSets = new Map<string, Set<SgMembership>>();
    const addSg = (personName: string, sg: SgMembership) => {
      const keys = extractPersonNameMatchKeys(personName);
      for (const k of keys) {
        let set = membershipSets.get(k);
        if (!set) {
          set = new Set<SgMembership>();
          membershipSets.set(k, set);
        }
        set.add(sg);
      }
    };

    const extractSlotExtraText = (slot: {
      roleTitle?: string;
      contact?: { notes?: string; customFields?: Array<{ label?: string; value?: string }> };
    }): string => {
      const parts: string[] = [slot.roleTitle || '', slot.contact?.notes || ''];
      if (Array.isArray(slot.contact?.customFields)) {
        for (const cf of slot.contact.customFields) {
          parts.push(cf.label || '', cf.value || '');
        }
      }
      return parts.join(' ');
    };

    // 1. Organigramm: Sachgebiete (departments) & Hierarchie-Positionen mit SG-Zuordnung
    for (const dept of org.departments) {
      const deptSgs = new Set<SgMembership>();
      const idNorm = (dept.id || '').toLowerCase();
      const codeNorm = (dept.code || '').replace(/[\s_-]+/g, '').toUpperCase();
      if (idNorm === 'sg_1' || codeNorm === 'SG1' || codeNorm === 'SG1BF') deptSgs.add('sg1');
      if (idNorm === 'sg_2' || codeNorm === 'SG2' || codeNorm === 'SG2BF') deptSgs.add('sg2');
      if (idNorm === 'sg_3' || codeNorm === 'SG3' || codeNorm === 'SG3BF') deptSgs.add('sg3');
      for (const s of detectSgMembershipsFromText(
        `${dept.code || ''} ${dept.title || ''} ${dept.description || ''}`
      )) {
        deptSgs.add(s);
      }
      for (const s of dept.slots || []) {
        if (s.vacant) continue;
        for (const sg of deptSgs) {
          addSg(s.name, sg);
        }
        for (const sg of detectSgMembershipsFromText(extractSlotExtraText(s))) {
          addSg(s.name, sg);
        }
      }
    }
    for (const lvl of org.hierarchyLevels) {
      const lvlSgs = detectSgMembershipsFromText(`${lvl.title || ''} ${lvl.subtitle || ''}`);
      for (const s of lvl.slots || []) {
        if (s.vacant) continue;
        for (const sg of lvlSgs) {
          addSg(s.name, sg);
        }
        for (const sg of detectSgMembershipsFromText(extractSlotExtraText(s))) {
          addSg(s.name, sg);
        }
      }
    }

    // 2. Angelegte Mitarbeiter (Personalstamm / firefighters) mit SG-Zuordnung
    for (const ff of firefighters) {
      const explicitSg = ffSachgebiete[ff.id];
      if (explicitSg) {
        addSg(ff.name, explicitSg);
      }
      for (const sg of detectSgMembershipsFromText(`${ff.station || ''} ${ff.rank || ''}`)) {
        addSg(ff.name, sg);
      }
    }

    const built = new Map<string, SgMembership[]>();
    for (const [k, set] of membershipSets.entries()) {
      built.set(k, Array.from(set).sort() as SgMembership[]);
    }
    sgMembershipsCache = built;
  }

  const combined = new Set<SgMembership>();
  for (const key of targetKeys) {
    const matched = sgMembershipsCache.get(key);
    if (matched) {
      for (const sg of matched) combined.add(sg);
    }
  }
  if (userId) {
    const userSgMap = await loadUserSgMembershipsMap();
    const explicit = userSgMap[userId];
    if (explicit) {
      for (const sg of explicit) combined.add(sg);
    }
  }
  return Array.from(combined).sort() as SgMembership[];
}

/**
 * Resolves effective role and all SG memberships for runtime permissions.
 * - Preserves higher/specific roles (owner, superadmin, admin, sg1, sg2, sg3).
 * - Collects all SG 1–3 memberships from storedRole, explicit user SG memberships, BF Organigramm,
 *   angelegte Mitarbeiter (Personal), and explicit SG mentions in station/rank so every SG employee
 *   receives all matching SG permissions in real time without needing admin.
 */
async function resolveEffectiveUserAccess(
  rpName: string,
  storedRole: UserRole,
  extraInfoText = '',
  userId?: string
): Promise<{ effectiveRole: UserRole; sgMemberships: SgMembership[] }> {
  const baseRole = resolveDesignatedRole(rpName, normalizeRole(storedRole));
  const assignedSgs = await resolveAssignedSgMemberships(rpName, userId);
  const sgSet = new Set<SgMembership>(assignedSgs);
  if (baseRole === 'sg1' || baseRole === 'sg2' || baseRole === 'sg3') {
    sgSet.add(baseRole);
  }
  for (const sg of detectSgMembershipsFromText(extraInfoText)) {
    sgSet.add(sg);
  }
  const sgMemberships = Array.from(sgSet).sort() as SgMembership[];

  if (baseRole !== 'user') {
    return { effectiveRole: baseRole, sgMemberships };
  }
  const effectiveRole: UserRole = sgSet.has('sg1')
    ? 'sg1'
    : sgSet.has('sg2')
    ? 'sg2'
    : sgSet.has('sg3')
    ? 'sg3'
    : 'user';
  return { effectiveRole, sgMemberships };
}

async function countActiveSuperAdmins(store: AppStore, excludeUserId?: string): Promise<number> {
  const allUsers = await store.listAllUsersOrderedByCreated();
  return allUsers.filter(
    (u) => !u.deletedAt && u.id !== excludeUserId && normalizeRole(u.role) === 'superadmin'
  ).length;
}

function normalizeVehicleStatus(raw: string | undefined | null): VehicleStatus {
  if (raw === 'im_einsatz' || raw === 'ausser_dienst') return raw;
  return 'einsatzbereit';
}

function parseMaxCrew(crewSize: string): number {
  const cleaned = (crewSize || '').trim();
  const slashParts = cleaned.split('/').map((p) => Number.parseInt(p.trim(), 10));
  if (slashParts.length >= 2 && slashParts.every((n) => Number.isFinite(n) && n >= 0)) {
    const sum = slashParts.reduce((a, b) => a + b, 0);
    return Math.max(1, Math.min(20, sum));
  }
  const single = Number.parseInt(cleaned, 10);
  if (Number.isFinite(single) && single >= 1) {
    return Math.max(1, Math.min(20, single));
  }
  return 6;
}

function parseCrewJson(raw: string | undefined | null): VehicleCrewMember[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
      .map((m) => ({
        id: typeof m.id === 'string' && m.id ? m.id : `crew_${crypto.randomBytes(6).toString('hex')}`,
        userId: typeof m.userId === 'string' && m.userId ? m.userId : undefined,
        name: typeof m.name === 'string' ? m.name.trim() : '',
        rank: typeof m.rank === 'string' ? m.rank.trim() : '',
        role: typeof m.role === 'string' ? m.role.trim() : 'Besatzung',
        joinedAt: typeof m.joinedAt === 'string' && m.joinedAt ? m.joinedAt : new Date().toISOString(),
      }))
      .filter((m) => m.name.length >= 2);
  } catch {
    return [];
  }
}

function safeParseJsonArray<T>(raw: string | undefined | null): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function isUniqueViolationError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: string; message?: string; cause?: { code?: string; message?: string } };
  const code = errObj.code || errObj.cause?.code || '';
  const msg = `${errObj.message || ''} ${errObj.cause?.message || ''}`;
  return (
    code === '23505' ||
    code === 'ERR_SQLITE_ERROR' && msg.toUpperCase().includes('UNIQUE') ||
    msg.toUpperCase().includes('UNIQUE CONSTRAINT FAILED')
  );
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
  nextResetIso: string;
  nextResetMs: number;
  nextResetLabel: string;
} {
  const bp = getBerlinParts(now);
  const mondayBase = new Date(Date.UTC(bp.year, bp.month - 1, bp.day));
  mondayBase.setUTCDate(mondayBase.getUTCDate() - (bp.weekday - 1));
  if (bp.weekday === 7 && bp.hour === 23 && bp.minute >= 59) {
    mondayBase.setUTCDate(mondayBase.getUTCDate() + 7);
  }
  const sundayEnd = new Date(mondayBase.getTime());
  sundayEnd.setUTCDate(sundayEnd.getUTCDate() + 6);

  const weekKey = `${mondayBase.getUTCFullYear()}-${String(mondayBase.getUTCMonth() + 1).padStart(2, '0')}-${String(mondayBase.getUTCDate()).padStart(2, '0')}`;
  const weekLabel = `${formatDeDate(mondayBase)} – ${formatDeDate(sundayEnd)}`;
  const nextResetUtcMs = berlinLocalToUtcMs(
    sundayEnd.getUTCFullYear(),
    sundayEnd.getUTCMonth() + 1,
    sundayEnd.getUTCDate(),
    23,
    59,
    0
  );
  const nextResetIso = new Date(nextResetUtcMs).toISOString();
  const nextResetLabel = `Sonntag, ${formatDeDate(sundayEnd)} um 23:59 Uhr`;
  return { weekKey, weekLabel, nextResetIso, nextResetMs: nextResetUtcMs, nextResetLabel };
}

let cachedSessionSecret: string | null = null;

async function getSessionSecret(): Promise<string> {
  if (cachedSessionSecret) return cachedSessionSecret;
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    cachedSessionSecret = process.env.SESSION_SECRET;
    return cachedSessionSecret;
  }
  try {
    const store = await ensureStore();
    const existing = await store.getMeta('session_secret');
    if (existing && existing.length >= 32) {
      cachedSessionSecret = existing;
      return cachedSessionSecret;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    cachedSessionSecret = await store.setMetaIfMissing('session_secret', generated);
    return cachedSessionSecret;
  } catch {
    const fallback = crypto.randomBytes(32).toString('hex');
    cachedSessionSecret = fallback;
    return fallback;
  }
}

async function ensureWeeklyRollover(onRolledOver?: () => void) {
  const store = await ensureStore();
  const info = getGermanDutyWeekInfo();
  const currentKey = await store.getMeta('current_duty_week_key');

  if (!currentKey || currentKey !== info.weekKey) {
    const nowIso = new Date().toISOString();
    const activeRows = await store.listClockedInUsers();
    for (const r of activeRows) {
      await store.updateUser(r.id, { clockedInAt: nowIso });
    }
    await store.pruneOldDutyWeeks(info.weekKey);
    await store.setMeta('current_duty_week_key', info.weekKey);
    onRolledOver?.();
  }

  return info;
}

const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const revokedTokens = new Set<string>();
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxRequests = 30): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

interface TokenPayload {
  uid: string;
  rpName: string;
  jti?: string;
  track?: ApplicantTrack;
  iat?: number;
  exp: number;
}

function signToken(payload: TokenPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string, secret: string): TokenPayload | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

// Einmaliger Weihnachts-Zwangslogout (23.12.2026): Alle vor diesem Zeitpunkt ausgestellten Sitzungen werden einmalig abgemeldet, damit alle Kollegen die Startseite sehen.
const GLOBAL_FORCE_LOGOUT_BEFORE_MS = Date.parse('2026-12-23T11:06:30.000Z');

async function resolveUserFromToken(token: string): Promise<AuthedRpUser | null> {
  const store = await ensureStore();
  const secret = await getSessionSecret();

  // 1. Try RP session token first
  const rpPayload = verifyToken(token, secret);
  if (rpPayload) {
    const invalidBeforeMap = await loadUserInvalidBeforeMap();
    const invalidBefore = invalidBeforeMap[rpPayload.uid] || 0;
    const effectiveInvalidBefore = Math.max(invalidBefore, GLOBAL_FORCE_LOGOUT_BEFORE_MS);
    if (effectiveInvalidBefore > 0) {
      const issuedAt =
        typeof rpPayload.iat === 'number' && Number.isFinite(rpPayload.iat)
          ? rpPayload.iat
          : rpPayload.exp - TOKEN_TTL_MS;
      if (issuedAt <= effectiveInvalidBefore) return null;
    }

    const row = await store.getUserById(rpPayload.uid);
    if (!row || row.deletedAt) return null;

    let storedRole = normalizeRole(row.role);
    const enforcedRole = resolveDesignatedRole(row.rpName, storedRole);
    if (enforcedRole !== storedRole) {
      await store.updateUser(row.id, { role: enforcedRole });
      storedRole = enforcedRole;
    }
    const [userOrgs, serviceNumbers, tempMap, trackMap] = await Promise.all([
      loadUserOrgs(),
      loadUserServiceNumbers(),
      loadTemporaryAccountsMap(),
      loadApplicantTracksMap(),
    ]);
    const isTemporary = Boolean(tempMap[row.id]);
    const userOrg = normalizeUserOrg(userOrgs[row.id]);
    const applicantTrack: ApplicantTrack | undefined = isTemporary
      ? parseApplicantTrack(rpPayload.track) ||
        trackMap[row.id] ||
        (isRdOrg(userOrg) ? 'rettungsdienst' : 'dual')
      : undefined;
    const resolvedAccess = isTemporary
      ? { effectiveRole: 'user' as UserRole, sgMemberships: [] as SgMembership[] }
      : await resolveEffectiveUserAccess(
          row.rpName,
          storedRole,
          `${row.station || ''} ${row.rank || ''}`,
          row.id
        );

    return {
      id: row.id,
      rpName: row.rpName,
      serviceNumber: serviceNumbers[row.id] || '',
      rank: row.rank,
      station: row.station,
      role: resolvedAccess.effectiveRole,
      sgMemberships: resolvedAccess.sgMemberships,
      org: userOrg,
      isTemporary,
      ...(applicantTrack ? { applicantTrack } : {}),
      clockedIn: Boolean(row.clockedIn),
      clockedInAt: row.clockedInAt || '',
    };
  }

  // 2. Fallback: verify Firebase Auth ID token (Google Login) and upsert into users
  const decoded = await verifyFirebaseBearerToken(token);
  if (!decoded) return null;

  const uid = decoded.uid;
  const email = (decoded.email || '').trim();
  const displayName = (decoded.name || email.split('@')[0] || 'Einsatzkraft').trim().slice(0, 64);

  const existingByUid = await store.getUserByUid(uid);
  if (existingByUid) {
    if (existingByUid.deletedAt) return null;
    const invalidBeforeMap = await loadUserInvalidBeforeMap();
    const invalidBefore = invalidBeforeMap[existingByUid.id] || 0;
    const effectiveInvalidBefore = Math.max(invalidBefore, GLOBAL_FORCE_LOGOUT_BEFORE_MS);
    const tokenIatMs =
      typeof decoded.iat === 'number' && Number.isFinite(decoded.iat) ? decoded.iat * 1000 : 0;
    if (effectiveInvalidBefore > 0 && tokenIatMs > 0 && tokenIatMs <= effectiveInvalidBefore) {
      return null;
    }
    let storedRole = normalizeRole(existingByUid.role);
    const enforcedRole = resolveDesignatedRole(existingByUid.rpName, storedRole);
    if (enforcedRole !== storedRole) {
      await store.updateUser(existingByUid.id, { role: enforcedRole });
      storedRole = enforcedRole;
    }
    const [userOrgs, serviceNumbers, tempMap] = await Promise.all([
      loadUserOrgs(),
      loadUserServiceNumbers(),
      loadTemporaryAccountsMap(),
    ]);
    const isTemporary = Boolean(tempMap[existingByUid.id]);
    const resolvedAccess = isTemporary
      ? { effectiveRole: 'user' as UserRole, sgMemberships: [] as SgMembership[] }
      : await resolveEffectiveUserAccess(
          existingByUid.rpName,
          storedRole,
          `${existingByUid.station || ''} ${existingByUid.rank || ''}`,
          existingByUid.id
        );
    return {
      id: existingByUid.id,
      rpName: existingByUid.rpName,
      serviceNumber: serviceNumbers[existingByUid.id] || '',
      rank: existingByUid.rank,
      station: existingByUid.station,
      role: resolvedAccess.effectiveRole,
      sgMemberships: resolvedAccess.sgMemberships,
      org: normalizeUserOrg(userOrgs[existingByUid.id]),
      isTemporary,
      clockedIn: Boolean(existingByUid.clockedIn),
      clockedInAt: existingByUid.clockedInAt || '',
    };
  }

  let candidateName = displayName.length >= 2 ? displayName : `Nutzer ${uid.slice(0, 6)}`;
  let candidateLower = candidateName.toLowerCase();
  const nameConflict = await store.getUserByRpNameLower(candidateLower);
  if (nameConflict) {
    candidateName = `${candidateName.slice(0, 56)} (${uid.slice(0, 4)})`;
    candidateLower = candidateName.toLowerCase();
  }

  const isFirst = (await store.countActiveUsers()) === 0;
  const role: UserRole = resolveDesignatedRole(candidateName, isFirst ? 'admin' : 'user');
  const id = `fb_${crypto.randomBytes(10).toString('hex')}`;
  const createdAt = new Date().toISOString();

  const row = await store.upsertFirebaseUser({
    id,
    uid,
    email,
    rpName: candidateName,
    rpNameLower: candidateLower,
    rank: '',
    station: 'Feuerwache 2',
    role,
    clockedIn: 0,
    clockedInAt: '',
    passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
    createdAt,
    deletedAt: '',
  });

  const resolvedAccess = await resolveEffectiveUserAccess(
    row.rpName,
    normalizeRole(row.role),
    `${row.station || ''} ${row.rank || ''}`,
    row.id
  );
  const [userOrgs, serviceNumbers] = await Promise.all([
    loadUserOrgs(),
    loadUserServiceNumbers(),
  ]);
  return {
    id: row.id,
    rpName: row.rpName,
    serviceNumber: serviceNumbers[row.id] || '',
    rank: row.rank,
    station: row.station,
    role: resolvedAccess.effectiveRole,
    sgMemberships: resolvedAccess.sgMemberships,
    org: normalizeUserOrg(userOrgs[row.id]),
    isTemporary: false,
    clockedIn: Boolean(row.clockedIn),
    clockedInAt: row.clockedInAt || '',
  };
}

async function requireRpAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Nicht angemeldet oder Sitzung abgelaufen.' });
      return;
    }
    const rpUser = await resolveUserFromToken(token);
    if (!rpUser) {
      res.status(401).json({ error: 'Nicht angemeldet oder Sitzung abgelaufen.' });
      return;
    }
    if (rpUser.isTemporary && !isTemporaryAllowedApiRequest(req.method, req.path)) {
      res.status(403).json({
        error:
          'Temporäre Bewerber-Konten haben ausschließlich Zugriff auf Online-Prüfungen (Einstellungstest).',
      });
      return;
    }
    const secret = await getSessionSecret();
    const verifiedPayload = verifyToken(token, secret);
    req.rpUser = rpUser;
    req.rpToken = token;
    req.rpSessionJti = verifiedPayload?.jti || crypto.createHash('sha256').update(token).digest('hex').slice(0, 16);
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(500).json({ error: 'Authentifizierung fehlgeschlagen.' });
  }
}

function requireRpAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.rpUser || !isAdminOrHigher(req.rpUser.role)) {
    res.status(403).json({ error: 'Nur Administratoren dürfen diese Aktion ausführen.' });
    return;
  }
  next();
}

function requireRpOwner(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.rpUser || req.rpUser.isTemporary || !isOwnerRole(req.rpUser.role)) {
    res.status(403).json({
      error: 'Nur der Inhaber darf Rundnachrichten an alle Mitarbeiter senden.',
    });
    return;
  }
  next();
}

function requireRpSuperAdminOrOwner(req: AuthedRequest, res: Response, next: NextFunction) {
  if (
    !req.rpUser ||
    req.rpUser.isTemporary ||
    !hasExamArchiveAccess(req.rpUser.role, req.rpUser.rpName)
  ) {
    res.status(403).json({
      error: 'Zugriff nur für Inhaber, Superadmins und für die Prüfungsablage freigegebene Personen.',
    });
    return;
  }
  next();
}

function requireRpAdminOrSg1(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.rpUser || !hasSg1Access(req.rpUser.role, req.rpUser.sgMemberships)) {
    res.status(403).json({
      error: 'Zugriff nur für Administratoren und Mitarbeiter des Sachgebietes 1.',
    });
    return;
  }
  next();
}

function requireRpAdminOrSg2(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.rpUser || !hasSg2Access(req.rpUser.role, req.rpUser.sgMemberships)) {
    res.status(403).json({
      error: 'Zugriff nur für Administratoren und Mitarbeiter des Sachgebietes 2.',
    });
    return;
  }
  next();
}

function requireRpAdminOrSg1OrSg2(req: AuthedRequest, res: Response, next: NextFunction) {
  if (
    !req.rpUser ||
    (!hasSg1Access(req.rpUser.role, req.rpUser.sgMemberships) &&
      !hasSg2Access(req.rpUser.role, req.rpUser.sgMemberships))
  ) {
    res.status(403).json({
      error: 'Zugriff nur für Administratoren sowie Mitarbeiter der Sachgebiete 1 und 2.',
    });
    return;
  }
  next();
}

function requireApplicantReviewAccess(req: AuthedRequest, res: Response, next: NextFunction) {
  if (
    !req.rpUser ||
    req.rpUser.isTemporary ||
    !hasApplicantReviewAccess(req.rpUser.role, req.rpUser.sgMemberships)
  ) {
    res.status(403).json({
      error:
        'Zugriff nur für Mitarbeiter der Sachgebiete 1–3 BF, Administratoren, Superadmins und den Inhaber.',
    });
    return;
  }
  next();
}

type VehicleGraphicModeServer = 'auto' | 'preset' | 'custom' | 'none';

interface StoredVehicleDetails {
  graphicMode?: VehicleGraphicModeServer;
  graphicSrc?: string;
  graphicLabel?: string;
  category?: string;
  chassis?: string;
  waterTankLiters?: string;
  equipment?: string;
  notes?: string;
}

const VEHICLE_DETAILS_META_KEY = 'vehicle_details_map_v1';
const ALLOWED_VEHICLE_GRAPHIC_MODES = new Set<string>(['auto', 'preset', 'custom', 'none']);

function sanitizeVehicleGraphicSrc(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 600_000) return '';
  if (trimmed.startsWith('/assets/')) return trimmed.slice(0, 512);
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) return trimmed.slice(0, 1024);
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

async function loadVehicleDetailsMap(): Promise<Record<string, StoredVehicleDetails>> {
  const store = await ensureStore();
  const raw = await store.getMeta(VEHICLE_DETAILS_META_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, StoredVehicleDetails>;
    }
  } catch {
    // ignore corrupted json
  }
  return {};
}

async function saveVehicleDetailsForId(
  vehicleId: string,
  patch: Partial<StoredVehicleDetails>
): Promise<StoredVehicleDetails> {
  const store = await ensureStore();
  const map = await loadVehicleDetailsMap();
  const prev = map[vehicleId] || {};
  const next: StoredVehicleDetails = { ...prev, ...patch };
  // Wenn Modus 'auto' oder 'none', überschüssige custom Grafik entfernen
  if (next.graphicMode === 'auto' || next.graphicMode === 'none') {
    next.graphicSrc = '';
    next.graphicLabel = '';
  }
  map[vehicleId] = next;
  await store.setMeta(VEHICLE_DETAILS_META_KEY, JSON.stringify(map));
  return next;
}

async function deleteVehicleDetailsForId(vehicleId: string): Promise<void> {
  const store = await ensureStore();
  const map = await loadVehicleDetailsMap();
  if (vehicleId in map) {
    delete map[vehicleId];
    await store.setMeta(VEHICLE_DETAILS_META_KEY, JSON.stringify(map));
  }
}

function extractVehicleDetailsPatch(
  body: Record<string, unknown>
): Partial<StoredVehicleDetails> {
  const patch: Partial<StoredVehicleDetails> = {};
  if ('graphicMode' in body) {
    if (typeof body.graphicMode === 'string' && ALLOWED_VEHICLE_GRAPHIC_MODES.has(body.graphicMode)) {
      patch.graphicMode = body.graphicMode as VehicleGraphicModeServer;
    } else {
      patch.graphicMode = 'auto';
    }
  }
  if ('graphicSrc' in body) {
    patch.graphicSrc = sanitizeVehicleGraphicSrc(body.graphicSrc);
  }
  if ('graphicLabel' in body && typeof body.graphicLabel === 'string') {
    patch.graphicLabel = body.graphicLabel.trim().slice(0, 80);
  }
  if ('category' in body && typeof body.category === 'string') {
    patch.category = body.category.trim().slice(0, 48);
  }
  if ('chassis' in body && typeof body.chassis === 'string') {
    patch.chassis = body.chassis.trim().slice(0, 96);
  }
  if ('waterTankLiters' in body && typeof body.waterTankLiters === 'string') {
    patch.waterTankLiters = body.waterTankLiters.trim().slice(0, 64);
  }
  if ('equipment' in body && typeof body.equipment === 'string') {
    patch.equipment = body.equipment.trim().slice(0, 400);
  }
  if ('notes' in body && typeof body.notes === 'string') {
    patch.notes = body.notes.trim().slice(0, 500);
  }
  return patch;
}

function mapVehicleRow(
  r: VehicleRow,
  detailsMap: Record<string, StoredVehicleDetails> = {}
) {
  const crew = parseCrewJson(r.crewJson);
  const details = detailsMap[r.id] || {};
  return {
    id: r.id,
    callsign: r.callsign,
    vehicleType: r.vehicleType,
    station: r.station,
    crewSize: r.crewSize,
    maxCrew: parseMaxCrew(r.crewSize),
    status: normalizeVehicleStatus(r.status),
    crew,
    createdAt: r.createdAt,
    graphicMode: details.graphicMode || 'auto',
    graphicSrc: details.graphicSrc || '',
    graphicLabel: details.graphicLabel || '',
    category: details.category || '',
    chassis: details.chassis || '',
    waterTankLiters: details.waterTankLiters || '',
    equipment: details.equipment || '',
    notes: details.notes || '',
  };
}

function mapFirefighterRow(
  r: FirefighterRow,
  ffOrgs: Record<string, UserOrg> = {},
  ffRdProfiles: Record<string, StoredRdProfile> = {},
  ffSachgebiete: Record<string, SgMembership> = {}
) {
  const rd = ffRdProfiles[r.id];
  return {
    id: r.id,
    ownerId: 'shared',
    name: r.name,
    rank: r.rank,
    station: r.station,
    org: normalizeUserOrg(ffOrgs[r.id]),
    sachgebiet: ffSachgebiete[r.id] || '',
    g263ValidUntil: r.g263ValidUntil,
    lastDrillDate: r.lastDrillDate,
    status: ALLOWED_FF_STATUS.has(r.status) ? r.status : 'ready',
    defaultScbaType: ALLOWED_SCBA_TYPES.has(r.defaultScbaType) ? r.defaultScbaType : '300_6L',
    rdPrimaryQualification: rd?.rdPrimaryQualification || '',
    rdQualifications: rd?.rdQualifications || [],
    rdTrainingValidUntil: rd?.rdTrainingValidUntil || r.g263ValidUntil || '2027-12-31',
    lastRdTrainingDate: rd?.lastRdTrainingDate || r.lastDrillDate || '',
  };
}

function mapDispatchAlarmRow(r: DispatchAlarmRow) {
  return {
    id: r.id,
    alarmNumber: r.alarmNumber,
    keyword: r.keyword,
    location: r.location,
    details: r.details,
    radioChannel: r.radioChannel,
    priority: r.priority === 'info' ? ('info' as const) : ('sosi' as const),
    status: r.status === 'closed' ? ('closed' as const) : ('active' as const),
    dispatchedById: r.dispatchedById,
    dispatchedByName: r.dispatchedByName,
    dispatchedByRank: r.dispatchedByRank,
    vehicles: safeParseJsonArray<DispatchVehicleSnapshot>(r.vehiclesJson),
    recipients: safeParseJsonArray<DispatchRecipient>(r.recipientsJson),
    acks: safeParseJsonArray<DispatchAck>(r.acksJson),
    createdAt: r.createdAt,
    closedAt: r.closedAt || '',
  };
}

async function listAllVehicles() {
  const store = await ensureStore();
  const [rows, detailsMap] = await Promise.all([
    store.listVehicles(),
    loadVehicleDetailsMap(),
  ]);
  return rows.map((r) => mapVehicleRow(r, detailsMap));
}

async function listAllFirefighters() {
  const store = await ensureStore();
  const [rows, ffOrgs, ffRdProfiles, ffSachgebiete] = await Promise.all([
    store.listFirefighters(),
    loadFirefighterOrgs(),
    loadRdProfileMap(FIREFIGHTER_RD_PROFILES_META_KEY),
    loadFirefighterSachgebiete(),
  ]);
  return rows.map((r) => mapFirefighterRow(r, ffOrgs, ffRdProfiles, ffSachgebiete));
}

async function listRecentDispatchAlarms() {
  const store = await ensureStore();
  return (await store.listRecentDispatchAlarms(40)).map(mapDispatchAlarmRow);
}

type ChatChannelId = 'general' | 'sg1' | 'sg2' | 'sg3';
type SgChatChannelId = 'sg1' | 'sg2' | 'sg3';

const SG_CHAT_CHANNELS: readonly SgChatChannelId[] = ['sg1', 'sg2', 'sg3'];

function normalizeChatChannel(raw: unknown): ChatChannelId {
  if (raw === 'sg1' || raw === 'sg2' || raw === 'sg3') return raw;
  return 'general';
}

function canUserAccessChatChannel(
  role: unknown,
  sgMemberships: readonly SgMembership[] | null | undefined,
  channel: ChatChannelId
): boolean {
  if (channel === 'general') return true;
  if (channel === 'sg1') return hasSg1Access(role, sgMemberships);
  if (channel === 'sg2') return hasSg2Access(role, sgMemberships);
  if (channel === 'sg3') return hasSg3Access(role, sgMemberships);
  return false;
}

async function loadRecentChatMessages(): Promise<ChatMessageRow[]> {
  const store = await ensureStore();
  return store.listRecentChatMessages(100);
}

async function insertChatMessage(
  senderId: string,
  senderName: string,
  senderRank: string,
  text: string
): Promise<ChatMessageRow> {
  const store = await ensureStore();
  const record: ChatMessageRow = {
    id: `msg_${crypto.randomBytes(8).toString('hex')}`,
    senderId,
    senderName,
    senderRank,
    text: text.trim().slice(0, 600),
    createdAt: new Date().toISOString(),
  };
  await store.insertChatMessage(record, 150);
  return record;
}

async function loadSgChatMessages(channel: SgChatChannelId): Promise<ChatMessageRow[]> {
  const store = await ensureStore();
  const raw = await store.getMeta(`sg_chat_messages_${channel}`);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m): m is ChatMessageRow => Boolean(m && typeof m === 'object' && typeof (m as ChatMessageRow).id === 'string' && typeof (m as ChatMessageRow).text === 'string'))
      .slice(-150);
  } catch {
    return [];
  }
}

async function insertSgChatMessage(
  channel: SgChatChannelId,
  senderId: string,
  senderName: string,
  senderRank: string,
  text: string
): Promise<ChatMessageRow> {
  const store = await ensureStore();
  const existing = await loadSgChatMessages(channel);
  const record: ChatMessageRow = {
    id: `sgmsg_${channel}_${crypto.randomBytes(8).toString('hex')}`,
    senderId,
    senderName,
    senderRank,
    text: text.trim().slice(0, 600),
    createdAt: new Date().toISOString(),
  };
  const next = [...existing, record].slice(-150);
  await store.setMeta(`sg_chat_messages_${channel}`, JSON.stringify(next));
  return record;
}

async function clearSgChatMessages(channel: SgChatChannelId): Promise<void> {
  const store = await ensureStore();
  await store.setMeta(`sg_chat_messages_${channel}`, '[]');
}

async function loadAccessibleSgChats(
  role: unknown,
  sgMemberships: readonly SgMembership[] | null | undefined
): Promise<Partial<Record<SgChatChannelId, ChatMessageRow[]>>> {
  const result: Partial<Record<SgChatChannelId, ChatMessageRow[]>> = {};
  for (const ch of SG_CHAT_CHANNELS) {
    if (canUserAccessChatChannel(role, sgMemberships, ch)) {
      result[ch] = await loadSgChatMessages(ch).catch(() => []);
    }
  }
  return result;
}

async function buildWatchRosterPayload() {
  const store = await ensureStore();
  const [watchGroupMeta, shiftLabelMeta, groupModeMeta, updatedAtMeta, rows] = await Promise.all([
    store.getMeta('watch_roster_group'),
    store.getMeta('watch_roster_shift'),
    store.getMeta('watch_roster_mode'),
    store.getMeta('watch_roster_updated_at'),
    store.listWatchRosterSlots(),
  ]);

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
    assignments[r.slotId] = {
      slotId: r.slotId,
      userId: r.userId,
      name: r.name,
      rank: r.rank,
      note: r.note,
      updatedAt: r.updatedAt,
      updatedBy: r.updatedBy,
    };
  }

  return {
    watchGroup: watchGroupMeta || '1. Wachabteilung',
    shiftLabel: shiftLabelMeta || '24-Stunden-Dienst · Feuerwache 2',
    groupMode: groupModeMeta === 'gruppe' ? 'gruppe' : 'staffel',
    assignments,
    updatedAt: updatedAtMeta || '',
  };
}

async function removeUserFromAllVehicles(userId: string, rpName: string): Promise<boolean> {
  const store = await ensureStore();
  const lowerName = rpName.trim().toLowerCase();
  const rows = await store.listVehicles();
  let changed = false;
  for (const r of rows) {
    const crew = parseCrewJson(r.crewJson);
    const filtered = crew.filter(
      (m) => !(m.userId === userId || m.name.trim().toLowerCase() === lowerName)
    );
    if (filtered.length !== crew.length) {
      await store.updateVehicle(r.id, { crewJson: JSON.stringify(filtered) });
      changed = true;
    }
  }
  return changed;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '10mb' }));
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  const authedChatSockets = new Map<
    WebSocket,
    { id: string; rpName: string; rank: string; role: string; sgMemberships: SgMembership[]; token: string }
  >();

  const broadcastEvent = (payload: Record<string, unknown>) => {
    const serialized = JSON.stringify(payload);
    for (const [client] of authedChatSockets) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(serialized);
      }
    }
  };

  const broadcastToSgChatChannel = (channel: SgChatChannelId, payload: Record<string, unknown>) => {
    const serialized = JSON.stringify(payload);
    for (const [client, meta] of authedChatSockets) {
      if (client.readyState !== WebSocket.OPEN) continue;
      if (canUserAccessChatChannel(meta.role, meta.sgMemberships, channel)) {
        client.send(serialized);
      }
    }
  };

  const sendEventToMatchingUsers = (
    targetUserIds: Set<string>,
    targetNamesLower: Set<string>,
    payload: Record<string, unknown>
  ): number => {
    const serialized = JSON.stringify(payload);
    let delivered = 0;
    for (const [client, meta] of authedChatSockets) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const matchById = targetUserIds.has(meta.id);
      const matchByName = targetNamesLower.has(meta.rpName.trim().toLowerCase());
      if (matchById || matchByName) {
        client.send(serialized);
        delivered += 1;
      }
    }
    return delivered;
  };

  // Automatic Sunday 23:59 Europe/Berlin weekly duty stats reset check (only after lazy store init)
  setInterval(() => {
    if (!isStoreInitialized()) return;
    void ensureWeeklyRollover(() => {
      broadcastEvent({ type: 'users:updated' });
    }).catch(() => {
      // ignore transient error
    });
  }, 60 * 1000).unref();

  // --- AUTH ROUTES ---

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    try {
      const store = await ensureStore();
      const ip = req.ip || 'local';
      if (!checkRateLimit(`reg:${ip}`, 100)) {
        res.status(429).json({ error: 'Zu viele Anfragen. Bitte kurz warten.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const isTemporary = body.accountType === 'temporary' || body.isTemporary === true;
      const requestedTrack = parseApplicantTrack(body.applicantTrack);
      const rpName =
        typeof body.rpName === 'string' ? body.rpName.replace(/\s+/g, ' ').trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const serviceNumber = isTemporary ? '' : sanitizeServiceNumber(body.serviceNumber);
      const requestedOrg = parseStrictUserOrg(body.org);
      const org: UserOrg | null = isTemporary
        ? requestedOrg ||
          (requestedTrack === 'rettungsdienst'
            ? 'bf_rd'
            : requestedTrack === 'dual'
            ? 'bf'
            : null)
        : requestedOrg;
      const applicantTrack: ApplicantTrack | undefined = isTemporary
        ? requestedTrack || (org && isRdOrg(org) ? 'rettungsdienst' : 'dual')
        : undefined;
      const rank = isTemporary
        ? org === 'ukk'
          ? 'Bewerber (Mitarbeiter UKK)'
          : org === 'bf_rd'
          ? 'Bewerber (Mitarbeiter BF-Rettungsdienst)'
          : 'Bewerber (Mitarbeiter BF)'
        : typeof body.rank === 'string'
        ? body.rank.trim().slice(0, 48)
        : '';
      const station = isTemporary
        ? ''
        : typeof body.station === 'string'
        ? body.station.trim().slice(0, 64)
        : '';

      if (!org) {
        res.status(400).json({
          error:
            'Bitte wähle deine Zuordnung aus (Mitarbeiter BF, Mitarbeiter BF-Rettungsdienst oder Mitarbeiter UKK).',
        });
        return;
      }
      if (rpName.length < 2 || rpName.length > 64) {
        res.status(400).json({ error: 'RP-Name muss zwischen 2 und 64 Zeichen lang sein.' });
        return;
      }
      if (!isTemporary && serviceNumber.length < 1) {
        res.status(400).json({
          error: 'Bitte gib deine Dienstnummer an (Pflichtfeld für Mitarbeiter-Zugänge).',
        });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Passwort muss mindestens 6 Zeichen lang sein.' });
        return;
      }

      const rpNameLower = rpName.toLowerCase();
      const existing = await store.getUserByRpNameLower(rpNameLower);

      if (existing) {
        if (existing.deletedAt) {
          res.status(409).json({
            error:
              'Dieses Konto wurde deaktiviert. Bitte einen Administrator in der Benutzerverwaltung um Wiederherstellung.',
          });
          return;
        }
        res.status(409).json({ error: 'Dieser RP-Name ist bereits registriert.' });
        return;
      }

      const isFirstUser = !isTemporary && (await store.countActiveUsers()) === 0;
      const role: UserRole = isTemporary
        ? 'user'
        : resolveDesignatedRole(rpName, isFirstUser ? 'admin' : 'user');

      const id = `rp_${crypto.randomBytes(10).toString('hex')}`;
      const passwordHash = hashPassword(password);
      const createdAt = new Date().toISOString();

      await store.insertUser({
        id,
        email: '',
        rpName,
        rpNameLower,
        rank,
        station,
        role,
        clockedIn: 0,
        clockedInAt: '',
        passwordHash,
        createdAt,
        deletedAt: '',
      });
      await saveUserOrg(id, org);
      if (isTemporary) {
        await setUserTemporaryFlag(id, true);
        if (applicantTrack) {
          await saveUserApplicantTrack(id, applicantTrack);
        }
      } else if (serviceNumber) {
        await saveUserServiceNumber(id, serviceNumber);
      }

      broadcastEvent({ type: 'users:updated' });

      const secret = await getSessionSecret();
      const nowMs = Date.now();
      const token = signToken(
        {
          uid: id,
          rpName,
          jti: crypto.randomBytes(8).toString('hex'),
          ...(applicantTrack ? { track: applicantTrack } : {}),
          iat: nowMs,
          exp: nowMs + TOKEN_TTL_MS,
        },
        secret
      );

      const resolvedAccess = isTemporary
        ? { effectiveRole: 'user' as UserRole, sgMemberships: [] as SgMembership[] }
        : await resolveEffectiveUserAccess(rpName, role, `${station || ''} ${rank || ''}`, id);

      res.status(201).json({
        token,
        user: {
          id,
          rpName,
          serviceNumber,
          rank,
          station,
          role: resolvedAccess.effectiveRole,
          sgMemberships: resolvedAccess.sgMemberships,
          org,
          isTemporary,
          ...(applicantTrack ? { applicantTrack } : {}),
          clockedIn: false,
          clockedInAt: '',
        },
      });
    } catch (error) {
      if (isUniqueViolationError(error)) {
        res.status(409).json({ error: 'Dieser RP-Name ist bereits registriert.' });
        return;
      }
      console.error('Register error:', error);
      res.status(500).json({ error: 'Registrierung fehlgeschlagen. Bitte erneut versuchen.' });
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const store = await ensureStore();
      const ip = req.ip || 'local';
      if (!checkRateLimit(`login:${ip}`, 120)) {
        res.status(429).json({ error: 'Zu viele Anmeldeversuche. Bitte später erneut versuchen.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const rpName =
        typeof body.rpName === 'string' ? body.rpName.replace(/\s+/g, ' ').trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!rpName || !password) {
        res.status(400).json({ error: 'Bitte RP-Name und Passwort eingeben.' });
        return;
      }

      const row = await store.getUserByRpNameLower(rpName.toLowerCase());

      if (!row || !verifyPassword(password, row.passwordHash)) {
        res.status(401).json({ error: 'RP-Name oder Passwort ist falsch.' });
        return;
      }

      if (row.deletedAt) {
        res.status(403).json({
          error:
            'Dieses Konto ist derzeit deaktiviert. Ein Administrator kann es in der Benutzerverwaltung jederzeit wiederherstellen.',
        });
        return;
      }

      const [userOrgs, serviceNumbers, tempMap, trackMap] = await Promise.all([
        loadUserOrgs(),
        loadUserServiceNumbers(),
        loadTemporaryAccountsMap(),
        loadApplicantTracksMap(),
      ]);
      const isTemporary = Boolean(tempMap[row.id]);
      const userOrg = normalizeUserOrg(userOrgs[row.id]);
      const requestedTrack = parseApplicantTrack(body.applicantTrack);
      // On shared temporary logins, each person's chosen track (Dualer Mitarbeiter vs. Rettungsdienst Mitarbeiter) is stored in their own session JWT
      const applicantTrack: ApplicantTrack | undefined = isTemporary
        ? requestedTrack ||
          trackMap[row.id] ||
          (isRdOrg(userOrg) ? 'rettungsdienst' : 'dual')
        : undefined;

      let storedRole = normalizeRole(row.role);
      if (!isTemporary) {
        const enforcedRole = resolveDesignatedRole(row.rpName, storedRole);
        if (enforcedRole !== storedRole) {
          await store.updateUser(row.id, { role: enforcedRole });
          storedRole = enforcedRole;
        }
      }
      const resolvedAccess = isTemporary
        ? { effectiveRole: 'user' as UserRole, sgMemberships: [] as SgMembership[] }
        : await resolveEffectiveUserAccess(
            row.rpName,
            storedRole,
            `${row.station || ''} ${row.rank || ''}`,
            row.id
          );

      const secret = await getSessionSecret();
      const invalidBeforeMap = await loadUserInvalidBeforeMap();
      const issuedAt = Math.max(Date.now(), (invalidBeforeMap[row.id] || 0) + 1);
      // Every login gets a unique jti & track so multiple people can safely stay logged into the same temporary/test account concurrently
      const token = signToken(
        {
          uid: row.id,
          rpName: row.rpName,
          jti: crypto.randomBytes(8).toString('hex'),
          ...(applicantTrack ? { track: applicantTrack } : {}),
          iat: issuedAt,
          exp: issuedAt + TOKEN_TTL_MS,
        },
        secret
      );

      res.json({
        token,
        user: {
          id: row.id,
          rpName: row.rpName,
          serviceNumber: serviceNumbers[row.id] || '',
          rank: row.rank,
          station: row.station,
          role: resolvedAccess.effectiveRole,
          sgMemberships: resolvedAccess.sgMemberships,
          org: userOrg,
          isTemporary,
          ...(applicantTrack ? { applicantTrack } : {}),
          clockedIn: Boolean(row.clockedIn),
          clockedInAt: row.clockedInAt || '',
        },
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({ error: 'Anmeldung fehlgeschlagen. Bitte erneut versuchen.' });
    }
  });

  app.get('/api/app-version', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    let version = SERVER_BOOT_VERSION;
    if (IS_PROD) {
      try {
        const htmlStat = await fs.stat(path.resolve(ROOT_DIR, 'dist', 'index.html'));
        version = `prod_${Math.floor(htmlStat.mtimeMs).toString(36)}_${htmlStat.size.toString(36)}`;
      } catch {
        // fall back to boot version
      }
    }
    res.json({ version, serverTime: new Date().toISOString() });
  });

  app.get('/api/auth/me', requireRpAuth, (req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({ user: req.rpUser });
  });

  app.patch('/api/auth/profile', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const me = req.rpUser!;
      if (me.isTemporary) {
        res.status(403).json({
          error: 'Temporäre Konten können ihr Profil nicht bearbeiten.',
        });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const nextServiceNumber =
        body.serviceNumber !== undefined
          ? sanitizeServiceNumber(body.serviceNumber)
          : me.serviceNumber;
      if (body.serviceNumber !== undefined && nextServiceNumber.length < 1) {
        res.status(400).json({ error: 'Bitte eine gültige Dienstnummer eingeben.' });
        return;
      }
      const nextRank =
        typeof body.rank === 'string' ? body.rank.trim().slice(0, 48) : me.rank;
      const nextStation =
        typeof body.station === 'string' ? body.station.trim().slice(0, 64) : me.station;

      const store = await ensureStore();
      await store.updateUser(me.id, {
        rank: nextRank,
        station: nextStation,
      });
      await saveUserServiceNumber(me.id, nextServiceNumber);
      broadcastEvent({ type: 'users:updated' });

      res.json({
        ok: true,
        user: {
          ...me,
          serviceNumber: nextServiceNumber,
          rank: nextRank,
          station: nextStation,
        },
      });
    } catch (error) {
      console.error('Update own profile error:', error);
      res.status(500).json({ error: 'Profil konnte nicht aktualisiert werden.' });
    }
  });

  app.post('/api/auth/logout', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      if (req.rpToken) {
        revokedTokens.add(req.rpToken);
      }
      if (req.rpUser && !req.rpUser.isTemporary) {
        const vehChanged = await removeUserFromAllVehicles(req.rpUser.id, req.rpUser.rpName);
        if (vehChanged) {
          broadcastEvent({ type: 'vehicles:updated' });
        }
        broadcastEvent({ type: 'users:updated' });
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Logout error:', error);
      res.status(500).json({ error: 'Abmeldung fehlgeschlagen.' });
    }
  });

  // --- DUTY & WEEKLY TRACKING ---

  app.post('/api/duty/clock-in', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      await ensureWeeklyRollover();
      const nowIso = new Date().toISOString();
      await store.updateUser(req.rpUser!.id, { clockedIn: 1, clockedInAt: nowIso });
      broadcastEvent({ type: 'users:updated' });
      res.json({ clockedIn: true, clockedInAt: nowIso });
    } catch (error) {
      console.error('Clock-in error:', error);
      res.status(500).json({ error: 'Einstempeln fehlgeschlagen.' });
    }
  });

  app.post('/api/duty/clock-out', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const weekInfo = await ensureWeeklyRollover();
      const userId = req.rpUser!.id;
      const current = await store.getUserById(userId);

      const nowIso = new Date().toISOString();
      let sessionSeconds = 0;
      if (current?.clockedIn && current.clockedInAt) {
        const startMs = new Date(current.clockedInAt).getTime();
        if (Number.isFinite(startMs)) {
          sessionSeconds = Math.max(0, Math.min(24 * 3600, Math.round((Date.now() - startMs) / 1000)));
        }
      }

      await store.updateUser(userId, { clockedIn: 0, clockedInAt: '' });

      if (sessionSeconds > 0) {
        await store.addDutyTime(weekInfo.weekKey, userId, sessionSeconds, 1, nowIso);
      }

      broadcastEvent({ type: 'users:updated' });
      res.json({ clockedIn: false, clockedInAt: '', sessionSeconds });
    } catch (error) {
      console.error('Clock-out error:', error);
      res.status(500).json({ error: 'Ausstempeln fehlgeschlagen.' });
    }
  });

  app.post('/api/duty/scba-session', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const weekInfo = await ensureWeeklyRollover();
      const body = (req.body || {}) as Record<string, unknown>;
      const squadId = typeof body.squadId === 'string' ? body.squadId.trim().slice(0, 80) : '';
      const rawNames = Array.isArray(body.memberNames) ? body.memberNames : [];
      const durationSeconds = Math.max(
        0,
        Math.min(6 * 3600, Math.round(Number(body.durationSeconds) || 0))
      );

      if (!squadId || durationSeconds < 1 || rawNames.length === 0) {
        res.status(400).json({ error: 'Ungültige Atemschutz-Sitzungsdaten.' });
        return;
      }

      const activeUsersList = await store.listActiveUsersOrderedByDuty();
      const userByLower = new Map(activeUsersList.map((u) => [u.rpNameLower, u.id]));
      const nowIso = new Date().toISOString();
      let recordedCount = 0;

      for (const rawName of rawNames) {
        if (typeof rawName !== 'string') continue;
        const lower = rawName.trim().toLowerCase();
        if (!lower) continue;
        const matchedUserId = userByLower.get(lower);
        if (!matchedUserId) continue;

        const dedupKey = `${weekInfo.weekKey}:${squadId}:${matchedUserId}`;
        const recorded = await store.recordScbaSession(
          dedupKey,
          weekInfo.weekKey,
          matchedUserId,
          durationSeconds,
          nowIso
        );
        if (recorded) recordedCount += 1;
      }

      if (recordedCount > 0) {
        broadcastEvent({ type: 'users:updated' });
      }
      res.json({ ok: true, recordedCount });
    } catch (error) {
      console.error('SCBA session error:', error);
      res.status(500).json({ error: 'Atemschutzzeit konnte nicht verbucht werden.' });
    }
  });

  app.get('/api/duty/weekly', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const weekInfo = await ensureWeeklyRollover();
      const allUsers = await store.listActiveUsersOrderedByDuty();
      const statRows = await store.listWeeklyDutyStats(weekInfo.weekKey);
      const statMap = new Map(statRows.map((s) => [s.userId, s]));
      const userOrgs = await loadUserOrgs();

      const nowMs = Date.now();
      const entries = allUsers.map((r) => {
        const st = statMap.get(r.id);
        let activeDutySeconds = 0;
        if (r.clockedIn && r.clockedInAt) {
          const startMs = new Date(r.clockedInAt).getTime();
          if (Number.isFinite(startMs)) {
            activeDutySeconds = Math.max(0, Math.round((nowMs - startMs) / 1000));
          }
        }
        const recordedDutySeconds = Number(st?.dutySeconds ?? 0) || 0;
        const scbaSeconds = Number(st?.scbaSeconds ?? 0) || 0;
        return {
          id: r.id,
          rpName: r.rpName,
          rank: r.rank,
          station: r.station,
          role: normalizeRole(r.role),
          org: normalizeUserOrg(userOrgs[r.id]),
          clockedIn: Boolean(r.clockedIn),
          clockedInAt: r.clockedInAt || '',
          dutySeconds: recordedDutySeconds,
          recordedDutySeconds,
          activeDutySeconds,
          totalDutySeconds: recordedDutySeconds + activeDutySeconds,
          dutySessions: Number(st?.dutySessions ?? 0) || 0,
          scbaSeconds,
          scbaSessions: Number(st?.scbaSessions ?? 0) || 0,
          updatedAt: st?.updatedAt || r.createdAt || '',
          createdAt: r.createdAt,
        };
      });

      res.json({
        weekKey: weekInfo.weekKey,
        weekLabel: weekInfo.weekLabel,
        nextResetIso: weekInfo.nextResetIso,
        nextResetMs: weekInfo.nextResetMs,
        nextResetLabel: weekInfo.nextResetLabel,
        entries,
      });
    } catch (error) {
      console.error('Weekly duty error:', error);
      res.status(500).json({ error: 'Wochen-Dienstzeiten konnten nicht geladen werden.' });
    }
  });

  app.get('/api/duty/active-users', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const rows = await store.listClockedInUsers();
      const userOrgs = await loadUserOrgs();
      res.json({
        users: rows.map((r) => ({
          id: r.id,
          rpName: r.rpName,
          rank: r.rank,
          station: r.station,
          org: normalizeUserOrg(userOrgs[r.id]),
          clockedInAt: r.clockedInAt,
        })),
      });
    } catch (error) {
      console.error('Active users error:', error);
      res.status(500).json({ error: 'Aktive Kollegen konnten nicht geladen werden.' });
    }
  });

  // --- SHARED MULTI-USER ASÜ STATE (OFFENE ATEMSCHUTZEINSÄTZE FÜR ALLE KOLLEGEN) ---
  const SHARED_ASU_META_KEY = 'shared_asu_state';
  const MAX_OPEN_ASU_INCIDENTS = 15;
  const MAX_ARCHIVED_ASU_INCIDENTS = 80;
  let sharedAsuMutex: Promise<void> = Promise.resolve();

  const withSharedAsuLock = async <T,>(fn: () => Promise<T>): Promise<T> => {
    const prev = sharedAsuMutex;
    let release!: () => void;
    sharedAsuMutex = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const createEmptySharedAsuState = (): SharedAsuState => ({
    version: 1,
    updatedAt: '',
    updatedBy: '',
    openIncidents: [],
    archive: [],
  });

  const isValidIncidentObj = (val: unknown): val is Incident => {
    if (!val || typeof val !== 'object') return false;
    const obj = val as Record<string, unknown>;
    return (
      typeof obj.id === 'string' &&
      obj.id.trim().length > 0 &&
      typeof obj.incidentNumber === 'string' &&
      typeof obj.keyword === 'string'
    );
  };

  const loadSharedAsuState = async (fallbackUserId?: string): Promise<SharedAsuState> => {
    const store = await ensureStore();
    const raw = await store.getMeta(SHARED_ASU_META_KEY);
    let state = createEmptySharedAsuState();

    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<SharedAsuState>;
        if (parsed && typeof parsed === 'object') {
          state = {
            version: typeof parsed.version === 'number' && parsed.version > 0 ? parsed.version : 1,
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
            updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : '',
            openIncidents: Array.isArray(parsed.openIncidents)
              ? parsed.openIncidents.filter((item) => item && isValidIncidentObj(item.incident))
              : [],
            archive: Array.isArray(parsed.archive)
              ? parsed.archive.filter((item) => item && isValidIncidentObj(item.incident))
              : [],
          };
        }
      } catch {
        state = createEmptySharedAsuState();
      }
    }

    // One-time seamless migration if legacy per-user rp_state already has an open incident
    if (
      state.openIncidents.length === 0 &&
      state.archive.length === 0 &&
      fallbackUserId
    ) {
      try {
        const legacyRaw = await store.getRpState(fallbackUserId);
        if (legacyRaw) {
          const legacy = JSON.parse(legacyRaw) as {
            incident?: Incident | null;
            squads?: Squad[];
            logs?: IncidentLog[];
            archive?: ArchivedIncidentRecord[];
          };
          let migrated = false;
          if (legacy?.incident && isValidIncidentObj(legacy.incident)) {
            state.openIncidents.push({
              incident: legacy.incident,
              squads: Array.isArray(legacy.squads) ? legacy.squads : [],
              logs: Array.isArray(legacy.logs) ? legacy.logs : [],
              updatedAtIso: new Date().toISOString(),
              updatedBy: legacy.incident.supervisor || 'Migration',
            });
            migrated = true;
          }
          if (Array.isArray(legacy?.archive) && legacy.archive.length > 0) {
            state.archive = legacy.archive
              .filter((item) => item && isValidIncidentObj(item.incident))
              .slice(0, MAX_ARCHIVED_ASU_INCIDENTS);
            migrated = true;
          }
          if (migrated) {
            state.version += 1;
            state.updatedAt = new Date().toISOString();
            await store.setMeta(SHARED_ASU_META_KEY, JSON.stringify(state));
          }
        }
      } catch {
        // ignore legacy parse issues
      }
    }

    return state;
  };

  const saveSharedAsuState = async (
    next: SharedAsuState,
    updatedBy: string
  ): Promise<SharedAsuState> => {
    const store = await ensureStore();
    const persisted: SharedAsuState = {
      ...next,
      version: (next.version || 0) + 1,
      updatedAt: new Date().toISOString(),
      updatedBy,
      openIncidents: next.openIncidents.slice(0, MAX_OPEN_ASU_INCIDENTS),
      archive: next.archive.slice(0, MAX_ARCHIVED_ASU_INCIDENTS),
    };
    await store.setMeta(SHARED_ASU_META_KEY, JSON.stringify(persisted));
    broadcastEvent({ type: 'asu_state:updated', version: persisted.version });
    return persisted;
  };

  app.get('/api/asu/shared', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const state = await loadSharedAsuState(req.rpUser!.id);
      res.json({ state });
    } catch (error) {
      console.error('Shared ASU state load error:', error);
      res.status(500).json({ error: 'Offene Atemschutzeinsätze konnten nicht geladen werden.' });
    }
  });

  app.put('/api/asu/shared/incident', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const body = (req.body || {}) as {
        incident?: unknown;
        squads?: unknown;
        logs?: unknown;
      };
      if (!isValidIncidentObj(body.incident)) {
        res.status(400).json({ error: 'Ungültige Einsatzdaten.' });
        return;
      }

      const incomingIncident = body.incident;
      const squads = Array.isArray(body.squads) ? (body.squads as Squad[]).slice(0, 40) : [];
      const logs = Array.isArray(body.logs) ? (body.logs as IncidentLog[]).slice(0, 400) : [];

      const result = await withSharedAsuLock(async () => {
        const current = await loadSharedAsuState(req.rpUser!.id);

        // Never resurrect an incident that was already archived by this or another colleague
        if (
          incomingIncident.status === 'archived' ||
          current.archive.some((a) => a.incident.id === incomingIncident.id)
        ) {
          return { state: current, alreadyArchived: true };
        }

        const session: OpenIncidentSession = {
          incident: {
            ...incomingIncident,
            status: 'active',
          },
          squads,
          logs,
          updatedAtIso: new Date().toISOString(),
          updatedBy: req.rpUser!.rpName,
        };

        const existingIdx = current.openIncidents.findIndex(
          (item) => item.incident.id === session.incident.id
        );
        const nextOpen =
          existingIdx >= 0
            ? current.openIncidents.map((item, idx) => (idx === existingIdx ? session : item))
            : [session, ...current.openIncidents];

        const persisted = await saveSharedAsuState(
          {
            ...current,
            openIncidents: nextOpen,
          },
          req.rpUser!.rpName
        );
        return { state: persisted, alreadyArchived: false };
      });

      res.json(result.alreadyArchived ? result : { state: result.state });
    } catch (error) {
      console.error('Shared ASU incident upsert error:', error);
      res.status(500).json({ error: 'Atemschutzeinsatz konnte nicht gespeichert werden.' });
    }
  });

  app.post(
    '/api/asu/shared/incident/:id/archive',
    requireRpAuth,
    async (req: AuthedRequest, res: Response) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const incidentId = String(req.params.id || '').trim();
        if (!incidentId) {
          res.status(400).json({ error: 'Ungültige Einsatz-ID.' });
          return;
        }
        const body = (req.body || {}) as { archivedRecord?: ArchivedIncidentRecord };
        const persisted = await withSharedAsuLock(async () => {
          const current = await loadSharedAsuState(req.rpUser!.id);
          const existingOpen = current.openIncidents.find((item) => item.incident.id === incidentId);
          const remainingOpen = current.openIncidents.filter(
            (item) => item.incident.id !== incidentId
          );

          let nextArchive = current.archive;
          if (body.archivedRecord && isValidIncidentObj(body.archivedRecord.incident)) {
            const rec: ArchivedIncidentRecord = {
              incident: { ...body.archivedRecord.incident, id: incidentId, status: 'archived' },
              squads: Array.isArray(body.archivedRecord.squads)
                ? body.archivedRecord.squads.slice(0, 40)
                : [],
              logs: Array.isArray(body.archivedRecord.logs)
                ? body.archivedRecord.logs.slice(0, 400)
                : [],
            };
            nextArchive = [
              rec,
              ...current.archive.filter((a) => a.incident.id !== rec.incident.id),
            ];
          } else if (existingOpen) {
            const rec: ArchivedIncidentRecord = {
              incident: {
                ...existingOpen.incident,
                status: 'archived',
                endedAtIso: existingOpen.incident.endedAtIso || new Date().toISOString(),
              },
              squads: existingOpen.squads.slice(0, 40),
              logs: existingOpen.logs.slice(0, 400),
            };
            nextArchive = [
              rec,
              ...current.archive.filter((a) => a.incident.id !== rec.incident.id),
            ];
          }

          return saveSharedAsuState(
            {
              ...current,
              openIncidents: remainingOpen,
              archive: nextArchive,
            },
            req.rpUser!.rpName
          );
        });
        res.json({ state: persisted });
      } catch (error) {
        console.error('Shared ASU incident archive error:', error);
        res.status(500).json({ error: 'Atemschutzeinsatz konnte nicht archiviert werden.' });
      }
    }
  );

  app.delete(
    '/api/asu/shared/incident/:id',
    requireRpAuth,
    async (req: AuthedRequest, res: Response) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const incidentId = String(req.params.id || '').trim();
        if (!incidentId) {
          res.status(400).json({ error: 'Ungültige Einsatz-ID.' });
          return;
        }
        const persisted = await withSharedAsuLock(async () => {
          const current = await loadSharedAsuState(req.rpUser!.id);
          const remainingOpen = current.openIncidents.filter(
            (item) => item.incident.id !== incidentId
          );
          return saveSharedAsuState(
            {
              ...current,
              openIncidents: remainingOpen,
            },
            req.rpUser!.rpName
          );
        });
        res.json({ state: persisted });
      } catch (error) {
        console.error('Shared ASU incident delete error:', error);
        res.status(500).json({ error: 'Atemschutzeinsatz konnte nicht entfernt werden.' });
      }
    }
  );

  // Backwards-compatible /api/rp-state backed by the shared ASÜ state so all colleagues stay synced
  app.get('/api/rp-state', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const shared = await loadSharedAsuState(req.rpUser!.id);
      const primary = shared.openIncidents[0] || null;
      res.json({
        state: {
          incident: primary?.incident ?? null,
          squads: primary?.squads ?? [],
          logs: primary?.logs ?? [],
          archive: shared.archive,
          openIncidents: shared.openIncidents,
        },
      });
    } catch (error) {
      console.error('RP state load error:', error);
      res.status(500).json({ error: 'Zustand konnte nicht geladen werden.' });
    }
  });

  app.put('/api/rp-state', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const body = (req.body || {}) as {
        state?: {
          incident?: unknown;
          squads?: unknown;
          logs?: unknown;
          archive?: unknown;
        };
      };
      if (!body.state || typeof body.state !== 'object') {
        res.status(400).json({ error: 'Ungültiger Zustand.' });
        return;
      }

      // Only upsert if an active incident is supplied — never wipe other colleagues' open incidents
      // and never resurrect an incident that was already archived
      if (isValidIncidentObj(body.state.incident)) {
        const incomingIncident = body.state.incident;
        const incomingSquads = Array.isArray(body.state.squads)
          ? (body.state.squads as Squad[]).slice(0, 40)
          : [];
        const incomingLogs = Array.isArray(body.state.logs)
          ? (body.state.logs as IncidentLog[]).slice(0, 400)
          : [];
        await withSharedAsuLock(async () => {
          const current = await loadSharedAsuState(req.rpUser!.id);
          if (
            incomingIncident.status !== 'archived' &&
            !current.archive.some((a) => a.incident.id === incomingIncident.id)
          ) {
            const session: OpenIncidentSession = {
              incident: { ...incomingIncident, status: 'active' },
              squads: incomingSquads,
              logs: incomingLogs,
              updatedAtIso: new Date().toISOString(),
              updatedBy: req.rpUser!.rpName,
            };
            const idx = current.openIncidents.findIndex(
              (item) => item.incident.id === session.incident.id
            );
            const nextOpen =
              idx >= 0
                ? current.openIncidents.map((item, i) => (i === idx ? session : item))
                : [session, ...current.openIncidents];
            await saveSharedAsuState({ ...current, openIncidents: nextOpen }, req.rpUser!.rpName);
          }
        });
      }

      res.json({ ok: true });
    } catch (error) {
      console.error('RP state save error:', error);
      res.status(500).json({ error: 'Zustand konnte nicht gespeichert werden.' });
    }
  });

  app.get('/api/users/directory', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const [rows, userOrgs, userRdProfiles, serviceNumbers, tempMap] = await Promise.all([
        store.listActiveUsersOrderedByDuty(),
        loadUserOrgs(),
        loadRdProfileMap(USER_RD_PROFILES_META_KEY),
        loadUserServiceNumbers(),
        loadTemporaryAccountsMap(),
      ]);
      res.json({
        users: rows
          .filter((r) => !tempMap[r.id])
          .map((r) => {
            const rd = userRdProfiles[r.id];
            return {
              id: r.id,
              rpName: r.rpName,
              serviceNumber: serviceNumbers[r.id] || '',
              rank: r.rank,
              station: r.station,
              role: normalizeRole(r.role),
              org: normalizeUserOrg(userOrgs[r.id]),
              isTemporary: false,
              clockedIn: Boolean(r.clockedIn),
              clockedInAt: r.clockedInAt || '',
              createdAt: r.createdAt,
              rdPrimaryQualification: rd?.rdPrimaryQualification || '',
              rdQualifications: rd?.rdQualifications || [],
              rdTrainingValidUntil: rd?.rdTrainingValidUntil || '2027-12-31',
              lastRdTrainingDate: rd?.lastRdTrainingDate || '',
            };
          }),
      });
    } catch (error) {
      console.error('Directory error:', error);
      res.status(500).json({ error: 'Benutzerverzeichnis konnte nicht geladen werden.' });
    }
  });

  // --- VEHICLES ---

  app.get('/api/vehicles', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      res.json({ vehicles: await listAllVehicles() });
    } catch (error) {
      console.error('Vehicles list error:', error);
      res.status(500).json({ error: 'Fahrzeuge konnten nicht geladen werden.' });
    }
  });

  app.post('/api/vehicles', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const body = (req.body || {}) as Record<string, unknown>;
      const callsign = typeof body.callsign === 'string' ? body.callsign.trim().slice(0, 64) : '';
      const vehicleType = typeof body.vehicleType === 'string' ? body.vehicleType.trim().slice(0, 48) : '';
      const station =
        typeof body.station === 'string' && body.station.trim()
          ? body.station.trim().slice(0, 64)
          : 'Feuerwache 2';
      const crewSize =
        typeof body.crewSize === 'string' && body.crewSize.trim()
          ? body.crewSize.trim().slice(0, 16)
          : '1/5';
      const status =
        typeof body.status === 'string' && ALLOWED_VEHICLE_STATUS.has(body.status)
          ? (body.status as VehicleStatus)
          : 'einsatzbereit';

      if (callsign.length < 2) {
        res.status(400).json({ error: 'Funkrufname muss mindestens 2 Zeichen lang sein.' });
        return;
      }

      const existing = await store.getVehicleByCallsignLower(callsign.toLowerCase());
      if (existing) {
        res.status(409).json({ error: 'Ein Fahrzeug mit diesem Funkrufnamen existiert bereits.' });
        return;
      }

      const id = `veh_${crypto.randomBytes(8).toString('hex')}`;
      const createdAt = new Date().toISOString();

      await store.insertVehicle({
        id,
        callsign,
        vehicleType,
        station,
        crewSize,
        status,
        crewJson: '[]',
        createdAt,
      });

      const detailsPatch = extractVehicleDetailsPatch(body);
      const savedDetails =
        Object.keys(detailsPatch).length > 0
          ? await saveVehicleDetailsForId(id, detailsPatch)
          : {};

      broadcastEvent({ type: 'vehicles:updated' });
      res.status(201).json({
        vehicle: mapVehicleRow(
          {
            id,
            callsign,
            vehicleType,
            station,
            crewSize,
            status,
            crewJson: '[]',
            createdAt,
          },
          { [id]: savedDetails }
        ),
      });
    } catch (error) {
      if (isUniqueViolationError(error)) {
        res.status(409).json({ error: 'Ein Fahrzeug mit diesem Funkrufnamen existiert bereits.' });
        return;
      }
      console.error('Create vehicle error:', error);
      res.status(500).json({ error: 'Fahrzeug konnte nicht angelegt werden.' });
    }
  });

  app.patch('/api/vehicles/:id', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '');
      const existing = await store.getVehicleById(targetId);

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
        typeof body.vehicleType === 'string'
          ? body.vehicleType.trim().slice(0, 48)
          : existing.vehicleType;
      const station =
        typeof body.station === 'string' && body.station.trim()
          ? body.station.trim().slice(0, 64)
          : existing.station;
      const crewSize =
        typeof body.crewSize === 'string' && body.crewSize.trim()
          ? body.crewSize.trim().slice(0, 16)
          : existing.crewSize;
      const status =
        typeof body.status === 'string' && ALLOWED_VEHICLE_STATUS.has(body.status)
          ? (body.status as VehicleStatus)
          : normalizeVehicleStatus(existing.status);

      await store.updateVehicle(targetId, { callsign, vehicleType, station, crewSize, status });
      const detailsPatch = extractVehicleDetailsPatch(body);
      if (Object.keys(detailsPatch).length > 0) {
        await saveVehicleDetailsForId(targetId, detailsPatch);
      }
      broadcastEvent({ type: 'vehicles:updated' });
      const [updated, detailsMap] = await Promise.all([
        store.getVehicleById(targetId),
        loadVehicleDetailsMap(),
      ]);
      res.json({ vehicle: mapVehicleRow(updated!, detailsMap) });
    } catch (error) {
      console.error('Update vehicle error:', error);
      res.status(500).json({ error: 'Fahrzeug konnte nicht aktualisiert werden.' });
    }
  });

  app.post('/api/vehicles/:id/crew/join', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '');
      const target = await store.getVehicleById(targetId);
      if (!target) {
        res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const role =
        typeof body.role === 'string' && body.role.trim()
          ? body.role.trim().slice(0, 32)
          : 'Besatzung';
      const user = req.rpUser!;

      await removeUserFromAllVehicles(user.id, user.rpName);

      const refreshed = (await store.getVehicleById(targetId))!;
      const crew = parseCrewJson(refreshed.crewJson);
      const maxCrew = parseMaxCrew(refreshed.crewSize);
      if (crew.length >= maxCrew) {
        res.status(409).json({
          error: `Fahrzeug ${refreshed.callsign} ist bereits voll besetzt (${crew.length}/${maxCrew}).`,
        });
        return;
      }

      crew.push({
        id: `crew_${crypto.randomBytes(6).toString('hex')}`,
        userId: user.id,
        name: user.rpName,
        rank: user.rank || '',
        role,
        joinedAt: new Date().toISOString(),
      });

      await store.updateVehicle(targetId, { crewJson: JSON.stringify(crew) });
      broadcastEvent({ type: 'vehicles:updated' });
      const [updated, vehiclesList] = await Promise.all([
        store.getVehicleById(targetId),
        listAllVehicles(),
      ]);
      const detailsMap = await loadVehicleDetailsMap();
      res.json({ vehicle: mapVehicleRow(updated!, detailsMap), vehicles: vehiclesList });
    } catch (error) {
      console.error('Vehicle join error:', error);
      res.status(500).json({ error: 'Aufsitzen fehlgeschlagen.' });
    }
  });

  app.post('/api/vehicles/:id/crew/leave', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '');
      const target = await store.getVehicleById(targetId);
      if (!target) {
        res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
        return;
      }

      const user = req.rpUser!;
      const lowerName = user.rpName.trim().toLowerCase();
      const crew = parseCrewJson(target.crewJson).filter(
        (m) => !(m.userId === user.id || m.name.trim().toLowerCase() === lowerName)
      );

      await store.updateVehicle(targetId, { crewJson: JSON.stringify(crew) });
      broadcastEvent({ type: 'vehicles:updated' });
      const [updated, vehiclesList, detailsMap] = await Promise.all([
        store.getVehicleById(targetId),
        listAllVehicles(),
        loadVehicleDetailsMap(),
      ]);
      res.json({ vehicle: mapVehicleRow(updated!, detailsMap), vehicles: vehiclesList });
    } catch (error) {
      console.error('Vehicle leave error:', error);
      res.status(500).json({ error: 'Absitzen fehlgeschlagen.' });
    }
  });

  app.post('/api/vehicles/:id/crew/assign', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '');
      const target = await store.getVehicleById(targetId);
      if (!target) {
        res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const requestedUserId = typeof body.userId === 'string' ? body.userId.trim() : '';
      let memberName = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
      let memberRank = typeof body.rank === 'string' ? body.rank.trim().slice(0, 48) : '';
      const role =
        typeof body.role === 'string' && body.role.trim()
          ? body.role.trim().slice(0, 32)
          : 'Besatzung';

      const resolvedUserId: string | undefined = requestedUserId || undefined;
      if (requestedUserId) {
        const userRow = await store.getUserById(requestedUserId);
        if (userRow && !userRow.deletedAt) {
          memberName = userRow.rpName;
          memberRank = userRow.rank || memberRank;
        }
      }

      if (memberName.length < 2) {
        res.status(400).json({ error: 'Bitte eine Einsatzkraft auswählen oder einen Namen eingeben.' });
        return;
      }

      await removeUserFromAllVehicles(resolvedUserId || '__none__', memberName);

      const refreshed = (await store.getVehicleById(targetId))!;
      const crew = parseCrewJson(refreshed.crewJson);
      const maxCrew = parseMaxCrew(refreshed.crewSize);
      if (crew.length >= maxCrew) {
        res.status(409).json({
          error: `Fahrzeug ${refreshed.callsign} ist bereits voll besetzt (${crew.length}/${maxCrew}).`,
        });
        return;
      }

      crew.push({
        id: `crew_${crypto.randomBytes(6).toString('hex')}`,
        userId: resolvedUserId,
        name: memberName,
        rank: memberRank,
        role,
        joinedAt: new Date().toISOString(),
      });

      await store.updateVehicle(targetId, { crewJson: JSON.stringify(crew) });
      broadcastEvent({ type: 'vehicles:updated' });
      const [updated, vehiclesList, detailsMap] = await Promise.all([
        store.getVehicleById(targetId),
        listAllVehicles(),
        loadVehicleDetailsMap(),
      ]);
      res.json({ vehicle: mapVehicleRow(updated!, detailsMap), vehicles: vehiclesList });
    } catch (error) {
      console.error('Vehicle assign error:', error);
      res.status(500).json({ error: 'Zuweisung fehlgeschlagen.' });
    }
  });

  app.delete('/api/vehicles/:id/crew/:memberId', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '');
      const memberId = String(req.params.memberId || '');
      const target = await store.getVehicleById(targetId);
      if (!target) {
        res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
        return;
      }

      const crew = parseCrewJson(target.crewJson).filter((m) => m.id !== memberId);
      await store.updateVehicle(targetId, { crewJson: JSON.stringify(crew) });
      broadcastEvent({ type: 'vehicles:updated' });
      const [updated, vehiclesList, detailsMap] = await Promise.all([
        store.getVehicleById(targetId),
        listAllVehicles(),
        loadVehicleDetailsMap(),
      ]);
      res.json({ vehicle: mapVehicleRow(updated!, detailsMap), vehicles: vehiclesList });
    } catch (error) {
      console.error('Vehicle remove crew error:', error);
      res.status(500).json({ error: 'Entfernen fehlgeschlagen.' });
    }
  });

  app.delete('/api/vehicles/:id', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '');
      const deleted = await store.deleteVehicle(targetId);
      if (!deleted) {
        res.status(404).json({ error: 'Fahrzeug nicht gefunden.' });
        return;
      }
      await deleteVehicleDetailsForId(targetId);
      broadcastEvent({ type: 'vehicles:updated' });
      res.json({ ok: true });
    } catch (error) {
      console.error('Vehicle delete error:', error);
      res.status(500).json({ error: 'Fahrzeug konnte nicht gelöscht werden.' });
    }
  });

  // --- FIREFIGHTERS ---

  app.get('/api/firefighters', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      res.json({ firefighters: await listAllFirefighters() });
    } catch (error) {
      console.error('Firefighters list error:', error);
      res.status(500).json({ error: 'Personal konnte nicht geladen werden.' });
    }
  });

  app.post('/api/firefighters', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const body = (req.body || {}) as Record<string, unknown>;
      const items = Array.isArray(body.firefighters) ? body.firefighters : [body];
      const nowIso = new Date().toISOString();

      for (const raw of items) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const name = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : '';
        if (name.length < 2) continue;

        const id =
          typeof item.id === 'string' && item.id.trim()
            ? item.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
            : `ff_${crypto.randomBytes(8).toString('hex')}`;
        const rank =
          typeof item.rank === 'string' && item.rank.trim()
            ? item.rank.trim().slice(0, 48)
            : 'Feuerwehrmann';
        const station =
          typeof item.station === 'string' && item.station.trim()
            ? item.station.trim().slice(0, 64)
            : 'Feuerwache 2';
        const g263ValidUntil =
          typeof item.g263ValidUntil === 'string' && item.g263ValidUntil.trim()
            ? item.g263ValidUntil.trim().slice(0, 16)
            : '2027-12-31';
        const lastDrillDate =
          typeof item.lastDrillDate === 'string' && item.lastDrillDate.trim()
            ? item.lastDrillDate.trim().slice(0, 16)
            : nowIso.slice(0, 10);
        const status =
          typeof item.status === 'string' && ALLOWED_FF_STATUS.has(item.status)
            ? item.status
            : 'ready';
        const defaultScbaType =
          typeof item.defaultScbaType === 'string' && ALLOWED_SCBA_TYPES.has(item.defaultScbaType)
            ? item.defaultScbaType
            : '300_6L';

        const org: UserOrg = normalizeUserOrg(item.org);

        await store.upsertFirefighter({
          id,
          name,
          rank,
          station,
          g263ValidUntil,
          lastDrillDate,
          status,
          defaultScbaType,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        await saveFirefighterOrg(id, org);
        const sachgebiet = parseSachgebiet(item.sachgebiet);
        await saveFirefighterSachgebiet(id, sachgebiet);

        const rdProfile = sanitizeRdProfileFromPayload(item);
        if (rdProfile) {
          await saveRdProfile(FIREFIGHTER_RD_PROFILES_META_KEY, id, rdProfile);
        }
      }

      invalidateOrganigrammSg1Cache();
      broadcastEvent({ type: 'firefighters:updated' });
      broadcastEvent({ type: 'users:updated' });
      res.status(201).json({ firefighters: await listAllFirefighters() });
    } catch (error) {
      console.error('Create firefighter error:', error);
      res.status(500).json({ error: 'Einsatzkraft konnte nicht gespeichert werden.' });
    }
  });

  app.put('/api/firefighters/:id', requireRpAuth, requireApplicantReviewAccess, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      const existing = await store.getFirefighterById(targetId);

      if (!existing) {
        res.status(404).json({ error: 'Einsatzkraft nicht gefunden.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const name =
        typeof body.name === 'string' && body.name.trim().length >= 2
          ? body.name.trim().slice(0, 80)
          : existing.name;
      const rank =
        typeof body.rank === 'string' && body.rank.trim()
          ? body.rank.trim().slice(0, 48)
          : existing.rank;
      const station =
        typeof body.station === 'string' && body.station.trim()
          ? body.station.trim().slice(0, 64)
          : existing.station;
      const g263ValidUntil =
        typeof body.g263ValidUntil === 'string' && body.g263ValidUntil.trim()
          ? body.g263ValidUntil.trim().slice(0, 16)
          : existing.g263ValidUntil;
      const lastDrillDate =
        typeof body.lastDrillDate === 'string' && body.lastDrillDate.trim()
          ? body.lastDrillDate.trim().slice(0, 16)
          : existing.lastDrillDate;
      const status =
        typeof body.status === 'string' && ALLOWED_FF_STATUS.has(body.status)
          ? body.status
          : existing.status;
      const defaultScbaType =
        typeof body.defaultScbaType === 'string' && ALLOWED_SCBA_TYPES.has(body.defaultScbaType)
          ? body.defaultScbaType
          : existing.defaultScbaType;
      const updatedAt = new Date().toISOString();

      if (body.org !== undefined) {
        const parsedOrg = parseStrictUserOrg(body.org);
        if (!parsedOrg) {
          res.status(400).json({ error: 'Ungültige Zuordnung (erlaubt: bf, bf_rd oder ukk).' });
          return;
        }
        await saveFirefighterOrg(targetId, parsedOrg);
      }

      if (body.sachgebiet !== undefined) {
        await saveFirefighterSachgebiet(targetId, parseSachgebiet(body.sachgebiet));
      }

      const existingRdMap = await loadRdProfileMap(FIREFIGHTER_RD_PROFILES_META_KEY);
      const nextRdProfile = sanitizeRdProfileFromPayload(body, existingRdMap[targetId]);
      if (nextRdProfile) {
        await saveRdProfile(FIREFIGHTER_RD_PROFILES_META_KEY, targetId, nextRdProfile);
      }

      await store.updateFirefighter(targetId, {
        name,
        rank,
        station,
        g263ValidUntil,
        lastDrillDate,
        status,
        defaultScbaType,
        updatedAt,
      });

      invalidateOrganigrammSg1Cache();
      broadcastEvent({ type: 'firefighters:updated' });
      broadcastEvent({ type: 'users:updated' });
      res.json({ firefighters: await listAllFirefighters() });
    } catch (error) {
      console.error('Update firefighter error:', error);
      res.status(500).json({ error: 'Einsatzkraft konnte nicht aktualisiert werden.' });
    }
  });

  app.delete('/api/firefighters', requireRpAuth, requireRpAdmin, async (_req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      await store.deleteAllFirefighters();
      await store.setMeta(FIREFIGHTER_ORGS_META_KEY, '{}');
      await store.setMeta(FIREFIGHTER_SACHGEBIETE_META_KEY, '{}');
      await store.setMeta(FIREFIGHTER_RD_PROFILES_META_KEY, '{}');
      invalidateOrganigrammSg1Cache();
      broadcastEvent({ type: 'firefighters:updated' });
      broadcastEvent({ type: 'users:updated' });
      res.json({ ok: true, firefighters: [] });
    } catch (error) {
      console.error('Clear firefighters error:', error);
      res.status(500).json({ error: 'Personal konnte nicht geleert werden.' });
    }
  });

  app.delete('/api/firefighters/:id', requireRpAuth, requireRpAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      await store.deleteFirefighter(targetId);
      await deleteFirefighterOrg(targetId);
      await deleteFirefighterSachgebiet(targetId);
      await deleteRdProfile(FIREFIGHTER_RD_PROFILES_META_KEY, targetId);
      invalidateOrganigrammSg1Cache();
      broadcastEvent({ type: 'firefighters:updated' });
      broadcastEvent({ type: 'users:updated' });
      res.json({ ok: true, firefighters: await listAllFirefighters() });
    } catch (error) {
      console.error('Delete firefighter error:', error);
      res.status(500).json({ error: 'Einsatzkraft konnte nicht gelöscht werden.' });
    }
  });

  // --- SG 1–3 BF & LEITUNG: TEMPORÄRE KONTEN FREISCHALTEN & DIENSTNUMMERN PFLEGEN ---

  app.get(
    '/api/sg2/accounts',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const store = await ensureStore();
        const [rows, userOrgs, serviceNumbers, tempMap, trackMap] = await Promise.all([
          store.listAllUsersOrderedByCreated(),
          loadUserOrgs(),
          loadUserServiceNumbers(),
          loadTemporaryAccountsMap(),
          loadApplicantTracksMap(),
        ]);
        const activeRows = rows.filter((r) => !r.deletedAt);
        const mapped = activeRows.map((r) => {
          const isTemp = Boolean(tempMap[r.id]);
          const uOrg = normalizeUserOrg(userOrgs[r.id]);
          const applicantTrack: ApplicantTrack | undefined = isTemp
            ? trackMap[r.id] || (isRdOrg(uOrg) ? 'rettungsdienst' : 'dual')
            : undefined;
          return {
            id: r.id,
            rpName: r.rpName,
            serviceNumber: serviceNumbers[r.id] || '',
            rank: r.rank,
            station: r.station,
            role: isTemp ? ('user' as UserRole) : normalizeRole(r.role),
            org: uOrg,
            isTemporary: isTemp,
            ...(applicantTrack ? { applicantTrack } : {}),
            createdAt: r.createdAt,
          };
        });
        res.json({
          temporaryAccounts: mapped.filter((u) => u.isTemporary),
          regularAccounts: mapped.filter((u) => !u.isTemporary),
        });
      } catch (error) {
        console.error('SG2 accounts list error:', error);
        res.status(500).json({ error: 'Konten konnten nicht geladen werden.' });
      }
    }
  );

  app.post(
    '/api/sg2/temporary-accounts/:id/convert',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (req: AuthedRequest, res: Response) => {
      try {
        const store = await ensureStore();
        const targetId = String(req.params.id || '').trim();
        const target = await store.getUserById(targetId);
        if (!target || target.deletedAt) {
          res.status(404).json({ error: 'Temporäres Konto nicht gefunden.' });
          return;
        }
        const tempMap = await loadTemporaryAccountsMap();
        if (!tempMap[targetId]) {
          res.status(400).json({ error: 'Dieses Konto ist bereits ein vollwertiges Mitarbeiter-Konto.' });
          return;
        }

        const body = (req.body || {}) as Record<string, unknown>;
        const serviceNumber = sanitizeServiceNumber(body.serviceNumber);
        if (serviceNumber.length < 2) {
          res.status(400).json({
            error: 'Bitte eine gültige Dienstnummer (mind. 2 Zeichen) für die Umwandlung angeben.',
          });
          return;
        }

        const userOrgs = await loadUserOrgs();
        const parsedOrg = body.org !== undefined ? parseStrictUserOrg(body.org) : null;
        if (body.org !== undefined && !parsedOrg) {
          res.status(400).json({ error: 'Ungültige Zuordnung (erlaubt: bf, bf_rd oder ukk).' });
          return;
        }
        const nextOrg: UserOrg = parsedOrg || normalizeUserOrg(userOrgs[targetId]);
        const nextRank =
          typeof body.rank === 'string'
            ? body.rank.trim().slice(0, 48)
            : target.rank.startsWith('Bewerber (')
            ? ''
            : target.rank;
        const nextStation =
          typeof body.station === 'string'
            ? body.station.trim().slice(0, 64)
            : nextOrg === 'ukk'
            ? 'Unfallklinikum Köln (UKK)'
            : 'Feuerwache 2';

        await store.updateUser(targetId, {
          rank: nextRank,
          station: nextStation,
          role: 'user',
        });
        await saveUserOrg(targetId, nextOrg);
        await saveUserServiceNumber(targetId, serviceNumber);
        await setUserTemporaryFlag(targetId, false);
        await saveUserApplicantTrack(targetId, null);

        broadcastEvent({ type: 'users:updated' });

        res.json({
          ok: true,
          user: {
            id: targetId,
            rpName: target.rpName,
            serviceNumber,
            rank: nextRank,
            station: nextStation,
            role: 'user',
            org: nextOrg,
            isTemporary: false,
            createdAt: target.createdAt,
          },
        });
      } catch (error) {
        console.error('SG2 convert temporary account error:', error);
        res.status(500).json({ error: 'Umwandlung in ein vollwertiges Konto fehlgeschlagen.' });
      }
    }
  );

  app.patch(
    '/api/sg2/accounts/:id/service-number',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (req: AuthedRequest, res: Response) => {
      try {
        const store = await ensureStore();
        const targetId = String(req.params.id || '').trim();
        const target = await store.getUserById(targetId);
        if (!target || target.deletedAt) {
          res.status(404).json({ error: 'Mitarbeiter-Konto nicht gefunden.' });
          return;
        }
        const body = (req.body || {}) as Record<string, unknown>;
        const serviceNumber = sanitizeServiceNumber(body.serviceNumber);
        if (serviceNumber.length < 2) {
          res.status(400).json({ error: 'Bitte eine gültige Dienstnummer (mind. 2 Zeichen) eingeben.' });
          return;
        }
        await saveUserServiceNumber(targetId, serviceNumber);
        broadcastEvent({ type: 'users:updated' });
        res.json({
          ok: true,
          id: targetId,
          serviceNumber,
        });
      } catch (error) {
        console.error('SG2 update service number error:', error);
        res.status(500).json({ error: 'Dienstnummer konnte nicht gespeichert werden.' });
      }
    }
  );

  app.patch(
    '/api/sg2/accounts/:id/org',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (req: AuthedRequest, res: Response) => {
      try {
        const store = await ensureStore();
        const targetId = String(req.params.id || '').trim();
        const target = await store.getUserById(targetId);
        if (!target || target.deletedAt) {
          res.status(404).json({ error: 'Mitarbeiter-Konto nicht gefunden.' });
          return;
        }
        const body = (req.body || {}) as Record<string, unknown>;
        const nextOrg = parseStrictUserOrg(body.org);
        if (!nextOrg) {
          res.status(400).json({
            error: 'Ungültige Zuordnung (erlaubt: Mitarbeiter BF, Mitarbeiter BF-Rettungsdienst oder Mitarbeiter UKK).',
          });
          return;
        }
        await saveUserOrg(targetId, nextOrg);
        const tempMap = await loadTemporaryAccountsMap();
        if (tempMap[targetId]) {
          await saveUserApplicantTrack(targetId, isRdOrg(nextOrg) ? 'rettungsdienst' : 'dual');
        }
        let nextStation = target.station;
        if (typeof body.station === 'string' && body.station.trim()) {
          nextStation = body.station.trim().slice(0, 64);
          await store.updateUser(targetId, { station: nextStation });
        }
        invalidateOrganigrammSg1Cache();
        broadcastEvent({ type: 'users:updated' });
        res.json({
          ok: true,
          id: targetId,
          org: nextOrg,
          station: nextStation,
        });
      } catch (error) {
        console.error('SG org update error:', error);
        res.status(500).json({ error: 'Mitarbeiter-Zuordnung konnte nicht gespeichert werden.' });
      }
    }
  );

  app.delete(
    '/api/sg2/temporary-accounts/:id',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (req: AuthedRequest, res: Response) => {
      try {
        const store = await ensureStore();
        const targetId = String(req.params.id || '').trim();
        const target = await store.getUserById(targetId);
        if (!target || target.deletedAt) {
          res.status(404).json({ error: 'Temporäres Konto nicht gefunden.' });
          return;
        }
        const tempMap = await loadTemporaryAccountsMap();
        if (!tempMap[targetId]) {
          res.status(403).json({
            error: 'Über diesen Bereich können nur temporäre Bewerber-Konten entfernt werden.',
          });
          return;
        }
        await store.deactivateUser(targetId, new Date().toISOString());
        await setUserTemporaryFlag(targetId, false);
        broadcastEvent({ type: 'users:updated' });
        res.json({ ok: true });
      } catch (error) {
        console.error('SG2 delete temporary account error:', error);
        res.status(500).json({ error: 'Temporäres Konto konnte nicht entfernt werden.' });
      }
    }
  );

  // --- ADMIN USERS ---

  app.get('/api/admin/users', requireRpAuth, requireRpAdmin, async (_req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const [rows, userOrgs, userRdProfiles, serviceNumbers, tempMap, explicitSgMap] = await Promise.all([
        store.listAllUsersOrderedByCreated(),
        loadUserOrgs(),
        loadRdProfileMap(USER_RD_PROFILES_META_KEY),
        loadUserServiceNumbers(),
        loadTemporaryAccountsMap(),
        loadUserSgMembershipsMap(),
      ]);
      const mapRow = async (r: UserRow) => {
        const rd = userRdProfiles[r.id];
        const isTemp = Boolean(tempMap[r.id]);
        const storedRole = isTemp ? ('user' as UserRole) : normalizeRole(r.role);
        const resolved = isTemp
          ? { effectiveRole: 'user' as UserRole, sgMemberships: [] as SgMembership[] }
          : await resolveEffectiveUserAccess(
              r.rpName,
              storedRole,
              `${r.station || ''} ${r.rank || ''}`,
              r.id
            );
        return {
          id: r.id,
          rpName: r.rpName,
          serviceNumber: serviceNumbers[r.id] || '',
          rank: r.rank,
          station: r.station,
          role: storedRole,
          effectiveRole: resolved.effectiveRole,
          sgMemberships: resolved.sgMemberships,
          explicitSgMemberships: isTemp ? [] : explicitSgMap[r.id] || [],
          org: normalizeUserOrg(userOrgs[r.id]),
          isTemporary: isTemp,
          clockedIn: Boolean(r.clockedIn),
          clockedInAt: r.clockedInAt || '',
          createdAt: r.createdAt,
          deletedAt: r.deletedAt || '',
          rdPrimaryQualification: rd?.rdPrimaryQualification || '',
          rdQualifications: rd?.rdQualifications || [],
          rdTrainingValidUntil: rd?.rdTrainingValidUntil || '2027-12-31',
          lastRdTrainingDate: rd?.lastRdTrainingDate || '',
        };
      };
      const [activeUsers, deletedUsers] = await Promise.all([
        Promise.all(rows.filter((r) => !r.deletedAt).map(mapRow)),
        Promise.all(rows.filter((r) => Boolean(r.deletedAt)).map(mapRow)),
      ]);
      res.json({
        users: activeUsers,
        deletedUsers,
      });
    } catch (error) {
      console.error('Admin users error:', error);
      res.status(500).json({ error: 'Benutzerliste konnte nicht geladen werden.' });
    }
  });

  app.post('/api/admin/users', requireRpAuth, requireRpAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const body = (req.body || {}) as Record<string, unknown>;
      const rpName =
        typeof body.rpName === 'string' ? body.rpName.replace(/\s+/g, ' ').trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      const isTemporary = body.isTemporary === true;
      const serviceNumber = isTemporary ? '' : sanitizeServiceNumber(body.serviceNumber);
      const rank = typeof body.rank === 'string' ? body.rank.trim().slice(0, 48) : '';
      const station = typeof body.station === 'string' ? body.station.trim().slice(0, 64) : '';
      const requestedRole: UserRole = isTemporary ? 'user' : normalizeUserRole(body.role);
      const actorRole: UserRole = req.rpUser!.role;
      const org: UserOrg = normalizeUserOrg(body.org);

      if (rpName.length < 2 || rpName.length > 64) {
        res.status(400).json({ error: 'RP-Name muss zwischen 2 und 64 Zeichen lang sein.' });
        return;
      }
      if (password.length < 6 || password.length > 128) {
        res.status(400).json({ error: 'Passwort muss mindestens 6 Zeichen lang sein.' });
        return;
      }

      if (requestedRole === 'owner' && !isOwnerName(rpName)) {
        res.status(403).json({
          error: 'Die Rolle „Inhaber“ ist ausschließlich für Werner Prinz reserviert.',
        });
        return;
      }

      if (
        (requestedRole === 'admin' || requestedRole === 'superadmin') &&
        !canManageAdminRoles(actorRole)
      ) {
        res.status(403).json({
          error:
            'Normale Administratoren können keine Administratoren oder Superadmins ernennen.',
        });
        return;
      }

      const role: UserRole = isTemporary ? 'user' : resolveDesignatedRole(rpName, requestedRole);
      if (role === 'superadmin') {
        const currentSuperAdmins = await countActiveSuperAdmins(store);
        if (currentSuperAdmins >= MAX_SUPERADMINS) {
          res.status(400).json({
            error: `Es sind maximal ${MAX_SUPERADMINS} Superadmins zulässig.`,
          });
          return;
        }
      }

      const rpNameLower = rpName.toLowerCase();
      const existing = await store.getUserByRpNameLower(rpNameLower);

      const requestedSgs = isTemporary ? [] : parseSgMembershipsList(body.sgMemberships);

      if (existing) {
        if (existing.deletedAt) {
          const existingRole = normalizeRole(existing.role);
          if (getRoleTier(existingRole) > getRoleTier(actorRole)) {
            res.status(403).json({
              error: 'Du kannst dieses geschützte Konto nicht überschreiben.',
            });
            return;
          }
          const passwordHash = hashPassword(password);
          await store.updateUser(existing.id, {
            rpName,
            rpNameLower,
            rank,
            station,
            role,
            passwordHash,
            deletedAt: '',
            clockedIn: 0,
            clockedInAt: '',
          });
          await saveUserOrg(existing.id, org);
          await saveUserServiceNumber(existing.id, serviceNumber);
          await setUserTemporaryFlag(existing.id, isTemporary);
          await saveUserSgMemberships(existing.id, requestedSgs);
          const restoredRd = sanitizeRdProfileFromPayload(body);
          if (restoredRd) {
            await saveRdProfile(USER_RD_PROFILES_META_KEY, existing.id, restoredRd);
          }
          invalidateOrganigrammSg1Cache();
          const resolvedRestored = isTemporary
            ? { effectiveRole: 'user' as UserRole, sgMemberships: [] as SgMembership[] }
            : await resolveEffectiveUserAccess(rpName, role, `${station} ${rank}`, existing.id);
          broadcastEvent({ type: 'users:updated' });
          res.status(201).json({
            user: {
              id: existing.id,
              rpName,
              serviceNumber,
              rank,
              station,
              role,
              effectiveRole: resolvedRestored.effectiveRole,
              sgMemberships: resolvedRestored.sgMemberships,
              explicitSgMemberships: requestedSgs,
              org,
              isTemporary,
              clockedIn: false,
              clockedInAt: '',
              createdAt: existing.createdAt,
              deletedAt: '',
              rdPrimaryQualification: restoredRd?.rdPrimaryQualification || '',
              rdQualifications: restoredRd?.rdQualifications || [],
              rdTrainingValidUntil: restoredRd?.rdTrainingValidUntil || '2027-12-31',
              lastRdTrainingDate: restoredRd?.lastRdTrainingDate || '',
            },
          });
          return;
        }
        res.status(409).json({ error: 'Dieser RP-Name ist bereits vergeben.' });
        return;
      }

      const id = `rp_${crypto.randomBytes(10).toString('hex')}`;
      const passwordHash = hashPassword(password);
      const createdAt = new Date().toISOString();

      await store.insertUser({
        id,
        email: '',
        rpName,
        rpNameLower,
        rank,
        station,
        role,
        clockedIn: 0,
        clockedInAt: '',
        passwordHash,
        createdAt,
        deletedAt: '',
      });
      await saveUserOrg(id, org);
      if (serviceNumber) {
        await saveUserServiceNumber(id, serviceNumber);
      }
      if (isTemporary) {
        await setUserTemporaryFlag(id, true);
      }
      if (requestedSgs.length > 0) {
        await saveUserSgMemberships(id, requestedSgs);
      }
      const createdRd = sanitizeRdProfileFromPayload(body);
      if (createdRd) {
        await saveRdProfile(USER_RD_PROFILES_META_KEY, id, createdRd);
      }

      invalidateOrganigrammSg1Cache();
      const resolvedCreated = isTemporary
        ? { effectiveRole: 'user' as UserRole, sgMemberships: [] as SgMembership[] }
        : await resolveEffectiveUserAccess(rpName, role, `${station} ${rank}`, id);
      broadcastEvent({ type: 'users:updated' });
      res.status(201).json({
        user: {
          id,
          rpName,
          serviceNumber,
          rank,
          station,
          role,
          effectiveRole: resolvedCreated.effectiveRole,
          sgMemberships: resolvedCreated.sgMemberships,
          explicitSgMemberships: requestedSgs,
          org,
          isTemporary,
          clockedIn: false,
          clockedInAt: '',
          createdAt,
          deletedAt: '',
          rdPrimaryQualification: createdRd?.rdPrimaryQualification || '',
          rdQualifications: createdRd?.rdQualifications || [],
          rdTrainingValidUntil: createdRd?.rdTrainingValidUntil || '2027-12-31',
          lastRdTrainingDate: createdRd?.lastRdTrainingDate || '',
        },
      });
    } catch (error) {
      if (isUniqueViolationError(error)) {
        res.status(409).json({ error: 'Dieser RP-Name ist bereits vergeben.' });
        return;
      }
      console.error('Admin create user error:', error);
      res.status(500).json({ error: 'Benutzer konnte nicht angelegt werden.' });
    }
  });

  app.patch('/api/admin/users/:id', requireRpAuth, requireRpAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '').trim();
      const target = await store.getUserById(targetId);
      if (!target || target.deletedAt) {
        res.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }

      const actorRole: UserRole = req.rpUser!.role;
      const targetRole: UserRole = normalizeRole(target.role);
      const isSelf = targetId === req.rpUser!.id;

      if (!isSelf && targetRole === 'owner') {
        res.status(403).json({
          error: 'Das Inhaber-Konto kann nicht von anderen Benutzern bearbeitet werden.',
        });
        return;
      }
      if (!isSelf && getRoleTier(targetRole) > getRoleTier(actorRole)) {
        res.status(403).json({
          error: 'Du kannst kein Konto mit höherer Berechtigungsstufe bearbeiten.',
        });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const nextRpName =
        typeof body.rpName === 'string'
          ? body.rpName.replace(/\s+/g, ' ').trim()
          : target.rpName;
      const nextRank =
        typeof body.rank === 'string' ? body.rank.trim().slice(0, 48) : target.rank;
      const nextStation =
        typeof body.station === 'string' ? body.station.trim().slice(0, 64) : target.station;

      if (nextRpName.length < 2 || nextRpName.length > 64) {
        res.status(400).json({ error: 'RP-Name muss zwischen 2 und 64 Zeichen lang sein.' });
        return;
      }

      const nextRpNameLower = nextRpName.toLowerCase();
      if (nextRpNameLower !== target.rpNameLower) {
        const collision = await store.getUserByRpNameLower(nextRpNameLower);
        if (collision && collision.id !== targetId) {
          res.status(409).json({ error: 'Dieser RP-Name ist bereits vergeben.' });
          return;
        }
      }

      const [userOrgs, serviceNumbers, tempMap] = await Promise.all([
        loadUserOrgs(),
        loadUserServiceNumbers(),
        loadTemporaryAccountsMap(),
      ]);
      let nextOrg: UserOrg = normalizeUserOrg(userOrgs[targetId]);
      if (body.org !== undefined) {
        const parsedOrg = parseStrictUserOrg(body.org);
        if (!parsedOrg) {
          res.status(400).json({ error: 'Ungültige Zuordnung (erlaubt: bf, bf_rd oder ukk).' });
          return;
        }
        nextOrg = parsedOrg;
      }

      const nextServiceNumber =
        body.serviceNumber !== undefined
          ? sanitizeServiceNumber(body.serviceNumber)
          : serviceNumbers[targetId] || '';
      const nextIsTemporary =
        typeof body.isTemporary === 'boolean'
          ? body.isTemporary
          : Boolean(tempMap[targetId]);

      let nextRole: UserRole = targetRole;
      if (body.role !== undefined) {
        const requestedRole = normalizeUserRole(body.role);
        if (requestedRole !== targetRole) {
          if (targetRole === 'owner' || isOwnerName(nextRpName)) {
            res.status(403).json({
              error: 'Die Rolle des Inhabers (Werner Prinz) kann nicht geändert werden.',
            });
            return;
          }
          if (requestedRole === 'owner') {
            res.status(403).json({
              error: 'Die Rolle „Inhaber“ ist ausschließlich für Werner Prinz reserviert.',
            });
            return;
          }
          if (!canManageAdminRoles(actorRole)) {
            if (
              requestedRole === 'admin' ||
              requestedRole === 'superadmin' ||
              targetRole === 'admin' ||
              targetRole === 'superadmin'
            ) {
              res.status(403).json({
                error:
                  'Normale Administratoren können keine Admin- oder Superadmin-Rollen vergeben oder entziehen.',
              });
              return;
            }
          }
          if (requestedRole === 'superadmin') {
            const activeSuperAdmins = await countActiveSuperAdmins(store, targetId);
            if (activeSuperAdmins >= MAX_SUPERADMINS) {
              res.status(400).json({
                error: `Es sind maximal ${MAX_SUPERADMINS} Superadmins zulässig.`,
              });
              return;
            }
          }
          nextRole = requestedRole;
        }
      }

      nextRole = nextIsTemporary ? 'user' : resolveDesignatedRole(nextRpName, nextRole);

      if (isAdminOrHigher(targetRole) && !isAdminOrHigher(nextRole)) {
        if (isSelf) {
          res.status(400).json({ error: 'Du kannst dir selbst nicht deine Rechte entziehen.' });
          return;
        }
        const adminCount = await store.countActiveAdmins();
        if (adminCount <= 1) {
          res.status(400).json({ error: 'Es muss mindestens ein Administrator bestehen bleiben.' });
          return;
        }
      }

      const updatePatch: Parameters<AppStore['updateUser']>[1] = {
        rpName: nextRpName,
        rpNameLower: nextRpNameLower,
        rank: nextRank,
        station: nextStation,
        role: nextRole,
      };

      if (typeof body.password === 'string' && body.password.length > 0) {
        if (body.password.length < 6 || body.password.length > 128) {
          res.status(400).json({ error: 'Neues Passwort muss zwischen 6 und 128 Zeichen lang sein.' });
          return;
        }
        updatePatch.passwordHash = hashPassword(body.password);
      }

      await store.updateUser(targetId, updatePatch);
      await saveUserOrg(targetId, nextOrg);
      await saveUserServiceNumber(targetId, nextServiceNumber);
      await setUserTemporaryFlag(targetId, nextIsTemporary);
      if (body.sgMemberships !== undefined) {
        await saveUserSgMemberships(
          targetId,
          nextIsTemporary ? [] : parseSgMembershipsList(body.sgMemberships)
        );
      }

      const existingUserRdMap = await loadRdProfileMap(USER_RD_PROFILES_META_KEY);
      const savedRd =
        sanitizeRdProfileFromPayload(body, existingUserRdMap[targetId]) ||
        existingUserRdMap[targetId];
      if (sanitizeRdProfileFromPayload(body, existingUserRdMap[targetId])) {
        await saveRdProfile(USER_RD_PROFILES_META_KEY, targetId, savedRd!);
      }

      invalidateOrganigrammSg1Cache();
      const [explicitSgMap, resolvedUpdated] = await Promise.all([
        loadUserSgMembershipsMap(),
        nextIsTemporary
          ? Promise.resolve({ effectiveRole: 'user' as UserRole, sgMemberships: [] as SgMembership[] })
          : resolveEffectiveUserAccess(nextRpName, nextRole, `${nextStation} ${nextRank}`, targetId),
      ]);
      broadcastEvent({ type: 'users:updated' });

      res.json({
        ok: true,
        user: {
          id: targetId,
          rpName: nextRpName,
          serviceNumber: nextServiceNumber,
          rank: nextRank,
          station: nextStation,
          role: nextRole,
          effectiveRole: resolvedUpdated.effectiveRole,
          sgMemberships: resolvedUpdated.sgMemberships,
          explicitSgMemberships: nextIsTemporary ? [] : explicitSgMap[targetId] || [],
          org: nextOrg,
          isTemporary: nextIsTemporary,
          clockedIn: Boolean(target.clockedIn),
          clockedInAt: target.clockedInAt || '',
          createdAt: target.createdAt,
          deletedAt: '',
          rdPrimaryQualification: savedRd?.rdPrimaryQualification || '',
          rdQualifications: savedRd?.rdQualifications || [],
          rdTrainingValidUntil: savedRd?.rdTrainingValidUntil || '2027-12-31',
          lastRdTrainingDate: savedRd?.lastRdTrainingDate || '',
        },
      });
    } catch (error) {
      if (isUniqueViolationError(error)) {
        res.status(409).json({ error: 'Dieser RP-Name ist bereits vergeben.' });
        return;
      }
      console.error('Admin update user error:', error);
      res.status(500).json({ error: 'Benutzer konnte nicht aktualisiert werden.' });
    }
  });

  app.patch('/api/admin/users/:id/role', requireRpAuth, requireRpAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '');
      const body = (req.body || {}) as Record<string, unknown>;
      const requestedRole: UserRole = normalizeUserRole(body.role);

      const target = await store.getUserById(targetId);
      if (!target || target.deletedAt) {
        res.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }

      const actorRole: UserRole = req.rpUser!.role;
      const targetRole: UserRole = normalizeRole(target.role);

      if (targetId === req.rpUser!.id) {
        res.status(400).json({ error: 'Du kannst deine eigene Rolle nicht ändern.' });
        return;
      }
      if (targetRole === 'owner' || isOwnerName(target.rpName)) {
        res.status(403).json({
          error: 'Die Rolle des Inhabers (Werner Prinz) kann nicht geändert werden.',
        });
        return;
      }
      if (requestedRole === 'owner') {
        res.status(403).json({
          error: 'Die Rolle „Inhaber“ ist ausschließlich für Werner Prinz reserviert.',
        });
        return;
      }
      if (getRoleTier(targetRole) > getRoleTier(actorRole)) {
        res.status(403).json({
          error: 'Du kannst die Rolle eines Kontos mit höherer Berechtigungsstufe nicht ändern.',
        });
        return;
      }
      if (!canManageAdminRoles(actorRole)) {
        if (
          requestedRole === 'admin' ||
          requestedRole === 'superadmin' ||
          targetRole === 'admin' ||
          targetRole === 'superadmin'
        ) {
          res.status(403).json({
            error:
              'Normale Administratoren können niemanden zum Administrator oder Superadmin machen und keine Admin-Rechte entziehen.',
          });
          return;
        }
      }
      if (requestedRole === 'superadmin' && targetRole !== 'superadmin') {
        const activeSuperAdmins = await countActiveSuperAdmins(store, targetId);
        if (activeSuperAdmins >= MAX_SUPERADMINS) {
          res.status(400).json({
            error: `Es sind maximal ${MAX_SUPERADMINS} Superadmins zulässig.`,
          });
          return;
        }
      }

      if (isAdminOrHigher(targetRole) && !isAdminOrHigher(requestedRole)) {
        const adminCount = await store.countActiveAdmins();
        if (adminCount <= 1) {
          res.status(400).json({ error: 'Es muss mindestens ein Administrator bestehen bleiben.' });
          return;
        }
      }

      const nextRole = resolveDesignatedRole(target.rpName, requestedRole);
      await store.updateUser(targetId, { role: nextRole });
      invalidateOrganigrammSg1Cache();
      const resolvedAfterRole = await resolveEffectiveUserAccess(
        target.rpName,
        nextRole,
        `${target.station || ''} ${target.rank || ''}`,
        targetId
      );
      broadcastEvent({ type: 'users:updated' });
      res.json({
        ok: true,
        id: targetId,
        role: nextRole,
        effectiveRole: resolvedAfterRole.effectiveRole,
        sgMemberships: resolvedAfterRole.sgMemberships,
      });
    } catch (error) {
      console.error('Admin toggle role error:', error);
      res.status(500).json({ error: 'Rolle konnte nicht geändert werden.' });
    }
  });

  app.post('/api/admin/users/:id/clock-out', requireRpAuth, requireRpAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '').trim();
      if (!targetId) {
        res.status(400).json({ error: 'Ungültige Benutzer-ID.' });
        return;
      }

      const target = await store.getUserById(targetId);
      if (!target || target.deletedAt) {
        res.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }

      const weekInfo = await ensureWeeklyRollover();
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const wasClockedIn = Boolean(target.clockedIn);
      let sessionSeconds = 0;

      if (wasClockedIn) {
        if (target.clockedInAt) {
          const startMs = new Date(target.clockedInAt).getTime();
          if (Number.isFinite(startMs)) {
            sessionSeconds = Math.max(
              0,
              Math.min(24 * 3600, Math.round((nowMs - startMs) / 1000))
            );
          }
        }
        await store.updateUser(targetId, { clockedIn: 0, clockedInAt: '' });
        if (sessionSeconds > 0) {
          await store.addDutyTime(weekInfo.weekKey, targetId, sessionSeconds, 1, nowIso);
        }
      }

      const removedFromVehicles = await removeUserFromAllVehicles(target.id, target.rpName);

      if (removedFromVehicles) {
        broadcastEvent({ type: 'vehicles:updated' });
      }
      broadcastEvent({ type: 'users:updated' });

      res.json({
        ok: true,
        id: targetId,
        rpName: target.rpName,
        wasClockedIn,
        sessionSeconds,
        removedFromVehicles,
      });
    } catch (error) {
      console.error('Admin clock-out user error:', error);
      res.status(500).json({ error: 'Dienstzeit konnte nicht beendet werden.' });
    }
  });

  app.post('/api/admin/users/:id/force-logout', requireRpAuth, requireRpAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '').trim();
      if (!targetId) {
        res.status(400).json({ error: 'Ungültige Benutzer-ID.' });
        return;
      }
      if (targetId === req.rpUser!.id) {
        res.status(400).json({
          error: 'Du kannst dich hier nicht selbst zwangsabmelden – nutze dafür einfach „Abmelden“.',
        });
        return;
      }

      const target = await store.getUserById(targetId);
      if (!target || target.deletedAt) {
        res.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }
      const targetRole = normalizeRole(target.role);
      if (targetRole === 'owner' || getRoleTier(targetRole) > getRoleTier(req.rpUser!.role)) {
        res.status(403).json({
          error: 'Dieses Konto mit höherer Berechtigungsstufe kann nicht zwangsabgemeldet werden.',
        });
        return;
      }

      const weekInfo = await ensureWeeklyRollover();
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const wasClockedIn = Boolean(target.clockedIn);
      let sessionSeconds = 0;

      if (wasClockedIn) {
        if (target.clockedInAt) {
          const startMs = new Date(target.clockedInAt).getTime();
          if (Number.isFinite(startMs)) {
            sessionSeconds = Math.max(
              0,
              Math.min(24 * 3600, Math.round((nowMs - startMs) / 1000))
            );
          }
        }
        await store.updateUser(targetId, { clockedIn: 0, clockedInAt: '' });
        if (sessionSeconds > 0) {
          await store.addDutyTime(weekInfo.weekKey, targetId, sessionSeconds, 1, nowIso);
        }
      }

      const removedFromVehicles = await removeUserFromAllVehicles(target.id, target.rpName);
      await setUserInvalidBefore(targetId, nowMs);

      if (removedFromVehicles) {
        broadcastEvent({ type: 'vehicles:updated' });
      }
      broadcastEvent({ type: 'users:updated' });

      res.json({
        ok: true,
        id: targetId,
        rpName: target.rpName,
        wasClockedIn,
        sessionSeconds,
        removedFromVehicles,
      });
    } catch (error) {
      console.error('Admin force-logout error:', error);
      res.status(500).json({ error: 'Spieler konnte nicht abgemeldet werden.' });
    }
  });

  app.delete('/api/admin/users/:id', requireRpAuth, requireRpAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '');
      if (targetId === req.rpUser!.id) {
        res.status(400).json({ error: 'Eigenes Administratorkonto kann nicht deaktiviert werden.' });
        return;
      }

      const target = await store.getUserById(targetId);
      if (!target || target.deletedAt) {
        res.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }
      const targetRole = normalizeRole(target.role);
      if (targetRole === 'owner' || isOwnerName(target.rpName)) {
        res.status(403).json({ error: 'Das Inhaber-Konto kann nicht deaktiviert werden.' });
        return;
      }
      if (
        getRoleTier(targetRole) > getRoleTier(req.rpUser!.role) ||
        (!canManageAdminRoles(req.rpUser!.role) && isAdminOrHigher(targetRole))
      ) {
        res.status(403).json({
          error: 'Du darfst kein Konto mit Admin- oder höherer Rolle deaktivieren.',
        });
        return;
      }
      if (isAdminOrHigher(targetRole)) {
        const adminCount = await store.countActiveAdmins();
        if (adminCount <= 1) {
          res.status(400).json({ error: 'Der letzte aktive Administrator kann nicht gelöscht werden.' });
          return;
        }
      }

      const deletedAt = new Date().toISOString();
      const ok = await store.deactivateUser(targetId, deletedAt);
      if (!ok) {
        res.status(404).json({ error: 'Benutzer nicht gefunden.' });
        return;
      }
      broadcastEvent({ type: 'users:updated' });
      res.json({ ok: true, deletedAt });
    } catch (error) {
      console.error('Admin deactivate user error:', error);
      res.status(500).json({ error: 'Benutzer konnte nicht deaktiviert werden.' });
    }
  });

  app.post('/api/admin/users/restore-all', requireRpAuth, requireRpAdmin, async (_req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const restoredCount = await store.restoreAllDeletedUsers();
      broadcastEvent({ type: 'users:updated' });
      res.json({ ok: true, restoredCount });
    } catch (error) {
      console.error('Admin restore all error:', error);
      res.status(500).json({ error: 'Wiederherstellen fehlgeschlagen.' });
    }
  });

  app.post('/api/admin/users/:id/restore', requireRpAuth, requireRpAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const targetId = String(req.params.id || '');
      const ok = await store.restoreDeletedUser(targetId);
      if (!ok) {
        res.status(404).json({ error: 'Gelöschter Benutzer nicht gefunden.' });
        return;
      }
      broadcastEvent({ type: 'users:updated' });
      res.json({ ok: true, id: targetId });
    } catch (error) {
      console.error('Admin restore user error:', error);
      res.status(500).json({ error: 'Wiederherstellen fehlgeschlagen.' });
    }
  });

  app.delete(
    '/api/admin/users/:id/permanent',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const store = await ensureStore();
        const targetId = String(req.params.id || '').trim();
        if (!targetId) {
          res.status(400).json({ error: 'Ungültige Benutzer-ID.' });
          return;
        }
        if (targetId === req.rpUser!.id) {
          res.status(400).json({ error: 'Das eigene Konto kann nicht gelöscht werden.' });
          return;
        }

        const target = await store.getUserById(targetId);
        if (!target) {
          res.status(404).json({ error: 'Gelöschter Benutzer nicht gefunden.' });
          return;
        }
        if (!target.deletedAt) {
          res.status(400).json({
            error: 'Nur bereits deaktivierte/gelöschte Benutzer können endgültig entfernt werden.',
          });
          return;
        }

        const targetRole = normalizeRole(target.role);
        if (targetRole === 'owner' || isOwnerName(target.rpName)) {
          res.status(403).json({ error: 'Das Inhaber-Konto kann nicht endgültig gelöscht werden.' });
          return;
        }
        if (
          getRoleTier(targetRole) > getRoleTier(req.rpUser!.role) ||
          (!canManageAdminRoles(req.rpUser!.role) && isAdminOrHigher(targetRole))
        ) {
          res.status(403).json({
            error: 'Du darfst kein gelöschtes Konto mit Admin- oder höherer Rolle endgültig löschen.',
          });
          return;
        }

        const ok = await store.permanentlyDeleteUser(targetId);
        if (!ok) {
          res.status(404).json({ error: 'Gelöschter Benutzer nicht gefunden.' });
          return;
        }

        // Clean up metadata maps referencing this user ID
        try {
          const userOrgs = await loadUserOrgs();
          if (userOrgs[targetId]) {
            delete userOrgs[targetId];
            await store.setMeta(USER_ORGS_META_KEY, JSON.stringify(userOrgs));
          }
          const invalidBefore = await loadUserInvalidBeforeMap();
          if (invalidBefore[targetId]) {
            delete invalidBefore[targetId];
            userInvalidBeforeCache = invalidBefore;
            await store.setMeta(USER_TOKEN_INVALID_BEFORE_META_KEY, JSON.stringify(invalidBefore));
          }
        } catch {
          // non-fatal metadata cleanup
        }

        broadcastEvent({ type: 'users:updated' });
        res.json({ ok: true, id: targetId });
      } catch (error) {
        console.error('Admin permanently delete user error:', error);
        res.status(500).json({ error: 'Benutzer konnte nicht endgültig gelöscht werden.' });
      }
    }
  );

  app.get('/api/admin/users/backup', requireRpAuth, requireRpAdmin, async (_req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const rows = await store.listAllUsersOrderedByCreated();
      const userOrgs = await loadUserOrgs();
      res.json({
        version: 1,
        exportedAt: new Date().toISOString(),
        users: rows.map((r) => ({
          id: r.id,
          rp_name: r.rpName,
          rp_name_lower: r.rpNameLower,
          rank: r.rank,
          station: r.station,
          role: r.role,
          org: normalizeUserOrg(userOrgs[r.id]),
          password_hash: r.passwordHash,
          created_at: r.createdAt,
          deleted_at: r.deletedAt,
        })),
      });
    } catch (error) {
      console.error('Backup export error:', error);
      res.status(500).json({ error: 'Backup konnte nicht erstellt werden.' });
    }
  });

  app.post('/api/admin/users/restore-backup', requireRpAuth, requireRpAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const body = (req.body || {}) as { users?: unknown };
      if (!Array.isArray(body.users) || body.users.length === 0) {
        res.status(400).json({ error: 'Ungültige oder leere Backup-Datei.' });
        return;
      }
      let restoredCount = 0;
      for (const raw of body.users.slice(0, 500)) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const id =
          typeof item.id === 'string' && item.id.trim()
            ? item.id.trim().slice(0, 64)
            : `rp_${crypto.randomBytes(10).toString('hex')}`;
        const rpName = typeof item.rp_name === 'string' ? item.rp_name.trim().slice(0, 64) : '';
        const passwordHash = typeof item.password_hash === 'string' ? item.password_hash.trim() : '';
        if (rpName.length < 2 || !passwordHash.includes(':')) continue;
        const rpNameLower = rpName.toLowerCase();
        const rank = typeof item.rank === 'string' ? item.rank.trim().slice(0, 48) : '';
        const station = typeof item.station === 'string' ? item.station.trim().slice(0, 64) : '';
        let parsedRole = normalizeUserRole(item.role);
        if (parsedRole === 'owner' && !isOwnerName(rpName)) {
          parsedRole = 'user';
        }
        if (
          !canManageAdminRoles(req.rpUser!.role) &&
          (parsedRole === 'admin' || parsedRole === 'superadmin')
        ) {
          parsedRole = 'user';
        }
        if (parsedRole === 'superadmin') {
          const saCount = await countActiveSuperAdmins(store);
          if (saCount >= MAX_SUPERADMINS) {
            parsedRole = 'admin';
          }
        }
        const role: UserRole = resolveDesignatedRole(rpName, parsedRole);
        const org: UserOrg = normalizeUserOrg(item.org);
        const createdAt =
          typeof item.created_at === 'string' && item.created_at.trim()
            ? item.created_at.trim().slice(0, 40)
            : new Date().toISOString();

        const inserted = await store.insertUserIgnoreConflict({
          id,
          email: '',
          rpName,
          rpNameLower,
          rank,
          station,
          role,
          clockedIn: 0,
          clockedInAt: '',
          passwordHash,
          createdAt,
          deletedAt: '',
        });
        if (inserted) {
          await saveUserOrg(id, org);
          restoredCount += 1;
        }
      }
      broadcastEvent({ type: 'users:updated' });
      res.json({ ok: true, restoredCount });
    } catch (error) {
      console.error('Backup restore error:', error);
      res.status(500).json({ error: 'Backup konnte nicht eingespielt werden.' });
    }
  });

  // --- KOELN WEATHER PROXY ---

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

  const describeWmoWeatherDe = (code: number): string => {
    if (code === 0) return 'Klar';
    if (code === 1) return 'Überwiegend klar';
    if (code === 2) return 'Teilweise bewölkt';
    if (code === 3) return 'Bedeckt';
    if (code === 45 || code === 48) return 'Nebel';
    if (code >= 51 && code <= 57) return 'Nieselregen';
    if (code >= 61 && code <= 65) return 'Regen';
    if (code === 66 || code === 67) return 'Gefrierender Regen';
    if (code >= 71 && code <= 77) return 'Schneefall';
    if (code >= 80 && code <= 82) return 'Regenschauer';
    if (code === 85 || code === 86) return 'Schneeschauer';
    if (code >= 95) return 'Gewitter';
    return 'Wechselhaft';
  };

  const windDegToCompassDe = (deg: number): string => {
    if (!Number.isFinite(deg)) return '--';
    const dirs = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'];
    const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
    return `${dirs[idx]} (${Math.round(deg)}°)`;
  };

  const fetchOpenMeteoKoelnWeather = async (): Promise<KoelnWeatherData | null> => {
    try {
      const url =
        'https://api.open-meteo.com/v1/forecast?latitude=50.9375&longitude=6.9603&current=temperature_2m,relative_humidity_2m,apparent_temperature,rain,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m&timezone=Europe%2FBerlin';
      const resp = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'BF-Koeln-ASU-Wetterabruf/1.0' },
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) return null;
      const json = (await resp.json()) as { current?: Record<string, number> };
      const c = json.current;
      if (!c || typeof c.temperature_2m !== 'number') return null;
      return {
        station: 'Köln (Open-Meteo)',
        sourceUrl: 'https://open-meteo.com/',
        condition: describeWmoWeatherDe(Number(c.weather_code ?? -1)),
        temperature: `${c.temperature_2m.toFixed(1).replace('.', ',')} °C`,
        feelsLike:
          typeof c.apparent_temperature === 'number'
            ? `${c.apparent_temperature.toFixed(1).replace('.', ',')} °C`
            : '-- °C',
        humidity:
          typeof c.relative_humidity_2m === 'number'
            ? `${Math.round(c.relative_humidity_2m)} %`
            : '-- %',
        pressure:
          typeof c.surface_pressure === 'number'
            ? `${Math.round(c.surface_pressure)} hPa`
            : '-- hPa',
        wind:
          typeof c.wind_speed_10m === 'number'
            ? `${c.wind_speed_10m.toFixed(1).replace('.', ',')} km/h`
            : '-- km/h',
        windGust:
          typeof c.wind_gusts_10m === 'number'
            ? `${c.wind_gusts_10m.toFixed(1).replace('.', ',')} km/h`
            : '-- km/h',
        windDirection: windDegToCompassDe(Number(c.wind_direction_10m)),
        rainRate:
          typeof c.rain === 'number' ? `${c.rain.toFixed(1).replace('.', ',')} mm/h` : '0,0 mm/h',
        fetchedAtIso: new Date().toISOString(),
      };
    } catch {
      return null;
    }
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
        signal: AbortSignal.timeout(4500),
      });
      if (upstream.ok) {
        const html = await upstream.text();
        const parsed = parseKoelnWeatherHtml(html);
        weatherCache = { data: parsed, fetchedAtMs: now };
        res.json({ weather: parsed, cached: false });
        return;
      }
    } catch {
      // fall through to Open-Meteo fallback
    }

    const fallbackWeather = await fetchOpenMeteoKoelnWeather();
    if (fallbackWeather) {
      weatherCache = { data: fallbackWeather, fetchedAtMs: now };
      res.json({ weather: fallbackWeather, cached: false, fallback: true });
      return;
    }

    if (weatherCache) {
      res.json({ weather: weatherCache.data, cached: true, stale: true });
      return;
    }
    res.status(502).json({ error: 'Kölner Wetterdaten aktuell nicht erreichbar.' });
  });

  // --- WELT DEUTSCHLAND NEWS PROXY ---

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

  // --- BAM DGG-INFO LIVE AUTOCOMPLETE PROXY (READ-ONLY) ---
  interface BamSuggestItem {
    name: string | null;
    type: string;
    value: string;
  }
  const bamSuggestCache = new Map<string, { items: BamSuggestItem[]; fetchedAtMs: number }>();
  const BAM_SUGGEST_TTL_MS = 10 * 60 * 1000;
  const BAM_SUGGEST_MAX_CACHE = 250;

  app.get('/api/hazmat/bam-suggest', async (req: Request, res: Response) => {
    const rawTerm = typeof req.query.term === 'string' ? req.query.term.trim() : '';
    const sanitizedTerm = rawTerm.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 60);

    if (sanitizedTerm.length < 2) {
      res.json({ suggestions: [], source: 'BAM DGG-Info' });
      return;
    }

    if (!/^[\p{L}\p{N}\s.,+\-/()]+$/u.test(sanitizedTerm)) {
      res.status(400).json({ error: 'Ungültige Zeichen im Suchbegriff.' });
      return;
    }

    const cacheKey = sanitizedTerm.toLowerCase();
    const now = Date.now();
    const cached = bamSuggestCache.get(cacheKey);
    if (cached && now - cached.fetchedAtMs < BAM_SUGGEST_TTL_MS) {
      res.json({ suggestions: cached.items, cached: true, source: 'BAM DGG-Info' });
      return;
    }

    try {
      // Fixed trusted BAM origin — never user-controllable (prevents SSRF)
      const upstreamUrl = new URL('https://www.dgg.bam.de/dgginfo/search/autocomplete');
      upstreamUrl.searchParams.set('term', sanitizedTerm);

      const upstream = await fetch(upstreamUrl.toString(), {
        headers: {
          Accept: 'application/json, text/plain;q=0.9',
          'User-Agent': 'BF-Koeln-ASU-Gefahrgut/1.0',
        },
        signal: AbortSignal.timeout(5000),
      });

      if (!upstream.ok) {
        res.json({ suggestions: [], offline: true, source: 'BAM DGG-Info' });
        return;
      }

      const rawJson = (await upstream.json()) as unknown;
      const items: BamSuggestItem[] = Array.isArray(rawJson)
        ? rawJson
            .filter(
              (entry): entry is Record<string, unknown> =>
                Boolean(entry) && typeof entry === 'object'
            )
            .slice(0, 12)
            .map((entry) => ({
              name: typeof entry.name === 'string' ? entry.name.slice(0, 180) : null,
              type: typeof entry.type === 'string' ? entry.type.slice(0, 24) : 'INFO',
              value: typeof entry.value === 'string' ? entry.value.slice(0, 120) : '',
            }))
            .filter((entry) => entry.value.length > 0)
        : [];

      if (bamSuggestCache.size >= BAM_SUGGEST_MAX_CACHE) {
        const oldestKey = bamSuggestCache.keys().next().value;
        if (oldestKey) bamSuggestCache.delete(oldestKey);
      }
      bamSuggestCache.set(cacheKey, { items, fetchedAtMs: now });

      res.json({ suggestions: items, cached: false, source: 'BAM DGG-Info' });
    } catch {
      res.json({ suggestions: [], offline: true, source: 'BAM DGG-Info' });
    }
  });

  // --- WATCH ROSTER (WACHEINTEILUNG) ---

  app.get('/api/watch-roster', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      res.json({ roster: await buildWatchRosterPayload() });
    } catch (error) {
      console.error('Watch roster load error:', error);
      res.status(500).json({ error: 'Wacheinteilung konnte nicht geladen werden.' });
    }
  });

  app.put('/api/watch-roster/slot', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const body = (req.body || {}) as Record<string, unknown>;
      const slotId =
        typeof body.slotId === 'string'
          ? body.slotId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
          : '';
      const userId =
        typeof body.userId === 'string'
          ? body.userId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
          : '';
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
        await store.deleteWatchRosterSlot(slotId);
      } else {
        await store.upsertWatchRosterSlot({
          slotId,
          userId,
          name,
          rank,
          note,
          updatedAt: nowIso,
          updatedBy: actorName,
        });
      }

      await store.setMeta('watch_roster_updated_at', nowIso);
      broadcastEvent({ type: 'watch_roster:updated' });
      res.json({ roster: await buildWatchRosterPayload() });
    } catch (error) {
      console.error('Watch roster slot update error:', error);
      res.status(500).json({ error: 'Position konnte nicht gespeichert werden.' });
    }
  });

  app.put('/api/watch-roster/meta', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const body = (req.body || {}) as Record<string, unknown>;
      const nowIso = new Date().toISOString();

      if (typeof body.watchGroup === 'string' && body.watchGroup.trim()) {
        await store.setMeta('watch_roster_group', body.watchGroup.trim().slice(0, 64));
      }
      if (typeof body.shiftLabel === 'string' && body.shiftLabel.trim()) {
        await store.setMeta('watch_roster_shift', body.shiftLabel.trim().slice(0, 80));
      }
      if (body.groupMode === 'staffel' || body.groupMode === 'gruppe') {
        await store.setMeta('watch_roster_mode', body.groupMode);
      }
      await store.setMeta('watch_roster_updated_at', nowIso);

      broadcastEvent({ type: 'watch_roster:updated' });
      res.json({ roster: await buildWatchRosterPayload() });
    } catch (error) {
      console.error('Watch roster meta error:', error);
      res.status(500).json({ error: 'Einstellung konnte nicht gespeichert werden.' });
    }
  });

  app.delete('/api/watch-roster', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const nowIso = new Date().toISOString();
      await store.clearWatchRosterSlots();
      await store.setMeta('watch_roster_updated_at', nowIso);
      broadcastEvent({ type: 'watch_roster:updated' });
      res.json({ roster: await buildWatchRosterPayload() });
    } catch (error) {
      console.error('Watch roster clear error:', error);
      res.status(500).json({ error: 'Wacheinteilung konnte nicht geleert werden.' });
    }
  });

  // --- CHAT (Allgemeiner Funk-Chat + SG 1 / SG 2 / SG 3 Fachbereichs-Chat) ---

  app.get('/api/chat', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const channel = normalizeChatChannel(req.query.channel);
      const user = req.rpUser!;
      if (!canUserAccessChatChannel(user.role, user.sgMemberships, channel)) {
        res.status(403).json({ error: 'Kein Zugriff auf diesen Sachgebiets-Chat.' });
        return;
      }
      if (channel === 'general') {
        const sgMessages = await loadAccessibleSgChats(user.role, user.sgMemberships);
        res.json({ channel, messages: await loadRecentChatMessages(), sgMessages });
        return;
      }
      res.json({ channel, messages: await loadSgChatMessages(channel) });
    } catch (error) {
      console.error('Chat load error:', error);
      res.status(500).json({ error: 'Chat konnte nicht geladen werden.' });
    }
  });

  app.post('/api/chat', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const channel = normalizeChatChannel(body.channel);
      if (!text) {
        res.status(400).json({ error: 'Nachricht darf nicht leer sein.' });
        return;
      }
      const user = req.rpUser!;
      if (!canUserAccessChatChannel(user.role, user.sgMemberships, channel)) {
        res.status(403).json({ error: 'Kein Zugriff auf diesen Sachgebiets-Chat.' });
        return;
      }
      if (channel === 'general') {
        const message = await insertChatMessage(user.id, user.rpName, user.rank || '', text);
        broadcastEvent({ type: 'chat:message', channel: 'general', message });
        res.status(201).json({ channel, message });
        return;
      }
      const message = await insertSgChatMessage(channel, user.id, user.rpName, user.rank || '', text);
      broadcastToSgChatChannel(channel, { type: 'sg_chat:message', channel, message });
      res.status(201).json({ channel, message });
    } catch (error) {
      console.error('Chat send error:', error);
      res.status(500).json({ error: 'Nachricht konnte nicht gesendet werden.' });
    }
  });

  app.delete('/api/chat', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const channel = normalizeChatChannel(req.query.channel);
      const user = req.rpUser!;
      if (!canUserAccessChatChannel(user.role, user.sgMemberships, channel)) {
        res.status(403).json({ error: 'Kein Zugriff auf diesen Sachgebiets-Chat.' });
        return;
      }
      if (channel === 'general') {
        const store = await ensureStore();
        await store.clearChatMessages();
        broadcastEvent({ type: 'chat:cleared', channel: 'general', clearedBy: user.rpName || 'Unbekannt' });
        res.json({ ok: true, channel });
        return;
      }
      await clearSgChatMessages(channel);
      broadcastToSgChatChannel(channel, {
        type: 'sg_chat:cleared',
        channel,
        clearedBy: user.rpName || 'Unbekannt',
      });
      res.json({ ok: true, channel });
    } catch (error) {
      console.error('Chat clear error:', error);
      res.status(500).json({ error: 'Chat konnte nicht geleert werden.' });
    }
  });

  // --- LEITSTELLE DISPATCH ALARMS ---

  app.get('/api/dispatch/alarms', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      res.json({ alarms: await listRecentDispatchAlarms() });
    } catch (error) {
      console.error('Dispatch list error:', error);
      res.status(500).json({ error: 'Einsatzalarme konnten nicht geladen werden.' });
    }
  });

  app.post('/api/dispatch/alarms', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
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

      const activeUsersRows = await store.listActiveUsersOrderedByDuty();
      const userIdByLowerName = new Map(activeUsersRows.map((u) => [u.rpNameLower, u.id]));

      const selectedVehicles: DispatchVehicleSnapshot[] = [];
      const recipients: DispatchRecipient[] = [];
      const recipientDedup = new Set<string>();
      const targetUserIds = new Set<string>();
      const targetNamesLower = new Set<string>();

      for (const vehId of vehicleIds) {
        const row = await store.getVehicleById(vehId);
        if (!row) continue;

        selectedVehicles.push({
          vehicleId: row.id,
          callsign: row.callsign,
          vehicleType: row.vehicleType,
          station: row.station,
        });

        const crew = parseCrewJson(row.crewJson);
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
          await store.updateVehicle(row.id, { status: 'im_einsatz' });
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
      const inserted = await store.insertDispatchAlarm(
        {
          id,
          alarmNumber,
          keyword,
          location,
          details,
          radioChannel,
          priority,
          status: 'active',
          dispatchedById: dispatcher.id,
          dispatchedByName: dispatcher.rpName,
          dispatchedByRank: dispatcher.rank || '',
          vehiclesJson: JSON.stringify(selectedVehicles),
          recipientsJson: JSON.stringify(recipients),
          acksJson: '[]',
          createdAt,
          closedAt: '',
        },
        80
      );

      const alarm = mapDispatchAlarmRow(inserted);

      if (setVehiclesToInUse) {
        broadcastEvent({ type: 'vehicles:updated' });
      }
      broadcastEvent({ type: 'dispatch:updated' });

      const deliveredOnlineCount = sendEventToMatchingUsers(targetUserIds, targetNamesLower, {
        type: 'dispatch:fme',
        alarm,
      });

      res.status(201).json({ alarm, deliveredOnlineCount });
    } catch (error) {
      console.error('Dispatch create error:', error);
      res.status(500).json({ error: 'Alarmierung fehlgeschlagen.' });
    }
  });

  app.post('/api/dispatch/alarms/:id/ack', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const alarmId = String(req.params.id || '');
      const row = await store.getDispatchAlarmById(alarmId);
      if (!row) {
        res.status(404).json({ error: 'Einsatzalarm nicht gefunden.' });
        return;
      }

      const me = req.rpUser!;
      const acks = safeParseJsonArray<DispatchAck>(row.acksJson);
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
        await store.updateDispatchAlarm(alarmId, { acksJson: JSON.stringify(acks) });
        broadcastEvent({ type: 'dispatch:updated' });
      }

      const updated = (await store.getDispatchAlarmById(alarmId))!;
      res.json({ alarm: mapDispatchAlarmRow(updated) });
    } catch (error) {
      console.error('Dispatch ack error:', error);
      res.status(500).json({ error: 'Quittierung fehlgeschlagen.' });
    }
  });

  app.post('/api/dispatch/alarms/:id/close', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const alarmId = String(req.params.id || '');
      const row = await store.getDispatchAlarmById(alarmId);
      if (!row) {
        res.status(404).json({ error: 'Einsatzalarm nicht gefunden.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const resetVehiclesToFree = body.resetVehiclesToFree !== false;
      const closedAt = new Date().toISOString();

      await store.updateDispatchAlarm(alarmId, { status: 'closed', closedAt });

      if (resetVehiclesToFree) {
        const alarmVehicles = safeParseJsonArray<DispatchVehicleSnapshot>(row.vehiclesJson);
        let anyUpdated = false;
        for (const v of alarmVehicles) {
          if (await store.resetVehicleStatusIfInUse(v.vehicleId)) {
            anyUpdated = true;
          }
        }
        if (anyUpdated) {
          broadcastEvent({ type: 'vehicles:updated' });
        }
      }

      broadcastEvent({ type: 'dispatch:updated' });
      const updated = (await store.getDispatchAlarmById(alarmId))!;
      res.json({ alarm: mapDispatchAlarmRow(updated) });
    } catch (error) {
      console.error('Dispatch close error:', error);
      res.status(500).json({ error: 'Einsatz konnte nicht beendet werden.' });
    }
  });

  app.delete('/api/dispatch/alarms/:id', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const store = await ensureStore();
      const alarmId = String(req.params.id || '');
      const deleted = await store.deleteDispatchAlarm(alarmId);
      if (!deleted) {
        res.status(404).json({ error: 'Einsatzalarm nicht gefunden.' });
        return;
      }
      broadcastEvent({ type: 'dispatch:updated' });
      res.json({ ok: true });
    } catch (error) {
      console.error('Dispatch delete error:', error);
      res.status(500).json({ error: 'Einsatzalarm konnte nicht gelöscht werden.' });
    }
  });

  // --- LAGEKARTE FW & RD (Taktische Zeichen, Fahrzeuge & Triage) ---

  const resolveTacticalBoard = (raw: string): 'fw' | 'rd' | null => {
    const v = String(raw || '').trim().toLowerCase();
    return v === 'fw' || v === 'rd' ? v : null;
  };

  const defaultTacticalMap = (board: 'fw' | 'rd') => ({
    board,
    title:
      board === 'fw'
        ? 'Einsatzlage Feuerwehr · Führungsdienst'
        : 'Einsatzlage Rettungsdienst · MANV / Triage',
    incidentRef: '',
    windDirection: '',
    gridMode: 'grid',
    items: [],
    strokes: [],
    updatedAt: '',
    updatedBy: '',
  });

  app.get('/api/tactical-map/:board', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const board = resolveTacticalBoard(req.params.board);
      if (!board) {
        res.status(400).json({ error: 'Ungültige Lagekarte (erlaubt: fw oder rd).' });
        return;
      }
      const store = await ensureStore();
      const raw = await store.getMeta(`tactical_map_${board}`);
      if (!raw) {
        res.json({ map: defaultTacticalMap(board) });
        return;
      }
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        res.json({
          map: {
            ...defaultTacticalMap(board),
            ...parsed,
            board,
            items: Array.isArray(parsed.items) ? parsed.items : [],
            strokes: Array.isArray(parsed.strokes) ? parsed.strokes : [],
          },
        });
      } catch {
        res.json({ map: defaultTacticalMap(board) });
      }
    } catch (error) {
      console.error('Tactical map load error:', error);
      res.status(500).json({ error: 'Lagekarte konnte nicht geladen werden.' });
    }
  });

  app.put('/api/tactical-map/:board', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const board = resolveTacticalBoard(req.params.board);
      if (!board) {
        res.status(400).json({ error: 'Ungültige Lagekarte (erlaubt: fw oder rd).' });
        return;
      }
      const body = (req.body || {}) as { map?: Record<string, unknown> };
      const incoming = body.map && typeof body.map === 'object' ? body.map : {};
      const items = Array.isArray(incoming.items) ? incoming.items.slice(0, 300) : [];
      const strokes = Array.isArray(incoming.strokes) ? incoming.strokes.slice(0, 400) : [];
      const gridMode =
        incoming.gridMode === 'plain' || incoming.gridMode === 'grid' || incoming.gridMode === 'sectors'
          ? incoming.gridMode
          : 'grid';
      const sanitized = {
        board,
        title: typeof incoming.title === 'string' ? incoming.title.slice(0, 120) : defaultTacticalMap(board).title,
        incidentRef: typeof incoming.incidentRef === 'string' ? incoming.incidentRef.slice(0, 80) : '',
        windDirection: typeof incoming.windDirection === 'string' ? incoming.windDirection.slice(0, 80) : '',
        gridMode,
        items,
        strokes,
        updatedAt: new Date().toISOString(),
        updatedBy: req.rpUser?.rpName || '',
      };

      const serialized = JSON.stringify(sanitized);
      if (serialized.length > 500_000) {
        res.status(413).json({ error: 'Lagekarte ist zu groß zum Speichern.' });
        return;
      }
      const store = await ensureStore();
      await store.setMeta(`tactical_map_${board}`, serialized);
      broadcastEvent({ type: `tactical_map:${board}:updated` });
      res.json({ map: sanitized });
    } catch (error) {
      console.error('Tactical map save error:', error);
      res.status(500).json({ error: 'Lagekarte konnte nicht gespeichert werden.' });
    }
  });

  app.delete('/api/tactical-map/:board', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const board = resolveTacticalBoard(req.params.board);
      if (!board) {
        res.status(400).json({ error: 'Ungültige Lagekarte (erlaubt: fw oder rd).' });
        return;
      }
      const cleared = {
        ...defaultTacticalMap(board),
        updatedAt: new Date().toISOString(),
        updatedBy: req.rpUser?.rpName || '',
      };
      const store = await ensureStore();
      await store.setMeta(`tactical_map_${board}`, JSON.stringify(cleared));
      broadcastEvent({ type: `tactical_map:${board}:updated` });
      res.json({ map: cleared });
    } catch (error) {
      console.error('Tactical map clear error:', error);
      res.status(500).json({ error: 'Lagekarte konnte nicht geleert werden.' });
    }
  });

  // --- KOLLEGEN-FEEDBACK (4 Fragen, persistent in app_meta, Auswertung exklusiv für Inhaber mit Zugangsdaten) ---

  interface StoredFeedbackEntry {
    id: string;
    userId: string;
    userName: string;
    userRank: string;
    pageLabel: string;
    rating: number;
    usability: string;
    favoriteAreas: string[];
    suggestions: string;
    createdAt: string;
  }

  interface FeedbackOwnerTokenPayload {
    uid: string;
    scope: 'feedback_owner';
    exp: number;
  }

  const FEEDBACK_OWNER_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
  const revokedFeedbackTokens = new Set<string>();

  function isFeedbackOwnerRow(row: UserRow): boolean {
    return !row.deletedAt && row.rpNameLower.trim() === 'werner prinz';
  }

  function signFeedbackOwnerToken(payload: FeedbackOwnerTokenPayload, secret: string): string {
    const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', `${secret}:feedback-owner`)
      .update(body)
      .digest('base64url');
    return `${body}.${sig}`;
  }

  function verifyFeedbackOwnerToken(
    token: string,
    secret: string
  ): FeedbackOwnerTokenPayload | null {
    if (!token || revokedFeedbackTokens.has(token)) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', `${secret}:feedback-owner`)
      .update(body)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(
        Buffer.from(body, 'base64url').toString('utf8')
      ) as FeedbackOwnerTokenPayload;
      if (
        !parsed.uid ||
        parsed.scope !== 'feedback_owner' ||
        !parsed.exp ||
        parsed.exp < Date.now()
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  async function requireFeedbackOwner(
    req: AuthedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const rawHeader = req.headers['x-feedback-access-token'];
      const accessToken = typeof rawHeader === 'string' ? rawHeader.trim() : '';
      if (!accessToken) {
        res.status(403).json({
          error: 'Zugriff gesperrt. Bitte mit den persönlichen Zugangsdaten entsperren.',
        });
        return;
      }
      const secret = await getSessionSecret();
      const payload = verifyFeedbackOwnerToken(accessToken, secret);
      if (!payload) {
        res.status(403).json({
          error: 'Sitzung für die Feedback-Auswertung abgelaufen oder ungültig. Bitte erneut entsperren.',
        });
        return;
      }
      const store = await ensureStore();
      const ownerRow = await store.getUserById(payload.uid);
      if (!ownerRow || !isFeedbackOwnerRow(ownerRow)) {
        res.status(403).json({
          error: 'Nur der berechtigte Inhaber darf die Feedback-Auswertung einsehen.',
        });
        return;
      }
      next();
    } catch (error) {
      console.error('Feedback owner check error:', error);
      res.status(500).json({ error: 'Zugriffsprüfung fehlgeschlagen.' });
    }
  }

  const loadFeedbackEntries = async (): Promise<StoredFeedbackEntry[]> => {
    const store = await ensureStore();
    const raw = await store.getMeta('feedback_entries');
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as StoredFeedbackEntry[]) : [];
    } catch {
      return [];
    }
  };

  app.post('/api/feedback', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as {
        rating?: unknown;
        usability?: unknown;
        favoriteAreas?: unknown;
        suggestions?: unknown;
        pageLabel?: unknown;
      };
      const rating = Math.round(Number(body.rating));
      const usability = typeof body.usability === 'string' ? body.usability.trim().slice(0, 80) : '';
      const favoriteAreas = Array.isArray(body.favoriteAreas)
        ? body.favoriteAreas
            .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
            .map((v) => v.trim().slice(0, 60))
            .slice(0, 10)
        : [];
      const suggestions =
        typeof body.suggestions === 'string' ? body.suggestions.trim().slice(0, 1000) : '';
      const pageLabel =
        typeof body.pageLabel === 'string' && body.pageLabel.trim()
          ? body.pageLabel.trim().slice(0, 60)
          : 'Startseite';

      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        res.status(400).json({ error: 'Bitte eine Bewertung zwischen 1 und 5 Sternen angeben.' });
        return;
      }
      if (!usability) {
        res.status(400).json({ error: 'Bitte Frage 2 zur Übersichtlichkeit beantworten.' });
        return;
      }
      if (favoriteAreas.length === 0) {
        res.status(400).json({ error: 'Bitte mindestens einen Bereich bei Frage 3 auswählen.' });
        return;
      }

      const entry: StoredFeedbackEntry = {
        id: `fbk_${crypto.randomBytes(8).toString('hex')}`,
        userId: req.rpUser!.id,
        userName: req.rpUser!.rpName,
        userRank: req.rpUser!.rank || '',
        pageLabel,
        rating,
        usability,
        favoriteAreas,
        suggestions,
        createdAt: new Date().toISOString(),
      };

      const existing = await loadFeedbackEntries();
      const next = [entry, ...existing].slice(0, 500);
      const store = await ensureStore();
      await store.setMeta('feedback_entries', JSON.stringify(next));
      res.status(201).json({ ok: true, id: entry.id });
    } catch (error) {
      console.error('Feedback submit error:', error);
      res.status(500).json({ error: 'Feedback konnte nicht gespeichert werden.' });
    }
  });

  app.post('/api/feedback/unlock', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const ip = req.ip || 'local';
      if (!checkRateLimit(`feedback-unlock:${ip}`, 15)) {
        res.status(429).json({
          error: 'Zu viele Entsperrversuche. Bitte in einigen Minuten erneut versuchen.',
        });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const rpName =
        typeof body.rpName === 'string' ? body.rpName.replace(/\s+/g, ' ').trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (!rpName || !password) {
        res.status(400).json({ error: 'Bitte Benutzername und Passwort eingeben.' });
        return;
      }

      const store = await ensureStore();
      const row = await store.getUserByRpNameLower(rpName.toLowerCase());

      if (!row || !isFeedbackOwnerRow(row) || !verifyPassword(password, row.passwordHash)) {
        res.status(403).json({
          error: 'Zugangsdaten ungültig oder nicht für die Feedback-Auswertung berechtigt.',
        });
        return;
      }

      const secret = await getSessionSecret();
      const unlockToken = signFeedbackOwnerToken(
        {
          uid: row.id,
          scope: 'feedback_owner',
          exp: Date.now() + FEEDBACK_OWNER_TOKEN_TTL_MS,
        },
        secret
      );
      const entries = await loadFeedbackEntries();
      res.json({
        unlockToken,
        ownerName: row.rpName,
        entries,
      });
    } catch (error) {
      console.error('Feedback unlock error:', error);
      res.status(500).json({ error: 'Entsperren fehlgeschlagen.' });
    }
  });

  app.post('/api/feedback/lock', requireRpAuth, (req: AuthedRequest, res: Response) => {
    const rawHeader = req.headers['x-feedback-access-token'];
    const accessToken = typeof rawHeader === 'string' ? rawHeader.trim() : '';
    if (accessToken) {
      revokedFeedbackTokens.add(accessToken);
    }
    res.json({ ok: true });
  });

  app.get(
    '/api/feedback',
    requireRpAuth,
    requireFeedbackOwner,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const entries = await loadFeedbackEntries();
        res.json({ entries });
      } catch (error) {
        console.error('Feedback list error:', error);
        res.status(500).json({ error: 'Feedbacks konnten nicht geladen werden.' });
      }
    }
  );

  app.delete(
    '/api/feedback/:id',
    requireRpAuth,
    requireFeedbackOwner,
    async (req: AuthedRequest, res: Response) => {
      try {
        const targetId = String(req.params.id || '').trim();
        const existing = await loadFeedbackEntries();
        const next = existing.filter((e) => e.id !== targetId);
        if (next.length === existing.length) {
          res.status(404).json({ error: 'Feedback-Eintrag nicht gefunden.' });
          return;
        }
        const store = await ensureStore();
        await store.setMeta('feedback_entries', JSON.stringify(next));
        res.json({ ok: true });
      } catch (error) {
        console.error('Feedback delete error:', error);
        res.status(500).json({ error: 'Feedback konnte nicht gelöscht werden.' });
      }
    }
  );

  // --- UNFALLKLINIKUM KÖLN: RD-FAHRZEUGEINTEILUNG (persistent in app_meta) ---

  interface StoredRdRosterState {
    shiftName: string;
    shiftLabel: string;
    assignments: Record<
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
    >;
    updatedAt: string;
  }

  const ALLOWED_UKK_ROSTER_SLOTS = new Set<string>([
    'rd_lna',
    'rd_orgl',
    'rd_na_dienst',
    'rd_wachleiter',
    'rd_disponent',
    'nef1_na',
    'nef1_notsan',
    'nef2_na',
    'nef2_notsan',
    'itw1_na',
    'itw1_tf',
    'itw1_ma',
    'rtw1_tf',
    'rtw1_rs',
    'rtw2_tf',
    'rtw2_rs',
    'rtw3_tf',
    'rtw3_rs',
    'rtw4_tf',
    'rtw4_rs',
    'ktw1_tf',
    'ktw1_fahrer',
  ]);

  const DEFAULT_UKK_ROSTER: StoredRdRosterState = {
    shiftName: 'Tagdienst · Unfallklinikum Köln',
    shiftLabel: 'Rettungsdienst & Notarztstandort UKK Köln',
    assignments: {},
    updatedAt: '',
  };

  const loadUkkRoster = async (): Promise<StoredRdRosterState> => {
    const store = await ensureStore();
    const raw = await store.getMeta('ukk_roster_state');
    if (!raw) return { ...DEFAULT_UKK_ROSTER, assignments: {} };
    try {
      const parsed = JSON.parse(raw) as Partial<StoredRdRosterState>;
      return {
        shiftName:
          typeof parsed.shiftName === 'string' && parsed.shiftName.trim()
            ? parsed.shiftName.trim().slice(0, 80)
            : DEFAULT_UKK_ROSTER.shiftName,
        shiftLabel:
          typeof parsed.shiftLabel === 'string' && parsed.shiftLabel.trim()
            ? parsed.shiftLabel.trim().slice(0, 120)
            : DEFAULT_UKK_ROSTER.shiftLabel,
        assignments:
          parsed.assignments && typeof parsed.assignments === 'object' ? parsed.assignments : {},
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    } catch {
      return { ...DEFAULT_UKK_ROSTER, assignments: {} };
    }
  };

  app.get('/api/ukk-roster', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const roster = await loadUkkRoster();
      res.json({ roster });
    } catch (error) {
      console.error('UKK roster load error:', error);
      res.status(500).json({ error: 'RD-Fahrzeugeinteilung konnte nicht geladen werden.' });
    }
  });

  app.put('/api/ukk-roster/slot', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const slotId = typeof body.slotId === 'string' ? body.slotId.trim() : '';
      if (!ALLOWED_UKK_ROSTER_SLOTS.has(slotId)) {
        res.status(400).json({ error: 'Unbekannte RD-Funktionsposition.' });
        return;
      }

      const name = typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ').trim().slice(0, 64) : '';
      const userId = typeof body.userId === 'string' ? body.userId.trim().slice(0, 64) : '';
      const rank = typeof body.rank === 'string' ? body.rank.trim().slice(0, 48) : '';
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : '';

      const roster = await loadUkkRoster();
      const nowIso = new Date().toISOString();

      if (!name) {
        delete roster.assignments[slotId];
      } else {
        roster.assignments[slotId] = {
          slotId,
          userId,
          name,
          rank,
          note,
          updatedAt: nowIso,
          updatedBy: req.rpUser!.rpName,
        };
      }
      roster.updatedAt = nowIso;

      const store = await ensureStore();
      await store.setMeta('ukk_roster_state', JSON.stringify(roster));
      broadcastEvent({ type: 'ukk_roster:updated' });
      res.json({ roster });
    } catch (error) {
      console.error('UKK roster slot update error:', error);
      res.status(500).json({ error: 'Position konnte nicht gespeichert werden.' });
    }
  });

  app.put('/api/ukk-roster/meta', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const roster = await loadUkkRoster();
      if (typeof body.shiftName === 'string' && body.shiftName.trim()) {
        roster.shiftName = body.shiftName.trim().slice(0, 80);
      }
      if (typeof body.shiftLabel === 'string' && body.shiftLabel.trim()) {
        roster.shiftLabel = body.shiftLabel.trim().slice(0, 120);
      }
      roster.updatedAt = new Date().toISOString();
      const store = await ensureStore();
      await store.setMeta('ukk_roster_state', JSON.stringify(roster));
      broadcastEvent({ type: 'ukk_roster:updated' });
      res.json({ roster });
    } catch (error) {
      console.error('UKK roster meta update error:', error);
      res.status(500).json({ error: 'Schichtdaten konnten nicht aktualisiert werden.' });
    }
  });

  app.delete(
    '/api/ukk-roster',
    requireRpAuth,
    requireRpAdmin,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const roster = await loadUkkRoster();
        roster.assignments = {};
        roster.updatedAt = new Date().toISOString();
        const store = await ensureStore();
        await store.setMeta('ukk_roster_state', JSON.stringify(roster));
        broadcastEvent({ type: 'ukk_roster:updated' });
        res.json({ roster });
      } catch (error) {
        console.error('UKK roster clear error:', error);
        res.status(500).json({ error: 'RD-Fahrzeugeinteilung konnte nicht geleert werden.' });
      }
    }
  );

  // --- BERUFSFEUERWEHR KÖLN (SG 3 / FEUERWACHE 2): WACHEINTEILUNG RD (persistent in app_meta) ---

  const DEFAULT_BF_RD_ROSTER: StoredRdRosterState = {
    shiftName: '1. Wachabteilung · Feuerwache 2 (RD)',
    shiftLabel: 'Berufsfeuerwehr Köln · SG 3 Rettungsdienst (Feuerwache 2)',
    assignments: {},
    updatedAt: '',
  };

  const loadBfRdRoster = async (): Promise<StoredRdRosterState> => {
    const store = await ensureStore();
    const raw = await store.getMeta('bf_rd_roster_state');
    if (!raw) return { ...DEFAULT_BF_RD_ROSTER, assignments: {} };
    try {
      const parsed = JSON.parse(raw) as Partial<StoredRdRosterState>;
      return {
        shiftName:
          typeof parsed.shiftName === 'string' && parsed.shiftName.trim()
            ? parsed.shiftName.trim().slice(0, 80)
            : DEFAULT_BF_RD_ROSTER.shiftName,
        shiftLabel:
          typeof parsed.shiftLabel === 'string' && parsed.shiftLabel.trim()
            ? parsed.shiftLabel.trim().slice(0, 120)
            : DEFAULT_BF_RD_ROSTER.shiftLabel,
        assignments:
          parsed.assignments && typeof parsed.assignments === 'object' ? parsed.assignments : {},
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
      };
    } catch {
      return { ...DEFAULT_BF_RD_ROSTER, assignments: {} };
    }
  };

  app.get('/api/bf-rd-roster', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const roster = await loadBfRdRoster();
      res.setHeader('Cache-Control', 'no-store');
      res.json({ roster });
    } catch (error) {
      console.error('BF RD roster load error:', error);
      res.status(500).json({ error: 'Wacheinteilung RD konnte nicht geladen werden.' });
    }
  });

  app.put('/api/bf-rd-roster/slot', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const slotId = typeof body.slotId === 'string' ? body.slotId.trim() : '';
      if (!ALLOWED_UKK_ROSTER_SLOTS.has(slotId)) {
        res.status(400).json({ error: 'Unbekannte RD-Funktionsposition.' });
        return;
      }

      const name = typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ').trim().slice(0, 64) : '';
      const userId = typeof body.userId === 'string' ? body.userId.trim().slice(0, 64) : '';
      const rank = typeof body.rank === 'string' ? body.rank.trim().slice(0, 48) : '';
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : '';

      const roster = await loadBfRdRoster();
      const nowIso = new Date().toISOString();

      if (!name) {
        delete roster.assignments[slotId];
      } else {
        roster.assignments[slotId] = {
          slotId,
          userId,
          name,
          rank,
          note,
          updatedAt: nowIso,
          updatedBy: req.rpUser!.rpName,
        };
      }
      roster.updatedAt = nowIso;

      const store = await ensureStore();
      await store.setMeta('bf_rd_roster_state', JSON.stringify(roster));
      broadcastEvent({ type: 'bf_rd_roster:updated' });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ roster });
    } catch (error) {
      console.error('BF RD roster slot update error:', error);
      res.status(500).json({ error: 'Position konnte nicht gespeichert werden.' });
    }
  });

  app.put('/api/bf-rd-roster/meta', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const roster = await loadBfRdRoster();
      if (typeof body.shiftName === 'string' && body.shiftName.trim()) {
        roster.shiftName = body.shiftName.trim().slice(0, 80);
      }
      if (typeof body.shiftLabel === 'string' && body.shiftLabel.trim()) {
        roster.shiftLabel = body.shiftLabel.trim().slice(0, 120);
      }
      roster.updatedAt = new Date().toISOString();
      const store = await ensureStore();
      await store.setMeta('bf_rd_roster_state', JSON.stringify(roster));
      broadcastEvent({ type: 'bf_rd_roster:updated' });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ roster });
    } catch (error) {
      console.error('BF RD roster meta update error:', error);
      res.status(500).json({ error: 'Schichtdaten konnten nicht aktualisiert werden.' });
    }
  });

  app.delete(
    '/api/bf-rd-roster',
    requireRpAuth,
    requireRpAdmin,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const roster = await loadBfRdRoster();
        roster.assignments = {};
        roster.updatedAt = new Date().toISOString();
        const store = await ensureStore();
        await store.setMeta('bf_rd_roster_state', JSON.stringify(roster));
        broadcastEvent({ type: 'bf_rd_roster:updated' });
        res.setHeader('Cache-Control', 'no-store');
        res.json({ roster });
      } catch (error) {
        console.error('BF RD roster clear error:', error);
        res.status(500).json({ error: 'Wacheinteilung RD konnte nicht geleert werden.' });
      }
    }
  );

  // --- UNFALLKLINIKUM KÖLN: WICHTIGE DOKUMENTE (persistent in app_meta) ---

  interface StoredUkkDocument {
    id: string;
    title: string;
    category: string;
    summary: string;
    content: string;
    externalUrl: string;
    fileName: string;
    fileMime: string;
    fileDataBase64: string;
    createdById: string;
    createdByName: string;
    createdAt: string;
  }

  const ALLOWED_UKK_DOC_MIMES = new Set([
    'application/pdf',
    'text/plain',
    'image/png',
    'image/jpeg',
    'image/webp',
  ]);

  const DEFAULT_UKK_DOCUMENTS: StoredUkkDocument[] = [
    {
      id: 'ukk_doc_atmist',
      title: 'Schockraum-Voranmeldung UKK (ATMIST-Schema)',
      category: 'SOP & Leitlinien',
      summary: 'Standardisierte Übergabe und Voranmeldung schwerverletzter Patienten an den UKK-Schockraum.',
      content:
        'A – Age / Alter & Geschlecht\nT – Time / Unfallzeitpunkt & voraussichtliche Eintreffzeit (ETA)\nM – Mechanism / Unfallmechanismus (Sturz > 3m, VU eingeklemmt, Penetrierend)\nI – Injuries / Bekannte & vermutete Verletzungen\nS – Signs / Vitalparameter (GCS, SpO2, RR, HF, Pupillen, Temperatur)\nT – Treatment / Bereits erfolgte Maßnahmen (Zugänge, Intubation, Medikamente, Tourniquet)',
      externalUrl: '',
      fileName: '',
      fileMime: '',
      fileDataBase64: '',
      createdById: 'system',
      createdByName: 'Unfallklinikum Köln',
      createdAt: '2026-01-01T08:00:00.000Z',
    },
    {
      id: 'ukk_doc_mstart',
      title: 'MANV-Sichtung nach mSTaRT (Kurzleitfaden UKK)',
      category: 'MANV & Taktik',
      summary: 'Verbindliche Sichtungskategorien SK I bis SK IV für LNA, OrgL RD und ersttreffende RTW-Besatzungen.',
      content:
        'SK I (ROT – Sofortige Behandlung): Akute vitale Bedrohung (Atemweg, Atmung <10 oder >30/min, fehlender Radialispuls / Rekap >2s, keine Befolgung einfacher Befehle).\nSK II (GELB – Dringende Behandlung): Schwer verletzt, aber aktuell kreislaufstabil, nicht gehfähig.\nSK III (GRÜN – Spätere Behandlung): Gehfähige Leichtverletzte (Sammelstelle).\nSK IV (BLAU – Abwartend / Keine Überlebenschance): Nur durch LNA festzulegen.\nSCHWARZ (EX): Sichere Todeszeichen / keine Spontanatmung nach Atemwegsfreimachung.',
      externalUrl: '',
      fileName: '',
      fileMime: '',
      fileDataBase64: '',
      createdById: 'system',
      createdByName: 'Unfallklinikum Köln',
      createdAt: '2026-01-01T08:05:00.000Z',
    },
    {
      id: 'ukk_doc_uebergabe',
      title: 'Übergabeprotokoll Rettungsdienst → Zentrale Notaufnahme',
      category: 'Formulare & Checklisten',
      summary: 'Strukturierte Patientenübergabe nach cABCDE + SAMPLER an der Notaufnahme UKK.',
      content:
        '1. Identifikation: Name, Geburtsdatum, Einsatznummer\n2. Leitsymptom & Ereignisverlauf (seit wann?)\n3. cABCDE-Status & Verlauf der Vitalwerte\n4. SAMPLER: Symptome, Allergien, Medikamente, Patientengeschichte, Letzte Mahlzeit, Ereignis, Risikofaktoren\n5. Durchgeführte Maßnahmen, Medikamentengaben (Uhrzeit + Dosis) & Wertsachen-Übergabe',
      externalUrl: '',
      fileName: '',
      fileMime: '',
      fileDataBase64: '',
      createdById: 'system',
      createdByName: 'Unfallklinikum Köln',
      createdAt: '2026-01-01T08:10:00.000Z',
    },
  ];

  const loadUkkDocuments = async (): Promise<StoredUkkDocument[]> => {
    const store = await ensureStore();
    const raw = await store.getMeta('ukk_documents');
    if (raw === null) {
      await store.setMeta('ukk_documents', JSON.stringify(DEFAULT_UKK_DOCUMENTS));
      return DEFAULT_UKK_DOCUMENTS;
    }
    try {
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as StoredUkkDocument[]) : [];
    } catch {
      return [];
    }
  };

  function validateSafeExternalUrl(raw: string): string | null {
    const trimmed = raw.trim().slice(0, 400);
    if (!trimmed) return '';
    try {
      const u = new URL(trimmed);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
      return u.toString();
    } catch {
      return null;
    }
  }

  const buildSafeContentDisposition = (
    disposition: 'inline' | 'attachment',
    rawName: string,
    fallbackName = 'Dokument.pdf'
  ): string => {
    const cleanedUtf8 = (rawName || fallbackName)
      .replace(/[\x00-\x1f\x7f"\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140) || fallbackName;
    const asciiFallback =
      cleanedUtf8
        .replace(/ä/g, 'ae')
        .replace(/ö/g, 'oe')
        .replace(/ü/g, 'ue')
        .replace(/Ä/g, 'Ae')
        .replace(/Ö/g, 'Oe')
        .replace(/Ü/g, 'Ue')
        .replace(/ß/g, 'ss')
        .replace(/[^\x20-\x7e]/g, '_')
        .replace(/["\\;]/g, '_')
        .trim() || fallbackName;
    const encodedUtf8 = encodeURIComponent(cleanedUtf8).replace(
      /[!'()*]/g,
      (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
    );
    return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`;
  };

  const inferUkkMimeFromName = (name: string): string => {
    const lower = name.toLowerCase();
    if (lower.endsWith('.pdf')) return 'application/pdf';
    if (lower.endsWith('.txt')) return 'text/plain';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.webp')) return 'image/webp';
    return '';
  };

  app.get('/api/ukk-documents', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const documents = await loadUkkDocuments();
      res.json({ documents });
    } catch (error) {
      console.error('UKK documents load error:', error);
      res.status(500).json({ error: 'Dokumente konnten nicht geladen werden.' });
    }
  });

  app.get(
    '/api/ukk-documents/:id/download',
    requireRpAuth,
    async (req: AuthedRequest, res: Response) => {
      try {
        const targetId = String(req.params.id || '').trim();
        const documents = await loadUkkDocuments();
        const target = documents.find((d) => d.id === targetId);
        if (!target || !target.fileDataBase64) {
          res.status(404).json({ error: 'Dateianhang nicht gefunden.' });
          return;
        }
        const rawB64 = target.fileDataBase64.includes(',')
          ? target.fileDataBase64.split(',').pop() || ''
          : target.fileDataBase64;
        const bytes = Buffer.from(rawB64.replace(/\s+/g, ''), 'base64');
        if (bytes.length === 0) {
          res.status(404).json({ error: 'Dateianhang ist leer oder beschädigt.' });
          return;
        }
        const mime = ALLOWED_UKK_DOC_MIMES.has(target.fileMime)
          ? target.fileMime
          : inferUkkMimeFromName(target.fileName) || 'application/octet-stream';
        const forceDownload = req.query.download === '1' || req.query.download === 'true';
        res.setHeader('Content-Type', mime);
        res.setHeader('Content-Length', String(bytes.length));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store, max-age=0');
        res.setHeader(
          'Content-Disposition',
          buildSafeContentDisposition(
            forceDownload ? 'attachment' : 'inline',
            target.fileName || `${target.title}.pdf`,
            'Dokument.pdf'
          )
        );
        res.send(bytes);
      } catch (error) {
        console.error('UKK document download error:', error);
        res.status(500).json({ error: 'Dateianhang konnte nicht geladen werden.' });
      }
    }
  );

  app.post('/api/ukk-documents', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const title =
        typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
      const category =
        typeof body.category === 'string' && body.category.trim()
          ? body.category.trim().slice(0, 48)
          : 'Sonstiges';
      const summary = typeof body.summary === 'string' ? body.summary.trim().slice(0, 240) : '';
      const content = typeof body.content === 'string' ? body.content.trim().slice(0, 8000) : '';
      const externalUrlRaw = typeof body.externalUrl === 'string' ? body.externalUrl : '';
      const safeExternalUrl = validateSafeExternalUrl(externalUrlRaw);
      if (safeExternalUrl === null) {
        res.status(400).json({ error: 'Nur gültige http:// oder https:// Links sind erlaubt.' });
        return;
      }

      const fileName =
        typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 120) : '';
      const rawFileMime =
        typeof body.fileMime === 'string' ? body.fileMime.trim().slice(0, 80) : '';
      const fileMime = ALLOWED_UKK_DOC_MIMES.has(rawFileMime)
        ? rawFileMime
        : inferUkkMimeFromName(fileName);
      const rawFileBase64 =
        typeof body.fileDataBase64 === 'string' ? body.fileDataBase64.trim() : '';
      const fileDataBase64 = (
        rawFileBase64.includes(',') ? rawFileBase64.split(',').pop() || '' : rawFileBase64
      ).replace(/\s+/g, '');

      if (fileDataBase64) {
        if (!ALLOWED_UKK_DOC_MIMES.has(fileMime)) {
          res.status(400).json({ error: 'Dateiformat nicht erlaubt (nur PDF, TXT, PNG, JPG, WEBP).' });
          return;
        }
        if (fileDataBase64.length > 7_000_000 || !/^[A-Za-z0-9+/=]+$/.test(fileDataBase64)) {
          res.status(400).json({ error: 'Dateianhang ungültig oder größer als 5 MB.' });
          return;
        }
        const decoded = Buffer.from(fileDataBase64, 'base64');
        if (decoded.length < 4 || decoded.length > 5 * 1024 * 1024) {
          res.status(400).json({ error: 'Dateianhang darf maximal 5 MB groß sein.' });
          return;
        }
        if (fileMime === 'application/pdf' && decoded.subarray(0, 5).toString('ascii') !== '%PDF-') {
          res.status(400).json({ error: 'Die angehängte Datei ist kein gültiges PDF-Dokument.' });
          return;
        }
      }

      if (title.length < 3) {
        res.status(400).json({ error: 'Titel muss mindestens 3 Zeichen lang sein.' });
        return;
      }
      if (!content && !safeExternalUrl && !fileDataBase64) {
        res.status(400).json({ error: 'Bitte Inhalt, externen Link oder Dateianhang angeben.' });
        return;
      }

      const doc: StoredUkkDocument = {
        id: `ukk_doc_${crypto.randomBytes(8).toString('hex')}`,
        title,
        category,
        summary,
        content,
        externalUrl: safeExternalUrl,
        fileName: fileDataBase64 ? fileName || 'anhang' : '',
        fileMime: fileDataBase64 ? fileMime : '',
        fileDataBase64,
        createdById: req.rpUser!.id,
        createdByName: req.rpUser!.rpName,
        createdAt: new Date().toISOString(),
      };

      const existing = await loadUkkDocuments();
      const next = [doc, ...existing].slice(0, 100);
      const store = await ensureStore();
      await store.setMeta('ukk_documents', JSON.stringify(next));
      broadcastEvent({ type: 'ukk_documents:updated' });
      res.status(201).json({ document: doc, documents: next });
    } catch (error) {
      console.error('UKK document create error:', error);
      res.status(500).json({ error: 'Dokument konnte nicht gespeichert werden.' });
    }
  });

  app.delete('/api/ukk-documents/:id', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const targetId = String(req.params.id || '').trim();
      const existing = await loadUkkDocuments();
      const target = existing.find((d) => d.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'Dokument nicht gefunden.' });
        return;
      }
      if (!isAdminOrHigher(req.rpUser!.role) && target.createdById !== req.rpUser!.id) {
        res.status(403).json({
          error: 'Nur Administratoren oder der Ersteller dürfen dieses Dokument löschen.',
        });
        return;
      }
      const next = existing.filter((d) => d.id !== targetId);
      const store = await ensureStore();
      await store.setMeta('ukk_documents', JSON.stringify(next));
      broadcastEvent({ type: 'ukk_documents:updated' });
      res.json({ ok: true, documents: next });
    } catch (error) {
      console.error('UKK document delete error:', error);
      res.status(500).json({ error: 'Dokument konnte nicht gelöscht werden.' });
    }
  });

  // --- ORGANIGRAMM (BF KÖLN & SACHGEBIETE MIT KONTAKTDATEN) ---

  const sanitizeOrgText = (val: unknown, maxLen: number): string =>
    typeof val === 'string'
      ? val.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen)
      : '';

  const sanitizeOrgId = (val: unknown, prefix: string): string => {
    const cleaned =
      typeof val === 'string'
        ? val.replace(/[^a-zA-Z0-9_-]/g, '').trim().slice(0, 64)
        : '';
    return cleaned || `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
  };

  const sanitizeOrgContact = (raw: unknown, vacant: boolean): OrgContactInfo => {
    if (vacant) return { ...EMPTY_ORG_CONTACT, customFields: [] };
    const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const rawCustom = Array.isArray(obj.customFields) ? obj.customFields : [];
    const customFields = rawCustom
      .slice(0, 20)
      .map((item) => {
        const rec = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return {
          id: sanitizeOrgId(rec.id, 'cf'),
          label: sanitizeOrgText(rec.label, 64),
          value: sanitizeOrgText(rec.value, 180),
        };
      })
      .filter((f) => f.label.length > 0 || f.value.length > 0);
    return {
      phone: sanitizeOrgText(obj.phone, 48),
      radioCallsign: sanitizeOrgText(obj.radioCallsign, 64),
      discord: sanitizeOrgText(obj.discord, 64),
      email: sanitizeOrgText(obj.email, 96),
      office: sanitizeOrgText(obj.office, 96),
      note: sanitizeOrgText(obj.note, 240),
      customFields,
    };
  };

  app.get('/api/organigramm', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const organigramm = await loadOrganigramm();
      res.json({ organigramm });
    } catch (error) {
      console.error('Organigramm load error:', error);
      res.status(500).json({ error: 'Organigramm konnte nicht geladen werden.' });
    }
  });

  app.put(
    '/api/organigramm',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const current = await loadOrganigramm();

        const organizationTitle =
          sanitizeOrgText(body.organizationTitle, 120) || current.organizationTitle;

        const rawLevels = Array.isArray(body.hierarchyLevels)
          ? body.hierarchyLevels
          : current.hierarchyLevels;
        const rawDepts = Array.isArray(body.departments)
          ? body.departments
          : current.departments;

        const sanitizeSizeNumber = (raw: unknown, min: number, max: number): number | undefined => {
          if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
          return Math.round(Math.min(max, Math.max(min, raw)));
        };

        const sanitizeSlotList = (rawSlots: unknown): OrganigrammState['hierarchyLevels'][number]['slots'] => {
          if (!Array.isArray(rawSlots)) return [];
          return rawSlots.slice(0, 30).map((item) => {
            const rec = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
            const vacant = Boolean(rec.vacant);
            const roleTitle = sanitizeOrgText(rec.roleTitle, 96) || 'Position';
            const name = vacant ? 'Aktuell Unbesetzt' : sanitizeOrgText(rec.name, 96) || 'Aktuell Unbesetzt';
            const effectiveVacant = vacant || name === 'Aktuell Unbesetzt';
            const widthPx = sanitizeSizeNumber(rec.widthPx, 180, 1200);
            const minHeightPx = sanitizeSizeNumber(rec.minHeightPx, 52, 600);
            return {
              id: sanitizeOrgId(rec.id, 'slot'),
              roleTitle,
              name: effectiveVacant ? 'Aktuell Unbesetzt' : name,
              vacant: effectiveVacant,
              contact: sanitizeOrgContact(rec.contact, effectiveVacant),
              ...(widthPx !== undefined ? { widthPx } : {}),
              ...(minHeightPx !== undefined ? { minHeightPx } : {}),
            };
          });
        };

        const hierarchyLevels: OrganigrammState['hierarchyLevels'] = rawLevels
          .slice(0, 30)
          .map((item) => {
            const rec = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
            const rawLayout = rec.layout;
            const layout: 'split' | 'single' | 'pair' =
              rawLayout === 'split' || rawLayout === 'single' || rawLayout === 'pair'
                ? rawLayout
                : 'pair';
            const subtitle = sanitizeOrgText(rec.subtitle, 140);
            const widthPx = sanitizeSizeNumber(rec.widthPx, 260, 1280);
            const minHeightPx = sanitizeSizeNumber(rec.minHeightPx, 72, 900);
            return {
              id: sanitizeOrgId(rec.id, 'level'),
              title: sanitizeOrgText(rec.title, 96) || 'Neue Ebene',
              ...(subtitle ? { subtitle } : {}),
              layout,
              slots: sanitizeSlotList(rec.slots),
              ...(widthPx !== undefined ? { widthPx } : {}),
              ...(minHeightPx !== undefined ? { minHeightPx } : {}),
            };
          });

        const departments: OrganigrammState['departments'] = rawDepts
          .slice(0, 30)
          .map((item) => {
            const rec = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
            const code = sanitizeOrgText(rec.code, 32) || 'SG';
            const widthPx = sanitizeSizeNumber(rec.widthPx, 240, 1200);
            const minHeightPx = sanitizeSizeNumber(rec.minHeightPx, 80, 900);
            return {
              id: sanitizeOrgId(rec.id, 'dept'),
              code,
              title: sanitizeOrgText(rec.title, 120) || code,
              description: sanitizeOrgText(rec.description, 220),
              slots: sanitizeSlotList(rec.slots),
              ...(widthPx !== undefined ? { widthPx } : {}),
              ...(minHeightPx !== undefined ? { minHeightPx } : {}),
            };
          });

        const rawLayoutSettings =
          body.layoutSettings && typeof body.layoutSettings === 'object'
            ? (body.layoutSettings as Record<string, unknown>)
            : current.layoutSettings && typeof current.layoutSettings === 'object'
            ? (current.layoutSettings as Record<string, unknown>)
            : undefined;
        const zoomPercent = sanitizeSizeNumber(rawLayoutSettings?.zoomPercent, 65, 140);
        const sidebarWidthPercent = sanitizeSizeNumber(rawLayoutSettings?.sidebarWidthPercent, 22, 58);
        const reverseColumns =
          typeof rawLayoutSettings?.reverseColumns === 'boolean'
            ? rawLayoutSettings.reverseColumns
            : undefined;
        const layoutSettings =
          zoomPercent !== undefined || sidebarWidthPercent !== undefined || reverseColumns !== undefined
            ? {
                ...(zoomPercent !== undefined ? { zoomPercent } : {}),
                ...(sidebarWidthPercent !== undefined ? { sidebarWidthPercent } : {}),
                ...(reverseColumns !== undefined ? { reverseColumns } : {}),
              }
            : undefined;

        const updated: OrganigrammState = {
          organizationTitle,
          updatedAt: new Date().toISOString(),
          updatedBy: req.rpUser!.rpName,
          hierarchyLevels,
          departments,
          ...(layoutSettings ? { layoutSettings } : {}),
        };

        const store = await ensureStore();
        await store.setMeta('bf_organigramm', JSON.stringify(updated));
        invalidateOrganigrammSg1Cache();
        broadcastEvent({ type: 'organigramm:updated' });
        broadcastEvent({ type: 'users:updated' });
        res.json({ organigramm: updated });
      } catch (error) {
        console.error('Organigramm full update error:', error);
        res.status(500).json({ error: 'Organigramm konnte nicht gespeichert werden.' });
      }
    }
  );

  app.put(
    '/api/organigramm/slot/:id',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const slotId = String(req.params.id || '').trim();
        if (!slotId || slotId.length > 64) {
          res.status(400).json({ error: 'Ungültige Positions-ID.' });
          return;
        }

        const body = (req.body || {}) as Record<string, unknown>;
        const vacant = Boolean(body.vacant);
        const nextName = vacant
          ? 'Aktuell Unbesetzt'
          : sanitizeOrgText(body.name, 96);
        const nextRoleTitle = sanitizeOrgText(body.roleTitle, 96);
        const syncSameName = Boolean(body.syncSameName);

        if (!vacant && nextName.length < 2) {
          res.status(400).json({
            error: 'Bitte einen Namen (mind. 2 Zeichen) angeben oder Position als unbesetzt markieren.',
          });
          return;
        }

        const nextContact: OrgContactInfo = sanitizeOrgContact(body.contact, vacant);

        const current = await loadOrganigramm();
        let found = false;
        let previousName = '';

        const updateSlotList = (slots: typeof current.hierarchyLevels[number]['slots']) =>
          slots.map((s) => {
            if (s.id === slotId) {
              found = true;
              previousName = s.name;
              return {
                ...s,
                roleTitle: nextRoleTitle || s.roleTitle,
                name: nextName,
                vacant,
                contact: nextContact,
              };
            }
            return s;
          });

        let nextHierarchy = current.hierarchyLevels.map((lvl) => ({
          ...lvl,
          slots: updateSlotList(lvl.slots),
        }));
        let nextDepartments = current.departments.map((dept) => ({
          ...dept,
          slots: updateSlotList(dept.slots),
        }));

        if (!found) {
          res.status(404).json({ error: 'Position im Organigramm nicht gefunden.' });
          return;
        }

        // Optional: Kontaktdaten für dieselbe Person (z. B. Branddirektor + Leitung SG1) synchronisieren
        if (syncSameName && !vacant && nextName.length >= 2) {
          const matchNames = new Set(
            [nextName.toLowerCase(), previousName.toLowerCase()].filter(
              (n) => n && n !== 'aktuell unbesetzt'
            )
          );
          const syncList = (slots: typeof current.hierarchyLevels[number]['slots']) =>
            slots.map((s) => {
              if (s.id === slotId || s.vacant) return s;
              if (matchNames.has(s.name.trim().toLowerCase())) {
                return {
                  ...s,
                  name: nextName,
                  contact: {
                    ...nextContact,
                    customFields: nextContact.customFields ? [...nextContact.customFields] : [],
                  },
                };
              }
              return s;
            });
          nextHierarchy = nextHierarchy.map((lvl) => ({ ...lvl, slots: syncList(lvl.slots) }));
          nextDepartments = nextDepartments.map((dept) => ({ ...dept, slots: syncList(dept.slots) }));
        }

        const updated: OrganigrammState = {
          ...current,
          updatedAt: new Date().toISOString(),
          updatedBy: req.rpUser!.rpName,
          hierarchyLevels: nextHierarchy,
          departments: nextDepartments,
        };

        const store = await ensureStore();
        await store.setMeta('bf_organigramm', JSON.stringify(updated));
        invalidateOrganigrammSg1Cache();
        broadcastEvent({ type: 'organigramm:updated' });
        broadcastEvent({ type: 'users:updated' });
        res.json({ organigramm: updated });
      } catch (error) {
        console.error('Organigramm update error:', error);
        res.status(500).json({ error: 'Organigramm konnte nicht gespeichert werden.' });
      }
    }
  );

  app.post(
    '/api/organigramm/reset',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const defaults: OrganigrammState = {
          ...createDefaultOrganigrammState(),
          updatedAt: new Date().toISOString(),
          updatedBy: req.rpUser!.rpName,
        };
        const store = await ensureStore();
        await store.setMeta('bf_organigramm', JSON.stringify(defaults));
        invalidateOrganigrammSg1Cache();
        broadcastEvent({ type: 'organigramm:updated' });
        broadcastEvent({ type: 'users:updated' });
        res.json({ organigramm: defaults });
      } catch (error) {
        console.error('Organigramm reset error:', error);
        res.status(500).json({ error: 'Organigramm konnte nicht zurückgesetzt werden.' });
      }
    }
  );

  // --- UKK ORGANIGRAMM (UNFALLKLINIKEN KÖLN) ---

  const VALID_UKK_ICONS = new Set([
    'klinikleitung',
    'verwaltung',
    'aerztlich',
    'rettungsdienst',
    'personal',
    'schulleitung',
  ]);

  const sanitizeUkkSize = (raw: unknown, min: number, max: number): number | undefined => {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
    return Math.round(Math.min(max, Math.max(min, raw)));
  };

  const sanitizeUkkBlock = (raw: unknown, fallback: UkkOrgBlock): UkkOrgBlock => {
    const rec = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const rawIcon = typeof rec.icon === 'string' && VALID_UKK_ICONS.has(rec.icon) ? rec.icon : fallback.icon;
    const rawSlots = Array.isArray(rec.slots) ? rec.slots : fallback.slots;
    const slots = rawSlots.slice(0, 30).map((item) => {
      const s = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
      const vacant = Boolean(s.vacant);
      const name = vacant ? 'Aktuell Unbesetzt' : sanitizeOrgText(s.name, 96) || 'Aktuell Unbesetzt';
      const effectiveVacant = vacant || name === 'Aktuell Unbesetzt';
      const widthPx = sanitizeUkkSize(s.widthPx, 180, 1200);
      const minHeightPx = sanitizeUkkSize(s.minHeightPx, 52, 600);
      return {
        id: sanitizeOrgId(s.id, 'ukk_slot'),
        code: sanitizeOrgText(s.code, 12) || '—',
        roleTitle: sanitizeOrgText(s.roleTitle, 96) || 'Position',
        name: effectiveVacant ? 'Aktuell Unbesetzt' : name,
        vacant: effectiveVacant,
        contact: sanitizeOrgContact(s.contact, effectiveVacant),
        ...(widthPx !== undefined ? { widthPx } : {}),
        ...(minHeightPx !== undefined ? { minHeightPx } : {}),
      };
    });
    const widthPx = sanitizeUkkSize(rec.widthPx, 240, 1280);
    const minHeightPx = sanitizeUkkSize(rec.minHeightPx, 80, 900);
    return {
      id: sanitizeOrgId(rec.id, 'ukk_block'),
      title: sanitizeOrgText(rec.title, 96) || fallback.title,
      subtitle: sanitizeOrgText(rec.subtitle, 160),
      icon: rawIcon as UkkOrgBlock['icon'],
      slots,
      ...(widthPx !== undefined ? { widthPx } : {}),
      ...(minHeightPx !== undefined ? { minHeightPx } : {}),
    };
  };

  app.get('/api/ukk-organigramm', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const organigramm = await loadUkkOrganigramm();
      res.json({ organigramm });
    } catch (error) {
      console.error('UKK Organigramm load error:', error);
      res.status(500).json({ error: 'UKK Organigramm konnte nicht geladen werden.' });
    }
  });

  app.put(
    '/api/ukk-organigramm',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const current = await loadUkkOrganigramm();
        const fallbackFb: UkkOrgBlock = {
          id: 'ukk_block_new',
          title: 'NEUER FACHBEREICH',
          subtitle: '',
          icon: 'aerztlich',
          slots: [],
        };

        const rawFachbereiche = Array.isArray(body.fachbereiche)
          ? body.fachbereiche
          : current.fachbereiche;

        const rawLayoutSettings =
          body.layoutSettings && typeof body.layoutSettings === 'object'
            ? (body.layoutSettings as Record<string, unknown>)
            : current.layoutSettings && typeof current.layoutSettings === 'object'
            ? (current.layoutSettings as Record<string, unknown>)
            : undefined;
        const zoomPercent = sanitizeUkkSize(rawLayoutSettings?.zoomPercent, 65, 140);
        const layoutSettings = zoomPercent !== undefined ? { zoomPercent } : undefined;

        const updated: UkkOrganigrammState = {
          organizationTitle:
            sanitizeOrgText(body.organizationTitle, 120) || current.organizationTitle,
          tagline: sanitizeOrgText(body.tagline, 180) || current.tagline,
          updatedAt: new Date().toISOString(),
          updatedBy: req.rpUser!.rpName,
          klinikleitung: sanitizeUkkBlock(body.klinikleitung, current.klinikleitung),
          verwaltung: sanitizeUkkBlock(body.verwaltung, current.verwaltung),
          fachbereiche: rawFachbereiche
            .slice(0, 18)
            .map((fb, idx) => sanitizeUkkBlock(fb, current.fachbereiche[idx] || fallbackFb)),
          schulleitung: sanitizeUkkBlock(body.schulleitung, current.schulleitung),
          ...(layoutSettings ? { layoutSettings } : {}),
        };

        const store = await ensureStore();
        await store.setMeta('ukk_organigramm', JSON.stringify(updated));
        broadcastEvent({ type: 'ukk_organigramm:updated' });
        res.json({ organigramm: updated });
      } catch (error) {
        console.error('UKK Organigramm full update error:', error);
        res.status(500).json({ error: 'UKK Organigramm konnte nicht gespeichert werden.' });
      }
    }
  );

  app.put(
    '/api/ukk-organigramm/slot/:id',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const slotId = String(req.params.id || '').trim();
        if (!slotId || slotId.length > 64) {
          res.status(400).json({ error: 'Ungültige Positions-ID.' });
          return;
        }

        const body = (req.body || {}) as Record<string, unknown>;
        const vacant = Boolean(body.vacant);
        const nextCode = sanitizeOrgText(body.code, 12);
        const nextName = vacant ? 'Aktuell Unbesetzt' : sanitizeOrgText(body.name, 96);
        const nextRoleTitle = sanitizeOrgText(body.roleTitle, 96);

        if (!vacant && nextName.length < 2) {
          res.status(400).json({
            error: 'Bitte einen Namen (mind. 2 Zeichen) angeben oder Position als unbesetzt markieren.',
          });
          return;
        }

        const nextContact: OrgContactInfo = sanitizeOrgContact(body.contact, vacant);

        const current = await loadUkkOrganigramm();
        let found = false;

        const updateBlock = (block: UkkOrgBlock): UkkOrgBlock => ({
          ...block,
          slots: block.slots.map((s) => {
            if (s.id !== slotId) return s;
            found = true;
            return {
              ...s,
              code: nextCode || s.code,
              roleTitle: nextRoleTitle || s.roleTitle,
              name: nextName,
              vacant,
              contact: nextContact,
            };
          }),
        });

        const updated: UkkOrganigrammState = {
          ...current,
          updatedAt: new Date().toISOString(),
          updatedBy: req.rpUser!.rpName,
          klinikleitung: updateBlock(current.klinikleitung),
          verwaltung: updateBlock(current.verwaltung),
          fachbereiche: current.fachbereiche.map(updateBlock),
          schulleitung: updateBlock(current.schulleitung),
        };

        if (!found) {
          res.status(404).json({ error: 'Position im UKK Organigramm nicht gefunden.' });
          return;
        }

        const store = await ensureStore();
        await store.setMeta('ukk_organigramm', JSON.stringify(updated));
        broadcastEvent({ type: 'ukk_organigramm:updated' });
        res.json({ organigramm: updated });
      } catch (error) {
        console.error('UKK Organigramm update error:', error);
        res.status(500).json({ error: 'UKK Organigramm konnte nicht gespeichert werden.' });
      }
    }
  );

  app.post(
    '/api/ukk-organigramm/reset',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const defaults: UkkOrganigrammState = {
          ...createDefaultUkkOrganigrammState(),
          updatedAt: new Date().toISOString(),
          updatedBy: req.rpUser!.rpName,
        };
        const store = await ensureStore();
        await store.setMeta('ukk_organigramm', JSON.stringify(defaults));
        broadcastEvent({ type: 'ukk_organigramm:updated' });
        res.json({ organigramm: defaults });
      } catch (error) {
        console.error('UKK Organigramm reset error:', error);
        res.status(500).json({ error: 'UKK Organigramm konnte nicht zurückgesetzt werden.' });
      }
    }
  );

  // --- GETRENNTE DIENSTPLANUNGEN (BF KÖLN vs. UKK UNFALLKLINIKEN KÖLN) ---

  const parseDutyOrgParam = (raw: unknown): DutyOrg | null => {
    const val = String(raw || '').trim().toLowerCase();
    if (val === 'bf' || val === 'ukk') return val;
    return null;
  };

  app.get('/api/duty-schedule/:org', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const org = parseDutyOrgParam(req.params.org);
      if (!org) {
        res.status(400).json({ error: 'Ungültige Organisation (erwartet bf oder ukk).' });
        return;
      }
      const weekInfo = await ensureWeeklyRollover();
      const schedule = await loadDutySchedule(org, weekInfo.weekLabel);
      res.json({ schedule });
    } catch (error) {
      console.error('Duty schedule load error:', error);
      res.status(500).json({ error: 'Dienstplanung konnte nicht geladen werden.' });
    }
  });

  app.post('/api/duty-schedule/:org/assign', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const org = parseDutyOrgParam(req.params.org);
      if (!org) {
        res.status(400).json({ error: 'Ungültige Organisation.' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const shiftId = sanitizeOrgText(body.shiftId, 64);
      const dayKey = sanitizeOrgText(body.dayKey, 10).toLowerCase();
      const validDays = new Set(DUTY_WEEKDAYS.map((d) => d.key));
      if (!isValidDutyShiftId(org, shiftId) || !validDays.has(dayKey as (typeof DUTY_WEEKDAYS)[number]['key'])) {
        res.status(400).json({ error: 'Ungültige Schicht oder Wochentag.' });
        return;
      }

      const isAdmin = isAdminOrHigher(req.rpUser?.role);
      const canAssignAnyName = isAdmin || org === 'bf';
      const rawName = sanitizeOrgText(body.name, 80);
      const name = canAssignAnyName && rawName.length >= 2 ? rawName : req.rpUser!.rpName;
      const rank = canAssignAnyName && typeof body.rank === 'string' ? sanitizeOrgText(body.rank, 60) : req.rpUser!.rank || '';
      const userId = canAssignAnyName && typeof body.userId === 'string' ? sanitizeOrgText(body.userId, 80) : req.rpUser!.id;
      const roleNote = sanitizeOrgText(body.roleNote, 80);

      const weekInfo = await ensureWeeklyRollover();
      const current = await loadDutySchedule(org, weekInfo.weekLabel);
      const cellKey = `${shiftId}:${dayKey}`;
      const existingList = Array.isArray(current.cells[cellKey]) ? current.cells[cellKey] : [];

      if (existingList.some((e) => e.name.trim().toLowerCase() === name.trim().toLowerCase())) {
        res.status(409).json({ error: `${name} ist für diese Position bereits eingetragen.` });
        return;
      }

      const nextEntry: DutyScheduleAssignment = {
        id: `ds_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
        userId: userId || undefined,
        name,
        rank: rank || undefined,
        roleNote: roleNote || undefined,
        addedAt: new Date().toISOString(),
        addedBy: req.rpUser!.rpName,
      };

      const updated: DutyScheduleState = {
        ...current,
        cells: {
          ...current.cells,
          [cellKey]: [...existingList, nextEntry].slice(0, 18),
        },
        updatedAt: new Date().toISOString(),
        updatedBy: req.rpUser!.rpName,
      };

      const store = await ensureStore();
      await store.setMeta(org === 'ukk' ? 'ukk_duty_schedule' : 'bf_duty_schedule', JSON.stringify(updated));
      broadcastEvent({ type: 'duty_schedule:updated' });
      res.json({ schedule: updated });
    } catch (error) {
      console.error('Duty schedule assign error:', error);
      res.status(500).json({ error: 'Eintrag in der Dienstplanung fehlgeschlagen.' });
    }
  });

  app.delete('/api/duty-schedule/:org/assign', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const org = parseDutyOrgParam(req.params.org);
      if (!org) {
        res.status(400).json({ error: 'Ungültige Organisation.' });
        return;
      }
      const body = (req.body || {}) as Record<string, unknown>;
      const cellKey = sanitizeOrgText(body.cellKey, 64);
      const entryId = sanitizeOrgText(body.entryId, 64);
      if (!cellKey || !entryId) {
        res.status(400).json({ error: 'Zelle oder Eintrags-ID fehlt.' });
        return;
      }

      const weekInfo = await ensureWeeklyRollover();
      const current = await loadDutySchedule(org, weekInfo.weekLabel);
      const existingList = Array.isArray(current.cells[cellKey]) ? current.cells[cellKey] : [];
      const target = existingList.find((e) => e.id === entryId);
      if (!target) {
        res.json({ schedule: current });
        return;
      }

      const isAdmin = isAdminOrHigher(req.rpUser?.role);
      const isSelf =
        (target.userId && target.userId === req.rpUser!.id) ||
        target.name.trim().toLowerCase() === req.rpUser!.rpName.trim().toLowerCase();

      if (!isAdmin && !isSelf && org !== 'bf') {
        res.status(403).json({ error: 'Du kannst nur deinen eigenen Dienstplaneintrag entfernen.' });
        return;
      }

      const filtered = existingList.filter((e) => e.id !== entryId);
      const nextCells = { ...current.cells };
      if (filtered.length > 0) {
        nextCells[cellKey] = filtered;
      } else {
        delete nextCells[cellKey];
      }

      const updated: DutyScheduleState = {
        ...current,
        cells: nextCells,
        updatedAt: new Date().toISOString(),
        updatedBy: req.rpUser!.rpName,
      };

      const store = await ensureStore();
      await store.setMeta(org === 'ukk' ? 'ukk_duty_schedule' : 'bf_duty_schedule', JSON.stringify(updated));
      broadcastEvent({ type: 'duty_schedule:updated' });
      res.json({ schedule: updated });
    } catch (error) {
      console.error('Duty schedule remove error:', error);
      res.status(500).json({ error: 'Eintrag konnte nicht entfernt werden.' });
    }
  });

  app.put(
    '/api/duty-schedule/:org/meta',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const org = parseDutyOrgParam(req.params.org);
        if (!org) {
          res.status(400).json({ error: 'Ungültige Organisation.' });
          return;
        }
        const body = (req.body || {}) as Record<string, unknown>;
        const weekInfo = await ensureWeeklyRollover();
        const current = await loadDutySchedule(org, weekInfo.weekLabel);
        const updated: DutyScheduleState = {
          ...current,
          weekLabel: sanitizeOrgText(body.weekLabel, 64) || current.weekLabel,
          notice: typeof body.notice === 'string' ? sanitizeOrgText(body.notice, 240) : current.notice,
          updatedAt: new Date().toISOString(),
          updatedBy: req.rpUser!.rpName,
        };
        const store = await ensureStore();
        await store.setMeta(org === 'ukk' ? 'ukk_duty_schedule' : 'bf_duty_schedule', JSON.stringify(updated));
        broadcastEvent({ type: 'duty_schedule:updated' });
        res.json({ schedule: updated });
      } catch (error) {
        console.error('Duty schedule meta error:', error);
        res.status(500).json({ error: 'Dienstplan-Kopfdaten konnten nicht gespeichert werden.' });
      }
    }
  );

  app.delete(
    '/api/duty-schedule/:org',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const org = parseDutyOrgParam(req.params.org);
        if (!org) {
          res.status(400).json({ error: 'Ungültige Organisation.' });
          return;
        }
        const weekInfo = await ensureWeeklyRollover();
        const cleared: DutyScheduleState = {
          ...createDefaultDutySchedule(org, weekInfo.weekLabel),
          updatedAt: new Date().toISOString(),
          updatedBy: req.rpUser!.rpName,
        };
        const store = await ensureStore();
        await store.setMeta(org === 'ukk' ? 'ukk_duty_schedule' : 'bf_duty_schedule', JSON.stringify(cleared));
        broadcastEvent({ type: 'duty_schedule:updated' });
        res.json({ schedule: cleared });
      } catch (error) {
        console.error('Duty schedule clear error:', error);
        res.status(500).json({ error: 'Dienstplan konnte nicht geleert werden.' });
      }
    }
  );

  app.get(
    '/api/admin/certificate-template',
    requireRpAuth,
    requireRpAdminOrSg1OrSg2,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const templatePath = path.resolve(ROOT_DIR, 'server-assets', 'urkunde_blanko.png');
        const pngBytes = await fs.readFile(templatePath);
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'private, no-store, max-age=0');
        res.send(pngBytes);
      } catch (error) {
        console.error('Certificate template load error:', error);
        res.status(404).json({ error: 'Urkundenvorlage nicht gefunden.' });
      }
    }
  );

  app.get(
    '/api/sg2/promotion-certificate-template',
    requireRpAuth,
    requireRpAdminOrSg2,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const templatePath = path.resolve(
          ROOT_DIR,
          'server-assets',
          'befoerderungsurkunde_blanko.png'
        );
        const pngBytes = await fs.readFile(templatePath);
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'private, no-store, max-age=0');
        res.send(pngBytes);
      } catch (error) {
        console.error('Promotion certificate template load error:', error);
        res.status(404).json({ error: 'Beförderungsurkunden-Vorlage nicht gefunden.' });
      }
    }
  );

  const MERIT_CERTIFICATE_FILES: Record<'bronze' | 'silber' | 'gold', string> = {
    bronze: 'verdiensturkunde_bronze.png',
    silber: 'verdiensturkunde_silber.png',
    gold: 'verdiensturkunde_gold.png',
  };

  app.get(
    '/api/sg2/merit-certificate-template/:tier',
    requireRpAuth,
    requireRpAdminOrSg2,
    async (req: AuthedRequest, res: Response) => {
      try {
        const tierRaw = String(req.params.tier || '').trim().toLowerCase();
        if (!Object.prototype.hasOwnProperty.call(MERIT_CERTIFICATE_FILES, tierRaw)) {
          res.status(400).json({ error: 'Ungültige Stufe für Verdienstabzeichen.' });
          return;
        }
        const fileName = MERIT_CERTIFICATE_FILES[tierRaw as 'bronze' | 'silber' | 'gold'];
        const templatePath = path.resolve(ROOT_DIR, 'server-assets', fileName);
        const pngBytes = await fs.readFile(templatePath);
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'private, no-store, max-age=0');
        res.send(pngBytes);
      } catch (error) {
        console.error('Merit certificate template load error:', error);
        res.status(404).json({ error: 'Verdiensturkunden-Vorlage nicht gefunden.' });
      }
    }
  );

  // ============================================================
  // Dateiablage Sachgebiet 1 (nur Admins & Mitarbeiter SG 1)
  // ============================================================

  const loadSg1Repository = async (): Promise<Sg1RepositoryState> => {
    const store = await ensureStore();
    const raw = await store.getMeta(SG1_REPO_META_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<Sg1RepositoryState>;
        if (Array.isArray(parsed.folders) && parsed.folders.length > 0 && Array.isArray(parsed.items)) {
          return {
            folders: parsed.folders,
            items: parsed.items,
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
          };
        }
      } catch {
        // fall through to defaults
      }
    }
    const defaults = createDefaultSg1Repository();
    await store.setMeta(SG1_REPO_META_KEY, JSON.stringify(defaults));
    return defaults;
  };

  const saveSg1Repository = async (repo: Sg1RepositoryState) => {
    const store = await ensureStore();
    repo.updatedAt = new Date().toISOString();
    await store.setMeta(SG1_REPO_META_KEY, JSON.stringify(repo));
    broadcastEvent({ type: 'sg1_files:updated' });
  };

  const SG1_FILE_BLOB_PREFIX_CHECK = 'sg1_file_blob_';

  const checkSg1PdfAvailable = async (item: Sg1FileItem): Promise<boolean> => {
    if (item.type !== 'pdf') return true;
    const store = await ensureStore();
    const dbBase64 = await store.getMeta(`${SG1_FILE_BLOB_PREFIX_CHECK}${item.id}`);
    if (dbBase64 && dbBase64.length >= 12) return true;
    if (item.storedFileName) {
      const resolvedPath = path.resolve(SG1_FILES_DIR, item.storedFileName);
      if (resolvedPath.startsWith(SG1_FILES_DIR + path.sep)) {
        try {
          const diskBytes = await fs.readFile(resolvedPath);
          if (diskBytes.length >= 8 && diskBytes.subarray(0, 5).toString('ascii') === '%PDF-') {
            await store
              .setMeta(`${SG1_FILE_BLOB_PREFIX_CHECK}${item.id}`, diskBytes.toString('base64'))
              .catch(() => {});
            return true;
          }
        } catch {
          // Not present on disk
        }
      }
    }
    return false;
  };

  const buildSg1RepoWithAvailability = async (
    repo: Sg1RepositoryState
  ): Promise<Sg1RepositoryState> => {
    const items = await Promise.all(
      repo.items.map(async (item) => {
        const { storedFileName: _hidden, ...publicItem } = item;
        if (item.type !== 'pdf') return publicItem;
        const fileAvailable = await checkSg1PdfAvailable(item);
        return { ...publicItem, fileAvailable };
      })
    );
    return { ...repo, items };
  };

  const isSafeExternalHttpUrl = (raw: string): boolean => {
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  app.get(
    '/api/sg1-files',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const repo = await loadSg1Repository();
        res.json({ repository: await buildSg1RepoWithAvailability(repo) });
      } catch (error) {
        console.error('SG1 files load error:', error);
        res.status(500).json({ error: 'Dateiablage SG 1 konnte nicht geladen werden.' });
      }
    }
  );

  app.post(
    '/api/sg1-files/folders',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
        const description =
          typeof body.description === 'string' ? body.description.trim().slice(0, 240) : '';
        if (name.length < 2) {
          res.status(400).json({ error: 'Ordnername muss mindestens 2 Zeichen lang sein.' });
          return;
        }
        const repo = await loadSg1Repository();
        if (repo.folders.length >= 30) {
          res.status(400).json({ error: 'Maximale Ordneranzahl erreicht (30).' });
          return;
        }
        const folder: Sg1Folder = {
          id: `sg1_dir_${crypto.randomBytes(6).toString('hex')}`,
          name,
          description,
          createdAt: new Date().toISOString(),
        };
        repo.folders.push(folder);
        await saveSg1Repository(repo);
        res.status(201).json({ folder, repository: await buildSg1RepoWithAvailability(repo) });
      } catch (error) {
        console.error('SG1 create folder error:', error);
        res.status(500).json({ error: 'Ordner konnte nicht erstellt werden.' });
      }
    }
  );

  app.patch(
    '/api/sg1-files/folders/:id',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const folderId = String(req.params.id || '').trim();
        const body = (req.body || {}) as Record<string, unknown>;
        const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
        const description =
          typeof body.description === 'string' ? body.description.trim().slice(0, 240) : undefined;
        if (name.length < 2) {
          res.status(400).json({ error: 'Ordnername muss mindestens 2 Zeichen lang sein.' });
          return;
        }
        const repo = await loadSg1Repository();
        const folder = repo.folders.find((f) => f.id === folderId);
        if (!folder) {
          res.status(404).json({ error: 'Ordner nicht gefunden.' });
          return;
        }
        folder.name = name;
        if (description !== undefined) folder.description = description;
        await saveSg1Repository(repo);
        res.json({ folder, repository: await buildSg1RepoWithAvailability(repo) });
      } catch (error) {
        console.error('SG1 rename folder error:', error);
        res.status(500).json({ error: 'Ordner konnte nicht aktualisiert werden.' });
      }
    }
  );

  app.delete(
    '/api/sg1-files/folders/:id',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const folderId = String(req.params.id || '').trim();
        const repo = await loadSg1Repository();
        if (repo.folders.length <= 1) {
          res.status(400).json({ error: 'Es muss mindestens ein Ordner bestehen bleiben.' });
          return;
        }
        const idx = repo.folders.findIndex((f) => f.id === folderId);
        if (idx === -1) {
          res.status(404).json({ error: 'Ordner nicht gefunden.' });
          return;
        }
        // Remove stored PDF blobs (DB + optional disk cache) belonging to this folder
        const removedItems = repo.items.filter((it) => it.folderId === folderId);
        for (const it of removedItems) {
          await deleteSg1PdfBlob(it);
        }
        repo.folders.splice(idx, 1);
        repo.items = repo.items.filter((it) => it.folderId !== folderId);
        await saveSg1Repository(repo);
        res.json({ ok: true, repository: await buildSg1RepoWithAvailability(repo) });
      } catch (error) {
        console.error('SG1 delete folder error:', error);
        res.status(500).json({ error: 'Ordner konnte nicht gelöscht werden.' });
      }
    }
  );

  const SG1_FILE_BLOB_PREFIX = 'sg1_file_blob_';
  const MAX_SG1_PDF_BYTES = 5 * 1024 * 1024; // 5 MB

  const saveSg1PdfBlob = async (itemId: string, storedFileName: string, pdfBuffer: Buffer): Promise<void> => {
    const store = await ensureStore();
    // Persistent storage in database (survives container restarts & redeployments)
    await store.setMeta(`${SG1_FILE_BLOB_PREFIX}${itemId}`, pdfBuffer.toString('base64'));
    // Best-effort local disk cache
    try {
      await fs.mkdir(SG1_FILES_DIR, { recursive: true });
      const targetPath = path.resolve(SG1_FILES_DIR, storedFileName);
      if (targetPath.startsWith(SG1_FILES_DIR + path.sep)) {
        await fs.writeFile(targetPath, pdfBuffer);
      }
    } catch {
      // Disk cache is optional; database is authoritative
    }
  };

  const loadSg1PdfBlob = async (item: Sg1FileItem): Promise<Buffer | null> => {
    const store = await ensureStore();
    const dbBase64 = await store.getMeta(`${SG1_FILE_BLOB_PREFIX}${item.id}`);
    if (dbBase64) {
      const buf = Buffer.from(dbBase64, 'base64');
      if (buf.length >= 8 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
        return buf;
      }
    }
    // Fallback: check legacy local disk file and auto-migrate into database if present
    if (item.storedFileName) {
      const resolvedPath = path.resolve(SG1_FILES_DIR, item.storedFileName);
      if (resolvedPath.startsWith(SG1_FILES_DIR + path.sep)) {
        try {
          const diskBytes = await fs.readFile(resolvedPath);
          if (diskBytes.length >= 8 && diskBytes.subarray(0, 5).toString('ascii') === '%PDF-') {
            await store
              .setMeta(`${SG1_FILE_BLOB_PREFIX}${item.id}`, diskBytes.toString('base64'))
              .catch(() => {});
            return diskBytes;
          }
        } catch {
          // Not on disk either
        }
      }
    }
    return null;
  };

  const deleteSg1PdfBlob = async (item: Sg1FileItem): Promise<void> => {
    const store = await ensureStore();
    await store.deleteMeta(`${SG1_FILE_BLOB_PREFIX}${item.id}`).catch(() => {});
    if (item.storedFileName) {
      const fullPath = path.resolve(SG1_FILES_DIR, item.storedFileName);
      if (fullPath.startsWith(SG1_FILES_DIR + path.sep)) {
        await fs.unlink(fullPath).catch(() => {});
      }
    }
  };

  const parseAndValidateSg1Pdf = (
    rawFileName: unknown,
    rawBase64: unknown
  ): { ok: true; fileName: string; buffer: Buffer } | { ok: false; error: string } => {
    const trimmedName =
      typeof rawFileName === 'string' && rawFileName.trim()
        ? rawFileName.trim().slice(0, 140)
        : 'Dokument.pdf';
    const safeOriginalName =
      trimmedName.replace(/[^a-zA-Z0-9äöüÄÖÜß._ -]/g, '_').replace(/\.pdf$/i, '') + '.pdf';
    const fileBase64 = typeof rawBase64 === 'string' ? rawBase64.trim() : '';
    if (!fileBase64) {
      return { ok: false, error: 'Bitte eine PDF-Datei auswählen.' };
    }
    const cleanBase64 = (
      fileBase64.includes(',') ? fileBase64.split(',').pop() || '' : fileBase64
    ).replace(/\s+/g, '');
    const pdfBuffer = Buffer.from(cleanBase64, 'base64');
    if (pdfBuffer.length < 8 || pdfBuffer.length > MAX_SG1_PDF_BYTES) {
      return { ok: false, error: 'PDF-Datei darf maximal 5 MB groß sein.' };
    }
    if (pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
      return { ok: false, error: 'Die hochgeladene Datei ist kein gültiges PDF-Dokument.' };
    }
    return { ok: true, fileName: safeOriginalName, buffer: pdfBuffer };
  };

  app.post(
    '/api/sg1-files/items',
    express.json({ limit: '10mb' }),
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const folderId = typeof body.folderId === 'string' ? body.folderId.trim() : '';
        const type = body.type === 'pdf' ? 'pdf' : body.type === 'google_link' ? 'google_link' : null;
        const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
        const description =
          typeof body.description === 'string' ? body.description.trim().slice(0, 400) : '';

        if (!type) {
          res.status(400).json({ error: 'Ungültiger Dateityp (erlaubt: pdf oder google_link).' });
          return;
        }
        if (title.length < 2) {
          res.status(400).json({ error: 'Bitte einen Titel (mindestens 2 Zeichen) angeben.' });
          return;
        }

        const repo = await loadSg1Repository();
        const folderExists = repo.folders.some((f) => f.id === folderId);
        if (!folderExists) {
          res.status(404).json({ error: 'Zielordner nicht gefunden.' });
          return;
        }
        if (repo.items.length >= 250) {
          res.status(400).json({ error: 'Maximale Anzahl an Einträgen in der Ablage erreicht.' });
          return;
        }

        const newId = `sg1_item_${crypto.randomBytes(8).toString('hex')}`;
        const nowIso = new Date().toISOString();

        if (type === 'google_link') {
          const externalUrl =
            typeof body.externalUrl === 'string' ? body.externalUrl.trim().slice(0, 1200) : '';
          if (!externalUrl || !isSafeExternalHttpUrl(externalUrl)) {
            res.status(400).json({
              error: 'Bitte einen gültigen Google-/Web-Link mit https:// angeben.',
            });
            return;
          }
          const item: Sg1FileItem = {
            id: newId,
            folderId,
            type: 'google_link',
            title,
            description,
            externalUrl,
            createdById: req.rpUser!.id,
            createdByName: req.rpUser!.rpName,
            createdAt: nowIso,
          };
          repo.items.unshift(item);
          await saveSg1Repository(repo);
          res.status(201).json({ item, repository: await buildSg1RepoWithAvailability(repo) });
          return;
        }

        // PDF upload (persisted in DB)
        const parsedPdf = parseAndValidateSg1Pdf(body.fileName, body.fileDataBase64);
        if (parsedPdf.ok === false) {
          res.status(400).json({ error: parsedPdf.error });
          return;
        }

        const storedFileName = `${newId}.pdf`;
        await saveSg1PdfBlob(newId, storedFileName, parsedPdf.buffer);

        const item: Sg1FileItem = {
          id: newId,
          folderId,
          type: 'pdf',
          title,
          description,
          fileName: parsedPdf.fileName,
          fileSizeBytes: parsedPdf.buffer.length,
          storedFileName,
          createdById: req.rpUser!.id,
          createdByName: req.rpUser!.rpName,
          createdAt: nowIso,
        };
        repo.items.unshift(item);
        await saveSg1Repository(repo);
        const { storedFileName: _hidden, ...publicItem } = item;
        res.status(201).json({
          item: { ...publicItem, fileAvailable: true },
          repository: await buildSg1RepoWithAvailability(repo),
        });
      } catch (error) {
        console.error('SG1 create item error:', error);
        res.status(500).json({ error: 'Eintrag konnte nicht gespeichert werden.' });
      }
    }
  );

  app.put(
    '/api/sg1-files/items/:id/file',
    express.json({ limit: '10mb' }),
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const itemId = String(req.params.id || '').trim();
        const body = (req.body || {}) as Record<string, unknown>;
        const repo = await loadSg1Repository();
        const item = repo.items.find((it) => it.id === itemId && it.type === 'pdf');
        if (!item) {
          res.status(404).json({ error: 'PDF-Eintrag nicht gefunden.' });
          return;
        }
        const parsedPdf = parseAndValidateSg1Pdf(body.fileName || item.fileName, body.fileDataBase64);
        if (parsedPdf.ok === false) {
          res.status(400).json({ error: parsedPdf.error });
          return;
        }
        const storedFileName = item.storedFileName || `${item.id}.pdf`;
        await saveSg1PdfBlob(item.id, storedFileName, parsedPdf.buffer);
        item.storedFileName = storedFileName;
        item.fileName = parsedPdf.fileName;
        item.fileSizeBytes = parsedPdf.buffer.length;
        await saveSg1Repository(repo);
        const { storedFileName: _hidden, ...publicItem } = item;
        res.json({
          item: { ...publicItem, fileAvailable: true },
          repository: await buildSg1RepoWithAvailability(repo),
        });
      } catch (error) {
        console.error('SG1 replace PDF error:', error);
        res.status(500).json({ error: 'PDF-Datei konnte nicht ersetzt werden.' });
      }
    }
  );

  app.get(
    '/api/sg1-files/items/:id/download',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const itemId = String(req.params.id || '').trim();
        const repo = await loadSg1Repository();
        const item = repo.items.find((it) => it.id === itemId && it.type === 'pdf');
        if (!item) {
          res.status(404).json({ error: 'PDF-Datei nicht gefunden.' });
          return;
        }
        const bytes = await loadSg1PdfBlob(item);
        if (!bytes) {
          res.status(404).json({
            error:
              'Diese PDF-Datei wurde noch vor der dauerhaften Datenbankspeicherung hochgeladen und ging bei einem Server-Neustart verloren. Bitte einmalig über „PDF neu hochladen“ ersetzen — danach bleibt sie dauerhaft gespeichert.',
            missingFile: true,
          });
          return;
        }
        const forceDownload = req.query.download === '1' || req.query.download === 'true';
        const downloadName = item.fileName || `${item.title || 'Dokument'}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Length', String(bytes.length));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store, max-age=0');
        res.setHeader(
          'Content-Disposition',
          buildSafeContentDisposition(
            forceDownload ? 'attachment' : 'inline',
            downloadName,
            'Dokument.pdf'
          )
        );
        res.send(bytes);
      } catch (error) {
        console.error('SG1 download error:', error);
        res.status(500).json({ error: 'PDF-Datei konnte nicht geladen werden.' });
      }
    }
  );

  app.delete(
    '/api/sg1-files/items/:id',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const itemId = String(req.params.id || '').trim();
        const repo = await loadSg1Repository();
        const idx = repo.items.findIndex((it) => it.id === itemId);
        if (idx === -1) {
          res.status(404).json({ error: 'Eintrag nicht gefunden.' });
          return;
        }
        const [removed] = repo.items.splice(idx, 1);
        await deleteSg1PdfBlob(removed);
        await saveSg1Repository(repo);
        res.json({ ok: true, repository: await buildSg1RepoWithAvailability(repo) });
      } catch (error) {
        console.error('SG1 delete item error:', error);
        res.status(500).json({ error: 'Eintrag konnte nicht gelöscht werden.' });
      }
    }
  );

  // ============================================================
  // SG 1 Update-Ticker (streng nur Inhaber, Superadmin, Admin & Mitarbeiter SG 1)
  // ============================================================

  const normalizeSg1TickerCategory = (raw: unknown): Sg1TickerCategory => {
    if (raw === 'wichtig' || raw === 'pruefung' || raw === 'ausbildung' || raw === 'info') {
      return raw;
    }
    return 'info';
  };

  const sortSg1TickerItems = (items: Sg1TickerEntry[]): Sg1TickerEntry[] =>
    [...items].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const loadSg1TickerState = async (): Promise<Sg1TickerState> => {
    const store = await ensureStore();
    const raw = await store.getMeta(SG1_TICKER_META_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<Sg1TickerState>;
        if (Array.isArray(parsed.items)) {
          const validItems: Sg1TickerEntry[] = parsed.items
            .filter(
              (item): item is Sg1TickerEntry =>
                Boolean(item) &&
                typeof item.id === 'string' &&
                typeof item.message === 'string' &&
                item.message.trim().length > 0
            )
            .map((item) => ({
              id: item.id,
              title: typeof item.title === 'string' ? item.title.trim().slice(0, 100) : '',
              message: item.message.trim().slice(0, 400),
              category: normalizeSg1TickerCategory(item.category),
              pinned: Boolean(item.pinned),
              isActive: item.isActive !== false,
              authorId: typeof item.authorId === 'string' ? item.authorId : '',
              authorName: typeof item.authorName === 'string' ? item.authorName : 'SG 1',
              authorRank: typeof item.authorRank === 'string' ? item.authorRank : '',
              createdAt:
                typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
              updatedAt:
                typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
            }));
          return {
            items: sortSg1TickerItems(validItems),
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
          };
        }
      } catch {
        // fall through to empty state
      }
    }
    if (raw === null || raw === undefined) {
      const nowIso = new Date().toISOString();
      const initialState: Sg1TickerState = {
        items: [
          {
            id: 'sg1_t_welcome_initial',
            title: 'SG 1 Update-Ticker aktiv',
            message:
              'Interne Meldungen für Inhaber, Superadmin, Admin & Mitarbeiter SG 1 erscheinen hier live. Neue Updates direkt über „+ Update“ oder unter Verwaltung → SG 1 posten.',
            category: 'info',
            pinned: true,
            isActive: true,
            authorId: 'system',
            authorName: 'Sachgebiet 1 · Feuerwehrschule',
            authorRank: '',
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ],
        updatedAt: nowIso,
      };
      await store.setMeta(SG1_TICKER_META_KEY, JSON.stringify(initialState));
      return initialState;
    }
    return { items: [], updatedAt: '' };
  };

  const saveSg1TickerState = async (state: Sg1TickerState) => {
    const store = await ensureStore();
    state.items = sortSg1TickerItems(state.items).slice(0, 80);
    state.updatedAt = new Date().toISOString();
    await store.setMeta(SG1_TICKER_META_KEY, JSON.stringify(state));
    // Signal-only broadcast (no message payload over WS so unauthorized clients never receive SG 1 content)
    broadcastEvent({ type: 'sg1_ticker:updated' });
  };

  // ============================================================
  // Anmeldeseite · Ausbildungs-Terminticker
  // Lesen: Öffentlich (aktive Termine für Anmeldeseite)
  // Schreiben/Verwalten: Inhaber, Superadmin, Admin & Mitarbeiter SG 1–3
  // ============================================================

  const normalizeTrainingTickerDepartment = (raw: unknown): TrainingTickerDepartment => {
    if (
      raw === 'bf' ||
      raw === 'sg1' ||
      raw === 'sg2' ||
      raw === 'sg3' ||
      raw === 'rd' ||
      raw === 'ukk' ||
      raw === 'all'
    ) {
      return raw;
    }
    return 'bf';
  };

  const isValidIsoCalendarDate = (value: string): boolean => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [yStr, mStr, dStr] = value.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    const d = Number(dStr);
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
    if (y < 2020 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  };

  const sortTrainingTickerItems = (items: TrainingTickerEntry[]): TrainingTickerEntry[] => {
    const todayKey = new Date().toISOString().slice(0, 10);
    return [...items].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const aUpcoming = a.date >= todayKey;
      const bUpcoming = b.date >= todayKey;
      if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
      const aKey = `${a.date}T${a.time || '99:99'}`;
      const bKey = `${b.date}T${b.time || '99:99'}`;
      // Kommende Termine chronologisch aufsteigend (nächster Termin zuerst), vergangene absteigend
      if (aUpcoming) {
        return aKey.localeCompare(bKey);
      }
      return bKey.localeCompare(aKey);
    });
  };

  const toPublicTrainingTickerEntry = (item: TrainingTickerEntry): TrainingTickerEntry => ({
    id: item.id,
    title: item.title,
    date: item.date,
    time: item.time,
    location: item.location,
    instructor: item.instructor,
    participants: item.participants,
    department: item.department,
    notes: item.notes,
    pinned: item.pinned,
    isActive: item.isActive,
    authorName: item.authorName,
    authorRank: item.authorRank,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  });

  const loadTrainingTickerState = async (): Promise<TrainingTickerState> => {
    const store = await ensureStore();
    const raw = await store.getMeta(TRAINING_TICKER_META_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<TrainingTickerState>;
        if (Array.isArray(parsed.items)) {
          const validItems: TrainingTickerEntry[] = parsed.items
            .filter(
              (item): item is TrainingTickerEntry =>
                Boolean(item) &&
                typeof item.id === 'string' &&
                typeof item.title === 'string' &&
                item.title.trim().length > 0 &&
                typeof item.date === 'string' &&
                isValidIsoCalendarDate(item.date.trim())
            )
            .map((item) => ({
              id: item.id,
              title: item.title.replace(/\s+/g, ' ').trim().slice(0, 120),
              date: item.date.trim(),
              time:
                typeof item.time === 'string'
                  ? item.time.replace(/\s+/g, ' ').trim().slice(0, 24)
                  : '',
              location:
                typeof item.location === 'string'
                  ? item.location.replace(/\s+/g, ' ').trim().slice(0, 80)
                  : '',
              instructor:
                typeof item.instructor === 'string'
                  ? item.instructor.replace(/\s+/g, ' ').trim().slice(0, 80)
                  : '',
              participants:
                typeof item.participants === 'string'
                  ? item.participants.replace(/\s+/g, ' ').trim().slice(0, 160)
                  : '',
              department: normalizeTrainingTickerDepartment(item.department),
              notes:
                typeof item.notes === 'string'
                  ? item.notes.replace(/\s+/g, ' ').trim().slice(0, 240)
                  : '',
              pinned: Boolean(item.pinned),
              isActive: item.isActive !== false,
              authorId: typeof item.authorId === 'string' ? item.authorId : '',
              authorName:
                typeof item.authorName === 'string' && item.authorName.trim()
                  ? item.authorName.trim().slice(0, 64)
                  : 'Ausbildungsleitung',
              authorRank:
                typeof item.authorRank === 'string' ? item.authorRank.trim().slice(0, 48) : '',
              createdAt:
                typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
              updatedAt:
                typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
            }));
          return {
            items: sortTrainingTickerItems(validItems),
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
          };
        }
      } catch {
        // fall through to empty state
      }
    }
    return { items: [], updatedAt: '' };
  };

  const saveTrainingTickerState = async (state: TrainingTickerState) => {
    const store = await ensureStore();
    state.items = sortTrainingTickerItems(state.items).slice(0, 80);
    state.updatedAt = new Date().toISOString();
    await store.setMeta(TRAINING_TICKER_META_KEY, JSON.stringify(state));
    broadcastEvent({ type: 'training_ticker:updated' });
  };

  // --- INHABER-RUNDNACHRICHT (60 SEKUNDEN LIVE AN ALLE MITARBEITER) ---

  let cachedOwnerBroadcast: OwnerBroadcastMessage | null | undefined = undefined;

  const loadActiveOwnerBroadcast = async (): Promise<OwnerBroadcastMessage | null> => {
    if (cachedOwnerBroadcast === undefined) {
      const store = await ensureStore();
      const raw = await store.getMeta(OWNER_BROADCAST_META_KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as Partial<OwnerBroadcastMessage>;
          if (
            parsed &&
            typeof parsed.id === 'string' &&
            typeof parsed.message === 'string' &&
            typeof parsed.expiresAt === 'string'
          ) {
            cachedOwnerBroadcast = {
              id: parsed.id,
              message: parsed.message,
              authorId: typeof parsed.authorId === 'string' ? parsed.authorId : '',
              authorName: typeof parsed.authorName === 'string' ? parsed.authorName : 'Inhaber',
              authorRank: typeof parsed.authorRank === 'string' ? parsed.authorRank : '',
              createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : new Date().toISOString(),
              expiresAt: parsed.expiresAt,
              durationMs:
                typeof parsed.durationMs === 'number' && parsed.durationMs > 0
                  ? parsed.durationMs
                  : OWNER_BROADCAST_DURATION_MS,
            };
          } else {
            cachedOwnerBroadcast = null;
          }
        } catch {
          cachedOwnerBroadcast = null;
        }
      } else {
        cachedOwnerBroadcast = null;
      }
    }

    if (!cachedOwnerBroadcast) return null;
    const expiresMs = Date.parse(cachedOwnerBroadcast.expiresAt);
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      cachedOwnerBroadcast = null;
      return null;
    }
    return cachedOwnerBroadcast;
  };

  app.get('/api/owner-broadcast', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      if (req.rpUser?.isTemporary) {
        res.json({ broadcast: null });
        return;
      }
      const broadcast = await loadActiveOwnerBroadcast();
      res.json({ broadcast });
    } catch (error) {
      console.error('Owner broadcast load error:', error);
      res.status(500).json({ error: 'Rundnachricht konnte nicht geladen werden.' });
    }
  });

  app.post(
    '/api/owner-broadcast',
    requireRpAuth,
    requireRpOwner,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const rawMessage = typeof body.message === 'string' ? body.message : '';
        const message = rawMessage.replace(/\r\n/g, '\n').trim().slice(0, 400);
        if (!message) {
          res.status(400).json({ error: 'Bitte eine Nachricht eingeben.' });
          return;
        }

        const nowMs = Date.now();
        const broadcast: OwnerBroadcastMessage = {
          id: crypto.randomUUID(),
          message,
          authorId: req.rpUser!.id,
          authorName: req.rpUser!.rpName,
          authorRank: req.rpUser!.rank || '',
          createdAt: new Date(nowMs).toISOString(),
          expiresAt: new Date(nowMs + OWNER_BROADCAST_DURATION_MS).toISOString(),
          durationMs: OWNER_BROADCAST_DURATION_MS,
        };

        cachedOwnerBroadcast = broadcast;
        const store = await ensureStore();
        await store.setMeta(OWNER_BROADCAST_META_KEY, JSON.stringify(broadcast));
        broadcastEvent({ type: 'owner:broadcast', broadcast });
        res.json({ broadcast });
      } catch (error) {
        console.error('Owner broadcast create error:', error);
        res.status(500).json({ error: 'Rundnachricht konnte nicht gesendet werden.' });
      }
    }
  );

  app.delete(
    '/api/owner-broadcast',
    requireRpAuth,
    requireRpOwner,
    async (_req: AuthedRequest, res: Response) => {
      try {
        cachedOwnerBroadcast = null;
        const store = await ensureStore();
        await store.setMeta(OWNER_BROADCAST_META_KEY, '');
        broadcastEvent({ type: 'owner:broadcast:cleared' });
        res.json({ ok: true });
      } catch (error) {
        console.error('Owner broadcast clear error:', error);
        res.status(500).json({ error: 'Rundnachricht konnte nicht beendet werden.' });
      }
    }
  );

  // ============================================================
  // Live-Ausbildungsräume (Raum 1–3) · Server-authoritative Presence & WebRTC Signaling
  // ============================================================
  interface TrainingPeerEntry {
    ws: WebSocket;
    peerId: string;
    userId: string;
    rpName: string;
    rank: string;
    role: string;
    sgMemberships: string[];
    isTemporary: boolean;
    org: UserOrg;
    roomId: TrainingRoomId | null;
    isPresenting: boolean;
    screenActive: boolean;
    micActive: boolean;
    handRaised: boolean;
    joinedAt: string;
  }

  interface TrainingRoomRuntimeState {
    roomId: TrainingRoomId;
    topic: string;
    presenterPeerId: string | null;
    startedAt: string | null;
    streamMode: 'relay' | 'webrtc';
    latestFrameDataUrl: string | null;
    latestFrameSeq: number;
    latestFrameAt: number;
    peers: Map<string, TrainingPeerEntry>;
    messages: TrainingRoomChatMessage[];
  }

  const trainingRoomsState = new Map<TrainingRoomId, TrainingRoomRuntimeState>(
    TRAINING_ROOMS.map((meta) => [
      meta.id,
      {
        roomId: meta.id,
        topic: '',
        presenterPeerId: null,
        startedAt: null,
        streamMode: 'relay',
        latestFrameDataUrl: null,
        latestFrameSeq: 0,
        latestFrameAt: 0,
        peers: new Map(),
        messages: [],
      },
    ])
  );

  const authedTrainingSockets = new Map<WebSocket, TrainingPeerEntry>();

  const toParticipantDto = (p: TrainingPeerEntry): TrainingRoomParticipant => ({
    peerId: p.peerId,
    userId: p.userId,
    rpName: p.rpName,
    rank: p.rank,
    role: p.role,
    org: p.org,
    isPresenting: p.isPresenting,
    screenActive: p.screenActive,
    micActive: p.micActive,
    handRaised: p.handRaised,
    joinedAt: p.joinedAt,
  });

  const getTrainingRoomsSummary = (): TrainingRoomSummary[] =>
    TRAINING_ROOMS.map((meta) => {
      const room = trainingRoomsState.get(meta.id)!;
      const presenter = room.presenterPeerId ? room.peers.get(room.presenterPeerId) : undefined;
      return {
        roomId: meta.id,
        participantCount: room.peers.size,
        isLive: Boolean(presenter && presenter.isPresenting),
        presenterName: presenter?.rpName ?? null,
        presenterRank: presenter?.rank ?? null,
        topic: room.topic,
        screenActive: Boolean(presenter?.screenActive),
        micActive: Boolean(presenter?.micActive),
        startedAt: presenter ? room.startedAt : null,
      };
    });

  const getTrainingRoomSnapshot = (roomId: TrainingRoomId): TrainingRoomSnapshot => {
    const room = trainingRoomsState.get(roomId)!;
    return {
      roomId,
      topic: room.topic,
      presenterPeerId: room.presenterPeerId,
      startedAt: room.startedAt,
      participants: Array.from(room.peers.values()).map(toParticipantDto),
      messages: room.messages,
    };
  };

  const sendToTrainingPeer = (peer: TrainingPeerEntry | undefined, payload: Record<string, unknown>) => {
    if (!peer || peer.ws.readyState !== WebSocket.OPEN) return;
    try {
      peer.ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket
    }
  };

  const broadcastToTrainingRoom = (
    roomId: TrainingRoomId,
    payload: Record<string, unknown>,
    excludePeerId?: string
  ) => {
    const room = trainingRoomsState.get(roomId);
    if (!room) return;
    const serialized = JSON.stringify(payload);
    for (const peer of room.peers.values()) {
      if (excludePeerId && peer.peerId === excludePeerId) continue;
      if (peer.ws.readyState === WebSocket.OPEN) {
        try {
          peer.ws.send(serialized);
        } catch {
          // ignore closed socket
        }
      }
    }
  };

  const broadcastTrainingRoomsSummary = () => {
    const rooms = getTrainingRoomsSummary();
    broadcastEvent({ type: 'training:rooms:updated', rooms });
    const serialized = JSON.stringify({ type: 'training:rooms:updated', rooms });
    for (const peer of authedTrainingSockets.values()) {
      if (peer.ws.readyState === WebSocket.OPEN) {
        try {
          peer.ws.send(serialized);
        } catch {
          // ignore
        }
      }
    }
  };

  const leaveCurrentTrainingRoom = (peer: TrainingPeerEntry) => {
    if (!peer.roomId) return;
    const prevRoomId = peer.roomId;
    const room = trainingRoomsState.get(prevRoomId);
    peer.roomId = null;
    const wasPresenting = peer.isPresenting;
    peer.isPresenting = false;
    peer.screenActive = false;
    peer.micActive = false;
    peer.handRaised = false;
    if (!room) return;

    room.peers.delete(peer.peerId);
    if (room.presenterPeerId === peer.peerId || wasPresenting) {
      room.presenterPeerId = null;
      room.startedAt = null;
      room.latestFrameDataUrl = null;
      room.latestFrameSeq = 0;
      room.latestFrameAt = 0;
      broadcastToTrainingRoom(prevRoomId, {
        type: 'training:present_stopped',
        roomId: prevRoomId,
        reason: 'presenter_left',
      });
    }
    broadcastToTrainingRoom(prevRoomId, {
      type: 'training:peer_left',
      roomId: prevRoomId,
      peerId: peer.peerId,
    });
    broadcastToTrainingRoom(prevRoomId, {
      type: 'training:room_state',
      snapshot: getTrainingRoomSnapshot(prevRoomId),
    });
    broadcastTrainingRoomsSummary();
  };

  app.get('/api/training-rooms', requireRpAuth, (_req: AuthedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ rooms: getTrainingRoomsSummary() });
  });

  app.get(
    '/api/sg1-ticker',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (_req: AuthedRequest, res: Response) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const ticker = await loadSg1TickerState();
        res.json({ ticker });
      } catch (error) {
        console.error('SG1 ticker load error:', error);
        res.status(500).json({ error: 'SG 1 Update-Ticker konnte nicht geladen werden.' });
      }
    }
  );

  app.post(
    '/api/sg1-ticker',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const title =
          typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
        const message =
          typeof body.message === 'string'
            ? body.message.replace(/\s+/g, ' ').trim().slice(0, 400)
            : '';
        if (message.length < 2) {
          res.status(400).json({ error: 'Bitte gib eine Update-Meldung mit mindestens 2 Zeichen ein.' });
          return;
        }
        const category = normalizeSg1TickerCategory(body.category);
        const pinned = Boolean(body.pinned);
        const isActive = body.isActive !== false;
        const nowIso = new Date().toISOString();

        const entry: Sg1TickerEntry = {
          id: `sg1_t_${crypto.randomBytes(6).toString('hex')}`,
          title,
          message,
          category,
          pinned,
          isActive,
          authorId: req.rpUser!.id,
          authorName: req.rpUser!.rpName,
          authorRank: req.rpUser!.rank || '',
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const ticker = await loadSg1TickerState();
        ticker.items.unshift(entry);
        await saveSg1TickerState(ticker);
        res.status(201).json({ entry, ticker });
      } catch (error) {
        console.error('SG1 ticker create error:', error);
        res.status(500).json({ error: 'SG 1 Update konnte nicht erstellt werden.' });
      }
    }
  );

  app.patch(
    '/api/sg1-ticker/:id',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const entryId = String(req.params.id || '').trim();
        const body = (req.body || {}) as Record<string, unknown>;
        const ticker = await loadSg1TickerState();
        const entry = ticker.items.find((it) => it.id === entryId);
        if (!entry) {
          res.status(404).json({ error: 'Update-Eintrag nicht gefunden.' });
          return;
        }
        if (typeof body.title === 'string') {
          entry.title = body.title.replace(/\s+/g, ' ').trim().slice(0, 100);
        }
        if (typeof body.message === 'string') {
          const nextMsg = body.message.replace(/\s+/g, ' ').trim().slice(0, 400);
          if (nextMsg.length < 2) {
            res.status(400).json({ error: 'Update-Meldung muss mindestens 2 Zeichen lang sein.' });
            return;
          }
          entry.message = nextMsg;
        }
        if (body.category !== undefined) {
          entry.category = normalizeSg1TickerCategory(body.category);
        }
        if (typeof body.pinned === 'boolean') {
          entry.pinned = body.pinned;
        }
        if (typeof body.isActive === 'boolean') {
          entry.isActive = body.isActive;
        }
        entry.updatedAt = new Date().toISOString();
        await saveSg1TickerState(ticker);
        res.json({ entry, ticker });
      } catch (error) {
        console.error('SG1 ticker update error:', error);
        res.status(500).json({ error: 'SG 1 Update konnte nicht aktualisiert werden.' });
      }
    }
  );

  app.delete(
    '/api/sg1-ticker/:id',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const entryId = String(req.params.id || '').trim();
        const ticker = await loadSg1TickerState();
        const idx = ticker.items.findIndex((it) => it.id === entryId);
        if (idx === -1) {
          res.status(404).json({ error: 'Update-Eintrag nicht gefunden.' });
          return;
        }
        ticker.items.splice(idx, 1);
        await saveSg1TickerState(ticker);
        res.json({ ok: true, ticker });
      } catch (error) {
        console.error('SG1 ticker delete error:', error);
        res.status(500).json({ error: 'SG 1 Update konnte nicht gelöscht werden.' });
      }
    }
  );

  // --- Anmeldeseite Ausbildungs-Terminticker API ---

  // Öffentlicher Lese-Endpunkt für die Anmeldeseite (gibt ausschließlich aktive Termine ohne interne IDs zurück)
  app.get('/api/training-ticker', async (_req: Request, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const state = await loadTrainingTickerState();
      const publicItems = state.items
        .filter((it) => it.isActive)
        .map(toPublicTrainingTickerEntry);
      res.json({
        ticker: {
          items: publicItems,
          updatedAt: state.updatedAt,
        },
      });
    } catch (error) {
      console.error('Training ticker public load error:', error);
      res.status(500).json({ error: 'Ausbildungs-Terminticker konnte nicht geladen werden.' });
    }
  });

  // Verwaltungs-Endpunkt (Inhaber, Superadmin, Admin & Mitarbeiter SG 1–3)
  app.get(
    '/api/training-ticker/manage',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (_req: AuthedRequest, res: Response) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const ticker = await loadTrainingTickerState();
        res.json({ ticker });
      } catch (error) {
        console.error('Training ticker manage load error:', error);
        res.status(500).json({ error: 'Ausbildungs-Terminticker konnte nicht geladen werden.' });
      }
    }
  );

  app.post(
    '/api/training-ticker',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const title =
          typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
        const date = typeof body.date === 'string' ? body.date.trim() : '';
        const time =
          typeof body.time === 'string' ? body.time.replace(/\s+/g, ' ').trim().slice(0, 24) : '';
        const location =
          typeof body.location === 'string'
            ? body.location.replace(/\s+/g, ' ').trim().slice(0, 80)
            : '';
        const instructor =
          typeof body.instructor === 'string'
            ? body.instructor.replace(/\s+/g, ' ').trim().slice(0, 80)
            : '';
        const participants =
          typeof body.participants === 'string'
            ? body.participants.replace(/\s+/g, ' ').trim().slice(0, 160)
            : '';
        const notes =
          typeof body.notes === 'string' ? body.notes.replace(/\s+/g, ' ').trim().slice(0, 240) : '';
        const department = normalizeTrainingTickerDepartment(body.department);
        const pinned = Boolean(body.pinned);
        const isActive = body.isActive !== false;

        if (title.length < 2) {
          res.status(400).json({ error: 'Bitte gib einen Namen der Ausbildung mit mindestens 2 Zeichen ein.' });
          return;
        }
        if (!isValidIsoCalendarDate(date)) {
          res.status(400).json({ error: 'Bitte wähle ein gültiges Datum (JJJJ-MM-TT) aus.' });
          return;
        }

        const nowIso = new Date().toISOString();
        const entry: TrainingTickerEntry = {
          id: `tt_${crypto.randomBytes(6).toString('hex')}`,
          title,
          date,
          time,
          location,
          instructor,
          participants,
          department,
          notes,
          pinned,
          isActive,
          authorId: req.rpUser!.id,
          authorName: req.rpUser!.rpName,
          authorRank: req.rpUser!.rank || '',
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const ticker = await loadTrainingTickerState();
        ticker.items.unshift(entry);
        await saveTrainingTickerState(ticker);
        res.status(201).json({ entry, ticker });
      } catch (error) {
        console.error('Training ticker create error:', error);
        res.status(500).json({ error: 'Ausbildungstermin konnte nicht erstellt werden.' });
      }
    }
  );

  app.patch(
    '/api/training-ticker/:id',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (req: AuthedRequest, res: Response) => {
      try {
        const entryId = String(req.params.id || '').trim();
        const body = (req.body || {}) as Record<string, unknown>;
        const ticker = await loadTrainingTickerState();
        const entry = ticker.items.find((it) => it.id === entryId);
        if (!entry) {
          res.status(404).json({ error: 'Ausbildungstermin nicht gefunden.' });
          return;
        }
        if (typeof body.title === 'string') {
          const nextTitle = body.title.replace(/\s+/g, ' ').trim().slice(0, 120);
          if (nextTitle.length < 2) {
            res.status(400).json({ error: 'Ausbildungstitel muss mindestens 2 Zeichen lang sein.' });
            return;
          }
          entry.title = nextTitle;
        }
        if (typeof body.date === 'string') {
          const nextDate = body.date.trim();
          if (!isValidIsoCalendarDate(nextDate)) {
            res.status(400).json({ error: 'Bitte gib ein gültiges Datum (JJJJ-MM-TT) an.' });
            return;
          }
          entry.date = nextDate;
        }
        if (typeof body.time === 'string') {
          entry.time = body.time.replace(/\s+/g, ' ').trim().slice(0, 24);
        }
        if (typeof body.location === 'string') {
          entry.location = body.location.replace(/\s+/g, ' ').trim().slice(0, 80);
        }
        if (typeof body.instructor === 'string') {
          entry.instructor = body.instructor.replace(/\s+/g, ' ').trim().slice(0, 80);
        }
        if (typeof body.participants === 'string') {
          entry.participants = body.participants.replace(/\s+/g, ' ').trim().slice(0, 160);
        }
        if (typeof body.notes === 'string') {
          entry.notes = body.notes.replace(/\s+/g, ' ').trim().slice(0, 240);
        }
        if (body.department !== undefined) {
          entry.department = normalizeTrainingTickerDepartment(body.department);
        }
        if (typeof body.pinned === 'boolean') {
          entry.pinned = body.pinned;
        }
        if (typeof body.isActive === 'boolean') {
          entry.isActive = body.isActive;
        }
        entry.updatedAt = new Date().toISOString();
        await saveTrainingTickerState(ticker);
        res.json({ entry, ticker });
      } catch (error) {
        console.error('Training ticker update error:', error);
        res.status(500).json({ error: 'Ausbildungstermin konnte nicht aktualisiert werden.' });
      }
    }
  );

  app.delete(
    '/api/training-ticker/:id',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (req: AuthedRequest, res: Response) => {
      try {
        const entryId = String(req.params.id || '').trim();
        const ticker = await loadTrainingTickerState();
        const idx = ticker.items.findIndex((it) => it.id === entryId);
        if (idx === -1) {
          res.status(404).json({ error: 'Ausbildungstermin nicht gefunden.' });
          return;
        }
        ticker.items.splice(idx, 1);
        await saveTrainingTickerState(ticker);
        res.json({ ok: true, ticker });
      } catch (error) {
        console.error('Training ticker delete error:', error);
        res.status(500).json({ error: 'Ausbildungstermin konnte nicht gelöscht werden.' });
      }
    }
  );

  // ============================================================
  // SG 1 BF · Bearbeitbare Listen (Google Drive Link-Import + In-App-Editor)
  // ============================================================

  const SG1_LISTS_MAX_COUNT = 100;
  const SG1_LISTS_MAX_COLS = 40;
  const SG1_LISTS_MAX_ROWS = 1000;
  const SG1_LISTS_MAX_CELL_LEN = 1000;
  const SG1_DRIVE_MAX_BYTES = 2 * 1024 * 1024;

  const sanitizeSg1ListTable = (
    rawColumns: unknown,
    rawRows: unknown
  ): { columns: string[]; rows: string[][] } => {
    let columns = Array.isArray(rawColumns)
      ? rawColumns
          .slice(0, SG1_LISTS_MAX_COLS)
          .map((c, idx) => {
            const s = typeof c === 'string' ? c.replace(/\r?\n/g, ' ').trim().slice(0, 120) : '';
            return s || `Spalte ${idx + 1}`;
          })
      : [];

    const parsedRows: string[][] = Array.isArray(rawRows)
      ? rawRows.slice(0, SG1_LISTS_MAX_ROWS).map((row) =>
          Array.isArray(row)
            ? row
                .slice(0, SG1_LISTS_MAX_COLS)
                .map((cell) =>
                  typeof cell === 'string'
                    ? cell.slice(0, SG1_LISTS_MAX_CELL_LEN)
                    : cell === null || cell === undefined
                    ? ''
                    : String(cell).slice(0, SG1_LISTS_MAX_CELL_LEN)
                )
            : []
        )
      : [];

    const maxRowWidth = parsedRows.reduce((max, r) => Math.max(max, r.length), 0);
    const colCount = Math.min(
      SG1_LISTS_MAX_COLS,
      Math.max(1, columns.length, maxRowWidth)
    );
    while (columns.length < colCount) {
      columns.push(`Spalte ${columns.length + 1}`);
    }
    columns = columns.slice(0, colCount);

    const rows = parsedRows.map((r) => {
      const normalized = r.slice(0, colCount);
      while (normalized.length < colCount) normalized.push('');
      return normalized;
    });

    return { columns, rows };
  };

  interface ParsedGoogleDriveLink {
    normalizedUrl: string;
    sourceType: Sg1ListSourceType;
    fileId: string;
    gid?: string;
    exportUrls: string[];
  }

  const ALLOWED_DRIVE_INPUT_HOSTS = new Set([
    'docs.google.com',
    'drive.google.com',
    'sheets.google.com',
  ]);

  const isAllowedGoogleRedirectHost = (hostname: string): boolean => {
    const h = hostname.toLowerCase();
    return (
      h === 'docs.google.com' ||
      h === 'drive.google.com' ||
      h === 'sheets.google.com' ||
      h === 'drive.usercontent.google.com' ||
      h.endsWith('.googleusercontent.com')
    );
  };

  const parseGoogleDriveLink = (rawUrl: string): ParsedGoogleDriveLink | null => {
    const trimmed = rawUrl.trim().slice(0, 1000);
    if (!trimmed) return null;
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_DRIVE_INPUT_HOSTS.has(host)) return null;

    const pathname = parsed.pathname;
    const idPattern = /^[A-Za-z0-9_-]{10,120}$/;
    const gidRaw =
      parsed.searchParams.get('gid') ||
      (parsed.hash.match(/gid=(\d{1,20})/)?.[1] ?? '');
    const gid = /^\d{1,20}$/.test(gidRaw) ? gidRaw : undefined;

    // 1) Google Sheets: https://docs.google.com/spreadsheets/d/{ID}/...
    const sheetMatch = pathname.match(/\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{10,120})/);
    if (sheetMatch && idPattern.test(sheetMatch[1])) {
      const fileId = sheetMatch[1];
      const exportUrl = gid
        ? `https://docs.google.com/spreadsheets/d/${fileId}/export?format=csv&gid=${gid}`
        : `https://docs.google.com/spreadsheets/d/${fileId}/export?format=csv`;
      return {
        normalizedUrl: `https://docs.google.com/spreadsheets/d/${fileId}/edit${gid ? `#gid=${gid}` : ''}`,
        sourceType: 'sheets',
        fileId,
        gid,
        exportUrls: [exportUrl],
      };
    }

    // 2) Google Docs: https://docs.google.com/document/d/{ID}/...
    const docMatch = pathname.match(/\/document\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{10,120})/);
    if (docMatch && idPattern.test(docMatch[1])) {
      const fileId = docMatch[1];
      return {
        normalizedUrl: `https://docs.google.com/document/d/${fileId}/edit`,
        sourceType: 'docs',
        fileId,
        exportUrls: [`https://docs.google.com/document/d/${fileId}/export?format=txt`],
      };
    }

    // 3) Generic Google Drive link: /file/d/{ID}/... or ?id={ID}
    const fileMatch = pathname.match(/\/file\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]{10,120})/);
    const queryId = parsed.searchParams.get('id') || '';
    const fileId =
      (fileMatch && idPattern.test(fileMatch[1]) ? fileMatch[1] : '') ||
      (idPattern.test(queryId) ? queryId : '');
    if (fileId) {
      return {
        normalizedUrl: `https://drive.google.com/file/d/${fileId}/view`,
        sourceType: 'drive_file',
        fileId,
        exportUrls: [
          `https://docs.google.com/spreadsheets/d/${fileId}/export?format=csv`,
          `https://drive.google.com/uc?export=download&id=${fileId}`,
        ],
      };
    }

    return null;
  };

  const parseDelimitedTableText = (
    rawText: string,
    sourceType: Sg1ListSourceType
  ): { columns: string[]; rows: string[][] } | null => {
    const cleaned = rawText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const trimmed = cleaned.trim();
    if (!trimmed) return null;

    if (sourceType === 'docs') {
      const lines = trimmed
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      if (lines.length === 0) return null;
      const sample = lines[0];
      const delimiter = sample.includes('\t')
        ? '\t'
        : sample.includes(';')
        ? ';'
        : sample.includes('|')
        ? '|'
        : null;
      if (delimiter) {
        const splitLines = lines.map((l) => l.split(delimiter).map((c) => c.trim()));
        return sanitizeSg1ListTable(splitLines[0], splitLines.slice(1));
      }
      return sanitizeSg1ListTable(
        ['Eintrag', 'Status', 'Notiz'],
        lines.map((l) => [l.replace(/^[-*•]\s+/, ''), '', ''])
      );
    }

    // Detect delimiter on first non-empty line outside quotes
    const firstLine = trimmed.split('\n')[0] || '';
    let tabs = 0;
    let semis = 0;
    let commas = 0;
    let inQ = false;
    for (let i = 0; i < firstLine.length; i += 1) {
      const ch = firstLine[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ) {
        if (ch === '\t') tabs += 1;
        else if (ch === ';') semis += 1;
        else if (ch === ',') commas += 1;
      }
    }
    const delimiter =
      tabs > commas && tabs >= semis ? '\t' : semis > commas ? ';' : ',';

    // RFC-4180 CSV/TSV parser supporting quoted fields and newlines
    const matrix: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = '';
    let inQuotes = false;

    for (let i = 0; i < cleaned.length; i += 1) {
      const ch = cleaned[i];
      if (inQuotes) {
        if (ch === '"') {
          if (cleaned[i + 1] === '"') {
            currentCell += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          currentCell += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if (ch === '\n') {
        currentRow.push(currentCell.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
          matrix.push(currentRow);
        }
        currentRow = [];
        currentCell = '';
        if (matrix.length >= SG1_LISTS_MAX_ROWS + 1) break;
      } else {
        currentCell += ch;
      }
    }
    if (currentCell.length > 0 || currentRow.length > 0) {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        matrix.push(currentRow);
      }
    }

    if (matrix.length === 0) return null;
    if (matrix.length === 1) {
      return sanitizeSg1ListTable(matrix[0], [matrix[0].map(() => '')]);
    }
    return sanitizeSg1ListTable(matrix[0], matrix.slice(1));
  };

  const fetchGoogleDriveTableSafe = async (
    parsedLink: ParsedGoogleDriveLink
  ): Promise<{
    ok: boolean;
    columns?: string[];
    rows?: string[][];
    warning?: string;
  }> => {
    for (const startUrl of parsedLink.exportUrls) {
      let currentUrl = startUrl;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        let finalRes: globalThis.Response | null = null;
        for (let hops = 0; hops < 5; hops += 1) {
          const checked = new URL(currentUrl);
          if (checked.protocol !== 'https:' || !isAllowedGoogleRedirectHost(checked.hostname)) {
            finalRes = null;
            break;
          }
          const res = await fetch(checked.toString(), {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent': 'BF-Koeln-SG1-ListImporter/1.0',
              Accept: 'text/csv, text/plain, */*;q=0.5',
            },
          });
          if (res.status >= 300 && res.status < 400) {
            const loc = res.headers.get('location');
            if (!loc) {
              finalRes = null;
              break;
            }
            const nextUrl = new URL(loc, checked);
            if (nextUrl.protocol !== 'https:' || !isAllowedGoogleRedirectHost(nextUrl.hostname)) {
              finalRes = null;
              break;
            }
            currentUrl = nextUrl.toString();
            continue;
          }
          finalRes = res;
          break;
        }

        if (!finalRes || !finalRes.ok) {
          continue;
        }

        const contentType = (finalRes.headers.get('content-type') || '').toLowerCase();
        const arrayBuf = await finalRes.arrayBuffer();
        if (arrayBuf.byteLength > SG1_DRIVE_MAX_BYTES) {
          return {
            ok: false,
            warning:
              'Die Google-Drive-Datei ist größer als 2 MB. Bitte verkleinere die Tabelle oder füge die Zeilen per Zwischenablage ein.',
          };
        }
        const text = new TextDecoder('utf-8').decode(arrayBuf);
        const headSample = text.slice(0, 600).toLowerCase();
        if (
          contentType.includes('text/html') ||
          headSample.includes('<!doctype html') ||
          headSample.includes('<html') ||
          headSample.includes('accounts.google.com')
        ) {
          continue;
        }

        const parsedTable = parseDelimitedTableText(text, parsedLink.sourceType);
        if (parsedTable) {
          return {
            ok: true,
            columns: parsedTable.columns,
            rows: parsedTable.rows,
          };
        }
      } catch {
        // Try next export candidate or return helpful warning below
      } finally {
        clearTimeout(timeout);
      }
    }

    return {
      ok: false,
      warning:
        'Der Google-Drive-Link wurde gespeichert, konnte aber nicht automatisch ausgelesen werden (vermutlich nicht auf „Jeder, der über den Link verfügt – Betrachter“ freigegeben). Du kannst die Freigabe in Drive setzen und auf „Aus Drive neu laden“ klicken oder die Tabelle direkt aus Google Sheets kopieren (Strg+C) und hier einfügen.',
    };
  };

  let sg1ListsWriteQueue: Promise<void> = Promise.resolve();
  const withSg1ListsLock = async <T,>(fn: () => Promise<T>): Promise<T> => {
    const prev = sg1ListsWriteQueue;
    let release!: () => void;
    sg1ListsWriteQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const loadSg1ListsState = async (): Promise<Sg1ListsState> => {
    const store = await ensureStore();
    const raw = await store.getMeta(SG1_LISTS_META_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<Sg1ListsState>;
        if (parsed && Array.isArray(parsed.lists)) {
          return {
            lists: parsed.lists.filter(
              (item): item is Sg1ListRecord =>
                Boolean(item && typeof item.id === 'string' && typeof item.title === 'string')
            ),
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
          };
        }
      } catch {
        // ignore corrupted JSON
      }
    }
    return { lists: [], updatedAt: '' };
  };

  const saveSg1ListsState = async (state: Sg1ListsState) => {
    const store = await ensureStore();
    state.lists = state.lists
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, SG1_LISTS_MAX_COUNT);
    state.updatedAt = new Date().toISOString();
    await store.setMeta(SG1_LISTS_META_KEY, JSON.stringify(state));
    broadcastEvent({ type: 'sg1_lists:updated' });
  };

  app.get(
    '/api/sg1-lists',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (_req: AuthedRequest, res: Response) => {
      try {
        res.setHeader('Cache-Control', 'no-store');
        const state = await loadSg1ListsState();
        res.json(state);
      } catch (error) {
        console.error('SG1 lists load error:', error);
        res.status(500).json({ error: 'SG 1 Listen konnten nicht geladen werden.' });
      }
    }
  );

  app.post(
    '/api/sg1-lists',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const title =
          typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
        const description =
          typeof body.description === 'string'
            ? body.description.trim().slice(0, 400)
            : '';
        const category =
          typeof body.category === 'string' && body.category.trim()
            ? body.category.trim().slice(0, 60)
            : 'Lehrgangsliste';
        const rawDriveUrl = typeof body.driveUrl === 'string' ? body.driveUrl.trim() : '';
        const rawPastedText = typeof body.pastedText === 'string' ? body.pastedText : '';

        if (title.length < 2) {
          res.status(400).json({ error: 'Bitte gib einen Listennamen mit mindestens 2 Zeichen ein.' });
          return;
        }

        let normalizedDriveUrl = '';
        let driveSourceType: Sg1ListSourceType = 'manual';
        let columns: string[] = ['Name', 'Dienstgrad', 'Status', 'Bemerkung'];
        let rows: string[][] = [['', '', '', '']];
        let importStatus: 'imported' | 'warning' | 'manual' = 'manual';
        let importWarning: string | undefined;
        let lastSyncedFromDriveAt: string | undefined;

        if (rawDriveUrl) {
          const parsedLink = parseGoogleDriveLink(rawDriveUrl);
          if (!parsedLink) {
            res.status(400).json({
              error:
                'Bitte gib einen gültigen HTTPS-Link von Google Drive, Google Tabellen (Sheets) oder Google Docs ein.',
            });
            return;
          }
          normalizedDriveUrl = parsedLink.normalizedUrl;
          driveSourceType = parsedLink.sourceType;

          if (!rawPastedText.trim()) {
            const fetched = await fetchGoogleDriveTableSafe(parsedLink);
            if (fetched.ok && fetched.columns && fetched.rows) {
              columns = fetched.columns;
              rows = fetched.rows;
              importStatus = 'imported';
              lastSyncedFromDriveAt = new Date().toISOString();
            } else {
              importStatus = 'warning';
              importWarning = fetched.warning;
            }
          }
        }

        if (rawPastedText.trim()) {
          const parsedPaste = parseDelimitedTableText(rawPastedText, 'sheets');
          if (parsedPaste) {
            columns = parsedPaste.columns;
            rows = parsedPaste.rows;
            importStatus = 'imported';
          }
        } else if (Array.isArray(body.columns) || Array.isArray(body.rows)) {
          const sanitized = sanitizeSg1ListTable(body.columns, body.rows);
          columns = sanitized.columns;
          rows = sanitized.rows;
        }

        const nowIso = new Date().toISOString();
        const actor = req.rpUser!;
        const created = await withSg1ListsLock(async () => {
          const state = await loadSg1ListsState();
          if (state.lists.length >= SG1_LISTS_MAX_COUNT) {
            throw new Error('MAX_LISTS_REACHED');
          }
          const record: Sg1ListRecord = {
            id: `sg1_list_${crypto.randomBytes(6).toString('hex')}`,
            title,
            description,
            category,
            driveUrl: normalizedDriveUrl,
            driveSourceType,
            columns,
            rows,
            createdById: actor.id,
            createdByName: actor.rpName,
            createdAt: nowIso,
            updatedById: actor.id,
            updatedByName: actor.rpName,
            updatedAt: nowIso,
            lastSyncedFromDriveAt,
          };
          state.lists.unshift(record);
          await saveSg1ListsState(state);
          return { record, state };
        });

        res.status(201).json({
          list: created.record,
          lists: created.state.lists,
          updatedAt: created.state.updatedAt,
          importStatus,
          importWarning,
        });
      } catch (error) {
        if (error instanceof Error && error.message === 'MAX_LISTS_REACHED') {
          res.status(400).json({ error: `Maximale Listenanzahl erreicht (${SG1_LISTS_MAX_COUNT}).` });
          return;
        }
        console.error('SG1 list create error:', error);
        res.status(500).json({ error: 'SG 1 Liste konnte nicht angelegt werden.' });
      }
    }
  );

  app.put(
    '/api/sg1-lists/:id',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const listId = String(req.params.id || '').trim();
        const body = (req.body || {}) as Record<string, unknown>;
        const actor = req.rpUser!;

        const result = await withSg1ListsLock(async () => {
          const state = await loadSg1ListsState();
          const idx = state.lists.findIndex((item) => item.id === listId);
          if (idx === -1) return null;

          const existing = state.lists[idx];
          const nextTitle =
            typeof body.title === 'string' && body.title.trim().length >= 2
              ? body.title.replace(/\s+/g, ' ').trim().slice(0, 120)
              : existing.title;
          const nextDescription =
            typeof body.description === 'string'
              ? body.description.trim().slice(0, 400)
              : existing.description;
          const nextCategory =
            typeof body.category === 'string' && body.category.trim()
              ? body.category.trim().slice(0, 60)
              : existing.category;

          let nextDriveUrl = existing.driveUrl;
          let nextDriveSourceType = existing.driveSourceType;
          if (typeof body.driveUrl === 'string') {
            const rawDrive = body.driveUrl.trim();
            if (!rawDrive) {
              nextDriveUrl = '';
              nextDriveSourceType = 'manual';
            } else {
              const parsedLink = parseGoogleDriveLink(rawDrive);
              if (!parsedLink) {
                throw new Error('INVALID_DRIVE_URL');
              }
              nextDriveUrl = parsedLink.normalizedUrl;
              nextDriveSourceType = parsedLink.sourceType;
            }
          }

          const sanitizedTable =
            body.columns !== undefined || body.rows !== undefined
              ? sanitizeSg1ListTable(
                  body.columns ?? existing.columns,
                  body.rows ?? existing.rows
                )
              : { columns: existing.columns, rows: existing.rows };

          const updated: Sg1ListRecord = {
            ...existing,
            title: nextTitle,
            description: nextDescription,
            category: nextCategory,
            driveUrl: nextDriveUrl,
            driveSourceType: nextDriveSourceType,
            columns: sanitizedTable.columns,
            rows: sanitizedTable.rows,
            updatedById: actor.id,
            updatedByName: actor.rpName,
            updatedAt: new Date().toISOString(),
          };
          state.lists[idx] = updated;
          await saveSg1ListsState(state);
          return { updated, state };
        });

        if (!result) {
          res.status(404).json({ error: 'Liste nicht gefunden.' });
          return;
        }
        res.json({
          list: result.updated,
          lists: result.state.lists,
          updatedAt: result.state.updatedAt,
        });
      } catch (error) {
        if (error instanceof Error && error.message === 'INVALID_DRIVE_URL') {
          res.status(400).json({
            error:
              'Ungültiger Google-Drive-Link. Bitte verwende einen HTTPS-Link von Google Drive, Google Tabellen oder Google Docs.',
          });
          return;
        }
        console.error('SG1 list update error:', error);
        res.status(500).json({ error: 'Liste konnte nicht gespeichert werden.' });
      }
    }
  );

  app.post(
    '/api/sg1-lists/:id/sync-drive',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const listId = String(req.params.id || '').trim();
        const body = (req.body || {}) as Record<string, unknown>;
        const actor = req.rpUser!;

        const stateBefore = await loadSg1ListsState();
        const existing = stateBefore.lists.find((item) => item.id === listId);
        if (!existing) {
          res.status(404).json({ error: 'Liste nicht gefunden.' });
          return;
        }

        const rawDriveUrl =
          typeof body.driveUrl === 'string' && body.driveUrl.trim()
            ? body.driveUrl.trim()
            : existing.driveUrl;
        const parsedLink = parseGoogleDriveLink(rawDriveUrl);
        if (!parsedLink) {
          res.status(400).json({
            error:
              'Kein gültiger Google-Drive-, Google-Tabellen- oder Google-Docs-Link vorhanden.',
          });
          return;
        }

        const fetched = await fetchGoogleDriveTableSafe(parsedLink);
        if (!fetched.ok || !fetched.columns || !fetched.rows) {
          res.status(422).json({
            error:
              fetched.warning ||
              'Die Daten konnten nicht aus Google Drive geladen werden.',
          });
          return;
        }

        const nowIso = new Date().toISOString();
        const result = await withSg1ListsLock(async () => {
          const state = await loadSg1ListsState();
          const idx = state.lists.findIndex((item) => item.id === listId);
          if (idx === -1) return null;
          const updated: Sg1ListRecord = {
            ...state.lists[idx],
            driveUrl: parsedLink.normalizedUrl,
            driveSourceType: parsedLink.sourceType,
            columns: fetched.columns!,
            rows: fetched.rows!,
            updatedById: actor.id,
            updatedByName: actor.rpName,
            updatedAt: nowIso,
            lastSyncedFromDriveAt: nowIso,
          };
          state.lists[idx] = updated;
          await saveSg1ListsState(state);
          return { updated, state };
        });

        if (!result) {
          res.status(404).json({ error: 'Liste nicht gefunden.' });
          return;
        }
        res.json({
          list: result.updated,
          lists: result.state.lists,
          updatedAt: result.state.updatedAt,
        });
      } catch (error) {
        console.error('SG1 list drive sync error:', error);
        res.status(500).json({ error: 'Synchronisation mit Google Drive fehlgeschlagen.' });
      }
    }
  );

  app.delete(
    '/api/sg1-lists/:id',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const listId = String(req.params.id || '').trim();
        const result = await withSg1ListsLock(async () => {
          const state = await loadSg1ListsState();
          const idx = state.lists.findIndex((item) => item.id === listId);
          if (idx === -1) return null;
          state.lists.splice(idx, 1);
          await saveSg1ListsState(state);
          return state;
        });
        if (!result) {
          res.status(404).json({ error: 'Liste nicht gefunden.' });
          return;
        }
        res.json({ ok: true, lists: result.lists, updatedAt: result.updatedAt });
      } catch (error) {
        console.error('SG1 list delete error:', error);
        res.status(500).json({ error: 'Liste konnte nicht gelöscht werden.' });
      }
    }
  );

  // ============================================================
  // Gemeinsame ToDo-Liste für Sachgebiet 1, 2 & 3
  // ============================================================

  type TodoDepartment = 'sg1' | 'sg2' | 'sg3';
  interface SgTodoItem {
    id: string;
    department: TodoDepartment;
    title: string;
    priority: 'normal' | 'high';
    done: boolean;
    createdById: string;
    createdByName: string;
    createdAt: string;
    completedByName?: string;
    completedAt?: string;
  }

  const parseTodoDepartment = (raw: unknown): TodoDepartment | null =>
    raw === 'sg1' || raw === 'sg2' || raw === 'sg3' ? raw : null;

  const canManageTodoDepartment = (user: AuthedRpUser, dept: TodoDepartment): boolean => {
    if (isAdminOrHigher(user.role)) return true;
    return user.role === dept || Boolean(user.sgMemberships?.includes(dept));
  };

  let sgTodosWriteQueue: Promise<void> = Promise.resolve();
  const withSgTodosLock = async <T,>(fn: () => Promise<T>): Promise<T> => {
    const prev = sgTodosWriteQueue;
    let release!: () => void;
    sgTodosWriteQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const loadSgTodos = async (): Promise<SgTodoItem[]> => {
    const store = await ensureStore();
    const raw = await store.getMeta(SG_TODOS_META_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((it): it is SgTodoItem => {
          if (!it || typeof it !== 'object') return false;
          const obj = it as Record<string, unknown>;
          return (
            typeof obj.id === 'string' &&
            parseTodoDepartment(obj.department) !== null &&
            typeof obj.title === 'string' &&
            obj.title.trim().length > 0
          );
        })
        .slice(0, 300);
    } catch {
      return [];
    }
  };

  const saveSgTodos = async (items: SgTodoItem[]) => {
    const store = await ensureStore();
    await store.setMeta(SG_TODOS_META_KEY, JSON.stringify(items.slice(0, 300)));
    broadcastEvent({ type: 'sg_todos:updated' });
  };

  app.get('/api/sg-todos', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const items = await loadSgTodos();
      res.json({ items });
    } catch (error) {
      console.error('SG todos load error:', error);
      res.status(500).json({ error: 'ToDo-Liste konnte nicht geladen werden.' });
    }
  });

  app.post('/api/sg-todos', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const department = parseTodoDepartment(body.department);
      if (!department) {
        res.status(400).json({ error: 'Ungültiges Sachgebiet (erlaubt: sg1, sg2, sg3).' });
        return;
      }
      if (!canManageTodoDepartment(req.rpUser!, department)) {
        res.status(403).json({
          error: `Nur Mitarbeiter von ${department.toUpperCase()} sowie Administratoren/Leitung können hier Aufgaben anlegen.`,
        });
        return;
      }
      const title =
        typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim().slice(0, 180) : '';
      if (title.length < 2) {
        res.status(400).json({ error: 'Bitte einen kurzen Aufgabentitel eingeben.' });
        return;
      }
      const priority = body.priority === 'high' ? 'high' : 'normal';
      const entry: SgTodoItem = {
        id: `todo_${crypto.randomBytes(6).toString('hex')}`,
        department,
        title,
        priority,
        done: false,
        createdById: req.rpUser!.id,
        createdByName: req.rpUser!.rpName,
        createdAt: new Date().toISOString(),
      };
      const items = await withSgTodosLock(async () => {
        const current = await loadSgTodos();
        current.unshift(entry);
        await saveSgTodos(current);
        return current;
      });
      res.status(201).json({ item: entry, items });
    } catch (error) {
      console.error('SG todos create error:', error);
      res.status(500).json({ error: 'Aufgabe konnte nicht angelegt werden.' });
    }
  });

  app.patch('/api/sg-todos/:id', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const todoId = String(req.params.id || '').trim();
      const body = (req.body || {}) as Record<string, unknown>;
      let notFound = false;
      let forbiddenDept: TodoDepartment | null = null;
      const items = await withSgTodosLock(async () => {
        const current = await loadSgTodos();
        const item = current.find((it) => it.id === todoId);
        if (!item) {
          notFound = true;
          return current;
        }
        if (!canManageTodoDepartment(req.rpUser!, item.department)) {
          forbiddenDept = item.department;
          return current;
        }
        if (typeof body.done === 'boolean') {
          item.done = body.done;
          if (body.done) {
            item.completedByName = req.rpUser!.rpName;
            item.completedAt = new Date().toISOString();
          } else {
            delete item.completedByName;
            delete item.completedAt;
          }
        }
        if (typeof body.title === 'string') {
          const nextTitle = body.title.replace(/\s+/g, ' ').trim().slice(0, 180);
          if (nextTitle.length >= 2) item.title = nextTitle;
        }
        if (body.priority === 'normal' || body.priority === 'high') {
          item.priority = body.priority;
        }
        await saveSgTodos(current);
        return current;
      });
      if (notFound) {
        res.status(404).json({ error: 'Aufgabe nicht gefunden.' });
        return;
      }
      if (forbiddenDept) {
        res.status(403).json({
          error: `Nur Mitarbeiter von ${String(forbiddenDept).toUpperCase()} sowie Administratoren/Leitung können diese Aufgabe bearbeiten.`,
        });
        return;
      }
      res.json({ items });
    } catch (error) {
      console.error('SG todos update error:', error);
      res.status(500).json({ error: 'Aufgabe konnte nicht aktualisiert werden.' });
    }
  });

  app.delete('/api/sg-todos/:id', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const todoId = String(req.params.id || '').trim();
      let notFound = false;
      let forbiddenDept: TodoDepartment | null = null;
      const items = await withSgTodosLock(async () => {
        const current = await loadSgTodos();
        const idx = current.findIndex((it) => it.id === todoId);
        if (idx === -1) {
          notFound = true;
          return current;
        }
        const target = current[idx];
        if (!canManageTodoDepartment(req.rpUser!, target.department)) {
          forbiddenDept = target.department;
          return current;
        }
        current.splice(idx, 1);
        await saveSgTodos(current);
        return current;
      });
      if (notFound) {
        res.status(404).json({ error: 'Aufgabe nicht gefunden.' });
        return;
      }
      if (forbiddenDept) {
        res.status(403).json({
          error: `Nur Mitarbeiter von ${String(forbiddenDept).toUpperCase()} sowie Administratoren/Leitung können diese Aufgabe löschen.`,
        });
        return;
      }
      res.json({ ok: true, items });
    } catch (error) {
      console.error('SG todos delete error:', error);
      res.status(500).json({ error: 'Aufgabe konnte nicht gelöscht werden.' });
    }
  });

  // ============================================================
  // Community-Gewinnspiel (BF Köln & UKK Köln · 3 Monate Discord Nitro)
  // Voraussetzungen: 1 weiteren BF/UKK-Mitarbeiter einladen + witzigsten Clip 2026 hochladen
  // Lesen & Teilnehmen: Alle angemeldeten Mitarbeiter (keine Bewerber-Temp-Konten)
  // Verwalten & Auslosen: Inhaber, Superadmin & Admin (serverseitiges crypto.randomInt)
  // ============================================================

  const RAFFLE_META_KEY = 'community_raffle_state_v4';
  const RAFFLE_PREV_META_KEY = 'community_raffle_state_v3';
  const RAFFLE_CLIPS_DIR = path.resolve(ROOT_DIR, 'server-uploads', 'raffle-clips');
  const MAX_RAFFLE_CLIP_BYTES = 20 * 1024 * 1024; // 20 MB

  interface ServerRafflePrize {
    id: string;
    rank: number;
    label: string;
    valueEur: number;
    description: string;
    imageUrl?: string;
    productUrl?: string;
    highlights?: string[];
  }

  interface ServerRaffleInvite {
    inviterUserId: string;
    inviterName: string;
    invitedUserId: string;
    invitedName: string;
    invitedOrg: UserOrg;
    claimedAt: string;
  }

  interface ServerRaffleEntry {
    userId: string;
    rpName: string;
    rank: string;
    org: UserOrg;
    answer: string;
    invitedColleagueName: string;
    invitedColleagueBadge: string;
    invitedColleagueProvided?: boolean;
    inviteVerifyStatus: 'pending' | 'approved' | 'rejected';
    inviteVerifiedAt?: string;
    clipKind: 'none' | 'upload' | 'link';
    clipTitle: string;
    clipUrl: string;
    clipFilename?: string;
    clipMime?: string;
    clipSizeBytes?: number;
    clipVerifyStatus: 'pending' | 'approved' | 'rejected';
    clipVerifiedAt?: string;
    likedByUserIds: string[];
    enteredAt: string;
  }

  interface ServerRaffleWinner {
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

  interface ServerRaffleState {
    id: string;
    title: string;
    subtitle: string;
    description: string;
    questionPrompt: string;
    budgetEur: number;
    status: 'open' | 'closed' | 'drawn';
    endsAtLabel: string;
    requireInvite: boolean;
    requireClip: boolean;
    prizes: ServerRafflePrize[];
    entries: ServerRaffleEntry[];
    invites: ServerRaffleInvite[];
    winners: ServerRaffleWinner[];
    drawnAt?: string;
    drawnBy?: string;
    updatedAt: string;
  }

  const isSafeExternalClipUrl = (rawUrl: string): boolean => {
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.length > 500) return false;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        !host ||
        host === 'localhost' ||
        host === '::1' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        /^127\./.test(host) ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
        /^0\./.test(host)
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  const detectVideoMagic = (
    buf: Buffer
  ): { ext: 'mp4' | 'webm'; mime: 'video/mp4' | 'video/webm' } | null => {
    if (buf.length < 16) return null;
    // WebM / Matroska EBML header: 1A 45 DF A3
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
      return { ext: 'webm', mime: 'video/webm' };
    }
    // ISO Base Media File Format (MP4 / MOV): 'ftyp' at byte offset 4..7
    if (
      buf[4] === 0x66 &&
      buf[5] === 0x74 &&
      buf[6] === 0x79 &&
      buf[7] === 0x70
    ) {
      return { ext: 'mp4', mime: 'video/mp4' };
    }
    return null;
  };

  const deleteRaffleClipFileSafe = (filename?: string) => {
    if (!filename || !/^clip_[a-f0-9]{24}\.(mp4|webm)$/.test(filename)) return;
    const resolved = path.resolve(RAFFLE_CLIPS_DIR, filename);
    if (!resolved.startsWith(RAFFLE_CLIPS_DIR + path.sep)) return;
    void fs.unlink(resolved).catch(() => undefined);
  };

  const isSafePrizeImageUrl = (rawUrl: string): boolean => {
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.length > 500) return false;
    if (trimmed.startsWith('/assets/') && !trimmed.includes('..')) return true;
    return isSafeExternalClipUrl(trimmed);
  };

  // Strikte Zugriffsprüfung: Nur der Inhaber (Werner Prinz, role === 'owner') darf eingereichte Clips aller Teilnehmer sehen
  const isRaffleClipOwner = (viewer: AuthedRequest['rpUser']): boolean =>
    Boolean(viewer && !viewer.isTemporary && isOwnerRole(viewer.role));

  const sanitizeRaffleForViewer = (
    state: ServerRaffleState,
    viewer: AuthedRequest['rpUser']
  ): ServerRaffleState & { viewerCanSeeClips: boolean } => {
    const canSeeAllClips = isRaffleClipOwner(viewer);
    if (canSeeAllClips) {
      return {
        ...state,
        viewerCanSeeClips: true,
        entries: state.entries.map((entry) => ({
          ...entry,
          invitedColleagueProvided: Boolean(
            entry.invitedColleagueName.trim() && entry.invitedColleagueBadge.trim()
          ),
        })),
      };
    }
    const viewerId = viewer?.id || '';
    return {
      ...state,
      viewerCanSeeClips: false,
      entries: state.entries.map((entry) => {
        const provided = Boolean(
          entry.invitedColleagueName.trim() && entry.invitedColleagueBadge.trim()
        );
        if (entry.userId === viewerId) {
          return { ...entry, invitedColleagueProvided: provided, likedByUserIds: [] };
        }
        return {
          userId: entry.userId,
          rpName: entry.rpName,
          rank: entry.rank,
          org: entry.org,
          answer: '',
          invitedColleagueName: '',
          invitedColleagueBadge: '',
          invitedColleagueProvided: provided,
          inviteVerifyStatus: entry.inviteVerifyStatus,
          clipKind: entry.clipKind,
          clipTitle: '',
          clipUrl: '',
          clipVerifyStatus: entry.clipVerifyStatus,
          likedByUserIds: [],
          enteredAt: entry.enteredAt,
        };
      }),
      winners: state.winners.map((w) =>
        w.userId === viewerId
          ? w
          : {
              ...w,
              answer: '',
              clipTitle: undefined,
            }
      ),
    };
  };

  const createDefaultRaffleState = (): ServerRaffleState => ({
    id: 'raffle_nitro_elw1_2026',
    title: 'Gewinnspiel 2026: 3 Monate Nitro & FiveM ELW1!',
    subtitle: 'BF Köln & UKK Köln · Neuen Kollegen werben (Name + Dienstnr.) & Clip-Link 2026',
    description:
      'Wir wollen neue Kollegen auf unser BF- & UKK-Portal holen! Werner Prinz verlost 2 starke Preise: 1. Platz: 3 Monate Discord Nitro · 2. Platz: das FiveM Einsatzleitfahrzeug Benefactor Tourer ELW1 LBX3 L2H2 (ELS) von Lenand®. So bist du im Lostopf: (1) Hol einen NEUEN Kollegen von BF Köln oder UKK Köln auf die Seite (keine bereits angemeldeten Nutzer) und gib seinen Namen sowie seine Dienstnummer an – Werner Prinz prüft später, ob er sich angemeldet hat. (2) Sende deinen witzigsten Clip aus 2026 als Link ein (z. B. Medal.tv, YouTube, Streamable). Alle Clips sind privat – nur Werner Prinz kann sie sehen!',
    questionPrompt: 'Kurzer Titel / Hinweis zu deinem Clip 2026:',
    budgetEur: 35,
    status: 'open',
    endsAtLabel: '31.12.2026 · 20:00 Uhr',
    requireInvite: true,
    requireClip: true,
    prizes: [
      {
        id: 'prize_1',
        rank: 1,
        label: '3 Monate Discord Nitro',
        valueEur: 25,
        description:
          'Hauptgewinn · 3 Monate Discord Nitro geschenkt von Werner Prinz (inkl. Boosts & HD-Streaming)',
        highlights: ['3 Monate Vollversion', 'Direktübergabe durch Werner Prinz'],
      },
      {
        id: 'prize_2',
        rank: 2,
        label: 'FiveM Fahrzeug: Benefactor Tourer ELW1 LBX3 L2H2 (ELS)',
        valueEur: 10,
        description:
          'Offizielles Lenand® FiveM Einsatzleitfahrzeug (ELW 1) – sofortige Übertragung über CFX Keymaster',
        imageUrl: '/assets/aistudio/Screenshot_2026-12-25_114736_d8afd72b.png',
        productUrl: 'https://tebex.lenand.com/products/7499595/',
        highlights: [
          'FiveM ToS-konform · CFX Asset Escrow (Keymaster)',
          'ELS-Sondersignal inkl. rotem Einsatzleit-Blitzer',
          'Ausfahrbare Markise / Unterstand (Extra 10) & 4 Sitzplätze',
          'Freigeschaltete .ytd-Datei für eigene BF-/UKK-Skins',
        ],
      },
    ],
    entries: [],
    invites: [],
    winners: [],
    updatedAt: new Date().toISOString(),
  });

  let raffleWriteQueue: Promise<void> = Promise.resolve();
  const withRaffleLock = async <T,>(fn: () => Promise<T>): Promise<T> => {
    const prev = raffleWriteQueue;
    let release!: () => void;
    raffleWriteQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const loadRaffleState = async (): Promise<ServerRaffleState> => {
    const store = await ensureStore();
    const raw = await store.getMeta(RAFFLE_META_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<ServerRaffleState> | null;
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.prizes)) {
          const defaults = createDefaultRaffleState();
          const status =
            parsed.status === 'open' || parsed.status === 'closed' || parsed.status === 'drawn'
              ? parsed.status
              : 'open';
          const prizes: ServerRafflePrize[] = parsed.prizes
            .filter((p): p is ServerRafflePrize => Boolean(p && typeof p.label === 'string'))
            .slice(0, 10)
            .map((p, i) => ({
              id:
                typeof p.id === 'string' && p.id.trim()
                  ? p.id.trim().slice(0, 40)
                  : `prize_${i + 1}`,
              rank: i + 1,
              label: p.label.trim().slice(0, 100),
              valueEur:
                typeof p.valueEur === 'number' && Number.isFinite(p.valueEur) && p.valueEur >= 0
                  ? Math.min(10000, Math.round(p.valueEur * 100) / 100)
                  : 0,
              description:
                typeof p.description === 'string' ? p.description.trim().slice(0, 220) : '',
              ...(typeof p.imageUrl === 'string' && isSafePrizeImageUrl(p.imageUrl)
                ? { imageUrl: p.imageUrl.trim() }
                : {}),
              ...(typeof p.productUrl === 'string' && isSafeExternalClipUrl(p.productUrl)
                ? { productUrl: p.productUrl.trim() }
                : {}),
              ...(Array.isArray(p.highlights)
                ? {
                    highlights: p.highlights
                      .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
                      .slice(0, 6)
                      .map((h) => h.trim().slice(0, 120)),
                  }
                : {}),
            }));
          const entries: ServerRaffleEntry[] = Array.isArray(parsed.entries)
            ? parsed.entries
                .filter(
                  (e): e is ServerRaffleEntry =>
                    Boolean(e && typeof e.userId === 'string' && typeof e.rpName === 'string')
                )
                .map((e) => {
                  const clipKind =
                    e.clipKind === 'upload' || e.clipKind === 'link' ? e.clipKind : 'none';
                  const verifyStatus =
                    e.inviteVerifyStatus === 'approved' || e.inviteVerifyStatus === 'rejected'
                      ? e.inviteVerifyStatus
                      : 'pending';
                  const clipVerifyStatus =
                    e.clipVerifyStatus === 'approved' || e.clipVerifyStatus === 'rejected'
                      ? e.clipVerifyStatus
                      : 'pending';
                  return {
                    userId: e.userId,
                    rpName: e.rpName.slice(0, 80),
                    rank: typeof e.rank === 'string' ? e.rank.slice(0, 80) : '',
                    org: normalizeUserOrg(e.org),
                    answer: typeof e.answer === 'string' ? e.answer.slice(0, 240) : '',
                    invitedColleagueName:
                      typeof e.invitedColleagueName === 'string'
                        ? e.invitedColleagueName.trim().slice(0, 80)
                        : '',
                    invitedColleagueBadge:
                      typeof e.invitedColleagueBadge === 'string'
                        ? e.invitedColleagueBadge.trim().slice(0, 40)
                        : '',
                    inviteVerifyStatus: verifyStatus,
                    ...(typeof e.inviteVerifiedAt === 'string' && e.inviteVerifiedAt
                      ? { inviteVerifiedAt: e.inviteVerifiedAt }
                      : {}),
                    clipKind,
                    clipTitle: typeof e.clipTitle === 'string' ? e.clipTitle.slice(0, 120) : '',
                    clipUrl: typeof e.clipUrl === 'string' ? e.clipUrl.slice(0, 500) : '',
                    ...(typeof e.clipFilename === 'string' && e.clipFilename
                      ? { clipFilename: e.clipFilename }
                      : {}),
                    ...(typeof e.clipMime === 'string' && e.clipMime ? { clipMime: e.clipMime } : {}),
                    ...(typeof e.clipSizeBytes === 'number' && Number.isFinite(e.clipSizeBytes)
                      ? { clipSizeBytes: e.clipSizeBytes }
                      : {}),
                    clipVerifyStatus,
                    ...(typeof e.clipVerifiedAt === 'string' && e.clipVerifiedAt
                      ? { clipVerifiedAt: e.clipVerifiedAt }
                      : {}),
                    likedByUserIds: Array.isArray(e.likedByUserIds)
                      ? e.likedByUserIds.filter((id): id is string => typeof id === 'string')
                      : [],
                    enteredAt:
                      typeof e.enteredAt === 'string' ? e.enteredAt : new Date().toISOString(),
                  };
                })
            : [];
          const invites: ServerRaffleInvite[] = Array.isArray(parsed.invites)
            ? parsed.invites
                .filter(
                  (inv): inv is ServerRaffleInvite =>
                    Boolean(
                      inv &&
                        typeof inv.inviterUserId === 'string' &&
                        typeof inv.invitedUserId === 'string'
                    )
                )
                .map((inv) => ({
                  inviterUserId: inv.inviterUserId,
                  inviterName: typeof inv.inviterName === 'string' ? inv.inviterName.slice(0, 80) : '',
                  invitedUserId: inv.invitedUserId,
                  invitedName: typeof inv.invitedName === 'string' ? inv.invitedName.slice(0, 80) : '',
                  invitedOrg: normalizeUserOrg(inv.invitedOrg),
                  claimedAt:
                    typeof inv.claimedAt === 'string' ? inv.claimedAt : new Date().toISOString(),
                }))
            : [];
          const winners: ServerRaffleWinner[] = Array.isArray(parsed.winners)
            ? parsed.winners.filter(
                (w): w is ServerRaffleWinner =>
                  Boolean(w && typeof w.userId === 'string' && typeof w.rpName === 'string')
              )
            : [];
          return {
            id: typeof parsed.id === 'string' && parsed.id ? parsed.id : defaults.id,
            title:
              typeof parsed.title === 'string' && parsed.title.trim()
                ? parsed.title.trim().slice(0, 120)
                : defaults.title,
            subtitle:
              typeof parsed.subtitle === 'string'
                ? parsed.subtitle.trim().slice(0, 160)
                : defaults.subtitle,
            description:
              typeof parsed.description === 'string'
                ? parsed.description.trim().slice(0, 800)
                : defaults.description,
            questionPrompt:
              typeof parsed.questionPrompt === 'string'
                ? parsed.questionPrompt.trim().slice(0, 240)
                : defaults.questionPrompt,
            budgetEur:
              typeof parsed.budgetEur === 'number' &&
              Number.isFinite(parsed.budgetEur) &&
              parsed.budgetEur >= 0
                ? Math.min(10000, Math.round(parsed.budgetEur * 100) / 100)
                : defaults.budgetEur,
            status,
            endsAtLabel:
              typeof parsed.endsAtLabel === 'string'
                ? parsed.endsAtLabel.trim().slice(0, 80)
                : defaults.endsAtLabel,
            requireInvite: parsed.requireInvite !== false,
            requireClip: parsed.requireClip !== false,
            prizes: prizes.length > 0 ? prizes : defaults.prizes,
            entries,
            invites,
            winners,
            ...(typeof parsed.drawnAt === 'string' ? { drawnAt: parsed.drawnAt } : {}),
            ...(typeof parsed.drawnBy === 'string' ? { drawnBy: parsed.drawnBy } : {}),
            updatedAt:
              typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
          };
        }
      } catch {
        // fall through to default state
      }
    }
    const initial = createDefaultRaffleState();
    // Bestehende Einträge & Einladungen aus v2 nahtlos übernehmen, falls vorhanden
    const prevRaw = await store.getMeta(RAFFLE_PREV_META_KEY);
    if (prevRaw) {
      try {
        const prevParsed = JSON.parse(prevRaw) as Partial<ServerRaffleState> | null;
        if (prevParsed && Array.isArray(prevParsed.entries)) {
          initial.entries = prevParsed.entries
            .filter(
              (e): e is ServerRaffleEntry =>
                Boolean(e && typeof e.userId === 'string' && typeof e.rpName === 'string')
            )
            .map((e) => ({
              userId: e.userId,
              rpName: e.rpName.slice(0, 80),
              rank: typeof e.rank === 'string' ? e.rank.slice(0, 80) : '',
              org: normalizeUserOrg(e.org),
              answer: typeof e.answer === 'string' ? e.answer.slice(0, 240) : '',
              invitedColleagueName:
                typeof e.invitedColleagueName === 'string'
                  ? e.invitedColleagueName.trim().slice(0, 80)
                  : '',
              invitedColleagueBadge:
                typeof e.invitedColleagueBadge === 'string'
                  ? e.invitedColleagueBadge.trim().slice(0, 40)
                  : '',
              inviteVerifyStatus:
                e.inviteVerifyStatus === 'approved' || e.inviteVerifyStatus === 'rejected'
                  ? e.inviteVerifyStatus
                  : 'pending',
              clipKind: e.clipKind === 'upload' || e.clipKind === 'link' ? e.clipKind : 'none',
              clipTitle: typeof e.clipTitle === 'string' ? e.clipTitle.slice(0, 120) : '',
              clipUrl: typeof e.clipUrl === 'string' ? e.clipUrl.slice(0, 500) : '',
              ...(typeof e.clipFilename === 'string' && e.clipFilename
                ? { clipFilename: e.clipFilename }
                : {}),
              ...(typeof e.clipMime === 'string' && e.clipMime ? { clipMime: e.clipMime } : {}),
              ...(typeof e.clipSizeBytes === 'number' && Number.isFinite(e.clipSizeBytes)
                ? { clipSizeBytes: e.clipSizeBytes }
                : {}),
              clipVerifyStatus:
                e.clipVerifyStatus === 'approved' || e.clipVerifyStatus === 'rejected'
                  ? e.clipVerifyStatus
                  : 'pending',
              likedByUserIds: Array.isArray(e.likedByUserIds)
                ? e.likedByUserIds.filter((id): id is string => typeof id === 'string')
                : [],
              enteredAt: typeof e.enteredAt === 'string' ? e.enteredAt : new Date().toISOString(),
            }));
        }
        if (prevParsed && Array.isArray(prevParsed.invites)) {
          initial.invites = prevParsed.invites.filter(
            (inv): inv is ServerRaffleInvite =>
              Boolean(
                inv &&
                  typeof inv.inviterUserId === 'string' &&
                  typeof inv.invitedUserId === 'string'
              )
          );
        }
      } catch {
        // ignore migration error
      }
    }
    await store.setMeta(RAFFLE_META_KEY, JSON.stringify(initial));
    return initial;
  };

  const saveRaffleState = async (state: ServerRaffleState): Promise<ServerRaffleState> => {
    const store = await ensureStore();
    state.updatedAt = new Date().toISOString();
    await store.setMeta(RAFFLE_META_KEY, JSON.stringify(state));
    broadcastEvent({ type: 'raffle:updated' });
    return state;
  };

  // Öffentliche Vorschau für die Anmelde-Startseite (zeigt nur Gewinn-Titel + optional Einlader-Name, keine sensiblen Daten)
  app.get('/api/raffle/public-teaser', async (req: Request, res: Response) => {
    try {
      const state = await loadRaffleState();
      const refId = typeof req.query.ref === 'string' ? req.query.ref.trim().slice(0, 80) : '';
      let inviterName = '';
      if (refId) {
        const store = await ensureStore();
        const inviterRow = await store.getUserById(refId);
        const tempMap = await loadTemporaryAccountsMap();
        if (inviterRow && !inviterRow.deletedAt && !tempMap[inviterRow.id]) {
          inviterName = inviterRow.rpName;
        }
      }
      res.json({
        title: state.title,
        subtitle: state.subtitle,
        status: state.status,
        endsAtLabel: state.endsAtLabel,
        topPrize: state.prizes[0]?.label || '3 Monate Discord Nitro',
        secondPrize: state.prizes[1]?.label || '',
        secondPrizeImage: state.prizes[1]?.imageUrl || '',
        participantCount: state.entries.length,
        clipCount: state.entries.filter((e) => e.clipKind !== 'none').length,
        inviterName,
      });
    } catch {
      res.json({
        title: 'Gewinnspiel 2026: 3 Monate Nitro & FiveM ELW1!',
        subtitle: 'BF Köln & UKK Köln',
        status: 'open',
        endsAtLabel: '31.12.2026 · 20:00 Uhr',
        topPrize: '3 Monate Discord Nitro',
        secondPrize: 'FiveM Fahrzeug: Benefactor Tourer ELW1 LBX3 L2H2 (ELS)',
        secondPrizeImage: '/assets/aistudio/Screenshot_2026-12-25_114736_d8afd72b.png',
        participantCount: 0,
        clipCount: 0,
        inviterName: '',
      });
    }
  });

  app.get('/api/raffle', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const raffle = await loadRaffleState();
      res.json({ raffle: sanitizeRaffleForViewer(raffle, req.rpUser) });
    } catch (error) {
      console.error('Raffle get error:', error);
      res.status(500).json({ error: 'Gewinnspiel konnte nicht geladen werden.' });
    }
  });

  // Einladung bestätigen (automatisch über ?ref=<userId> beim Login/Registrieren oder einmalig per Auswahl)
  app.post('/api/raffle/claim-invite', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const user = req.rpUser!;
      if (user.isTemporary) {
        res.status(403).json({ error: 'Temporäre Bewerber-Konten können nicht gezählt werden.' });
        return;
      }
      const inviterUserId =
        typeof req.body?.inviterUserId === 'string' ? req.body.inviterUserId.trim().slice(0, 80) : '';
      if (!inviterUserId) {
        res.status(400).json({ error: 'Bitte wähle den einladenden Kollegen aus.' });
        return;
      }
      if (inviterUserId === user.id) {
        res.status(400).json({ error: 'Du kannst dich nicht selbst einladen.' });
        return;
      }

      const store = await ensureStore();
      const inviterRow = await store.getUserById(inviterUserId);
      const tempMap = await loadTemporaryAccountsMap();
      if (!inviterRow || inviterRow.deletedAt || tempMap[inviterRow.id]) {
        res.status(404).json({ error: 'Einladender BF/UKK-Mitarbeiter wurde nicht gefunden.' });
        return;
      }

      let alreadyClaimed = false;
      const raffle = await withRaffleLock(async () => {
        const state = await loadRaffleState();
        const existing = state.invites.find((inv) => inv.invitedUserId === user.id);
        if (existing) {
          alreadyClaimed = true;
          return state;
        }
        state.invites.push({
          inviterUserId: inviterRow.id,
          inviterName: inviterRow.rpName,
          invitedUserId: user.id,
          invitedName: user.rpName,
          invitedOrg: normalizeUserOrg(user.org),
          claimedAt: new Date().toISOString(),
        });
        return saveRaffleState(state);
      });

      res.json({
        ok: true,
        alreadyClaimed,
        inviterName: inviterRow.rpName,
        raffle: sanitizeRaffleForViewer(raffle, req.rpUser),
      });
    } catch (error) {
      console.error('Raffle claim invite error:', error);
      res.status(500).json({ error: 'Einladung konnte nicht gespeichert werden.' });
    }
  });

  // Direkter Video-Upload (MP4 / WebM / MOV bis 20 MB, Magic-Byte-Prüfung, zufälliger Dateiname)
  app.post(
    '/api/raffle/upload-clip',
    requireRpAuth,
    express.raw({
      type: ['video/mp4', 'video/webm', 'video/quicktime', 'application/octet-stream'],
      limit: '22mb',
    }),
    async (req: AuthedRequest, res: Response) => {
      try {
        const user = req.rpUser!;
        if (user.isTemporary) {
          res.status(403).json({ error: 'Temporäre Bewerber-Konten können keine Clips hochladen.' });
          return;
        }
        const buf = req.body;
        if (!Buffer.isBuffer(buf) || buf.length < 1024) {
          res.status(400).json({ error: 'Keine gültige Videodatei empfangen.' });
          return;
        }
        if (buf.length > MAX_RAFFLE_CLIP_BYTES) {
          res.status(413).json({ error: 'Der Clip ist zu groß (maximal 20 MB erlaubt).' });
          return;
        }
        const magic = detectVideoMagic(buf);
        if (!magic) {
          res.status(400).json({
            error: 'Ungültiges Dateiformat. Bitte lade eine echte MP4-, WebM- oder MOV-Videodatei hoch.',
          });
          return;
        }

        const rawTitleHeader = req.headers['x-clip-title'];
        let rawTitle = '';
        if (typeof rawTitleHeader === 'string') {
          try {
            rawTitle = decodeURIComponent(rawTitleHeader).trim().slice(0, 120);
          } catch {
            rawTitle = rawTitleHeader.trim().slice(0, 120);
          }
        }

        let statusErr = 0;
        let statusMsg = '';
        const raffle = await withRaffleLock(async () => {
          const state = await loadRaffleState();
          if (state.status !== 'open') {
            statusErr = 400;
            statusMsg = 'Die Teilnahme ist aktuell geschlossen.';
            return state;
          }

          const existingIdx = state.entries.findIndex((e) => e.userId === user.id);
          const prevEntry = existingIdx >= 0 ? state.entries[existingIdx] : null;
          const hasColleagueSaved = Boolean(
            prevEntry?.invitedColleagueName?.trim() && prevEntry?.invitedColleagueBadge?.trim()
          );
          const inviteAlreadyApproved = prevEntry?.inviteVerifyStatus === 'approved';
          if (state.requireInvite && !hasColleagueSaved && !inviteAlreadyApproved) {
            statusErr = 400;
            statusMsg =
              'Du musst zuerst in Schritt 1 einen neuen Kollegen (Name & Dienstnummer) angeben, bevor du ein Video einsenden kannst.';
            return state;
          }

          await fs.mkdir(RAFFLE_CLIPS_DIR, { recursive: true });
          const filename = `clip_${crypto.randomBytes(12).toString('hex')}.${magic.ext}`;
          const targetPath = path.resolve(RAFFLE_CLIPS_DIR, filename);
          if (!targetPath.startsWith(RAFFLE_CLIPS_DIR + path.sep)) {
            statusErr = 400;
            statusMsg = 'Ungültiger Zielpfad.';
            return state;
          }
          await fs.writeFile(targetPath, buf);

          const clipUrl = `/api/raffle/clips/${filename}`;
          if (existingIdx >= 0) {
            const prev = state.entries[existingIdx];
            if (prev.clipFilename && prev.clipFilename !== filename) {
              deleteRaffleClipFileSafe(prev.clipFilename);
            }
            state.entries[existingIdx] = {
              ...prev,
              rpName: user.rpName,
              rank: user.rank || '',
              org: normalizeUserOrg(user.org),
              clipKind: 'upload',
              clipTitle: rawTitle || prev.clipTitle || `Clip 2026 von ${user.rpName}`,
              clipUrl,
              clipFilename: filename,
              clipMime: magic.mime,
              clipSizeBytes: buf.length,
              clipVerifyStatus: 'pending',
            };
            delete state.entries[existingIdx].clipVerifiedAt;
          } else {
            state.entries.push({
              userId: user.id,
              rpName: user.rpName,
              rank: user.rank || '',
              org: normalizeUserOrg(user.org),
              answer: rawTitle,
              invitedColleagueName: '',
              invitedColleagueBadge: '',
              inviteVerifyStatus: 'pending',
              clipKind: 'upload',
              clipTitle: rawTitle || `Clip 2026 von ${user.rpName}`,
              clipUrl,
              clipFilename: filename,
              clipMime: magic.mime,
              clipSizeBytes: buf.length,
              clipVerifyStatus: 'pending',
              likedByUserIds: [],
              enteredAt: new Date().toISOString(),
            });
          }
          return saveRaffleState(state);
        });

        if (statusErr) {
          res.status(statusErr).json({ error: statusMsg });
          return;
        }
        res.json({ ok: true, raffle: sanitizeRaffleForViewer(raffle, req.rpUser) });
      } catch (error) {
        console.error('Raffle clip upload error:', error);
        res.status(500).json({ error: 'Clip konnte nicht hochgeladen werden.' });
      }
    }
  );

  // Authentifiziertes Ausliefern hochgeladener Clips (strikte Berechtigungsprüfung: nur Inhaber oder eigener Uploader!)
  app.get('/api/raffle/clips/:filename', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    const filename = String(req.params.filename || '').trim();
    if (!/^clip_[a-f0-9]{24}\.(mp4|webm)$/.test(filename)) {
      res.status(400).json({ error: 'Ungültiger Clip-Dateiname.' });
      return;
    }
    const viewer = req.rpUser!;
    const canSeeAll = isRaffleClipOwner(viewer);
    if (!canSeeAll) {
      const state = await loadRaffleState();
      const ownsClip = state.entries.some(
        (e) => e.userId === viewer.id && e.clipFilename === filename
      );
      if (!ownsClip) {
        res.status(403).json({ error: 'Clips können nur vom Inhaber (Werner Prinz) angesehen werden.' });
        return;
      }
    }
    const resolved = path.resolve(RAFFLE_CLIPS_DIR, filename);
    if (!resolved.startsWith(RAFFLE_CLIPS_DIR + path.sep)) {
      res.status(404).json({ error: 'Clip nicht gefunden.' });
      return;
    }
    try {
      await fs.access(resolved);
    } catch {
      res.status(404).json({ error: 'Clip nicht gefunden.' });
      return;
    }
    const contentType = filename.endsWith('.webm') ? 'video/webm' : 'video/mp4';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(resolved);
  });

  // Teilnahme speichern: Neuen Kollegen (Name & Dienstnummer) und/oder Clip-Link aktualisieren
  app.post('/api/raffle/enter', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const user = req.rpUser!;
      if (user.isTemporary) {
        res.status(403).json({ error: 'Temporäre Bewerber-Konten können nicht am Gewinnspiel teilnehmen.' });
        return;
      }
      const hasAnswer = typeof req.body?.answer === 'string';
      const rawAnswer = hasAnswer ? req.body.answer.trim().slice(0, 240) : '';
      const hasClipTitle = typeof req.body?.clipTitle === 'string';
      const rawClipTitle = hasClipTitle ? req.body.clipTitle.trim().slice(0, 120) : '';
      const rawClipUrl =
        typeof req.body?.clipUrl === 'string' ? req.body.clipUrl.trim().slice(0, 500) : '';

      const hasInvitedName = typeof req.body?.invitedColleagueName === 'string';
      const rawInvitedName = hasInvitedName
        ? req.body.invitedColleagueName.trim().slice(0, 80)
        : '';
      const hasInvitedBadge = typeof req.body?.invitedColleagueBadge === 'string';
      const rawInvitedBadge = hasInvitedBadge
        ? req.body.invitedColleagueBadge.trim().slice(0, 40)
        : '';

      if (rawClipUrl && !isSafeExternalClipUrl(rawClipUrl)) {
        res.status(400).json({
          error: 'Bitte gib einen gültigen HTTPS-Clip-Link an (z. B. Medal.tv, YouTube oder Streamable).',
        });
        return;
      }

      if (
        hasInvitedName &&
        rawInvitedName &&
        rawInvitedName.toLowerCase() === user.rpName.trim().toLowerCase()
      ) {
        res.status(400).json({
          error: 'Du kannst dich nicht selbst als neuen Kollegen angeben.',
        });
        return;
      }

      if ((hasInvitedName && !hasInvitedBadge) || (!hasInvitedName && hasInvitedBadge)) {
        res.status(400).json({
          error: 'Bitte gib sowohl den Namen als auch die Dienstnummer des neuen Kollegen an.',
        });
        return;
      }

      if (hasInvitedName && hasInvitedBadge && (!rawInvitedName || !rawInvitedBadge)) {
        res.status(400).json({
          error: 'Name und Dienstnummer des neuen Kollegen dürfen nicht leer sein.',
        });
        return;
      }

      let errorStatus = 0;
      let errorMessage = '';
      const raffle = await withRaffleLock(async () => {
        const state = await loadRaffleState();
        if (state.status !== 'open') {
          errorStatus = 400;
          errorMessage = 'Die Teilnahme ist aktuell geschlossen.';
          return state;
        }
        const existingIdx = state.entries.findIndex((e) => e.userId === user.id);
        const existingEntry = existingIdx >= 0 ? state.entries[existingIdx] : null;
        const effectiveInvitedName = hasInvitedName
          ? rawInvitedName
          : existingEntry?.invitedColleagueName?.trim() || '';
        const effectiveInvitedBadge = hasInvitedBadge
          ? rawInvitedBadge
          : existingEntry?.invitedColleagueBadge?.trim() || '';

        const inviteAlreadyApproved = existingEntry?.inviteVerifyStatus === 'approved';
        if (
          rawClipUrl &&
          state.requireInvite &&
          !inviteAlreadyApproved &&
          (!effectiveInvitedName || !effectiveInvitedBadge)
        ) {
          errorStatus = 400;
          errorMessage =
            'Du musst zuerst in Schritt 1 einen neuen Kollegen (Name & Dienstnummer) angeben, bevor du ein Video einsenden kannst.';
          return state;
        }

        if (existingIdx >= 0) {
          const prev = state.entries[existingIdx];
          let nextClipKind = prev.clipKind;
          let nextClipUrl = prev.clipUrl;
          let nextClipFilename = prev.clipFilename;
          let nextClipMime = prev.clipMime;
          let nextClipSizeBytes = prev.clipSizeBytes;

          if (rawClipUrl) {
            if (prev.clipFilename) {
              deleteRaffleClipFileSafe(prev.clipFilename);
            }
            nextClipKind = 'link';
            nextClipUrl = rawClipUrl;
            nextClipFilename = undefined;
            nextClipMime = undefined;
            nextClipSizeBytes = undefined;
          }

          const nextInvitedName = hasInvitedName ? rawInvitedName : prev.invitedColleagueName;
          const nextInvitedBadge = hasInvitedBadge ? rawInvitedBadge : prev.invitedColleagueBadge;
          const inviteResubmitted = hasInvitedName && hasInvitedBadge;
          const inviteChanged =
            (hasInvitedName && rawInvitedName !== prev.invitedColleagueName) ||
            (hasInvitedBadge && rawInvitedBadge !== prev.invitedColleagueBadge) ||
            (inviteResubmitted && prev.inviteVerifyStatus === 'rejected');

          const clipChanged = Boolean(
            rawClipUrl && (rawClipUrl !== prev.clipUrl || prev.clipVerifyStatus === 'rejected')
          );

          state.entries[existingIdx] = {
            ...prev,
            rpName: user.rpName,
            rank: user.rank || '',
            org: normalizeUserOrg(user.org),
            answer: hasAnswer ? rawAnswer : prev.answer,
            invitedColleagueName: nextInvitedName,
            invitedColleagueBadge: nextInvitedBadge,
            inviteVerifyStatus: inviteChanged ? 'pending' : prev.inviteVerifyStatus,
            ...(inviteChanged
              ? {}
              : prev.inviteVerifiedAt
              ? { inviteVerifiedAt: prev.inviteVerifiedAt }
              : {}),
            clipKind: nextClipKind,
            clipTitle: hasClipTitle ? rawClipTitle || prev.clipTitle : prev.clipTitle,
            clipUrl: nextClipUrl,
            ...(nextClipFilename ? { clipFilename: nextClipFilename } : {}),
            ...(nextClipMime ? { clipMime: nextClipMime } : {}),
            ...(nextClipSizeBytes ? { clipSizeBytes: nextClipSizeBytes } : {}),
            clipVerifyStatus: clipChanged ? 'pending' : prev.clipVerifyStatus,
            ...(clipChanged
              ? {}
              : prev.clipVerifiedAt
              ? { clipVerifiedAt: prev.clipVerifiedAt }
              : {}),
          };
          if (inviteChanged) {
            delete state.entries[existingIdx].inviteVerifiedAt;
          }
          if (clipChanged) {
            delete state.entries[existingIdx].clipVerifiedAt;
          }
          if (!nextClipFilename) {
            delete state.entries[existingIdx].clipFilename;
            delete state.entries[existingIdx].clipMime;
            delete state.entries[existingIdx].clipSizeBytes;
          }
        } else {
          state.entries.push({
            userId: user.id,
            rpName: user.rpName,
            rank: user.rank || '',
            org: normalizeUserOrg(user.org),
            answer: rawAnswer,
            invitedColleagueName: rawInvitedName,
            invitedColleagueBadge: rawInvitedBadge,
            inviteVerifyStatus: 'pending',
            clipKind: rawClipUrl ? 'link' : 'none',
            clipTitle: rawClipTitle || rawAnswer.slice(0, 80),
            clipUrl: rawClipUrl,
            clipVerifyStatus: 'pending',
            likedByUserIds: [],
            enteredAt: new Date().toISOString(),
          });
        }
        return saveRaffleState(state);
      });
      if (errorStatus) {
        res.status(errorStatus).json({ error: errorMessage });
        return;
      }
      res.json({ ok: true, raffle: sanitizeRaffleForViewer(raffle, req.rpUser) });
    } catch (error) {
      console.error('Raffle enter error:', error);
      res.status(500).json({ error: 'Teilnahme konnte nicht gespeichert werden.' });
    }
  });

  // Inhaber-Prüfung: Teilnehmer / geworbenen Kollegen und/oder Clip bestätigen bzw. ablehnen (nur Werner Prinz)
  const parseRaffleVerifyStatus = (
    raw: unknown
  ): 'pending' | 'approved' | 'rejected' | null =>
    raw === 'approved' || raw === 'rejected' || raw === 'pending' ? raw : null;

  app.post(
    '/api/raffle/entries/:userId/verify',
    requireRpAuth,
    requireRpOwner,
    async (req: AuthedRequest, res: Response) => {
      try {
        const targetUserId = String(req.params.userId || '').trim();
        const body = (req.body || {}) as Record<string, unknown>;
        const approveAll = body.approveAll === true;
        const rejectAll = body.rejectAll === true;
        const nextInvite = approveAll
          ? 'approved'
          : rejectAll
          ? 'rejected'
          : parseRaffleVerifyStatus(body.inviteStatus);
        const nextClip = approveAll
          ? 'approved'
          : rejectAll
          ? 'rejected'
          : parseRaffleVerifyStatus(body.clipStatus);

        if (!nextInvite && !nextClip) {
          res.status(400).json({ error: 'Ungültiger Prüfstatus.' });
          return;
        }
        let notFound = false;
        const raffle = await withRaffleLock(async () => {
          const state = await loadRaffleState();
          const entry = state.entries.find((e) => e.userId === targetUserId);
          if (!entry) {
            notFound = true;
            return state;
          }
          const nowIso = new Date().toISOString();
          if (nextInvite) {
            entry.inviteVerifyStatus = nextInvite;
            if (nextInvite === 'pending') {
              delete entry.inviteVerifiedAt;
            } else {
              entry.inviteVerifiedAt = nowIso;
            }
          }
          if (nextClip) {
            entry.clipVerifyStatus = nextClip;
            if (nextClip === 'pending') {
              delete entry.clipVerifiedAt;
            } else {
              entry.clipVerifiedAt = nowIso;
            }
          }
          return saveRaffleState(state);
        });
        if (notFound) {
          res.status(404).json({ error: 'Teilnehmer nicht gefunden.' });
          return;
        }
        res.json({ ok: true, raffle: sanitizeRaffleForViewer(raffle, req.rpUser) });
      } catch (error) {
        console.error('Raffle verify entry error:', error);
        res.status(500).json({ error: 'Prüfstatus konnte nicht gespeichert werden.' });
      }
    }
  );

  app.post(
    '/api/raffle/entries/:userId/verify-invite',
    requireRpAuth,
    requireRpOwner,
    async (req: AuthedRequest, res: Response) => {
      try {
        const targetUserId = String(req.params.userId || '').trim();
        const nextStatus = parseRaffleVerifyStatus(req.body?.status);
        if (!nextStatus) {
          res.status(400).json({ error: 'Ungültiger Prüfstatus.' });
          return;
        }
        let notFound = false;
        const raffle = await withRaffleLock(async () => {
          const state = await loadRaffleState();
          const entry = state.entries.find((e) => e.userId === targetUserId);
          if (!entry) {
            notFound = true;
            return state;
          }
          entry.inviteVerifyStatus = nextStatus;
          if (nextStatus === 'pending') {
            delete entry.inviteVerifiedAt;
          } else {
            entry.inviteVerifiedAt = new Date().toISOString();
          }
          return saveRaffleState(state);
        });
        if (notFound) {
          res.status(404).json({ error: 'Teilnehmer nicht gefunden.' });
          return;
        }
        res.json({ ok: true, raffle: sanitizeRaffleForViewer(raffle, req.rpUser) });
      } catch (error) {
        console.error('Raffle verify invite error:', error);
        res.status(500).json({ error: 'Prüfstatus konnte nicht gespeichert werden.' });
      }
    }
  );

  // Private Favoriten-Markierung für Clips (nur für Inhaber Werner Prinz)
  app.post(
    '/api/raffle/entries/:userId/like',
    requireRpAuth,
    requireRpOwner,
    async (req: AuthedRequest, res: Response) => {
      try {
        const voter = req.rpUser!;
        const targetUserId = String(req.params.userId || '').trim();
        let notFound = false;
        const raffle = await withRaffleLock(async () => {
          const state = await loadRaffleState();
          const entry = state.entries.find((e) => e.userId === targetUserId);
          if (!entry) {
            notFound = true;
            return state;
          }
          const idx = entry.likedByUserIds.indexOf(voter.id);
          if (idx >= 0) {
            entry.likedByUserIds.splice(idx, 1);
          } else {
            entry.likedByUserIds.push(voter.id);
          }
          return saveRaffleState(state);
        });
        if (notFound) {
          res.status(404).json({ error: 'Clip-Eintrag nicht gefunden.' });
          return;
        }
        res.json({ ok: true, raffle: sanitizeRaffleForViewer(raffle, req.rpUser) });
      } catch (error) {
        console.error('Raffle like error:', error);
        res.status(500).json({ error: 'Markierung konnte nicht gespeichert werden.' });
      }
    }
  );

  app.delete('/api/raffle/enter', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const user = req.rpUser!;
      let errorStatus = 0;
      let errorMessage = '';
      const raffle = await withRaffleLock(async () => {
        const state = await loadRaffleState();
        if (state.status !== 'open') {
          errorStatus = 400;
          errorMessage = 'Nach Teilnahmeschluss kann die Teilnahme nicht mehr zurückgezogen werden.';
          return state;
        }
        const target = state.entries.find((e) => e.userId === user.id);
        if (target?.clipFilename) {
          deleteRaffleClipFileSafe(target.clipFilename);
        }
        state.entries = state.entries.filter((e) => e.userId !== user.id);
        return saveRaffleState(state);
      });
      if (errorStatus) {
        res.status(errorStatus).json({ error: errorMessage });
        return;
      }
      res.json({ ok: true, raffle: sanitizeRaffleForViewer(raffle, req.rpUser) });
    } catch (error) {
      console.error('Raffle withdraw error:', error);
      res.status(500).json({ error: 'Teilnahme konnte nicht zurückgezogen werden.' });
    }
  });

  app.put(
    '/api/raffle/config',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        let validationError = '';
        const raffle = await withRaffleLock(async () => {
          const state = await loadRaffleState();
          if (typeof body.title === 'string') {
            const t = body.title.trim().slice(0, 120);
            if (!t) {
              validationError = 'Titel darf nicht leer sein.';
              return state;
            }
            state.title = t;
          }
          if (typeof body.subtitle === 'string') {
            state.subtitle = body.subtitle.trim().slice(0, 160);
          }
          if (typeof body.description === 'string') {
            state.description = body.description.trim().slice(0, 800);
          }
          if (typeof body.questionPrompt === 'string') {
            state.questionPrompt = body.questionPrompt.trim().slice(0, 240);
          }
          if (typeof body.endsAtLabel === 'string') {
            state.endsAtLabel = body.endsAtLabel.trim().slice(0, 80);
          }
          if (typeof body.requireInvite === 'boolean') {
            state.requireInvite = body.requireInvite;
          }
          if (typeof body.requireClip === 'boolean') {
            state.requireClip = body.requireClip;
          }
          if (body.status === 'open' || body.status === 'closed') {
            if (state.status !== 'drawn' || body.status === 'open') {
              state.status = body.status;
              if (body.status === 'open') {
                state.winners = [];
                delete state.drawnAt;
                delete state.drawnBy;
              }
            }
          }
          if (Array.isArray(body.prizes)) {
            const cleaned: ServerRafflePrize[] = body.prizes
              .slice(0, 10)
              .map((rawPrize, idx) => {
                const p = (rawPrize || {}) as Record<string, unknown>;
                const label = typeof p.label === 'string' ? p.label.trim().slice(0, 100) : '';
                const valueEur =
                  typeof p.valueEur === 'number' && Number.isFinite(p.valueEur) && p.valueEur >= 0
                    ? Math.min(10000, Math.round(p.valueEur * 100) / 100)
                    : 0;
                const description =
                  typeof p.description === 'string' ? p.description.trim().slice(0, 220) : '';
                const imageUrl =
                  typeof p.imageUrl === 'string' && isSafePrizeImageUrl(p.imageUrl)
                    ? p.imageUrl.trim()
                    : undefined;
                const productUrl =
                  typeof p.productUrl === 'string' && isSafeExternalClipUrl(p.productUrl)
                    ? p.productUrl.trim()
                    : undefined;
                const highlights = Array.isArray(p.highlights)
                  ? p.highlights
                      .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
                      .slice(0, 6)
                      .map((h) => h.trim().slice(0, 120))
                  : undefined;
                return {
                  id:
                    typeof p.id === 'string' && p.id.trim()
                      ? p.id.trim().slice(0, 40)
                      : `prize_${idx + 1}_${crypto.randomBytes(2).toString('hex')}`,
                  rank: idx + 1,
                  label,
                  valueEur,
                  description,
                  ...(imageUrl ? { imageUrl } : {}),
                  ...(productUrl ? { productUrl } : {}),
                  ...(highlights && highlights.length > 0 ? { highlights } : {}),
                };
              })
              .filter((p) => p.label.length > 0);
            if (cleaned.length === 0) {
              validationError = 'Mindestens ein Gewinn muss angegeben werden.';
              return state;
            }
            state.prizes = cleaned;
            state.budgetEur =
              Math.round(cleaned.reduce((acc, p) => acc + p.valueEur, 0) * 100) / 100;
          } else if (
            typeof body.budgetEur === 'number' &&
            Number.isFinite(body.budgetEur) &&
            body.budgetEur >= 0
          ) {
            state.budgetEur = Math.min(10000, Math.round(body.budgetEur * 100) / 100);
          }
          return saveRaffleState(state);
        });
        if (validationError) {
          res.status(400).json({ error: validationError });
          return;
        }
        res.json({ ok: true, raffle: sanitizeRaffleForViewer(raffle, req.rpUser) });
      } catch (error) {
        console.error('Raffle config update error:', error);
        res.status(500).json({ error: 'Einstellungen konnten nicht gespeichert werden.' });
      }
    }
  );

  app.post(
    '/api/raffle/draw',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const drawer = req.rpUser!;
        const includeUnqualified = Boolean(req.body?.includeUnqualified);
        const onlyApprovedInvites = Boolean(req.body?.onlyApprovedInvites);
        let errorMsg = '';
        const raffle = await withRaffleLock(async () => {
          const state = await loadRaffleState();
          const isQualified = (entry: ServerRaffleEntry) => {
            const hasColleague = Boolean(
              entry.invitedColleagueName.trim() && entry.invitedColleagueBadge.trim()
            );
            if (state.requireInvite) {
              if (entry.inviteVerifyStatus === 'rejected') return false;
              if (onlyApprovedInvites) {
                if (entry.inviteVerifyStatus !== 'approved') return false;
              } else if (!hasColleague && entry.inviteVerifyStatus !== 'approved') {
                return false;
              }
            }
            if (state.requireClip) {
              if (entry.clipVerifyStatus === 'rejected') return false;
              if (onlyApprovedInvites) {
                if (entry.clipVerifyStatus !== 'approved') return false;
              } else if (entry.clipKind === 'none' && entry.clipVerifyStatus !== 'approved') {
                return false;
              }
            }
            if (!state.requireInvite && !state.requireClip) {
              if (entry.inviteVerifyStatus === 'rejected' || entry.clipVerifyStatus === 'rejected') {
                return false;
              }
              if (
                onlyApprovedInvites &&
                entry.inviteVerifyStatus !== 'approved' &&
                entry.clipVerifyStatus !== 'approved'
              ) {
                return false;
              }
            }
            return true;
          };

          const pool = includeUnqualified
            ? [...state.entries]
            : state.entries.filter(isQualified);

          if (pool.length === 0) {
            errorMsg = includeUnqualified
              ? 'Im Lostopf befindet sich noch kein Teilnehmer.'
              : onlyApprovedInvites
              ? 'Es wurde noch kein Teilnehmer vom Inhaber als bestätigt freigegeben.'
              : 'Es hat noch kein Teilnehmer beide Bedingungen erfüllt (neuen Kollegen mit Name & Dienstnummer angeben + Clip 2026 einreichen).';
            return state;
          }
          if (state.prizes.length === 0) {
            errorMsg = 'Es sind keine Gewinne konfiguriert.';
            return state;
          }
          const winners: ServerRaffleWinner[] = [];
          const drawnAt = new Date().toISOString();
          const drawCount = Math.min(state.prizes.length, pool.length);
          for (let i = 0; i < drawCount; i++) {
            const pickIndex = crypto.randomInt(0, pool.length);
            const [picked] = pool.splice(pickIndex, 1);
            const prize = state.prizes[i];
            winners.push({
              prizeId: prize.id,
              rank: prize.rank,
              prizeLabel: prize.label,
              valueEur: prize.valueEur,
              userId: picked.userId,
              rpName: picked.rpName,
              userRank: picked.rank,
              org: picked.org,
              answer: picked.answer,
              clipTitle: picked.clipTitle,
              invitedCount:
                picked.invitedColleagueName.trim() && picked.invitedColleagueBadge.trim() ? 1 : 0,
              drawnAt,
            });
          }
          state.winners = winners;
          state.status = 'drawn';
          state.drawnAt = drawnAt;
          state.drawnBy = drawer.rpName;
          return saveRaffleState(state);
        });
        if (errorMsg) {
          res.status(400).json({ error: errorMsg });
          return;
        }
        res.json({ ok: true, raffle: sanitizeRaffleForViewer(raffle, req.rpUser) });
      } catch (error) {
        console.error('Raffle draw error:', error);
        res.status(500).json({ error: 'Auslosung konnte nicht durchgeführt werden.' });
      }
    }
  );

  app.post(
    '/api/raffle/reset',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const mode = req.body?.mode === 'new_round' ? 'new_round' : 'redraw';
        const raffle = await withRaffleLock(async () => {
          const state = await loadRaffleState();
          state.winners = [];
          state.status = 'open';
          delete state.drawnAt;
          delete state.drawnBy;
          if (mode === 'new_round') {
            for (const entry of state.entries) {
              if (entry.clipFilename) {
                deleteRaffleClipFileSafe(entry.clipFilename);
              }
            }
            state.entries = [];
            state.invites = [];
            state.id = `raffle_${Date.now()}`;
          }
          return saveRaffleState(state);
        });
        res.json({ ok: true, raffle: sanitizeRaffleForViewer(raffle, req.rpUser) });
      } catch (error) {
        console.error('Raffle reset error:', error);
        res.status(500).json({ error: 'Gewinnspiel konnte nicht zurückgesetzt werden.' });
      }
    }
  );

  app.delete(
    '/api/raffle/entries/:userId',
    requireRpAuth,
    requireRpAdmin,
    async (req: AuthedRequest, res: Response) => {
      try {
        const targetUserId = String(req.params.userId || '').trim();
        const raffle = await withRaffleLock(async () => {
          const state = await loadRaffleState();
          const target = state.entries.find((e) => e.userId === targetUserId);
          if (target?.clipFilename) {
            deleteRaffleClipFileSafe(target.clipFilename);
          }
          state.entries = state.entries.filter((e) => e.userId !== targetUserId);
          return saveRaffleState(state);
        });
        res.json({ ok: true, raffle: sanitizeRaffleForViewer(raffle, req.rpUser) });
      } catch (error) {
        console.error('Raffle entry delete error:', error);
        res.status(500).json({ error: 'Teilnehmer konnte nicht entfernt werden.' });
      }
    }
  );

  // ============================================================
  // Wach-TV: Multi-Plattform GTA NRW RP Live-Rotation (Twitch, YouTube, Kick, TikTok & Co.)
  // Automatischer Wechsel alle 45 Min oder bei Stream-Ende · Fallback: n-tv Live
  // Ansehen: Alle angemeldeten Mitarbeiter
  // Steuerung / Einstellungen: Ausschließlich Inhaber (Werner Prinz, requireRpOwner)
  // ============================================================

  const LIVE_TV_META_KEY = 'portal_live_tv_nrwrp_v2';
  const DEFAULT_NTV_FALLBACK_URL = 'https://dash4.antik.sk/live/test_ntv_tizen/playlist.m3u8';
  const TWITCH_GQL_ENDPOINT = 'https://gql.twitch.tv/gql';
  const TWITCH_PUBLIC_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';
  const NRW_RP_MATCH_REGEX = /\bnrw[\s\-_.]*rp\b|nrwrp|\bgta[\s\-_.]*nrw\b|\[nrw[\s\-_.]*rp\]/i;

  type ServerNrwRpPlatform =
    | 'twitch'
    | 'youtube'
    | 'kick'
    | 'tiktok'
    | 'trovo'
    | 'facebook'
    | 'hls'
    | 'video'
    | 'other';

  interface ServerNrwRpLiveStream {
    id: string;
    key: string;
    platform: ServerNrwRpPlatform;
    channelKey: string;
    displayName: string;
    title: string;
    viewersCount: number;
    streamUrl: string;
    embedUrl?: string;
  }

  interface ServerLiveTvWatchChannel {
    id: string;
    label: string;
    url: string;
    platform: ServerNrwRpPlatform;
  }

  interface ServerLiveTvConfig {
    enabled: boolean;
    stationBannerTitle: string;
    rotationMinutes: number;
    fallbackTitle: string;
    fallbackUrl: string;
    customChannels: ServerLiveTvWatchChannel[];
    updatedAt: string;
    updatedBy: string;
  }

  const detectMultiPlatformMeta = (
    rawUrl: string
  ): { platform: ServerNrwRpPlatform; channelLabel: string; channelKey: string } => {
    try {
      const parsed = new URL(rawUrl.trim());
      const host = parsed.hostname.toLowerCase();
      const pathname = parsed.pathname;
      const lowerPath = pathname.toLowerCase();

      if (host === 'twitch.tv' || host === 'www.twitch.tv' || host === 'm.twitch.tv') {
        const seg = (pathname.replace(/^\/+/, '').split('/')[0] || '').toLowerCase();
        return {
          platform: 'twitch',
          channelLabel: seg ? `twitch.tv/${seg}` : 'Twitch',
          channelKey: seg,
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
        const vParam = parsed.searchParams.get('v') || '';
        const pathId =
          host === 'youtu.be'
            ? pathname.replace(/^\/+/, '').split('/')[0]
            : pathname.match(/^\/(?:live|shorts|embed)\/([a-zA-Z0-9_-]{11})/)?.[1] || '';
        const key = handleMatch?.[1] || vParam || pathId || host;
        return {
          platform: 'youtube',
          channelLabel: handleMatch ? `YouTube ${handleMatch[1]}` : 'YouTube Live',
          channelKey: key,
        };
      }
      if (host === 'kick.com' || host === 'www.kick.com' || host === 'player.kick.com') {
        const seg = (pathname.replace(/^\/+/, '').split('/')[0] || '').toLowerCase();
        return {
          platform: 'kick',
          channelLabel: seg ? `kick.com/${seg}` : 'Kick',
          channelKey: seg,
        };
      }
      if (
        host === 'tiktok.com' ||
        host === 'www.tiktok.com' ||
        host === 'm.tiktok.com' ||
        host === 'vm.tiktok.com' ||
        host === 'vt.tiktok.com'
      ) {
        const handleMatch = pathname.match(/^\/(@[a-zA-Z0-9._-]+)/);
        const handle = handleMatch ? handleMatch[1].toLowerCase() : '';
        return {
          platform: 'tiktok',
          channelLabel: handle ? `TikTok ${handle}` : 'TikTok Live',
          channelKey: handle || pathname.slice(0, 60),
        };
      }
      if (host === 'trovo.live' || host === 'www.trovo.live' || host === 'player.trovo.live') {
        const seg = pathname.replace(/^\/+/, '').split('/').filter((s) => s !== 's')[0] || '';
        return {
          platform: 'trovo',
          channelLabel: seg ? `trovo.live/${seg}` : 'Trovo',
          channelKey: seg.toLowerCase(),
        };
      }
      if (
        host === 'facebook.com' ||
        host === 'www.facebook.com' ||
        host === 'm.facebook.com' ||
        host === 'fb.gg' ||
        host === 'fb.watch'
      ) {
        return {
          platform: 'facebook',
          channelLabel: 'Facebook Live',
          channelKey: pathname.slice(0, 60),
        };
      }
      if (lowerPath.includes('.m3u8') || parsed.search.toLowerCase().includes('.m3u8')) {
        return { platform: 'hls', channelLabel: host, channelKey: host };
      }
      if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(lowerPath)) {
        return { platform: 'video', channelLabel: host, channelKey: host };
      }
      return { platform: 'other', channelLabel: host, channelKey: host };
    } catch {
      return { platform: 'other', channelLabel: 'Stream', channelKey: '' };
    }
  };

  const createDefaultLiveTvConfig = (): ServerLiveTvConfig => ({
    enabled: true,
    stationBannerTitle: 'BF & UKK Wach-TV · GTA NRW RP Live',
    rotationMinutes: 45,
    fallbackTitle: 'n-tv Live',
    fallbackUrl: DEFAULT_NTV_FALLBACK_URL,
    customChannels: [],
    updatedAt: new Date().toISOString(),
    updatedBy: 'Werner Prinz',
  });

  let liveTvWriteQueue: Promise<void> = Promise.resolve();
  const withLiveTvLock = async <T,>(fn: () => Promise<T>): Promise<T> => {
    const prev = liveTvWriteQueue;
    let release!: () => void;
    liveTvWriteQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const loadLiveTvConfig = async (): Promise<ServerLiveTvConfig> => {
    const store = await ensureStore();
    const raw = await store.getMeta(LIVE_TV_META_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<ServerLiveTvConfig> | null;
        if (parsed && typeof parsed === 'object') {
          const defaults = createDefaultLiveTvConfig();
          const fallbackUrl =
            typeof parsed.fallbackUrl === 'string' && isSafeExternalClipUrl(parsed.fallbackUrl)
              ? parsed.fallbackUrl.trim()
              : defaults.fallbackUrl;
          const rotationMinutes =
            typeof parsed.rotationMinutes === 'number' &&
            Number.isFinite(parsed.rotationMinutes) &&
            parsed.rotationMinutes >= 10 &&
            parsed.rotationMinutes <= 180
              ? Math.round(parsed.rotationMinutes)
              : 45;
          const customChannels: ServerLiveTvWatchChannel[] = Array.isArray(parsed.customChannels)
            ? parsed.customChannels
                .filter(
                  (c): c is ServerLiveTvWatchChannel =>
                    Boolean(c && typeof c.url === 'string' && isSafeExternalClipUrl(c.url))
                )
                .slice(0, 30)
                .map((c, idx) => {
                  const meta = detectMultiPlatformMeta(c.url);
                  return {
                    id:
                      typeof c.id === 'string' && c.id.trim()
                        ? c.id.trim().slice(0, 48)
                        : `ch_${idx + 1}`,
                    label:
                      typeof c.label === 'string' && c.label.trim()
                        ? c.label.trim().slice(0, 80)
                        : meta.channelLabel,
                    url: c.url.trim(),
                    platform: meta.platform,
                  };
                })
            : [];
          return {
            enabled: parsed.enabled !== false,
            stationBannerTitle:
              typeof parsed.stationBannerTitle === 'string' && parsed.stationBannerTitle.trim()
                ? parsed.stationBannerTitle.trim().slice(0, 80)
                : defaults.stationBannerTitle,
            rotationMinutes,
            fallbackTitle:
              typeof parsed.fallbackTitle === 'string' && parsed.fallbackTitle.trim()
                ? parsed.fallbackTitle.trim().slice(0, 80)
                : defaults.fallbackTitle,
            fallbackUrl,
            customChannels,
            updatedAt:
              typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
            updatedBy:
              typeof parsed.updatedBy === 'string' && parsed.updatedBy.trim()
                ? parsed.updatedBy.trim().slice(0, 80)
                : 'Werner Prinz',
          };
        }
      } catch {
        // fall back to default
      }
    }
    const initial = createDefaultLiveTvConfig();
    await store.setMeta(LIVE_TV_META_KEY, JSON.stringify(initial));
    return initial;
  };

  // Multi-Plattform Live-Erkennung (ausschließlich fest erlaubte Plattform-Hosts mit Timeout)
  let nrwRpCacheStreams: ServerNrwRpLiveStream[] = [];
  let nrwRpCacheFetchedAt = 0;
  let nrwRpInflightPromise: Promise<ServerNrwRpLiveStream[]> | null = null;
  const NRW_RP_CACHE_TTL_MS = 45 * 1000;

  const parseViewerCountFromText = (raw: string): number => {
    const cleaned = raw.replace(/\./g, '').replace(/,/g, '');
    const m = cleaned.match(/(\d+)/);
    return m ? Number(m[1]) || 0 : 0;
  };

  // 1. Twitch Live-Suche (GTA V + NRW RP Tags / Titel)
  const queryTwitchGtaTag = async (
    tagName: string,
    limit: number,
    requireTitleOrTagRegex: boolean
  ): Promise<ServerNrwRpLiveStream[]> => {
    try {
      const gqlQuery = `query($tag: String!, $first: Int!) {
        game(name: "Grand Theft Auto V") {
          streams(first: $first, options: { freeformTags: [$tag] }) {
            edges {
              node {
                id
                title
                viewersCount
                broadcaster {
                  login
                  displayName
                }
                freeformTags {
                  name
                }
              }
            }
          }
        }
      }`;
      const res = await fetch(TWITCH_GQL_ENDPOINT, {
        method: 'POST',
        headers: {
          'Client-ID': TWITCH_PUBLIC_CLIENT_ID,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: gqlQuery,
          variables: { tag: tagName, first: limit },
        }),
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as {
        data?: {
          game?: {
            streams?: {
              edges?: Array<{
                node?: {
                  id?: string;
                  title?: string;
                  viewersCount?: number;
                  broadcaster?: { login?: string; displayName?: string };
                  freeformTags?: Array<{ name?: string }>;
                };
              }>;
            };
          };
        };
      };
      const edges = payload?.data?.game?.streams?.edges || [];
      const results: ServerNrwRpLiveStream[] = [];

      for (const edge of edges) {
        const node = edge?.node;
        const login = String(node?.broadcaster?.login || '').trim().toLowerCase();
        if (!login || !/^[a-z0-9_]{2,32}$/.test(login)) continue;

        const displayName = String(node?.broadcaster?.displayName || login).trim().slice(0, 60);
        const title = String(node?.title || '').trim().slice(0, 140);
        const tagText = Array.isArray(node?.freeformTags)
          ? node!.freeformTags!.map((t) => String(t?.name || '')).join(' ')
          : '';
        const combined = `${title} ${displayName} ${tagText}`;

        if (requireTitleOrTagRegex && !NRW_RP_MATCH_REGEX.test(combined)) {
          continue;
        }

        results.push({
          id: String(node?.id || login).slice(0, 64),
          key: `twitch:${login}`,
          platform: 'twitch',
          channelKey: login,
          displayName,
          title: title || `GTA NRW RP Live · ${displayName}`,
          viewersCount:
            typeof node?.viewersCount === 'number' && Number.isFinite(node.viewersCount)
              ? Math.max(0, Math.round(node.viewersCount))
              : 0,
          streamUrl: `https://www.twitch.tv/${login}`,
        });
      }
      return results;
    } catch {
      return [];
    }
  };

  // 2. YouTube Live-Suche (sp=EgJAAQ%253D%253D = offizieller YouTube Live-Filter)
  const queryYouTubeLiveNrwRp = async (searchQuery: string): Promise<ServerNrwRpLiveStream[]> => {
    try {
      const targetUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
        searchQuery
      )}&sp=EgJAAQ%253D%253D`;
      const res = await fetch(targetUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Accept-Language': 'de-DE,de;q=0.9',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return [];
      const html = await res.text();
      const m = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
      if (!m) return [];
      const data = JSON.parse(m[1]) as unknown;
      const results: ServerNrwRpLiveStream[] = [];
      const seen = new Set<string>();

      const walk = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        const rec = node as Record<string, unknown>;
        if (rec.videoRenderer && typeof rec.videoRenderer === 'object') {
          const v = rec.videoRenderer as Record<string, unknown>;
          const videoId = typeof v.videoId === 'string' ? v.videoId.trim() : '';
          if (videoId && /^[a-zA-Z0-9_-]{11}$/.test(videoId) && !seen.has(videoId)) {
            const titleRuns = (v.title as { runs?: Array<{ text?: string }> } | undefined)?.runs;
            const title = Array.isArray(titleRuns)
              ? titleRuns.map((r) => String(r?.text || '')).join('').trim()
              : '';
            const ownerRuns = (v.ownerText as { runs?: Array<{ text?: string }> } | undefined)?.runs;
            const channel = Array.isArray(ownerRuns)
              ? ownerRuns.map((r) => String(r?.text || '')).join('').trim()
              : 'YouTube Live';
            const badgesStr = JSON.stringify(v.badges || []) + JSON.stringify(v.thumbnailOverlays || []);
            const viewRuns = (v.viewCountText as { runs?: Array<{ text?: string }>; simpleText?: string } | undefined);
            const viewText = Array.isArray(viewRuns?.runs)
              ? viewRuns!.runs!.map((r) => String(r?.text || '')).join('')
              : String(viewRuns?.simpleText || '');

            const isLive =
              /"style":"LIVE"|BADGE_STYLE_TYPE_LIVE_NOW|watching|Zuschauer/i.test(
                `${badgesStr} ${viewText}`
              ) && !/Premiere|geplant|Upcoming/i.test(`${badgesStr} ${viewText}`);

            if (isLive && NRW_RP_MATCH_REGEX.test(`${title} ${channel}`)) {
              seen.add(videoId);
              results.push({
                id: `yt_${videoId}`,
                key: `youtube:${videoId}`,
                platform: 'youtube',
                channelKey: videoId,
                displayName: channel.slice(0, 60) || 'YouTube Live',
                title: title.slice(0, 140) || `GTA NRW RP Live · ${channel}`,
                viewersCount: parseViewerCountFromText(viewText),
                streamUrl: `https://www.youtube.com/watch?v=${videoId}`,
                embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&mute=1&playsinline=1&rel=0`,
              });
            }
          }
        }
        for (const val of Object.values(rec)) {
          if (val && typeof val === 'object') walk(val);
        }
      };
      walk(data);
      return results;
    } catch {
      return [];
    }
  };

  // 3. Kick Live-Suche (GTA V Livestreams, gefiltert auf NRW RP)
  const queryKickLiveNrwRp = async (languageFilter?: string): Promise<ServerNrwRpLiveStream[]> => {
    try {
      const qs = languageFilter
        ? `limit=100&subcategory=grand-theft-auto-v&language=${encodeURIComponent(languageFilter)}`
        : 'limit=100&subcategory=grand-theft-auto-v';
      const res = await fetch(`https://kick.com/stream/livestreams/de?${qs}`, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return [];
      const payload = (await res.json()) as {
        data?: Array<{
          id?: number | string;
          session_title?: string;
          is_live?: boolean;
          viewer_count?: number;
          viewers?: number;
          tags?: string[];
          channel?: {
            slug?: string;
            user?: { username?: string };
          };
        }>;
      };
      const items = Array.isArray(payload?.data) ? payload.data : [];
      const results: ServerNrwRpLiveStream[] = [];

      for (const item of items) {
        if (!item?.is_live) continue;
        const slug = String(item.channel?.slug || '').trim().toLowerCase();
        if (!slug || !/^[a-z0-9_-]{2,40}$/.test(slug)) continue;

        const displayName = String(item.channel?.user?.username || slug).trim().slice(0, 60);
        const title = String(item.session_title || '').trim().slice(0, 140);
        const tagsStr = Array.isArray(item.tags) ? item.tags.join(' ') : '';
        if (!NRW_RP_MATCH_REGEX.test(`${title} ${displayName} ${slug} ${tagsStr}`)) {
          continue;
        }

        const viewers =
          typeof item.viewer_count === 'number'
            ? item.viewer_count
            : typeof item.viewers === 'number'
            ? item.viewers
            : 0;

        results.push({
          id: `kick_${String(item.id || slug).slice(0, 48)}`,
          key: `kick:${slug}`,
          platform: 'kick',
          channelKey: slug,
          displayName,
          title: title || `GTA NRW RP Live · ${displayName}`,
          viewersCount: Math.max(0, Math.round(viewers)),
          streamUrl: `https://kick.com/${slug}`,
          embedUrl: `https://player.kick.com/${encodeURIComponent(slug)}?autoplay=true&muted=true`,
        });
      }
      return results;
    } catch {
      return [];
    }
  };

  // 4. Live-Check für vom Inhaber hinterlegte GTA NRW RP Kanäle (TikTok, YouTube, Kick, Twitch, Trovo, etc.)
  const checkCustomWatchChannelLive = async (
    channel: ServerLiveTvWatchChannel
  ): Promise<ServerNrwRpLiveStream | null> => {
    if (!isSafeExternalClipUrl(channel.url)) return null;
    const meta = detectMultiPlatformMeta(channel.url);

    try {
      if (meta.platform === 'twitch' && /^[a-z0-9_]{2,32}$/.test(meta.channelKey)) {
        const res = await fetch(TWITCH_GQL_ENDPOINT, {
          method: 'POST',
          headers: {
            'Client-ID': TWITCH_PUBLIC_CLIENT_ID,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            query: `query($login: String!) { user(login: $login) { login displayName stream { id title viewersCount } } }`,
            variables: { login: meta.channelKey },
          }),
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return null;
        const j = (await res.json()) as {
          data?: {
            user?: {
              login?: string;
              displayName?: string;
              stream?: { id?: string; title?: string; viewersCount?: number } | null;
            };
          };
        };
        const st = j?.data?.user?.stream;
        if (!st) return null;
        return {
          id: String(st.id || meta.channelKey),
          key: `twitch:${meta.channelKey}`,
          platform: 'twitch',
          channelKey: meta.channelKey,
          displayName: j?.data?.user?.displayName || channel.label || meta.channelKey,
          title: String(st.title || channel.label || 'GTA NRW RP Live').slice(0, 140),
          viewersCount: Number(st.viewersCount) || 0,
          streamUrl: `https://www.twitch.tv/${meta.channelKey}`,
        };
      }

      if (meta.platform === 'youtube') {
        const handleMatch = channel.url.match(/youtube\.com\/(@[a-zA-Z0-9._-]+)/i);
        const directIdMatch =
          channel.url.match(/[?&]v=([a-zA-Z0-9_-]{11})/) ||
          channel.url.match(/(?:youtu\.be\/|youtube\.com\/(?:live|embed|shorts)\/)([a-zA-Z0-9_-]{11})/);
        if (directIdMatch) {
          const vid = directIdMatch[1];
          const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`, {
            headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'de-DE,de;q=0.9' },
            signal: AbortSignal.timeout(5000),
          });
          if (!res.ok) return null;
          const html = await res.text();
          if (!html.includes('"isLive":true')) return null;
          return {
            id: `yt_${vid}`,
            key: `youtube:${vid}`,
            platform: 'youtube',
            channelKey: vid,
            displayName: channel.label || 'YouTube Live',
            title: channel.label || 'GTA NRW RP Live (YouTube)',
            viewersCount: 0,
            streamUrl: `https://www.youtube.com/watch?v=${vid}`,
            embedUrl: `https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&mute=1&playsinline=1&rel=0`,
          };
        }
        if (handleMatch) {
          const handle = handleMatch[1];
          const res = await fetch(`https://www.youtube.com/${encodeURIComponent(handle)}/live`, {
            headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'de-DE,de;q=0.9' },
            signal: AbortSignal.timeout(5000),
          });
          if (!res.ok) return null;
          const html = await res.text();
          if (!html.includes('"isLive":true')) return null;
          const vidMatch =
            html.match(/"canonicalUrl":"https:\/\/www\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})"/) ||
            html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
          if (!vidMatch) return null;
          const vid = vidMatch[1];
          return {
            id: `yt_${vid}`,
            key: `youtube:${vid}`,
            platform: 'youtube',
            channelKey: vid,
            displayName: channel.label || handle,
            title: channel.label || `GTA NRW RP Live · ${handle}`,
            viewersCount: 0,
            streamUrl: `https://www.youtube.com/watch?v=${vid}`,
            embedUrl: `https://www.youtube-nocookie.com/embed/${vid}?autoplay=1&mute=1&playsinline=1&rel=0`,
          };
        }
        return null;
      }

      if (meta.platform === 'tiktok' && /^@[a-z0-9._-]{2,40}$/.test(meta.channelKey)) {
        const res = await fetch(`https://www.tiktok.com/${encodeURIComponent(meta.channelKey)}/live`, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            'Accept-Language': 'de-DE,de;q=0.9',
          },
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return null;
        const html = await res.text();
        // Status 2 auf TikTok = aktiv live (status 4 = offline)
        const isLive =
          /"status":2\b/.test(html) ||
          (/liveRoom/i.test(html) && /"isLive":true/i.test(html));
        if (!isLive) return null;
        return {
          id: `tt_${meta.channelKey}`,
          key: `tiktok:${meta.channelKey}`,
          platform: 'tiktok',
          channelKey: meta.channelKey,
          displayName: channel.label || meta.channelKey,
          title: channel.label || `GTA NRW RP Live · ${meta.channelKey}`,
          viewersCount: 0,
          streamUrl: `https://www.tiktok.com/${meta.channelKey}/live`,
        };
      }

      if (meta.platform === 'kick' && /^[a-z0-9_-]{2,40}$/.test(meta.channelKey)) {
        const res = await fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(meta.channelKey)}`, {
          headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' },
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return null;
        const j = (await res.json()) as {
          livestream?: { id?: number | string; is_live?: boolean; session_title?: string; viewer_count?: number } | null;
        };
        if (!j?.livestream?.is_live) return null;
        return {
          id: `kick_${String(j.livestream.id || meta.channelKey)}`,
          key: `kick:${meta.channelKey}`,
          platform: 'kick',
          channelKey: meta.channelKey,
          displayName: channel.label || meta.channelKey,
          title: String(j.livestream.session_title || channel.label || 'GTA NRW RP Live').slice(0, 140),
          viewersCount: Number(j.livestream.viewer_count) || 0,
          streamUrl: `https://kick.com/${meta.channelKey}`,
          embedUrl: `https://player.kick.com/${encodeURIComponent(meta.channelKey)}?autoplay=true&muted=true`,
        };
      }

      // Sonstige direkt eingetragene HTTPS-Streams (Trovo, HLS, Facebook, etc.)
      return {
        id: `custom_${channel.id}`,
        key: `${meta.platform}:${channel.id}`,
        platform: meta.platform,
        channelKey: meta.channelKey || channel.id,
        displayName: channel.label || meta.channelLabel,
        title: channel.label || 'GTA NRW RP Live-Stream',
        viewersCount: 0,
        streamUrl: channel.url,
      };
    } catch {
      return null;
    }
  };

  const fetchLiveNrwRpStreams = async (
    config: ServerLiveTvConfig,
    forceRefresh = false
  ): Promise<ServerNrwRpLiveStream[]> => {
    const now = Date.now();
    if (!forceRefresh && now - nrwRpCacheFetchedAt < NRW_RP_CACHE_TTL_MS) {
      return nrwRpCacheStreams;
    }
    if (!forceRefresh && nrwRpInflightPromise) {
      return nrwRpInflightPromise;
    }

    const runner = (async () => {
      const [
        twitchNrwRp,
        twitchNrwDashRp,
        twitchNrw,
        twitchDe,
        ytNrwRp,
        ytNrwDash,
        kickDe,
        kickAll,
        customChecked,
        colleagueList,
      ] = await Promise.all([
        queryTwitchGtaTag('NRWRP', 50, false),
        queryTwitchGtaTag('NRW-RP', 50, false),
        queryTwitchGtaTag('NRW', 50, true),
        queryTwitchGtaTag('Deutsch', 100, true),
        queryYouTubeLiveNrwRp('GTA NRW RP'),
        queryYouTubeLiveNrwRp('NRW-RP GTA'),
        queryKickLiveNrwRp('German'),
        queryKickLiveNrwRp(),
        Promise.all((config.customChannels || []).slice(0, 12).map(checkCustomWatchChannelLive)),
        loadColleagueStreams(),
      ]);

      const byKey = new Map<string, ServerNrwRpLiveStream>();
      const pushStream = (item: ServerNrwRpLiveStream | null) => {
        if (!item) return;
        const prev = byKey.get(item.key);
        if (!prev || item.viewersCount > prev.viewersCount) {
          byKey.set(item.key, item);
        }
      };

      for (const batch of [
        twitchNrwRp,
        twitchNrwDashRp,
        twitchNrw,
        twitchDe,
        ytNrwRp,
        ytNrwDash,
        kickDe,
        kickAll,
      ]) {
        for (const item of batch) pushStream(item);
      }
      for (const item of customChecked) pushStream(item);

      // Auch Kollegen-Streams aus dem „Stream“-Tab automatisch mit einbeziehen, wenn sie GTA NRW RP im Titel/Kanal tragen (z. B. TikTok, YouTube, Kick, Twitch)
      for (const cs of colleagueList) {
        if (!NRW_RP_MATCH_REGEX.test(`${cs.title} ${cs.channelLabel} ${cs.streamUrl}`)) continue;
        const meta = detectMultiPlatformMeta(cs.streamUrl);
        pushStream({
          id: `colleague_${cs.id}`,
          key: `${meta.platform}:${meta.channelKey || cs.id}`,
          platform: meta.platform,
          channelKey: meta.channelKey || cs.id,
          displayName: cs.rpName,
          title: cs.title,
          viewersCount: 0,
          streamUrl: cs.streamUrl,
        });
      }

      const list = Array.from(byKey.values()).sort(
        (a, b) => b.viewersCount - a.viewersCount || a.key.localeCompare(b.key)
      );
      nrwRpCacheStreams = list;
      nrwRpCacheFetchedAt = Date.now();
      return list;
    })();

    nrwRpInflightPromise = runner;
    try {
      return await runner;
    } finally {
      if (nrwRpInflightPromise === runner) {
        nrwRpInflightPromise = null;
      }
    }
  };

  const nrwRpRotationState: {
    activeKey: string | null;
    activeStreamId: string | null;
    startedAtMs: number;
    recentKeys: string[];
  } = {
    activeKey: null,
    activeStreamId: null,
    startedAtMs: 0,
    recentKeys: [],
  };

  const resolveNrwRpAutoStatus = async (
    config: ServerLiveTvConfig,
    options?: { forceNext?: boolean; forceRefresh?: boolean }
  ) => {
    const liveStreams = await fetchLiveNrwRpStreams(
      config,
      Boolean(options?.forceRefresh || options?.forceNext)
    );
    const now = Date.now();
    const rotationMs = Math.max(10, config.rotationMinutes || 45) * 60 * 1000;

    if (liveStreams.length === 0) {
      const wasActive = Boolean(nrwRpRotationState.activeKey);
      nrwRpRotationState.activeKey = null;
      nrwRpRotationState.activeStreamId = null;
      nrwRpRotationState.startedAtMs = now;
      if (wasActive) {
        broadcastEvent({ type: 'live_tv:updated' });
      }
      return {
        mode: 'ntv_fallback' as const,
        rotationMinutes: config.rotationMinutes,
        activeStream: null,
        startedAtMs: now,
        nextRotationAtMs: now + 60 * 1000,
        availableStreams: [],
        fallbackTitle: config.fallbackTitle,
        fallbackUrl: config.fallbackUrl,
        checkedAt: new Date(now).toISOString(),
      };
    }

    const currentLive = nrwRpRotationState.activeKey
      ? liveStreams.find((s) => s.key === nrwRpRotationState.activeKey) || null
      : null;

    const streamEnded =
      !currentLive ||
      (nrwRpRotationState.activeStreamId !== null &&
        currentLive.id !== nrwRpRotationState.activeStreamId);
    const rotationDue =
      nrwRpRotationState.startedAtMs > 0 && now - nrwRpRotationState.startedAtMs >= rotationMs;

    let chosen = currentLive;

    if (!chosen || streamEnded || rotationDue || options?.forceNext) {
      const previousKey = nrwRpRotationState.activeKey;
      const otherStreams = liveStreams.filter((s) => s.key !== previousKey);
      let candidates = otherStreams.filter(
        (s) => !nrwRpRotationState.recentKeys.includes(s.key)
      );
      if (candidates.length === 0) {
        nrwRpRotationState.recentKeys = previousKey ? [previousKey] : [];
        candidates = otherStreams.length > 0 ? otherStreams : liveStreams;
      }
      chosen = candidates[0] || liveStreams[0];

      const switchedStream = chosen.key !== previousKey || streamEnded;
      nrwRpRotationState.activeKey = chosen.key;
      nrwRpRotationState.activeStreamId = chosen.id;
      nrwRpRotationState.startedAtMs = now;
      if (!nrwRpRotationState.recentKeys.includes(chosen.key)) {
        nrwRpRotationState.recentKeys.push(chosen.key);
        if (nrwRpRotationState.recentKeys.length > 40) {
          nrwRpRotationState.recentKeys.shift();
        }
      }
      if (switchedStream && (options?.forceNext || previousKey !== null)) {
        broadcastEvent({ type: 'live_tv:updated' });
      }
    }

    return {
      mode: 'nrw_rp' as const,
      rotationMinutes: config.rotationMinutes,
      activeStream: chosen,
      startedAtMs: nrwRpRotationState.startedAtMs,
      nextRotationAtMs: nrwRpRotationState.startedAtMs + rotationMs,
      availableStreams: liveStreams.slice(0, 18),
      fallbackTitle: config.fallbackTitle,
      fallbackUrl: config.fallbackUrl,
      checkedAt: new Date(now).toISOString(),
    };
  };

  app.get('/api/live-tv', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const liveTv = await loadLiveTvConfig();
      const forceRefresh = req.query.refresh === '1';
      const autoStatus = await resolveNrwRpAutoStatus(liveTv, { forceRefresh });
      const canEdit = Boolean(
        req.rpUser && !req.rpUser.isTemporary && isOwnerRole(req.rpUser.role)
      );
      res.json({ liveTv, autoStatus, canEdit });
    } catch (error) {
      console.error('Live-TV load error:', error);
      res.status(500).json({ error: 'Wach-TV konnte nicht geladen werden.' });
    }
  });

  app.post(
    '/api/live-tv/next',
    requireRpAuth,
    requireRpOwner,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const liveTv = await loadLiveTvConfig();
        const autoStatus = await resolveNrwRpAutoStatus(liveTv, {
          forceNext: true,
          forceRefresh: true,
        });
        res.json({ ok: true, liveTv, autoStatus, canEdit: true });
      } catch (error) {
        console.error('Live-TV next stream error:', error);
        res.status(500).json({ error: 'Stream-Wechsel fehlgeschlagen.' });
      }
    }
  );

  app.put(
    '/api/live-tv',
    requireRpAuth,
    requireRpOwner,
    async (req: AuthedRequest, res: Response) => {
      try {
        const owner = req.rpUser!;
        const body = (req.body || {}) as Record<string, unknown>;
        let validationError = '';

        const liveTv = await withLiveTvLock(async () => {
          const current = await loadLiveTvConfig();
          const next: ServerLiveTvConfig = { ...current };

          if (typeof body.enabled === 'boolean') {
            next.enabled = body.enabled;
          }
          if (typeof body.stationBannerTitle === 'string') {
            const t = body.stationBannerTitle.trim().slice(0, 80);
            next.stationBannerTitle = t || 'BF & UKK Wach-TV · GTA NRW RP Live';
          }
          if (typeof body.rotationMinutes === 'number' && Number.isFinite(body.rotationMinutes)) {
            const mins = Math.round(body.rotationMinutes);
            if (mins < 10 || mins > 180) {
              validationError = 'Das Wechsel-Intervall muss zwischen 10 und 180 Minuten liegen.';
              return current;
            }
            next.rotationMinutes = mins;
          }
          if (typeof body.fallbackTitle === 'string') {
            next.fallbackTitle = body.fallbackTitle.trim().slice(0, 80) || 'n-tv Live';
          }
          if (typeof body.fallbackUrl === 'string') {
            const urlTrimmed = body.fallbackUrl.trim().slice(0, 500);
            if (!urlTrimmed || !isSafeExternalClipUrl(urlTrimmed)) {
              validationError = 'Bitte gib für den Fallback-Sender (n-tv) einen gültigen HTTPS-Link ein.';
              return current;
            }
            next.fallbackUrl = urlTrimmed;
          }
          if (Array.isArray(body.customChannels)) {
            const cleaned: ServerLiveTvWatchChannel[] = [];
            for (let i = 0; i < Math.min(body.customChannels.length, 30); i++) {
              const rawCh = (body.customChannels[i] || {}) as Record<string, unknown>;
              const url = typeof rawCh.url === 'string' ? rawCh.url.trim().slice(0, 500) : '';
              const label = typeof rawCh.label === 'string' ? rawCh.label.trim().slice(0, 80) : '';
              if (!url || !isSafeExternalClipUrl(url)) {
                validationError = `Zusatz-Kanal #${i + 1}: Bitte gib einen gültigen HTTPS-Link an (z. B. TikTok, YouTube, Kick, Twitch).`;
                return current;
              }
              const meta = detectMultiPlatformMeta(url);
              cleaned.push({
                id:
                  typeof rawCh.id === 'string' && rawCh.id.trim()
                    ? rawCh.id.trim().slice(0, 48)
                    : `ch_${Date.now()}_${i}`,
                label: label || meta.channelLabel,
                url,
                platform: meta.platform,
              });
            }
            next.customChannels = cleaned;
          }

          next.updatedAt = new Date().toISOString();
          next.updatedBy = owner.rpName;
          const store = await ensureStore();
          await store.setMeta(LIVE_TV_META_KEY, JSON.stringify(next));
          broadcastEvent({ type: 'live_tv:updated' });
          return next;
        });

        if (validationError) {
          res.status(400).json({ error: validationError });
          return;
        }
        const autoStatus = await resolveNrwRpAutoStatus(liveTv, { forceRefresh: true });
        res.json({ ok: true, liveTv, autoStatus, canEdit: true });
      } catch (error) {
        console.error('Live-TV save error:', error);
        res.status(500).json({ error: 'Wach-TV Einstellungen konnten nicht gespeichert werden.' });
      }
    }
  );

  // ============================================================
  // Kollegen-Streams (BF & UKK Stream-Verzeichnis & Multi-Viewer)
  // ============================================================

  const COLLEAGUE_STREAMS_META_KEY = 'portal_colleague_streams_v1';
  let colleagueStreamsWriteQueue: Promise<void> = Promise.resolve();
  const withColleagueStreamsLock = async <T,>(fn: () => Promise<T>): Promise<T> => {
    const prev = colleagueStreamsWriteQueue;
    let release!: () => void;
    colleagueStreamsWriteQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  type ServerColleagueStreamPlatform = ServerNrwRpPlatform;
  interface ServerColleagueStreamEntry {
    id: string;
    userId: string;
    rpName: string;
    rank: string;
    org: UserOrg;
    title: string;
    streamUrl: string;
    platform: ServerColleagueStreamPlatform;
    channelLabel: string;
    updatedAt: string;
  }

  const detectServerColleagueStreamMeta = (
    rawUrl: string
  ): { platform: ServerColleagueStreamPlatform; channelLabel: string } => {
    const meta = detectMultiPlatformMeta(rawUrl);
    return { platform: meta.platform, channelLabel: meta.channelLabel };
  };

  const loadColleagueStreams = async (): Promise<ServerColleagueStreamEntry[]> => {
    const store = await ensureStore();
    const raw = await store.getMeta(COLLEAGUE_STREAMS_META_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item): item is ServerColleagueStreamEntry => {
          if (!item || typeof item !== 'object') return false;
          const rec = item as Record<string, unknown>;
          return (
            typeof rec.id === 'string' &&
            typeof rec.userId === 'string' &&
            typeof rec.streamUrl === 'string' &&
            isSafeExternalClipUrl(rec.streamUrl)
          );
        })
        .slice(0, 80);
    } catch {
      return [];
    }
  };

  app.get('/api/colleague-streams', requireRpAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const streams = await loadColleagueStreams();
      res.json({ streams });
    } catch (error) {
      console.error('Colleague streams load error:', error);
      res.status(500).json({ error: 'Kollegen-Streams konnten nicht geladen werden.' });
    }
  });

  app.post('/api/colleague-streams', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const user = req.rpUser!;
      if (user.isTemporary) {
        res.status(403).json({
          error: 'Temporäre Bewerber-Konten können keinen eigenen Stream eintragen.',
        });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const rawUrl = typeof body.streamUrl === 'string' ? body.streamUrl.trim().slice(0, 500) : '';
      const rawTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 110) : '';

      if (!rawUrl || !isSafeExternalClipUrl(rawUrl)) {
        res.status(400).json({
          error:
            'Bitte kopiere einen gültigen HTTPS-Stream-Link ein (z. B. Twitch, YouTube Live, Kick, TikTok oder .m3u8).',
        });
        return;
      }

      const meta = detectServerColleagueStreamMeta(rawUrl);

      const streams = await withColleagueStreamsLock(async () => {
        const current = await loadColleagueStreams();
        const existingIdx = current.findIndex((s) => s.userId === user.id);
        const entry: ServerColleagueStreamEntry = {
          id: existingIdx >= 0 ? current[existingIdx].id : `stream_${crypto.randomBytes(6).toString('hex')}`,
          userId: user.id,
          rpName: user.rpName,
          rank: user.rank || '',
          org: normalizeUserOrg(user.org),
          title: rawTitle || `Live-Stream von ${user.rpName}`,
          streamUrl: rawUrl,
          platform: meta.platform,
          channelLabel: meta.channelLabel,
          updatedAt: new Date().toISOString(),
        };

        const next =
          existingIdx >= 0
            ? [entry, ...current.filter((_, idx) => idx !== existingIdx)]
            : [entry, ...current].slice(0, 80);

        const store = await ensureStore();
        await store.setMeta(COLLEAGUE_STREAMS_META_KEY, JSON.stringify(next));
        broadcastEvent({ type: 'colleague_streams:updated' });
        return next;
      });

      res.json({ ok: true, streams });
    } catch (error) {
      console.error('Colleague streams save error:', error);
      res.status(500).json({ error: 'Stream konnte nicht gespeichert werden.' });
    }
  });

  app.delete(
    '/api/colleague-streams/:streamId',
    requireRpAuth,
    async (req: AuthedRequest, res: Response) => {
      try {
        const user = req.rpUser!;
        const streamId = String(req.params.streamId || '').trim();
        if (!streamId) {
          res.status(400).json({ error: 'Ungültige Stream-ID.' });
          return;
        }

        let errStatus = 0;
        let errMessage = '';

        const streams = await withColleagueStreamsLock(async () => {
          const current = await loadColleagueStreams();
          const target = current.find((s) => s.id === streamId);
          if (!target) {
            errStatus = 404;
            errMessage = 'Stream nicht gefunden.';
            return current;
          }
          const canDelete =
            target.userId === user.id || (!user.isTemporary && isAdminOrHigher(user.role));
          if (!canDelete) {
            errStatus = 403;
            errMessage = 'Du kannst nur deinen eigenen Stream entfernen.';
            return current;
          }

          const next = current.filter((s) => s.id !== streamId);
          const store = await ensureStore();
          await store.setMeta(COLLEAGUE_STREAMS_META_KEY, JSON.stringify(next));
          broadcastEvent({ type: 'colleague_streams:updated' });
          return next;
        });

        if (errStatus) {
          res.status(errStatus).json({ error: errMessage });
          return;
        }
        res.json({ ok: true, streams });
      } catch (error) {
        console.error('Colleague streams delete error:', error);
        res.status(500).json({ error: 'Stream konnte nicht entfernt werden.' });
      }
    }
  );

  // ============================================================
  // Prüfungen & Auswertung (Abnahme für alle, Auswertung nur Admin & SG 1)
  // ============================================================

  let examsWriteQueue: Promise<void> = Promise.resolve();
  const withExamsLock = async <T,>(fn: () => Promise<T>): Promise<T> => {
    const prev = examsWriteQueue;
    let release!: () => void;
    examsWriteQueue = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const loadExams = async (): Promise<ExamDefinition[]> => {
    const store = await ensureStore();
    const raw = await store.getMeta(EXAMS_DEF_META_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as ExamDefinition[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          let changed = false;
          const normalized = parsed.map((ex) => {
            if (isApplicantExamDef(ex)) {
              const expectedTrack = getApplicantExamTrack(ex) || 'dual';
              const needsCleanup =
                !ex.isApplicantExam ||
                ex.deliveryMode !== 'native' ||
                ex.applicantTrack !== expectedTrack ||
                Boolean(ex.googleFormUrl);
              if (needsCleanup) {
                changed = true;
                const { googleFormUrl: _removedUrl, ...rest } = ex;
                void _removedUrl;
                return {
                  ...rest,
                  isApplicantExam: true,
                  applicantTrack: expectedTrack,
                  deliveryMode: 'native' as const,
                };
              }
            }
            return ex;
          });
          if (!normalized.some((ex) => ex.id === APPLICANT_EXAM_ID || getApplicantExamTrack(ex) === 'dual')) {
            normalized.unshift(createDefaultApplicantExam());
            changed = true;
          }
          if (!normalized.some((ex) => ex.id === APPLICANT_EXAM_RD_ID || getApplicantExamTrack(ex) === 'rettungsdienst')) {
            const bfIdx = normalized.findIndex(
              (ex) => ex.id === APPLICANT_EXAM_ID || getApplicantExamTrack(ex) === 'dual'
            );
            if (bfIdx >= 0) {
              normalized.splice(bfIdx + 1, 0, createDefaultApplicantRdExam());
            } else {
              normalized.unshift(createDefaultApplicantRdExam());
            }
            changed = true;
          }
          if (changed) {
            await store.setMeta(EXAMS_DEF_META_KEY, JSON.stringify(normalized));
          }
          return normalized;
        }
      } catch {
        // fall through
      }
    }
    const defaults = createDefaultExams();
    await store.setMeta(EXAMS_DEF_META_KEY, JSON.stringify(defaults));
    return defaults;
  };

  const saveExams = async (exams: ExamDefinition[]) => {
    const store = await ensureStore();
    await store.setMeta(EXAMS_DEF_META_KEY, JSON.stringify(exams));
    broadcastEvent({ type: 'exams:updated' });
  };

  const loadExamSubmissions = async (): Promise<ExamSubmission[]> => {
    const store = await ensureStore();
    const raw = await store.getMeta(EXAMS_SUBMISSIONS_META_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as ExamSubmission[];
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // fall through
      }
    }
    return [];
  };

  const saveExamSubmissions = async (subs: ExamSubmission[]) => {
    const store = await ensureStore();
    await store.setMeta(EXAMS_SUBMISSIONS_META_KEY, JSON.stringify(subs.slice(0, 500)));
    broadcastEvent({ type: 'exams:updated' });
  };

  const stripAnswerKeys = (exam: ExamDefinition): ExamDefinition => ({
    ...exam,
    questions: exam.questions.map((q) => {
      const {
        correctOptionIndex: _c,
        correctOptionIndices: _cm,
        sampleAnswer: _s,
        ...publicQ
      } = q;
      return publicQ;
    }),
  });

  const sanitizeExamQuestions = (rawQuestions: unknown): ExamQuestion[] => {
    if (!Array.isArray(rawQuestions)) return [];
    const result: ExamQuestion[] = [];
    for (const raw of rawQuestions.slice(0, 60)) {
      if (!raw || typeof raw !== 'object') continue;
      const q = raw as Record<string, unknown>;
      const prompt = typeof q.prompt === 'string' ? q.prompt.trim().slice(0, 400) : '';
      if (!prompt) continue;
      const type =
        q.type === 'single_choice' ||
        q.type === 'multiple_choice' ||
        q.type === 'long_text' ||
        q.type === 'short_text'
          ? q.type
          : 'short_text';
      const maxPointsRaw = Number(q.maxPoints);
      const maxPoints = Number.isFinite(maxPointsRaw)
        ? Math.max(0, Math.min(100, Math.round(maxPointsRaw * 2) / 2))
        : 2;
      const isChoiceType = type === 'single_choice' || type === 'multiple_choice';
      const options =
        isChoiceType && Array.isArray(q.options)
          ? q.options
              .map((o) => (typeof o === 'string' ? o.trim().slice(0, 200) : ''))
              .filter(Boolean)
              .slice(0, 12)
          : undefined;
      const rawCorrectIdx = Number(q.correctOptionIndex);
      const correctOptionIndex =
        type === 'single_choice' &&
        options &&
        Number.isInteger(rawCorrectIdx) &&
        rawCorrectIdx >= 0 &&
        rawCorrectIdx < options.length
          ? rawCorrectIdx
          : undefined;

      const correctOptionIndices =
        type === 'multiple_choice' && options && Array.isArray(q.correctOptionIndices)
          ? Array.from(
              new Set(
                q.correctOptionIndices
                  .map((v) => Number(v))
                  .filter((n) => Number.isInteger(n) && n >= 0 && n < options.length)
              )
            ).sort((a, b) => a - b)
          : undefined;

      result.push({
        id:
          typeof q.id === 'string' && q.id.trim()
            ? q.id.trim().slice(0, 64)
            : `q_${crypto.randomBytes(5).toString('hex')}`,
        prompt,
        type,
        required: q.required !== false,
        maxPoints,
        options,
        correctOptionIndex,
        correctOptionIndices,
        sampleAnswer:
          typeof q.sampleAnswer === 'string' ? q.sampleAnswer.trim().slice(0, 600) : undefined,
        isIdentifierField: Boolean(q.isIdentifierField),
      });
    }
    return result;
  };

  interface ParsedGoogleFormUrl {
    formId: string;
    isPublished: boolean;
    viewformUrl: string;
    embedUrl: string;
  }

  const parseSafeGoogleFormUrl = (rawUrl: unknown): ParsedGoogleFormUrl | null => {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.length > 600) return null;
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'docs.google.com') {
      return null;
    }
    const match = /^\/forms\/d\/(e\/)?([a-zA-Z0-9_-]{10,120})(?:\/(?:viewform|edit|prefill|formResponse)?)?\/?$/.exec(
      parsed.pathname
    );
    if (!match) return null;
    const isPublished = Boolean(match[1]);
    const formId = match[2];
    const base = isPublished
      ? `https://docs.google.com/forms/d/e/${formId}/viewform`
      : `https://docs.google.com/forms/d/${formId}/viewform`;
    return {
      formId,
      isPublished,
      viewformUrl: base,
      embedUrl: `${base}?embedded=true`,
    };
  };

  const fetchGoogleFormHtmlSafely = async (
    initialUrl: string
  ): Promise<{ ok: true; html: string } | { ok: false; status: number; error: string }> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      let currentUrl = initialUrl;
      for (let hop = 0; hop < 3; hop += 1) {
        const res = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; BFKoelnExamImporter/1.0)',
            Accept: 'text/html,application/xhtml+xml',
          },
        });

        if (res.status >= 300 && res.status < 400) {
          const location = res.headers.get('location') || '';
          let nextParsed: URL;
          try {
            nextParsed = new URL(location, currentUrl);
          } catch {
            return {
              ok: false,
              status: 400,
              error: 'Ungültige Weiterleitung des Google-Formulars.',
            };
          }
          if (nextParsed.hostname === 'accounts.google.com') {
            return {
              ok: false,
              status: 400,
              error:
                'Dieses Google Formular verlangt eine Google-Anmeldung und kann nicht automatisch ausgelesen werden. Stelle das Formular in Google Forms auf öffentlich („Jeder mit dem Link“) oder binde es unten direkt als Google-Formular ein.',
            };
          }
          const validatedNext = parseSafeGoogleFormUrl(nextParsed.toString());
          if (!validatedNext) {
            return {
              ok: false,
              status: 400,
              error: 'Das Formular leitet auf eine nicht unterstützte Adresse weiter.',
            };
          }
          currentUrl = validatedNext.viewformUrl;
          continue;
        }

        if (!res.ok) {
          return {
            ok: false,
            status: 400,
            error: `Google Formular konnte nicht abgerufen werden (HTTP ${res.status}). Bitte prüfe, ob der Link korrekt und öffentlich freigegeben ist.`,
          };
        }

        const reader = res.body?.getReader();
        if (!reader) {
          const text = await res.text();
          return { ok: true, html: text.slice(0, 2 * 1024 * 1024) };
        }
        const chunks: Uint8Array[] = [];
        let total = 0;
        const maxBytes = 2 * 1024 * 1024;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            total += value.byteLength;
            if (total > maxBytes) {
              await reader.cancel();
              return {
                ok: false,
                status: 400,
                error: 'Das Google Formular ist zu groß zum automatischen Einlesen.',
              };
            }
            chunks.push(value);
          }
        }
        const html = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
        return { ok: true, html };
      }
      return {
        ok: false,
        status: 400,
        error: 'Zu viele Weiterleitungen beim Abrufen des Google Formulars.',
      };
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      return {
        ok: false,
        status: 504,
        error: aborted
          ? 'Zeitüberschreitung beim Abrufen des Google Formulars.'
          : 'Google Formular konnte aktuell nicht erreicht werden.',
      };
    } finally {
      clearTimeout(timeout);
    }
  };

  app.post(
    '/api/exams/import-google-form',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as { url?: unknown };
        const parsedUrl = parseSafeGoogleFormUrl(body.url);
        if (!parsedUrl) {
          res.status(400).json({
            error:
              'Bitte gib einen gültigen Google-Forms-Link ein (z. B. https://docs.google.com/forms/d/…/edit oder /viewform).',
          });
          return;
        }

        const fetched = await fetchGoogleFormHtmlSafely(parsedUrl.viewformUrl);
        if (!fetched.ok) {
          res.status(fetched.status).json({ error: fetched.error });
          return;
        }

        const dataMatch = /FB_PUBLIC_LOAD_DATA_\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/.exec(
          fetched.html
        );
        if (!dataMatch) {
          res.status(400).json({
            error:
              'Die Fragen konnten nicht automatisch ausgelesen werden (möglicherweise ist das Formular privat oder erfordert Login). Du kannst das Formular stattdessen unten direkt als Google-Forms-Einbettung speichern.',
          });
          return;
        }

        let loadData: unknown;
        try {
          loadData = JSON.parse(dataMatch[1]);
        } catch {
          res.status(400).json({
            error: 'Google-Forms-Datenstruktur konnte nicht verarbeitet werden.',
          });
          return;
        }

        const rootArr = Array.isArray(loadData) ? loadData : [];
        const formMeta = Array.isArray(rootArr[1]) ? rootArr[1] : [];
        const rawDescription = typeof formMeta[0] === 'string' ? formMeta[0].trim() : '';
        const rawTitle =
          (typeof formMeta[8] === 'string' && formMeta[8].trim()) ||
          (typeof rootArr[3] === 'string' && rootArr[3].trim()) ||
          'Importierte Google-Forms-Prüfung';
        const rawItems = Array.isArray(formMeta[1]) ? formMeta[1] : [];

        // Auto-detect duration & pass percentage from description if present
        const durMatch = /(\d{1,3})\s*(?:Minuten|Min\.)/i.exec(rawDescription);
        const durationMinutes = durMatch
          ? Math.max(5, Math.min(180, Number(durMatch[1])))
          : 45;
        const passMatch = /(\d{1,3})\s*%/i.exec(rawDescription);
        const passPercentage = passMatch
          ? Math.max(10, Math.min(100, Number(passMatch[1])))
          : 50;

        // First non-empty line of description often serves well as subtitle
        const descLines = rawDescription
          .split(/\r?\n/)
          .map((l) => l.replace(/^[^\p{L}\p{N}]+/u, '').trim())
          .filter(Boolean);
        const subtitle =
          descLines[0] && descLines[0].length <= 80
            ? descLines[0]
            : 'Importiert aus Google Forms';

        const importedQuestions: ExamQuestion[] = [];
        let idx = 0;

        for (const item of rawItems) {
          if (!Array.isArray(item) || importedQuestions.length >= 60) continue;
          const promptRaw = typeof item[1] === 'string' ? item[1].trim() : '';
          const helpDesc = typeof item[2] === 'string' ? item[2].trim() : '';
          const qTypeCode = typeof item[3] === 'number' ? item[3] : -1;

          // Skip non-question items (6 = Image, 8 = Section header, 11 = Video)
          if (!promptRaw || qTypeCode === 6 || qTypeCode === 8 || qTypeCode === 11) continue;

          const entryArr = Array.isArray(item[4]) && Array.isArray(item[4][0]) ? item[4][0] : [];
          const rawChoices = Array.isArray(entryArr[1]) ? entryArr[1] : [];
          const choiceLabels = rawChoices
            .map((c) => (Array.isArray(c) && typeof c[0] === 'string' ? c[0].trim() : ''))
            .filter(Boolean)
            .slice(0, 8);
          const isRequired = entryArr[2] === 1 || entryArr[2] === true;

          const isIdentifier =
            /dienstnummer|vor-?\s*und\s*nachname|dein\s+name|^name$|rp[-\s]?name/i.test(promptRaw) &&
            (qTypeCode === 0 || qTypeCode === 1);

          idx += 1;
          let mappedType: ExamQuestion['type'] = 'short_text';
          let promptText = helpDesc ? `${promptRaw} (${helpDesc})` : promptRaw;
          let options: string[] | undefined;

          if ((qTypeCode === 2 || qTypeCode === 3 || qTypeCode === 5) && choiceLabels.length >= 2) {
            mappedType = 'single_choice';
            options = choiceLabels;
          } else if (qTypeCode === 4 && choiceLabels.length >= 2) {
            mappedType = 'multiple_choice';
            options = choiceLabels;
          } else if (qTypeCode === 1) {
            mappedType = 'long_text';
          } else {
            mappedType = 'short_text';
          }

          importedQuestions.push({
            id: `gf_q_${idx}_${crypto.randomBytes(3).toString('hex')}`,
            prompt: promptText.slice(0, 400),
            type: mappedType,
            required: isRequired || isIdentifier,
            maxPoints: isIdentifier ? 0 : 2,
            options,
            correctOptionIndex: mappedType === 'single_choice' ? 0 : undefined,
            correctOptionIndices: mappedType === 'multiple_choice' ? [0] : undefined,
            sampleAnswer: '',
            isIdentifierField: isIdentifier,
          });
        }

        if (importedQuestions.length === 0) {
          res.status(400).json({
            error:
              'In diesem Google Formular wurden keine importierbaren Fragen gefunden. Du kannst es stattdessen direkt als Google-Forms-Formular einbetten.',
          });
          return;
        }

        res.json({
          imported: {
            title: rawTitle.slice(0, 120),
            subtitle: subtitle.slice(0, 120),
            description: rawDescription.slice(0, 1000),
            durationMinutes,
            passPercentage,
            googleFormUrl: parsedUrl.viewformUrl,
            embedUrl: parsedUrl.embedUrl,
            questions: importedQuestions,
          },
        });
      } catch (error) {
        console.error('Google Form import error:', error);
        res.status(500).json({ error: 'Google Formular konnte nicht importiert werden.' });
      }
    }
  );

  const filterExamsForUser = (
    exams: ExamDefinition[],
    rpUser: AuthedRpUser
  ): ExamDefinition[] => {
    if (rpUser.isTemporary) {
      const userTrack: ApplicantTrack =
        rpUser.applicantTrack || (isRdOrg(rpUser.org) ? 'rettungsdienst' : 'dual');
      return exams
        .filter(
          (e) =>
            e.isActive &&
            isApplicantExamDef(e) &&
            getApplicantExamTrack(e) === userTrack
        )
        .map(stripAnswerKeys);
    }
    if (hasSg1Access(rpUser.role, rpUser.sgMemberships)) {
      return exams;
    }
    if (hasApplicantReviewAccess(rpUser.role, rpUser.sgMemberships)) {
      return exams
        .filter((e) => e.isActive || isApplicantExamDef(e))
        .map((e) => (isApplicantExamDef(e) ? e : stripAnswerKeys(e)));
    }
    return exams.filter((e) => e.isActive).map(stripAnswerKeys);
  };

  app.get(
    '/api/applicant-exam/summary',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const store = await ensureStore();
        const [exams, submissions, rows, tempMap] = await Promise.all([
          loadExams(),
          loadExamSubmissions(),
          store.listAllUsersOrderedByCreated(),
          loadTemporaryAccountsMap(),
        ]);
        const applicantExamIds = new Set(
          exams.filter((e) => isApplicantExamDef(e)).map((e) => e.id)
        );
        applicantExamIds.add(APPLICANT_EXAM_ID);
        applicantExamIds.add(APPLICANT_EXAM_RD_ID);
        const applicantSubs = submissions.filter((s) => applicantExamIds.has(s.examId));
        const pendingCount = applicantSubs.filter((s) => s.status === 'submitted').length;
        const totalSubmittedCount = applicantSubs.length;
        const temporaryAccountsCount = rows.filter((r) => !r.deletedAt && Boolean(tempMap[r.id])).length;
        res.json({
          pendingCount,
          totalSubmittedCount,
          temporaryAccountsCount,
        });
      } catch (error) {
        console.error('Applicant exam summary error:', error);
        res.status(500).json({ error: 'Einstellungstest-Status konnte nicht geladen werden.' });
      }
    }
  );

  app.get('/api/exams', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const exams = await loadExams();
      const visible = filterExamsForUser(exams, req.rpUser!);
      res.json({ exams: visible });
    } catch (error) {
      console.error('Exams load error:', error);
      res.status(500).json({ error: 'Prüfungen konnten nicht geladen werden.' });
    }
  });

  app.post(
    '/api/exams',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
        const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 120) : '';
        const description =
          typeof body.description === 'string' ? body.description.trim().slice(0, 1000) : '';
        const durationRaw = Number(body.durationMinutes);
        const durationMinutes = Number.isFinite(durationRaw)
          ? Math.max(5, Math.min(180, Math.round(durationRaw)))
          : 45;
        const passRaw = Number(body.passPercentage);
        const passPercentage = Number.isFinite(passRaw)
          ? Math.max(10, Math.min(100, Math.round(passRaw)))
          : 50;
        const deliveryMode = body.deliveryMode === 'google_form' ? 'google_form' : 'native';
        const parsedGoogleForm = body.googleFormUrl
          ? parseSafeGoogleFormUrl(body.googleFormUrl)
          : null;
        const questions = sanitizeExamQuestions(body.questions);

        if (title.length < 3) {
          res.status(400).json({ error: 'Prüfungstitel muss mindestens 3 Zeichen lang sein.' });
          return;
        }
        if (deliveryMode === 'google_form') {
          if (!parsedGoogleForm) {
            res.status(400).json({
              error:
                'Bitte gib einen gültigen Google-Forms-Link ein (https://docs.google.com/forms/d/…).',
            });
            return;
          }
        } else if (questions.length === 0) {
          res.status(400).json({ error: 'Mindestens eine Prüfungsfrage ist erforderlich.' });
          return;
        }

        const nowIso = new Date().toISOString();
        const exam: ExamDefinition = {
          id: `exam_${crypto.randomBytes(6).toString('hex')}`,
          title,
          subtitle,
          description,
          durationMinutes,
          passPercentage,
          isActive: body.isActive !== false,
          deliveryMode,
          googleFormUrl: parsedGoogleForm?.viewformUrl,
          questions: deliveryMode === 'google_form' ? [] : questions,
          createdByName: req.rpUser!.rpName,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const exams = await loadExams();
        exams.unshift(exam);
        await saveExams(exams);
        res.status(201).json({ exam, exams });
      } catch (error) {
        console.error('Create exam error:', error);
        res.status(500).json({ error: 'Prüfung konnte nicht angelegt werden.' });
      }
    }
  );

  app.patch(
    '/api/exams/:id',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (req: AuthedRequest, res: Response) => {
      try {
        const examId = String(req.params.id || '').trim();
        const body = (req.body || {}) as Record<string, unknown>;
        const exams = await loadExams();
        const exam = exams.find((e) => e.id === examId);
        if (!exam) {
          res.status(404).json({ error: 'Prüfung nicht gefunden.' });
          return;
        }
        const isApplicant = isApplicantExamDef(exam);
        if (!hasSg1Access(req.rpUser!.role, req.rpUser!.sgMemberships) && !isApplicant) {
          res.status(403).json({
            error:
              'Reguläre Lehrgangsprüfungen dürfen nur von Administratoren und dem SG 1 BF bearbeitet werden.',
          });
          return;
        }
        if (typeof body.title === 'string' && body.title.trim().length >= 3) {
          exam.title = body.title.trim().slice(0, 120);
        }
        if (typeof body.subtitle === 'string') {
          exam.subtitle = body.subtitle.trim().slice(0, 120);
        }
        if (typeof body.description === 'string') {
          exam.description = body.description.trim().slice(0, 1000);
        }
        if (body.durationMinutes !== undefined) {
          const d = Number(body.durationMinutes);
          if (Number.isFinite(d)) exam.durationMinutes = Math.max(5, Math.min(180, Math.round(d)));
        }
        if (body.passPercentage !== undefined) {
          const p = Number(body.passPercentage);
          if (Number.isFinite(p)) exam.passPercentage = Math.max(10, Math.min(100, Math.round(p)));
        }
        if (typeof body.isActive === 'boolean') {
          exam.isActive = body.isActive;
        }
        if (body.deliveryMode === 'native' || body.deliveryMode === 'google_form') {
          exam.deliveryMode = body.deliveryMode;
        }
        if (typeof body.googleFormUrl === 'string') {
          const parsedGf = parseSafeGoogleFormUrl(body.googleFormUrl);
          if (parsedGf) exam.googleFormUrl = parsedGf.viewformUrl;
        }
        if (Array.isArray(body.questions)) {
          const sanitized = sanitizeExamQuestions(body.questions);
          if (sanitized.length > 0) exam.questions = sanitized;
        }
        if (isApplicantExamDef(exam)) {
          exam.isApplicantExam = true;
          exam.applicantTrack = getApplicantExamTrack(exam) || 'dual';
          exam.deliveryMode = 'native';
          delete exam.googleFormUrl;
        }
        exam.updatedAt = new Date().toISOString();
        await saveExams(exams);
        res.json({ exam, exams: filterExamsForUser(exams, req.rpUser!) });
      } catch (error) {
        console.error('Update exam error:', error);
        res.status(500).json({ error: 'Prüfung konnte nicht aktualisiert werden.' });
      }
    }
  );

  app.delete(
    '/api/exams/:id',
    requireRpAuth,
    requireRpAdminOrSg1,
    async (req: AuthedRequest, res: Response) => {
      try {
        const examId = String(req.params.id || '').trim();
        const exams = await loadExams();
        const idx = exams.findIndex((e) => e.id === examId);
        if (idx === -1) {
          res.status(404).json({ error: 'Prüfung nicht gefunden.' });
          return;
        }
        if (isApplicantExamDef(exams[idx])) {
          res.status(400).json({
            error:
              'Der Einstellungstest kann nicht gelöscht werden, da er für neue Bewerber benötigt wird. Du kannst ihn bearbeiten oder sperren.',
          });
          return;
        }
        exams.splice(idx, 1);
        await saveExams(exams);
        res.json({ ok: true, exams });
      } catch (error) {
        console.error('Delete exam error:', error);
        res.status(500).json({ error: 'Prüfung konnte nicht gelöscht werden.' });
      }
    }
  );

  app.post('/api/exams/:id/submit', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const examId = String(req.params.id || '').trim();
      const body = (req.body || {}) as Record<string, unknown>;
      const exams = await loadExams();
      const exam = exams.find((e) => e.id === examId);
      const isApplicantExam = isApplicantExamDef(exam);
      if (req.rpUser!.isTemporary) {
        const userTrack: ApplicantTrack =
          req.rpUser!.applicantTrack ||
          (isRdOrg(req.rpUser!.org) ? 'rettungsdienst' : 'dual');
        if (!isApplicantExam || getApplicantExamTrack(exam) !== userTrack) {
          res.status(403).json({
            error:
              userTrack === 'rettungsdienst'
                ? 'Dieser temporäre Zugang ist ausschließlich für den Einstellungstest Rettungsdienst freigeschaltet.'
                : 'Dieser temporäre Zugang ist ausschließlich für den Einstellungstest Berufsfeuerwehr Köln freigeschaltet.',
          });
          return;
        }
      }
      const canPreviewClosed =
        hasSg1Access(req.rpUser!.role, req.rpUser!.sgMemberships) ||
        (isApplicantExam &&
          hasApplicantReviewAccess(req.rpUser!.role, req.rpUser!.sgMemberships));
      if (!exam || (!exam.isActive && !canPreviewClosed)) {
        res.status(404).json({ error: 'Prüfung ist nicht verfügbar oder geschlossen.' });
        return;
      }

      const rawInstructorName =
        typeof body.instructorName === 'string'
          ? body.instructorName.replace(/\s+/g, ' ').trim().slice(0, 100)
          : '';
      if (!isApplicantExam && rawInstructorName.length < 2) {
        res.status(400).json({
          error: 'Bitte trage den Ausbilder ein (Pflichtfeld). Vorher kann die Prüfung nicht abgegeben werden.',
        });
        return;
      }
      const instructorName =
        rawInstructorName.length >= 2
          ? rawInstructorName
          : isApplicantExam
          ? 'Bewerbung · Einstellungstest'
          : '';

      const rawAnswers = Array.isArray(body.answers) ? body.answers : [];
      const answerMap = new Map<string, Record<string, unknown>>();
      for (const a of rawAnswers) {
        if (a && typeof a === 'object') {
          const obj = a as Record<string, unknown>;
          if (typeof obj.questionId === 'string') {
            answerMap.set(obj.questionId, obj);
          }
        }
      }

      const storedAnswers: ExamAnswerRecord[] = [];
      let autoPoints = 0;
      let maxPoints = 0;
      const identifierParts: string[] = [];

      for (const q of exam.questions) {
        maxPoints += q.maxPoints;
        const incoming = answerMap.get(q.id);
        if (q.type === 'single_choice') {
          const selRaw = incoming?.selectedOptionIndex;
          const sel =
            typeof selRaw === 'number' &&
            Number.isInteger(selRaw) &&
            q.options &&
            selRaw >= 0 &&
            selRaw < q.options.length
              ? selRaw
              : null;
          let awarded: number | null = null;
          if (typeof q.correctOptionIndex === 'number') {
            awarded = sel === q.correctOptionIndex ? q.maxPoints : 0;
            autoPoints += awarded;
          }
          storedAnswers.push({
            questionId: q.id,
            selectedOptionIndex: sel,
            awardedPoints: awarded,
          });
        } else if (q.type === 'multiple_choice') {
          const rawSelArr = Array.isArray(incoming?.selectedOptionIndices)
            ? incoming.selectedOptionIndices
            : [];
          const selIndices = Array.from(
            new Set(
              rawSelArr
                .map((v) => Number(v))
                .filter(
                  (n) =>
                    Number.isInteger(n) &&
                    Boolean(q.options) &&
                    n >= 0 &&
                    n < (q.options?.length || 0)
                )
            )
          ).sort((a, b) => a - b);

          let awarded: number | null = null;
          if (Array.isArray(q.correctOptionIndices) && q.correctOptionIndices.length > 0) {
            const expected = Array.from(new Set(q.correctOptionIndices)).sort((a, b) => a - b);
            const exactMatch =
              expected.length === selIndices.length &&
              expected.every((val, i) => val === selIndices[i]);
            awarded = exactMatch ? q.maxPoints : 0;
            autoPoints += awarded;
          }
          storedAnswers.push({
            questionId: q.id,
            selectedOptionIndices: selIndices,
            awardedPoints: awarded,
          });
        } else {
          const textAnswer =
            typeof incoming?.textAnswer === 'string'
              ? incoming.textAnswer.trim().slice(0, 3000)
              : '';
          if (q.isIdentifierField && textAnswer) {
            identifierParts.push(textAnswer.slice(0, 80));
          }
          storedAnswers.push({
            questionId: q.id,
            textAnswer,
            awardedPoints: q.maxPoints === 0 ? 0 : null,
          });
        }
      }
      const candidateIdentifier =
        identifierParts.length > 0
          ? identifierParts.join(' · ').slice(0, 140)
          : req.rpUser!.rpName;

      const elapsedRaw = Number(body.elapsedSeconds);
      const elapsedSeconds = Number.isFinite(elapsedRaw)
        ? Math.max(0, Math.min(24 * 3600, Math.round(elapsedRaw)))
        : 0;
      const startedAt =
        typeof body.startedAt === 'string' && body.startedAt.trim()
          ? body.startedAt.trim().slice(0, 40)
          : new Date(Date.now() - elapsedSeconds * 1000).toISOString();

      const submission: ExamSubmission = {
        id: `sub_${crypto.randomBytes(8).toString('hex')}`,
        examId: exam.id,
        examTitle: exam.title,
        userId: req.rpUser!.id,
        rpName: req.rpUser!.rpName,
        rank: req.rpUser!.rank,
        station: req.rpUser!.station,
        candidateIdentifier,
        instructorName,
        startedAt,
        submittedAt: new Date().toISOString(),
        elapsedSeconds,
        status: 'submitted',
        answers: storedAnswers,
        autoPoints,
        totalPoints: autoPoints,
        maxPoints,
        percentage: maxPoints > 0 ? Math.round((autoPoints / maxPoints) * 1000) / 10 : 0,
        passPercentage: exam.passPercentage,
        graderComment: '',
        sessionJti: req.rpSessionJti,
      };

      await withExamsLock(async () => {
        const submissions = await loadExamSubmissions();
        submissions.unshift(submission);
        await saveExamSubmissions(submissions);
        await syncSubmissionToExamArchive(submission, exam);
      });

      // Return candidate-safe summary (without leaking hidden MC scores before grading)
      res.status(201).json({
        submission: hasSg1Access(req.rpUser!.role, req.rpUser!.sgMemberships)
          ? submission
          : {
              ...submission,
              autoPoints: 0,
              totalPoints: 0,
              percentage: 0,
              answers: submission.answers.map((a) => ({
                questionId: a.questionId,
                textAnswer: a.textAnswer,
                selectedOptionIndex: a.selectedOptionIndex,
                selectedOptionIndices: a.selectedOptionIndices,
              })),
            },
      });
    } catch (error) {
      console.error('Submit exam error:', error);
      res.status(500).json({ error: 'Prüfung konnte nicht eingereicht werden.' });
    }
  });

  app.get('/api/exams/my-submissions', requireRpAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const [submissions, exams] = await Promise.all([loadExamSubmissions(), loadExams()]);
      const applicantExamIds = new Set(
        exams.filter((e) => isApplicantExamDef(e)).map((e) => e.id)
      );
      applicantExamIds.add(APPLICANT_EXAM_ID);
      applicantExamIds.add(APPLICANT_EXAM_RD_ID);
      const canSeeKeys = hasSg1Access(req.rpUser!.role, req.rpUser!.sgMemberships);
      const own = submissions
        .filter((s) => {
          if (s.userId !== req.rpUser!.id) return false;
          if (req.rpUser!.isTemporary) {
            if (!applicantExamIds.has(s.examId)) return false;
            // Isolate submissions per browser session so multiple applicants sharing one test login never see each other's data
            return Boolean(req.rpSessionJti && s.sessionJti === req.rpSessionJti);
          }
          return true;
        })
        .map((s) => {
          if (canSeeKeys || s.status !== 'submitted') return s;
          return {
            ...s,
            autoPoints: 0,
            totalPoints: 0,
            percentage: 0,
            answers: s.answers.map((a) => ({
              questionId: a.questionId,
              textAnswer: a.textAnswer,
              selectedOptionIndex: a.selectedOptionIndex,
              selectedOptionIndices: a.selectedOptionIndices,
            })),
          };
        });
      res.json({ submissions: own });
    } catch (error) {
      console.error('My submissions load error:', error);
      res.status(500).json({ error: 'Eigene Prüfungen konnten nicht geladen werden.' });
    }
  });

  app.get(
    '/api/exams/submissions/all',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (req: AuthedRequest, res: Response) => {
      try {
        const [submissions, exams] = await Promise.all([loadExamSubmissions(), loadExams()]);
        if (hasSg1Access(req.rpUser!.role, req.rpUser!.sgMemberships)) {
          res.json({ submissions });
          return;
        }
        const applicantExamIds = new Set(
          exams.filter((e) => isApplicantExamDef(e)).map((e) => e.id)
        );
        applicantExamIds.add(APPLICANT_EXAM_ID);
        applicantExamIds.add(APPLICANT_EXAM_RD_ID);
        res.json({
          submissions: submissions.filter((s) => applicantExamIds.has(s.examId)),
        });
      } catch (error) {
        console.error('All submissions load error:', error);
        res.status(500).json({ error: 'Prüfungsabgaben konnten nicht geladen werden.' });
      }
    }
  );

  app.patch(
    '/api/exams/submissions/:id/grade',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (req: AuthedRequest, res: Response) => {
      try {
        const subId = String(req.params.id || '').trim();
        const body = (req.body || {}) as Record<string, unknown>;
        const submissions = await loadExamSubmissions();
        const submission = submissions.find((s) => s.id === subId);
        if (!submission) {
          res.status(404).json({ error: 'Prüfungsabgabe nicht gefunden.' });
          return;
        }
        const exams = await loadExams();
        const exam = exams.find((e) => e.id === submission.examId);
        const isApplicantSub =
          isApplicantExamDef(exam) || isApplicantExamId(submission.examId);
        if (!hasSg1Access(req.rpUser!.role, req.rpUser!.sgMemberships) && !isApplicantSub) {
          res.status(403).json({
            error:
              'Reguläre Lehrgangsprüfungen dürfen nur von Administratoren und dem SG 1 BF ausgewertet werden.',
          });
          return;
        }
        const alreadyFinalized =
          submission.status === 'passed' || submission.status === 'failed';
        if (alreadyFinalized && !hasExamArchiveAccess(req.rpUser!.role, req.rpUser!.rpName)) {
          res.status(403).json({
            error:
              'Abgeschlossene Korrekturen dürfen ausschließlich von berechtigten Personen in der Prüfungsablage bearbeitet werden.',
          });
          return;
        }
        const questionMap = new Map<string, ExamQuestion>(
          (exam?.questions || []).map((q) => [q.id, q])
        );

        const incomingGrades = Array.isArray(body.grades) ? body.grades : [];
        const gradeMap = new Map<string, { awardedPoints?: number | null; graderNote?: string }>();
        for (const g of incomingGrades) {
          if (g && typeof g === 'object') {
            const obj = g as Record<string, unknown>;
            if (typeof obj.questionId === 'string') {
              const pts =
                obj.awardedPoints === null || obj.awardedPoints === ''
                  ? null
                  : Number(obj.awardedPoints);
              gradeMap.set(obj.questionId, {
                awardedPoints: pts !== null && Number.isFinite(pts) ? pts : null,
                graderNote:
                  typeof obj.graderNote === 'string' ? obj.graderNote.trim().slice(0, 400) : undefined,
              });
            }
          }
        }

        let totalPoints = 0;
        let maxPoints = 0;
        let ungradedWrittenCount = 0;
        for (const ans of submission.answers) {
          const q = questionMap.get(ans.questionId);
          const qMax = q ? q.maxPoints : 100;
          maxPoints += qMax;
          const patch = gradeMap.get(ans.questionId);
          if (patch) {
            if (patch.awardedPoints !== undefined) {
              ans.awardedPoints =
                patch.awardedPoints === null
                  ? null
                  : Math.max(0, Math.min(qMax, Math.round(patch.awardedPoints * 2) / 2));
            }
            if (patch.graderNote !== undefined) {
              ans.graderNote = patch.graderNote;
            }
          }
          const isWritten = !q || q.type === 'short_text' || q.type === 'long_text';
          if (
            isWritten &&
            qMax > 0 &&
            (ans.awardedPoints === null || ans.awardedPoints === undefined)
          ) {
            ungradedWrittenCount += 1;
          }
          if (typeof ans.awardedPoints === 'number' && Number.isFinite(ans.awardedPoints)) {
            totalPoints += ans.awardedPoints;
          }
        }

        const requestedStatus = body.status;
        const isFinalizing =
          requestedStatus === 'passed' ||
          requestedStatus === 'failed' ||
          body.finalize === true;

        if (isFinalizing && ungradedWrittenCount > 0) {
          res.status(400).json({
            error: `Bitte kontrolliere zuerst alle ${ungradedWrittenCount} schriftlichen Fragen und vergib Punkte, bevor du Bestanden oder Nicht bestanden festlegst.`,
          });
          return;
        }

        if (maxPoints > 0) {
          submission.maxPoints = maxPoints;
        }
        submission.totalPoints = Math.round(totalPoints * 2) / 2;
        submission.percentage =
          submission.maxPoints > 0
            ? Math.round((submission.totalPoints / submission.maxPoints) * 1000) / 10
            : 0;
        if (typeof body.graderComment === 'string') {
          submission.graderComment = body.graderComment.trim().slice(0, 1200);
        }

        if (
          requestedStatus === 'passed' ||
          requestedStatus === 'failed' ||
          requestedStatus === 'submitted'
        ) {
          submission.status = requestedStatus as ExamSubmissionStatus;
        } else if (body.finalize === true) {
          submission.status =
            submission.percentage >= submission.passPercentage ? 'passed' : 'failed';
        }

        submission.gradedById = req.rpUser!.id;
        submission.gradedByName = req.rpUser!.rpName;
        submission.gradedAt = new Date().toISOString();

        await withExamsLock(async () => {
          const latestSubs = await loadExamSubmissions();
          const latestIdx = latestSubs.findIndex((s) => s.id === submission.id);
          if (latestIdx >= 0) {
            latestSubs[latestIdx] = submission;
          } else {
            latestSubs.unshift(submission);
          }
          await saveExamSubmissions(latestSubs);
          await syncSubmissionToExamArchive(submission, exam);
        });
        res.json({ submission });
      } catch (error) {
        console.error('Grade submission error:', error);
        res.status(500).json({ error: 'Auswertung konnte nicht gespeichert werden.' });
      }
    }
  );

  app.delete(
    '/api/exams/submissions/:id',
    requireRpAuth,
    requireApplicantReviewAccess,
    async (req: AuthedRequest, res: Response) => {
      try {
        const subId = String(req.params.id || '').trim();
        const [submissions, exams] = await Promise.all([loadExamSubmissions(), loadExams()]);
        const idx = submissions.findIndex((s) => s.id === subId);
        if (idx === -1) {
          res.status(404).json({ error: 'Prüfungsabgabe nicht gefunden.' });
          return;
        }
        const targetSub = submissions[idx];
        const targetExam = exams.find((e) => e.id === targetSub.examId);
        const isApplicantSub =
          isApplicantExamDef(targetExam) || isApplicantExamId(targetSub.examId);
        if (!hasSg1Access(req.rpUser!.role, req.rpUser!.sgMemberships) && !isApplicantSub) {
          res.status(403).json({
            error:
              'Reguläre Lehrgangsprüfungen dürfen nur von Administratoren und dem SG 1 BF gelöscht werden.',
          });
          return;
        }
        if (
          (targetSub.status === 'passed' || targetSub.status === 'failed') &&
          !hasExamArchiveAccess(req.rpUser!.role, req.rpUser!.rpName)
        ) {
          res.status(403).json({
            error:
              'Abgeschlossene Prüfungen dürfen ausschließlich von Inhaber, Superadmins oder für die Prüfungsablage freigegebenen Personen gelöscht werden.',
          });
          return;
        }
        await withExamsLock(async () => {
          const latestSubs = await loadExamSubmissions();
          const latestIdx = latestSubs.findIndex((s) => s.id === subId);
          if (latestIdx >= 0) {
            latestSubs.splice(latestIdx, 1);
            await saveExamSubmissions(latestSubs);
          }
        });
        res.json({ ok: true });
      } catch (error) {
        console.error('Delete submission error:', error);
        res.status(500).json({ error: 'Prüfungsabgabe konnte nicht gelöscht werden.' });
      }
    }
  );

  // --- PRÜFUNGSABLAGE (STRICTLY INHABER & SUPERADMINS — KEIN ZUGRIFF FÜR NORMALE ADMINS) ---

  const loadExamArchiveEntries = async (): Promise<ExamArchiveEntry[]> => {
    const store = await ensureStore();
    const raw = await store.getMeta(EXAM_ARCHIVE_META_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as ExamArchiveEntry[]) : [];
    } catch {
      return [];
    }
  };

  const saveExamArchiveEntries = async (entries: ExamArchiveEntry[]): Promise<void> => {
    const store = await ensureStore();
    await store.setMeta(EXAM_ARCHIVE_META_KEY, JSON.stringify(entries.slice(0, 1000)));
    broadcastEvent({ type: 'exam_archive:updated' });
  };

  const buildArchiveQuestionResults = (
    sub: ExamSubmission,
    exam?: ExamDefinition
  ): ExamArchiveQuestionResult[] => {
    const qMap = new Map<string, ExamQuestion>(
      (exam?.questions || []).map((q) => [q.id, q])
    );
    return sub.answers.map((ans) => {
      const q = qMap.get(ans.questionId);
      const qType = q?.type || 'short_text';
      let givenAnswer = '';
      let correctAnswer = '';

      if (qType === 'single_choice') {
        givenAnswer =
          typeof ans.selectedOptionIndex === 'number' && q?.options?.[ans.selectedOptionIndex]
            ? q.options[ans.selectedOptionIndex]
            : 'Keine Antwort gewählt';
        const correctOpt =
          typeof q?.correctOptionIndex === 'number' && q?.options?.[q.correctOptionIndex]
            ? q.options[q.correctOptionIndex]
            : '';
        correctAnswer = correctOpt || q?.sampleAnswer || '';
      } else if (qType === 'multiple_choice') {
        const chosenLabels = (ans.selectedOptionIndices || [])
          .map((idx) => q?.options?.[idx])
          .filter((v): v is string => Boolean(v));
        givenAnswer = chosenLabels.length > 0 ? chosenLabels.join(', ') : 'Keine Antwort gewählt';
        const correctLabels = (q?.correctOptionIndices || [])
          .map((idx) => q?.options?.[idx])
          .filter((v): v is string => Boolean(v));
        correctAnswer =
          correctLabels.length > 0
            ? correctLabels.join(', ')
            : q?.sampleAnswer || '';
      } else {
        givenAnswer = ans.textAnswer?.trim() || 'Keine Antwort eingetragen';
        correctAnswer = q?.sampleAnswer || '';
      }

      return {
        questionId: ans.questionId,
        prompt: q?.prompt || ans.questionId,
        type: qType,
        givenAnswer: givenAnswer.slice(0, 3000),
        correctAnswer: correctAnswer ? correctAnswer.slice(0, 800) : undefined,
        awardedPoints:
          typeof ans.awardedPoints === 'number' && Number.isFinite(ans.awardedPoints)
            ? ans.awardedPoints
            : null,
        maxPoints: q?.maxPoints ?? 0,
        graderNote: ans.graderNote?.trim() ? ans.graderNote.trim().slice(0, 400) : undefined,
      };
    });
  };

  const buildArchiveEntryFromSubmission = (
    sub: ExamSubmission,
    exam?: ExamDefinition
  ): ExamArchiveEntry => ({
    id: `arch_sub_${sub.id}`,
    submissionId: sub.id,
    examId: sub.examId,
    examTitle: sub.examTitle,
    candidateName: (sub.candidateIdentifier || sub.rpName || 'Unbekannt').slice(0, 120),
    candidateRank: (sub.rank || '').slice(0, 64),
    candidateStation: (sub.station || '').slice(0, 80),
    result: sub.status,
    totalPoints: sub.totalPoints,
    maxPoints: sub.maxPoints,
    percentage: sub.percentage,
    passPercentage: sub.passPercentage ?? exam?.passPercentage ?? 50,
    elapsedSeconds: sub.elapsedSeconds,
    examDate: sub.submittedAt,
    instructorName: (sub.instructorName || '').slice(0, 100),
    examinerName: (sub.gradedByName || '').slice(0, 80),
    notes: (sub.graderComment || '').slice(0, 1000),
    questionResults: buildArchiveQuestionResults(sub, exam),
    source: 'exam_submission',
    createdById: sub.userId,
    createdByName: sub.rpName,
    createdAt: sub.submittedAt,
    updatedAt: sub.gradedAt || sub.submittedAt,
  });

  async function syncSubmissionToExamArchive(
    sub: ExamSubmission,
    exam?: ExamDefinition
  ): Promise<void> {
    const resolvedExam = exam || (await loadExams()).find((e) => e.id === sub.examId);
    const entries = await loadExamArchiveEntries();
    const mapped = buildArchiveEntryFromSubmission(sub, resolvedExam);
    const idx = entries.findIndex(
      (item) => item.submissionId === sub.id || item.id === mapped.id
    );
    if (idx >= 0) {
      entries[idx] = {
        ...entries[idx],
        ...mapped,
        id: entries[idx].id,
      };
    } else {
      entries.unshift(mapped);
    }
    await saveExamArchiveEntries(entries);
  }

  app.get(
    '/api/exam-archive',
    requireRpAuth,
    requireRpSuperAdminOrOwner,
    async (_req: AuthedRequest, res: Response) => {
      try {
        const [storedEntries, submissions, exams] = await Promise.all([
          loadExamArchiveEntries(),
          loadExamSubmissions(),
          loadExams(),
        ]);
        const examMap = new Map<string, ExamDefinition>(exams.map((e) => [e.id, e]));
        const entries = [...storedEntries];
        let changed = false;
        for (const sub of submissions) {
          const exam = examMap.get(sub.examId);
          const existingIdx = entries.findIndex(
            (e) => e.submissionId === sub.id || e.id === `arch_sub_${sub.id}`
          );
          if (existingIdx === -1) {
            entries.push(buildArchiveEntryFromSubmission(sub, exam));
            changed = true;
          } else {
            const existing = entries[existingIdx];
            const needsInstructor = Boolean(sub.instructorName && !existing.instructorName);
            const needsResults =
              !Array.isArray(existing.questionResults) || existing.questionResults.length === 0;
            if (needsInstructor || needsResults) {
              entries[existingIdx] = {
                ...existing,
                instructorName: existing.instructorName || (sub.instructorName || '').slice(0, 100),
                passPercentage: existing.passPercentage ?? sub.passPercentage ?? exam?.passPercentage ?? 50,
                elapsedSeconds: existing.elapsedSeconds ?? sub.elapsedSeconds,
                questionResults: needsResults
                  ? buildArchiveQuestionResults(sub, exam)
                  : existing.questionResults,
              };
              changed = true;
            }
          }
        }
        entries.sort(
          (a, b) => new Date(b.examDate || b.createdAt).getTime() - new Date(a.examDate || a.createdAt).getTime()
        );
        if (changed) {
          const store = await ensureStore();
          await store.setMeta(EXAM_ARCHIVE_META_KEY, JSON.stringify(entries.slice(0, 1000)));
        }
        res.json({ entries });
      } catch (error) {
        console.error('Load exam archive error:', error);
        res.status(500).json({ error: 'Prüfungsablage konnte nicht geladen werden.' });
      }
    }
  );

  app.post(
    '/api/exam-archive',
    requireRpAuth,
    requireRpSuperAdminOrOwner,
    async (req: AuthedRequest, res: Response) => {
      try {
        const body = (req.body || {}) as Record<string, unknown>;
        const candidateName =
          typeof body.candidateName === 'string' ? body.candidateName.trim().slice(0, 120) : '';
        const examTitle =
          typeof body.examTitle === 'string' ? body.examTitle.trim().slice(0, 140) : '';
        const candidateRank =
          typeof body.candidateRank === 'string' ? body.candidateRank.trim().slice(0, 64) : '';
        const candidateStation =
          typeof body.candidateStation === 'string' ? body.candidateStation.trim().slice(0, 80) : '';
        const instructorName =
          typeof body.instructorName === 'string'
            ? body.instructorName.replace(/\s+/g, ' ').trim().slice(0, 100)
            : '';
        const examinerName =
          typeof body.examinerName === 'string' && body.examinerName.trim()
            ? body.examinerName.trim().slice(0, 80)
            : req.rpUser!.rpName;
        const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : '';
        const rawResult = body.result;
        const result: ExamArchiveResult =
          rawResult === 'passed' || rawResult === 'failed' || rawResult === 'submitted'
            ? rawResult
            : 'passed';

        if (candidateName.length < 2 || examTitle.length < 2 || instructorName.length < 2) {
          res.status(400).json({
            error: 'Bitte Teilnehmername, Prüfungsbezeichnung und Ausbilder (Pflichtfeld) angeben.',
          });
          return;
        }

        const totalPointsRaw =
          body.totalPoints === '' || body.totalPoints === null || body.totalPoints === undefined
            ? null
            : Number(body.totalPoints);
        const maxPointsRaw =
          body.maxPoints === '' || body.maxPoints === null || body.maxPoints === undefined
            ? null
            : Number(body.maxPoints);
        const percentageRaw =
          body.percentage === '' || body.percentage === null || body.percentage === undefined
            ? null
            : Number(body.percentage);

        const totalPoints =
          totalPointsRaw !== null && Number.isFinite(totalPointsRaw)
            ? Math.max(0, Math.min(1000, Math.round(totalPointsRaw * 2) / 2))
            : null;
        const maxPoints =
          maxPointsRaw !== null && Number.isFinite(maxPointsRaw)
            ? Math.max(0, Math.min(1000, Math.round(maxPointsRaw * 2) / 2))
            : null;
        let percentage =
          percentageRaw !== null && Number.isFinite(percentageRaw)
            ? Math.max(0, Math.min(100, Math.round(percentageRaw * 10) / 10))
            : null;
        if (percentage === null && totalPoints !== null && maxPoints !== null && maxPoints > 0) {
          percentage = Math.min(100, Math.round((totalPoints / maxPoints) * 1000) / 10);
        }

        const examDateRaw = typeof body.examDate === 'string' ? body.examDate.trim() : '';
        const parsedDate = examDateRaw ? new Date(examDateRaw) : new Date();
        const examDate = Number.isFinite(parsedDate.getTime())
          ? parsedDate.toISOString()
          : new Date().toISOString();

        const now = new Date().toISOString();
        const entry: ExamArchiveEntry = {
          id: `arch_${crypto.randomBytes(8).toString('hex')}`,
          examTitle,
          candidateName,
          candidateRank,
          candidateStation,
          result,
          totalPoints,
          maxPoints,
          percentage,
          examDate,
          instructorName,
          examinerName,
          notes,
          source: 'manual',
          createdById: req.rpUser!.id,
          createdByName: req.rpUser!.rpName,
          createdAt: now,
          updatedAt: now,
        };

        const entries = await loadExamArchiveEntries();
        entries.unshift(entry);
        entries.sort(
          (a, b) => new Date(b.examDate || b.createdAt).getTime() - new Date(a.examDate || a.createdAt).getTime()
        );
        await saveExamArchiveEntries(entries);
        res.status(201).json({ entry, entries });
      } catch (error) {
        console.error('Create exam archive entry error:', error);
        res.status(500).json({ error: 'Prüfungseintrag konnte nicht gespeichert werden.' });
      }
    }
  );

  app.patch(
    '/api/exam-archive/:id',
    requireRpAuth,
    requireRpSuperAdminOrOwner,
    async (req: AuthedRequest, res: Response) => {
      try {
        const entryId = String(req.params.id || '').trim();
        const body = (req.body || {}) as Record<string, unknown>;
        const entries = await loadExamArchiveEntries();
        const entry = entries.find((e) => e.id === entryId);
        if (!entry) {
          res.status(404).json({ error: 'Eintrag in der Prüfungsablage nicht gefunden.' });
          return;
        }

        if (typeof body.candidateName === 'string' && body.candidateName.trim().length >= 2) {
          entry.candidateName = body.candidateName.trim().slice(0, 120);
        }
        if (typeof body.examTitle === 'string' && body.examTitle.trim().length >= 2) {
          entry.examTitle = body.examTitle.trim().slice(0, 140);
        }
        if (typeof body.candidateRank === 'string') {
          entry.candidateRank = body.candidateRank.trim().slice(0, 64);
        }
        if (typeof body.candidateStation === 'string') {
          entry.candidateStation = body.candidateStation.trim().slice(0, 80);
        }
        if (typeof body.instructorName === 'string') {
          entry.instructorName = body.instructorName.replace(/\s+/g, ' ').trim().slice(0, 100);
        }
        if (typeof body.examinerName === 'string') {
          entry.examinerName = body.examinerName.trim().slice(0, 80);
        }
        if (typeof body.notes === 'string') {
          entry.notes = body.notes.trim().slice(0, 1000);
        }
        if (body.result === 'passed' || body.result === 'failed' || body.result === 'submitted') {
          entry.result = body.result;
        }
        if (body.totalPoints !== undefined) {
          const val =
            body.totalPoints === '' || body.totalPoints === null ? null : Number(body.totalPoints);
          entry.totalPoints =
            val !== null && Number.isFinite(val)
              ? Math.max(0, Math.min(1000, Math.round(val * 2) / 2))
              : null;
        }
        if (body.maxPoints !== undefined) {
          const val =
            body.maxPoints === '' || body.maxPoints === null ? null : Number(body.maxPoints);
          entry.maxPoints =
            val !== null && Number.isFinite(val)
              ? Math.max(0, Math.min(1000, Math.round(val * 2) / 2))
              : null;
        }
        if (body.percentage !== undefined) {
          const val =
            body.percentage === '' || body.percentage === null ? null : Number(body.percentage);
          entry.percentage =
            val !== null && Number.isFinite(val)
              ? Math.max(0, Math.min(100, Math.round(val * 10) / 10))
              : null;
        }
        if (typeof body.examDate === 'string' && body.examDate.trim()) {
          const parsedDate = new Date(body.examDate.trim());
          if (Number.isFinite(parsedDate.getTime())) {
            entry.examDate = parsedDate.toISOString();
          }
        }

        // Allow Inhaber & Superadmin to edit per-question correction scores & grader notes
        let updatedQuestions = false;
        if (Array.isArray(body.questionResults) && Array.isArray(entry.questionResults)) {
          const patchMap = new Map<
            string,
            { awardedPoints?: number | null; graderNote?: string }
          >();
          for (const rawItem of body.questionResults) {
            if (!rawItem || typeof rawItem !== 'object') continue;
            const item = rawItem as Record<string, unknown>;
            if (typeof item.questionId !== 'string' || !item.questionId.trim()) continue;
            const rawPts =
              item.awardedPoints === null ||
              item.awardedPoints === '' ||
              item.awardedPoints === undefined
                ? null
                : Number(item.awardedPoints);
            patchMap.set(item.questionId.trim(), {
              awardedPoints: rawPts !== null && Number.isFinite(rawPts) ? rawPts : null,
              graderNote:
                typeof item.graderNote === 'string'
                  ? item.graderNote.trim().slice(0, 400)
                  : undefined,
            });
          }

          let calcTotal = 0;
          let calcMax = 0;
          let ungradedWrittenCount = 0;

          entry.questionResults = entry.questionResults.map((qr) => {
            const patch = patchMap.get(qr.questionId);
            const qMax = Math.max(0, Number(qr.maxPoints) || 0);
            calcMax += qMax;
            let awarded = qr.awardedPoints;
            let graderNote = qr.graderNote;

            if (patch) {
              updatedQuestions = true;
              if (patch.awardedPoints !== undefined) {
                awarded =
                  patch.awardedPoints === null
                    ? null
                    : Math.max(0, Math.min(qMax, Math.round(patch.awardedPoints * 2) / 2));
              }
              if (patch.graderNote !== undefined) {
                graderNote = patch.graderNote || undefined;
              }
            }

            const isWritten = qr.type === 'short_text' || qr.type === 'long_text';
            if (isWritten && qMax > 0 && (awarded === null || awarded === undefined)) {
              ungradedWrittenCount += 1;
            }
            if (typeof awarded === 'number' && Number.isFinite(awarded)) {
              calcTotal += awarded;
            }

            return {
              ...qr,
              awardedPoints: awarded,
              graderNote,
            };
          });

          if (
            updatedQuestions &&
            (entry.result === 'passed' || entry.result === 'failed') &&
            ungradedWrittenCount > 0
          ) {
            res.status(400).json({
              error: `Bitte vergib für alle ${ungradedWrittenCount} schriftlichen Fragen Punkte, bevor du das Ergebnis als Bestanden oder Nicht bestanden speicherst.`,
            });
            return;
          }

          if (updatedQuestions) {
            entry.totalPoints = Math.round(calcTotal * 2) / 2;
            entry.maxPoints = calcMax;
            entry.percentage =
              calcMax > 0 ? Math.round((entry.totalPoints / calcMax) * 1000) / 10 : 0;
            if (!entry.examinerName) {
              entry.examinerName = req.rpUser!.rpName;
            }
          }
        }

        entry.updatedAt = new Date().toISOString();

        entries.sort(
          (a, b) => new Date(b.examDate || b.createdAt).getTime() - new Date(a.examDate || a.createdAt).getTime()
        );
        await saveExamArchiveEntries(entries);

        // Keep linked online exam submission synchronized with archive correction edits
        if (entry.submissionId) {
          const submissions = await loadExamSubmissions();
          const linkedSub = submissions.find((s) => s.id === entry.submissionId);
          if (linkedSub) {
            linkedSub.status = entry.result;
            linkedSub.graderComment = entry.notes || '';
            linkedSub.instructorName = entry.instructorName || linkedSub.instructorName;
            linkedSub.gradedByName = entry.examinerName || req.rpUser!.rpName;
            linkedSub.gradedById = req.rpUser!.id;
            linkedSub.gradedAt = entry.updatedAt;
            if (typeof entry.totalPoints === 'number' && Number.isFinite(entry.totalPoints)) {
              linkedSub.totalPoints = entry.totalPoints;
            }
            if (typeof entry.maxPoints === 'number' && Number.isFinite(entry.maxPoints) && entry.maxPoints > 0) {
              linkedSub.maxPoints = entry.maxPoints;
            }
            if (typeof entry.percentage === 'number' && Number.isFinite(entry.percentage)) {
              linkedSub.percentage = entry.percentage;
            }
            if (Array.isArray(entry.questionResults) && entry.questionResults.length > 0) {
              const qrMap = new Map(entry.questionResults.map((qr) => [qr.questionId, qr]));
              linkedSub.answers = linkedSub.answers.map((ans) => {
                const qr = qrMap.get(ans.questionId);
                if (!qr) return ans;
                return {
                  ...ans,
                  awardedPoints: qr.awardedPoints,
                  graderNote: qr.graderNote || '',
                };
              });
            }
            await saveExamSubmissions(submissions);
          }
        }

        res.json({ entry, entries });
      } catch (error) {
        console.error('Update exam archive entry error:', error);
        res.status(500).json({ error: 'Eintrag konnte nicht aktualisiert werden.' });
      }
    }
  );

  app.delete(
    '/api/exam-archive/:id',
    requireRpAuth,
    requireRpSuperAdminOrOwner,
    async (req: AuthedRequest, res: Response) => {
      try {
        const entryId = String(req.params.id || '').trim();
        const entries = await loadExamArchiveEntries();
        const idx = entries.findIndex((e) => e.id === entryId);
        if (idx === -1) {
          res.status(404).json({ error: 'Eintrag in der Prüfungsablage nicht gefunden.' });
          return;
        }
        entries.splice(idx, 1);
        await saveExamArchiveEntries(entries);
        res.json({ ok: true, entries });
      } catch (error) {
        console.error('Delete exam archive entry error:', error);
        res.status(500).json({ error: 'Eintrag konnte nicht gelöscht werden.' });
      }
    }
  );

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API-Endpunkt nicht gefunden' });
  });

  // Block direct unauthenticated static access to official certificate templates/PDFs
  app.use((req: Request, res: Response, next: NextFunction) => {
    const reqPath = (req.path || '').toLowerCase();
    if (
      reqPath.includes('b1-zertifikat-neu_') ||
      reqPath.includes('urkunde_blanko') ||
      reqPath.includes('befoerderungsurkunde_blanko') ||
      reqPath.includes('screenshot_2026-12-14_112952_02368780') ||
      reqPath.includes('verdiensturkunde_') ||
      reqPath.includes('urkunde_bronze_') ||
      reqPath.includes('urkunde_silber_') ||
      reqPath.includes('urkunde_gold_')
    ) {
      res.status(403).json({ error: 'Zugriff nicht gestattet.' });
      return;
    }
    next();
  });

  const server = http.createServer(app);

  if (!IS_PROD) {
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method === 'GET' && (req.path === '/' || req.path.endsWith('.html'))) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !disableHmr,
        ws: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(ROOT_DIR, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            filePath.endsWith('.html') ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            base.startsWith('workbox-')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });
  const trainingWss = new WebSocketServer({ noServer: true, maxPayload: 2 * 1024 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url || '/', 'http://localhost').pathname;
      if (pathname === '/ws/chat') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      } else if (pathname === '/ws/training') {
        trainingWss.handleUpgrade(req, socket, head, (ws) => {
          trainingWss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    const authTimer = setTimeout(() => {
      if (!authedChatSockets.has(ws) && ws.readyState === WebSocket.OPEN) {
        ws.close(4001, 'Auth timeout');
      }
    }, 8000);

    ws.on('message', (rawData) => {
      void (async () => {
        let parsed: Record<string, unknown> | null = null;
        try {
          parsed = JSON.parse(rawData.toString()) as Record<string, unknown>;
        } catch {
          return;
        }
        if (!parsed || typeof parsed.type !== 'string') return;

        if (parsed.type === 'auth') {
          const token = typeof parsed.token === 'string' ? parsed.token.trim() : '';
          const authedUser = await resolveUserFromToken(token).catch(() => null);
          if (!authedUser || authedUser.isTemporary) {
            ws.close(authedUser?.isTemporary ? 4003 : 4001, authedUser?.isTemporary ? 'Temporary account restricted' : 'Unauthorized');
            return;
          }
          clearTimeout(authTimer);
          authedChatSockets.set(ws, {
            id: authedUser.id,
            rpName: authedUser.rpName,
            rank: authedUser.rank,
            role: authedUser.role,
            sgMemberships: Array.isArray(authedUser.sgMemberships) ? authedUser.sgMemberships : [],
            token,
          });
          const recent = await loadRecentChatMessages().catch(() => []);
          const sgMessages = await loadAccessibleSgChats(
            authedUser.role,
            authedUser.sgMemberships
          ).catch(() => ({}));
          const activeBroadcast = await loadActiveOwnerBroadcast().catch(() => null);
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'chat:init', messages: recent, sgMessages }));
            ws.send(JSON.stringify({ type: 'training:rooms:updated', rooms: getTrainingRoomsSummary() }));
            if (activeBroadcast) {
              ws.send(JSON.stringify({ type: 'owner:broadcast', broadcast: activeBroadcast }));
            }
          }
          return;
        }

        const sender = authedChatSockets.get(ws);
        if (!sender) {
          ws.close(4001, 'Unauthorized');
          return;
        }

        if (parsed.type === 'sg_chat:sync') {
          const freshUser = await resolveUserFromToken(sender.token).catch(() => null);
          if (freshUser && !freshUser.isTemporary) {
            sender.role = freshUser.role;
            sender.sgMemberships = Array.isArray(freshUser.sgMemberships)
              ? freshUser.sgMemberships
              : [];
            sender.rpName = freshUser.rpName;
            sender.rank = freshUser.rank;
          }
          const sgMessages = await loadAccessibleSgChats(
            sender.role,
            sender.sgMemberships
          ).catch(() => ({}));
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'sg_chat:init', sgMessages }));
          }
        } else if (parsed.type === 'chat:send') {
          const text = typeof parsed.text === 'string' ? parsed.text.trim() : '';
          if (!text) return;
          const channel = normalizeChatChannel(parsed.channel);
          if (channel === 'general') {
            const message = await insertChatMessage(sender.id, sender.rpName, sender.rank, text);
            broadcastEvent({ type: 'chat:message', channel: 'general', message });
          } else {
            // Re-verify fresh SG permissions just-in-time
            const freshUser = await resolveUserFromToken(sender.token).catch(() => null);
            if (freshUser && !freshUser.isTemporary) {
              sender.role = freshUser.role;
              sender.sgMemberships = Array.isArray(freshUser.sgMemberships)
                ? freshUser.sgMemberships
                : [];
            }
            if (!canUserAccessChatChannel(sender.role, sender.sgMemberships, channel)) {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(
                  JSON.stringify({
                    type: 'chat:error',
                    channel,
                    error: 'Kein Zugriff auf diesen Sachgebiets-Chat.',
                  })
                );
              }
              return;
            }
            const message = await insertSgChatMessage(
              channel,
              sender.id,
              sender.rpName,
              sender.rank,
              text
            );
            broadcastToSgChatChannel(channel, { type: 'sg_chat:message', channel, message });
          }
        } else if (parsed.type === 'chat:clear') {
          const channel = normalizeChatChannel(parsed.channel);
          if (channel === 'general') {
            const store = await ensureStore();
            await store.clearChatMessages();
            broadcastEvent({ type: 'chat:cleared', channel: 'general', clearedBy: sender.rpName });
          } else {
            const freshUser = await resolveUserFromToken(sender.token).catch(() => null);
            if (freshUser && !freshUser.isTemporary) {
              sender.role = freshUser.role;
              sender.sgMemberships = Array.isArray(freshUser.sgMemberships)
                ? freshUser.sgMemberships
                : [];
            }
            if (!canUserAccessChatChannel(sender.role, sender.sgMemberships, channel)) return;
            await clearSgChatMessages(channel);
            broadcastToSgChatChannel(channel, {
              type: 'sg_chat:cleared',
              channel,
              clearedBy: sender.rpName,
            });
          }
        }
      })().catch((err) => {
        console.error('WebSocket message error:', err);
      });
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

  trainingWss.on('connection', (ws) => {
    let isAlive = true;
    ws.on('pong', () => {
      isAlive = true;
    });

    const heartbeatTimer = setInterval(() => {
      if (ws.readyState !== WebSocket.OPEN) {
        clearInterval(heartbeatTimer);
        return;
      }
      if (!isAlive) {
        clearInterval(heartbeatTimer);
        try {
          ws.terminate();
        } catch {
          // ignore
        }
        return;
      }
      isAlive = false;
      try {
        ws.ping();
      } catch {
        // ignore
      }
    }, 25000);

    const authTimer = setTimeout(() => {
      if (!authedTrainingSockets.has(ws) && ws.readyState === WebSocket.OPEN) {
        ws.close(4001, 'Auth timeout');
      }
    }, 8000);

    ws.on('message', (rawData) => {
      isAlive = true;
      void (async () => {
        let parsed: Record<string, unknown> | null = null;
        try {
          parsed = JSON.parse(rawData.toString()) as Record<string, unknown>;
        } catch {
          return;
        }
        if (!parsed || typeof parsed.type !== 'string') return;

        if (parsed.type === 'training:ping') {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'training:pong' }));
            } catch {
              // ignore
            }
          }
          return;
        }

        if (parsed.type === 'auth') {
          const token = typeof parsed.token === 'string' ? parsed.token.trim() : '';
          const authedUser = await resolveUserFromToken(token).catch(() => null);
          if (!authedUser) {
            ws.close(4001, 'Unauthorized');
            return;
          }
          clearTimeout(authTimer);
          const peer: TrainingPeerEntry = {
            ws,
            peerId: crypto.randomUUID(),
            userId: authedUser.id,
            rpName: authedUser.rpName,
            rank: authedUser.rank || '',
            role: authedUser.role || 'user',
            sgMemberships: Array.isArray(authedUser.sgMemberships) ? authedUser.sgMemberships : [],
            isTemporary: Boolean(authedUser.isTemporary),
            org: normalizeUserOrg(authedUser.org),
            roomId: null,
            isPresenting: false,
            screenActive: false,
            micActive: false,
            handRaised: false,
            joinedAt: new Date().toISOString(),
          };
          authedTrainingSockets.set(ws, peer);
          sendToTrainingPeer(peer, {
            type: 'training:authed',
            peerId: peer.peerId,
            rooms: getTrainingRoomsSummary(),
          });
          return;
        }

        const peer = authedTrainingSockets.get(ws);
        if (!peer) {
          ws.close(4001, 'Unauthorized');
          return;
        }

        if (parsed.type === 'training:join') {
          const roomId = parsed.roomId;
          if (!isTrainingRoomId(roomId)) return;
          const room = trainingRoomsState.get(roomId)!;

          // Prune any stale non-open sockets in this room before joining
          for (const [existingPeerId, existingPeer] of room.peers.entries()) {
            if (existingPeer.ws.readyState !== WebSocket.OPEN) {
              room.peers.delete(existingPeerId);
              if (room.presenterPeerId === existingPeerId) {
                room.presenterPeerId = null;
                room.startedAt = null;
                room.latestFrameDataUrl = null;
                room.latestFrameSeq = 0;
              }
            }
          }

          if (peer.roomId === roomId) {
            sendToTrainingPeer(peer, {
              type: 'training:room_state',
              snapshot: getTrainingRoomSnapshot(roomId),
            });
            if (
              room.presenterPeerId &&
              room.presenterPeerId !== peer.peerId &&
              room.latestFrameDataUrl
            ) {
              sendToTrainingPeer(peer, {
                type: 'training:screen_frame',
                roomId,
                fromPeerId: room.presenterPeerId,
                frameDataUrl: room.latestFrameDataUrl,
                seq: room.latestFrameSeq,
                sentAt: room.latestFrameAt,
              });
            }
            return;
          }
          leaveCurrentTrainingRoom(peer);
          peer.roomId = roomId;
          peer.joinedAt = new Date().toISOString();
          peer.isPresenting = false;
          peer.screenActive = false;
          peer.micActive = false;
          peer.handRaised = false;
          room.peers.set(peer.peerId, peer);

          broadcastToTrainingRoom(roomId, {
            type: 'training:room_state',
            snapshot: getTrainingRoomSnapshot(roomId),
          });
          broadcastTrainingRoomsSummary();

          // If someone is already live in this room, send cached frame immediately and notify presenter
          if (room.presenterPeerId && room.presenterPeerId !== peer.peerId) {
            const presenter = room.peers.get(room.presenterPeerId);
            if (presenter && presenter.isPresenting) {
              if (presenter.screenActive && room.latestFrameDataUrl) {
                sendToTrainingPeer(peer, {
                  type: 'training:screen_frame',
                  roomId,
                  fromPeerId: presenter.peerId,
                  frameDataUrl: room.latestFrameDataUrl,
                  seq: room.latestFrameSeq,
                  sentAt: room.latestFrameAt,
                });
              }
              sendToTrainingPeer(presenter, {
                type: 'training:viewer_joined',
                roomId,
                viewerPeerId: peer.peerId,
                viewerName: peer.rpName,
              });
            }
          }
          return;
        }

        if (parsed.type === 'training:leave') {
          leaveCurrentTrainingRoom(peer);
          return;
        }

        if (!peer.roomId) return;
        const room = trainingRoomsState.get(peer.roomId);
        if (!room) return;

        if (parsed.type === 'training:start_present') {
          if (peer.isTemporary) {
            sendToTrainingPeer(peer, {
              type: 'training:error',
              error: 'Mit einem temporären Konto kannst du Ausbildungen verfolgen, aber keine eigene Übertragung starten.',
            });
            return;
          }
          const topic =
            typeof parsed.topic === 'string'
              ? parsed.topic.replace(/\s+/g, ' ').trim().slice(0, 120)
              : '';
          const screenActive = Boolean(parsed.screenActive);
          const micActive = Boolean(parsed.micActive);
          const streamMode = parsed.streamMode === 'webrtc' ? 'webrtc' : 'relay';
          const sgs = peer.sgMemberships as SgMembership[];
          const canModerate =
            !peer.isTemporary &&
            (hasSg1Access(peer.role, sgs) ||
              (room.roomId === 'raum_sg2' && hasSg2Access(peer.role, sgs)) ||
              (room.roomId === 'raum_sg3' && hasSg3Access(peer.role, sgs)) ||
              isAdminOrHigher(peer.role));

          const currentPresenter = room.presenterPeerId
            ? room.peers.get(room.presenterPeerId)
            : undefined;
          const isSameUserReconnect = Boolean(
            currentPresenter && currentPresenter.userId === peer.userId
          );

          if (
            room.presenterPeerId &&
            room.presenterPeerId !== peer.peerId &&
            currentPresenter &&
            !isSameUserReconnect &&
            !(parsed.takeover === true && canModerate)
          ) {
            sendToTrainingPeer(peer, {
              type: 'training:error',
              error: `In diesem Raum überträgt bereits ${currentPresenter?.rpName || 'ein anderer Ausbilder'}.`,
            });
            return;
          }

          if (room.presenterPeerId && room.presenterPeerId !== peer.peerId) {
            const oldPresenter = room.peers.get(room.presenterPeerId);
            if (oldPresenter) {
              oldPresenter.isPresenting = false;
              oldPresenter.screenActive = false;
              oldPresenter.micActive = false;
              sendToTrainingPeer(oldPresenter, {
                type: 'training:present_stopped',
                roomId: room.roomId,
                reason: isSameUserReconnect ? 'reconnected' : 'takeover',
              });
            }
          }

          room.presenterPeerId = peer.peerId;
          room.topic = topic;
          room.startedAt = new Date().toISOString();
          room.streamMode = streamMode;
          if (!screenActive) {
            room.latestFrameDataUrl = null;
            room.latestFrameSeq = 0;
            room.latestFrameAt = 0;
          }
          peer.isPresenting = true;
          peer.screenActive = screenActive;
          peer.micActive = micActive;
          peer.handRaised = false;

          const viewerPeerIds = Array.from(room.peers.keys()).filter((id) => id !== peer.peerId);
          sendToTrainingPeer(peer, {
            type: 'training:present_started',
            roomId: room.roomId,
            viewerPeerIds,
          });
          broadcastToTrainingRoom(room.roomId, {
            type: 'training:room_state',
            snapshot: getTrainingRoomSnapshot(room.roomId),
          });
          broadcastTrainingRoomsSummary();
          return;
        }

        if (parsed.type === 'training:update_media') {
          if (room.presenterPeerId !== peer.peerId) return;
          if (typeof parsed.screenActive === 'boolean') {
            peer.screenActive = parsed.screenActive;
            if (!parsed.screenActive) {
              room.latestFrameDataUrl = null;
              room.latestFrameSeq = 0;
              room.latestFrameAt = 0;
            }
          }
          if (typeof parsed.micActive === 'boolean') {
            peer.micActive = parsed.micActive;
          }
          if (parsed.streamMode === 'relay' || parsed.streamMode === 'webrtc') {
            room.streamMode = parsed.streamMode;
          }
          if (typeof parsed.topic === 'string') {
            room.topic = parsed.topic.replace(/\s+/g, ' ').trim().slice(0, 120);
          }
          broadcastToTrainingRoom(room.roomId, {
            type: 'training:room_state',
            snapshot: getTrainingRoomSnapshot(room.roomId),
          });
          broadcastTrainingRoomsSummary();
          return;
        }

        if (parsed.type === 'training:screen_frame') {
          if (room.presenterPeerId !== peer.peerId || !peer.isPresenting || !peer.screenActive) {
            return;
          }
          const frameDataUrl = typeof parsed.frameDataUrl === 'string' ? parsed.frameDataUrl : '';
          if (
            !frameDataUrl ||
            frameDataUrl.length > 900_000 ||
            !/^data:image\/(webp|jpeg|png);base64,/i.test(frameDataUrl)
          ) {
            return;
          }
          const nowTs = Date.now();
          if (nowTs - room.latestFrameAt < 140) {
            // Gentle server-side rate guard (max ~7 fps)
            return;
          }
          room.latestFrameDataUrl = frameDataUrl;
          room.latestFrameSeq += 1;
          room.latestFrameAt = nowTs;

          const serialized = JSON.stringify({
            type: 'training:screen_frame',
            roomId: room.roomId,
            fromPeerId: peer.peerId,
            frameDataUrl,
            seq: room.latestFrameSeq,
            sentAt: nowTs,
          });

          for (const targetPeer of room.peers.values()) {
            if (targetPeer.peerId === peer.peerId) continue;
            // Skip frame for temporarily congested viewers instead of stalling or leaking RAM
            if (
              targetPeer.ws.readyState === WebSocket.OPEN &&
              targetPeer.ws.bufferedAmount < 1_000_000
            ) {
              try {
                targetPeer.ws.send(serialized);
              } catch {
                // ignore closed socket
              }
            }
          }
          return;
        }

        if (parsed.type === 'training:stop_present') {
          const sgs = peer.sgMemberships as SgMembership[];
          const canModerate =
            hasSg1Access(peer.role, sgs) ||
            (room.roomId === 'raum_sg2' && hasSg2Access(peer.role, sgs)) ||
            (room.roomId === 'raum_sg3' && hasSg3Access(peer.role, sgs)) ||
            isAdminOrHigher(peer.role);
          if (!room.presenterPeerId) return;
          if (room.presenterPeerId !== peer.peerId && !canModerate) return;

          const activePresenter = room.peers.get(room.presenterPeerId);
          if (activePresenter) {
            activePresenter.isPresenting = false;
            activePresenter.screenActive = false;
            activePresenter.micActive = false;
          }
          room.presenterPeerId = null;
          room.startedAt = null;
          room.latestFrameDataUrl = null;
          room.latestFrameSeq = 0;
          room.latestFrameAt = 0;

          broadcastToTrainingRoom(room.roomId, {
            type: 'training:present_stopped',
            roomId: room.roomId,
            reason: activePresenter && activePresenter.peerId !== peer.peerId ? 'moderated' : 'stopped',
          });
          broadcastToTrainingRoom(room.roomId, {
            type: 'training:room_state',
            snapshot: getTrainingRoomSnapshot(room.roomId),
          });
          broadcastTrainingRoomsSummary();
          return;
        }

        if (parsed.type === 'training:watch_request') {
          if (room.presenterPeerId && room.presenterPeerId !== peer.peerId) {
            const presenter = room.peers.get(room.presenterPeerId);
            if (presenter && presenter.isPresenting) {
              if (presenter.screenActive && room.latestFrameDataUrl) {
                sendToTrainingPeer(peer, {
                  type: 'training:screen_frame',
                  roomId: room.roomId,
                  fromPeerId: presenter.peerId,
                  frameDataUrl: room.latestFrameDataUrl,
                  seq: room.latestFrameSeq,
                  sentAt: room.latestFrameAt,
                });
              }
              sendToTrainingPeer(presenter, {
                type: 'training:viewer_joined',
                roomId: room.roomId,
                viewerPeerId: peer.peerId,
                viewerName: peer.rpName,
              });
            }
          }
          return;
        }

        if (
          parsed.type === 'training:rtc_offer' ||
          parsed.type === 'training:rtc_answer' ||
          parsed.type === 'training:rtc_ice'
        ) {
          const targetPeerId = typeof parsed.targetPeerId === 'string' ? parsed.targetPeerId : '';
          if (!targetPeerId || targetPeerId === peer.peerId) return;
          const target = room.peers.get(targetPeerId);
          if (!target) return;

          if (parsed.type === 'training:rtc_offer') {
            // Only the active presenter sends offers to viewers in the same room
            if (room.presenterPeerId !== peer.peerId) return;
            if (!parsed.sdp || typeof parsed.sdp !== 'object') return;
            sendToTrainingPeer(target, {
              type: 'training:rtc_offer',
              roomId: room.roomId,
              fromPeerId: peer.peerId,
              sdp: parsed.sdp,
            });
          } else if (parsed.type === 'training:rtc_answer') {
            // Only answers directed to the active presenter are relayed
            if (room.presenterPeerId !== target.peerId) return;
            if (!parsed.sdp || typeof parsed.sdp !== 'object') return;
            sendToTrainingPeer(target, {
              type: 'training:rtc_answer',
              roomId: room.roomId,
              fromPeerId: peer.peerId,
              sdp: parsed.sdp,
            });
          } else if (parsed.type === 'training:rtc_ice') {
            // ICE candidates only between presenter and viewers in the same room
            if (room.presenterPeerId !== peer.peerId && room.presenterPeerId !== target.peerId) return;
            if (!parsed.candidate || typeof parsed.candidate !== 'object') return;
            sendToTrainingPeer(target, {
              type: 'training:rtc_ice',
              roomId: room.roomId,
              fromPeerId: peer.peerId,
              candidate: parsed.candidate,
            });
          }
          return;
        }

        if (parsed.type === 'training:hand') {
          peer.handRaised = typeof parsed.raised === 'boolean' ? parsed.raised : !peer.handRaised;
          broadcastToTrainingRoom(room.roomId, {
            type: 'training:room_state',
            snapshot: getTrainingRoomSnapshot(room.roomId),
          });
          return;
        }

        if (parsed.type === 'training:chat') {
          const text =
            typeof parsed.text === 'string' ? parsed.text.replace(/\r\n/g, '\n').trim().slice(0, 500) : '';
          if (!text) return;
          const message: TrainingRoomChatMessage = {
            id: crypto.randomUUID(),
            senderPeerId: peer.peerId,
            senderId: peer.userId,
            senderName: peer.rpName,
            senderRank: peer.rank,
            text,
            createdAt: new Date().toISOString(),
          };
          room.messages = [...room.messages, message].slice(-60);
          broadcastToTrainingRoom(room.roomId, {
            type: 'training:chat_message',
            roomId: room.roomId,
            message,
          });
          return;
        }

        if (parsed.type === 'training:chat_clear') {
          const sgs = peer.sgMemberships as SgMembership[];
          const canModerate =
            room.presenterPeerId === peer.peerId ||
            hasSg1Access(peer.role, sgs) ||
            (room.roomId === 'raum_sg2' && hasSg2Access(peer.role, sgs)) ||
            (room.roomId === 'raum_sg3' && hasSg3Access(peer.role, sgs)) ||
            isAdminOrHigher(peer.role);
          if (!canModerate) return;
          room.messages = [];
          broadcastToTrainingRoom(room.roomId, {
            type: 'training:room_state',
            snapshot: getTrainingRoomSnapshot(room.roomId),
          });
        }
      })().catch((err) => {
        console.error('Training WebSocket message error:', err);
      });
    });

    ws.on('close', () => {
      clearTimeout(authTimer);
      clearInterval(heartbeatTimer);
      const peer = authedTrainingSockets.get(ws);
      authedTrainingSockets.delete(ws);
      if (peer) {
        leaveCurrentTrainingRoom(peer);
      }
    });

    ws.on('error', () => {
      clearTimeout(authTimer);
      clearInterval(heartbeatTimer);
      const peer = authedTrainingSockets.get(ws);
      authedTrainingSockets.delete(ws);
      if (peer) {
        leaveCurrentTrainingRoom(peer);
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Florian ASÜ Server läuft auf Port ${PORT}`);
  });

  const gracefulShutdown = () => {
    server.close(() => {
      void pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 2500).unref();
  };

  process.once('SIGTERM', gracefulShutdown);
  process.once('SIGINT', gracefulShutdown);
}

void startServer();
