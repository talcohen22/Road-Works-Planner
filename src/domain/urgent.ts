import { diffPlacements } from './schedule';
import { PERIOD, type AppData, type Crew, type Plan, type Priority, type Road, type Work } from './types';

export interface UrgentForm {
  road: Road | '';
  crew: Crew | '';
  daysNeeded: string;
  firstDay: string;
  lastDay: string;
  priority: Priority;
  note: string;
}

export type FormErrors = Partial<Record<keyof UrgentForm, string>>;

export function validateUrgent(form: UrgentForm, today: number): FormErrors {
  const errors: FormErrors = {};
  const whole = (text: string, min: number) => {
    const n = Number(text);
    return text.trim() !== '' && Number.isInteger(n) && n >= min && n <= PERIOD;
  };
  if (!form.road) errors.road = 'Choose a road';
  if (!form.crew) errors.crew = 'Choose a crew';
  if (!whole(form.daysNeeded, 1)) errors.daysNeeded = `Whole number, 1–${PERIOD}`;
  if (!whole(form.firstDay, 1)) errors.firstDay = `Day 1–${PERIOD}`;
  if (!whole(form.lastDay, 1)) errors.lastDay = `Day 1–${PERIOD}`;
  else if (Number(form.lastDay) < today) errors.lastDay = `Today is already day ${today}`;
  else if (!errors.firstDay && Number(form.lastDay) < Number(form.firstDay)) errors.lastDay = 'Before the first day';
  return errors;
}

/** Adds an accepted urgent work and notes which roads it changed. Ignored if the id is already taken. */
export function addUrgent(data: AppData, work: Work, plan: Plan): AppData {
  if (data.works.some((w) => w.id === work.id)) return data;
  const works = [...data.works, work];
  const changed = diffPlacements(data.plan.placements, plan.placements).map((c) => works.find((w) => w.id === c.workId)!.road);
  const affects = [...new Set([work.road, ...changed])];
  return { ...data, works: [...data.works, { ...work, affects }], plan };
}

export function toUrgentWork(form: UrgentForm, works: Work[]): Work {
  let n = 1;
  while (works.some((w) => w.id === `U${n}`)) n++;
  return {
    id: `U${n}`,
    road: form.road as Road,
    crew: form.crew as Crew,
    daysNeeded: Number(form.daysNeeded),
    firstDay: Number(form.firstDay),
    lastDay: Number(form.lastDay),
    priority: form.priority,
    note: form.note.trim(),
    included: true,
    urgent: true,
  };
}
