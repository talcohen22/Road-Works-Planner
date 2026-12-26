import { DETOURS, EVENTS } from '../data/seed';
import { range } from './format';
import { PERIOD, type CityEvent, type Placement, type Road, type Work } from './types';
import { workDays } from './validate';

export interface Closure {
  workId: string;
  road: Road;
  detour: Road;
  /** The detour road is closed as well, so drivers have no planned route. */
  detourClosed: boolean;
}

export interface DayImpact {
  day: number;
  closures: Closure[];
  closedRoads: Road[];
  events: CityEvent[];
}

export function dayImpacts(works: Work[], placements: Placement[]): DayImpact[] {
  return range(1, PERIOD).map((day) => {
    const active = placements.flatMap((p) => {
      const work = works.find((w) => w.id === p.workId);
      return work && workDays(work, p.start).includes(day) ? [work] : [];
    });
    const closedRoads = [...new Set(active.map((w) => w.road))];
    return {
      day,
      closedRoads,
      closures: active.map((w) => ({
        workId: w.id,
        road: w.road,
        detour: DETOURS[w.road],
        detourClosed: closedRoads.includes(DETOURS[w.road]),
      })),
      events: EVENTS.filter((e) => e.days.includes(day)),
    };
  });
}

/** The day with most closed roads, or null if nothing is ever closed. */
export function busiestDay(impacts: DayImpact[]): DayImpact | null {
  const top = impacts.reduce((a, b) => (b.closedRoads.length > a.closedRoads.length ? b : a));
  return top.closedRoads.length ? top : null;
}
