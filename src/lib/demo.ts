// Demo mode: used when the app isn't connected to Supabase yet.
// Data lives only in this browser (localStorage). Mirrors the rules in supabase/schema.sql.
import {
  JobConflict, normMobile, normReg, type Job,
  type Api, type Bill, type BillFull, type ExportData, type Part, type PayMode, type Settings,
} from './types';

interface Db {
  settings: Settings;
  customers: { id: string; name: string; mobile: string; created_at: string }[];
  vehicles: { reg_no: string; customer_id: string; make_model: string | null }[];
  parts: Part[];
  counters: Record<string, number>;
  bills: Omit<BillFull, 'paid' | 'due'>[];
  jobs?: Job[];
}

const KEY = 'shop-billing-demo-db';

export const DEFAULT_SETTINGS: Settings = {
  shop_name: '',
  address: '',
  phone: '',
  gstin: '',
  state_name: '',
  state_code: '',
  invoice_prefix: 'INV',
  terms: 'Goods once sold will not be taken back.\nWarranty / services are provided only by the manufacturer of the goods.\nWarranty is as per company policy and will be provided by the company.',
  logo_data_url: null,
};

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* fall through */ }
  return { settings: DEFAULT_SETTINGS, customers: [], vehicles: [], parts: [], counters: {}, bills: [] };
}
function save(db: Db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}
const uid = () => crypto.randomUUID();

export function fyOf(d: string): string {
  const [y, m] = d.split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${String(start % 100).padStart(2, '0')}-${String((start + 1) % 100).padStart(2, '0')}`;
}

function withBal(b: Db['bills'][number]): BillFull {
  const paid = Math.round(b.payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
  const due = b.status === 'cancelled' ? 0 : Math.max(Math.round((b.grand_total - paid) * 100) / 100, 0);
  return { ...b, paid, due };
}
const strip = (b: BillFull): Bill => { const { items: _i, payments: _p, ...rest } = b; return rest; };

export function demoApi(): Api {
  return {
    mode: 'demo',
    async getSession() { return { email: 'demo' }; },
    async signIn() { /* no login in demo */ },
    async signOut() { /* nothing */ },
    onAuthChange() { return () => {}; },

    async getSettings() { return load().settings; },
    async saveSettings(s) { const db = load(); db.settings = s; save(db); },
    async listParts() { return load().parts; },

    async listVehicleModels() {
      return [...new Set(load().vehicles.map((v) => v.make_model).filter((x): x is string => !!x))];
    },
    async findCustomer(mobile) {
      const db = load();
      const c = db.customers.find((x) => x.mobile === normMobile(mobile));
      if (!c) return null;
      return { name: c.name, mobile: c.mobile, vehicles: db.vehicles.filter((v) => v.customer_id === c.id).map(({ reg_no, make_model }) => ({ reg_no, make_model })) };
    },
    async findVehicle(regNo) {
      const db = load();
      const v = db.vehicles.find((x) => x.reg_no === normReg(regNo));
      if (!v) return null;
      const c = db.customers.find((x) => x.id === v.customer_id);
      const last = db.bills.filter((b) => b.vehicle_no === v.reg_no && b.odometer != null)
        .sort((a, b) => b.bill_date.localeCompare(a.bill_date))[0];
      return { reg_no: v.reg_no, make_model: v.make_model, customer: c ? { name: c.name, mobile: c.mobile } : null, last_odometer: last?.odometer ?? null };
    },

    async issueBill(p) {
      const db = load();
      const mobile = normMobile(p.mobile);
      if (mobile.length !== 10) throw new Error('Mobile number must have 10 digits');
      if (!p.customer_name.trim()) throw new Error('Customer name is required');
      if (!p.items.length) throw new Error('Add at least one part');
      if (p.job_id) {
        const before = (db.jobs ?? []).length;
        db.jobs = (db.jobs ?? []).filter((j) => j.id !== p.job_id);
        if (db.jobs.length === before) throw new Error('This job has already been billed or discarded on another device');
      }
      const now = new Date().toISOString();

      let c = db.customers.find((x) => x.mobile === mobile);
      if (c) c.name = p.customer_name.trim();
      else { c = { id: uid(), name: p.customer_name.trim(), mobile, created_at: now }; db.customers.push(c); }

      const reg = normReg(p.vehicle_no);
      if (reg) {
        const v = db.vehicles.find((x) => x.reg_no === reg);
        if (v) { v.customer_id = c.id; v.make_model = p.make_model.trim() || v.make_model; }
        else db.vehicles.push({ reg_no: reg, customer_id: c.id, make_model: p.make_model.trim() || null });
      }

      const fy = fyOf(p.bill_date);
      const seq = (db.counters[fy] ?? 0) + 1;
      db.counters[fy] = seq;
      const bill_no = `${db.settings.invoice_prefix}/${fy}/${String(seq).padStart(4, '0')}`;
      const id = uid();
      db.bills.push({
        id, bill_no, fy, seq, bill_date: p.bill_date,
        customer_name: p.customer_name.trim(), mobile, vehicle_no: reg || null,
        make_model: p.make_model.trim() || null, odometer: p.odometer ? Number(p.odometer) : null,
        taxable_total: p.taxable_total, cgst_total: p.cgst_total, sgst_total: p.sgst_total,
        discount_total: p.discount_total, round_off: p.round_off, grand_total: p.grand_total,
        status: 'issued', cancel_reason: null, cancelled_at: null, created_at: now,
        items: p.items.map((it, i) => ({ ...it, sn: i + 1 })),
        payments: p.payment && p.payment.amount > 0
          ? [{ id: uid(), paid_on: p.bill_date, amount: Math.min(p.payment.amount, p.grand_total), mode: p.payment.mode, note: null }]
          : [],
      });
      for (const it of p.items) {
        db.parts = db.parts.filter((x) => x.name !== it.description);
        db.parts.unshift({ name: it.description, hsn: it.hsn, gst_rate: it.gst_rate, last_price: it.price, price_incl_gst: it.price_incl_gst });
      }
      save(db);
      return { id, bill_no };
    },

    async listBills(f) {
      const s = (f.search ?? '').trim().toLowerCase();
      const r = normReg(s).toLowerCase();
      return load().bills.map(withBal)
        .filter((b) => !f.from || b.bill_date >= f.from)
        .filter((b) => !f.to || b.bill_date <= f.to)
        .filter((b) => !f.status || f.status === 'all' || (f.status === 'pending' ? b.due > 0 : b.status === f.status))
        .filter((b) => !s || b.bill_no.toLowerCase().includes(s) || b.customer_name.toLowerCase().includes(s)
          || b.mobile.includes(s.replace(/\D/g, '') || s) || (b.vehicle_no ?? '').toLowerCase().includes(r))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map(strip);
    },
    async getBill(id) {
      const b = load().bills.find((x) => x.id === id);
      if (!b) throw new Error('Bill not found');
      return withBal(b);
    },
    async cancelBill(id, reason) {
      const db = load();
      const b = db.bills.find((x) => x.id === id);
      if (!b) throw new Error('Bill not found');
      if (b.status === 'cancelled') throw new Error('Already cancelled');
      b.status = 'cancelled'; b.cancel_reason = reason; b.cancelled_at = new Date().toISOString();
      save(db);
    },
    async addPayment(billId, amount, mode: PayMode, paidOn, note) {
      const db = load();
      const b = db.bills.find((x) => x.id === billId);
      if (!b) throw new Error('Bill not found');
      b.payments.push({ id: uid(), paid_on: paidOn, amount, mode, note: note || null });
      save(db);
    },
    async listPending() {
      return load().bills.map(withBal).filter((b) => b.due > 0).sort((a, b) => a.bill_date.localeCompare(b.bill_date)).map(strip);
    },
    async vehicleHistory(regNo) {
      return load().bills.filter((b) => b.vehicle_no === normReg(regNo)).map(withBal)
        .sort((a, b) => b.bill_date.localeCompare(a.bill_date));
    },
    async listJobs() {
      return [...(load().jobs ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .map(({ data: _d, ...rest }) => rest);
    },
    async getJob(id) {
      const j = (load().jobs ?? []).find((x) => x.id === id);
      if (!j) throw new Error('This job is no longer open — it may have been billed or discarded.');
      return j;
    },
    async createJob(f) {
      const db = load(); const now = new Date().toISOString();
      const j: Job = { ...f, id: uid(), version: 1, created_at: now, updated_at: now };
      db.jobs = [...(db.jobs ?? []), j]; save(db);
      return { id: j.id, version: 1 };
    },
    async saveJob(id, f, version) {
      const db = load(); const j = (db.jobs ?? []).find((x) => x.id === id);
      if (!j || j.version !== version) throw new JobConflict();
      Object.assign(j, f, { version: version + 1, updated_at: new Date().toISOString() }); save(db);
      return j.version;
    },
    async deleteJob(id) {
      const db = load(); db.jobs = (db.jobs ?? []).filter((x) => x.id !== id); save(db);
    },

    async exportData(from, to) {
      const db = load();
      const bills = db.bills.map(withBal).filter((b) => (!from || b.bill_date >= from) && (!to || b.bill_date <= to))
        .sort((a, b) => a.bill_date.localeCompare(b.bill_date) || a.seq - b.seq);
      const byId = new Map(db.customers.map((c) => [c.id, c.mobile]));
      const out: ExportData = {
        customers: db.customers.map(({ name, mobile, created_at }) => ({ name, mobile, created_at })),
        vehicles: db.vehicles.map((v) => ({ reg_no: v.reg_no, make_model: v.make_model, mobile: byId.get(v.customer_id) ?? null })),
        bills,
        items: bills.flatMap((b) => b.items.map((i) => ({ ...i, bill_no: b.bill_no, bill_date: b.bill_date, status: b.status }))),
        payments: bills.flatMap((b) => b.payments.map((p) => ({ ...p, bill_no: b.bill_no }))),
      };
      return out;
    },
  };
}
