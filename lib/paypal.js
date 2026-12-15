/**
 * Server-side PayPal Orders API v2 client.
 *
 * The browser renders PayPal buttons with the public Client ID. The server
 * creates each order (with the buyer's restore code as custom_id), captures it
 * after approval, and checks the result before it adds credits. The Client
 * Secret never leaves the server.
 */

const ZERO_DECIMAL_CURRENCIES = new Set(["HUF", "JPY", "TWD"]);
const ORDER_ID_PATTERN = /^[A-Z0-9]{1,36}$/i;

let tokenCache = { key: "", token: "", expiresAt: 0 };

export class PayPalError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = "PayPalError";
    this.status = status;
    this.data = data;
  }
}

export function paypalEnv() {
  return String(process.env.PAYPAL_ENV || "").toLowerCase() === "live"
    ? "live"
    : "sandbox";
}

export function paypalClientId() {
  return process.env.PAYPAL_CLIENT_ID || "";
}

export function paymentsReady() {
  return Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);
}

export function paypalCurrency() {
  const code = String(process.env.PAYPAL_CURRENCY || "TWD")
    .trim()
    .toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : "TWD";
}

/**
 * The price of one video, formatted the way PayPal expects it: no decimal
 * point for TWD, JPY and HUF; two decimal places for other currencies.
 */
export function paypalPrice() {
  const currency = paypalCurrency();
  const raw = process.env.PAYPAL_PRICE || "199";
  const amount = Number(raw);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`PAYPAL_PRICE is not a valid amount: ${raw}`);
  }

  return ZERO_DECIMAL_CURRENCIES.has(currency)
    ? String(Math.round(amount))
    : amount.toFixed(2);
}

export function isValidOrderId(value) {
  return typeof value === "string" && ORDER_ID_PATTERN.test(value);
}

/** Converts "199" or "199.00" to the smallest unit (e.g. cents) for comparison. */
export function toMinorUnits(value, currency) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return null;
  const factor = ZERO_DECIMAL_CURRENCIES.has(currency) ? 1 : 100;
  return Math.round(amount * factor);
}

function apiBase() {
  return paypalEnv() === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
}

function configError(detail) {
  return new PayPalError(detail, 503, null);
}

async function getAccessToken() {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;

  if (!clientId || !secret) {
    throw configError("PayPal is not configured (missing PAYPAL_CLIENT_ID or PAYPAL_CLIENT_SECRET).");
  }

  const cacheKey = `${paypalEnv()}:${clientId}`;
  if (
    tokenCache.key === cacheKey &&
    tokenCache.token &&
    tokenCache.expiresAt > Date.now() + 30000
  ) {
    return tokenCache.token;
  }

  let response;
  try {
    response = await fetch(`${apiBase()}/v1/oauth2/token`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: "grant_type=client_credentials",
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    throw new PayPalError(`PayPal token request failed: ${err.message}`, 502, null);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.access_token) {
    throw new PayPalError(
      `PayPal token request failed (${response.status})`,
      502,
      data
    );
  }

  const expiresIn = Number(data.expires_in) || 0;
  tokenCache = {
    key: cacheKey,
    token: data.access_token,
    expiresAt: Date.now() + expiresIn * 1000,
  };
  return data.access_token;
}

async function paypalRequest(method, path, body, extraHeaders) {
  const token = await getAccessToken();

  let response;
  try {
    response = await fetch(`${apiBase()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(extraHeaders || {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
  } catch (err) {
    throw new PayPalError(`PayPal request failed: ${err.message}`, 502, null);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new PayPalError(
      `PayPal ${method} ${path} failed (${response.status})`,
      response.status,
      data
    );
  }
  return data;
}

/** Creates an order for one video and returns its PayPal order id. */
export async function createOrder(appUserId) {
  const currency = paypalCurrency();
  const value = paypalPrice();

  const data = await paypalRequest(
    "POST",
    "/v2/checkout/orders",
    {
      intent: "CAPTURE",
      purchase_units: [
        {
          custom_id: appUserId,
          description: "我們的故事 - 專屬聖誕影片",
          amount: { currency_code: currency, value },
        },
      ],
      application_context: {
        brand_name: "我們的故事",
        shipping_preference: "NO_SHIPPING",
        user_action: "PAY_NOW",
      },
    },
    { "PayPal-Request-Id": `order-${appUserId}-${Date.now()}` }
  );

  if (!data?.id) {
    throw new PayPalError("PayPal did not return an order id", 502, data);
  }
  return data.id;
}

/** Captures an approved order. Returns the completed order object. */
export async function captureOrder(orderId) {
  return paypalRequest(
    "POST",
    `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
    {},
    { "PayPal-Request-Id": `capture-${orderId}` }
  );
}

/** Reads an order, for example after an "already captured" response. */
export async function getOrder(orderId) {
  return paypalRequest(
    "GET",
    `/v2/checkout/orders/${encodeURIComponent(orderId)}`
  );
}
