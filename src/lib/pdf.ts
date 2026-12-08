// Builds the A4 tax invoice PDF. Roboto (bundled with pdfmake) includes the ₹ symbol,
// so the bill looks identical on every PC and phone.
import pdfMake from 'pdfmake/build/pdfmake';
import vfs from 'pdfmake/build/vfs_fonts';
import { amountInWords, ddmmyyyy, money, pdfFileName, prettyReg } from './calc';
import { placeholderLogoSvg } from './logo';
import type { BillFull, Settings } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
(pdfMake as any).addVirtualFileSystem(vfs);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Node = any;

const thin = {
  hLineWidth: () => 0.6, vLineWidth: () => 0.6,
  hLineColor: () => '#444', vLineColor: () => '#444',
  paddingLeft: () => 4, paddingRight: () => 4, paddingTop: () => 3, paddingBottom: () => 3,
};

const R = (t: string, extra: Node = {}) => ({ text: t, alignment: 'right', ...extra });

export function buildInvoiceDoc(b: BillFull, s: Settings, estimate = false): Node {
  const logo: Node = s.logo_data_url
    ? { image: s.logo_data_url, fit: [60, 60] }
    : { svg: placeholderLogoSvg(s.shop_name), width: 60, height: 60 };

  const head = ['S.N.', 'Description of Goods', 'HSN', 'Qty', 'Price', 'Total', 'GST %', 'GST Amt.', 'Amount (₹)']
    .map((t, i) => ({ text: t, bold: true, fillColor: '#eeeeee', alignment: i < 2 ? 'left' : i === 2 ? 'center' : 'right' }));

  const rows = b.items.map((it) => [
    String(it.sn),
    it.description,
    { text: it.hsn ?? '', alignment: 'center' },
    R(String(Number(it.qty.toFixed(2)))),
    { stack: [R(money(it.price)), it.price_incl_gst ? R('incl. GST', { fontSize: 6.5, color: '#666' }) : ''] },
    R(money(it.taxable)),
    R(`${it.gst_rate}%`),
    R(money(it.cgst + it.sgst)),
    R(money(it.amount)),
  ]);
  const sum = (f: (i: (typeof b.items)[number]) => number) => b.items.reduce((x, i) => x + Math.round(f(i) * 100), 0) / 100;
  const subtotal = sum((i) => i.amount);

  // tax summary grouped by rate
  const byRate = new Map<number, { t: number; c: number; s: number }>();
  for (const it of b.items) {
    const r = byRate.get(it.gst_rate) ?? { t: 0, c: 0, s: 0 };
    r.t += Math.round(it.taxable * 100); r.c += Math.round(it.cgst * 100); r.s += Math.round(it.sgst * 100);
    byRate.set(it.gst_rate, r);
  }
  const taxRows = [...byRate.entries()].sort((a, b2) => a[0] - b2[0]).map(([rate, r]) => [
    `${rate}%`, R(money(r.t / 100)), R(money(r.c / 100)), R(money(r.s / 100)), R(money((r.c + r.s) / 100)),
  ]);

  const paid = b.paid;
  const payModes = [...new Set(b.payments.map((p) => p.mode))].join(' + ');
  const payLine = b.status === 'cancelled' ? 'Cancelled'
    : b.due <= 0 ? `Paid${payModes ? ' (' + payModes + ')' : ''}`
    : paid > 0 ? `Partly paid (${payModes})` : 'Pending';

  const content: Node[] = [
    {
      columns: [
        { width: '*', text: [{ text: 'GSTIN: ', bold: true }, s.gstin] },
        { width: 'auto', text: estimate ? '' : 'Original Copy', italics: true },
      ],
      margin: [0, 0, 0, 6],
    },
    {
      columns: [
        { width: 70, stack: [logo] },
        {
          width: '*',
          stack: [
            { text: estimate ? 'ESTIMATE' : 'TAX INVOICE', bold: true, fontSize: 13, alignment: 'center' },
            { text: s.shop_name, bold: true, fontSize: 17, alignment: 'center', margin: [0, 2, 0, 2] },
            { text: s.address, alignment: 'center' },
            { text: `Tel.: ${s.phone}`, alignment: 'center' },
          ],
        },
        { width: 70, text: '' },
      ],
      margin: [0, 0, 0, 8],
    },
    {
      table: {
        widths: ['*', '*'],
        body: [[
          {
            stack: [
              { text: 'Customer Details', bold: true, margin: [0, 0, 0, 3] },
              { text: b.customer_name, bold: true },
              `Mobile: +91 ${b.mobile.slice(0, 5)} ${b.mobile.slice(5)}`,
              b.vehicle_no ? { text: [{ text: 'Vehicle No.: ', bold: true }, prettyReg(b.vehicle_no)] } : '',
              b.make_model ? `Make / Model: ${b.make_model}` : '',
              b.odometer != null ? `Odometer: ${b.odometer.toLocaleString('en-IN')} km` : '',
            ],
          },
          {
            stack: [
              estimate
                ? { text: 'Estimate — not a tax invoice', bold: true }
                : { text: [{ text: 'Invoice No.: ', bold: true }, { text: b.bill_no, bold: true }] },
              { text: [{ text: 'Dated: ', bold: true }, ddmmyyyy(b.bill_date)] },
              { text: [{ text: 'State: ', bold: true }, `${s.state_name} (${s.state_code})`] },
              { text: [{ text: 'Place of Supply: ', bold: true }, `${s.state_name} (${s.state_code})`] },
              { text: [{ text: 'Reverse Charge: ', bold: true }, 'No'] },
            ],
          },
        ]],
      },
      layout: thin,
      margin: [0, 0, 0, 8],
    },
    {
      table: {
        headerRows: 1,
        widths: [22, '*', 38, 30, 54, 58, 32, 50, 60],
        body: [
          head,
          ...rows,
          [{ text: 'Total', bold: true, colSpan: 5, alignment: 'right' }, '', '', '', '',
            R(money(sum((i) => i.taxable)), { bold: true }), '', R(money(sum((i) => i.cgst + i.sgst)), { bold: true }), R(money(subtotal), { bold: true })],
        ],
      },
      layout: thin,
      margin: [0, 0, 0, 8],
    },
    {
      columns: [
        {
          width: '*',
          stack: [
            { text: 'Tax Summary', bold: true, margin: [0, 0, 0, 3] },
            {
              table: {
                widths: [40, '*', '*', '*', '*'],
                body: [
                  ['Tax Rate', R('Taxable Amt.'), R('CGST Amt.'), R('SGST Amt.'), R('Total Tax')].map((c) =>
                    typeof c === 'string' ? { text: c, bold: true, fillColor: '#eeeeee' } : { ...c, bold: true, fillColor: '#eeeeee' }),
                  ...taxRows,
                  [{ text: 'Total', bold: true }, R(money(b.taxable_total), { bold: true }), R(money(b.cgst_total), { bold: true }),
                    R(money(b.sgst_total), { bold: true }), R(money(b.cgst_total + b.sgst_total), { bold: true })],
                ],
              },
              layout: thin,
            },
            { text: 'CGST and SGST are each half of the GST rate shown.', fontSize: 7, color: '#666', margin: [0, 2, 0, 0] },
          ],
        },
        { width: 12, text: '' },
        {
          width: 170,
          table: {
            widths: ['*', 'auto'],
            body: [
              ['Total before GST', R(money(b.taxable_total))],
              ['CGST', R(money(b.cgst_total))],
              ['SGST', R(money(b.sgst_total))],
              ...(b.discount_total ? [['Discount given', R(money(b.discount_total))]] : []),
              ['Rounded Off', R((b.round_off > 0 ? '+' : '') + money(b.round_off))],
              [{ text: 'Grand Total', bold: true, fontSize: 11 }, R('₹ ' + money(b.grand_total), { bold: true, fontSize: 11 })],
              ...(estimate ? [] : [['Payment', R(payLine)]]),
              ...(paid > 0 && b.due > 0 ? [['Paid', R(money(paid))], [{ text: 'Balance Due', bold: true }, R(money(b.due), { bold: true })]] : []),
            ],
          },
          layout: thin,
        },
      ],
      margin: [0, 0, 0, 8],
    },
    { text: [{ text: 'Amount in words: ', bold: true }, amountInWords(b.grand_total)], margin: [0, 0, 0, 10] },
    {
      table: {
        widths: ['*', 190],
        body: [[
          {
            stack: [
              { text: 'Terms & Conditions', bold: true, margin: [0, 0, 0, 3] },
              { ol: s.terms.split('\n').map((t) => t.trim()).filter(Boolean), fontSize: 8 },
            ],
          },
          {
            stack: [
              { text: `For ${s.shop_name}`, bold: true, alignment: 'right' },
              { text: 'Authorised Signatory', alignment: 'right', margin: [0, 40, 0, 0] },
            ],
          },
        ]],
      },
      layout: thin,
    },
    estimate
      ? { text: 'This is an estimate only. The final bill may differ if parts or prices change.', fontSize: 8, color: '#555', alignment: 'center', margin: [0, 6, 0, 0] }
      : { text: 'This is a computer generated invoice.', fontSize: 7, color: '#777', alignment: 'center', margin: [0, 6, 0, 0] },
  ];

  if (b.status === 'cancelled') {
    content.splice(1, 0, {
      text: `CANCELLED${b.cancel_reason ? ' — ' + b.cancel_reason : ''}`,
      color: '#b91c1c', bold: true, alignment: 'center', fontSize: 12, margin: [0, 0, 0, 6],
    });
  }

  return {
    pageSize: 'A4',
    pageMargins: [28, 28, 28, 28],
    info: { title: b.bill_no, author: s.shop_name },
    defaultStyle: { font: 'Roboto', fontSize: 9, lineHeight: 1.15 },
    watermark: b.status === 'cancelled' ? { text: 'CANCELLED', color: '#b91c1c', opacity: 0.12, bold: true } : undefined,
    content,
  };
}

export async function downloadInvoice(b: BillFull, s: Settings) {
  await pdfMake.createPdf(buildInvoiceDoc(b, s)).download(pdfFileName(b.bill_no));
}

export async function downloadEstimate(b: BillFull, s: Settings) {
  const who = (b.vehicle_no || b.customer_name || 'customer').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
  await pdfMake.createPdf(buildInvoiceDoc(b, s, true)).download(`Estimate-${who}-${b.bill_date}.pdf`);
}

export async function printInvoice(b: BillFull, s: Settings) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc: any = pdfMake.createPdf(buildInvoiceDoc(b, s));
  const blob: Blob = await doc.getBlob();
  const url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  if (w) setTimeout(() => { try { w.print(); } catch { /* user can print from the viewer */ } }, 800);
}

export async function shareInvoice(b: BillFull, s: Settings): Promise<boolean> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const doc: any = pdfMake.createPdf(buildInvoiceDoc(b, s));
  const blob: Blob = await doc.getBlob();
  const file = new File([blob], pdfFileName(b.bill_no), { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: b.bill_no, text: `Invoice ${b.bill_no} — ₹${money(b.grand_total)}` });
    return true;
  }
  return false;
}
