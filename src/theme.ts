import { createTheme } from '@mui/material/styles';
import type { Crew } from './domain/types';

export const crewColors: Record<Crew, string> = {
  Water: '#1d6fb8',
  Paving: '#4a5568',
  Electrical: '#a15c00',
};

export const eventTint = '#fdf0d5';

export const theme = createTheme({
  palette: {
    primary: { main: '#14485f' },
    secondary: { main: '#e07a1f' },
    error: { main: '#c0392b' },
    warning: { main: '#b86e00' },
    background: { default: '#f4f6f8', paper: '#ffffff' },
    text: { primary: '#1b2733', secondary: '#56657a' },
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"Inter", "Segoe UI", system-ui, sans-serif',
    h5: { fontWeight: 700 },
    h6: { fontWeight: 700, fontSize: '1.05rem' },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiPaper: { defaultProps: { variant: 'outlined' } },
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiAppBar: { defaultProps: { elevation: 0 } },
  },
});
