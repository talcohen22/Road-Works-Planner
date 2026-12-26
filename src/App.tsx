import { Alert, AppBar, Box, Button, Container, List, ListItem, ListItemButton, ListItemText, MenuItem, Paper, Tab, Tabs, TextField, Toolbar, Typography } from '@mui/material';
import { useMemo, useState } from 'react';
import ConfirmDialog from './components/ConfirmDialog';
import DaySummary from './components/DaySummary';
import ResidentScreen from './components/ResidentScreen';
import ReviewScreen from './components/ReviewScreen';
import RoleSwitch, { type Role } from './components/RoleSwitch';
import Summary from './components/Summary';
import Timeline from './components/Timeline';
import UrgentDialog from './components/UrgentDialog';
import VersionsPanel from './components/VersionsPanel';
import WorkDrawer from './components/WorkDrawer';
import WorksPanel from './components/WorksPanel';
import { explainLeftOut } from './domain/explain';
import { diffPlacements, lockedPlacements, suggest } from './domain/schedule';
import { range } from './domain/format';
import { busiestDay, dayImpacts } from './domain/impact';
import { PERIOD } from './domain/types';
import { validate } from './domain/validate';
import { draftDiffers, publishedVersion } from './domain/versions';
import { usePlanStore } from './state/usePlanStore';

export default function App() {
  const store = usePlanStore();
  const { works, plan } = store;
  const [tab, setTab] = useState<'plan' | 'works' | 'versions'>('plan');
  const [role, setRole] = useState<Role>('planner');
  const [selected, setSelected] = useState<string | null>(null);
  const [day, setDay] = useState(plan.today);
  const [urgentOpen, setUrgentOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const violations = validate(works, plan.placements);
  const impacts = dayImpacts(works, plan.placements);
  const busiest = busiestDay(impacts);
  // Explaining can mean searching for alternative plans, so only redo it when the plan changes.
  const leftOut = useMemo(() => works
    .filter((w) => !plan.placements.some((p) => p.workId === w.id))
    .sort((a, b) => b.priority - a.priority)
    .map((work) => ({ work, reason: explainLeftOut(works, plan, work).summary })), [works, plan]);

  const planEdited = useMemo(
    () => tab === 'works' && diffPlacements(plan.placements, suggest(works, plan).placements).length > 0,
    [tab, works, plan],
  );

  const published = publishedVersion(store.versions);

  return (
    <>
      <AppBar position="static">
        <Toolbar sx={{ flexWrap: 'wrap', gap: 1.5, py: 1.25, px: { xs: 1.5, sm: 3 } }}>
          <Typography variant="h6" component="h1" sx={{ flexGrow: 1 }}>Road Works Planner</Typography>
          <RoleSwitch role={role} onChange={(next) => { setRole(next); setSelected(null); }} />
          {role === 'planner' && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: { xs: '100%', sm: 'auto' }, ml: 'auto' }}>
          <TextField
            select size="small" label="Today" value={plan.today}
            onChange={(e) => { store.setToday(Number(e.target.value)); setDay(Number(e.target.value)); }}
            sx={{ minWidth: 100, flexShrink: 0, '& .MuiSelect-select': { fontSize: 14 }, bgcolor: 'background.paper', borderRadius: 1, '& .MuiInputLabel-shrink': { display: 'none' }, '& legend': { display: 'none' }, '& fieldset': { top: 0 } }}
            slotProps={{ select: { renderValue: (v) => `Today: day ${v}` } }}
          >
            {range(1, PERIOD).map((d) => <MenuItem key={d} value={d}>Day {d}</MenuItem>)}
          </TextField>
          <Button variant="contained" color="secondary" sx={{ flex: { xs: 1, sm: 'none' }, height: 40, whiteSpace: 'nowrap', px: { xs: 0.5, sm: 2 }, fontSize: { xs: 13, sm: 14 } }} onClick={() => setUrgentOpen(true)}>Add urgent work</Button>
          <Button color="inherit" sx={{ minWidth: 0 }} onClick={() => setResetting(true)}>Reset</Button>
          </Box>}
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ py: 2, px: { xs: 1.5, sm: 3 } }}>
        {store.notice && <Alert severity="warning" onClose={store.dismissNotice} sx={{ mb: 2 }}>{store.notice}</Alert>}
        {role === 'mayor' && <ReviewScreen data={store} onApprove={store.approve} onSendBack={store.sendBack} />}
        {role === 'resident' && <ResidentScreen data={store} />}

        {role === 'planner' && <>
        {published && draftDiffers(store, published) && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            Your plan differs from "{published.name}", which residents see. Submit it for approval on the Versions tab to update them.
          </Alert>
        )}
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider', '& .MuiTab-root': { flex: { xs: 1, sm: 'none' } } }}>
          <Tab value="plan" label="Plan" />
          <Tab value="works" label="Works" />
          <Tab value="versions" label="Versions" />
        </Tabs>

        {tab === 'works' && <WorksPanel key={works.map((w) => `${w.id}:${w.included}`).join()} works={works} plan={plan} started={new Set(lockedPlacements(plan).map((p) => p.workId))} planEdited={planEdited} leftOut={new Map(leftOut.map(({ work, reason }) => [work.id, reason]))} onApply={(ids, picked) => { store.regenerate(ids, picked); setTab('plan'); }} />}

        {tab === 'versions' && <VersionsPanel data={store} onSave={store.save} onSubmit={store.submit} onWithdraw={store.withdraw} onSubmitSaved={store.submitSaved} onDelete={store.remove} />}

        {tab === 'plan' && (
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <Summary stats={[
              { label: 'Scheduled', value: `${plan.placements.length} of ${works.length}`, hint: 'works in the plan' },
              { label: 'Left out', value: String(leftOut.length), hint: 'see reasons below' },
              { label: 'Warnings', value: String(violations.length), hint: violations.length ? 'the plan breaks rules' : 'no rules broken', alert: violations.length > 0 },
              { label: 'Busiest day', value: busiest ? `Day ${busiest.day}` : 'None', hint: busiest ? `${busiest.closedRoads.length} roads closed` : 'all roads stay open' },
            ]} />

            {violations.length > 0 && (
              <Box sx={{ display: 'grid', gap: 1 }} aria-live="polite">
                {violations.map((v) => (
                  <Alert key={v.message} severity="warning" action={<Button color="inherit" size="small" onClick={() => setSelected(v.workIds[0])}>Fix</Button>}>
                    {v.message}
                  </Alert>
                ))}
              </Box>
            )}

            {plan.placements.length === 0 && (
              <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => setTab('works')}>Choose works</Button>}>
                The plan is empty. Choose works and suggest a new plan, or add one from the list below.
              </Alert>
            )}

            <Timeline works={works} plan={plan} violations={violations} onSelect={setSelected} />
            <DaySummary impacts={impacts} day={day} onDay={setDay} />

            <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
              <Typography variant="h6">Left out</Typography>
              {leftOut.length === 0 ? (
                <Typography color="text.secondary">Every work is in the plan.</Typography>
              ) : (
                <List>
                  {leftOut.map(({ work: w, reason }) => (
                    <ListItem key={w.id} disablePadding divider>
                      <ListItemButton sx={{ px: 1 }} onClick={() => setSelected(w.id)}>
                        <ListItemText primary={`${w.id} · ${w.road} · ${w.crew} · priority ${w.priority}`} secondary={reason} />
                      </ListItemButton>
                    </ListItem>
                  ))}
                </List>
              )}
            </Paper>
          </Box>
        )}
        </>}
      </Container>

      <WorkDrawer works={works} plan={plan} work={works.find((w) => w.id === selected)} onPlace={store.place} onClose={() => setSelected(null)} />
      {urgentOpen && <UrgentDialog works={works} plan={plan} onAccept={store.acceptUrgent} onClose={() => setUrgentOpen(false)} />}
      <ConfirmDialog
        open={resetting}
        title="Reset to sample data?"
        text="Your plan, choices, urgent works, saved versions and approvals will be deleted."
        action="Reset"
        onConfirm={() => { store.reset(); setDay(1); }}
        onClose={() => setResetting(false)}
      />
    </>
  );
}
