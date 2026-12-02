# Minimal Content Reader

V. 0.0.20 is a mobile-first collection of short original essays on design, technology, and everyday life. The first visit to the hosted reader requires internet. After the service worker finishes setup, essays, artwork, styles and the last successfully downloaded news brief open offline in the same browser. Publisher links and new headlines require internet. Clearing site data removes the offline copy.

Open the HTTPS site in a supported browser and choose **Install app** or **Add to Home Screen** from the browser menu. On iOS use Safari’s Share menu. A local copy of `index.html` also opens the bundled essays and inline styles directly.

The hosted edition reads publisher RSS feeds and stores editions in the BUCKET binding. Run `node build-site.mjs` to bundle the HTML and Worker. GET /api/brief returns the latest edition. The private site's scheduled task posts to /api/brief/refresh at 07:00 Asia/Kolkata and checks the stored edition. If sources fail, the previous edition is retained. Publication dates are compared in India Standard Time.
The Anime desk supports direct topic links, dated publisher stories, bookmarks and search. The monochrome edition defaults to dark for new readers. The slash key focuses search. Motion respects the device preference.
Use the header controls for Light, Dark, or Sepia. Open Aa on an essay to change font, size, line spacing and column width. Preferences are stored locally and included in backups.
Today’s Brief groups topic tags by story URL and supports source filters. Mark all as read applies to visible news cards, including expanded earlier headlines. Unread and backup include news read status.
Essays support Listen, Pause and Resume when browser speech synthesis is available. Share sends an essay permalink or original publisher URL, with copy-link fallback. Press j/k to navigate visible stories, b to bookmark, t to cycle themes and / to search.
Open Settings to show or hide sections and mute individual publishers. Preferences apply to the feed, news search and Unread, persist on this device, and travel with backups. Saved items remain accessible. India news includes The Hindu, NDTV and The Indian Express. Ars Technica adds science and technology coverage.
Saved → News or Essays → Organize assigns one folder and comma-separated tags. Folder and tag filters work together. My highlights searches essay titles, quotes and notes. Export all as Markdown downloads all highlights grouped by essay. JSON backup includes bookmark organization and still accepts earlier backups.

Set the Worker secret `REFRESH_TOKEN` and configure the scheduler to send its value in the `X-Refresh-Token` header on POST /api/brief/refresh. Missing or invalid credentials return 401. Manual and automatic refresh attempts share a 10-minute cooldown, including failed attempts. Early manual retries receive 429 with Retry-After in seconds. GET /api/brief supports ETag revalidation with If-None-Match and returns 304 when unchanged.

GET /api/health reads the latest snapshot without triggering a refresh. Each feed reports publisher, section, status (ok/fail), usable story count, UTC check time and elapsed milliseconds. A valid empty RSS feed is ok with count zero. A failed or empty refresh preserves the last edition and records the new checks. Health returns 503 until a check has produced usable stories, or when the latest check produced none. Partial failures and editions at least 24 hours old report degraded. The reader shows relative age and marks editions stale at 24 hours.

Installed readers show an Offline badge when disconnected. When an update is ready, select Reload to activate it. Supported launchers offer Saved and Search shortcuts.

## Adding an essay

Copy a file from content/ and give it a unique lowercase, hyphenated filename. The filename is its permanent essay ID. Set title, topic, art (an existing drawing), and updated (ISO timestamp). Optional label sets the displayed topic and order sets collection order. Separate paragraphs with blank lines and use `##` for section headings. Run `node build-site.mjs` to regenerate index.html, feed.xml and the Worker. Edit reader.template.html for layout. Reading time rounds up at 200 words per minute. The Atom feed at /feed.xml contains original essays only.
