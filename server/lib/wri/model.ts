// WRI model configuration (WP-0301). Versioned in code so that any change is a
// reviewed pull request (WRI-GOV-001: model changes require governed approval).
// EVERY coefficient here is PROVISIONAL (WRI-004, WRI spec §9): a pilot starting
// point, not scientific truth. Changing a value means a new version key; a
// published version is frozen and its hash is pinned by a test.
import { createHash } from 'node:crypto';
import type { EvidenceLevel, WriDimension } from './dimensions.js';

export interface WriModel {
  version: string;
  provisional: true;
  /** Relative weight of evidence by level (WRI spec §4 rule 2). */
  levelWeight: Record<EvidenceLevel, number>;
  /** Evidence types treated as recommendations, capped as a share of a dimension's weight (PDR-0023 §1). */
  recommendationTypes: readonly string[];
  recommendationShareCap: number;
  /** Continuous recency decay, never a cliff (WRI spec §4 rule 5). */
  recencyHalfLifeDays: number;
  /** D7 needs time-separated observations (WRI spec §4 rule 7). */
  timeSeparated: Partial<Record<WriDimension, { minObservations: number; minDaysApart: number }>>;
  confidence: {
    countScale: number;
    contextScale: number;
    sourceScale: number;
    /** Highest confidence reachable by the strongest level present. */
    levelCap: Record<EvidenceLevel, number>;
    bands: { medium: number; high: number };
    /** Overall confidence stays provisional until this many dimensions are measured. */
    minMeasuredForMedium: number;
    minMeasuredForHigh: number;
  };
  /** Band cut points on the BARS 1–5 scale (PDR-0023 §2). */
  bandCuts: { competent: number; strong: number; outstanding: number };
}

export const WRI_MODEL_V1: Readonly<WriModel> = Object.freeze({
  version: 'wri.model.v1',
  provisional: true,
  levelWeight: Object.freeze({ E0: 0.25, E1: 0.5, E2: 1, E3: 1.5, E4: 2 }),
  recommendationTypes: Object.freeze(['recommendation.colleague']),
  recommendationShareCap: 0.1,
  recencyHalfLifeDays: 365,
  timeSeparated: Object.freeze({ adaptability_learning: Object.freeze({ minObservations: 2, minDaysApart: 7 }) }),
  confidence: Object.freeze({
    countScale: 4,
    contextScale: 2,
    sourceScale: 1.5,
    // E0 alone never lifts above provisional; without verified real work (E3/E4)
    // confidence cannot reach high (`wri.confidence.high.body`).
    levelCap: Object.freeze({ E0: 0.3, E1: 0.5, E2: 0.7, E3: 1, E4: 1 }),
    bands: Object.freeze({ medium: 0.45, high: 0.75 }),
    minMeasuredForMedium: 3,
    minMeasuredForHigh: 6,
  }),
  bandCuts: Object.freeze({ competent: 2.5, strong: 3.5, outstanding: 4.5 }),
}) as Readonly<WriModel>;

export const ACTIVE_WRI_MODEL = WRI_MODEL_V1;

/** Stable hash of a model's coefficients, stored on every snapshot. */
export function modelHash(model: Readonly<WriModel>): string {
  const canonical = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.keys(value as object).sort().map((k) => [k, canonical((value as Record<string, unknown>)[k])]));
    }
    return value;
  };
  return createHash('sha256').update(JSON.stringify(canonical(model))).digest('hex');
}
