import { describe, expect, it } from 'vitest';
import { amountInWords, calcBill, calcLine, ddmmyyyy, pdfFileName, type LineInput } from './calc';

const line = (o: Partial<LineInput>): LineInput => ({
  description: 'Part', hsn: '4011', qty: 1, price: 0, priceInclGst: true, discount: 0, gstRate: 18, ...o,
});

describe('GST calculations', () => {
  it('reproduces the CEAT tyre bill: 2 × ₹3,550 incl. 18% GST = ₹7,100', () => {
    const b = calcBill([line({ description: 'CEAT 165/70R14', qty: 2, price: 3550 })]);
    expect(b.taxableTotal).toBe(6016.95);
    expect(b.cgstTotal).toBe(541.53);
    expect(b.sgstTotal).toBe(541.53);
    expect(b.grandTotal).toBe(7100);
    expect(b.roundOff).toBe(-0.01);
  });

  it('exclusive price adds GST on top', () => {
    const l = calcLine(line({ price: 3008.48, qty: 2, priceInclGst: false }));
    expect(l.taxable).toBe(6016.96);
    expect(l.cgst).toBe(541.53);
    expect(l.amount).toBe(7100.02);
  });

  it('discount is taken off before GST', () => {
    const l = calcLine(line({ price: 1000, priceInclGst: false, discount: 100 }));
    expect(l.taxable).toBe(900);
    expect(l.cgst).toBe(81);
    expect(l.amount).toBe(1062);
  });

  it('inclusive discount reduces the GST-inclusive value', () => {
    const b = calcBill([line({ price: 3550, qty: 2, discount: 100 })]); // pay 7000 incl.
    expect(b.grandTotal).toBe(7000);
    expect(b.discountTotal).toBe(100);
  });

  it('groups tax summary by rate', () => {
    const b = calcBill([
      line({ description: 'Tyre', price: 1180, gstRate: 18 }),
      line({ description: 'Tube', price: 1280, gstRate: 28 }),
      line({ description: 'Valve', price: 118, gstRate: 18 }),
    ]);
    expect(b.taxSummary.map((r) => r.rate)).toEqual([18, 28]);
    expect(b.taxSummary[0].taxable).toBe(1100);
    expect(b.taxSummary[0].totalTax).toBe(198);
    expect(b.taxSummary[1].taxable).toBe(1000);
    expect(b.taxSummary[1].cgst).toBe(140);
    expect(b.grandTotal).toBe(2578);
  });

  it('0% GST works', () => {
    const l = calcLine(line({ price: 250, gstRate: 0 }));
    expect(l.taxable).toBe(250);
    expect(l.amount).toBe(250);
  });

  it('ignores empty rows', () => {
    const b = calcBill([line({ description: '  ', price: 100 }), line({ price: 118 })]);
    expect(b.lines.length).toBe(1);
  });

  it('rounds to the nearest rupee both ways', () => {
    expect(calcBill([line({ price: 100.6, priceInclGst: false, gstRate: 0 })]).roundOff).toBe(0.4);
    expect(calcBill([line({ price: 100.4, priceInclGst: false, gstRate: 0 })]).roundOff).toBe(-0.4);
    expect(calcBill([line({ price: 100.5, priceInclGst: false, gstRate: 0 })]).grandTotal).toBe(101);
  });

  it('handles fractional quantities', () => {
    const l = calcLine(line({ qty: 1.5, price: 200, priceInclGst: false }));
    expect(l.taxable).toBe(300);
  });

  it('never goes negative when discount is larger than the line', () => {
    expect(calcLine(line({ price: 100, discount: 500 })).amount).toBe(0);
  });

  it('sums of many lines have no floating-point drift', () => {
    const b = calcBill(Array.from({ length: 50 }, () => line({ price: 0.1, priceInclGst: false, gstRate: 0 })));
    expect(b.taxableTotal).toBe(5);
  });
});

describe('Amount in words', () => {
  it.each([
    [7100, 'Seven Thousand One Hundred Rupees Only'],
    [0, 'Zero Rupees Only'],
    [15, 'Fifteen Rupees Only'],
    [100000, 'One Lakh Rupees Only'],
    [1234567, 'Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven Rupees Only'],
    [12500000, 'One Crore Twenty Five Lakh Rupees Only'],
    [118.5, 'One Hundred Eighteen Rupees and Fifty Paise Only'],
  ])('%s → %s', (n, w) => expect(amountInWords(n)).toBe(w));
});

describe('Formatting', () => {
  it('dates are DD-MM-YYYY', () => expect(ddmmyyyy('2026-12-08')).toBe('08-12-2026'));
  it('PDF names have no slashes', () => expect(pdfFileName('BDWC/26-27/0001')).toBe('BDWC-26-27-0001.pdf'));
});

import { initials } from './logo';
describe('Logo initials', () => {
  it.each([
    ['BAJRANG DEV WHEEL CARE', 'BDWC'],
    ['Sharma Auto', 'SA'],
    ['Speedy', 'SPE'],
    ['A B C D E F', 'ABCD'],
    ['', 'SHOP'],
  ])('%s → %s', (n, i) => expect(initials(n)).toBe(i));
});
