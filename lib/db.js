import { createClient } from "@supabase/supabase-js";

let client;

/**
 * Server-only Supabase client. Uses the service role key because the
 * `videos` table is locked down with RLS and never touched from the browser.
 */
export function getSupabase() {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new ConfigError(
      "Supabase is not configured (missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY)."
    );
  }

  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = "ConfigError";
    this.status = 503;
    this.publicMessage = "影片製作功能尚未設定完成，請稍後再試。";
  }
}
