/*
 * stickers.js — vector sticker samples.
 *
 * HOW TO ADD A STICKER:
 * 1. Copy any object below.
 * 2. Replace `svg` with your own inline SVG (viewBox="0 0 100 100" keeps
 *    sizes consistent — stickers are fixed-size on purpose, no resizing).
 * 3. Give it a unique `id`, then add that id to a theme's `stickerIds`.
 * Artists: keep paths simple and colors flat; the peel shadow is added by CSS.
 */
export const STICKERS = {
  tree:   { id: "tree",   name: "Pine tree", svg: '<svg viewBox="0 0 100 100"><polygon points="50,5 80,55 65,55 88,85 12,85 35,55 20,55" fill="#2d5a3d"/><rect x="44" y="85" width="12" height="12" fill="#7a4a21"/></svg>' },
  snowman:{ id: "snowman",name: "Snowman",   svg: '<svg viewBox="0 0 100 100"><circle cx="50" cy="68" r="26" fill="#fff" stroke="#d9e2ec"/><circle cx="50" cy="34" r="17" fill="#fff" stroke="#d9e2ec"/><circle cx="44" cy="32" r="2.5" fill="#222"/><circle cx="56" cy="32" r="2.5" fill="#222"/><polygon points="50,36 66,40 50,43" fill="#e07b2a"/></svg>' },
  star:   { id: "star",   name: "Gold star", svg: '<svg viewBox="0 0 100 100"><polygon points="50,4 61,38 97,38 68,59 79,93 50,72 21,93 32,59 3,38 39,38" fill="#e9b949"/></svg>' },
  mug:    { id: "mug",    name: "Cocoa mug", svg: '<svg viewBox="0 0 100 100"><rect x="22" y="32" width="48" height="44" rx="8" fill="#b23a48"/><path d="M70 42 q22 6 0 24" fill="none" stroke="#b23a48" stroke-width="8"/><path d="M38 22 q4-8 0-14 M54 22 q4-8 0-14" stroke="#c9ced6" stroke-width="4" fill="none" stroke-linecap="round"/></svg>' },
  gift:   { id: "gift",   name: "Gift",      svg: '<svg viewBox="0 0 100 100"><rect x="18" y="38" width="64" height="50" fill="#2d5a3d"/><rect x="14" y="28" width="72" height="14" fill="#35704a"/><rect x="45" y="28" width="10" height="60" fill="#e9b949"/></svg>' },
  candle: { id: "candle", name: "Candle",    svg: '<svg viewBox="0 0 100 100"><rect x="38" y="42" width="24" height="48" rx="4" fill="#f3e5d8"/><ellipse cx="50" cy="30" rx="7" ry="13" fill="#f2a541"/><ellipse cx="50" cy="34" rx="3" ry="7" fill="#f7d154"/></svg>' },
};
