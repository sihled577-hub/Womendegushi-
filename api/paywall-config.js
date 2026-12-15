import {
  getEntitlementId,
  revenueCatPublicKey,
} from "../lib/revenuecat.js";
import { creditsPerPurchase } from "../lib/credits.js";

/**
 * Public settings the browser needs for the paywall.
 * The Web Billing public key is safe to expose; the secret key stays server-side.
 */
export default function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ message: "Method not allowed." });
  }

  res.setHeader("Cache-Control", "no-store");

  return res.status(200).json({
    publicKey: revenueCatPublicKey(),
    entitlement: getEntitlementId(),
    creditsPerPurchase: creditsPerPurchase(),
  });
}
