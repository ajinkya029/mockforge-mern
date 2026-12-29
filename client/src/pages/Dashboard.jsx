import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import { Empty, Notice, SeverityBadge, Spinner, timeAgo } from '../components/ui';

export default function Dashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/api/projects/overview').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return <Spinner />;

  const greeting = new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening';
  const { totals, projects, recentDrift } = data;

  return (
    <div className="fade-in">
      <header className="page-head">
        <div>
          <h1>
            {greeting}, {user.name.split(' ')[0]}
          </h1>
          <p className="muted">
            {totals.openDrift
              ? `${totals.openDrift} drift ${totals.openDrift === 1 ? 'issue needs' : 'issues need'} your attention.`
              : 'All contracts are holding. Nothing has drifted.'}
          </p>
        </div>
        <Link className="btn primary" to="/projects">
          New project
        </Link>
      </header>

      <div className="stats">
        <Stat label="Projects" value={totals.projects} />
        <Stat label="Endpoints" value={totals.endpoints} />
        <Stat label="Requests, last 24h" value={totals.requests24h.toLocaleString()} />
        <Stat label="Open drift" value={totals.openDrift} tone={totals.openDrift ? 'warn' : 'ok'} />
      </div>

      {projects.length === 0 ? (
        <div className="card">
          <Empty title="No projects yet">
            Create a project to get a public mock URL, or run <code>npm run seed</code> to load the Acme demo.
          </Empty>
        </div>
      ) : (
        <div className="split">
          <section>
            <h3 className="section-title">Projects</h3>
            <div className="project-grid">
              {projects.map((p) => (
                <Link to={`/projects/${p._id}`} key={p._id} className="card project-card">
                  <div className="row between">
                    <strong>{p.name}</strong>
                    {p.openDrift > 0 && <span className="pill warn">{p.openDrift} drift</span>}
                  </div>
                  <code className="muted small">/mock/{p.slug}</code>
                  <div className="meta">
                    <span>{p.endpoints} endpoints</span>
                    <span>{p.requests24h} req / 24h</span>
                    <span>{p.errors24h} errors</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <section>
            <h3 className="section-title">Recent drift</h3>
            <div className="card flush">
              {recentDrift.length === 0 ? (
                <div className="pad">
                  <Empty title="No open drift">Live payloads match every contract.</Empty>
                </div>
              ) : (
                recentDrift.map((ev) => (
                  <Link to={`/projects/${ev.project}/drift`} className="feed-row" key={ev._id}>
                    <SeverityBadge level={ev.severity} />
                    <div className="grow">
                      <div className="row gap wrap">
                        <code className="path">{ev.jsonPath}</code>
                        <span className="muted small">{ev.kind.replace(/_/g, ' ')}</span>
                      </div>
                      <small className="muted">
                        {ev.projectName} · {ev.method} {ev.path} · {timeAgo(ev.lastSeenAt)}
                      </small>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div className={`stat ${tone || ''}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}
