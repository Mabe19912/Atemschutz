import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ArchivedIncidentRecord,
  Firefighter,
  Incident,
  IncidentLog,
  Squad,
} from '../types/asu';

const LOCAL_KEYS = {
  firefighters: 'florian_asu_firefighters_v1',
  activeIncident: 'florian_asu_active_incident_v1',
  activeSquads: 'florian_asu_active_squads_v1',
  activeLogs: 'florian_asu_active_logs_v1',
  archive: 'florian_asu_archive_v1',
};

export function safeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
}

export function clampStr(val: string, max: number): string {
  return (val || '').trim().slice(0, max);
}

// LocalStorage Persistence
export function loadLocalFirefighters(): Firefighter[] | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEYS.firefighters);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Firefighter[]) : null;
  } catch {
    return null;
  }
}

export function saveLocalFirefighters(items: Firefighter[]): void {
  try {
    localStorage.setItem(LOCAL_KEYS.firefighters, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalActiveState(): {
  incident: Incident | null;
  squads: Squad[];
  logs: IncidentLog[];
} {
  try {
    const incRaw = localStorage.getItem(LOCAL_KEYS.activeIncident);
    const sqRaw = localStorage.getItem(LOCAL_KEYS.activeSquads);
    const lgRaw = localStorage.getItem(LOCAL_KEYS.activeLogs);
    const parsedInc = incRaw ? JSON.parse(incRaw) : null;
    const parsedSq = sqRaw ? JSON.parse(sqRaw) : [];
    const parsedLg = lgRaw ? JSON.parse(lgRaw) : [];
    return {
      incident: parsedInc && typeof parsedInc === 'object' && parsedInc.id ? (parsedInc as Incident) : null,
      squads: Array.isArray(parsedSq) ? (parsedSq as Squad[]) : [],
      logs: Array.isArray(parsedLg) ? (parsedLg as IncidentLog[]) : [],
    };
  } catch {
    return { incident: null, squads: [], logs: [] };
  }
}

export function saveLocalActiveState(
  incident: Incident | null,
  squads: Squad[],
  logs: IncidentLog[]
): void {
  try {
    if (incident) {
      localStorage.setItem(LOCAL_KEYS.activeIncident, JSON.stringify(incident));
    } else {
      localStorage.removeItem(LOCAL_KEYS.activeIncident);
    }
    localStorage.setItem(LOCAL_KEYS.activeSquads, JSON.stringify(squads));
    localStorage.setItem(LOCAL_KEYS.activeLogs, JSON.stringify(logs));
  } catch {
    // ignore
  }
}

export function loadLocalArchive(): ArchivedIncidentRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEYS.archive);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ArchivedIncidentRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalArchive(items: ArchivedIncidentRecord[]): void {
  try {
    localStorage.setItem(LOCAL_KEYS.archive, JSON.stringify(items.slice(0, 40)));
  } catch {
    // ignore
  }
}

// Cloud Firestore Persistence
export async function fetchCloudFirefighters(uid: string): Promise<Firefighter[]> {
  const path = 'firefighters';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Firefighter);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertCloudFirefighter(uid: string, ff: Firefighter, isNew: boolean): Promise<void> {
  const id = ff.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const path = `firefighters/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'firefighters', id), {
        id,
        ownerId: uid,
        name: clampStr(ff.name, 80) || 'Unbekannt',
        rank: clampStr(ff.rank, 48) || 'Feuerwehrmann',
        station: clampStr(ff.station, 64) || 'FRW 1 · Innenstadt',
        g263ValidUntil: clampStr(ff.g263ValidUntil, 16) || '2027-01-01',
        lastDrillDate: clampStr(ff.lastDrillDate, 16) || '2026-01-01',
        status: ff.status,
        defaultScbaType: ff.defaultScbaType,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'firefighters', id), {
        name: clampStr(ff.name, 80) || 'Unbekannt',
        rank: clampStr(ff.rank, 48) || 'Feuerwehrmann',
        station: clampStr(ff.station, 64) || 'FRW 1 · Innenstadt',
        g263ValidUntil: clampStr(ff.g263ValidUntil, 16) || '2027-01-01',
        lastDrillDate: clampStr(ff.lastDrillDate, 16) || '2026-01-01',
        status: ff.status,
        defaultScbaType: ff.defaultScbaType,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCloudFirefighter(id: string): Promise<void> {
  const path = `firefighters/${id}`;
  try {
    await deleteDoc(doc(db, 'firefighters', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteCloudFirefightersBatch(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const path = 'firefighters';
  try {
    const batch = writeBatch(db);
    for (const id of ids) {
      batch.delete(doc(db, 'firefighters', id));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchCloudIncidents(uid: string): Promise<{
  active: { incident: Incident; squads: Squad[]; logs: IncidentLog[] } | null;
  archived: ArchivedIncidentRecord[];
}> {
  const path = 'incidents';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    const incidents = snap.docs
      .map((d) => d.data() as Incident)
      .sort((a, b) => (b.startedAtIso || '').localeCompare(a.startedAtIso || ''));

    let active: { incident: Incident; squads: Squad[]; logs: IncidentLog[] } | null = null;
    const archived: ArchivedIncidentRecord[] = [];

    for (const inc of incidents) {
      const squadsPath = `incidents/${inc.id}/squads`;
      const logsPath = `incidents/${inc.id}/logs`;
      let squads: Squad[] = [];
      let logs: IncidentLog[] = [];
      try {
        const sqSnap = await getDocs(
          query(collection(db, squadsPath), where('ownerId', '==', uid), limit(30))
        );
        squads = sqSnap.docs.map((d) => d.data() as Squad);
      } catch (e) {
        handleFirestoreError(e, OperationType.LIST, squadsPath);
      }
      try {
        const lgSnap = await getDocs(
          query(collection(db, logsPath), where('ownerId', '==', uid), limit(100))
        );
        logs = lgSnap.docs
          .map((d) => d.data() as IncidentLog)
          .sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));
      } catch (e) {
        handleFirestoreError(e, OperationType.LIST, logsPath);
      }

      if (inc.status === 'active' && !active) {
        active = { incident: inc, squads, logs };
      } else if (inc.status === 'archived') {
        archived.push({ incident: inc, squads, logs });
      }
    }

    return { active, archived };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createCloudIncident(uid: string, inc: Incident): Promise<void> {
  const path = `incidents/${inc.id}`;
  try {
    await setDoc(doc(db, 'incidents', inc.id), {
      id: inc.id,
      ownerId: uid,
      incidentNumber: clampStr(inc.incidentNumber, 40) || 'BFK-EINSATZ',
      keyword: clampStr(inc.keyword, 96) || 'FEU 3 · Einsatz',
      location: clampStr(inc.location, 120) || 'Köln',
      supervisor: clampStr(inc.supervisor, 80) || 'ASÜ-Leiter',
      radioChannel: clampStr(inc.radioChannel, 48) || 'TMO 312',
      status: 'active',
      startedAtIso: clampStr(inc.startedAtIso, 40),
      endedAtIso: '',
      maydayOccurred: Boolean(inc.maydayOccurred),
      notes: clampStr(inc.notes, 600),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCloudIncidentFields(
  incidentId: string,
  fields: Partial<Pick<Incident, 'keyword' | 'location' | 'supervisor' | 'radioChannel' | 'notes' | 'maydayOccurred'>>
): Promise<void> {
  const path = `incidents/${incidentId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (fields.keyword !== undefined) payload.keyword = clampStr(fields.keyword, 96);
    if (fields.location !== undefined) payload.location = clampStr(fields.location, 120);
    if (fields.supervisor !== undefined) payload.supervisor = clampStr(fields.supervisor, 80);
    if (fields.radioChannel !== undefined) payload.radioChannel = clampStr(fields.radioChannel, 48);
    if (fields.notes !== undefined) payload.notes = clampStr(fields.notes, 600);
    if (fields.maydayOccurred !== undefined) payload.maydayOccurred = fields.maydayOccurred;
    await updateDoc(doc(db, 'incidents', incidentId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function archiveCloudIncident(
  incidentId: string,
  endedAtIso: string,
  notes: string,
  maydayOccurred: boolean
): Promise<void> {
  const path = `incidents/${incidentId}`;
  try {
    await updateDoc(doc(db, 'incidents', incidentId), {
      status: 'archived',
      endedAtIso: clampStr(endedAtIso, 40),
      notes: clampStr(notes, 600),
      maydayOccurred,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createCloudSquad(uid: string, squad: Squad): Promise<void> {
  const path = `incidents/${squad.incidentId}/squads/${squad.id}`;
  try {
    const sanitizedMembers = squad.members.slice(0, 3).map((m) => ({
      id: clampStr(m.id, 64),
      name: clampStr(m.name, 80) || 'AGT',
      roleLabel: clampStr(m.roleLabel, 32) || 'TM',
      startBar: Math.min(400, Math.max(0, Math.round(m.startBar))),
      lastBar: Math.min(400, Math.max(0, Math.round(m.lastBar))),
      deviceNumber: clampStr(m.deviceNumber, 32),
    }));
    await setDoc(doc(db, 'incidents', squad.incidentId, 'squads', squad.id), {
      id: squad.id,
      ownerId: uid,
      incidentId: squad.incidentId,
      callsign: clampStr(squad.callsign, 64) || 'Trupp',
      role: squad.role,
      task: clampStr(squad.task, 120) || 'Innenangriff',
      radioChannel: clampStr(squad.radioChannel, 48) || 'TMO 312',
      scbaType: squad.scbaType,
      workload: squad.workload,
      status: squad.status,
      memberCount: sanitizedMembers.length,
      members: sanitizedMembers,
      startTimeMs: squad.startTimeMs,
      targetTimeMs: squad.targetTimeMs,
      retreatTimeMs: squad.retreatTimeMs,
      endTimeMs: squad.endTimeMs,
      lastCheckTimeMs: squad.lastCheckTimeMs,
      lastKnownLocation: clampStr(squad.lastKnownLocation, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCloudSquadAction(
  incidentId: string,
  squadId: string,
  fields: Record<string, unknown>
): Promise<void> {
  const path = `incidents/${incidentId}/squads/${squadId}`;
  try {
    await updateDoc(doc(db, 'incidents', incidentId, 'squads', squadId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCloudSquadsBatch(
  incidentId: string,
  squadIds: string[]
): Promise<void> {
  if (squadIds.length === 0) return;
  const path = `incidents/${incidentId}/squads`;
  try {
    const batch = writeBatch(db);
    for (const squadId of squadIds) {
      batch.delete(doc(db, 'incidents', incidentId, 'squads', squadId));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function createCloudLog(uid: string, entry: IncidentLog): Promise<void> {
  const path = `incidents/${entry.incidentId}/logs/${entry.id}`;
  try {
    await setDoc(doc(db, 'incidents', entry.incidentId, 'logs', entry.id), {
      id: entry.id,
      ownerId: uid,
      incidentId: entry.incidentId,
      timestampIso: clampStr(entry.timestampIso, 40),
      elapsedLabel: clampStr(entry.elapsedLabel, 24),
      category: entry.category,
      squadCallsign: clampStr(entry.squadCallsign, 64),
      message: clampStr(entry.message, 320),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function seedCloudFirefightersBatch(
  uid: string,
  firefighters: Firefighter[]
): Promise<void> {
  const path = 'firefighters';
  try {
    const batch = writeBatch(db);
    for (const ff of firefighters.slice(0, 10)) {
      const ref = doc(db, 'firefighters', ff.id);
      batch.set(ref, {
        ...ff,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
