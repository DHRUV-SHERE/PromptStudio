import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Activity, Cpu, Database, Inbox, LayoutGrid, Server, Timer, Users } from "lucide-react";
import { adminAPI } from "../services/api";
import { formatDuration, getErrorMessage } from "./admin/shared";
import OverviewTab from "./admin/OverviewTab";
import ActivityTab from "./admin/ActivityTab";
import UsersTab from "./admin/UsersTab";
import ProvidersTab from "./admin/ProvidersTab";
import MessagesTab from "./admin/MessagesTab";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "activity", label: "Activity", icon: Activity },
  { id: "users", label: "Users", icon: Users },
  { id: "providers", label: "Integrations", icon: Cpu },
  { id: "messages", label: "Messages", icon: Inbox },
];

const SystemStatus = ({ system, loading }) => {
  if (loading && !system) {
    return (
      <div className="flex items-center gap-3" aria-hidden="true">
        <div className="skeleton h-4 w-28" />
        <div className="skeleton h-4 w-20" />
        <div className="skeleton h-4 w-20" />
      </div>
    );
  }
  if (!system) return null;
  const connected = system.db === "connected";
  return (
    <dl className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground" aria-label="System status">
      <div className="flex items-center gap-1.5">
        <dt className="sr-only">Database</dt>
        <Database className="h-3.5 w-3.5" aria-hidden="true" />
        <dd className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-success" : "bg-destructive"}`}
          />
          <span className={connected ? "" : "text-destructive"}>
            {connected ? "Database connected" : "Database disconnected"}
          </span>
        </dd>
      </div>
      <div className="flex items-center gap-1.5">
        <dt className="sr-only">Uptime</dt>
        <Timer className="h-3.5 w-3.5" aria-hidden="true" />
        <dd className="tabular-nums">Up {formatDuration(system.uptimeSeconds)}</dd>
      </div>
      <div className="flex items-center gap-1.5">
        <dt className="sr-only">Environment</dt>
        <Server className="h-3.5 w-3.5" aria-hidden="true" />
        <dd>
          <span className="capitalize">{system.environment}</span>
          {system.node && <span className="ml-1.5 font-mono text-xs">{system.node}</span>}
        </dd>
      </div>
    </dl>
  );
};

const Admin = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get("tab");
  const activeTab = TABS.some((t) => t.id === requested) ? requested : "overview";
  const tabRefs = useRef({});

  // Overview is loaded here because the header also shows system status from it
  const [overview, setOverview] = useState({ data: null, loading: true, error: null });

  const loadOverview = useCallback(async () => {
    setOverview((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await adminAPI.getOverview();
      setOverview({ data: res.data, loading: false, error: null });
    } catch (error) {
      setOverview((s) => ({ ...s, loading: false, error: getErrorMessage(error, "Failed to load overview") }));
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    document.title = "Admin console | PromptStudio";
  }, []);

  const selectTab = useCallback(
    (id, focus = false) => {
      const next = new URLSearchParams(searchParams);
      if (id === "overview") next.delete("tab");
      else next.set("tab", id);
      setSearchParams(next, { replace: true });
      if (focus) requestAnimationFrame(() => tabRefs.current[id]?.focus());
    },
    [searchParams, setSearchParams]
  );

  const onTabKeyDown = (e) => {
    const idx = TABS.findIndex((t) => t.id === activeTab);
    let nextIdx = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    selectTab(TABS[nextIdx].id, true);
  };

  const pending = overview.data?.contacts?.pending || 0;

  return (
    <div className="container max-w-7xl py-8 sm:py-10">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl">Admin console</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor usage, manage accounts and configure the AI providers that power prompt generation.
          </p>
        </div>
        <SystemStatus system={overview.data?.system} loading={overview.loading} />
      </header>

      <div className="mt-6 border-b border-border">
        <div
          role="tablist"
          aria-label="Admin sections"
          className="-mb-px flex gap-1 overflow-x-auto scrollbar-none"
          onKeyDown={onTabKeyDown}
        >
          {TABS.map((tab) => {
            const selected = tab.id === activeTab;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                type="button"
                role="tab"
                id={`admin-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`admin-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => selectTab(tab.id)}
                className={`inline-flex h-10 shrink-0 items-center gap-2 border-b-2 px-3 text-sm transition-colors ${
                  selected
                    ? "border-primary font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {tab.label}
                {tab.id === "messages" && pending > 0 && (
                  <span className="badge badge-warning tabular-nums" aria-label={`${pending} pending`}>
                    {pending}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div
        role="tabpanel"
        id={`admin-panel-${activeTab}`}
        aria-labelledby={`admin-tab-${activeTab}`}
        tabIndex={-1}
        className="mt-6 focus:outline-none"
      >
        {activeTab === "overview" && (
          <OverviewTab
            data={overview.data}
            loading={overview.loading}
            error={overview.error}
            onRetry={loadOverview}
            onNavigate={selectTab}
          />
        )}
        {activeTab === "activity" && <ActivityTab />}
        {activeTab === "users" && <UsersTab />}
        {activeTab === "providers" && <ProvidersTab onSettingsChanged={loadOverview} />}
        {activeTab === "messages" && <MessagesTab onChanged={loadOverview} />}
      </div>
    </div>
  );
};

export default Admin;
