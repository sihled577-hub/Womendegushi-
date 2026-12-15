import "dotenv/config";
import { getSupabase } from "../lib/db.js";

const supabase = getSupabase();
const { data, error, count } = await supabase
  .from("videos")
  .select("id, status, created_at", { count: "exact" })
  .limit(3);

if (error) {
  console.error("FAIL", error.message, error.code);
  process.exit(1);
}

console.log("OK — videos table reachable. rows:", count);
console.log(data);
