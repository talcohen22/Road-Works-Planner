import { Alert, Box, Button, MenuItem, Paper, TextField, Typography } from '@mui/material';
import { useState } from 'react';
import type { AppData, Version } from '../domain/types';
import { draftDiffers, NAME_LIMIT, nameError, publishedVersion, submitBlocker, waitingVersion } from '../domain/versions';
import CompareView from './CompareView';
import ConfirmDialog from './ConfirmDialog';
import StatusChip from './StatusChip';

interface Props {
  data: AppData;
  onSave: (name: string) => void;
  onSubmit: (name: string) => void;
  onWithdraw: (id: string) => void;
  onSubmitSaved: (id: string) => void;
  onDelete: (id: string) => void;
}

const DRAFT = 'draft';
export const formatTime = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export default function VersionsPanel({ data, onSave, onSubmit, onWithdraw, onSubmitSaved, onDelete }: Props) {
  const { versions } = data;
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pickedA, setA] = useState('');
  const [pickedB, setB] = useState(DRAFT);
  const [deleting, setDeleting] = useState<Version | null>(null);

  const waiting = waitingVersion(versions);
  const published = publishedVersion(versions);
  const blocker = submitBlocker(data);
  const latest = versions.at(-1);
  // A picked version may since have been deleted.
  const exists = (id: string) => id === DRAFT || versions.some((v) => v.id === id);
  const sideA = pickedA && exists(pickedA) ? pickedA : (latest?.id ?? DRAFT);
  const sideB = exists(pickedB) ? pickedB : DRAFT;
  const side = (id: string) => versions.find((v) => v.id === id) ?? data;
  const label = (id: string) => versions.find((v) => v.id === id)?.name ?? 'Current draft';

  const create = (action: (name: string) => void) => {
    const problem = nameError(versions, name);
    setError(problem);
    if (problem) return;
    action(name);
    setName('');
  };

  const picker = (title: string, value: string, onChange: (id: string) => void) => (
    <TextField select size="small" label={title} value={value} onChange={(e) => onChange(e.target.value)} sx={{ minWidth: 200, flex: 1 }}>
      <MenuItem value={DRAFT}>Current draft</MenuItem>
      {versions.map((v: Version) => <MenuItem key={v.id} value={v.id}>{v.name}</MenuItem>)}
    </TextField>
  );

  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, display: 'grid', gap: 1.5 }}>
        <Typography variant="h6">Save or submit the current draft</Typography>
        {waiting && draftDiffers(data, waiting) && (
          <Alert severity="info">The draft now differs from "{waiting.name}", which is waiting for a decision. The submitted copy has not changed.</Alert>
        )}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'flex-start' }}>
          <TextField
            size="small" label="Version name" value={name} error={!!error} helperText={error ?? ' '}
            onChange={(e) => { setName(e.target.value); setError(null); }}
            slotProps={{ htmlInput: { maxLength: NAME_LIMIT } }} sx={{ flex: { xs: '1 0 100%', sm: 1 }, minWidth: 200 }}
          />
          <Button variant="outlined" sx={{ height: 40, flex: { xs: '1 0 100%', sm: 'none' } }} onClick={() => create(onSave)}>Save version</Button>
          <Button variant="contained" sx={{ height: 40, flex: { xs: '1 0 100%', sm: 'none' } }} disabled={!!blocker} onClick={() => create(onSubmit)}>Submit for approval</Button>
        </Box>
        {blocker && <Typography variant="body2" color="text.secondary">Can't submit: {blocker}</Typography>}
      </Paper>

      <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
        <Typography variant="h6" gutterBottom>Versions</Typography>
        {versions.length === 0 && <Typography color="text.secondary">No versions yet. Save one to keep a copy of the plan.</Typography>}
        {[...versions].reverse().map((v) => (
          <Box key={v.id} sx={{ py: 1.5, borderTop: 1, borderColor: 'divider' }}>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1, rowGap: 0.75, alignItems: 'center' }}>
              <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{v.name}</Typography>
              <StatusChip status={v.status} published={v.id === published?.id} />
              <Typography variant="body2" color="text.secondary" sx={{ flex: '1 0 210px' }}>
                {formatTime(v.savedAt)} · {v.plan.placements.length} {v.plan.placements.length === 1 ? 'work' : 'works'}
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, ml: 'auto' }}>
              {v.status === 'saved' && (
                <Button size="small" variant="outlined" disabled={!!submitBlocker(data, v)} onClick={() => onSubmitSaved(v.id)}>Submit for approval</Button>
              )}
              {v.status === 'submitted' && <Button size="small" onClick={() => onWithdraw(v.id)}>Withdraw</Button>}
              <Button size="small" color="error" aria-label={`Delete ${v.name}`} onClick={() => setDeleting(v)}>Delete</Button>
              </Box>
            </Box>
            {v.status === 'saved' && submitBlocker(data, v) && (
              <Typography variant="caption" color="text.secondary">Can't submit: {submitBlocker(data, v)}</Typography>
            )}
            {v.comment && (
              <Alert severity={v.status === 'returned' ? 'error' : 'info'} sx={{ mt: 1, overflowWrap: 'anywhere' }}>
                Mayor's office: {v.comment}
              </Alert>
            )}
          </Box>
        ))}
      </Paper>

      {versions.length === 0 ? (
        <Alert severity="info">Save a version to compare it with the draft.</Alert>
      ) : (
        <>
          <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
            <Typography variant="h6" gutterBottom>Compare</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, pt: 1 }}>
              {picker('From', sideA, setA)}
              {picker('To', sideB, setB)}
            </Box>
          </Paper>
          <CompareView a={side(sideA)} b={side(sideB)} nameA={label(sideA)} nameB={label(sideB)} />
        </>
      )}
      <ConfirmDialog
        open={!!deleting}
        title={`Delete "${deleting?.name}"?`}
        text={[
          deleting && deleting.id === published?.id && 'Residents see this version. After deleting it they will see the previously approved one, or no plan at all.',
          deleting && deleting.status !== 'saved' && "Note: it was sent for approval, so it is deleted for the mayor's office too. They will see that you deleted it.",
          'This cannot be undone.',
        ].filter(Boolean).join('\n\n')}
        action="Delete"
        onConfirm={() => deleting && onDelete(deleting.id)}
        onClose={() => setDeleting(null)}
      />
    </Box>
  );
}
