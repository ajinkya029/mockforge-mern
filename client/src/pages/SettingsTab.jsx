import { useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { api } from '../api';
import { Notice } from '../components/ui';

export default function SettingsTab() {
  const { project, reload } = useOutletContext();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: project.name,
    description: project.description || '',
    baseDelayMs: project.baseDelayMs,
    errorRate: project.errorRate,
    upstreamUrl: project.upstreamUrl || '',
  });
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await api.patch(`/api/projects/${project._id}`, {
        ...form,
        baseDelayMs: Number(form.baseDelayMs),
        errorRate: Number(form.errorRate),
      });
      setNotice({ kind: 'success', text: 'Settings saved.' });
      reload?.();
    } catch (err) {
      setNotice({ kind: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${project.name}" with all endpoints, traffic and drift history? This cannot be undone.`)) return;
    await api.del(`/api/projects/${project._id}`);
    navigate('/projects');
  };

  return (
    <div className="fade-in settings">
      <form className="card stack" onSubmit={save}>
        <h3>General</h3>
        <label>
          Name
          <input value={form.name} onChange={set('name')} required />
        </label>
        <label>
          Description
          <textarea rows={2} value={form.description} onChange={set('description')} />
        </label>
        <label>
          Upstream URL
          <input value={form.upstreamUrl} onChange={set('upstreamUrl')} placeholder="https://staging.api.example.com" />
          <small className="muted">Used by the probe to compare the real service against your mock contracts.</small>
        </label>

        <h3 className="mt">Chaos and latency</h3>
        <label>
          Base delay: <b>{form.baseDelayMs} ms</b>
          <input type="range" min="0" max="5000" step="10" value={form.baseDelayMs} onChange={set('baseDelayMs')} />
          <small className="muted">Added to every mock response, so your frontend can test loading states.</small>
        </label>
        <label>
          Failure rate: <b>{form.errorRate}%</b>
          <input type="range" min="0" max="100" step="1" value={form.errorRate} onChange={set('errorRate')} />
          <small className="muted">Randomly returns 500 to test retries and error screens.</small>
        </label>

        {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
        <div className="row end">
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save settings'}
          </button>
        </div>
      </form>

      <div className="card danger-zone">
        <div className="grow">
          <h3>Delete project</h3>
          <p className="muted small">Removes every endpoint, request log, and drift event in this project.</p>
        </div>
        <button className="btn danger" onClick={remove}>
          Delete project
        </button>
      </div>
    </div>
  );
}
