import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { X } from "lucide-react";
import Navigation from "../components/Navigation";
import Footer from "../components/Footer";
import { authAPI } from "../services/api";

// Platform-wide announcement set by an admin in the console.
const AnnouncementBar = () => {
  const [text, setText] = useState("");
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let cancelled = false;
    authAPI
      .getStatus()
      .then((res) => {
        if (cancelled) return;
        const msg = res?.data?.announcement || "";
        let dismissed = "";
        try {
          dismissed = sessionStorage.getItem("ps-announcement-dismissed") || "";
        } catch {
          /* storage unavailable */
        }
        setText(msg);
        setHidden(!msg || dismissed === msg);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!text || hidden) return null;

  return (
    <div className="bg-foreground text-background">
      <div className="container flex items-center gap-3 py-2 text-sm">
        <p className="flex-1">{text}</p>
        <button
          type="button"
          onClick={() => {
            setHidden(true);
            try {
              sessionStorage.setItem("ps-announcement-dismissed", text);
            } catch {
              /* storage unavailable */
            }
          }}
          className="rounded p-1 opacity-70 hover:opacity-100"
          aria-label="Dismiss announcement"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

const Layout = ({ hideFooter = false }) => (
  <div className="flex min-h-screen flex-col">
    <AnnouncementBar />
    <Navigation />
    <main id="main-content" className="flex-1">
      <Outlet />
    </main>
    {!hideFooter && <Footer />}
  </div>
);

export default Layout;
