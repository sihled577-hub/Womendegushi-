import { SCENES } from "./scenes.js";
import { OCCASIONS } from "./occasions.js";

/**
 * The voiceover script.
 *
 * The clip is 20 seconds by default, so the whole narration has to fit in
 * roughly five spoken characters per second, read slowly and warmly.
 * We build it from the answers in order of importance: greeting, the selected
 * thank-you and wish, and a line about the scene. Whatever does not fit is
 * dropped, so the narrator never has to rush.
 */
export const CHARS_PER_SECOND = 5;
export const DEFAULT_DURATION_SECONDS = 20;
/** The longest narration we will ever build (a 20-second clip). */
export const MAX_SPOKEN_CHARS = DEFAULT_DURATION_SECONDS * CHARS_PER_SECOND;

function clean(text, maxLength) {
  if (typeof text !== "string") return "";
  return text
    .replace(/[\r\n\t]+/g, " ")
    .replace(/["'“”‘’「」『』]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/** Keep the first phrase only: even a long blessing cannot be spoken in 20s. */
function firstSentence(text) {
  const match = text.match(/^[^。！？!?；;]+[。！？!?；;]?/);
  return (match ? match[0] : text).trim();
}

/** Cut to a character budget, ending with a full stop rather than mid-air. */
function clamp(text, maxLength) {
  if (text.length <= maxLength) return text;
  const body = text.slice(0, Math.max(1, maxLength - 1)).replace(/[，、,：:。！？!?；;\s]+$/, "");
  return body ? `${body}。` : "";
}

function clauses(text) {
  return text
    .split(/[，、。！？!?；;：]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Fit the visitor's wish into the space left by the greeting and sign-off.
 * Whole sentences go in first, then whole clauses: never half a phrase.
 */
function fitWish(message, room) {
  const text = clean(message, 240);
  if (!text) return "";
  if (text.length <= room) return endSentence(text);

  // Add complete sentences while they fit.
  let sentences = "";
  for (const sentence of text.split(/(?<=[。！？!?；;])/)) {
    const next = sentences + sentence.trim();
    if (next.length > room) break;
    sentences = next;
  }
  if (sentences) return endSentence(sentences);

  // A single sentence is already too long: keep its opening clauses.
  let best = "";
  for (const clause of clauses(firstSentence(text))) {
    const next = best ? `${best}，${clause}` : clause;
    if (next.length > room) break;
    best = next;
  }

  return best ? endSentence(best) : "";
}

function join(parts) {
  return parts.filter(Boolean).join("");
}

/** Every spoken sentence should end on punctuation so the next one reads cleanly. */
function endSentence(text) {
  if (!text) return "";
  return /[。！？!?；;]$/.test(text) ? text : `${text}。`;
}

/**
 * Build the spoken narration for one video.
 * Returns a plain Traditional Chinese string, no surrounding quotes.
 */
export function buildNarration({ recipientName, scene, thanks, wish, occasion, durationSeconds }) {
  const recipient = clean(recipientName, 20);
  const sceneInfo = SCENES[scene] || SCENES.fireplace;
  const occasionInfo = OCCASIONS[occasion] || OCCASIONS.christmas;
  const maxChars = Math.max(
    8,
    Math.round(
      (Number(durationSeconds) || DEFAULT_DURATION_SECONDS) * CHARS_PER_SECOND
    )
  );

  const opening = recipient
    ? `${occasionInfo.greeting}，${recipient}！`
    : `${occasionInfo.greeting}！`;
  const closing = "願你有一個溫暖的日子。";
  // The scene lines are Christmas-specific, so only use them then.
  const sceneLine =
    occasionInfo === OCCASIONS.christmas ? sceneInfo.narration : "";

  // One character of the budget goes to the closing full stop.
  const wishRoom = Math.max(12, maxChars - opening.length - closing.length - 1);
  const wishSource = [thanks, wish].filter(Boolean).join("，");
  const spokenWish = fitWish(wishSource, wishRoom);

  // Prefer the selected words; drop the setting line, then the sign-off.
  const candidates = [
    [opening, sceneLine, spokenWish, closing],
    [opening, spokenWish, closing],
    [opening, sceneLine, closing],
    [opening, spokenWish],
    [opening, closing],
    [opening],
  ];

  for (const parts of candidates) {
    const text = join(parts);
    if (text && text.length <= maxChars) return text;
  }

  return clamp(join([opening, spokenWish]), maxChars) || opening;
}
