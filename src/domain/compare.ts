import { busiestDay, dayImpacts } from './impact';
import { diffPlacements } from './schedule';
import type { Plan, Road, Work } from './types';
import { validate } from './validate';

export interface Side {
  works: Work[];
  plan: Plan;
}

export interface WorkChange {
  work: Work;
  kind: 'added' | 'dropped' | 'moved';
  from: number | null;
  to: number | null;
}

export interface DayChange {
  day: number;
  countA: number;
  countB: number;
  /** Closed in B but not in A. */
  closed: Road[];
  /** Closed in A but not in B. */
  opened: Road[];
}

export interface SideStats {
  scheduled: number;
  roadClosureDays: number;
  busiest: number;
  warnings: number;
}

function stats({ works, plan }: Side): SideStats {
  const impacts = dayImpacts(works, plan.placements);
  return {
    scheduled: plan.placements.length,
    roadClosureDays: impacts.reduce((sum, d) => sum + d.closedRoads.length, 0),
    busiest: busiestDay(impacts)?.closedRoads.length ?? 0,
    warnings: validate(works, plan.placements).length,
  };
}

/** What is different in B compared with A. */
export function compare(a: Side, b: Side) {
  const find = (id: string) => b.works.find((w) => w.id === id) ?? a.works.find((w) => w.id === id)!;
  const changes: WorkChange[] = diffPlacements(a.plan.placements, b.plan.placements).map((c) => ({
    work: find(c.workId),
    kind: c.from === null ? 'added' : c.to === null ? 'dropped' : 'moved',
    from: c.from,
    to: c.to,
  }));
  const after = dayImpacts(b.works, b.plan.placements);
  const days: DayChange[] = dayImpacts(a.works, a.plan.placements).map((before, i) => ({
    day: before.day,
    countA: before.closedRoads.length,
    countB: after[i].closedRoads.length,
    closed: after[i].closedRoads.filter((r) => !before.closedRoads.includes(r)),
    opened: before.closedRoads.filter((r) => !after[i].closedRoads.includes(r)),
  }));
  const placedInBoth = a.plan.placements.filter((p) => b.plan.placements.some((q) => q.workId === p.workId)).length;
  const moved = changes.filter((c) => c.kind === 'moved').length;
  return { changes, unchanged: placedInBoth - moved, days, statsA: stats(a), statsB: stats(b) };
}
