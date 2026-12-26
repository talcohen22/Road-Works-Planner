import { useEffect, useState } from 'react';
import { applySelection } from '../domain/schedule';
import type { Plan, Work } from '../domain/types';
import { addUrgent } from '../domain/urgent';
import { approveVersion, deleteVersion, returnVersion, saveVersion, submitSaved, submitVersion, withdrawVersion } from '../domain/versions';
import { freshData, LEGACY_KEY, parseData, STORAGE_KEY } from './storage';

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

export function usePlanStore() {
  const [initial] = useState(() => parseData(read(STORAGE_KEY), read(LEGACY_KEY)));
  const [data, setData] = useState(initial.data);
  const [notice, setNotice] = useState(
    initial.recovered ? 'Saved data could not be read, so the sample data was loaded.' : '',
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      setNotice('This browser is not saving changes. They will be lost when you close the page.');
    }
  }, [data]);

  // Another tab (say, the mayor's office) may save: take its data instead of overwriting it.
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || event.newValue === null) return;
      const next = parseData(event.newValue);
      if (!next.recovered) setData(next.data);
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const now = () => new Date().toISOString();

  return {
    ...data,
    notice,
    dismissNotice: () => setNotice(''),
    /** Places or moves a work by hand. Pass null to remove it. */
    place(workId: string, start: number | null) {
      setData((d) => {
        const rest = d.plan.placements.filter((p) => p.workId !== workId);
        const placements = start === null ? rest : [...rest, { workId, start }];
        return { ...d, plan: { ...d.plan, placements } };
      });
    },
    setToday(today: number) {
      setData((d) => ({ ...d, plan: { ...d.plan, today } }));
    },
    regenerate(included: Set<string>, picked: string[]) {
      setData((d) => ({ ...d, ...applySelection(d.works, d.plan, included, picked) }));
    },
    acceptUrgent(work: Work, plan: Plan) {
      setData((d) => addUrgent(d, work, plan));
    },
    reset: () => setData(freshData()),
    save: (name: string) => setData((d) => saveVersion(d, name, now())),
    submit: (name: string) => setData((d) => submitVersion(d, name, now())),
    submitSaved: (id: string) => setData((d) => submitSaved(d, id, now())),
    remove: (id: string) => setData((d) => deleteVersion(d, id, now())),
    withdraw: (id: string) => setData((d) => withdrawVersion(d, id)),
    approve: (id: string, comment: string) => setData((d) => approveVersion(d, id, comment, now())),
    sendBack: (id: string, comment: string) => setData((d) => returnVersion(d, id, comment, now())),
  };
}

export type PlanStore = ReturnType<typeof usePlanStore>;
