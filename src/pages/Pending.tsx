import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { ddmmyyyy, money, todayIST } from '../lib/calc';
import type { Bill } from '../lib/types';
import { PaymentForm } from './BillView';

const daysSince = (d: string) => Math.round((Date.parse(todayIST()) - Date.parse(d)) / 86400000);

export default function Pending() {
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const load = useCallback(() => api.listPending().then(setBills).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const groups = useMemo(() => {
    const m = new Map<string, { name: string; mobile: string; bills: Bill[]; due: number; oldest: string }>();
    for (const b of bills ?? []) {
      const g = m.get(b.mobile) ?? { name: b.customer_name, mobile: b.mobile, bills: [], due: 0, oldest: b.bill_date };
      g.bills.push(b); g.due += b.due; if (b.bill_date < g.oldest) g.oldest = b.bill_date;
      m.set(b.mobile, g);
    }
    const s = search.trim().toLowerCase();
    return [...m.values()]
      .filter((g) => !s || g.name.toLowerCase().includes(s) || g.mobile.includes(s))
      .sort((a, b) => b.due - a.due);
  }, [bills, search]);

  const total = groups.reduce((s, g) => s + g.due, 0);

  return (
    <div className="page">
      <h2>Pending Payments</h2>
      {err && <p className="err">{err}</p>}
      {bills === null ? <p className="muted">Loading…</p> : (
        <>
          <div className="card stat">
            <div><span className="muted">Total due</span><b>₹{money(total)}</b></div>
            <div><span className="muted">Customers</span><b>{groups.length}</b></div>
          </div>
          <input type="search" placeholder="Search name or mobile" value={search} onChange={(e) => setSearch(e.target.value)} />
          {groups.length === 0 && <p className="muted">Nobody owes money right now. 🎉</p>}
          {groups.map((g) => (
            <div className="card" key={g.mobile}>
              <div className="page-head">
                <div>
                  <b>{g.name}</b><br />
                  <a href={`tel:+91${g.mobile}`}>📞 {g.mobile}</a>
                </div>
                <div className="r">
                  <b className="due-amt">₹{money(g.due)}</b><br />
                  <span className={'muted small' + (daysSince(g.oldest) > 30 ? ' late' : '')}>oldest {daysSince(g.oldest)} days</span>
                </div>
              </div>
              {g.bills.map((b) => (
                <div key={b.id} className="pending-bill">
                  <div className="page-head">
                    <span><Link to={`/bills/${b.id}`}>{b.bill_no}</Link> <span className="muted">· {ddmmyyyy(b.bill_date)} · total ₹{money(b.grand_total)}{b.paid > 0 && ` · paid ₹${money(b.paid)}`}</span></span>
                    <span><b>₹{money(b.due)}</b> <button className="small-btn" onClick={() => setOpen(open === b.id ? null : b.id)}>Receive</button></span>
                  </div>
                  {open === b.id && <PaymentForm billId={b.id} due={b.due} onDone={() => { setOpen(null); load(); }} />}
                </div>
              ))}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
