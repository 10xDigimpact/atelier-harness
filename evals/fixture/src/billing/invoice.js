import { taxFor } from './tax.js';

// A line is { description, unitPrice, quantity }, with unitPrice in dollars.
export function lineTotal(line) {
  return line.unitPrice * line.quantity;
}

export function subtotal(lines) {
  return lines.reduce((sum, line) => sum + lineTotal(line), 0);
}

// Total in dollars, tax included.
export function invoiceTotal(lines, { taxRate = 0 } = {}) {
  const sub = subtotal(lines);
  return sub + taxFor(sub, taxRate);
}
