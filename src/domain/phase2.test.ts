import { describe, expect, it } from 'vitest';
import { freshData, parseData } from '../state/storage';
import { compare } from './compare';
import { roadStatus } from './resident';
import { applySelection, replan, suggest } from './schedule';
import type { AppData, Work } from './types';
import { addUrgent } from './urgent';
import {
  approveVersion, deleteVersion, draftDiffers, submitSaved, nameError, newUrgentWorks, publishedVersion, returnVersion, saveVersion, submitBlocker, submitVersion, withdrawVersion,
} from './versions';

const NOW = '2026-01-01T10:00:00.000Z';
const LATER = '2026-01-02T10:00:00.000Z';
const data = freshData();
const urgent: Work = {
  id: 'U1', road: 'Station Rd', crew: 'Water', daysNeeded: 2, firstDay: 7, lastDay: 9,
  priority: 5, note: '', included: true, urgent: true,
};
const withUrgent = (d: AppData): AppData => addUrgent(d, urgent, replan(d.works, { ...d.plan, today: 7 }, urgent)!.plan);
const status = (d: AppData) => d.versions.map((v) => v.status);
const submitted = submitVersion(data, 'First', NOW);
const approved = approveVersion(submitted, 'V1', '', NOW);

describe('versions', () => {
  it('validates names', () => {
    expect(nameError([], '  ')).toMatch(/name/);
    expect(nameError([], 'x'.repeat(61))).toMatch(/60/);
    expect(nameError(submitted.versions, 'first')).toMatch(/already used/);
    expect(saveVersion(data, ' ', NOW)).toBe(data);
  });

  it('allows one waiting version, and no submitting with warnings or an empty plan', () => {
    expect(submitBlocker(submitted)).toMatch(/waiting/);
    expect(submitVersion(submitted, 'Second', NOW)).toBe(submitted);
    expect(submitBlocker({ ...data, plan: { today: 1, placements: [] } })).toMatch(/empty/);
    const broken = { ...data, plan: { today: 1, placements: [{ workId: 'W4', start: 9 }] } };
    expect(submitBlocker(broken)).toMatch(/warning/);
  });

  it('only decides on a waiting version, and needs a comment to send back', () => {
    expect(returnVersion(submitted, 'V1', '  ', NOW)).toBe(submitted);
    expect(status(returnVersion(submitted, 'V1', 'Too much', NOW))).toEqual(['returned']);
    expect(status(approved)).toEqual(['approved']);
    expect(status(withdrawVersion(submitted, 'V1'))).toEqual(['saved']);
    expect(returnVersion(approved, 'V1', 'no', NOW)).toBe(approved);
    expect(approveVersion(saveVersion(data, 'Kept', NOW), 'V1', '', NOW).versions[0].status).toBe('saved');
  });

  it('keeps a version unchanged when the draft changes', () => {
    const later = withUrgent(submitted);
    expect(later.versions[0].plan).toEqual(data.plan);
    expect(later.versions[0].works).toHaveLength(11);
  });

  it('publishes the most recently approved version', () => {
    const second = approveVersion(submitVersion(approved, 'Second', LATER), 'V2', '', LATER);
    expect(publishedVersion(second.versions)!.name).toBe('Second');
    expect(publishedVersion(submitted.versions)).toBeUndefined();
  });
});

describe('compare', () => {
  it('lists added and moved works and changed days', () => {
    const result = compare(data, withUrgent(data));
    expect(result.changes.map((c) => [c.work.id, c.kind, c.from, c.to])).toEqual([
      ['W7', 'moved', 8, 9], ['W6', 'moved', 12, 13], ['U1', 'added', null, 7],
    ]);
    expect(result.unchanged).toBe(5);
    expect(result.days[6]).toMatchObject({ countA: 2, countB: 3, closed: ['Station Rd'] });
    expect(result.days[13]).toMatchObject({ countA: 0, countB: 1 });
  });

  it('finds no differences against itself, and reports drops', () => {
    expect(compare(data, data).changes).toEqual([]);
    const none = { works: data.works, plan: { today: 1, placements: [] } };
    expect(compare(data, none).changes.every((c) => c.kind === 'dropped')).toBe(true);
  });
});

describe('resident lookup', () => {
  const published = publishedVersion(approved.versions);

  it('shows nothing before approval', () => {
    expect(roadStatus(undefined, data, 'Main St')).toBeNull();
  });

  it('shows the approved days and detour, or none', () => {
    expect(roadStatus(published, data, 'Hill Rd')).toEqual({ days: [8, 9, 10, 11], detour: 'Park Ave', pending: null });
    expect(roadStatus(published, data, 'Park Ave')!.days).toEqual([]);
  });

  it('announces changes caused by urgent work, but not other draft edits', () => {
    const draft = withUrgent(approved);
    expect(roadStatus(published, draft, 'Hill Rd')!.pending).toEqual([9, 10, 11, 12]);
    expect(roadStatus(published, draft, 'Station Rd')).toMatchObject({ days: [], pending: [7, 8] });
    expect(roadStatus(published, draft, 'Oak Ave')!.pending).toBeNull();
    const edited = { ...data, plan: { today: 1, placements: [] } };
    expect(roadStatus(published, edited, 'Hill Rd')!.pending).toBeNull();
  });
});

describe('out-of-date information', () => {
  it('flags a submitted or published copy once urgent work arrives', () => {
    const later = withUrgent(submitted);
    expect(draftDiffers(later, later.versions[0])).toBe(true);
    expect(newUrgentWorks(later, later.versions[0]).map((w) => w.id)).toEqual(['U1']);
    expect(newUrgentWorks(submitted, submitted.versions[0])).toEqual([]);
  });

  it('never adds two works with the same id', () => {
    const once = withUrgent(data);
    expect(addUrgent(once, urgent, data.plan)).toBe(once);
  });

  it('does not tell residents about hand edits to roads the urgent work left alone', () => {
    const draft = withUrgent(approved);
    expect(draft.works.at(-1)!.affects).toEqual(['Station Rd', 'Hill Rd', 'Bridge St']);
    const edited = { ...draft, plan: { ...draft.plan, placements: draft.plan.placements.filter((p) => p.workId !== 'W3') } };
    const published = publishedVersion(approved.versions);
    expect(roadStatus(published, edited, 'Oak Ave')!.pending).toBeNull();
    expect(roadStatus(published, edited, 'Hill Rd')!.pending).toEqual([9, 10, 11, 12]);
  });
});

describe('saved versions', () => {
  const kept = saveVersion(data, 'Kept', NOW);

  it('submits a saved version as it was saved, only when nothing else is waiting', () => {
    const draft = { ...kept, plan: { today: 1, placements: [] } };
    const sent = submitSaved(draft, 'V1', LATER);
    expect(sent.versions[0]).toMatchObject({ status: 'submitted', submittedAt: LATER, savedAt: NOW, plan: data.plan });
    const busy = submitVersion(kept, 'Other', NOW);
    expect(submitSaved(busy, 'V1', LATER)).toBe(busy);
    expect(submitSaved(approved, 'V1', LATER)).toBe(approved);
  });

  it('deletes a version, falling back to the previous approval', () => {
    const second = approveVersion(submitVersion(approved, 'Second', LATER), 'V2', '', LATER);
    expect(publishedVersion(deleteVersion(second, 'V2', LATER).versions)!.name).toBe('First');
    expect(deleteVersion(kept, 'V1', LATER).versions).toEqual([]);
  });
});

describe('deleting a sent version', () => {
  it("removes it for the mayor's office and leaves a note until the next submission", () => {
    const gone = deleteVersion(submitted, 'V1', LATER);
    expect(gone.versions).toEqual([]);
    expect(gone.deleted).toEqual([{ name: 'First', status: 'submitted', at: LATER }]);
    expect(submitVersion(gone, 'Again', LATER).deleted).toEqual([]);
    expect(deleteVersion(saveVersion(data, 'Kept', NOW), 'V1', LATER).deleted).toBeUndefined();
  });
});

describe('asking for a left-out work', () => {
  const all = new Set(data.works.map((w) => w.id));
  const ids = (r: { plan: { placements: { workId: string }[] } }) => r.plan.placements.map((p) => p.workId);

  it('puts it in, and keeps it in later suggestions', () => {
    const result = applySelection(data.works, data.plan, all, ['W9']);
    expect(ids(result)).toContain('W9');
    expect(ids(result)).not.toContain('W1');
    expect(suggest(result.works, result.plan).placements).toEqual(result.plan.placements);
  });

  it('lets a later request win over an earlier one', () => {
    const first = applySelection(data.works, data.plan, all, ['W9']);
    const second = applySelection(first.works, first.plan, all, ['W1']);
    expect(ids(second)).toContain('W1');
    expect(second.works.find((w) => w.id === 'W9')!.wanted).toBeUndefined();
  });

  it('ignores a work that can never fit', () => {
    const result = applySelection(data.works, data.plan, all, ['W8', 'W10']);
    expect(result.plan.placements).toEqual(data.plan.placements);
    expect(result.works.some((w) => w.wanted)).toBe(false);
  });
});

describe('storage', () => {
  it('carries over phase 1 data without losing the plan', () => {
    const old = JSON.stringify({ works: data.works, plan: { today: 3, placements: [{ workId: 'W1', start: 2 }] } });
    const result = parseData(null, old);
    expect(result.recovered).toBe(false);
    expect(result.data.plan.placements).toEqual([{ workId: 'W1', start: 2 }]);
    expect(result.data.versions).toEqual([]);
  });

  it('round-trips versions and rejects damaged ones', () => {
    expect(parseData(JSON.stringify(approved)).data.versions).toHaveLength(1);
    expect(parseData(JSON.stringify(approved).replace('"approved"', '"maybe"')).recovered).toBe(true);
    expect(parseData('{', JSON.stringify(data)).recovered).toBe(true);
  });
});
