// The ten canonical WRI dimensions (Master PRD §12.1, PDR-0002). Pure: shared
// by the schema, the engine and the web app. Keys are stable identifiers; the
// display names live in COPY_DICTIONARY.md §3 (`wri.dimension.<key>`).

export const WRI_DIMENSIONS = [
  'critical_thinking',
  'problem_solving',
  'initiative_ownership',
  'reliability_execution',
  'communication',
  'collaboration_teamwork',
  'adaptability_learning',
  'professional_discipline',
  'leadership_readiness',
  'contribution_service',
] as const;

export type WriDimension = (typeof WRI_DIMENSIONS)[number];

/** BARS v1 rubric keys per dimension (specs/rubrics/BARS_v1.md §1). */
export const BARS_KEY: Record<WriDimension, string> = {
  critical_thinking: 'bars.d1.v1',
  problem_solving: 'bars.d2.v1',
  initiative_ownership: 'bars.d3.v1',
  reliability_execution: 'bars.d4.v1',
  communication: 'bars.d5.v1',
  collaboration_teamwork: 'bars.d6.v1',
  adaptability_learning: 'bars.d7.v1',
  professional_discipline: 'bars.d8.v1',
  leadership_readiness: 'bars.d9.v1',
  contribution_service: 'bars.d10.v1',
};

export const EVIDENCE_LEVELS = ['E0', 'E1', 'E2', 'E3', 'E4'] as const;
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];

export const EVIDENCE_KINDS = ['observation', 'evaluation'] as const;
export const EVIDENCE_STATUSES = ['pending', 'active', 'disputed', 'quarantined', 'withdrawn', 'superseded'] as const;
export type EvidenceStatus = (typeof EVIDENCE_STATUSES)[number];
export const EVIDENCE_VISIBILITIES = ['private', 'members', 'public'] as const;
export const ACTOR_RELATIONSHIPS = ['client', 'supervisor', 'employer', 'peer', 'system', 'self'] as const;
export type ActorRelationship = (typeof ACTOR_RELATIONSHIPS)[number];

/** Allowed status transitions (Evidence Graph contract §6). */
export const STATUS_TRANSITIONS: Record<EvidenceStatus, readonly EvidenceStatus[]> = {
  pending: ['active', 'withdrawn'],
  active: ['superseded', 'disputed', 'withdrawn'],
  disputed: ['quarantined', 'active', 'withdrawn', 'superseded'],
  quarantined: ['active', 'withdrawn', 'superseded'],
  withdrawn: [],
  superseded: [],
};

export const DISPUTE_CATEGORIES = ['did_not_happen', 'inaccurate_detail', 'unfair_characterisation', 'wrong_person', 'other'] as const;
