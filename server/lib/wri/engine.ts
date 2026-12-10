// WRI scoring and confidence engine (WP-0302). PURE: evidence and a model in,
// outputs out. No database, no clock (the caller passes `asOf`), no I/O.
// The same inputs always produce the same outputs, so every model version can
// be replayed against stored evidence (WRI-GOV-001 historical cohort tests).
import { WRI_DIMENSIONS, type EvidenceLevel, type EvidenceStatus, type WriDimension } from './dimensions.js';
import type { WriModel } from './model.js';

export interface EngineRating {
  /** BARS level 1–5. `not_exercised` never reaches the engine (BARS §3). */
  level: 1 | 2 | 3 | 4 | 5;
  /** Per-dimension rubric key, e.g. `bars.d5.v1` (contract §4). */
  rubric: string;
}

export interface EngineEvidence {
  id: string;
  level: EvidenceLevel;
  kind: 'observation' | 'evaluation';
  evidenceType: string;
  status: EvidenceStatus;
  sourceRef: string;
  actorUserId: string | null;
  actorModel: string | null;
  occurredAt: Date;
  instrumentVersion: string | null;
  eligibleDimensions: readonly string[];
  /** Ratings by dimension, for evaluations. */
  ratings: Partial<Record<WriDimension, EngineRating>>;
}

export type Band = 'developing' | 'competent' | 'strong' | 'outstanding';
export type ConfidenceBand = 'none' | 'provisional' | 'medium' | 'high';

export interface DimensionOutput {
  measured: boolean;
  /** Internal continuous estimate on BARS 1–5. Never sent to a client (SEC-011). */
  estimate: number | null;
  band: Band | null;
  confidence: number;
  confidenceBand: ConfidenceBand;
  contributions: number;
  contexts: number;
  levels: EvidenceLevel[];
  /** Why a dimension with ratings is still not measured, if so. */
  notMeasuredReason: 'no_evidence' | 'needs_time_separated_evidence' | 'needs_direct_evidence' | null;
}

export interface WriOutputs {
  modelVersion: string;
  provisional: true;
  overall: {
    estimate: number | null;
    band: Band | null;
    confidence: number;
    confidenceBand: ConfidenceBand;
    measured: number;
    total: number;
  };
  dimensions: Record<WriDimension, DimensionOutput>;
  coverage: {
    measured: WriDimension[];
    notMeasured: WriDimension[];
    levels: Record<EvidenceLevel, number>;
  };
  /** Trajectory is computed across snapshots (WP-0304), never from one evidence set. */
  trajectory: null;
  evidenceWindow: { start: string | null; end: string | null };
}

export interface Contribution {
  nodeId: string;
  dimension: WriDimension;
  rating: number;
  level: EvidenceLevel;
  weight: number;
  rubric: string;
  instrumentVersion: string | null;
}

export interface Exclusion {
  nodeId: string;
  reason: 'status' | 'no_ratings' | 'outside_ceiling';
  status?: EvidenceStatus;
  dimension?: string;
}

export interface EngineResult {
  outputs: WriOutputs;
  contributions: Contribution[];
  excluded: Exclusion[];
  /** Every rubric and instrument version that contributed (WRI spec §7). */
  rubricVersions: string[];
}

const LEVEL_ORDER: EvidenceLevel[] = ['E0', 'E1', 'E2', 'E3', 'E4'];
const DAY_MS = 86_400_000;
const round = (value: number, places = 6) => Math.round(value * 10 ** places) / 10 ** places;

export function bandFor(estimate: number, model: Readonly<WriModel>): Band {
  if (estimate >= model.bandCuts.outstanding) return 'outstanding';
  if (estimate >= model.bandCuts.strong) return 'strong';
  if (estimate >= model.bandCuts.competent) return 'competent';
  return 'developing';
}

export function confidenceBandFor(confidence: number, model: Readonly<WriModel>): ConfidenceBand {
  if (confidence <= 0) return 'none';
  if (confidence >= model.confidence.bands.high) return 'high';
  if (confidence >= model.confidence.bands.medium) return 'medium';
  return 'provisional';
}

/** Rater identity for independence: a person, or one instrument counts once. */
function sourceOf(node: EngineEvidence): string {
  if (node.actorUserId) return `user:${node.actorUserId}`;
  if (node.actorModel) return `model:${node.actorModel}`;
  return `system:${node.evidenceType}`;
}

const saturate = (value: number, scale: number) => 1 - Math.exp(-value / scale);

interface Weighted {
  node: EngineEvidence;
  rating: number;
  rubric: string;
  base: number;
  decay: number;
  weight: number;
}

export function computeWri(evidence: readonly EngineEvidence[], model: Readonly<WriModel>, asOf: Date): EngineResult {
  const excluded: Exclusion[] = [];
  const contributions: Contribution[] = [];
  const levelCounts: Record<EvidenceLevel, number> = { E0: 0, E1: 0, E2: 0, E3: 0, E4: 0 };

  // Deterministic order regardless of input order.
  const nodes = [...evidence].sort((a, b) => a.id.localeCompare(b.id));
  const active = nodes.filter((node) => {
    if (node.status !== 'active') {
      excluded.push({ nodeId: node.id, reason: 'status', status: node.status });
      return false;
    }
    levelCounts[node.level] += 1;
    if (node.kind !== 'evaluation' || Object.keys(node.ratings).length === 0) {
      // Observations inform confidence history but carry no rating in v1.
      excluded.push({ nodeId: node.id, reason: 'no_ratings' });
      return false;
    }
    return true;
  });

  const times = active.map((n) => n.occurredAt.getTime());
  const dimensions = {} as Record<WriDimension, DimensionOutput>;

  for (const dimension of WRI_DIMENSIONS) {
    const weighted: Weighted[] = [];
    for (const node of active) {
      const rating = node.ratings[dimension];
      if (!rating) continue;
      // The eligible dimensions are a ceiling (contract §5, WRI spec §4 rule 1).
      if (!node.eligibleDimensions.includes(dimension)) {
        excluded.push({ nodeId: node.id, reason: 'outside_ceiling', dimension });
        continue;
      }
      const ageDays = Math.max(0, (asOf.getTime() - node.occurredAt.getTime()) / DAY_MS);
      const decay = Math.pow(0.5, ageDays / model.recencyHalfLifeDays);
      const base = model.levelWeight[node.level];
      weighted.push({ node, rating: rating.level, rubric: rating.rubric, base, decay, weight: base * decay });
    }

    // Recommendations: at most `recommendationShareCap` of the dimension's weight.
    const isRec = (w: Weighted) => model.recommendationTypes.includes(w.node.evidenceType);
    const recWeight = weighted.filter(isRec).reduce((s, w) => s + w.weight, 0);
    const otherWeight = weighted.filter((w) => !isRec(w)).reduce((s, w) => s + w.weight, 0);
    if (recWeight > 0 && otherWeight > 0) {
      const allowed = (model.recommendationShareCap / (1 - model.recommendationShareCap)) * otherWeight;
      if (recWeight > allowed) {
        const scale = allowed / recWeight;
        for (const w of weighted) if (isRec(w)) w.weight *= scale;
      }
    }

    // Recommendations are capped support, never evidence on their own (PDR-0023 §1):
    // a dimension needs direct evidence to be measured, and only direct evidence
    // counts toward time separation and confidence.
    const direct = weighted.filter((w) => !isRec(w));
    const rule = model.timeSeparated[dimension];
    let notMeasuredReason: DimensionOutput['notMeasuredReason'] = weighted.length ? null : 'no_evidence';
    if (weighted.length && direct.length === 0) notMeasuredReason = 'needs_direct_evidence';
    if (!notMeasuredReason && rule) {
      const sortedTimes = direct.map((w) => w.node.occurredAt.getTime()).sort((a, b) => a - b);
      const spanDays = (sortedTimes[sortedTimes.length - 1]! - sortedTimes[0]!) / DAY_MS;
      if (direct.length < rule.minObservations || spanDays < rule.minDaysApart) notMeasuredReason = 'needs_time_separated_evidence';
    }

    if (notMeasuredReason) {
      dimensions[dimension] = {
        measured: false, estimate: null, band: null, confidence: 0, confidenceBand: 'none',
        contributions: 0, contexts: 0, levels: [], notMeasuredReason,
      };
      continue;
    }

    const total = weighted.reduce((s, w) => s + w.weight, 0);
    const estimate = weighted.reduce((s, w) => s + w.weight * w.rating, 0) / total;

    // Confidence: computed from the evidence's structure, never from the estimate,
    // and bounded by its weakest input (WRI spec §6).
    const directTotal = direct.reduce((s, w) => s + w.weight, 0);
    const sumSq = direct.reduce((s, w) => s + w.weight * w.weight, 0);
    const effectiveN = (directTotal * directTotal) / sumSq;
    const contexts = new Set(direct.map((w) => w.node.sourceRef)).size;
    const sources = new Set(direct.map((w) => sourceOf(w.node))).size;
    const recency = direct.reduce((s, w) => s + w.base * w.decay, 0) / direct.reduce((s, w) => s + w.base, 0);
    const levels = [...new Set(direct.map((w) => w.node.level))].sort((a, b) => LEVEL_ORDER.indexOf(a) - LEVEL_ORDER.indexOf(b));
    const strongest = levels[levels.length - 1]!;
    const confidence = Math.min(
      saturate(effectiveN, model.confidence.countScale),
      saturate(contexts, model.confidence.contextScale),
      saturate(sources, model.confidence.sourceScale),
      recency,
      model.confidence.levelCap[strongest],
    );

    for (const w of weighted) {
      contributions.push({
        nodeId: w.node.id, dimension, rating: w.rating, level: w.node.level, weight: round(w.weight),
        rubric: w.rubric, instrumentVersion: w.node.instrumentVersion,
      });
    }
    dimensions[dimension] = {
      measured: true,
      estimate: round(estimate),
      band: bandFor(estimate, model),
      confidence: round(confidence),
      confidenceBand: confidenceBandFor(confidence, model),
      contributions: direct.length,
      contexts,
      levels,
      notMeasuredReason: null,
    };
  }

  const measured = WRI_DIMENSIONS.filter((d) => dimensions[d].measured);
  const notMeasured = WRI_DIMENSIONS.filter((d) => !dimensions[d].measured);

  // Overall: a simple mean across MEASURED dimensions only (WP-0302 decision 1,
  // PDR-0012). Its confidence is the median dimension confidence, held back by coverage.
  let overallEstimate: number | null = null;
  let overallConfidence = 0;
  if (measured.length) {
    overallEstimate = measured.reduce((s, d) => s + dimensions[d].estimate!, 0) / measured.length;
    const confs = measured.map((d) => dimensions[d].confidence).sort((a, b) => a - b);
    const mid = Math.floor(confs.length / 2);
    overallConfidence = confs.length % 2 ? confs[mid]! : (confs[mid - 1]! + confs[mid]!) / 2;
    const c = model.confidence;
    if (measured.length < c.minMeasuredForMedium) overallConfidence = Math.min(overallConfidence, c.bands.medium - 0.01);
    else if (measured.length < c.minMeasuredForHigh) overallConfidence = Math.min(overallConfidence, c.bands.high - 0.01);
  }

  const contributingTimes = contributions.length
    ? active.filter((n) => contributions.some((c) => c.nodeId === n.id)).map((n) => n.occurredAt.getTime())
    : times;

  return {
    outputs: {
      modelVersion: model.version,
      provisional: true,
      overall: {
        estimate: overallEstimate === null ? null : round(overallEstimate),
        band: overallEstimate === null ? null : bandFor(overallEstimate, model),
        confidence: round(overallConfidence),
        confidenceBand: confidenceBandFor(overallConfidence, model),
        measured: measured.length,
        total: WRI_DIMENSIONS.length,
      },
      dimensions,
      coverage: { measured, notMeasured, levels: levelCounts },
      trajectory: null,
      evidenceWindow: {
        start: contributingTimes.length ? new Date(Math.min(...contributingTimes)).toISOString() : null,
        end: contributingTimes.length ? new Date(Math.max(...contributingTimes)).toISOString() : null,
      },
    },
    contributions,
    excluded,
    rubricVersions: [...new Set(contributions.flatMap((c) => [c.rubric, c.instrumentVersion].filter((v): v is string => Boolean(v))))].sort(),
  };
}
