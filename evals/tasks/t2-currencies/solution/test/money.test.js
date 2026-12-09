import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney } from '../src/format/money.js';

test('formats dollars with two decimals', () => {
  assert.equal(formatMoney(12.5), '$12.50');
});

test('formats naira and shillings with thousands separators', () => {
  assert.equal(formatMoney(1234.5, 'NGN'), '₦1,234.50');
  assert.equal(formatMoney(-5, 'KES'), '-KSh 5.00');
});

test('rejects other currencies', () => {
  assert.throws(() => formatMoney(1, 'EUR'), RangeError);
});
