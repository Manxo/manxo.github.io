function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

const article = document.querySelector('#post-content');
document.querySelector('#year').textContent = new Date().getFullYear();
const id = new URLSearchParams(location.search).get('id');

if (!id) {
  article.innerHTML = '<div class="empty-state">This note could not be found. <a class="read-link" href="blogmain.html">Browse all notes →</a></div>';
} else if (!window.blogSupabaseReady) {
  article.innerHTML = '<div class="empty-state">Add your Supabase project URL and publishable key in <code>blog/supabase-config.js</code>, then run <code>supabase/setup.sql</code>.</div>';
} else {
  window.blogSupabase.from('posts')
    .select('id, title, excerpt, content, category, published_at, image, legacy_url')
    .eq('id', id)
    .eq('published', true)
    .maybeSingle()
    .then(({ data: post, error }) => {
      if (error || !post) throw new Error('Note not found');
      document.title = `${post.title} | Yahaya Yusuf Danladi`;
      const paragraphs = String(post.content || '').split(/\n\s*\n/).map(text => text.trim()).filter(Boolean).map(text => `<p>${escapeHTML(text)}</p>`).join('');
      const cover = post.image ? `<img class="article-cover" src="${escapeHTML(post.image)}" alt="${escapeHTML(post.title)}">` : '';
      const legacy = post.legacy_url ? `<a class="article-legacy" href="${escapeHTML(post.legacy_url)}">Open the original article →</a>` : '';
      article.innerHTML = `<header class="article-header"><p class="eyebrow">${escapeHTML(post.category || 'FIELD NOTES')} &nbsp;·&nbsp; ${escapeHTML(formatDate(post.published_at))}</p><h1>${escapeHTML(post.title)}</h1><p class="article-excerpt">${escapeHTML(post.excerpt)}</p></header>${cover}<div class="article-body">${paragraphs}${legacy}</div>`;
    }).catch(() => {
      article.innerHTML = '<div class="empty-state">This note is unavailable right now. <a class="read-link" href="blogmain.html">Return to all notes →</a></div>';
    });
}
