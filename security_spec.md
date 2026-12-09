# Security Specification: Florian ASÜ (Atemschutzüberwachung)

## 1. Data Invariants
1. **Strict Ownership**: Every `firefighter`, `incident`, `squad`, and `incidentLog` document belongs to a single authenticated and email-verified user (`ownerId == request.auth.uid`). No blanket reads or cross-user list queries are allowed.
2. **Master Gate Relational Sync**: `squads` and `logs` live as subcollections under `/incidents/{incidentId}` and MUST verify parent incident existence and ownership via `get(...)` on `/incidents/{incidentId}` as well as `incoming().incidentId == incidentId`.
3. **Terminal State Locking**: Once an `incident` reaches `status == 'archived'`, no further updates to the incident or additions/updates to its `squads` or `logs` are permitted (only reading or full owner deletion). Once a `squad` reaches `status == 'finished'`, it cannot transition back to active states.
4. **Temporal & Identity Integrity**: `createdAt == request.time` on creation, `updatedAt == request.time` on update, `ownerId` and `createdAt` are immutable across updates.
5. **Bounded Arrays & Strict String Lengths**: `squad.members` is strictly bounded (`size() >= 2 && size() <= 3`) with validated first-element structure. Every string field enforces explicit `.size()` boundaries matching `firebase-blueprint.json`.

## 2. "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (Create Firefighter)**: Authenticated user `uid_attacker` creates `/firefighters/ff1` with `ownerId: "uid_victim"`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/incidents/inc1`. Expected: `PERMISSION_DENIED`.
3. **Ghost / Shadow Field Injection**: Owner creates `/firefighters/ff1` with an extra shadow field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
4. **Path ID Poisoning**: Owner creates `/incidents/<200-char-junk-id>` or `/incidents/bad$id`. Expected: `PERMISSION_DENIED`.
5. **Client Timestamp Forgery**: Owner creates `/incidents/inc1` with `createdAt: "2020-01-01T00:00:00Z"` instead of server timestamp. Expected: `PERMISSION_DENIED`.
6. **Immutable Owner Tampering**: Owner updates `/firefighters/ff1` attempting to mutate `ownerId` or `createdAt`. Expected: `PERMISSION_DENIED`.
7. **Terminal State Reopening**: Owner updates an already `'archived'` `/incidents/inc1` back to `status: 'active'`. Expected: `PERMISSION_DENIED`.
8. **Cross-Incident Orphan Squad**: Owner tries to create `/incidents/inc1/squads/sq1` with `incidentId: "inc2"` or when `inc1` belongs to another user. Expected: `PERMISSION_DENIED`.
9. **Unbounded Array / Payload Exhaustion**: Owner creates `/incidents/inc1/squads/sq1` with `members` array containing 10 elements (`size() > 3`). Expected: `PERMISSION_DENIED`.
10. **Value Type Poisoning on Update**: Owner updates `squad.status` with a boolean `true` or a 10KB string. Expected: `PERMISSION_DENIED`.
11. **Blanket List Query Scraping**: Attacker runs `list` on `/firefighters` or `/incidents` without filtering by `ownerId == request.auth.uid`. Expected: `PERMISSION_DENIED`.
12. **Immutable Log Mutation**: Owner attempts to `update` an existing `/incidents/inc1/logs/log1` entry to rewrite history. Expected: `PERMISSION_DENIED`.
