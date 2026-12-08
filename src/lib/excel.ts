import ExcelJS from 'exceljs';
import { ddmmyyyy, prettyReg } from './calc';
import type { ExportData } from './types';

type Col = { header: string; key: string; width: number; money?: boolean };

function sheet(wb: ExcelJS.Workbook, name: string, cols: Col[], rows: Record<string, unknown>[]) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width }));
  ws.addRows(rows);
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } };
  cols.forEach((c, i) => { if (c.money) ws.getColumn(i + 1).numFmt = '#,##,##0.00'; });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return ws;
}

export async function buildWorkbook(d: ExportData): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Shop Billing';

  sheet(wb, 'Bills', [
    { header: 'Bill No.', key: 'bill_no', width: 18 },
    { header: 'Date', key: 'date', width: 12 },
    { header: 'Customer', key: 'customer_name', width: 24 },
    { header: 'Mobile', key: 'mobile', width: 13 },
    { header: 'Vehicle No.', key: 'vehicle', width: 15 },
    { header: 'Make / Model', key: 'make_model', width: 18 },
    { header: 'Odometer (km)', key: 'odometer', width: 13 },
    { header: 'Taxable', key: 'taxable_total', width: 12, money: true },
    { header: 'CGST', key: 'cgst_total', width: 11, money: true },
    { header: 'SGST', key: 'sgst_total', width: 11, money: true },
    { header: 'Discount', key: 'discount_total', width: 10, money: true },
    { header: 'Round Off', key: 'round_off', width: 10, money: true },
    { header: 'Grand Total', key: 'grand_total', width: 13, money: true },
    { header: 'Paid', key: 'paid', width: 12, money: true },
    { header: 'Due', key: 'due', width: 12, money: true },
    { header: 'Status', key: 'status', width: 11 },
    { header: 'Cancel Reason', key: 'cancel_reason', width: 22 },
  ], d.bills.map((b) => ({
    ...b, date: ddmmyyyy(b.bill_date), vehicle: b.vehicle_no ? prettyReg(b.vehicle_no) : '',
    status: b.status === 'cancelled' ? 'Cancelled' : b.due > 0 ? (b.paid > 0 ? 'Part paid' : 'Pending') : 'Paid',
  })));

  sheet(wb, 'Line Items', [
    { header: 'Bill No.', key: 'bill_no', width: 18 },
    { header: 'Date', key: 'date', width: 12 },
    { header: 'S.N.', key: 'sn', width: 6 },
    { header: 'Description', key: 'description', width: 34 },
    { header: 'HSN', key: 'hsn', width: 9 },
    { header: 'Qty', key: 'qty', width: 7 },
    { header: 'Price', key: 'price', width: 11, money: true },
    { header: 'Price incl. GST?', key: 'incl', width: 14 },
    { header: 'Discount', key: 'discount', width: 10, money: true },
    { header: 'GST %', key: 'gst_rate', width: 7 },
    { header: 'Taxable', key: 'taxable', width: 12, money: true },
    { header: 'CGST', key: 'cgst', width: 11, money: true },
    { header: 'SGST', key: 'sgst', width: 11, money: true },
    { header: 'Amount', key: 'amount', width: 12, money: true },
    { header: 'Bill Status', key: 'status', width: 11 },
  ], d.items.map((i) => ({ ...i, date: ddmmyyyy(i.bill_date), incl: i.price_incl_gst ? 'Yes' : 'No', status: i.status === 'cancelled' ? 'Cancelled' : 'Issued' })));

  // Monthly GST summary — issued bills only (cancelled bills are excluded from tax)
  const m = new Map<string, { month: string; rate: number; bills: Set<string>; taxable: number; cgst: number; sgst: number }>();
  for (const i of d.items) {
    if (i.status === 'cancelled') continue;
    const month = i.bill_date.slice(0, 7);
    const k = `${month}|${i.gst_rate}`;
    const r = m.get(k) ?? { month, rate: i.gst_rate, bills: new Set(), taxable: 0, cgst: 0, sgst: 0 };
    r.bills.add(i.bill_no);
    r.taxable += Math.round(i.taxable * 100); r.cgst += Math.round(i.cgst * 100); r.sgst += Math.round(i.sgst * 100);
    m.set(k, r);
  }
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  sheet(wb, 'Monthly GST', [
    { header: 'Month', key: 'label', width: 11 },
    { header: 'GST %', key: 'rate', width: 7 },
    { header: 'No. of Bills', key: 'count', width: 11 },
    { header: 'Taxable', key: 'taxable', width: 14, money: true },
    { header: 'CGST', key: 'cgst', width: 12, money: true },
    { header: 'SGST', key: 'sgst', width: 12, money: true },
    { header: 'Total Tax', key: 'tax', width: 13, money: true },
  ], [...m.values()].sort((a, b) => a.month.localeCompare(b.month) || a.rate - b.rate).map((r) => ({
    label: `${MONTHS[Number(r.month.slice(5)) - 1]} ${r.month.slice(0, 4)}`, rate: r.rate, count: r.bills.size,
    taxable: r.taxable / 100, cgst: r.cgst / 100, sgst: r.sgst / 100, tax: (r.cgst + r.sgst) / 100,
  })));

  sheet(wb, 'Payments', [
    { header: 'Bill No.', key: 'bill_no', width: 18 },
    { header: 'Date', key: 'date', width: 12 },
    { header: 'Amount', key: 'amount', width: 12, money: true },
    { header: 'Mode', key: 'mode', width: 8 },
    { header: 'Note', key: 'note', width: 24 },
  ], d.payments.map((p) => ({ ...p, date: ddmmyyyy(p.paid_on) })));

  sheet(wb, 'Customers', [
    { header: 'Name', key: 'name', width: 26 },
    { header: 'Mobile', key: 'mobile', width: 13 },
    { header: 'Vehicles', key: 'vehicles', width: 40 },
    { header: 'First Visit', key: 'first', width: 12 },
  ], d.customers.map((c) => ({
    name: c.name, mobile: c.mobile, first: ddmmyyyy(c.created_at),
    vehicles: d.vehicles.filter((v) => v.mobile === c.mobile).map((v) => prettyReg(v.reg_no) + (v.make_model ? ` (${v.make_model})` : '')).join(', '),
  })));

  return wb;
}

export async function downloadWorkbook(d: ExportData, fileName: string) {
  const wb = await buildWorkbook(d);
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url; a.download = fileName; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
