import { diffPlacements } from './schedule';
import type { AppData, Version } from './types';
import { validate } from './validate';

export const NAME_LIMIT = 60;
export const COMMENT_LIMIT = 500;

export const waitingVersion = (versions: Version[]) => versions.find((v) => v.status === 'submitted');

/** The most recently approved version. This is what residents see. */
export function publishedVersion(versions: Version[]): Version | undefined {
  return versions
    .filter((v) => v.status === 'approved')
    .reduce<Version | undefined>((latest, v) => (!latest || v.decidedAt! >= latest.decidedAt! ? v : latest), undefined);
}

export function nameError(versions: Version[], name: string): string | null {
  const clean = name.trim();
  if (!clean) return 'Give the version a name';
  if (clean.length > NAME_LIMIT) return `Use ${NAME_LIMIT} characters or fewer`;
  if (versions.some((v) => v.name.toLowerCase() === clean.toLowerCase())) return 'That name is already used';
  return null;
}

/** Why this copy of the plan can't be submitted right now, or null if it can. */
export function submitBlocker(data: AppData, copy: Pick<Version, 'works' | 'plan'> = data): string | null {
  const waiting = waitingVersion(data.versions);
  if (waiting) return `"${waiting.name}" is still waiting for a decision. Withdraw it to submit another.`;
  if (!copy.plan.placements.length) return 'The plan is empty.';
  const warnings = validate(copy.works, copy.plan.placements).length;
  if (warnings) return `Fix the ${warnings === 1 ? 'warning' : `${warnings} warnings`} in the plan first.`;
  return null;
}

function addVersion(data: AppData, name: string, now: string, status: 'saved' | 'submitted'): AppData {
  if (nameError(data.versions, name)) return data;
  let n = data.versions.length + 1;
  while (data.versions.some((v) => v.id === `V${n}`)) n++;
  const version: Version = { id: `V${n}`, name: name.trim(), savedAt: now, works: data.works, plan: data.plan, status,
    ...(status === 'submitted' && { submittedAt: now }) };
  const next = { ...data, versions: [...data.versions, version] };
  return status === 'submitted' ? { ...next, deleted: [] } : next;
}

export const saveVersion = (data: AppData, name: string, now: string) => addVersion(data, name, now, 'saved');

export const submitVersion = (data: AppData, name: string, now: string) =>
  submitBlocker(data) ? data : addVersion(data, name, now, 'submitted');

/** Sends a saved version, as it was saved, to the mayor's office. */
export function submitSaved(data: AppData, id: string, now: string): AppData {
  const version = data.versions.find((v) => v.id === id);
  if (version?.status !== 'saved' || submitBlocker(data, version)) return data;
  const versions = data.versions.map((v) => (v.id === id ? { ...v, status: 'submitted' as const, submittedAt: now } : v));
  return { ...data, versions, deleted: [] };
}

/** Deleting also removes it for the mayor's office, which is told if it had received it. */
export function deleteVersion(data: AppData, id: string, now: string): AppData {
  const version = data.versions.find((v) => v.id === id);
  if (!version) return data;
  const next = { ...data, versions: data.versions.filter((v) => v.id !== id) };
  if (version.status === 'saved') return next;
  return { ...next, deleted: [...(data.deleted ?? []), { name: version.name, status: version.status, at: now }] };
}

/** Changes a version only if it is waiting for a decision; otherwise nothing happens. */
function updateWaiting(data: AppData, id: string, change: Partial<Version>): AppData {
  if (waitingVersion(data.versions)?.id !== id) return data;
  return { ...data, versions: data.versions.map((v) => (v.id === id ? { ...v, ...change } : v)) };
}

export const withdrawVersion = (data: AppData, id: string) => updateWaiting(data, id, { status: 'saved' });

export const approveVersion = (data: AppData, id: string, comment: string, now: string) =>
  updateWaiting(data, id, { status: 'approved', comment: comment.trim() || undefined, decidedAt: now });

export const returnVersion = (data: AppData, id: string, comment: string, now: string) =>
  comment.trim() ? updateWaiting(data, id, { status: 'returned', comment: comment.trim(), decidedAt: now }) : data;

/** Urgent works in the draft's plan that the version doesn't have. */
export const newUrgentWorks = (data: AppData, version: Version) =>
  data.works.filter((w) => w.urgent
    && data.plan.placements.some((p) => p.workId === w.id)
    && !version.plan.placements.some((p) => p.workId === w.id));

export const draftDiffers = (data: AppData, version: Version) =>
  diffPlacements(version.plan.placements, data.plan.placements).length > 0;
