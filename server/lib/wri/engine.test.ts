// WP-0302 fixture suite. These fixtures are the regression suite for every
// future model version (Sprint 3 plan, "Test evidence"). Weakening the
// confidence-rises-while-estimate-falls test is prohibited.
import { describe, expect, it } from 'vitest';
import { computeWri, type EngineEvidence } from './engine.js';
import { WRI_MODEL_V1, modelHash } from './model.js';
import { BARS_KEY, WRI_DIMENSIONS, type WriDimension } from './dimensions.js';

const asOf = new Date('2026-12-10T00:00:00Z');
const daysAgo = (n: number) => new Date(asOf.getTime() - n * 86_400_000);
let seq = 0;

type LooseRatings = Partial<Record<keyof EngineEvidence['ratings'], { level: 1 | 2 | 3 | 4 | 5; rubric?: string }>>;
function rated(overrides: Omit<Partial<EngineEvidence>, 'ratings'> & { ratings: LooseRatings }): EngineEvidence {
  seq += 1;
  const dims = Object.keys(overrides.ratings);
  return {
    id: `node-${String(seq).padStart(3, '0')}`,
    level: 'E2',
    kind: 'evaluation',
    evidenceType: 'levav28.scenario_attempt',
    status: 'active',
    sourceRef: `attempt-${seq}`,
    actorUserId: null,
    actorModel: 'rater-model',
    occurredAt: daysAgo(10),
    eligibleDimensions: dims,
    instrumentVersion: 'levav28.scenario.test.v1',
    ...overrides,
    ratings: Object.fromEntries(Object.entries(overrides.ratings).map(([d, r]) => [d, { rubric: BARS_KEY[d as WriDimension], ...r }])) as EngineEvidence['ratings'],
  };
}

describe('WRI engine v1', () => {
  it('pins the published model: changing a coefficient needs a new version key', () => {
    expect(WRI_MODEL_V1.version).toBe('wri.model.v1');
    expect(WRI_MODEL_V1.provisional).toBe(true);
    expect(modelHash(WRI_MODEL_V1)).toMatchInlineSnapshot(`"fb0959ddfd7ae5766b466e5cbab3018f366932d49224556951b0e73c43b12cea"`);
  });

  it('is deterministic: the same evidence in any order gives identical results', () => {
    const evidence = [
      rated({ ratings: { communication: { level: 3 }, critical_thinking: { level: 4 } } }),
      rated({ ratings: { communication: { level: 4 } }, occurredAt: daysAgo(40) }),
      rated({ ratings: { problem_solving: { level: 2 } }, level: 'E3', actorUserId: 'client-1', actorModel: null }),
    ];
    const a = computeWri(evidence, WRI_MODEL_V1, asOf);
    const b = computeWri([...evidence].reverse(), WRI_MODEL_V1, asOf);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
  });

  it('never turns absent evidence into a score: unmeasured is not measured, not zero', () => {
    const { outputs } = computeWri([rated({ ratings: { communication: { level: 3 } } })], WRI_MODEL_V1, asOf);
    const leadership = outputs.dimensions.leadership_readiness;
    expect(leadership).toMatchObject({ measured: false, estimate: null, band: null, confidenceBand: 'none', notMeasuredReason: 'no_evidence' });
    expect(outputs.coverage.notMeasured).toContain('leadership_readiness');
    expect(outputs.overall.measured).toBe(1);
    // The overall estimate is over measured dimensions only.
    expect(outputs.overall.estimate).toBe(3);
  });

  it('with no evidence at all, produces no estimate and no confidence', () => {
    const { outputs } = computeWri([], WRI_MODEL_V1, asOf);
    expect(outputs.overall).toMatchObject({ estimate: null, band: null, confidenceBand: 'none', measured: 0, total: 10 });
    expect(WRI_DIMENSIONS.every((d) => !outputs.dimensions[d].measured)).toBe(true);
  });

  it('lets confidence rise while the estimate falls when stronger evidence reveals a weakness', () => {
    const before = [
      rated({ ratings: { reliability_execution: { level: 4 } }, sourceRef: 'attempt-a' }),
      rated({ ratings: { reliability_execution: { level: 4 } }, sourceRef: 'attempt-b' }),
    ];
    const verifiedWeakness = rated({
      ratings: { reliability_execution: { level: 2 } },
      level: 'E3',
      evidenceType: 'review.employer',
      actorUserId: 'employer-1',
      actorModel: null,
      sourceRef: 'review-1',
    });
    const a = computeWri(before, WRI_MODEL_V1, asOf).outputs.dimensions.reliability_execution;
    const b = computeWri([...before, verifiedWeakness], WRI_MODEL_V1, asOf).outputs.dimensions.reliability_execution;
    expect(b.estimate!).toBeLessThan(a.estimate!);
    expect(b.confidence).toBeGreaterThan(a.confidence);
  });

  it('never lets a node move a dimension outside its declared ceiling', () => {
    const node = rated({ ratings: { communication: { level: 4 }, leadership_readiness: { level: 5 } } });
    node.eligibleDimensions = ['communication'];
    const { outputs, excluded } = computeWri([node], WRI_MODEL_V1, asOf);
    expect(outputs.dimensions.leadership_readiness.measured).toBe(false);
    expect(excluded).toContainEqual({ nodeId: node.id, reason: 'outside_ceiling', dimension: 'leadership_readiness' });
  });

  it('excludes disputed, quarantined, withdrawn, superseded and pending evidence, and says so', () => {
    const statuses = ['disputed', 'quarantined', 'withdrawn', 'superseded', 'pending'] as const;
    const nodes = statuses.map((status) => rated({ ratings: { communication: { level: 1 } }, status }));
    const counted = rated({ ratings: { communication: { level: 4 } } });
    const { outputs, excluded } = computeWri([...nodes, counted], WRI_MODEL_V1, asOf);
    expect(outputs.dimensions.communication.estimate).toBe(4);
    for (const node of nodes) expect(excluded).toContainEqual({ nodeId: node.id, reason: 'status', status: node.status });
  });

  it('keeps self-declared evidence alone at provisional confidence', () => {
    const selfOnly = [1, 2, 3, 4, 5, 6].map((i) => rated({
      ratings: { communication: { level: 5 } }, level: 'E0', evidenceType: 'self.rated_sample',
      actorUserId: `colleague-${i}`, actorModel: null, sourceRef: `sample-${i}`,
    }));
    const dim = computeWri(selfOnly, WRI_MODEL_V1, asOf).outputs.dimensions.communication;
    expect(dim.confidenceBand).toBe('provisional');
  });

  it('never measures a dimension from recommendations alone, however many', () => {
    const recs = [1, 2, 3].map((i) => rated({
      ratings: { leadership_readiness: { level: 5 }, adaptability_learning: { level: 5 } }, level: 'E3', evidenceType: 'recommendation.colleague',
      actorUserId: `peer-${i}`, actorModel: null, sourceRef: `rec-${i}`, occurredAt: daysAgo(10 + i * 20),
    }));
    const { outputs } = computeWri(recs, WRI_MODEL_V1, asOf);
    expect(outputs.dimensions.leadership_readiness).toMatchObject({ measured: false, band: null, notMeasuredReason: 'needs_direct_evidence' });
    expect(outputs.dimensions.adaptability_learning.measured).toBe(false);
    expect(outputs.overall).toMatchObject({ measured: 0, band: null });
  });

  it('does not let capped recommendations raise confidence as independent sources', () => {
    const sims = [1, 2, 3].map((i) => rated({ ratings: { communication: { level: 3 } }, sourceRef: `attempt-c${i}` }));
    const recs = [1, 2].map((i) => rated({
      ratings: { communication: { level: 5 } }, level: 'E3', evidenceType: 'recommendation.colleague',
      actorUserId: `peer-${i}`, actorModel: null, sourceRef: `rec-c${i}`,
    }));
    const without = computeWri(sims, WRI_MODEL_V1, asOf).outputs.dimensions.communication;
    const withRecs = computeWri([...sims, ...recs], WRI_MODEL_V1, asOf).outputs.dimensions.communication;
    expect(withRecs.confidence).toBe(without.confidence);
    expect(withRecs.contributions).toBe(3);
  });

  it('records every rubric and instrument version that contributed', () => {
    const { rubricVersions, contributions } = computeWri([rated({ ratings: { communication: { level: 3 } } })], WRI_MODEL_V1, asOf);
    expect(rubricVersions).toEqual(['bars.d5.v1', 'levav28.scenario.test.v1']);
    expect(contributions[0]).toMatchObject({ rubric: 'bars.d5.v1', instrumentVersion: 'levav28.scenario.test.v1' });
  });

  it('does not give high confidence to a dense history from a single source', () => {
    const oneClient = Array.from({ length: 20 }, (_, i) => rated({
      ratings: { reliability_execution: { level: 4 } }, level: 'E3', evidenceType: 'review.employer',
      actorUserId: 'client-1', actorModel: null, sourceRef: `assignment-${i}`,
    }));
    const threeClients = [1, 2, 3].map((i) => rated({
      ratings: { reliability_execution: { level: 4 } }, level: 'E3', evidenceType: 'review.employer',
      actorUserId: `client-${i}`, actorModel: null, sourceRef: `assignment-x${i}`,
    }));
    const dense = computeWri(oneClient, WRI_MODEL_V1, asOf).outputs.dimensions.reliability_execution;
    const diverse = computeWri(threeClients, WRI_MODEL_V1, asOf).outputs.dimensions.reliability_execution;
    expect(dense.confidenceBand).not.toBe('high');
    expect(diverse.confidence).toBeGreaterThan(dense.confidence);
  });

  it('caps simulation-only evidence below high confidence: high needs verified real work', () => {
    const many = Array.from({ length: 15 }, () => rated({ ratings: { critical_thinking: { level: 3 } } }));
    expect(computeWri(many, WRI_MODEL_V1, asOf).outputs.dimensions.critical_thinking.confidenceBand).not.toBe('high');
  });

  it('caps recommendations at 10% of a dimension’s weight', () => {
    const simulation = rated({ ratings: { communication: { level: 3 } } });
    const recs = [1, 2, 3, 4, 5].map((i) => rated({
      ratings: { communication: { level: 5 } }, level: 'E3', evidenceType: 'recommendation.colleague',
      actorUserId: `peer-${i}`, actorModel: null, sourceRef: `rec-${i}`,
    }));
    const { outputs, contributions } = computeWri([simulation, ...recs], WRI_MODEL_V1, asOf);
    const recWeight = contributions.filter((c) => c.nodeId !== simulation.id).reduce((s, c) => s + c.weight, 0);
    const total = contributions.reduce((s, c) => s + c.weight, 0);
    expect(recWeight / total).toBeCloseTo(0.1, 5);
    // 90% at 3 and 10% at 5.
    expect(outputs.dimensions.communication.estimate).toBeCloseTo(3.2, 5);
  });

  it('needs two time-separated observations before measuring adaptability', () => {
    const one = rated({ ratings: { adaptability_learning: { level: 4 } } });
    const sameWeek = rated({ ratings: { adaptability_learning: { level: 4 } }, occurredAt: daysAgo(12) });
    const later = rated({ ratings: { adaptability_learning: { level: 4 } }, occurredAt: daysAgo(30) });
    expect(computeWri([one], WRI_MODEL_V1, asOf).outputs.dimensions.adaptability_learning.notMeasuredReason).toBe('needs_time_separated_evidence');
    expect(computeWri([one, sameWeek], WRI_MODEL_V1, asOf).outputs.dimensions.adaptability_learning.measured).toBe(false);
    expect(computeWri([one, later], WRI_MODEL_V1, asOf).outputs.dimensions.adaptability_learning.measured).toBe(true);
  });

  it('decays old evidence continuously instead of dropping it', () => {
    const recent = rated({ ratings: { communication: { level: 2 } }, occurredAt: daysAgo(0) });
    const old = rated({ ratings: { communication: { level: 4 } }, occurredAt: daysAgo(730) });
    const { contributions, outputs } = computeWri([recent, old], WRI_MODEL_V1, asOf);
    const oldWeight = contributions.find((c) => c.nodeId === old.id)!.weight;
    expect(oldWeight).toBeGreaterThan(0);
    expect(oldWeight).toBeCloseTo(0.25, 5); // two half-lives
    expect(outputs.dimensions.communication.estimate!).toBeLessThan(3);
  });

  it('maps estimates to bands on the BARS scale', () => {
    const at = (level: 1 | 2 | 3 | 4 | 5) => computeWri([rated({ ratings: { communication: { level } } })], WRI_MODEL_V1, asOf).outputs.dimensions.communication.band;
    expect([at(1), at(2), at(3), at(4), at(5)]).toEqual(['developing', 'developing', 'competent', 'strong', 'outstanding']);
  });

  it('holds overall confidence at provisional until enough dimensions are measured', () => {
    const strong = [1, 2, 3, 4, 5, 6].map((i) => rated({
      ratings: { communication: { level: 4 }, critical_thinking: { level: 4 } }, level: 'E3', evidenceType: 'review.employer',
      actorUserId: `employer-${i}`, actorModel: null, sourceRef: `review-${i}`,
    }));
    const { outputs } = computeWri(strong, WRI_MODEL_V1, asOf);
    expect(outputs.dimensions.communication.confidenceBand).toBe('high');
    expect(outputs.overall.measured).toBe(2);
    expect(outputs.overall.confidenceBand).toBe('provisional');
  });

  it('counts observations in coverage but gives them no rating in v1', () => {
    const observation = rated({ ratings: {}, kind: 'observation', level: 'E0', evidenceType: 'profile.experience_claim' });
    const { outputs, excluded } = computeWri([observation], WRI_MODEL_V1, asOf);
    expect(outputs.coverage.levels.E0).toBe(1);
    expect(outputs.overall.measured).toBe(0);
    expect(excluded).toContainEqual({ nodeId: observation.id, reason: 'no_ratings' });
  });
});
