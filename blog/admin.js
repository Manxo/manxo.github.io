const loginPanel = document.querySelector('#login-panel');
const dashboard = document.querySelector('#dashboard');
const loginMessage = document.querySelector('#login-message');
const saveMessage = document.querySelector('#save-message');
const postForm = document.querySelector('#post-form');
const imageFile = document.querySelector('#image-file');
const imageField = document.querySelector('#image');
const imagePreview = document.querySelector('#image-preview');
const adminPostList = document.querySelector('#admin-post-list');
let posts = [];

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function getClient() {
  if (!window.blogSupabaseReady) throw new Error('Add your Supabase URL and publishable key in blog/supabase-config.js first.');
  return window.blogSupabase;
}

function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

async function assertAdmin() {
  const client = getClient();
  const { data: sessionData, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  if (!sessionData.session) return false;
  const { data: allowed, error } = await client.rpc('is_blog_admin');
  if (error) throw error;
  return Boolean(allowed);
}

async function showDashboard() {
  loginPanel.hidden = true;
  dashboard.hidden = false;
  await loadPosts();
}

async function loadPosts() {
  try {
    if (!await assertAdmin()) throw new Error('This account is not allowed to manage blog posts. Add it to blog_admins using the setup guide.');
    const { data, error } = await getClient().from('posts').select('*').order('published_at', { ascending: false });
    if (error) throw error;
    posts = data || [];
    document.querySelector('#post-count').textContent = posts.length;
    if (!posts.length) {
      adminPostList.innerHTML = '<p class="muted">Your notebook is empty. Write your first note here.</p>';
      return;
    }
    adminPostList.innerHTML = posts.map(post => `<article class="admin-post"><h3 class="admin-post-title">${escapeHTML(post.title)}</h3><div class="admin-post-meta"><time>${escapeHTML(post.published_at)}</time><span class="status-pill${post.published ? '' : ' draft'}">${post.published ? 'Published' : 'Draft'}</span></div><div class="admin-post-actions"><button type="button" data-edit="${escapeHTML(post.id)}">Edit</button><button type="button" class="delete-action" data-delete="${escapeHTML(post.id)}">Delete</button></div></article>`).join('');
  } catch (error) {
    adminPostList.innerHTML = `<p class="form-message">${escapeHTML(error.message)}</p>`;
  }
}

function resetEditor() {
  postForm.reset();
  document.querySelector('#post-id').value = '';
  document.querySelector('#date').value = localToday();
  document.querySelector('#editor-title').textContent = 'Write a new note';
  document.querySelector('#save-button').innerHTML = 'Save note <span>→</span>';
  imageField.value = '';
  imageFile.value = '';
  imagePreview.hidden = true;
  imagePreview.innerHTML = '';
  saveMessage.textContent = '';
  saveMessage.classList.remove('success');
}

function showImage(src) {
  imagePreview.hidden = !src;
  imagePreview.innerHTML = src ? `<img src="${escapeHTML(src)}" alt="Cover image preview"><button type="button" id="remove-image">Remove cover image</button>` : '';
}

function editPost(post) {
  document.querySelector('#post-id').value = post.id;
  document.querySelector('#title').value = post.title;
  document.querySelector('#category').value = post.category || '';
  document.querySelector('#date').value = post.published_at;
  document.querySelector('#excerpt').value = post.excerpt;
  document.querySelector('#content').value = post.content;
  document.querySelector('#published').checked = Boolean(post.published);
  imageField.value = post.image || '';
  imageFile.value = '';
  showImage(post.image);
  document.querySelector('#editor-title').textContent = 'Edit this note';
  document.querySelector('#save-button').innerHTML = 'Update note <span>→</span>';
  saveMessage.textContent = '';
  document.querySelector('#post-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function slugify(value) {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'post';
}

async function removeStorageImage(url) {
  if (!url || !url.includes(`/storage/v1/object/public/${window.BLOG_IMAGE_BUCKET}/`)) return;
  const marker = `/storage/v1/object/public/${window.BLOG_IMAGE_BUCKET}/`;
  const path = decodeURIComponent(new URL(url).pathname.split(marker)[1] || '');
  if (!path) return;
  const { error } = await getClient().storage.from(window.BLOG_IMAGE_BUCKET).remove([path]);
  if (error) throw error;
}

async function uploadImage(file) {
  if (!file) return imageField.value;
  if (file.size > 5 * 1024 * 1024) throw new Error('That image is larger than 5 MB.');
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) throw new Error('Use a JPG, PNG, WebP or GIF image.');
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[file.type];
  const path = `${crypto.randomUUID()}.${extension}`;
  const { error } = await getClient().storage.from(window.BLOG_IMAGE_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  const { data } = getClient().storage.from(window.BLOG_IMAGE_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

document.querySelector('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  loginMessage.textContent = '';
  const button = event.currentTarget.querySelector('button');
  button.disabled = true;
  try {
    const { error } = await getClient().auth.signInWithPassword({
      email: document.querySelector('#email').value.trim(),
      password: document.querySelector('#password').value
    });
    if (error) throw error;
    if (!await assertAdmin()) {
      await getClient().auth.signOut();
      throw new Error('This account is not allowed to manage blog posts. Add it to blog_admins using the setup guide.');
    }
    await showDashboard();
  } catch (error) {
    loginMessage.textContent = error.message;
  } finally { button.disabled = false; }
});

document.querySelector('#logout').addEventListener('click', async () => {
  if (window.blogSupabaseReady) await window.blogSupabase.auth.signOut();
  dashboard.hidden = true;
  loginPanel.hidden = false;
  document.querySelector('#password').value = '';
  resetEditor();
});

document.querySelector('#reset-form').addEventListener('click', resetEditor);

imageFile.addEventListener('change', async () => {
  const file = imageFile.files[0];
  if (!file) return;
  saveMessage.textContent = '';
  saveMessage.classList.remove('success');
  if (file.size > 5 * 1024 * 1024) {
    saveMessage.textContent = 'That image is larger than 5 MB.';
    imageFile.value = '';
    return;
  }
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
    saveMessage.textContent = 'Use a JPG, PNG, WebP or GIF image.';
    imageFile.value = '';
    return;
  }
  showImage(URL.createObjectURL(file));
  saveMessage.textContent = 'Cover image is ready. Save the note to upload it.';
  saveMessage.classList.add('success');
});

imagePreview.addEventListener('click', event => {
  if (!event.target.matches('#remove-image')) return;
  imageField.value = '';
  imageFile.value = '';
  imagePreview.hidden = true;
  imagePreview.innerHTML = '';
});

postForm.addEventListener('submit', async event => {
  event.preventDefault();
  saveMessage.textContent = '';
  saveMessage.classList.remove('success');
  const button = document.querySelector('#save-button');
  button.disabled = true;
  const id = document.querySelector('#post-id').value;
  const previous = posts.find(post => post.id === id);
  try {
    const image = await uploadImage(imageFile.files[0]);
    const payload = {
      title: document.querySelector('#title').value.trim(),
      slug: `${slugify(document.querySelector('#title').value)}-${id ? id.slice(0, 6) : crypto.randomUUID().slice(0, 6)}`,
      category: document.querySelector('#category').value.trim() || 'General',
      published_at: document.querySelector('#date').value,
      excerpt: document.querySelector('#excerpt').value.trim(),
      content: document.querySelector('#content').value.trim(),
      image,
      published: document.querySelector('#published').checked,
      updated_at: new Date().toISOString()
    };
    const query = id
      ? getClient().from('posts').update(payload).eq('id', id).select().single()
      : getClient().from('posts').insert(payload).select().single();
    const { error } = await query;
    if (error) throw error;
    if (previous && previous.image && previous.image !== image) await removeStorageImage(previous.image).catch(() => {});
    const published = payload.published;
    resetEditor();
    saveMessage.textContent = published ? 'Your note is saved and published.' : 'Your draft is saved.';
    saveMessage.classList.add('success');
    await loadPosts();
  } catch (error) { saveMessage.textContent = error.message; }
  finally { button.disabled = false; }
});

adminPostList.addEventListener('click', async event => {
  const editButton = event.target.closest('[data-edit]');
  if (editButton) {
    const post = posts.find(item => item.id === editButton.dataset.edit);
    if (post) editPost(post);
    return;
  }
  const deleteButton = event.target.closest('[data-delete]');
  if (!deleteButton) return;
  const post = posts.find(item => item.id === deleteButton.dataset.delete);
  if (!post || !window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
  deleteButton.disabled = true;
  try {
    const { error } = await getClient().from('posts').delete().eq('id', post.id);
    if (error) throw error;
    await removeStorageImage(post.image).catch(() => {});
    if (document.querySelector('#post-id').value === post.id) resetEditor();
    await loadPosts();
  } catch (error) {
    window.alert(error.message);
    deleteButton.disabled = false;
  }
});

document.querySelector('#date').value = localToday();
if (window.blogSupabaseReady) {
  window.blogSupabase.auth.getSession().then(({ data, error }) => {
    if (error) {
      loginMessage.textContent = error.message;
      return;
    }
    if (data.session) showDashboard();
  });
}
