/*
 * supplies.js — THE big dictionary. Every supply lives here exactly once:
 * stickers, washi tapes, pens, markers, and highlighters, all treated the
 * same way. Days (themes.js) never define supplies; they only list the
 * global IDs of the combination for that day.
 *
 * WHY THIS SHAPE? (Alexis asked: one dictionary + combinations, or embed
 * everything inside each day page?)
 * Think of it like a database, because it basically is one:
 *   SUPPLIES  = an "items" table. One row per supply, primary key = id.
 *   DAYS      = a "day_items" join: each day references item ids.
 * Embedding supplies inside each day would duplicate the same tree sticker
 * 40 times across December — change its color once and you'd have to find
 * all 40 copies. With the dictionary, a supply is defined once and reused
 * by reference, exactly like a foreign key. The same gold star can show up
 * on 12/23, a birthday in June, and New Year's Eve, and it's still one row.
 *
 * GLOBAL IDs (no names as keys — names are just labels for humans):
 *   1000–1999  stickers
 *   2000–2999  washi tapes
 *   3000–3999  pens / markers / highlighters
 *   4000–4999  desk tools (the eraser, for now)
 * Ids are forever: never reuse a retired id for a different supply, or old
 * saved pages would suddenly show the wrong thing. Just take the next
 * number in the range.
 *
 * HOW TO ADD A STICKER — two ways:
 *   A) Inline vector:  { id: 1010, kind: "sticker", name: "…", size: 72,
 *                        svg: "<svg …>" }
 *      Keep viewBox="0 0 100 100"; `size` is the sticker's real width in
 *      px on the sheet and page. Stickers are DIFFERENT sizes on purpose
 *      (Alexis, 2026-12-22) — the sheet is flex-wrap, so big and small
 *      stickers nestle together like a real sheet. No resizing once
 *      placed: the size you were given is the size it is.
 *   B) Image file:     { id: 1011, kind: "sticker", name: "…",
 *                        image: "assets/stickers/my-art.png" }
 *      png / jpg / webp / gif / svg files all work — drop the file in an
 *      assets/stickers/ folder and point `image` at it. Transparent PNG or
 *      WebP looks best, since stickers sit directly on the page.
 *   Then add the id to a day in themes.js. That's the whole job.
 *
 * HOW TO ADD WASHI:  { id: 2010, kind: "washi", name: "…", pattern: "…" }
 *   `pattern` is any CSS background (gradients make great tape).
 * HOW TO ADD A PEN:  { id: 3010, kind: "pen" | "marker" | "highlighter",
 *                      name: "…", color: "#…" }
 *   Text and drawing come out in this color; highlighters are translucent.
 */

/* The wobbly hand-drawn star from JeoJadeCollective — our sticker motif.
   One path, recolored per supply, because the dictionary lets us reuse. */
const starSvg = (fill) =>
  `<svg viewBox="0 0 100 100"><path fill="${fill}" d="M50 6 C53 26 58 34 66 38 C78 42 88 40 94 42 C86 48 76 52 70 60 C74 72 78 82 80 92 C68 86 60 80 50 78 C40 80 32 86 20 92 C22 82 26 72 30 60 C24 52 14 48 6 42 C12 40 22 42 34 38 C42 34 47 26 50 6 Z"/></svg>`;

/* A few shapes are functions of color, so the 12/23–12/25 sets can reuse
   the same art in gold, red/pink, and wintery blue without copy-pasting
   whole SVG strings. Each call still becomes its own dictionary row. */
const treeSvg = (greenery, trunk = "#7a4a21") =>
  `<svg viewBox="0 0 100 100"><polygon points="50,5 80,55 65,55 88,85 12,85 35,55 20,55" fill="${greenery}"/><rect x="44" y="85" width="12" height="12" fill="${trunk}"/></svg>`;
const mugSvg = (cup) =>
  `<svg viewBox="0 0 100 100"><rect x="22" y="32" width="48" height="44" rx="8" fill="${cup}"/><path d="M70 42 q22 6 0 24" fill="none" stroke="${cup}" stroke-width="8"/><path d="M38 22 q4-8 0-14 M54 22 q4-8 0-14" stroke="#c9ced6" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`;
const giftSvg = (box, lid, ribbon) =>
  `<svg viewBox="0 0 100 100"><rect x="18" y="38" width="64" height="50" fill="${box}"/><rect x="14" y="28" width="72" height="14" fill="${lid}"/><rect x="45" y="28" width="10" height="60" fill="${ribbon}"/></svg>`;
const candleSvg = (wax, flame) =>
  `<svg viewBox="0 0 100 100"><rect x="38" y="42" width="24" height="48" rx="4" fill="${wax}"/><ellipse cx="50" cy="30" rx="7" ry="13" fill="${flame}"/><ellipse cx="50" cy="34" rx="3" ry="7" fill="#f7d154"/></svg>`;
const snowmanSvg = (scarf) =>
  `<svg viewBox="0 0 100 100"><circle cx="50" cy="68" r="26" fill="#fff" stroke="#d9e2ec"/><circle cx="50" cy="34" r="17" fill="#fff" stroke="#d9e2ec"/><rect x="34" y="46" width="32" height="8" rx="4" fill="${scarf}"/><circle cx="44" cy="32" r="2.5" fill="#222"/><circle cx="56" cy="32" r="2.5" fill="#222"/><polygon points="50,36 66,40 50,43" fill="#e07b2a"/></svg>`;

export const SUPPLIES = {
  /* ---------------- Stickers (1000s) ---------------- */
  // Original Christmas set (12/22)
  1001: { id: 1001, kind: "sticker", name: "Pine tree",    size: 96, svg: treeSvg("#2d5a3d") },
  1002: { id: 1002, kind: "sticker", name: "Snowman",      size: 88, svg: snowmanSvg("#b23a48") },
  1003: { id: 1003, kind: "sticker", name: "Cherry star",  size: 56, svg: starSvg("#8a3446") },
  1004: { id: 1004, kind: "sticker", name: "Cocoa mug",    size: 72, svg: mugSvg("#b23a48") },
  1005: { id: 1005, kind: "sticker", name: "Gift",         size: 80, svg: giftSvg("#2d5a3d", "#35704a", "#e9b949") },
  1006: { id: 1006, kind: "sticker", name: "Candle",       size: 64, svg: candleSvg("#f3e5d8", "#f2a541") },
  // Gold-tone Christmas (12/23) — same art, gilded
  1007: { id: 1007, kind: "sticker", name: "Gold star",    size: 60, svg: starSvg("#d4a017") },
  1008: { id: 1008, kind: "sticker", name: "Gilded tree",  size: 92, svg: treeSvg("#8f9e62", "#a87c2a") },
  1009: { id: 1009, kind: "sticker", name: "Gold gift",    size: 76, svg: giftSvg("#c9a227", "#dcb84a", "#8a3446") },
  1010: { id: 1010, kind: "sticker", name: "Gold candle",  size: 58, svg: candleSvg("#f7ead1", "#e9b949") },
  1011: { id: 1011, kind: "sticker", name: "Gold mug",     size: 68, svg: mugSvg("#b8860b") },
  1012: { id: 1012, kind: "sticker", name: "Chartreuse star", size: 48, svg: starSvg("#8f9e62") },
  // Red & pink (12/24)
  1013: { id: 1013, kind: "sticker", name: "Pink star",    size: 54, svg: starSvg("#e58aa5") },
  1014: { id: 1014, kind: "sticker", name: "Pink mug",     size: 70, svg: mugSvg("#d96c85") },
  1015: { id: 1015, kind: "sticker", name: "Rose gift",    size: 84, svg: giftSvg("#b23a48", "#c94f63", "#f3c6d3") },
  1016: { id: 1016, kind: "sticker", name: "Blush candle", size: 62, svg: candleSvg("#f6dfe4", "#e58aa5") },
  1017: { id: 1017, kind: "sticker", name: "Pink-scarf snowman", size: 90, svg: snowmanSvg("#e58aa5") },
  1018: { id: 1018, kind: "sticker", name: "Cranberry tree", size: 94, svg: treeSvg("#7a2e3f") },
  // Wintery blue (12/25)
  1019: { id: 1019, kind: "sticker", name: "Ice star",     size: 58, svg: starSvg("#7fb3d5") },
  1020: { id: 1020, kind: "sticker", name: "Blue-scarf snowman", size: 86, svg: snowmanSvg("#3d6e9e") },
  1021: { id: 1021, kind: "sticker", name: "Frosty tree",  size: 92, svg: treeSvg("#3d6e9e", "#5b7a99") },
  1022: { id: 1022, kind: "sticker", name: "Blue mug",     size: 66, svg: mugSvg("#3d6e9e") },
  1023: { id: 1023, kind: "sticker", name: "Blue gift",    size: 78, svg: giftSvg("#2e4a6b", "#3d6e9e", "#cfe3f2") },
  1024: { id: 1024, kind: "sticker", name: "Ice candle",   size: 60, svg: candleSvg("#dfeef7", "#7fb3d5") },
  /* Example image-file sticker (not on any day yet — copy this shape):
     1025: { id: 1025, kind: "sticker", name: "Josie's drawing",
             image: "assets/stickers/josie-drawing.png" },        */

  /* ---------------- Washi tapes (2000s) ----------------
     Fixed width in the UI; pull the ends to lengthen. Translucent, so
     overlapping tape darkens like the real thing. */
  2001: { id: 2001, kind: "washi", name: "Cranberry stripe", pattern: "repeating-linear-gradient(45deg,#b23a48 0 8px,#f3e5d8 8px 16px)" },
  2002: { id: 2002, kind: "washi", name: "Pine stars",       pattern: "radial-gradient(circle at 6px 6px,#f6d365 2px,transparent 3px) 0 0/18px 18px,#2d5a3d" },
  2003: { id: 2003, kind: "washi", name: "Gold dots",        pattern: "radial-gradient(circle at 5px 5px,#d4a017 2.5px,transparent 3.5px) 0 0/14px 14px,#f7ead1" },
  2004: { id: 2004, kind: "washi", name: "Gold stripe",      pattern: "repeating-linear-gradient(45deg,#d4a017 0 8px,#f7ead1 8px 16px)" },
  2005: { id: 2005, kind: "washi", name: "Chartreuse dots",  pattern: "radial-gradient(circle at 5px 5px,#8f9e62 2.5px,transparent 3.5px) 0 0/14px 14px,#e4e8c8" },
  2006: { id: 2006, kind: "washi", name: "Pink stripe",      pattern: "repeating-linear-gradient(45deg,#e58aa5 0 8px,#fdf0f3 8px 16px)" },
  2007: { id: 2007, kind: "washi", name: "Cherry dots",      pattern: "radial-gradient(circle at 5px 5px,#8a3446 2.5px,transparent 3.5px) 0 0/14px 14px,#e9d0d5" },
  2008: { id: 2008, kind: "washi", name: "Ice stripe",       pattern: "repeating-linear-gradient(45deg,#7fb3d5 0 8px,#eef6fb 8px 16px)" },
  2009: { id: 2009, kind: "washi", name: "Midnight dots",    pattern: "radial-gradient(circle at 5px 5px,#cfe3f2 2.5px,transparent 3.5px) 0 0/14px 14px,#2e4a6b" },

  /* ---------------- Pens, markers, highlighters (3000s) ----------------
     Pick one up, choose draw or text (large/small). Words and strokes
     come out in this color — you can only write with what you were given. */
  3001: { id: 3001, kind: "pen",         name: "Cranberry pen",     color: "#8e2434" },
  3002: { id: 3002, kind: "pen",         name: "Pine pen",          color: "#1f4d2e" },
  3003: { id: 3003, kind: "marker",      name: "Gold marker",       color: "#b8860b" },
  3004: { id: 3004, kind: "highlighter", name: "Rose highlighter",  color: "rgba(244,160,180,.55)" },
  3005: { id: 3005, kind: "pen",         name: "Brown ink pen",     color: "#4a2f25" },
  3006: { id: 3006, kind: "marker",      name: "Cherry marker",     color: "#8a3446" },
  3007: { id: 3007, kind: "highlighter", name: "Chartreuse highlighter", color: "rgba(196,209,140,.55)" },
  3008: { id: 3008, kind: "pen",         name: "Midnight blue pen", color: "#2e4a6b" },
  3009: { id: 3009, kind: "marker",      name: "Ice blue marker",   color: "#5b93bd" },
  3010: { id: 3010, kind: "highlighter", name: "Sky highlighter",   color: "rgba(160,205,235,.55)" },

  /* ---------------- Desk tools (4000s) ----------------
     The eraser (Alexis, 2026-12-22): floats in the supplies like
     everything else, same width as a highlighter. Pick it up and rub
     over strokes/text/highlight to lift them off today's page.
     Stickers and washi are physical — peel those off to the trash. */
  4001: { id: 4001, kind: "eraser", name: "Eraser", color: "#e58aa5" },
};

/* Look up one supply by global id. Days store ids; this resolves them —
   the JOIN, if you like. Returns undefined for an unknown id so the UI
   can skip a bad reference instead of crashing the whole page. */
export function supplyById(id) {
  return SUPPLIES[id];
}
