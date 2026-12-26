import { seedWorks } from '../data/seed';
import { suggest } from '../domain/schedule';
import { CREWS, PERIOD, ROADS, type AppData, type Plan, type Version, type Work } from '../domain/types';

export const STORAGE_KEY = 'rwp:v2';
/** Phase 1 data: the same, without versions. */
export const LEGACY_KEY = 'rwp:v1';

export const freshData = (): AppData => {
  const works = seedWorks();
  return { works, plan: suggest(works), versions: [] };
};

const isDay = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= PERIOD;

function isPlanWithWorks(works: Work[], plan: Plan): boolean {
  if (!Array.isArray(works) || !Array.isArray(plan?.placements) || !isDay(plan.today)) return false;
  const worksOk = works.every((w) =>
    typeof w?.id === 'string' && ROADS.includes(w.road) && CREWS.includes(w.crew) &&
    (w.daysNeeded === null || isDay(w.daysNeeded)) && isDay(w.firstDay) && isDay(w.lastDay) &&
    [1, 2, 3, 4, 5].includes(w.priority) && typeof w.note === 'string' && typeof w.included === 'boolean');
  if (!worksOk) return false;
  const ids = new Set(works.filter((w) => w.daysNeeded !== null).map((w) => w.id));
  return plan.placements.every((p) => ids.has(p?.workId) && isDay(p.start));
}

const isVersion = (v: Version) =>
  typeof v?.id === 'string' && typeof v.name === 'string' && typeof v.savedAt === 'string' &&
  ['saved', 'submitted', 'approved', 'returned'].includes(v.status) &&
  (v.status !== 'approved' || typeof v.decidedAt === 'string') &&
  isPlanWithWorks(v.works, v.plan);

const isAppData = (data: AppData) =>
  isPlanWithWorks(data?.works, data?.plan) && Array.isArray(data.versions) && data.versions.every(isVersion);

/** `recovered` is true when saved data existed but could not be used. */
export function parseData(raw: string | null, legacy: string | null = null): { data: AppData; recovered: boolean } {
  const saved = raw ?? legacy;
  if (saved !== null) {
    try {
      const value = JSON.parse(saved) as AppData;
      const data = raw === null ? { ...value, versions: [] } : value;
      if (isAppData(data)) return { data, recovered: false };
    } catch { /* fall through to sample data */ }
  }
  return { data: freshData(), recovered: saved !== null };
}
