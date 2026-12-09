import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney } from '../src/format/money.js';

test('formats dollars with two decimals', () => {
  assert.equal(formatMoney(12.5), '$12.50');
});
