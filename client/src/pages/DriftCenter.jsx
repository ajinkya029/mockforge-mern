import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api } from '../api';
import { DriftRow, Empty, fmt, MethodBadge, Notice, SeverityBadge, Spinner, timeAgo } from '../components/ui';

const TABS = [
  { id: 'open', label: 'Open' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'all', label: 'All' },
];
const SOURCE_LABEL = {
  mock_request: 'Incoming request',
  mock_response: 'Served response',
  probe: 'Upstream probe',
  manual: 'Manual check',
};

export default function DriftCenter() {
  const { project, reload } = useOutletContext();
  const [tab, setTab] = useState('open');
  const [events, setEvents] = useState(null);
  const [endpoints, setEndpoints] = useState([]);
  const [notice, setNotice] = useState(null);
  const [checker, setChecker] = useState({ endpointId: '', direction: 'request', body: '{\n  \n}', store: false });
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);

  const load = useCallback(
    () =>
      api
        .get(`/api/projects/${project._id}/drift?status=${tab}`)
        .then((d) => setEvents(d.events))
        .catch((e) => setNotice({ kind: 'error', text: e.message })),
    [project._id, tab]
  );

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api.get(`/api/projects/${project._id}/endpoints`).then((d) => {
      setEndpoints(d.endpoints);
      if (d.endpoints[0]) setChecker((c) => ({ ...c, endpointId: c.endpointId || d.endpoints[0]._id }));
    });
  }, [project._id]);

  const setStatus = async (ev, status) => {
    await api.patch(`/api/drift/${ev._id}`, { status });
    load();
    reload?.();
  };

  const resolveAll = async () => {
    const d = await api.post(`/api/projects/${project._id}/drift/resolve-all`);
    setNotice({ kind: 'success', text: `Resolved ${d.resolved} event${d.resolved === 1 ? '' : 's'}.` });
    load();
    reload?.();
  };

  const runCheck = async () => {
    setChecking(true);
    setResult(null);
    try {
      let body;
      try {
        body = JSON.parse(checker.body || 'null');
      } catch {
        throw new Error('The payload is not valid JSON.');
      }
      const d = await api.post(`/api/projects/${project._id}/drift/check`, { ...checker, body });
      setResult(d);
      if (checker.store) {
        load();
        reload?.();
      }
    } catch (e) {
      setNotice({ kind: 'error', text: e.message });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="fade-in drift-layout">
      <section>
        <div className="row between section-head">
          <div>
            <h3>Drift</h3>
            <p className="muted small">Places where live traffic no longer matches the contract.</p>
          </div>
          <button className="btn ghost sm" onClick={resolveAll}>
            Resolve all
          </button>
        </div>

        {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}

        <div className="tabs compact" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>

        {!events ? (
          <Spinner />
        ) : events.length === 0 ? (
          <div className="card">
            <Empty title={tab === 'open' ? 'No open drift' : 'Nothing here'}>
              {tab === 'open'
                ? 'Every payload so far matches its contract. Drift appears here as soon as it happens.'
                : 'Resolved drift shows up in this list.'}
            </Empty>
          </div>
        ) : (
          <div className="drift-cards">
            {events.map((ev) => (
              <article key={ev._id} className={`card drift-card ${ev.status} sev-${ev.severity}`}>
                <div className="row gap wrap">
                  <SeverityBadge level={ev.severity} />
                  <span className="kind">{ev.kind.replace(/_/g, ' ')}</span>
                  <code className="path">{ev.jsonPath}</code>
                  <div className="grow" />
                  <span className="muted small">{ev.occurrences}×</span>
                </div>
                <div className="row gap wrap small">
                  <MethodBadge method={ev.method} />
                  <code className="muted">{ev.path}</code>
                  <span className="muted">· {SOURCE_LABEL[ev.source] || ev.source}</span>
                  <span className="muted">· seen {timeAgo(ev.lastSeenAt)}</span>
                </div>
                <div className="diff">
                  <div>
                    <small className="muted">Expected</small>
                    <code>{fmt(ev.expected)}</code>
                  </div>
                  <div>
                    <small className="muted">Actual</small>
                    <code className="actual">{fmt(ev.actual)}</code>
                  </div>
                </div>
                <div className="row end">
                  {ev.status === 'open' ? (
                    <button className="btn sm" onClick={() => setStatus(ev, 'resolved')}>
                      Mark resolved
                    </button>
                  ) : (
                    <button className="btn ghost sm" onClick={() => setStatus(ev, 'open')}>
                      Reopen
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <aside className="stack">
        <div className="card">
          <h3>Contract checker</h3>
          <p className="muted small">Paste a payload to test it against an endpoint's contract. Nothing is stored unless you ask.</p>
          {endpoints.length === 0 ? (
            <p className="muted">Add an endpoint first.</p>
          ) : (
            <>
              <div className="grid-2">
                <label>
                  Endpoint
                  <select value={checker.endpointId} onChange={(e) => setChecker({ ...checker, endpointId: e.target.value })}>
                    {endpoints.map((ep) => (
                      <option key={ep._id} value={ep._id}>
                        {ep.method} {ep.path}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Check
                  <select value={checker.direction} onChange={(e) => setChecker({ ...checker, direction: e.target.value })}>
                    <option value="request">Request body</option>
                    <option value="response">Response body</option>
                  </select>
                </label>
              </div>
              <textarea className="code" rows={8} spellCheck={false} value={checker.body} onChange={(e) => setChecker({ ...checker, body: e.target.value })} aria-label="Payload JSON" />
              <label className="check">
                <input type="checkbox" checked={checker.store} onChange={(e) => setChecker({ ...checker, store: e.target.checked })} />
                Record any drift in this list
              </label>
              <button className="btn primary block" onClick={runCheck} disabled={checking}>
                {checking ? 'Checking…' : 'Check payload'}
              </button>

              {result && (
                <div className="check-result" aria-live="polite">
                  {result.note ? (
                    <p className="muted">{result.note}</p>
                  ) : result.issues.length === 0 ? (
                    <p className="ok-text">Payload matches the contract.</p>
                  ) : (
                    <div className="drift-list">
                      {result.issues.map((issue, i) => (
                        <DriftRow key={i} issue={issue} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
