import {
  createOrder,
  paymentsReady,
  PayPalError,
} from "../lib/paypal.js";
import { isValidAppUserId } from "../lib/credits.js";
import { ApiError, readJsonBody, sendError } from "../lib/http.js";

export const config = { maxDuration: 20 };

/**
 * POST /api/paypal-order  { appUserId }
 *
 * Creates a PayPal order for one video. The price comes from the server
 * environment (PAYPAL_PRICE), never from the browser. The restore code goes
 * into custom_id so the payment can be matched back to the buyer.
 */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ message: "Method not allowed." });
  }

  res.setHeader("Cache-Control", "no-store");

  try {
    const body = await readJsonBody(req);
    const appUserId = typeof body.appUserId === "string" ? body.appUserId : "";

    if (!isValidAppUserId(appUserId)) {
      throw new ApiError(400, "找不到你的還原碼，請再檢查一次。");
    }

    if (!paymentsReady()) {
      throw new ApiError(503, "付款功能尚未設定完成，請稍後再試。");
    }

    let id;
    try {
      id = await createOrder(appUserId);
    } catch (err) {
      if (!(err instanceof PayPalError) || err.status === 503) {
        console.error("[paypal-order]", err.message, err.data || "");
        throw new ApiError(503, "付款功能尚未設定完成，請稍後再試。", err);
      }
      console.error("[paypal-order]", err.message, JSON.stringify(err.data || {}));
      throw new ApiError(503, "目前無法連線到 PayPal，請稍後再試一次。", err);
    }

    return res.status(200).json({ id });
  } catch (err) {
    return sendError(res, err);
  }
}
