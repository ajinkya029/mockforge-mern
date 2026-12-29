import { Fragment, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { api, streamUrl } from '../api';
import { MethodBadge, StatusBadge, timeAgo } from '../components/ui';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'errors', label: 'Errors' },
  { id: 'drift', label: 'Drift' },
  { id: 'unmatched', label: 'Unmatched' },
];
const MAX_ROWS = 300;

export default function LiveLogs() {
  const { project } = useOutletContext();
  const [logs, setLogs] = useState([]);
  const [connected, setConnected] = useState(false);
  const [paused, setPaused] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [filter, setFilter] = useState('all');
  const [openId, setOpenId] = useState(null);
  const pausedRef = useRef(false);
  const bufferRef = useRef([]);

  useEffect(() => {
    pausedRef.current = paused;
    if (!paused && bufferRef.current.length) {
      const buffered = bufferRef.current;
      bufferRef.current = [];
      setPendingCount(0);
      setLogs((prev) => [...buffered, ...prev].slice(0, MAX_ROWS));
    }
  }, [paused]);

  useEffect(() => {
    api
      .get(`/api/projects/${project._id}/logs?limit=80`)
      .then((d) => setLogs(d.logs))
      .catch(() => {});

    const es = new EventSource(streamUrl(project._id));
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (msg) => {
      const ev = JSON.parse(msg.data);
      if (ev.type !== 'request') return;
      if (pausedRef.current) {
        bufferRef.current.unshift(ev.data);
        setPendingCount(bufferRef.current.length);
      } else {
        setLogs((prev) => [ev.data, ...prev].slice(0, MAX_ROWS));
      }
    };
    return () => es.close();
  }, [project._id]);

  const visible = logs.filter((l) => {
    if (filter === 'errors') return l.status >= 400;
    if (filter === 'drift') return l.driftCount > 0;
    if (filter === 'unmatched') return !l.matched;
    return true;
  });

  const errors = logs.filter((l) => l.status >= 400).length;
  const drifted = logs.filter((l) => l.driftCount > 0).length;

  return (
    <section className="fade-in">
      <div className="live-bar card">
        <div className="row gap">
          <span className={`live-dot ${connected ? 'on' : ''}`} aria-hidden="true" />
          <strong>{connected ? 'Streaming' : 'Reconnecting'}</strong>
          <span className="muted small">
            {logs.length} shown · {errors} errors · {drifted} with drift
          </span>
        </div>
        <div className="grow" />
        <div className="chips" role="group" aria-label="Filter traffic">
          {FILTERS.map((f) => (
            <button key={f.id} className={`chip ${filter === f.id ? 'on' : ''}`} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <button className="btn sm" onClick={() => setPaused((p) => !p)}>
          {paused ? `Resume${pendingCount ? ` (${pendingCount} new)` : ''}` : 'Pause'}
        </button>
        <button className="btn ghost sm" onClick={() => setLogs([])}>
          Clear
        </button>
      </div>

      {visible.length === 0 ? (
        <div className="card empty-inline">
          <p className="muted">
            {logs.length === 0
              ? `No traffic yet. Send a request to ${'/mock/' + project.slug} and it appears here.`
              : 'Nothing matches this filter.'}
          </p>
        </div>
      ) : (
        <div className="card flush">
          <table className="traffic">
            <thead>
              <tr>
                <th>When</th>
                <th>Request</th>
                <th>Status</th>
                <th className="num">Latency</th>
                <th>Drift</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((l) => {
                const key = l._id || `${l.createdAt}-${l.path}`;
                const open = openId === key;
                return (
                  <Fragment key={key}>
                    <tr className={`${open ? 'open' : ''} ${l.injected ? 'injected' : ''}`} onClick={() => setOpenId(open ? null : key)} tabIndex={0}
                      onKeyDown={(e) => e.key === 'Enter' && setOpenId(open ? null : key)}>
                      <td className="muted small nowrap">{timeAgo(l.createdAt)}</td>
                      <td>
                        <div className="row gap">
                          <MethodBadge method={l.method} />
                          <code>{l.path}</code>
                          {!l.matched && <span className="pill">unmatched</span>}
                          {l.injected && <span className="pill bad">chaos</span>}
                        </div>
                      </td>
                      <td>
                        <StatusBadge status={l.status} />
                      </td>
                      <td className="num muted">{l.latencyMs} ms</td>
                      <td>{l.driftCount > 0 ? <span className="pill warn">{l.driftCount}</span> : <span className="muted small">–</span>}</td>
                    </tr>
                    {open && (
                      <tr className="detail">
                        <td colSpan={5}>
                          <div className="detail-grid">
                            <div>
                              <small className="muted">Request body</small>
                              <pre className="code-view">{JSON.stringify(l.requestBody ?? {}, null, 2)}</pre>
                            </div>
                            <div>
                              <small className="muted">Response</small>
                              <pre className="code-view">{JSON.stringify(l.responseBody ?? null, null, 2)}</pre>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
