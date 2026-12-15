// One-off end-to-end test: creates a real video through the local dev server,
// waits for it, and saves the MP4. Costs kie credits — run it on purpose only.
const BASE = process.env.BASE || "http://localhost:3100";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const body = {
  appUserId: process.env.APP_USER_ID || "web_test_selector_answers",
  recipient: "grandparents",
  occasion: "christmas",
  scene: process.env.SCENE || "fireplace",
  address: "family",
  tone: "warm",
  personality: "gentle",
  moment: "meals",
  tradition: "holidays",
  place: "home",
  thanks: "company",
  wish: "health",
  ending: "lights",
  photos: [],
};

const created = await fetch(`${BASE}/api/create-video`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const job = await created.json();
console.log("create:", created.status, job);

if (!job.id) process.exit(1);

const deadline = Date.now() + 12 * 60 * 1000;
let last = "";
while (Date.now() < deadline) {
  await wait(10000);
  const res = await fetch(`${BASE}/api/video-status?id=${job.id}`);
  const status = await res.json();
  const line = `${status.status} ${status.stage || ""}`.trim();
  if (line !== last) console.log(new Date().toISOString(), line);
  last = line;

  if (status.status === "done" || status.status === "error") {
    console.log("final:", JSON.stringify(status));
    if (status.status === "done") {
      const video = await fetch(status.videoUrl);
      const buf = Buffer.from(await video.arrayBuffer());
      const { writeFile } = await import("node:fs/promises");
      await writeFile("/tmp/test-video.mp4", buf);
      console.log("saved /tmp/test-video.mp4", buf.length, "bytes");
    }
    process.exit(0);
  }
}
console.log("timed out waiting");
process.exit(1);
