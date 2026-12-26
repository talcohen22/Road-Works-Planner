import { Alert, Box, Button, Checkbox, Chip, List, ListItem, ListItemButton, ListItemIcon, ListItemText, Paper, Typography } from '@mui/material';
import { useState } from 'react';
import { explainLeftOut } from '../domain/explain';
import { formatDays, range } from '../domain/format';
import { applySelection, diffPlacements } from '../domain/schedule';
import type { Plan, Work } from '../domain/types';
import { endDay } from '../domain/validate';
import ConfirmDialog from './ConfirmDialog';

interface Props {
  works: Work[];
  plan: Plan;
  /** Works already under way or done; they stay in the plan. */
  started: Set<string>;
  /** The current plan is no longer what would be suggested, e.g. after a manual change. */
  planEdited: boolean;
  /** Why each work that is not in the current plan was left out. */
  leftOut: Map<string, string>;
  onApply: (included: Set<string>, picked: string[]) => void;
}

export default function WorksPanel({ works, plan, started, planEdited, leftOut, onApply }: Props) {
  const [chosen, setChosen] = useState(() => new Set(works.filter((w) => w.included).map((w) => w.id)));
  /** Left-out works the planner has ticked to have in. */
  const [picked, setPicked] = useState(() => new Set<string>());
  /** What the confirmation says will happen; null while it is closed. */
  const [outcome, setOutcome] = useState<string | null>(null);


  const toggle = (w: Work) => {
    const [set, update] = blocked(w) ? [picked, setPicked] : [chosen, setChosen];
    const next = new Set(set);
    if (!next.delete(w.id)) next.add(w.id);
    update(next);
  };

  const ticksChanged = picked.size > 0 || works.some((w) => !started.has(w.id) && chosen.has(w.id) !== w.included);

  const selection = (): [Set<string>, string[]] => [new Set([...chosen, ...started]), [...picked]];

  /** Works out the new plan first, so nothing is dropped without the planner seeing it. */
  const preview = () => {
    const next = applySelection(works, plan, ...selection());
    const find = (id: string) => works.find((w) => w.id === id)!;
    const days = (w: Work, start: number) => formatDays(range(start, endDay(w, start)));
    const lines = diffPlacements(plan.placements, next.plan.placements).map(({ workId, from, to }) => {
      const w = find(workId);
      const name = `${w.id} ${w.road} (priority ${w.priority})`;
      if (from === null) return `Added: ${name}, ${days(w, to!)}`;
      if (to === null) return `Dropped: ${name}`;
      return `Moved: ${name}, ${days(w, from)} to ${days(w, to)}`;
    });
    for (const id of picked) {
      if (next.plan.placements.some((p) => p.workId === id)) continue;
      lines.push(`Can't be added: ${id}. ${explainLeftOut(next.works, next.plan, find(id)).summary}`);
    }
    setOutcome(lines.join('\n') || 'The plan stays the same.');
  };

  // A considered work that is not in the plan doesn't show as ticked. Ticking it asks for it to be put in.
  const blocked = (w: Work) => w.included && leftOut.has(w.id);
  const checked = (w: Work) => started.has(w.id) || (blocked(w) ? picked : chosen).has(w.id);

  return (
    <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Typography variant="h6">Works to consider</Typography>
          <Typography variant="body2" color="text.secondary">{works.filter(checked).length} of {works.length} ticked</Typography>
        </Box>
        {(ticksChanged || planEdited) && <Button variant="contained" onClick={preview}>Suggest a new plan</Button>}
      </Box>
      {chosen.size === 0 && started.size === 0 && <Alert severity="info" sx={{ mt: 2 }}>Nothing is ticked, so the new plan will be empty.</Alert>}
      <List>
        {[...works].sort((a, b) => b.priority - a.priority).map((w) => (
          <ListItem key={w.id} disablePadding divider>
            <ListItemButton sx={{ px: 1, alignItems: 'flex-start' }} onClick={() => toggle(w)} disabled={started.has(w.id)}>
              <ListItemIcon sx={{ minWidth: 40 }}>
                <Checkbox edge="start" checked={checked(w)} tabIndex={-1} slotProps={{ input: { 'aria-label': `Consider ${w.id}` } }} />
              </ListItemIcon>
              <ListItemText
                primary={`${w.id} · ${w.road} · ${w.crew}${w.urgent ? ' · urgent' : ''}`}
                secondary={<>
                  {`${w.daysNeeded === null ? 'No estimate' : `${w.daysNeeded} days`}, allowed ${formatDays(range(w.firstDay, w.lastDay))}${w.note ? ` · ${w.note}` : ''}${started.has(w.id) ? ' · already started' : ''}${w.wanted ? ' · included at your request' : ''}`}
                  {blocked(w) && (
                    <Box component="span" sx={{ display: 'block', mt: 0.5 }}>
                      Not in the plan: {leftOut.get(w.id)?.replace(/([^.])$/, '$1.')} Tick to put it in.
                    </Box>
                  )}
                </>}
              />
              <Chip size="small" sx={{ ml: 1, mt: 0.5 }} label={`P${w.priority}`} color={w.priority === 5 ? 'secondary' : 'default'} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
      <ConfirmDialog
        open={outcome !== null}
        title="Replace the current plan?"
        text={`Your manual changes will be lost. Works already under way stay as they are.\n\n${outcome}`}
        action="Replace plan"
        onConfirm={() => onApply(...selection())}
        onClose={() => setOutcome(null)}
      />
    </Paper>
  );
}
