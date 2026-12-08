import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  JobConflict, normMobile, normReg, type Job, type JobSummary,
  type Api, type Bill, type BillFilter, type BillFull, type BillItem, type ExportData, type Payment, type Settings,
} from './types';

const NUM_BILL = ['taxable_total', 'cgst_total', 'sgst_total', 'discount_total', 'round_off', 'grand_total'] as const;
const NUM_ITEM = ['qty', 'price', 'discount', 'gst_rate', 'taxable', 'cgst', 'sgst', 'amount'] as const;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

function nums<T extends Row>(r: T, keys: readonly string[]): T {
  const o: Row = { ...r };
  for (const k of keys) if (o[k] != null) o[k] = Number(o[k]);
  return o as T;
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

/** PostgREST .or() breaks on commas/brackets — strip them from user search text. */
const clean = (s: string) => s.replace(/[,()*%\\]/g, ' ').trim();

export function cloudApi(url: string, key: string): Api {
  const sb: SupabaseClient = createClient(url, key, { auth: { persistSession: true } });

  async function attachBalances(rows: Row[]): Promise<Bill[]> {
    if (!rows.length) return [];
    const bal = check(await sb.from('bill_balances').select('bill_id, paid, due').in('bill_id', rows.map((r) => r.id))) as Row[];
    const m = new Map(bal.map((b) => [b.bill_id, b]));
    return rows.map((r) => ({
      ...nums(r, NUM_BILL),
      paid: Number(m.get(r.id)?.paid ?? 0),
      due: Number(m.get(r.id)?.due ?? 0),
    })) as Bill[];
  }

  async function full(rows: Row[]): Promise<BillFull[]> {
    const bills = await attachBalances(rows);
    if (!bills.length) return [];
    const ids = bills.map((b) => b.id);
    const items = check(await sb.from('bill_items').select('*').in('bill_id', ids).order('sn')) as Row[];
    const pays = check(await sb.from('payments').select('*').in('bill_id', ids).order('paid_on')) as Row[];
    return bills.map((b) => ({
      ...b,
      items: items.filter((i) => i.bill_id === b.id).map((i) => nums(i, NUM_ITEM) as unknown as BillItem),
      payments: pays.filter((p) => p.bill_id === b.id).map((p) => ({ ...p, amount: Number(p.amount) }) as Payment),
    }));
  }

  return {
    mode: 'cloud',

    async getSession() {
      const { data } = await sb.auth.getSession();
      return data.session ? { email: data.session.user.email ?? '' } : null;
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Wrong email or password' : error.message);
    },
    async signOut() {
      await sb.auth.signOut();
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange(() => cb());
      return () => data.subscription.unsubscribe();
    },

    async getSettings() {
      return check(await sb.from('settings').select('*').eq('id', 1).single()) as Settings;
    },
    async saveSettings(s) {
      check(await sb.from('settings').update({ ...s, updated_at: new Date().toISOString() }).eq('id', 1));
    },
    async listParts() {
      const rows = check(await sb.from('parts').select('*').order('updated_at', { ascending: false }).limit(2000)) as Row[];
      return rows.map((r) => ({ ...r, gst_rate: Number(r.gst_rate), last_price: r.last_price == null ? null : Number(r.last_price) })) as never;
    },
    async listVehicleModels() {
      const rows = check(await sb.from('vehicles').select('make_model').not('make_model', 'is', null).limit(5000)) as Row[];
      return [...new Set(rows.map((r) => r.make_model as string))];
    },
    async findCustomer(mobile) {
      const m = normMobile(mobile);
      if (m.length !== 10) return null;
      const c = check(await sb.from('customers').select('id, name, mobile').eq('mobile', m).maybeSingle()) as Row | null;
      if (!c) return null;
      const v = check(await sb.from('vehicles').select('reg_no, make_model').eq('customer_id', c.id)) as Row[];
      return { name: c.name, mobile: c.mobile, vehicles: v as never };
    },
    async findVehicle(regNo) {
      const r = normReg(regNo);
      if (r.length < 4) return null;
      const v = check(await sb.from('vehicles').select('reg_no, make_model, customers(name, mobile)').eq('reg_no', r).maybeSingle()) as Row | null;
      if (!v) return null;
      const last = check(await sb.from('bills').select('odometer').eq('vehicle_no', r).not('odometer', 'is', null)
        .order('bill_date', { ascending: false }).limit(1)) as Row[];
      return { reg_no: v.reg_no, make_model: v.make_model, customer: v.customers ?? null, last_odometer: last[0]?.odometer ?? null };
    },

    async issueBill(p) {
      return check(await sb.rpc('issue_bill', { p })) as { id: string; bill_no: string };
    },
    async listBills(f: BillFilter) {
      let q = sb.from('bills').select('*').order('created_at', { ascending: false }).limit(500);
      if (f.from) q = q.gte('bill_date', f.from);
      if (f.to) q = q.lte('bill_date', f.to);
      if (f.status === 'issued' || f.status === 'pending') q = q.eq('status', 'issued');
      if (f.status === 'cancelled') q = q.eq('status', 'cancelled');
      const s = clean(f.search ?? '');
      if (s) {
        const r = normReg(s);
        q = q.or(`bill_no.ilike.*${s}*,customer_name.ilike.*${s}*,mobile.ilike.*${s.replace(/\D/g, '') || s}*,vehicle_no.ilike.*${r}*`);
      }
      const bills = await attachBalances(check(await q) as Row[]);
      return f.status === 'pending' ? bills.filter((b) => b.due > 0) : bills;
    },
    async getBill(id) {
      const rows = check(await sb.from('bills').select('*').eq('id', id)) as Row[];
      if (!rows.length) throw new Error('Bill not found');
      return (await full(rows))[0];
    },
    async cancelBill(id, reason) {
      check(await sb.from('bills').update({ status: 'cancelled', cancel_reason: reason }).eq('id', id));
    },
    async addPayment(billId, amount, mode, paidOn, note) {
      check(await sb.from('payments').insert({ bill_id: billId, amount, mode, paid_on: paidOn, note: note || null }));
    },
    async listPending() {
      const bal = check(await sb.from('bill_balances').select('bill_id').gt('due', 0)) as Row[];
      if (!bal.length) return [];
      const rows = check(await sb.from('bills').select('*').in('id', bal.map((b) => b.bill_id)).order('bill_date')) as Row[];
      return attachBalances(rows);
    },
    async vehicleHistory(regNo) {
      const rows = check(await sb.from('bills').select('*').eq('vehicle_no', normReg(regNo)).order('bill_date', { ascending: false })) as Row[];
      return full(rows);
    },
    async listJobs() {
      const rows = check(await sb.from('jobs')
        .select('id, vehicle_no, make_model, customer_name, mobile, item_count, total, version, created_at, updated_at')
        .order('updated_at', { ascending: false })) as Row[];
      return rows.map((r) => ({ ...r, total: Number(r.total) })) as JobSummary[];
    },
    async getJob(id) {
      const rows = check(await sb.from('jobs').select('*').eq('id', id)) as Row[];
      if (!rows.length) throw new Error('This job is no longer open — it may have been billed or discarded.');
      return { ...rows[0], total: Number(rows[0].total) } as Job;
    },
    async createJob(f) {
      return check(await sb.from('jobs').insert(f).select('id, version').single()) as { id: string; version: number };
    },
    async saveJob(id, f, version) {
      const rows = check(await sb.from('jobs').update(f).eq('id', id).eq('version', version).select('version')) as Row[];
      if (!rows.length) throw new JobConflict();
      return rows[0].version as number;
    },
    async deleteJob(id) {
      check(await sb.from('jobs').delete().eq('id', id));
    },

    async exportData(from, to) {
      let q = sb.from('bills').select('*').order('bill_date').order('seq');
      if (from) q = q.gte('bill_date', from);
      if (to) q = q.lte('bill_date', to);
      const bills = await full(check(await q) as Row[]);
      const customers = check(await sb.from('customers').select('id, name, mobile, created_at').order('name')) as Row[];
      const vehicles = check(await sb.from('vehicles').select('reg_no, make_model, customer_id').order('reg_no')) as Row[];
      const byId = new Map(customers.map((c) => [c.id, c.mobile]));
      const data: ExportData = {
        customers: customers.map(({ name, mobile, created_at }) => ({ name, mobile, created_at })),
        vehicles: vehicles.map((v) => ({ reg_no: v.reg_no, make_model: v.make_model, mobile: byId.get(v.customer_id) ?? null })),
        bills,
        items: bills.flatMap((b) => b.items.map((i) => ({ ...i, bill_no: b.bill_no, bill_date: b.bill_date, status: b.status }))),
        payments: bills.flatMap((b) => b.payments.map((p) => ({ ...p, bill_no: b.bill_no }))),
      };
      return data;
    },
  };
}
