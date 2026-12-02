# Supabase blog setup

The portfolio remains a static GitHub Pages site. Supabase provides the blog database, email/password admin sign-in, and a separate `blog-images` Storage bucket. The browser uses the Supabase publishable key and Supabase enforces the read/write rules with Row Level Security (RLS). Do not add a Supabase secret key to this site.

## One-time setup

1. Create a Supabase project.
2. In the Supabase Dashboard, open **SQL Editor**, paste in [`supabase/setup.sql`](supabase/setup.sql), and run it. This creates the posts table, admin allow-list, RLS policies, image bucket, and the three starter posts.
3. Open **Authentication → Users** and create your admin user with your email and a strong password. Do not enable public sign-ups for this blog.
4. Add the new user's UUID to the admin allow-list in SQL Editor. Replace the email below with the admin email you just created:

   ```sql
   insert into public.blog_admins (user_id)
   select id from auth.users where email = 'you@example.com'
   on conflict (user_id) do nothing;
   ```

5. In **Project Settings → API Keys**, copy the project URL and its **publishable** key. Put them in [`blog/supabase-config.js`](blog/supabase-config.js), replacing `YOUR_PROJECT_REF` and `YOUR_SUPABASE_PUBLISHABLE_KEY`.
6. Publish the site to GitHub Pages. Open `/blog/blogmain.html` to view posts and `/blog/admin.html` to sign in and manage them.

## What is protected

- Visitors can read published posts only. Drafts are visible only to an account in `blog_admins`.
- Only an admin can create, edit, publish, or delete posts and upload or delete blog images.
- The `blog-images` bucket serves cover images publicly so published posts can display them; its write policies still require the admin account.
- The publishable key is meant for browser use. Never put a Supabase secret key, database password, or service-role key in this repository.

The older three article pages and their existing images stay in the portfolio. The setup SQL seeds the blog index with those articles and links back to each original page.

## Supabase references

- [JavaScript client installation](https://supabase.com/docs/reference/javascript/installing)
- [Securing the Data API](https://supabase.com/docs/guides/database/secure-data)
- [Storage access policies](https://supabase.com/docs/guides/storage/security/access-control)
