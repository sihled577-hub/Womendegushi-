/**
 * kie.ai client.
 *
 * Docs used:
 *  - Create task:  POST https://api.kie.ai/api/v1/jobs/createTask
 *  - Task details: GET  https://api.kie.ai/api/v1/jobs/recordInfo?taskId=...
 *  - Image upload: POST https://kieai.redpandaai.co/api/file-base64-upload
 *
 * kie always answers with HTTP 200; the real result is in the `code` field.
 */

const API_BASE = process.env.KIE_API_BASE || "https://api.kie.ai";

// The video model used for every generation. HappyWan makes picture and sound
// together, so the narration is spoken inside the video.
const VIDEO_MODEL = process.env.KIE_VIDEO_MODEL || "happywan/video";
const UPLOAD_BASE = process.env.KIE_UPLOAD_BASE || "https://kieai.redpandaai.co";

export class KieError extends Error {
  constructor(step, message, publicMessage, detail) {
    super(message);
    this.name = "KieError";
    this.step = step;
    this.publicMessage =
      publicMessage || "影片服務目前忙碌中，請過一分鐘再試一次。";
    this.status = 502;
    this.detail = detail;
  }
}

function requireKey() {
  const key = process.env.KIE_API_KEY;
  if (!key) {
    throw new KieError(
      "config",
      "KIE_API_KEY is missing",
      "影片製作功能尚未設定完成，請稍後再試。"
    );
  }
  return key;
}

/**
 * Upload one image (as a base64 data URL) to kie's temporary storage and
 * return a URL usable in `reference_image_urls`. Files are deleted after 24 hours.
 */
export async function uploadImage(dataUrl, fileName) {
  const key = requireKey();

  let response;
  try {
    response = await fetch(`${UPLOAD_BASE}/api/file-base64-upload`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        base64Data: dataUrl,
        uploadPath: "christmas-video-photos",
        fileName,
      }),
    });
  } catch (err) {
    throw new KieError(
      "upload",
      `Upload request failed: ${err.message}`,
      "我們無法傳送你的照片，請檢查網路連線後再試一次。"
    );
  }

  const payload = await response.json().catch(() => null);

  if (!payload || payload.code !== 200 || payload.success === false) {
    throw new KieError(
      "upload",
      `Upload rejected: ${payload?.msg || `HTTP ${response.status}`}`,
      "有一張照片無法使用，請換一張照片試試。",
      payload
    );
  }

  const url = payload.data?.downloadUrl || payload.data?.fileUrl;
  if (!url) {
    throw new KieError("upload", "Upload response had no file URL", undefined, payload);
  }

  return url;
}

/**
 * Create a video task with HappyWan (`happywan/video` by default).
 * See https://docs.kie.ai/market/happywan/video for the input fields.
 */
export async function createVideoTask(input) {
  const key = requireKey();

  let response;
  try {
    response = await fetch(`${API_BASE}/api/v1/jobs/createTask`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: VIDEO_MODEL, input }),
    });
  } catch (err) {
    throw new KieError(
      "createTask",
      `Create task request failed: ${err.message}`,
      "我們無法連上影片服務，請過一分鐘再試一次。"
    );
  }

  const payload = await response.json().catch(() => null);

  if (!payload || payload.code !== 200) {
    const code = payload?.code;
    const msg = payload?.msg || `HTTP ${response.status}`;

    if (code === 402) {
      throw new KieError(
        "createTask",
        msg,
        "影片製作額度目前已用完，請稍後再試。",
        payload
      );
    }
    if (code === 429) {
      throw new KieError(
        "createTask",
        msg,
        "現在有很多人正在製作影片，請過幾分鐘再試一次。",
        payload
      );
    }
    if (code === 401) {
      throw new KieError(
        "createTask",
        msg,
        "影片製作功能尚未設定完成，請稍後再試。",
        payload
      );
    }

    throw new KieError("createTask", msg, undefined, payload);
  }

  const taskId = payload.data?.taskId;
  if (!taskId) {
    throw new KieError("createTask", "Create task response had no taskId", undefined, payload);
  }

  return taskId;
}

/** Fetch the current state of a task. */
export async function getVideoTask(taskId) {
  const key = requireKey();

  let response;
  try {
    response = await fetch(
      `${API_BASE}/api/v1/jobs/recordInfo?taskId=${encodeURIComponent(taskId)}`,
      { headers: { Authorization: `Bearer ${key}` } }
    );
  } catch (err) {
    throw new KieError(
      "recordInfo",
      `Status request failed: ${err.message}`,
      "我們與影片服務的連線中斷了，會繼續嘗試。"
    );
  }

  const payload = await response.json().catch(() => null);

  if (!payload || payload.code !== 200 || !payload.data) {
    throw new KieError(
      "recordInfo",
      `Status rejected: ${payload?.msg || `HTTP ${response.status}`}`,
      "我們與影片服務的連線中斷了，會繼續嘗試。",
      payload
    );
  }

  return payload.data;
}

/** Parse a recordInfo payload into { state, videoUrl }. */
export function parseVideoResult(data) {
  const state = data?.state;
  const videoUrl = extractVideoUrl(data?.resultJson);
  return { state, videoUrl };
}

function extractVideoUrl(resultJson) {
  if (!resultJson) return null;

  let result;
  try {
    result = typeof resultJson === "string" ? JSON.parse(resultJson) : resultJson;
  } catch {
    return null;
  }

  const candidates = [
    result?.resultUrls,
    result?.data?.result_urls,
    result?.data?.resultUrls,
    result?.resultObject?.resultUrls,
    result?.originUrls,
  ];

  for (const list of candidates) {
    if (Array.isArray(list) && typeof list[0] === "string" && list[0].startsWith("http")) {
      return list[0];
    }
  }
  return null;
}
