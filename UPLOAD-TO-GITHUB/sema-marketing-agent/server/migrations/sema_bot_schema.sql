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
alter table public.bot_shops enable row level security;
alter table public.bot_posts enable row level security;
alter table public.bot_feedback enable row level security;
alter table public.bot_usage enable row level security;
revoke all on public.bot_shops, public.bot_posts, public.bot_feedback, public.bot_usage from anon, authenticated;
