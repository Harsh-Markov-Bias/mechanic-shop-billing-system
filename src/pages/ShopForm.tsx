import { useState } from 'react';
import { api } from '../lib/api';
import { placeholderLogoUrl } from '../lib/logo';
import { GST_STATES } from '../lib/states';
import type { Settings } from '../lib/types';

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const isConfigured = (s: Settings) =>
  [s.shop_name, s.address, s.phone, s.gstin, s.state_code, s.invoice_prefix].every((v) => (v ?? '').trim() !== '');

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

export function validateShop(s: Settings): string {
  if (!s.shop_name.trim()) return 'Enter the shop name';
  if (!s.address.trim()) return 'Enter the shop address';
  if (!s.phone.trim()) return 'Enter the shop phone number';
  const g = s.gstin.trim().toUpperCase();
  if (!GSTIN_RE.test(g)) return 'GSTIN looks wrong — it should be 15 characters, like 08ABCDE1234F1Z5';
  if (!s.state_code) return 'Choose the state';
  if (g.slice(0, 2) !== s.state_code) return `GSTIN starts with ${g.slice(0, 2)} but the state chosen has code ${s.state_code}. Please check both.`;
  if (!/^[A-Z0-9]{1,8}$/.test(s.invoice_prefix.trim().toUpperCase())) return 'Bill prefix: 1–8 letters or numbers, no spaces';
  return '';
}

export default function ShopForm({ initial, onSaved, submitLabel = 'Save shop details' }:
  { initial: Settings; onSaved: () => Promise<void> | void; submitLabel?: string }) {
  const [s, setS] = useState<Settings>(initial);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const f = (k: keyof Settings, upper = false) => ({
    value: (s[k] as string) ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setS({ ...s, [k]: upper ? e.target.value.toUpperCase() : e.target.value }),
  });

  function onGstin(v: string) {
    const g = v.toUpperCase().replace(/\s/g, '');
    const st = GST_STATES.find((x) => x.code === g.slice(0, 2));
    // fill the state from the GSTIN if none chosen yet
    setS((x) => ({ ...x, gstin: g, ...(!x.state_code && st ? { state_code: st.code, state_name: st.name } : {}) }));
  }

  async function onLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try { setS({ ...s, logo_data_url: await resizeImage(file) }); setMsg('Logo ready — save to keep it.'); }
    catch (x) { setErr((x as Error).message); }
  }

  async function save() {
    const e = validateShop(s);
    setErr(e); setMsg('');
    if (e) return;
    setBusy(true);
    try {
      await api.saveSettings({
        ...s, shop_name: s.shop_name.trim(), address: s.address.trim(), phone: s.phone.trim(),
        gstin: s.gstin.trim().toUpperCase(), invoice_prefix: s.invoice_prefix.trim().toUpperCase(),
      });
      setMsg('Saved.');
      await onSaved();
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  }

  const prefix = s.invoice_prefix.trim().toUpperCase() || 'INV';

  return (
    <div>
      <label>Shop name (as printed on bills) *<input {...f('shop_name', true)} placeholder="e.g. SHARMA AUTO WORKS" /></label>
      <label>Address *<input {...f('address')} placeholder="Shop no., road, area, city, state" /></label>
      <div className="row2">
        <label>Phone *<input inputMode="tel" {...f('phone')} /></label>
        <label>GSTIN *<input value={s.gstin} onChange={(e) => onGstin(e.target.value)} placeholder="15 characters" maxLength={15} /></label>
      </div>
      <div className="row2">
        <label>State *
          <select value={s.state_code} onChange={(e) => {
            const st = GST_STATES.find((x) => x.code === e.target.value);
            setS({ ...s, state_code: st?.code ?? '', state_name: st?.name ?? '' });
          }}>
            <option value="">Choose…</option>
            {GST_STATES.map((x) => <option key={x.code} value={x.code}>{x.name} ({x.code})</option>)}
          </select>
        </label>
        <label>Bill number prefix *<input {...f('invoice_prefix', true)} maxLength={8} placeholder="e.g. INV" /></label>
      </div>
      <p className="muted small">Bills will be numbered <b>{prefix}/26-27/0001</b>, 0002… and restart at 0001 every 1 April. Use your shop's initials. Change it only at the start of a financial year.</p>
      <label>Terms &amp; conditions (one per line)<textarea rows={4} {...f('terms')} /></label>

      <div className="logo-row">
        <img src={s.logo_data_url || placeholderLogoUrl(s.shop_name)} alt="Logo" />
        <div>
          <label className="file-btn">Upload logo<input type="file" accept="image/png,image/jpeg" onChange={onLogo} /></label>
          {s.logo_data_url && <button className="ghost" onClick={() => setS({ ...s, logo_data_url: null })}>Use initials instead</button>}
          <p className="muted small">PNG or JPG, square looks best. Until you upload one, your shop's initials are used.</p>
        </div>
      </div>
      {err && <p className="err">{err}</p>}
      {msg && <div className="ok">{msg}</div>}
      <button className="primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
    </div>
  );
}
