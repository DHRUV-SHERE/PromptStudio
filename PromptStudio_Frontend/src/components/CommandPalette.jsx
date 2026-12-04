import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search, Wand2, History, User, Home, Info, Mail, Shield, Moon, Sun, LogOut, CornerDownLeft,
} from "lucide-react";
import { useAuth } from "../context/authContext";
import { useTheme } from "../context/ThemeContext";

/**
 * Ctrl/⌘+K command palette for fast navigation and actions.
 * Other components can open it with: window.dispatchEvent(new Event('ps:open-palette'))
 */
const CommandPalette = () => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuth();
  const { resolved, toggle } = useTheme();

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("ps:open-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("ps:open-palette", onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const commands = useMemo(() => {
    const go = (to) => () => navigate(to);
    const list = [
      { id: "new", label: "New prompt", hint: "Open the generator", icon: Wand2, run: go("/generator"), group: "Create" },
      { id: "history", label: "Prompt library", hint: "Your saved prompts", icon: History, run: go("/history"), group: "Go to", auth: true },
      { id: "profile", label: "Account", icon: User, run: go("/profile"), group: "Go to", auth: true },
      { id: "admin", label: "Admin console", icon: Shield, run: go("/admin"), group: "Go to", admin: true },
      { id: "home", label: "Home", icon: Home, run: go("/"), group: "Go to" },
      { id: "about", label: "About", icon: Info, run: go("/about"), group: "Go to" },
      { id: "contact", label: "Contact", icon: Mail, run: go("/contact"), group: "Go to" },
      {
        id: "theme",
        label: resolved === "dark" ? "Switch to light theme" : "Switch to dark theme",
        icon: resolved === "dark" ? Sun : Moon,
        run: toggle,
        group: "Preferences",
      },
      { id: "logout", label: "Sign out", icon: LogOut, run: () => logout().then(() => navigate("/")), group: "Account", auth: true },
    ];
    return list.filter((c) => (!c.auth || isAuthenticated) && (!c.admin || user?.role === "admin"));
  }, [navigate, resolved, toggle, isAuthenticated, user, logout]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => `${c.label} ${c.hint || ""} ${c.group}`.toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => setActive(0), [query]);

  if (!open) return null;

  const run = (cmd) => {
    setOpen(false);
    cmd?.run();
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") setOpen(false);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    }
    if (e.key === "Enter") {
      e.preventDefault();
      run(filtered[active]);
    }
  };

  let lastGroup = null;

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command menu">
      <button
        type="button"
        className="absolute inset-0 bg-foreground/20 backdrop-blur-[2px] animate-fade-in cursor-default"
        aria-label="Close command menu"
        onClick={() => setOpen(false)}
      />
      <div className="relative w-full max-w-lg overflow-hidden rounded-xl border border-border bg-popover shadow-lg animate-pop-in">
        <div className="flex items-center gap-2.5 border-b border-border px-4">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search pages and actions"
            className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            aria-label="Search commands"
          />
          <span className="kbd">Esc</span>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-1.5" role="listbox">
          {filtered.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-muted-foreground">No matches for “{query}”.</li>
          )}
          {filtered.map((cmd, i) => {
            const Icon = cmd.icon;
            const header = cmd.group !== lastGroup ? cmd.group : null;
            lastGroup = cmd.group;
            return (
              <li key={cmd.id}>
                {header && <div className="px-2.5 pt-2.5 pb-1 text-2xs font-medium text-muted-foreground">{header}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => run(cmd)}
                  className={`flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm ${
                    i === active ? "bg-secondary text-foreground" : "text-foreground/90"
                  }`}
                >
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <span className="flex-1">{cmd.label}</span>
                  {cmd.hint && <span className="text-xs text-muted-foreground">{cmd.hint}</span>}
                  {i === active && <CornerDownLeft className="h-3.5 w-3.5 text-muted-foreground" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};

export default CommandPalette;
