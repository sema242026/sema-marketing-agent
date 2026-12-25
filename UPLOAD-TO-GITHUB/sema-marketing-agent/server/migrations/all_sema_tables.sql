-- Sema database, copied from the first project. Run once on a new project.
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_hash text not null,
  business text not null,
  audience text not null,
  goal text not null,
  duration_days int not null check (duration_days between 1 and 30),
  channels text[] not null default '{}',
  continent text, country text, region text, city text,
  created_at timestamptz not null default now(),
  product_name text default '',
  language text default 'English',
  tone text default '',
  budget numeric,
  currency text default 'KES',
  price numeric,
  cost numeric,
  facts text default '',
  photo_path text default '',
  strategy jsonb
);
create table public.items (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  day int not null,
  post_date date not null,
  channel text not null,
  idea text not null default '',
  post_copy text not null default '',
  ad_script text not null default '',
  creative_brief text not null default '',
  status text not null default 'draft' check (status in ('draft','ready','posted')),
  sent_at timestamptz,
  objective text default '',
  creative jsonb default '{}'::jsonb
);
create table public.usage_log (
  id bigint generated always as identity primary key,
  owner_hash text not null,
  kind text not null check (kind in ('generate','analyze','feedback')),
  created_at timestamptz not null default now()
);
create index campaigns_owner_idx on public.campaigns (owner_hash, created_at desc);
create index items_campaign_idx on public.items (campaign_id, day);
create index usage_log_idx on public.usage_log (kind, created_at);

create table public.bot_shops (
  chat_id bigint primary key,
  state text not null default 'new' check (state in ('new','asked','review','running')),
  brief text not null default '',
  business text not null default '',
  goal text not null default '',
  last_day_sent date,
  updated_at timestamptz not null default now()
);
create table public.bot_posts (
  id uuid primary key default gen_random_uuid(),
  chat_id bigint not null references public.bot_shops(chat_id) on delete cascade,
  day int not null check (day between 1 and 7),
  title text not null default '',
  body text not null default '',
  photo_idea text not null default '',
  ad_script text not null default '',
  status text not null default 'draft' check (status in ('draft','approved','posted')),
  posted_at timestamptz,
  unique (chat_id, day)
);
create table public.bot_feedback (
  id bigint generated always as identity primary key,
  chat_id bigint not null references public.bot_shops(chat_id) on delete cascade,
  note text not null,
  created_at timestamptz not null default now()
);
create index bot_feedback_chat on public.bot_feedback (chat_id, created_at);
create table public.bot_usage (
  id bigint generated always as identity primary key,
  chat_id bigint not null,
  created_at timestamptz not null default now()
);
create index bot_usage_time on public.bot_usage (created_at);

-- No policies on purpose: only the server function (service role) can read.
alter table public.campaigns enable row level security;
alter table public.items enable row level security;
alter table public.usage_log enable row level security;
alter table public.bot_shops enable row level security;
alter table public.bot_posts enable row level security;
alter table public.bot_feedback enable row level security;
alter table public.bot_usage enable row level security;
revoke all on public.campaigns, public.items, public.usage_log, public.bot_shops, public.bot_posts, public.bot_feedback, public.bot_usage from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos','product-photos', false, 4194304, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
