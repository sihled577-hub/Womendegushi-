/**
 * Account credits.
 *
 * One video costs one credit. Credits are stored in Supabase, keyed by the
 * RevenueCat app user id (which is also the restore code). The server only
 * adds credits after RevenueCat says the purchase is active, and only once
 * per account, so the browser can never grant itself free videos.
 */

import { ApiError } from "./http.js";

export function creditsPerPurchase() {
  const value = Number(process.env.CREDITS_PER_PURCHASE);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 1;
}

/**
 * Reads the account, creates it, or credits the purchase.
 * `paid` must come from a successful RevenueCat check.
 */
export async function ensureAccount(supabase, appUserId, paid) {
  const existing = await readAccount(supabase, appUserId);
  const now = new Date().toISOString();

  if (!existing) {
    const credits = paid ? creditsPerPurchase() : 0;
    const { data, error } = await supabase
      .from("accounts")
      .insert({
        id: appUserId,
        credits,
        granted_at: paid ? now : null,
      })
      .select("*")
      .maybeSingle();

    // A second request may have created the row at the same time.
    if (error) return (await readAccount(supabase, appUserId)) || emptyAccount(appUserId);
    return data || emptyAccount(appUserId);
  }

  if (paid && !existing.granted_at) {
    // `.is("granted_at", null)` makes the grant a single, safe update.
    const { data } = await supabase
      .from("accounts")
      .update({
        credits: existing.credits + creditsPerPurchase(),
        granted_at: now,
        updated_at: now,
      })
      .eq("id", appUserId)
      .is("granted_at", null)
      .select("*")
      .maybeSingle();

    if (data) return data;
    return (await readAccount(supabase, appUserId)) || existing;
  }

  return existing;
}

export async function readAccount(supabase, appUserId) {
  const { data, error } = await supabase
    .from("accounts")
    .select("*")
    .eq("id", appUserId)
    .maybeSingle();

  if (error) {
    throw new ApiError(500, "我們無法查看你的影片額度，請再試一次。", error);
  }

  return data || null;
}

/**
 * Spends one credit. Returns the new balance, or null when none is left.
 */
export async function consumeCredit(supabase, appUserId) {
  const { data, error } = await supabase.rpc("consume_credit", {
    p_user_id: appUserId,
  });

  if (error) {
    throw new ApiError(500, "我們無法確認你的影片額度，請再試一次。", error);
  }

  return typeof data === "number" ? data : null;
}

/**
 * Adds credits, for example after a promo code. Returns the new balance.
 */
export async function addCredits(supabase, appUserId, amount) {
  const { data, error } = await supabase.rpc("add_credit", {
    p_user_id: appUserId,
    p_amount: amount,
  });

  if (error) {
    throw new ApiError(500, "我們無法更新你的影片額度，請再試一次。", error);
  }

  return typeof data === "number" ? data : null;
}

/**
 * Gives a credit back after a failed video. Best effort: never throws.
 */
export async function refundCredit(supabase, appUserId) {
  const { error } = await supabase.rpc("refund_credit", {
    p_user_id: appUserId,
  });

  if (error) {
    console.error("[credits] could not refund credit", appUserId, error);
  }
}

function emptyAccount(appUserId) {
  return {
    id: appUserId,
    credits: 0,
    videos_made: 0,
    granted_at: null,
    created_at: null,
    updated_at: null,
  };
}
