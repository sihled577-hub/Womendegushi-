-- 我們的故事 — run this once in the Supabase SQL editor.
-- The tables are only ever accessed by Vercel functions using the service role
-- key, so RLS is enabled with no public policies.
--
-- Safe to run again: every statement is idempotent.

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- What the visitor asked for
  recipient_name text not null,
  from_name text,
  scene text not null,
  message text,
  photo_count integer not null default 0,

  -- The account id that paid for this video
  app_user_id text,
  -- One credit is used per video; a failed video gives the credit back.
  credit_used boolean not null default false,
  credit_refunded boolean not null default false,

  -- kie.ai job tracking
  kie_task_id text,
  kie_state text,
  checked_at timestamptz,

  -- pending | processing | done | error
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'done', 'error')),
  video_url text,
  error_message text,

  -- hashed visitor IP, used only for the hourly limit
  ip_hash text
);

-- Columns added after the first release (the create above covers new projects).
alter table public.videos add column if not exists app_user_id text;
alter table public.videos add column if not exists credit_used boolean not null default false;
alter table public.videos add column if not exists credit_refunded boolean not null default false;

create index if not exists videos_created_at_idx on public.videos (created_at desc);
create index if not exists videos_ip_hash_created_at_idx
  on public.videos (ip_hash, created_at desc);
create index if not exists videos_app_user_id_created_at_idx
  on public.videos (app_user_id, created_at desc);

alter table public.videos enable row level security;

-- One row per buyer. `id` is the account id, which is also the restore code
-- the visitor can type on another device.
create table if not exists public.accounts (
  id text primary key,
  -- How many videos this account may still make.
  credits integer not null default 0 check (credits >= 0),
  -- Videos actually made, for support and for the hourly limit.
  videos_made integer not null default 0 check (videos_made >= 0),
  -- When the purchase was credited. Never credited twice for one account.
  granted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.accounts enable row level security;

-- No policies on purpose: anon/browser clients get no access at all.

-- Takes one credit and counts the video. Returns the new balance, or null
-- when the account has no credits left. One statement, so two clicks that
-- arrive together can never spend the same credit twice.
create or replace function public.consume_credit(p_user_id text)
returns integer
language sql
as $$
  update public.accounts
     set credits = credits - 1,
         videos_made = videos_made + 1,
         updated_at = now()
   where id = p_user_id
     and credits > 0
  returning credits;
$$;

-- Adds credits, for example after a promo code. Returns the new balance.
create or replace function public.add_credit(p_user_id text, p_amount integer)
returns integer
language sql
as $$
  update public.accounts
     set credits = credits + greatest(p_amount, 0),
         updated_at = now()
   where id = p_user_id
  returning credits;
$$;

-- One row per promo code use. The primary key stops a second free video for
-- the same account and code.
create table if not exists public.promo_redemptions (
  code text not null,
  app_user_id text not null,
  created_at timestamptz not null default now(),
  primary key (code, app_user_id)
);

alter table public.promo_redemptions enable row level security;

-- Gives a credit back when a video failed. Never drops below zero.
create or replace function public.refund_credit(p_user_id text)
returns void
language sql
as $$
  update public.accounts
     set credits = credits + 1,
         videos_made = greatest(videos_made - 1, 0),
         updated_at = now()
   where id = p_user_id;
$$;

-- One row per PayPal order. The primary key makes a payment credit the
-- account only once, even when the browser retries the capture call.
create table if not exists public.purchases (
  id text primary key,              -- PayPal order id
  app_user_id text not null,
  capture_id text,                  -- PayPal capture id
  amount_value text not null,       -- e.g. "199" for TWD, "7.99" for USD
  currency text not null,
  created_at timestamptz not null default now()
);

create index if not exists purchases_app_user_id_idx
  on public.purchases (app_user_id);

alter table public.purchases enable row level security;

-- No policies on purpose: only the server (service role key) can read or write.
