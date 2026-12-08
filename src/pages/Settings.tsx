import { useState } from 'react';
import { useApp } from '../App';
import { api } from '../lib/api';
import { todayIST } from '../lib/calc';
import { PLACEHOLDER_LOGO_URL } from '../lib/logo';
import type { Settings as S } from '../lib/types';

function fyStart(today: string) {
  const [y, m] = today.split('-').map(Number);
  return `${m >= 4 ? y : y - 1}-04-01`;
}

/** Shrinks an uploaded image to max 400px and returns a PNG data URL (keeps the database small). */
function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 400 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/png'));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error('Could not read that image'));
    img.src = URL.createObjectURL(file);
  });
}

export default function SettingsPage() {
  const { settings, reloadSettings, email } = useApp();
  const [s, setS] = useState<S>(settings);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState(fyStart(todayIST()));
  const [to, setTo] = useState(todayIST());

  const f = (k: keyof S) => ({ value: (s[k] as string) ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setS({ ...s, [k]: e.target.value }) });

  async function save() {
    if (!/^[0-9A-Z]{15}$/.test(s.gstin.trim().toUpperCase())) return setErr('GSTIN should be 15 letters/numbers');
    if (!/^[A-Z0-9]{1,8}$/.test(s.invoice_prefix.trim().toUpperCase())) return setErr('Bill prefix: 1–8 letters/numbers, no spaces');
    setBusy(true); setErr(''); setMsg('');
    try {
      await api.saveSettings({ ...s, gstin: s.gstin.trim().toUpperCase(), invoice_prefix: s.invoice_prefix.trim().toUpperCase() });
      await reloadSettings(); setMsg('Saved.');
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  async function onLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try { setS({ ...s, logo_data_url: await resizeImage(file) }); setMsg('Logo ready — click Save to keep it.'); }
    catch (x) { setErr((x as Error).message); }
  }

  async function exportExcel() {
    setBusy(true); setErr('');
    try {
      const data = await api.exportData(from || undefined, to || undefined);
      const { downloadWorkbook } = await import('../lib/excel');
      await downloadWorkbook(data, `BDWC-Bills-${from}-to-${to}.xlsx`);
      setMsg(`Exported ${data.bills.length} bills.`);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="page">
      <h2>Settings</h2>
      {msg && <div className="ok">{msg}</div>}
      {err && <p className="err">{err}</p>}

      <section className="card">
        <h3>Export to Excel</h3>
        <p className="muted small">One file with sheets for Bills, Line Items, Monthly GST, Payments and Customers. Export weekly and keep a copy as your own backup.</p>
        <div className="filters">
          <label className="inline">From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="inline">To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <button className="primary" onClick={exportExcel} disabled={busy}>Download Excel</button>
        </div>
      </section>

      <section className="card">
        <h3>Shop details (printed on every bill)</h3>
        <label>Shop name<input {...f('shop_name')} /></label>
        <label>Address<input {...f('address')} /></label>
        <div className="row2">
          <label>Phone<input {...f('phone')} /></label>
          <label>GSTIN<input {...f('gstin')} /></label>
        </div>
        <div className="row2">
          <label>State<input {...f('state_name')} /></label>
          <label>State code<input {...f('state_code')} /></label>
        </div>
        <label>Bill number prefix<input {...f('invoice_prefix')} /></label>
        <p className="muted small">Bills are numbered {s.invoice_prefix || 'BDWC'}/26-27/0001, 0002… and restart at 0001 every 1 April. Change the prefix only at the start of a financial year.</p>
        <label>Terms &amp; conditions (one per line)<textarea rows={4} {...f('terms')} /></label>

        <div className="logo-row">
          <img src={s.logo_data_url || PLACEHOLDER_LOGO_URL} alt="Logo" />
          <div>
            <label className="file-btn">Upload logo<input type="file" accept="image/png,image/jpeg" onChange={onLogo} /></label>
            {s.logo_data_url && <button className="ghost" onClick={() => setS({ ...s, logo_data_url: null })}>Use placeholder</button>}
            <p className="muted small">PNG or JPG. A square logo looks best.</p>
          </div>
        </div>
        <button className="primary" onClick={save} disabled={busy}>Save shop details</button>
      </section>

      <section className="card">
        <h3>Account</h3>
        {api.mode === 'demo' ? <p className="muted">Demo mode — not connected to the cloud.</p> : (
          <>
            <p>Signed in as <b>{email}</b></p>
            <button onClick={() => api.signOut()}>Sign out of this device</button>
          </>
        )}
      </section>
    </div>
  );
}
