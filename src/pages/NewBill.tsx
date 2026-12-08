import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../App';
import { api } from '../lib/api';
import { calcBill, calcLine, money, prettyReg, rupee, todayIST, type LineInput } from '../lib/calc';
import { normMobile, type Part, type PayMode } from '../lib/types';
import Combo, { type ComboOption } from '../components/Combo';
import { buildCatalog, canonical, canonicalMake, joinMakeModel, splitMakeModel } from '../lib/vehicles';

export const DRAFT_KEY = 'shop-billing-draft';
const GST_RATES = [0, 5, 12, 18, 28, 40];

type Line = LineInput & { key: string };
type PayStatus = 'paid' | 'partial' | 'pending';

interface Draft {
  date: string; mobile: string; name: string; vehicle: string; make: string; model: string; odometer: string;
  lines: Line[]; payStatus: PayStatus; mode: PayMode; partAmount: string;
}

const newLine = (): Line => ({
  key: crypto.randomUUID(), description: '', hsn: '', qty: 1, price: 0, priceInclGst: false, discount: 0, gstRate: 18,
});

const emptyDraft = (): Draft => ({
  date: todayIST(), mobile: '', name: '', vehicle: '', make: '', model: '', odometer: '',
  lines: [newLine()], payStatus: 'paid', mode: 'Cash', partAmount: '',
});

function loadDraft(): Draft {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
    if (d && Array.isArray(d.lines) && d.lines.length) {
      // older drafts (and "Copy to new bill") store make and model together
      if (typeof d.makeModel === 'string' && !d.make && !d.model) Object.assign(d, splitMakeModel(d.makeModel));
      delete d.makeModel;
      return { ...emptyDraft(), ...d, date: d.date || todayIST(), lines: d.lines.map((l: Line) => ({ ...l, priceInclGst: false, discount: 0 })) };
    }
  } catch { /* ignore */ }
  return emptyDraft();
}

export default function NewBill() {
  const { settings } = useApp();
  const nav = useNavigate();
  const [d, setD] = useState<Draft>(loadDraft);
  const [parts, setParts] = useState<Part[]>([]);
  const [hint, setHint] = useState('');
  const [lastOdo, setLastOdo] = useState<number | null>(null);
  const [vehicleChoices, setVehicleChoices] = useState<{ reg_no: string; make_model: string | null }[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const issuing = useRef(false);

  const [learned, setLearned] = useState<string[]>([]);
  useEffect(() => { api.listParts().then(setParts).catch(() => {}); }, []);
  useEffect(() => { api.listVehicleModels().then(setLearned).catch(() => {}); }, []);
  const catalog = useMemo(() => buildCatalog(learned), [learned]);
  const allModels = useMemo(
    () => [...catalog.modelsByMake].flatMap(([make, models]) => models.map((m) => ({ make, model: m }))),
    [catalog],
  );
  const makeModels = catalog.modelsByMake.get(canonicalMake(d.make));
  const makeOptions: ComboOption[] = useMemo(() => catalog.makes.map((m) => ({ value: m })), [catalog]);
  // with a make chosen: only its models; otherwise every model, with its make in grey
  const modelOptions: ComboOption[] = useMemo(
    () => makeModels
      ? makeModels.map((m) => ({ value: m }))
      : allModels.map((o) => ({ value: o.model, hint: o.make, key: o.make + '|' + o.model })),
    [makeModels, allModels],
  );

  /** Model typed/picked: fill the make from it when the model is known. */
  function onModel(value: string) {
    const make = catalog.makeOfModel.get(value.trim().toLowerCase());
    if (make) {
      setD((x) => ({ ...x, make, model: canonical(value, catalog.modelsByMake.get(make) ?? []) }));
    } else setD((x) => ({ ...x, model: value }));
  }
  /** Make typed/picked: clear a model that belongs to a different make. */
  function onMake(value: string) {
    setD((x) => {
      const make = catalog.modelsByMake.has(canonicalMake(value)) ? canonicalMake(value) : value;
      const owner = catalog.makeOfModel.get(x.model.trim().toLowerCase());
      const clash = owner && catalog.modelsByMake.has(make) && owner !== make;
      return { ...x, make, model: clash ? '' : x.model };
    });
  }
  const fillMakeModel = (mm: string | null | undefined) =>
    setD((x) => (x.make || x.model ? x : { ...x, ...splitMakeModel(mm) }));
  useEffect(() => { localStorage.setItem(DRAFT_KEY, JSON.stringify(d)); }, [d]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const setLine = (key: string, patch: Partial<Line>) =>
    setD((x) => ({ ...x, lines: x.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)) }));

  const totals = useMemo(() => calcBill(d.lines), [d.lines]);
  const partsByName = useMemo(() => new Map(parts.map((p) => [p.name.toLowerCase(), p])), [parts]);
  const partOptions: ComboOption[] = useMemo(() => parts.map((p) => ({
    value: p.name,
    hint: [p.hsn && `HSN ${p.hsn}`, p.last_price != null && `₹${money(Number(p.last_price))}`, `${p.gst_rate}%`].filter(Boolean).join(' · '),
  })), [parts]);

  function onDescription(l: Line, value: string) {
    const p = partsByName.get(value.trim().toLowerCase());
    if (p) {
      setLine(l.key, {
        description: p.name, hsn: p.hsn ?? '', gstRate: Number(p.gst_rate),
        price: l.price ? l.price : Number(p.last_price ?? 0), priceInclGst: false,
      });
    } else setLine(l.key, { description: value });
  }

  async function lookupMobile() {
    const m = normMobile(d.mobile);
    if (m.length !== 10) return;
    try {
      const c = await api.findCustomer(m);
      if (!c) { setHint('New customer'); setVehicleChoices([]); return; }
      setHint(`Returning customer: ${c.name}`);
      setD((x) => ({ ...x, name: x.name || c.name }));
      setVehicleChoices(c.vehicles);
      if (c.vehicles.length === 1 && !d.vehicle) {
        setD((x) => ({ ...x, vehicle: prettyReg(c.vehicles[0].reg_no) }));
        fillMakeModel(c.vehicles[0].make_model);
        lookupVehicle(c.vehicles[0].reg_no);
      }
    } catch { /* offline: ignore */ }
  }

  async function lookupVehicle(reg = d.vehicle) {
    if (!reg.trim()) return;
    try {
      const v = await api.findVehicle(reg);
      setLastOdo(v?.last_odometer ?? null);
      if (!v) return;
      fillMakeModel(v.make_model);
      setD((x) => ({
        ...x,
        name: x.name || v.customer?.name || '',
        mobile: x.mobile || v.customer?.mobile || '',
      }));
    } catch { /* ignore */ }
  }

  function validate(): string {
    if (!d.name.trim()) return 'Enter the customer name';
    if (normMobile(d.mobile).length !== 10) return 'Enter a 10-digit mobile number';
    if (!totals.lines.length) return 'Add at least one part';
    for (const l of totals.lines) {
      if (!(l.price > 0)) return `Enter a price for "${l.description}"`;
    }
    if (d.odometer && !/^\d+$/.test(d.odometer)) return 'Odometer should be a number (km)';
    if (d.payStatus === 'partial') {
      const a = Number(d.partAmount);
      if (!(a > 0) || a >= totals.grandTotal) return 'Part payment must be more than 0 and less than the total';
    }
    return '';
  }

  function askConfirm() {
    const e = validate();
    setErr(e);
    if (!e) setConfirming(true);
  }

  async function issue() {
    if (issuing.current) return;
    issuing.current = true; setBusy(true); setErr('');
    try {
      const payAmount = d.payStatus === 'paid' ? totals.grandTotal : d.payStatus === 'partial' ? Number(d.partAmount) : 0;
      const res = await api.issueBill({
        bill_date: d.date,
        customer_name: d.name.trim(),
        mobile: d.mobile,
        vehicle_no: d.vehicle,
        make_model: joinMakeModel(canonicalMake(d.make), d.model),
        odometer: d.odometer,
        taxable_total: totals.taxableTotal,
        cgst_total: totals.cgstTotal,
        sgst_total: totals.sgstTotal,
        discount_total: totals.discountTotal,
        round_off: totals.roundOff,
        grand_total: totals.grandTotal,
        items: totals.lines.map((l) => ({
          description: l.description.trim(), hsn: l.hsn.trim() || null, qty: l.qty, price: l.price,
          price_incl_gst: l.priceInclGst, discount: l.discount, gst_rate: l.gstRate,
          taxable: l.taxable, cgst: l.cgst, sgst: l.sgst, amount: l.amount,
        })),
        payment: payAmount > 0 ? { amount: payAmount, mode: d.mode } : null,
      });
      localStorage.removeItem(DRAFT_KEY);
      const bill = await api.getBill(res.id);
      try {
        const { downloadInvoice } = await import('../lib/pdf');
        await downloadInvoice(bill, settings);
      } catch { /* PDF can be downloaded again from the bill page */ }
      nav(`/bills/${res.id}?new=1`);
    } catch (e) {
      setErr((e as Error).message.includes('Failed to fetch') ? 'No internet connection. Your bill is still here — try again when you are back online.' : (e as Error).message);
      setConfirming(false);
    } finally {
      issuing.current = false; setBusy(false);
    }
  }

  function clearAll() {
    if (confirm('Clear this bill and start again?')) { setD(emptyDraft()); setHint(''); setLastOdo(null); setVehicleChoices([]); setErr(''); }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h2>New Bill</h2>
        <button className="ghost" onClick={clearAll}>Clear</button>
      </div>

      <section className="card grid2">
        <div>
          <h3>Customer</h3>
          <label>Mobile *
            <input inputMode="tel" placeholder="10-digit mobile" value={d.mobile}
              onChange={(e) => set('mobile', e.target.value)} onBlur={lookupMobile} />
          </label>
          {hint && <div className="hint">{hint}</div>}
          <label>Name *<input value={d.name} onChange={(e) => set('name', e.target.value.toUpperCase())} /></label>
        </div>
        <div>
          <h3>Vehicle</h3>
          <label>Vehicle No.
            <input list="vehicle-choices" placeholder="RJ14 CY 8512" value={d.vehicle}
              onChange={(e) => set('vehicle', e.target.value.toUpperCase())} onBlur={() => lookupVehicle()} />
            <datalist id="vehicle-choices">{vehicleChoices.map((v) => <option key={v.reg_no} value={prettyReg(v.reg_no)}>{v.make_model ?? ''}</option>)}</datalist>
          </label>
          <div className="row2">
            <label>Make
              <Combo value={d.make} placeholder="e.g. Maruti Suzuki" ariaLabel="Make" options={makeOptions}
                onChange={onMake} onBlur={() => set('make', canonicalMake(d.make))} />
            </label>
            <label>Model
              <Combo value={d.model} placeholder="e.g. Swift" ariaLabel="Model" options={modelOptions}
                onChange={onModel}
                onPick={(o) => o.hint && setD((x) => ({ ...x, make: o.hint!, model: o.value }))} />
            </label>
          </div>
          <label>Odometer (km)<input inputMode="numeric" value={d.odometer} onChange={(e) => set('odometer', e.target.value.replace(/\D/g, ''))} /></label>
          {lastOdo != null && <div className="hint">Last visit: {lastOdo.toLocaleString('en-IN')} km</div>}
        </div>
      </section>

      <section className="card">
        <div className="page-head">
          <h3>Parts</h3>
          <label className="inline">Bill date <input type="date" value={d.date} max={todayIST()} onChange={(e) => set('date', e.target.value)} /></label>
        </div>
        <div className="lines">
          <div className="line line-head">
            <span>#</span><span>Part name</span><span>HSN</span><span>Qty</span><span>Price ₹</span>
            <span className="r">Total</span><span>GST %</span><span className="r">Amount (with GST)</span><span />
          </div>
          {d.lines.map((l, i) => {
            const r = calcLine(l);
            return (
              <div className="line" key={l.key}>
                <span className="sn">{i + 1}</span>
                <label data-l="Part name"><Combo value={l.description} placeholder="e.g. CEAT 165/70R14 MILAZE X3" ariaLabel="Part name"
                  options={partOptions} onChange={(v) => onDescription(l, v)} /></label>
                <label data-l="HSN"><input inputMode="numeric" value={l.hsn} onChange={(e) => setLine(l.key, { hsn: e.target.value.replace(/\s/g, '') })} /></label>
                <label data-l="Qty"><input inputMode="decimal" type="number" min="0" step="any" value={l.qty || ''}
                  onChange={(e) => setLine(l.key, { qty: Number(e.target.value) })} /></label>
                <label data-l="Price ₹"><input inputMode="decimal" type="number" min="0" step="any" value={l.price || ''}
                  onChange={(e) => setLine(l.key, { price: Number(e.target.value) })} /></label>
                <span className="r tot" data-l="Total">{l.description.trim() && r.taxable > 0 ? money(r.taxable) : '—'}</span>
                <label data-l="GST %"><select value={l.gstRate} onChange={(e) => setLine(l.key, { gstRate: Number(e.target.value) })}>
                  {[...new Set([...GST_RATES, l.gstRate])].sort((a, b) => a - b).map((g) => <option key={g} value={g}>{g}%</option>)}
                </select></label>
                <span className="r amt" data-l="Amount (with GST)">{l.description.trim() ? money(r.amount) : '—'}
                  {l.description.trim() && r.taxable > 0 && <small>GST {money(r.cgst + r.sgst)}</small>}</span>
                <button className="icon" title="Remove" aria-label="Remove part" disabled={d.lines.length === 1}
                  onClick={() => set('lines', d.lines.filter((x) => x.key !== l.key))}>✕</button>
              </div>
            );
          })}
        </div>
        <button className="ghost" onClick={() => set('lines', [...d.lines, newLine()])}>＋ Add part</button>
      </section>

      <section className="grid2">
        <div className="card">
          <h3>Tax Summary</h3>
          {totals.taxSummary.length === 0 ? <p className="muted">Add parts to see tax.</p> : (
            <table className="tbl">
              <thead><tr><th>Rate</th><th className="r">Taxable</th><th className="r">CGST</th><th className="r">SGST</th><th className="r">Total Tax</th></tr></thead>
              <tbody>{totals.taxSummary.map((t) => (
                <tr key={t.rate}><td>{t.rate}%</td><td className="r">{money(t.taxable)}</td><td className="r">{money(t.cgst)}</td><td className="r">{money(t.sgst)}</td><td className="r">{money(t.totalTax)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </div>
        <div className="card totals">
          <div><span>Total before GST</span><b>{money(totals.taxableTotal)}</b></div>
          <div><span>CGST + SGST</span><b>{money(totals.totalTax)}</b></div>
          {totals.discountTotal > 0 && <div><span>Discount given</span><b>{money(totals.discountTotal)}</b></div>}
          <div><span>Rounded off</span><b>{totals.roundOff > 0 ? '+' : ''}{money(totals.roundOff)}</b></div>
          <div className="grand"><span>Grand Total</span><b>{rupee(totals.grandTotal)}</b></div>

          <h3>Payment</h3>
          <div className="seg">
            {(['paid', 'partial', 'pending'] as PayStatus[]).map((s) => (
              <button key={s} className={d.payStatus === s ? 'on' : ''} onClick={() => set('payStatus', s)}>
                {s === 'paid' ? 'Paid in full' : s === 'partial' ? 'Part paid' : 'Pending'}
              </button>
            ))}
          </div>
          {d.payStatus !== 'pending' && (
            <div className="seg">
              {(['Cash', 'UPI', 'Card'] as PayMode[]).map((m) => (
                <button key={m} className={d.mode === m ? 'on' : ''} onClick={() => set('mode', m)}>{m}</button>
              ))}
            </div>
          )}
          {d.payStatus === 'partial' && (
            <label>Amount received ₹<input inputMode="decimal" type="number" min="0" value={d.partAmount} onChange={(e) => set('partAmount', e.target.value)} /></label>
          )}
          {d.payStatus === 'partial' && Number(d.partAmount) > 0 && (
            <div className="hint">Balance due: {rupee(Math.max(totals.grandTotal - Number(d.partAmount), 0))}</div>
          )}
        </div>
      </section>

      {err && <p className="err">{err}</p>}
      <div className="actions sticky">
        <div className="sticky-total">{rupee(totals.grandTotal)}</div>
        <button className="primary big" onClick={askConfirm} disabled={busy}>Save &amp; Issue Bill</button>
      </div>

      {confirming && (
        <div className="modal" role="dialog" aria-modal="true">
          <div className="card">
            <h3>Issue this bill?</h3>
            <p><b>{d.name}</b> · {normMobile(d.mobile)}{d.vehicle && <> · {prettyReg(d.vehicle.replace(/\s/g, ''))}</>}</p>
            <p>{totals.lines.length} part{totals.lines.length > 1 ? 's' : ''} · Total <b>{rupee(totals.grandTotal)}</b></p>
            <p>Payment: <b>{d.payStatus === 'paid' ? `Paid (${d.mode})` : d.payStatus === 'partial' ? `₹${d.partAmount} paid (${d.mode}), rest pending` : 'Pending'}</b></p>
            <p className="muted small">Once issued, a bill gets its number and can't be edited — only cancelled.</p>
            <div className="actions">
              <button className="ghost" onClick={() => setConfirming(false)} disabled={busy}>Go back</button>
              <button className="primary" onClick={issue} disabled={busy}>{busy ? 'Issuing…' : 'Issue & Download PDF'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
