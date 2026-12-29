import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useParams } from 'react-router-dom';
import { api, mockBase } from '../api';
import { Notice, Spinner } from '../components/ui';

function Metric({ label, value, tone }) {
  return (
    <div className={`metric ${tone || ''}`}>
      <span className="metric-value">{value}</span>
      <span className="metric-label">{label}</span>
    </div>
  );
}

function Sparkline({ series }) {
  if (!series.length) return null;
  const max = Math.max(...series.map((s) => s.count), 1);
  return (
    <div className="spark" aria-label="Requests per hour, last 24 hours">
      {series.map((s) => (
        <div
          key={s.hour}
          className={`spark-bar ${s.errors ? 'has-err' : ''}`}
          style={{ height: `${Math.max(6, (s.count / max) * 100)}%` }}
          title={`${s.hour} · ${s.count} requests${s.errors ? `, ${s.errors} errors` : ''}`}
        />
      ))}
    </div>
  );
}

export default function ProjectLayout() {
  const { id } = useParams();
  const [project, setProject] = useState(null);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([api.get(`/api/projects/${id}`), api.get(`/api/projects/${id}/stats`)]);
      setProject(p.project);
      setStats(s);
    } catch (e) {
      setError(e.message);
    }
  }, [id]);

  useEffect(() => {
    load();
    const t = setInterval(() => {
      api.get(`/api/projects/${id}/stats`).then(setStats).catch(() => {});
    }, 10000);
    return () => clearInterval(t);
  }, [id, load]);

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!project) return <Spinner />;

  const base = mockBase(project.slug);
  const copy = async () => {
    await navigator.clipboard?.writeText(base);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="fade-in">
      <header className="project-head card">
        <div className="grow">
          <h1>{project.name}</h1>
          <p className="muted">{project.description || 'No description'}</p>
          <div className="base-url">
            <span className="muted small">Base URL</span>
            <code>{base}</code>
            <button className="btn ghost sm" onClick={copy}>
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
        <div className="metrics">
          <Metric label="Requests, 24h" value={stats?.requests ?? '–'} />
          <Metric label="Error rate" value={stats ? `${stats.errorRate}%` : '–'} tone={stats?.errorRate > 5 ? 'bad' : ''} />
          <Metric label="Avg latency" value={stats ? `${stats.avgLatency}ms` : '–'} />
          <Metric label="Open drift" value={stats?.openDrift ?? '–'} tone={stats?.openDrift ? 'warn' : 'ok'} />
        </div>
      </header>

      {stats && <Sparkline series={stats.series} />}

      <nav className="tabs" aria-label="Project sections">
        <NavLink to="." end>
          Endpoints <span className="count">{stats?.endpoints ?? ''}</span>
        </NavLink>
        <NavLink to="live">Live traffic</NavLink>
        <NavLink to="drift">
          Drift {stats?.openDrift > 0 && <span className="dot-warn" aria-label="open drift" />}
        </NavLink>
        <NavLink to="settings">Settings</NavLink>
      </nav>

      <Outlet context={{ project, reload: load, stats }} />
    </div>
  );
}
