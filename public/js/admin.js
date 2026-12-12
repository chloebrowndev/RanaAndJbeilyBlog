// Admin panel: login, register, articles CRUD, likes/comments, messages.
let token = localStorage.getItem('token');
let articles = [];

// API call with the admin token. Pass a plain object for JSON or a FormData for uploads.
async function api(url, method = 'GET', body) {
  const headers = { Authorization: 'Bearer ' + token };
  if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
  const res = await fetch(url, { method, headers, body });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) logout();
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

function showView() {
  $('#auth-view').classList.toggle('hidden', !!token);
  $('#dash').classList.toggle('hidden', !token);
  if (token) { loadArticles(); loadMessages(); resetForm(); }
}
function logout() { token = null; localStorage.removeItem('token'); showView(); }
$('#logout').onclick = logout;

// Tabs (login/register and articles/messages)
document.querySelectorAll('[data-auth]').forEach((b) => b.onclick = () => {
  document.querySelectorAll('[data-auth]').forEach((x) => x.classList.toggle('on', x === b));
  $('#login-form').classList.toggle('hidden', b.dataset.auth !== 'login');
  $('#register-form').classList.toggle('hidden', b.dataset.auth !== 'register');
});
document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => {
  document.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b));
  $('#tab-articles').classList.toggle('hidden', b.dataset.tab !== 'articles');
  $('#tab-messages').classList.toggle('hidden', b.dataset.tab !== 'messages');
});

// Login / register
$('#login-form').onsubmit = async (e) => {
  e.preventDefault();
  try {
    const r = await request('/api/admin/login', 'POST', { username: e.target.username.value, password: e.target.password.value });
    token = r.token; localStorage.setItem('token', token); e.target.reset(); say($('#auth-msg'), '', true); showView();
  } catch (err) { say($('#auth-msg'), err.message, false); }
};
$('#register-form').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  try {
    await request('/api/admin/register', 'POST', { username: f.username.value, email: f.email.value, password: f.password.value });
    say($('#auth-msg'), 'Account created. You can log in now.', true); f.reset();
    document.querySelector('[data-auth="login"]').click();
  } catch (err) { say($('#auth-msg'), err.message, false); }
};

// ----- Articles -----
async function loadArticles() {
  articles = await api('/api/articles');
  $('#article-rows').innerHTML = articles.map((a) => `<tr>
    <td>${esc(a.title)}</td><td>${esc(a.category)}</td><td>${fmtDate(a.published_date)}</td><td>${a.likes}</td><td>${a.comments}</td>
    <td><button class="btn sm light" data-edit="${a.id}">Edit</button><button class="btn sm light" data-detail="${a.id}">Likes &amp; comments</button><button class="btn sm danger" data-del="${a.id}">Delete</button></td></tr>`).join('')
    || '<tr><td colspan="6">No articles yet.</td></tr>';
}
$('#article-rows').onclick = async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.edit) editArticle(Number(b.dataset.edit));
  if (b.dataset.detail) showDetail(Number(b.dataset.detail));
  if (b.dataset.del && confirm('Delete this article with its likes and comments?')) {
    try { await api('/api/articles/' + b.dataset.del, 'DELETE'); $('#detail').classList.add('hidden'); loadArticles(); }
    catch (err) { say($('#article-msg'), err.message, false); }
  }
};

const form = $('#article-form');
function resetForm() {
  form.reset(); form.id.value = '';
  form.published_date.value = new Date().toISOString().slice(0, 10);
  $('#form-title').textContent = 'Add article';
  $('#cancel-edit').classList.add('hidden');
}
function editArticle(id) {
  const a = articles.find((x) => x.id === id);
  form.id.value = a.id; form.title.value = a.title; form.category.value = a.category;
  form.published_date.value = a.published_date; form.content.value = a.content; form.image.value = '';
  $('#form-title').textContent = 'Edit article (leave image empty to keep the current one)';
  $('#cancel-edit').classList.remove('hidden');
  form.scrollIntoView({ behavior: 'smooth' });
}
$('#cancel-edit').onclick = resetForm;
form.onsubmit = async (e) => {
  e.preventDefault();
  const data = new FormData(form), id = data.get('id');
  data.delete('id');
  if (!data.get('image')?.size) data.delete('image');
  try {
    await api(id ? '/api/articles/' + id : '/api/articles', id ? 'PUT' : 'POST', data);
    say($('#article-msg'), id ? 'Article updated.' : 'Article added.', true);
    resetForm(); loadArticles();
  } catch (err) { say($('#article-msg'), err.message, false); }
};

// Likes and comments of one article
async function showDetail(id) {
  const [likes, comments] = await Promise.all([api(`/api/articles/${id}/likes`), request(`/api/articles/${id}/comments`)]);
  const a = articles.find((x) => x.id === id);
  $('#detail').classList.remove('hidden');
  $('#detail').innerHTML = `<h2 style="font-weight:400">${esc(a.title)}</h2>
    <h3 style="margin:16px 0 8px;font-weight:400">Likes (${likes.length})</h3>
    ${likes.map((l) => `<div class="comment">${esc(l.name)} <small>${fmtDate(l.created_at)}</small> <button class="btn sm danger" data-like="${l.id}">Delete</button></div>`).join('') || '<p class="empty">No likes.</p>'}
    <h3 style="margin:16px 0 8px;font-weight:400">Comments (${comments.length})</h3>
    ${comments.map((c) => `<div class="comment"><strong>${esc(c.name)}</strong><small>${fmtDate(c.created_at)}</small> <button class="btn sm danger" data-comment="${c.id}">Delete</button><p>${esc(c.comment)}</p></div>`).join('') || '<p class="empty">No comments.</p>'}`;
  $('#detail').dataset.id = id;
  $('#detail').scrollIntoView({ behavior: 'smooth' });
}
$('#detail').onclick = async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const id = Number($('#detail').dataset.id);
  try {
    if (b.dataset.like) await api('/api/likes/' + b.dataset.like, 'DELETE');
    if (b.dataset.comment) await api('/api/comments/' + b.dataset.comment, 'DELETE');
    await loadArticles(); showDetail(id);
  } catch (err) { say($('#article-msg'), err.message, false); }
};

// ----- Messages -----
async function loadMessages() {
  const list = await api('/api/messages');
  $('#message-rows').innerHTML = list.map((m) => `<tr><td>${fmtDate(m.created_at)}</td><td>${esc(m.name)}</td><td><a href="mailto:${esc(m.email)}">${esc(m.email)}</a></td><td>${esc(m.message)}</td></tr>`).join('')
    || '<tr><td colspan="4">No messages yet.</td></tr>';
}

showView();
