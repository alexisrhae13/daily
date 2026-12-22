/*
 * stickers.js — stickers moved!
 *
 * Per Alexis's TODO, washi and pens are now treated exactly like stickers:
 * everything lives in one dictionary in supplies.js, keyed by numeric
 * global id (stickers are the 1000s). This file stays as a signpost and a
 * convenience view, so old links/bookmarks to "the sticker file" still
 * land somewhere sensible.
 *
 * To add a sticker (inline SVG or an image file like png/jpg/webp),
 * see the HOW TO ADD A STICKER notes at the top of supplies.js.
 */
import { SUPPLIES } from "./supplies.js";

/* Just the sticker rows of the big dictionary, keyed by global id. */
export const STICKERS = Object.fromEntries(
  Object.values(SUPPLIES)
    .filter((s) => s.kind === "sticker")
    .map((s) => [s.id, s])
);
