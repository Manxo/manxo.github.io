-- Blog records and a single-admin allow-list for the static portfolio site.
create table if not exists public.blog_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null check (char_length(title) between 1 and 160),
  excerpt text not null check (char_length(excerpt) between 1 and 400),
  content text not null check (char_length(content) between 1 and 40000),
  category text not null default 'General' check (char_length(category) <= 60),
  published_at date not null default current_date,
  image text not null default '',
  legacy_url text,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists posts_published_date_idx
  on public.posts (published, published_at desc);

alter table public.blog_admins enable row level security;
alter table public.posts enable row level security;
revoke all on table public.blog_admins from anon, authenticated;
revoke all on table public.posts from anon, authenticated;
grant select on table public.blog_admins to authenticated;
grant select on table public.posts to anon, authenticated;
grant insert, update, delete on table public.posts to authenticated;

drop policy if exists "Admins can see their own allow-list row" on public.blog_admins;
create policy "Admins can see their own allow-list row"
  on public.blog_admins for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.is_blog_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blog_admins
    where user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_blog_admin() from public;
grant execute on function public.is_blog_admin() to anon, authenticated;

drop policy if exists "Anyone can read published posts" on public.posts;
create policy "Anyone can read published posts"
  on public.posts for select to anon, authenticated
  using (published = true);

drop policy if exists "Blog admins can read all posts" on public.posts;
create policy "Blog admins can read all posts"
  on public.posts for select to authenticated
  using ((select public.is_blog_admin()));

drop policy if exists "Blog admins can create posts" on public.posts;
create policy "Blog admins can create posts"
  on public.posts for insert to authenticated
  with check ((select public.is_blog_admin()));

drop policy if exists "Blog admins can edit posts" on public.posts;
create policy "Blog admins can edit posts"
  on public.posts for update to authenticated
  using ((select public.is_blog_admin()))
  with check ((select public.is_blog_admin()));

drop policy if exists "Blog admins can delete posts" on public.posts;
create policy "Blog admins can delete posts"
  on public.posts for delete to authenticated
  using ((select public.is_blog_admin()));

-- Images are public to read, while all writes require the blog admin account.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'blog-images', 'blog-images', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Blog admins can upload blog images" on storage.objects;
create policy "Blog admins can upload blog images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'blog-images' and (select public.is_blog_admin()));

drop policy if exists "Blog admins can replace blog images" on storage.objects;
create policy "Blog admins can replace blog images"
  on storage.objects for update to authenticated
  using (bucket_id = 'blog-images' and (select public.is_blog_admin()))
  with check (bucket_id = 'blog-images' and (select public.is_blog_admin()));

drop policy if exists "Blog admins can delete blog images" on storage.objects;
create policy "Blog admins can delete blog images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'blog-images' and (select public.is_blog_admin()));

insert into public.posts (id, slug, title, excerpt, content, category, published_at, image, legacy_url, published)
values
  ('00000000-0000-4000-8000-000000000001', 'kobo-collect-external-apps', 'Launching other external Android applications from a question in KoboCollect', 'A practical look at launching tools such as GPS Camera from a KoboCollect form.', 'In the world of data collection, efficiency and accuracy are paramount. KoboCollect can launch external Android applications directly from a survey form. This makes it possible to add tools such as GPS Camera to a field workflow while keeping data collection organised.', 'KoboCollect', '2024-06-10', '/blogassets/img/1-1-xlsformexternal-main.png', '/blog/Articles/1-blog-kobocollect-launchexternalapp.html', true),
  ('00000000-0000-4000-8000-000000000002', 'power-bi-enter-data', 'Entering data directly into a table in Power BI Desktop', 'How to enter, name and edit a table directly in Power BI Desktop.', 'This article looks at entering data directly into a table in Power BI Desktop, then naming and editing the resulting table.', 'Power BI', '2024-11-24', '/blogassets/img/2-1-enterdata.png', '/blog/Articles/2-blog-powerbi-enterdataintotable.html', true),
  ('00000000-0000-4000-8000-000000000003', 'power-bi-helper', 'Using Power BI Helper', 'Use Power BI Helper to make metadata management easier in Power BI Desktop.', 'This article introduces Power BI Helper and shows how it can support metadata management in Power BI Desktop.', 'Power BI', '2024-11-25', '/blogassets/img/3-1-powerbihelper.png', '/blog/Articles/3-blog-powerbi-powerbihelperexternaltool.html', true)
on conflict (id) do nothing;
