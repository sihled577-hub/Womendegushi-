/**
 * Small helpers shared by the Vercel functions so they behave the same under
 * Vercel (pre-parsed body) and the local Express dev server.
 */

export class ApiError extends Error {
  constructor(status, publicMessage, detail) {
    super(publicMessage);
    this.name = "ApiError";
    this.status = status;
    this.publicMessage = publicMessage;
    this.detail = detail;
  }
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};

  try {
    return JSON.parse(raw);
  } catch {
    throw new ApiError(400, "我們無法讀取你的答案，請返回再試一次。");
  }
}

export function sendError(res, err) {
  const status = Number.isInteger(err?.status) ? err.status : 500;
  const message =
    err?.publicMessage || "我們這邊出了點問題，請稍後再試一次。";

  if (status >= 500) {
    console.error("[api error]", err);
  }

  return res.status(status).json({ message });
}

export function getQueryParam(req, name) {
  try {
    const url = new URL(req.url, "http://localhost");
    const fromUrl = url.searchParams.get(name);
    if (fromUrl) return fromUrl;
  } catch {
    /* fall through */
  }
  return (req.query && req.query[name]) || null;
}

export function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return String(forwarded[0]).split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}
