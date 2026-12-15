/**
 * Free promo codes.
 *
 * Set PROMO_CODES in the environment. Each entry gives one free video to the
 * account that types it, once per account. Add ":N" to limit the number of
 * accounts that can use one code.
 *
 *   PROMO_CODES=STORY2026,CHRISTMAS:10
 *
 * Codes live only on the server, so the browser cannot make one up.
 */

export function normalizePromoCode(value) {
  return String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 32);
}

/** Returns a Map of code -> max uses (Infinity when no limit is set). */
export function parsePromoCodes(raw = process.env.PROMO_CODES) {
  const codes = new Map();

  String(raw || "")
    .split(",")
    .forEach(function (entry) {
      const parts = entry.split(":");
      const code = normalizePromoCode(parts[0]);
      if (!code) return;

      const max = Number(parts[1]);
      codes.set(code, Number.isFinite(max) && max > 0 ? Math.floor(max) : Infinity);
    });

  return codes;
}

/** Returns { code, maxUses } when the code is valid, else null. */
export function findPromoCode(code) {
  const codes = parsePromoCodes();
  if (codes.size === 0) return null;

  const maxUses = codes.get(code);
  return maxUses === undefined ? null : { code, maxUses };
}
