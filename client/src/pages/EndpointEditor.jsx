import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { api, mockBase } from '../api';
import { DriftRow, MethodBadge, Notice, Spinner, StatusBadge, timeAgo } from '../components/ui';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
const pretty = (v) => JSON.stringify(v ?? null, null, 2);

function parseJson(text, label) {
  try {
    return JSON.parse(text || 'null');
  } catch (e) {
    throw new Error(`${label} is not valid JSON: ${e.message}`);
  }
}

export default function EndpointEditor() {
  const { id, eid } = useParams();
  const { project, reload } = useOutletContext();
  const navigate = useNavigate();

  const [ep, setEp] = useState(null);
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useState({});
  const [reqBody, setReqBody] = useState('{\n  "customerId": "cus_1"\n}');
  const [sent, setSent] = useState(null);
  const [contractText, setContractText] = useState('');
  const [probeUrl, setProbeUrl] = useState('');
  const [probe, setProbe] = useState(null);

  const loadAll = useCallback(
    async (resetDraft = true) => {
      const d = await api.get(`/api/endpoints/${eid}`);
      const e = d.endpoint;
      setEp(e);
      setContractText(pretty(e.contract));
      if (resetDraft) {
        setDraft({
          method: e.method,
          path: e.path,
          description: e.description,
          enabled: e.enabled,
          activeResponse: e.activeResponse,
          responses: e.responses.map((r) => ({
            ...r,
            bodyText: pretty(r.body),
            headersText: pretty(r.headers || {}),
          })),
        });
      }
    },
    [eid]
  );

  useEffect(() => {
    loadAll().catch((e) => setNotice({ kind: 'error', text: e.message }));
  }, [loadAll]);

  if (!ep || !draft) return <Spinner />;

  const paramNames = [...draft.path.matchAll(/:(\w+)/g)].map((m) => m[1]);
  const update = (i, patch) =>
    setDraft((d) => ({ ...d, responses: d.responses.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const addResponse = () =>
    setDraft((d) => ({
      ...d,
      responses: [...d.responses, { name: 'New response', status: 200, delayMs: 0, bodyText: '{\n  "ok": true\n}', headersText: '{}' }],
    }));
  const removeResponse = (i) =>
    setDraft((d) => {
      const rs = d.responses.filter((_, j) => j !== i);
      return { ...d, responses: rs, activeResponse: Math.min(d.activeResponse, rs.length - 1) };
    });

  const save = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const responses = draft.responses.map((r) => ({
        name: r.name,
        status: Number(r.status),
        delayMs: Number(r.delayMs) || 0,
        body: parseJson(r.bodyText, `Body of "${r.name}"`),
        headers: parseJson(r.headersText || '{}', `Headers of "${r.name}"`),
      }));
      await api.patch(`/api/endpoints/${eid}`, {
        method: draft.method,
        path: draft.path,
        description: draft.description,
        enabled: draft.enabled,
        activeResponse: draft.activeResponse,
        responses,
      });
      setNotice({ kind: 'success', text: 'Saved. The mock is serving these responses now.' });
      await loadAll(true);
      reload?.();
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    const url = mockBase(project.slug) + draft.path.replace(/:(\w+)/g, (_, k) => encodeURIComponent(params[k] || '1'));
    const started = performance.now();
    try {
      const init = { method: draft.method, headers: { 'Content-Type': 'application/json' } };
      if (!['GET', 'DELETE'].includes(draft.method)) init.body = reqBody;
      const res = await fetch(url, init);
      const text = await res.text();
      let body = text;
      try {
        body = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        /* plain text */
      }
      setSent({
        url,
        status: res.status,
        ms: Math.round(performance.now() - started),
        drift: Number(res.headers.get('X-MockForge-Drift') || 0),
        body,
      });
      loadAll(false);
    } catch (e) {
      setSent({ url, error: e.message });
    }
  };

  const learn = async () => {
    try {
      const d = await api.post(`/api/endpoints/${eid}/learn`, { target: 'both' });
      setNotice({ kind: 'success', text: `Contract learned from the last request. ${d.resolved} drift event${d.resolved === 1 ? '' : 's'} resolved.` });
      await loadAll(false);
      reload?.();
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
    }
  };

  const saveContract = async () => {
    try {
      const contract = parseJson(contractText, 'Contract');
      await api.patch(`/api/endpoints/${eid}`, { contract });
      setNotice({ kind: 'success', text: 'Contract saved. Drift is now measured against it.' });
      await loadAll(false);
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
    }
  };

  const runProbe = async () => {
    setProbe(null);
    try {
      setProbe(await api.post(`/api/endpoints/${eid}/probe`, { url: probeUrl.trim() || undefined }));
      reload?.();
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
    }
  };

  const remove = async () => {
    if (!window.confirm('Delete this endpoint along with its drift history?')) return;
    await api.del(`/api/endpoints/${eid}`);
    reload?.();
    navigate(`/projects/${id}`);
  };

  return (
    <div className="fade-in">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to={`/projects/${id}`}>Endpoints</Link>
        <span aria-hidden="true">/</span>
        <span>
          {draft.method} {draft.path}
        </span>
      </nav>

      <div className="editor-head card">
        <MethodBadge method={draft.method} />
        <code className="path-xl">{draft.path}</code>
        <div className="grow" />
        <label className="toggle">
          <input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} />
          <span className="track" aria-hidden="true" />
          Serving
        </label>
        <button className="btn danger sm" onClick={remove}>
          Delete
        </button>
        <button className="btn primary" onClick={save} disabled={busy}>
          {busy ? 'Saving…' : 'Save changes'}
        </button>
      </div>

      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}

      <div className="editor-cols">
        <section className="stack">
          <div className="card">
            <h3>Route</h3>
            <div className="grid-2">
              <label>
                Method
                <select value={draft.method} onChange={(e) => setDraft({ ...draft, method: e.target.value })}>
                  {METHODS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
              <label>
                Path
                <input value={draft.path} onChange={(e) => setDraft({ ...draft, path: e.target.value })} />
              </label>
            </div>
            <label>
              Description
              <input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </label>
          </div>

          <div className="row between section-head">
            <div>
              <h3>Responses</h3>
              <p className="muted small">The response marked Live is what the mock returns.</p>
            </div>
            <button className="btn ghost sm" onClick={addResponse}>
              Add response
            </button>
          </div>

          {draft.responses.map((r, i) => (
            <div className={`card response ${draft.activeResponse === i ? 'is-live' : ''}`} key={i}>
              <div className="row gap wrap">
                <label className="radio">
                  <input type="radio" name="active" checked={draft.activeResponse === i} onChange={() => setDraft({ ...draft, activeResponse: i })} />
                  <span>Live</span>
                </label>
                <input className="grow" value={r.name} aria-label="Response name" onChange={(e) => update(i, { name: e.target.value })} />
                <input className="w-xs" type="number" value={r.status} aria-label="Status code" onChange={(e) => update(i, { status: e.target.value })} />
                <input className="w-xs" type="number" min="0" value={r.delayMs} aria-label="Delay in ms" onChange={(e) => update(i, { delayMs: e.target.value })} />
                <span className="muted small">ms</span>
                <button className="btn ghost sm" onClick={() => removeResponse(i)} disabled={draft.responses.length < 2}>
                  Remove
                </button>
              </div>
              <textarea className="code" rows={8} spellCheck={false} value={r.bodyText} onChange={(e) => update(i, { bodyText: e.target.value })} />
              <details className="small">
                <summary className="muted">Headers and template tokens</summary>
                <textarea className="code" rows={3} spellCheck={false} value={r.headersText} onChange={(e) => update(i, { headersText: e.target.value })} />
                <p className="muted">
                  Tokens: <code>{'{{params.id}}'}</code> <code>{'{{query.page}}'}</code> <code>{'{{body.email}}'}</code>{' '}
                  <code>{'{{$uuid}}'}</code> <code>{'{{$now}}'}</code> <code>{'{{$randomInt}}'}</code>
                </p>
              </details>
            </div>
          ))}
        </section>

        <aside className="stack">
          <div className="card">
            <h3>Try it live</h3>
            {paramNames.length > 0 && (
              <div className="param-grid">
                {paramNames.map((p) => (
                  <label key={p}>
                    :{p}
                    <input value={params[p] ?? '1'} onChange={(e) => setParams({ ...params, [p]: e.target.value })} />
                  </label>
                ))}
              </div>
            )}
            {!['GET', 'DELETE'].includes(draft.method) && (
              <textarea className="code" rows={5} spellCheck={false} value={reqBody} onChange={(e) => setReqBody(e.target.value)} aria-label="Request body" />
            )}
            <button className="btn primary block" onClick={sendTest}>
              Send {draft.method}
            </button>
            {sent && (
              <div className="sent" aria-live="polite">
                {sent.error ? (
                  <Notice kind="error">{sent.error}</Notice>
                ) : (
                  <>
                    <div className="row gap wrap">
                      <StatusBadge status={sent.status} />
                      <span className="muted small">{sent.ms} ms</span>
                      {sent.drift > 0 && <span className="pill warn">{sent.drift} drift</span>}
                    </div>
                    <code className="small muted break">{sent.url}</code>
                    <pre className="code-view">{sent.body}</pre>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="card">
            <h3>Contract</h3>
            <p className="muted small">
              Learned from live traffic, or written by hand. Every request and response is checked against it.
            </p>
            <div className="row gap wrap">
              <button className="btn sm" onClick={learn}>
                Learn from traffic
              </button>
              {ep.lastSample?.at && <small className="muted">Last sample {timeAgo(ep.lastSample.at)}</small>}
            </div>
            <textarea className="code" rows={10} spellCheck={false} value={contractText} onChange={(e) => setContractText(e.target.value)} aria-label="Contract JSON" />
            <button className="btn ghost sm" onClick={saveContract}>
              Save contract
            </button>
          </div>

          <div className="card">
            <h3>Probe upstream</h3>
            <p className="muted small">Call the real service, then compare its status and shape with this endpoint.</p>
            <input
              value={probeUrl}
              onChange={(e) => setProbeUrl(e.target.value)}
              placeholder={`${project.upstreamUrl || 'https://api.example.com'}${draft.path}`}
              aria-label="Upstream URL"
            />
            <button className="btn sm" onClick={runProbe}>
              Run probe
            </button>
            {probe && (
              <div className="probe">
                <div className="row gap wrap">
                  <StatusBadge status={probe.upstreamStatus} />
                  <span className="muted small">expected {probe.expectedStatus}</span>
                  <span className="muted small">{probe.latencyMs} ms</span>
                </div>
                {probe.issues.length === 0 ? (
                  <p className="ok-text">Upstream matches the contract.</p>
                ) : (
                  <div className="drift-list">
                    {probe.issues.map((issue, i) => (
                      <DriftRow key={i} issue={issue} />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
