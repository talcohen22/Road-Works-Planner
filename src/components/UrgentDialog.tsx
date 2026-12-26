import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, TextField, Typography, useMediaQuery, useTheme } from '@mui/material';
import { useState, type FormEvent } from 'react';
import { explainUnplaceable, type Explanation } from '../domain/explain';
import { formatDays, range } from '../domain/format';
import { outrankedDrops, replan, type Change } from '../domain/schedule';
import { CREWS, ROADS, type Plan, type Priority, type Work } from '../domain/types';
import { toUrgentWork, validateUrgent, type FormErrors, type UrgentForm } from '../domain/urgent';
import { endDay, validate } from '../domain/validate';

interface Props {
  works: Work[];
  plan: Plan;
  onAccept: (work: Work, plan: Plan) => void;
  onClose: () => void;
}

type Preview = { basedOn: Plan } & (
  | { work: Work; plan: Plan; changes: Change[] }
  | { failure: Explanation });

function describe(change: Change, work: Work): string {
  const days = (start: number) => formatDays(range(start, endDay(work, start)));
  const name = `${work.id} (${work.road}, priority ${work.priority})`;
  if (change.from === null) return `${name} is added on ${days(change.to!)}.`;
  if (change.to === null) return `${name} is dropped. It was on ${days(change.from)}.`;
  return `${name} moves from ${days(change.from)} to ${days(change.to)}.`;
}

/** Mounted only while open, so the form starts empty every time. */
export default function UrgentDialog({ works, plan, onAccept, onClose }: Props) {
  const fullScreen = useMediaQuery(useTheme().breakpoints.down('sm'));
  const [form, setForm] = useState<UrgentForm>({
    road: '', crew: '', daysNeeded: '2', firstDay: String(plan.today), lastDay: '14', priority: 5, note: '',
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [preview, setPreview] = useState<Preview | null>(null);

  const [confirmed, setConfirmed] = useState(false);
  const outranked = preview && !('failure' in preview) ? outrankedDrops(works, preview.changes, preview.work) : [];

  // Another tab can change the plan while a preview is open. It must not then be accepted.
  const stale = !!preview && preview.basedOn !== plan;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = validateUrgent(form, plan.today);
    setErrors(found);
    if (Object.keys(found).length) return;
    const work = toUrgentWork(form, works);
    setConfirmed(false);
    const result = replan(works, plan, work);
    setPreview(result ? { basedOn: plan, work, ...result } : { basedOn: plan, failure: explainUnplaceable(works, plan, work) });
  };

  const field = (name: keyof UrgentForm, label: string) => ({
    label,
    value: form[name],
    error: !!errors[name],
    helperText: errors[name] ?? ' ',
    onChange: (e: { target: { value: string } }) =>
      setForm({ ...form, [name]: name === 'priority' ? (Number(e.target.value) as Priority) : e.target.value }),
  });

  return (
    <Dialog open onClose={onClose} fullScreen={fullScreen} fullWidth maxWidth="sm">
      <DialogTitle>Urgent work · today is day {plan.today}</DialogTitle>
      {!preview && (
        <Box component="form" onSubmit={submit} noValidate sx={{ display: 'contents' }}>
          <DialogContent>
            <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, pt: 1 }}>
              <TextField select {...field('road', 'Road')}>{ROADS.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}</TextField>
              <TextField select {...field('crew', 'Crew')}>{CREWS.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}</TextField>
              <TextField type="number" {...field('daysNeeded', 'Days needed')} />
              <TextField select {...field('priority', 'Priority (5 is highest)')}>{[5, 4, 3, 2, 1].map((p) => <MenuItem key={p} value={p}>{p}</MenuItem>)}</TextField>
              <TextField type="number" {...field('firstDay', 'First allowed day')} />
              <TextField type="number" {...field('lastDay', 'Last allowed day')} />
              <TextField {...field('note', 'Note (optional)')} sx={{ gridColumn: '1 / -1' }} />
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="contained">Preview changes</Button>
          </DialogActions>
        </Box>
      )}
      {preview && (
        <>
          <DialogContent>
            {stale && <Alert severity="warning" sx={{ mb: 2 }}>The plan changed in another tab. Go back and preview again.</Alert>}
            {'failure' in preview ? (
              <>
                <Alert severity="error">This work can't be fitted in. The plan is unchanged. {preview.failure.summary}</Alert>
                <Box component="ul">{preview.failure.details.map((d) => <li key={d}>{d}</li>)}</Box>
              </>
            ) : (
              <>
                {validate(works, plan.placements).length > 0 && <Alert severity="info" sx={{ mb: 2 }}>The current plan already breaks rules. Those warnings stay unless the urgent work forces a move.</Alert>}
                {preview.changes.some((c) => c.to === null) && <Alert severity="warning" sx={{ mb: 2 }}>Fitting it in means dropping work from the plan.</Alert>}
                <Typography sx={{ fontWeight: 700 }}>What would change</Typography>
                <Box component="ul">
                  {preview.changes.map((c) => (
                    <li key={c.workId}>{describe(c, [...works, preview.work].find((w) => w.id === c.workId)!)}</li>
                  ))}
                </Box>
                <Typography variant="body2" color="text.secondary">Everything else stays where it is.</Typography>
                {outranked.length > 0 && (
                  <Alert severity="error" sx={{ mt: 2 }}>
                    This drops work that ranks above the urgent one (priority {preview.work.priority}).
                    <FormControlLabel
                      control={<Checkbox checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />}
                      label={`Yes, drop ${outranked.map((w) => `${w.id} (priority ${w.priority})`).join(' and ')}`}
                    />
                  </Alert>
                )}
              </>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setPreview(null)}>Back</Button>
            <Button onClick={onClose}>{'failure' in preview ? 'Close' : 'Cancel'}</Button>
            {!('failure' in preview) && (
              <Button variant="contained" disabled={stale || (outranked.length > 0 && !confirmed)} onClick={() => { onAccept(preview.work, preview.plan); onClose(); }}>Accept changes</Button>
            )}
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
