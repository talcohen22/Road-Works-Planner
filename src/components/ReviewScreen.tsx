import { Alert, Box, Button, List, ListItem, ListItemText, Paper, TextField, Typography } from '@mui/material';
import { useMemo, useState } from 'react';
import { explainLeftOut } from '../domain/explain';
import { dayImpacts } from '../domain/impact';
import type { AppData, Version } from '../domain/types';
import { validate } from '../domain/validate';
import { COMMENT_LIMIT, draftDiffers, newUrgentWorks, publishedVersion, waitingVersion } from '../domain/versions';
import CompareView from './CompareView';
import ConfirmDialog from './ConfirmDialog';
import DaySummary from './DaySummary';
import StatusChip from './StatusChip';
import Timeline from './Timeline';
import { formatTime } from './VersionsPanel';

interface Props {
  data: AppData;
  onApprove: (id: string, comment: string) => void;
  onSendBack: (id: string, comment: string) => void;
}

const WAS = {
  saved: 'you had received',
  submitted: 'was waiting for your decision',
  approved: 'you had approved',
  returned: 'you had sent back',
};

export default function ReviewScreen({ data, onApprove, onSendBack }: Props) {
  const { versions } = data;
  const waiting = waitingVersion(versions);
  const notes = data.deleted?.map((d) => (
    <Alert key={d.name + d.at} severity="warning">
      The planner deleted "{d.name}", which {WAS[d.status]}, on {formatTime(d.at)}.
    </Alert>
  ));
  if (waiting) {
    return <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>{notes}<Review key={waiting.id} data={data} version={waiting} published={publishedVersion(versions)} onApprove={onApprove} onSendBack={onSendBack} /></Box>;
  }
  const decided = versions.filter((v) => v.decidedAt).sort((a, b) => b.decidedAt!.localeCompare(a.decidedAt!))[0];
  return (
    <Paper sx={{ p: 3, display: 'grid', gap: 1 }}>
      {notes}
      <Typography variant="h6">Nothing is waiting for review</Typography>
      <Typography color="text.secondary">A plan appears here when the planner submits it.</Typography>
      {decided && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
          <Typography variant="body2">Last decision: {decided.name}, {formatTime(decided.decidedAt!)}</Typography>
          <StatusChip status={decided.status} />
        </Box>
      )}
    </Paper>
  );
}

interface ReviewProps extends Props {
  version: Version;
  published: Version | undefined;
}

function Review({ data, version, published, onApprove, onSendBack }: ReviewProps) {
  const { works, plan } = version;
  const urgent = newUrgentWorks(data, version);
  const outdated = draftDiffers(data, version)
    ? `The planner's current plan differs from this copy${urgent.length ? `, including urgent work on ${urgent.map((w) => w.road).join(' and ')}` : ''}.`
    : '';
  const [day, setDay] = useState(plan.today);
  const [comment, setComment] = useState('');
  const [missing, setMissing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const violations = validate(works, plan.placements);
  const leftOut = useMemo(() => works
    .filter((w) => !plan.placements.some((p) => p.workId === w.id))
    .sort((a, b) => b.priority - a.priority)
    .map((work) => ({ work, reason: explainLeftOut(works, plan, work).summary })), [works, plan]);

  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Box>
        <Typography variant="h5" sx={{ overflowWrap: 'anywhere' }}>{version.name}</Typography>
        <Typography color="text.secondary">
          Submitted {formatTime(version.submittedAt ?? version.savedAt)} · {plan.placements.length} of {works.length} works scheduled
        </Typography>
      </Box>
      {outdated && <Alert severity="error">{outdated} Send it back if you need an up-to-date one.</Alert>}
      <Alert severity="info">
        <b>How works are ranked:</b> a new suggestion keeps urgent works first, then as many of the highest-priority works as
        possible, then finishes higher priorities earlier. An urgent work added mid-period moves as few works as possible.
        The planner may also have moved works by hand, or asked for particular works to be included.
      </Alert>
      {violations.map((v) => <Alert key={v.message} severity="warning">{v.message}</Alert>)}

      <Timeline works={works} plan={plan} violations={violations} />
      <DaySummary impacts={dayImpacts(works, plan.placements)} day={day} onDay={setDay} />

      <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
        <Typography variant="h6">Left out</Typography>
        {leftOut.length === 0 ? (
          <Typography color="text.secondary">Every work is in the plan.</Typography>
        ) : (
          <List>
            {leftOut.map(({ work: w, reason }) => (
              <ListItem key={w.id} divider>
                <ListItemText primary={`${w.id} · ${w.road} · ${w.crew} · priority ${w.priority}`} secondary={reason} />
              </ListItem>
            ))}
          </List>
        )}
      </Paper>

      <Typography variant="h6">Changes since the last approved plan</Typography>
      {published
        ? <CompareView a={published} b={version} nameA={published.name} nameB={version.name} />
        : <Typography color="text.secondary">No plan has been approved yet.</Typography>}

      <Paper sx={{ p: { xs: 1.5, sm: 2 }, display: 'grid', gap: 1.5 }}>
        <Typography variant="h6">Decision</Typography>
        <TextField
          label="Comment" multiline minRows={3} value={comment} error={missing}
          helperText={missing ? 'Say what needs to change before sending it back' : 'Required to send back, optional to approve'}
          onChange={(e) => { setComment(e.target.value); setMissing(false); }}
          slotProps={{ htmlInput: { maxLength: COMMENT_LIMIT } }}
        />
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <Button variant="contained" color="success" onClick={() => setConfirming(true)}>Approve</Button>
          <Button variant="outlined" color="error" onClick={() => (comment.trim() ? onSendBack(version.id, comment) : setMissing(true))}>Send back</Button>
        </Box>
      </Paper>
      <ConfirmDialog
        open={confirming}
        title="Approve this plan?"
        text={`${outdated ? `${outdated} ` : ''}Residents will see the closures in this copy straight away.`}
        action="Approve plan"
        onConfirm={() => onApprove(version.id, comment)}
        onClose={() => setConfirming(false)}
      />
    </Box>
  );
}
