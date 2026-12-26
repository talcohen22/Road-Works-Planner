# Road Works Planner

A city has more road works than it can handle. This app helps a planner build a 14-day plan they can defend.

| Role | Can |
|---|---|
| **Planner** | Get a suggested plan, see why each work is in or out, change it by hand with warnings, see closures and detours per day, fit in urgent works, save, compare and submit versions |
| **Mayor's office** | Approve a submitted plan, or send it back with comments |
| **Resident** | Pick a road and see when it is closed and which detour to use |

It is a demo: there is no sign-in or server. Roles are switched in the header, and data stays in the browser's localStorage.

## Run it

Needs Node 22.12 or newer.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # logic tests
npm run build    # type-check and production build
```

The app starts with sample data (11 requested works). **Reset** brings it back.

To see the whole flow: on **Versions**, submit the plan; switch to **Mayor's office** and approve it; switch to **Resident** and pick Hill Rd.

## Layout

```
src/domain/       rules, scheduling, explanations, versions (no React, tested)
src/data/         sample works, detours, events
src/state/        app state and localStorage
src/components/   screens (React + MUI)
```

## Decisions and why

- **One rule checker** for the scheduler and for manual edits, so they can't disagree.
- **A search, not a greedy pick.** It ranks plans by the number of priority 5 works, then priority 4, and so on, then by finishing higher priorities earlier. The order is easy to explain.
- **Each search stops after 1 second** and keeps the best plan found, so the screen doesn't freeze. The sample data finishes well within that.
- **Manual changes are allowed even when they break a rule.** The planner is warned, and a plan with warnings can't be submitted.
- **Urgent works move as few works as possible**, but keeping a higher priority counts for more. Dropping one that ranks above the urgent work needs confirmation.
- **Versions are frozen copies**, so what the mayor approved never changes underneath.
- **Residents see the approved plan only.** Urgent work awaiting approval shows as a possible change.
- **Reasons and warnings are calculated, never stored**, so they can't go stale.

## Assumptions

- Days are numbered 1–14. There are no calendar dates.
- W2 starts after W1 has finished.
- A road and its detour can't be closed together in either direction, including Station Rd and Main St.
- Two crews may work on the same road at once.
- A work that started before "Today" is locked, unless it breaks a rule. One due today can still move.
- There is no traffic data, so the effect on drivers means closed roads and their detours.

## Next steps

1. **A server and sign-in**, so the three roles work on different devices and only the mayor's office can approve.
2. **Real dates**, so residents know what "day 8" means.
3. **Better explanations:** why scheduled works beat others, and why an urgent work moved them. Show the ranking rule to the planner too.
4. **A printable or exported plan** for meetings.
5. **Say when a search was cut off**, and let urgent works be edited or deleted.
6. **Reconsider the Works tab:** it overlaps with the "Left out" list and the work panel.
7. **UI tests** for the main flows. Current tests cover the logic only.
