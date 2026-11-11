import './testing-env.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateNotificationSignature } from './payments.js';

test('Midtrans notification signature follows order_id + status_code + gross_amount + Server Key', () => {
  assert.equal(
    calculateNotificationSignature({
      orderId: 'ORDER-123',
      statusCode: '200',
      grossAmount: '10000.00',
      serverKey: 'sandbox-server-key'
    }),
    '85620f442e168db640a5e5f187c51db9e053e73a7a2235bb7779a8088d1705ca7af80fd69371451f2e416194bbf81ce4d026e3b310f5479dbbbd89fa8f75cbc3'
  );
});
