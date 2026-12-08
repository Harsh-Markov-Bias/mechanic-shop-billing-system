import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../App';
import { api } from '../lib/api';
import { ddmmyyyy, money, prettyReg, rupee, todayIST } from '../lib/calc';
import type { BillFull, PayMode } from '../lib/types';
import { StatusChip } from './Bills';
import { DRAFT_KEY } from './NewBill';

export function PaymentForm({ billId, due, onDone }: { billId: string; due: number; onDone: () => void }) {
  const [amount, setAmount] = useState(String(due));
  const [mode, setMode] = useState<PayMode>('Cash');
  const [date, setDate] = useState(todayIST());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function save() {
    const a = Number(amount);
    if (!(a > 0)) return setErr('Enter an amount');
    if (a > due + 0.001) return setErr(`Amount can't be more than the due ₹${money(due)}`);
    setBusy(true); setErr('');
    try { await api.addPayment(billId, Math.round(a * 100) / 100, mode, date, note); onDone(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="payform">
      <div className="row2">
        <label>Amount ₹<input inputMode="decimal" type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <label>Date<input type="date" value={date} max={todayIST()} onChange={(e) => setDate(e.target.value)} /></label>
      </div>
      <div className="seg">
        {(['Cash', 'UPI', 'Card'] as PayMode[]).map((m) => (
          <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m}</button>
        ))}
      </div>
      <label>Note (optional)<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {err && <p className="err">{err}</p>}
      <button className="primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save payment'}</button>
    </div>
  );
}

export default function BillView() {
  const { id = '' } = useParams();
  const [q] = useSearchParams();
  const nav = useNavigate();
  const { settings } = useApp();
  const [b, setB] = useState<BillFull | null>(null);
  const [err, setErr] = useState('');
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(q.get('new') ? 'Bill issued. The PDF has been downloaded.' : '');

  const load = useCallback(() => api.getBill(id).then(setB).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);

  async function pdf(kind: 'download' | 'print' | 'share') {
    if (!b) return;
    const m = await import('../lib/pdf');
    if (kind === 'download') await m.downloadInvoice(b, settings);
    if (kind === 'print') await m.printInvoice(b, settings);
    if (kind === 'share') {
      const ok = await m.shareInvoice(b, settings).catch(() => false);
      if (!ok) { await m.downloadInvoice(b, settings); setMsg('Sharing is not available on this device, so the PDF was downloaded instead.'); }
    }
  }

  async function doCancel() {
    if (!b || !reason.trim()) return;
    setBusy(true);
    try { await api.cancelBill(b.id, reason.trim()); setCancelling(false); await load(); setMsg('Bill cancelled.'); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  function copyToNew() {
    if (!b) return;
    localStorage.setItem(DRAFT_KEY, JSON.stringify({
      date: todayIST(), mobile: b.mobile, name: b.customer_name, vehicle: b.vehicle_no ?? '', makeModel: b.make_model ?? '',
      odometer: b.odometer != null ? String(b.odometer) : '', payStatus: 'paid', mode: 'Cash', partAmount: '',
      lines: b.items.map((i) => ({
        key: crypto.randomUUID(), description: i.description, hsn: i.hsn ?? '', qty: i.qty, price: i.price,
        priceInclGst: i.price_incl_gst, discount: i.discount, gstRate: i.gst_rate,
      })),
    }));
    nav('/new');
  }

  if (err) return <div className="page"><p className="err">{err}</p><Link to="/bills">← Back to bills</Link></div>;
  if (!b) return <div className="page muted">Loading…</div>;
  const canShare = typeof navigator.share === 'function';

  return (
    <div className="page">
      <Link to="/bills" className="back">← Bills</Link>
      {msg && <div className="ok">{msg}</div>}
      <div className="page-head">
        <h2>{b.bill_no} <StatusChip b={b} /></h2>
        <span className="muted">{ddmmyyyy(b.bill_date)}</span>
      </div>
      {b.status === 'cancelled' && <p className="err">Cancelled{b.cancel_reason ? `: ${b.cancel_reason}` : ''}</p>}

      <div className="actions wrap">
        <button className="primary" onClick={() => pdf('download')}>Download PDF</button>
        <button onClick={() => pdf('print')}>Print</button>
        {canShare && <button onClick={() => pdf('share')}>Share (WhatsApp…)</button>}
        {b.status === 'issued' && b.due > 0 && <button onClick={() => setPaying((x) => !x)}>Record payment</button>}
        {b.status === 'issued' && <button className="danger" onClick={() => setCancelling(true)}>Cancel bill</button>}
        <button className="ghost" onClick={copyToNew}>Copy to new bill</button>
      </div>

      {paying && <div className="card"><h3>Record payment</h3><PaymentForm billId={b.id} due={b.due} onDone={() => { setPaying(false); load(); setMsg('Payment saved.'); }} /></div>}

      <section className="card grid2">
        <div>
          <h3>Customer</h3>
          <p><b>{b.customer_name}</b><br /><a href={`tel:+91${b.mobile}`}>{b.mobile}</a></p>
        </div>
        <div>
          <h3>Vehicle</h3>
          {b.vehicle_no ? (
            <p><Link to={`/vehicles/${b.vehicle_no}`}>{prettyReg(b.vehicle_no)}</Link>{b.make_model && <> · {b.make_model}</>}
              {b.odometer != null && <><br />{b.odometer.toLocaleString('en-IN')} km</>}</p>
          ) : <p className="muted">—</p>}
        </div>
      </section>

      <section className="card">
        <h3>Parts</h3>
        <div className="scroll-x">
          <table className="tbl">
            <thead><tr><th>#</th><th>Description</th><th>HSN</th><th className="r">Qty</th><th className="r">Price</th><th className="r">Disc.</th><th className="r">Taxable</th><th className="r">GST</th><th className="r">Amount</th></tr></thead>
            <tbody>{b.items.map((i) => (
              <tr key={i.sn}><td>{i.sn}</td><td>{i.description}</td><td>{i.hsn}</td><td className="r">{i.qty}</td>
                <td className="r">{money(i.price)}{i.price_incl_gst && <small className="muted"> incl.</small>}</td>
                <td className="r">{i.discount ? money(i.discount) : '—'}</td><td className="r">{money(i.taxable)}</td>
                <td className="r">{i.gst_rate}%</td><td className="r">{money(i.amount)}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <div className="totals narrow">
          <div><span>Taxable</span><b>{money(b.taxable_total)}</b></div>
          <div><span>CGST</span><b>{money(b.cgst_total)}</b></div>
          <div><span>SGST</span><b>{money(b.sgst_total)}</b></div>
          <div><span>Rounded off</span><b>{money(b.round_off)}</b></div>
          <div className="grand"><span>Grand Total</span><b>{rupee(b.grand_total)}</b></div>
          {b.status === 'issued' && <>
            <div><span>Paid</span><b>{money(b.paid)}</b></div>
            <div className={b.due > 0 ? 'due' : ''}><span>Due</span><b>{money(b.due)}</b></div>
          </>}
        </div>
      </section>

      <section className="card">
        <h3>Payments</h3>
        {b.payments.length === 0 ? <p className="muted">No payments yet.</p> : (
          <table className="tbl">
            <thead><tr><th>Date</th><th>Mode</th><th>Note</th><th className="r">Amount</th></tr></thead>
            <tbody>{b.payments.map((p) => (
              <tr key={p.id}><td>{ddmmyyyy(p.paid_on)}</td><td>{p.mode}</td><td>{p.note}</td><td className="r">{money(p.amount)}</td></tr>
            ))}</tbody>
          </table>
        )}
      </section>

      {cancelling && (
        <div className="modal" role="dialog" aria-modal="true">
          <div className="card">
            <h3>Cancel {b.bill_no}?</h3>
            <p className="muted small">The bill stays in your records marked "Cancelled" and is left out of GST totals. This can't be undone. You can then use "Copy to new bill" to issue a corrected one.</p>
            <label>Reason *<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Wrong tyre size entered" autoFocus /></label>
            <div className="actions">
              <button className="ghost" onClick={() => setCancelling(false)} disabled={busy}>Keep bill</button>
              <button className="danger" onClick={doCancel} disabled={busy || !reason.trim()}>{busy ? 'Cancelling…' : 'Cancel bill'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
