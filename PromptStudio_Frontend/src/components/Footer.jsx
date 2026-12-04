import { Link } from "react-router-dom";
import Logo from "./Logo";

const columns = [
  {
    title: "Product",
    links: [
      { to: "/generator", label: "Generator" },
      { to: "/history", label: "Prompt library" },
    ],
  },
  {
    title: "Company",
    links: [
      { to: "/about", label: "About" },
      { to: "/contact", label: "Contact" },
    ],
  },
];

const Footer = () => (
  <footer className="border-t border-border bg-background">
    <div className="container py-12 grid gap-10 sm:grid-cols-[1.5fr_1fr_1fr]">
      <div className="max-w-xs">
        <Logo />
        <p className="mt-3 text-sm text-muted-foreground">
          Turn a rough idea into a precise prompt for ChatGPT, Claude, Gemini, Midjourney and more.
        </p>
      </div>
      {columns.map((col) => (
        <div key={col.title}>
          <h3 className="text-sm font-medium text-foreground">{col.title}</h3>
          <ul className="mt-3 space-y-2">
            {col.links.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
    <div className="border-t border-border">
      <div className="container flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between py-5 text-xs text-muted-foreground">
        <p>
          © {new Date().getFullYear()} PromptStudio. Built by{" "}
          <a
            href="https://portfolio-dhruvshere.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground hover:text-primary transition-colors"
          >
            Dhruv Shere
          </a>
          .
        </p>
        <p>
          Press <span className="kbd">Ctrl</span> <span className="kbd">K</span> anywhere to jump around.
        </p>
      </div>
    </div>
  </footer>
);

export default Footer;
