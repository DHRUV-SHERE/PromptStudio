import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuth } from "../context/authContext";
import { useToast } from "../context/toastContext";
import Logo from "../components/Logo";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EXAMPLE_PROMPT = `Act as a travel planner. Build a 4-day itinerary for Lisbon in early October for two people who like food markets and short walks, not museums.

For each day: morning, afternoon and evening, with one sentence on why it fits.
Keep total walking under 8 km per day.
Budget: mid-range; flag anything over 40 EUR per person.
Format as a table, then a short packing list.`;

// Same scoring the previous signup used; a score below 2 is rejected.
const scorePassword = (pw) => {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s += 1;
  if (pw.length >= 12) s += 1;
  if (/[A-Z]/.test(pw)) s += 1;
  if (/[a-z]/.test(pw)) s += 1;
  if (/[0-9]/.test(pw)) s += 1;
  if (/[^A-Za-z0-9]/.test(pw)) s += 1;
  return Math.min(s, 5);
};

const strengthHint = (pw, score) => {
  if (!pw) return { text: "At least 6 characters. Mixing letters, numbers and symbols makes it stronger.", tone: "muted" };
  if (pw.length < 6) return { text: `${6 - pw.length} more character${6 - pw.length === 1 ? "" : "s"} needed.`, tone: "muted" };
  if (score < 2) return { text: "Weak. Add numbers, capitals or symbols, or make it longer.", tone: "warning" };
  if (score <= 3) return { text: "Fair. A longer password with mixed characters is harder to guess.", tone: "muted" };
  return { text: "Strong password.", tone: "success" };
};

const getSignupError = (error) => {
  const status = error?.response?.status;
  if (status === 409) return "An account with this email already exists. Sign in instead, or use a different email.";
  if (status === 429) return "Too many attempts. Wait a few minutes, then try again.";
  if (error?.response?.data?.message) return error.response.data.message;
  if (status === 400) return "Some details weren't accepted. Check the form and try again.";
  if (!error?.response) return "We couldn't reach the server. Check your connection and try again.";
  return error?.message || "We couldn't create your account. Please try again.";
};

const toneClass = { muted: "text-muted-foreground", warning: "text-warning", success: "text-success" };

const PasswordInput = ({ id, value, onChange, autoComplete, disabled, error, describedBy }) => {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={id}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
        className="field pr-10"
        disabled={disabled}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={describedBy}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        aria-controls={id}
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
};

const Signup = () => {
  const [form, setForm] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const { register, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const from = location.state?.from || "/";

  useEffect(() => {
    if (isAuthenticated) navigate(from, { replace: true });
  }, [isAuthenticated, navigate, from]);

  const score = useMemo(() => scorePassword(form.password), [form.password]);
  const hint = strengthHint(form.password, score);

  const update = (field) => (e) => {
    const value = e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
    if (formError) setFormError("");
  };

  const validate = () => {
    const next = {};
    const name = form.name.trim();
    if (!name) next.name = "Enter your name.";
    else if (name.length < 2) next.name = "Name must be at least 2 characters.";
    else if (name.length > 50) next.name = "Name must be 50 characters or fewer.";

    const email = form.email.trim();
    if (!email) next.email = "Enter your email address.";
    else if (!EMAIL_RE.test(email)) next.email = "Enter a valid email address, like name@example.com.";

    if (!form.password) next.password = "Create a password.";
    else if (form.password.length < 6) next.password = "Password must be at least 6 characters.";
    else if (score < 2) next.password = "This password is too easy to guess. Add numbers, capitals or symbols.";

    if (!form.confirmPassword) next.confirmPassword = "Re-enter your password to confirm it.";
    else if (form.password !== form.confirmPassword) next.confirmPassword = "Passwords don't match.";

    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    setFormError("");
    if (!validate()) return;

    setIsLoading(true);
    try {
      const result = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      if (result?.success) {
        showToast("Account created. Welcome to PromptStudio.", "success");
        navigate(from, { replace: true });
      } else {
        const msg = result?.message || "We couldn't create your account. Please try again.";
        setFormError(msg);
        showToast(msg, "error");
      }
    } catch (error) {
      console.error("Signup error:", error);
      const msg = getSignupError(error);
      setFormError(msg);
      showToast(msg, "error");
      setForm((prev) => ({ ...prev, password: "", confirmPassword: "" }));
    } finally {
      setIsLoading(false);
    }
  };

  const describe = (...ids) => ids.filter(Boolean).join(" ") || undefined;

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-2">
      <main className="flex min-h-screen flex-col px-4 py-8 sm:px-8 lg:px-12">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col">
          <Logo />

          <div className="flex flex-1 flex-col justify-center py-12">
            <h1 className="text-2xl">Create account</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Free to start. Generate prompts for any model and keep them in a private library.
            </p>

            {formError && (
              <div
                role="alert"
                className="mt-6 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive-soft px-3 py-2.5 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              <div>
                <label htmlFor="signup-name" className="field-label">
                  Name
                </label>
                <input
                  id="signup-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  autoFocus
                  maxLength={50}
                  value={form.name}
                  onChange={update("name")}
                  className="field"
                  disabled={isLoading}
                  aria-invalid={errors.name ? "true" : "false"}
                  aria-describedby={errors.name ? "signup-name-error" : undefined}
                />
                {errors.name && (
                  <p id="signup-name-error" className="field-error">
                    {errors.name}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="signup-email" className="field-label">
                  Email
                </label>
                <input
                  id="signup-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={update("email")}
                  placeholder="name@example.com"
                  className="field"
                  disabled={isLoading}
                  aria-invalid={errors.email ? "true" : "false"}
                  aria-describedby={errors.email ? "signup-email-error" : undefined}
                />
                {errors.email && (
                  <p id="signup-email-error" className="field-error">
                    {errors.email}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="signup-password" className="field-label">
                  Password
                </label>
                <PasswordInput
                  id="signup-password"
                  value={form.password}
                  onChange={update("password")}
                  autoComplete="new-password"
                  disabled={isLoading}
                  error={errors.password}
                  describedBy={describe(errors.password && "signup-password-error", "signup-password-hint")}
                />
                {errors.password ? (
                  <p id="signup-password-error" className="field-error">
                    {errors.password}
                  </p>
                ) : null}
                <p
                  id="signup-password-hint"
                  className={`field-hint ${errors.password ? "sr-only" : toneClass[hint.tone]}`}
                  aria-live="polite"
                >
                  {hint.text}
                </p>
              </div>

              <div>
                <label htmlFor="signup-confirm" className="field-label">
                  Confirm password
                </label>
                <PasswordInput
                  id="signup-confirm"
                  value={form.confirmPassword}
                  onChange={update("confirmPassword")}
                  autoComplete="new-password"
                  disabled={isLoading}
                  error={errors.confirmPassword}
                  describedBy={errors.confirmPassword ? "signup-confirm-error" : undefined}
                />
                {errors.confirmPassword && (
                  <p id="signup-confirm-error" className="field-error">
                    {errors.confirmPassword}
                  </p>
                )}
              </div>

              <button type="submit" className="btn btn-primary btn-lg w-full" disabled={isLoading}>
                {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {isLoading ? "Creating account" : "Create account"}
              </button>

            </form>

            <p className="mt-8 text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link to="/login" state={location.state} className="link font-medium">
                Sign in
              </Link>
            </p>
          </div>

          <p className="text-xs text-muted-foreground">
            <Link to="/" className="hover:text-foreground">
              Back to PromptStudio
            </Link>
          </p>
        </div>
      </main>

      <aside
        className="hidden border-l border-border bg-surface-sunken lg:flex lg:items-center lg:justify-center lg:px-12"
        aria-label="Example of a generated prompt"
      >
        <figure className="w-full max-w-md">
          <div className="panel shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <span className="text-xs font-medium text-foreground">Optimized prompt</span>
              <span className="badge">Claude</span>
            </div>
            <p className="prompt-text px-4 py-4">{EXAMPLE_PROMPT}</p>
          </div>
          <figcaption className="mt-5 text-sm text-muted-foreground">
            Start from a rough idea like “plan a Lisbon trip”. You get a prompt tuned for the model you
            pick, ready to copy, refine or save.
          </figcaption>
        </figure>
      </aside>
    </div>
  );
};

export default Signup;
