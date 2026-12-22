# Daily Digital Drag Journal

A daily journal page where the choosing is already done: one theme, one prompt,
and a small set of predetermined digital craft supplies (2–3 washi tapes,
pens, markers, highlighters, one sticker sheet). You just drag, peel, place,
and write.

> **All the art supplies you can't afford or don't want to store.**
> The joy of a full craft drawer with none of the cost, clutter, or guilt.

## Mission / Vision / Values
- **Mission:** Remove the blank-page decision. Theme, prompt, and supplies are
  chosen for you each day; constraints are the feature.
- **Vision:** 365 daily sets, seasonal/holiday themes, designed with digital
  artists. A wooden table: supplies on the left, blank notebook on the right.
- **Values:** real-supply mechanics (washi transparency builds with overlap,
  pick up a pen before writing); no resizing stickers; washi only gets longer;
  text only in your pens' colors; flip back through your notebook by hand,
  all the way to January 1.

## How the data is organized (the architecture answer)

One big dictionary + day combinations — **not** supplies embedded in each day.
Think database tables:

- **`src/supplies.js` = the items table.** Every sticker, washi tape, pen,
  marker, and highlighter lives here exactly once, keyed by a numeric
  **global id** (stickers 1000s, washi 2000s, pens 3000s). Names are just
  human labels; ids are the identity, and an id is never reused.
- **`src/themes.js` = the join.** Each day (`"12-23"`, `"12-24"`, …) is a
  prompt plus lists of supply ids: `washi: [2004, 2003, 2005]`, etc.

Why not embed supplies inside each day page? Duplication. The same gold star
would be copied into every day that uses it, and fixing its color would mean
finding every copy. With the dictionary, a supply is defined once and reused
by reference — a foreign key — so 365 days stay 365 short, readable entries.
(`src/stickers.js` remains as a signpost: stickers are just the 1000s rows.)

## How to add your own art
- **Sticker, vector:** add a row to `src/supplies.js` with inline `svg`
  (viewBox `0 0 100 100`), next free 1000s id.
- **Sticker, image file:** add a row with `image: "assets/stickers/…png"`
  instead — png/jpg/webp/gif/svg files all work; transparent PNG/WebP is best.
- **Washi / pen:** same dictionary, 2000s / 3000s ids. Washi takes a CSS
  `pattern`; pens take a `color` (highlighters translucent).
- **A day:** add an entry to `DAYS` in `src/themes.js` listing supply ids
  and one gentle prompt.

## Try it
Open `index.html` in a browser (serve the folder, e.g. `python3 -m http.server`,
so ES modules load). No build step — plain HTML/CSS/JS, heavily commented.

- **Preview another day's set:** `index.html?date=2026-12-24` pretends it's
  Dec 24. Sets are prepopulated for 12/22 (classic), 12/23 (gold tone),
  12/24 (red & pink), and 12/25 (wintery blue).
- **Notebook so far** flips one page at a time back toward January 1
  (arrows, ‹ › buttons). Past pages are read-only.
- Click a pen to choose **draw** or **text (large/small)**; drag items to
  the **trash can** to remove them; handles show only on the selected item.

Style (Caveat handwriting, cherry/chartreuse/paper palette, washi-tape
buttons, wobbly star stickers) borrowed from
[JeoJadeCollective](https://github.com/alexisrhae13/JeoJadeCollective).

## Run the real thing (backend)

The notebook with magic-link login, database-saved pages, midnight
lock, and no sneak peeks — Node 24, zero dependencies:

```sh
node server/test.js     # 11 end-to-end checks
node server/server.js   # http://localhost:3000
```

Sign up via `POST /api/signup` (dev mode returns your link), open it,
and your page saves to `server/data/daily.db`. Full run/deploy notes
(including Railway) live in [`server/README.md`](server/README.md);
the decisions behind it are in [`BACKEND.md`](BACKEND.md).
