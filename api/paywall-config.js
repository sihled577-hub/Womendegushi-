import {
  paypalClientId,
  paypalCurrency,
  paypalPrice,
  paymentsReady,
} from "../lib/paypal.js";
import { creditsPerPurchase } from "../lib/credits.js";

/**
 * Public settings the browser needs for the paywall.
 * The PayPal Client ID is safe to expose; the Client Secret stays server-side.
 */
export default function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ message: "Method not allowed." });
  }

  res.setHeader("Cache-Control", "no-store");

  let ready = paymentsReady();
  let price = "";
  if (ready) {
    try {
      price = paypalPrice();
    } catch (err) {
      console.error("[paywall-config]", err.message);
      ready = false;
    }
  }

  return res.status(200).json({
    provider: "paypal",
    clientId: paypalClientId(),
    currency: paypalCurrency(),
    price,
    creditsPerPurchase: creditsPerPurchase(),
    ready,
  });
}
