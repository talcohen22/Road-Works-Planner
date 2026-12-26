# Road Works Planner: phase 2 plan

## Scope

- Let the planner compare two versions of the plan
- Let the mayor's office approve the plan or send it back with comments
- Let residents check when their road will be closed

Phase 1 ([PLAN.md](PLAN.md)) is built. This phase adds to it, with the same stack and no other features.

## One limit to know first

The app stores everything in the browser's localStorage. The planner, the mayor's office and residents only see the same data **in the same browser**. A role switcher demonstrates the three views, but it is not a login and protects nothing. Real use needs a server and sign-in, which this phase does not include.

## How it fits together

```
Draft plan ──save──▶ Version
Draft plan ──submit──▶ Submitted version ──approve──▶ Approved (residents see it)
                                         └─return with comment──▶ planner edits, submits again
```

- The **draft** is the plan the planner works on today.
- A **version** is a frozen copy. It never changes afterwards.
- Residents see the **latest approved version**, not the draft.

## Data model

```ts
type Status = 'saved' | 'submitted' | 'approved' | 'returned';

interface Version {
  id: string; name: string; savedAt: string;
  works: Work[]; plan: Plan;   // copied, because works change later (urgent, unticked)
  status: Status;
  comment?: string;            // required when returned
  decidedAt?: string;
}

interface AppData { works: Work[]; plan: Plan; versions: Version[] }  // 'rwp:v2'
```

Saved `rwp:v1` data is carried over with an empty version list, so no one loses their current plan.

## File structure

```
src/
  domain/
    versions.ts       save, submit, approve, return, published version
    compare.ts        differences between two versions
    resident.ts       closures for one road
    phase2.test.ts
  components/
    RoleSwitch.tsx
    VersionsPanel.tsx   save, compare, submit
    CompareView.tsx
    ReviewScreen.tsx    mayor's office
    ResidentScreen.tsx
```

Changed: `App.tsx` (roles and a Versions tab), `usePlanStore.ts`, `storage.ts` (new format and migration).

## Screens

| Role | Screen | What it shows |
|---|---|---|
| Planner | **Versions** (new tab) | Save the draft with a name. List versions with status and the mayor's comment. Pick two to compare. Submit for approval. |
| Planner | **Compare** | Works added, dropped and moved. Summary figures side by side. Closures per day, with changed days highlighted. |
| Mayor's office | **Review** | The submitted plan (read only): timeline, closures, left-out works with reasons, warnings, the ranking rule, and changes since the last approved plan. **Approve** or **Send back**. |
| Resident | **My road** | Choose a road, then see its closure days and detour. Nothing else. |

Empty states: no versions yet; only one version to compare; nothing to review; no approved plan yet; road not closed in these 14 days.

## Core logic

**Versions**
- Submitting saves a copy of the draft and marks it submitted.
- Only one version can be waiting at a time.
- Only a submitted version can be approved or returned.
- Sending back needs a comment.
- The published plan is the most recently approved version.

**Compare** (A against B)
- Per work: added, dropped, moved (old days → new days) or unchanged. This reuses `diffPlacements`.
- Per day: roads that become closed and roads that become open.
- The draft can be picked as either side.

**Resident lookup:** take the published version, keep the works on the chosen road, and list their days and detour.

**The ranking rule**, shown to the mayor's office: urgent works are kept, then the most high-priority works, then higher priorities finish earlier. For an urgent change, as few works as possible move.

## Example

Version A is the first suggestion. Version B adds the urgent Station Rd work on day 7.

| Work | A | B |
|---|---|---|
| U1 Station Rd | not in plan | days 7–8 (added) |
| W7 Hill Rd | days 8–11 | days 9–12 (moved) |
| W6 Bridge St | days 12–13 | days 13–14 (moved) |

The other six works are unchanged. Day 7 goes from 2 closed roads to 3, and day 14 from 0 to 1.

A resident of Hill Rd, with A approved and B still a draft, sees:

> Hill Rd is closed on days 8–11. Use Park Ave.
> A change is being considered because of urgent work: days 9–12.

## Edge cases

- The draft changes after submitting: the submitted copy stays as it was, and the planner is told the draft now differs.
- The draft changes after approval: residents keep seeing the approved plan.
- An urgent work arrives while a version is waiting: the planner can withdraw it and submit again.
- A work exists in only one of the two versions: shown as added or dropped.
- Comparing a version with itself: "No differences".
- A second approval replaces what residents see; the older one stays in the history.
- Reset deletes all versions and approvals, and the confirmation says so.
- Saved data is damaged: fall back to sample data with a warning, as now.

## Assumptions

- There is no authentication, notification or email.
- Versions can't be edited, deleted or restored into the draft.
- A resident picks a road from the list of seven. There is no address search.
- Days are numbered 1–14, as in phase 1.
- Comments are one per decision, with no reply thread.

## Decisions to confirm

| Question | Proposed answer |
|---|---|
| Can a plan with warnings be submitted? | No. The planner fixes them first. |
| What do residents see when urgent work arrives after approval? | The approved plan, plus a "change being considered" note on affected roads. |
| Can the mayor's office change the plan? | No. They approve or send it back. |

The second one matters most. An urgent closure could start before anyone approves it, so the note is there to warn residents. If urgent work should be published immediately and approved afterwards, the approval flow changes.

## Tests

- Status changes: what is and isn't allowed, and the required comment.
- A version doesn't change when the draft does.
- Compare gives the result in the example above.
- Resident lookup: approved plan, pending urgent change, road with no closures, nothing approved.
- `rwp:v1` data migrates without losing the plan.

## Build order

1. Versions and storage migration, with tests
2. Compare
3. Approval
4. Resident lookup
5. Run all tests, build, and click through all three roles in a browser
