export const PERIOD = 14;
export const CREWS = ['Water', 'Paving', 'Electrical'] as const;
export const ROADS = ['Main St', 'Oak Ave', 'River Rd', 'Bridge St', 'Hill Rd', 'Park Ave', 'Station Rd'] as const;

export type Crew = (typeof CREWS)[number];
export type Road = (typeof ROADS)[number];
export type Priority = 1 | 2 | 3 | 4 | 5;

export interface Work {
  id: string;
  road: Road;
  crew: Crew;
  daysNeeded: number | null;
  firstDay: number;
  lastDay: number;
  priority: Priority;
  note: string;
  dependsOn?: string;
  included: boolean;
  urgent?: boolean;
  /** The planner ticked it while it was left out: a suggestion puts it in if it can. */
  wanted?: boolean;
  /** Roads whose days changed when this urgent work was accepted. */
  affects?: Road[];
}

export interface Placement {
  workId: string;
  start: number;
}

export interface Plan {
  placements: Placement[];
  today: number;
}

export interface Violation {
  type: 'window' | 'crew' | 'detour' | 'event' | 'dependency';
  workIds: string[];
  days: number[];
  message: string;
  /** Short form used in "why not earlier" explanations. */
  blocker: (forWorkId: string) => string;
}

export type Status = 'saved' | 'submitted' | 'approved' | 'returned';

/** A frozen copy of the plan. Works are copied too, because they change later. */
export interface Version {
  id: string;
  name: string;
  savedAt: string;
  submittedAt?: string;
  works: Work[];
  plan: Plan;
  status: Status;
  /** The mayor's office comment; required when returned. */
  comment?: string;
  decidedAt?: string;
}

export interface AppData {
  works: Work[];
  plan: Plan;
  versions: Version[];
  /** Deleted versions the mayor's office had received, until the next submission. */
  deleted?: { name: string; status: Status; at: string }[];
}

export interface CityEvent {
  name: string;
  days: number[];
  roads: Road[];
}
