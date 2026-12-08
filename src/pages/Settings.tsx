import { useState } from 'react';
import { useApp } from '../App';
import { api } from '../lib/api';
import { todayIST } from '../lib/calc';
import ShopForm from './ShopForm';

function fyStart(today: string) {
  const [y, m] = today.split('-').map(Number);
  return `${m >= 4 ? y : y - 1}-04-01`;
}

export default function SettingsPage() {
  const { settings, reloadSettings, email } = useApp();
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState(fyStart(todayIST()));
  const [to, setTo] = useState(todayIST());

  async function exportExcel() {
    setBusy(true); setErr(''); setMsg('');
    try {
      const data = await api.exportData(from || undefined, to || undefined);
      const { downloadWorkbook } = await import('../lib/excel');
      await downloadWorkbook(data, `${settings.invoice_prefix}-Bills-${from}-to-${to}.xlsx`);
      setMsg(`Exported ${data.bills.length} bills.`);
    } catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="page">
      <h2>Settings</h2>

      <section className="card">
        <h3>Export to Excel</h3>
        <p className="muted small">One file with sheets for Bills, Line Items, Monthly GST, Payments and Customers. Export weekly and keep a copy as your own backup.</p>
        <div className="filters">
          <label className="inline">From <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="inline">To <input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <button className="primary" onClick={exportExcel} disabled={busy}>Download Excel</button>
        </div>
        {msg && <div className="ok">{msg}</div>}
        {err && <p className="err">{err}</p>}
      </section>

      <section className="card">
        <h3>Shop details (printed on every bill)</h3>
        <ShopForm initial={settings} onSaved={reloadSettings} />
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
