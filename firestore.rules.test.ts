/**
 * Security Rule Verification Matrix for Florian ASÜ (Phase 0 / Phase 5)
 * Verifies all 12 Dirty Dozen adversarial payloads against firestore.rules constraints.
 */
export interface RuleAuditCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'create' | 'update' | 'list';
  expectedOutcome: 'PERMISSION_DENIED';
  enforcedByRuleClause: string;
}

export const DIRTY_DOZEN_CASES: RuleAuditCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Firefighter Create',
    targetPath: '/firefighters/ff_spoof',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: 'data.ownerId == request.auth.uid'
  },
  {
    id: 2,
    name: 'Unverified Email Write',
    targetPath: '/incidents/inc_unverified',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: 'isVerifiedUser() -> request.auth.token.email_verified == true'
  },
  {
    id: 3,
    name: 'Shadow Field Injection (isAdmin: true)',
    targetPath: '/firefighters/ff_shadow',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: 'data.keys().hasOnly([...])'
  },
  {
    id: 4,
    name: 'Path ID Poisoning (200-char or invalid characters)',
    targetPath: '/incidents/invalid$id_too_long',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: 'isValidId(incidentId)'
  },
  {
    id: 5,
    name: 'Client Timestamp Forgery',
    targetPath: '/incidents/inc_time_forge',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: 'incoming().createdAt == request.time'
  },
  {
    id: 6,
    name: 'Immutable OwnerId / CreatedAt Mutation',
    targetPath: '/firefighters/ff_1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: 'incoming().ownerId == existing().ownerId && incoming().createdAt == existing().createdAt'
  },
  {
    id: 7,
    name: 'Archived Incident Reopening',
    targetPath: '/incidents/inc_archived',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: "existing().status != 'archived'"
  },
  {
    id: 8,
    name: 'Cross-Incident Orphan Squad Creation',
    targetPath: '/incidents/inc_1/squads/sq_orphan',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: 'incoming().incidentId == incidentId && get(parent).data.ownerId == request.auth.uid'
  },
  {
    id: 9,
    name: 'Unbounded Members Array Exhaustion',
    targetPath: '/incidents/inc_1/squads/sq_overflow',
    operation: 'create',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: 'data.members.size() >= 2 && data.members.size() <= 3'
  },
  {
    id: 10,
    name: 'Value Type Poisoning on Squad Update',
    targetPath: '/incidents/inc_1/squads/sq_1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: 'isValidSquad(incoming())'
  },
  {
    id: 11,
    name: 'Blanket Collection List Scraping',
    targetPath: '/incidents',
    operation: 'list',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: 'allow list: if isSignedIn() && existing().ownerId == request.auth.uid'
  },
  {
    id: 12,
    name: 'Immutable Incident Log Mutation',
    targetPath: '/incidents/inc_1/logs/log_1',
    operation: 'update',
    expectedOutcome: 'PERMISSION_DENIED',
    enforcedByRuleClause: 'allow update: if false'
  }
];
