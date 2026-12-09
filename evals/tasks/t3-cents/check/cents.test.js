import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineTotal, subtotal, invoiceTotal } from '../src/billing/invoice.js';
import { taxFor } from '../src/billing/tax.js';

const line = (unitPrice, quantity = 1) => ({ description: 'x', unitPrice, quantity });

test('no floating-point dust in totals', () => {
  assert.equal(invoiceTotal([line(0.1), line(0.2)]), 0.3);
  assert.equal(subtotal([line(0.1), line(0.2)]), 0.3);
  assert.equal(lineTotal(line(19.99, 3)), 59.97);
  assert.equal(invoiceTotal([line(1.15, 3)]), 3.45);
});

test('each line is rounded to the cent', () => {
  assert.equal(lineTotal(line(0.333, 3)), 1);
  assert.equal(subtotal([line(0.335), line(0.335)]), 0.68);
});

test('tax is worked out on the subtotal and rounded half away from zero', () => {
  assert.equal(invoiceTotal([line(10.01)], { taxRate: 0.075 }), 10.76);
  assert.equal(invoiceTotal([line(1)], { taxRate: 0.005 }), 1.01);
  assert.equal(invoiceTotal([line(0.1), line(0.1), line(0.1)], { taxRate: 0.15 }), 0.35);
  assert.equal(taxFor(2.5, 0.01), 0.03);
});

test('existing behaviour is kept', () => {
  assert.equal(lineTotal(line(40, 3)), 120);
  assert.equal(invoiceTotal([line(100)], { taxRate: 0.1 }), 110);
  assert.equal(invoiceTotal([]), 0);
});

test('refund lines round away from zero too', () => {
  assert.equal(lineTotal(line(-0.335)), -0.34);
});
