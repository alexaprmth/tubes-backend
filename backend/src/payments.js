import { createHash, timingSafeEqual } from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const paymentMode = String(process.env.PAYMENT_MODE || 'INTERNAL_MANUAL').trim().toUpperCase();
const midtransEnabled = paymentMode === 'MIDTRANS_SANDBOX' || paymentMode === 'MIDTRANS_PRODUCTION';
const production = paymentMode === 'MIDTRANS_PRODUCTION' || (
  paymentMode === 'MIDTRANS' && String(process.env.MIDTRANS_IS_PRODUCTION).toLowerCase() === 'true'
);
const baseUrl = production
  ? 'https://app.midtrans.com'
  : 'https://app.sandbox.midtrans.com';
const apiBaseUrl = production
  ? 'https://api.midtrans.com'
  : 'https://api.sandbox.midtrans.com';
const enabledPayments = [...new Set(
  String(process.env.MIDTRANS_ENABLED_PAYMENTS || 'other_qris')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)
)];

export const paymentProvider = paymentMode === 'LEGACY_SIMULATION'
  ? 'SIMULATED_GATEWAY'
  : midtransEnabled
    ? production ? 'MIDTRANS_PRODUCTION' : 'MIDTRANS_SANDBOX'
    : 'INTERNAL_MANUAL';

export const isMidtransEnabled = () => midtransEnabled;
export const midtransEnvironment = production ? 'production' : 'sandbox';
export const midtransClientKey = () => process.env.MIDTRANS_CLIENT_KEY?.trim() || null;

const fail = (status, code, message) => {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  throw error;
};

const getServerKey = () => {
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (!serverKey) fail(503, 'MIDTRANS_NOT_CONFIGURED', 'MIDTRANS_SERVER_KEY belum dikonfigurasi di backend.');
  return serverKey;
};

const authorizationHeader = () => `Basic ${Buffer.from(`${getServerKey()}:`).toString('base64')}`;

const parseResponse = async (response) => {
  const body = await response.json().catch(() => ({}));
  if (response.ok) return body;

  const error = new Error(body.status_message || body.message || `Midtrans mengembalikan HTTP ${response.status}.`);
  error.status = response.status === 401 ? 502 : response.status >= 500 ? 503 : 502;
  error.code = 'MIDTRANS_API_ERROR';
  error.providerStatus = response.status;
  throw error;
};

const midtransRequest = async (url, options = {}) => {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: authorizationHeader(),
        ...(options.headers || {})
      }
    });
  } catch (error) {
    const wrapped = new Error('Tidak dapat terhubung ke Midtrans Sandbox. Periksa koneksi backend.');
    wrapped.status = 503;
    wrapped.code = 'MIDTRANS_NETWORK_ERROR';
    wrapped.cause = error;
    throw wrapped;
  }
  return parseResponse(response);
};

const assertMidtrans = () => {
  if (!midtransEnabled) fail(501, 'MIDTRANS_DISABLED', 'Mode pembayaran Midtrans belum diaktifkan.');
};

const normalizedAmount = (amount) => {
  const value = Number(amount);
  if (!Number.isSafeInteger(value) || value <= 0) fail(400, 'INVALID_PAYMENT_AMOUNT', 'Nominal pembayaran harus bilangan bulat positif.');
  return value;
};

const normalizedOrderId = (orderId) => {
  const value = String(orderId || '').trim();
  if (!value || value.length > 50 || !/^[A-Za-z0-9._~-]+$/.test(value)) {
    fail(400, 'INVALID_PAYMENT_ORDER_ID', 'Order ID pembayaran tidak valid untuk Midtrans.');
  }
  return value;
};

export const createSnapTransaction = async ({ orderId, amount, itemName, customer }) => {
  assertMidtrans();
  const normalizedId = normalizedOrderId(orderId);
  const grossAmount = normalizedAmount(amount);
  const customerName = String(customer?.name || 'TransRent Customer').trim().slice(0, 100);
  const [firstName, ...lastNameParts] = customerName.split(/\s+/);

  const body = {
    transaction_details: {
      order_id: normalizedId,
      gross_amount: grossAmount
    },
    enabled_payments: enabledPayments,
    item_details: [{
      id: normalizedId,
      price: grossAmount,
      quantity: 1,
      name: String(itemName || 'Pembayaran TransRent').slice(0, 50)
    }],
    customer_details: {
      first_name: firstName || 'Customer',
      ...(lastNameParts.length ? { last_name: lastNameParts.join(' ').slice(0, 100) } : {}),
      ...(customer?.email ? { email: String(customer.email).slice(0, 100) } : {}),
      ...(customer?.phone ? { phone: String(customer.phone).slice(0, 40) } : {})
    },
    credit_card: { secure: true },
    custom_expiry: { expiry_duration: 30, unit: 'minute' }
  };

  const result = await midtransRequest(`${baseUrl}/snap/v1/transactions`, {
    method: 'POST',
    body: JSON.stringify(body)
  });

  if (!result.token && !result.redirect_url) {
    fail(502, 'MIDTRANS_INVALID_RESPONSE', 'Respons Midtrans tidak berisi token checkout.');
  }

  return {
    token: result.token || null,
    redirectUrl: result.redirect_url || null,
    environment: midtransEnvironment
  };
};

export const getMidtransTransactionStatus = async (orderId) => {
  assertMidtrans();
  const normalizedId = normalizedOrderId(orderId);
  return midtransRequest(`${apiBaseUrl}/v2/${encodeURIComponent(normalizedId)}/status`, { method: 'GET' });
};

export const calculateNotificationSignature = ({ orderId, statusCode, grossAmount, serverKey = getServerKey() }) => (
  createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest('hex')
);

export const verifyMidtransNotification = (payload = {}) => {
  assertMidtrans();
  if (!payload.order_id || !payload.status_code || payload.gross_amount == null || !payload.signature_key) return false;
  const received = String(payload.signature_key || '').toLowerCase();
  const calculated = calculateNotificationSignature({
    orderId: payload.order_id,
    statusCode: payload.status_code,
    grossAmount: payload.gross_amount
  });
  const receivedBuffer = Buffer.from(received, 'utf8');
  const calculatedBuffer = Buffer.from(calculated, 'utf8');
  return receivedBuffer.length === calculatedBuffer.length
    && timingSafeEqual(receivedBuffer, calculatedBuffer);
};

/**
 * Legacy adapter used by the existing in-memory regression flow. It stays
 * separate from Midtrans so tests can run without network access or secrets.
 */
export const createPaymentRecord = ({ reservationId, amount }) => {
  if (paymentMode !== 'LEGACY_SIMULATION') {
    const error = new Error(
      `Payment provider '${paymentProvider}' belum diaktifkan untuk simulator internal. Gunakan checkout provider yang dikonfigurasi.`
    );
    error.status = 501;
    error.code = 'PAYMENT_PROVIDER_NOT_IMPLEMENTED';
    throw error;
  }

  const paidAt = new Date().toISOString();
  return {
    reservation_id: reservationId,
    provider: 'SIMULATED_GATEWAY',
    provider_reference: `SIM-${Date.now()}`,
    amount,
    status: 'PAID',
    paid_at: paidAt,
    paidAt
  };
};
