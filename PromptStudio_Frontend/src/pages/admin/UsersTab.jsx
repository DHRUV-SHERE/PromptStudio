import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Pencil, Search, Users, X } from "lucide-react";
import { adminAPI } from "../../services/api";
import { useAuth } from "../../context/authContext";
import { useToast } from "../../context/toastContext";
import {
  EmptyState,
  ErrorState,
  LoadingRegion,
  Pagination,
  SkeletonRows,
  formatDate,
  formatDateTime,
  formatNumber,
  formatRelative,
  getErrorMessage,
  td,
  th,
  todayUTC,
} from "./shared";

const LIMIT = 20;

const LimitCell = ({ user, busy, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(String(user.promptLimit ?? ""));
  const [err, setErr] = useState(null);
  const inputRef = useRef(null);
  const today = user.dailyUsage?.date === todayUTC() ? user.dailyUsage?.count || 0 : 0;

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const submit = async (e) => {
    e.preventDefault();
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0 || n > 10000) {
      setErr("Enter a whole number from 0 to 10000");
      return;
    }
    const ok = await onSave(n);
    if (ok) setEditing(false);
  };

  if (!editing) {
    return (
      <div className="flex items-center gap-1.5">
        <span className="tabular-nums">
          <span className="text-foreground">{formatNumber(today)}</span>
          <span className="text-muted-foreground"> / {formatNumber(user.promptLimit)}</span>
        </span>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label={`Edit daily limit for ${user.name}`}
          onClick={() => {
            setValue(String(user.promptLimit ?? ""));
            setErr(null);
            setEditing(true);
          }}
          disabled={busy}
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const errId = `limit-err-${user._id}`;
  return (
    <form onSubmit={submit} className="flex flex-col gap-1">
      <div className="flex items-center gap-1">
        <label htmlFor={`limit-${user._id}`} className="sr-only">
          Daily limit for {user.name}
        </label>
        <input
          ref={inputRef}
          id={`limit-${user._id}`}
          type="number"
          min={0}
          max={10000}
          step={1}
          inputMode="numeric"
          className="field h-8 w-20 px-2 py-1 tabular-nums"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setErr(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
          }}
          aria-invalid={!!err}
          aria-describedby={err ? errId : undefined}
          disabled={busy}
        />
        <button type="submit" className="btn btn-primary btn-icon btn-sm" aria-label="Save daily limit" disabled={busy}>
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm"
          aria-label="Cancel editing daily limit"
          onClick={() => setEditing(false)}
          disabled={busy}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
      {err && (
        <p id={errId} className="text-xs text-destructive">
          {err}
        </p>
      )}
    </form>
  );
};

const RowActions = ({ user, isSelf, busy, onUpdate }) => {
  const [confirm, setConfirm] = useState(null); // 'promote' | 'demote' | 'suspend'
  const isAdmin = user.role === "admin";
  const suspended = user.isActive === false;

  const CONFIRM = {
    promote: { text: `Give ${user.name} full admin access?`, action: "Make admin", changes: { role: "admin" }, danger: false },
    demote: { text: `Remove admin access from ${user.name}?`, action: "Remove admin", changes: { role: "user" }, danger: true },
    suspend: { text: `Suspend ${user.name}? They are signed out everywhere.`, action: "Suspend", changes: { isActive: false }, danger: true },
  };

  if (confirm) {
    const c = CONFIRM[confirm];
    return (
      <div className="flex min-w-[220px] flex-col gap-2" role="group" aria-label="Confirm action">
        <p className="text-xs text-foreground">{c.text}</p>
        <div className="flex gap-1.5">
          <button
            type="button"
            className={`btn btn-sm ${c.danger ? "btn-danger" : "btn-primary"}`}
            disabled={busy}
            onClick={async () => {
              const ok = await onUpdate(c.changes);
              if (ok) setConfirm(null);
            }}
          >
            {busy ? "Saving" : c.action}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirm(null)} disabled={busy}>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {isAdmin ? (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setConfirm("demote")}
          disabled={busy || isSelf}
          title={isSelf ? "You can't remove your own admin role" : undefined}
        >
          Remove admin
        </button>
      ) : (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirm("promote")} disabled={busy}>
          Make admin
        </button>
      )}
      {suspended ? (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onUpdate({ isActive: true })} disabled={busy}>
          Reactivate
        </button>
      ) : (
        <button
          type="button"
          className="btn btn-ghost btn-sm text-destructive hover:bg-destructive-soft hover:text-destructive"
          onClick={() => setConfirm("suspend")}
          disabled={busy || isSelf}
          title={isSelf ? "You can't suspend your own account" : undefined}
        >
          Suspend
        </button>
      )}
    </div>
  );
};

const UsersTab = () => {
  const { user: me } = useAuth();
  const { showToast } = useToast();
  const myId = String(me?.id || me?._id || "");

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ status: "loading", users: [], pagination: null, error: null });
  const [busyId, setBusyId] = useState(null);
  const reqId = useRef(0);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setState((s) => ({ ...s, status: s.users.length ? "refreshing" : "loading", error: null }));
    try {
      const res = await adminAPI.getUsers({
        page,
        limit: LIMIT,
        ...(search ? { search } : {}),
        ...(role ? { role } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
      });
      if (id !== reqId.current) return;
      setState({ status: "ready", users: res.data.users || [], pagination: res.data.pagination, error: null });
    } catch (e) {
      if (id !== reqId.current) return;
      setState({ status: "error", users: [], pagination: null, error: getErrorMessage(e, "Failed to load users") });
    }
  }, [page, search, role, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const update = async (target, changes) => {
    setBusyId(target._id);
    try {
      const res = await adminAPI.updateUser(target._id, changes);
      const updated = res.data?.user;
      setState((s) => ({
        ...s,
        users: s.users.map((u) => (u._id === target._id ? { ...u, ...(updated || changes) } : u)),
      }));
      showToast(res.message || "User updated", "success");
      return true;
    } catch (e) {
      showToast(getErrorMessage(e, "Failed to update user"), "error");
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const filtersActive = search || role || statusFilter;
  const { status, users, pagination, error } = state;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 sm:max-w-sm">
          <label htmlFor="user-search" className="field-label">
            Search
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              id="user-search"
              type="search"
              className="field pl-9"
              placeholder="Name or email"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              autoComplete="off"
            />
          </div>
        </div>
        <div className="flex gap-3">
          <div>
            <label htmlFor="user-role" className="field-label">
              Role
            </label>
            <select
              id="user-role"
              className="field w-36"
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All roles</option>
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <label htmlFor="user-status" className="field-label">
              Status
            </label>
            <select
              id="user-status"
              className="field w-36"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>
      </div>

      <div className="panel overflow-hidden">
        {status === "loading" && (
          <LoadingRegion label="Loading users">
            <SkeletonRows rows={8} cols={6} />
          </LoadingRegion>
        )}
        {status === "error" && <ErrorState message={error} onRetry={load} />}
        {(status === "ready" || status === "refreshing") && users.length === 0 && (
          <EmptyState
            icon={Users}
            title={filtersActive ? "No users match these filters" : "No users yet"}
            description={filtersActive ? "Try a different search or clear the filters." : undefined}
          >
            {filtersActive && (
              <button
                type="button"
                className="btn btn-secondary btn-sm mt-1"
                onClick={() => {
                  setSearchInput("");
                  setSearch("");
                  setRole("");
                  setStatusFilter("");
                  setPage(1);
                }}
              >
                Clear filters
              </button>
            )}
          </EmptyState>
        )}
        {(status === "ready" || status === "refreshing") && users.length > 0 && (
          <div aria-busy={status === "refreshing"} className={status === "refreshing" ? "opacity-70 transition-opacity" : ""}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-sm">
                <caption className="sr-only">Users, newest first</caption>
                <thead className="border-b border-border bg-surface-sunken">
                  <tr>
                    <th scope="col" className={th}>User</th>
                    <th scope="col" className={th}>Role</th>
                    <th scope="col" className={th}>Status</th>
                    <th scope="col" className={th}>Today / daily limit</th>
                    <th scope="col" className={`${th} text-right`}>Prompts</th>
                    <th scope="col" className={th}>Last sign-in</th>
                    <th scope="col" className={th}>Joined</th>
                    <th scope="col" className={`${th} text-right`}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {users.map((u) => {
                    const isSelf = String(u._id) === myId;
                    const busy = busyId === u._id;
                    return (
                      <tr key={u._id} className="hover:bg-surface-sunken/60">
                        <td className={`${td} max-w-[240px]`}>
                          <p className="truncate font-medium text-foreground">
                            {u.name}
                            {isSelf && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span>}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                        </td>
                        <td className={td}>
                          <span className={`badge ${u.role === "admin" ? "badge-primary" : ""}`}>
                            {u.role === "admin" ? "Admin" : "User"}
                          </span>
                        </td>
                        <td className={td}>
                          {u.isActive === false ? (
                            <span className="badge badge-danger">Suspended</span>
                          ) : (
                            <span className="badge badge-success">Active</span>
                          )}
                        </td>
                        <td className={td}>
                          <LimitCell user={u} busy={busy} onSave={(n) => update(u, { promptLimit: n })} />
                        </td>
                        <td className={`${td} text-right tabular-nums`}>{formatNumber(u.promptCount || 0)}</td>
                        <td className={`${td} whitespace-nowrap text-muted-foreground`}>
                          {u.lastLoginAt ? (
                            <time dateTime={u.lastLoginAt} title={formatDateTime(u.lastLoginAt)}>
                              {formatRelative(u.lastLoginAt)}
                            </time>
                          ) : (
                            "Never"
                          )}
                        </td>
                        <td className={`${td} whitespace-nowrap text-muted-foreground`}>
                          <time dateTime={u.createdAt} title={formatDateTime(u.createdAt)}>
                            {formatDate(u.createdAt)}
                          </time>
                        </td>
                        <td className={`${td} text-right`}>
                          <RowActions user={u} isSelf={isSelf} busy={busy} onUpdate={(c) => update(u, c)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {pagination && (
              <Pagination
                page={pagination.page}
                pages={pagination.pages}
                total={pagination.total}
                onChange={setPage}
                disabled={status === "refreshing"}
                noun="users"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default UsersTab;
