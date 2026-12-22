/*
 * themes.js — the days. Each day is just a combination: a prompt plus the
 * global IDs of that day's supplies (see supplies.js for the dictionary).
 *
 * This is the "join table" half of the design: DAYS rows reference
 * SUPPLIES rows by id, so the same supply can appear on many days without
 * being redefined, and a day is a short, readable list of numbers.
 * 365 days = 365 small entries like these. The choosing is done for the
 * user — keep each day to 2–3 washi, a few pens, one sticker sheet
 * (two or three sheets on special days — see 12/24 — is fine too).
 *
 * HOW TO ADD A DAY:
 * 1. Copy a day below. Key it by "MM-DD".
 * 2. Write one gentle prompt.
 * 3. List supply ids: washi (2000s), pens (3000s), tools (4000s),
 *    stickers (1000s). Stickers can be one flat list (`stickers: [...]`,
 *    one sheet) or grouped into 2–3 sheets:
 *      stickerSheets: [ [1013, 1014], [1015, 1016, 1017] ]
 *    Each inner list is one physical sheet on the table. Stickers have
 *    individual sizes (supplies.js `size`); the sheet flex-wraps them.
 *    Need a new supply? Add it to supplies.js first, then reference its id.
 *
 * TESTING FUTURE DAYS: open index.html?date=2026-12-24 to pretend it's
 * that day. (The 12/23–12/25 sets below exist so we can glimpse what 365
 * sets feel like and test flipping through the notebook.)
 */
export const DAYS = {
  "12-22": {
    name: "Christmas, classic",
    prompt: "What is one small, warm moment from today you want to keep?",
    washi:    [2001, 2002, 2003],
    pens:     [3001, 3002, 3003, 3004],
    tools:    [4001], // the eraser, floating with everything else
    stickers: [1001, 1002, 1003, 1004, 1005, 1006],
  },
  "12-23": {
    name: "Christmas, gold tone",
    prompt: "What is something ordinary today that felt a little bit golden?",
    washi:    [2004, 2003, 2005],
    pens:     [3005, 3003, 3007],
    tools:    [4001],
    stickers: [1007, 1008, 1009, 1010, 1011, 1012],
  },
  "12-24": {
    name: "Christmas Eve, red & pink",
    prompt: "Who are you most looking forward to seeing, and what do you want to tell them?",
    washi:    [2006, 2007, 2001],
    pens:     [3006, 3001, 3004],
    tools:    [4001],
    // SAMPLE multi-sheet day (Alexis, 2026-12-22): two sticker sheets,
    // different-sized stickers flex-wrapped on each. Sheet one is the
    // big pieces, sheet two the little accents — like a real pack.
    stickerSheets: [
      [1018, 1017, 1015],
      [1013, 1014, 1016, 1003],
    ],
  },
  "12-25": {
    name: "Christmas morning, wintery blue",
    prompt: "Write about one present under the tree and why you bought it.",
    washi:    [2008, 2009, 2003],
    pens:     [3008, 3009, 3010],
    tools:    [4001],
    stickers: [1019, 1020, 1021, 1022, 1023, 1024],
  },
  // …361 more days to go. New Year, Valentine's, spring garden,
  // Fourth of July, autumn, Halloween — one small entry each.
};

/* The set for a given date. Falls back to the nearest defined day on or
   before it (so an undefined Tuesday still gets supplies), then to the
   first day in the book. */
export function dayForDate(date) {
  const key = `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  if (DAYS[key]) return { key, ...DAYS[key] };
  const earlier = Object.keys(DAYS).filter((k) => k <= key).sort();
  const fallback = earlier[earlier.length - 1] ?? Object.keys(DAYS).sort()[0];
  return { key: fallback, ...DAYS[fallback] };
}
