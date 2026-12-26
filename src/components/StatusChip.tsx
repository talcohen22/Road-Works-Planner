import { Chip } from '@mui/material';
import type { Status } from '../domain/types';

const STYLE = {
  saved: ['Saved', 'default'],
  submitted: ['Waiting for decision', 'warning'],
  approved: ['Approved', 'success'],
  returned: ['Sent back', 'error'],
} as const;

export default function StatusChip({ status, published }: { status: Status; published?: boolean }) {
  const [label, color] = STYLE[status];
  return <Chip size="small" color={color} label={published ? 'Approved · residents see this' : label} />;
}
