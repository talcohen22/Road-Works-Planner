import { describe, expect, it } from 'vitest';
import { seedWorks } from '../data/seed';
import { freshData, parseData } from '../state/storage';
import { explainLeftOut, explainPlaced, explainUnplaceable } from './explain';
import { formatDays } from './format';
import { busiestDay, dayImpacts } from './impact';
import { outrankedDrops, replan, suggest } from './schedule';
import type { Plan, Work } from './types';
import { toUrgentWork, validateUrgent, type UrgentForm } from './urgent';
import { problemsAt, validate } from './validate';

const works = seedWorks();
const plan = suggest(works);
const starts = (p: Plan) => Object.fromEntries(p.placements.map((x) => [x.workId, x.start]));
const work = (id: string) => works.find((w) => w.id === id)!;
const urgent = (over: Partial<Work> = {}): Work => ({
  id: 'U1', road: 'Station Rd', crew: 'Water', daysNeeded: 2, firstDay: 7, lastDay: 9,
  priority: 5, note: '', included: true, urgent: true, ...over,
});

describe('suggest', () => {
  it('produces the expected plan with no rule broken', () => {
    expect(starts(plan)).toEqual({ W1: 1, W5: 1, W3: 6, W4: 6, W7: 8, W2: 10, W6: 12 });
    expect(validate(works, plan.placements)).toEqual([]);
  });

  it('leaves out works the planner unticked, and their dependants', () => {
    const chosen = works.map((w) => ({ ...w, included: w.id !== 'W1' }));
    const ids = suggest(chosen).placements.map((p) => p.workId);
    expect(ids).not.toContain('W1');
    expect(ids).not.toContain('W2');
    expect(ids).toContain('W9');
  });

  it('keeps started works and places nothing new in the past', () => {
    const next = suggest(works, { today: 7, placements: [{ workId: 'W5', start: 2 }] });
    expect(starts(next).W5).toBe(2);
    expect(next.placements.filter((p) => p.workId !== 'W5').every((p) => p.start >= 7)).toBe(true);
  });
});

describe('validate', () => {
  const types = (id: string, start: number) => problemsAt(works, plan.placements, id, start).map((v) => v.type);

  it('flags each rule', () => {
    expect(types('W3', 1)).toEqual(expect.arrayContaining(['window', 'crew', 'detour']));
    expect(types('W4', 9)).toContain('event');
    expect(types('W2', 2)).toContain('dependency');
    expect(types('W9', 1)).toContain('detour');
  });

  it('flags a dependant when its dependency is removed', () => {
    const without = plan.placements.filter((p) => p.workId !== 'W1');
    expect(validate(works, without).map((v) => v.type)).toEqual(['dependency']);
  });
});

describe('explain', () => {
  const why = (id: string) => explainLeftOut(works, plan, work(id)).summary;

  it('says why each work was left out', () => {
    expect(why('W8')).toMatch(/marathon needs Park Ave open/);
    expect(why('W9')).toMatch(/dropping W1 \(priority 5\)/);
    expect(why('W10')).toMatch(/No estimate/);
    expect(why('W11')).toMatch(/window is only 2/);
  });

  it('says why a work is not earlier', () => {
    const { summary, details } = explainPlaced(works, plan, work('W2'), 10);
    expect(summary).toMatch(/earliest/);
    expect(details.join(' ')).toMatch(/W1 is not finished/);
  });

  it('points out free room after a manual removal', () => {
    const without = { ...plan, placements: plan.placements.filter((p) => p.workId !== 'W6') };
    expect(explainLeftOut(works, without, work('W6')).summary).toMatch(/there is room/);
  });
});

describe('replan', () => {
  const midway = { ...plan, today: 7 };

  it('adds the urgent work and moves only what it has to', () => {
    const result = replan(works, midway, urgent())!;
    expect(result.changes).toEqual([
      { workId: 'W7', from: 8, to: 9 },
      { workId: 'W6', from: 12, to: 13 },
      { workId: 'U1', from: null, to: 7 },
    ]);
    expect(validate([...works, urgent()], result.plan.placements)).toEqual([]);
  });

  it('changes nothing else when there is free room', () => {
    const result = replan(works, midway, urgent({ crew: 'Electrical', road: 'Hill Rd', firstDay: 12, lastDay: 14 }))!;
    expect(result.changes).toEqual([{ workId: 'U1', from: null, to: 12 }]);
  });

  it('returns null and a reason when it cannot fit', () => {
    const impossible = urgent({ road: 'Main St', firstDay: 6, lastDay: 7 });
    expect(replan(works, plan, impossible)).toBeNull();
    expect(explainUnplaceable(works, plan, impossible).summary).toMatch(/marathon/);
  });
});

describe('regressions', () => {
  const low = urgent({ road: 'Bridge St', crew: 'Paving', daysNeeded: 5, firstDay: 1, lastDay: 5, priority: 1 });
  const unrelated = urgent({ road: 'Hill Rd', crew: 'Electrical', firstDay: 13, lastDay: 14 });
  const put = (id: string, start: number | null): Plan => ({
    ...plan,
    placements: [...plan.placements.filter((p) => p.workId !== id), ...(start === null ? [] : [{ workId: id, start }])],
  });

  it('asks for confirmation before a lower priority urgent work drops a higher one', () => {
    const result = replan(works, plan, low)!;
    expect(outrankedDrops(works, result.changes, low).map((w) => w.id)).toEqual(['W5']);
    expect(outrankedDrops(works, result.changes, { ...low, priority: 5 })).toEqual([]);
  });

  it('keeps an accepted urgent work in a new suggestion', () => {
    const accepted = replan(works, plan, low)!.plan;
    const next = suggest([...works, low], accepted);
    expect(next.placements.map((p) => p.workId)).toContain('U1');
    expect(validate([...works, low], next.placements)).toEqual([]);
  });

  it('lets a started work be explained as broken instead of locked', () => {
    const late = { ...put('W3', 1), today: 7 };
    expect(explainPlaced(works, late, work('W3'), 1).summary).toMatch(/breaks a rule/);
  });

  it('leaves problems made by hand alone when an unrelated urgent work arrives', () => {
    for (const manual of [put('W1', null), put('W3', 1), put('W6', 10)]) {
      expect(replan(works, manual, unrelated)!.changes).toEqual([{ workId: 'U1', from: null, to: 13 }]);
    }
  });
});

describe('impact', () => {
  it('lists closures and detours per day', () => {
    const days = dayImpacts(works, plan.placements);
    expect(days[0].closures.map((c) => `${c.road}>${c.detour}`)).toEqual(['Main St>Oak Ave', 'Bridge St>River Rd']);
    expect(days[13].closures).toEqual([]);
    expect(busiestDay(days)!.closedRoads).toHaveLength(3);
    expect(busiestDay(dayImpacts(works, []))).toBeNull();
  });
});

describe('input and storage', () => {
  const form: UrgentForm = { road: 'Hill Rd', crew: 'Water', daysNeeded: '2', firstDay: '3', lastDay: '8', priority: 5, note: '' };

  it('validates the urgent work form', () => {
    expect(validateUrgent(form, 1)).toEqual({});
    expect(Object.keys(validateUrgent({ ...form, road: '', daysNeeded: '0', lastDay: '2' }, 1))).toEqual(['road', 'daysNeeded', 'lastDay']);
    expect(validateUrgent(form, 9).lastDay).toMatch(/already day 9/);
    expect(toUrgentWork(form, [...works, urgent()]).id).toBe('U2');
  });

  it('falls back to sample data when saved data is bad', () => {
    const good = JSON.stringify(freshData());
    expect(parseData(good).recovered).toBe(false);
    expect(parseData(null).recovered).toBe(false);
    for (const bad of ['{', 'null', '{"works":[]}', good.replace('"start":1', '"start":99')]) {
      expect(parseData(bad).recovered).toBe(true);
    }
  });

  it('formats day ranges', () => {
    expect(formatDays([7, 1, 2, 3])).toBe('days 1–3, 7');
  });
});
