import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { Empty, Modal, Notice, Spinner } from '../components/ui';

export default function Projects() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState(null);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/api/projects').then((d) => setProjects(d.projects)).catch((e) => setError(e.message));
  }, []);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const d = await api.post('/api/projects', form);
      navigate(`/projects/${d.project._id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="fade-in">
      <header className="page-head">
        <div>
          <h1>Projects</h1>
          <p className="muted">Each project is a mock service with its own public base URL.</p>
        </div>
        <button className="btn primary" onClick={() => setShowNew(true)}>
          New project
        </button>
      </header>

      {error && <Notice kind="error">{error}</Notice>}
      {!projects ? (
        <Spinner />
      ) : projects.length === 0 ? (
        <div className="card">
          <Empty title="No projects yet" action={<button className="btn primary" onClick={() => setShowNew(true)}>Create your first project</button>}>
            A project holds endpoints, traffic, and drift history for one API you are mocking.
          </Empty>
        </div>
      ) : (
        <div className="project-grid wide">
          {projects.map((p) => (
            <Link to={`/projects/${p._id}`} key={p._id} className="card project-card">
              <strong>{p.name}</strong>
              <p className="muted">{p.description || 'No description yet.'}</p>
              <code className="small muted">/mock/{p.slug}</code>
              <div className="meta">
                <span>{p.endpointCount} endpoints</span>
                {p.errorRate > 0 && <span>{p.errorRate}% chaos</span>}
                {p.baseDelayMs > 0 && <span>{p.baseDelayMs}ms base delay</span>}
              </div>
            </Link>
          ))}
        </div>
      )}

      {showNew && (
        <Modal title="New project" onClose={() => setShowNew(false)}>
          <form className="stack" onSubmit={create}>
            <label>
              Name
              <input autoFocus required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Billing API" />
            </label>
            <label>
              Description
              <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What this mock stands in for" />
            </label>
            {error && <Notice kind="error">{error}</Notice>}
            <div className="row end gap">
              <button type="button" className="btn ghost" onClick={() => setShowNew(false)}>
                Cancel
              </button>
              <button className="btn primary" disabled={busy}>
                {busy ? 'Creating…' : 'Create project'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
