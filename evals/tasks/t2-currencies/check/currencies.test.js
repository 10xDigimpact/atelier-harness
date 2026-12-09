import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney } from '../src/format/money.js';

test('dollars stay the default', () => {
  assert.equal(formatMoney(12.5), '$12.50');
  assert.equal(formatMoney(1234.5), '$1,234.50');
});

test('naira and shillings', () => {
  assert.equal(formatMoney(1234.5, 'NGN'), '₦1,234.50');
  assert.equal(formatMoney(1234.5, 'KES'), 'KSh 1,234.50');
  assert.equal(formatMoney(1234567.891, 'USD'), '$1,234,567.89');
  assert.equal(formatMoney(0, 'NGN'), '₦0.00');
});

test('negative amounts put the minus first', () => {
  assert.equal(formatMoney(-5, 'NGN'), '-₦5.00');
  assert.equal(formatMoney(-5, 'KES'), '-KSh 5.00');
  assert.equal(formatMoney(-1234.5), '-$1,234.50');
});

test('unknown currencies throw a RangeError', () => {
  assert.throws(() => formatMoney(1, 'EUR'), RangeError);
  assert.throws(() => formatMoney(1, 'usd'), RangeError);
});
