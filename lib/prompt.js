import { SCENES } from "./scenes.js";
import { OCCASIONS, RECIPIENTS } from "./occasions.js";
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
} from "./choices.js";

function clean(text, maxLength) {
  if (typeof text !== "string") return "";
  return text
    .replace(/[\r\n\t]+/g, " ")
    .replace(/["""]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Turn the wizard answers into a warm, family-friendly video prompt.
 * Kept in English on purpose: video models follow English best — except for
 * the narration, which is quoted exactly as written so it is spoken in
 * Mandarin (see `audio: true` in api/create-video.js).
 */
export function buildPrompt({ scene, hasPhotos, narration, occasion, recipient, address, tone, personality, moment, tradition, place, thanks, wish, ending }) {
  const sceneInfo = SCENES[scene] || SCENES.fireplace;
  const occasionInfo = OCCASIONS[occasion] || OCCASIONS.christmas;
  const relationship = (RECIPIENTS[recipient] || RECIPIENTS.other).label;

  const parts = [
    `A heartwarming, family-friendly ${occasionInfo.theme} video, cinematic and cosy, soft golden light, gentle falling snow, festive atmosphere.`,
    "Drawn as a soft 2D hand-drawn animation, like a picture-book illustration: flat gentle colours, simple rounded shapes, warm outlines. Not photographic, no real-life footage, no photorealistic faces or skin.",
    `It is a personal gift for the sender's ${relationship}.`,
    `Setting: ${sceneInfo.description}.`,
  ];

  const personalDetails = [
    ["how the sender addresses them", choicePrompt(ADDRESSES, address)],
    ["the feeling the video should hold", choicePrompt(TONES, tone)],
    ["the recipient's personality", choicePrompt(PERSONALITIES, personality)],
    ["a moment they share", choicePrompt(MOMENTS, moment)],
    ["a tradition they share", choicePrompt(TRADITIONS, tradition)],
    ["a place that holds their memories", choicePrompt(PLACES, place)],
    ["what the sender wants to thank them for", choicePrompt(THANKS, thanks)],
    ["the sender's wish for them", choicePrompt(WISHES, wish)],
    ["the closing image", choicePrompt(ENDINGS, ending)],
  ]
    .filter(([, value]) => typeof value === "string" && value.trim())
    .map(([label, value]) => `${label}: ${clean(value, 100)}`);

  if (personalDetails.length > 0) {
    parts.push(
      `Personal details from the sender, to guide the mood and the small human moments (do not display as text): ${personalDetails.join(
        "; "
      )}.`
    );
  }

  if (hasPhotos) {
    parts.push(
      "The people in the reference images (Image1, Image2, Image3) appear naturally in this scene and come gently to life: they smile warmly at the camera with gentle, drawn animation. Redraw them in the same 2D illustration style as the scene, keeping their face shape, hair, skin tone and clothes recognisable. Everybody looks cute and adorable."
    );
  } else {
    parts.push(
      "A cute, adorable, cheerful person in a knitted festive jumper appears in the scene, with a warm smile and bright friendly eyes, in a soft storybook style."
    );
  }

  // Nobody wants a stranger in a red suit in their family video.
  parts.push(
    "No Santa Claus appears in the video: no red suit, no white beard, no Santa hat."
  );

  // One narrator, in Mandarin, reading the script exactly as given.
  parts.push(
    `A single warm narrator voice, off-camera, speaks this line in Mandarin Chinese (Taiwanese pronunciation), slowly and gently, like a grandparent telling a story: "${clean(
      narration,
      120
    )}"`
  );
  parts.push(
    "The narrator is the only one who speaks; nobody else talks or mouths words. The voice is close, clear and unhurried, with a friendly smile in the tone. The only language heard is Mandarin Chinese, spoken with Taiwanese pronunciation — the narration must not be translated or spoken in English. Keep the festive music much quieter than the voice."
  );
  parts.push(
    "Soft festive music plays quietly underneath the voice and never covers it, with gentle ambient sounds of the scene. No on-screen text. End on the closing image described above, warm and unhurried."
  );

  return parts.join(" ");
}

function choicePrompt(map, key) {
  const choice = map[key];
  return choice ? choice.prompt : "";
}
