import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/authContext";
import { FullPageSpinner } from "./ProtectedRoutes";

// Client-side gate only; every /api/admin route is also enforced on the server.
const AdminRoute = ({ children }) => {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user?.role !== "admin") return <Navigate to="/generator" replace />;

  return children;
};

export default AdminRoute;
