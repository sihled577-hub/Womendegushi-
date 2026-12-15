import { getSupabase } from "../lib/db.js";
import { addCredits, ensureAccount } from "../lib/credits.js";
import { isValidAppUserId } from "../lib/revenuecat.js";
import { findPromoCode, normalizePromoCode } from "../lib/promo.js";
import { ApiError, readJsonBody, sendError } from "../lib/http.js";

export const config = { maxDuration: 20 };

/**
 * POST /api/redeem  { appUserId, code }
 *
 * Gives one free video for a promo code. Each account can use a code once,
 * and a code can have a total limit (see lib/promo.js).
 */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ message: "Method not allowed." });
  }

  res.setHeader("Cache-Control", "no-store");

  try {
    const body = await readJsonBody(req);

    const appUserId =
      typeof body.appUserId === "string" ? body.appUserId : "";
    if (!isValidAppUserId(appUserId)) {
      throw new ApiError(400, "找不到你的還原碼，請再檢查一次。");
    }

    const code = normalizePromoCode(body.code);
    if (!code) {
      throw new ApiError(400, "請輸入優惠碼。");
    }

    const promo = findPromoCode(code);
    if (!promo) {
      throw new ApiError(400, "這個優惠碼無效，請再檢查一次。");
    }

    const supabase = getSupabase();
    await ensureAccount(supabase, appUserId, false);

    if (promo.maxUses !== Infinity) {
      const { count, error } = await supabase
        .from("promo_redemptions")
        .select("code", { count: "exact", head: true })
        .eq("code", promo.code);

      if (error) {
        throw new ApiError(
          500,
          "我們無法確認優惠碼，請再試一次。",
          error
        );
      }

      if ((count || 0) >= promo.maxUses) {
        throw new ApiError(409, "這個優惠碼已經用完。");
      }
    }

    // The primary key makes "one use per account" safe under two clicks.
    const { error: insertError } = await supabase
      .from("promo_redemptions")
      .insert({ code: promo.code, app_user_id: appUserId });

    if (insertError) {
      if (insertError.code === "23505") {
        throw new ApiError(409, "這個優惠碼已經用過了。");
      }
      throw new ApiError(
        500,
        "我們無法使用這個優惠碼，請再試一次。",
        insertError
      );
    }

    const credits = await addCredits(supabase, appUserId, 1);

    return res.status(200).json({ credits: credits === null ? 1 : credits });
  } catch (err) {
    return sendError(res, err);
  }
}
