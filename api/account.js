import { getSupabase } from "../lib/db.js";
import {
  ensureAccount,
  creditsPerPurchase,
  isValidAppUserId,
} from "../lib/credits.js";
import { paymentsReady } from "../lib/paypal.js";
import {
  ApiError,
  getQueryParam,
  sendError,
} from "../lib/http.js";

export const config = { maxDuration: 20 };

/**
 * GET /api/account?appUserId=…
 *
 * Returns the credit balance for one buyer. Credits are added only by
 * api/paypal-capture.js after PayPal confirms a payment, and by promo codes.
 */
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ message: "Method not allowed." });
  }

  res.setHeader("Cache-Control", "no-store");

  try {
    const appUserId = getQueryParam(req, "appUserId");
    if (!isValidAppUserId(appUserId)) {
      throw new ApiError(400, "找不到你的還原碼，請再檢查一次。");
    }

    const account = await ensureAccount(getSupabase(), appUserId);

    return res.status(200).json({
      appUserId,
      credits: account.credits || 0,
      videosMade: account.videos_made || 0,
      paymentsReady: paymentsReady(),
      creditsPerPurchase: creditsPerPurchase(),
    });
  } catch (err) {
    return sendError(res, err);
  }
}
