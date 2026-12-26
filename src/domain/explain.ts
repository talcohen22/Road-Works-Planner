import { formatDays, range } from './format';
import { lockedPlacements, solve } from './schedule';
import { PERIOD, type Plan, type Work } from './types';
import { endDay, problemsAt, soloViolations } from './validate';

export interface Explanation {
  summary: string;
  details: string[];
}

/** Shorter than a full search: the left-out list runs one of these per blocked work. */
const EXPLAIN_LIMIT_MS = 100;

const possibleStarts = (work: Work, today: number) =>
  range(Math.max(today, work.firstDay), Math.min(work.lastDay, PERIOD) - (work.daysNeeded ?? 1) + 1);

/** Groups start days that are blocked for the same reasons. */
function blockedStarts(works: Work[], plan: Plan, work: Work, starts: number[]): string[] {
  const groups = new Map<string, number[]>();
  for (const start of starts) {
    const reasons = [...new Set(problemsAt(works, plan.placements, work.id, start).map((v) => v.blocker(work.id)))];
    if (!reasons.length) continue;
    const key = reasons.join('; ');
    groups.set(key, [...(groups.get(key) ?? []), start]);
  }
  return [...groups].map(([reason, days]) => `Can't start on ${formatDays(days)}: ${reason}.`);
}

export function explainPlaced(works: Work[], plan: Plan, work: Work, start: number): Explanation {
  const days = formatDays(range(start, endDay(work, start)));
  const facts = `Priority ${work.priority}, ${work.daysNeeded} days, allowed ${formatDays(range(work.firstDay, work.lastDay))}.`;
  if (start < plan.today && !problemsAt(works, plan.placements, work.id, start).length) {
    return { summary: `Planned for ${days}. Already started, so it is locked.`, details: [facts] };
  }
  const earlier = possibleStarts(work, plan.today).filter((s) => s < start);
  const free = earlier.filter((s) => !problemsAt(works, plan.placements, work.id, s).length);
  let summary: string;
  if (problemsAt(works, plan.placements, work.id, start).length) summary = `Planned for ${days}, but this breaks a rule.`;
  else if (free.length) summary = `Planned for ${days}. It could also start earlier, on ${formatDays(free)}.`;
  else summary = `Planned for ${days}: the earliest it can start alongside the rest of the plan.`;
  return { summary, details: [facts, ...blockedStarts(works, plan, work, earlier)] };
}

export function explainLeftOut(works: Work[], plan: Plan, work: Work): Explanation {
  const say = (summary: string, details: string[] = []) => ({ summary, details });
  if (!work.included) return say('You chose not to consider it.');
  if (work.daysNeeded === null) return say(`No estimate of days needed yet. ${work.note}`.trim());

  const windowLength = work.lastDay - work.firstDay + 1;
  if (work.daysNeeded > windowLength) {
    return say(`Needs ${work.daysNeeded} days, but its allowed window is only ${windowLength}.`);
  }
  const starts = possibleStarts(work, plan.today);
  if (!starts.length) return say(`Too late: it can no longer finish by day ${work.lastDay}.`);

  if (starts.every((s) => soloViolations(work, s).length)) {
    const names = [...new Set(starts.flatMap((s) => soloViolations(work, s).map((v) => v.blocker(work.id))))];
    return say(`Every possible start clashes with an event: ${names.join('; ')}.`);
  }
  if (work.dependsOn && !plan.placements.some((p) => p.workId === work.dependsOn)) {
    return say(`Needs ${work.dependsOn} to be done first, and ${work.dependsOn} is not in the plan.`);
  }
  const free = starts.filter((s) => !problemsAt(works, plan.placements, work.id, s).length);
  if (free.length) return say(`Not in the plan, but there is room: it can start on ${formatDays(free)}.`);

  const details = blockedStarts(works, plan, work, starts);
  let complete = true;
  const forced = solve({
    works, today: plan.today, locked: lockedPlacements(plan), mustInclude: [work.id],
    timeLimitMs: EXPLAIN_LIMIT_MS, onTimeout: () => { complete = false; },
  });
  // An unfinished search can't say what would really have to be dropped.
  if (!complete) return say('No free start in the current plan.', details);
  if (!forced) return say('It clashes with works that are already under way.', details);

  const kept = new Set(forced.map((p) => p.workId));
  const dropped = plan.placements
    .filter((p) => !kept.has(p.workId))
    .map((p) => works.find((w) => w.id === p.workId)!)
    .sort((a, b) => b.priority - a.priority);
  if (!dropped.length) return say('It fits only if other works move. Regenerate the plan to include it.', details);
  const list = dropped.map((w) => `${w.id} (priority ${w.priority})`).join(' and ');
  return say(`Scheduling it (priority ${work.priority}) would mean dropping ${list}.`, details);
}

/** Why an urgent work cannot be added at all. */
export function explainUnplaceable(works: Work[], plan: Plan, work: Work): Explanation {
  const lockedPlan = { today: plan.today, placements: lockedPlacements(plan) };
  return explainLeftOut([...works, work], lockedPlan, work);
}
