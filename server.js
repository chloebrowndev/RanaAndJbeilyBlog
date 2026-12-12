// AshGray blog server: Express REST API + SQLite + static files.
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');

const PORT = process.env.PORT || 3000;
const UPLOADS = path.join(__dirname, 'public', 'uploads');
fs.mkdirSync(UPLOADS, { recursive: true });

// ---------- Database (created automatically on first run) ----------
const db = new Database(path.join(__dirname, 'blog.db'));
db.pragma('foreign_keys = ON');
db.exec(fs.readFileSync(path.join(__dirname, 'database.sql'), 'utf8'));

// Add 3 sample articles if the table is empty
if (db.prepare('SELECT COUNT(*) AS n FROM articles').get().n === 0) {
  const add = db.prepare('INSERT INTO articles (title, category, content, image, published_date) VALUES (?,?,?,?,?)');
  add.run('Whispers of Wisdom', 'Financing',
    'Money is a quiet teacher. Small habits, repeated every day, matter more than big moves once a year.\n\nI am still learning how to save, how to spend with care, and how to say no. This post shares the three simple lessons that helped me most.',
    '/uploads/sample-1.svg', '2024-10-16');
  add.run('Ink-Stained Insights', 'Lifestyle',
    'Writing by hand slows me down, and that is exactly why I love it. Ink on my fingers reminds me that ideas need time.\n\nHere is how a simple notebook became part of my morning, and why you might enjoy it too.',
    '/uploads/sample-2.svg', '2024-10-23');
  add.run('Musings in Grayscale', 'Community',
    'Not everything is black or white. Most of life lives in the gray, in the questions we are still asking.\n\nThis is a short note about listening to other people and learning from the places where we disagree.',
    '/uploads/sample-3.svg', '2024-12-04');
}

// ---------- JWT secret (kept in a local file so logins survive restarts) ----------
let SECRET = process.env.JWT_SECRET;
if (!SECRET) {
  const f = path.join(__dirname, '.jwt-secret');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'));
  SECRET = fs.readFileSync(f, 'utf8');
}

// ---------- Helpers: validation and sanitizing ----------
// Remove HTML tags, trim, and cut to a max length. (The frontend also escapes on output.)
const clean = (v, max) => String(v ?? '').replace(/<[^>]*>/g, '').trim().slice(0, max);
const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(new Date(d));
const fail = (res, msg, code = 400) => res.status(code).json({ error: msg });

// Admin-only middleware: needs "Authorization: Bearer <token>"
function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try { req.admin = jwt.verify(token, SECRET); next(); }
  catch { fail(res, 'Please log in as admin.', 401); }
}

// ---------- Image upload (jpg, png, webp, gif up to 3 MB) ----------
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS,
    filename: (req, file, cb) => cb(null, 'upload-' + crypto.randomBytes(8).toString('hex') + EXT[file.mimetype]),
  }),
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (req, file, cb) => (EXT[file.mimetype] ? cb(null, true) : cb(new Error('Only JPG, PNG, WEBP or GIF images are allowed.'))),
});
const uploadImage = (req, res, next) => upload.single('image')(req, res, (err) => (err ? fail(res, err.message) : next()));
const removeImage = (img) => { // only delete files uploaded through the admin panel
  if (img && img.startsWith('/uploads/upload-')) fs.unlink(path.join(UPLOADS, path.basename(img)), () => {});
};

// Read and check article fields from a request
function readArticle(req) {
  const a = {
    title: clean(req.body.title, 150),
    category: clean(req.body.category, 40),
    content: clean(req.body.content, 20000),
    published_date: clean(req.body.published_date, 10) || new Date().toISOString().slice(0, 10),
  };
  if (!a.title || !a.category || !a.content) return { error: 'Title, category and content are required.' };
  if (!isDate(a.published_date)) return { error: 'Published date must look like 2024-12-31.' };
  return { a };
}

const app = express();
app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Public routes ----------
const ARTICLE_SQL = `SELECT a.*,
  (SELECT COUNT(*) FROM likes WHERE article_id = a.id) AS likes,
  (SELECT COUNT(*) FROM comments WHERE article_id = a.id) AS comments
  FROM articles a`;

app.get('/api/articles', (req, res) =>
  res.json(db.prepare(ARTICLE_SQL + ' ORDER BY published_date DESC, id DESC').all()));

app.get('/api/articles/:id', (req, res) => {
  const row = db.prepare(ARTICLE_SQL + ' WHERE a.id = ?').get(req.params.id);
  row ? res.json(row) : fail(res, 'Article not found.', 404);
});

app.post('/api/articles/:id/like', (req, res) => {
  const id = Number(req.params.id);
  const name = clean(req.body.name, 50);
  if (!name) return fail(res, 'Please type your name.');
  if (!db.prepare('SELECT 1 FROM articles WHERE id = ?').get(id)) return fail(res, 'Article not found.', 404);
  try { db.prepare('INSERT INTO likes (article_id, name) VALUES (?,?)').run(id, name); }
  catch (e) {
    if (String(e.code).startsWith('SQLITE_CONSTRAINT')) return fail(res, 'This name already liked this post.', 409);
    throw e;
  }
  res.status(201).json({ likes: db.prepare('SELECT COUNT(*) AS n FROM likes WHERE article_id = ?').get(id).n });
});

app.get('/api/articles/:id/comments', (req, res) =>
  res.json(db.prepare('SELECT * FROM comments WHERE article_id = ? ORDER BY id DESC').all(req.params.id)));

app.post('/api/articles/:id/comments', (req, res) => {
  const id = Number(req.params.id);
  const name = clean(req.body.name, 50), comment = clean(req.body.comment, 1000);
  if (!name || !comment) return fail(res, 'Name and comment are required.');
  if (!db.prepare('SELECT 1 FROM articles WHERE id = ?').get(id)) return fail(res, 'Article not found.', 404);
  const r = db.prepare('INSERT INTO comments (article_id, name, comment) VALUES (?,?,?)').run(id, name, comment);
  res.status(201).json(db.prepare('SELECT * FROM comments WHERE id = ?').get(r.lastInsertRowid));
});

app.post('/api/contact', (req, res) => {
  const name = clean(req.body.name, 80), email = clean(req.body.email, 120), message = clean(req.body.message, 3000);
  if (!name || !message) return fail(res, 'Name and message are required.');
  if (!isEmail(email)) return fail(res, 'Please enter a valid email.');
  db.prepare('INSERT INTO messages (name, email, message) VALUES (?,?,?)').run(name, email, message);
  res.status(201).json({ ok: true });
});

// ---------- Admin routes ----------
// Registration: the first admin can sign up freely. After that, only a logged-in admin can add another one
// (otherwise anyone on the internet could make themselves an admin).
app.post('/api/admin/register', (req, res, next) => {
  const count = db.prepare('SELECT COUNT(*) AS n FROM admins').get().n;
  if (count === 0) return next();
  auth(req, res, next);
}, (req, res) => {
  const username = clean(req.body.username, 40), email = clean(req.body.email, 120).toLowerCase();
  const password = String(req.body.password || '');
  if (username.length < 3) return fail(res, 'Username needs at least 3 characters.');
  if (!isEmail(email)) return fail(res, 'Please enter a valid email.');
  if (password.length < 8 || password.length > 100) return fail(res, 'Password needs 8 to 100 characters.');
  if (db.prepare('SELECT 1 FROM admins WHERE username = ? OR email = ?').get(username, email))
    return fail(res, 'Username or email is already used.', 409);
  db.prepare('INSERT INTO admins (username, email, password_hash) VALUES (?,?,?)')
    .run(username, email, bcrypt.hashSync(password, 10));
  res.status(201).json({ ok: true });
});

app.post('/api/admin/login', (req, res) => {
  const id = clean(req.body.username, 120).toLowerCase(); // username or email
  const admin = db.prepare('SELECT * FROM admins WHERE lower(username) = ? OR email = ?').get(id, id);
  if (!admin || !bcrypt.compareSync(String(req.body.password || ''), admin.password_hash))
    return fail(res, 'Wrong username or password.', 401);
  const token = jwt.sign({ id: admin.id, username: admin.username }, SECRET, { expiresIn: '8h' });
  res.json({ token, username: admin.username });
});

app.post('/api/articles', auth, uploadImage, (req, res) => {
  const { a, error } = readArticle(req);
  if (error) { if (req.file) removeImage('/uploads/' + req.file.filename); return fail(res, error); }
  const image = req.file ? '/uploads/' + req.file.filename : null;
  const r = db.prepare('INSERT INTO articles (title, category, content, image, published_date) VALUES (?,?,?,?,?)')
    .run(a.title, a.category, a.content, image, a.published_date);
  res.status(201).json({ id: r.lastInsertRowid });
});

app.put('/api/articles/:id', auth, uploadImage, (req, res) => {
  const old = db.prepare('SELECT * FROM articles WHERE id = ?').get(req.params.id);
  if (!old) return fail(res, 'Article not found.', 404);
  const { a, error } = readArticle(req);
  if (error) { if (req.file) removeImage('/uploads/' + req.file.filename); return fail(res, error); }
  const image = req.file ? '/uploads/' + req.file.filename : old.image; // keep old image if none sent
  db.prepare('UPDATE articles SET title=?, category=?, content=?, image=?, published_date=? WHERE id=?')
    .run(a.title, a.category, a.content, image, a.published_date, old.id);
  if (req.file) removeImage(old.image);
  res.json({ ok: true });
});

app.delete('/api/articles/:id', auth, (req, res) => {
  const old = db.prepare('SELECT image FROM articles WHERE id = ?').get(req.params.id);
  if (!old) return fail(res, 'Article not found.', 404);
  db.prepare('DELETE FROM articles WHERE id = ?').run(req.params.id); // likes/comments are removed too
  removeImage(old.image);
  res.json({ ok: true });
});

// List likes of one article (admin panel needs this to show and delete them)
app.get('/api/articles/:id/likes', auth, (req, res) =>
  res.json(db.prepare('SELECT * FROM likes WHERE article_id = ? ORDER BY id DESC').all(req.params.id)));

app.delete('/api/comments/:id', auth, (req, res) => {
  db.prepare('DELETE FROM comments WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});
app.delete('/api/likes/:id', auth, (req, res) => {
  db.prepare('DELETE FROM likes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});
app.get('/api/messages', auth, (req, res) =>
  res.json(db.prepare('SELECT * FROM messages ORDER BY id DESC').all()));

// Unknown API route and generic error handler
app.use('/api', (req, res) => fail(res, 'Not found.', 404));
app.use((err, req, res, next) => { console.error(err); fail(res, 'Server error.', 500); });

app.listen(PORT, () => console.log(`AshGray blog running at http://localhost:${PORT}`));
