# Minimal Content Reader

V. 0.0.10 is a mobile-first collection of short original essays on design, technology, and everyday life. Open `index.html` in any modern browser. All articles and artwork are included and work offline.

The hosted edition reads publisher RSS feeds and stores editions in the BUCKET binding. Run `node build-site.mjs` to bundle the HTML and Worker. GET /api/brief returns the latest edition. The private site's scheduled task posts to /api/brief/refresh at 07:00 Asia/Kolkata and checks the stored edition. If sources fail, the previous edition is retained. Publication dates are compared in India Standard Time.
The Anime desk supports direct topic links, dated publisher stories, bookmarks and search. The monochrome edition defaults to dark for new readers. The slash key focuses search. Motion respects the device preference.
Use the header controls for Light, Dark, or Sepia. Open Aa on an essay to change font, size, line spacing and column width. Preferences are stored locally and included in backups.
Today’s Brief groups topic tags by story URL and supports source filters. Mark all as read applies to visible news cards, including expanded earlier headlines. Unread and backup include news read status.
Essays support Listen, Pause and Resume when browser speech synthesis is available. Share sends an essay permalink or original publisher URL, with copy-link fallback. Press j/k to navigate visible stories, b to bookmark, t to cycle themes and / to search.
