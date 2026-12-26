# Road Works Planner: build plan

## Task

A city has more road works than it can handle. Build a tool that helps the planner produce a two-week plan they can defend.

**User:** the planner, who also decides which works to consider in the plan.

**Stack:** React, TypeScript, Vite, MUI with a custom theme, localStorage.

**Time box:** 60 minutes.

## Scope

In:

- Suggest a plan for the next 14 days
- Explain every decision, including why a work was left out
- Let the planner change the plan by hand, and warn them when a change causes a problem
- Show how closures affect drivers on each day
- Handle an urgent new work that arrives mid-period, with as little disruption as possible
- Choose which works to consider

Out (only if time remains): plan comparison, mayor approval, resident lookup.

## Input

### Rules

- Once a work starts, it runs on consecutive days until it is done. The road is closed the whole time.
- There is one crew of each type: Water, Paving, Electrical. A crew does one work at a time.
- A road and its detour can't be closed on the same day.
- Roads needed for an event must stay open on that day.
- A work must start and finish inside its allowed days.

### Detours

| Closed road | Traffic uses |
|---|---|
| Main St | Oak Ave |
| Oak Ave | Main St |
| River Rd | Bridge St |
| Bridge St | River Rd |
| Hill Rd | Park Ave |
| Park Ave | Hill Rd |
| Station Rd | Main St |

### Events

- Day 6, marathon: Main St and Park Ave
- Days 10–11, festival: River Rd and Bridge St

### Requested works (priority 5 is the most important)

```csv
id,road,crew,days_needed,first_day,last_day,priority,note
W1,Main St,Water,4,1,8,5,Replace old pipe
W2,Main St,Paving,3,1,14,4,Only after W1 is finished
W3,Oak Ave,Paving,4,3,12,3,
W4,River Rd,Electrical,3,5,12,4,Street lights
W5,Bridge St,Paving,5,1,9,5,Safety risk
W6,Bridge St,Water,2,6,14,2,
W7,Hill Rd,Water,4,8,14,3,
W8,Park Ave,Electrical,4,4,9,4,
W9,Station Rd,Electrical,3,1,6,3,
W10,Hill Rd,Paving,,1,14,2,Waiting for estimate
W11,Park Ave,Paving,3,8,9,2,
```

## What the data already shows

- **W8 can't be done:** every 4-day slot in days 4–9 includes the day 6 marathon on Park Ave.
- **W11 can't be done:** it needs 3 days but its window is only 2.
- **W10 can't be planned yet:** it has no estimate.
- **W1 and W9 can't both be done:** Station Rd detours through Main St, and there's no way to fit both. W1 wins (priority 5 against 3).

## Data model

```ts
type Crew = 'Water' | 'Paving' | 'Electrical';

interface Work {
  id: string; road: string; crew: Crew;
  daysNeeded: number | null; firstDay: number; lastDay: number;
  priority: 1|2|3|4|5; note: string;
  dependsOn?: string;   // W2 -> W1, entered as data, not parsed from the note
  included: boolean;    // planner's choice
  urgent?: boolean;
}
interface Placement { workId: string; start: number }
interface Plan { placements: Placement[]; today: number }
interface Violation {
  type: 'window'|'crew'|'detour'|'event'|'dependency'|'past';
  workIds: string[]; days: number[]; message: string;
}
// Static: DETOURS, EVENTS.  localStorage 'rwp:v1' = { works, plan }
```

Reasons and violations are calculated from the plan, never stored, so they can't go stale.

## File structure

```
src/
  main.tsx, App.tsx, theme.ts
  data/seed.ts            works, detours, events
  domain/                 pure TypeScript, no React
    types.ts
    validate.ts           all the rules
    schedule.ts           suggest + replan
    explain.ts
    impact.ts             closures per day
    domain.test.ts
  state/usePlanStore.ts   state + localStorage
  components/             Timeline, DaySummary, WorkDrawer, WorksPanel, UrgentDialog
```

## Screens

1. **Plan (first screen)**
   - Summary: works scheduled and left out, warnings, busiest day.
   - 14-day timeline, one row per crew, with event days marked.
   - Day strip showing "Main St closed → use Oak Ave". Click a day for details.
   - "Left out" list with a reason for each.
2. **Work drawer:** why it's on these days, change the start day, remove it. Warnings appear immediately.
3. **Works:** tick which works to consider, then regenerate. Regenerating asks first, because it overwrites manual edits.
4. **Urgent work dialog:** enter the work and today's day, preview what would move, then accept or cancel.

## Core logic

**One rule checker** (`validate`) is used by both the scheduler and manual edits, so they can't disagree.

**Suggest:** try every legal start for every work, plus "skip", using backtracking. The data is small enough for this. Pick the best plan in this order:

1. The most priority-5 works, then the most priority-4, and so on.
2. Higher-priority works finish earlier.

**Explain a left-out work:** no estimate, or unticked, or no legal start even on its own. Otherwise, force it in and report what would have to drop.

**Replan:** past days and works in progress are locked, and the urgent work must be included. Then keep as much priority as possible, move the fewest works, and shift them the fewest days.

## Example

Suggested plan:

| Crew | Schedule (days) |
|---|---|
| Water | W1 1–4, W7 8–11, W6 12–13 |
| Paving | W5 1–5, W3 6–9, W2 10–12 |
| Electrical | W4 6–8 |

Left out: W8, W9, W10 and W11.

**Urgent work on day 7:** Water crew, Station Rd, 2 days, allowed days 7–9, priority 5.

- It goes on days 7–8.
- W7 moves from 8–11 to 9–12, because it needs the same crew.
- W6 moves from 12–13 to 13–14, for the same reason.
- Everything else stays put.

## Edge cases

- A manual edit breaks a rule: it's allowed, but flagged on the timeline and in the summary.
- W1 is removed or moved after W2: W2 gets a dependency warning.
- The urgent work can't fit at all: say why and leave the plan unchanged.
- The urgent work only fits if another is dropped: show which one before accepting.
- Bad input (0 days, first day after last day, outside 1–14): the form blocks it.
- Corrupt or old localStorage: fall back to the seed data, and offer a "Reset" button.

## Assumptions

- Days are numbered 1–14, not calendar dates.
- "After W1" means W2 starts the day after W1 ends or later.
- The detour rule blocks both roads in a pair from closing together, including Station Rd with Main St.
- There's no traffic data, so driver impact means closed roads and which road takes the traffic.
- Works in progress are never interrupted, even for urgent ones.
- A crew can move to a new road the next day.

## Build order

1. Rules and scheduler, with tests
2. Plan screen
3. Manual edits
4. Urgent work flow
