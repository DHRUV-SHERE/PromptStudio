import { useEffect, useRef, useState } from "react";
import { NavLink, Link, useLocation, useNavigate } from "react-router-dom";
import { Menu, X, Moon, Sun, Search, LogOut, User, History, Shield, ChevronDown } from "lucide-react";
import { useAuth } from "../context/authContext";
import { useTheme } from "../context/ThemeContext";
import Logo from "./Logo";

const publicLinks = [
  { to: "/", label: "Home", end: true },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
];

const appLinks = [
  { to: "/generator", label: "Generator" },
  { to: "/history", label: "Library" },
  { to: "/about", label: "About" },
  { to: "/contact", label: "Contact" },
];

const navClass = ({ isActive }) =>
  `relative inline-flex h-9 items-center rounded-md px-3 text-sm transition-colors ${
    isActive ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground"
  }`;

const initials = (name = "") =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "U";

const Navigation = () => {
  const { isAuthenticated, user, logout } = useAuth();
  const { resolved, toggle } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const links = isAuthenticated ? appLinks : publicLinks;
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const esc = (e) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menuOpen]);

  const handleLogout = async () => {
    await logout();
    navigate("/");
  };

  const openPalette = () => window.dispatchEvent(new Event("ps:open-palette"));

  return (
    <header
      className={`sticky top-0 z-50 border-b bg-background/85 backdrop-blur-md transition-colors ${
        scrolled ? "border-border" : "border-transparent"
      }`}
    >
      <nav className="container flex h-14 items-center gap-6" aria-label="Main">
        <Logo />

        <div className="hidden md:flex items-center gap-0.5">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={navClass}>
              {({ isActive }) => (
                <>
                  {l.label}
                  {isActive && <span className="absolute inset-x-3 -bottom-[11px] h-0.5 rounded-full bg-primary" />}
                </>
              )}
            </NavLink>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={openPalette}
            className="hidden lg:inline-flex h-9 items-center gap-2 rounded-md border border-border bg-surface pl-3 pr-1.5 text-sm text-muted-foreground hover:border-input transition-colors"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="pr-6">Jump to…</span>
            <span className="kbd">{isMac ? "⌘" : "Ctrl"} K</span>
          </button>

          <button
            type="button"
            onClick={toggle}
            className="btn btn-ghost btn-icon"
            aria-label={resolved === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={resolved === "dark" ? "Light theme" : "Dark theme"}
          >
            {resolved === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {isAuthenticated ? (
            <div className="relative hidden md:block" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="flex h-9 items-center gap-2 rounded-md pl-1 pr-2 hover:bg-secondary transition-colors"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <span className="grid h-7 w-7 place-items-center rounded-full bg-foreground text-background text-xs font-semibold">
                  {initials(user?.name)}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 overflow-hidden rounded-lg border border-border bg-popover shadow-lg animate-pop-in origin-top-right"
                >
                  <div className="px-3.5 py-3 border-b border-border">
                    <p className="text-sm font-medium truncate">{user?.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
                  </div>
                  <div className="p-1">
                    <MenuItem to="/profile" icon={User} label="Account" />
                    <MenuItem to="/history" icon={History} label="Prompt library" />
                    {user?.role === "admin" && <MenuItem to="/admin" icon={Shield} label="Admin console" />}
                  </div>
                  <div className="p-1 border-t border-border">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground hover:bg-secondary"
                    >
                      <LogOut className="h-4 w-4 text-muted-foreground" /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="hidden md:flex items-center gap-1.5">
              <Link to="/login" className="btn btn-ghost">
                Sign in
              </Link>
              <Link to="/signup" className="btn btn-ink">
                Get started
              </Link>
            </div>
          )}

          <button
            type="button"
            className="btn btn-ghost btn-icon md:hidden"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {mobileOpen && (
        <div className="md:hidden border-t border-border bg-background animate-fade-in">
          <div className="container py-3 space-y-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  `block rounded-md px-3 py-2.5 text-[0.9375rem] ${
                    isActive ? "bg-secondary text-foreground font-medium" : "text-muted-foreground"
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
            {isAuthenticated ? (
              <>
                <div className="my-2 h-px bg-border" />
                <NavLink to="/profile" className="block rounded-md px-3 py-2.5 text-[0.9375rem] text-muted-foreground">
                  Account
                </NavLink>
                {user?.role === "admin" && (
                  <NavLink to="/admin" className="block rounded-md px-3 py-2.5 text-[0.9375rem] text-muted-foreground">
                    Admin console
                  </NavLink>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="block w-full text-left rounded-md px-3 py-2.5 text-[0.9375rem] text-muted-foreground"
                >
                  Sign out
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-2">
                <Link to="/login" className="btn btn-secondary">
                  Sign in
                </Link>
                <Link to="/signup" className="btn btn-ink">
                  Get started
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

const MenuItem = ({ to, icon: Icon, label }) => (
  <Link
    to={to}
    role="menuitem"
    className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-foreground hover:bg-secondary"
  >
    <Icon className="h-4 w-4 text-muted-foreground" />
    {label}
  </Link>
);

export default Navigation;
