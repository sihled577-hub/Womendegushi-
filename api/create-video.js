import crypto from "node:crypto";
import { getSupabase } from "../lib/db.js";
import { isValidScene } from "../lib/scenes.js";
import {
  isValidOccasion,
  isValidRecipient,
} from "../lib/occasions.js";
import {
  ADDRESSES,
  TONES,
  PERSONALITIES,
  MOMENTS,
  TRADITIONS,
  PLACES,
  THANKS,
  WISHES,
  ENDINGS,
  pickChoice,
} from "../lib/choices.js";
import { buildNarration } from "../lib/narration.js";
import { buildPrompt } from "../lib/prompt.js";
import { createVideoTask, uploadImage } from "../lib/kie.js";
import { hasActiveEntitlement, isValidAppUserId } from "../lib/revenuecat.js";
import {
  consumeCredit,
  ensureAccount,
  refundCredit,
} from "../lib/credits.js";
import { ApiError, getClientIp, readJsonBody, sendError } from "../lib/http.js";

// Photo upload + task creation can take a little while on a cold start.
export const config = { maxDuration: 60 };

const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_PER_HOUR = 5;
// HappyWan bills per second, so a shorter clip is cheaper (720P: 20 credits/s).
const DURATION_SECONDS = Number(process.env.VIDEO_DURATION) || 20;
const PHOTO_PATTERN = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ message: "Method not allowed." });
  }

  let chargedAccountId = null;

  try {
    const body = await readJsonBody(req);
    const answers = validate(body);
    const supabase = getSupabase();

    const paid = await hasActiveEntitlement(answers.appUserId);

    // Credits are the gate: one video costs one credit, and a purchase adds
    // credits only once (see lib/credits.js).
    const account = await ensureAccount(supabase, answers.appUserId, paid);
    if (!account || account.credits < 1) {
      throw new ApiError(
        402,
        paid
          ? "你的影片額度已用完，請再購買一次。"
          : "請先完成付款，才能開始製作影片。"
      );
    }

    const ipHash = hashIp(getClientIp(req));
    await enforceRateLimit(supabase, ipHash);

    // Spend the credit before the job starts, so two clicks cannot share one.
    const balance = await consumeCredit(supabase, answers.appUserId);
    if (balance === null) {
      throw new ApiError(402, "你的影片額度已用完，請再購買一次。");
    }
    chargedAccountId = answers.appUserId;

    // Create the job first so the visitor always has an id they can poll.
    const { data: job, error: insertError } = await supabase
      .from("videos")
      .insert({
        recipient_name: answers.recipientName,
        scene: answers.scene,
        message: answers.message || null,
        photo_count: answers.photos.length,
        app_user_id: answers.appUserId,
        credit_used: true,
        status: "pending",
        ip_hash: ipHash,
      })
      .select("id")
      .single();

    if (insertError || !job) {
      throw new ApiError(
        500,
        "我們無法儲存你的影片請求，請再試一次。",
        insertError
      );
    }

    // Photos go straight to kie and are deleted there after 24 hours.
    // They are never stored in our database or in Supabase Storage.
    let photoUrls = [];
    if (answers.photos.length > 0) {
      const stamp = `${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
      const results = await Promise.allSettled(
        answers.photos.map((dataUrl, index) =>
          uploadImage(
            dataUrl,
            `photo-${index + 1}-${stamp}.${photoExtension(dataUrl)}`
          )
        )
      );

      const failed = results.find((result) => result.status === "rejected");
      if (failed) throw failed.reason;

      photoUrls = results.map((result) => result.value);
    }

    // The voiceover script: quoted in the prompt and shown to the visitor.
    const narration = buildNarration({
      recipientName: answers.recipientName,
      scene: answers.scene,
      occasion: answers.occasion,
      thanks: answers.thanksText,
      wish: answers.wishText,
      durationSeconds: DURATION_SECONDS,
    });

    const input = {
      prompt: buildPrompt({
        scene: answers.scene,
        hasPhotos: photoUrls.length > 0,
        narration,
        occasion: answers.occasion,
        recipient: answers.recipient,
        address: answers.address,
        tone: answers.tone,
        personality: answers.personality,
        moment: answers.moment,
        tradition: answers.tradition,
        place: answers.place,
        thanks: answers.thanks,
        wish: answers.wish,
        ending: answers.ending,
      }),
      resolution: "720P",
      aspect_ratio: "16:9",
      duration: DURATION_SECONDS,
      // HappyWan sings/speaks the narration itself, so keep the audio track.
      audio: true,
    };

    if (photoUrls.length > 0) {
      // 1–3 photos used as references; the prompt calls them Image1, Image2…
      input.reference_image_urls = photoUrls;
      input.reference_task_type = "reference";
    }

    const taskId = await createVideoTask(input);

    const { error: updateError } = await supabase
      .from("videos")
      .update({
        kie_task_id: taskId,
        status: "processing",
        updated_at: new Date().toISOString(),
      })
      .eq("id", job.id);

    if (updateError) {
      console.error("[create-video] could not store task id", updateError);
    }

    return res.status(200).json({ id: job.id, narration, creditsLeft: balance });
  } catch (err) {
    // No video was started, so the visitor keeps the credit.
    if (chargedAccountId) {
      await refundCredit(getSupabase(), chargedAccountId);
      await markRefunded(chargedAccountId);
    }
    return sendError(res, err);
  }
}

/** Marks the newest charged video of this account as refunded, if any. */
async function markRefunded(appUserId) {
  try {
    const supabase = getSupabase();
    const { data } = await supabase
      .from("videos")
      .select("id")
      .eq("app_user_id", appUserId)
      .eq("credit_used", true)
      .eq("credit_refunded", false)
      .order("created_at", { ascending: false })
      .limit(1);

    const job = data && data[0];
    if (!job) return;

    await supabase
      .from("videos")
      .update({ credit_refunded: true })
      .eq("id", job.id)
      .eq("credit_refunded", false);
  } catch (err) {
    console.error("[create-video] could not mark credit refunded", err);
  }
}

function validate(body) {
  // Every answer is a selector; the defaults keep an older page working.
  const address = pickChoice(ADDRESSES, body.address, "dear");
  const tone = pickChoice(TONES, body.tone, "warm");
  const personality = pickChoice(PERSONALITIES, body.personality, "cheerful");
  const moment = pickChoice(MOMENTS, body.moment, "meals");
  const tradition = pickChoice(TRADITIONS, body.tradition, "holidays");
  const place = pickChoice(PLACES, body.place, "home");
  const thanks = pickChoice(THANKS, body.thanks, "company");
  const wish = pickChoice(WISHES, body.wish, "health");
  const ending = pickChoice(ENDINGS, body.ending, "smile");

  const recipientName = ADDRESSES[address].label;
  const thanksText = THANKS[thanks].label;
  const wishText = WISHES[wish].label;
  const message = `${thanksText}，${wishText}。`;

  // Both pickers have a safe default, so an old client still works.
  const occasion = isValidOccasion(body.occasion) ? body.occasion : "christmas";
  const recipient = isValidRecipient(body.recipient)
    ? body.recipient
    : "other";

  const scene = typeof body.scene === "string" ? body.scene : "";
  if (!isValidScene(scene)) {
    throw new ApiError(400, "請選擇一個聖誕場景。");
  }

  const appUserId = typeof body.appUserId === "string" ? body.appUserId : "";
  if (!isValidAppUserId(appUserId)) {
    throw new ApiError(
      400,
      "找不到你的付款資料。請重新整理頁面，再試一次。"
    );
  }

  const photos = Array.isArray(body.photos) ? body.photos.slice(0, MAX_PHOTOS) : [];

  for (const photo of photos) {
    if (typeof photo !== "string" || !PHOTO_PATTERN.test(photo)) {
      throw new ApiError(
        400,
        "有一張照片無法使用，請移除後重新加入。"
      );
    }

    const bytes = Math.floor((photo.length * 3) / 4);
    if (bytes > MAX_PHOTO_BYTES) {
      throw new ApiError(
        400,
        "有一張照片太大了，請選擇較小的照片。"
      );
    }
  }

  return {
    appUserId,
    recipientName,
    message,
    thanksText,
    wishText,
    address,
    tone,
    personality,
    moment,
    tradition,
    place,
    thanks,
    wish,
    ending,
    occasion,
    recipient,
    scene,
    photos,
  };
}

function photoExtension(dataUrl) {
  if (dataUrl.startsWith("data:image/png")) return "png";
  if (dataUrl.startsWith("data:image/webp")) return "webp";
  return "jpg";
}

function hashIp(ip) {
  return crypto
    .createHash("sha256")
    .update(`${ip}:${process.env.IP_HASH_SALT || "christmas-video-maker"}`)
    .digest("hex")
    .slice(0, 32);
}

async function enforceRateLimit(supabase, ipHash) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  const { count, error } = await supabase
    .from("videos")
    .select("id", { count: "exact", head: true })
    .eq("ip_hash", ipHash)
    .gte("created_at", since);

  // Never block a visitor just because the count query failed.
  if (error) {
    console.error("[create-video] rate limit check failed", error);
    return;
  }

  if ((count || 0) >= MAX_PER_HOUR) {
    throw new ApiError(
      429,
      "你已經製作了幾段影片，請一小時後再來製作新的影片。"
    );
  }
}
