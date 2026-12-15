import { getSupabase } from "../lib/db.js";
import { getVideoTask, parseVideoResult } from "../lib/kie.js";
import { refundCredit } from "../lib/credits.js";
import { ApiError, getQueryParam, sendError } from "../lib/http.js";

export const config = { maxDuration: 30 };

const REFRESH_AFTER_MS = 4000;
const GIVE_UP_AFTER_MS = 25 * 60 * 1000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ message: "Method not allowed." });
  }

  try {
    const id = getQueryParam(req, "id");
    if (!id || !UUID_PATTERN.test(id)) {
      throw new ApiError(400, "找不到這段影片。");
    }

    const supabase = getSupabase();
    const { data: job, error } = await supabase
      .from("videos")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      throw new ApiError(500, "我們無法查看你的影片，請再試一次。", error);
    }
    if (!job) {
      throw new ApiError(404, "找不到這段影片。");
    }

    if (job.status === "done") {
      return res.status(200).json({ status: "done", videoUrl: job.video_url });
    }
    if (job.status === "error") {
      return res.status(200).json({
        status: "error",
        message: job.error_message || "這次無法完成你的影片。",
      });
    }

    const age = Date.now() - new Date(job.created_at).getTime();
    if (age > GIVE_UP_AFTER_MS) {
      await markError(supabase, id, "影片製作時間過長，請再試一次。");
      return res.status(200).json({
        status: "error",
        message: "影片製作時間過長，請再試一次。",
      });
    }

    if (!job.kie_task_id) {
      return res.status(200).json({ status: "working", stage: "starting" });
    }

    const checkedAt = job.checked_at ? new Date(job.checked_at).getTime() : 0;
    if (Date.now() - checkedAt < REFRESH_AFTER_MS) {
      return res.status(200).json({ status: "working", stage: stageFromState(job.kie_state) });
    }

    let task;
    try {
      task = await getVideoTask(job.kie_task_id);
    } catch (err) {
      // Transient kie hiccup: keep the job alive and let the browser retry.
      console.error("[video-status] kie poll failed", err.detail || err.message);
      return res.status(200).json({ status: "working", stage: stageFromState(job.kie_state) });
    }

    const { state, videoUrl } = parseVideoResult(task);

    if (state === "success" && videoUrl) {
      const { error: updateError } = await supabase
        .from("videos")
        .update({
          status: "done",
          video_url: videoUrl,
          kie_state: state,
          checked_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      if (updateError) console.error("[video-status] save result failed", updateError);

      return res.status(200).json({ status: "done", videoUrl });
    }

    if (state === "fail") {
      const friendly =
        "這次無法完成你的影片。有時是因為照片較難辨識，請再試一次，或換一張照片。";
      await markError(supabase, id, friendly);
      console.error(
        "[video-status] kie task failed",
        task?.failCode,
        task?.failMsg
      );
      return res.status(200).json({ status: "error", message: friendly });
    }

    await supabase
      .from("videos")
      .update({
        kie_state: state || null,
        checked_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);

    return res.status(200).json({ status: "working", stage: stageFromState(state) });
  } catch (err) {
    return sendError(res, err);
  }
}

function stageFromState(state) {
  if (state === "generating") return "filming";
  if (state === "success") return "finishing";
  return "queued";
}

async function markError(supabase, id, message) {
  // The `.eq("credit_refunded", false)` makes the refund happen once, even
  // when two polls see the failure at the same time.
  const { data, error } = await supabase
    .from("videos")
    .update({
      status: "error",
      error_message: message,
      credit_refunded: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("credit_refunded", false)
    .select("app_user_id, credit_used");

  if (error) {
    console.error("[video-status] could not mark error", error);
    return;
  }

  const job = data && data[0];
  if (job && job.credit_used && job.app_user_id) {
    await refundCredit(supabase, job.app_user_id);
  }
}
