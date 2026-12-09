import { test } from 'node:test';
import assert from 'node:assert/strict';
import { invoiceTotal, lineTotal } from '../src/billing/invoice.js';

test('totals are exact to the cent', () => {
  assert.equal(invoiceTotal([{ unitPrice: 0.1, quantity: 1 }, { unitPrice: 0.2, quantity: 1 }]), 0.3);
});

test('halves round away from zero', () => {
  assert.equal(invoiceTotal([{ unitPrice: 1, quantity: 1 }], { taxRate: 0.005 }), 1.01);
  assert.equal(lineTotal({ unitPrice: -0.335, quantity: 1 }), -0.34);
});
