# Minimal Content Reader

V. 0.0.6 is a mobile-first collection of short original essays on design, technology, and everyday life. Open `index.html` in any modern browser. All articles and artwork are included and work offline.

The hosted edition reads publisher RSS feeds and stores editions in the BUCKET binding. Run `node build-site.mjs` to bundle the HTML and Worker. GET /api/brief returns the latest edition. The private site's scheduled task posts to /api/brief/refresh at 07:00 Asia/Kolkata and checks the stored edition. If sources fail, the previous edition is retained. Publication dates are compared in India Standard Time.
