import { AlertCircle, ChevronLeft, ChevronRight, RotateCw } from "lucide-react";

/* ---------- Formatting ---------- */

export const getErrorMessage = (error, fallback = "Something went wrong") =>
  error?.response?.data?.message || error?.message || fallback;

const numberFmt = new Intl.NumberFormat();
const compactFmt = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

export const formatNumber = (n) => numberFmt.format(Number(n) || 0);
export const formatCompact = (n) => compactFmt.format(Number(n) || 0);

export const formatDateTime = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
};

export const formatDate = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
const UNITS = [
  ["year", 31536000],
  ["month", 2592000],
  ["week", 604800],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
];

export const formatRelative = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const diff = (d.getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 30) return "just now";
  for (const [unit, secs] of UNITS) {
    if (abs >= secs) return rtf.format(Math.round(diff / secs), unit);
  }
  return "just now";
};

export const formatDuration = (seconds = 0) => {
  const s = Math.max(0, Math.round(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
};

export const formatMs = (ms) => {
  const n = Number(ms) || 0;
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)} s`;
  return `${Math.round(n)} ms`;
};

// The backend keys "today" by UTC date (YYYY-MM-DD)
export const todayUTC = () => new Date().toISOString().slice(0, 10);

/* ---------- States ---------- */

export const ErrorState = ({ message, onRetry, className = "" }) => (
  <div
    role="alert"
    className={`flex flex-col items-center justify-center gap-3 px-6 py-10 text-center ${className}`}
  >
    <AlertCircle className="h-5 w-5 text-destructive" aria-hidden="true" />
    <div>
      <p className="text-sm font-medium text-foreground">Couldn't load this section</p>
      {message && <p className="mt-1 text-sm text-muted-foreground">{message}</p>}
    </div>
    {onRetry && (
      <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
        Try again
      </button>
    )}
  </div>
);

export const EmptyState = ({ icon: Icon, title, description, children, className = "" }) => (
  <div className={`flex flex-col items-center justify-center gap-2 px-6 py-12 text-center ${className}`}>
    {Icon && <Icon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />}
    <p className="text-sm font-medium text-foreground">{title}</p>
    {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
    {children}
  </div>
);

export const SkeletonRows = ({ rows = 6, cols = 5 }) => (
  <div className="divide-y divide-border" aria-hidden="true">
    {Array.from({ length: rows }).map((_, r) => (
      <div key={r} className="flex items-center gap-4 px-4 py-3">
        {Array.from({ length: cols }).map((__, c) => (
          <div
            key={c}
            className="skeleton h-3.5"
            style={{ width: c === 1 ? "28%" : `${10 + ((r + c) % 3) * 4}%` }}
          />
        ))}
      </div>
    ))}
  </div>
);

export const LoadingRegion = ({ label = "Loading", children }) => (
  <div role="status" aria-live="polite" aria-busy="true">
    <span className="sr-only">{label}</span>
    {children}
  </div>
);

/* ---------- Controls ---------- */

export const Switch = ({ checked, onChange, label, id, disabled, describedBy }) => (
  <button
    type="button"
    role="switch"
    id={id}
    aria-checked={checked}
    aria-label={label}
    aria-describedby={describedBy}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
      checked ? "border-primary bg-primary" : "border-input bg-surface-sunken"
    }`}
  >
    <span
      aria-hidden="true"
      className={`inline-block h-3.5 w-3.5 rounded-full shadow-xs transition-transform duration-150 ${
        checked ? "translate-x-[18px] bg-primary-foreground" : "translate-x-[2px] bg-muted-foreground/70"
      }`}
    />
  </button>
);

export const Pagination = ({ page, pages, total, onChange, disabled, noun = "results" }) => {
  if (!pages || pages <= 1) {
    return total ? (
      <p className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
        {formatNumber(total)} {noun}
      </p>
    ) : null;
  }
  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3"
    >
      <p className="text-xs text-muted-foreground tabular-nums">
        Page {page} of {pages}, {formatNumber(total)} {noun}
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onChange(page - 1)}
          disabled={disabled || page <= 1}
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Previous
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onChange(page + 1)}
          disabled={disabled || page >= pages}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
};

export const SectionHeading = ({ title, description, actions, id }) => (
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div className="min-w-0">
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

/* Shared table cell classes */
export const th = "whitespace-nowrap px-4 py-2.5 text-left text-xs font-medium text-muted-foreground";
export const td = "px-4 py-3 align-top";
