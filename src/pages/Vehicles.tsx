import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { ddmmyyyy, money, prettyReg } from '../lib/calc';
import { normReg, type BillFull, type VehicleHit } from '../lib/types';
import { StatusChip } from './Bills';

export default function Vehicles() {
  const { reg = '' } = useParams();
  const nav = useNavigate();
  const [q, setQ] = useState(reg ? prettyReg(reg) : '');
  const [v, setV] = useState<VehicleHit | null>(null);
  const [hist, setHist] = useState<BillFull[] | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!reg) { setHist(null); setV(null); return; }
    setErr('');
    Promise.all([api.findVehicle(reg), api.vehicleHistory(reg)])
      .then(([vv, h]) => { setV(vv); setHist(h); })
      .catch((e) => setErr(e.message));
  }, [reg]);

  return (
    <div className="page">
      <h2>Vehicle History</h2>
      <form className="card filters" onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav(`/vehicles/${normReg(q)}`); }}>
        <input placeholder="Vehicle number, e.g. RJ14 CY 8512" value={q} onChange={(e) => setQ(e.target.value.toUpperCase())} />
        <button className="primary">Search</button>
      </form>
      {err && <p className="err">{err}</p>}
      {reg && hist && (
        hist.length === 0 ? <p className="muted">No bills found for {prettyReg(reg)}.</p> : (
          <>
            <div className="card">
              <h3>{prettyReg(reg)}{v?.make_model && <span className="muted"> · {v.make_model}</span>}</h3>
              {v?.customer && <p>{v.customer.name} · <a href={`tel:+91${v.customer.mobile}`}>{v.customer.mobile}</a></p>}
              <p className="muted small">{hist.filter((b) => b.status === 'issued').length} visits · total spent ₹{money(hist.filter((b) => b.status === 'issued').reduce((s, b) => s + b.grand_total, 0))}</p>
            </div>
            <div className="timeline">
              {hist.map((b) => (
                <div className={'card' + (b.status === 'cancelled' ? ' faded' : '')} key={b.id}>
                  <div className="page-head">
                    <span><b>{ddmmyyyy(b.bill_date)}</b>{b.odometer != null && <span className="muted"> · {b.odometer.toLocaleString('en-IN')} km</span>}</span>
                    <span><Link to={`/bills/${b.id}`}>{b.bill_no}</Link> <StatusChip b={b} /></span>
                  </div>
                  <ul className="parts">{b.items.map((i) => <li key={i.sn}>{i.qty} × {i.description} <span className="muted">₹{money(i.amount)}</span></li>)}</ul>
                </div>
              ))}
            </div>
          </>
        )
      )}
    </div>
  );
}
