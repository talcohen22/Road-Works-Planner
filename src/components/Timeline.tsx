import { Box, ButtonBase, Paper, Tooltip, Typography } from '@mui/material';
import { EVENTS } from '../data/seed';
import { range } from '../domain/format';
import { CREWS, PERIOD, type Plan, type Violation, type Work } from '../domain/types';
import { endDay } from '../domain/validate';
import { crewColors, eventTint } from '../theme';

interface Props {
  works: Work[];
  plan: Plan;
  violations: Violation[];
  /** Leave out for a read-only timeline. */
  onSelect?: (workId: string) => void;
}

const days = `repeat(${PERIOD}, minmax(44px, 1fr))`;
const columns = { xs: `76px ${days}`, sm: `90px ${days}` };
const stickyLabel = { position: 'sticky', left: 0, zIndex: 1, bgcolor: 'background.paper' } as const;

export default function Timeline({ works, plan, violations, onSelect }: Props) {
  const flagged = new Set(violations.flatMap((v) => v.workIds));

  return (
    <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
      <Typography variant="h6" gutterBottom>Plan by crew</Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: { md: 'none' } }}>Scroll sideways to see all {PERIOD} days.</Typography>
      <Box sx={{ overflowX: 'auto' }}>
        <Box sx={{ minWidth: 720 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: columns }}>
            <Box sx={stickyLabel} />
            {range(1, PERIOD).map((day) => {
              const event = EVENTS.find((e) => e.days.includes(day));
              return (
                <Box key={day} sx={{ textAlign: 'center', py: 0.5, bgcolor: event ? eventTint : undefined, opacity: day < plan.today ? 0.45 : 1 }}>
                  <Typography variant="caption" sx={{ display: 'block', fontWeight: day === plan.today ? 800 : 500 }}>{day}</Typography>
                  <Typography variant="caption" sx={{ display: 'block', fontSize: 10, minHeight: 16 }}>{event?.name ?? ''}</Typography>
                </Box>
              );
            })}
          </Box>
          {CREWS.map((crew) => {
            // Works that overlap (only after a manual change) go on separate lines.
            const lanes: number[] = [];
            const bars = plan.placements
              .flatMap((p) => {
                const work = works.find((w) => w.id === p.workId);
                return work?.crew === crew ? [{ work, start: p.start, end: endDay(work, p.start) }] : [];
              })
              .sort((a, b) => a.start - b.start)
              .map((bar) => {
                let lane = lanes.findIndex((last) => last < bar.start);
                if (lane < 0) lane = lanes.length;
                lanes[lane] = bar.end;
                return { ...bar, lane };
              });
            return (
              <Box key={crew} sx={{ display: 'grid', gridTemplateColumns: columns, gridAutoRows: 44, rowGap: 0.5, borderTop: 1, borderColor: 'divider', py: 0.75 }}>
                <Typography variant="body2" sx={{ ...stickyLabel, gridColumn: 1, gridRow: '1 / -1', display: 'flex', alignItems: 'center', fontWeight: 600 }}>{crew}</Typography>
                {bars.length === 0 && (
                  <Typography variant="body2" color="text.secondary" sx={{ gridColumn: '2 / -1', gridRow: 1, alignSelf: 'center', pl: 1 }}>No works planned</Typography>
                )}
                {bars.map(({ work, start, end, lane }) => (
                  <Tooltip key={work.id} title={`${work.id} ${work.road}, days ${start}–${end}.${onSelect ? ' Click for details.' : ''}`}>
                    <ButtonBase
                      component={onSelect ? 'button' : 'div'}
                      tabIndex={onSelect ? 0 : -1}
                      onClick={() => onSelect?.(work.id)}
                      aria-label={`${work.id} ${work.road}, days ${start} to ${end}${flagged.has(work.id) ? ', has a warning' : ''}`}
                      sx={{
                        gridColumn: `${start + 1} / ${Math.min(end, PERIOD) + 2}`, gridRow: lane + 1, mx: '1px', px: 0.75,
                        flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', overflow: 'hidden',
                        borderRadius: 1.5, color: '#fff', cursor: onSelect ? 'pointer' : 'default', bgcolor: crewColors[crew], opacity: start < plan.today ? 0.6 : 1,
                        border: 3, borderColor: flagged.has(work.id) ? 'error.main' : 'transparent',
                        '&.Mui-focusVisible': { outline: '3px solid', outlineColor: 'secondary.main' },
                      }}
                    >
                      <Typography variant="caption" noWrap sx={{ fontWeight: 700, maxWidth: '100%', lineHeight: 1.3 }}>
                        {flagged.has(work.id) ? '⚠ ' : ''}{work.id}{work.urgent ? ' (urgent)' : ''}
                      </Typography>
                      <Typography variant="caption" noWrap sx={{ maxWidth: '100%', lineHeight: 1.3 }}>{work.road}</Typography>
                    </ButtonBase>
                  </Tooltip>
                ))}
              </Box>
            );
          })}
        </Box>
      </Box>
    </Paper>
  );
}
