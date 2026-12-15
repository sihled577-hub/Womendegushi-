/**
 * The two pickers at the start of the wizard.
 *
 * `OCCASIONS` changes the greeting the narrator says and the theme of the
 * prompt. `RECIPIENTS` tells the video model who the gift is for.
 * The UI titles live in index.html; these are for the server only.
 */
export const OCCASIONS = {
  christmas: { title: "Christmas", greeting: "聖誕快樂", theme: "Christmas" },
  birthday: { title: "Birthday", greeting: "生日快樂", theme: "birthday" },
  anniversary: { title: "Anniversary", greeting: "週年快樂", theme: "anniversary" },
  thanks: { title: "Thank you", greeting: "謝謝你", theme: "thank-you" },
};

export const RECIPIENTS = {
  partner: { label: "partner" },
  child: { label: "child" },
  friend: { label: "best friend" },
  parents: { label: "parents" },
  friends: { label: "close friends" },
  grandparents: { label: "grandparents" },
  mom: { label: "mother" },
  dad: { label: "father" },
  other: { label: "someone special" },
};

export function isValidOccasion(key) {
  return Object.prototype.hasOwnProperty.call(OCCASIONS, key);
}

export function isValidRecipient(key) {
  return Object.prototype.hasOwnProperty.call(RECIPIENTS, key);
}
