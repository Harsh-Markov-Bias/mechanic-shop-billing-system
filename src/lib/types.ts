export type PayMode = 'Cash' | 'UPI' | 'Card';

export interface Settings {
  shop_name: string;
  address: string;
  phone: string;
  gstin: string;
  state_name: string;
  state_code: string;
  invoice_prefix: string;
  terms: string;
  logo_data_url: string | null;
}

export interface Part {
  name: string;
  hsn: string | null;
  gst_rate: number;
  last_price: number | null;
  price_incl_gst: boolean;
}

export interface CustomerHit {
  name: string;
  mobile: string;
  vehicles: { reg_no: string; make_model: string | null }[];
}

export interface VehicleHit {
  reg_no: string;
  make_model: string | null;
  customer: { name: string; mobile: string } | null;
  last_odometer: number | null;
}

export interface BillItem {
  sn: number;
  description: string;
  hsn: string | null;
  qty: number;
  price: number;
  price_incl_gst: boolean;
  discount: number;
  gst_rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  amount: number;
}

export interface Payment {
  id: string;
  paid_on: string;
  amount: number;
  mode: PayMode;
  note: string | null;
}

export interface Bill {
  id: string;
  bill_no: string;
  fy: string;
  seq: number;
  bill_date: string;
  customer_name: string;
  mobile: string;
  vehicle_no: string | null;
  make_model: string | null;
  odometer: number | null;
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  discount_total: number;
  round_off: number;
  grand_total: number;
  status: 'issued' | 'cancelled';
  cancel_reason: string | null;
  cancelled_at: string | null;
  created_at: string;
  paid: number;
  due: number;
}

export interface BillFull extends Bill {
  items: BillItem[];
  payments: Payment[];
}

export interface IssuePayload {
  bill_date: string;
  customer_name: string;
  mobile: string;
  vehicle_no: string;
  make_model: string;
  odometer: string;
  taxable_total: number;
  cgst_total: number;
  sgst_total: number;
  discount_total: number;
  round_off: number;
  grand_total: number;
  items: Omit<BillItem, 'sn'>[];
  payment: { amount: number; mode: PayMode } | null;
}

export interface BillFilter {
  search?: string;
  from?: string;
  to?: string;
  status?: 'all' | 'issued' | 'cancelled' | 'pending';
}

export interface ExportData {
  customers: { name: string; mobile: string; created_at: string }[];
  vehicles: { reg_no: string; make_model: string | null; mobile: string | null }[];
  bills: Bill[];
  items: (BillItem & { bill_no: string; bill_date: string; status: string })[];
  payments: (Payment & { bill_no: string })[];
}

export interface Api {
  mode: 'cloud' | 'demo';
  getSession(): Promise<{ email: string } | null>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  onAuthChange(cb: () => void): () => void;

  getSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;
  listParts(): Promise<Part[]>;
  /** "Make Model" values saved on vehicles from past bills */
  listVehicleModels(): Promise<string[]>;
  findCustomer(mobile: string): Promise<CustomerHit | null>;
  findVehicle(regNo: string): Promise<VehicleHit | null>;

  issueBill(p: IssuePayload): Promise<{ id: string; bill_no: string }>;
  listBills(f: BillFilter): Promise<Bill[]>;
  getBill(id: string): Promise<BillFull>;
  cancelBill(id: string, reason: string): Promise<void>;
  addPayment(billId: string, amount: number, mode: PayMode, paidOn: string, note?: string): Promise<void>;
  listPending(): Promise<Bill[]>;
  vehicleHistory(regNo: string): Promise<BillFull[]>;
  exportData(from?: string, to?: string): Promise<ExportData>;
}

export const normMobile = (s: string) => s.replace(/\D/g, '').slice(-10);
export const normReg = (s: string) => s.toUpperCase().replace(/\s+/g, '');
