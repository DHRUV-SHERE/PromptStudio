import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import {
  Copy, Check, Wand2, X, Image, PenLine, Code2, BarChart3, Film, Smartphone, Music, Gamepad2, GraduationCap,
  Shapes, ChevronDown, Loader2, Sparkles, RotateCcw, Pencil, ExternalLink, Library, CornerDownLeft,
} from "lucide-react";
import { authAPI } from "../services/api";
import { useToast } from "../context/toastContext";

/* ------------------------------------------------------------------ */
/* Static configuration                                                */
/* ------------------------------------------------------------------ */

const CATEGORIES = [
  { label: "Image Generation", icon: Image, enum: "creative", target: "midjourney",
    example: "A moody product photo of a ceramic coffee cup on a rainy windowsill at dawn",
    options: {
      style: ["Photorealistic", "Digital art", "Oil painting", "Watercolor", "Anime", "3D render", "Minimalist"],
      mood: ["Calm", "Dramatic", "Mysterious", "Joyful", "Melancholic", "Energetic"],
      lighting: ["Golden hour", "Blue hour", "Studio", "Natural", "Neon", "Soft diffused"],
      aspectRatio: ["1:1", "4:5", "16:9", "9:16", "21:9"],
    } },
  { label: "Content Writing", icon: PenLine, enum: "creative", target: "any",
    example: "A blog post explaining why small teams should write decision logs",
    options: {
      format: ["Blog post", "Article", "Newsletter", "Essay", "Landing page copy"],
      tone: ["Professional", "Friendly", "Conversational", "Authoritative", "Playful"],
      length: ["~300 words", "~600 words", "~1000 words", "1500+ words"],
      audience: ["General readers", "Developers", "Founders", "Marketers", "Students"],
    } },
  { label: "Code Generation", icon: Code2, enum: "coding", target: "any",
    example: "A rate limiter middleware for an Express API using a sliding window",
    options: {
      language: ["TypeScript", "JavaScript", "Python", "Go", "Rust", "Java", "C#"],
      framework: ["React", "Next.js", "Node/Express", "Django", "FastAPI", "Spring Boot"],
      output: ["Function", "Full module", "API endpoint", "Component", "Tests", "Refactor"],
      level: ["Production-ready", "Prototype", "Teaching example"],
    } },
  { label: "Business & Marketing", icon: BarChart3, enum: "marketing", target: "any",
    example: "A launch announcement for our new budgeting app aimed at freelancers",
    options: {
      channel: ["LinkedIn", "X / Twitter", "Email", "Website", "Pitch deck"],
      goal: ["Awareness", "Lead generation", "Sales", "Retention", "Product launch"],
      tone: ["Confident", "Warm", "Urgent", "Educational", "Persuasive"],
      audience: ["Startup founders", "Enterprise buyers", "Small businesses", "Consumers"],
    } },
  { label: "Video Creation", icon: Film, enum: "creative", target: "video",
    example: "A 30-second ad showing a cyclist commuting through a city at sunrise",
    options: {
      type: ["Ad", "Explainer", "Tutorial", "Short film", "Product demo"],
      duration: ["15 s", "30 s", "60 s", "2–3 min"],
      style: ["Cinematic", "Documentary", "Motion graphics", "Animated", "UGC"],
      platform: ["YouTube", "TikTok", "Instagram Reels", "LinkedIn"],
    } },
  { label: "Social Media", icon: Smartphone, enum: "marketing", target: "any",
    example: "A carousel post sharing five lessons from our first year in business",
    options: {
      platform: ["Instagram", "LinkedIn", "X / Twitter", "TikTok", "Threads"],
      format: ["Single post", "Carousel", "Thread", "Caption", "Reel script"],
      goal: ["Engagement", "Followers", "Traffic", "Conversions"],
      tone: ["Fun", "Inspiring", "Educational", "Professional"],
    } },
  { label: "Music & Audio", icon: Music, enum: "creative", target: "any",
    example: "Lyrics for an upbeat indie-pop song about moving to a new city",
    options: {
      genre: ["Pop", "Indie", "Hip-hop", "Electronic", "Lo-fi", "Cinematic"],
      mood: ["Upbeat", "Calm", "Epic", "Bittersweet", "Dark"],
      useCase: ["Song lyrics", "Background track", "Podcast intro", "Jingle"],
    } },
  { label: "Game Development", icon: Gamepad2, enum: "coding", target: "any",
    example: "A level design brief for a cozy puzzle game set in a floating library",
    options: {
      genre: ["Puzzle", "RPG", "Platformer", "Strategy", "Simulation"],
      artStyle: ["Pixel art", "Low poly", "Hand-drawn", "Realistic"],
      engine: ["Unity", "Unreal", "Godot", "Web"],
    } },
  { label: "Education & Learning", icon: GraduationCap, enum: "storytelling", target: "any",
    example: "A lesson plan introducing recursion to first-year computer science students",
    options: {
      format: ["Lesson plan", "Study guide", "Quiz", "Explanation", "Flashcards"],
      level: ["Beginner", "Intermediate", "Advanced"],
      goal: ["Understand a concept", "Exam prep", "Practice", "Review"],
    } },
];

const TARGETS = [
  { id: "any", label: "Any model" },
  { id: "chatgpt", label: "ChatGPT" },
  { id: "claude", label: "Claude" },
  { id: "gemini", label: "Gemini" },
  { id: "midjourney", label: "Midjourney" },
  { id: "dalle", label: "DALL·E" },
  { id: "stable-diffusion", label: "Stable Diffusion" },
  { id: "video", label: "Video model" },
];

const REFINES = [
  { id: "detailed", label: "More detailed" },
  { id: "concise", label: "More concise" },
  { id: "structured", label: "Add structure" },
  { id: "professional", label: "More professional" },
  { id: "creative", label: "More creative" },
];

const PROVIDER_NAMES = { groq: "Groq", gemini: "Gemini", openai: "OpenAI", offline: "Template" };

const OPEN_IN = {
  chatgpt: { label: "Open in ChatGPT", url: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}` },
  claude: { label: "Open in Claude", url: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}` },
};

const DRAFT_KEY = "ps-generator-draft";
const humanize = (key) => key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
const findCategory = (label) => CATEGORIES.find((c) => c.label === label);

/* How complete is the brief? Simple, explainable heuristic shown to the user. */
const scoreBrief = ({ categoryLabel, description, options, tags, target }) => {
  const words = description.trim().split(/\s+/).filter(Boolean).length;
  const checks = [
    { ok: !!categoryLabel, pts: 15, tip: "Pick what you're making" },
    { ok: words >= 6, pts: 20, tip: "Describe it in at least a sentence" },
    { ok: words >= 15, pts: 15, tip: "Add context: who it's for and why" },
    { ok: Object.values(options).filter(Boolean).length >= 2, pts: 25, tip: "Choose at least two options" },
    { ok: tags.length > 0, pts: 10, tip: "Add an extra requirement" },
    { ok: target !== "any", pts: 15, tip: "Pick the tool you'll paste it into" },
  ];
  const score = checks.reduce((s, c) => s + (c.ok ? c.pts : 0), 0);
  const next = checks.find((c) => !c.ok)?.tip || null;
  return { score, next };
};

const readDraft = () => {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
  } catch {
    return null;
  }
};

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const Generator = () => {
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const prefill = location.state?.prefill;
  const initialDraft = useRef(prefill ? null : readDraft()).current;

  const [categoryLabel, setCategoryLabel] = useState(prefill?.categoryLabel || initialDraft?.categoryLabel || "");
  const [customCategory, setCustomCategory] = useState(initialDraft?.customCategory || "");
  const [description, setDescription] = useState(prefill?.description || initialDraft?.description || "");
  const [options, setOptions] = useState(initialDraft?.options || {});
  const [tags, setTags] = useState(initialDraft?.tags || []);
  const [tagInput, setTagInput] = useState("");
  const [target, setTarget] = useState(prefill?.targetModel || initialDraft?.target || "any");

  const [versions, setVersions] = useState(() =>
    prefill?.prompt ? [{ id: prefill.promptId, text: prefill.prompt, label: "Saved", meta: null }] : []
  );
  const [activeVersion, setActiveVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [refining, setRefining] = useState(null);
  const [refineOpen, setRefineOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [usage, setUsage] = useState(null);
  const [engine, setEngine] = useState(null);
  const [errors, setErrors] = useState({});

  const descRef = useRef(null);
  const tagInputRef = useRef(null);
  const refineRef = useRef(null);
  const sheetRef = useRef(null);

  const category = findCategory(categoryLabel);
  const effectiveLabel = categoryLabel === "Other" ? customCategory.trim() : categoryLabel;
  const current = versions[activeVersion];
  const brief = useMemo(
    () => scoreBrief({ categoryLabel: effectiveLabel, description, options, tags, target }),
    [effectiveLabel, description, options, tags, target]
  );
  const outOfQuota = usage && !usage.canGenerate;

  // Clear router state so a refresh doesn't re-apply the prefill
  useEffect(() => {
    if (prefill) navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Draft autosave (per-browser convenience)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ categoryLabel, customCategory, description, options, tags, target }));
      } catch {
        /* storage unavailable */
      }
    }, 400);
    return () => clearTimeout(t);
  }, [categoryLabel, customCategory, description, options, tags, target]);

  const fetchUsage = useCallback(async () => {
    try {
      const res = await authAPI.getDailyUsage();
      if (res.success) setUsage(res.data);
    } catch {
      /* non-blocking */
    }
  }, []);

  useEffect(() => {
    fetchUsage();
    authAPI
      .getCategories()
      .then((res) => res.success && setEngine(res.data.modelInfo))
      .catch(() => {});
  }, [fetchUsage]);

  useEffect(() => {
    if (!refineOpen) return undefined;
    const close = (e) => refineRef.current && !refineRef.current.contains(e.target) && setRefineOpen(false);
    const esc = (e) => e.key === "Escape" && setRefineOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [refineOpen]);

  const selectCategory = (label) => {
    if (label === categoryLabel) return;
    setCategoryLabel(label);
    setOptions({});
    setErrors((e) => ({ ...e, category: null }));
    const c = findCategory(label);
    if (c && (target === "any" || ["midjourney", "video", "dalle", "stable-diffusion"].includes(target))) {
      setTarget(c.target);
    }
  };

  const toggleOption = (group, value) =>
    setOptions((prev) => ({ ...prev, [group]: prev[group] === value ? "" : value }));

  const addTag = () => {
    const t = tagInput.trim().replace(/,$/, "");
    if (t && !tags.includes(t) && tags.length < 12) setTags([...tags, t]);
    setTagInput("");
  };

  const resetAll = () => {
    setCategoryLabel("");
    setCustomCategory("");
    setDescription("");
    setOptions({});
    setTags([]);
    setTarget("any");
    setVersions([]);
    setActiveVersion(0);
    setEditing(false);
    setErrors({});
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* storage unavailable */
    }
    descRef.current?.focus();
  };

  const validate = () => {
    const next = {};
    if (!effectiveLabel) next.category = "Pick a category, or choose Other and name it.";
    if (description.trim().length < 5) next.description = "Describe what you want in at least a few words.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const generate = async () => {
    if (isGenerating || refining) return;
    if (!validate()) return;
    if (outOfQuota) {
      showToast(`You've used all ${usage.dailyLimit} prompts for today. Your limit resets at midnight UTC.`, "error");
      return;
    }
    setIsGenerating(true);
    setEditing(false);
    try {
      const res = await authAPI.generatePrompt({
        category: category?.enum || "creative",
        categoryLabel: effectiveLabel,
        description: description.trim(),
        targetModel: target,
        additionalDetails: Object.entries(options)
          .filter(([, v]) => v)
          .map(([type, value]) => ({ type: humanize(type), value })),
        customDetails: tags.map((value) => ({ name: "Requirement", value })),
      });
      if (!res.success) throw new Error(res.message);
      const d = res.data;
      setVersions([{ id: d.id, text: d.generatedPrompt, label: "Original", meta: d }]);
      setActiveVersion(0);
      fetchUsage();
      if (window.matchMedia("(max-width: 1023px)").matches) {
        setTimeout(() => sheetRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
      }
    } catch (error) {
      const status = error.response?.status;
      const msg =
        status === 429
          ? "You've reached today's prompt limit. It resets at midnight UTC."
          : error.response?.data?.message || "The prompt couldn't be generated. Check your connection and try again.";
      showToast(msg, "error");
    } finally {
      setIsGenerating(false);
    }
  };

  const refine = async (type) => {
    if (!current || refining) return;
    setRefineOpen(false);
    setRefining(type);
    try {
      const res = await authAPI.refinePrompt({
        prompt: current.text,
        enhancementType: type,
        targetModel: target,
        promptId: versions[0]?.id,
      });
      if (!res.success) throw new Error(res.message);
      const label = REFINES.find((r) => r.id === type)?.label || "Refined";
      setVersions((v) => {
        const next = [...v, { id: res.data.id, text: res.data.enhanced, label, meta: res.data }];
        setActiveVersion(next.length - 1);
        return next;
      });
      fetchUsage();
    } catch (error) {
      showToast(error.response?.data?.message || "The prompt couldn't be refined. Try again.", "error");
    } finally {
      setRefining(null);
    }
  };

  const copy = async (text = current?.text) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast("Copy failed. Select the text and copy it manually.", "error");
    }
  };

  const saveEdit = () => {
    setVersions((v) => v.map((ver, i) => (i === activeVersion ? { ...ver, text: editText, label: `${ver.label} (edited)` } : ver)));
    setEditing(false);
  };

  // Ctrl/⌘ + Enter generates from anywhere on the page
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        generate();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const selectedOptions = Object.entries(options).filter(([, v]) => v);
  const meta = current?.meta;

  return (
    <div className="container py-6 lg:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <h1 className="text-2xl">New prompt</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Describe what you want. PromptStudio writes a prompt shaped for the tool you'll use it in.
          </p>
        </div>
        <div className="flex items-center gap-4 text-sm">
          {engine && (
            <span className="inline-flex items-center gap-2 text-muted-foreground" title={engine.fallbacks?.length ? `Falls back to ${engine.fallbacks.join(", ")}` : undefined}>
              <span className={`h-1.5 w-1.5 rounded-full ${engine.status === "online" ? "bg-success" : "bg-warning"}`} />
              {engine.status === "online" ? `${engine.provider} online` : "AI offline, using templates"}
            </span>
          )}
          {usage && <UsageMeter usage={usage} />}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] items-start">
        {/* ---------------- Composer ---------------- */}
        <section aria-labelledby="composer-title" className="panel">
          <h2 id="composer-title" className="sr-only">Prompt brief</h2>

          {/* Category */}
          <fieldset className="p-5 sm:p-6 border-b border-border">
            <legend className="field-label float-left w-full">What are you making?</legend>
            <div className="clear-both grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[...CATEGORIES, { label: "Other", icon: Shapes }].map((c) => {
                const Icon = c.icon;
                const active = categoryLabel === c.label;
                return (
                  <button
                    key={c.label}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectCategory(c.label)}
                    className={`flex items-center gap-2.5 rounded-md border px-3 py-2.5 text-left text-sm transition-colors ${
                      active
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border bg-surface hover:border-input hover:bg-surface-sunken"
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? "" : "text-muted-foreground"}`} />
                    <span className="leading-tight">{c.label}</span>
                  </button>
                );
              })}
            </div>
            {categoryLabel === "Other" && (
              <input
                className="field mt-3"
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Name it, e.g. Legal summary, Recipe, Interview questions"
                aria-label="Custom category"
                maxLength={60}
                autoFocus
              />
            )}
            {errors.category && <p className="field-error">{errors.category}</p>}
          </fieldset>

          {/* Description */}
          <div className="p-5 sm:p-6 border-b border-border">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="description" className="field-label">Describe it</label>
              {category && !description && (
                <button type="button" className="text-xs link" onClick={() => setDescription(category.example)}>
                  Use an example
                </button>
              )}
            </div>
            <textarea
              id="description"
              ref={descRef}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errors.description) setErrors((er) => ({ ...er, description: null }));
              }}
              rows={5}
              maxLength={4000}
              aria-invalid={!!errors.description}
              aria-describedby="description-hint"
              placeholder={category?.example || "What should the AI produce, for whom, and why?"}
              className="field min-h-[8.5rem]"
            />
            <div id="description-hint" className="mt-1.5 flex justify-between gap-3 text-xs text-muted-foreground">
              <span>{errors.description ? <span className="text-destructive">{errors.description}</span> : "Mention the goal, the audience and anything it must include."}</span>
              <span className="tabular-nums shrink-0">{description.length}/4000</span>
            </div>
          </div>

          {/* Target tool */}
          <fieldset className="p-5 sm:p-6 border-b border-border">
            <legend className="field-label float-left w-full">Where will you paste it?</legend>
            <div className="clear-both flex flex-wrap gap-1.5">
              {TARGETS.map((t) => (
                <button key={t.id} type="button" className="chip" aria-pressed={target === t.id} onClick={() => setTarget(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            <p className="field-hint">The prompt's format changes per tool: sections for chat models, comma-separated descriptors and parameters for Midjourney.</p>
          </fieldset>

          {/* Options */}
          {category && (
            <div className="p-5 sm:p-6 border-b border-border space-y-5">
              {Object.entries(category.options).map(([group, values]) => (
                <fieldset key={group}>
                  <legend className="mb-2 text-sm text-muted-foreground">{humanize(group)}</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {values.map((v) => (
                      <button key={v} type="button" className="chip" aria-pressed={options[group] === v} onClick={() => toggleOption(group, v)}>
                        {v}
                      </button>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          )}

          {/* Extra requirements */}
          <div className="p-5 sm:p-6 border-b border-border">
            <label htmlFor="tag-input" className="field-label">Extra requirements</label>
            <div
              className="field flex flex-wrap items-center gap-1.5 min-h-[2.5rem] py-1.5 cursor-text"
              onClick={() => tagInputRef.current?.focus()}
            >
              {tags.map((t) => (
                <span key={t} className="inline-flex items-center gap-1 rounded bg-secondary pl-2 pr-1 h-6 text-xs">
                  {t}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setTags(tags.filter((x) => x !== t));
                    }}
                    className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                    aria-label={`Remove ${t}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input
                id="tag-input"
                ref={tagInputRef}
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTag();
                  } else if (e.key === "Backspace" && !tagInput && tags.length) {
                    setTags(tags.slice(0, -1));
                  }
                }}
                onBlur={addTag}
                placeholder={tags.length ? "" : "e.g. avoid jargon, include a call to action"}
                className="flex-1 min-w-[10rem] bg-transparent text-sm outline-none placeholder:text-muted-foreground/80"
              />
            </div>
            <p className="field-hint">Press Enter to add each one.</p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-3 p-5 sm:p-6">
            <button
              type="button"
              onClick={generate}
              disabled={isGenerating || !!refining || outOfQuota}
              className="btn btn-primary btn-lg flex-1 sm:flex-none"
            >
              {isGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
              {isGenerating ? "Writing prompt…" : versions.length ? "Generate again" : "Generate prompt"}
            </button>
            <span className="hidden sm:inline-flex items-center gap-1 text-xs text-muted-foreground">
              <span className="kbd">{isMac ? "⌘" : "Ctrl"}</span>
              <span className="kbd"><CornerDownLeft className="h-3 w-3" /></span>
            </span>
            <button type="button" onClick={resetAll} className="btn btn-ghost ml-auto">
              <RotateCcw className="h-4 w-4" /> Start over
            </button>
            {outOfQuota && (
              <p className="w-full text-sm text-destructive">
                You've used all {usage.dailyLimit} prompts for today. Your limit resets at midnight UTC.
              </p>
            )}
          </div>
        </section>

        {/* ---------------- Prompt sheet ---------------- */}
        <section ref={sheetRef} aria-labelledby="sheet-title" aria-live="polite" className="lg:sticky lg:top-20 scroll-mt-20">
          {!current && !isGenerating && (
            <BriefPreview
              brief={brief}
              categoryLabel={effectiveLabel}
              description={description}
              target={TARGETS.find((t) => t.id === target)?.label}
              options={selectedOptions}
              tags={tags}
            />
          )}

          {isGenerating && (
            <div className="panel p-6" role="status">
              <h2 id="sheet-title" className="text-base flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-primary" /> Writing your prompt
              </h2>
              <div className="mt-5 space-y-2.5">
                {[92, 100, 84, 96, 70, 88, 40].map((w, i) => (
                  <div key={i} className="skeleton h-3" style={{ width: `${w}%` }} />
                ))}
              </div>
            </div>
          )}

          {current && !isGenerating && (
            <div className="panel overflow-hidden animate-pop-in">
              {/* Sheet header */}
              <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
                <h2 id="sheet-title" className="text-sm font-medium mr-auto">Your prompt</h2>
                <button type="button" onClick={() => copy()} className="btn btn-primary btn-sm">
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <div className="relative" ref={refineRef}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setRefineOpen((o) => !o)}
                    disabled={!!refining || outOfQuota}
                    aria-haspopup="menu"
                    aria-expanded={refineOpen}
                  >
                    {refining ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    {refining ? "Refining…" : "Refine"}
                    <ChevronDown className="h-3 w-3" />
                  </button>
                  {refineOpen && (
                    <div role="menu" className="absolute right-0 z-20 mt-1.5 w-48 rounded-lg border border-border bg-popover p-1 shadow-lg animate-pop-in origin-top-right">
                      {REFINES.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          role="menuitem"
                          onClick={() => refine(r.id)}
                          className="w-full rounded-md px-2.5 py-2 text-left text-sm hover:bg-secondary"
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm btn-icon"
                  aria-label={editing ? "Cancel editing" : "Edit prompt"}
                  title={editing ? "Cancel editing" : "Edit"}
                  onClick={() => {
                    setEditText(current.text);
                    setEditing((e) => !e);
                  }}
                >
                  {editing ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                </button>
              </div>

              {/* Versions */}
              {versions.length > 1 && (
                <div className="flex gap-1 overflow-x-auto scrollbar-none border-b border-border px-3 py-2" role="tablist" aria-label="Prompt versions">
                  {versions.map((v, i) => (
                    <button
                      key={`${v.id}-${i}`}
                      type="button"
                      role="tab"
                      aria-selected={i === activeVersion}
                      onClick={() => {
                        setActiveVersion(i);
                        setEditing(false);
                      }}
                      className={`shrink-0 rounded-md px-2.5 h-7 text-xs transition-colors ${
                        i === activeVersion ? "bg-secondary text-foreground font-medium" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      v{i + 1} {v.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Body */}
              <div className="bg-surface-sunken/60">
                {editing ? (
                  <div className="p-4">
                    <textarea
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      className="field prompt-text min-h-[18rem]"
                      aria-label="Edit prompt"
                      autoFocus
                    />
                    <div className="mt-3 flex justify-end gap-2">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
                      <button type="button" className="btn btn-primary btn-sm" onClick={saveEdit}>Save edit</button>
                    </div>
                  </div>
                ) : (
                  <div className="prompt-text max-h-[60vh] overflow-y-auto px-5 py-4">{current.text}</div>
                )}
              </div>

              {/* Footer meta */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                {meta?.provider && (
                  <span title={meta.model}>
                    {meta.provider === "offline" ? "Template (AI unavailable)" : `${PROVIDER_NAMES[meta.provider] || meta.provider}`}
                    {meta.model && meta.provider !== "offline" && <span className="font-mono text-2xs ml-1.5 opacity-80">{meta.model}</span>}
                  </span>
                )}
                {meta?.tokens > 0 && <span className="tabular-nums">{meta.tokens} tokens</span>}
                {meta?.latencyMs > 0 && <span className="tabular-nums">{(meta.latencyMs / 1000).toFixed(1)} s</span>}
                <span className="tabular-nums">{current.text.length} characters</span>
                <span className="ml-auto flex items-center gap-3">
                  {OPEN_IN[target] && (
                    <a href={OPEN_IN[target].url(current.text)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 link">
                      {OPEN_IN[target].label} <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <Link to="/history" className="inline-flex items-center gap-1 link">
                    <Library className="h-3 w-3" /> Saved to library
                  </Link>
                </span>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Pieces                                                              */
/* ------------------------------------------------------------------ */

const UsageMeter = ({ usage }) => {
  const pct = Math.min(100, Math.round((usage.todaysUsage / Math.max(1, usage.dailyLimit)) * 100));
  const tone = usage.remainingToday === 0 ? "bg-destructive" : usage.remainingToday <= 2 ? "bg-warning" : "bg-primary";
  return (
    <div className="flex items-center gap-2.5" title={`${usage.remainingToday} left today`}>
      <div
        className="h-1.5 w-20 overflow-hidden rounded-full bg-secondary"
        role="meter"
        aria-label="Prompts used today"
        aria-valuemin={0}
        aria-valuemax={usage.dailyLimit}
        aria-valuenow={usage.todaysUsage}
      >
        <div className={`h-full ${tone} transition-[width] duration-500`} style={{ width: `${pct}%` }} />
      </div>
      <span className="tabular-nums text-muted-foreground">
        <span className="text-foreground font-medium">{usage.todaysUsage}</span>/{usage.dailyLimit} today
      </span>
    </div>
  );
};

const BriefPreview = ({ brief, categoryLabel, description, target, options, tags }) => {
  const rows = [
    { k: "Making", v: categoryLabel },
    { k: "Brief", v: description.trim() },
    { k: "For", v: target },
    { k: "Options", v: options.map(([, v]) => v).join(", ") },
    { k: "Must", v: tags.join("; ") },
  ];
  const level = brief.score >= 80 ? "Strong" : brief.score >= 50 ? "Good" : brief.score > 0 ? "Thin" : "Empty";
  const tone = brief.score >= 80 ? "bg-success" : brief.score >= 50 ? "bg-primary" : "bg-warning";

  return (
    <div className="panel">
      <div className="border-b border-border px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="sheet-title" className="text-sm font-medium">Brief strength</h2>
          <span className="text-sm tabular-nums">
            <span className="font-medium">{level}</span>
            <span className="text-muted-foreground"> {brief.score}/100</span>
          </span>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
          <div className={`h-full ${tone} transition-[width] duration-500 ease-out`} style={{ width: `${brief.score}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {brief.next ? `Next: ${brief.next.toLowerCase()}.` : "This brief has everything it needs. Generate when ready."}
        </p>
      </div>
      <dl className="px-5 py-4 space-y-3 bg-dotgrid">
        {rows.map((r) => (
          <div key={r.k} className="grid grid-cols-[4.5rem_1fr] gap-3 text-sm">
            <dt className="text-muted-foreground">{r.k}</dt>
            <dd className={r.v ? "prompt-text !text-sm !leading-6" : "text-muted-foreground/60"}>{r.v || "—"}</dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
        Your generated prompt appears here and is saved to your library automatically.
      </p>
    </div>
  );
};

export default Generator;
