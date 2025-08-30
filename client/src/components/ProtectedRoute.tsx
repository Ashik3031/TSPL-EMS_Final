import { useEffect } from "react";
import { useLocation } from "wouter";
import { useDispatch, useSelector } from "react-redux";
import { useQuery } from "@tanstack/react-query";
import { RootState } from "@/store/store";
import { setUser, clearUser, setLoading } from "@/store/authSlice";
import { getCurrentUser } from "@/services/api";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: "ADMIN" | "TL" | "AGENT";
}

export default function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const [, setLocation] = useLocation();
  const dispatch = useDispatch();
  const { user, isAuthenticated, loading } = useSelector((state: RootState) => state.auth);

  const { data, error, isLoading } = useQuery({
    queryKey: ["/api/v1/auth/me"],
    queryFn: getCurrentUser,
    retry: false,
    enabled: !isAuthenticated,
  });

  useEffect(() => {
    if (data?.user) {
      dispatch(setUser(data.user));
    } else if (error) {
      dispatch(clearUser());
      setLocation("/login");
    }
  }, [data, error, dispatch, setLocation]);

  useEffect(() => {
    if (!loading && !isLoading) {
      dispatch(setLoading(false));
    }
  }, [loading, isLoading, dispatch]);

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      setLocation("/login");
    }
  }, [loading, isAuthenticated, setLocation]);

  useEffect(() => {
    if (requiredRole && user && user.role !== requiredRole) {
      // Redirect based on user role
      switch (user.role) {
        case "ADMIN":
          setLocation("/admin");
          break;
        case "TL":
          setLocation("/tl");
          break;
        default:
          setLocation("/login");
      }
    }
  }, [requiredRole, user, setLocation]);

  if (loading || isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!isAuthenticated || (requiredRole && user?.role !== requiredRole)) {
    return null;
  }

  return <>{children}</>;
}
