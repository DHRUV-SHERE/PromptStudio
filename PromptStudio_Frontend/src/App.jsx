import "./App.css";
import { useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider } from "./context/authContext.jsx";
import { ToastProvider } from "./context/toastContext.jsx";
import ProtectedRoute from "./components/ProtectedRoutes.jsx";
import AdminRoute from "./components/AdminRoute.jsx";
import CommandPalette from "./components/CommandPalette.jsx";
import Layout from "./Layout/Layout";
import Login from "./pages/Login.jsx";
import Signup from "./pages/Singup.jsx";
import HomePage from "./pages/Home";
import About from "./pages/About";
import Contact from "./pages/Contact";
import Generator from "./pages/Generator.jsx";
import Profile from "./pages/Profile.jsx";
import History from "./pages/History.jsx";
import Admin from "./pages/Admin.jsx";

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Router>
          <ScrollToTop />
          <CommandPalette />
          <Routes>
            {/* Auth screens (no chrome) */}
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />

            {/* Signed-in app */}
            <Route element={<ProtectedRoute><Layout hideFooter /></ProtectedRoute>}>
              <Route path="/generator" element={<Generator />} />
              <Route path="/history" element={<History />} />
              <Route path="/profile" element={<Profile />} />
            </Route>

            {/* Admin console */}
            <Route element={<AdminRoute><Layout hideFooter /></AdminRoute>}>
              <Route path="/admin" element={<Admin />} />
            </Route>

            {/* Public pages */}
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/home" element={<Navigate to="/" replace />} />
              <Route path="/about" element={<About />} />
              <Route path="/contact" element={<Contact />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
