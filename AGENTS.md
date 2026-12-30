# Project Rules

## Git & Publishing
- **Always commit and push to GitHub (`origin main`)** after completing code or data changes and passing quick verification (e.g., `node --check` on edited `.js` files or the inline `<script>` in `index.html`).
- **Stage only the files intentionally changed for the task.** Never run `git add -A` or `git add .` — this workspace contains untracked files (including `.pass.txt` and unrelated assets/drafts) that must not be committed.
- Use clear, concise commit messages describing the change.

## Service Worker Cache
- `sw.js` serves precached assets (`stepcraft-data.js`, `data.js`, `sync-adapter.js`, etc.) **cache-first**. Whenever modifying a non-HTML file listed in `PRECACHE_URLS`, bump the `APP_CACHE` version string in `sw.js` so cached PWAs receive the update.
