-- One picture per post.
alter table public.bot_posts add column if not exists image_url text;
