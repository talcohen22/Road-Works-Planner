import type { CityEvent, Crew, Priority, Road, Work } from '../domain/types';

export const DETOURS: Record<Road, Road> = {
  'Main St': 'Oak Ave',
  'Oak Ave': 'Main St',
  'River Rd': 'Bridge St',
  'Bridge St': 'River Rd',
  'Hill Rd': 'Park Ave',
  'Park Ave': 'Hill Rd',
  'Station Rd': 'Main St',
};

export const EVENTS: CityEvent[] = [
  { name: 'Marathon', days: [6], roads: ['Main St', 'Park Ave'] },
  { name: 'Festival', days: [10, 11], roads: ['River Rd', 'Bridge St'] },
];

type Row = [string, Road, Crew, number | null, number, number, Priority, string, string?];

const ROWS: Row[] = [
  ['W1', 'Main St', 'Water', 4, 1, 8, 5, 'Replace old pipe'],
  ['W2', 'Main St', 'Paving', 3, 1, 14, 4, 'Only after W1 is finished', 'W1'],
  ['W3', 'Oak Ave', 'Paving', 4, 3, 12, 3, ''],
  ['W4', 'River Rd', 'Electrical', 3, 5, 12, 4, 'Street lights'],
  ['W5', 'Bridge St', 'Paving', 5, 1, 9, 5, 'Safety risk'],
  ['W6', 'Bridge St', 'Water', 2, 6, 14, 2, ''],
  ['W7', 'Hill Rd', 'Water', 4, 8, 14, 3, ''],
  ['W8', 'Park Ave', 'Electrical', 4, 4, 9, 4, ''],
  ['W9', 'Station Rd', 'Electrical', 3, 1, 6, 3, ''],
  ['W10', 'Hill Rd', 'Paving', null, 1, 14, 2, 'Waiting for estimate'],
  ['W11', 'Park Ave', 'Paving', 3, 8, 9, 2, ''],
];

export const seedWorks = (): Work[] =>
  ROWS.map(([id, road, crew, daysNeeded, firstDay, lastDay, priority, note, dependsOn]) => ({
    id, road, crew, daysNeeded, firstDay, lastDay, priority, note, dependsOn, included: true,
  }));
