import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth';

function Mark() {
  return (
    <svg className="mark" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5 20.5 7.3v9.4L12 21.5 3.5 16.7V7.3z" />
      <path d="M12 8v8M8.5 10l7 4" />
    </svg>
  );
}

export function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="splash">
        <Mark />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

export function Shell() {
  const { user, logout } = useAuth();
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <Mark />
          <div>
            <strong>MockForge</strong>
            <small>Live API mocks</small>
          </div>
        </div>

        <nav className="nav">
          <NavLink to="/" end>
            Overview
          </NavLink>
          <NavLink to="/projects">Projects</NavLink>
        </nav>

        <div className="sidebar-foot">
          <div className="avatar">{user.name.charAt(0).toUpperCase()}</div>
          <div className="grow who">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>
          <button className="btn ghost sm" onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="main">
        <Outlet />
      </main>
    </div>
  );
}
