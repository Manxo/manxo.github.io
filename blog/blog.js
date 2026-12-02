const grid = document.querySelector('#post-grid');
const searchInput = document.querySelector('#search');
const categoryList = document.querySelector('#category-list');
const emptyState = document.querySelector('#empty-state');
const feedError = document.querySelector('#feed-error');
let posts = [];
let selectedCategory = 'All notes';

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

function renderCategories() {
  const categories = ['All notes', ...new Set(posts.map(post => post.category || 'General'))];
  categoryList.innerHTML = categories.map(category => `<button class="category-chip${category === selectedCategory ? ' selected' : ''}" type="button" data-category="${escapeHTML(category)}">${escapeHTML(category)}</button>`).join('');
}

function renderPosts() {
  const query = searchInput.value.trim().toLowerCase();
  const visible = posts.filter(post => {
    const matchesCategory = selectedCategory === 'All notes' || (post.category || 'General') === selectedCategory;
    const haystack = `${post.title} ${post.excerpt} ${post.category}`.toLowerCase();
    return matchesCategory && haystack.includes(query);
  });
  grid.innerHTML = visible.map(post => {
    const image = post.image ? `<div class="post-cover"><img src="${escapeHTML(post.image)}" alt="${escapeHTML(post.title)}" loading="lazy"></div>` : '<div class="post-cover"><div class="post-cover-empty">Field note&nbsp; ✳</div></div>';
    return `<article class="post-card">${image}<div class="post-card-body"><div class="post-meta"><span class="post-category">${escapeHTML(post.category || 'General')}</span><time datetime="${escapeHTML(post.published_at)}">${escapeHTML(formatDate(post.published_at))}</time></div><h3>${escapeHTML(post.title)}</h3><p>${escapeHTML(post.excerpt)}</p><a class="read-link" href="post.html?id=${encodeURIComponent(post.id)}">Read the note&nbsp; →</a></div></article>`;
  }).join('');
  emptyState.hidden = visible.length > 0;
  grid.hidden = visible.length === 0;
}

categoryList.addEventListener('click', event => {
  const button = event.target.closest('[data-category]');
  if (!button) return;
  selectedCategory = button.dataset.category;
  renderCategories();
  renderPosts();
});
searchInput.addEventListener('input', renderPosts);
document.querySelector('#year').textContent = new Date().getFullYear();

async function loadPosts() {
  if (!window.blogSupabaseReady) {
    throw new Error('Add your Supabase project URL and publishable key in blog/supabase-config.js, then run supabase/setup.sql in your Supabase SQL Editor.');
  }
  const { data, error } = await window.blogSupabase
    .from('posts')
    .select('id, title, excerpt, content, category, published_at, image, legacy_url')
    .eq('published', true)
    .order('published_at', { ascending: false });
  if (error) throw error;
  posts = data || [];
  renderCategories();
  renderPosts();
}

loadPosts().catch(error => {
  grid.hidden = true;
  feedError.hidden = false;
  feedError.textContent = error.message.includes('Add your Supabase')
    ? error.message
    : 'The notebook could not load. Check the Supabase project, setup SQL, and public read policy.';
});
