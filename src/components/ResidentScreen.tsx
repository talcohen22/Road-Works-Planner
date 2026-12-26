import { Alert, Box, MenuItem, Paper, TextField, Typography } from '@mui/material';
import { useState } from 'react';
import { formatDays } from '../domain/format';
import { roadStatus } from '../domain/resident';
import { ROADS, type AppData, type Road } from '../domain/types';
import { publishedVersion } from '../domain/versions';

export default function ResidentScreen({ data }: { data: AppData }) {
  const [road, setRoad] = useState<Road | ''>('');
  const published = publishedVersion(data.versions);
  const status = road ? roadStatus(published, data, road) : null;

  return (
    <Paper sx={{ p: { xs: 2, sm: 3 }, display: 'grid', gap: 2, maxWidth: 560, mx: 'auto' }}>
      <Typography variant="h5">When will my road be closed?</Typography>
      {!published ? (
        <Alert severity="info">There is no approved plan yet. Please check back later.</Alert>
      ) : (
        <>
          <TextField select label="Your road" value={road} onChange={(e) => setRoad(e.target.value as Road)}>
            {ROADS.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
          </TextField>
          {!status && <Typography color="text.secondary">Choose a road to see its closures over the 14 days.</Typography>}
          {status && (
            <Box aria-live="polite" sx={{ display: 'grid', gap: 1.5 }}>
              {status.days.length ? (
                <Box>
                  <Typography variant="h6">{road} is closed on {formatDays(status.days)}.</Typography>
                  <Typography>Use {status.detour}.</Typography>
                </Box>
              ) : (
                <Typography variant="h6">{road} is not closed in these 14 days.</Typography>
              )}
              {status.pending && (
                <Alert severity="warning">
                  A change is being considered because of urgent work:{' '}
                  {status.pending.length ? `${road} may be closed on ${formatDays(status.pending)}. Use ${status.detour}.` : `${road} may stay open.`}
                </Alert>
              )}
            </Box>
          )}
        </>
      )}
    </Paper>
  );
}
