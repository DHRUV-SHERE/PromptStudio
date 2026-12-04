import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, KeyRound, Mail, Send, XCircle } from "lucide-react";
import { adminAPI } from "../../services/api";
import { useToast } from "../../context/toastContext";
import { Switch, formatDateTime, formatMs, formatNumber, formatRelative, getErrorMessage } from "./shared";

const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/**
 * Transactional email via Brevo (HTTP API, works on Render where SMTP ports are blocked).
 * Used for contact-form confirmations, admin notifications and replies from the Messages tab.
 */
const EmailSection = ({ info, onSaved, onTested }) => {
  const { showToast } = useToast();
  const [enabled, setEnabled] = useState(info.enabled);
  const [senderEmail, setSenderEmail] = useState(info.senderEmail || "");
  const [senderName, setSenderName] = useState(info.senderName || "");
  const [notifyEmail, setNotifyEmail] = useState(info.notifyEmail || "");
  const [saving, setSaving] = useState(false);

  const [key, setKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const [testTo, setTestTo] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const h = info.health || {};
  const dirty =
    enabled !== info.enabled ||
    senderEmail.trim() !== (info.senderEmail || "") ||
    senderName.trim() !== (info.senderName || "") ||
    notifyEmail.trim() !== (info.notifyEmail || "");
  const senderError = senderEmail.trim() && !isEmail(senderEmail.trim()) ? "Enter a valid sender address" : null;
  const notifyError = notifyEmail.trim() && !isEmail(notifyEmail.trim()) ? "Enter a valid address" : null;
  const keyTrim = key.trim();
  const keyError = keyTrim && keyTrim.length < 20 ? "That key looks too short" : null;
  const testError = testTo.trim() && !isEmail(testTo.trim()) ? "Enter a valid address" : null;

  const update = async (payload, okMsg) => {
    const res = await adminAPI.updateSettings({ email: payload });
    onSaved(res.data);
    showToast(okMsg || res.message || "Saved", "success");
    return res.data;
  };

  const save = async () => {
    if (senderError || notifyError) return;
    setSaving(true);
    try {
      const data = await update({
        enabled,
        senderEmail: senderEmail.trim(),
        senderName: senderName.trim(),
        notifyEmail: notifyEmail.trim(),
      });
      const next = data?.email;
      if (next) {
        setEnabled(next.enabled);
        setSenderEmail(next.senderEmail || "");
        setSenderName(next.senderName || "");
        setNotifyEmail(next.notifyEmail || "");
      }
    } catch (e) {
      showToast(getErrorMessage(e, "Failed to save email settings"), "error");
    } finally {
      setSaving(false);
    }
  };

  const saveKey = async (e) => {
    e.preventDefault();
    if (!keyTrim || keyError) return;
    setSavingKey(true);
    try {
      await update({ apiKey: keyTrim }, "Brevo key saved");
      setKey("");
      setShowKey(false);
      setTestResult(null);
    } catch (err) {
      showToast(getErrorMessage(err, "Failed to save key"), "error");
    } finally {
      setSavingKey(false);
    }
  };

  const removeKey = async () => {
    setSavingKey(true);
    try {
      await update({ clearKey: true }, "Saved Brevo key removed");
      setConfirmRemove(false);
      setTestResult(null);
    } catch (err) {
      showToast(getErrorMessage(err, "Failed to remove key"), "error");
    } finally {
      setSavingKey(false);
    }
  };

  const sendTest = async () => {
    if (testError) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await adminAPI.testEmail(testTo.trim() || undefined);
      setTestResult(res.data);
    } catch (err) {
      setTestResult({ success: false, message: getErrorMessage(err, "Test email failed") });
    } finally {
      setTesting(false);
      onTested?.();
    }
  };

  let badge = <span className="badge badge-success">Ready</span>;
  if (!info.enabled) badge = <span className="badge">Disabled</span>;
  else if (!info.keySet) badge = <span className="badge badge-warning">No key</span>;
  else if (!info.senderEmail) badge = <span className="badge badge-warning">No sender</span>;
  else if (h.lastErrorAt && (!h.lastSentAt || new Date(h.lastErrorAt) > new Date(h.lastSentAt)))
    badge = <span className="badge badge-danger">Failing</span>;

  return (
    <section className="panel" aria-labelledby="email-heading">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <h3 id="email-heading" className="text-base font-semibold">Email (Brevo)</h3>
          {badge}
        </div>
        <label htmlFor="email-enabled" className="flex items-center gap-2 text-sm text-muted-foreground">
          Enabled
          <Switch id="email-enabled" checked={enabled} onChange={setEnabled} disabled={saving} />
        </label>
      </div>

      <p className="px-4 pt-4 text-sm text-muted-foreground sm:px-5">
        Sends contact-form confirmations, new-message notifications and your replies from the Messages tab. Brevo is used over
        HTTPS, so it works on Render where SMTP is blocked. The sender address must be verified in Brevo under Senders &amp; IP.
      </p>

      <div className="grid gap-6 p-4 sm:p-5 lg:grid-cols-2">
        {/* Sender details + health */}
        <div className="space-y-4">
          <div>
            <label htmlFor="email-sender" className="field-label">Sender email</label>
            <input
              id="email-sender"
              type="email"
              className="field"
              value={senderEmail}
              onChange={(e) => setSenderEmail(e.target.value)}
              placeholder="hello@yourdomain.com"
              aria-invalid={!!senderError}
              aria-describedby="email-sender-hint"
              disabled={saving}
            />
            <p id="email-sender-hint" className={senderError ? "field-error" : "field-hint"}>
              {senderError || "Must be a verified sender in your Brevo account."}
            </p>
          </div>
          <div>
            <label htmlFor="email-sender-name" className="field-label">Sender name</label>
            <input
              id="email-sender-name"
              className="field"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="PromptStudio"
              maxLength={80}
              disabled={saving}
            />
          </div>
          <div>
            <label htmlFor="email-notify" className="field-label">Send new-message notifications to</label>
            <input
              id="email-notify"
              type="email"
              className="field"
              value={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.value)}
              placeholder="you@yourdomain.com"
              aria-invalid={!!notifyError}
              aria-describedby="email-notify-hint"
              disabled={saving}
            />
            <p id="email-notify-hint" className={notifyError ? "field-error" : "field-hint"}>
              {notifyError || "Leave empty to skip notifications. Replies from users go to this address too."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={!dirty || saving || !!senderError || !!notifyError}>
              {saving ? "Saving" : "Save changes"}
            </button>
            {dirty && !saving && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md bg-surface-sunken px-3 py-2.5 text-xs">
            <div>
              <dt className="text-muted-foreground">Sent since restart</dt>
              <dd className="tabular-nums text-foreground">{formatNumber(h.sent || 0)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Failures</dt>
              <dd className={`tabular-nums ${h.failures ? "text-destructive" : "text-foreground"}`}>{formatNumber(h.failures || 0)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last sent</dt>
              <dd className="text-foreground" title={formatDateTime(h.lastSentAt)}>{h.lastSentAt ? formatRelative(h.lastSentAt) : "Never"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last error</dt>
              <dd className="text-foreground" title={formatDateTime(h.lastErrorAt)}>{h.lastErrorAt ? formatRelative(h.lastErrorAt) : "None"}</dd>
            </div>
            {h.lastError && (
              <div className="col-span-2">
                <dt className="sr-only">Last error message</dt>
                <dd className="break-words text-destructive">{h.lastError}</dd>
              </div>
            )}
          </dl>
        </div>

        {/* API key + test */}
        <div className="space-y-4">
          <div>
            <p className="field-label flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              Brevo API key
            </p>
            {info.keySource === "admin" ? (
              <p className="text-sm">Saved in console: <span className="font-mono text-xs">{info.keyPreview}</span></p>
            ) : info.keySource === "env" ? (
              <p className="text-sm">
                From server environment
                {info.keyPreview && <span className="ml-1.5 font-mono text-xs text-muted-foreground">{info.keyPreview}</span>}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">Not set</p>
            )}
          </div>

          <form onSubmit={saveKey} className="space-y-2">
            <label htmlFor="email-key" className="field-label">{info.keySource === "admin" ? "Replace key" : "Paste a new key"}</label>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <input
                  id="email-key"
                  type={showKey ? "text" : "password"}
                  className="field pr-10 font-mono"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  data-1p-ignore
                  data-lpignore="true"
                  placeholder="xkeysib-…"
                  aria-invalid={!!keyError}
                  aria-describedby="email-key-hint"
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
            <p id="email-key-hint" className={keyError ? "field-error" : "field-hint"}>
              {keyError || "Create one in Brevo under SMTP & API → API keys. It's encrypted on the server and can't be viewed again."}
            </p>
          </form>

          {info.keySource === "admin" &&
            (confirmRemove ? (
              <div role="group" aria-label="Confirm key removal" className="rounded-md border border-destructive/40 bg-destructive-soft px-3 py-2.5">
                <p className="text-sm">Remove the saved Brevo key? Email falls back to BREVO_API_KEY on the server if set, otherwise sending stops.</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" className="btn btn-danger btn-sm" onClick={removeKey} disabled={savingKey}>Remove key</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmRemove(false)}>Cancel</button>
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
            ))}

          <div className="border-t border-border pt-4">
            <label htmlFor="email-test-to" className="field-label">Send a test email</label>
            <div className="flex gap-2">
              <input
                id="email-test-to"
                type="email"
                className="field min-w-0 flex-1"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
                placeholder="Your account email"
                aria-invalid={!!testError}
                disabled={testing}
              />
              <button type="button" className="btn btn-secondary" onClick={sendTest} disabled={testing || !info.configured || !!testError}>
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {testing ? "Sending" : "Send test"}
              </button>
            </div>
            <p className={testError ? "field-error" : "field-hint"}>
              {testError || (info.configured ? "Leave empty to send it to your own account email." : "Add a key and a sender email first.")}
            </p>
            <div aria-live="polite">
              {testResult && (
                <div className={`mt-3 flex gap-2 rounded-md px-3 py-2.5 text-sm ${testResult.success ? "bg-success-soft" : "bg-destructive-soft"}`}>
                  {testResult.success ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                  )}
                  <p className="min-w-0 break-words">
                    {testResult.message}
                    {testResult.success && testResult.latencyMs ? <span className="text-muted-foreground"> in {formatMs(testResult.latencyMs)}</span> : null}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default EmailSection;
