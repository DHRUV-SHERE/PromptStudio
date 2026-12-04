import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Inbox, Mail, Send } from "lucide-react";
import { adminAPI } from "../../services/api";
import { useToast } from "../../context/toastContext";
import {
  EmptyState,
  ErrorState,
  LoadingRegion,
  Pagination,
  SkeletonRows,
  formatDateTime,
  formatRelative,
  getErrorMessage,
} from "./shared";

const LIMIT = 20;

const FILTERS = [
  { id: "", label: "All" },
  { id: "pending", label: "Pending" },
  { id: "read", label: "Read" },
  { id: "replied", label: "Replied" },
  { id: "closed", label: "Closed" },
];

const STATUS = {
  pending: { label: "Pending", cls: "badge-warning" },
  read: { label: "Read", cls: "badge-primary" },
  replied: { label: "Replied", cls: "badge-success" },
  closed: { label: "Closed", cls: "" },
};

const ACTIONS = [
  { status: "read", label: "Mark read" },
  { status: "replied", label: "Mark replied" },
  { status: "closed", label: "Close" },
  { status: "pending", label: "Mark pending" },
];

const MessageRow = ({ item, expanded, onToggle, busy, onStatus, onReply }) => {
  const [reply, setReply] = useState("");
  const [composing, setComposing] = useState(false);
  const s = STATUS[item.status] || STATUS.pending;
  const bodyId = `msg-${item._id}`;
  const mailto = `mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent(`Re: ${item.subject}`)}`;
  return (
    <li>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={bodyId}
        onClick={onToggle}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-surface-sunken/60 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto_auto] sm:items-center"
      >
        <div className="min-w-0">
          <p className={`truncate text-sm ${item.status === "pending" ? "font-semibold" : "font-medium"} text-foreground`}>
            {item.name}
          </p>
          <p className="truncate text-xs text-muted-foreground">{item.email}</p>
        </div>
        <p className="col-start-1 row-start-2 min-w-0 truncate text-sm text-foreground sm:col-start-auto sm:row-start-auto">
          {item.subject}
        </p>
        <span className={`badge ${s.cls} row-start-1 justify-self-end sm:row-start-auto`}>{s.label}</span>
        <span className="col-start-2 row-start-2 flex items-center justify-end gap-2 whitespace-nowrap text-xs text-muted-foreground sm:col-start-auto sm:row-start-auto">
          <time dateTime={item.createdAt} title={formatDateTime(item.createdAt)}>
            {formatRelative(item.createdAt)}
          </time>
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-150 ${expanded ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </span>
      </button>
      {expanded && (
        <div id={bodyId} className="border-t border-border bg-surface-sunken px-4 py-4">
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{item.message}</p>
          <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            <div className="flex gap-1">
              <dt>Received</dt>
              <dd className="text-foreground">{formatDateTime(item.createdAt)}</dd>
            </div>
            {item.ipAddress && (
              <div className="flex gap-1">
                <dt>IP</dt>
                <dd className="font-mono text-foreground">{item.ipAddress}</dd>
              </div>
            )}
            {item.repliedAt && (
              <div className="flex gap-1">
                <dt>Replied</dt>
                <dd className="text-foreground">{formatDateTime(item.repliedAt)}</dd>
              </div>
            )}
          </dl>
          {item.replyMessage && (
            <div className="mt-4 rounded-md border border-border bg-surface px-3 py-2.5">
              <p className="text-xs text-muted-foreground">Your last reply</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{item.replyMessage}</p>
            </div>
          )}

          {composing ? (
            <form
              className="mt-4 space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!reply.trim()) return;
                const ok = await onReply(reply.trim());
                if (ok) {
                  setReply("");
                  setComposing(false);
                }
              }}
            >
              <label htmlFor={`${bodyId}-reply`} className="field-label">
                Reply to {item.name}
              </label>
              <textarea
                id={`${bodyId}-reply`}
                className="field min-h-[8rem]"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                maxLength={10000}
                placeholder={`Hi ${item.name.split(" ")[0]},`}
                disabled={busy}
                autoFocus
              />
              <div className="flex flex-wrap items-center gap-2">
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !reply.trim()}>
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  {busy ? "Sending" : "Send reply"}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setComposing(false)} disabled={busy}>
                  Cancel
                </button>
                <span className="text-xs text-muted-foreground">Sent from your Brevo sender to {item.email}. The message is marked replied.</span>
              </div>
            </form>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setComposing(true)} disabled={busy}>
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Write a reply
              </button>
              {ACTIONS.filter((a) => a.status !== item.status).map((a) => (
                <button
                  key={a.status}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onStatus(a.status)}
                  disabled={busy}
                >
                  {a.label}
                </button>
              ))}
              <a href={mailto} className="btn btn-ghost btn-sm">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                Open in mail app
              </a>
            </div>
          )}
        </div>
      )}
    </li>
  );
};

const MessagesTab = ({ onChanged }) => {
  const { showToast } = useToast();
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ status: "loading", items: [], total: 0, pages: 0, error: null });
  const [expanded, setExpanded] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setState((s) => ({ ...s, status: s.items.length ? "refreshing" : "loading", error: null }));
    try {
      const res = await adminAPI.getContacts({ page, limit: LIMIT, ...(filter ? { status: filter } : {}) });
      if (id !== reqId.current) return;
      setState({
        status: "ready",
        items: res.data || [],
        total: res.total || 0,
        pages: res.totalPages || 0,
        error: null,
      });
    } catch (e) {
      if (id !== reqId.current) return;
      setState({ status: "error", items: [], total: 0, pages: 0, error: getErrorMessage(e, "Failed to load messages") });
    }
  }, [page, filter]);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (item, status, extra = {}) => {
    setBusyId(item._id);
    try {
      const res = await adminAPI.updateContact(item._id, { status, ...extra });
      setState((s) => ({
        ...s,
        items: s.items.map((i) => (i._id === item._id ? { ...i, ...(res.data || {}), status: res.data?.status || status } : i)),
      }));
      showToast(res.message || "Message updated", "success");
      onChanged?.();
      return true;
    } catch (e) {
      showToast(getErrorMessage(e, "Failed to update message"), "error");
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const { status, items, total, pages, error } = state;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <button
            key={f.id || "all"}
            type="button"
            className="chip"
            aria-pressed={filter === f.id}
            onClick={() => {
              setFilter(f.id);
              setPage(1);
              setExpanded(null);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="panel overflow-hidden">
        {status === "loading" && (
          <LoadingRegion label="Loading messages">
            <SkeletonRows rows={6} cols={4} />
          </LoadingRegion>
        )}
        {status === "error" && <ErrorState message={error} onRetry={load} />}
        {(status === "ready" || status === "refreshing") && items.length === 0 && (
          <EmptyState
            icon={Inbox}
            title={filter ? `No ${STATUS[filter]?.label.toLowerCase()} messages` : "No messages yet"}
            description={filter ? "Try another status." : "Messages sent through the contact form appear here."}
          />
        )}
        {(status === "ready" || status === "refreshing") && items.length > 0 && (
          <div aria-busy={status === "refreshing"} className={status === "refreshing" ? "opacity-70 transition-opacity" : ""}>
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <MessageRow
                  key={item._id}
                  item={item}
                  expanded={expanded === item._id}
                  onToggle={() => setExpanded((cur) => (cur === item._id ? null : item._id))}
                  busy={busyId === item._id}
                  onStatus={(s) => setStatus(item, s)}
                  onReply={(text) => setStatus(item, "replied", { replyMessage: text })}
                />
              ))}
            </ul>
            <Pagination
              page={page}
              pages={pages}
              total={total}
              onChange={(p) => {
                setPage(p);
                setExpanded(null);
              }}
              disabled={status === "refreshing"}
              noun="messages"
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default MessagesTab;
