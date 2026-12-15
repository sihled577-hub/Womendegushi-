/**
 * The scenes offered in step 2 of the wizard.
 * `description` is written into the video prompt; `narration` is the short
 * Chinese line the voiceover can say about the scene (see lib/narration.js);
 * `title`/`blurb` are for the UI (and are duplicated in index.html, so keep
 * them in sync).
 */
export const SCENES = {
  fireplace: {
    title: "By the fireplace",
    blurb: "A crackling fire and a twinkling tree",
    description:
      "a cosy living room at Christmas, a crackling fireplace, a glowing Christmas tree with twinkling lights, stockings hanging on the mantel",
    narration: "壁爐的火輕輕跳著，樹上的燈亮了。",
  },
  snow: {
    title: "Snowy village",
    blurb: "Gentle snowfall and warm street lights",
    description:
      "a peaceful snowy village street at dusk, snowflakes falling softly, glowing lanterns, wreaths on the doors, warm light in the windows",
    narration: "小鎮靜靜下著雪，窗裡的燈亮了。",
  },
  tree: {
    title: "Christmas morning",
    blurb: "Presents under a beautiful tree",
    description:
      "a warm family living room on Christmas morning, a beautifully decorated tree glowing with colourful lights, wrapped presents underneath",
    narration: "聖誕早晨，樹下擺滿了禮物。",
  },
  workshop: {
    title: "Santa's workshop",
    blurb: "Toys, gifts and a little bit of magic",
    description:
      "Santa's cosy wooden workshop, wrapped gifts and toys on the shelves, elves bustling gently in the background, fairy lights everywhere",
    narration: "工坊裡，禮物都準備好了。",
  },
};

export function isValidScene(key) {
  return Object.prototype.hasOwnProperty.call(SCENES, key);
}
