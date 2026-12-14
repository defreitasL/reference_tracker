# Coastal Reference Tracker

A static, English-language research library for coastal science. It has seven topic pages, cross-topic search, article detail panels, and a web newsletter. No server, account, API key, or build step is required to host it.

## Publish from GitHub

After reviewing the repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select **main** and **/docs**, and save. GitHub will show the live URL once deployment finishes. This project uses relative URLs, so it works under a GitHub Pages project path as well as at a domain root.

For local preview, run `python3 -m http.server 8000 --directory docs`, then open `http://localhost:8000`. Opening the HTML directly via `file://` will not load the JSON catalogue.

## Appearance

The site follows the browser’s system theme until the sun/moon control is used. A manual light or dark choice is saved locally in that browser across the whole site.

## Data

`docs/data/papers.json` is the canonical, DOI-deduplicated bibliography. Each record has a title, an author list, DOI, publication year, journal, topic slugs, keywords, a short summary, and ranking evidence shaped as `ranking: {system, year, quartile, category, source, score?, provisional?}`. The standard is verified Q1/Q2 SJR for the publication year. The only temporary exception is a 2026 article with verified 2025 Q1/Q2 and `ranking.provisional: true`. Re-evaluate these records once official SJR 2026 is available. Do not substitute another year or Journal Impact Factor.

Optional `citations: {count, source, asOf, url?}` stores an article-level snapshot from a linked source, separate from the journal-level SJR score. Optional `findings: ["…"]` hold independently written, source-checked takeaways. Missing values are displayed as unavailable rather than estimated.

The newsletter shows eligible papers with a known `publishedAt` (ISO date) in the preceding three calendar months. An older paper remains in the catalogue. It is a web page, not an email list. Add an optional `readingGuide` to a paper or a DOI-keyed record in `docs/data/reading-guides.json`: `{scope, source, sections: [{heading, text}]}`. Use `full-text` only with source-checked sections; for `abstract`, cover only claims supported by the abstract and label the limited evidence. Do not copy publisher prose.

Topic IDs: `shoreline-modelling`, `morphodynamics`, `wave-propagation`, `surfing-waves`, `wave-climate`, `shoreline-monitoring`, and `bayesian-modelling`.

## UI test

With Node.js, Playwright, and Chromium available, run `node tests/site-smoke.cjs`. Set `CHROME_BIN` if Chromium is not at `/usr/bin/chromium`. Uses a bibliographic fixture in the test browser only, not in deployed data.

## My list of citations

The personal bibliography in `docs/data/my-citations.json` contains public references cited by the owner's manuscripts; it contains no manuscript text or unpublished results. It retains the author–date formatting from the source bibliography and includes cited books, datasets, and software, so this collection is explicitly exempt from the tracked catalogue's Q1/Q2 gate. It is not maintained by the publication watch.

The verified catalogue's full citation strings live in `docs/data/citation-text.json` (DOI keys) or in each paper's optional `citation` field. To format missing entries from Crossref metadata in the default AGU-style, run `python3 tools/format_citations.py docs/data/papers.json docs/data/citation-text.json`. Every searchable collection can sort by the Crossref count in descending order; missing counts sort last.
