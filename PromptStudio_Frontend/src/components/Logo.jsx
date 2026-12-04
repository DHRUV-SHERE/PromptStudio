import { Link } from "react-router-dom";

/**
 * Brand mark + wordmark. The mark image lives in /public/logo-mark.png (also used for the favicon).
 */
export const LogoMark = ({ size = 28, className = "" }) => (
  <img
    src="/logo-mark.png"
    width={size}
    height={size}
    alt=""
    aria-hidden="true"
    className={`shrink-0 rounded-[22%] ${className}`}
    draggable="false"
  />
);

const Logo = ({ to = "/", size = 28, showWordmark = true, className = "" }) => (
  <Link to={to} className={`inline-flex items-center gap-2.5 rounded-md ${className}`} aria-label="PromptStudio home">
    <LogoMark size={size} />
    {showWordmark && (
      <span className="text-[1.0625rem] font-semibold tracking-[-0.02em] text-foreground">
        Prompt<span className="text-muted-foreground font-medium">Studio</span>
      </span>
    )}
  </Link>
);

export default Logo;
