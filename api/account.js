import { getSupabase } from "../lib/db.js";
import { ensureAccount, creditsPerPurchase } from "../lib/credits.js";
import { hasActiveEntitlement, isValidAppUserId } from "../lib/revenuecat.js";
import {
  ApiError,
  getQueryParam,
  sendError,
} from "../lib/http.js";

export const config = { maxDuration: 20 };

/**
 * GET /api/account?appUserId=…
 *
 * Returns the credit balance for one buyer. This is also where a purchase is
 * credited: the first call after a successful checkout sees the active
 * RevenueCat entitlement and adds the credits, once per account.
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

    // A failed or missing payment check must still show the stored balance,
    // but it can never add credits.
    let paid = false;
    let paidKnown = true;
    try {
      paid = await hasActiveEntitlement(appUserId);
    } catch (err) {
      paidKnown = false;
      console.warn("[account] entitlement check failed", err.detail || err.message);
    }

    const account = await ensureAccount(getSupabase(), appUserId, paid);

    return res.status(200).json({
      appUserId,
      credits: account.credits || 0,
      videosMade: account.videos_made || 0,
      entitlement: paid,
      paymentsReady: paidKnown,
      creditsPerPurchase: creditsPerPurchase(),
    });
  } catch (err) {
    return sendError(res, err);
  }
}
