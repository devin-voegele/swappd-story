# SWAPPD — story landing page

> **Note (4 December 2026):** swappd.ch already serves an earlier version of this build, edited
> elsewhere (its own founders section, login, dashboard and legal pages that are not in this folder).
> Do not deploy this folder over it without merging first. The founders section here is a new design
> that has not been deployed.

One scrolling start page: who SWAPPD is, how it started, how it will work.

```bash
npm install
npm run dev       # develop
npm run build     # static site in dist/
npm run preview   # serve dist/
```

`dist/` is plain HTML/CSS/JS. Serve it from a domain root. `/privacy` and `/impressum` need clean URLs (set in `vercel.json`).

## Where things live

| File | What it does |
|---|---|
| `index.html` | All copy and section markup |
| `src/styles.css` | Design tokens at the top, then one block per section |
| `src/hero.ts` | Liquid cursor reveal on the hero photo (WebGL) |
| `src/shapes.ts`, `src/particles.ts` | Story particles: 05:00, mountain, two worlds, link, harpy eagle |
| `src/chrome.ts` | Polished-chrome SWAPPD lettering (hero and footer) |
| `src/emblem.ts` | 3D chrome version of the mark above "Join the founding crew" |
| `public/favicon.svg` + PNGs | Favicon from the line mark |
| `src/topo.ts` | Contour-line backgrounds |
| `src/founders.ts` | Founders section: the line mark at full size, the crossing slides to whoever you point at |
| `public/contacts/*.vcf` | "Save contact" files, one per founder; keep them in step with `index.html` |
| `src/main.ts` | Preloader, scroll choreography, menu, match score, cursor |

The line mark and the rounded SWAPPD outlines live once, in the sprite at the top of `index.html`.

## SEO

- Canonical origin is `https://swappd.ch` (head of each `.html`, `public/sitemap.xml`, `public/robots.txt`).
- Title, description and the JSON-LD graph live in the head of `index.html`. Keep name, slogan and profile links identical everywhere.
- The link preview `public/og.png` is a static 1200x630 image, served from the Vercel address.
- Search engines may index the site. The Impressum and the 404 page are `noindex`.

## Still open

- Impressum: add name and postal address, remove its `noindex`, add it to the sitemap.
- Point swappd.ch at Vercel (keep the MX records, or support@swappd.ch stops receiving mail), then redirect swappd-story.vercel.app to it.
- Search Console: add a Domain property and submit the sitemap.
- Have the privacy and Impressum wording checked.
- The photos in `public/img` are AI-generated (stated on the Impressum). Swap in real athletes.
- The join buttons open an email. Real forms need a backend (and a privacy page update).
- The "Open the app" links go to `https://app.swappd.ch/login`, which does not resolve yet. On localhost
  they switch to `http://localhost:4400/login` (run `pnpm start --port 4400` in `swappd-app`).
- English only. No access code.
