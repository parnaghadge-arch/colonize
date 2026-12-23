import { Link } from 'react-router-dom';
import { useSession } from '../lib/session.tsx';
import { useResource, useList } from '../lib/useResource.ts';
import { Card, DataTable, Loading, Pill, StatusPill, EmptyState, ErrorAlert } from '../components/ui.tsx';
import { ago, day, money, number, percent } from '../lib/format.ts';
import type { Complaint, StructureCounts } from '../lib/types.ts';

interface VisitorSummary {
  days: number;
  total: number;
  currentlyInside: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
  byGate: Array<{ gateId: string; gate: string; direction: string; count: number }>;
}

interface PaymentSummary {
  from: string;
  to: string;
  transactions: number;
  collected: number;
  failed: number;
  refunded: number;
  byPurpose: Record<string, { count: number; amount: number }>;
  billing?: {
    bills: number;
    billed: number;
    collected: number;
    outstanding: number;
    collectionPercent: number;
  };
}

/** The exact row shape `/bills/defaulters` builds — note it is NOT a paginated `items` list. */
interface DefaulterRow {
  unitId: string;
  unitLabel: string | null;
  buildingId: string | null;
  totalDue: number;
  billCount: number;
  oldestDueDate: string;
  daysOverdue: number;
  periods: string[];
}

export function DashboardPage() {
  const { who, can, hasModule } = useSession();
  const timezone = who?.society?.timezone;

  const counts = useResource<StructureCounts>('/structure/counts');
  const visitors = useResource<VisitorSummary>('/visitors/summary');
  const payments = useResource<PaymentSummary>('/payments/summary');
  const complaints = useList<Complaint>('/complaints', { limit: 6 });
  const defaulters = useResource<{ defaulters: DefaulterRow[]; count: number }>('/bills/defaulters', { limit: 6 });

  if (counts.loading && payments.loading) return <Loading label="Loading your society…" />;

  const c = counts.data;
  const p = payments.data;
  const v = visitors.data;
  const recentComplaints = complaints.page.items;
  const defaulterRows = defaulters.data?.defaulters ?? [];
  const quickLinks = [
    { to: '/residents', title: 'Society directory', description: 'Owners, tenants and households', icon: '⌂', module: 'residents', permission: 'resident:view' },
    { to: '/bills', title: 'Maintenance bills', description: 'Manage billing and collections', icon: '₹', module: 'maintenanceBilling', permission: 'bill:view' },
    { to: '/visitors', title: 'Visitor management', description: 'Keep track of visits and passes', icon: '↗', module: 'visitorManagement', permission: 'visitor:view' },
    { to: '/complaints', title: 'Member support', description: 'Follow up on resident requests', icon: '✎', module: 'complaints', permission: 'complaint:view' },
  ].filter((item) => hasModule(item.module) && can(item.permission));

  return (
    <div className="stack dashboard">
      <section className="dashboard-hero" aria-label="Society overview">
        <div className="dashboard-hero__content">
          <div className="dashboard-hero__eyebrow"><span /> SOCIETY WORKSPACE</div>
          <h2>Welcome to {who?.society?.name ?? 'your community'}<span>.</span></h2>
          <p>Everything you need to keep your community running smoothly, all in one place.</p>
          <div className="dashboard-hero__links">
            {hasModule('residents') && can('resident:view') ? <Link to="/residents">Explore residents <span aria-hidden>→</span></Link> : null}
            {hasModule('maintenanceBilling') && can('bill:view') ? <Link to="/bills">View maintenance bills <span aria-hidden>↗</span></Link> : null}
          </div>
        </div>
        <div className="dashboard-hero__art" aria-hidden="true"><span className="hero-orbit hero-orbit--one" /><span className="hero-orbit hero-orbit--two" /><span className="hero-buildings">▥</span><span className="hero-spark hero-spark--one">✦</span><span className="hero-spark hero-spark--two">✧</span></div>
      </section>
      {counts.error ? <ErrorAlert error={counts.error} /> : null}
      <div className="dashboard-section-heading"><div><span>YOUR COMMUNITY</span><h2>At a glance</h2></div><p>A quick look at your society’s activity</p></div>
      <div className="tiles">
        <Tile icon="⌂" label="Units" value={c ? number(c.total) : '—'} hint={c ? `${number(c.occupied)} occupied · ${number(c.vacant)} vacant` : 'Data unavailable'} tone="brand" />
        <Tile
          icon="₹"
          label="Collected (30 days)"
          value={p ? money(p.collected) : '—'}
          hint={p ? `${number(p.transactions)} transactions` : 'Data unavailable'}
          tone="success"
        />
        <Tile
          icon="◷"
          label="Outstanding"
          value={p?.billing ? money(p.billing.outstanding) : '—'}
          hint={p?.billing ? `${percent(p.billing.collectionPercent)} collected` : 'Data unavailable'}
          tone={(p?.billing?.outstanding ?? 0) > 0 ? 'warning' : 'neutral'}
        />
        <Tile
          icon="↗"
          label="Visitors inside now"
          value={v ? number(v.currentlyInside) : '—'}
          hint={v ? `${number(v.total)} in the last ${v.days} days` : 'Data unavailable'}
          tone="neutral"
        />
      </div>

      {quickLinks.length ? <section className="dashboard-quick" aria-labelledby="quick-links-title">
        <div className="dashboard-section-heading"><div><span>QUICK ACCESS</span><h2 id="quick-links-title">Manage your society</h2></div><p>Your everyday tools, within reach</p></div>
        <div className="quick-grid">{quickLinks.map((item) => <Link to={item.to} className="quick-card" key={item.to}>
          <span className="quick-card__icon" aria-hidden="true">{item.icon}</span>
          <span className="quick-card__body"><strong>{item.title}</strong><small>{item.description}</small></span>
          <span className="quick-card__arrow" aria-hidden="true">↗</span>
        </Link>)}</div>
      </section> : null}
      <div className="grid grid--2">
        <Card
          title="Recent complaints"
          subtitle="Newest first"
          actions={
            <Link to="/complaints" className="btn btn--sm">
              Open complaints
            </Link>
          }
          flush
        >
          {complaints.loading ? (
            <Loading />
          ) : recentComplaints.length === 0 ? (
            <EmptyState title="No complaints raised" hint="When a resident raises one it appears here." />
          ) : (
            <DataTable
              rows={recentComplaints}
              columns={[
                { key: 'ref', header: 'Ref', render: (r) => <code>{r.referenceNumber ?? r._id.slice(0, 10)}</code> },
                { key: 'title', header: 'Complaint', render: (r) => <ComplaintCell row={r} /> },
                { key: 'status', header: 'Status', render: (r) => <StatusPill status={r.status} /> },
                { key: 'when', header: 'Raised', align: 'right', render: (r) => <span className="faint small">{ago(r.createdAt)}</span> },
              ]}
            />
          )}
        </Card>

        <Card
          title="Outstanding balances"
          subtitle="Units with unpaid bills"
          actions={
            <Link to="/bills" className="btn btn--sm">
              Open bills
            </Link>
          }
          flush
        >
          {defaulters.loading ? (
            <Loading />
          ) : defaulterRows.length === 0 ? (
            <EmptyState title="No outstanding balances" hint="Every bill is settled." />
          ) : (
            <DataTable
              rows={defaulterRows}
              columns={[
                {
                  key: 'unit',
                  header: 'Unit',
                  render: (r) => <b>{r.unitLabel ?? r.unitId}</b>,
                },
                {
                  key: 'bills',
                  header: 'Bills',
                  align: 'right',
                  render: (r) => number(r.billCount),
                },
                {
                  key: 'oldest',
                  header: 'Oldest due',
                  align: 'right',
                  render: (r) => <span className="small muted">{day(r.oldestDueDate, timezone)}</span>,
                },
                {
                  key: 'amount',
                  header: 'Outstanding',
                  align: 'right',
                  render: (r) => (
                    <span title={`${r.daysOverdue} days overdue · periods ${r.periods.join(', ')}`}>
                      <b>{money(r.totalDue)}</b>
                      <span className="faint small"> · {r.daysOverdue}d late</span>
                    </span>
                  ),
                },
              ]}
            />
          )}
        </Card>
      </div>

      <div className="grid grid--2">
        <Card title="Occupancy" subtitle="Across every unit in the society">
          {c ? <OccupancyBreakdown counts={c} /> : <EmptyState title="No structure data" />}
        </Card>

        <Card title="Collections by purpose" subtitle={`${day(p?.from, timezone)} — ${day(p?.to, timezone)}`}>
          {p && Object.keys(p.byPurpose ?? {}).length > 0 ? (
            <table className="table">
              <thead>
                <tr>
                  <th>Purpose</th>
                  <th className="num">Payments</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(p.byPurpose).map(([purpose, row]) => (
                  <tr key={purpose}>
                    <td>{purpose.split('_').map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ')}</td>
                    <td className="num">{number(row.count)}</td>
                    <td className="num">{money(row.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td className="num">{number(p.transactions)}</td>
                  <td className="num">{money(p.collected)}</td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <EmptyState title="No payments recorded yet" hint="Collections appear here once residents start paying." />
          )}
        </Card>
      </div>

      <Card title="Gate activity" subtitle={`Visitor movements in the last ${v?.days ?? 30} days`}>
        {v && v.byGate && v.byGate.length > 0 ? (
          <DataTable
            rows={v.byGate.map((g, i) => ({ ...g, _id: `${g.gateId}-${g.direction}-${i}` }))}
            columns={[
              { key: 'gate', header: 'Gate', render: (r) => <b>{r.gate}</b> },
              {
                key: 'direction',
                header: 'Direction',
                render: (r) => <Pill tone={r.direction === 'IN' ? 'success' : 'info'}>{r.direction === 'IN' ? 'Entry' : 'Exit'}</Pill>,
              },
              { key: 'count', header: 'Movements', align: 'right', render: (r) => number(r.count) },
            ]}
          />
        ) : (
          <EmptyState title="No gate activity yet" />
        )}
      </Card>
    </div>
  );
}

function Tile({ icon, label, value, hint, tone = 'neutral' }: { icon: string; label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className={tone === 'neutral' ? 'tile' : `tile tile--${tone}`}>
      <div className="tile__top"><div className="tile__label">{label}</div><span className="tile__icon" aria-hidden="true">{icon}</span></div>
      <div className="tile__value">{value}</div>
      {hint ? <div className="tile__hint">{hint}</div> : null}
    </div>
  );
}

function ComplaintCell({ row }: { row: Complaint }) {
  return (
    <div>
      <div>{row.title}</div>
      <div className="faint small">
        {row.category?.split('_').map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ')}
        {row.unitLabel ? ` · ${row.unitLabel}` : ''}
      </div>
    </div>
  );
}

function OccupancyBreakdown({ counts }: { counts: StructureCounts }) {
  const rows = Object.entries(counts.byOccupancy ?? {});
  const total = counts.total || 1;
  return (
    <div className="stack" style={{ gap: 10 }}>
      {rows.map(([kind, value]) => (
        <div key={kind}>
          <div className="row row--between small">
            <span>{kind.split('_').map((w) => w.charAt(0) + w.slice(1).toLowerCase()).join(' ')}</span>
            <span className="muted">
              {number(value)} · {percent((value / total) * 100)}
            </span>
          </div>
          <div style={{ height: 7, background: 'var(--surface-2)', borderRadius: 99, marginTop: 4, overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.min(100, (value / total) * 100)}%`,
                height: '100%',
                background: 'var(--brand)',
                borderRadius: 99,
              }}
            />
          </div>
        </div>
      ))}
      {counts.vacant > 0 ? (
        <p className="small muted">
          {number(counts.vacant)} vacant · {number(counts.locked)} locked ·{' '}
          {number(counts.underMaintenance)} under maintenance
        </p>
      ) : null}
    </div>
  );
}
