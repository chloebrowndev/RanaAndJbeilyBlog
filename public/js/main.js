// Shared helpers + homepage and contact page logic (loaded on every page).
const $ = (s, root = document) => root.querySelector(s);

// Escape text before putting it into innerHTML (stops script injection)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (d) => new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

// Small helper for JSON requests. Throws an Error with the server's message.
async function request(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}
function say(el, text, ok) { el.textContent = text; el.className = 'msg ' + (ok ? 'ok' : 'err'); }

// Mobile menu
$('#burger')?.addEventListener('click', () => $('#menu').classList.toggle('open'));

// ----- Homepage: article cards -----
const ARROW = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 17L17 7M8 7h9v9"/></svg>';
function card(a, i) {
  const img = encodeURI(a.image || '/images/hero.jpg');
  return `<a class="card" href="singlepost.html?id=${a.id}" style="background-image:url('${img}')">
    <span class="tag">${esc(a.category)}</span><span class="date">${fmtDate(a.published_date)}</span>
    <span class="num">${String(i + 1).padStart(3, '0')}</span>
    <h3>${esc(a.title)}</h3>
    <span class="cut"><span class="arrow">${ARROW}</span></span></a>`;
}
async function loadArticles() {
  if (!$('#card-left')) return;
  try {
    const list = await request('/api/articles');
    if (!list.length) { $('#card-more').innerHTML = '<p class="empty">No articles yet. Add one in the admin panel.</p>'; return; }
    $('#card-left').innerHTML = list.slice(0, 2).map((a, i) => card(a, i)).join('');
    $('#card-right').innerHTML = list[2] ? card(list[2], 2) : '';
    $('#card-more').innerHTML = list.slice(3).map((a, i) => card(a, i + 3)).join('');
    if (list.length <= 3) $('#articles').classList.add('hidden');
  } catch (e) { $('#card-more').innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
}
loadArticles();

// ----- Contact form -----
$('#contact-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, msg = $('#contact-msg');
  try {
    await request('/api/contact', 'POST', { name: f.name.value, email: f.email.value, message: f.message.value });
    say(msg, 'Thank you! Your message was sent.', true);
    f.reset();
  } catch (err) { say(msg, err.message, false); }
});
