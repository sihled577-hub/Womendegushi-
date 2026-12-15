import { getSupabase } from "../lib/db.js";
import { ApiError, getQueryParam, sendError } from "../lib/http.js";

export const config = { maxDuration: 60 };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Serves the finished video as a download. Proxying it means the "Download"
 * button works even though the video file lives on kie's servers.
 */
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ message: "Method not allowed." });
  }

  try {
    const id = getQueryParam(req, "id");
    if (!id || !UUID_PATTERN.test(id)) {
      throw new ApiError(404, "找不到這段影片。");
    }

    const supabase = getSupabase();
    const { data: job, error } = await supabase
      .from("videos")
      .select("video_url, status")
      .eq("id", id)
      .maybeSingle();

    if (error) throw new ApiError(500, "找不到你的影片。", error);
    if (!job || job.status !== "done" || !job.video_url) {
      throw new ApiError(404, "這段影片還沒準備好。");
    }

    const upstream = await fetch(job.video_url);
    if (!upstream.ok || !upstream.body) {
      throw new ApiError(502, "影片檔案目前無法下載。");
    }

    res.setHeader("Content-Type", "video/mp4");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="christmas-video.mp4"'
    );
    const length = upstream.headers.get("content-length");
    if (length) res.setHeader("Content-Length", length);

    for await (const chunk of upstream.body) {
      res.write(chunk);
    }
    res.end();
  } catch (err) {
    if (res.headersSent) {
      res.end();
      return;
    }
    return sendError(res, err);
  }
}
