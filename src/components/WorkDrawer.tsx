import { Alert, Box, Button, Drawer, MenuItem, TextField, Typography } from '@mui/material';
import { explainLeftOut, explainPlaced } from '../domain/explain';
import { range } from '../domain/format';
import { PERIOD, type Plan, type Work } from '../domain/types';
import { endDay, problemsAt } from '../domain/validate';

interface Props {
  works: Work[];
  plan: Plan;
  work: Work | undefined;
  onPlace: (workId: string, start: number | null) => void;
  onClose: () => void;
}

export default function WorkDrawer({ works, plan, work, onPlace, onClose }: Props) {
  return (
    <Drawer anchor="right" open={!!work} onClose={onClose} slotProps={{ paper: { sx: { width: { xs: '100%', sm: 420 } } } }}>
      {work && <Details works={works} plan={plan} work={work} onPlace={onPlace} onClose={onClose} />}
    </Drawer>
  );
}

function Details({ works, plan, work, onPlace, onClose }: Props & { work: Work }) {
  const start = plan.placements.find((p) => p.workId === work.id)?.start;
  const placed = start !== undefined;
  const why = placed ? explainPlaced(works, plan, work, start) : explainLeftOut(works, plan, work);
  const problems = placed ? problemsAt(works, plan.placements, work.id, start) : [];
  const started = placed && start < plan.today;
  // A started work is locked, unless it breaks a rule and so has to be correctable.
  const locked = started && problems.length === 0;
  const options = work.daysNeeded === null ? [] : range(started ? 1 : plan.today, PERIOD - work.daysNeeded + 1);
  const editable = work.included && !locked && options.length > 0;

  return (
    <Box sx={{ p: 3, display: 'grid', gap: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
        <Box>
          <Typography variant="h5">{work.id} · {work.road}</Typography>
          <Typography color="text.secondary">{work.crew} crew{work.note ? ` · ${work.note}` : ''}</Typography>
        </Box>
        <Button onClick={onClose}>Close</Button>
      </Box>

      {problems.map((v) => <Alert key={v.message} severity="warning">{v.message}</Alert>)}
      {started && !locked && <Alert severity="info">This work counts as started, but it breaks a rule, so you can still correct it.</Alert>}

      <Box>
        <Typography variant="h6">{placed ? 'Why it is here' : 'Why it is left out'}</Typography>
        <Typography>{why.summary}</Typography>
        <Box component="ul" sx={{ pl: 2.5, mb: 0 }}>
          {why.details.map((d) => <Typography component="li" variant="body2" color="text.secondary" key={d}>{d}</Typography>)}
        </Box>
      </Box>

      {editable && (
        <TextField
          select
          label={placed ? 'Start day' : 'Add to plan, starting on'}
          value={placed ? start : ''}
          onChange={(e) => onPlace(work.id, Number(e.target.value))}
          helperText="You can choose any day. Problems are shown as warnings."
        >
          {options.map((s) => (
            <MenuItem key={s} value={s}>
              Day {s} (ends day {endDay(work, s)}){problemsAt(works, plan.placements, work.id, s).length ? ' ⚠' : ''}
            </MenuItem>
          ))}
        </TextField>
      )}
      {placed && !locked && (
        <Button color="error" variant="outlined" onClick={() => onPlace(work.id, null)}>Remove from plan</Button>
      )}
    </Box>
  );
}
