# Vishnu Tools — Ultimate PDF Platform

This repository contains a client-only PWA for working with PDF, image and file utilities. It runs entirely in the browser and is ready to deploy to GitHub Pages.

Features included in this delivery:
- Landing page (index.html) with glass design and galaxy background
- Admin dashboard (admin.html) with tools management and import/export
- Client-side tools: Merge PDF, Split PDF, Rotate PDF, Preview PDF, PDF→JPG, JPG→PDF, Image resize
- IndexedDB-based file library
- PWA: manifest.json, service-worker.js, install prompt, offline caching
- SEO meta tags, sitemap.xml, robots.txt, 404 fallback
- No backend required

How to publish on GitHub Pages:
1. Create a new repository on GitHub (for example: `vishnu-tools`).
2. Commit all files in this project to the repository root.
3. In the repository Settings → Pages, set the source branch to `main` (or default branch) and folder to `/ (root)`.
4. Save — GitHub will publish at `https://<username>.github.io/<repo>/`. Allow a few minutes for the site to be available.

Extending tools:
- The architecture is modular. Add new tool UI rendering functions inside `script.js` and add metadata into the `TOOLS` array (or manage dynamically through `admin.html`).
- For heavier features (OCR, Word/PPT conversions) include appropriate client-side libraries (Tesseract.js, mammoth.js, etc.) with attention to performance and bundle size.

Privacy:
- All file operations are local. Files are not uploaded to any server unless you explicitly download or share them.

License: MIT (see LICENSE)

Enjoy! — Vishnu Tools