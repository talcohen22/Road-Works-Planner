import { Alert, Box, ButtonBase, Chip, Paper, Typography } from '@mui/material';
import type { DayImpact } from '../domain/impact';
import { eventTint } from '../theme';

interface Props {
  impacts: DayImpact[];
  day: number;
  onDay: (day: number) => void;
}

export default function DaySummary({ impacts, day, onDay }: Props) {
  const current = impacts[day - 1];
  return (
    <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
      <Typography variant="h6" gutterBottom>Effect on drivers</Typography>
      <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { xs: 'repeat(7, 1fr)', md: 'repeat(14, 1fr)' }, mb: 2 }}>
        {impacts.map((d) => (
          <ButtonBase
            key={d.day}
            onClick={() => onDay(d.day)}
            aria-pressed={d.day === day}
            aria-label={`Day ${d.day}, ${d.closedRoads.length} roads closed${d.events.length ? `, ${d.events[0].name}` : ''}`}
            sx={{
              flexDirection: 'column', py: 0.75, borderRadius: 1.5, border: 2,
              borderColor: d.day === day ? 'primary.main' : 'divider',
              bgcolor: d.events.length ? eventTint : 'background.paper',
              '&.Mui-focusVisible': { outline: '3px solid', outlineColor: 'secondary.main' },
            }}
          >
            <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: { xs: 11, sm: 12 } }}>Day {d.day}</Typography>
            <Typography variant="h6" color={d.closures.some((c) => c.detourClosed) ? 'error' : 'text.primary'}>{d.closedRoads.length}</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: { xs: 9, sm: 10 } }}>closed</Typography>
          </ButtonBase>
        ))}
      </Box>

      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mb: 1 }}>
        <Typography sx={{ fontWeight: 700 }}>Day {day}</Typography>
        {current.events.map((e) => <Chip key={e.name} size="small" label={`${e.name}: ${e.roads.join(' and ')} must be open`} sx={{ bgcolor: eventTint, height: 'auto', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.25 } }} />)}
      </Box>
      {current.closures.length === 0 && <Typography color="text.secondary">No closures. All roads are open.</Typography>}
      <Box sx={{ display: 'grid', gap: 1 }}>
        {current.closures.map((c) => (
          c.detourClosed
            ? <Alert key={c.workId} severity="error"><b>{c.road} closed</b> ({c.workId}). Its detour, {c.detour}, is closed too.</Alert>
            : <Alert key={c.workId} severity="info" icon={false}><b>{c.road} closed</b> ({c.workId}) → drivers use <b>{c.detour}</b></Alert>
        ))}
      </Box>
    </Paper>
  );
}
