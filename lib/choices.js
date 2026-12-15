/**
 * The click-only questions on steps 4–6.
 *
 * `label` is the Traditional Chinese text shown in the review and used in the
 * voiceover. `prompt` is a short English hint for the video model. The UI
 * options live in index.html; keep the keys here in sync with them.
 */
export const ADDRESSES = {
  dear: { label: "親愛的你", prompt: "dear one" },
  family: { label: "親愛的家人", prompt: "dear family member" },
  friend: { label: "親愛的朋友", prompt: "dear friend" },
  child: { label: "親愛的孩子", prompt: "dear child" },
  mom: { label: "親愛的媽媽", prompt: "dear mother" },
  dad: { label: "親愛的爸爸", prompt: "dear father" },
};

export const TONES = {
  warm: { label: "溫柔地想念", prompt: "tender and nostalgic" },
  joyful: { label: "開心地慶祝", prompt: "joyful and celebratory" },
  quiet: { label: "靜靜地陪伴", prompt: "quiet and comforting" },
  thanks: { label: "好好說謝謝", prompt: "grateful and sincere" },
};

export const PERSONALITIES = {
  cheerful: { label: "總是笑笑的", prompt: "always smiling" },
  gentle: { label: "溫柔體貼", prompt: "gentle and caring" },
  steady: { label: "安靜可靠", prompt: "calm and dependable" },
  funny: { label: "幽默有趣", prompt: "playful and funny" },
};

export const MOMENTS = {
  meals: { label: "一起吃飯", prompt: "sharing meals together" },
  walk: { label: "一起散步", prompt: "taking walks together" },
  tea: { label: "一起喝茶", prompt: "sharing tea together" },
  tv: { label: "一起看電視", prompt: "watching television together" },
};

export const TRADITIONS = {
  holidays: { label: "一起過節", prompt: "celebrating holidays together" },
  birthdays: { label: "一起慶生", prompt: "celebrating birthdays together" },
  travel: { label: "一起旅行", prompt: "travelling together" },
  home: { label: "一起布置家裡", prompt: "decorating the home together" },
};

export const PLACES = {
  home: { label: "家裡", prompt: "home" },
  hometown: { label: "老家", prompt: "the family hometown" },
  park: { label: "公園", prompt: "a favourite park" },
  sea: { label: "海邊", prompt: "the seaside" },
};

export const THANKS = {
  company: {
    label: "謝謝你一直陪著我",
    prompt: "for always staying by the sender's side",
  },
  care: { label: "謝謝你照顧我", prompt: "for taking care of the sender" },
  support: { label: "謝謝你支持我", prompt: "for supporting the sender" },
  patience: {
    label: "謝謝你包容我",
    prompt: "for being patient and understanding",
  },
};

export const WISHES = {
  health: { label: "希望你健康", prompt: "good health" },
  happy: { label: "希望你快樂", prompt: "happiness" },
  peace: { label: "希望你平安", prompt: "peace and safety" },
  ease: { label: "希望你順心", prompt: "ease and everything going well" },
};

export const ENDINGS = {
  smile: { label: "一起笑", prompt: "a shared smile" },
  hug: { label: "一個擁抱", prompt: "a warm embrace" },
  lights: { label: "溫暖的燈光", prompt: "warm glowing lights" },
  snow: { label: "窗外的雪", prompt: "snow falling outside the window" },
};

export function pickChoice(map, key, fallback) {
  return Object.prototype.hasOwnProperty.call(map, key) ? key : fallback;
}
