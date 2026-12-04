import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuth } from "../context/authContext";
import { useToast } from "../context/toastContext";
import Logo from "../components/Logo";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EXAMPLE_PROMPT = `You are a senior product marketer. Write three subject lines for a launch email announcing offline mode in our note-taking app.

Audience: existing users on the free plan.
Tone: confident, plain language, no hype.
Constraints: under 50 characters each; avoid the words "revolutionary" and "game-changer".
Output: a numbered list, then one sentence on which line you would A/B test first and why.`;

const getLoginError = (error) => {
  const status = error?.response?.status;
  if (status === 401) return "That email and password don't match. Check both and try again.";
  if (status === 429) return "Too many sign-in attempts. Wait a few minutes, then try again.";
  if (error?.response?.data?.message) return error.response.data.message;
  if (!error?.response) return "We couldn't reach the server. Check your connection and try again.";
  return error?.message || "Sign-in failed. Please try again.";
};

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const { login, isAuthenticated } = useAuth();
  const { showToast } = useToast();

  const from = location.state?.from || "/";

  // Already signed in (or just signed in): send the user where they were headed.
  useEffect(() => {
    if (isAuthenticated) navigate(from, { replace: true });
  }, [isAuthenticated, navigate, from]);

  const validate = () => {
    const next = {};
    if (!email.trim()) next.email = "Enter your email address.";
    else if (!EMAIL_RE.test(email.trim())) next.email = "Enter a valid email address, like name@example.com.";

    if (!password) next.password = "Enter your password.";
    else if (password.length < 6) next.password = "Passwords are at least 6 characters.";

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
      const result = await login({ email: email.trim(), password });
      if (result?.success) {
        showToast("Signed in. Welcome back.", "success");
        navigate(from, { replace: true });
      } else {
        const msg = result?.message || "Sign-in failed. Please try again.";
        setFormError(msg);
        showToast(msg, "error");
      }
    } catch (error) {
      console.error("Login error:", error);
      const msg = getLoginError(error);
      setFormError(msg);
      showToast(msg, "error");
      setPassword("");
    } finally {
      setIsLoading(false);
    }
  };

  const clearError = (field) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: "" }));
    if (formError) setFormError("");
  };

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-2">
      {/* Form column */}
      <main className="flex min-h-screen flex-col px-4 py-8 sm:px-8 lg:px-12">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col">
          <Logo />

          <div className="flex flex-1 flex-col justify-center py-12">
            <h1 className="text-2xl">Sign in</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Pick up where you left off with your saved prompts and history.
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
                <label htmlFor="login-email" className="field-label">
                  Email
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  autoFocus
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearError("email");
                  }}
                  placeholder="name@example.com"
                  className="field"
                  disabled={isLoading}
                  aria-invalid={errors.email ? "true" : "false"}
                  aria-describedby={errors.email ? "login-email-error" : undefined}
                />
                {errors.email && (
                  <p id="login-email-error" className="field-error">
                    {errors.email}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="login-password" className="field-label">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearError("password");
                    }}
                    className="field pr-10"
                    disabled={isLoading}
                    aria-invalid={errors.password ? "true" : "false"}
                    aria-describedby={errors.password ? "login-password-error" : undefined}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    aria-controls="login-password"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {errors.password && (
                  <p id="login-password-error" className="field-error">
                    {errors.password}
                  </p>
                )}
              </div>

              <button type="submit" className="btn btn-primary btn-lg w-full" disabled={isLoading}>
                {isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {isLoading ? "Signing in" : "Sign in"}
              </button>
            </form>

            <p className="mt-8 text-sm text-muted-foreground">
              New here?{" "}
              <Link to="/signup" state={location.state} className="link font-medium">
                Create an account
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

      {/* Example panel (lg+) */}
      <aside
        className="hidden border-l border-border bg-surface-sunken lg:flex lg:items-center lg:justify-center lg:px-12"
        aria-label="Example of a generated prompt"
      >
        <figure className="w-full max-w-md">
          <div className="panel shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <span className="text-xs font-medium text-foreground">Optimized prompt</span>
              <span className="badge">ChatGPT</span>
            </div>
            <p className="prompt-text px-4 py-4">{EXAMPLE_PROMPT}</p>
          </div>
          <figcaption className="mt-5 text-sm text-muted-foreground">
            Describe what you need in a sentence. PromptStudio turns it into a structured prompt with a
            role, context and output format, and keeps it in your private library.
          </figcaption>
        </figure>
      </aside>
    </div>
  );
};

export default Login;
