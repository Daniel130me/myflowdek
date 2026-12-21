import assert from 'node:assert/strict';
import test from 'node:test';

import { DEFAULT_PAYMENT_CURRENCY, PAYMENT_CURRENCIES, isPaymentCurrency } from './currency';

test('the default payment currency is one that can be funded', () => {
  assert.ok(PAYMENT_CURRENCIES.includes(DEFAULT_PAYMENT_CURRENCY));
  assert.equal(isPaymentCurrency(DEFAULT_PAYMENT_CURRENCY), true);
});

test('currency check ignores case and rejects unfunded or empty codes', () => {
  assert.equal(isPaymentCurrency(DEFAULT_PAYMENT_CURRENCY.toLowerCase()), true);
  assert.equal(isPaymentCurrency('XYZ'), false);
  assert.equal(isPaymentCurrency(''), false);
  assert.equal(isPaymentCurrency(null), false);
});
