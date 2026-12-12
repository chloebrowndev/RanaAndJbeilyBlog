# AshGray Blog

A small blog with a public site and an admin panel.
Frontend: HTML, CSS, vanilla JS. Backend: Node.js + Express. Database: SQLite (file `blog.db`, created automatically).
Passwords are hashed with bcrypt (the `bcryptjs` package, same algorithm, no compiling needed). Admin sessions use JWT.

## Setup
1. Install Node.js 18 or newer from https://nodejs.org
2. Open a terminal in this folder and run:
   ```
   npm install
   node server.js
   ```
3. You will see `AshGray blog running at http://localhost:3000`. Keep the terminal open.

On the first run the database, tables and 3 sample articles are created for you.

## Open the pages
| Page | Address |
|---|---|
| Homepage | http://localhost:3000/index.html |
| About | http://localhost:3000/about.html |
| Contact | http://localhost:3000/contact.html |
| Single article | click any card, or `http://localhost:3000/singlepost.html?id=1` |
| Admin | http://localhost:3000/admin.html (or the "Admin" link in the footer) |

## First admin account
1. Open admin.html and click **Register**. Create your account (password: 8+ characters).
2. Click **Login**. You can now add, edit and delete articles, upload images, delete likes and comments, and read contact messages.

Security note: only the *first* admin can register freely. After that, registering another admin requires being logged in, so strangers cannot make themselves admins.

## Folder map
```
server.js          API + static files
database.sql       table schema (run automatically)
public/            index, about, contact, singlepost, admin (.html)
public/css/        style.css
public/js/         main.js (shared + home + contact), singlepost.js, admin.js
public/images/     hero.jpg, profile.jpg
public/uploads/    article images (sample ones + admin uploads)
```

## Good to know
- Change the port: `PORT=4000 node server.js`.
- Set `JWT_SECRET` as an environment variable for production. Otherwise a random secret is saved in `.jwt-secret`.
- To reset everything, stop the server and delete `blog.db`.
- Before putting the site online, use HTTPS and add rate limiting to the login route.
- Social icon links point to instagram.com, facebook.com and medium.com. Edit them in `public/index.html`.
