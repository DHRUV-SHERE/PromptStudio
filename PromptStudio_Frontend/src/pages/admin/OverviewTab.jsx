import { useMemo, useState } from "react";
import { BarChart3, Cpu, Tags } from "lucide-react";
import {
  EmptyState,
  ErrorState,
  LoadingRegion,
  SectionHeading,
  formatCompact,
  formatMs,
  formatNumber,
  formatRelative,
  formatDateTime,
} from "./shared";

/* ---------- Key figures ---------- */

const Figure = ({ label, value, title, onClick }) => {
  const inner = (
    <>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums text-foreground" title={title}>
        {value}
      </dd>
    </>
  );
  return (
    <div className="bg-surface px-4 py-3.5 shadow-[1px_0_0_0_hsl(var(--border)),0_1px_0_0_hsl(var(--border))]">
      {onClick ? (
        <button type="button" onClick={onClick} className="block w-full text-left hover:[&_dd]:text-primary">
          <dl>{inner}</dl>
        </button>
      ) : (
        <dl>{inner}</dl>
      )}
    </div>
  );
};

const KeyFigures = ({ data, onNavigate }) => {
  const { users, prompts, contacts } = data;
  return (
    <section aria-label="Key figures" className="overflow-hidden rounded-lg border border-border bg-surface">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9">
        <Figure label="Users" value={formatNumber(users.total)} />
        <Figure label="New users, 7 days" value={formatNumber(users.new7d)} />
        <Figure label="Active users, 7 days" value={formatNumber(users.active7d)} />
        <Figure label="Prompts today" value={formatNumber(prompts.today)} />
        <Figure label="Prompts, 7 days" value={formatNumber(prompts.last7d)} />
        <Figure label="Prompts total" value={formatNumber(prompts.total)} />
        <Figure
          label="Tokens total"
          value={formatCompact(prompts.totalTokens)}
          title={`${formatNumber(prompts.totalTokens)} tokens`}
        />
        <Figure
          label="Avg latency, 7 days"
          value={prompts.avgLatencyMs7d ? formatMs(prompts.avgLatencyMs7d) : "None yet"}
        />
        <Figure
          label="Pending messages"
          value={formatNumber(contacts.pending)}
          onClick={() => onNavigate("messages")}
        />
      </div>
    </section>
  );
};

/* ---------- 14-day chart ---------- */

const niceMax = (n) => {
  if (n <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(n));
  const steps = [1, 2, 2.5, 5, 10];
  for (const s of steps) {
    if (s * pow >= n) return s * pow;
  }
  return 10 * pow;
};

const fmtDay = (iso, opts) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { timeZone: "UTC", ...opts });

const DailyChart = ({ daily }) => {
  const [active, setActive] = useState(null);
  const max = useMemo(() => niceMax(Math.max(1, ...daily.map((d) => Math.max(d.prompts, d.signups)))), [daily]);
  const totalPrompts = daily.reduce((s, d) => s + d.prompts, 0);
  const totalSignups = daily.reduce((s, d) => s + d.signups, 0);
  const height = 160;
  const pct = (v) => (v <= 0 ? 0 : Math.max(1.5, (v / max) * 100));

  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="chart-heading">
      <SectionHeading
        id="chart-heading"
        title="Last 14 days"
        description={`${formatNumber(totalPrompts)} prompts and ${formatNumber(totalSignups)} sign-ups (UTC days)`}
        actions={
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-primary" aria-hidden="true" />
              Prompts
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-muted-foreground/40" aria-hidden="true" />
              Sign-ups
            </span>
          </div>
        }
      />

      {totalPrompts + totalSignups === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No activity in the last 14 days"
          description="Prompts and sign-ups will appear here as they happen."
        />
      ) : (
        <div className="mt-5 flex gap-2">
          {/* Y axis */}
          <div
            className="relative w-8 shrink-0 text-right text-2xs text-muted-foreground tabular-nums"
            style={{ height }}
            aria-hidden="true"
          >
            <span className="absolute right-0 top-0 -translate-y-1/2">{formatCompact(max)}</span>
            <span className="absolute right-0 top-1/2 -translate-y-1/2">{formatCompact(max / 2)}</span>
            <span className="absolute bottom-0 right-0 translate-y-1/2">0</span>
          </div>

          <div className="min-w-0 flex-1">
            <div
              className="relative"
              style={{ height }}
              role="group"
              aria-label="Prompts and sign-ups per day, last 14 days"
              onMouseLeave={() => setActive(null)}
            >
              {/* gridlines */}
              <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                <div className="absolute inset-x-0 top-0 border-t border-dashed border-border" />
                <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-border" />
                <div className="absolute inset-x-0 bottom-0 border-t border-border" />
              </div>

              <div className="relative flex h-full items-end">
                {daily.map((d, i) => {
                  const label = `${fmtDay(d.date, { weekday: "short", month: "short", day: "numeric" })}: ${d.prompts} prompts, ${d.signups} sign-ups`;
                  const isActive = active === i;
                  return (
                    <div
                      key={d.date}
                      tabIndex={0}
                      role="img"
                      aria-label={label}
                      onMouseEnter={() => setActive(i)}
                      onFocus={() => setActive(i)}
                      onBlur={() => setActive(null)}
                      className={`relative flex h-full flex-1 items-end justify-center gap-[2px] rounded-sm px-[2px] outline-none focus-visible:outline-2 focus-visible:outline-offset-0 ${
                        isActive ? "bg-surface-sunken" : ""
                      }`}
                    >
                      <div className="w-full max-w-[14px] rounded-t-[2px] bg-primary" style={{ height: `${pct(d.prompts)}%` }} />
                      <div
                        className="w-full max-w-[14px] rounded-t-[2px] bg-muted-foreground/40"
                        style={{ height: `${pct(d.signups)}%` }}
                      />

                      {isActive && (
                        <div
                          aria-hidden="true"
                          className={`pointer-events-none absolute bottom-full z-10 mb-2 w-max rounded-md border border-border bg-popover px-2.5 py-2 text-xs shadow-md ${
                            i < 3 ? "left-0" : i > daily.length - 4 ? "right-0" : "left-1/2 -translate-x-1/2"
                          }`}
                        >
                          <p className="font-medium text-popover-foreground">
                            {fmtDay(d.date, { weekday: "short", month: "short", day: "numeric" })}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                            <span className="h-2 w-2 rounded-sm bg-primary" />
                            Prompts
                            <span className="ml-auto pl-3 font-medium tabular-nums text-foreground">{formatNumber(d.prompts)}</span>
                          </p>
                          <p className="flex items-center gap-1.5 text-muted-foreground">
                            <span className="h-2 w-2 rounded-sm bg-muted-foreground/40" />
                            Sign-ups
                            <span className="ml-auto pl-3 font-medium tabular-nums text-foreground">{formatNumber(d.signups)}</span>
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* X axis */}
            <div className="mt-1.5 flex text-2xs text-muted-foreground tabular-nums" aria-hidden="true">
              {daily.map((d, i) => (
                <span key={d.date} className={`flex-1 text-center ${i % 2 === 1 ? "hidden sm:block" : ""}`}>
                  {i === 0 || d.date.endsWith("-01") ? fmtDay(d.date, { month: "short", day: "numeric" }) : fmtDay(d.date, { day: "numeric" })}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

/* ---------- Horizontal bars ---------- */

const BarList = ({ id, title, description, icon, items, emptyText }) => {
  const max = Math.max(1, ...items.map((i) => i.count));
  const total = items.reduce((s, i) => s + i.count, 0);
  return (
    <section className="panel p-4 sm:p-5" aria-labelledby={id}>
      <SectionHeading id={id} title={title} description={description} />
      {items.length === 0 ? (
        <EmptyState icon={icon} title={emptyText} className="py-8" />
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((item) => (
            <li key={item.key}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate text-foreground">{item.label}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {formatNumber(item.count)}
                  <span className="ml-1.5 text-xs">{Math.round((item.count / total) * 100)}%</span>
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-sunken" aria-hidden="true">
                <div className="h-full rounded-full bg-primary" style={{ width: `${(item.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

/* ---------- Provider health ---------- */

const ProviderHealth = ({ ai, onNavigate }) => {
  const order = ai?.providerOrder || Object.keys(ai?.providers || {});
  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="health-heading">
      <SectionHeading
        id="health-heading"
        title="Provider health"
        description="In the order generation tries them"
        actions={
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate("providers")}>
            Manage providers
          </button>
        }
      />
      <ol className="mt-3 divide-y divide-border">
        {order.map((p, i) => {
          const info = ai.providers[p];
          if (!info) return null;
          const h = info.health || {};
          let badge = <span className="badge badge-success">Active</span>;
          if (!info.enabled) badge = <span className="badge">Disabled</span>;
          else if (!info.keySet) badge = <span className="badge badge-warning">No key</span>;
          else if (!info.active) badge = <span className="badge">Inactive</span>;
          const recentError = h.lastErrorAt && (!h.lastSuccessAt || new Date(h.lastErrorAt) > new Date(h.lastSuccessAt));
          return (
            <li key={p} className="flex gap-3 py-3">
              <span className="mt-0.5 w-4 shrink-0 text-sm tabular-nums text-muted-foreground">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{info.label}</span>
                  {badge}
                </div>
                <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">{info.model}</p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {formatNumber(h.calls || 0)} calls, {formatNumber(h.failures || 0)} failed since restart
                </p>
                {h.lastError && (
                  <p className={`mt-1 text-xs ${recentError ? "text-destructive" : "text-muted-foreground"}`}>
                    <span title={formatDateTime(h.lastErrorAt)}>Last error {formatRelative(h.lastErrorAt)}:</span>{" "}
                    <span className="break-words">{h.lastError}</span>
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {ai?.active?.length === 0 && (
        <p className="mt-2 rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">
          No provider is active. Generation falls back to offline templates.
        </p>
      )}
    </section>
  );
};

/* ---------- Tab ---------- */

const OverviewSkeleton = () => (
  <LoadingRegion label="Loading overview">
    <div className="space-y-6" aria-hidden="true">
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border sm:grid-cols-3 lg:grid-cols-9">
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="bg-surface px-4 py-3.5">
            <div className="skeleton h-3 w-20" />
            <div className="skeleton mt-2 h-6 w-14" />
          </div>
        ))}
      </div>
      <div className="panel p-5">
        <div className="skeleton h-4 w-32" />
        <div className="skeleton mt-6 h-40 w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="panel space-y-3 p-5">
            <div className="skeleton h-4 w-28" />
            <div className="skeleton h-3 w-full" />
            <div className="skeleton h-3 w-4/5" />
            <div className="skeleton h-3 w-3/5" />
          </div>
        ))}
      </div>
    </div>
  </LoadingRegion>
);

const OverviewTab = ({ data, loading, error, onRetry, onNavigate }) => {
  if (!data && loading) return <OverviewSkeleton />;
  if (!data && error) return <div className="panel"><ErrorState message={error} onRetry={onRetry} /></div>;
  if (!data) return null;

  const providerLabel = (p) => data.ai?.providers?.[p]?.label || (p === "unknown" ? "Unknown" : p);

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-destructive-soft px-3 py-2 text-sm text-destructive">
          Couldn't refresh the overview. {error}
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
            Try again
          </button>
        </div>
      )}
      <KeyFigures data={data} onNavigate={onNavigate} />
      <DailyChart daily={data.daily || []} />
      <div className="grid gap-6 lg:grid-cols-3">
        <BarList
          id="categories-heading"
          title="Top categories"
          description="Last 30 days"
          icon={Tags}
          emptyText="No prompts in the last 30 days"
          items={(data.topCategories || []).map((c) => ({ key: c.category, label: c.category, count: c.count }))}
        />
        <BarList
          id="usage-heading"
          title="Provider usage"
          description="Prompts served per provider, last 30 days"
          icon={Cpu}
          emptyText="No prompts in the last 30 days"
          items={(data.providerUsage || []).map((p) => ({ key: String(p.provider), label: providerLabel(p.provider), count: p.count }))}
        />
        {data.ai && <ProviderHealth ai={data.ai} onNavigate={onNavigate} />}
      </div>
    </div>
  );
};

export default OverviewTab;
