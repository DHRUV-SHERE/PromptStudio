import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileText,
  Library,
  Plus,
  RotateCw,
  Search,
  SquarePen,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { authAPI } from "../services/api";
import { useToast } from "../context/toastContext";

const PAGE_SIZE = 20;

const TARGET_NAMES = {
  any: "Any model",
  chatgpt: "ChatGPT",
  claude: "Claude",
  gemini: "Gemini",
  midjourney: "Midjourney",
  dalle: "DALL·E",
  "stable-diffusion": "Stable Diffusion",
  video: "Video model",
};

const PROVIDER_NAMES = {
  groq: "Groq",
  gemini: "Gemini",
  openai: "OpenAI",
  offline: "Template",
};

const CATEGORIES = [
  { id: "creative", label: "Creative" },
  { id: "marketing", label: "Marketing" },
  { id: "coding", label: "Coding" },
  { id: "storytelling", label: "Storytelling" },
  { id: "business", label: "Business" },
];

const capitalize = (s = "") => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
const categoryName = (p) => p?.categoryLabel || capitalize(p?.category) || "Uncategorized";
const targetName = (p) => TARGET_NAMES[p?.targetModel] || TARGET_NAMES.any;
const providerName = (p) => PROVIDER_NAMES[p?.provider] || capitalize(p?.provider);
const numberFmt = new Intl.NumberFormat();

const relativeTime = (dateString) => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  const diff = Math.max(0, Date.now() - date.getTime());
  const min = Math.floor(diff / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} d ago`;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== new Date().getFullYear() && { year: "numeric" }),
  });
};

const fullDate = (dateString) => {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

const promptOptions = (p) => {
  const out = [];
  (p?.options?.additionalDetails || []).forEach((d, i) => {
    if (d?.value) out.push({ key: `a-${i}`, name: d.type, value: d.value });
  });
  (p?.options?.customDetails || []).forEach((d, i) => {
    if (d?.value) out.push({ key: `c-${i}`, name: d.name, value: d.value });
  });
  return out;
};

const promptToMarkdown = (p) => {
  const lines = [`## ${p.input || "Untitled prompt"}`, ""];
  lines.push(`- Category: ${categoryName(p)}`);
  lines.push(`- Target tool: ${targetName(p)}`);
  if (p.provider) lines.push(`- Provider: ${providerName(p)}${p.model ? ` (${p.model})` : ""}`);
  if (p.tokens) lines.push(`- Tokens: ${p.tokens}`);
  lines.push(`- Created: ${fullDate(p.createdAt)}`);
  promptOptions(p).forEach((o) => lines.push(`- ${capitalize(o.name || "Option")}: ${o.value}`));
  lines.push("", "```text", p.generatedPrompt || "", "```", "");
  return lines.join("\n");
};

const slugify = (s = "") =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "prompt";

const downloadFile = (filename, content) => {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

const isTypingTarget = (el) => {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
};

/* ---------------------------------------------------------------- */

const Divider = () => <span aria-hidden="true" className="h-3 w-px shrink-0 bg-border" />;

const StatItem = ({ label, value }) => (
  <div className="flex min-w-0 flex-col">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="text-base font-semibold tabular-nums text-foreground">{value}</dd>
  </div>
);

const SkeletonRows = () => (
  <ul aria-hidden="true" className="divide-y divide-border">
    {Array.from({ length: 7 }).map((_, i) => (
      <li key={i} className="px-4 py-3">
        <div className="skeleton h-4 w-3/4" />
        <div className="skeleton mt-2 h-3 w-1/2" />
      </li>
    ))}
  </ul>
);

const ListRow = ({ prompt, selected, onSelect }) => (
  <li
    id={`prompt-row-${prompt._id}`}
    role="option"
    aria-selected={selected}
    onClick={() => onSelect(prompt._id, true)}
    className={`relative cursor-pointer px-4 py-3 transition-colors ${
      selected ? "bg-secondary" : "hover:bg-surface-sunken"
    }`}
  >
    {selected && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-primary" />}
    <div className="flex items-start gap-2">
      <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
        {prompt.input || "Untitled prompt"}
      </p>
      {prompt.isFavorite && (
        <Star className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-warning text-warning" aria-label="Favorite" />
      )}
    </div>
    <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span className="truncate">{categoryName(prompt)}</span>
      <Divider />
      <span className="truncate">{targetName(prompt)}</span>
      <Divider />
      <time dateTime={prompt.createdAt} className="whitespace-nowrap">
        {relativeTime(prompt.createdAt)}
      </time>
      {prompt.isEnhanced && <span className="badge badge-primary">Refined</span>}
    </div>
  </li>
);

const MetaItem = ({ label, children }) => (
  <div className="min-w-0">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="truncate text-sm text-foreground">{children}</dd>
  </div>
);

const DetailPane = ({ prompt, onToggleFavorite, onDelete, onOpenInGenerator, headingId }) => {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt.generatedPrompt || "");
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Could not copy to the clipboard", "error");
    }
  };

  const download = () => {
    downloadFile(`${slugify(prompt.input)}.md`, `# PromptStudio prompt\n\n${promptToMarkdown(prompt)}`);
  };

  const confirmDelete = async () => {
    setDeleting(true);
    const ok = await onDelete(prompt._id);
    if (!ok) {
      setDeleting(false);
      setConfirming(false);
    }
  };

  const options = promptOptions(prompt);
  const provider = providerName(prompt);

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-5">
      <h2 id={headingId} className="text-lg leading-snug break-words">
        {prompt.input || "Untitled prompt"}
      </h2>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
        <MetaItem label="Category">{categoryName(prompt)}</MetaItem>
        <MetaItem label="Target tool">{targetName(prompt)}</MetaItem>
        {provider && (
          <MetaItem label="Provider">
            {provider}
            {prompt.model && <span className="text-muted-foreground"> ({prompt.model})</span>}
          </MetaItem>
        )}
        {typeof prompt.tokens === "number" && prompt.tokens > 0 && (
          <MetaItem label="Tokens">{numberFmt.format(prompt.tokens)}</MetaItem>
        )}
        <MetaItem label="Created">
          <time dateTime={prompt.createdAt}>{fullDate(prompt.createdAt)}</time>
        </MetaItem>
        {prompt.isEnhanced && (
          <MetaItem label="Status">
            Refined{prompt.enhancementType ? ` (${prompt.enhancementType})` : ""}
          </MetaItem>
        )}
      </dl>

      {options.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-medium text-muted-foreground">Options</h3>
          <ul className="flex flex-wrap gap-1.5">
            {options.map((o) => (
              <li
                key={o.key}
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs"
              >
                {o.name && <span className="text-muted-foreground">{capitalize(o.name)}</span>}
                <span className="truncate text-foreground">{o.value}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary btn-sm" onClick={copy}>
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          aria-pressed={!!prompt.isFavorite}
          onClick={() => onToggleFavorite(prompt)}
        >
          <Star className={`h-3.5 w-3.5 ${prompt.isFavorite ? "fill-warning text-warning" : ""}`} />
          {prompt.isFavorite ? "Favorited" : "Favorite"}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onOpenInGenerator(prompt)}>
          <SquarePen className="h-3.5 w-3.5" />
          Open in generator
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-icon"
          onClick={download}
          aria-label="Download as Markdown"
          title="Download as Markdown"
        >
          <Download className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-icon hover:text-destructive"
          onClick={() => setConfirming(true)}
          aria-label="Delete prompt"
          title="Delete prompt"
          aria-expanded={confirming}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>

      {confirming && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive-soft p-3 sm:flex-row sm:items-center"
        >
          <p className="flex-1 text-sm text-foreground">Delete this prompt? This can't be undone.</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setConfirming(false)}
              disabled={deleting}
            >
              Cancel
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={confirmDelete} disabled={deleting}>
              {deleting ? "Deleting" : "Delete"}
            </button>
          </div>
        </div>
      )}

      <div className="panel-sunken p-4">
        <p className="prompt-text">{prompt.generatedPrompt}</p>
      </div>
    </article>
  );
};

/* ---------------------------------------------------------------- */

const History = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [category, setCategory] = useState("");

  const [selectedId, setSelectedId] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  const searchRef = useRef(null);
  const listRef = useRef(null);
  const requestRef = useRef(0);

  const hasFilters = !!(debouncedSearch || onlyFavorites || category);

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(
    async (page = 1) => {
      const reqId = ++requestRef.current;
      const append = page > 1;
      if (append) setLoadingMore(true);
      else {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await authAPI.getPromptHistory({
          page,
          limit: PAGE_SIZE,
          ...(category && { category }),
          ...(debouncedSearch && { search: debouncedSearch }),
          ...(onlyFavorites && { favorites: "true" }),
        });
        if (reqId !== requestRef.current) return;
        if (!res?.success) throw new Error(res?.message || "Could not load your prompts");
        const { prompts = [], pagination: pg, stats: st } = res.data || {};
        setItems((prev) => {
          if (!append) return prompts;
          const seen = new Set(prev.map((p) => p._id));
          return [...prev, ...prompts.filter((p) => !seen.has(p._id))];
        });
        if (pg) setPagination({ page: pg.page || page, pages: pg.pages || 1, total: pg.total || 0 });
        if (st) setStats(st);
      } catch (err) {
        if (reqId !== requestRef.current) return;
        const msg = err?.response?.data?.message || err?.message || "Could not load your prompts";
        if (append) showToast(msg, "error");
        else setError(msg);
      } finally {
        if (reqId === requestRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [category, debouncedSearch, onlyFavorites, showToast]
  );

  useEffect(() => {
    load(1);
  }, [load]);

  // Keep a valid selection (first item by default)
  useEffect(() => {
    if (items.length === 0) {
      setSelectedId(null);
      setSheetOpen(false);
    } else if (!items.some((p) => p._id === selectedId)) {
      setSelectedId(items[0]._id);
    }
  }, [items, selectedId]);

  const selected = useMemo(() => items.find((p) => p._id === selectedId) || null, [items, selectedId]);

  // "/" focuses search
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(document.activeElement)) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Mobile sheet: lock scroll and close on Escape
  useEffect(() => {
    if (!sheetOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && setSheetOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [sheetOpen]);

  // Close the sheet if the viewport grows to the two-pane layout
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = () => mq.matches && setSheetOpen(false);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);

  const selectPrompt = (id, fromPointer = false) => {
    setSelectedId(id);
    if (fromPointer && !window.matchMedia("(min-width: 1024px)").matches) setSheetOpen(true);
  };

  const onListKeyDown = (e) => {
    if (!items.length) return;
    const idx = Math.max(0, items.findIndex((p) => p._id === selectedId));
    let next = null;
    if (e.key === "ArrowDown") next = Math.min(items.length - 1, idx + 1);
    else if (e.key === "ArrowUp") next = Math.max(0, idx - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    else if (e.key === "Enter" && selectedId) {
      e.preventDefault();
      selectPrompt(selectedId, true);
      return;
    }
    if (next === null) return;
    e.preventDefault();
    const id = items[next]._id;
    setSelectedId(id);
    document.getElementById(`prompt-row-${id}`)?.scrollIntoView({ block: "nearest" });
  };

  const toggleFavorite = async (prompt) => {
    const nextValue = !prompt.isFavorite;
    const apply = (value) => {
      setItems((list) => list.map((p) => (p._id === prompt._id ? { ...p, isFavorite: value } : p)));
      setStats((s) => (s ? { ...s, favorites: Math.max(0, (s.favorites || 0) + (value ? 1 : -1)) } : s));
    };
    apply(nextValue);
    try {
      const res = await authAPI.toggleFavorite(prompt._id, nextValue);
      if (res && res.success === false) throw new Error(res.message);
    } catch (err) {
      apply(!nextValue);
      showToast(err?.response?.data?.message || "Could not update favorite", "error");
    }
  };

  const deletePrompt = async (id) => {
    try {
      const res = await authAPI.deletePrompt(id);
      if (res && res.success === false) throw new Error(res.message);
      const idx = items.findIndex((p) => p._id === id);
      const removed = items[idx];
      const rest = items.filter((p) => p._id !== id);
      setItems(rest);
      setSelectedId(rest[Math.min(idx, rest.length - 1)]?._id || null);
      setSheetOpen(false);
      setPagination((pg) => ({ ...pg, total: Math.max(0, pg.total - 1) }));
      setStats((s) =>
        s
          ? {
              ...s,
              totalPrompts: Math.max(0, (s.totalPrompts || 0) - 1),
              favorites: removed?.isFavorite ? Math.max(0, (s.favorites || 0) - 1) : s.favorites,
            }
          : s
      );
      showToast("Prompt deleted", "success");
      return true;
    } catch (err) {
      showToast(err?.response?.data?.message || err?.message || "Could not delete the prompt", "error");
      return false;
    }
  };

  const openInGenerator = (p) => {
    navigate("/generator", {
      state: {
        prefill: {
          description: p.input,
          categoryLabel: p.categoryLabel,
          targetModel: p.targetModel,
          prompt: p.generatedPrompt,
          promptId: p._id,
        },
      },
    });
  };

  const exportAll = () => {
    if (!items.length) return;
    const header = `# PromptStudio library\n\nExported ${fullDate(new Date().toISOString())}. ${items.length} prompt${
      items.length === 1 ? "" : "s"
    }.\n\n`;
    downloadFile(
      `promptstudio-library-${new Date().toISOString().slice(0, 10)}.md`,
      header + items.map(promptToMarkdown).join("\n---\n\n")
    );
  };

  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setOnlyFavorites(false);
    setCategory("");
  };

  const hasMore = pagination.page < pagination.pages;
  const showEmptyLibrary = !loading && !error && items.length === 0 && !hasFilters;
  const showNoResults = !loading && !error && items.length === 0 && hasFilters;

  const countLabel = loading
    ? "Loading"
    : `${numberFmt.format(pagination.total)} prompt${pagination.total === 1 ? "" : "s"}${
        items.length < pagination.total ? `, showing ${items.length}` : ""
      }`;

  return (
    <div className="container py-8 lg:py-10">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl">Prompt library</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every prompt you've generated, ready to copy, refine or reuse.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={exportAll}
            disabled={!items.length}
          >
            <Download className="h-4 w-4" />
            Export all
          </button>
          <Link to="/generator" className="btn btn-primary">
            <Plus className="h-4 w-4" />
            New prompt
          </Link>
        </div>
      </header>

      {/* Stats strip */}
      <dl className="mt-6 grid grid-cols-2 gap-4 border-y border-border py-4 sm:flex sm:flex-wrap sm:gap-0 sm:divide-x sm:divide-border">
        {[
          { label: "Total prompts", value: stats ? numberFmt.format(stats.totalPrompts || 0) : "–" },
          {
            label: "Used today",
            value: stats ? `${stats.todaysPrompts ?? 0} / ${stats.dailyLimit ?? "–"}` : "–",
          },
          { label: "Favorites", value: stats ? numberFmt.format(stats.favorites || 0) : "–" },
          { label: "Total tokens", value: stats ? numberFmt.format(stats.totalTokens || 0) : "–" },
        ].map((s) => (
          <div key={s.label} className="sm:px-6 sm:first:pl-0">
            <StatItem label={s.label} value={s.value} />
          </div>
        ))}
      </dl>

      {/* Main */}
      {error ? (
        <div className="panel mt-6 flex flex-col items-center gap-3 px-6 py-12 text-center">
          <AlertCircle className="h-6 w-6 text-destructive" aria-hidden="true" />
          <div>
            <h2 className="text-base">Couldn't load your library</h2>
            <p className="mt-1 text-sm text-muted-foreground">{error}</p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => load(1)}>
            <RotateCw className="h-4 w-4" />
            Try again
          </button>
        </div>
      ) : showEmptyLibrary ? (
        <div className="panel mt-6 flex flex-col items-center gap-3 px-6 py-14 text-center">
          <Library className="h-6 w-6 text-muted-foreground" aria-hidden="true" />
          <div>
            <h2 className="text-base">Your library is empty</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Prompts you generate are saved here automatically.
            </p>
          </div>
          <Link to="/generator" className="btn btn-primary">
            Write your first prompt
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
          {/* List pane */}
          <section aria-label="Prompts" className="panel min-w-0 overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-border p-3">
              <div className="relative">
                <label htmlFor="library-search" className="sr-only">
                  Search prompts
                </label>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  id="library-search"
                  ref={searchRef}
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && search) {
                      e.preventDefault();
                      setSearch("");
                    } else if (e.key === "ArrowDown" && items.length) {
                      e.preventDefault();
                      listRef.current?.focus();
                    }
                  }}
                  placeholder="Search prompts"
                  className="field pl-9 pr-10"
                  autoComplete="off"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      searchRef.current?.focus();
                    }}
                    className="btn btn-ghost btn-icon absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <span className="kbd pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 sm:inline-flex">
                    /
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Show" className="flex gap-1.5">
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={!onlyFavorites}
                    onClick={() => setOnlyFavorites(false)}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    className="chip"
                    aria-pressed={onlyFavorites}
                    onClick={() => setOnlyFavorites(true)}
                  >
                    <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    Favorites
                  </button>
                </div>
                <label htmlFor="library-category" className="sr-only">
                  Category
                </label>
                <select
                  id="library-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="field h-8 w-auto min-w-0 flex-1 py-0 sm:flex-none"
                >
                  <option value="">All categories</option>
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <p className="text-xs text-muted-foreground" aria-live="polite">
                {countLabel}
              </p>
            </div>

            {loading ? (
              <SkeletonRows />
            ) : showNoResults ? (
              <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
                <p className="text-sm text-muted-foreground">No prompts match these filters.</p>
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            ) : (
              <>
                <ul
                  ref={listRef}
                  role="listbox"
                  tabIndex={0}
                  aria-label="Saved prompts"
                  aria-activedescendant={selectedId ? `prompt-row-${selectedId}` : undefined}
                  onKeyDown={onListKeyDown}
                  className="divide-y divide-border outline-none focus-visible:shadow-focus lg:max-h-[calc(100vh-18rem)] lg:overflow-y-auto"
                >
                  {items.map((p) => (
                    <ListRow key={p._id} prompt={p} selected={p._id === selectedId} onSelect={selectPrompt} />
                  ))}
                </ul>
                {hasMore && (
                  <div className="border-t border-border p-3">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm w-full"
                      onClick={() => load(pagination.page + 1)}
                      disabled={loadingMore}
                    >
                      {loadingMore ? "Loading" : "Load more"}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Detail pane (desktop) */}
          <section aria-label="Prompt details" className="hidden min-w-0 lg:sticky lg:top-20 lg:block">
            {loading ? (
              <div className="panel p-6" aria-hidden="true">
                <div className="skeleton h-5 w-2/3" />
                <div className="skeleton mt-4 h-3 w-1/2" />
                <div className="skeleton mt-6 h-48 w-full" />
              </div>
            ) : selected ? (
              <div className="panel max-h-[calc(100vh-6rem)] overflow-y-auto p-6">
                <DetailPane
                  key={selected._id}
                  prompt={selected}
                  headingId="prompt-detail-heading"
                  onToggleFavorite={toggleFavorite}
                  onDelete={deletePrompt}
                  onOpenInGenerator={openInGenerator}
                />
              </div>
            ) : (
              <div className="panel flex flex-col items-center gap-2 px-6 py-16 text-center">
                <FileText className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">Select a prompt to see it here.</p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Detail sheet (mobile) */}
      {sheetOpen && selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="prompt-sheet-heading"
          className="fixed inset-0 z-[60] flex flex-col bg-background lg:hidden"
        >
          <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSheetOpen(false)}
              autoFocus
            >
              <ArrowLeft className="h-4 w-4" />
              Back to library
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-5">
            <DetailPane
              key={selected._id}
              prompt={selected}
              headingId="prompt-sheet-heading"
              onToggleFavorite={toggleFavorite}
              onDelete={deletePrompt}
              onOpenInGenerator={openInGenerator}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default History;
