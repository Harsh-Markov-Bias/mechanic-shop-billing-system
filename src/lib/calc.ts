// GST calculations. Everything is done in paise (integers) to avoid
// floating-point errors, then converted back to rupees.

export interface LineInput {
  description: string;
  hsn: string;
  qty: number;
  price: number;          // per unit, as typed by the user
  priceInclGst: boolean;  // true = price already includes GST
  discount: number;       // ₹ off this line, in the same terms as price (incl./excl. GST)
  gstRate: number;        // e.g. 18
}

export interface LineResult extends LineInput {
  taxable: number;
  cgst: number;
  sgst: number;
  amount: number;
}

export interface TaxRow {
  rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  totalTax: number;
}

export interface BillTotals {
  lines: LineResult[];
  taxSummary: TaxRow[];
  discountTotal: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  totalTax: number;
  beforeRound: number;
  roundOff: number;
  grandTotal: number;
}

const toPaise = (rupees: number) => Math.round(rupees * 100);
const toRupees = (paise: number) => paise / 100;

/** Round half away from zero (what most people & CAs expect). */
const roundHalf = (x: number) => Math.sign(x) * Math.round(Math.abs(x));

export function calcLine(l: LineInput): LineResult {
  const qty = Number(l.qty) || 0;
  const priceP = toPaise(Number(l.price) || 0);
  const discP = toPaise(Number(l.discount) || 0);
  const rate = Number(l.gstRate) || 0;

  // line value in paise, before or including GST depending on mode
  const grossP = Math.max(roundHalf(qty * priceP) - discP, 0);

  let taxableP: number;
  if (l.priceInclGst) {
    taxableP = roundHalf((grossP * 100) / (100 + rate));
  } else {
    taxableP = grossP;
  }
  // CGST and SGST are each half the rate, computed on the taxable value,
  // so the two halves are always equal and verifiable (taxable × 9%).
  const halfP = roundHalf((taxableP * rate) / 200);

  return {
    ...l,
    qty,
    price: toRupees(priceP),
    discount: toRupees(discP),
    gstRate: rate,
    taxable: toRupees(taxableP),
    cgst: toRupees(halfP),
    sgst: toRupees(halfP),
    amount: toRupees(taxableP + 2 * halfP),
  };
}

export function calcBill(inputs: LineInput[]): BillTotals {
  const lines = inputs.filter((l) => l.description.trim() !== '' && Number(l.qty) > 0).map(calcLine);

  const byRate = new Map<number, TaxRow>();
  let taxableP = 0, cgstP = 0, sgstP = 0, discP = 0;
  for (const l of lines) {
    const row = byRate.get(l.gstRate) ?? { rate: l.gstRate, taxable: 0, cgst: 0, sgst: 0, totalTax: 0 };
    row.taxable += toPaise(l.taxable);
    row.cgst += toPaise(l.cgst);
    row.sgst += toPaise(l.sgst);
    byRate.set(l.gstRate, row);
    taxableP += toPaise(l.taxable);
    cgstP += toPaise(l.cgst);
    sgstP += toPaise(l.sgst);
    discP += toPaise(l.discount);
  }
  const taxSummary = [...byRate.values()]
    .sort((a, b) => a.rate - b.rate)
    .map((r) => ({
      rate: r.rate,
      taxable: toRupees(r.taxable),
      cgst: toRupees(r.cgst),
      sgst: toRupees(r.sgst),
      totalTax: toRupees(r.cgst + r.sgst),
    }));

  const beforeRoundP = taxableP + cgstP + sgstP;
  const grandP = roundHalf(beforeRoundP / 100) * 100; // nearest rupee
  return {
    lines,
    taxSummary,
    discountTotal: toRupees(discP),
    taxableTotal: toRupees(taxableP),
    cgstTotal: toRupees(cgstP),
    sgstTotal: toRupees(sgstP),
    totalTax: toRupees(cgstP + sgstP),
    beforeRound: toRupees(beforeRoundP),
    roundOff: toRupees(grandP - beforeRoundP),
    grandTotal: toRupees(grandP),
  };
}

// ---------- Amount in words (Indian system: thousand, lakh, crore) ----------
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigits(n: number): string {
  if (n < 20) return ONES[n];
  return (TENS[Math.floor(n / 10)] + ' ' + ONES[n % 10]).trim();
}
function threeDigits(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  return [h ? ONES[h] + ' Hundred' : '', r ? twoDigits(r) : ''].filter(Boolean).join(' ');
}
function intToWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  if (crore) parts.push(intToWords(crore) + ' Crore');
  if (lakh) parts.push(twoDigits(lakh) + ' Lakh');
  if (thousand) parts.push(twoDigits(thousand) + ' Thousand');
  if (n) parts.push(threeDigits(n));
  return parts.join(' ');
}

export function amountInWords(rupees: number): string {
  const paise = Math.round(Math.abs(rupees) * 100);
  const r = Math.floor(paise / 100), p = paise % 100;
  let s = intToWords(r) + ' Rupees';
  if (p) s += ' and ' + twoDigits(p) + ' Paise';
  return s + ' Only';
}

// ---------- Formatting ----------
const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (n: number) => inr.format(n);
export const rupee = (n: number) => '₹' + inr.format(n);

/** 2026-12-08 → 08-12-2026 */
export function ddmmyyyy(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}-${m}-${y}`;
}

/** Today's date in India as YYYY-MM-DD */
export function todayIST(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

/** RJ14CY8512 → RJ14 CY 8512 (leaves unusual formats as they are) */
export function prettyReg(reg: string): string {
  const m = reg.match(/^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/);
  return m ? [m[1] + m[2], m[3], m[4]].filter(Boolean).join(' ') : reg;
}

/** BDWC/26-27/0001 → BDWC-26-27-0001.pdf */
export const pdfFileName = (billNo: string) => billNo.replace(/[\\/:*?"<>|]/g, '-') + '.pdf';
