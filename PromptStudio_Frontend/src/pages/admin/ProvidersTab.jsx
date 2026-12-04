import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, Eye, EyeOff, KeyRound, PlugZap, XCircle } from "lucide-react";
import { adminAPI } from "../../services/api";
import EmailSection from "./EmailSection";
import { useToast } from "../../context/toastContext";
import {
  ErrorState,
  LoadingRegion,
  SectionHeading,
  Switch,
  formatDateTime,
  formatMs,
  formatNumber,
  formatRelative,
  getErrorMessage,
} from "./shared";

/* ---------- Provider order ---------- */

const ProviderOrder = ({ settings, onSaved }) => {
  const { showToast } = useToast();
  const [order, setOrder] = useState(settings.providerOrder || []);
  const [saving, setSaving] = useState(false);
  const [announce, setAnnounce] = useState("");
  const dirty = order.join() !== (settings.providerOrder || []).join();

  const move = (index, delta) => {
    const next = [...order];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
    const label = settings.providers[next[target]]?.label || next[target];
    setAnnounce(`${label} moved to position ${target + 1} of ${next.length}`);
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await adminAPI.updateSettings({ providerOrder: order });
      onSaved(res.data);
      setOrder(res.data.providerOrder || order);
      showToast(res.message || "Provider order saved", "success");
    } catch (e) {
      showToast(getErrorMessage(e, "Failed to save provider order"), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="order-heading">
      <SectionHeading
        id="order-heading"
        title="Provider order"
        description="Generation tries providers from top to bottom. If one fails or has no key, the next one is used. When none work, offline templates are used."
      />
      <ol className="mt-4 divide-y divide-border rounded-md border border-border">
        {order.map((p, i) => {
          const info = settings.providers[p] || {};
          return (
            <li key={p} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-4 text-sm tabular-nums text-muted-foreground">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <span className="text-sm font-medium">{info.label || p}</span>
                <span className="ml-2 font-mono text-xs text-muted-foreground">{info.model}</span>
              </div>
              {info.active ? (
                <span className="badge badge-success">Active</span>
              ) : (
                <span className="badge">{!info.enabled ? "Disabled" : !info.keySet ? "No key" : "Inactive"}</span>
              )}
              <div className="flex gap-1">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  aria-label={`Move ${info.label || p} up`}
                  onClick={() => move(i, -1)}
                  disabled={i === 0 || saving}
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  aria-label={`Move ${info.label || p} down`}
                  onClick={() => move(i, 1)}
                  disabled={i === order.length - 1 || saving}
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        {dirty && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setOrder(settings.providerOrder || [])}
            disabled={saving}
          >
            Reset
          </button>
        )}
        <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={!dirty || saving}>
          {saving ? "Saving" : "Save order"}
        </button>
      </div>
    </section>
  );
};

/* ---------- One provider ---------- */

const KeyStatus = ({ info }) => {
  if (info.keySource === "admin") {
    return (
      <p className="text-sm text-foreground">
        Saved in console: <span className="font-mono text-xs">{info.keyPreview}</span>
      </p>
    );
  }
  if (info.keySource === "env") {
    return (
      <p className="text-sm text-foreground">
        From server environment
        {info.keyPreview && <span className="ml-1.5 font-mono text-xs text-muted-foreground">{info.keyPreview}</span>}
      </p>
    );
  }
  return <p className="text-sm text-muted-foreground">Not set</p>;
};

const ProviderSection = ({ id, info, onSaved, onTested }) => {
  const { showToast } = useToast();
  const [enabled, setEnabled] = useState(info.enabled);
  const [model, setModel] = useState(info.model || "");
  const [saving, setSaving] = useState(false);

  const [key, setKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const dirty = enabled !== info.enabled || model.trim() !== (info.model || "");
  const modelError = !model.trim() ? "Enter a model id" : model.length > 100 ? "Model id is too long" : null;
  const keyTrim = key.trim();
  const keyError = keyTrim && keyTrim.length < 10 ? "That key looks too short" : null;
  const h = info.health || {};
  const fid = (s) => `${id}-${s}`;

  const save = async () => {
    if (modelError) return;
    setSaving(true);
    try {
      const res = await adminAPI.updateSettings({ providers: { [id]: { enabled, model: model.trim() } } });
      onSaved(res.data);
      const next = res.data.providers?.[id];
      if (next) {
        setEnabled(next.enabled);
        setModel(next.model || "");
      }
      showToast(res.message || "Settings saved", "success");
    } catch (e) {
      showToast(getErrorMessage(e, "Failed to save settings"), "error");
    } finally {
      setSaving(false);
    }
  };

  const saveKey = async (e) => {
    e.preventDefault();
    if (!keyTrim || keyError) return;
    setSavingKey(true);
    try {
      const res = await adminAPI.updateSettings({ providers: { [id]: { apiKey: keyTrim } } });
      onSaved(res.data);
      setKey("");
      setShowKey(false);
      setTestResult(null);
      showToast(res.message || "Key saved", "success");
    } catch (err) {
      showToast(getErrorMessage(err, "Failed to save key"), "error");
    } finally {
      setSavingKey(false);
    }
  };

  const removeKey = async () => {
    setRemoving(true);
    try {
      const res = await adminAPI.updateSettings({ providers: { [id]: { clearKey: true } } });
      onSaved(res.data);
      setConfirmRemove(false);
      setTestResult(null);
      showToast(res.message || "Saved key removed", "success");
    } catch (err) {
      showToast(getErrorMessage(err, "Failed to remove key"), "error");
    } finally {
      setRemoving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await adminAPI.testProvider(id);
      setTestResult(res.data);
    } catch (err) {
      setTestResult({ success: false, message: getErrorMessage(err, "Provider test failed") });
    } finally {
      setTesting(false);
      onTested();
    }
  };

  let statusBadge = <span className="badge badge-success">Active</span>;
  if (!info.enabled) statusBadge = <span className="badge">Disabled</span>;
  else if (!info.keySet) statusBadge = <span className="badge badge-warning">No key</span>;
  else if (!info.active) statusBadge = <span className="badge">Inactive</span>;

  return (
    <section className="panel" aria-labelledby={fid("heading")}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <h3 id={fid("heading")} className="text-base font-semibold">
            {info.label}
          </h3>
          {statusBadge}
        </div>
        <label htmlFor={fid("enabled")} className="flex items-center gap-2 text-sm text-muted-foreground">
          Enabled
          <Switch id={fid("enabled")} checked={enabled} onChange={setEnabled} disabled={saving} />
        </label>
      </div>

      <div className="grid gap-6 p-4 sm:p-5 lg:grid-cols-2">
        {/* Model + health */}
        <div className="space-y-4">
          <div>
            <label htmlFor={fid("model")} className="field-label">
              Model
            </label>
            <input
              id={fid("model")}
              className="field font-mono"
              list={fid("models")}
              value={model}
              onChange={(e) => setModel(e.target.value)}
              spellCheck={false}
              autoComplete="off"
              maxLength={100}
              aria-invalid={!!modelError}
              aria-describedby={fid("model-hint")}
              disabled={saving}
            />
            <datalist id={fid("models")}>
              {(info.suggestedModels || []).map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
            {modelError ? (
              <p id={fid("model-hint")} className="field-error">{modelError}</p>
            ) : (
              <p id={fid("model-hint")} className="field-hint">
                Default is <span className="font-mono">{info.defaultModel}</span>. Pick a suggestion or type any model id the provider supports.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={!dirty || !!modelError || saving}>
              {saving ? "Saving" : "Save changes"}
            </button>
            {dirty && !saving && (
              <>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setEnabled(info.enabled);
                    setModel(info.model || "");
                  }}
                >
                  Discard
                </button>
                <span className="text-xs text-muted-foreground">Unsaved changes</span>
              </>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md bg-surface-sunken px-3 py-2.5 text-xs">
            <div>
              <dt className="text-muted-foreground">Calls since restart</dt>
              <dd className="tabular-nums text-foreground">{formatNumber(h.calls || 0)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Failures</dt>
              <dd className={`tabular-nums ${h.failures ? "text-destructive" : "text-foreground"}`}>{formatNumber(h.failures || 0)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last success</dt>
              <dd className="text-foreground" title={formatDateTime(h.lastSuccessAt)}>
                {h.lastSuccessAt ? formatRelative(h.lastSuccessAt) : "Never"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last error</dt>
              <dd className="text-foreground" title={formatDateTime(h.lastErrorAt)}>
                {h.lastErrorAt ? formatRelative(h.lastErrorAt) : "None"}
              </dd>
            </div>
            {h.lastError && (
              <div className="col-span-2">
                <dt className="sr-only">Last error message</dt>
                <dd className="break-words text-destructive">{h.lastError}</dd>
              </div>
            )}
          </dl>
        </div>

        {/* API key */}
        <div className="space-y-4">
          <div>
            <p className="field-label flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              API key
            </p>
            <KeyStatus info={info} />
          </div>

          <form onSubmit={saveKey} className="space-y-2">
            <label htmlFor={fid("key")} className="field-label">
              {info.keySource === "admin" ? "Replace key" : "Paste a new key"}
            </label>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <input
                  id={fid("key")}
                  type={showKey ? "text" : "password"}
                  className="field pr-10 font-mono"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  data-1p-ignore
                  data-lpignore="true"
                  placeholder={`${info.label} API key`}
                  aria-invalid={!!keyError}
                  aria-describedby={fid("key-hint")}
                  disabled={savingKey}
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm absolute right-0.5 top-1/2 -translate-y-1/2"
                  aria-label={showKey ? "Hide key" : "Show key"}
                  aria-pressed={showKey}
                  onClick={() => setShowKey((v) => !v)}
                >
                  {showKey ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
              </div>
              <button type="submit" className="btn btn-secondary" disabled={!keyTrim || !!keyError || savingKey}>
                {savingKey ? "Saving" : "Save key"}
              </button>
            </div>
            {keyError ? (
              <p id={fid("key-hint")} className="field-error">{keyError}</p>
            ) : (
              <p id={fid("key-hint")} className="field-hint">
                Keys are encrypted on the server and can't be viewed again after saving. A saved key takes priority over the server environment.
              </p>
            )}
          </form>

          {info.keySource === "admin" && (
            <div>
              {confirmRemove ? (
                <div role="group" aria-label="Confirm key removal" className="rounded-md border border-destructive/40 bg-destructive-soft px-3 py-2.5">
                  <p className="text-sm text-foreground">
                    Remove the key saved in the console? {info.label} will fall back to the server environment key if one is
                    configured, otherwise it stops working until a new key is added.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <button type="button" className="btn btn-danger btn-sm" onClick={removeKey} disabled={removing}>
                      {removing ? "Removing" : "Remove key"}
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmRemove(false)} disabled={removing}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm text-destructive hover:bg-destructive-soft hover:text-destructive"
                  onClick={() => setConfirmRemove(true)}
                >
                  Remove saved key
                </button>
              )}
            </div>
          )}

          <div className="border-t border-border pt-4">
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn btn-secondary btn-sm" onClick={test} disabled={testing || !info.keySet}>
                <PlugZap className="h-3.5 w-3.5" aria-hidden="true" />
                {testing ? "Testing" : "Test connection"}
              </button>
              <span className="text-xs text-muted-foreground">
                {info.keySet ? "Uses the saved key and model." : "Add a key to test this provider."}
              </span>
            </div>
            <div aria-live="polite">
              {testResult && (
                <div
                  className={`mt-3 flex gap-2 rounded-md px-3 py-2.5 text-sm ${
                    testResult.success ? "bg-success-soft" : "bg-destructive-soft"
                  }`}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                  )}
                  <div className="min-w-0 text-foreground">
                    {testResult.success ? (
                      <>
                        <p>
                          Connected in <span className="tabular-nums">{formatMs(testResult.latencyMs)}</span>
                          {testResult.model && (
                            <>
                              {" "}using <span className="font-mono text-xs">{testResult.model}</span>
                            </>
                          )}
                        </p>
                        {testResult.sample && (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Replied: <span className="font-mono">{testResult.sample}</span>
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="break-words">{testResult.message || "Connection failed"}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ---------- Platform ---------- */

const PlatformSection = ({ settings, onSaved }) => {
  const { showToast } = useToast();
  const [limit, setLimit] = useState(String(settings.defaultDailyLimit ?? ""));
  const [announcement, setAnnouncement] = useState(settings.announcement || "");
  const [saving, setSaving] = useState(false);

  const n = Number(limit);
  const limitError = !Number.isInteger(n) || n < 1 || n > 10000 ? "Enter a whole number from 1 to 10000" : null;
  const dirty = String(settings.defaultDailyLimit ?? "") !== limit || (settings.announcement || "") !== announcement;
  const remaining = 280 - announcement.length;

  const save = async (e) => {
    e.preventDefault();
    if (limitError) return;
    setSaving(true);
    try {
      const res = await adminAPI.updateSettings({ defaultDailyLimit: n, announcement: announcement.trim() });
      onSaved(res.data);
      setLimit(String(res.data.defaultDailyLimit ?? n));
      setAnnouncement(res.data.announcement || "");
      showToast(res.message || "Settings saved", "success");
    } catch (err) {
      showToast(getErrorMessage(err, "Failed to save settings"), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel p-4 sm:p-5" aria-labelledby="platform-heading">
      <SectionHeading id="platform-heading" title="Platform" description="Defaults for new accounts and a site-wide notice." />
      <form onSubmit={save} className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
        <div>
          <label htmlFor="default-limit" className="field-label">
            Default daily limit
          </label>
          <input
            id="default-limit"
            type="number"
            min={1}
            max={10000}
            step={1}
            inputMode="numeric"
            className="field tabular-nums"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            aria-invalid={!!limitError}
            aria-describedby="default-limit-hint"
            disabled={saving}
          />
          {limitError ? (
            <p id="default-limit-hint" className="field-error">{limitError}</p>
          ) : (
            <p id="default-limit-hint" className="field-hint">Prompts per day for new sign-ups. Existing users keep their limit.</p>
          )}
        </div>
        <div>
          <label htmlFor="announcement" className="field-label">
            Announcement banner
          </label>
          <textarea
            id="announcement"
            className="field"
            rows={3}
            maxLength={280}
            value={announcement}
            onChange={(e) => setAnnouncement(e.target.value)}
            placeholder="Leave empty to hide the banner"
            aria-describedby="announcement-hint"
            disabled={saving}
          />
          <div id="announcement-hint" className="field-hint flex justify-between gap-3">
            <span>Shown to everyone at the top of the app. Leave empty to hide it.</span>
            <span className={`shrink-0 tabular-nums ${remaining < 20 ? "text-warning" : ""}`} aria-live="polite">
              {announcement.length}/280
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 lg:col-span-2">
          {dirty && !saving && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setLimit(String(settings.defaultDailyLimit ?? ""));
                setAnnouncement(settings.announcement || "");
              }}
            >
              Discard
            </button>
          )}
          <button type="submit" className="btn btn-primary btn-sm" disabled={!dirty || !!limitError || saving}>
            {saving ? "Saving" : "Save platform settings"}
          </button>
        </div>
      </form>
    </section>
  );
};

/* ---------- Tab ---------- */

const ProvidersSkeleton = () => (
  <LoadingRegion label="Loading provider settings">
    <div className="space-y-6" aria-hidden="true">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="panel space-y-4 p-5">
          <div className="skeleton h-5 w-32" />
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-2">
              <div className="skeleton h-3 w-16" />
              <div className="skeleton h-9 w-full" />
            </div>
            <div className="space-y-2">
              <div className="skeleton h-3 w-16" />
              <div className="skeleton h-9 w-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  </LoadingRegion>
);

const ProvidersTab = ({ onSettingsChanged }) => {
  const [settings, setSettings] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setStatus("loading");
      setError(null);
    }
    try {
      const res = await adminAPI.getSettings();
      setSettings(res.data);
      setStatus("ready");
    } catch (e) {
      if (!silent) {
        setError(getErrorMessage(e, "Failed to load settings"));
        setStatus("error");
      }
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onSaved = (data) => {
    if (data) setSettings(data);
    onSettingsChanged?.();
  };

  if (status === "loading") return <ProvidersSkeleton />;
  if (status === "error" || !settings) {
    return (
      <div className="panel">
        <ErrorState message={error} onRetry={() => load()} />
      </div>
    );
  }

  const order = settings.providerOrder || Object.keys(settings.providers || {});

  return (
    <div className="space-y-6">
      {settings.active?.length === 0 && (
        <p role="status" className="rounded-md bg-warning-soft px-3 py-2.5 text-sm text-warning">
          No provider is active right now. Prompts are being generated from offline templates until a provider has a key and is enabled.
        </p>
      )}
      <ProviderOrder key={order.join()} settings={settings} onSaved={onSaved} />
      <div className="space-y-6">
        {order.map((p) =>
          settings.providers[p] ? (
            <ProviderSection key={p} id={p} info={settings.providers[p]} onSaved={onSaved} onTested={() => load(true)} />
          ) : null
        )}
      </div>
      {settings.email && <EmailSection key={settings.email.keySource + settings.email.senderEmail} info={settings.email} onSaved={onSaved} onTested={() => load(true)} />}
      <PlatformSection settings={settings} onSaved={onSaved} />
      {settings.updatedAt && (
        <p className="text-xs text-muted-foreground">
          Settings last changed <span title={formatDateTime(settings.updatedAt)}>{formatRelative(settings.updatedAt)}</span>
        </p>
      )}
    </div>
  );
};

export default ProvidersTab;
