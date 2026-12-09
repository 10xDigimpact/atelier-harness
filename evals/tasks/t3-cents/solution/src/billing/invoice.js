import { taxCents } from './tax.js';
import { roundHalfAwayFromZero, toDollars } from './money.js';

const lineCents = (line) => roundHalfAwayFromZero(line.unitPrice * line.quantity * 100);
const subtotalCents = (lines) => lines.reduce((sum, line) => sum + lineCents(line), 0);

// A line is { description, unitPrice, quantity }, with unitPrice in dollars.
export function lineTotal(line) {
  return toDollars(lineCents(line));
}

export function subtotal(lines) {
  return toDollars(subtotalCents(lines));
}

// Total in dollars, tax included. Tax is worked out on the subtotal and rounded to the cent.
export function invoiceTotal(lines, { taxRate = 0 } = {}) {
  const sub = subtotalCents(lines);
  return toDollars(sub + taxCents(sub, taxRate));
}
