import { useState } from "react";
import { Link } from "react-router-dom";
import { CircleCheck, LoaderCircle, Send } from "lucide-react";
import api from "../services/api";
import { useToast } from "../context/toastContext";

const EMPTY = { name: "", email: "", subject: "", message: "" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MESSAGE_MAX = 5000;

// Mirrors the backend rules in the Contact model and contactController
const validate = (values) => {
  const errors = {};
  const name = values.name.trim();
  const subject = values.subject.trim();
  const message = values.message.trim();

  if (!name) errors.name = "Enter your name.";
  else if (name.length < 2) errors.name = "Name must be at least 2 characters.";
  else if (name.length > 100) errors.name = "Name can be at most 100 characters.";

  if (!values.email.trim()) errors.email = "Enter your email address.";
  else if (!EMAIL_RE.test(values.email.trim())) errors.email = "Enter a valid email address, like name@example.com.";

  if (!subject) errors.subject = "Enter a subject.";
  else if (subject.length < 5) errors.subject = "Subject must be at least 5 characters.";
  else if (subject.length > 200) errors.subject = "Subject can be at most 200 characters.";

  if (!message) errors.message = "Enter a message.";
  else if (message.length < 10) errors.message = "Message must be at least 10 characters.";
  else if (values.message.length > MESSAGE_MAX) errors.message = `Message can be at most ${MESSAGE_MAX} characters.`;

  return errors;
};

const Contact = () => {
  const { showToast } = useToast();
  const [formData, setFormData] = useState(EMPTY);
  const [touched, setTouched] = useState({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(null); // { email, message } after success

  const errors = validate(formData);
  const showError = (field) => (touched[field] || submitAttempted) && errors[field];

  const handleChange = (e) => {
    const { id, value } = e.target;
    setFormData((prev) => ({ ...prev, [id]: value }));
  };

  const handleBlur = (e) => {
    const { id } = e.target;
    setTouched((prev) => ({ ...prev, [id]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitAttempted(true);
    if (Object.keys(errors).length > 0) {
      const first = ["name", "email", "subject", "message"].find((f) => errors[f]);
      document.getElementById(first)?.focus();
      return;
    }

    setIsSubmitting(true);
    const payload = {
      name: formData.name.trim(),
      email: formData.email.trim(),
      subject: formData.subject.trim(),
      message: formData.message.trim(),
    };

    try {
      const response = await api.post("/contact", payload);
      if (response.data?.success) {
        setSent({ email: payload.email, message: response.data.message });
        setFormData(EMPTY);
        setTouched({});
        setSubmitAttempted(false);
      } else {
        showToast(response.data?.message || "Your message could not be sent. Please try again.", "error");
      }
    } catch (error) {
      console.error("Contact form error:", error);
      const errorMessage =
        error.response?.data?.message || error.message || "Your message could not be sent. Please try again.";
      showToast(errorMessage, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const fieldProps = (id) => ({
    id,
    value: formData[id],
    onChange: handleChange,
    onBlur: handleBlur,
    disabled: isSubmitting,
    "aria-invalid": showError(id) ? "true" : undefined,
    "aria-describedby": showError(id) ? `${id}-error` : id === "message" ? "message-hint" : undefined,
    className: `field ${showError(id) ? "border-destructive focus:border-destructive" : ""}`,
  });

  const ErrorText = ({ id }) =>
    showError(id) ? (
      <p id={`${id}-error`} className="field-error">
        {errors[id]}
      </p>
    ) : null;

  const messageLength = formData.message.length;

  return (
    <div className="container py-14 sm:py-20">
      <header className="max-w-2xl">
        <h1 className="text-3xl sm:text-4xl">Contact us</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Questions, bug reports or ideas for PromptStudio. Send a message and a person will reply by email.
        </p>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
        <div className="panel p-5 shadow-xs sm:p-8">
          {sent ? (
            <div role="status" className="py-4">
              <CircleCheck className="h-8 w-8 text-success" aria-hidden="true" />
              <h2 className="mt-4 text-xl">Message sent</h2>
              <p className="mt-2 text-muted-foreground">
                {sent.message || "Thanks for getting in touch."} We'll reply to{" "}
                <span className="font-medium text-foreground">{sent.email}</span>, usually within one business day.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <button type="button" className="btn btn-secondary" onClick={() => setSent(null)}>
                  Send another message
                </button>
                <Link to="/" className="btn btn-ghost">
                  Back to home
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="name" className="field-label">
                    Name
                  </label>
                  <input type="text" autoComplete="name" placeholder="Your name" {...fieldProps("name")} />
                  <ErrorText id="name" />
                </div>
                <div>
                  <label htmlFor="email" className="field-label">
                    Email
                  </label>
                  <input type="email" autoComplete="email" placeholder="you@example.com" {...fieldProps("email")} />
                  <ErrorText id="email" />
                </div>
              </div>

              <div>
                <label htmlFor="subject" className="field-label">
                  Subject
                </label>
                <input type="text" placeholder="What is this about?" {...fieldProps("subject")} />
                <ErrorText id="subject" />
              </div>

              <div>
                <label htmlFor="message" className="field-label">
                  Message
                </label>
                <textarea
                  rows={7}
                  placeholder="Tell us what happened or what you would like to see."
                  {...fieldProps("message")}
                />
                {showError("message") ? (
                  <ErrorText id="message" />
                ) : (
                  <p id="message-hint" className="field-hint flex justify-between gap-3">
                    <span>At least 10 characters.</span>
                    <span className={messageLength > MESSAGE_MAX ? "text-destructive" : ""}>
                      {messageLength}/{MESSAGE_MAX}
                    </span>
                  </p>
                )}
              </div>

              <button type="submit" className="btn btn-primary btn-lg w-full sm:w-auto" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Sending
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    Send message
                  </>
                )}
              </button>
            </form>
          )}
        </div>

        <aside className="space-y-8 text-sm">
          <div>
            <h2 className="text-base">Response time</h2>
            <p className="mt-1.5 text-muted-foreground">
              We usually reply within one business day. You'll also get a confirmation email when your message arrives.
            </p>
          </div>
          <div>
            <h2 className="text-base">What to include</h2>
            <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted-foreground">
              <li>The category and target tool you were using</li>
              <li>What you expected and what happened instead</li>
              <li>The prompt or idea text, if it helps explain the problem</li>
              <li>Your browser, if something looks broken</li>
            </ul>
          </div>
          <div>
            <h2 className="text-base">Account questions</h2>
            <p className="mt-1.5 text-muted-foreground">
              Use the email address you signed up with so we can find your account.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default Contact;
