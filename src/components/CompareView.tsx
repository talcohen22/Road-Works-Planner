import { Box, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { compare, type Side, type WorkChange } from '../domain/compare';
import { formatDays, range } from '../domain/format';
import { endDay } from '../domain/validate';
import { eventTint } from '../theme';

interface Props {
  a: Side;
  b: Side;
  nameA: string;
  nameB: string;
}

const KIND = { added: 'Added', dropped: 'Dropped', moved: 'Moved' } as const;

/** Tighter cells on phones, and long version names may break. */
const tableSx = { '& th, & td': { px: { xs: 0.75, sm: 2 }, fontSize: { xs: 12.5, sm: 14 }, overflowWrap: 'break-word', verticalAlign: 'top' } } as const;

const daysText = (change: WorkChange, start: number | null) =>
  start === null ? 'Not in plan' : formatDays(range(start, endDay(change.work, start)));

export default function CompareView({ a, b, nameA, nameB }: Props) {
  const { changes, unchanged, days, statsA, statsB } = compare(a, b);
  const changedDays = days.filter((d) => d.closed.length || d.opened.length);
  const figures = [
    ['Works scheduled', statsA.scheduled, statsB.scheduled],
    ['Road-days closed', statsA.roadClosureDays, statsB.roadClosureDays],
    ['Most roads closed in a day', statsA.busiest, statsB.busiest],
    ['Warnings', statsA.warnings, statsB.warnings],
  ] as const;

  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <TableContainer component={Paper}>
        <Table size="small" aria-label="Summary figures" sx={tableSx}>
          <TableHead>
            <TableRow><TableCell>Measure</TableCell><TableCell>{nameA}</TableCell><TableCell>{nameB}</TableCell></TableRow>
          </TableHead>
          <TableBody>
            {figures.map(([label, x, y]) => (
              <TableRow key={label}>
                <TableCell>{label}</TableCell><TableCell>{x}</TableCell>
                <TableCell sx={{ fontWeight: x === y ? 400 : 700 }}>{y}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
        <Typography variant="h6">Changes to works</Typography>
        {changes.length === 0 ? (
          <Typography color="text.secondary">No differences.</Typography>
        ) : (
          <TableContainer>
            <Table size="small" sx={tableSx}>
              <TableHead>
                <TableRow><TableCell>Work</TableCell><TableCell>Change</TableCell><TableCell>{nameA}</TableCell><TableCell>{nameB}</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {changes.map((c) => (
                  <TableRow key={c.work.id}>
                    <TableCell>{c.work.id} · {c.work.road}</TableCell>
                    <TableCell>{KIND[c.kind]}</TableCell>
                    <TableCell>{daysText(c, c.from)}</TableCell>
                    <TableCell>{daysText(c, c.to)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{unchanged === 1 ? '1 work is' : `${unchanged} works are`} unchanged.</Typography>
      </Paper>

      <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
        <Typography variant="h6">Closed roads per day</Typography>
        <Typography variant="body2" color="text.secondary" gutterBottom>{nameA} → {nameB}. Changed days are highlighted.</Typography>
        <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: { xs: 'repeat(4, 1fr)', sm: 'repeat(7, 1fr)', md: 'repeat(14, 1fr)' }, mb: 1 }}>
          {days.map((d) => {
            const changed = d.closed.length > 0 || d.opened.length > 0;
            return (
              <Box key={d.day} sx={{ textAlign: 'center', py: 0.75, border: 1, borderColor: changed ? 'secondary.main' : 'divider', borderRadius: 1.5, bgcolor: changed ? eventTint : undefined }}>
                <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>Day {d.day}</Typography>
                <Typography variant="body2" sx={{ fontWeight: changed ? 700 : 400 }}>{d.countA} → {d.countB}</Typography>
              </Box>
            );
          })}
        </Box>
        {changedDays.length === 0 && <Typography color="text.secondary">The same roads are closed every day.</Typography>}
        {changedDays.map((d) => (
          <Typography key={d.day} variant="body2">
            <b>Day {d.day}:</b>
            {d.closed.length > 0 && ` newly closed ${d.closed.join(', ')}.`}
            {d.opened.length > 0 && ` No longer closed: ${d.opened.join(', ')}.`}
          </Typography>
        ))}
      </Paper>
    </Box>
  );
}
