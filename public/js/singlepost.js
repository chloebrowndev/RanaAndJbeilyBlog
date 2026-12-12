// Single article page: article, likes and comments.
const id = new URLSearchParams(location.search).get('id');
const box = $('#post');

async function loadPost() {
  try {
    const a = await request('/api/articles/' + encodeURIComponent(id));
    document.title = a.title + ' | AshGray';
    // Paragraphs: split on blank lines, escape each one
    const paras = a.content.split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join('');
    box.innerHTML = `
      ${a.image ? `<img class="post-img" src="${encodeURI(a.image)}" alt="${esc(a.title)}">` : ''}
      <div class="meta"><span class="tag">${esc(a.category)}</span><span>${fmtDate(a.published_date)}</span></div>
      <h1>${esc(a.title)}</h1>
      <div class="post-body">${paras}</div>
      <div class="likebar">
        <input id="like-name" placeholder="Your name" maxlength="50" aria-label="Your name">
        <button class="btn" id="like-btn">Like</button>
        <strong id="like-count">${a.likes} ${a.likes === 1 ? 'like' : 'likes'}</strong>
        <span class="msg" id="like-msg" role="status"></span>
      </div>
      <h2 style="font-weight:400;margin:32px 0 8px">Comments</h2>
      <form id="comment-form" class="box">
        <label for="c-name">Name</label><input id="c-name" maxlength="50" required>
        <label for="c-text">Comment</label><textarea id="c-text" maxlength="1000" required></textarea>
        <button class="btn" type="submit">Post comment</button>
        <p class="msg" id="comment-msg" role="status"></p>
      </form>
      <div id="comments"></div>`;
    $('#like-btn').onclick = like;
    $('#comment-form').onsubmit = postComment;
    loadComments();
  } catch (e) { box.innerHTML = `<p class="empty">${esc(e.message)} <a href="index.html"><u>Back home</u></a></p>`; }
}

async function like() {
  const msg = $('#like-msg');
  try {
    const r = await request(`/api/articles/${id}/like`, 'POST', { name: $('#like-name').value });
    $('#like-count').textContent = r.likes + (r.likes === 1 ? ' like' : ' likes');
    say(msg, 'Thanks for the like!', true);
  } catch (e) { say(msg, e.message, false); }
}

async function loadComments() {
  const list = await request(`/api/articles/${id}/comments`);
  $('#comments').innerHTML = list.length
    ? list.map((c) => `<div class="comment"><strong>${esc(c.name)}</strong><small>${fmtDate(c.created_at)}</small><p>${esc(c.comment)}</p></div>`).join('')
    : '<p class="empty">No comments yet. Be the first.</p>';
}

async function postComment(e) {
  e.preventDefault();
  const msg = $('#comment-msg');
  try {
    await request(`/api/articles/${id}/comments`, 'POST', { name: $('#c-name').value, comment: $('#c-text').value });
    $('#c-text').value = '';
    say(msg, 'Comment posted.', true);
    loadComments();
  } catch (err) { say(msg, err.message, false); }
}
loadPost();
