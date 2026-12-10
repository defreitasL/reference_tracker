# Coastal Reference Tracker

A static, English-language research library for coastal science. It has seven topic pages, cross-topic search, article detail panels, and a web newsletter. No server, account, API key, or build step is required to host it.

## Publish from GitHub

After reviewing the repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select **main** and **/docs**, and save. GitHub will show the live URL once deployment finishes. This project uses relative URLs, so it works under a GitHub Pages project path as well as at a domain root.

For local preview, run `python3 -m http.server 8000 --directory docs`, then open `http://localhost:8000`. Opening the HTML directly via `file://` will not load the JSON catalogue.

## Appearance

The site follows the browser’s system theme until the sun/moon control is used. A manual light or dark choice is saved locally in that browser across the whole site.

## Data

`docs/data/papers.json` is the canonical, DOI-deduplicated bibliography. Each record has a title, an author list, DOI, publication year, journal, topic slugs, keywords, a short summary, and publication-year ranking evidence in the shape `ranking: {system, year, quartile, category, source, score?}`. A record must have verified SJR Q1/Q2 in its own publication year to appear. Do not substitute current-year rankings, a different year, or Journal Impact Factor. When the evidence does not exist yet, leave the paper out of the public catalogue until verified.

Optional `citations: {count, source, asOf, url?}` stores an article-level snapshot from a linked source, separate from the journal-level SJR score. Optional `findings: ["…"]` hold independently written, source-checked takeaways. Missing values are displayed as unavailable rather than estimated.

When a newly verified paper warrants a newsletter highlight, set `featuredAt` to an ISO UTC date and add a short `featureNote` explaining relevance. Each feature appears from its start date through the day before its two-calendar-month anniversary, clamped to the last day of the target month when needed. Its reference remains in the catalogue after the newsletter highlight expires. The newsletter is a web page, not an email list.

Topic IDs: `shoreline-modelling`, `morphodynamics`, `wave-propagation`, `surfing-waves`, `wave-climate`, `shoreline-monitoring`, and `bayesian-modelling`.

## UI test

With Node.js, Playwright, and Chromium available, run `node tests/site-smoke.cjs`. Set `CHROME_BIN` if Chromium is not at `/usr/bin/chromium`. Uses a bibliographic fixture in the test browser only, not in deployed data.
