import { useEffect } from 'react';

export const Spinner = () => <div className="spinner" role="status" aria-label="Loading" />;

export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-glyph" aria-hidden="true">◌</div>
      <h4>{title}</h4>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}

export const MethodBadge = ({ method }) => (
  <span className={`method m-${method.toLowerCase()}`}>{method}</span>
);

export function StatusBadge({ status }) {
  const tone = status >= 500 ? 'bad' : status >= 400 ? 'warn' : status >= 300 ? 'info' : 'ok';
  return <span className={`status ${tone}`}>{status}</span>;
}

export const SeverityBadge = ({ level }) => <span className={`sev ${level}`}>{level}</span>;

export const fmt = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v));

export function timeAgo(date) {
  if (!date) return '';
  const s = Math.round((Date.now() - new Date(date).getTime()) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return new Date(date).toLocaleDateString();
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <div className="row between">
          <h3>{title}</h3>
          <button className="btn ghost sm" onClick={onClose} aria-label="Close">
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Notice({ kind = 'info', children }) {
  return <div className={`notice ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function DriftRow({ issue }) {
  return (
    <div className="drift-row">
      <SeverityBadge level={issue.severity} />
      <div className="grow">
        <div className="row gap wrap">
          <span className="kind">{issue.kind.replace(/_/g, ' ')}</span>
          <code className="path">{issue.jsonPath}</code>
        </div>
        <small className="muted">
          expected <b>{fmt(issue.expected)}</b> · actual <b>{fmt(issue.actual)}</b>
        </small>
      </div>
    </div>
  );
}
