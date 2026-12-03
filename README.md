# Minimal Content Reader

A mobile-first, offline-capable reader for original essays and a daily news brief assembled from publisher RSS feeds.

[Open the live reader](https://prathu-minimal-reader.juicyguild1.chatgpt.site/)

## Screenshots

| Reading room | Essay view |
| --- | --- |
| ![Reading room with topic filters and search](docs/screenshots/feed.png) | ![An open essay with reading controls and artwork](docs/screenshots/walk.png) |

## Features

- **Daily brief.** Browse dated headlines by topic or publisher, search stories, and mark visible headlines as read. Stories shared across feeds retain their topic tags.
- **Personal library.** Bookmark news and essays, organize them with folders and tags, and find unread items. Search highlights and notes, export them as Markdown, or back up reading data as JSON.
- **Reading controls.** Resume at a saved paragraph, adjust type and spacing, change themes, or listen with browser speech synthesis. Use `/` to search, `j` and `k` to navigate, `b` to bookmark and `t` to cycle themes.
- **Offline reading.** After the first successful service-worker setup, essays, artwork and the last downloaded brief open offline in the same browser. Fresh headlines and publisher pages need connectivity. Install from the browser menu or Safari’s Share menu.
- **Original essay feed.** Subscribe to the Atom feed at `/feed.xml`. Each essay has a permanent link.

## Run locally

Use Node.js 22 and npm. From the project root, run

```sh
npm ci
npm test
npm run build
```

Open the generated `index.html` directly to read the bundled essays. For a static HTTP preview, run `python3 -m http.server 8000` and open `http://localhost:8000`. The hosted Worker supplies the live API.

## Architecture

| Component | Responsibility |
| --- | --- |
| `content/*.md`, `essay-build.mjs` | Convert essay metadata and prose into reading cards, articles and Atom entries. |
| `src/reader.html`, `src/reader.css` | Define the page structure, embedded artwork and responsive styles. |
| `src/main.js`, `src/storage.js` | Connect navigation, reading controls and library actions to browser storage. |
| `src/narration.js`, `src/typography.js` | Manage speech playback and the supported reading settings. |
| `src/backup.js`, `src/stories.js` | Validate imported data against the essay catalog and normalize news stories. |
| `src/feed.js`, `brief-worker.mjs`, `reader-ai.mjs` | Parse publisher RSS, assemble and serve editions, report feed health and handle reader assistance. |
| `sw.js` | Cache the reader and the last successful brief, and activate updates on reload. |

The build uses esbuild to bundle browser modules into the standalone HTML and Worker modules into `dist/server/index.js`. It also emits `feed.xml`. Edit the files in `src/` or `content/`, rebuild, and commit the regenerated HTML and feed.

## Tests and CI

`node:test` exercises the production RSS parser with fixed dates and publisher fixtures, and checks backup validation against a small essay catalog. GitHub Actions installs locked dependencies, runs the tests, rebuilds both bundles, checks the Worker syntax and detects stale generated files on pushes and pull requests.

## Add an essay

Copy an existing file in `content/`. Give it a unique lowercase, hyphenated filename and keep that filename for future revisions. Set `title`, `topic`, `art` (an existing drawing) and an ISO `updated` timestamp. Optional `label` and `order` control display and sorting. Separate paragraphs with blank lines and use `##` for section headings. Reading time rounds up at 200 words per minute. Run `npm run build` after editing.

## Hosted Worker

The Worker stores editions in the `BUCKET` binding. The hosted schedule requests a refresh at 07:00 Asia/Kolkata. Configure `REFRESH_TOKEN` as a Worker secret and supply its value in the scheduler’s `X-Refresh-Token` header.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/brief` | Serves the latest edition and supports ETag revalidation. Failed refreshes retain the previous edition. |
| `POST /api/brief/refresh` | Requires the refresh token. Manual and automatic attempts share a ten-minute cooldown, including failed attempts. Early manual retries return 429 with a retry interval. |
| `GET /api/health` | Reports each publisher’s status, usable story count, check time and latency without refreshing. Partial failures or editions at least 24 hours old are degraded. No usable stories in the latest check yields 503. |

## License

The project code is available under the [MIT License](LICENSE). Linked publisher articles belong to their respective publishers.
