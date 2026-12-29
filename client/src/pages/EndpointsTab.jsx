import { useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { api, mockBase } from '../api';
import { Empty, MethodBadge, Modal, Notice, Spinner, timeAgo } from '../components/ui';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

export default function EndpointsTab() {
  const { project, reload } = useOutletContext();
  const navigate = useNavigate();
  const [endpoints, setEndpoints] = useState(null);
  const [error, setError] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ method: 'GET', path: '/', description: '' });
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    api.get(`/api/projects/${project._id}/endpoints`).then((d) => setEndpoints(d.endpoints)).catch((e) => setError(e.message));
  }, [project._id]);

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const d = await api.post(`/api/projects/${project._id}/endpoints`, form);
      reload?.();
      navigate(`/projects/${project._id}/endpoints/${d.endpoint._id}`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const copy = async (ep) => {
    await navigator.clipboard?.writeText(mockBase(project.slug) + ep.path);
    setCopiedId(ep._id);
    setTimeout(() => setCopiedId(null), 1200);
  };

  return (
    <section>
      <div className="row between section-head">
        <div>
          <h3>Endpoints</h3>
          <p className="muted small">Click an endpoint to edit responses, check its contract, or try it live.</p>
        </div>
        <button className="btn primary" onClick={() => setShowNew(true)}>
          New endpoint
        </button>
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {!endpoints ? (
        <Spinner />
      ) : endpoints.length === 0 ? (
        <div className="card">
          <Empty title="No endpoints yet" action={<button className="btn primary" onClick={() => setShowNew(true)}>Add an endpoint</button>}>
            Add a route such as <code>GET /users/:id</code>. The mock starts serving it straight away.
          </Empty>
        </div>
      ) : (
        <div className="endpoint-list">
          {endpoints.map((ep) => {
            const active = ep.responses[ep.activeResponse] || ep.responses[0];
            const learned = !!(ep.contract?.request || ep.contract?.response);
            return (
              <div className={`card endpoint-row ${ep.enabled ? '' : 'disabled'}`} key={ep._id}>
                <Link to={`endpoints/${ep._id}`} className="endpoint-main">
                  <MethodBadge method={ep.method} />
                  <div className="grow">
                    <code className="path-lg">{ep.path}</code>
                    <small className="muted">{ep.description || 'No description'}</small>
                  </div>
                </Link>
                <div className="endpoint-meta">
                  {active && <span className={`status ${active.status >= 400 ? 'warn' : 'ok'}`}>{active.status}</span>}
                  <span className="muted small">{active?.name}</span>
                  <span className={`pill ${learned ? 'ok' : ''}`}>{learned ? 'contract' : 'no contract'}</span>
                  <span className="muted small">{ep.requestCount} hits</span>
                  <span className="muted small">{ep.lastSample?.at ? timeAgo(ep.lastSample.at) : 'no traffic'}</span>
                  <button className="btn ghost sm" onClick={() => copy(ep)}>
                    {copiedId === ep._id ? 'Copied' : 'Copy URL'}
                  </button>
                  {!ep.enabled && <span className="pill">off</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showNew && (
        <Modal title="New endpoint" onClose={() => setShowNew(false)}>
          <form className="stack" onSubmit={create}>
            <div className="grid-2">
              <label>
                Method
                <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                  {METHODS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label>
                Path
                <input required value={form.path} onChange={(e) => setForm({ ...form, path: e.target.value })} placeholder="/users/:id" />
              </label>
            </div>
            <label>
              Description
              <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Fetch one user" />
            </label>
            {error && <Notice kind="error">{error}</Notice>}
            <div className="row end gap">
              <button type="button" className="btn ghost" onClick={() => setShowNew(false)}>
                Cancel
              </button>
              <button className="btn primary" disabled={busy}>
                {busy ? 'Adding…' : 'Add endpoint'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
