import { DETOURS, EVENTS } from '../data/seed';
import { formatDays, range } from './format';
import { PERIOD, type Placement, type Violation, type Work } from './types';

export const endDay = (work: Work, start: number) => start + (work.daysNeeded ?? 1) - 1;
export const workDays = (work: Work, start: number) => range(start, endDay(work, start));

/** Rules that depend on one work only: allowed window and events. */
export function soloViolations(work: Work, start: number): Violation[] {
  const found: Violation[] = [];
  const end = endDay(work, start);
  if (start < work.firstDay || end > work.lastDay || end > PERIOD) {
    found.push({
      type: 'window',
      workIds: [work.id],
      days: workDays(work, start),
      message: `${work.id} is allowed ${formatDays(range(work.firstDay, work.lastDay))}, but is planned for ${formatDays(workDays(work, start))}.`,
      blocker: () => 'outside the allowed days',
    });
  }
  for (const event of EVENTS) {
    if (!event.roads.includes(work.road)) continue;
    const clash = workDays(work, start).filter((d) => event.days.includes(d));
    if (clash.length) {
      found.push({
        type: 'event',
        workIds: [work.id],
        days: clash,
        message: `${work.road} (${work.id}) must stay open for the ${event.name.toLowerCase()} on ${formatDays(clash)}.`,
        blocker: () => `${event.name.toLowerCase()} needs ${work.road} open`,
      });
    }
  }
  return found;
}

/** Rules between two placed works: shared crew, and a road closed together with its detour. */
export function pairViolations(a: Work, aStart: number, b: Work, bStart: number): Violation[] {
  const bDays = new Set(workDays(b, bStart));
  const days = workDays(a, aStart).filter((d) => bDays.has(d));
  if (!days.length) return [];
  const other = (id: string) => (id === a.id ? b : a);
  const found: Violation[] = [];
  if (a.crew === b.crew) {
    found.push({
      type: 'crew',
      workIds: [a.id, b.id],
      days,
      message: `${a.crew} crew is booked for both ${a.id} and ${b.id} on ${formatDays(days)}.`,
      blocker: (id) => `${a.crew} crew is on ${other(id).id}`,
    });
  }
  if (DETOURS[a.road] === b.road || DETOURS[b.road] === a.road) {
    const [from, to] = DETOURS[a.road] === b.road ? [a, b] : [b, a];
    found.push({
      type: 'detour',
      workIds: [a.id, b.id],
      days,
      message: `${from.road} (${from.id}) detours via ${to.road} (${to.id}), and both are closed on ${formatDays(days)}.`,
      blocker: (id) => `detour clash with ${other(id).road} (${other(id).id})`,
    });
  }
  return found;
}

/** `dependency` must be completely finished before `work` starts. */
export function dependencyViolation(
  work: Work, start: number, dependency: Work, dependencyStart: number | undefined,
): Violation | null {
  if (dependencyStart !== undefined && endDay(dependency, dependencyStart) < start) return null;
  return {
    type: 'dependency',
    workIds: [work.id, dependency.id],
    days: workDays(work, start),
    message: dependencyStart === undefined
      ? `${work.id} needs ${dependency.id} to be done first, but ${dependency.id} is not in the plan.`
      : `${work.id} must start after ${dependency.id} finishes on day ${endDay(dependency, dependencyStart)}.`,
    blocker: (id) => (id === work.id ? `${dependency.id} is not finished` : `${work.id} has to follow it`),
  };
}

export function validate(works: Work[], placements: Placement[]): Violation[] {
  const byId = new Map(works.map((w) => [w.id, w]));
  const starts = new Map(placements.map((p) => [p.workId, p.start]));
  const found: Violation[] = [];
  placements.forEach((p, i) => {
    const work = byId.get(p.workId);
    if (!work) return;
    found.push(...soloViolations(work, p.start));
    for (const q of placements.slice(i + 1)) {
      const other = byId.get(q.workId);
      if (other) found.push(...pairViolations(work, p.start, other, q.start));
    }
    const dependency = work.dependsOn ? byId.get(work.dependsOn) : undefined;
    if (dependency) {
      const violation = dependencyViolation(work, p.start, dependency, starts.get(dependency.id));
      if (violation) found.push(violation);
    }
  });
  return found;
}

/** Problems a work would have if placed at `start`, next to the rest of the plan. */
export function problemsAt(works: Work[], placements: Placement[], workId: string, start: number): Violation[] {
  const moved = [...placements.filter((p) => p.workId !== workId), { workId, start }];
  return validate(works, moved).filter((v) => v.workIds.includes(workId));
}
