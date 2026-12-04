import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity as ActivityIcon,
  HeartPulse,
  LogIn,
  Mail,
  PlugZap,
  RotateCw,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCog,
  UserPlus,
  Wand2,
} from "lucide-react";
import { adminAPI } from "../../services/api";
import {
  EmptyState,
  ErrorState,
  LoadingRegion,
  SkeletonRows,
  Switch,
  formatDateTime,
  formatMs,
  formatNumber,
  formatRelative,
  getErrorMessage,
  td,
  th,
} from "./shared";

const FILTERS = [
  { id: "", label: "All" },
  { id: "user.login", label: "Sign-ins" },
  { id: "user.register", label: "Sign-ups" },
  { id: "user.login_failed", label: "Failed sign-ins" },
  { id: "prompt.*", label: "Prompts" },
  { id: "admin.*", label: "Admin" },
  { id: "contact.submit", label: "Messages" },
];

const EVENT_META = {
  "user.register": { icon: UserPlus, label: "Sign-up" },
  "user.login": { icon: LogIn, label: "Sign-in" },
  "user.login_failed": { icon: ShieldAlert, label: "Failed sign-in", tone: "text-destructive" },
  "prompt.generate": { icon: Sparkles, label: "Prompt generated" },
  "prompt.refine": { icon: Wand2, label: "Prompt refined" },
  "prompt.delete": { icon: Trash2, label: "Prompt deleted" },
  "contact.submit": { icon: Mail, label: "Contact message" },
  "admin.settings_update": { icon: Settings, label: "Settings updated" },
  "admin.user_update": { icon: UserCog, label: "User updated" },
  "admin.provider_test": { icon: PlugZap, label: "Provider tested" },
  "system.keepalive": { icon: HeartPulse, label: "Keepalive" },
};

const LIMIT = 30;
const REFRESH_MS = 15000;

const Detail = ({ label, children, mono }) => (
  <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
    <span className="text-muted-foreground">{label}</span>
    <span className={`text-foreground ${mono ? "font-mono" : "tabular-nums"}`}>{children}</span>
  </span>
);

const describeChanges = (changes = {}) =>
  Object.entries(changes)
    .map(([k, v]) => {
      if (k === "isActive") return v ? "reactivated" : "suspended";
      if (k === "role") return `role ${v}`;
      if (k === "promptLimit") return `limit ${v}`;
      return `${k} ${String(v)}`;
    })
    .join(", ");

const Details = ({ item }) => {
  const m = item.meta || {};
  const parts = [];
  if (m.provider) parts.push(<Detail key="p" label="Provider">{m.provider}</Detail>);
  if (m.model) parts.push(<Detail key="m" label="Model" mono>{m.model}</Detail>);
  if (m.tokens) parts.push(<Detail key="t" label="Tokens">{formatNumber(m.tokens)}</Detail>);
  if (m.latencyMs) parts.push(<Detail key="l" label="Latency">{formatMs(m.latencyMs)}</Detail>);
  if (m.targetModel) parts.push(<Detail key="tm" label="Target">{m.targetModel}</Detail>);
  if (typeof m.success === "boolean") parts.push(<Detail key="s" label="Result">{m.success ? "ok" : "failed"}</Detail>);
  if (m.changes && Object.keys(m.changes).length) parts.push(<Detail key="c" label="Changes">{describeChanges(m.changes)}</Detail>);
  if (Array.isArray(m.changed) && m.changed.length) parts.push(<Detail key="ch" label="Changed" mono>{m.changed.join(", ")}</Detail>);
  if (m.subject) parts.push(<Detail key="sub" label="Subject">{m.subject}</Detail>);
  if (m.email && !item.user) parts.push(<Detail key="e" label="Email">{m.email}</Detail>);
  if (!parts.length) return <span className="text-muted-foreground">None</span>;
  return <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">{parts}</div>;
};

const ActivityTab = () => {
  const [filter, setFilter] = useState("");
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const filterRef = useRef(filter);
  filterRef.current = filter;

  const params = (p) => ({ page: p, limit: LIMIT, ...(filter ? { type: filter } : {}) });

  const loadFirst = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      const res = await adminAPI.getActivity({ page: 1, limit: LIMIT, ...(filter ? { type: filter } : {}) });
      if (filterRef.current !== filter) return;
      setItems(res.data.items || []);
      setTotal(res.data.pagination?.total || 0);
      setPage(1);
      setStatus("ready");
      setLastUpdated(new Date());
    } catch (e) {
      if (filterRef.current !== filter) return;
      setError(getErrorMessage(e, "Failed to load activity"));
      setStatus("error");
    }
  }, [filter]);

  useEffect(() => {
    loadFirst();
  }, [loadFirst]);

  // Refresh merges new entries on top, keeping any extra pages already loaded
  const refresh = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await adminAPI.getActivity({ page: 1, limit: LIMIT, ...(filter ? { type: filter } : {}) });
        if (filterRef.current !== filter) return;
        setItems((prev) => {
          const seen = new Set(prev.map((i) => i._id));
          const fresh = (res.data.items || []).filter((i) => !seen.has(i._id));
          return [...fresh, ...prev];
        });
        setTotal(res.data.pagination?.total || 0);
        setStatus("ready");
        setError(null);
        setLastUpdated(new Date());
      } catch (e) {
        if (!silent) setError(getErrorMessage(e, "Failed to refresh activity"));
      } finally {
        if (!silent) setRefreshing(false);
      }
    },
    [filter]
  );

  useEffect(() => {
    if (!autoRefresh || status !== "ready") return undefined;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") refresh(true);
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [autoRefresh, refresh, status]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const next = page + 1;
      const res = await adminAPI.getActivity(params(next));
      setItems((prev) => {
        const seen = new Set(prev.map((i) => i._id));
        return [...prev, ...(res.data.items || []).filter((i) => !seen.has(i._id))];
      });
      setTotal(res.data.pagination?.total || 0);
      setPage(next);
    } catch (e) {
      setError(getErrorMessage(e, "Failed to load more activity"));
    } finally {
      setLoadingMore(false);
    }
  };

  const hasMore = items.length < total;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by event type">
          {FILTERS.map((f) => (
            <button
              key={f.id || "all"}
              type="button"
              className="chip"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-muted-foreground" htmlFor="activity-auto">
            <Switch id="activity-auto" checked={autoRefresh} onChange={setAutoRefresh} />
            Auto-refresh every 15s
          </label>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => refresh(false)}
            disabled={refreshing || status === "loading"}
          >
            <RotateCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      <div className="panel overflow-hidden">
        {status === "loading" && (
          <LoadingRegion label="Loading activity">
            <SkeletonRows rows={8} cols={5} />
          </LoadingRegion>
        )}
        {status === "error" && <ErrorState message={error} onRetry={loadFirst} />}
        {status === "ready" && items.length === 0 && (
          <EmptyState
            icon={ActivityIcon}
            title="No activity yet"
            description={filter ? "Nothing matches this filter. Try another event type." : "Events appear here as people use the app."}
          />
        )}
        {status === "ready" && items.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <caption className="sr-only">Activity log, newest first</caption>
                <thead className="border-b border-border bg-surface-sunken">
                  <tr>
                    <th scope="col" className={`${th} w-28`}>Time</th>
                    <th scope="col" className={th}>Event</th>
                    <th scope="col" className={th}>User</th>
                    <th scope="col" className={th}>Details</th>
                    <th scope="col" className={th}>IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((item) => {
                    const meta = EVENT_META[item.type] || { icon: ActivityIcon, label: item.type };
                    const Icon = meta.icon;
                    return (
                      <tr key={item._id} className="hover:bg-surface-sunken/60">
                        <td className={`${td} whitespace-nowrap text-muted-foreground`}>
                          <time dateTime={item.createdAt} title={formatDateTime(item.createdAt)}>
                            {formatRelative(item.createdAt)}
                          </time>
                        </td>
                        <td className={td}>
                          <div className="flex items-start gap-2">
                            <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${meta.tone || "text-muted-foreground"}`} aria-hidden="true" />
                            <div className="min-w-0">
                              <p className="text-foreground">{item.message || meta.label}</p>
                              <p className="text-xs text-muted-foreground">{meta.label}</p>
                            </div>
                          </div>
                        </td>
                        <td className={td}>
                          {item.user ? (
                            <div className="min-w-0">
                              <p className="truncate text-foreground">{item.user.name}</p>
                              <p className="truncate text-xs text-muted-foreground">{item.user.email}</p>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Anonymous</span>
                          )}
                        </td>
                        <td className={td}>
                          <Details item={item} />
                        </td>
                        <td className={`${td} whitespace-nowrap font-mono text-xs text-muted-foreground`}>
                          {item.ip || "None"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
              <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
                Showing {formatNumber(items.length)} of {formatNumber(total)}
                {lastUpdated && (
                  <span className="ml-2" title={formatDateTime(lastUpdated)}>
                    Updated {lastUpdated.toLocaleTimeString()}
                  </span>
                )}
              </p>
              {hasMore && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? "Loading" : "Load more"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
      {status === "ready" && error && (
        <p role="alert" className="text-sm text-destructive">{error}</p>
      )}
    </div>
  );
};

export default ActivityTab;
