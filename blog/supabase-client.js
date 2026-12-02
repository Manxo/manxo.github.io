(function () {
  const config = window.BLOG_SUPABASE_CONFIG || {};
  const configured = config.url && config.publishableKey
    && !config.url.includes('YOUR_PROJECT_REF')
    && !config.publishableKey.includes('YOUR_SUPABASE_PUBLISHABLE_KEY');

  window.blogSupabaseReady = Boolean(configured && window.supabase?.createClient);
  window.blogSupabase = window.blogSupabaseReady
    ? window.supabase.createClient(config.url, config.publishableKey)
    : null;
  window.BLOG_IMAGE_BUCKET = 'blog-images';
}());
