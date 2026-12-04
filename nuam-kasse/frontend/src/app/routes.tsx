import { UsersRound } from "lucide-react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "./AuthContext";

function LoadingScreen() {
  return (
    <main className="auth-screen">
      <div className="auth-panel">
        <p className="home-header__eyebrow">Nuam Kasse</p>
        <h1>Sitzung wird geprüft</h1>
      </div>
    </main>
  );
}

export function ProtectedRoute() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.isLoading) {
    return <LoadingScreen />;
  }

  if (!auth.isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (auth.user?.must_change_password && location.pathname !== "/change-password") {
    return <Navigate to="/change-password" replace />;
  }

  return <Outlet />;
}

export function BookHome({ children }: { children: React.ReactNode }) {
  const { user, refreshUser } = useAuth();
  if (user?.cashbook_id !== null) return children;
  return (
    <main className="unlinked-book app-card">
      <UsersRound aria-hidden="true" size={48} />
      <h1>Angemeldet, aber noch keine Kasse</h1>
      <p>Bitte die Person, die eure Kasse verwaltet, unter „Kasse teilen“ dein Konto „{user.username}“ hinzuzufügen. Danach hier neu laden.</p>
      <button className="primary-action" onClick={() => void refreshUser()} type="button">Neu laden</button>
      <Link className="secondary-action" to="/cashbooks">Meine Kassen</Link>
    </main>
  );
}

export function PublicOnlyRoute() {
  const auth = useAuth();
  const location = useLocation();
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || "/";

  if (auth.isLoading) {
    return <LoadingScreen />;
  }

  if (auth.isAuthenticated) {
    return <Navigate to={auth.user?.must_change_password ? "/change-password" : from} replace />;
  }

  return <Outlet />;
}

export function CashbookAdminRoute() {
  const { user } = useAuth();
  return user?.cashbook_role === "admin" ? <Outlet /> : <Navigate to="/settings" replace />;
}

export function AdminRoute() {
  const auth = useAuth();

  if (auth.user?.role !== "admin") {
    return <Navigate to="/settings" replace />;
  }

  return <Outlet />;
}
