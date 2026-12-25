alter table public.bot_shops
  add column if not exists image_url text,
  add column if not exists link_code text unique,
  add column if not exists channel_id bigint;
insert into storage.buckets (id, name, public) values ('post-images', 'post-images', true) on conflict (id) do nothing;
