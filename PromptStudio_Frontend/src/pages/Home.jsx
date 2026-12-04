import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Image,
  PenLine,
  Code,
  Briefcase,
  Clapperboard,
  Share2,
  Music,
  Gamepad2,
  GraduationCap,
  Copy,
  Star,
  Search,
} from "lucide-react";
import { useAuth } from "../context/authContext";

/* ------------------------------------------------------------------ */
/* Hero demo data                                                      */
/* ------------------------------------------------------------------ */

const DEMOS = [
  {
    tab: "Social post",
    category: "Social media",
    icon: Share2,
    idea: "a launch post for our new running shoe",
    chips: ["LinkedIn", "Persuasive", "Amateur runners", "Target: ChatGPT"],
    target: "ChatGPT",
    prompt: `You are a social media copywriter for a performance footwear brand.

Write a LinkedIn post announcing our new running shoe.
Audience: amateur runners training for their first race.
Tone: persuasive and confident, without hype words.

Structure:
1. Open with one line about a problem runners feel.
2. Introduce the shoe and two concrete benefits.
3. Close with a call to action and a [link] placeholder.

Keep it under 180 words. Add three relevant hashtags.`,
  },
  {
    tab: "Book cover",
    category: "Image generation",
    icon: Image,
    idea: "a cozy reading nook for a children's book cover",
    chips: ["Watercolor", "Warm light", "Portrait 2:3", "Target: Midjourney"],
    target: "Midjourney",
    prompt: `cozy reading nook tucked under a wooden staircase, a child curled up with a picture book, a sleeping cat on a cushion, soft watercolor illustration, warm golden lamp light, muted earthy palette, gentle paper texture, children's book cover composition, open space at the top for a title --ar 2:3 --style raw`,
  },
  {
    tab: "Python function",
    category: "Code generation",
    icon: Code,
    idea: "a function that removes duplicate users from a list",
    chips: ["Python", "Commented", "Include tests", "Target: Claude"],
    target: "Claude",
    prompt: `Write a Python function dedupe_users(users) that removes duplicate user records.

- Each user is a dict with id, email and created_at.
- Two users are duplicates when their emails match, ignoring case and surrounding spaces.
- Keep the record with the earliest created_at.
- Preserve the original order of the remaining users.

Comment each step briefly. Then add pytest tests for empty input, mixed-case emails and identical timestamps.`,
  },
];

const CHIP_DELAY = 600;
const TYPE_DELAY = 18;
const TYPE_STEP = 3;
const HOLD_DELAY = 4200;

const usePrefersReducedMotion = () => {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return undefined;
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
};

const PromptAssemblyDemo = () => {
  const reduced = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(0);
  const [typed, setTyped] = useState(0);

  const demo = DEMOS[index];
  const total = demo.prompt.length;
  const showAll = reduced;
  const chipsOn = showAll ? demo.chips.length : selected;
  const chars = showAll ? total : typed;
  const typing = !showAll && selected >= demo.chips.length && typed < total;
  const done = showAll || typed >= total;

  useEffect(() => {
    if (reduced) return undefined;
    let id;
    if (selected < demo.chips.length) {
      id = setTimeout(() => setSelected((n) => n + 1), selected === 0 ? 900 : CHIP_DELAY);
    } else if (typed < total) {
      id = setTimeout(() => setTyped((n) => Math.min(total, n + TYPE_STEP)), TYPE_DELAY);
    } else {
      id = setTimeout(() => {
        setIndex((i) => (i + 1) % DEMOS.length);
        setSelected(0);
        setTyped(0);
      }, HOLD_DELAY);
    }
    return () => clearTimeout(id);
  }, [reduced, selected, typed, total, demo.chips.length]);

  const pick = (i) => {
    setIndex(i);
    setSelected(0);
    setTyped(0);
  };

  const status = done ? "Ready to copy" : typing ? "Writing prompt" : "Choosing options";
  const Icon = demo.icon;

  return (
    <div className="rounded-xl border border-border bg-surface-sunken bg-dotgrid p-3 sm:p-5">
      <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Example prompts">
        {DEMOS.map((d, i) => (
          <button
            key={d.tab}
            type="button"
            onClick={() => pick(i)}
            aria-pressed={i === index}
            className={`btn btn-sm ${i === index ? "bg-surface text-foreground border border-border shadow-xs" : "btn-ghost"}`}
          >
            {d.tab}
          </button>
        ))}
      </div>

      <div className="panel shadow-sm">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2.5">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
            <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            {demo.category}
          </span>
          <span className="text-xs text-muted-foreground" aria-hidden="true">
            {status}
          </span>
        </div>

        <div className="space-y-4 p-4" aria-hidden="true">
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">Your idea</p>
            <p className="rounded-md border border-input bg-surface px-3 py-2 text-sm text-foreground">{demo.idea}</p>
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">Options</p>
            <div className="flex flex-wrap gap-1.5">
              {demo.chips.map((c, i) => (
                <span key={c} className={`chip h-7 px-2.5 text-xs ${i < chipsOn ? "chip-active" : "text-muted-foreground"}`}>
                  {c}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-border bg-surface-sunken">
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <span className="text-xs font-medium text-muted-foreground">Optimized for {demo.target}</span>
              <Copy className={`h-3.5 w-3.5 ${done ? "text-foreground" : "text-muted-foreground/50"}`} />
            </div>
            {/* All prompts are stacked invisibly so the sheet keeps one height across examples */}
            <div className="grid px-3 py-3">
              {DEMOS.map((d) => (
                <p key={d.tab} className="prompt-text invisible col-start-1 row-start-1 text-xs sm:text-[0.8125rem]">
                  {d.prompt}
                </p>
              ))}
              <p className="prompt-text col-start-1 row-start-1 text-xs sm:text-[0.8125rem]">
                {demo.prompt.slice(0, chars)}
                {!showAll && (
                  <span className="ml-px inline-block h-[1.1em] w-[2px] translate-y-[0.2em] bg-primary animate-caret" />
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      <p className="sr-only" aria-live="off">
        Example: the idea “{demo.idea}” with the options {demo.chips.join(", ")} becomes this prompt: {demo.prompt}
      </p>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Page content                                                        */
/* ------------------------------------------------------------------ */

const CATEGORIES = [
  { icon: Image, name: "Image generation", desc: "Scenes, styles and parameters for Midjourney, DALL·E and Stable Diffusion." },
  { icon: PenLine, name: "Content writing", desc: "Articles, newsletters and product copy with a set tone and length." },
  { icon: Code, name: "Code generation", desc: "Functions, refactors and reviews with clear inputs, outputs and tests." },
  { icon: Briefcase, name: "Business & marketing", desc: "Campaign briefs, emails, positioning and sales pages." },
  { icon: Clapperboard, name: "Video creation", desc: "Shot descriptions and scripts for text-to-video models." },
  { icon: Share2, name: "Social media", desc: "Posts and threads shaped for each platform's format." },
  { icon: Music, name: "Music & audio", desc: "Lyrics, song structure and sound design briefs." },
  { icon: Gamepad2, name: "Game development", desc: "Characters, mechanics, levels and in-game dialogue." },
  { icon: GraduationCap, name: "Education & learning", desc: "Lesson plans, explanations and practice questions." },
];

const STEPS = [
  {
    title: "Describe what you need",
    body: "Pick a category and write the idea the way you would say it out loud. One sentence is enough.",
  },
  {
    title: "Choose options and a target tool",
    body: "Tap the chips that matter: tone, format, audience, style. Then choose where the prompt will be used.",
  },
  {
    title: "Copy, refine and keep it",
    body: "Copy the prompt into your tool, refine it in one click if needed, and find it later in your library.",
  },
];

const REFINE_OPTIONS = ["More detailed", "More concise", "More professional", "More creative", "More structured"];

const LIBRARY_ROWS = [
  { title: "Running shoe launch post", category: "Social media", fav: true },
  { title: "Reading nook book cover", category: "Image generation", fav: false },
  { title: "Dedupe users function", category: "Code generation", fav: true },
];

const SectionHeading = ({ id, title, children }) => (
  <div className="max-w-2xl">
    <h2 id={id} className="text-2xl sm:text-3xl">
      {title}
    </h2>
    {children && <p className="mt-3 text-base text-muted-foreground">{children}</p>}
  </div>
);

const Home = () => {
  const { isAuthenticated } = useAuth();
  const primaryCta = isAuthenticated
    ? { to: "/generator", label: "Start writing a prompt" }
    : { to: "/signup", label: "Create free account" };

  return (
    <div className="overflow-x-clip">
      {/* Hero */}
      <section className="border-b border-border" aria-labelledby="hero-title">
        <div className="container grid items-center gap-12 py-14 sm:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-16 lg:py-24">
          <div className="max-w-xl">
            <h1 id="hero-title" className="text-3xl sm:text-4xl lg:text-5xl">
              Turn a rough idea into a prompt the model actually follows.
            </h1>
            <p className="mt-5 text-lg text-muted-foreground">
              Describe what you want, pick a few options and the tool you use, and PromptStudio writes a structured
              prompt ready to paste.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={primaryCta.to} className="btn btn-primary btn-lg">
                {primaryCta.label}
              </Link>
              {isAuthenticated ? (
                <Link to="/history" className="btn btn-secondary btn-lg">
                  Open your library
                </Link>
              ) : (
                <a href="#how-it-works" className="btn btn-secondary btn-lg">
                  See how it works
                </a>
              )}
            </div>
            <p className="mt-6 text-sm text-muted-foreground">
              Works with ChatGPT, Claude, Gemini, Midjourney, DALL·E, Stable Diffusion and video models.
            </p>
          </div>

          <PromptAssemblyDemo />
        </div>
      </section>

      {/* Categories */}
      <section className="container py-16 sm:py-20" aria-labelledby="categories-title">
        <SectionHeading id="categories-title" title="Nine kinds of prompt, each with its own options">
          Every category asks for the details that matter for that kind of work, so you are not starting from a blank
          box.
        </SectionHeading>
        <ul className="mt-10 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORIES.map(({ icon: Icon, name, desc }) => (
            <li key={name} className="flex gap-3 bg-surface p-4 sm:p-5">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <h3 className="text-base font-medium">{name}</h3>
                <p className="mt-0.5 text-sm text-muted-foreground">{desc}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 border-y border-border bg-surface" aria-labelledby="how-title">
        <div className="container py-16 sm:py-20">
          <SectionHeading id="how-title" title="How it works" />
          <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-10">
            {STEPS.map((s, i) => (
              <li key={s.title} className="border-t border-border pt-5">
                <span className="font-mono text-sm text-muted-foreground">{i + 1}</span>
                <h3 className="mt-2 text-lg">{s.title}</h3>
                <p className="mt-2 text-muted-foreground">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Features */}
      <section className="container space-y-20 py-16 sm:py-20" aria-label="Features">
        {/* Target tailoring */}
        <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-16">
          <div className="max-w-lg">
            <h2 className="text-2xl sm:text-3xl">Written for the tool you paste into</h2>
            <p className="mt-3 text-muted-foreground">
              Midjourney reads comma-separated descriptors and parameters. DALL·E prefers plain sentences. Chat models do
              better with a role, a task and a clear output format. Choose a target and the prompt follows its
              conventions.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <figure className="panel p-4">
              <figcaption className="mb-2 text-xs font-medium text-muted-foreground">For Midjourney</figcaption>
              <p className="prompt-text text-xs">
                lighthouse on a basalt cliff at dusk, storm clouds breaking, cinematic wide shot, cold blue and amber
                light, 35mm film grain --ar 16:9 --style raw
              </p>
            </figure>
            <figure className="panel p-4">
              <figcaption className="mb-2 text-xs font-medium text-muted-foreground">For DALL·E</figcaption>
              <p className="prompt-text text-xs">
                A wide cinematic photo of a lighthouse on a dark basalt cliff at dusk. Storm clouds are breaking apart,
                with cold blue light in the sky and warm amber light from the lamp. Subtle 35mm film grain.
              </p>
            </figure>
          </div>
        </div>

        {/* Refine */}
        <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-16">
          <div className="max-w-lg">
            <h2 className="text-2xl sm:text-3xl">Refine without starting over</h2>
            <p className="mt-3 text-muted-foreground">
              If a prompt is close but not right, pick a direction and PromptStudio rewrites it while keeping every
              requirement you set.
            </p>
            <ul className="mt-5 flex flex-wrap gap-1.5" aria-label="Refine options">
              {REFINE_OPTIONS.map((o) => (
                <li key={o} className={`chip h-7 px-2.5 text-xs ${o === "More structured" ? "chip-active" : ""}`}>
                  {o}
                </li>
              ))}
            </ul>
          </div>
          <div className="panel divide-y divide-border">
            <div className="p-4">
              <p className="mb-2 text-xs font-medium text-muted-foreground">Before</p>
              <p className="prompt-text text-xs">Write an email asking customers to review our app.</p>
            </div>
            <div className="p-4">
              <p className="mb-2 text-xs font-medium text-muted-foreground">After “More structured”</p>
              <p className="prompt-text text-xs">{`Role: customer success writer for a mobile budgeting app.
Task: write an email asking active users to leave an App Store review.
Constraints: under 120 words, friendly, no discount offers.
Output: subject line, then body, then one-line sign-off.`}</p>
            </div>
          </div>
        </div>

        {/* Library */}
        <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-16">
          <div className="max-w-lg">
            <h2 className="text-2xl sm:text-3xl">Every prompt saved to your library</h2>
            <p className="mt-3 text-muted-foreground">
              Prompts you generate are saved to your account automatically. Search them, star the ones you reuse, and
              press <span className="kbd">Ctrl</span> <span className="kbd">K</span> to jump to any page without
              reaching for the mouse.
            </p>
          </div>
          <div className="panel overflow-hidden">
            <div className="flex items-center gap-2 border-b border-border px-4 py-2.5 text-sm text-muted-foreground">
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>Search your prompts</span>
            </div>
            <ul className="divide-y divide-border">
              {LIBRARY_ROWS.map((r) => (
                <li key={r.title} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{r.title}</p>
                    <p className="text-xs text-muted-foreground">{r.category}</p>
                  </div>
                  <Star
                    className={`h-4 w-4 shrink-0 ${r.fav ? "fill-warning text-warning" : "text-muted-foreground/60"}`}
                    aria-label={r.fav ? "Favorite" : "Not a favorite"}
                  />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="container pb-20" aria-labelledby="cta-title">
        <div className="panel flex flex-col items-start gap-6 p-6 sm:p-10 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <h2 id="cta-title" className="text-2xl">
              Write your next prompt with PromptStudio
            </h2>
            <p className="mt-2 text-muted-foreground">
              {isAuthenticated
                ? "Pick a category and describe what you need."
                : "It's free. Create an account to save your prompts and come back to them later."}
            </p>
          </div>
          <Link to={primaryCta.to} className="btn btn-primary btn-lg shrink-0">
            {primaryCta.label}
          </Link>
        </div>
      </section>
    </div>
  );
};

export default Home;
