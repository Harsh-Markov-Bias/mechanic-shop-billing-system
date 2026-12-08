import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { money, prettyReg } from '../lib/calc';
import type { JobSummary } from '../lib/types';

function ago(iso: string): string {
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} hr ago`;
  const days = Math.round(h / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

export default function Jobs() {
  const [jobs, setJobs] = useState<JobSummary[] | null>(null);
  const [err, setErr] = useState('');
  const [q] = useSearchParams();

  useEffect(() => {
    const load = () => api.listJobs().then((j) => { setJobs(j); setErr(''); }).catch((e) => setErr(e.message));
    load();
    // keep the list fresh when jobs are added/changed on other devices
    const t = setInterval(load, 20000);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, []);

  return (
    <div className="page">
      <div className="page-head">
        <h2>Open Jobs</h2>
        <Link to="/new" className="btn-link">＋ New Bill</Link>
      </div>
      {q.get('saved') && <div className="ok">Job saved. Open it any time, from any device, to add parts or issue the bill.</div>}
      <p className="muted small">Cars still being worked on. A job has no bill number until you issue it.</p>
      {err && <p className="err">{err}</p>}
      {jobs === null ? <p className="muted">Loading…</p> : jobs.length === 0 ? (
        <div className="card muted">No open jobs. On <b>New Bill</b>, use <b>Save for later</b> when a car will be in the shop for a while.</div>
      ) : (
        <div className="list">
          {jobs.map((j) => (
            <Link to={`/jobs/${j.id}`} key={j.id} className="list-row">
              <div>
                <b>{j.vehicle_no ? prettyReg(j.vehicle_no) : 'No vehicle no.'}</b>
                {j.make_model && <span className="muted"> · {j.make_model}</span>}
                <div>{j.customer_name || <span className="muted">No customer yet</span>}{j.mobile && <span className="muted"> · {j.mobile}</span>}</div>
                <div className="muted small">{j.item_count} part{j.item_count === 1 ? '' : 's'} · updated {ago(j.updated_at)}</div>
              </div>
              <div className="r">
                <b>₹{money(j.total)}</b>
                <div><span className="chip amber">Open</span></div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
