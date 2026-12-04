import { useEffect } from "react";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

const ICONS = {
  success: <CheckCircle2 className="h-4 w-4 text-success shrink-0" />,
  error: <AlertCircle className="h-4 w-4 text-destructive shrink-0" />,
  info: <Info className="h-4 w-4 text-primary shrink-0" />,
};

const Toast = ({ message, type = "success", onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, type === "error" ? 5000 : 3200);
    return () => clearTimeout(timer);
  }, [onClose, type]);

  return (
    <div
      role={type === "error" ? "alert" : "status"}
      className="pointer-events-auto w-full sm:w-auto sm:min-w-[280px] max-w-sm flex items-start gap-2.5 rounded-lg border border-border bg-popover text-popover-foreground px-3.5 py-3 shadow-lg animate-rise-in"
    >
      <span className="mt-0.5">{ICONS[type] || ICONS.info}</span>
      <p className="flex-1 text-sm leading-snug">{message}</p>
      <button
        type="button"
        onClick={onClose}
        className="-mr-1 -mt-0.5 rounded p-1 text-muted-foreground hover:text-foreground hover:bg-secondary"
        aria-label="Dismiss notification"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};

export default Toast;
