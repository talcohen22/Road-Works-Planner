import { Box, Paper, Typography } from '@mui/material';

export interface Stat {
  label: string;
  value: string;
  hint: string;
  alert?: boolean;
}

export default function Summary({ stats }: { stats: Stat[] }) {
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
      {stats.map((s) => (
        <Paper key={s.label} sx={{ p: { xs: 1.5, sm: 2 } }}>
          <Typography variant="body2" color="text.secondary">{s.label}</Typography>
          <Typography variant="h5" color={s.alert ? 'error' : 'text.primary'}>{s.value}</Typography>
          <Typography variant="caption" color="text.secondary">{s.hint}</Typography>
        </Paper>
      ))}
    </Box>
  );
}
