# 🎄 我們的故事

A simple site that turns a dozen click-only questions and some family photos into
a personal Christmas video. Built for older visitors: tap-to-choose answers, large
type, plain language, and a review step before anything is generated.

- **Frontend:** plain HTML/CSS/JS (no build step), served as static files.
- **Backend:** Vercel serverless functions in `/api`.
- **Database:** Supabase Postgres stores each video request and its status.
- **Video model:** kie.ai — HappyWan (`happywan/video`), 720P, 16:9, 20 seconds.

## How it works

1. The visitor answers 12 click-only questions across 8 short steps: who it's
   for, the occasion, a scene, how to address them, the feeling and personality,
   a shared moment, tradition and place, a thank-you, a wish and a closing image,
   then up to 3 photos and a review.
2. The browser shrinks each photo to at most 1280px and sends everything as
   JSON to `POST /api/create-video`.
3. The function writes the voiceover script (`lib/narration.js`), uploads the
   photos to kie's temporary storage, creates a HappyWan task, and saves a row in
   Supabase.
4. The page polls `GET /api/video-status?id=…`. That function asks kie for the
   task state and saves the result when it's ready.
5. `GET /api/download?id=…` proxies the finished MP4 with a friendly filename,
   so the "Download video" button works cross-origin.

Photos are **not** stored in Supabase. They go straight to kie's temporary
upload storage (deleted after 24 hours) and are only used for the video.

## The voiceover

HappyWan generates sound with the picture, so the narration is part of the
video itself — no separate text-to-speech service and no audio track to merge.
`lib/narration.js` turns the visitor's answers into a short Mandarin script
(greeting → a line about the scene → the selected thank-you and wish → a closing
blessing), and `lib/prompt.js` quotes it for the model, which speaks it in a warm,
unhurried narrator voice over soft festive music.

- The narration is capped at ~100 characters, because the clip is 20 seconds
  (5 characters a second). It keeps whole phrases and never cuts mid-sentence.
- The script is quoted in the prompt and spoken in Mandarin; `audio: true` keeps
  the soundtrack.
- The finished page shows the exact text that was spoken, so the visitor can
  check it. The script is returned by `POST /api/create-video` and is not stored
  in the database.
- Sensitive scenes can be refused by the model's safety checks. The video is
  then reported as failed and the visitor can try other photos.

## Setup

### 1. Supabase

Create a project, open **SQL Editor**, and run [`supabase/schema.sql`](supabase/schema.sql).
The table has RLS enabled with no public policies; only the server (service role
key) can read or write it.

### 2. Environment variables

Copy `.env.example` to `.env` and fill it in:

| Variable | Where to get it |
| --- | --- |
| `KIE_API_KEY` | https://kie.ai/api-key |
| `SUPABASE_URL` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API (secret) |
| `IP_HASH_SALT` | Any random string |
| `KIE_VIDEO_MODEL` | Optional. Defaults to `happywan/video` |
| `VIDEO_DURATION` | Optional. Clip length in seconds. Defaults to `20` |
| `REVENUE_CAT_API_KEY` | RevenueCat → Web Billing app → public SDK key (`rcb_…`, or `rcb_sb_…` for sandbox) |
| `REVENUE_CAT_SECRET_KEY` | RevenueCat → Project Settings → API keys → secret key (`sk_…`). Server only |
| `REVENUE_CAT_ENTITLEMENT` | Optional. Entitlement that unlocks the film. Defaults to `wace_pro` |
| `CREDITS_PER_PURCHASE` | Optional. Videos one purchase may make. Defaults to `1` |
| `PROMO_CODES` | Optional. Free codes, one free video each, once per account. `FREE2026` or `FREE2026,CHRISTMAS:10` (10 uses) |

Note: the model defaults to `happywan/video` (Alibaba's HappyWan). Set
`KIE_VIDEO_MODEL=happywan/video-prime` to use the higher-quality tier. The model
id lives in `lib/kie.js`; the input fields live in `api/create-video.js`.
HappyWan bills per second of video, and the price depends on the resolution —
`api/create-video.js` asks for 720P.

### 3. Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. The dev server mounts the same handlers Vercel uses,
so no Vercel CLI or login is needed.

### 4. Payments (RevenueCat)

The wizard ends on a paywall. The browser starts the purchase with the
RevenueCat Web SDK, and `api/create-video.js` asks RevenueCat (with the secret
key) whether that customer owns the entitlement before it spends kie credits.

1. In RevenueCat, open **Web** and create a RevenueCat Billing config
   (it uses Stripe as the payment gateway).
2. Create the entitlement `wace_pro` (this project's id; the code also reads
   `REVENUE_CAT_ENTITLEMENT`), a one-time product, and add it to a package in
   the **current** offering. The entitlement id must match exactly.
3. Copy the Web Billing public key into `REVENUE_CAT_API_KEY` (sandbox keys
   start with `rcb_sb_`) and the secret key into `REVENUE_CAT_SECRET_KEY`.
4. Add both to Vercel as environment variables.

The paywall shows the price of the first package in the current offering. If
no offering loads, it shows a short error and a retry button. The price lives
in RevenueCat only, so set it there (for example NT$199 for one 20-second
video) and never in the code.

### 5. Credits and the restore code

Each video costs one credit. Credits live in the `accounts` table, keyed by the
RevenueCat app user id, so the browser cannot make free videos.

1. After a purchase the browser asks `GET /api/account` for the balance. That
   endpoint checks the entitlement with the RevenueCat secret key, then adds
   `CREDITS_PER_PURCHASE` credits, once per account (`accounts.granted_at`).
2. `POST /api/create-video` spends one credit with `consume_credit()` before it
   calls kie. With no credits it answers `402`.
3. A video that fails gives the credit back: `create-video` refunds its own
   failures, and `video-status` refunds when kie reports a failure or the job
   runs too long. `videos.credit_refunded` makes sure this happens only once.

There are no passwords. The account id is shown on the paywall as a **restore
code** (for example `9EXF-TVWF-MFEP`). On another phone or browser the visitor
opens "已經買過？用還原碼取回額度", types the code, and the credits and the
RevenueCat customer move to that browser. Anyone who knows a code can use its
credits, so keep it private.

Note: one RevenueCat customer gets credits only once, so a second purchase on
the same browser does not add more. Buyers who run out start a new browser
account by clearing storage, or you add a top-up product later.

### Promo codes

`PROMO_CODES` holds free codes, separated by commas. Each code gives one free
video, once per account. Add `:N` to limit the total uses:

```
PROMO_CODES=FREE2026,CHRISTMAS:10
```

The paywall shows a "有優惠碼？" block. `POST /api/redeem` checks the code, then
writes the use to `promo_redemptions` (the primary key stops a second use per
account) and adds one credit with `add_credit()`. Codes stay on the server, so
the browser cannot invent one. To stop a code, remove it from `PROMO_CODES`.

`PAYMENTS_DEV_SKIP=1` lets local generation run without a secret key. Do not set
it in production.

### 6. Deploy to Vercel

1. Import this repository at https://vercel.com/new.
2. Framework preset: **Other** (no build command, no output directory).
3. Add the four environment variables above to Production (and Preview).
4. Deploy.

`vercel.json` sets a 60-second max duration for the functions and adds a few
security headers. `/server`, `/supabase` and the README are excluded from the
deployment by `.vercelignore`.

## Notes and limits

- **Costs:** every generation consumes kie credits. A per-IP limit of 5 videos
  per hour is enforced in `api/create-video.js`; for a public launch also set a
  spending cap / budget alert in kie and consider Vercel Firewall rate limits.
- **Costs:** HappyWan is billed per second. At 720P, 20 seconds costs 400
  credits (about $2.00, 20 credits/s). 1080P costs twice that. Set
  `VIDEO_DURATION` to change the length — the narration follows it
  (`lib/narration.js`, 5 characters per second, so about 100 characters at
  20 seconds). Failed tasks are not charged by kie. Check
  https://kie.ai/pricing before a public launch.
- **Video links expire:** kie keeps generated files for 14 days. The download
  button works during that window. To keep videos permanently, copy the MP4 to
  Supabase Storage when a task succeeds.
- **Function body limit:** Vercel caps request bodies at ~4.5MB. The browser
  downscales photos before upload, so three typical phone photos fit easily.
- **Supabase is required**, even for local testing. The `.env` file must be
  filled in before `POST /api/create-video` will work; without it the endpoint
  returns a friendly "not fully set up" message.
- The `videos` and `accounts` tables are intentionally not exposed to the
  browser: every read and write goes through the functions with the service
  role key. RLS is on with no policies.
- The restore code is the only way back into an account. There are no passwords
  and no email, so a lost code cannot be recovered. If you need that, add
  accounts (Supabase Auth or RevenueCat's email login) and link the app user id
  to the signed-in user.

## Project layout

```
api/
  create-video.js    validate answers, spend a credit, upload photos, create the kie task
  video-status.js    poll kie, save the finished video URL, refund a failed video
  download.js        proxy the MP4 as a download
  account.js         credit balance and one-time credit for a paid purchase
  paywall-config.js  public key and prices for the browser
lib/
  kie.js             kie.ai client (upload, createTask, recordInfo)
  narration.js       builds the spoken voiceover script
  prompt.js          builds the video prompt from the answers
  choices.js         selector answers for steps 4–6
  scenes.js          the four scenes
  revenuecat.js      server-side entitlement check for paid films
  credits.js         accounts, credit grant, spend and refund
  occasions.js       recipient and occasion pickers
  db.js              Supabase server client
  http.js            request/response helpers
index.html           wizard markup
styles.css           large-print styling
app.js               wizard, photo resizing, polling
examples/            example clips + posters shown on step 1
supabase/schema.sql  database schema
server/dev.js        local Express harness for the API handlers
```
