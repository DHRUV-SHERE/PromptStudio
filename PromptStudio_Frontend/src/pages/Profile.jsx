import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, Loader2, LogOut, Monitor, Moon, RefreshCw, ShieldCheck, Sun } from "lucide-react";
import { useAuth } from "../context/authContext";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/toastContext";
import { authAPI } from "../services/api";

const THEME_OPTIONS = [
  { value: "light", label: "Light", icon: <Sun className="h-3.5 w-3.5" aria-hidden="true" /> },
  { value: "dark", label: "Dark", icon: <Moon className="h-3.5 w-3.5" aria-hidden="true" /> },
  { value: "system", label: "System", icon: <Monitor className="h-3.5 w-3.5" aria-hidden="true" /> },
];

const formatNumber = (n) => (typeof n === "number" && Number.isFinite(n) ? n.toLocaleString() : "—");

const formatMemberSince = (value) => {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
};

const initialsOf = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("") || "?";

const Section = ({ id, title, description, children }) => (
  <section aria-labelledby={id} className="grid gap-4 border-t border-border py-8 md:grid-cols-[200px_1fr] md:gap-8">
    <div>
      <h2 id={id} className="text-base">
        {title}
      </h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
    </div>
    <div className="min-w-0">{children}</div>
  </section>
);

const Stat = ({ label, value, loading }) => (
  <div className="px-4 py-3">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-1 text-lg font-semibold tabular-nums text-foreground">
      {loading ? <span className="skeleton inline-block h-5 w-12 align-middle" aria-hidden="true" /> : value}
    </dd>
  </div>
);

const Profile = () => {
  const { user, logout, logoutAll } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [usage, setUsage] = useState(null);
  const [stats, setStats] = useState(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState("");

  const [confirmingAll, setConfirmingAll] = useState(false);
  const [signingOut, setSigningOut] = useState(null); // 'one' | 'all' | null

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    setStatsError("");
    const [usageRes, historyRes] = await Promise.allSettled([
      authAPI.getDailyUsage(),
      authAPI.getPromptHistory({ limit: 1 }),
    ]);
    if (usageRes.status === "fulfilled") setUsage(usageRes.value?.data || null);
    if (historyRes.status === "fulfilled") setStats(historyRes.value?.data?.stats || null);
    if (usageRes.status === "rejected" && historyRes.status === "rejected") {
      const err = usageRes.reason;
      setStatsError(
        err?.response?.data?.message || "We couldn't load your usage right now. Check your connection and try again."
      );
    }
    setLoadingStats(false);
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const dailyLimit = usage?.dailyLimit ?? stats?.dailyLimit ?? user?.promptLimit;
  const todaysUsage = usage?.todaysUsage ?? stats?.todaysPrompts ?? 0;
  const remaining = usage?.remainingToday ?? stats?.remainingToday;
  const totalPrompts = usage?.totalPrompts ?? stats?.totalPrompts ?? user?.promptCount;
  const isPremium = usage?.isPremium ?? user?.isPremium;
  const pct = dailyLimit ? Math.min(100, Math.round((todaysUsage / dailyLimit) * 100)) : 0;
  const atLimit = dailyLimit ? todaysUsage >= dailyLimit : false;

  const memberSince = formatMemberSince(user?.createdAt);

  const handleSignOut = async () => {
    setSigningOut("one");
    try {
      await logout();
      showToast("You're signed out.", "info");
      navigate("/login", { replace: true });
    } finally {
      setSigningOut(null);
    }
  };

  const handleSignOutAll = async () => {
    setSigningOut("all");
    try {
      await logoutAll();
      showToast("Signed out of all devices.", "success");
      navigate("/login", { replace: true });
    } finally {
      setSigningOut(null);
    }
  };

  return (
    <div className="container max-w-3xl py-10 sm:py-14">
      {/* Header */}
      <header className="flex flex-col gap-4 pb-8 sm:flex-row sm:items-center">
        <div
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-soft text-lg font-semibold text-primary"
          aria-hidden="true"
        >
          {initialsOf(user?.name)}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-2xl">{user?.name || "Your account"}</h1>
            {user?.role === "admin" && <span className="badge badge-primary">Admin</span>}
            <span className={`badge ${isPremium ? "badge-success" : ""}`}>{isPremium ? "Premium" : "Free plan"}</span>
          </div>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">{user?.email}</p>
          {memberSince && <p className="mt-0.5 text-xs text-muted-foreground">Member since {memberSince}</p>}
        </div>
      </header>

      {/* Usage */}
      <Section id="usage-heading" title="Usage" description="Your daily limit resets at midnight UTC.">
        {statsError ? (
          <div className="panel flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground" role="alert">
              {statsError}
            </p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadStats}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Try again
            </button>
          </div>
        ) : (
          <div className="panel">
            <div className="p-4">
              <div className="flex items-baseline justify-between gap-3">
                <span id="today-label" className="text-sm font-medium text-foreground">
                  Prompts today
                </span>
                <span className="text-sm tabular-nums text-muted-foreground">
                  {loadingStats ? (
                    <span className="skeleton inline-block h-4 w-14 align-middle" aria-hidden="true" />
                  ) : (
                    <>
                      <span className="font-medium text-foreground">{formatNumber(todaysUsage)}</span> of{" "}
                      {formatNumber(dailyLimit)}
                    </>
                  )}
                </span>
              </div>
              <div
                className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary"
                role="progressbar"
                aria-labelledby="today-label"
                aria-valuemin={0}
                aria-valuemax={dailyLimit || 0}
                aria-valuenow={loadingStats ? undefined : todaysUsage}
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${
                    atLimit ? "bg-destructive" : "bg-primary"
                  }`}
                  style={{ width: `${loadingStats ? 0 : pct}%` }}
                />
              </div>
              {!loadingStats && typeof remaining === "number" && (
                <p className={`mt-2 text-xs ${atLimit ? "text-destructive" : "text-muted-foreground"}`}>
                  {atLimit
                    ? "You've reached today's limit. You can generate again after the reset."
                    : `${formatNumber(remaining)} remaining today.`}
                </p>
              )}
            </div>
            <dl className="grid grid-cols-1 divide-y divide-border border-t border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <Stat label="Total prompts" value={formatNumber(totalPrompts)} loading={loadingStats} />
              <Stat label="Total tokens" value={formatNumber(stats?.totalTokens)} loading={loadingStats} />
              <Stat label="Favorites" value={formatNumber(stats?.favorites)} loading={loadingStats} />
            </dl>
          </div>
        )}
      </Section>

      {/* Appearance */}
      <Section id="appearance-heading" title="Appearance" description="System follows your device setting.">
        <div
          role="radiogroup"
          aria-labelledby="appearance-heading"
          className="inline-flex w-full rounded-md border border-border bg-surface-sunken p-1 sm:w-auto"
        >
          {THEME_OPTIONS.map(({ value, label, icon }) => {
            const active = theme === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTheme(value)}
                className={`inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded px-3 text-sm font-medium transition-colors sm:flex-none ${
                  active
                    ? "bg-surface text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {icon}
                {label}
              </button>
            );
          })}
        </div>
      </Section>

      {/* Sessions */}
      <Section
        id="sessions-heading"
        title="Sessions"
        description="Signing out of all devices ends every active session, including this one."
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleSignOut}
              disabled={signingOut !== null}
            >
              {signingOut === "one" ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <LogOut className="h-4 w-4" aria-hidden="true" />
              )}
              Sign out
            </button>
            {!confirmingAll && (
              <button
                type="button"
                className="btn btn-ghost text-destructive hover:bg-destructive-soft hover:text-destructive"
                onClick={() => setConfirmingAll(true)}
                disabled={signingOut !== null}
              >
                Sign out of all devices
              </button>
            )}
          </div>

          {confirmingAll && (
            <div className="panel border-destructive/30 p-4" role="group" aria-labelledby="confirm-all-text">
              <p id="confirm-all-text" className="text-sm text-foreground">
                Sign out everywhere? You'll need to sign in again on every device, including this one.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={handleSignOutAll}
                  disabled={signingOut !== null}
                  autoFocus
                >
                  {signingOut === "all" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  Sign out of all devices
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setConfirmingAll(false)}
                  disabled={signingOut !== null}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </Section>

      {/* Admin */}
      {user?.role === "admin" && (
        <Section id="admin-heading" title="Administration">
          <Link
            to="/admin"
            className="panel group flex items-center gap-3 p-4 transition-colors hover:border-input hover:bg-surface-sunken"
          >
            <ShieldCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-foreground">Admin console</span>
              <span className="block text-xs text-muted-foreground">
                Manage users, activity and platform settings.
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </Section>
      )}
    </div>
  );
};

export default Profile;
