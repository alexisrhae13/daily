/*
 * themes.js — the daily sets.
 *
 * HOW TO ADD A THEME (Alexis, this is your part!):
 * 1. Copy the whole Christmas object below.
 * 2. Change `id`, `name`, and the date window (`starts`/`ends`, MM-DD).
 * 3. Swap the washi patterns (CSS gradients), pen colors, and sticker ids
 *    (ids must match stickers in stickers.js).
 * 4. Write one gentle prompt. The choosing is done for the user — that's
 *    the whole point, so keep supplies to 2–3 of each kind.
 */
export const THEMES = [
  {
    id: "christmas",
    name: "Christmas",
    starts: "12-01", ends: "12-26",
    prompt: "What is one small, warm moment from today you want to keep?",
    // Washi: fixed width in the UI; users pull the ends to lengthen.
    // `pattern` is any CSS background. Transparency builds where tape overlaps.
    washi: [
      { id: "cranberry-stripe", name: "Cranberry stripe", pattern: "repeating-linear-gradient(45deg,#b23a48 0 8px,#f3e5d8 8px 16px)" },
      { id: "pine-stars", name: "Pine stars", pattern: "radial-gradient(circle at 6px 6px,#f6d365 2px,transparent 3px) 0 0/18px 18px,#2d5a3d" },
      { id: "gold-dots", name: "Gold dots", pattern: "radial-gradient(circle at 5px 5px,#d4a017 2.5px,transparent 3.5px) 0 0/14px 14px,#f7ead1" },
    ],
    // Pens/markers/highlighters: text typed with a pen uses that pen's color.
    pens: [
      { id: "pen-cranberry", kind: "pen", name: "Cranberry pen", color: "#8e2434" },
      { id: "pen-pine", kind: "pen", name: "Pine pen", color: "#1f4d2e" },
      { id: "marker-gold", kind: "marker", name: "Gold marker", color: "#b8860b" },
      { id: "hl-rose", kind: "highlighter", name: "Rose highlighter", color: "rgba(244,160,180,.55)" },
    ],
    stickerIds: ["tree", "snowman", "star", "mug", "gift", "candle"],
  },
  // TODO: New Year, Valentine's, spring garden, Fourth of July, autumn, Halloween…
];

/* Pick today's theme by date window; fall back to the first theme. */
export function themeForToday(date = new Date()) {
  const md = `${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return THEMES.find(t => md >= t.starts && md <= t.ends) ?? THEMES[0];
}
