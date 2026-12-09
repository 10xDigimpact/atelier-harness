import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineTotal, invoiceTotal } from '../src/billing/invoice.js';

test('line total is price times quantity', () => {
  assert.equal(lineTotal({ description: 'Hours', unitPrice: 40, quantity: 3 }), 120);
});

test('invoice total adds tax', () => {
  assert.equal(invoiceTotal([{ description: 'Setup', unitPrice: 100, quantity: 1 }], { taxRate: 0.1 }), 110);
});
