import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/authContext";

export const FullPageSpinner = () => (
  <div className="min-h-screen grid place-items-center bg-background" role="status" aria-label="Loading">
    <div className="h-5 w-5 rounded-full border-2 border-border border-t-primary animate-spin" />
  </div>
);

const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner />;

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
};

export default ProtectedRoute;
