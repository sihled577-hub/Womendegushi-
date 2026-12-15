import { getSupabase } from "../lib/db.js";
import {
  captureOrder,
  getOrder,
  isValidOrderId,
  paypalCurrency,
  paypalPrice,
  paymentsReady,
  toMinorUnits,
  PayPalError,
} from "../lib/paypal.js";
import {
  addCredits,
  creditsPerPurchase,
  ensureAccount,
  isValidAppUserId,
  readAccount,
} from "../lib/credits.js";
import { ApiError, readJsonBody, sendError } from "../lib/http.js";

export const config = { maxDuration: 30 };

/**
 * POST /api/paypal-capture  { orderId, appUserId }
 *
 * Captures an approved PayPal order and adds the video credits. The purchase
 * row (keyed by the PayPal order id) makes this safe to retry: an order is
 * credited only once, and the amount and restore code are checked first.
 */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ message: "Method not allowed." });
  }

  res.setHeader("Cache-Control", "no-store");

  try {
    const body = await readJsonBody(req);
    const orderId = typeof body.orderId === "string" ? body.orderId.trim() : "";
    const appUserId = typeof body.appUserId === "string" ? body.appUserId : "";

    if (!isValidOrderId(orderId)) {
      throw new ApiError(400, "找不到這筆付款，請再試一次。");
    }
    if (!isValidAppUserId(appUserId)) {
      throw new ApiError(400, "找不到你的還原碼，請再檢查一次。");
    }
    if (!paymentsReady()) {
      throw new ApiError(503, "付款功能尚未設定完成，請稍後再試。");
    }

    let order;
    try {
      order = await captureOrder(orderId);
    } catch (err) {
      // A retry (or a lost response) can find the order already captured.
      if (isAlreadyCaptured(err)) {
        try {
          order = await getOrder(orderId);
        } catch (getErr) {
          console.error("[paypal-capture] get order failed", getErr.message, getErr.data || "");
          throw new ApiError(503, "目前無法確認付款，請稍後再試一次。", getErr);
        }
      } else if (err instanceof PayPalError && err.status === 503) {
        throw new ApiError(503, "付款功能尚未設定完成，請稍後再試。", err);
      } else if (err instanceof PayPalError && err.status === 502) {
        console.error("[paypal-capture] capture failed", err.message, err.data || "");
        throw new ApiError(503, "目前無法連線到 PayPal，請稍後再試一次。", err);
      } else {
        console.error("[paypal-capture] capture failed", err.message, JSON.stringify(err.data || {}));
        throw new ApiError(402, "付款沒有完成，請再試一次。", err);
      }
    }

    if (!order || order.status !== "COMPLETED") {
      throw new ApiError(402, "付款還沒有完成，請稍後再試一次。");
    }

    const unit = Array.isArray(order.purchase_units) ? order.purchase_units[0] : null;
    if (!unit || unit.custom_id !== appUserId) {
      console.error("[paypal-capture] order does not match account", orderId);
      throw new ApiError(400, "這筆付款和你的還原碼對不上，請聯絡我們。");
    }

    const capture = unit.payments?.captures?.[0] || null;
    if (!capture || capture.status !== "COMPLETED") {
      throw new ApiError(402, "付款還沒有完成，請稍後再試一次。");
    }

    const currency = paypalCurrency();
    let expected;
    try {
      expected = toMinorUnits(paypalPrice(), currency);
    } catch (err) {
      throw new ApiError(503, "付款功能尚未設定完成，請稍後再試。", err);
    }
    const amount = capture.amount || unit.amount;
    const got = amount ? toMinorUnits(amount.value, currency) : null;

    if (
      !amount ||
      String(amount.currency_code || "").toUpperCase() !== currency ||
      got === null ||
      got !== expected
    ) {
      console.error("[paypal-capture] amount mismatch", orderId, amount);
      throw new ApiError(400, "這筆付款的金額不符合，請聯絡我們。");
    }

    const supabase = getSupabase();
    await ensureAccount(supabase, appUserId);

    const { error: insertError } = await supabase.from("purchases").insert({
      id: orderId,
      app_user_id: appUserId,
      capture_id: capture.id || null,
      amount_value: String(amount.value),
      currency,
    });

    if (insertError) {
      if (insertError.code === "23505") {
        // This order was already credited (a retry or a second click).
        const account = await readAccount(supabase, appUserId);
        return res.status(200).json({ credits: account ? account.credits || 0 : 0 });
      }
      if (insertError.code === "42P01") {
        throw new ApiError(
          503,
          "付款功能尚未設定完成，請稍後再試。",
          "The purchases table is missing. Run supabase/schema.sql."
        );
      }
      throw new ApiError(500, "我們無法記錄這筆付款，請稍後再試一次。", insertError);
    }

    let balance;
    try {
      balance = await addCredits(supabase, appUserId, creditsPerPurchase());
    } catch (err) {
      // Remove the purchase row so a retry can credit it again.
      await supabase.from("purchases").delete().eq("id", orderId);
      throw err;
    }

    return res.status(200).json({
      credits: balance === null ? creditsPerPurchase() : balance,
    });
  } catch (err) {
    return sendError(res, err);
  }
}

function isAlreadyCaptured(err) {
  if (!(err instanceof PayPalError) || !err.data) return false;
  if (err.data.name === "ORDER_ALREADY_CAPTURED") return true;
  const details = Array.isArray(err.data.details) ? err.data.details : [];
  return details.some((item) => item && item.issue === "ORDER_ALREADY_CAPTURED");
}
