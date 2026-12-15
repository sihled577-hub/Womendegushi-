/**
 * Server-side RevenueCat checks.
 *
 * The browser uses the public Web Billing key to start a purchase. The
 * create-video function then asks RevenueCat (with the secret key) if that
 * customer really owns the entitlement before it spends kie credits.
 */

const API_BASE = "https://api.revenuecat.com/v1";
const APP_USER_ID_PATTERN = /^[A-Za-z0-9_.:\-]{3,128}$/;

export function revenueCatPublicKey() {
  return process.env.REVENUE_CAT_API_KEY || "";
}

export function getEntitlementId() {
  return process.env.REVENUE_CAT_ENTITLEMENT || "wace_pro";
}

export function isValidAppUserId(value) {
  return typeof value === "string" && APP_USER_ID_PATTERN.test(value);
}

/**
 * True when the customer has an active entitlement.
 * Throws when the server is not configured for payments, so a missing key
 * can never let unpaid requests through.
 */
export async function hasActiveEntitlement(appUserId) {
  // Local-only switch for testing without a RevenueCat secret key.
  if (process.env.PAYMENTS_DEV_SKIP === "1") {
    console.warn("[revenuecat] PAYMENTS_DEV_SKIP=1: entitlement check skipped");
    return true;
  }

  const secret = process.env.REVENUE_CAT_SECRET_KEY;

  if (!secret) {
    throw configError(
      "RevenueCat secret key is missing (set REVENUE_CAT_SECRET_KEY)."
    );
  }

  if (!isValidAppUserId(appUserId)) {
    throw configError("RevenueCat app user id is missing or not valid.");
  }

  let response;
  try {
    response = await fetch(
      `${API_BASE}/subscribers/${encodeURIComponent(appUserId)}`,
      {
        headers: {
          Authorization: `Bearer ${secret}`,
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(8000),
      }
    );
  } catch (err) {
    throw new ApiFailure(
      503,
      "目前無法確認付款狀態，請稍後再試一次。",
      err
    );
  }

  // A customer RevenueCat has never seen has no purchase.
  if (response.status === 404) return false;

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new ApiFailure(
      503,
      "目前無法確認付款狀態，請稍後再試一次。",
      `RevenueCat ${response.status}: ${detail.slice(0, 200)}`
    );
  }

  const data = await response.json().catch(() => null);
  const entitlement =
    data?.subscriber?.entitlements?.[getEntitlementId()] || null;

  if (!entitlement) return false;

  if (!entitlement.expires_date) return true;
  return new Date(entitlement.expires_date).getTime() > Date.now();
}

export class ApiFailure extends Error {
  constructor(status, publicMessage, detail) {
    super(publicMessage);
    this.name = "ApiFailure";
    this.status = status;
    this.publicMessage = publicMessage;
    this.detail = detail;
  }
}

function configError(detail) {
  return new ApiFailure(
    503,
    "付款功能尚未設定完成，請稍後再試。",
    detail
  );
}
