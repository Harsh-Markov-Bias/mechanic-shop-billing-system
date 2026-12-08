import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { ddmmyyyy, money, prettyReg } from '../lib/calc';
import type { Bill, BillFilter } from '../lib/types';

export function StatusChip({ b }: { b: Bill }) {
  if (b.status === 'cancelled') return <span className="chip red">Cancelled</span>;
  if (b.due <= 0) return <span className="chip green">Paid</span>;
  if (b.paid > 0) return <span className="chip amber">Part paid</span>;
  return <span className="chip amber">Pending</span>;
}

export default function Bills() {
  const [f, setF] = useState<BillFilter>({ search: '', status: 'all', from: '', to: '' });
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      api.listBills(f).then((b) => { setBills(b); setErr(''); }).catch((e) => setErr(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [f]);

  const total = (bills ?? []).filter((b) => b.status === 'issued').reduce((s, b) => s + b.grand_total, 0);

  return (
    <div className="page">
      <h2>Bills</h2>
      <div className="card filters">
        <input type="search" placeholder="Search bill no., name, mobile or vehicle" value={f.search}
          onChange={(e) => setF({ ...f, search: e.target.value })} />
        <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as BillFilter['status'] })}>
          <option value="all">All</option>
          <option value="issued">Issued</option>
          <option value="pending">Payment due</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <label className="inline">From <input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label className="inline">To <input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
      </div>
      {err && <p className="err">{err}</p>}
      {bills === null ? <p className="muted">Loading…</p> : bills.length === 0 ? <p className="muted">No bills found.</p> : (
        <>
          <p className="muted small">{bills.length} bill{bills.length > 1 ? 's' : ''} · Total (excluding cancelled) ₹{money(total)}</p>
          <div className="list">
            {bills.map((b) => (
              <Link to={`/bills/${b.id}`} key={b.id} className={'list-row' + (b.status === 'cancelled' ? ' faded' : '')}>
                <div>
                  <b>{b.bill_no}</b> <span className="muted">· {ddmmyyyy(b.bill_date)}</span>
                  <div>{b.customer_name} <span className="muted">· {b.mobile}{b.vehicle_no ? ' · ' + prettyReg(b.vehicle_no) : ''}</span></div>
                </div>
                <div className="r">
                  <b>₹{money(b.grand_total)}</b>
                  <div><StatusChip b={b} /></div>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
