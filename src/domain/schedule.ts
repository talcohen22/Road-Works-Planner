import { CREWS, PERIOD, type Placement, type Plan, type Work } from './types';
import { dependencyViolation, endDay, pairViolations, soloViolations, validate, workDays } from './validate';
import { range } from './format';

/**
 * Time limit for one search. The sample data is searched completely; if many extra
 * works make the search too large, the best plan found so far is returned.
 */
const TIME_LIMIT_MS = 1000;

interface SolveInput {
  works: Work[];
  today: number;
  /** Works already under way or done. They never move. */
  locked: Placement[];
  /** Which works may be placed. Default: every included work with an estimate. */
  candidates?: string[];
  mustInclude?: string[];
  /** When given, moving or dropping these placements is penalised before anything else except priority. */
  baseline?: Placement[];
  /** Rank urgent works above every priority, so a new suggestion does not lose them. */
  keepUrgent?: boolean;
  timeLimitMs?: number;
  /** Called if the limit was hit, so the result may not be the best. */
  onTimeout?: () => void;
}

/** Compares number lists left to right. */
function compare(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** Works that must be included, then highest priority first, but a dependency always comes before the work that needs it. */
function searchOrder(candidates: Work[], first: string[]): Work[] {
  const byId = new Map(candidates.map((w) => [w.id, w]));
  const ordered = new Set<Work>();
  const visit = (work: Work, seen: Set<string>) => {
    if (ordered.has(work) || seen.has(work.id)) return;
    seen.add(work.id);
    const dependency = work.dependsOn ? byId.get(work.dependsOn) : undefined;
    if (dependency) visit(dependency, seen);
    ordered.add(work);
  };
  [...candidates]
    .sort((a, b) => Number(first.includes(b.id)) - Number(first.includes(a.id)) || b.priority - a.priority)
    .forEach((w) => visit(w, new Set()));
  return [...ordered];
}

/**
 * Backtracking with pruning, stopped after TIME_LIMIT_MS. Ranks plans by:
 *  1. most priority-5 works, then most priority-4, and so on;
 *  2. with a baseline: fewest works moved, then fewest days shifted;
 *  3. higher-priority works finishing earlier.
 */
export function solve(input: SolveInput): Placement[] | null {
  const { works, today, locked, baseline, mustInclude = [], keepUrgent = false } = input;
  /** Position of a work in the ranking: kept urgent works first, then priority 5 down to 1. */
  const rank = (w: Work) => (keepUrgent && w.urgent ? 0 : 6 - w.priority);
  const byId = new Map(works.map((w) => [w.id, w]));
  const lockedIds = new Set(locked.map((p) => p.workId));
  const allowed = input.candidates ? new Set(input.candidates) : null;
  const order = searchOrder(works.filter(
    (w) => w.included && w.daysNeeded !== null && !lockedIds.has(w.id) && (!allowed || allowed.has(w.id)),
  ), [...mustInclude, ...(keepUrgent ? works.filter((w) => w.urgent).map((w) => w.id) : [])]);
  if (mustInclude.some((id) => !order.some((w) => w.id === id))) return null;

  const placed = new Map<string, number>(locked.map((p) => [p.workId, p.start]));
  const previous = new Map(baseline?.map((p) => [p.workId, p.start]));
  // A rule the current plan already breaks (by hand) is left alone while nothing involved moves.
  const unchanged = (id: string, start: number | undefined) => previous.get(id) === start;
  const clashes = (work: Work, start: number) =>
    [...placed].some(([id, other]) => !(unchanged(work.id, start) && unchanged(id, other))
      && pairViolations(work, start, byId.get(id)!, other).length > 0);
  // Such a plan can overlap a crew, so counting free crew days would be wrong for it.
  const countDays = !baseline || validate(works, baseline).length === 0;
  // Starts that are legal against events, windows and locked works, computed once.
  const options = order.map((work) =>
    [...new Set([
      ...range(Math.max(today, work.firstDay), Math.min(work.lastDay, PERIOD) - work.daysNeeded! + 1),
      ...(previous.has(work.id) ? [previous.get(work.id)!] : []),
    ])]
      .filter((start) => (unchanged(work.id, start) || !soloViolations(work, start).length) && !clashes(work, start))
      .sort((a, b) => {
        const was = previous.get(work.id);
        return was === undefined ? a - b : Math.abs(a - was) - Math.abs(b - was) || a - b;
      }));

  // Days each crew still has free from today on.
  const free = Object.fromEntries(CREWS.map((crew) => {
    const busy = new Set(locked
      .filter((p) => byId.get(p.workId)!.crew === crew)
      .flatMap((p) => workDays(byId.get(p.workId)!, p.start))
      .filter((day) => day >= today && day <= PERIOD));
    return [crew, PERIOD - today + 1 - busy.size];
  }));

  // For each search depth: the undecided works, most valuable and shortest first.
  const undecided = order.map((_, i) => order.slice(i)
    .sort((a, b) => rank(a) - rank(b) || a.daysNeeded! - b.daysNeeded!));

  /** The most works per priority this branch could still reach, judging by crew days alone. */
  const upperBound = (i: number) => {
    const bound = [...counts];
    const left = { ...free };
    for (const work of undecided[i] ?? []) {
      if (countDays && work.daysNeeded! > left[work.crew]) continue;
      left[work.crew] -= work.daysNeeded!;
      bound[rank(work)]++;
    }
    return bound;
  };

  let best: { counts: number[]; cost: number[]; placements: Placement[] } | null = null;
  const counts = [0, 0, 0, 0, 0, 0];

  const deadline = performance.now() + (input.timeLimitMs ?? TIME_LIMIT_MS);
  let steps = 0;
  let timedOut = false;
  const search = (i: number, cost: number[]) => {
    // Reading the clock on every step would slow the search down.
    if (++steps % 1024 === 0 && performance.now() > deadline) timedOut = true;
    if (timedOut) return;
    if (best) {
      const bound = compare(upperBound(i), best.counts);
      if (bound < 0 || (bound === 0 && compare(cost, best.cost) >= 0)) return;
    }
    if (i === order.length) {
      best = { counts: [...counts], cost, placements: [...placed].map(([workId, start]) => ({ workId, start })) };
      return;
    }
    const work = order[i];
    const was = previous.get(work.id);
    const dependency = work.dependsOn ? byId.get(work.dependsOn) : undefined;

    for (const start of options[i]) {
      if (clashes(work, start)) continue;
      if (dependency && !(unchanged(work.id, start) && unchanged(dependency.id, placed.get(dependency.id)))
        && dependencyViolation(work, start, dependency, placed.get(dependency.id))) continue;
      // A locked work that depends on this one must still come after it.
      if (!unchanged(work.id, start) && locked.some((p) => byId.get(p.workId)?.dependsOn === work.id && endDay(work, start) >= p.start)) continue;
      const moved = was !== undefined && was !== start;
      placed.set(work.id, start);
      counts[rank(work)]++;
      free[work.crew] -= work.daysNeeded!;
      search(i + 1, [
        cost[0] + (moved ? 1 : 0),
        cost[1] + (moved ? Math.abs(start - was) : 0),
        cost[2] + work.priority * endDay(work, start),
      ]);
      counts[rank(work)]--;
      free[work.crew] += work.daysNeeded!;
      placed.delete(work.id);
    }
    if (!mustInclude.includes(work.id)) {
      search(i + 1, [cost[0] + (was !== undefined ? 1 : 0), cost[1], cost[2]]);
    }
  };
  search(0, [0, 0, 0]);
  if (timedOut) input.onTimeout?.();

  const result = best as { placements: Placement[] } | null;
  return result && result.placements.sort((a, b) => a.start - b.start || a.workId.localeCompare(b.workId));
}

export const lockedPlacements = (plan: Plan) => plan.placements.filter((p) => p.start < plan.today);

/**
 * A fresh suggestion. Anything that started before today is kept as it is. Works the planner
 * asked for are then forced in one at a time, `first` ahead of earlier requests.
 */
export function suggest(works: Work[], plan: Plan = { placements: [], today: 1 }, first: string[] = []): Plan {
  const locked = lockedPlacements(plan);
  const input = { works, today: plan.today, locked, keepUrgent: true };
  let placements = solve(input) ?? locked;
  const earlier = works.filter((w) => w.wanted && !first.includes(w.id)).sort((a, b) => b.priority - a.priority);
  const must: string[] = [];
  for (const id of [...first, ...earlier.map((w) => w.id)]) {
    if (locked.some((p) => p.workId === id)) continue;
    const attempt = solve({ ...input, mustInclude: [...must, id] });
    if (attempt) {
      must.push(id);
      placements = attempt;
    }
  }
  return { today: plan.today, placements };
}

/** Applies the planner's ticks and suggests a plan. `picked` are left-out works they asked to have in. */
export function applySelection(works: Work[], plan: Plan, included: Set<string>, picked: string[]) {
  const ticked = works.map((w) => ({
    ...w,
    included: included.has(w.id),
    wanted: (included.has(w.id) && (picked.includes(w.id) || w.wanted)) || undefined,
  }));
  const next = suggest(ticked, plan, picked);
  const placed = new Set(next.placements.map((p) => p.workId));
  // A request that could not be met is forgotten, so it can't surprise the planner later.
  return { works: ticked.map((w) => ({ ...w, wanted: (w.wanted && placed.has(w.id)) || undefined })), plan: next };
}

export interface Change {
  workId: string;
  from: number | null;
  to: number | null;
}

export function diffPlacements(before: Placement[], after: Placement[]): Change[] {
  const was = new Map(before.map((p) => [p.workId, p.start]));
  const now = new Map(after.map((p) => [p.workId, p.start]));
  return [...new Set([...was.keys(), ...now.keys()])]
    .map((workId) => ({ workId, from: was.get(workId) ?? null, to: now.get(workId) ?? null }))
    .filter((c) => c.from !== c.to);
}

/** Dropped works that rank above the urgent one. The planner has to confirm losing them. */
export function outrankedDrops(works: Work[], changes: Change[], urgent: Work): Work[] {
  return works.filter((w) => w.priority > urgent.priority && changes.some((c) => c.workId === w.id && c.to === null));
}

/** Fits an urgent work into the plan with as little disruption as possible. Null if it cannot fit. */
export function replan(works: Work[], plan: Plan, urgent: Work): { plan: Plan; changes: Change[] } | null {
  const locked = lockedPlacements(plan);
  const placements = solve({
    works: [...works, urgent],
    today: plan.today,
    locked,
    baseline: plan.placements,
    candidates: [...plan.placements.map((p) => p.workId), urgent.id],
    mustInclude: [urgent.id],
  });
  if (!placements) return null;
  return { plan: { today: plan.today, placements }, changes: diffPlacements(plan.placements, placements) };
}
