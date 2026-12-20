// Levav 28 role and level model (LEVAV_28_MVP_ROLES.md §2). Pure: no database,
// no WRI. A person's level selects the scenario pack, and only a confirmed
// level counts (PDR-0016: Levav interprets, the person confirms).

export const LEVELS = [
  'staff_accountant',
  'senior_accountant',
  'accounting_manager',
  'stores_supervisor',
  'stores_manager',
] as const;

export type Level = (typeof LEVELS)[number];
export type Track = 'accountant' | 'stores';

export const LEVEL_TRACK: Record<Level, Track> = {
  staff_accountant: 'accountant',
  senior_accountant: 'accountant',
  accounting_manager: 'accountant',
  stores_supervisor: 'stores',
  stores_manager: 'stores',
};

/** Levels that head a department: they direct people and have no superior in the scenario. */
export const HEAD_LEVELS: ReadonlySet<Level> = new Set<Level>(['accounting_manager', 'stores_manager']);

export const PACK_IDS = ['accountant.staff.v1', 'accountant.head.v1', 'stores.staff.v1', 'stores.head.v1'] as const;
export type PackId = (typeof PACK_IDS)[number];

export const PACK_FOR_LEVEL: Record<Level, PackId> = {
  staff_accountant: 'accountant.staff.v1',
  senior_accountant: 'accountant.staff.v1',
  accounting_manager: 'accountant.head.v1',
  stores_supervisor: 'stores.staff.v1',
  stores_manager: 'stores.head.v1',
};

export class LevelNotConfirmedError extends Error {
  constructor() {
    super('Levav 28 needs a confirmed level before a scenario is chosen');
    this.name = 'LevelNotConfirmedError';
  }
}

/** The scenario pack for a level. Refuses an unconfirmed level, so a guess is never used. */
export function packForLevel(level: Level, confirmed: boolean): PackId {
  if (!confirmed) throw new LevelNotConfirmedError();
  return PACK_FOR_LEVEL[level];
}
