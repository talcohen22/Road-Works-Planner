import { DETOURS } from '../data/seed';
import { dayImpacts } from './impact';
import type { Road, Version } from './types';
import type { Side } from './compare';

export interface RoadStatus {
  /** Days the road is closed in the approved plan. */
  days: number[];
  detour: Road;
  /** Set when unapproved urgent work would change those days. An empty list means "may stay open". */
  pending: number[] | null;
}

const closedDays = ({ works, plan }: Side, road: Road) =>
  dayImpacts(works, plan.placements).filter((d) => d.closedRoads.includes(road)).map((d) => d.day);

/** Null when nothing has been approved yet. */
export function roadStatus(published: Version | undefined, draft: Side, road: Road): RoadStatus | null {
  if (!published) return null;
  const days = closedDays(published, road);
  const approved = new Set(published.plan.placements.map((p) => p.workId));
  // Only urgent work is announced before approval, and only for the roads it changed.
  // Works saved without that list announce every road, rather than risk missing one.
  const urgentWaiting = draft.plan.placements.some((p) => {
    const work = draft.works.find((w) => w.id === p.workId);
    return !approved.has(p.workId) && work?.urgent && (work.affects?.includes(road) ?? true);
  });
  const proposed = closedDays(draft, road);
  const differs = urgentWaiting && proposed.join() !== days.join();
  return { days, detour: DETOURS[road], pending: differs ? proposed : null };
}
