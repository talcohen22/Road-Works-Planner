import { ToggleButton, ToggleButtonGroup } from '@mui/material';

export type Role = 'planner' | 'mayor' | 'resident';

const LABELS: [Role, string][] = [['planner', 'Planner'], ['mayor', "Mayor's office"], ['resident', 'Resident']];

/** Switches between the three views. It is not a sign-in and protects nothing. */
export default function RoleSwitch({ role, onChange }: { role: Role; onChange: (role: Role) => void }) {
  return (
    <ToggleButtonGroup
      exclusive size="small" value={role} aria-label="View as"
      onChange={(_, next: Role | null) => next && onChange(next)}
      sx={{ bgcolor: 'background.paper', width: { xs: '100%', sm: 'auto' } }}
    >
      {LABELS.map(([value, label]) => (
        <ToggleButton key={value} value={value} sx={{ textTransform: 'none', px: 1.5, flex: { xs: 1, sm: 'none' }, whiteSpace: 'nowrap' }}>{label}</ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
